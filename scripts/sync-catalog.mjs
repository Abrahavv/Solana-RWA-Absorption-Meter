import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidSolanaMint } from '../lib/engine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CG_BASE = 'https://pro-api.coingecko.com/api/v3';
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

// Commodity ETPs & underlying bullion classified under Commodities in /rwas/markets
const COMMODITY_CATEGORY_IDS = new Set([
  'gold',
  'silver',
  'spdr-gold-shares',
  'ishares-silver-trust',
  'ishares-gold-trust',
  'abrdn-physical-palladium-shares-etf',
  'abrdn-physical-platinum-shares-etf',
  'united-states-oil-fund',
]);

// CoinGecko coin IDs for multi-chain / bridged commodity SPL mints mapped to RWA symbol 'xau'
const COMMODITY_COIN_MAP = new Map([
  ['tether-gold-tokens', { issuer: 'Tether', baseSym: 'xau' }],
  ['pax-gold', { issuer: 'Paxos', baseSym: 'xau' }],
  ['matrixdock-gold', { issuer: 'Matrixdock', baseSym: 'xau' }],
  ['gold-token-sa-dgld-tokenized-gold', { issuer: 'DGLD', baseSym: 'xau' }],
]);

async function loadApiKey() {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY;
  const raw = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
  const m = raw.match(/^\s*COINGECKO_API_KEY\s*=\s*(.+)\s*$/m);
  if (!m) throw new Error('COINGECKO_API_KEY not found in .env');
  return m[1].trim().replace(/^['"]|['"]$/g, '');
}

async function fetchJsonChecked(url, headers, maxAttempts = 3) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (res.ok) return res.json();
    if (!RETRYABLE_STATUS.has(res.status) || attempt === maxAttempts - 1) {
      throw new Error(`CoinGecko HTTP ${res.status}`);
    }
    const retryAfter = Number(res.headers.get('retry-after'));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 5000)
      : 400 * (2 ** attempt);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  throw new Error('CoinGecko request failed');
}

function detectIssuer(coinId) {
  if (coinId.includes('xstock')) return 'xStocks';
  if (coinId.includes('backpack-securities')) return 'Backpack';
  if (coinId.includes('ondo-tokenized')) return 'Ondo';
  if (coinId.includes('securitize-tokenized')) return 'Securitize';
  if (coinId.includes('prestocks')) return 'PreStocks';
  if (coinId.includes('rstock') || coinId.includes('remora')) return 'Remora';
  return null;
}

function normalizeBaseSymbol(coinSym, issuer) {
  const s = String(coinSym || '').toLowerCase();
  if (issuer === 'xStocks' && s.endsWith('x') && s.length > 1) return s.slice(0, -1);
  if (issuer === 'Ondo' && s.endsWith('on') && s.length > 2) return s.slice(0, -2);
  if (issuer === 'Remora' && s.endsWith('r') && s.length > 1) return s.slice(0, -1);
  return s;
}

async function fetchAllRwaMarkets(headers) {
  const all = [];
  let top250Ids = new Set();
  for (let page = 1; page <= 10; page++) {
    const rows = await fetchJsonChecked(`${CG_BASE}/rwas/markets?per_page=250&page=${page}`, headers);
    if (!Array.isArray(rows) || rows.length === 0) break;
    if (page === 1) top250Ids = new Set(rows.map((r) => r.id));
    all.push(...rows);
    if (rows.length < 250) break;
  }
  return { all, top250Ids };
}

async function main() {
  const apiKey = await loadApiKey();
  const headers = { 'x-cg-pro-api-key': apiKey };

  const [{ all: allRwas, top250Ids }, coins] = await Promise.all([
    fetchAllRwaMarkets(headers),
    fetchJsonChecked(`${CG_BASE}/coins/list?include_platform=true`, headers),
  ]);

  const bySymbol = new Map();
  for (const c of coins) {
    const mint = c?.platforms?.solana;
    if (!mint || !isValidSolanaMint(mint)) continue;
    let issuer = detectIssuer(c.id);
    let baseSym = issuer ? normalizeBaseSymbol(c.symbol, issuer) : null;
    if (!issuer && COMMODITY_COIN_MAP.has(c.id)) {
      ({ issuer, baseSym } = COMMODITY_COIN_MAP.get(c.id));
    }
    if (!issuer || !baseSym) continue;
    if (!bySymbol.has(baseSym)) bySymbol.set(baseSym, []);
    bySymbol.get(baseSym).push({
      issuer,
      symbol: String(c.symbol || '').toUpperCase(),
      mint,
    });
  }

  const candidates = [];
  const seenIds = new Set();
  for (const rwa of allRwas) {
    if (!rwa?.id || seenIds.has(rwa.id)) continue;
    const sym = String(rwa.symbol || '').toLowerCase();
    const matched = bySymbol.get(sym) || [];
    const dedup = [];
    const seenMints = new Set();
    for (const m of matched) {
      if (!seenMints.has(m.mint)) {
        seenMints.add(m.mint);
        dedup.push(m);
      }
    }
    if (dedup.length === 0) continue;
    seenIds.add(rwa.id);
    candidates.push({ rwa, iss: dedup });
  }

  // Probe live Solana onchain pools so every active RWA (plus Top-250 & 100% of Backpack Securities) is synced
  const allMints = [...new Set(candidates.flatMap((c) => c.iss.map((i) => i.mint)))];
  const tokMap = new Map();
  for (let i = 0; i < allMints.length; i += 30) {
    const batch = allMints.slice(i, i + 30);
    const res = await fetchJsonChecked(
      `${CG_BASE}/onchain/networks/solana/tokens/multi/${batch.join(',')}`,
      headers
    );
    for (const t of res.data || []) {
      if (t?.attributes?.address) tokMap.set(t.attributes.address, t.attributes);
    }
  }

  const catalog = [];
  for (const { rwa, iss } of candidates) {
    const hasActivePool = iss.some((i) => {
      const a = tokMap.get(i.mint);
      return Number(a?.volume_usd?.h24 || 0) > 0 || Number(a?.total_reserve_in_usd || 0) >= 100;
    });
    const isBackpack = iss.some((i) => i.issuer === 'Backpack');
    const isPreStocks = iss.some((i) => i.issuer === 'PreStocks');
    const isTop250 = top250Ids.has(rwa.id);
    if (!hasActivePool && !isBackpack && !isPreStocks && !isTop250) continue;

    catalog.push({
      id: rwa.id,
      ticker: String(rwa.symbol || '').toUpperCase(),
      name: rwa.name,
      category: COMMODITY_CATEGORY_IDS.has(rwa.id) ? 'commodity' : (rwa.asset_type || 'stock'),
      solanaIssuers: iss,
    });
  }

  const totalMints = catalog.reduce((s, a) => s + a.solanaIssuers.length, 0);
  const out = `// Auto-generated 100% from CoinGecko API by scripts/sync-catalog.mjs (${catalog.length} RWAs, ${totalMints} verified Solana SPL mints)\nexport const ASSETS = ${JSON.stringify(catalog, null, 2)};\n`;
  await fs.writeFile(path.join(ROOT, 'lib', 'assets.mjs'), out, 'utf8');
  console.log(`SYNC_OK: assets=${catalog.length} mints=${totalMints}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
