import { ASSETS } from './assets.mjs';

const CG_BASE = 'https://pro-api.coingecko.com/api/v3';
const DEFAULT_SOLANA_RPC = 'https://api.mainnet-beta.solana.com';
const SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const TTL_MS = 300_000;
const STALE_COOLDOWN_MS = 30_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Map([...BASE58_ALPHABET].map((ch, idx) => [ch, BigInt(idx)]));
const MIN_BATCH_COVERAGE = 0.9;
const MIN_PAGE_COVERAGE = 0.85;

let cache = { ts: 0, data: null, retryAfterTs: 0 };
let inFlight = null;

// Exact 32-byte Ed25519 Solana PublicKey Base58 verification (zero dependencies)
export function isValidSolanaMint(addr) {
  if (typeof addr !== 'string' || addr.length < 32 || addr.length > 44) return false;
  let value = 0n;
  for (const ch of addr) {
    const digit = BASE58_MAP.get(ch);
    if (digit === undefined) return false;
    value = value * 58n + digit;
  }
  let leadingZeros = 0;
  for (const ch of addr) {
    if (ch === '1') leadingZeros++;
    else break;
  }
  const hex = value === 0n ? '' : value.toString(16);
  const byteLen = leadingZeros + Math.ceil(hex.length / 2);
  return byteLen === 32;
}

function toCentsBigInt(usd) {
  if (!Number.isFinite(usd) || usd <= 0) return 0n;
  return BigInt(Math.round(usd * 100));
}

function centsToUsd(cents) {
  return Number(cents) / 100;
}

function formatBigIntDecimal(rawStr, decimals) {
  if (typeof rawStr !== 'string' || !/^\d+$/.test(rawStr) || !Number.isInteger(decimals) || decimals < 0) return 0;
  const raw = BigInt(rawStr);
  if (decimals === 0) return Number(raw);
  const factor = 10n ** BigInt(decimals);
  const whole = raw / factor;
  const frac = (raw % factor).toString().padStart(decimals, '0').slice(0, 6);
  return Number(`${whole}.${frac}`);
}

async function verifySolanaMintsRpc(mints) {
  const rpcUrl = process.env.SOLANA_RPC_URL || DEFAULT_SOLANA_RPC;
  const rpcMap = new Map();
  const target = mints.filter(isValidSolanaMint).slice(0, 30);
  if (target.length === 0) return { rpcMap, rpcVerified: false, cluster: 'mainnet-beta' };
  try {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getMultipleAccounts',
        params: [target, { encoding: 'jsonParsed', commitment: 'confirmed' }],
      }),
      signal: AbortSignal.timeout(4_500),
    });
    if (!res.ok) return { rpcMap, rpcVerified: false, cluster: 'mainnet-beta' };
    const json = await res.json();
    const values = json?.result?.value;
    if (!Array.isArray(values)) return { rpcMap, rpcVerified: false, cluster: 'mainnet-beta' };
    for (let i = 0; i < target.length; i++) {
      const acct = values[i];
      const info = acct?.data?.parsed?.info;
      if (!acct || !info) continue;
      const decimals = Number(info.decimals);
      const owner = acct.owner || '';
      const tokenProgram = owner === TOKEN_2022_PROGRAM
        ? 'Token-2022'
        : owner === SPL_TOKEN_PROGRAM
          ? 'SPL Token'
          : 'SPL';
      rpcMap.set(target[i], {
        tokenProgram,
        decimals: Number.isInteger(decimals) ? decimals : null,
        rpcSupply: typeof info.supply === 'string' && Number.isInteger(decimals)
          ? formatBigIntDecimal(info.supply, decimals)
          : null,
      });
    }
    return { rpcMap, rpcVerified: rpcMap.size > 0, cluster: 'mainnet-beta' };
  } catch {
    return { rpcMap, rpcVerified: false, cluster: 'mainnet-beta' };
  }
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function downsample(arr, maxPoints = 24) {
  if (!Array.isArray(arr) || arr.length === 0) return [];
  if (arr.length <= maxPoints) return arr.map((x) => num(x));
  const step = (arr.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, i) => num(arr[Math.round(i * step)]));
}

