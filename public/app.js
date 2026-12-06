const state = { data: null, category: 'all', mode: 'flow', search: '', sort: 'vol' };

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
  setTimeout(() => el.classList.remove('show'), 2200);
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

async function renderPngBlob(assetTicker = null) {
  const params = new URLSearchParams();
  if (assetTicker) params.set('asset', assetTicker);
  if (state.mode === 'stock') params.set('mode', 'stock');
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`/api/card.svg${qs}`);
  const svgText = await res.text();
  const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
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
  });
}

async function downloadPng(assetTicker = null) {
  const pngBlob = await renderPngBlob(assetTicker);
  const url = URL.createObjectURL(pngBlob);
  const link = document.createElement('a');
  link.download = `solana-rwa-${(assetTicker || 'index').toLowerCase()}-${state.mode}.png`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Downloaded ${link.download}`);
}

async function copyEmbed(assetTicker = null) {
  const origin = window.location.origin;
  const params = new URLSearchParams();
  if (assetTicker) params.set('asset', assetTicker);
  if (state.mode === 'stock') params.set('mode', 'stock');
  const qs = params.toString() ? `?${params.toString()}` : '';
  const alt = assetTicker ? `${assetTicker} Solana RWA Absorption` : 'Solana RWA Absorption Meter';
  const snippet = `<img src="${origin}/api/card.svg${qs}" alt="${alt}" width="1200" height="630" />`;
  await navigator.clipboard.writeText(snippet);
  showToast('Copied live <img> embed for Substack / newsletter');
}

async function shareOnX(text, assetTicker = null) {
  let copied = false;
  try {
    const pngBlob = await renderPngBlob(assetTicker);
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      copied = true;
    } else {
      await downloadPng(assetTicker);
    }
  } catch {
    try { await downloadPng(assetTicker); } catch { /* ignore */ }
  }
  const url = window.location.href;
  const intent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  window.open(intent, '_blank', 'noopener,noreferrer');
  showToast(copied ? 'PNG copied — press Ctrl+V in X to attach' : 'PNG downloaded — attach it in X');
}

function renderFunnelChart(data) {
  const host = document.getElementById('funnel-chart');
  if (!host) return;
  const g = data.global;
  const maxLog = Math.log10(Math.max(10, g.totalRealWorldMarketCapUsd));
  const stages = [
    {
      step: '01 · TRADFI REAL-WORLD MCAP',
      val: fmtUsd(g.totalRealWorldMarketCapUsd),
      sub: `${(100 - g.tokenizedOfRealWorldPct).toFixed(3)}% Untokenized TAM`,
      ratio: 1,
      fill: '#eab308',
      labelColor: '#eab308',
    },
    {
      step: '02 · GLOBAL TOKENIZED RWA (ALL CHAINS)',
      val: fmtUsd(g.totalIssuedMarketCapUsd),
      sub: `${g.tokenizedOfRealWorldPct.toFixed(4)}% of TradFi`,
      ratio: Math.max(0.28, Math.log10(Math.max(10, g.totalIssuedMarketCapUsd)) / maxLog),
      fill: '#38bdf8',
      labelColor: '#38bdf8',
    },
    {
      step: '03 · SOLANA ONCHAIN CAPTURE (MULTI-ISSUER)',
      val: fmtUsd(g.totalSolanaMarketCapUsd),
      sub: `${g.stockAbsorptionPct.toFixed(2)}% of Global RWA · ${fmtUsd(g.totalSolanaLiquidityUsd)} DEX Liq`,
      ratio: Math.max(0.18, Math.log10(Math.max(10, g.totalSolanaMarketCapUsd)) / maxLog),
      fill: '#14F195',
      labelColor: '#14F195',
    },
  ];

  const w = 1100;
  const barMax = 680;
  const rowH = 44;
  const h = stages.length * rowH + 10;

  const rows = stages
    .map((s, i) => {
      const y = 6 + i * rowH;
      const bw = Math.round(s.ratio * barMax);
      return `
      <text x="0" y="${y + 14}" fill="${s.labelColor}" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">${s.step}</text>
      <rect x="0" y="${y + 20}" width="${barMax}" height="10" rx="3" fill="#0d0f13" stroke="#1c2028" stroke-width="1"/>
      <rect x="0" y="${y + 20}" width="${bw}" height="10" rx="3" fill="${s.fill}"/>
      <text x="${barMax + 20}" y="${y + 27}" fill="#ffffff" font-size="17" font-weight="700" font-family="JetBrains Mono,monospace">${s.val}</text>
      <text x="${w}" y="${y + 26}" text-anchor="end" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${s.sub}</text>`;
    })
    .join('');

  host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="3-Stage TradFi to Solana Funnel">${rows}</svg>`;
}

