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
let modalSeq = 0;
let cardFetchCtrl = null;

function syncUrlState() {
  try {
    const params = new URLSearchParams();
    if (state.mode !== 'flow') params.set('mode', state.mode);
    if (state.category !== 'all') params.set('cat', state.category);
    if (state.sort !== 'vol') params.set('sort', state.sort);
    if (state.search.trim()) params.set('q', state.search.trim());
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  } catch {
    // Ignore history API restrictions in sandboxed iframes
  }
}

function hydrateStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const m = params.get('mode');
  if (m === 'flow' || m === 'stock') state.mode = m;
  const c = params.get('cat');
  if (c === 'all' || c === 'stock' || c === 'etf' || c === 'commodity') state.category = c;
  const s = params.get('sort');
  if (s === 'vol' || s === 'absorption' || s === 'liq' || s === 'mcap') state.sort = s;
  const q = params.get('q');
  if (q) state.search = q.slice(0, 64);

  document.querySelectorAll('.mode-btn').forEach((b) => {
    const active = b.dataset.mode === state.mode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('.filter-btn').forEach((b) => {
    const active = b.dataset.cat === state.category;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  const sortEl = document.getElementById('sort-select');
  if (sortEl) sortEl.value = state.sort;
  const searchEl = document.getElementById('search-input');
  if (searchEl) searchEl.value = state.search;
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return /^https:\/\//i.test(url) ? escHtml(url) : '';
}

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
  if (cardFetchCtrl) cardFetchCtrl.abort();
  cardFetchCtrl = new AbortController();
  const timeoutId = setTimeout(() => cardFetchCtrl?.abort(), 15_000);
  const svgUrl = buildCardUrl(assetId);
  return fetch(svgUrl, { signal: cardFetchCtrl.signal })
    .then((res) => {
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error(`Card HTTP ${res.status}`);
      return res.text();
    })
    .catch((err) => {
      clearTimeout(timeoutId);
      throw err;
    })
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
  try {
    const asset = assetId && state.data ? state.data.assets.find((a) => a.id === assetId) : null;
    const slug = (asset ? asset.ticker : 'index').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const pngBlob = await renderPngBlob(assetId);
    const url = URL.createObjectURL(pngBlob);
    const link = document.createElement('a');
    link.download = `solana-rwa-${slug || 'index'}-${state.mode}.png`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded ${link.download}`);
  } catch {
    showToast('Failed to export PNG card');
  }
}

async function copyEmbed(assetId = null) {
  try {
    const origin = window.location.origin;
    const asset = assetId && state.data ? state.data.assets.find((a) => a.id === assetId) : null;
    const cardPath = buildCardUrl(assetId);
    const alt = asset ? `${asset.ticker} Solana RWA Absorption` : 'Solana RWA Absorption Meter';
    const snippet = `<img src="${origin}${cardPath}" alt="${alt.replace(/"/g, '')}" width="1200" height="630" />`;
    await navigator.clipboard.writeText(snippet);
    showToast('Copied live <img> embed for Substack / newsletter');
  } catch {
    showToast('Clipboard blocked — open Live SVG ↗ to copy URL');
  }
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
    return `Solana holds ${asset.stockAbsorptionPct.toFixed(2)}% of ${asset.ticker} tokenized market cap (${fmtUsd(asset.solanaMarketCapUsd)} circulating onchain Mcap, ${fmtUsd(asset.solanaLiquidityUsd)} DEX liquidity). @coingecko_api @superteam`;
  }
  return `Solana absorbs ${asset.absorptionPct.toFixed(2)}% of ${asset.ticker} 24h tokenized volume (${fmtUsd(asset.solanaVolume24hUsd)} 24h vol, ${fmtUsd(asset.solanaLiquidityUsd)} DEX liquidity). @coingecko_api @superteam`;
}

function openXIntent(text) {
  const url = window.location.href;
  const intent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  window.open(intent, '_blank', 'noopener,noreferrer');
}

function openMediaModal(assetId = null) {
  const seq = ++modalSeq;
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

  copyPngToClipboardSync(assetId)
    .then(() => {
      if (seq !== modalSeq || modal.hidden) return;
      copyBtn.textContent = '✓ PNG Copied to Clipboard';
      showToast('PNG copied! Click "2. Open X Composer" and press Ctrl+V');
    })
    .catch(() => {
      // User can still click button 1 directly inside modal
    });
}