function pctDelta7d(rawSeries) {
  if (!Array.isArray(rawSeries) || rawSeries.length < 2) return 0;
  const first = num(rawSeries[0]);
  const last = num(rawSeries[rawSeries.length - 1]);
  return first > 0 ? ((last - first) / first) * 100 : 0;
}

async function fetchJson(url, opts = {}, maxAttempts = 3) {
  let lastStatus = 0;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(12_000) });
      if (res.ok) return await res.json();
      lastStatus = res.status;
      if (!RETRYABLE_STATUS.has(res.status) || attempt === maxAttempts - 1) {
        const err = new Error(`Upstream API returned HTTP ${res.status}`);
        err.nonRetryable = !RETRYABLE_STATUS.has(res.status);
        throw err;
      }
      const retryHeader = Number(res.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryHeader) && retryHeader > 0
        ? Math.min(retryHeader * 1000, 4000)
        : 350 * (2 ** attempt) + Math.floor(Math.random() * 120);
      await sleep(waitMs);
    } catch (err) {
      if (err?.nonRetryable || attempt === maxAttempts - 1) {
        throw new Error(lastStatus ? `Upstream API returned HTTP ${lastStatus}` : 'Upstream API request timed out');
      }
      await sleep(350 * (2 ** attempt));
    }
  }
  throw new Error('Upstream API unavailable');
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function fetchAllRwaMarkets(targetIds, headers) {
  const rwaMap = new Map();
  const pageNums = [1, 2, 3, 4, 5, 6];
  const [listRes, ...results] = await Promise.allSettled([
    fetchJson(`${CG_BASE}/rwas/list`, { headers }),
    ...pageNums.map((page) =>
      fetchJson(
        `${CG_BASE}/rwas/markets?per_page=250&page=${page}&sparkline=true`,
        { headers }
      )
    ),
  ]);
  const rwaList = listRes.status === 'fulfilled' && Array.isArray(listRes.value) ? listRes.value : [];
  let okPages = 0;
  let lastPageCount = 0;
  for (let idx = 0; idx < results.length; idx++) {
    const r = results[idx];
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
    okPages++;
    if (idx === results.length - 1) lastPageCount = r.value.length;
    for (const item of r.value) {
      if (item?.id && !rwaMap.has(item.id)) rwaMap.set(item.id, item);
    }
  }
  if (okPages / pageNums.length < MIN_PAGE_COVERAGE) {
    throw new Error(`RWA markets feed degraded (${okPages}/${pageNums.length} pages)`);
  }

  // Continue paginating if CoinGecko universe grows beyond 1,500 RWAs
  let totalPagesQueried = pageNums.length;
  if (lastPageCount === 250) {
    for (let page = pageNums.length + 1; page <= 12; page++) {
      totalPagesQueried++;
      const rows = await fetchJson(
        `${CG_BASE}/rwas/markets?per_page=250&page=${page}&sparkline=true`,
        { headers }
      );
      okPages++;
      if (!Array.isArray(rows) || rows.length === 0) break;
      for (const item of rows) {
        if (item?.id && !rwaMap.has(item.id)) rwaMap.set(item.id, item);
      }
      if (rows.length < 250) break;
    }
  }

  // Backfill any target asset beyond paginated pages via explicit ids= batch
  const missingIds = targetIds.filter((id) => !rwaMap.has(id));
  if (missingIds.length > 0) {
    const extraResults = await Promise.allSettled(
      chunk(missingIds, 100).map((b) =>
        fetchJson(
          `${CG_BASE}/rwas/markets?ids=${encodeURIComponent(b.join(','))}&per_page=100&sparkline=true`,
          { headers }
        )
      )
    );
    for (const r of extraResults) {
      if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
      for (const item of r.value) {
        if (item?.id) rwaMap.set(item.id, item);
      }
    }
  }

  return { rwaMap, rwaList, rwaPagesOk: okPages, rwaPagesTotal: totalPagesQueried };
}