function renderVerdictChart(data) {
  const host = document.getElementById('verdict-chart');
  if (!host) return;
  const issuers = (data.issuerBreakdown || []).filter((x) => x.volume24hUsd > 0 || x.liquidityUsd > 0).slice(0, 5);
  const grays = ['#ffffff', '#a1a8b3', '#6b7280', '#4b5563', '#374151'];

  const w = 440;
  const barW = 440;
  let offset = 0;
  const segs = issuers
    .map((iss, idx) => {
      const segW = Math.max(4, (iss.volumeSharePct / 100) * barW);
      const rect = `<rect x="${offset.toFixed(1)}" y="6" width="${segW.toFixed(1)}" height="14" rx="2" fill="${grays[idx % grays.length]}"/>`;
      offset += segW + 2;
      return rect;
    })
    .join('');

  const legend = issuers
    .map((iss, idx) => {
      const y = 42 + idx * 22;
      return `
      <rect x="0" y="${y - 9}" width="8" height="8" rx="2" fill="${grays[idx % grays.length]}"/>
      <text x="16" y="${y}" fill="#ffffff" font-size="12" font-weight="600" font-family="JetBrains Mono,monospace">${iss.issuer}</text>
      <text x="155" y="${y}" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${iss.activeMints} mints</text>
      <text x="315" y="${y}" text-anchor="end" fill="#ffffff" font-size="11.5" font-family="JetBrains Mono,monospace">${fmtUsd(iss.volume24hUsd)}</text>
      <text x="${w}" y="${y}" text-anchor="end" fill="#8b929e" font-size="11.5" font-family="JetBrains Mono,monospace">${iss.volumeSharePct.toFixed(1)}%</text>`;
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
    .sort((a, b) => (isStock ? b.stockAbsorptionPct - a.stockAbsorptionPct : b.absorptionPct - a.absorptionPct))
    .slice(0, 15);

  document.getElementById('chart-absorption-title').textContent = isStock
    ? 'Solana Absorption by Asset (All-Time Mcap)'
    : 'Solana Absorption by Asset (24H Flow)';
  document.getElementById('chart-count-pill').textContent = `Top ${sorted.length} of ${filtered.length}`;

  const rowH = 26;
  const padTop = 6;
  const width = 620;
  const labelW = 66;
  const barX = labelW + 8;
  const barMaxW = 386;
  const height = padTop + sorted.length * rowH + 6;
  const maxPct = Math.max(10, ...sorted.map((a) => (isStock ? a.stockAbsorptionPct : a.absorptionPct)));

  const rowsSvg = sorted
    .map((a, idx) => {
      const y = padTop + idx * rowH;
      const pct = isStock ? a.stockAbsorptionPct : a.absorptionPct;
      const w = Math.max(pct > 0 ? 3 : 0, (pct / maxPct) * barMaxW);
      const valText = isStock ? fmtUsd(a.solanaMarketCapUsd) : fmtUsd(a.solanaVolume24hUsd);
      const barColor = a.untapped ? '#565d6a' : '#14F195';
      return `
      <text x="0" y="${y + 15}" fill="#ffffff" font-size="11.5" font-weight="600" font-family="JetBrains Mono,monospace">${a.ticker}</text>
      <rect x="${barX}" y="${y + 5}" width="${barMaxW}" height="12" rx="3" fill="#181c24"/>
      <rect x="${barX}" y="${y + 5}" width="${w.toFixed(1)}" height="12" rx="3" fill="${barColor}"/>
      <text x="${barX + barMaxW + 10}" y="${y + 15}" fill="#ffffff" font-size="11" font-family="JetBrains Mono,monospace">${pct.toFixed(1)}%</text>
      <text x="${width}" y="${y + 15}" text-anchor="end" fill="#8b929e" font-size="11" font-family="JetBrains Mono,monospace">${valText}</text>`;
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

  document.getElementById('editorial-headline').textContent = data.headline;
  document.getElementById('methodology-note').textContent = data.methodology;
  document.getElementById('updated-at').textContent = `UPDATED ${data.updatedAt.slice(11, 19)} UTC`;
  document.getElementById('issuers-badge').textContent = `SPL MINTS · ${g.activeIssuersCount}`;
  document.getElementById('filter-all-btn').textContent = `All (${g.trackedCount})`;
  document.getElementById('btn-open-svg').href = isStock ? '/api/card.svg?mode=stock' : '/api/card.svg';
  document.getElementById('th-absorption').textContent = isStock
    ? 'Solana Share (All-Time Mcap)'
    : 'Solana Absorption (24H Vol)';

  renderFunnelChart(data);
  renderVerdictChart(data);
  renderVolumeThermometer(data);
  renderAbsorptionChart();
}

function renderTable() {
  const tbody = document.getElementById('asset-rows');
  if (!state.data) return;
  const isStock = state.mode === 'stock';
  const rows = getFilteredSortedAssets();

  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="loading-cell mono">No RWAs match your filter.</td></tr>';
    return;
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
        : `Issued RWA: ${fmtUsd(a.issuedMarketCapUsd)} (${a.depthRatioPct.toFixed(2)}% depth)`;

      return `
      <tr>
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
            <button class="btn btn-xs" data-action="x" data-ticker="${a.ticker}" type="button" aria-label="Share ${a.ticker} on X"><img src="/xcom.svg" alt="" class="icon-x icon-x-xs" aria-hidden="true" />Share</button>
            <button class="btn btn-xs" data-action="embed" data-ticker="${a.ticker}" type="button">Embed</button>
            <button class="btn btn-xs" data-action="png" data-ticker="${a.ticker}" type="button">PNG</button>
          </div>
        </td>
      </tr>`;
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

document.getElementById('btn-share-x').addEventListener('click', () => {
  if (!state.data) return;
  shareOnX(`${state.data.headline} @coingecko_api @superteam`, null);
});
document.getElementById('btn-copy-embed').addEventListener('click', () => copyEmbed(null));
document.getElementById('btn-download-png').addEventListener('click', () => downloadPng(null));

document.getElementById('asset-rows').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn || !state.data) return;
  const ticker = btn.dataset.ticker;
  const asset = state.data.assets.find((a) => a.ticker === ticker);
  if (!asset) return;

  if (btn.dataset.action === 'embed') copyEmbed(ticker);
  if (btn.dataset.action === 'png') downloadPng(ticker);
  if (btn.dataset.action === 'x') {
    const msg = asset.untapped
      ? `${asset.ticker} (${asset.name}) is still Untapped on Solana (${asset.absorptionPct.toFixed(2)}% share, ${fmtUsd(asset.solanaLiquidityUsd)} DEX liquidity).`
      : `Solana absorbs ${asset.absorptionPct.toFixed(2)}% of ${asset.ticker} tokenized volume (${fmtUsd(asset.solanaLiquidityUsd)} DEX liquidity across SPL issuers).`;
    shareOnX(`${msg} @coingecko_api @superteam`, ticker);
  }
});

async function init() {
  try {
    const res = await fetch('/api/rwa');
    if (!res.ok) throw new Error(`API ${res.status}`);
    state.data = await res.json();
    renderHero(state.data);
    renderTable();
  } catch (err) {
    document.getElementById('editorial-headline').textContent = `Failed to load live data: ${err.message}`;
  }
}

init();