function renderPulseStrip(data) {
  const pulse = data.pulse;
  if (!pulse) return;
  const isStock = state.mode === 'stock';
  const volEl = document.getElementById('pulse-vol');
  const deltaEl = document.getElementById('pulse-delta');
  const subEl = document.getElementById('pulse-sub');
  const momTitle = document.getElementById('pulse-mom-title');
  const actTitle = document.getElementById('pulse-act-title');
  const chartHost = document.getElementById('pulse-chart');
  const momHost = document.getElementById('pulse-momentum');
  const actHost = document.getElementById('pulse-active');
  if (!volEl || !chartHost || !momHost || !actHost) return;

  const series = pulse.basketSeries7d || [];
  const g = data.global;

  volEl.textContent = isStock
    ? fmtUsd(g.totalSolanaMarketCapUsd)
    : fmtUsd(g.totalSolanaVolume24hUsd);
  if (subEl) {
    subEl.textContent = isStock
      ? `Solana RWA Circulating Mcap · All-Time by Issuer (${fmtUsd(g.totalIssuedMarketCapUsd)} Global)`
      : 'Solana RWA 24h Trading Volume · 7D Basket Index';
  }
  if (momTitle) momTitle.textContent = isStock ? 'Highest Solana Share (All-Time)' : 'Top Momentum (24h)';
  if (actTitle) actTitle.textContent = isStock ? 'Largest Solana RWA Mcap' : 'Most Active on Solana';

  if (isStock) {
    deltaEl.textContent = `${g.stockAbsorptionPct.toFixed(1)}% Cohort`;
    deltaEl.className = 'pulse-delta mono pos';

    const issuers = [...(data.issuerBreakdown || [])]
      .filter((x) => x.marketCapUsd > 0)
      .sort((a, b) => b.marketCapUsd - a.marketCapUsd)
      .slice(0, 5);
    const palette = ['#14F195', '#38bdf8', '#eab308', '#a1a8b3', '#565d6a'];
    const maxMcap = Math.max(1, ...issuers.map((x) => x.marketCapUsd));
    const w = 340;
    const h = 112;
    const rowH = 21;
    const barX = 72;
    const barMaxW = 160;
    const barsSvg = issuers
      .map((iss, idx) => {
        const y = 6 + idx * rowH;
        const bw = Math.max(3, (iss.marketCapUsd / maxMcap) * barMaxW);
        const col = palette[idx % palette.length];
        return `
          <text x="0" y="${y + 12}" fill="#c9ced6" font-size="10.5" font-family="JetBrains Mono,monospace">${escHtml(iss.issuer)}</text>
          <rect x="${barX}" y="${y + 3}" width="${barMaxW}" height="10" rx="2.5" fill="#181c24" />
          <rect x="${barX}" y="${y + 3}" width="${bw.toFixed(1)}" height="10" rx="2.5" fill="${col}" />
          <text x="${w}" y="${y + 12}" text-anchor="end" fill="#ffffff" font-size="10.5" font-family="JetBrains Mono,monospace">${fmtUsd(iss.marketCapUsd)} · ${iss.mcapSharePct.toFixed(0)}%</text>
        `;
      })
      .join('');
    chartHost.innerHTML = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="All-time Solana RWA market cap by issuer">${barsSvg}</svg>`;
  } else {
    const wDelta = pulse.weightedChange24hPct || 0;
    const sign = wDelta >= 0 ? '▲ ' : '▼ ';
    deltaEl.textContent = `${sign}${Math.abs(wDelta).toFixed(2)}%`;
    deltaEl.className = `pulse-delta mono ${wDelta >= 0 ? 'pos' : 'neg'}`;

    if (series.length >= 2) {
      const w = 340;
      const h = 112;
      const padX = 6;
      const padY = 12;
      const min = Math.min(...series);
      const max = Math.max(...series);
      const span = max - min || 1;
      const coords = series.map((v, i) => {
        const x = padX + (i / (series.length - 1)) * (w - padX * 2);
        const y = padY + (h - padY * 2) - ((v - min) / span) * (h - padY * 2);
        return [x, y];
      });
      const linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${(h - 4).toFixed(1)} L${coords[0][0].toFixed(1)},${(h - 4).toFixed(1)} Z`;
      const isUp = series[series.length - 1] >= series[0];
      const stroke = isUp ? '#22c55e' : '#ef4444';
      const fill = isUp ? 'rgba(34, 197, 94, 0.14)' : 'rgba(239, 68, 68, 0.14)';
      chartHost.innerHTML = `
        <svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Solana RWA 7-day weighted basket trajectory">
          <path d="${areaPath}" fill="${fill}" />
          <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          <text x="${w - 4}" y="12" text-anchor="end" fill="#565d6a" font-size="10" font-family="JetBrains Mono,monospace">${max.toFixed(1)}</text>
          <text x="${w - 4}" y="${h - 6}" text-anchor="end" fill="#565d6a" font-size="10" font-family="JetBrains Mono,monospace">${min.toFixed(1)}</text>
        </svg>`;
    }
  }

  const mcapPool = data.assets.filter((a) => a.solanaMarketCapUsd >= 5_000_000);
  const momList = isStock
    ? [...mcapPool]
        .sort((a, b) => b.stockAbsorptionPct - a.stockAbsorptionPct || b.solanaMarketCapUsd - a.solanaMarketCapUsd)
        .slice(0, 5)
    : (pulse.topMomentum || []);
  const actList = isStock
    ? [...data.assets].sort((a, b) => b.solanaMarketCapUsd - a.solanaMarketCapUsd).slice(0, 5)
    : (pulse.mostActive || []);

  const renderRows = (list) =>
    list
      .map((item) => {
        const imgSrc = safeUrl(item.image);
        if (isStock) {
          return `
          <button class="pulse-row" type="button" data-pulse-id="${escHtml(item.id)}">
            <span class="pulse-row-left">
              ${imgSrc ? `<img class="pulse-icon" src="${imgSrc}" alt="${escHtml(item.ticker)}" loading="lazy" />` : ''}
              <span class="pulse-name">${escHtml(item.name)} <span class="muted mono">${escHtml(item.ticker)}</span></span>
            </span>
            <span class="pulse-row-right mono">
              <span>${fmtUsd(item.solanaMarketCapUsd)}</span>
              <span class="pos">${item.stockAbsorptionPct.toFixed(0)}% RWA</span>
            </span>
          </button>`;
        }
        const delta = item.change24hPct;
        const up = delta >= 0;
        const arrow = up ? '▲' : '▼';
        return `
        <button class="pulse-row" type="button" data-pulse-id="${escHtml(item.id)}">
          <span class="pulse-row-left">
            ${imgSrc ? `<img class="pulse-icon" src="${imgSrc}" alt="${escHtml(item.ticker)}" loading="lazy" />` : ''}
            <span class="pulse-name">${escHtml(item.name)} <span class="muted mono">${escHtml(item.ticker)}</span></span>
          </span>
          <span class="pulse-row-right mono">
            <span>${fmtPrice(item.priceUsd)}</span>
            <span class="${up ? 'pos' : 'neg'}">${arrow} ${Math.abs(delta).toFixed(1)}%</span>
          </span>
        </button>`;
      })
      .join('');

  momHost.innerHTML = renderRows(momList);
  actHost.innerHTML = renderRows(actList);
}

const WORLD_ASSETS_TAM_USD = 900e12; // Macro context benchmark (~$900T investable real & financial assets; Savills & McKinsey Global Institute)

