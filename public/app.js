const state = {
  data: null,
  category: 'all',
  mode: 'flow',
  search: '',
  sort: 'vol',
  showAll: false,
  expandedId: null,
  modalAssetId: null,
};

let toastTimer = null;

function fmtUsd(n) {
  if (!Number.isFinite(n) || n <= 0) return '$0';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtPrice(n) {
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  return n >= 1000 ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : `$${n.toFixed(2)}`;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function buildCardUrl(assetId = null) {
  const params = new URLSearchParams();
  if (assetId) params.set('asset', assetId);
  if (state.mode === 'stock') params.set('mode', 'stock');
  const qs = params.toString() ? `?${params.toString()}` : '';
  return `/api/card.svg${qs}`;
}

function sparklineSvg(series, trendPct) {
  if (!Array.isArray(series) || series.length < 2) return '<svg width="88" height="26"></svg>';
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const w = 88;
  const h = 26;
  const pad = 2;
  const pts = series
    .map((v, i) => {
      const x = (i / (series.length - 1)) * w;
      const y = pad + (h - pad * 2) - ((v - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const color = trendPct >= 0 ? '#22c55e' : '#ef4444';
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${pts}" /></svg>`;
}

function renderPngBlob(assetId = null) {
  const svgUrl = buildCardUrl(assetId);
  return fetch(svgUrl)
    .then((res) => res.text())
    .then(
      (svgText) =>
        new Promise((resolve, reject) => {
          const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 1200;
            canvas.height = 630;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#07080a';
            ctx.fillRect(0, 0, 1200, 630);
            ctx.drawImage(img, 0, 0, 1200, 630);
            URL.revokeObjectURL(url);
            canvas.toBlob((pngBlob) => {
              if (pngBlob) resolve(pngBlob);
              else reject(new Error('PNG export failed'));
            }, 'image/png');
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('SVG load failed'));
          };
          img.src = url;
        })
    );
}

function copyPngToClipboardSync(assetId = null) {
  if (!navigator.clipboard || !window.ClipboardItem) {
    return Promise.reject(new Error('ClipboardItem unsupported'));
  }
  const item = new ClipboardItem({ 'image/png': renderPngBlob(assetId) });
  return navigator.clipboard.write([item]);
}

async function downloadPng(assetId = null) {
  const asset = assetId && state.data ? state.data.assets.find((a) => a.id === assetId) : null;
  const slug = (asset ? asset.ticker : 'index').toLowerCase();
  const pngBlob = await renderPngBlob(assetId);
  const url = URL.createObjectURL(pngBlob);
  const link = document.createElement('a');
  link.download = `solana-rwa-${slug}-${state.mode}.png`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Downloaded ${link.download}`);
}

async function copyEmbed(assetId = null) {
  const origin = window.location.origin;
  const asset = assetId && state.data ? state.data.assets.find((a) => a.id === assetId) : null;
  const cardPath = buildCardUrl(assetId);
  const alt = asset ? `${asset.ticker} Solana RWA Absorption` : 'Solana RWA Absorption Meter';
  const snippet = `<img src="${origin}${cardPath}" alt="${alt}" width="1200" height="630" />`;
  await navigator.clipboard.writeText(snippet);
  showToast('Copied live <img> embed for Substack / newsletter');
}

function buildTweetText(assetId = null) {
  if (!state.data) return '';
  const isStock = state.mode === 'stock';
  if (!assetId) {
    const h = isStock && state.data.headlineStock ? state.data.headlineStock : state.data.headline;
    return `${h} @coingecko_api @superteam`;
  }
  const asset = state.data.assets.find((a) => a.id === assetId);
  if (!asset) return '';
  if (asset.untapped) {
    return `${asset.ticker} (${asset.name}) remains Untapped on Solana (${asset.absorptionPct.toFixed(2)}% share, ${fmtUsd(asset.solanaLiquidityUsd)} DEX liquidity). @coingecko_api @superteam`;
  }
  if (isStock) {
    return `Solana holds ${asset.stockAbsorptionPct.toFixed(2)}% of ${asset.ticker} tokenized market cap (${fmtUsd(asset.solanaMarketCapUsd)} onchain Mcap, ${fmtUsd(asset.solanaLiquidityUsd)} DEX liquidity). @coingecko_api @superteam`;
  }
  return `Solana absorbs ${asset.absorptionPct.toFixed(2)}% of ${asset.ticker} 24h tokenized volume (${fmtUsd(asset.solanaVolume24hUsd)} 24h vol, ${fmtUsd(asset.solanaLiquidityUsd)} DEX liquidity). @coingecko_api @superteam`;
}

function openXIntent(text) {
  const url = window.location.href;
  const intent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  window.open(intent, '_blank', 'noopener,noreferrer');
}

function openMediaModal(assetId = null) {
  state.modalAssetId = assetId;
  const modal = document.getElementById('card-modal');
  const img = document.getElementById('modal-img');
  const title = document.getElementById('modal-title');
  const copyBtn = document.getElementById('modal-copy-png');
  const asset = assetId && state.data ? state.data.assets.find((a) => a.id === assetId) : null;

  title.textContent = asset
    ? `${asset.ticker} · ${asset.name} (${state.mode === 'stock' ? 'All-Time Mcap' : '24H Flow'})`
    : `Global Solana RWA Index (${state.mode === 'stock' ? 'All-Time Mcap' : '24H Flow'})`;
  img.src = buildCardUrl(assetId);
  copyBtn.textContent = '1. Copy PNG Image';
  modal.hidden = false;

  // Attempt synchronous user-gesture PNG copy immediately when opening Share modal
  copyPngToClipboardSync(assetId)
    .then(() => {
      copyBtn.textContent = '✓ PNG Copied to Clipboard';
      showToast('PNG copied! Click "2. Open X Composer" and press Ctrl+V');
    })
    .catch(() => {
      // User can still click button 1 directly inside modal
    });
}

function renderFunnelChart(data) {
  const host = document.getElementById('funnel-chart');
  if (!host) return;
  const g = data.global;
  const zoomX = g.totalIssuedMarketCapUsd > 0
    ? Math.round(g.totalRealWorldMarketCapUsd / g.totalIssuedMarketCapUsd)
    : 1;
  const solCells = Math.max(1, Math.min(100, Math.round(g.stockAbsorptionPct)));
  const otherRwaUsd = Math.max(0, g.totalIssuedMarketCapUsd - g.totalSolanaMarketCapUsd);

  // Stage 1: 100 cells = 100% TradFi ocean (99 yellow untokenized + 1 highlighted sky-blue micro-cell = ALL tokenized RWAs)
  const tradfiCells = Array.from({ length: 100 }, (_, i) =>
    `<span class="w-cell ${i === 99 ? 'rwa-dot' : 'tradfi'}" title="${i === 99 ? `Tokenized RWAs: ${fmtUsd(g.totalIssuedMarketCapUsd)} (${g.tokenizedOfRealWorldPct.toFixed(4)}%)` : 'Untokenized TradFi Market Cap'}"></span>`
  ).join('');

  // Stage 2 (Zoomed In): 100 cells = 100% Global Tokenized RWAs (solCells green = Solana, rest sky-blue = Other Chains)
  const rwaCells = Array.from({ length: 100 }, (_, i) =>
    `<span class="w-cell ${i < solCells ? 'solana' : 'rwa-other'}" title="${i < solCells ? `Solana Onchain: ${fmtUsd(g.totalSolanaMarketCapUsd)} (${g.stockAbsorptionPct.toFixed(2)}%)` : `Other Chains: ${fmtUsd(otherRwaUsd)}`}"></span>`
  ).join('');

  host.innerHTML = `
  <div class="microscope-grid" role="img" aria-label="Microscope zoom from TradFi Real-World Mcap to Global Tokenized RWA and Solana capture">
    <div class="waffle-stage">
      <div class="waffle-head">
        <span class="waffle-title" style="color:#F5E727">01 · TRADFI REAL-WORLD OCEAN</span>
        <span class="waffle-total">${fmtUsd(g.totalRealWorldMarketCapUsd)}</span>
      </div>
      <div class="waffle-matrix">${tradfiCells}</div>
      <div class="waffle-legend">
        <span class="waffle-legend-item"><span class="w-swatch" style="background:#F5E727"></span>Untokenized: ${(100 - g.tokenizedOfRealWorldPct).toFixed(3)}%</span>
        <span class="waffle-legend-item"><span class="w-swatch" style="background:#38bdf8"></span>Tokenized: ${fmtUsd(g.totalIssuedMarketCapUsd)} (${g.tokenizedOfRealWorldPct.toFixed(4)}%)</span>
      </div>
    </div>

    <div class="zoom-bridge" aria-hidden="true">
      <span class="zoom-factor">${zoomX.toLocaleString('en-US')}× ZOOM</span>
      <span class="zoom-arrow">⟶</span>
      <span class="zoom-sub">into ${fmtUsd(g.totalIssuedMarketCapUsd)}</span>
    </div>

    <div class="waffle-stage">
      <div class="waffle-head">
        <span class="waffle-title" style="color:#14F195">02 · INSIDE TOKENIZED RWAS (SOLANA SHARE)</span>
        <span class="waffle-total">${fmtUsd(g.totalSolanaMarketCapUsd)}</span>
      </div>
      <div class="waffle-matrix">${rwaCells}</div>
      <div class="waffle-legend">
        <span class="waffle-legend-item"><span class="w-swatch" style="background:#14F195"></span>Solana: ${g.stockAbsorptionPct.toFixed(2)}% (${solCells}/100)</span>
        <span class="waffle-legend-item"><span class="w-swatch" style="background:#38bdf8"></span>Other Chains: ${(100 - g.stockAbsorptionPct).toFixed(2)}%</span>
      </div>
    </div>
  </div>`;
}

function renderVerdictChart(data) {
  const host = document.getElementById('verdict-chart');
  if (!host) return;
  const isStock = state.mode === 'stock';
  document.getElementById('verdict-chart-title').textContent = isStock
    ? 'SOLANA ISSUER SHARE (ONCHAIN MCAP)'
    : 'SOLANA ISSUER SHARE (24H VOLUME)';

  const rawIssuers = (data.issuerBreakdown || []).filter(
    (x) => (isStock ? x.marketCapUsd > 0 : x.volume24hUsd > 0 || x.liquidityUsd > 0)
  );
  const issuers = [...rawIssuers]
    .sort((a, b) => (isStock ? b.marketCapUsd - a.marketCapUsd : b.volume24hUsd - a.volume24hUsd))
    .slice(0, 5);

  const palette = ['#14F195', '#38bdf8', '#eab308', '#a1a8b3', '#565d6a'];
  const w = 440;
  const barW = 440;
  let offset = 0;
  const segs = issuers
    .map((iss, idx) => {
      const share = isStock ? iss.mcapSharePct : iss.volumeSharePct;
      const segW = Math.max(4, (share / 100) * barW);
      const rect = `<rect x="${offset.toFixed(1)}" y="6" width="${segW.toFixed(1)}" height="14" rx="2" fill="${palette[idx % palette.length]}"/>`;
      offset += segW + 2;
      return rect;
    })
    .join('');

  const legend = issuers
    .map((iss, idx) => {
      const y = 42 + idx * 22;
      const usdVal = isStock ? iss.marketCapUsd : iss.volume24hUsd;
      const share = isStock ? iss.mcapSharePct : iss.volumeSharePct;
      return `
      <rect x="0" y="${y - 9}" width="8" height="8" rx="2" fill="${palette[idx % palette.length]}"/>
      <text x="16" y="${y}" fill="#ffffff" font-size="12" font-weight="600" font-family="JetBrains Mono,monospace">${iss.issuer}</text>
      <text x="155" y="${y}" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${iss.activeMints} mints</text>
      <text x="315" y="${y}" text-anchor="end" fill="#ffffff" font-size="11.5" font-family="JetBrains Mono,monospace">${fmtUsd(usdVal)}</text>
      <text x="${w}" y="${y}" text-anchor="end" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${share.toFixed(1)}%</text>`;
    })
    .join('');

  const h = 36 + issuers.length * 22 + 8;
  host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Solana RWA issuer breakdown">${segs}${legend}</svg>`;
}

function getFilteredSortedAssets() {
  if (!state.data) return [];
  const q = state.search.trim().toLowerCase();
  const list = state.data.assets.filter((a) => {
    if (state.category !== 'all' && a.category !== state.category) return false;
    if (!q) return true;
    const issuerMatch = a.issuers.some((i) => i.issuer.toLowerCase().includes(q) || i.symbol.toLowerCase().includes(q));
    return a.ticker.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || issuerMatch;
  });

  const isStock = state.mode === 'stock';
  return [...list].sort((a, b) => {
    if (state.sort === 'absorption') return isStock ? b.stockAbsorptionPct - a.stockAbsorptionPct : b.absorptionPct - a.absorptionPct;
    if (state.sort === 'liq') return b.solanaLiquidityUsd - a.solanaLiquidityUsd;
    if (state.sort === 'mcap') return b.solanaMarketCapUsd - a.solanaMarketCapUsd;
    return b.solanaVolume24hUsd - a.solanaVolume24hUsd || b.solanaLiquidityUsd - a.solanaLiquidityUsd;
  });
}

function renderAbsorptionChart() {
  const host = document.getElementById('absorption-chart');
  if (!state.data || !host) return;
  const isStock = state.mode === 'stock';
  const filtered = getFilteredSortedAssets();
  const sorted = [...filtered]
    .sort((a, b) =>
      isStock
        ? b.solanaMarketCapUsd - a.solanaMarketCapUsd
        : b.absorptionPct - a.absorptionPct || b.solanaVolume24hUsd - a.solanaVolume24hUsd
    )
    .slice(0, 15);

  document.getElementById('chart-absorption-title').textContent = isStock
    ? 'Top Solana Onchain RWA Market Cap (All-Time)'
    : 'Solana Absorption by Asset (24H Flow)';
  document.getElementById('chart-count-pill').textContent = `Top ${sorted.length} of ${filtered.length}`;

  const rowH = 26;
  const padTop = 6;
  const width = 620;
  const labelW = 66;
  const barX = labelW + 8;
  const barMaxW = 386;
  const height = padTop + sorted.length * rowH + 6;
  const maxVal = isStock
    ? Math.max(1, ...sorted.map((a) => a.solanaMarketCapUsd))
    : Math.max(10, ...sorted.map((a) => a.absorptionPct));

  const rowsSvg = sorted
    .map((a, idx) => {
      const y = padTop + idx * rowH;
      const pct = isStock ? a.stockAbsorptionPct : a.absorptionPct;
      const metricVal = isStock ? a.solanaMarketCapUsd : a.absorptionPct;
      const w = Math.max(metricVal > 0 ? 3 : 0, (metricVal / maxVal) * barMaxW);
      const col1Text = isStock ? fmtUsd(a.solanaMarketCapUsd) : `${pct.toFixed(1)}%`;
      const col2Text = isStock ? `${pct.toFixed(0)}% RWA` : fmtUsd(a.solanaVolume24hUsd);
      const barColor = a.untapped ? '#565d6a' : '#14F195';
      return `
      <g class="chart-bar-group" data-chart-id="${a.id}">
        <title>${a.ticker} (${a.name}): ${isStock ? `${fmtUsd(a.solanaMarketCapUsd)} Solana Mcap (${pct.toFixed(1)}% of Global RWA)` : `${pct.toFixed(2)}% Solana 24h share · ${fmtUsd(a.solanaVolume24hUsd)}`} — Click to inspect issuers</title>
        <text x="0" y="${y + 15}" fill="#ffffff" font-size="11.5" font-weight="600" font-family="JetBrains Mono,monospace">${a.ticker}</text>
        <rect class="chart-bar-bg" x="${barX}" y="${y + 5}" width="${barMaxW}" height="12" rx="3" fill="#181c24"/>
        <rect x="${barX}" y="${y + 5}" width="${w.toFixed(1)}" height="12" rx="3" fill="${barColor}"/>
        <text x="${barX + barMaxW + 10}" y="${y + 15}" fill="#ffffff" font-size="11" font-family="JetBrains Mono,monospace">${col1Text}</text>
        <text x="${width}" y="${y + 15}" text-anchor="end" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">${col2Text}</text>
      </g>`;
    })
    .join('');

  host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Solana RWA absorption bar chart">${rowsSvg}</svg>`;
}

function renderVolumeThermometer(data) {
  const host = document.getElementById('volume-thermometer');
  const driversHost = document.getElementById('thermo-drivers');
  if (!host || !driversHost) return;

  const vol = data.global.totalSolanaVolume24hUsd;
  const maxScale = 100_000_000;
  const clamped = Math.min(vol, maxScale);
  const ratio = Math.min(1, Math.log10(1 + clamped / 1_000_000) / Math.log10(101));

  let regime = 'COLD';
  if (vol >= 50_000_000) regime = 'BREAKOUT';
  else if (vol >= 20_000_000) regime = 'HEATING UP';
  else if (vol >= 5_000_000) regime = 'WARMING';
  document.getElementById('thermo-regime').textContent = regime;

  const w = 420;
  const h = 210;
  const trackX = 24;
  const trackW = 372;
  const trackY = 104;
  const fillW = Math.max(10, Math.round(ratio * trackW));

  const ticks = [
    { label: '$0', val: 0 },
    { label: '$5M', val: 5 },
    { label: '$15M', val: 15 },
    { label: '$30M', val: 30 },
    { label: '$60M', val: 60 },
    { label: '$100M', val: 100 },
  ];

  const ticksSvg = ticks
    .map((t) => {
      const r = Math.log10(1 + t.val) / Math.log10(101);
      const x = trackX + r * trackW;
      return `
      <line x1="${x.toFixed(1)}" y1="${trackY + 22}" x2="${x.toFixed(1)}" y2="${trackY + 30}" stroke="#2c323e" stroke-width="1"/>
      <text x="${x.toFixed(1)}" y="${trackY + 46}" text-anchor="middle" fill="#8b929e" font-size="10.5" font-family="JetBrains Mono,monospace">${t.label}</text>`;
    })
    .join('');

  host.innerHTML = `
  <svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Solana 24h RWA volume thermometer">
    <text x="${trackX}" y="30" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">SOLANA 24H RWA DEX VOLUME</text>
    <text x="${trackX}" y="74" fill="#ffffff" font-size="40" font-weight="700" font-family="JetBrains Mono,monospace">${fmtUsd(vol)}</text>
    <text x="${trackX + trackW}" y="70" text-anchor="end" fill="#8b929e" font-size="12" font-family="JetBrains Mono,monospace">${data.global.absorptionPct.toFixed(2)}% global</text>
    <rect x="${trackX}" y="${trackY}" width="${trackW}" height="16" rx="8" fill="#181c24" stroke="#2c323e" stroke-width="1"/>
    <rect x="${trackX}" y="${trackY}" width="${fillW}" height="16" rx="8" fill="#14F195"/>
    <circle cx="${trackX + fillW}" cy="${trackY + 8}" r="5" fill="#07080a" stroke="#14F195" stroke-width="2.5"/>
    ${ticksSvg}
    <text x="${trackX}" y="186" fill="#565d6a" font-size="10.5" font-family="JetBrains Mono,monospace">Log scale ($0 – $100M/day) · ${data.global.trackedCount} RWAs tracked</text>
  </svg>`;

  const topDrivers = [...data.assets].sort((a, b) => b.solanaVolume24hUsd - a.solanaVolume24hUsd).slice(0, 5);
  driversHost.innerHTML =
    '<span class="eyebrow">TOP DAILY VOLUME DRIVERS</span>' +
    topDrivers
      .map((a) => {
        const shareOfSol = vol > 0 ? (a.solanaVolume24hUsd / vol) * 100 : 0;
        return `<div class="driver-row"><span>${a.ticker} <span class="muted">${a.name}</span></span><span>${fmtUsd(a.solanaVolume24hUsd)} <span class="muted">(${shareOfSol.toFixed(1)}%)</span></span></div>`;
      })
      .join('');
}

function updateCategoryCounts(data) {
  const counts = { all: data.assets.length, stock: 0, etf: 0, commodity: 0 };
  for (const a of data.assets) {
    if (counts[a.category] !== undefined) counts[a.category]++;
  }
  document.getElementById('filter-all-btn').textContent = `All (${counts.all})`;
  document.getElementById('filter-stock-btn').textContent = `Stocks (${counts.stock})`;
  document.getElementById('filter-etf-btn').textContent = `ETFs (${counts.etf})`;
  document.getElementById('filter-commodity-btn').textContent = `Commodities (${counts.commodity})`;
}

function renderHero(data) {
  const g = data.global;
  const isStock = state.mode === 'stock';
  const pct = isStock ? g.stockAbsorptionPct : g.absorptionPct;
  const otherPct = Math.max(0, 100 - pct);

  document.getElementById('hero-index-eyebrow').textContent = isStock
    ? 'SOLANA RWA ABSORPTION INDEX (ALL-TIME MCAP)'
    : 'SOLANA RWA ABSORPTION INDEX (24H FLOW)';
  document.getElementById('global-pct').textContent = `${pct.toFixed(1)}%`;
  document.getElementById('global-vol-caption').textContent = isStock
    ? `Solana Onchain Mcap: ${fmtUsd(g.totalSolanaMarketCapUsd)} vs Global Tokenized Mcap: ${fmtUsd(g.totalIssuedMarketCapUsd)}`
    : `Solana DEX 24h Vol: ${fmtUsd(g.totalSolanaVolume24hUsd)} vs Global Tokenized 24h Vol: ${fmtUsd(g.totalGlobalVolume24hUsd)}`;

  document.getElementById('kpi-sol-liq').textContent = fmtUsd(g.totalSolanaLiquidityUsd);
  document.getElementById('kpi-sol-mcap').textContent = fmtUsd(g.totalSolanaMarketCapUsd);
  document.getElementById('kpi-depth-ratio').textContent = `${g.depthRatioPct.toFixed(2)}%`;

  document.getElementById('label-sol-share').textContent = isStock
    ? `Solana Onchain Mcap: ${pct.toFixed(1)}%`
    : `Solana DEXs (24H): ${pct.toFixed(1)}%`;
  document.getElementById('label-other-share').textContent = `Other Chains / CEXs: ${otherPct.toFixed(1)}%`;
  document.getElementById('global-bar-fill').style.width = `${Math.max(2, Math.min(100, pct))}%`;

  document.getElementById('editorial-headline').textContent =
    isStock && data.headlineStock ? data.headlineStock : data.headline;
  document.getElementById('methodology-note').textContent = data.methodology;
  document.getElementById('updated-at').textContent = `UPDATED ${data.updatedAt.slice(11, 19)} UTC`;
  document.getElementById('issuers-badge').textContent = `SPL MINTS · ${g.activeIssuersCount}`;
  document.getElementById('btn-open-svg').href = buildCardUrl(null);
  document.getElementById('th-absorption').textContent = isStock
    ? 'Solana Share (All-Time Mcap) ↕'
    : 'Solana Absorption (24H Vol) ↕';

  updateCategoryCounts(data);
  renderFunnelChart(data);
  renderVerdictChart(data);
  renderVolumeThermometer(data);
  renderAbsorptionChart();
}

function renderIssuerDrawer(asset) {
  const cards = asset.issuers
    .map((iss) => {
      return `
      <div class="issuer-card">
        <div class="issuer-card-top">
          <span>${iss.issuer} · ${iss.symbol}</span>
          <span class="pos">${fmtUsd(iss.liquidityUsd)} Liq</span>
        </div>
        <div class="muted">24h Vol: ${fmtUsd(iss.volume24hUsd)} · Mcap: ${fmtUsd(iss.marketCapUsd)}</div>
        <div class="issuer-card-links">
          <a href="${iss.solscanUrl}" target="_blank" rel="noopener">Solscan (${iss.mint.slice(0, 4)}…${iss.mint.slice(-4)}) ↗</a>
          ${iss.topPoolUrl ? `<a href="${iss.topPoolUrl}" target="_blank" rel="noopener">DEX Pool ↗</a>` : ''}
        </div>
      </div>`;
    })
    .join('');

  return `<tr class="issuer-drawer-row"><td colspan="5"><div class="issuer-grid">${cards}</div></td></tr>`;
}

function renderTable() {
  const tbody = document.getElementById('asset-rows');
  const moreBar = document.getElementById('table-more-bar');
  const toggleBtn = document.getElementById('btn-toggle-all');
  if (!state.data) return;

  const isStock = state.mode === 'stock';
  const allRows = getFilteredSortedAssets();

  if (allRows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="loading-cell mono">No RWAs match your filter.</td></tr>';
    moreBar.hidden = true;
    return;
  }

  const limit = state.showAll || state.search.trim() ? allRows.length : 25;
  const rows = allRows.slice(0, limit);

  if (allRows.length > 25 && !state.search.trim()) {
    moreBar.hidden = false;
    toggleBtn.textContent = state.showAll
      ? 'Show Top 25 Only'
      : `Show All ${allRows.length} RWAs`;
  } else {
    moreBar.hidden = true;
  }

  tbody.innerHTML = rows
    .map((a) => {
      const delta24Class = a.change24hPct >= 0 ? 'pos' : 'neg';
      const delta24Sign = a.change24hPct >= 0 ? '+' : '';
      const delta7Class = a.trend7dPct >= 0 ? 'pos' : 'neg';
      const delta7Sign = a.trend7dPct >= 0 ? '+' : '';
      const pct = isStock ? a.stockAbsorptionPct : a.absorptionPct;
      const barW = Math.max(pct > 0 ? 3 : 0, Math.min(100, pct));

      const activeIssuers = a.issuers.filter((i) => i.liquidityUsd > 0 || i.volume24hUsd > 0 || i.marketCapUsd > 0);
      const issuerBadges = activeIssuers
        .map((i) => `<span class="issuer-tag" title="${i.symbol}: Vol ${fmtUsd(i.volume24hUsd)} · Liq ${fmtUsd(i.liquidityUsd)}">${i.issuer}</span>`)
        .join('');

      const statusBadge = a.untapped
        ? '<span class="untapped-tag">Untapped on Solana</span>'
        : issuerBadges;

      const iconHtml = a.image
        ? `<img class="asset-icon" src="${a.image}" alt="${a.ticker}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex';" /><span class="asset-icon-fallback" style="display:none;">${a.ticker.slice(0, 3)}</span>`
        : `<span class="asset-icon-fallback">${a.ticker.slice(0, 3)}</span>`;

      const subMetric = isStock
        ? `Sol Mcap: ${fmtUsd(a.solanaMarketCapUsd)} / ${fmtUsd(a.issuedMarketCapUsd)}`
        : `Sol Vol: ${fmtUsd(a.solanaVolume24hUsd)} / ${fmtUsd(a.globalVolume24hUsd)}`;

      const tradfiSub = a.realWorldMarketCapUsd > 0
        ? `TradFi: ${fmtUsd(a.realWorldMarketCapUsd)} (${a.tokenizedOfRealWorldPct.toFixed(4)}% tok)`
        : `Global RWA: ${fmtUsd(a.issuedMarketCapUsd)} (${a.depthRatioPct.toFixed(2)}% depth)`;

      const isExpanded = state.expandedId === a.id;

      return `
      <tr class="asset-row" data-row-id="${a.id}">
        <td>
          <div class="asset-cell">
            ${iconHtml}
            <div class="asset-info">
              <div class="asset-top">
                <span class="ticker">${a.ticker}</span>
                <span class="muted mono">${a.name}</span>
                <span class="cat-tag">${a.category}</span>
                ${statusBadge}
              </div>
              <div class="asset-links">
                <span class="mono">${fmtPrice(a.priceUsd)}</span>
                ${a.solscanUrl ? `<a href="${a.solscanUrl}" target="_blank" rel="noopener">Solscan ↗</a>` : ''}
                ${a.topPoolUrl ? `<a href="${a.topPoolUrl}" target="_blank" rel="noopener">Top Pool ↗</a>` : ''}
                <span class="mono">${isExpanded ? '▴ Hide mints' : `▾ ${a.issuers.length} mint${a.issuers.length > 1 ? 's' : ''}`}</span>
              </div>
            </div>
          </div>
        </td>
        <td class="share-cell">
          <span class="share-val mono">${pct.toFixed(2)}%</span>
          <div class="mini-track"><div class="mini-fill" style="width:${barW}%"></div></div>
          <span class="liq-sub mono">${subMetric}</span>
        </td>
        <td>
          <div class="trend-cell">
            ${sparklineSvg(a.sparkline7d, a.trend7dPct)}
            <div>
              <span class="mono ${delta7Class}">${delta7Sign}${a.trend7dPct.toFixed(2)}% <span class="muted">7d</span></span>
              <span class="liq-sub mono ${delta24Class}">${delta24Sign}${a.change24hPct.toFixed(2)}% <span class="muted">24h</span></span>
            </div>
          </div>
        </td>
        <td>
          <span class="mono">${fmtUsd(a.solanaLiquidityUsd)} DEX Liq</span>
          <span class="liq-sub mono">${tradfiSub}</span>
        </td>
        <td class="right">
          <div class="row-actions">
            <button class="btn btn-xs" data-action="x" data-id="${a.id}" type="button" aria-label="Share ${a.ticker} on X"><img src="/xcom.svg" alt="" class="icon-x icon-x-xs" aria-hidden="true" />Share</button>
            <button class="btn btn-xs" data-action="embed" data-id="${a.id}" type="button">Embed</button>
            <button class="btn btn-xs" data-action="png" data-id="${a.id}" type="button">PNG</button>
          </div>
        </td>
      </tr>${isExpanded ? renderIssuerDrawer(a) : ''}`;
    })
    .join('');
}

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
    if (state.data) {
      renderHero(state.data);
      renderTable();
    }
  });
});

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.category = btn.dataset.cat;
    renderAbsorptionChart();
    renderTable();
  });
});

