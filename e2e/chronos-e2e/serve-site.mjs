// Serves the built site (scripts/build-site.sh) as GitHub Pages does: under /Chronos, and nothing for
// a path without a file. http://localhost:4300/Chronos/
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../../_site', import.meta.url));
const BASE = '/Chronos';
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function fileFor(pathname) {
  if (pathname !== BASE && !pathname.startsWith(`${BASE}/`)) return null;
  // normalize() on an absolute path resolves every "..", so this can't leave SITE.
  let file = join(SITE, normalize(pathname.slice(BASE.length) || '/'));
  if (statSync(file, { throwIfNoEntry: false })?.isDirectory()) file = join(file, 'index.html');
  return statSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
}

createServer((request, response) => {
  const file = fileFor(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  if (!file) return response.writeHead(404).end('Not found');
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(4300);