function renderFunnelChart(data) {
  const host = document.getElementById('funnel-chart');
  if (!host) return;
  const g = data.global;
  const isStock = state.mode === 'stock';

  const tokenizedMcap = g.universeMarketCapUsd || g.totalIssuedMarketCapUsd;
  const tokenizedOfWorldPct = (tokenizedMcap / WORLD_ASSETS_TAM_USD) * 100;

  const tokenizedCount = g.universeAssetCount || g.trackedCount;
  const solCount = g.trackedCount;
  const otherChainCount = Math.max(0, tokenizedCount - solCount);
  const solCountPct = tokenizedCount > 0 ? (solCount / tokenizedCount) * 100 : 0;
  const solCountCells = Math.max(1, Math.min(100, Math.round(solCountPct)));

  const univMetric = isStock ? g.universeMarketCapUsd : g.universeVolume24hUsd;
  const solMetric = isStock ? g.totalSolanaMarketCapUsd : g.totalSolanaVolume24hUsd;
  const solOfGlobalPct = univMetric > 0 ? (solMetric / univMetric) * 100 : 0;

  const stage1Cells = Array.from({ length: 100 }, (_, i) =>
    `<span class="w-cell ${i === 99 ? 'rwa-dot' : 'tradfi'}" title="${i === 99 ? `Global Tokenized RWAs (CoinGecko): ${fmtUsd(tokenizedMcap)} (${tokenizedOfWorldPct.toFixed(4)}% of ~$900T)` : 'Untokenized World Real & Financial Assets (~$900T est.; Savills real estate ~$390T + global bonds ~$300T + equities ~$115T + gold/alternatives, McKinsey Global Institute)'}"></span>`
  ).join('');

  const stage2Cells = Array.from({ length: 100 }, (_, i) =>
    i < solCountCells
      ? `<span class="w-cell solana" title="Deployed on Solana: ${solCount} RWAs (${solCountPct.toFixed(1)}% of CoinGecko RWAs)"></span>`
      : `<span class="w-cell rwa-other" title="Other Chains Only: ${otherChainCount} RWAs"></span>`
  ).join('');

  const stage3Cells = Array.from({ length: 100 }, () =>
    `<span class="w-cell solana" title="Solana Onchain: ${solCount} RWAs · ${g.activeIssuersCount} SPL Mints · ${fmtUsd(solMetric)} (${solOfGlobalPct.toFixed(2)}% of Global RWA)"></span>`
  ).join('');

  host.innerHTML = `
  <div class="microscope-grid" role="img" aria-label="3-stage cascade from ~$900T World Real and Financial Assets to Global Tokenized RWAs and Solana Onchain Capture">
    <div class="waffle-stage">
      <div class="waffle-head">
        <span class="waffle-title c-yellow">01 · WORLD REAL &amp; FINANCIAL ASSETS</span>
        <span class="waffle-total">~$900T</span>
      </div>
      <div class="waffle-matrix">${stage1Cells}</div>
      <div class="waffle-legend">
        <span class="waffle-legend-item"><span class="w-swatch sw-yellow"></span>Untokenized (~$900T-$1000T): ${(100 - tokenizedOfWorldPct).toFixed(4)}%</span>
        <span class="waffle-legend-item"><span class="w-swatch sw-sky"></span>Tokenized: ${fmtUsd(tokenizedMcap)} (${tokenizedOfWorldPct.toFixed(4)}%)</span>
      </div>
    </div>

    <div class="waffle-stage">
      <div class="waffle-head">
        <span class="waffle-title c-sky">02 · GLOBAL TOKENIZED RWAs (${tokenizedCount})</span>
        <span class="waffle-total">${fmtUsd(univMetric)}</span>
      </div>
      <div class="waffle-matrix">${stage2Cells}</div>
      <div class="waffle-legend">
        <span class="waffle-legend-item"><span class="w-swatch sw-green"></span>On Solana: ${solCount} RWAs (${solCountPct.toFixed(1)}%)</span>
        <span class="waffle-legend-item"><span class="w-swatch sw-sky"></span>Other Chains: ${otherChainCount}</span>
      </div>
    </div>

    <div class="waffle-stage">
      <div class="waffle-head">
        <span class="waffle-title c-green">03 · RWA IN SOLANA (${solCount})</span>
        <span class="waffle-total">${fmtUsd(solMetric)}</span>
      </div>
      <div class="waffle-matrix">${stage3Cells}</div>
      <div class="waffle-legend">
        <span class="waffle-legend-item"><span class="w-swatch sw-green"></span>${fmtUsd(solMetric)} ${isStock ? 'Mcap' : '24h Vol'} (${solOfGlobalPct.toFixed(2)}% All RWAs)</span>
        <span class="waffle-legend-item"><span class="w-swatch sw-green"></span>${g.activeIssuersCount}/${g.catalogMintsCount || 501} Active SPL Mints</span>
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
    (x) => (isStock ? x.marketCapUsd > 0 : x.volume24hUsd > 0)
  );
  const issuers = [...rawIssuers]
    .sort((a, b) => (isStock ? b.marketCapUsd - a.marketCapUsd : b.volume24hUsd - a.volume24hUsd))
    .slice(0, 5);

  const palette = ['#14F195', '#38bdf8', '#eab308', '#a1a8b3', '#565d6a'];
  const w = 440;
  const gap = 2;
  const totalGaps = Math.max(0, issuers.length - 1) * gap;
  const availW = w - totalGaps;

  const rawWidths = issuers.map((iss) => {
    const share = isStock ? iss.mcapSharePct : iss.volumeSharePct;
    return Math.max(4, (share / 100) * availW);
  });
  const rawSum = rawWidths.reduce((s, v) => s + v, 0) || 1;
  const normWidths = rawWidths.map((v) => (v / rawSum) * availW);

  let offset = 0;
  const segs = issuers
    .map((_, idx) => {
      const segW = normWidths[idx];
      const rect = `<rect x="${offset.toFixed(1)}" y="6" width="${segW.toFixed(1)}" height="14" rx="2" fill="${palette[idx % palette.length]}"/>`;
      offset += segW + gap;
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
      <text x="16" y="${y}" fill="#ffffff" font-size="12" font-weight="600" font-family="JetBrains Mono,monospace">${escHtml(iss.issuer)}</text>
      <text x="155" y="${y}" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${iss.activeMints} mints</text>
      <text x="315" y="${y}" text-anchor="end" fill="#ffffff" font-size="11.5" font-family="JetBrains Mono,monospace">${fmtUsd(usdVal)}</text>
      <text x="${w}" y="${y}" text-anchor="end" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${share.toFixed(1)}%</text>`;
    })
    .join('');

  const h = 36 + issuers.length * 22 + 8;
  host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Solana RWA issuer breakdown">${segs}${legend}</svg>`;
}

