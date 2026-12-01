CREATE TABLE institutions (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  type TEXT NOT NULL CHECK (length(trim(type)) > 0),
  notes TEXT NOT NULL,
  createdAt TEXT NOT NULL
) STRICT;

CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL,
  institutionId TEXT NOT NULL REFERENCES institutions(id),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  accountType TEXT NOT NULL CHECK (length(trim(accountType)) > 0),
  owner TEXT NOT NULL,
  accountNumber TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD')),
  notes TEXT NOT NULL,
  createdAt TEXT NOT NULL
) STRICT;

CREATE TABLE positions (
  id TEXT PRIMARY KEY NOT NULL,
  accountId TEXT NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  assetClass TEXT NOT NULL CHECK (assetClass IN ('CASH', 'ETF', 'STOCK', 'GIC', 'PROPERTY', 'LIABILITY')),
  currency TEXT NOT NULL CHECK (currency IN ('CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD')),
  isLiability INTEGER NOT NULL CHECK (isLiability IN (0, 1)),
  currentValue REAL NOT NULL,
  lastValuationDate TEXT NOT NULL,
  notes TEXT NOT NULL,
  createdAt TEXT NOT NULL
) STRICT;

CREATE TABLE positionSnapshots (
  id TEXT PRIMARY KEY NOT NULL,
  positionId TEXT NOT NULL REFERENCES positions(id),
  snapshotMonth TEXT NOT NULL,
  nativeValue REAL NOT NULL,
  cadValue REAL,
  fxRateUsed REAL CHECK (fxRateUsed > 0),
  notes TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  UNIQUE (positionId, snapshotMonth)
) STRICT;

CREATE TABLE exchangeRates (
  id TEXT PRIMARY KEY NOT NULL,
  fromCurrency TEXT NOT NULL CHECK (fromCurrency IN ('USD', 'EUR', 'GBP', 'CNY', 'HKD')),
  toCurrency TEXT NOT NULL CHECK (toCurrency = 'CAD'),
  rate REAL NOT NULL CHECK (rate > 0),
  effectiveMonth TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('MANUAL', 'CSV')),
  createdAt TEXT NOT NULL,
  UNIQUE (fromCurrency, effectiveMonth)
) STRICT;

CREATE TABLE portfolioSnapshots (
  id TEXT PRIMARY KEY NOT NULL,
  snapshotMonth TEXT NOT NULL UNIQUE,
  totalCadAssets REAL NOT NULL,
  totalCadLiabilities REAL NOT NULL,
  netWorthCad REAL NOT NULL,
  nativePoolSummary TEXT NOT NULL CHECK (json_valid(nativePoolSummary)),
  createdAt TEXT NOT NULL
) STRICT;

CREATE TABLE auditLogs (
  id TEXT PRIMARY KEY NOT NULL,
  entityType TEXT NOT NULL,
  entityId TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  month TEXT NOT NULL,
  createdAt TEXT NOT NULL
) STRICT;

CREATE INDEX accounts_by_institution ON accounts(institutionId);
CREATE INDEX positions_by_account ON positions(accountId);
CREATE INDEX valuations_by_month ON positionSnapshots(snapshotMonth);
CREATE INDEX audit_by_month ON auditLogs(month, createdAt);