document.getElementById('search-input').addEventListener('input', (e) => {
  state.search = e.target.value;
  renderAbsorptionChart();
  renderTable();
});

document.getElementById('sort-select').addEventListener('change', (e) => {
  state.sort = e.target.value;
  renderAbsorptionChart();
  renderTable();
});

document.querySelectorAll('th.sortable').forEach((th) => {
  th.addEventListener('click', () => {
    const key = th.dataset.sort;
    state.sort = state.sort === key ? 'vol' : key;
    document.getElementById('sort-select').value = state.sort;
    renderAbsorptionChart();
    renderTable();
  });
});

document.getElementById('btn-toggle-all').addEventListener('click', () => {
  state.showAll = !state.showAll;
  renderTable();
});

document.getElementById('btn-share-x').addEventListener('click', () => {
  if (!state.data) return;
  openMediaModal(null);
});
document.getElementById('btn-copy-embed').addEventListener('click', () => copyEmbed(null));
document.getElementById('btn-download-png').addEventListener('click', () => downloadPng(null));

document.getElementById('asset-rows').addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  const btn = e.target.closest('button[data-action]');
  if (btn && state.data) {
    e.stopPropagation();
    const id = btn.dataset.id;
    if (btn.dataset.action === 'embed') copyEmbed(id);
    if (btn.dataset.action === 'png') downloadPng(id);
    if (btn.dataset.action === 'x') openMediaModal(id);
    return;
  }
  const row = e.target.closest('tr.asset-row');
  if (row) {
    const id = row.dataset.rowId;
    state.expandedId = state.expandedId === id ? null : id;
    renderTable();
  }
});

