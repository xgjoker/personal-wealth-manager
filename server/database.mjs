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
  accountBalances: ['id', 'accountId', 'currency', 'snapshotMonth', 'nativeValue', 'cadValue', 'fxRateUsed', 'notes', 'createdAt'],
  exchangeRates: ['id', 'fromCurrency', 'toCurrency', 'rate', 'effectiveMonth', 'source', 'createdAt'],
  portfolioSnapshots: ['id', 'snapshotMonth', 'totalCadAssets', 'totalCadLiabilities', 'netWorthCad', 'nativePoolSummary', 'createdAt'],
  auditLogs: ['id', 'entityType', 'entityId', 'action', 'details', 'month', 'createdAt'],
};
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const accountBalanceSchema = `
  CREATE TABLE accountBalances (
    id TEXT PRIMARY KEY NOT NULL,
    accountId TEXT NOT NULL REFERENCES accounts(id),
    currency TEXT NOT NULL CHECK (currency IN ('CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD')),
    snapshotMonth TEXT NOT NULL,
    nativeValue REAL NOT NULL,
    cadValue REAL,
    fxRateUsed REAL CHECK (fxRateUsed > 0),
    notes TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    UNIQUE (accountId, currency, snapshotMonth)
  ) STRICT;
  CREATE INDEX account_balances_by_month ON accountBalances(snapshotMonth);
`;

// Carry each legacy holding forward to the next recorded month in its account and currency.
// The original records remain available in backups.
export const migratePositionBalances = `
  WITH months AS (
    SELECT DISTINCT p.accountId, p.currency, s.snapshotMonth
    FROM positions p JOIN positionSnapshots s ON s.positionId = p.id
  ), latest AS (
    SELECT m.accountId, m.currency, m.snapshotMonth, s.nativeValue, s.notes, s.createdAt,
      row_number() OVER (
        PARTITION BY m.accountId, m.currency, m.snapshotMonth, p.id
        ORDER BY s.snapshotMonth DESC
      ) AS rank,
      s.snapshotMonth AS sourceMonth
    FROM months m
    JOIN positions p ON p.accountId = m.accountId AND p.currency = m.currency
    JOIN positionSnapshots s ON s.positionId = p.id AND s.snapshotMonth <= m.snapshotMonth
  ), totals AS (
    SELECT accountId, currency, snapshotMonth, round(sum(nativeValue), 2) AS nativeValue,
      group_concat(CASE WHEN sourceMonth = snapshotMonth AND notes <> '' THEN notes END, char(10)) AS notes,
      max(createdAt) AS createdAt
    FROM latest WHERE rank = 1
    GROUP BY accountId, currency, snapshotMonth
  ), rates AS (
    SELECT totals.*, CASE WHEN currency = 'CAD' THEN 1 ELSE (
      SELECT rate FROM exchangeRates
      WHERE fromCurrency = totals.currency AND effectiveMonth <= totals.snapshotMonth
      ORDER BY effectiveMonth DESC LIMIT 1
    ) END AS fx
    FROM totals
  )
  INSERT INTO accountBalances (id, accountId, currency, snapshotMonth, nativeValue, cadValue, fxRateUsed, notes, createdAt)
  SELECT lower(hex(randomblob(16))), accountId, currency, snapshotMonth, nativeValue,
    round(nativeValue * fx, 2), fx, coalesce(notes, ''), createdAt
  FROM rates
`;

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
      if (version === 0) db.exec(schema);
      if (version <= 1) {
        db.exec(accountBalanceSchema);
        db.exec(migratePositionBalances);
        db.exec('PRAGMA user_version = 2');
      } else if (version !== 2) throw new Error(`Unsupported database version ${version}`);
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
