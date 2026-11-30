/**
 * Mock API Layer — simulates the Node.js + Prisma backend.
 * All data is held in-memory with fictional fixtures for the public demo.
 * Every function returns a Promise to match real API calls.
 */
import type {
  Institution, Account, Position, PositionSnapshot,
  ExchangeRate, AuditLog, PortfolioSnapshot,
  InstitutionWithAccounts, AccountWithPositions,
  DashboardSummary, AssetClassRow, MonthlyReviewRow,
  CurrencyCode, AssetClass, FXSource, DbStatus,
} from '../types';

// ─── Utility ─────────────────────────────────────────────────────
let _id = 100;
const uid = () => String(++_id);
const delay = (ms = 80) => new Promise(r => setTimeout(r, ms));

// ─── Seed Data ───────────────────────────────────────────────────

const institutions: Institution[] = [
  { id: '1', name: 'Demo Bank', type: 'Bank', notes: 'Primary banking & mortgage', createdAt: '2026-06-01T00:00:00Z' },
  { id: '2', name: 'Demo Brokerage', type: 'Brokerage', notes: 'Self-directed investing', createdAt: '2026-06-01T00:00:00Z' },
  { id: '3', name: 'Demo Online Bank', type: 'Bank', notes: 'Online savings & GIC', createdAt: '2026-06-01T00:00:00Z' },
  { id: '4', name: 'Demo Property Holdings', type: 'Private', notes: 'Real estate & physical assets', createdAt: '2026-06-01T00:00:00Z' },
];

const accounts: Account[] = [
  { id: 'a1', institutionId: '1', name: 'Chequing', accountType: 'Chequing', owner: 'Joint', accountNumber: 'DEMO-A1', currency: 'CAD', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a2', institutionId: '1', name: 'Savings', accountType: 'Savings', owner: 'Joint', accountNumber: 'DEMO-A2', currency: 'CAD', notes: 'Emergency fund', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a3', institutionId: '1', name: 'Residential Mortgage', accountType: 'Mortgage', owner: 'Joint', accountNumber: 'DEMO-A3', currency: 'CAD', notes: 'Fixed 5-yr term', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a4', institutionId: '2', name: 'TFSA Portfolio', accountType: 'TFSA', owner: 'Self', accountNumber: 'DEMO-A4', currency: 'CAD', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a5', institutionId: '2', name: 'RRSP Portfolio', accountType: 'RRSP', owner: 'Self', accountNumber: 'DEMO-A5', currency: 'CAD', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a6', institutionId: '2', name: 'Non-Registered (USD)', accountType: 'Non-Registered', owner: 'Self', accountNumber: 'DEMO-A6', currency: 'USD', notes: 'US equities', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a7', institutionId: '3', name: 'High-Interest Savings', accountType: 'Savings', owner: 'Spouse', accountNumber: 'DEMO-A7', currency: 'CAD', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a8', institutionId: '3', name: 'GIC Holdings', accountType: 'GIC', owner: 'Spouse', accountNumber: 'DEMO-A8', currency: 'CAD', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a9', institutionId: '4', name: 'Real Estate', accountType: 'Property', owner: 'Joint', accountNumber: 'DEMO-A9', currency: 'CAD', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'a10', institutionId: '2', name: 'EUR Investment', accountType: 'Non-Registered', owner: 'Self', accountNumber: 'DEMO-A10', currency: 'EUR', notes: 'European equities', createdAt: '2026-07-01T00:00:00Z' },
];

