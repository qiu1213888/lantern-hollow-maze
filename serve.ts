// Lantern Hollow — tiny local static server for game/ (Node standard
// library only). Usage: node serve.ts --port 8901
// Then open http://127.0.0.1:8901/ in a desktop browser. The game itself
// makes no network requests; this server only hands out its own files.

import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const gameRoot = join(repoRoot, 'game');

const portFlag = process.argv.indexOf('--port');
const port = portFlag >= 0 ? Number.parseInt(process.argv[portFlag + 1] ?? '8901', 10) : 8901;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';

  // Resolve inside game/ and refuse anything that climbs out of it.
  const filePath = normalize(join(gameRoot, pathname));
  if (!filePath.startsWith(gameRoot)) {
    res.writeHead(403, { 'content-type': 'text/plain' });
    res.end('forbidden');
    return;
  }

  try {
    const info = statSync(filePath);
    if (!info.isFile()) throw new Error('not a file');
    const body = readFileSync(filePath);
    res.writeHead(200, {
      'content-type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'content-length': body.length,
      'cache-control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Lantern Hollow serving game/ at http://127.0.0.1:${port}/`);
});
