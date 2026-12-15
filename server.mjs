import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAbsorptionData } from './lib/engine.mjs';
import { findAsset, renderCardSvg, renderErrorSvg } from './lib/card.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const ASSET_RE = /^[a-z0-9._-]{1,64}$/i;

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://coin-images.coingecko.com https://assets.coingecko.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

const SEC_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': CSP,
};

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
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

await loadEnv();

export function createAppServer() {
  const srv = http.createServer(async (req, res) => {
    const isHead = req.method === 'HEAD';
    if (req.method !== 'GET' && !isHead) {
      res.writeHead(405, {
        ...SEC_HEADERS,
        allow: 'GET, HEAD',
        'cache-control': 'no-store',
        'content-type': 'application/json; charset=utf-8',
      });
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    if ((req.url || '').length > 2048) {
      res.writeHead(414, { ...SEC_HEADERS, 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' });
      res.end(isHead ? undefined : JSON.stringify({ error: 'Request URI too long' }));
      return;
    }

    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      res.writeHead(400, { ...SEC_HEADERS, 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' });
      res.end(isHead ? undefined : JSON.stringify({ error: 'Malformed request URL' }));
      return;
    }

    try {
      if (url.pathname === '/api/rwa') {
        const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
        res.writeHead(200, {
          ...SEC_HEADERS,
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'public, s-maxage=300, stale-while-revalidate=60',
        });
        res.end(req.method === 'HEAD' ? undefined : JSON.stringify(data));
        return;
      }

      if (url.pathname === '/api/card.svg') {
        const rawMode = url.searchParams.get('mode') || 'flow';
        if (rawMode !== 'flow' && rawMode !== 'stock') {
          res.writeHead(400, { ...SEC_HEADERS, 'cache-control': 'no-store', 'content-type': 'image/svg+xml; charset=utf-8' });
          res.end(isHead ? undefined : renderErrorSvg('Invalid mode parameter (expected flow or stock)'));
          return;
        }
        const rawAsset = url.searchParams.has('asset') && url.searchParams.get('asset') !== ''
          ? url.searchParams.get('asset')
          : null;
        if (rawAsset !== null && !ASSET_RE.test(rawAsset)) {
          res.writeHead(400, { ...SEC_HEADERS, 'cache-control': 'no-store', 'content-type': 'image/svg+xml; charset=utf-8' });
          res.end(isHead ? undefined : renderErrorSvg('Invalid asset parameter'));
          return;
        }

        const data = await getAbsorptionData(process.env.COINGECKO_API_KEY);
        if (rawAsset !== null && !findAsset(data, rawAsset)) {
          res.writeHead(404, { ...SEC_HEADERS, 'cache-control': 'no-store', 'content-type': 'image/svg+xml; charset=utf-8' });
          res.end(isHead ? undefined : renderErrorSvg('Requested RWA asset not found'));
          return;
        }

        const svg = renderCardSvg(data, rawAsset, rawMode);
        res.writeHead(200, {
          ...SEC_HEADERS,
          'content-type': 'image/svg+xml; charset=utf-8',
          'cache-control': 'public, s-maxage=300, stale-while-revalidate=60',
        });
        res.end(isHead ? undefined : svg);
        return;
      }

      let decodedPath;
      try {
        decodedPath = decodeURIComponent(url.pathname);
      } catch {
        res.writeHead(400, { ...SEC_HEADERS, 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Malformed URI encoding' }));
        return;
      }

      if (decodedPath.includes('\0')) {
        res.writeHead(400, { ...SEC_HEADERS, 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Invalid path character' }));
        return;
      }

      const reqPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
      const filePath = path.resolve(PUBLIC_DIR, reqPath);
      const rel = path.relative(PUBLIC_DIR, filePath);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        res.writeHead(403, { ...SEC_HEADERS, 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Forbidden' }));
        return;
      }

      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        res.writeHead(404, { ...SEC_HEADERS, 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Not found' }));
        return;
      }

      const content = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        ...SEC_HEADERS,
        'content-type': MIME[ext] || 'application/octet-stream',
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (err) {
      if (err?.code === 'ENOENT') {
        res.writeHead(404, { ...SEC_HEADERS, 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' });
        res.end(isHead ? undefined : JSON.stringify({ error: 'Not found' }));
        return;
      }
      res.writeHead(503, { ...SEC_HEADERS, 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' });
      res.end(isHead ? undefined : JSON.stringify({ error: 'Upstream service temporarily unavailable' }));
    }
  });
  srv.requestTimeout = 30_000;
  srv.headersTimeout = 15_000;
  srv.keepAliveTimeout = 5_000;
  return srv;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createAppServer();
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled rejection:', reason instanceof Error ? reason.message : 'unknown');
  });
  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  server.listen(PORT, () => {
    console.log(`Solana RWA Absorption Meter running at http://localhost:${PORT}`);
  });
}