const positionFixtures: Omit<Position, 'currentValue'>[] = [
  { id: 'p1', accountId: 'a1', name: 'Chequing Balance', assetClass: 'CASH', currency: 'CAD', isLiability: false, lastValuationDate: '2026-11-20', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p2', accountId: 'a2', name: 'Emergency Fund HISA', assetClass: 'CASH', currency: 'CAD', isLiability: false, lastValuationDate: '2026-11-20', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p3', accountId: 'a3', name: 'Mortgage Principal', assetClass: 'LIABILITY', currency: 'CAD', isLiability: true, lastValuationDate: '2026-10-31', notes: 'Sample fixed-rate loan', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p4', accountId: 'a4', name: 'Demo Global Equity ETF', assetClass: 'ETF', currency: 'CAD', isLiability: false, lastValuationDate: '2026-11-20', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p5', accountId: 'a4', name: 'Demo Canadian Equity ETF', assetClass: 'ETF', currency: 'CAD', isLiability: false, lastValuationDate: '2026-11-20', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p6', accountId: 'a5', name: 'Demo US Index ETF', assetClass: 'ETF', currency: 'USD', isLiability: false, lastValuationDate: '2026-11-20', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p7', accountId: 'a6', name: 'Demo Technology Stock', assetClass: 'STOCK', currency: 'USD', isLiability: false, lastValuationDate: '2026-11-15', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p8', accountId: 'a6', name: 'USD Cash Reserve', assetClass: 'CASH', currency: 'USD', isLiability: false, lastValuationDate: '2026-11-20', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p9', accountId: 'a7', name: 'Demo Savings Balance', assetClass: 'CASH', currency: 'CAD', isLiability: false, lastValuationDate: '2026-11-01', notes: '', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p10', accountId: 'a8', name: 'Demo 18-Month GIC', assetClass: 'GIC', currency: 'CAD', isLiability: false, lastValuationDate: '2026-11-01', notes: 'Matures Mar 2028', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p11', accountId: 'a9', name: 'Primary Residence', assetClass: 'PROPERTY', currency: 'CAD', isLiability: false, lastValuationDate: '2026-10-01', notes: 'Assessed value', createdAt: '2026-06-01T00:00:00Z' },
  { id: 'p12', accountId: 'a10', name: 'Euro Equity Fund', assetClass: 'ETF', currency: 'EUR', isLiability: false, lastValuationDate: '2026-11-15', notes: '', createdAt: '2026-07-01T00:00:00Z' },
];

// ─── Snapshot seed per month ─────────────────────────────────────
const MONTHS = ['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'];

const demoValueScale: Record<AssetClass, number> = {
  CASH: 100,
  ETF: 500,
  STOCK: 250,
  GIC: 1000,
  PROPERTY: 5000,
  LIABILITY: 4000,
};

function demoValue(position: Omit<Position, 'currentValue'>, monthIndex: number): number {
  const fixtureNumber = Number(position.id.slice(1));
  const scale = demoValueScale[position.assetClass];
  if (position.isLiability) return -(fixtureNumber * 10 - monthIndex) * scale;
  if (position.assetClass === 'GIC') return fixtureNumber * scale;
  return (fixtureNumber * 10 + monthIndex) * scale;
}

const positions: Position[] = positionFixtures.map(position => ({
  ...position,
  currentValue: demoValue(position, MONTHS.length - 1),
}));

// Illustrative exchange rates for the demo months.
const fxRates: Record<string, Record<string, number>> = {
  'USD': { '2026-06': 1.3300, '2026-07': 1.3380, '2026-08': 1.3480, '2026-09': 1.3550, '2026-10': 1.3620, '2026-11': 1.3700 },
  'EUR': { '2026-06': 1.4500, '2026-07': 1.4550, '2026-08': 1.4620, '2026-09': 1.4700, '2026-10': 1.4760, '2026-11': 1.4820 },
  'GBP': { '2026-06': 1.7200, '2026-07': 1.7280, '2026-08': 1.7350, '2026-09': 1.7400, '2026-10': 1.7460, '2026-11': 1.7510 },
  'CNY': { '2026-06': 0.1840, '2026-07': 0.1850, '2026-08': 0.1865, '2026-09': 0.1880, '2026-10': 0.1890, '2026-11': 0.1900 },
  'HKD': { '2026-06': 0.1705, '2026-07': 0.1715, '2026-08': 0.1728, '2026-09': 0.1738, '2026-10': 0.1748, '2026-11': 0.1760 },
};

const positionSnapshots: PositionSnapshot[] = [];
const exchangeRates: ExchangeRate[] = [];
const auditLogs: AuditLog[] = [];
const portfolioSnapshots: PortfolioSnapshot[] = [];

