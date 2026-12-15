import { getAbsorptionData } from '../lib/engine.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.status(200).send(JSON.stringify(data));
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'HEAD') {
      res.status(503).end();
      return;
    }
    res.status(503).json({ error: 'Upstream market feed temporarily unavailable' });
  }
}
