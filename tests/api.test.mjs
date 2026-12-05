import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../server/database.mjs';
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
    const valuation = ({ id: accountId, currency }, nativeValue, notes = '') => ({ accountId, currency, nativeValue, notes });
    const save = (valuations, close = false, status = 200, period = month) =>
      request(`/review?month=${period}`, { method: 'PUT', body: { valuations, close }, status });
    assert.deepEqual(await request('/institutions'), []);
    assert.deepEqual(await request('/exchange-rates'), []);
    assert.deepEqual(await request('/audit'), []);
    assert.equal((await request('/database')).accountCount, 0);
    assert.equal((await request('/months')).available.at(-1), month);
    assert.equal((await request(`/dashboard?month=${month}`)).netWorthConverted, 0);
    await request('/database', { status: 403, headers: { origin: 'https://example.invalid' } });
    await post('/institutions', { name: 'Test institution', type: 'Bank' });
    const [institution] = await request('/institutions');
    const asset = await post('/accounts', { institutionId: institution.id, name: 'Test foreign account', accountType: 'Cash', currency: 'USD' });
    const debt = await post('/accounts', { institutionId: institution.id, name: 'Test debt', accountType: 'Mortgage', currency: 'CAD', initialBalance: -2, balanceMonth: month });
    assert.equal((await request(`/hierarchy?month=${localMonth()}`))[0].accounts.length, 2);
    assert.equal((await request(`/accounts/${debt.id}/balances`))[0].nativeValue, -2);
    await request('/positions', { status: 404 });
    await request(`/institutions/${institution.id}`, { method: 'DELETE', body: {}, status: 409 });
    await save([valuation(asset, 8), valuation({ ...debt, currency: 'EUR' }, 2)], false, 400);
    assert.equal((await request('/database')).snapshotCount, 1);
    const draft = await save([valuation(asset, 10, 'test note'), valuation(debt, -2)]);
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
    await save([valuation(asset, 4)], false, 200, '2026-09');
    assert.equal((await request(`/accounts/${asset.id}/balances`))[0].nativeValue, 10);
    assert.equal((await request(`/review?month=${month}`)).find(row => row.account.id === asset.id).priorSnapshot.nativeValue, 4);
    assert.equal((await request('/dashboard?month=2027-01')).netWorthConverted, 13);

    const backup = await request('/backup', { method: 'POST', body: {} });
    assert.equal(backup.version, 2);
    assert.equal(backup.accountBalances.length, 3);
    assert.deepEqual(backup.positions, []);
    await server.close();
    server = await listen(path);
    assert.equal((await request('/database')).snapshotCount, 3);
    assert.equal((await request(`/hierarchy?month=${month}`))[0].accounts[0].balances[0].currentSnapshot.nativeValue, 10);
    const badBackup = structuredClone(backup);
    badBackup.accounts[0].institutionId = 'missing';
    await request('/backup/restore', { method: 'POST', body: badBackup, status: 409 });
    assert.equal((await request('/database')).snapshotCount, 3);
    await request(`/accounts/${asset.id}`, { method: 'PATCH', body: { name: 'Renamed test account' } });
    await request('/backup/restore', { method: 'POST', body: backup });
    assert.equal((await request('/accounts'))[0].name, 'Test foreign account');
    assert.equal((await request('/audit'))[0].action, 'DB_RESTORED');
  } finally {
    if (server) await server.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('restoring a legacy backup combines positions into account balances', async () => {
  const server = await listen(':memory:');
  try {
    const request = server.request;
    const fixture = JSON.parse(readFileSync(new URL('./fixtures/demo-portfolio.json', import.meta.url), 'utf8'));
    assert.equal((await request('/database')).institutionCount, 0);
    await request('/backup/restore', { method: 'POST', body: fixture });
    const status = await request('/database');
    assert.equal(status.institutionCount, 4);
    assert.equal(status.accountCount, 10);
    assert.equal(status.snapshotCount, 59);
    assert.equal((await request('/accounts/a4/balances'))[0].nativeValue, 50000);
    const backup = await request('/backup', { method: 'POST', body: {} });
    assert.equal(backup.positions.length, 12);
    assert.equal(backup.accountBalances.length, 59);
  } finally {
    await server.close();
  }
});

test('upgrades a version 1 database once and keeps currency and history intact', () => {
  mkdirSync('data', { recursive: true });
  const directory = mkdtempSync(join(resolve('data'), 'account-migration-'));
  const path = join(directory, 'legacy.db');
  try {
    const legacy = new DatabaseSync(path);
    try {
      legacy.exec(readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8'));
      legacy.exec(`
        PRAGMA user_version = 1;
        INSERT INTO institutions VALUES ('i', 'Test bank', 'Bank', '', '2026-01-01T12:00:00Z');
        INSERT INTO accounts VALUES ('a', 'i', 'Test account', 'Savings', '', '', 'CAD', '', '2026-01-01T12:00:00Z');
        INSERT INTO positions VALUES
          ('p1', 'a', 'First', 'CASH', 'CAD', 0, 10, '', '', '2026-01-01T12:00:00Z'),
          ('p2', 'a', 'Second', 'CASH', 'CAD', 0, 5, '', '', '2026-01-01T12:00:00Z'),
          ('p3', 'a', 'Foreign', 'CASH', 'USD', 0, 2, '', '', '2026-01-01T12:00:00Z');
        INSERT INTO positionSnapshots VALUES
          ('s1', 'p1', '2026-01', 10, 10, 1, 'Example note', '2026-01-31T12:00:00Z'),
          ('s2', 'p2', '2026-02', 5, 5, 1, '', '2026-02-28T12:00:00Z'),
          ('s3', 'p3', '2026-02', 2, NULL, NULL, '', '2026-02-28T12:00:00Z');
      `);
    } finally {
      legacy.close();
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const db = openDatabase(path);
      try {
        const balances = db.all('accountBalances', 'ORDER BY snapshotMonth, currency');
        assert.deepEqual(balances.map(({ currency, nativeValue }) => [currency, nativeValue]), [['CAD', 10], ['CAD', 15], ['USD', 2]]);
        assert.equal(balances[0].notes, 'Example note');
        assert.equal(db.all('positionSnapshots').length, 3);
      } finally {
        db.close();
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