// Seed snapshots
MONTHS.forEach((month, mi) => {
  positions.forEach(p => {
    if (p.createdAt.slice(0, 7) > month) return;
    const val = demoValue(p, mi);
    const fxRate = p.currency === 'CAD' ? 1 : (fxRates[p.currency]?.[month] ?? 1);
    positionSnapshots.push({
      id: uid(),
      positionId: p.id,
      snapshotMonth: month,
      nativeValue: val,
      cadValue: Math.round(val * fxRate * 100) / 100,
      fxRateUsed: fxRate,
      notes: '',
      createdAt: `${month}-28T12:00:00Z`,
    });
  });

  // FX rates
  Object.entries(fxRates).forEach(([cur, rates]) => {
    if (rates[month]) {
      exchangeRates.push({
        id: uid(),
        fromCurrency: cur as CurrencyCode,
        toCurrency: 'CAD',
        rate: rates[month],
        effectiveMonth: month,
        source: mi < 3 ? 'CSV' : 'MANUAL',
        createdAt: `${month}-01T00:00:00Z`,
      });
    }
  });
});

// Seed portfolio snapshots for closed months
MONTHS.slice(0, -1).forEach((month, mi) => {
  const nativePools: Record<CurrencyCode, number> = { CAD: 0, USD: 0, EUR: 0, GBP: 0, CNY: 0, HKD: 0 };
  let totalAssets = 0;
  let totalLiab = 0;
  positions.forEach(p => {
    if (p.createdAt.slice(0, 7) > month) return;
    const val = demoValue(p, mi);
    const fxRate = p.currency === 'CAD' ? 1 : (fxRates[p.currency]?.[month] ?? 1);
    nativePools[p.currency] += val;
    const cad = val * fxRate;
    if (p.isLiability) totalLiab += cad;
    else totalAssets += cad;
  });
  portfolioSnapshots.push({
    id: uid(),
    snapshotMonth: month,
    totalCadAssets: Math.round(totalAssets),
    totalCadLiabilities: Math.round(totalLiab),
    netWorthCad: Math.round(totalAssets + totalLiab),
    nativePoolSummary: nativePools,
    createdAt: `${month}-30T23:59:00Z`,
  });
});

// Seed audit logs
auditLogs.push(
  { id: uid(), entityType: 'Position', entityId: 'p1', action: 'SNAPSHOT_CREATED', details: 'Synthetic demo valuation recorded', month: '2026-11', createdAt: '2026-11-20T14:15:02Z' },
  { id: uid(), entityType: 'ExchangeRate', entityId: '', action: 'FX_RATE_SET', details: 'USD/CAD -> 1.3700 (Manual)', month: '2026-11', createdAt: '2026-11-01T09:00:15Z' },
  { id: uid(), entityType: 'Portfolio', entityId: '', action: 'PORTFOLIO_SNAPSHOT_CREATED', details: 'Synthetic demo portfolio closed', month: '2026-10', createdAt: '2026-10-31T23:59:00Z' },
  { id: uid(), entityType: 'Position', entityId: 'p4', action: 'SNAPSHOT_CREATED', details: 'Synthetic demo valuation recorded', month: '2026-10', createdAt: '2026-10-28T16:30:00Z' },
  { id: uid(), entityType: 'Position', entityId: 'p6', action: 'SNAPSHOT_CREATED', details: 'Synthetic demo valuation recorded', month: '2026-10', createdAt: '2026-10-28T16:35:00Z' },
);

// ─── Helper: compute dashboard for a given month ─────────────────

function getFxRate(currency: CurrencyCode, month: string): number {
  if (currency === 'CAD') return 1;
  return fxRates[currency]?.[month] ?? fxRates[currency]?.['2026-11'] ?? 1;
}

function getFxRateToTarget(fromCurrency: CurrencyCode, targetCurrency: CurrencyCode, month: string): number {
  if (fromCurrency === targetCurrency) return 1;
  const fromToCad = getFxRate(fromCurrency, month);
  const targetToCad = getFxRate(targetCurrency, month);
  return targetToCad ? fromToCad / targetToCad : fromToCad;
}

function getSnapshotForMonth(posId: string, month: string): PositionSnapshot | undefined {
  return positionSnapshots.find(s => s.positionId === posId && s.snapshotMonth === month);
}

const ASSET_CLASS_META: Record<AssetClass, { label: string; color: string }> = {
  CASH: { label: 'Cash & Savings', color: '#10b981' },
  ETF: { label: 'ETFs & Index Funds', color: '#3b82f6' },
  STOCK: { label: 'Individual Stocks', color: '#06b6d4' },
  GIC: { label: 'GICs (Guaranteed Investment Certificates)', color: '#f59e0b' },
  PROPERTY: { label: 'Real Estate / Property', color: '#a855f7' },
  LIABILITY: { label: 'Liabilities', color: '#f43f5e' },
};

