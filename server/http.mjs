import { ApiError, openDatabase } from './database.mjs';
import { createPortfolio } from './portfolio.mjs';

const maxJsonBytes = 16 * 1024 * 1024;
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(JSON.stringify(data));
}
async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new ApiError(415, 'Send application/json.');
  }
  const chunks = [];
  let size = 0;
  // Preserve the connection long enough to report an oversized request.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxJsonBytes) {
      request.resume();
      throw new ApiError(413, 'JSON payload exceeds 16 MiB.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'Invalid JSON.');
  }
}
function verifyLocalRequest(request) {
  let host;
  try { host = new URL(`http://${request.headers.host}`); } catch { /* Invalid Host header */ }
  if (!host || !localHosts.has(host.hostname) || host.host !== request.headers.host) {
    throw new ApiError(403, 'This API accepts local requests only.');
  }
  const origin = request.headers.origin;
  if (origin && origin !== `http://${host.host}` && origin !== `https://${host.host}`) {
    throw new ApiError(403, 'Cross-origin requests are blocked.');
  }
  if (request.headers['sec-fetch-site'] === 'cross-site') {
    throw new ApiError(403, 'Cross-site requests are blocked.');
  }
}

export function createApi({ database, currentMonth } = {}) {
  const db = openDatabase(database);
  const portfolio = createPortfolio(db, currentMonth);
  async function handle(request, response, next) {
    let url;
    try {
      url = new URL(request.url, 'http://localhost');
      if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) return next();
      verifyLocalRequest(request);
      const { pathname: path, searchParams: params } = url;
      const method = request.method;
      const month = params.get('month');
      const currency = params.get('currency') ?? undefined;
      if (method === 'GET') {
        if (path === '/api/months') return json(response, 200, { current: portfolio.currentMonth(), available: portfolio.months() });
        if (path === '/api/dashboard') return json(response, 200, portfolio.dashboard(month, currency));
        if (path === '/api/fx') return json(response, 200, portfolio.fx(month, currency));
        if (path === '/api/hierarchy') return json(response, 200, portfolio.hierarchy(month));
        if (path === '/api/review') return json(response, 200, portfolio.review(month));
        if (path === '/api/exchange-rates') return json(response, 200, portfolio.exchangeRates());
        if (path === '/api/audit') return json(response, 200, portfolio.auditLogs(month));
        if (path === '/api/portfolio-snapshots') return json(response, 200, portfolio.portfolioSnapshots());
        if (path === '/api/database') return json(response, 200, portfolio.status());
        const history = /^\/api\/positions\/([^/]+)\/snapshots$/.exec(path);
        if (history) return json(response, 200, portfolio.positionSnapshots(decodeURIComponent(history[1])));
      }
      if (path === '/api/review' && method === 'PUT') {
        return json(response, 200, portfolio.saveReview(month, await readJson(request)));
      }
      if (path === '/api/exchange-rates' && method === 'PUT') {
        return json(response, 200, portfolio.setRate(await readJson(request)));
      }
      if (path === '/api/exchange-rates/import' && method === 'POST') {
        return json(response, 200, portfolio.importRates(await readJson(request)));
      }
      if (path === '/api/backup' && method === 'POST') {
        await readJson(request);
        return json(response, 200, portfolio.backup());
      }
      if (path === '/api/backup/restore' && method === 'POST') {
        const backup = await readJson(request);
        portfolio.restore(backup);
        return json(response, 200, portfolio.status());
      }
      const entity = /^\/api\/(institutions|accounts|positions)(?:\/([^/]+))?$/.exec(path);
      if (entity) {
        const [, table, key] = entity;
        const id = key && decodeURIComponent(key);
        if (method === 'GET' && !id) return json(response, 200, portfolio.list(table, params.get('parent')));
        if (method === 'POST' && !id) return json(response, 201, portfolio.writeEntity(table, await readJson(request)));
        if (method === 'PATCH' && id) return json(response, 200, portfolio.writeEntity(table, await readJson(request), id));
        if (method === 'DELETE' && id) {
          await readJson(request);
          portfolio.deleteEntity(table, id);
          response.writeHead(204, { 'Cache-Control': 'no-store' });
          return response.end();
        }
      }
      return json(response, 404, { error: 'API route not found.' });
    } catch (error) {
      if (error instanceof ApiError) return json(response, error.status, { error: error.message });
      if (error instanceof URIError) return json(response, 400, { error: 'Invalid URL.' });
      if (error.errcode === 787 || error.errcode === 1811) {
        return json(response, 409, { error: 'Related records prevent this change. Check the referenced records.' });
      }
      if (error.code === 'ERR_SQLITE_ERROR' && (error.errcode & 0xff) === 19) {
        return json(response, 400, { error: 'The data violates a database constraint.' });
      }
      console.error('API request failed', error.code ?? error.name);
      return json(response, 500, { error: 'The local database request failed.' });
    }
  }
  return { handle, close: db.close };
}
