import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const defaultDatabase = 'data/personal-wealth-manager.db';
export const demoDatabase = 'data/demo/personal-wealth-manager.db';
export const tables = {
  institutions: ['id', 'name', 'type', 'notes', 'createdAt'],
  accounts: ['id', 'institutionId', 'name', 'accountType', 'owner', 'accountNumber', 'currency', 'notes', 'createdAt'],
  positions: ['id', 'accountId', 'name', 'assetClass', 'currency', 'isLiability', 'currentValue', 'lastValuationDate', 'notes', 'createdAt'],
  positionSnapshots: ['id', 'positionId', 'snapshotMonth', 'nativeValue', 'cadValue', 'fxRateUsed', 'notes', 'createdAt'],
  exchangeRates: ['id', 'fromCurrency', 'toCurrency', 'rate', 'effectiveMonth', 'source', 'createdAt'],
  portfolioSnapshots: ['id', 'snapshotMonth', 'totalCadAssets', 'totalCadLiabilities', 'netWorthCad', 'nativePoolSummary', 'createdAt'],
  auditLogs: ['id', 'entityType', 'entityId', 'action', 'details', 'month', 'createdAt'],
};
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function openDatabase(file = process.env.PWM_DATABASE ?? defaultDatabase) {
  const path = file === ':memory:' ? file : resolve(file);
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const transaction = (work) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  try {
    transaction(() => {
      const { user_version: version } = db.prepare('PRAGMA user_version').get();
      if (version === 0) db.exec(schema + '\nPRAGMA user_version = 1;');
      else if (version !== 1) throw new Error(`Unsupported database version ${version}`);
    });
  } catch (error) {
    db.close();
    throw error;
  }

  const statements = new Map();
  function statement(sql) {
    if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
    return statements.get(sql);
  }
  function decode(table, row) {
    if (!row) return row;
    if (table === 'positions') row.isLiability = Boolean(row.isLiability);
    if (table === 'portfolioSnapshots') row.nativePoolSummary = JSON.parse(row.nativePoolSummary);
    return row;
  }
  function put(table, row) {
    const columns = tables[table];
    const updates = columns.slice(1).map(column => `${column} = excluded.${column}`);
    const values = columns.map(column => {
      const value = row[column];
      if (column === 'isLiability') return Number(value);
      if (column === 'nativePoolSummary') return JSON.stringify(value);
      return value;
    });
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
      ON CONFLICT(id) DO UPDATE SET ${updates.join(', ')}`;
    statement(sql).run(...values);
    return row;
  }
  return {
    path, transaction, put,
    all: (table, suffix = '', ...params) => statement(`SELECT * FROM ${table} ${suffix}`).all(...params).map(row => decode(table, row)),
    get: (table, suffix, ...params) => decode(table, statement(`SELECT * FROM ${table} ${suffix}`).get(...params)),
    query: (sql, ...params) => statement(sql).all(...params),
    run: (sql, ...params) => statement(sql).run(...params),
    close: () => db.close(),
  };
}
