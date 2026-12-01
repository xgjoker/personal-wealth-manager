import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { ApiError, tables } from './database.mjs';

const currencies = ['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'];
const assetClasses = {
  CASH: ['Cash & Savings', '#10b981'],
  ETF: ['ETFs & Index Funds', '#3b82f6'],
  STOCK: ['Individual Stocks', '#f59e0b'],
  GIC: ['GICs (Guaranteed Investment Certificates)', '#8b5cf6'],
  PROPERTY: ['Real Estate / Property', '#06b6d4'],
  LIABILITY: ['Liabilities', '#ef4444'],
};
const entities = {
  institutions: ['Institution', ['name', 'type'], { notes: '' }],
  accounts: ['Account', ['institutionId', 'name', 'accountType'], { owner: '', accountNumber: '', notes: '' }],
  positions: ['Position', ['accountId', 'name'], { notes: '' }],
};

export function localMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
function shiftMonth(month, offset) {
  const [year, number] = month.split('-').map(Number);
  const calendar = new Date(Date.UTC(year, number - 1 + offset, 1));
  return calendar.toISOString().slice(0, 7);
}
function monthEnd(month) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}
const emptyPools = () => Object.fromEntries(currencies.map(currency => [currency, 0]));
const cents = (value) => Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
const now = () => new Date().toISOString();

function localTimestamp() {
  const date = new Date();
  const offset = -date.getTimezoneOffset();
  const wallClock = new Date(date.getTime() + offset * 60_000).toISOString().slice(0, -1);
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0');
  return `${wallClock}${offset < 0 ? '-' : '+'}${hours}:${minutes}`;
}

function invalid(message) { throw new ApiError(400, message); }
function object(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Expected a JSON object.');
  return value;
}
function string(value, name, required = false) {
  if (typeof value !== 'string' || value.length > 10000 || (required && !value.trim())) invalid(`Invalid ${name}.`);
  return required ? value.trim() : value;
}
function numeric(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e15) invalid(`Invalid ${label}.`);
  return value;
}
function monthValue(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)) invalid('Month must be YYYY-MM.');
  return value;
}
function member(value, allowed, label) {
  if (!allowed.includes(value)) invalid(`Invalid ${label}.`);
  return value;
}

