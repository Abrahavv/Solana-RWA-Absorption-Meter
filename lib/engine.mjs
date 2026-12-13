import { ASSETS } from './assets.mjs';

const CG_BASE = 'https://pro-api.coingecko.com/api/v3';
const TTL_MS = 300_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

let cache = { ts: 0, data: null };
let inFlight = null;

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
  for (const r of results) {
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
    okPages++;
    for (const item of r.value) {
      if (item?.id && !rwaMap.has(item.id)) rwaMap.set(item.id, item);
    }
  }
  if (okPages === 0) throw new Error('RWA markets feed unavailable');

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

  return { rwaMap, rwaList };
}

async function fetchOnchainMulti(mints, headers) {
  const tokenMap = new Map();
  const poolMap = new Map();
  const batches = chunk(mints, 30);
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
  if (okBatches === 0) throw new Error('Solana onchain feed unavailable');
  return { tokenMap, poolMap };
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
  if (cache.data && now - cache.ts < TTL_MS) return cache.data;
  if (!apiKey) throw new Error('Server API key configuration missing');
  if (inFlight) return inFlight;

  inFlight = computeAbsorptionData(apiKey)
    .catch((err) => {
      // Fail-closed / stale-if-error: serve last verified snapshot if upstream blips, never poison cache with zeros
      if (cache.data) return cache.data;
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

  const [{ rwaMap, rwaList }, onchain] = await Promise.all([
    fetchAllRwaMarkets(allIds, cgHeaders),
    fetchOnchainMulti(allMints, cgHeaders),
  ]);

  const { tokenMap, poolMap } = onchain;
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
        } else if (splSupplyUsd > 0 && (liquidityUsd >= 1_000 || volume24hUsd > 0)) {
          marketCapUsd = splSupplyUsd;
        } else if (reportedCircMcap > 0 && (liquidityUsd >= 1_000 || volume24hUsd > 0)) {
          marketCapUsd = reportedCircMcap;
        }
      }
      if (issuedMarketCapUsd > 0) {
        marketCapUsd = Math.min(marketCapUsd, issuedMarketCapUsd);
      }

      return {
        issuer: iss.issuer,
        symbol: iss.symbol,
        mint: iss.mint,
        volume24hUsd,
        liquidityUsd,
        marketCapUsd,
        supply: cgSupply,
        solscanUrl: `https://solscan.io/token/${iss.mint}`,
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
    const effectiveIssuedMcap = issuedMarketCapUsd > 0 ? issuedMarketCapUsd : rawSolanaMcapSum;
    const solanaMarketCapUsd = effectiveIssuedMcap > 0 ? Math.min(rawSolanaMcapSum, effectiveIssuedMcap) : rawSolanaMcapSum;
    const effectiveGlobalVol = Math.max(globalVolume24hUsd, solanaVolume24hUsd);

    // Scale per-issuer mcap proportionally so sum(issuers.marketCapUsd) === solanaMarketCapUsd
    const scaleFactor = rawSolanaMcapSum > 0 ? solanaMarketCapUsd / rawSolanaMcapSum : 1;
    for (const iss of issuers) {
      iss.marketCapUsd = iss.marketCapUsd * scaleFactor;
    }

    const rawSparkline = md.sparkline_in_7d?.price;
    const trend7dPct = pctDelta7d(rawSparkline);
    const sparkline7d = downsample(rawSparkline, 24);

    const absorptionPct = effectiveGlobalVol > 0
      ? Math.min(100, (solanaVolume24hUsd / effectiveGlobalVol) * 100)
      : 0;
    const stockAbsorptionPct = effectiveIssuedMcap > 0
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

    const solanaNative = stockAbsorptionPct >= 99.99;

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
      solanaMarketCapUsd,
      solanaVolume24hUsd,
      solanaLiquidityUsd,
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

  // Accumulate issuer totals strictly post-filter so sum(issuerBreakdown) === global totals under all failure modes
  for (const item of items) {
    for (const iss of item.issuers) {
      if (!issuerTotals.has(iss.issuer)) {
        issuerTotals.set(iss.issuer, { issuer: iss.issuer, volume24hUsd: 0, liquidityUsd: 0, marketCapUsd: 0, activeMints: 0 });
      }
      const agg = issuerTotals.get(iss.issuer);
      agg.volume24hUsd += iss.volume24hUsd;
      agg.liquidityUsd += iss.liquidityUsd;
      agg.marketCapUsd += iss.marketCapUsd;
      if (iss.volume24hUsd > 0 || iss.liquidityUsd > 0 || iss.marketCapUsd > 0) agg.activeMints += 1;
    }
  }

  items.sort((a, b) => b.solanaVolume24hUsd - a.solanaVolume24hUsd || b.solanaLiquidityUsd - a.solanaLiquidityUsd);

  const totalSolanaVolume24hUsd = items.reduce((s, x) => s + x.solanaVolume24hUsd, 0);
  const totalGlobalVolume24hUsd = items.reduce((s, x) => s + x.globalVolume24hUsd, 0);
  const totalSolanaLiquidityUsd = items.reduce((s, x) => s + x.solanaLiquidityUsd, 0);
  const totalIssuedMarketCapUsd = items.reduce((s, x) => s + x.issuedMarketCapUsd, 0);
  const totalSolanaMarketCapUsd = items.reduce((s, x) => s + x.solanaMarketCapUsd, 0);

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
    .map((x) => ({
      ...x,
      volumeSharePct: totalSolanaVolume24hUsd > 0 ? (x.volume24hUsd / totalSolanaVolume24hUsd) * 100 : 0,
      mcapSharePct: totalSolanaMarketCapUsd > 0 ? (x.marketCapUsd / totalSolanaMarketCapUsd) * 100 : 0,
      liqSharePct: totalSolanaLiquidityUsd > 0 ? (x.liquidityUsd / totalSolanaLiquidityUsd) * 100 : 0,
    }))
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

  cache = { ts: now, data: payload };
  return payload;
}
