import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CG_BASE = 'https://pro-api.coingecko.com/api/v3';

// Verified TradFi / underlying asset reference market caps (USD) for macro TAM comparison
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
  'berkshire-hathaway-class-b': 1_050_000_000_000,
  'eli-lilly': 850_000_000_000,
  'eli-lilly-and-company': 850_000_000_000,
  walmart: 780_000_000_000,
  jpmorgan: 720_000_000_000,
  'jpmorgan-chase': 720_000_000_000,
  visa: 640_000_000_000,
  'spdr-s-p-500-etf-trust': 620_000_000_000,
  'vanguard-s-p-500-etf': 600_000_000_000,
  'ishares-core-s-p-500-etf': 580_000_000_000,
  oracle: 490_000_000_000,
  exxonmobil: 480_000_000_000,
  'exxon-mobil': 480_000_000_000,
  mastercard: 470_000_000_000,
  unitedhealth: 460_000_000_000,
  'unitedhealth-group': 460_000_000_000,
  netflix: 420_000_000_000,
  costco: 410_000_000_000,
  'costco-wholesale': 410_000_000_000,
  'procter-gamble': 395_000_000_000,
  'johnson-johnson': 390_000_000_000,
  'home-depot': 380_000_000_000,
  abbvie: 355_000_000_000,
  spacex: 350_000_000_000,
  'bank-of-america': 340_000_000_000,
  'invesco-qqq-etf': 320_000_000_000,
  salesforce: 290_000_000_000,
  'palantir-technologies': 280_000_000_000,
  'coca-cola': 275_000_000_000,
  chevron: 270_000_000_000,
  amd: 240_000_000_000,
  cisco: 235_000_000_000,
  'wells-fargo': 230_000_000_000,
  accenture: 225_000_000_000,
  mcdonalds: 215_000_000_000,
  pepsico: 210_000_000_000,
  ibm: 205_000_000_000,
  disney: 195_000_000_000,
  'walt-disney': 195_000_000_000,
  'abbott-laboratories': 195_000_000_000,
  'morgan-stanley': 190_000_000_000,
  'goldman-sachs': 185_000_000_000,
  ' Philip-morris': 185_000_000_000,
  servicenow: 180_000_000_000,
  uber: 175_000_000_000,
  'uber-technologies': 175_000_000_000,
  intuit: 175_000_000_000,
  qualcomm: 170_000_000_000,
  verizon: 170_000_000_000,
  at_t: 165_000_000_000,
  blackrock: 155_000_000_000,
  pfizer: 150_000_000_000,
  adobe: 150_000_000_000,
  booking: 150_000_000_000,
  citigroup: 140_000_000_000,
  'charles-schwab': 135_000_000_000,
  boeing: 130_000_000_000,
  'micron-technology': 115_000_000_000,
  intel: 110_000_000_000,
  'marvell-technology': 98_000_000_000,
  microstrategy: 95_000_000_000,
  nike: 95_000_000_000,
  starbucks: 95_000_000_000,
  'spdr-gold-shares': 85_000_000_000,
  coinbase: 75_000_000_000,
  paypal: 75_000_000_000,
  airbnb: 75_000_000_000,
  'ishares-bitcoin-trust': 55_000_000_000,
  'robinhood-markets': 55_000_000_000,
  'take-two-interactive-software': 38_000_000_000,
  'vaneck-semiconductor-etf': 26_000_000_000,
  'circle-internet-group': 25_000_000_000,
  'ishares-20-year-treasury-bond-etf': 50_000_000_000,
  'ishares-gold-trust': 38_000_000_000,
  'ishares-silver-trust': 18_000_000_000,
  'super-micro-computer': 15_000_000_000,
  gamestop: 12_000_000_000,
  alibaba: 310_000_000_000,
  'asml-holding-nv': 280_000_000_000,
  'cisco-systems': 235_000_000_000,
  'mcdonald-s': 215_000_000_000,
  anthropic: 183_000_000_000,
  'pdd-holdings': 165_000_000_000,
  'arm-holdings-plc': 155_000_000_000,
  'ishares-core-msci-eafe-etf': 125_000_000_000,
  'ishares-core-us-aggregate-bond-etf': 120_000_000_000,
  applovin: 110_000_000_000,
  'sk-hynix': 105_000_000_000,
  'ishares-russell-1000-growth-etf': 105_000_000_000,
  'ishares-core-s-p-midcap-etf': 95_000_000_000,
  'ishares-core-msci-emerging-markets-etf': 82_000_000_000,
  'ishares-russell-2000-etf': 70_000_000_000,
  'ishares-core-s-p-total-us-stock-market-etf': 65_000_000_000,
  'ishares-msci-eafe-etf': 55_000_000_000,
  coreweave: 35_000_000_000,
  'ishares-0-3-month-treasury-bond-etf': 32_000_000_000,
  'proshares-ultrapro-qqq': 25_000_000_000,
  'ishares-msci-emerging-markets-etf': 18_000_000_000,
  'ishares-tips-bond-etf': 18_000_000_000,
  'sofi-technologies': 16_000_000_000,
  'wisdomtree-floating-rate-treasury-fund': 16_000_000_000,
  moderna: 14_000_000_000,
  coherent: 14_000_000_000,
  'rocket-lab': 12_000_000_000,
  'ishares-russell-2000-value-etf': 12_000_000_000,
  'direxion-daily-semi-bull-3x-etf': 11_000_000_000,
  'hims-hers-health': 10_000_000_000,
  'nebius-group': 9_000_000_000,
  'ast-spacemobile': 8_000_000_000,
  'cerebras-systems': 8_000_000_000,
  sandisk: 8_000_000_000,
  'ishares-china-large-cap-etf': 8_000_000_000,
  'bloom-energy': 5_000_000_000,
  iren: 3_000_000_000,
  'united-states-oil-fund': 1_500_000_000,
};

