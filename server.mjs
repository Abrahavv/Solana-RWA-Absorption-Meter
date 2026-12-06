import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAbsorptionData } from './lib/engine.mjs';
import { renderCardSvg } from './lib/card.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);

async function loadEnv() {
  try {
    const raw = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  } catch {
    // .env optional if already in process.env
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

await loadEnv();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/api/rwa') {
      const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, s-maxage=300, stale-while-revalidate=60',
      });
      res.end(JSON.stringify(data));
      return;
    }

    if (url.pathname === '/api/card.svg') {
      const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
      const asset = url.searchParams.get('asset');
      const mode = url.searchParams.get('mode') === 'stock' ? 'stock' : 'flow';
      const svg = renderCardSvg(data, asset, mode);
      res.writeHead(200, {
        'content-type': 'image/svg+xml; charset=utf-8',
        'cache-control': 'public, s-maxage=300, stale-while-revalidate=60',
      });
      res.end(svg);
      return;
    }

    const reqPath = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const filePath = path.resolve(PUBLIC_DIR, reqPath);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  } catch (err) {
    const code = err?.code === 'ENOENT' ? 404 : 500;
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: code === 404 ? 'Not found' : err.message }));
  }
});

server.listen(PORT, () => {
  console.log(`Solana RWA Absorption Meter running at http://localhost:${PORT}`);
});
