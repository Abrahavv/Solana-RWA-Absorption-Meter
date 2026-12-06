import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS } from '../lib/assets.mjs';
import { getAbsorptionData } from '../lib/engine.mjs';
import { renderCardSvg } from '../lib/card.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function loadApiKey() {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY;
  const raw = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
  const m = raw.match(/^\s*COINGECKO_API_KEY\s*=\s*(.+)\s*$/m);
  if (!m) throw new Error('COINGECKO_API_KEY missing in .env');
  return m[1].trim().replace(/^['"]|['"]$/g, '');
}

async function scanFiles(dir, exts, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (['.git', 'node_modules', '.vercel', 'Coingecko API'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await scanFiles(full, exts, out);
    else if (exts.includes(path.extname(e.name))) out.push(full);
  }
  return out;
}

async function main() {
  const apiKey = await loadApiKey();
  let passed = 0;

  // 1. Catalog integrity
  assert.ok(ASSETS.length >= 90, `Expected >=90 RWAs, got ${ASSETS.length}`);
  const totalMints = ASSETS.reduce((s, a) => s + a.solanaIssuers.length, 0);
  assert.ok(totalMints >= 200, `Expected >=200 SPL mints, got ${totalMints}`);
  const aapl = ASSETS.find((a) => a.ticker === 'AAPL');
  assert.ok(
    aapl?.solanaIssuers.some((i) => i.mint === 'AAPLEDt8RpzPgXyhvFzkMBofvFSQw9gpeMCoUdPdLnB8'),
    'Backpack AAPL mint missing'
  );
  passed++;

  // 2. Singleflight concurrent coalescing (10 concurrent calls -> same payload ref)
  const batch = await Promise.all(Array.from({ length: 10 }, () => getAbsorptionData(apiKey)));
  for (const res of batch) assert.strictEqual(res, batch[0], 'Singleflight failed to coalesce');
  const data = batch[0];
  passed++;

  // 3. Live data invariants
  assert.equal(data.assets.length, ASSETS.length);
  assert.ok(data.global.totalSolanaVolume24hUsd > 1_000_000, 'Expected >$1M Solana 24h vol');
  assert.ok(data.global.totalSolanaLiquidityUsd > 1_000_000, 'Expected >$1M Solana DEX liquidity');
  assert.ok(data.global.totalSolanaMarketCapUsd > 10_000_000, 'Expected >$10M Solana Mcap');
  assert.ok(data.issuerBreakdown.length >= 4, 'Expected >=4 issuers in breakdown');
  assert.ok(data.headline.length > 40, 'Headline too short');
  assert.ok(data.headlineStock && data.headlineStock.length > 40, 'Stock headline missing');
  passed++;

  // 4. SVG Card integrity across ALL 91 RWAs (zero "TradFi $0", valid attribution)
  for (const mode of ['flow', 'stock']) {
    const gSvg = renderCardSvg(data, null, mode);
    assert.ok(gSvg.startsWith('<svg '), `Invalid global SVG (${mode})`);
    assert.ok(gSvg.includes('Data powered by CoinGecko API'), `Missing CG attribution (${mode})`);
    assert.ok(gSvg.includes('TargetsFi'), `Missing TargetsFi (${mode})`);
  }
  for (const a of data.assets) {
    const svg = renderCardSvg(data, a.id, 'flow');
    assert.ok(svg.startsWith('<svg '), `Invalid SVG for ${a.id}`);
    assert.ok(!svg.includes('TradFi $0'), `Bug TradFi $0 found in ${a.id}`);
    assert.ok(svg.includes('Data powered by CoinGecko API'), `Missing CG attribution in ${a.id}`);
  }
  passed++;

  // 5. Zero secret leaks across repository code/public/docs
  const files = await scanFiles(ROOT, ['.js', '.mjs', '.html', '.css', '.json', '.md', '.example']);
  for (const f of files) {
    const content = await fs.readFile(f, 'utf8');
    assert.ok(!content.includes(apiKey), `API key leaked in ${f}`);
  }
  passed++;

  console.log(
    `VERIFY_PASS (${passed}/5): assets=${data.assets.length} mints=${totalMints} solVol=$${(data.global.totalSolanaVolume24hUsd / 1e6).toFixed(2)}M solMcap=$${(data.global.totalSolanaMarketCapUsd / 1e9).toFixed(2)}B leaks=0`
  );
}

main().catch((err) => {
  console.error('VERIFY_FAIL:', err.message);
  process.exit(1);
});
