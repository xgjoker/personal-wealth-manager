import type {
  Account, CurrencyCode, DashboardSummary, DbStatus, ExchangeRate, Institution, InstitutionWithAccounts,
  MonthlyReviewRow, Position, PositionSnapshot, PortfolioSnapshot, AuditLog,
} from '../types';

type Valuation = { positionId: string; nativeValue: number; notes: string };
type RateInput = { fromCurrency: CurrencyCode; rate: number; effectiveMonth: string };
type Calendar = { current: string; available: string[] };

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error ?? `Local API request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

function byMonth(route: string, month: string, currency?: CurrencyCode) {
  const query = new URLSearchParams({ month });
  if (currency) query.set('currency', currency);
  return `${route}?${query}`;
}

export const api = {
  getCalendar: () => request<Calendar>('/months'),
  getDashboardSummary: (month: string, currency: CurrencyCode) =>
    request<DashboardSummary>(byMonth('/dashboard', month, currency)),
  getFxRatesForMonth: (month: string, currency: CurrencyCode) =>
    request<Record<CurrencyCode, number | null>>(byMonth('/fx', month, currency)),
  getInstitutionsWithAccounts: (month: string) =>
    request<InstitutionWithAccounts[]>(byMonth('/hierarchy', month)),
  createInstitution: (data: Omit<Institution, 'id' | 'createdAt'>) =>
    request<Institution>('/institutions', 'POST', data),
  updateInstitution: (id: string, data: Partial<Institution>) =>
    request<Institution>(`/institutions/${encodeURIComponent(id)}`, 'PATCH', data),
  createAccount: (data: Omit<Account, 'id' | 'createdAt'>) =>
    request<Account>('/accounts', 'POST', data),
  updateAccount: (id: string, data: Partial<Account>) =>
    request<Account>(`/accounts/${encodeURIComponent(id)}`, 'PATCH', data),
  createPosition: (data: Omit<Position, 'id' | 'createdAt' | 'lastValuationDate' | 'currentValue'>) =>
    request<Position>('/positions', 'POST', data),
  updatePosition: (id: string, data: Partial<Position>) =>
    request<Position>(`/positions/${encodeURIComponent(id)}`, 'PATCH', data),
  getPositionSnapshots: (id: string) =>
    request<PositionSnapshot[]>(`/positions/${encodeURIComponent(id)}/snapshots`),
  getMonthlyReviewData: (month: string) =>
    request<MonthlyReviewRow[]>(byMonth('/review', month)),
  saveReview: (month: string, valuations: Valuation[], close = false) =>
    request<{ snapshots: PositionSnapshot[]; portfolio: PortfolioSnapshot | null }>(byMonth('/review', month), 'PUT', { valuations, close }),
  getExchangeRates: () => request<ExchangeRate[]>('/exchange-rates'),
  setExchangeRate: (fromCurrency: CurrencyCode, rate: number, effectiveMonth: string) =>
    request<ExchangeRate>('/exchange-rates', 'PUT', { fromCurrency, rate, effectiveMonth }),
  importFxCsv: (rows: RateInput[]) => request<number>('/exchange-rates/import', 'POST', rows),
  getAuditLogs: (month?: string) => request<AuditLog[]>(month ? byMonth('/audit', month) : '/audit'),
  getDbStatus: () => request<DbStatus>('/database'),
  async exportBackup() {
    const backup = await request<unknown>('/backup', 'POST', {});
    return new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  },
  restoreBackup: (backup: unknown) => request<DbStatus>('/backup/restore', 'POST', backup),
};
