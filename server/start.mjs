import { spawn } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from './http.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const entry = resolve(dist, 'index.html');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};

export function start({ database, port = Number(process.env.PWM_PORT ?? 4173), currentMonth } = {}) {
  if (!existsSync(entry)) throw new Error('Build the frontend with npm run build first.');
  const api = createApi({ database, currentMonth });
  const server = createServer((request, response) => api.handle(request, response, () => {
    if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405).end();
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { return response.writeHead(400).end(); }
    if (pathname.includes('\0') || pathname.includes('\\')) return response.writeHead(400).end();
    const candidate = resolve(dist, `.${pathname}`);
    const fromDist = relative(dist, candidate);
    if (isAbsolute(fromDist) || fromDist === '..' || fromDist.startsWith(`..${sep}`)) return response.writeHead(403).end();
    const file = existsSync(candidate) && statSync(candidate).isFile() ? candidate : extname(pathname) ? null : entry;
    if (!file) return response.writeHead(404).end();
    response.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': fromDist.startsWith(`assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') return response.end();
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  }));
  server.on('close', api.close);
  server.on('error', error => {
    api.close();
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => console.log(`Personal Wealth Manager: http://127.0.0.1:${server.address().port}/`));
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = start();
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    server.once('listening', () => {
      const url = `http://127.0.0.1:${server.address().port}/accounts`;
      const browser = spawn('cmd.exe', ['/d', '/c', 'start', '', url], {
        detached: true, stdio: 'ignore', windowsHide: true,
      });
      const reportFailure = () => console.error(`Could not open the browser. Open ${url} manually.`);
      browser.once('error', reportFailure);
      browser.once('exit', code => { if (code !== 0) reportFailure(); });
      browser.unref();
    });
  }
}
