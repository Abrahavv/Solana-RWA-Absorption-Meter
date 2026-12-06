import { getAbsorptionData } from '../lib/engine.mjs';

export default async function handler(req, res) {
  try {
    const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');
    res.status(200).send(JSON.stringify(data));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
