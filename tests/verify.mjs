import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS } from '../lib/assets.mjs';
import { getAbsorptionData, isValidSolanaMint } from '../lib/engine.mjs';
import { escSvg, renderCardSvg, renderErrorSvg } from '../lib/card.mjs';
import { createAppServer } from '../server.mjs';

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
    if (['.git', 'node_modules', '.vercel', 'Coingecko API', '.agents', 'frontend'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await scanFiles(full, exts, out);
    else if (exts.includes(path.extname(e.name))) out.push(full);
  }
  return out;
}

async function main() {
  const apiKey = await loadApiKey();
  process.env.COINGECKO_API_KEY = apiKey;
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

  // 2. Singleflight concurrent coalescing (10 concurrent calls -> identical object reference)
  const batch = await Promise.all(Array.from({ length: 10 }, () => getAbsorptionData(apiKey)));
  for (const res of batch) assert.strictEqual(res, batch[0], 'Singleflight failed to coalesce');
  const data = batch[0];
  passed++;

  // 3. Fail-closed feed check: ZERO $0.00 ghost prices
  const zeroPriceAssets = data.assets.filter((a) => !(a.priceUsd > 0));
  assert.equal(zeroPriceAssets.length, 0, `Found zero-price assets: ${zeroPriceAssets.map((a) => a.ticker).join(',')}`);
  passed++;

  // 4. Exact cent-level sum parity & circulating market-cap reconciliation
  const toCents = (v) => Math.round(v * 100);
  const sumSolVol = data.assets.reduce((s, a) => s + a.solanaVolume24hUsd, 0);
  const sumSolMcap = data.assets.reduce((s, a) => s + a.solanaMarketCapUsd, 0);
  const sumIssMcap = data.issuerBreakdown.reduce((s, i) => s + i.marketCapUsd, 0);
  assert.strictEqual(toCents(sumSolVol), toCents(data.global.totalSolanaVolume24hUsd), 'Solana 24h vol cent parity mismatch');
  assert.strictEqual(toCents(sumSolMcap), toCents(data.global.totalSolanaMarketCapUsd), 'Solana Mcap cent parity mismatch');
  assert.strictEqual(toCents(sumIssMcap), toCents(data.global.totalSolanaMarketCapUsd), 'Issuer breakdown Mcap cent parity mismatch');
  const tied100 = data.assets.filter((a) => a.stockAbsorptionPct >= 99.99).length;
  assert.ok(tied100 < data.assets.length * 0.1, `Excessive 100% Mcap ties (${tied100}/${data.assets.length}), FDV inflation regression`);
  passed++;

  // 5. Zero hardcoded TradFi numbers & live CoinGecko global RWA universe parity
  assert.ok(
    ASSETS.every((a) => a.realWorldMarketCapUsd === undefined),
    'Static realWorldMarketCapUsd must not exist in lib/assets.mjs'
  );
  assert.ok(data.global.universeAssetCount >= 900, `Expected >=900 CoinGecko global RWAs, got ${data.global.universeAssetCount}`);
  assert.ok(data.global.realWorldRegistryCount >= data.global.universeAssetCount, 'Real-world registry count < tokenized count');
  assert.ok(
    data.global.universeMarketCapUsd >= data.global.totalIssuedMarketCapUsd,
    'CoinGecko universe Mcap < tracked cohort Mcap'
  );
  assert.ok(
    data.global.universeVolume24hUsd >= data.global.totalGlobalVolume24hUsd,
    'CoinGecko universe Vol < tracked cohort Vol'
  );
  passed++;

  // 6. SVG Card integrity across ALL RWAs (zero "TradFi $0", valid attribution)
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

  // 7. XML/SVG XSS escaping on error & arbitrary input
  const xssPayload = '<script>alert("xss")</script>"\'&';
  const errSvg = renderErrorSvg(xssPayload);
  assert.ok(!errSvg.includes('<script>'), 'Unescaped <script> in renderErrorSvg');
  assert.ok(escSvg(xssPayload).includes('&lt;script&gt;'), 'escSvg failed to escape tags');
  passed++;

  // 8–10. Live HTTP server hardening (405, 400, 404, URIError, Path Traversal, CSP)
  const srv = createAppServer();
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    // 8. HTTP 405 Method Not Allowed & no-store on errors
    const rPost = await fetch(`${base}/api/rwa`, { method: 'POST', body: '{}' });
    assert.equal(rPost.status, 405, `Expected 405 on POST /api/rwa, got ${rPost.status}`);
    assert.ok(rPost.headers.get('allow')?.includes('GET'), 'Missing Allow header on 405');
    assert.equal(rPost.headers.get('cache-control'), 'no-store', '405 must set Cache-Control: no-store');
    passed++;

    // 9. Query validation 400 & 404 on /api/card.svg (never cached)
    const rBadMode = await fetch(`${base}/api/card.svg?mode=evil`);
    assert.equal(rBadMode.status, 400, 'Expected 400 on invalid mode');
    assert.equal(rBadMode.headers.get('cache-control'), 'no-store', '400 must set Cache-Control: no-store');
    const rBadAsset = await fetch(`${base}/api/card.svg?asset=${encodeURIComponent('<script>')}`);
    assert.equal(rBadAsset.status, 400, 'Expected 400 on invalid asset chars');
    const rMissingAsset = await fetch(`${base}/api/card.svg?asset=nonexistent_rwa_999`);
    assert.equal(rMissingAsset.status, 404, 'Expected 404 on unknown asset');
    assert.equal(rMissingAsset.headers.get('cache-control'), 'no-store', '404 must set Cache-Control: no-store');
    const rHeadErr = await fetch(`${base}/api/card.svg?mode=evil`, { method: 'HEAD' });
    assert.equal(rHeadErr.status, 400);
    assert.equal((await rHeadErr.text()).length, 0, 'HEAD error must not send body');
    passed++;

    // 10. Malformed URI -> 400, Path Traversal -> 403/404, Security/CSP headers
    const rBadUri = await fetch(`${base}/%E0%A4%A`);
    assert.equal(rBadUri.status, 400, `Expected 400 on malformed URI, got ${rBadUri.status}`);
    const rTraversal = await fetch(`${base}/..%2fpackage.json`);
    assert.ok([403, 404].includes(rTraversal.status), `Traversal returned ${rTraversal.status}`);
    const rHome = await fetch(`${base}/`);
    assert.equal(rHome.status, 200);
    const homeCsp = rHome.headers.get('content-security-policy') || '';
    assert.ok(homeCsp.includes("script-src 'self'"), 'Missing strict script-src CSP');
    assert.ok(!homeCsp.includes('unsafe-inline'), 'CSP must not allow unsafe-inline');
    assert.equal(rHome.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(rHome.headers.get('x-frame-options'), 'DENY');
    passed++;
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }

  // 11. Frontend clickable CoinGecko attribution & zero-unsafe-inline CSP/XSS hygiene
  const indexHtml = await fs.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cgLinks = indexHtml.match(/href="https:\/\/www\.coingecko\.com\/en\/api"/g) || [];
  assert.ok(cgLinks.length >= 2, `Expected >=2 clickable CoinGecko API links, got ${cgLinks.length}`);
  assert.ok(!indexHtml.includes('style="'), 'Inline style= attribute in index.html violates strict CSP');
  const appJs = await fs.readFile(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(!appJs.includes('onerror='), 'Inline onerror= violates strict CSP');
  assert.ok(!appJs.includes('style="'), 'Inline style= attribute in app.js violates strict CSP');
  assert.ok(appJs.includes('function escHtml('), 'Missing escHtml sanitizer in app.js');
  passed++;

  // 12. Zero secret leaks & valid .env.example
  const envExample = await fs.readFile(path.join(ROOT, '.env.example'), 'utf8');
  assert.ok(envExample.includes('COINGECKO_API_KEY='), 'Missing COINGECKO_API_KEY in .env.example');
  const files = await scanFiles(ROOT, ['.js', '.mjs', '.html', '.css', '.json', '.md', '.example']);
  for (const f of files) {
    const content = await fs.readFile(f, 'utf8');
    assert.ok(!content.includes(apiKey), `API key leaked in ${f}`);
  }
  passed++;

  // 13. Fail-closed price liquidity gate & prose methodology
  const deadPoolPriced = data.assets.filter(
    (a) => a.issuedMarketCapUsd === 0 && a.solanaLiquidityUsd < 1_000 && a.priceUsd > 0
  );
  assert.equal(deadPoolPriced.length, 0, `Found dead-pool priced assets: ${deadPoolPriced.map((a) => a.ticker).join(',')}`);
  assert.ok(!data.methodology.includes('volume24hUsd >'), 'Methodology must be editorial prose, not raw code');
  passed++;

  // 14. Solana-Native flag consistency & coverage telemetry
  for (const a of data.assets) {
    assert.strictEqual(a.solanaNative, a.stockAbsorptionPct >= 99.99, `solanaNative mismatch for ${a.ticker}`);
  }
  assert.ok(data.global.coverage?.onchainBatchesOk >= Math.ceil(data.global.coverage.onchainBatchesTotal * 0.9), 'Onchain batch coverage below 90%');
  const vercelCfg = await fs.readFile(path.join(ROOT, 'vercel.json'), 'utf8');
  assert.ok(!vercelCfg.includes('s-maxage=300'), 'vercel.json must not force s-maxage on /api/* errors');
  assert.ok(!vercelCfg.includes('unsafe-inline'), 'vercel.json CSP must not allow unsafe-inline');
  passed++;

  // 15. Exact 32-byte Base58 Solana PublicKey decoder (positive & negative cases)
  for (const a of data.assets) {
    for (const iss of a.issuers) {
      assert.ok(isValidSolanaMint(iss.mint), `Invalid 32-byte Base58 mint for ${a.ticker}: ${iss.mint}`);
    }
  }
  assert.equal(isValidSolanaMint('not-a-valid-mint'), false);
  assert.equal(isValidSolanaMint('0OIl'.repeat(10)), false);
  assert.equal(isValidSolanaMint('1'.repeat(31)), false);
  assert.equal(isValidSolanaMint('1'.repeat(33)), false);
  passed++;

  // 16. Direct Solana mainnet-beta RPC telemetry & dynamic decimals check
  assert.equal(data.global.solanaRpc?.cluster, 'mainnet-beta', 'Expected mainnet-beta cluster metadata');
  const rpcVerifiedIssuers = data.assets.flatMap((a) => a.issuers).filter((i) => i.rpcVerified);
  if (data.global.solanaRpc?.rpcVerified) {
    assert.ok(rpcVerifiedIssuers.length > 0, 'rpcVerified true but 0 issuers tagged');
    for (const iss of rpcVerifiedIssuers) {
      assert.ok(['SPL Token', 'Token-2022', 'SPL'].includes(iss.tokenProgram), `Unexpected tokenProgram ${iss.tokenProgram}`);
      assert.ok(Number.isInteger(iss.decimals) && iss.decimals >= 0 && iss.decimals <= 18, `Invalid decimals ${iss.decimals}`);
    }
  }
  passed++;

  console.log(
    `VERIFY_PASS (${passed}/16): assets=${data.assets.length} mints=${totalMints} universe=${data.global.universeAssetCount} rpcVerified=${rpcVerifiedIssuers.length} zeroPrices=0 tied100=${tied100} solVol=$${(data.global.totalSolanaVolume24hUsd / 1e6).toFixed(2)}M solCircMcap=$${(data.global.totalSolanaMarketCapUsd / 1e6).toFixed(2)}M leaks=0`
  );
}

main().catch((err) => {
  console.error('VERIFY_FAIL:', err);
  process.exit(1);
});
