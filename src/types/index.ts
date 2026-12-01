// ─── Core Domain Types ───────────────────────────────────────────

export type AssetClass = 'CASH' | 'ETF' | 'STOCK' | 'GIC' | 'PROPERTY' | 'LIABILITY';
export type CurrencyCode = 'CAD' | 'USD' | 'EUR' | 'GBP' | 'CNY' | 'HKD';
export type CurrencyMode = 'default' | 'native';
export type FXSource = 'MANUAL' | 'CSV';
export type AuditAction =
  | 'INSTITUTION_CREATED' | 'INSTITUTION_UPDATED' | 'INSTITUTION_DELETED'
  | 'ACCOUNT_CREATED' | 'ACCOUNT_UPDATED' | 'ACCOUNT_DELETED'
  | 'POSITION_CREATED' | 'POSITION_UPDATED' | 'POSITION_DELETED'
  | 'SNAPSHOT_CREATED' | 'SNAPSHOT_UPDATED'
  | 'FX_RATE_SET' | 'FX_CSV_IMPORTED'
  | 'PORTFOLIO_SNAPSHOT_CREATED'
  | 'DB_BACKED_UP' | 'DB_RESTORED';

// ─── Entities ────────────────────────────────────────────────────

export interface Institution {
  id: string;
  name: string;
  type: string;        // e.g. "Bank", "Brokerage", "Real Estate", "Private"
  notes: string;
  createdAt: string;   // ISO date
}

export interface Account {
  id: string;
  institutionId: string;
  name: string;
  accountType: string; // e.g. "TFSA", "RRSP", "Non-Registered", "Chequing", "Mortgage"
  owner: string;       // e.g. "Self", "Spouse", "Joint", or member name
  accountNumber: string; // Optional account reference
  currency: CurrencyCode;
  notes: string;
  createdAt: string;
}

export interface Position {
  id: string;
  accountId: string;
  name: string;
  assetClass: AssetClass;
  currency: CurrencyCode;
  isLiability: boolean;
  currentValue: number;
  lastValuationDate: string; // ISO date
  notes: string;
  createdAt: string;
}

export interface PositionSnapshot {
  id: string;
  positionId: string;
  snapshotMonth: string;    // YYYY-MM
  nativeValue: number;
  cadValue: number | null;
  fxRateUsed: number | null;
  notes: string;
  createdAt: string;
}

export interface ExchangeRate {
  id: string;
  fromCurrency: CurrencyCode;
  toCurrency: 'CAD';
  rate: number;
  effectiveMonth: string;   // YYYY-MM
  source: FXSource;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  entityType: string;
  entityId: string;
  action: AuditAction;
  details: string;
  month: string;            // YYYY-MM context
  createdAt: string;
}

export interface PortfolioSnapshot {
  id: string;
  snapshotMonth: string;    // YYYY-MM
  totalCadAssets: number;
  totalCadLiabilities: number;
  netWorthCad: number;
  nativePoolSummary: Record<CurrencyCode, number>;
  createdAt: string;
}

// ─── Derived / View Models ───────────────────────────────────────

export interface InstitutionWithAccounts extends Institution {
  accounts: AccountWithPositions[];
}

export interface AccountWithPositions extends Account {
  positions: Position[];
}

export interface MonthlyReviewRow {
  position: Position;
  accountName: string;
  accountOwner: string;
  accountNumber: string;
  institutionName: string;
  priorSnapshot: PositionSnapshot | null;
  currentSnapshot: PositionSnapshot | null;
}

export interface DashboardSummary {
  month: string;
  targetCurrency: CurrencyCode;
  missingFxCurrencies: CurrencyCode[];
  netWorthConverted: number;
  totalAssetsConverted: number;
  totalLiabilitiesConverted: number;
  debtToAssetRatio: number;
  nativePools: Record<CurrencyCode, number>;
  nativeAssetsPools: Record<CurrencyCode, number>;
  nativeLiabilitiesPools: Record<CurrencyCode, number>;
  assetClassBreakdown: AssetClassRow[];
  positionsUpdated: number;
  positionsTotal: number;
  portfolioSnapshotExists: boolean;
}

export interface AssetClassRow {
  assetClass: AssetClass;
  label: string;
  color: string;
  positionCount: number;
  nativeValues: string;
  nativeTotals: Partial<Record<CurrencyCode, number>>;
  convertedValue: number;
  weight: number;
}

export interface DbStatus {
  filePath: string;
  sizeBytes: number;
  institutionCount: number;
  accountCount: number;
  positionCount: number;
  snapshotCount: number;
  auditLogCount: number;
  closedMonths: string[];
}