async function fetchOnchainMulti(mints, headers) {
  const tokenMap = new Map();
  const poolMap = new Map();
  const validMints = mints.filter(isValidSolanaMint);
  const batches = chunk(validMints, 30);
  let okBatches = 0;
  for (const wave of chunk(batches, 6)) {
    const results = await Promise.allSettled(
      wave.map((b) =>
        fetchJson(`${CG_BASE}/onchain/networks/solana/tokens/multi/${b.join(',')}?include=top_pools`, { headers })
      )
    );
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      okBatches++;
      for (const t of r.value.data || []) {
        const addr = t?.attributes?.address;
        if (addr) tokenMap.set(addr, t);
      }
      for (const p of r.value.included || []) {
        if (p?.type === 'pool' && p?.id) poolMap.set(p.id, p);
      }
    }
  }
  if (batches.length === 0 || okBatches / batches.length < MIN_BATCH_COVERAGE) {
    throw new Error(`Solana onchain feed degraded (${okBatches}/${batches.length} batches)`);
  }
  return { tokenMap, poolMap, onchainBatchesOk: okBatches, onchainBatchesTotal: batches.length };
}

function formatCompact(n) {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function buildHeadline(globalAbsorptionPct, totalSolanaLiquidityUsd, totalSolanaMarketCapUsd, items, issuerBreakdown) {
  const active = items.filter((a) => !a.untapped && a.solanaVolume24hUsd >= 50_000);
  const volLeader = [...active].sort((a, b) => b.solanaVolume24hUsd - a.solanaVolume24hUsd)[0];
  const topIssuer = issuerBreakdown[0];
  const untapped = [...items].filter((a) => a.untapped && a.issuedMarketCapUsd > 0).sort((a, b) => b.issuedMarketCapUsd - a.issuedMarketCapUsd)[0];

  const leadPart = volLeader
    ? `${volLeader.ticker} leads Solana 24h flow (${formatCompact(volLeader.solanaVolume24hUsd)})`
    : 'Solana RWA liquidity is forming';
  const issuerPart = topIssuer
    ? `${topIssuer.issuer} drives ${topIssuer.volumeSharePct.toFixed(0)}% of Solana DEX volume`
    : `${formatCompact(totalSolanaLiquidityUsd)} total DEX liquidity`;
  const gapPart = untapped
    ? `${untapped.ticker} (${formatCompact(untapped.issuedMarketCapUsd)} global RWA) remains untapped on Solana`
    : `${items.length} RWAs tracked live`;

  return `Solana absorbs ${globalAbsorptionPct.toFixed(1)}% of tracked RWA 24h volume (${formatCompact(totalSolanaMarketCapUsd)} circulating onchain Mcap); ${leadPart} and ${issuerPart}, while ${gapPart}.`;
}

function buildStockHeadline(stockAbsorptionPct, totalSolanaLiquidityUsd, totalSolanaMarketCapUsd, items, issuerBreakdown) {
  const mcapLeader = [...items].sort((a, b) => b.solanaMarketCapUsd - a.solanaMarketCapUsd)[0];
  const byMcapIssuer = [...issuerBreakdown].sort((a, b) => b.marketCapUsd - a.marketCapUsd)[0];
  const untapped = [...items].filter((a) => a.untapped && a.issuedMarketCapUsd > 0).sort((a, b) => b.issuedMarketCapUsd - a.issuedMarketCapUsd)[0];

  const leadPart = mcapLeader
    ? `${mcapLeader.ticker} holds the largest Solana RWA stock (${formatCompact(mcapLeader.solanaMarketCapUsd)})`
    : 'Solana RWA supply is expanding';
  const issuerPart = byMcapIssuer
    ? `${byMcapIssuer.issuer} accounts for ${byMcapIssuer.mcapSharePct.toFixed(0)}% of Solana RWA market cap`
    : `${formatCompact(totalSolanaLiquidityUsd)} real DEX depth`;
  const gapPart = untapped
    ? `${untapped.ticker} (${formatCompact(untapped.issuedMarketCapUsd)} global RWA) remains untapped on Solana`
    : `${items.length} RWAs tracked onchain`;

  return `Solana captures ${stockAbsorptionPct.toFixed(1)}% of global tokenized RWA market cap (${formatCompact(totalSolanaMarketCapUsd)} circulating across SPL issuers); ${leadPart} and ${issuerPart}, while ${gapPart}.`;
}

export async function getAbsorptionData(apiKey) {
  const now = Date.now();
  if (cache.data && (now - cache.ts < TTL_MS || now < cache.retryAfterTs)) return cache.data;
  if (!apiKey) throw new Error('Server API key configuration missing');
  if (inFlight) return inFlight;

  inFlight = computeAbsorptionData(apiKey)
    .catch((err) => {
      // Fail-closed / stale-if-error with 30s cooldown to prevent upstream retry storms
      if (cache.data) {
        cache.retryAfterTs = Date.now() + STALE_COOLDOWN_MS;
        return cache.data;
      }
      throw err;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

async function computeAbsorptionData(apiKey) {
  const now = Date.now();
  const allIds = ASSETS.map((a) => a.id);
  const allMints = [...new Set(ASSETS.flatMap((a) => a.solanaIssuers.map((i) => i.mint)))];
  const cgHeaders = { 'x-cg-pro-api-key': apiKey };

  const [{ rwaMap, rwaList, rwaPagesOk, rwaPagesTotal }, onchain] = await Promise.all([
    fetchAllRwaMarkets(allIds, cgHeaders),
    fetchOnchainMulti(allMints, cgHeaders),
  ]);

  const { tokenMap, poolMap, onchainBatchesOk, onchainBatchesTotal } = onchain;
  const topActiveMints = [...tokenMap.entries()]
    .sort((a, b) => num(b[1]?.attributes?.total_reserve_in_usd, 0) - num(a[1]?.attributes?.total_reserve_in_usd, 0))
    .slice(0, 30)
    .map(([addr]) => addr);
  const { rpcMap, rpcVerified, cluster } = await verifySolanaMintsRpc(topActiveMints);
  const issuerTotals = new Map();

  const rawItems = ASSETS.map((asset) => {
    const rwa = rwaMap.get(asset.id);
    const md = rwa?.tokenized_market_data || {};
    const priceUsd = num(md.current_price, 0);
    const change24hPct = num(md.price_change_percentage_24h, 0);
    const issuedMarketCapUsd = num(md.market_cap, 0);
    const globalVolume24hUsd = num(md.total_volume, 0);

    const issuers = asset.solanaIssuers.map((iss) => {
      const tok = tokenMap.get(iss.mint);
      const attr = tok?.attributes || {};
      const topPoolRef = tok?.relationships?.top_pools?.data?.[0]?.id;
      const topPool = topPoolRef ? poolMap.get(topPoolRef) : null;
      const topPoolAddr = topPool?.attributes?.address || (topPoolRef ? topPoolRef.replace(/^solana_/, '') : null);
      const topPoolDex = topPool?.relationships?.dex?.data?.id || 'solana-dex';

      const onchainPrice = num(attr.price_usd, 0);
      const cgSupply = attr.normalized_total_supply ? num(attr.normalized_total_supply) : 0;
      const volume24hUsd = num(attr.volume_usd?.h24, 0);
      const liquidityUsd = num(attr.total_reserve_in_usd, 0);
      const refPrice = priceUsd > 0 ? priceUsd : (liquidityUsd >= 1_000 ? onchainPrice : 0);

      // True Solana circulating Mcap = min(SPL physical supply * global RWA ref price, CoinGecko circulating mcap)
      // Fail-closed: mints with <$1,000 DEX liquidity are pre-minted/untraded vaults (cannot claim multi-chain CEX/ETH mcap)
      const hasSolanaMarket = liquidityUsd >= 1_000;
      const splSupplyUsd = cgSupply > 0 && refPrice > 0 ? cgSupply * refPrice : 0;
      const reportedCircMcap = num(attr.market_cap_usd, 0);
      let marketCapUsd = 0;
      if (hasSolanaMarket) {
        if (splSupplyUsd > 0 && reportedCircMcap > 0) {
          marketCapUsd = Math.min(splSupplyUsd, reportedCircMcap);
        } else if (splSupplyUsd > 0) {
          marketCapUsd = splSupplyUsd;
        } else if (reportedCircMcap > 0) {
          marketCapUsd = reportedCircMcap;
        }
      }
      if (issuedMarketCapUsd > 0) {
        marketCapUsd = Math.min(marketCapUsd, issuedMarketCapUsd);
      }

      const rpcMeta = rpcMap.get(iss.mint) || null;
      return {
        issuer: iss.issuer,
        symbol: iss.symbol,
        mint: iss.mint,
        volume24hUsd,
        liquidityUsd,
        marketCapUsd,
        supply: rpcMeta?.rpcSupply ?? cgSupply,
        decimals: rpcMeta?.decimals ?? null,
        tokenProgram: rpcMeta?.tokenProgram ?? null,
        rpcVerified: Boolean(rpcMeta),
        solscanUrl: isValidSolanaMint(iss.mint) ? `https://solscan.io/token/${iss.mint}` : null,
        topPoolAddress: topPoolAddr,
        topPoolDex,
        topPoolUrl: topPoolAddr ? `https://www.geckoterminal.com/solana/pools/${topPoolAddr}` : null,
      };
    });

    const primaryIssuer = [...issuers].sort((a, b) => b.liquidityUsd - a.liquidityUsd)[0] || issuers[0];
    const solanaVolume24hUsd = issuers.reduce((s, x) => s + x.volume24hUsd, 0);
    const solanaLiquidityUsd = issuers.reduce((s, x) => s + x.liquidityUsd, 0);
    const rawSolanaMcapSum = issuers.reduce((s, x) => s + x.marketCapUsd, 0);

    const primaryOnchainPrice = primaryIssuer.liquidityUsd >= 1_000
      ? num(tokenMap.get(primaryIssuer.mint)?.attributes?.price_usd, 0)
      : 0;
    const effectivePrice = priceUsd || primaryOnchainPrice;
    const hasGlobalMcap = issuedMarketCapUsd > 0;
    const hasGlobalVol = globalVolume24hUsd > 0;
    const effectiveIssuedMcap = hasGlobalMcap ? issuedMarketCapUsd : rawSolanaMcapSum;
    const solanaMarketCapUsd = effectiveIssuedMcap > 0 ? Math.min(rawSolanaMcapSum, effectiveIssuedMcap) : rawSolanaMcapSum;
    const effectiveGlobalVol = Math.max(globalVolume24hUsd, solanaVolume24hUsd);

    // Scale per-issuer mcap proportionally in exact integer cents so sum(issuers) === asset === global ($0.00 drift)
    const scaleFactor = rawSolanaMcapSum > 0 ? solanaMarketCapUsd / rawSolanaMcapSum : 1;
    let exactItemMcapCents = 0n;
    for (const iss of issuers) {
      const issCents = toCentsBigInt(iss.marketCapUsd * scaleFactor);
      iss.marketCapUsd = centsToUsd(issCents);
      iss.volume24hUsd = centsToUsd(toCentsBigInt(iss.volume24hUsd));
      iss.liquidityUsd = centsToUsd(toCentsBigInt(iss.liquidityUsd));
      exactItemMcapCents += issCents;
    }
    const exactSolanaMcapUsd = centsToUsd(exactItemMcapCents);
    const exactSolanaVolUsd = centsToUsd(issuers.reduce((s, x) => s + toCentsBigInt(x.volume24hUsd), 0n));
    const exactSolanaLiqUsd = centsToUsd(issuers.reduce((s, x) => s + toCentsBigInt(x.liquidityUsd), 0n));

    const rawSparkline = md.sparkline_in_7d?.price;
    const trend7dPct = pctDelta7d(rawSparkline);
    const sparkline7d = downsample(rawSparkline, 24);

    // Fail-closed share: require reported global feed so missing CoinGecko global data never inflates to 100% / Solana-Native
    const absorptionPct = hasGlobalVol && effectiveGlobalVol > 0
      ? Math.min(100, (solanaVolume24hUsd / effectiveGlobalVol) * 100)
      : 0;
    const stockAbsorptionPct = hasGlobalMcap && effectiveIssuedMcap > 0
      ? Math.min(100, (solanaMarketCapUsd / effectiveIssuedMcap) * 100)
      : 0;
    const depthRatioPct = effectiveIssuedMcap > 0
      ? (solanaLiquidityUsd / effectiveIssuedMcap) * 100
      : 0;

    const untapped =
      solanaVolume24hUsd < 5_000 &&
      solanaLiquidityUsd < 50_000 &&
      absorptionPct < 5 &&
      stockAbsorptionPct < 5;

    const solanaNative = hasGlobalMcap && stockAbsorptionPct >= 99.99;

    return {
      id: asset.id,
      ticker: asset.ticker,
      name: asset.name,
      category: asset.category,
      image: rwa?.image || tokenMap.get(primaryIssuer.mint)?.attributes?.image_url || null,
      solanaSymbol: primaryIssuer.symbol,
      solanaMint: primaryIssuer.mint,
      solscanUrl: primaryIssuer.solscanUrl,
      topPoolAddress: primaryIssuer.topPoolAddress,
      topPoolDex: primaryIssuer.topPoolDex,
      topPoolUrl: primaryIssuer.topPoolUrl,
      priceUsd: effectivePrice,
      change24hPct,
      trend7dPct,
      sparkline7d,
      issuedMarketCapUsd: effectiveIssuedMcap,
      globalVolume24hUsd: effectiveGlobalVol,
      solanaMarketCapUsd: exactSolanaMcapUsd,
      solanaVolume24hUsd: exactSolanaVolUsd,
      solanaLiquidityUsd: exactSolanaLiqUsd,
      absorptionPct,
      stockAbsorptionPct,
      depthRatioPct,
      untapped,
      solanaNative,
      issuers,
    };
  });

  // Fail-closed: drop any dead/delisted feed with $0 price or both $0 global mcap and <$1,000 Solana liquidity
  const items = rawItems.filter((a) => a.priceUsd > 0 && (a.issuedMarketCapUsd > 0 || a.solanaLiquidityUsd >= 1_000));
  if (items.length === 0) throw new Error('No valid RWA market feeds returned');

  // Accumulate issuer totals in exact BigInt cents post-filter so sum(issuerBreakdown) === global totals ($0.00 drift)
  for (const item of items) {
    for (const iss of item.issuers) {
      if (!issuerTotals.has(iss.issuer)) {
        issuerTotals.set(iss.issuer, {
          issuer: iss.issuer,
          volCents: 0n,
          liqCents: 0n,
          mcapCents: 0n,
          activeMints: 0,
        });
      }
      const agg = issuerTotals.get(iss.issuer);
      agg.volCents += toCentsBigInt(iss.volume24hUsd);
      agg.liqCents += toCentsBigInt(iss.liquidityUsd);
      agg.mcapCents += toCentsBigInt(iss.marketCapUsd);
      if (iss.volume24hUsd > 0 || iss.liquidityUsd > 0 || iss.marketCapUsd > 0) agg.activeMints += 1;
    }
  }

  items.sort((a, b) => b.solanaVolume24hUsd - a.solanaVolume24hUsd || b.solanaLiquidityUsd - a.solanaLiquidityUsd);

  const totalSolanaVolume24hUsd = centsToUsd(items.reduce((s, x) => s + toCentsBigInt(x.solanaVolume24hUsd), 0n));
  const totalGlobalVolume24hUsd = centsToUsd(items.reduce((s, x) => s + toCentsBigInt(x.globalVolume24hUsd), 0n));
  const totalSolanaLiquidityUsd = centsToUsd(items.reduce((s, x) => s + toCentsBigInt(x.solanaLiquidityUsd), 0n));
  const totalIssuedMarketCapUsd = centsToUsd(items.reduce((s, x) => s + toCentsBigInt(x.issuedMarketCapUsd), 0n));
  const totalSolanaMarketCapUsd = centsToUsd(items.reduce((s, x) => s + toCentsBigInt(x.solanaMarketCapUsd), 0n));

  // 100% Live CoinGecko Global Tokenized RWA Universe (all ~1,095 RWAs across Ethereum, Solana, L2s & CEXs)
  const trackedSet = new Set(items.map((x) => x.id));
  let rawUniverseMcap = 0;
  let rawUniverseVol = 0;
  const nonSolanaCandidates = [];
  for (const r of rwaMap.values()) {
    const m = num(r?.tokenized_market_data?.market_cap, 0);
    const v = num(r?.tokenized_market_data?.total_volume, 0);
    rawUniverseMcap += m;
    rawUniverseVol += v;
    if (!trackedSet.has(r.id) && m > 0) {
      nonSolanaCandidates.push({
        id: r.id,
        ticker: String(r.symbol || '').toUpperCase(),
        name: r.name,
        category: r.asset_type || 'stock',
        marketCapUsd: m,
        volume24hUsd: v,
      });
    }
  }
  const universeAssetCount = rwaMap.size;
  const realWorldRegistryCount = Math.max(rwaList.length, universeAssetCount);
  const untokenizedRegistryCount = Math.max(0, realWorldRegistryCount - universeAssetCount);
  const registryTokenizedPct = realWorldRegistryCount > 0 ? (universeAssetCount / realWorldRegistryCount) * 100 : 0;
  const solanaAssetsOfTokenizedPct = universeAssetCount > 0 ? (items.length / universeAssetCount) * 100 : 0;
  const universeMarketCapUsd = Math.max(rawUniverseMcap, totalIssuedMarketCapUsd);
  const universeVolume24hUsd = Math.max(rawUniverseVol, totalGlobalVolume24hUsd);
  const nonSolanaUniverseMcapUsd = Math.max(0, universeMarketCapUsd - totalIssuedMarketCapUsd);
  const solanaCohortOfUniversePct = universeMarketCapUsd > 0
    ? Math.min(100, (totalIssuedMarketCapUsd / universeMarketCapUsd) * 100)
    : 0;
  const topNonSolanaRwas = nonSolanaCandidates
    .sort((a, b) => b.marketCapUsd - a.marketCapUsd)
    .slice(0, 5);

  const globalAbsorptionPct = totalGlobalVolume24hUsd > 0
    ? Math.min(100, (totalSolanaVolume24hUsd / totalGlobalVolume24hUsd) * 100)
    : 0;
  const stockAbsorptionPct = totalIssuedMarketCapUsd > 0
    ? Math.min(100, (totalSolanaMarketCapUsd / totalIssuedMarketCapUsd) * 100)
    : 0;
  const universeAbsorptionPct = universeVolume24hUsd > 0
    ? Math.min(100, (totalSolanaVolume24hUsd / universeVolume24hUsd) * 100)
    : 0;
  const universeStockAbsorptionPct = universeMarketCapUsd > 0
    ? Math.min(100, (totalSolanaMarketCapUsd / universeMarketCapUsd) * 100)
    : 0;
  const globalDepthRatioPct = totalIssuedMarketCapUsd > 0
    ? (totalSolanaLiquidityUsd / totalIssuedMarketCapUsd) * 100
    : 0;

  const issuerBreakdown = [...issuerTotals.values()]
    .map((x) => {
      const volume24hUsd = centsToUsd(x.volCents);
      const liquidityUsd = centsToUsd(x.liqCents);
      const marketCapUsd = centsToUsd(x.mcapCents);
      return {
        issuer: x.issuer,
        volume24hUsd,
        liquidityUsd,
        marketCapUsd,
        activeMints: x.activeMints,
        volumeSharePct: totalSolanaVolume24hUsd > 0 ? (volume24hUsd / totalSolanaVolume24hUsd) * 100 : 0,
        mcapSharePct: totalSolanaMarketCapUsd > 0 ? (marketCapUsd / totalSolanaMarketCapUsd) * 100 : 0,
        liqSharePct: totalSolanaLiquidityUsd > 0 ? (liquidityUsd / totalSolanaLiquidityUsd) * 100 : 0,
      };
    })
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd || b.liquidityUsd - a.liquidityUsd);

  const activeIssuersCount = issuerBreakdown.reduce((s, x) => s + x.activeMints, 0);

  // Live 3-card Pulse telemetry (100% real CoinGecko data, zero synthetic points)
  const liquidPool = items.filter((a) => a.solanaVolume24hUsd >= 10_000 || a.solanaLiquidityUsd >= 50_000);
  const mostActive = [...liquidPool]
    .sort((a, b) => b.solanaVolume24hUsd - a.solanaVolume24hUsd)
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      ticker: a.ticker,
      name: a.name,
      image: a.image,
      priceUsd: a.priceUsd,
      change24hPct: a.change24hPct,
      solanaVolume24hUsd: a.solanaVolume24hUsd,
    }));

  const topMomentum = [...liquidPool]
    .sort((a, b) => b.change24hPct - a.change24hPct)
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      ticker: a.ticker,
      name: a.name,
      image: a.image,
      priceUsd: a.priceUsd,
      change24hPct: a.change24hPct,
      solanaVolume24hUsd: a.solanaVolume24hUsd,
    }));

  const weightedChange24hPct = totalSolanaVolume24hUsd > 0
    ? items.reduce((s, a) => s + a.change24hPct * a.solanaVolume24hUsd, 0) / totalSolanaVolume24hUsd
    : 0;

  // 24-point volume-weighted 7D basket index trajectory from live sparkline7d arrays
  const sparkSources = items.filter((a) => a.sparkline7d.length === 24 && a.sparkline7d[0] > 0 && a.solanaVolume24hUsd > 0);
  const sparkWeightSum = sparkSources.reduce((s, a) => s + a.solanaVolume24hUsd, 0);
  const basketSeries7d = sparkWeightSum > 0
    ? Array.from({ length: 24 }, (_, idx) => {
        const idxVal = sparkSources.reduce(
          (s, a) => s + ((a.sparkline7d[idx] / a.sparkline7d[0]) * 100) * a.solanaVolume24hUsd,
          0
        ) / sparkWeightSum;
        return Number(idxVal.toFixed(3));
      })
    : [];

  const payload = {
    updatedAt: new Date().toISOString(),
    global: {
      absorptionPct: globalAbsorptionPct,
      otherChainsPct: Math.max(0, 100 - globalAbsorptionPct),
      stockAbsorptionPct,
      otherChainsStockPct: Math.max(0, 100 - stockAbsorptionPct),
      universeAbsorptionPct,
      universeStockAbsorptionPct,
      solanaCohortOfUniversePct,
      totalSolanaVolume24hUsd,
      totalGlobalVolume24hUsd,
      totalSolanaLiquidityUsd,
      totalSolanaMarketCapUsd,
      totalIssuedMarketCapUsd,
      universeMarketCapUsd,
      universeVolume24hUsd,
      universeAssetCount,
      realWorldRegistryCount,
      untokenizedRegistryCount,
      registryTokenizedPct,
      solanaAssetsOfTokenizedPct,
      nonSolanaUniverseMcapUsd,
      depthRatioPct: globalDepthRatioPct,
      activeIssuersCount,
      catalogMintsCount: allMints.length,
      trackedCount: items.length,
      topNonSolanaRwas,
      coverage: {
        rwaPagesOk,
        rwaPagesTotal,
        onchainBatchesOk,
        onchainBatchesTotal,
        complete: rwaPagesOk === rwaPagesTotal && onchainBatchesOk === onchainBatchesTotal,
      },
      solanaRpc: {
        cluster,
        verifiedMintsCount: rpcMap.size,
        rpcVerified,
      },
    },
    pulse: {
      weightedChange24hPct,
      basketSeries7d,
      mostActive,
      topMomentum,
    },
    issuerBreakdown,
    methodology:
      `Live CoinGecko data for ${items.length} Solana-listed RWAs. ${activeIssuersCount} of ${allMints.length} cataloged SPL mints show live volume, liquidity, or market cap today (xStocks, Backpack Securities, Ondo, PreStocks, Securitize, Remora, Tether, Paxos), benchmarked against all ${universeAssetCount} CoinGecko global RWAs.`,
    headline: buildHeadline(globalAbsorptionPct, totalSolanaLiquidityUsd, totalSolanaMarketCapUsd, items, issuerBreakdown),
    headlineStock: buildStockHeadline(stockAbsorptionPct, totalSolanaLiquidityUsd, totalSolanaMarketCapUsd, items, issuerBreakdown),
    assets: items,
  };

  cache = { ts: now, data: payload, retryAfterTs: 0 };
  return payload;
}
