export function escSvg(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const esc = escSvg;

function trunc(str, max = 26) {
  const s = String(str ?? '').trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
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

function buildSparklinePath(series, x0, y0, w, h) {
  if (!Array.isArray(series) || series.length < 2) return '';
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  return series
    .map((val, i) => {
      const x = x0 + (i / (series.length - 1)) * w;
      const y = y0 + h - ((val - min) / span) * h;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function wrapText(text, maxChars = 98, maxLines = 3) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars) {
      if (current) lines.push(current.trim());
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current.trim());
  if (lines.length <= maxLines) return lines;
  const trimmed = lines.slice(0, maxLines);
  trimmed[maxLines - 1] = trunc(trimmed[maxLines - 1], Math.max(10, maxChars - 1));
  return trimmed;
}

function renderGlobalCard(data, mode = 'flow') {
  const { global: g, assets, updatedAt } = data;
  const isStock = mode === 'stock';
  const pct = isStock ? g.stockAbsorptionPct : g.absorptionPct;
  const activeHeadline = isStock && data.headlineStock ? data.headlineStock : data.headline;
  const barW = 1080;
  const fillW = Math.max(8, Math.round((Math.min(100, pct) / 100) * barW));
  const top3 = [...assets].sort((a, b) => (isStock ? b.solanaMarketCapUsd - a.solanaMarketCapUsd : b.solanaVolume24hUsd - a.solanaVolume24hUsd)).slice(0, 3);
  const lines = wrapText(activeHeadline, 98, 3);
  const headlineSvg = lines.length >= 3
    ? `<text x="80" y="260" fill="#ffffff" font-size="16" font-weight="500" font-family="Inter,system-ui,sans-serif">${esc(lines[0] || '')}</text>
  <text x="80" y="284" fill="#c9ced6" font-size="15" font-family="Inter,system-ui,sans-serif">${esc(lines[1] || '')}</text>
  <text x="80" y="307" fill="#8b929e" font-size="14.5" font-family="Inter,system-ui,sans-serif">${esc(lines[2] || '')}</text>`
    : `<text x="80" y="268" fill="#ffffff" font-size="17.5" font-weight="500" font-family="Inter,system-ui,sans-serif">${esc(lines[0] || '')}</text>
  <text x="80" y="296" fill="#8b929e" font-size="16" font-family="Inter,system-ui,sans-serif">${esc(lines[1] || '')}</text>`;
  const stamp = updatedAt.slice(0, 16).replace('T', ' ') + ' UTC';
  const modeTitle = isStock ? 'ALL-TIME STOCK (MCAP SHARE)' : '24H FLOW (VOLUME SHARE)';

  const leaderRows = top3
    .map((a, idx) => {
      const y = 370 + idx * 54;
      const deltaColor = a.change24hPct >= 0 ? '#22c55e' : '#ef4444';
      const sign = a.change24hPct >= 0 ? '+' : '';
      const rowShare = isStock ? a.stockAbsorptionPct : a.absorptionPct;
      const issuerList = a.issuers.filter((i) => i.liquidityUsd > 0 || i.volume24hUsd > 0 || i.marketCapUsd > 0).map((i) => i.issuer).join('+');
      return `
      <rect x="60" y="${y}" width="1080" height="44" rx="6" fill="#0d0f13" stroke="#1c2028" stroke-width="1"/>
      <text x="80" y="${y + 27}" fill="#ffffff" font-size="16" font-weight="600" font-family="Inter,system-ui,sans-serif">${esc(a.ticker)}</text>
      <text x="165" y="${y + 27}" fill="#8b929e" font-size="13" font-family="JetBrains Mono,monospace">${esc(trunc(issuerList || a.solanaSymbol, 28))}</text>
      <text x="455" y="${y + 27}" fill="#14F195" font-size="15" font-weight="600" font-family="JetBrains Mono,monospace">${rowShare.toFixed(2)}% share</text>
      <text x="655" y="${y + 27}" fill="#8b929e" font-size="14" font-family="JetBrains Mono,monospace">Liq: ${fmtUsd(a.solanaLiquidityUsd)}</text>
      <text x="880" y="${y + 27}" fill="#8b929e" font-size="14" font-family="JetBrains Mono,monospace">${isStock ? `Mcap: ${fmtUsd(a.solanaMarketCapUsd)}` : `Vol 24h: ${fmtUsd(a.solanaVolume24hUsd)}`}</text>
      <text x="1120" y="${y + 27}" text-anchor="end" fill="${deltaColor}" font-size="14" font-family="JetBrains Mono,monospace">${sign}${a.change24hPct.toFixed(2)}%</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#07080a"/>
  <rect x="24" y="24" width="1152" height="582" rx="10" fill="#0d0f13" stroke="#1c2028" stroke-width="1"/>
  <circle cx="66" cy="64" r="3" fill="#22c55e"/>
  <text x="80" y="69" fill="#8b929e" font-size="13" letter-spacing="1.4" font-family="JetBrains Mono,monospace">SOLANA RWA ABSORPTION METER · ${modeTitle}</text>
  <text x="1140" y="69" text-anchor="end" fill="#565d6a" font-size="13" font-family="JetBrains Mono,monospace">${esc(stamp)}</text>

  <text x="60" y="148" fill="#ffffff" font-size="76" font-weight="700" font-family="JetBrains Mono,monospace">${pct.toFixed(1)}%</text>
  <text x="340" y="122" fill="#F5E727" font-size="12" font-family="JetBrains Mono,monospace">01 · WORLD ASSETS (EST. TAM)</text>
  <text x="340" y="150" fill="#ffffff" font-size="25" font-weight="600" font-family="JetBrains Mono,monospace">~$900T</text>
  <text x="630" y="122" fill="#38bdf8" font-size="12" font-family="JetBrains Mono,monospace">02 · GLOBAL TOKENIZED (${g.universeAssetCount})</text>
  <text x="630" y="150" fill="#ffffff" font-size="25" font-weight="600" font-family="JetBrains Mono,monospace">${fmtUsd(g.universeMarketCapUsd || g.totalIssuedMarketCapUsd)}</text>
  <text x="920" y="122" fill="#14F195" font-size="12" font-family="JetBrains Mono,monospace">03 · SOLANA RWAs (${g.trackedCount})</text>
  <text x="920" y="150" fill="#ffffff" font-size="25" font-weight="600" font-family="JetBrains Mono,monospace">${fmtUsd(g.totalSolanaMarketCapUsd)}</text>

  <rect x="60" y="178" width="${barW}" height="10" rx="5" fill="#181c24"/>
  <rect x="60" y="178" width="${fillW}" height="10" rx="5" fill="#14F195"/>
  <text x="60" y="210" fill="#8b929e" font-size="13" font-family="JetBrains Mono,monospace">Solana 24h Vol: ${fmtUsd(g.totalSolanaVolume24hUsd)} vs Global: ${fmtUsd(g.universeVolume24hUsd || g.totalGlobalVolume24hUsd)} · ${g.activeIssuersCount}/${g.catalogMintsCount || 501} Active SPL Mints · ${(((g.universeMarketCapUsd || 0) / 900e12) * 100).toFixed(4)}% of ~$900T World Assets</text>

  <rect x="60" y="236" width="1080" height="84" rx="6" fill="#13161c" stroke="#1c2028" stroke-width="1"/>
  ${headlineSvg}

  <text x="60" y="352" fill="#8b929e" font-size="12" letter-spacing="1.2" font-family="JetBrains Mono,monospace">${isStock ? 'TOP SOLANA ONCHAIN MCAP LEADERS' : 'TOP SOLANA 24H VOLUME LEADERS'}</text>
  ${leaderRows}

  <line x1="60" y1="556" x2="1140" y2="556" stroke="#1c2028" stroke-width="1"/>
  <text x="60" y="582" fill="#8b929e" font-size="13" font-family="JetBrains Mono,monospace">Data powered by CoinGecko API · TargetsFi × Solana Onchain</text>
  <text x="1140" y="582" text-anchor="end" fill="#ffffff" font-size="13" font-family="JetBrains Mono,monospace">${g.trackedCount} RWAs Tracked</text>
</svg>`;
}

function renderAssetCard(data, asset, mode = 'flow') {
  const isStock = mode === 'stock';
  const pct = isStock ? asset.stockAbsorptionPct : asset.absorptionPct;
  const stamp = data.updatedAt.slice(0, 16).replace('T', ' ') + ' UTC';
  const deltaColor = asset.change24hPct >= 0 ? '#22c55e' : '#ef4444';
  const sign = asset.change24hPct >= 0 ? '+' : '';
  const sparkColor = asset.trend7dPct >= 0 ? '#22c55e' : '#ef4444';
  const sparkPath = buildSparklinePath(asset.sparkline7d, 740, 210, 380, 140);
  const barW = 1080;
  const fillW = Math.max(8, Math.round((Math.min(100, pct) / 100) * barW));
  const activeIssuers = asset.issuers.filter((i) => i.liquidityUsd > 0 || i.volume24hUsd > 0 || i.marketCapUsd > 0).map((i) => i.issuer).join(' + ');
  const statusLabel = asset.untapped
    ? 'UNTAPPED ON SOLANA'
    : activeIssuers
      ? `SOLANA: ${activeIssuers.toUpperCase()}`
      : 'ONCHAIN POOLS ACTIVE';

  const badgeW = Math.min(620, Math.max(220, statusLabel.length * 8.4 + 36));
  const safeTicker = trunc(asset.ticker, 10);
  const subHeader = `${trunc(asset.name, 22)} · Global RWA ${fmtUsd(asset.issuedMarketCapUsd)}`;

  const box3Label = 'DEX TVL / ISSUED MCAP';
  const box3Val = `${asset.depthRatioPct.toFixed(2)}%`;
  const delta7Sign = asset.trend7dPct >= 0 ? '+' : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#07080a"/>
  <rect x="24" y="24" width="1152" height="582" rx="10" fill="#0d0f13" stroke="#1c2028" stroke-width="1"/>
  <circle cx="66" cy="64" r="3" fill="${asset.untapped ? '#eab308' : '#22c55e'}"/>
  <text x="80" y="69" fill="#8b929e" font-size="13" letter-spacing="1.4" font-family="JetBrains Mono,monospace">SOLANA RWA ABSORPTION METER · ${esc(asset.category.toUpperCase())} · ${isStock ? 'ALL-TIME MCAP' : '24H FLOW'}</text>
  <text x="1140" y="69" text-anchor="end" fill="#565d6a" font-size="13" font-family="JetBrains Mono,monospace">${esc(stamp)}</text>

  <text x="60" y="138" fill="#ffffff" font-size="50" font-weight="700" font-family="Inter,system-ui,sans-serif">${esc(safeTicker)} <tspan fill="#8b929e" font-size="22" font-weight="400">${esc(subHeader)}</tspan></text>
  <rect x="60" y="158" width="${badgeW.toFixed(0)}" height="28" rx="6" fill="#13161c" stroke="#2c323e" stroke-width="1"/>
  <text x="${(60 + badgeW / 2).toFixed(0)}" y="177" text-anchor="middle" fill="#ffffff" font-size="12" font-family="JetBrains Mono,monospace">${esc(statusLabel)}</text>

  <text x="60" y="255" fill="#8b929e" font-size="14" font-family="Inter,system-ui,sans-serif">${isStock ? 'SOLANA ONCHAIN MCAP SHARE' : 'SOLANA 24H VOLUME SHARE'}</text>
  <text x="60" y="330" fill="#ffffff" font-size="74" font-weight="700" font-family="JetBrains Mono,monospace">${pct.toFixed(2)}%</text>
  <text x="60" y="370" fill="#ffffff" font-size="22" font-weight="600" font-family="JetBrains Mono,monospace">${fmtPrice(asset.priceUsd)} <tspan fill="${deltaColor}" font-size="18">${sign}${asset.change24hPct.toFixed(2)}% (24h)</tspan></text>

  <rect x="720" y="185" width="420" height="190" rx="8" fill="#13161c" stroke="#1c2028" stroke-width="1"/>
  <text x="740" y="208" fill="#8b929e" font-size="12" font-family="JetBrains Mono,monospace">7D TRAJECTORY (${delta7Sign}${asset.trend7dPct.toFixed(2)}%)</text>
  ${sparkPath ? `<path d="${sparkPath}" fill="none" stroke="${sparkColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}

  <rect x="60" y="408" width="${barW}" height="10" rx="5" fill="#181c24"/>
  <rect x="60" y="408" width="${fillW}" height="10" rx="5" fill="#14F195"/>

  <rect x="60" y="440" width="344" height="84" rx="6" fill="#13161c" stroke="#1c2028" stroke-width="1"/>
  <text x="80" y="468" fill="#8b929e" font-size="12" font-family="JetBrains Mono,monospace">SOLANA REAL LIQUIDITY</text>
  <text x="80" y="502" fill="#ffffff" font-size="24" font-weight="600" font-family="JetBrains Mono,monospace">${fmtUsd(asset.solanaLiquidityUsd)}</text>

  <rect x="428" y="440" width="344" height="84" rx="6" fill="#13161c" stroke="#1c2028" stroke-width="1"/>
  <text x="448" y="468" fill="#8b929e" font-size="12" font-family="JetBrains Mono,monospace">SOLANA 24H VOL · MCAP</text>
  <text x="448" y="502" fill="#ffffff" font-size="22" font-weight="600" font-family="JetBrains Mono,monospace">${fmtUsd(asset.solanaVolume24hUsd)} · ${fmtUsd(asset.solanaMarketCapUsd)}</text>

  <rect x="796" y="440" width="344" height="84" rx="6" fill="#13161c" stroke="#1c2028" stroke-width="1"/>
  <text x="816" y="468" fill="#8b929e" font-size="12" font-family="JetBrains Mono,monospace">${box3Label}</text>
  <text x="816" y="502" fill="#ffffff" font-size="24" font-weight="600" font-family="JetBrains Mono,monospace">${box3Val}</text>

  <line x1="60" y1="556" x2="1140" y2="556" stroke="#1c2028" stroke-width="1"/>
  <text x="60" y="582" fill="#8b929e" font-size="13" font-family="JetBrains Mono,monospace">Data powered by CoinGecko API · TargetsFi × Solana Onchain</text>
  <text x="1140" y="582" text-anchor="end" fill="#ffffff" font-size="13" font-family="JetBrains Mono,monospace">${esc(asset.solanaMint || '')}</text>
</svg>`;
}

export function findAsset(data, assetTicker) {
  if (!assetTicker || !data?.assets) return null;
  const q = String(assetTicker).trim().toLowerCase();
  return (
    data.assets.find(
      (a) => a.id.toLowerCase() === q || a.ticker.toLowerCase() === q || a.solanaSymbol.toLowerCase() === q
    ) || null
  );
}

export function renderErrorSvg(message) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="120" viewBox="0 0 800 120"><rect width="800" height="120" fill="#07080a"/><text x="24" y="66" fill="#ef4444" font-size="14" font-family="JetBrains Mono,monospace">${escSvg(message)}</text></svg>`;
}

export function renderCardSvg(data, assetTicker = null, mode = 'flow') {
  if (assetTicker) {
    const found = findAsset(data, assetTicker);
    if (found) return renderAssetCard(data, found, mode);
  }
  return renderGlobalCard(data, mode);
}
