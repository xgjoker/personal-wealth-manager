import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { createApi } from '../server/http.mjs';
import { localMonth } from '../server/portfolio.mjs';

const month = '2026-11';

async function listen(database) {
  const api = createApi({ database, currentMonth: () => month });
  const server = createServer((request, response) => api.handle(request, response, () => response.writeHead(404).end()));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    async request(path, { status = 200, method = 'GET', body, headers = {} } = {}) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const data = await response.text();
      assert.equal(response.status, status, data);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      return data ? JSON.parse(data) : undefined;
    },
    async close() {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      api.close();
    },
  };
}

test('starts empty, persists user records and valuations, and restores backups atomically', async () => {
  mkdirSync('data', { recursive: true });
  const directory = mkdtempSync(join(resolve('data'), 'api-test-'));
  const path = join(directory, 'portfolio.db');
  let server;
  try {
    server = await listen(path);
    const request = (...args) => server.request(...args);
    const post = (path, body) => request(path, { method: 'POST', body, status: 201 });
    const valuation = (positionId, nativeValue, notes = '') => ({ positionId, nativeValue, notes });
    const save = (valuations, close = false, status = 200, period = month) =>
      request(`/review?month=${period}`, { method: 'PUT', body: { valuations, close }, status });
    assert.deepEqual(await request('/institutions'), []);
    assert.deepEqual(await request('/exchange-rates'), []);
    assert.deepEqual(await request('/audit'), []);
    assert.equal((await request('/database')).positionCount, 0);
    assert.equal((await request('/months')).available.at(-1), month);
    assert.equal((await request(`/dashboard?month=${month}`)).netWorthConverted, 0);
    await request('/database', { status: 403, headers: { origin: 'https://example.invalid' } });
    await post('/institutions', { name: 'Test institution', type: 'Bank' });
    const [institution] = await request('/institutions');
    const account = await post('/accounts', { institutionId: institution.id, name: 'Test account', accountType: 'Cash', currency: 'CAD' });
    const asset = await post('/positions', { accountId: account.id, name: 'Test foreign asset', isLiability: false, assetClass: 'CASH', currency: 'USD' });
    const debt = await post('/positions', { accountId: account.id, name: 'Test debt', isLiability: true, assetClass: 'LIABILITY', currency: 'CAD' });
    assert.equal((await request(`/hierarchy?month=${localMonth()}`))[0].accounts[0].positions.length, 2);
    await request(`/institutions/${institution.id}`, { method: 'DELETE', body: {}, status: 409 });
    await save([valuation(asset.id, 8), valuation(debt.id, 2)], false, 400);
    assert.equal((await request('/database')).snapshotCount, 0);
    const draft = await save([valuation(asset.id, 10, 'test note'), valuation(debt.id, -2)]);
    assert.equal(draft.snapshots[0].cadValue, null);
    assert.deepEqual((await request(`/dashboard?month=${month}`)).missingFxCurrencies, ['USD']);
    await save([], true, 409);
    await request('/exchange-rates/import', {
      method: 'POST', status: 400,
      body: [{ fromCurrency: 'USD', rate: 2, effectiveMonth: '2026-10' }, { fromCurrency: 'CAD', rate: 1, effectiveMonth: month }],
    });
    assert.deepEqual(await request('/exchange-rates'), []);
    await request('/exchange-rates', { method: 'PUT', body: { fromCurrency: 'USD', rate: 1.5, effectiveMonth: '2026-10' } });
    const closed = await save([], true);
    assert.equal(closed.portfolio.netWorthCad, 13);
    assert.equal((await save([], true)).portfolio.id, closed.portfolio.id);
    await save([valuation(asset.id, 4)], false, 200, '2026-09');
    assert.equal((await request('/positions')).find(position => position.id === asset.id).currentValue, 10);
    assert.equal((await request(`/review?month=${month}`)).find(row => row.position.id === asset.id).priorSnapshot.nativeValue, 4);
    assert.equal((await request('/dashboard?month=2027-01')).netWorthConverted, 13);

    const backup = await request('/backup', { method: 'POST', body: {} });
    assert.equal(backup.version, 1);
    assert.equal(backup.positionSnapshots.length, 3);
    await server.close();
    server = await listen(path);
    assert.equal((await request('/database')).snapshotCount, 3);
    assert.equal((await request(`/hierarchy?month=${month}`))[0].accounts[0].positions.length, 2);
    const badBackup = structuredClone(backup);
    badBackup.accounts[0].institutionId = 'missing';
    await request('/backup/restore', { method: 'POST', body: badBackup, status: 409 });
    assert.equal((await request('/database')).snapshotCount, 3);
    await request(`/accounts/${account.id}`, { method: 'PATCH', body: { name: 'Renamed test account' } });
    await request('/backup/restore', { method: 'POST', body: backup });
    assert.equal((await request('/accounts'))[0].name, 'Test account');
    assert.equal((await request('/audit'))[0].action, 'DB_RESTORED');
  } finally {
    if (server) await server.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('synthetic demo is loaded only through an explicit restore', async () => {
  const server = await listen(':memory:');
  try {
    const request = server.request;
    const fixture = JSON.parse(readFileSync(new URL('./fixtures/demo-portfolio.json', import.meta.url), 'utf8'));
    assert.equal((await request('/database')).institutionCount, 0);
    await request('/backup/restore', { method: 'POST', body: fixture });
    const status = await request('/database');
    assert.equal(status.institutionCount, 4);
    assert.equal(status.positionCount, 12);
    assert.equal(status.snapshotCount, 71);
  } finally {
    await server.close();
  }
});