export function createPortfolio(db, currentMonth = localMonth) {
  const byId = (table, id) => {
    const row = db.get(table, 'WHERE id = ?', id);
    if (!row) throw new ApiError(404, 'Record not found.');
    return row;
  };
  function audit(entityType, entityId, action, details, month = currentMonth()) {
    db.put('auditLogs', { id: randomUUID(), entityType, entityId, action, details, month, createdAt: now() });
  }
  function list(table, parent) {
    if (parent && table !== 'institutions') {
      const column = table === 'accounts' ? 'institutionId' : 'accountId';
      return db.all(table, `WHERE ${column} = ? ORDER BY rowid`, parent);
    }
    return db.all(table, 'ORDER BY rowid');
  }
  function writeEntity(table, data, id) {
    return db.transaction(() => {
      const input = object(data);
      const [type, required, optional] = entities[table];
      const existing = id ? byId(table, id) : null;
      const fields = { ...existing, ...input };
      const row = { id: existing?.id ?? randomUUID(), createdAt: existing?.createdAt ?? localTimestamp() };
      for (const key of required) row[key] = string(fields[key], key, true);
      for (const [key, fallback] of Object.entries(optional)) row[key] = string(fields[key] ?? fallback, key);
      if (table === 'accounts') {
        byId('institutions', row.institutionId);
        row.currency = member(fields.currency, currencies, 'currency');
      }
      if (table === 'positions') {
        byId('accounts', row.accountId);
        row.currency = member(fields.currency, currencies, 'currency');
        row.assetClass = member(fields.assetClass, Object.keys(assetClasses), 'asset class');
        if (typeof fields.isLiability !== 'boolean') invalid('Invalid liability flag.');
        row.isLiability = fields.isLiability;
        row.currentValue = existing?.currentValue ?? 0;
        row.lastValuationDate = existing?.lastValuationDate ?? '';
        if (existing && (existing.currency !== row.currency || existing.isLiability !== row.isLiability)
          && db.get('positionSnapshots', 'WHERE positionId = ? LIMIT 1', id)) {
          throw new ApiError(409, 'Currency and liability status cannot change after valuations have been saved.');
        }
      }
      db.put(table, row);
      audit(type, row.id, `${type.toUpperCase()}_${id ? 'UPDATED' : 'CREATED'}`, row.name);
      return row;
    });
  }
  function deleteEntity(table, id) {
    return db.transaction(() => {
      const row = byId(table, id);
      const type = entities[table][0];
      db.run(`DELETE FROM ${table} WHERE id = ?`, id);
      audit(type, id, `${type.toUpperCase()}_DELETED`, row.name);
    });
  }
  function months() {
    const current = currentMonth();
    const stored = db.query(`SELECT snapshotMonth AS month FROM positionSnapshots
      UNION SELECT effectiveMonth FROM exchangeRates
      UNION SELECT snapshotMonth FROM portfolioSnapshots`).map(row => row.month);
    const all = [...stored, shiftMonth(current, -11), current].sort();
    const result = [];
    for (let month = all[0]; ; month = shiftMonth(month, 1)) {
      result.push(month);
      if (month === all.at(-1)) break;
    }
    return result;
  }
  function fx(month, target = 'CAD') {
    monthValue(month);
    member(target, currencies, 'target currency');
    const cad = { CAD: 1 };
    for (const rate of db.all('exchangeRates', 'WHERE effectiveMonth <= ? ORDER BY effectiveMonth DESC', month)) {
      cad[rate.fromCurrency] ??= rate.rate;
    }
    return Object.fromEntries(currencies.map(currency => [
      currency, currency === target ? 1 : cad[currency] && cad[target] ? cad[currency] / cad[target] : null,
    ]));
  }
  function monthPositions(month) {
    monthValue(month);
    const current = new Map(db.all('positionSnapshots', 'WHERE snapshotMonth = ?', month).map(snap => [snap.positionId, snap]));
    const prior = new Map();
    for (const snapshot of db.all('positionSnapshots', 'WHERE snapshotMonth < ? ORDER BY snapshotMonth DESC', month)) {
      if (!prior.has(snapshot.positionId)) prior.set(snapshot.positionId, snapshot);
    }
    return list('positions').map(position => ({
      position,
      priorSnapshot: prior.get(position.id) ?? null,
      currentSnapshot: current.get(position.id) ?? null,
    }));
  }
  function dashboard(month, targetCurrency = 'CAD') {
    const rates = fx(month, targetCurrency);
    const nativePools = emptyPools();
    const nativeAssetsPools = emptyPools();
    const nativeLiabilitiesPools = emptyPools();
    const missing = new Set();
    const classes = new Map();
    let totalAssetsConverted = 0;
    let totalLiabilitiesConverted = 0;
    let positionsUpdated = 0;
    const positions = monthPositions(month).filter(({ position, currentSnapshot, priorSnapshot }) =>
      currentSnapshot || priorSnapshot || position.createdAt.slice(0, 7) <= month);
    for (const { position, currentSnapshot, priorSnapshot } of positions) {
      const { currency, assetClass, isLiability } = position;
      const value = currentSnapshot?.nativeValue ?? priorSnapshot?.nativeValue ?? 0;
      const rate = rates[currency];
      if (rate === null && value !== 0) missing.add(currency);
      const converted = value * (rate ?? 0);
      positionsUpdated += Number(Boolean(currentSnapshot));
      nativePools[currency] += value;
      if (isLiability) {
        nativeLiabilitiesPools[currency] += value;
        totalLiabilitiesConverted += converted;
      } else {
        nativeAssetsPools[currency] += value;
        totalAssetsConverted += converted;
      }
      const aggregate = classes.get(assetClass) ?? { positionCount: 0, convertedValue: 0, nativeTotals: {} };
      aggregate.positionCount++;
      aggregate.convertedValue += converted;
      aggregate.nativeTotals[currency] = (aggregate.nativeTotals[currency] ?? 0) + value;
      classes.set(assetClass, aggregate);
    }
    const assetClassBreakdown = [...classes].map(([assetClass, aggregate]) => {
      const [label, color] = assetClasses[assetClass];
      return {
        ...aggregate, assetClass, label, color,
        convertedValue: cents(aggregate.convertedValue),
        nativeValues: Object.entries(aggregate.nativeTotals).filter(([, value]) => value !== 0)
          .map(([currency, value]) => `${value.toLocaleString('en-CA')} ${currency}`).join(' · ') || '—',
        weight: totalAssetsConverted ? Math.round(Math.abs(aggregate.convertedValue / totalAssetsConverted) * 1000) / 10 : 0,
      };
    });
    return {
      month, targetCurrency, nativePools, nativeAssetsPools, nativeLiabilitiesPools, assetClassBreakdown,
      missingFxCurrencies: [...missing],
      netWorthConverted: cents(totalAssetsConverted + totalLiabilitiesConverted),
      totalAssetsConverted: cents(totalAssetsConverted),
      totalLiabilitiesConverted: cents(totalLiabilitiesConverted),
      debtToAssetRatio: totalAssetsConverted ? Math.round(Math.abs(totalLiabilitiesConverted / totalAssetsConverted) * 1000) / 10 : 0,
      positionsUpdated, positionsTotal: positions.length,
      portfolioSnapshotExists: Boolean(db.get('portfolioSnapshots', 'WHERE snapshotMonth = ?', month)),
    };
  }
  function hierarchy(month) {
    const positions = monthPositions(month).filter(({ position, currentSnapshot, priorSnapshot }) =>
      currentSnapshot || priorSnapshot || position.createdAt.slice(0, 7) <= month);
    const accounts = list('accounts');
    return list('institutions').map(institution => ({
      ...institution,
      accounts: accounts.filter(account => account.institutionId === institution.id).map(account => ({
        ...account,
        positions: positions.filter(({ position }) => position.accountId === account.id).map(({ position, currentSnapshot, priorSnapshot }) => {
          const snapshot = currentSnapshot ?? priorSnapshot;
          return { ...position, currentValue: snapshot?.nativeValue ?? 0, lastValuationDate: snapshot ? monthEnd(snapshot.snapshotMonth) : '' };
        }),
      })),
    }));
  }
  function review(month) {
    const accounts = new Map(list('accounts').map(account => [account.id, account]));
    const institutions = new Map(list('institutions').map(institution => [institution.id, institution]));
    return monthPositions(month).map(row => {
      const account = accounts.get(row.position.accountId);
      return {
        ...row, accountName: account.name, accountOwner: account.owner,
        accountNumber: account.accountNumber, institutionName: institutions.get(account.institutionId).name,
      };
    });
  }
  function saveValuation(month, input, cadRates) {
    const { positionId, nativeValue, notes } = object(input);
    const position = byId('positions', string(positionId, 'position ID', true));
    const value = cents(numeric(nativeValue, 'valuation'));
    if (position.isLiability && value > 0) invalid('Enter liability valuations as negative amounts.');
    const note = string(notes ?? '', 'notes');
    const rate = cadRates[position.currency];
    const existing = db.get('positionSnapshots', 'WHERE positionId = ? AND snapshotMonth = ?', position.id, month);
    if (existing?.nativeValue === value && existing.notes === note && existing.fxRateUsed === rate) return existing;
    const snapshot = db.put('positionSnapshots', {
      id: existing?.id ?? randomUUID(), positionId: position.id, snapshotMonth: month, nativeValue: value,
      cadValue: rate === null ? null : cents(value * rate), fxRateUsed: rate, notes: note,
      createdAt: existing?.createdAt ?? now(),
    });
    if (!position.lastValuationDate || month >= position.lastValuationDate.slice(0, 7)) {
      db.put('positions', { ...position, currentValue: value, lastValuationDate: monthEnd(month) });
    }
    db.run('DELETE FROM portfolioSnapshots WHERE snapshotMonth = ?', month);
    audit('Position', position.id, existing ? 'SNAPSHOT_UPDATED' : 'SNAPSHOT_CREATED', `${position.name}: ${value} ${position.currency}`, month);
    return snapshot;
  }
  function closeMonth(month) {
    const summary = dashboard(month, 'CAD');
    if (summary.missingFxCurrencies.length) {
      throw new ApiError(409, `Add CAD exchange rates for ${summary.missingFxCurrencies.join(', ')} before closing this month.`);
    }
    if (summary.positionsTotal === 0 || summary.positionsUpdated !== summary.positionsTotal) {
      throw new ApiError(409, 'Save valuations for every position before closing this month.');
    }
    const existing = db.get('portfolioSnapshots', 'WHERE snapshotMonth = ?', month);
    if (existing) return existing;
    const snapshot = db.put('portfolioSnapshots', {
      id: randomUUID(), snapshotMonth: month, totalCadAssets: summary.totalAssetsConverted,
      totalCadLiabilities: summary.totalLiabilitiesConverted, netWorthCad: summary.netWorthConverted,
      nativePoolSummary: summary.nativePools, createdAt: now(),
    });
    audit('Portfolio', snapshot.id, 'PORTFOLIO_SNAPSHOT_CREATED', 'Closed month', month);
    return snapshot;
  }
  function saveReview(month, data) {
    monthValue(month);
    const { valuations = [], close = false } = object(data);
    if (!Array.isArray(valuations) || typeof close !== 'boolean') invalid('Invalid review request.');
    return db.transaction(() => {
      const rates = fx(month);
      const snapshots = valuations.map(row => saveValuation(month, row, rates));
      return { snapshots, portfolio: close ? closeMonth(month) : null };
    });
  }
  function writeRate(input, source) {
    const { fromCurrency, rate, effectiveMonth } = object(input);
    member(fromCurrency, currencies.slice(1), 'foreign currency');
    numeric(rate, 'exchange rate');
    if (rate < 1e-9 || rate > 1e9) invalid('Exchange rate must be between 0.000000001 and 1000000000.');
    monthValue(effectiveMonth);
    const existing = db.get('exchangeRates', 'WHERE fromCurrency = ? AND effectiveMonth = ?', fromCurrency, effectiveMonth);
    if (existing?.rate === rate && existing.source === source) return existing;
    const row = db.put('exchangeRates', {
      id: existing?.id ?? randomUUID(), fromCurrency, toCurrency: 'CAD', rate, effectiveMonth, source, createdAt: now(),
    });
    audit('ExchangeRate', row.id, 'FX_RATE_SET', `${fromCurrency}/CAD → ${rate} (${source})`, effectiveMonth);
    if (existing?.rate !== rate) {
      const next = db.get('exchangeRates', 'WHERE fromCurrency = ? AND effectiveMonth > ? ORDER BY effectiveMonth LIMIT 1', fromCurrency, effectiveMonth);
      db.run('DELETE FROM portfolioSnapshots WHERE snapshotMonth >= ? AND snapshotMonth < ?', effectiveMonth, next?.effectiveMonth ?? '9999-99');
    }
    return row;
  }
  function importRates(rows) {
    if (!Array.isArray(rows) || rows.length === 0) invalid('Provide at least one exchange rate.');
    return db.transaction(() => {
      for (const row of rows) writeRate(row, 'CSV');
      audit('ExchangeRate', '', 'FX_CSV_IMPORTED', `Imported ${rows.length} exchange rates`);
      return rows.length;
    });
  }
  function status() {
    const count = table => db.query(`SELECT COUNT(*) AS count FROM ${table}`)[0].count;
    return {
      filePath: db.path, sizeBytes: db.path === ':memory:' ? 0 : statSync(db.path).size,
      institutionCount: count('institutions'), accountCount: count('accounts'),
      positionCount: count('positions'), snapshotCount: count('positionSnapshots'), auditLogCount: count('auditLogs'),
      closedMonths: db.query('SELECT snapshotMonth FROM portfolioSnapshots ORDER BY snapshotMonth').map(row => row.snapshotMonth),
    };
  }
  function backup() {
    return db.transaction(() => {
      audit('System', '', 'DB_BACKED_UP', 'Exported JSON backup');
      return { version: 1, ...Object.fromEntries(Object.keys(tables).map(table => [table, db.all(table, 'ORDER BY rowid')])) };
    });
  }
  function restore(payload, { seed = false } = {}) {
    const backup = object(payload);
    if (backup.version !== 1 && backup.version !== undefined) invalid('Unsupported backup version.');
    const tableNames = Object.keys(tables);
    for (const table of tableNames) if (!Array.isArray(backup[table])) invalid(`Backup is missing the ${table} table.`);
    db.transaction(() => {
      if (seed && tableNames.some(table => db.get(table, 'LIMIT 1'))) throw new ApiError(409, 'The demo database already contains records.');
      for (const table of [...tableNames].reverse()) db.run(`DELETE FROM ${table}`);
      for (const table of tableNames) {
        const ids = new Set();
        for (const entry of backup[table]) {
          const row = object(entry);
          string(row.id, 'backup record ID', true);
          if (ids.has(row.id)) invalid('Backup contains duplicate record IDs.');
          ids.add(row.id);
          for (const column of tables[table]) {
            if (column === 'isLiability') {
              if (typeof row[column] !== 'boolean') invalid('Invalid backup liability flag.');
            } else if (column === 'nativePoolSummary') {
              const pools = object(row[column]);
              for (const currency of currencies) numeric(pools[currency], 'backup currency total');
            } else if (['currentValue', 'nativeValue', 'cadValue', 'fxRateUsed', 'rate', 'totalCadAssets', 'totalCadLiabilities', 'netWorthCad'].includes(column)) {
              if (row[column] !== null || !['cadValue', 'fxRateUsed'].includes(column)) numeric(row[column], column);
            } else if (['month', 'snapshotMonth', 'effectiveMonth'].includes(column)) {
              monthValue(row[column]);
            } else if (column === 'createdAt') {
              const date = string(row[column], column, true);
              if (!/^\d{4}-\d{2}-\d{2}T/.test(date) || Number.isNaN(Date.parse(date))) invalid('Invalid backup timestamp.');
            } else {
              string(row[column], column);
            }
          }
          db.put(table, row);
        }
      }
      if (!seed) audit('System', '', 'DB_RESTORED', 'Restored JSON backup');
    });
  }
  return {
    currentMonth, months, dashboard, fx, list, writeEntity, deleteEntity, hierarchy, review, saveReview,
    positionSnapshots: id => db.all('positionSnapshots', 'WHERE positionId = ? ORDER BY snapshotMonth DESC', id),
    portfolioSnapshots: () => db.all('portfolioSnapshots', 'ORDER BY snapshotMonth DESC'),
    exchangeRates: () => db.all('exchangeRates', 'ORDER BY effectiveMonth DESC, fromCurrency'),
    setRate: data => db.transaction(() => writeRate(data, 'MANUAL')),
    importRates, status, backup, restore,
    auditLogs: month => month
      ? db.all('auditLogs', 'WHERE month = ? ORDER BY createdAt DESC, rowid DESC', monthValue(month))
      : db.all('auditLogs', 'ORDER BY createdAt DESC, rowid DESC'),
  };
}