document.getElementById('absorption-chart').addEventListener('click', (e) => {
  const g = e.target.closest('[data-chart-id]');
  if (!g || !state.data) return;
  const id = g.dataset.chartId;
  state.showAll = true;
  state.expandedId = id;
  renderTable();
  const row = document.querySelector(`tr[data-row-id="${CSS.escape(id)}"]`);
  if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

// Media Studio Modal handlers
document.getElementById('modal-close').addEventListener('click', () => {
  document.getElementById('card-modal').hidden = true;
});
document.getElementById('card-modal').addEventListener('click', (e) => {
  if (e.target.id === 'card-modal') document.getElementById('card-modal').hidden = true;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.getElementById('card-modal').hidden = true;
});

document.getElementById('modal-copy-png').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  copyPngToClipboardSync(state.modalAssetId)
    .then(() => {
      btn.textContent = '✓ PNG Copied to Clipboard';
      showToast('PNG copied! Now click "2. Open X Composer" and press Ctrl+V');
    })
    .catch(() => {
      downloadPng(state.modalAssetId);
    });
});

document.getElementById('modal-open-x').addEventListener('click', () => {
  openXIntent(buildTweetText(state.modalAssetId));
});

document.getElementById('modal-download-png').addEventListener('click', () => {
  downloadPng(state.modalAssetId);
});

document.getElementById('modal-copy-embed').addEventListener('click', () => {
  copyEmbed(state.modalAssetId);
});

async function init() {
  try {
    const res = await fetch('/api/rwa');
    if (!res.ok) throw new Error(`API ${res.status}`);
    state.data = await res.json();
    document.getElementById('app-main')?.classList.remove('is-loading');
    renderHero(state.data);
    renderTable();
  } catch (err) {
    document.getElementById('app-main')?.classList.remove('is-loading');
    document.getElementById('editorial-headline').textContent = `Failed to load live data: ${err.message}`;
  }
}

init();