function renderSankeyFlow(data) {
  const host = document.getElementById('sankey-chart');
  const kpiHost = document.getElementById('sankey-kpis');
  const titleEl = document.getElementById('sankey-title');
  const pillEl = document.getElementById('sankey-mode-pill');
  if (!host || !kpiHost) return;

  const isStock = state.mode === 'stock';
  const g = data.global;
  const total = isStock ? g.totalSolanaMarketCapUsd : g.totalSolanaVolume24hUsd;
  if (titleEl) {
    titleEl.textContent = isStock
      ? 'Solana RWA Capital Flow (All-Time Circulating Mcap)'
      : 'Solana RWA Capital Flow (24H DEX Volume)';
  }
  if (pillEl) {
    pillEl.textContent = isStock
      ? `${g.stockAbsorptionPct.toFixed(1)}% Tracked Cohort`
      : `${g.absorptionPct.toFixed(1)}% Tracked Cohort`;
  }
  if (!(total > 0)) {
    host.innerHTML = '';
    return;
  }

  // Left nodes: SPL Issuers (exact sum === total)
  const rawLeft = (data.issuerBreakdown || [])
    .map((x) => ({
      label: x.issuer,
      val: isStock ? x.marketCapUsd : x.volume24hUsd,
      sub: `${x.activeMints} mints`,
    }))
    .filter((x) => x.val > 0)
    .sort((a, b) => b.val - a.val);

  const leftNodes = rawLeft.slice(0, 5);
  if (rawLeft.length > 5) {
    const restVal = rawLeft.slice(5).reduce((s, x) => s + x.val, 0);
    if (restVal / total >= 0.001) {
      leftNodes.push({ label: 'Other Issuers', val: restVal, sub: `${rawLeft.length - 5} issuers` });
    }
  }

  // Right nodes: Asset Categories (exact sum === total)
  const catNames = { stock: 'Equities & Pre-IPO', etf: 'ETFs & Indices', commodity: 'Commodities (Gold/Silver)' };
  const catMap = new Map();
  for (const a of data.assets || []) {
    const val = isStock ? a.solanaMarketCapUsd : a.solanaVolume24hUsd;
    if (!(val > 0)) continue;
    const key = a.category || 'other';
    const prev = catMap.get(key) || { label: catNames[key] || key, val: 0, count: 0 };
    prev.val += val;
    prev.count += 1;
    catMap.set(key, prev);
  }
  const rightNodes = [...catMap.values()]
    .sort((a, b) => b.val - a.val)
    .map((c) => ({ label: c.label, val: c.val, sub: `${c.count} RWAs` }));

  const topIssuer = leftNodes[0];
  const topCat = rightNodes[0];
  kpiHost.innerHTML = `
    <div class="sankey-kpi">
      <span class="sankey-kpi-val mono">${topIssuer ? fmtUsd(topIssuer.val) : '--'}</span>
      <span class="sankey-kpi-label">${topIssuer ? `Top Issuer: ${escHtml(topIssuer.label)} (${((topIssuer.val / total) * 100).toFixed(1)}%)` : 'Top Issuer'}</span>
    </div>
    <div class="sankey-kpi">
      <span class="sankey-kpi-val accent mono">${fmtUsd(total)}</span>
      <span class="sankey-kpi-label">${isStock ? 'Total Solana Circulating RWA Mcap' : 'Total Solana 24H RWA DEX Volume'}</span>
    </div>
    <div class="sankey-kpi">
      <span class="sankey-kpi-val mono">${topCat ? `${((topCat.val / total) * 100).toFixed(1)}%` : '--'}</span>
      <span class="sankey-kpi-label">${topCat ? `${escHtml(topCat.label)} (${fmtUsd(topCat.val)})` : 'Dominant Category'}</span>
    </div>`;

  const W = 960;
  const H = 340;
  const topY = 44;
  const plotH = 266;
  const barW = 16;
  const leftX = 186;
  const midX = 452;
  const rightX = 718;

  const issuerColors = {
    xStocks: '#14F195',
    Backpack: '#38bdf8',
    PreStocks: '#f59e0b',
    Ondo: '#a78bfa',
    Paxos: '#fb7185',
    Tether: '#eab308',
    'Other Issuers': '#64748b',
  };
  const catColors = ['#14F195', '#38bdf8', '#f59e0b', '#a78bfa'];

  function layoutColumn(nodes, gap, minH) {
    const count = nodes.length;
    const totalGap = Math.max(0, count - 1) * gap;
    const availH = Math.max(40, plotH - totalGap);
    const rawH = nodes.map((n) => Math.max(minH, (n.val / total) * availH));
    const sumRaw = rawH.reduce((s, v) => s + v, 0) || 1;
    const scale = availH / sumRaw;
    let y = topY;
    return nodes.map((n, idx) => {
      const h = rawH[idx] * scale;
      const out = { ...n, y, h, pct: (n.val / total) * 100 };
      y += h + gap;
      return out;
    });
  }

  const leftLayout = layoutColumn(leftNodes, 12, 18);
  const rightLayout = layoutColumn(rightNodes, 16, 22);

  const centerH = plotH - 16;
  const centerY = topY + 8;

  function ribbonPath(x1, y1Top, y1Bot, x2, y2Top, y2Bot) {
    const mx = ((x1 + x2) / 2).toFixed(1);
    return `M${x1},${y1Top.toFixed(1)} C${mx},${y1Top.toFixed(1)} ${mx},${y2Top.toFixed(1)} ${x2},${y2Top.toFixed(1)} L${x2},${y2Bot.toFixed(1)} C${mx},${y2Bot.toFixed(1)} ${mx},${y1Bot.toFixed(1)} ${x1},${y1Bot.toFixed(1)} Z`;
  }

  let curMidL = centerY;
  const leftRibbons = leftLayout
    .map((n) => {
      const sliceH = Math.max(2, (n.val / total) * centerH);
      const yMidTop = curMidL;
      const yMidBot = Math.min(centerY + centerH, curMidL + sliceH);
      curMidL = yMidBot;
      const col = issuerColors[n.label] || '#64748b';
      const d = ribbonPath(leftX + barW, n.y, n.y + n.h, midX, yMidTop, yMidBot);
      const tip = `${n.label}: ${fmtUsd(n.val)} (${n.pct.toFixed(1)}%) · ${n.sub}`;
      return `<path class="sankey-ribbon" d="${d}" fill="${col}" fill-opacity="0.26"><title>${escHtml(tip)}</title></path>`;
    })
    .join('');

  let curMidR = centerY;
  const rightRibbons = rightLayout
    .map((n, idx) => {
      const sliceH = Math.max(2, (n.val / total) * centerH);
      const yMidTop = curMidR;
      const yMidBot = Math.min(centerY + centerH, curMidR + sliceH);
      curMidR = yMidBot;
      const col = catColors[idx % catColors.length];
      const d = ribbonPath(midX + barW, yMidTop, yMidBot, rightX, n.y, n.y + n.h);
      const tip = `${n.label}: ${fmtUsd(n.val)} (${n.pct.toFixed(1)}%) · ${n.sub}`;
      return `<path class="sankey-ribbon" d="${d}" fill="${col}" fill-opacity="0.30"><title>${escHtml(tip)}</title></path>`;
    })
    .join('');

  const leftBars = leftLayout
    .map((n) => {
      const col = issuerColors[n.label] || '#64748b';
      const cy = n.y + n.h / 2;
      const twoLine = n.h >= 28;
      const labelSvg = twoLine
        ? `<text x="${leftX - 12}" y="${(cy - 3).toFixed(1)}" text-anchor="end" fill="#ffffff" font-size="12.5" font-weight="600" font-family="Inter,system-ui,sans-serif">${escHtml(n.label)}</text>
           <text x="${leftX - 12}" y="${(cy + 12).toFixed(1)}" text-anchor="end" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">${fmtUsd(n.val)} · ${n.pct.toFixed(1)}%</text>`
        : `<text x="${leftX - 12}" y="${(cy + 4).toFixed(1)}" text-anchor="end" fill="#ffffff" font-size="11.5" font-weight="600" font-family="Inter,system-ui,sans-serif">${escHtml(n.label)} <tspan fill="#8b929e" font-size="10.5" font-family="JetBrains Mono,monospace">${n.pct.toFixed(1)}%</tspan></text>`;
      return `
        <rect x="${leftX}" y="${n.y.toFixed(1)}" width="${barW}" height="${n.h.toFixed(1)}" rx="4" fill="${col}"><title>${escHtml(`${n.label}: ${fmtUsd(n.val)}`)}</title></rect>
        ${labelSvg}`;
    })
    .join('');

  const rightBars = rightLayout
    .map((n, idx) => {
      const col = catColors[idx % catColors.length];
      const cy = n.y + n.h / 2;
      const twoLine = n.h >= 28;
      const labelSvg = twoLine
        ? `<text x="${rightX + barW + 12}" y="${(cy - 3).toFixed(1)}" text-anchor="start" fill="#ffffff" font-size="12.5" font-weight="600" font-family="Inter,system-ui,sans-serif">${escHtml(n.label)}</text>
           <text x="${rightX + barW + 12}" y="${(cy + 12).toFixed(1)}" text-anchor="start" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">${fmtUsd(n.val)} · ${n.pct.toFixed(1)}%</text>`
        : `<text x="${rightX + barW + 12}" y="${(cy + 4).toFixed(1)}" text-anchor="start" fill="#ffffff" font-size="11.5" font-weight="600" font-family="Inter,system-ui,sans-serif">${escHtml(n.label)} <tspan fill="#8b929e" font-size="10.5" font-family="JetBrains Mono,monospace">${n.pct.toFixed(1)}%</tspan></text>`;
      return `
        <rect x="${rightX}" y="${n.y.toFixed(1)}" width="${barW}" height="${n.h.toFixed(1)}" rx="4" fill="${col}"><title>${escHtml(`${n.label}: ${fmtUsd(n.val)}`)}</title></rect>
        ${labelSvg}`;
    })
    .join('');

  host.innerHTML = `
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Solana RWA capital flow Sankey from SPL issuers to asset classes">
    <text x="${leftX}" y="20" text-anchor="end" fill="#8b929e" font-size="10.5" letter-spacing="1.2" font-family="JetBrains Mono,monospace">SPL ISSUERS</text>
    <text x="${midX + barW / 2}" y="20" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="600" letter-spacing="0.8" font-family="JetBrains Mono,monospace">SOLANA ONCHAIN · ${fmtUsd(total)}</text>
    <text x="${rightX + barW}" y="20" text-anchor="start" fill="#8b929e" font-size="10.5" letter-spacing="1.2" font-family="JetBrains Mono,monospace">ASSET CLASSES</text>
    ${leftRibbons}
    ${rightRibbons}
    ${leftBars}
    <rect x="${midX}" y="${centerY.toFixed(1)}" width="${barW}" height="${centerH.toFixed(1)}" rx="5" fill="#38bdf8"/>
    ${rightBars}
  </svg>`;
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
  const useLiq = state.sort === 'liq';
  const useMcap = state.sort === 'mcap' || (isStock && state.sort === 'vol');
  const usePct = state.sort === 'absorption';
  const sorted = filtered.slice(0, 15);

  const chartTitle = useLiq
    ? 'Top Solana RWA Real DEX Liquidity'
    : usePct
      ? (isStock ? 'Top Solana Onchain Mcap Share (%)' : 'Top Solana 24H Volume Share (%)')
      : useMcap
        ? 'Top Solana Onchain RWA Market Cap (All-Time)'
        : 'Top Solana RWA 24H DEX Volume & Share';
  document.getElementById('chart-absorption-title').textContent = chartTitle;
  document.getElementById('chart-count-pill').textContent = `Top ${sorted.length} of ${filtered.length}`;

  const rowH = 26;
  const padTop = 6;
  const width = 620;
  const labelW = 66;
  const barX = labelW + 8;
  const barMaxW = 376;
  const height = padTop + sorted.length * rowH + 6;
  const getMetric = (a) => {
    if (useLiq) return a.solanaLiquidityUsd;
    if (usePct) return isStock ? a.stockAbsorptionPct : a.absorptionPct;
    if (useMcap) return a.solanaMarketCapUsd;
    return a.solanaVolume24hUsd;
  };
  const maxVal = usePct ? 100 : Math.max(1, ...sorted.map(getMetric));

  const rowsSvg = sorted
    .map((a, idx) => {
      const y = padTop + idx * rowH;
      const pct = isStock ? a.stockAbsorptionPct : a.absorptionPct;
      const metricVal = getMetric(a);
      const w = Math.max(metricVal > 0 ? 3 : 0, (metricVal / maxVal) * barMaxW);
      const col1Text = useLiq
        ? fmtUsd(a.solanaLiquidityUsd)
        : useMcap
          ? fmtUsd(a.solanaMarketCapUsd)
          : fmtUsd(a.solanaVolume24hUsd);
      const col2Text = isStock ? `${pct.toFixed(0)}% RWA` : `${pct.toFixed(1)}% share`;
      const barColor = a.untapped ? '#565d6a' : '#14F195';
      const tip = `${a.ticker} (${a.name}): ${isStock ? `${fmtUsd(a.solanaMarketCapUsd)} Solana Mcap (${pct.toFixed(1)}% of Global RWA)` : `${fmtUsd(a.solanaVolume24hUsd)} Solana 24h Vol (${pct.toFixed(2)}% global share)`} — Click to inspect issuers`;
      return `
      <g class="chart-bar-group" data-chart-id="${escHtml(a.id)}">
        <title>${escHtml(tip)}</title>
        <text x="0" y="${y + 15}" fill="#ffffff" font-size="11.5" font-weight="600" font-family="JetBrains Mono,monospace">${escHtml(a.ticker)}</text>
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
  const trackW = 362;
  const trackY = 104;
  const fillW = vol <= 0 ? 0 : Math.max(8, Math.round(ratio * trackW));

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
    <text x="${trackX + trackW}" y="70" text-anchor="end" fill="#8b929e" font-size="12" font-family="JetBrains Mono,monospace">${data.global.absorptionPct.toFixed(2)}% cohort</text>
    <rect x="${trackX}" y="${trackY}" width="${trackW}" height="16" rx="8" fill="#181c24" stroke="#2c323e" stroke-width="1"/>
    ${fillW > 0 ? `<rect x="${trackX}" y="${trackY}" width="${fillW}" height="16" rx="8" fill="#14F195"/><circle cx="${trackX + fillW}" cy="${trackY + 8}" r="5" fill="#07080a" stroke="#14F195" stroke-width="2.5"/>` : ''}
    ${ticksSvg}
    <text x="${trackX}" y="186" fill="#565d6a" font-size="10.5" font-family="JetBrains Mono,monospace">Log scale ($0 – $100M/day) · ${data.global.trackedCount} RWAs tracked</text>
  </svg>`;

  const topDrivers = [...data.assets].sort((a, b) => b.solanaVolume24hUsd - a.solanaVolume24hUsd).slice(0, 5);
  driversHost.innerHTML =
    '<span class="eyebrow">TOP DAILY VOLUME DRIVERS</span>' +
    topDrivers
      .map((a) => {
        const shareOfSol = vol > 0 ? (a.solanaVolume24hUsd / vol) * 100 : 0;
        return `<div class="driver-row"><span>${escHtml(a.ticker)} <span class="muted">${escHtml(a.name)}</span></span><span>${fmtUsd(a.solanaVolume24hUsd)} <span class="muted">(${shareOfSol.toFixed(1)}%)</span></span></div>`;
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

function syncSortAria() {
  document.querySelectorAll('th.sortable').forEach((th) => {
    th.setAttribute('aria-sort', state.sort === th.dataset.sort ? 'descending' : 'none');
  });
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
    ? `Solana Circulating Mcap: ${fmtUsd(g.totalSolanaMarketCapUsd)} vs Tracked ${g.trackedCount}-RWA Cohort: ${fmtUsd(g.totalIssuedMarketCapUsd)} (${g.universeStockAbsorptionPct.toFixed(2)}% of ${g.universeAssetCount} CoinGecko RWAs)`
    : `Solana DEX 24h Vol: ${fmtUsd(g.totalSolanaVolume24hUsd)} vs Tracked ${g.trackedCount}-RWA Cohort: ${fmtUsd(g.totalGlobalVolume24hUsd)} (${g.universeAbsorptionPct.toFixed(2)}% of ${g.universeAssetCount} CoinGecko RWAs)`;

  document.getElementById('kpi-sol-liq').textContent = fmtUsd(g.totalSolanaLiquidityUsd);
  document.getElementById('kpi-sol-mcap').textContent = fmtUsd(g.totalSolanaMarketCapUsd);
  document.getElementById('kpi-depth-ratio').textContent = `${g.depthRatioPct.toFixed(2)}%`;

  document.getElementById('label-sol-share').textContent = isStock
    ? `Solana Onchain Mcap: ${pct.toFixed(1)}%`
    : `Solana DEXs (24H): ${pct.toFixed(1)}%`;
  document.getElementById('label-other-share').textContent = `Other Chains / CEXs: ${otherPct.toFixed(1)}%`;
  document.getElementById('global-bar-fill').style.width = `${pct > 0 ? Math.max(1.5, Math.min(100, pct)) : 0}%`;

  document.getElementById('editorial-headline').textContent =
    isStock && data.headlineStock ? data.headlineStock : data.headline;
  document.getElementById('methodology-note').textContent = data.methodology;
  document.getElementById('updated-at').textContent = `UPDATED ${data.updatedAt.slice(11, 19)} UTC`;
  const issuersBadge = document.getElementById('issuers-badge');
  issuersBadge.textContent = `ACTIVE SPL MINTS · ${g.activeIssuersCount} / ${g.catalogMintsCount || 501}`;
  issuersBadge.title = 'Active Solana SPL mints with live volume24hUsd > 0, liquidityUsd > 0, or marketCapUsd > 0 out of all cataloged mints';
  document.getElementById('btn-open-svg').href = buildCardUrl(null);
  document.getElementById('th-absorption').textContent = isStock
    ? 'Solana Share (All-Time Mcap) ↕'
    : 'Solana Absorption (24H Vol) ↕';

  syncSortAria();
  updateCategoryCounts(data);
  renderPulseStrip(data);
  renderFunnelChart(data);
  renderVerdictChart(data);
  renderSankeyFlow(data);
  renderVolumeThermometer(data);
  renderAbsorptionChart();
}

function renderIssuerDrawer(asset) {
  const cards = asset.issuers
    .map((iss) => {
      const solscanHref = safeUrl(iss.solscanUrl);
      const poolHref = safeUrl(iss.topPoolUrl);
      const shortMint = `${iss.mint.slice(0, 4)}…${iss.mint.slice(-4)}`;
      const rpcTag = iss.rpcVerified && iss.tokenProgram
        ? `<span class="rpc-badge ${iss.tokenProgram === 'Token-2022' ? 'rpc-badge-2022' : ''}" title="Verified directly via Solana mainnet-beta RPC (${iss.decimals ?? '?'} decimals)">${escHtml(iss.tokenProgram)}${iss.decimals !== null ? ` · ${iss.decimals}d` : ''}</span>`
        : '';
      return `
      <div class="issuer-card">
        <div class="issuer-card-top">
          <span>${escHtml(iss.issuer)} · ${escHtml(iss.symbol)}${rpcTag}</span>
          <span class="pos">${fmtUsd(iss.liquidityUsd)} Liq</span>
        </div>
        <div class="muted">24h Vol: ${fmtUsd(iss.volume24hUsd)} · Mcap: ${fmtUsd(iss.marketCapUsd)}</div>
        <div class="issuer-card-links">
          ${solscanHref ? `<a href="${solscanHref}" target="_blank" rel="noopener noreferrer">Solscan (${escHtml(shortMint)}) ↗</a>` : ''}
          ${poolHref ? `<a href="${poolHref}" target="_blank" rel="noopener noreferrer">DEX Pool ↗</a>` : ''}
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
      const barW = pct >= 0.01 ? Math.max(3, Math.min(100, pct)) : 0;

      const activeIssuers = a.issuers.filter((i) => i.liquidityUsd > 0 || i.volume24hUsd > 0 || i.marketCapUsd > 0);
      const issuerBadges = activeIssuers
        .map((i) => `<span class="issuer-tag" title="${escHtml(`${i.symbol}: Vol ${fmtUsd(i.volume24hUsd)} · Liq ${fmtUsd(i.liquidityUsd)}`)}">${escHtml(i.issuer)}</span>`)
        .join('');

      const nativeBadge = !a.untapped && a.solanaNative
        ? '<span class="native-tag" title="100% of tracked tokenized supply is issued natively on Solana">Solana-Native</span>'
        : '';
      const statusBadge = a.untapped
        ? `<span class="untapped-tag">Untapped on Solana</span>${issuerBadges}`
        : `${nativeBadge}${issuerBadges}`;

      const imgSrc = safeUrl(a.image);
      const fallbackText = escHtml(a.ticker.slice(0, 3));
      const iconHtml = imgSrc
        ? `<img class="asset-icon" src="${imgSrc}" alt="${escHtml(a.ticker)}" loading="lazy" /><span class="asset-icon-fallback is-hidden">${fallbackText}</span>`
        : `<span class="asset-icon-fallback">${fallbackText}</span>`;

      const subMetric = isStock
        ? `Sol Mcap: ${fmtUsd(a.solanaMarketCapUsd)} / ${fmtUsd(a.issuedMarketCapUsd)}`
        : `Sol Vol: ${fmtUsd(a.solanaVolume24hUsd)} / ${fmtUsd(a.globalVolume24hUsd)}`;

      const globalSub = `Global RWA: ${fmtUsd(a.issuedMarketCapUsd)} (${a.depthRatioPct.toFixed(1)}% TVL/Mcap)`;

      const isExpanded = state.expandedId === a.id;
      const solscanHref = safeUrl(a.solscanUrl);
      const poolHref = safeUrl(a.topPoolUrl);
      const safeId = escHtml(a.id);

      return `
      <tr class="asset-row" data-row-id="${safeId}">
        <td>
          <div class="asset-cell">
            ${iconHtml}
            <div class="asset-info">
              <div class="asset-top">
                <span class="ticker">${escHtml(a.ticker)}</span>
                <span class="asset-name muted mono" title="${escHtml(a.name)}">${escHtml(a.name)}</span>
                <span class="cat-tag">${escHtml(a.category)}</span>
                ${statusBadge}
              </div>
              <div class="asset-links">
                <span class="mono">${fmtPrice(a.priceUsd)}</span>
                ${solscanHref ? `<a href="${solscanHref}" target="_blank" rel="noopener noreferrer">Solscan ↗</a>` : ''}
                ${poolHref ? `<a href="${poolHref}" target="_blank" rel="noopener noreferrer">Top Pool ↗</a>` : ''}
                <span class="mono">${isExpanded ? '▴ Hide mints' : `▾ ${a.issuers.length} mint${a.issuers.length > 1 ? 's' : ''}`}</span>
              </div>
            </div>
          </div>
        </td>
        <td class="share-cell">
          <span class="share-val mono">${pct.toFixed(2)}%</span>
          <div class="mini-track"><div class="mini-fill" data-fill-w="${barW}"></div></div>
          <span class="liq-sub mono">${subMetric}</span>
        </td>
        <td>
          <div class="trend-cell">
            ${sparklineSvg(a.sparkline7d, a.trend7dPct)}
            <div class="trend-nums">
              <span class="mono ${delta7Class}">${delta7Sign}${a.trend7dPct.toFixed(2)}% <span class="muted">7d</span></span>
              <span class="liq-sub mono ${delta24Class}">${delta24Sign}${a.change24hPct.toFixed(2)}% <span class="muted">24h</span></span>
            </div>
          </div>
        </td>
        <td>
          <span class="mono">${fmtUsd(a.solanaLiquidityUsd)} DEX Liq</span>
          <span class="liq-sub mono">${globalSub}</span>
        </td>
        <td class="right">
          <div class="row-actions">
            <button class="btn btn-xs" data-action="x" data-id="${safeId}" type="button" aria-label="Share ${escHtml(a.ticker)} on X"><img src="/xcom.svg" alt="" class="icon-x icon-x-xs" aria-hidden="true" />Share</button>
            <button class="btn btn-xs" data-action="embed" data-id="${safeId}" type="button">Embed</button>
            <button class="btn btn-xs" data-action="png" data-id="${safeId}" type="button">PNG</button>
          </div>
        </td>
      </tr>${isExpanded ? renderIssuerDrawer(a) : ''}`;
    })
    .join('');

  tbody.querySelectorAll('.mini-fill[data-fill-w]').forEach((el) => {
    el.style.width = `${el.dataset.fillW}%`;
  });
}

// CSP-compliant delegated image fallback listener
document.getElementById('asset-rows').addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (img && img.classList && img.classList.contains('asset-icon')) {
      img.classList.add('is-hidden');
      if (img.nextElementSibling) img.nextElementSibling.classList.remove('is-hidden');
    }
  },
  true
);

document.getElementById('modal-img')?.addEventListener('error', () => {
  showToast('Card preview unavailable — try Live SVG ↗');
});

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    state.mode = btn.dataset.mode;
    syncUrlState();
    if (state.data) {
      renderHero(state.data);
      renderTable();
    }
  });
});

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    state.category = btn.dataset.cat;
    syncUrlState();
    renderAbsorptionChart();
    renderTable();
  });
});

document.getElementById('search-input').addEventListener('input', (e) => {
  state.search = e.target.value;
  syncUrlState();
  renderAbsorptionChart();
  renderTable();
});

document.getElementById('sort-select').addEventListener('change', (e) => {
  state.sort = e.target.value;
  syncSortAria();
  syncUrlState();
  renderAbsorptionChart();
  renderTable();
});

function toggleHeaderSort(th) {
  const key = th.dataset.sort;
  state.sort = state.sort === key ? 'vol' : key;
  document.getElementById('sort-select').value = state.sort;
  syncSortAria();
  syncUrlState();
  renderAbsorptionChart();
  renderTable();
}

document.querySelectorAll('th.sortable').forEach((th) => {
  th.addEventListener('click', () => toggleHeaderSort(th));
  th.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleHeaderSort(th);
    }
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

document.querySelector('.pulse-grid')?.addEventListener('click', (e) => {
  const rowBtn = e.target.closest('[data-pulse-id]');
  if (!rowBtn || !state.data) return;
  const id = rowBtn.dataset.pulseId;
  state.category = 'all';
  state.search = '';
  document.getElementById('search-input').value = '';
  document.querySelectorAll('.filter-btn').forEach((b) => {
    const active = b.dataset.cat === 'all';
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  state.showAll = true;
  state.expandedId = id;
  renderAbsorptionChart();
  renderTable();
  const row = document.querySelector(`tr[data-row-id="${CSS.escape(id)}"]`);
  if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
  const seq = modalSeq;
  copyPngToClipboardSync(state.modalAssetId)
    .then(() => {
      if (seq !== modalSeq) return;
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
  const ctrl = new AbortController();
  const timeoutId = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch('/api/rwa', { signal: ctrl.signal });
    if (!res.ok) throw new Error(`API ${res.status}`);
    state.data = await res.json();
    document.getElementById('app-main')?.classList.remove('is-loading');
    renderHero(state.data);
    renderTable();
  } catch (err) {
    document.getElementById('app-main')?.classList.remove('is-loading');
    const msg = `Failed to load live data: ${err.message}`;
    const headlineEl = document.getElementById('editorial-headline');
    if (headlineEl) headlineEl.textContent = msg;
    const updatedEl = document.getElementById('updated-at');
    if (updatedEl) updatedEl.textContent = 'FEED UNAVAILABLE';
    const tbody = document.getElementById('asset-rows');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="5" class="loading-cell mono">${escHtml(msg)}</td></tr>`;
    }
  } finally {
    clearTimeout(timeoutId);
  }
}

hydrateStateFromUrl();
init();
