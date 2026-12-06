import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CG_BASE = 'https://pro-api.coingecko.com/api/v3';

const TRADFI_MCAP_REF = {
  gold: 28_888_262_131_253,
  apple: 5_033_269_986_760,
  'alphabet-class-a': 3_463_539_444_000,
  'alphabet-class-c': 3_421_371_024_000,
  microsoft: 3_316_172_570_690,
  nvidia: 3_224_122_100_000,
  silver: 2_855_259_076_707,
  amazon: 2_724_013_789_380,
  'taiwan-semiconductor-manufacturing': 1_824_658_604_414,
  'meta-platforms': 1_650_000_000_000,
  tesla: 1_350_000_000_000,
  broadcom: 1_150_000_000_000,
  'berkshire-hathaway': 1_050_000_000_000,
  'eli-lilly': 850_000_000_000,
  walmart: 780_000_000_000,
  jpmorgan: 720_000_000_000,
  visa: 640_000_000_000,
  'spdr-s-p-500-etf-trust': 620_000_000_000,
  'vanguard-s-p-500-etf': 600_000_000_000,
  oracle: 490_000_000_000,
  exxonmobil: 480_000_000_000,
  mastercard: 470_000_000_000,
  netflix: 420_000_000_000,
  costco: 410_000_000_000,
  'johnson-johnson': 390_000_000_000,
  'invesco-qqq-etf': 320_000_000_000,
  spacex: 350_000_000_000,
  'palantir-technologies': 280_000_000_000,
  amd: 240_000_000_000,
  salesforce: 290_000_000_000,
  'coca-cola': 275_000_000_000,
  mcdonalds: 215_000_000_000,
  uber: 175_000_000_000,
  'goldman-sachs': 185_000_000_000,
  intel: 110_000_000_000,
  microstrategy: 95_000_000_000,
  coinbase: 75_000_000_000,
  'robinhood-markets': 55_000_000_000,
  'circle-internet-group': 25_000_000_000,
  'spdr-gold-shares': 85_000_000_000,
  'ishares-silver-trust': 18_000_000_000,
  'ishares-bitcoin-trust': 55_000_000_000,
};

const EXTRA_COMMODITY_MINTS = {
  gold: [
    { issuer: 'xStocks', symbol: 'GLDx', mint: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re' },
    { issuer: 'Tether', symbol: 'XAUt0', mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P' },
    { issuer: 'Paxos', symbol: 'PAXG', mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW' },
    { issuer: 'Ondo', symbol: 'GLDon', mint: 'hWfiw4mcxT8rnNFkk6fsCQSxoxgZ9yVhB6tyeVcondo' },
  ],
  silver: [
    { issuer: 'xStocks', symbol: 'SLVx', mint: 'XsxAd6okt8y1RRK6gNg7iJaqiWNiq5Md5EDf3ZrF2dm' },
    { issuer: 'Ondo', symbol: 'SLVon', mint: 'iy11ytbSGcUnrjE6Lfv78TFqxKyUESfku1FugS9ondo' },
  ],
};

async function loadApiKey() {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY;
  const raw = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
  const m = raw.match(/^\s*COINGECKO_API_KEY\s*=\s*(.+)\s*$/m);
  if (!m) throw new Error('COINGECKO_API_KEY not found in .env');
  return m[1].trim().replace(/^['"]|['"]$/g, '');
}

function detectIssuer(coinId) {
  if (coinId.includes('xstock')) return 'xStocks';
  if (coinId.includes('backpack-securities')) return 'Backpack';
  if (coinId.includes('ondo-tokenized')) return 'Ondo';
  if (coinId.includes('securitize-tokenized')) return 'Securitize';
  return null;
}

function normalizeBaseSymbol(coinSym, issuer) {
  const s = String(coinSym || '').toLowerCase();
  if (issuer === 'xStocks' && s.endsWith('x') && s.length > 1) return s.slice(0, -1);
  if (issuer === 'Ondo' && s.endsWith('on') && s.length > 2) return s.slice(0, -2);
  return s;
}

async function main() {
  const apiKey = await loadApiKey();
  const headers = { 'x-cg-pro-api-key': apiKey };

  const [rwas, coins] = await Promise.all([
    fetch(`${CG_BASE}/rwas/markets?per_page=100&page=1`, { headers }).then((r) => r.json()),
    fetch(`${CG_BASE}/coins/list?include_platform=true`, { headers }).then((r) => r.json()),
  ]);

  const bySymbol = new Map();
  for (const c of coins) {
    const mint = c?.platforms?.solana;
    if (!mint) continue;
    const issuer = detectIssuer(c.id);
    if (!issuer) continue;
    const baseSym = normalizeBaseSymbol(c.symbol, issuer);
    if (!bySymbol.has(baseSym)) bySymbol.set(baseSym, []);
    bySymbol.get(baseSym).push({
      issuer,
      symbol: String(c.symbol || '').toUpperCase(),
      mint,
      coinId: c.id,
    });
  }

  const catalog = [];
  const seenIds = new Set();

  for (const rwa of rwas) {
    if (!rwa?.id || seenIds.has(rwa.id)) continue;
    const sym = String(rwa.symbol || '').toLowerCase();
    const matched = EXTRA_COMMODITY_MINTS[rwa.id]
      ? [...EXTRA_COMMODITY_MINTS[rwa.id]]
      : (bySymbol.get(sym) || []).map(({ issuer, symbol, mint }) => ({ issuer, symbol, mint }));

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
    catalog.push({
      id: rwa.id,
      ticker: String(rwa.symbol || '').toUpperCase(),
      name: rwa.name,
      category: rwa.asset_type || 'stock',
      realWorldMarketCapUsd: TRADFI_MCAP_REF[rwa.id] || 0,
      solanaIssuers: dedup,
    });
  }

  const totalMints = catalog.reduce((s, a) => s + a.solanaIssuers.length, 0);
  const out = `// Auto-generated by scripts/sync-catalog.mjs (${catalog.length} RWAs, ${totalMints} verified Solana SPL mints)\nexport const ASSETS = ${JSON.stringify(catalog, null, 2)};\n`;
  await fs.writeFile(path.join(ROOT, 'lib', 'assets.mjs'), out, 'utf8');
  console.log(`SYNC_OK: assets=${catalog.length} mints=${totalMints}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