// ─── Public API ──────────────────────────────────────────────────

export const api = {
  // ── Months ──
  async getAvailableMonths(): Promise<string[]> {
    await delay();
    return [...MONTHS];
  },

  async getCurrentMonth(): Promise<string> {
    await delay();
    return '2026-11';
  },

  // ── Dashboard ──
  async getDashboardSummary(month: string, targetCurrency: CurrencyCode = 'CAD'): Promise<DashboardSummary> {
    await delay(100);
    const emptyPools = (): Record<CurrencyCode, number> => ({ CAD: 0, USD: 0, EUR: 0, GBP: 0, CNY: 0, HKD: 0 });
    const nativePools = emptyPools();
    const nativeAssetsPools = emptyPools();
    const nativeLiabilitiesPools = emptyPools();
    let totalAssetsConverted = 0;
    let totalLiabilitiesConverted = 0;
    const classAgg: Record<AssetClass, { count: number; convertedTotal: number; nativeTotals: Partial<Record<CurrencyCode, number>> }> = {} as any;

    let posUpdated = 0;
    const posTotal = positions.length;

    positions.forEach(p => {
      const snap = getSnapshotForMonth(p.id, month);
      const val = snap?.nativeValue ?? 0;
      if (snap) posUpdated++;

      nativePools[p.currency] = (nativePools[p.currency] || 0) + val;
      if (p.isLiability) {
        nativeLiabilitiesPools[p.currency] = (nativeLiabilitiesPools[p.currency] || 0) + val;
      } else {
        nativeAssetsPools[p.currency] = (nativeAssetsPools[p.currency] || 0) + val;
      }

      const fxRate = getFxRateToTarget(p.currency, targetCurrency, month);
      const convertedVal = val * fxRate;

      if (p.isLiability) totalLiabilitiesConverted += convertedVal;
      else totalAssetsConverted += convertedVal;

      if (!classAgg[p.assetClass]) classAgg[p.assetClass] = { count: 0, convertedTotal: 0, nativeTotals: {} };
      classAgg[p.assetClass].count++;
      classAgg[p.assetClass].convertedTotal += convertedVal;
      classAgg[p.assetClass].nativeTotals[p.currency] = (classAgg[p.assetClass].nativeTotals[p.currency] || 0) + val;
    });

    const totalGross = totalAssetsConverted;
    const symMap: Record<CurrencyCode, string> = { CAD: '$', USD: '$', EUR: '€', GBP: '£', CNY: '¥', HKD: 'HK$' };
    const breakdown: AssetClassRow[] = Object.entries(classAgg).map(([cls, agg]) => {
      const nativeDesc = Object.entries(agg.nativeTotals)
        .filter(([, v]) => v !== 0)
        .map(([cur, v]) => `${(v ?? 0) < 0 ? '-' : ''}${symMap[cur as CurrencyCode]}${Math.abs(v ?? 0).toLocaleString()} ${cur}`);

      return {
        assetClass: cls as AssetClass,
        label: ASSET_CLASS_META[cls as AssetClass]?.label ?? cls,
        color: ASSET_CLASS_META[cls as AssetClass]?.color ?? '#888',
        positionCount: agg.count,
        nativeValues: nativeDesc.join(' + ') || '$0',
        nativeTotals: agg.nativeTotals,
        convertedValue: Math.round(agg.convertedTotal),
        weight: totalGross ? Math.round((Math.abs(agg.convertedTotal) / totalGross) * 1000) / 10 : 0,
      };
    });

    const pSnap = portfolioSnapshots.find(ps => ps.snapshotMonth === month);

    return {
      month,
      targetCurrency,
      netWorthConverted: Math.round(totalAssetsConverted + totalLiabilitiesConverted),
      totalAssetsConverted: Math.round(totalAssetsConverted),
      totalLiabilitiesConverted: Math.round(totalLiabilitiesConverted),
      debtToAssetRatio: totalAssetsConverted ? Math.round((Math.abs(totalLiabilitiesConverted) / totalAssetsConverted) * 1000) / 10 : 0,
      nativePools,
      nativeAssetsPools,
      nativeLiabilitiesPools,
      assetClassBreakdown: breakdown,
      positionsUpdated: posUpdated,
      positionsTotal: posTotal,
      portfolioSnapshotExists: !!pSnap,
    };
  },

  async getFxRatesForMonth(month: string, targetCurrency: CurrencyCode = 'CAD'): Promise<Record<CurrencyCode, number>> {
    await delay(30);
    const currencies: CurrencyCode[] = ['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'];
    const map = {} as Record<CurrencyCode, number>;
    currencies.forEach(cur => {
      map[cur] = getFxRateToTarget(cur, targetCurrency, month);
    });
    return map;
  },

  // ── Institutions ──
  async getInstitutions(): Promise<Institution[]> {
    await delay();
    return [...institutions];
  },

  async createInstitution(data: Omit<Institution, 'id' | 'createdAt'>): Promise<Institution> {
    await delay();
    const inst: Institution = { ...data, id: uid(), createdAt: new Date().toISOString() };
    institutions.push(inst);
    auditLogs.push({ id: uid(), entityType: 'Institution', entityId: inst.id, action: 'INSTITUTION_CREATED', details: `Created "${inst.name}"`, month: '2026-11', createdAt: new Date().toISOString() });
    return inst;
  },

  async updateInstitution(id: string, data: Partial<Institution>): Promise<Institution> {
    await delay();
    const idx = institutions.findIndex(i => i.id === id);
    if (idx === -1) throw new Error('Institution not found');
    institutions[idx] = { ...institutions[idx], ...data };
    auditLogs.push({ id: uid(), entityType: 'Institution', entityId: id, action: 'INSTITUTION_UPDATED', details: `Updated institution`, month: '2026-11', createdAt: new Date().toISOString() });
    return institutions[idx];
  },

  async deleteInstitution(id: string): Promise<void> {
    await delay();
    const idx = institutions.findIndex(i => i.id === id);
    if (idx === -1) throw new Error('Institution not found');
    institutions.splice(idx, 1);
    auditLogs.push({ id: uid(), entityType: 'Institution', entityId: id, action: 'INSTITUTION_DELETED', details: `Deleted institution`, month: '2026-11', createdAt: new Date().toISOString() });
  },

  // ── Accounts ──
  async getAccounts(institutionId?: string): Promise<Account[]> {
    await delay();
    if (institutionId) return accounts.filter(a => a.institutionId === institutionId);
    return [...accounts];
  },

  async createAccount(data: Omit<Account, 'id' | 'createdAt'>): Promise<Account> {
    await delay();
    const acct: Account = { ...data, id: uid(), createdAt: new Date().toISOString() };
    accounts.push(acct);
    auditLogs.push({ id: uid(), entityType: 'Account', entityId: acct.id, action: 'ACCOUNT_CREATED', details: `Created "${acct.name}"`, month: '2026-11', createdAt: new Date().toISOString() });
    return acct;
  },

  async updateAccount(id: string, data: Partial<Account>): Promise<Account> {
    await delay();
    const idx = accounts.findIndex(a => a.id === id);
    if (idx === -1) throw new Error('Account not found');
    accounts[idx] = { ...accounts[idx], ...data };
    auditLogs.push({ id: uid(), entityType: 'Account', entityId: id, action: 'ACCOUNT_UPDATED', details: `Updated "${accounts[idx].name}"`, month: '2026-11', createdAt: new Date().toISOString() });
    return accounts[idx];
  },

  async deleteAccount(id: string): Promise<void> {
    await delay();
    const idx = accounts.findIndex(a => a.id === id);
    if (idx === -1) throw new Error('Account not found');
    accounts.splice(idx, 1);
  },

  // ── Positions ──
  async getPositions(accountId?: string): Promise<Position[]> {
    await delay();
    if (accountId) return positions.filter(p => p.accountId === accountId);
    return [...positions];
  },

  async createPosition(data: Omit<Position, 'id' | 'createdAt' | 'lastValuationDate' | 'currentValue'>): Promise<Position> {
    await delay();
    const pos: Position = { ...data, id: uid(), currentValue: 0, lastValuationDate: '', createdAt: new Date().toISOString() };
    positions.push(pos);
    auditLogs.push({ id: uid(), entityType: 'Position', entityId: pos.id, action: 'POSITION_CREATED', details: `Created "${pos.name}"`, month: '2026-11', createdAt: new Date().toISOString() });
    return pos;
  },

  async updatePosition(id: string, data: Partial<Position>): Promise<Position> {
    await delay();
    const idx = positions.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Position not found');
    positions[idx] = { ...positions[idx], ...data };
    auditLogs.push({ id: uid(), entityType: 'Position', entityId: id, action: 'POSITION_UPDATED', details: `Updated "${positions[idx].name}"`, month: '2026-11', createdAt: new Date().toISOString() });
    return positions[idx];
  },

  async deletePosition(id: string): Promise<void> {
    await delay();
    const idx = positions.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Position not found');
    positions.splice(idx, 1);
  },

  // ── Hierarchy ──
  async getInstitutionsWithAccounts(month: string): Promise<InstitutionWithAccounts[]> {
    await delay(120);
    return institutions.map(inst => {
      const instAccounts = accounts.filter(a => a.institutionId === inst.id);
      const accsWithPos: AccountWithPositions[] = instAccounts.map(acc => {
        const accPositions = positions.map(p => {
          if (p.accountId !== acc.id) return null;
          const snap = getSnapshotForMonth(p.id, month);
          return {
            ...p,
            currentValue: snap?.nativeValue ?? p.currentValue,
            lastValuationDate: snap ? `${snap.snapshotMonth}-28` : p.lastValuationDate,
          };
        }).filter(Boolean) as Position[];
        return { ...acc, positions: accPositions };
      });
      return { ...inst, accounts: accsWithPos };
    });
  },

  // ── Snapshots ──
  async getPositionSnapshots(positionId: string): Promise<PositionSnapshot[]> {
    await delay();
    return positionSnapshots
      .filter(s => s.positionId === positionId)
      .sort((a, b) => b.snapshotMonth.localeCompare(a.snapshotMonth));
  },

  async getMonthlyReviewData(month: string): Promise<MonthlyReviewRow[]> {
    await delay(120);
    const prevMonth = getPrevMonth(month);
    return positions.map(p => {
      const acct = accounts.find(a => a.id === p.accountId);
      const inst = institutions.find(i => i.id === acct?.institutionId);
      const priorSnap = getSnapshotForMonth(p.id, prevMonth) ?? null;
      const currentSnap = getSnapshotForMonth(p.id, month) ?? null;
      return {
        position: { ...p, currentValue: currentSnap?.nativeValue ?? p.currentValue },
        accountName: acct?.name ?? '',
        accountOwner: acct?.owner ?? '',
        accountNumber: acct?.accountNumber ?? '',
        institutionName: inst?.name ?? '',
        priorSnapshot: priorSnap,
        currentSnapshot: currentSnap,
      };
    });
  },

  async savePositionSnapshot(positionId: string, month: string, nativeValue: number, notes: string): Promise<PositionSnapshot> {
    await delay();
    const pos = positions.find(p => p.id === positionId);
    if (!pos) throw new Error('Position not found');
    const fxRate = getFxRate(pos.currency, month);
    const cadValue = Math.round(nativeValue * fxRate * 100) / 100;

    // Upsert
    const existing = positionSnapshots.findIndex(s => s.positionId === positionId && s.snapshotMonth === month);
    const snap: PositionSnapshot = {
      id: existing >= 0 ? positionSnapshots[existing].id : uid(),
      positionId,
      snapshotMonth: month,
      nativeValue,
      cadValue,
      fxRateUsed: fxRate,
      notes,
      createdAt: new Date().toISOString(),
    };
    if (existing >= 0) {
      positionSnapshots[existing] = snap;
    } else {
      positionSnapshots.push(snap);
    }

    // Update position current value
    const pIdx = positions.findIndex(p => p.id === positionId);
    if (pIdx >= 0) {
      positions[pIdx].currentValue = nativeValue;
      positions[pIdx].lastValuationDate = `${month}-28`;
    }

    auditLogs.push({
      id: uid(), entityType: 'Position', entityId: positionId,
      action: existing >= 0 ? 'SNAPSHOT_UPDATED' : 'SNAPSHOT_CREATED',
      details: `${pos.name}: ${nativeValue.toLocaleString()} ${pos.currency} (FX ${fxRate})`,
      month, createdAt: new Date().toISOString(),
    });

    return snap;
  },

  async commitPortfolioSnapshot(month: string): Promise<PortfolioSnapshot> {
    await delay();
    const summary = await this.getDashboardSummary(month, 'CAD');
    const snap: PortfolioSnapshot = {
      id: uid(),
      snapshotMonth: month,
      totalCadAssets: summary.totalAssetsConverted,
      totalCadLiabilities: summary.totalLiabilitiesConverted,
      netWorthCad: summary.netWorthConverted,
      nativePoolSummary: summary.nativePools,
      createdAt: new Date().toISOString(),
    };
    const existing = portfolioSnapshots.findIndex(ps => ps.snapshotMonth === month);
    if (existing >= 0) portfolioSnapshots[existing] = snap;
    else portfolioSnapshots.push(snap);

    auditLogs.push({
      id: uid(), entityType: 'Portfolio', entityId: snap.id,
      action: 'PORTFOLIO_SNAPSHOT_CREATED',
      details: `Month close: Net Worth ${formatCAD(snap.netWorthCad)}`,
      month, createdAt: new Date().toISOString(),
    });
    return snap;
  },

  // ── Exchange Rates ──
  async getExchangeRates(): Promise<ExchangeRate[]> {
    await delay();
    return [...exchangeRates].sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth));
  },

  async setExchangeRate(fromCurrency: CurrencyCode, rate: number, effectiveMonth: string, source: FXSource = 'MANUAL'): Promise<ExchangeRate> {
    await delay();
    const existing = exchangeRates.findIndex(r => r.fromCurrency === fromCurrency && r.effectiveMonth === effectiveMonth);
    const entry: ExchangeRate = {
      id: existing >= 0 ? exchangeRates[existing].id : uid(),
      fromCurrency, toCurrency: 'CAD', rate, effectiveMonth, source,
      createdAt: new Date().toISOString(),
    };
    if (existing >= 0) exchangeRates[existing] = entry;
    else exchangeRates.push(entry);

    // Update in-memory FX table
    if (!fxRates[fromCurrency]) fxRates[fromCurrency] = {};
    fxRates[fromCurrency][effectiveMonth] = rate;

    auditLogs.push({
      id: uid(), entityType: 'ExchangeRate', entityId: entry.id,
      action: 'FX_RATE_SET',
      details: `${fromCurrency}/CAD -> ${rate} (${source})`,
      month: effectiveMonth, createdAt: new Date().toISOString(),
    });
    return entry;
  },

  async importFxCsv(rows: { fromCurrency: CurrencyCode; rate: number; effectiveMonth: string }[]): Promise<number> {
    await delay(200);
    let count = 0;
    for (const row of rows) {
      await this.setExchangeRate(row.fromCurrency, row.rate, row.effectiveMonth, 'CSV');
      count++;
    }
    auditLogs.push({
      id: uid(), entityType: 'ExchangeRate', entityId: '',
      action: 'FX_CSV_IMPORTED',
      details: `Imported ${count} FX rates from CSV`,
      month: '2026-11', createdAt: new Date().toISOString(),
    });
    return count;
  },

  // ── Audit Log ──
  async getAuditLogs(month?: string): Promise<AuditLog[]> {
    await delay();
    const logs = month ? auditLogs.filter(l => l.month === month) : auditLogs;
    return [...logs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  // ── Portfolio Snapshots ──
  async getPortfolioSnapshots(): Promise<PortfolioSnapshot[]> {
    await delay();
    return [...portfolioSnapshots].sort((a, b) => b.snapshotMonth.localeCompare(a.snapshotMonth));
  },

  // ── DB Status ──
  async getDbStatus(): Promise<DbStatus> {
    await delay();
    return {
      filePath: './data/personal-wealth-manager.db',
      sizeBytes: 1_267_712,
      institutionCount: institutions.length,
      accountCount: accounts.length,
      positionCount: positions.length,
      snapshotCount: positionSnapshots.length,
      auditLogCount: auditLogs.length,
      closedMonths: portfolioSnapshots.map(ps => ps.snapshotMonth).sort(),
    };
  },

  async exportBackup(): Promise<Blob> {
    await delay(300);
    auditLogs.push({
      id: uid(), entityType: 'System', entityId: '',
      action: 'DB_BACKED_UP', details: 'SQLite backup exported',
      month: '2026-11', createdAt: new Date().toISOString(),
    });
    return new Blob([JSON.stringify({ institutions, accounts, positions, positionSnapshots, exchangeRates, portfolioSnapshots, auditLogs }, null, 2)], { type: 'application/json' });
  },
};

function getPrevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const prev = new Date(y, m - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

function formatCAD(val: number): string {
  return `$${Math.round(val).toLocaleString()} CAD`;
}
