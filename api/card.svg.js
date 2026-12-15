import { getAbsorptionData } from '../lib/engine.mjs';
import { findAsset, renderCardSvg, renderErrorSvg } from '../lib/card.mjs';

const ASSET_RE = /^[a-z0-9._-]{1,64}$/i;

export default async function handler(req, res) {
  const isHead = req.method === 'HEAD';
  if (req.method !== 'GET' && !isHead) {
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.status(405).send(renderErrorSvg('Method not allowed'));
    return;
  }

  const rawMode = req.query?.mode ? String(req.query.mode) : 'flow';
  if (rawMode !== 'flow' && rawMode !== 'stock') {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    if (isHead) { res.status(400).end(); return; }
    res.status(400).send(renderErrorSvg('Invalid mode parameter (expected flow or stock)'));
    return;
  }

  const rawAsset = req.query?.asset !== undefined && req.query?.asset !== '' ? String(req.query.asset) : null;
  if (rawAsset !== null && !ASSET_RE.test(rawAsset)) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    if (isHead) { res.status(400).end(); return; }
    res.status(400).send(renderErrorSvg('Invalid asset parameter'));
    return;
  }

  try {
    const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
    if (rawAsset !== null && !findAsset(data, rawAsset)) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      if (isHead) { res.status(404).end(); return; }
      res.status(404).send(renderErrorSvg('Requested RWA asset not found'));
      return;
    }
    const svg = renderCardSvg(data, rawAsset, rawMode);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (isHead) {
      res.status(200).end();
      return;
    }
    res.status(200).send(svg);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    if (isHead) { res.status(503).end(); return; }
    res.status(503).send(renderErrorSvg('Upstream market feed temporarily unavailable'));
  }
}
