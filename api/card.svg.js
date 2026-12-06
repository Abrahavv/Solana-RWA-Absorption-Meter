import { getAbsorptionData } from '../lib/engine.mjs';
import { renderCardSvg } from '../lib/card.mjs';

export default async function handler(req, res) {
  try {
    const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
    const asset = req.query?.asset ? String(req.query.asset) : null;
    const mode = req.query?.mode === 'stock' ? 'stock' : 'flow';
    const svg = renderCardSvg(data, asset, mode);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');
    res.status(200).send(svg);
  } catch (err) {
    res.status(500).send(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="120"><rect width="800" height="120" fill="#07080a"/><text x="24" y="66" fill="#ef4444" font-family="monospace">${err.message}</text></svg>`);
  }
}