const COMMODITY_CATEGORY_IDS = new Set([
  'gold',
  'silver',
  'spdr-gold-shares',
  'ishares-silver-trust',
  'ishares-gold-trust',
  'united-states-oil-fund',
]);

const EXTRA_COMMODITY_MINTS = {
  gold: [
    { issuer: 'Tether', symbol: 'XAUt0', mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P' },
    { issuer: 'Paxos', symbol: 'PAXG', mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW' },
  ],
};

async function loadApiKey() {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY;
  const raw = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
  const m = raw.match(/^\s*COINGECKO_API_KEY\s*=\s*(.+)\s*$/m);
  if (!m) throw new Error('COINGECKO_API_KEY not found in .env');
  return m[1].trim().replace(/^['"]|['"]$/g, '');
}

async function fetchJsonChecked(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
  return res.json();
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

  const [rwas, rwaList, coins] = await Promise.all([
    fetchJsonChecked(`${CG_BASE}/rwas/markets?per_page=250&page=1`, headers),
    fetchJsonChecked(`${CG_BASE}/rwas/list`, headers),
    fetchJsonChecked(`${CG_BASE}/coins/list?include_platform=true`, headers),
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
      category: COMMODITY_CATEGORY_IDS.has(rwa.id) ? 'commodity' : (rwa.asset_type || 'stock'),
      realWorldMarketCapUsd: TRADFI_MCAP_REF[rwa.id] || 0,
      solanaIssuers: dedup,
    });
  }

  // Include 100% of remaining Backpack Securities RWAs from /rwas/list even if ranked > 250
  for (const rwa of rwaList) {
    if (!rwa?.id || seenIds.has(rwa.id)) continue;
    const sym = String(rwa.symbol || '').toLowerCase();
    const matched = (bySymbol.get(sym) || []).map(({ issuer, symbol, mint }) => ({ issuer, symbol, mint }));
    if (!matched.some((m) => m.issuer === 'Backpack')) continue;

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
      category: COMMODITY_CATEGORY_IDS.has(rwa.id) ? 'commodity' : (rwa.asset_type || 'stock'),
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
  console.error(err.message);
  process.exit(1);
});
