import { useState, useEffect, useMemo, useCallback, useRef, type ChangeEvent } from 'react';
import type { MonthlyReviewRow, CurrencyCode, PositionSnapshot } from '../types';
import { api } from '../api/client';
import { useAppContext } from '../context/AppContext';
import {
  formatCurrency,
  getMonthLabel,
  getPreviousMonth,
} from '../utils/currency';
import {
  Check,
  AlertCircle,
  RefreshCw,
  Search,
  History,
  TrendingUp,
  X,
  FileText,
  Building2,
  DollarSign,
  BarChart3,
  Edit2,
  Wallet,
} from 'lucide-react';

interface RowState {
  value: number;
  notes: string;
  dirty: boolean;
  rawInput: string;
}

const CURRENCIES: CurrencyCode[] = ['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'];

function formatPeriodDelta(value: number, currency: CurrencyCode) {
  return (value > 0 ? '+' : '') + formatCurrency(value, currency);
}

function amountColor(value: number) {
  if (value < 0) return 'text-rose-400';
  if (value > 0) return 'text-emerald-400';
  return 'text-slate-300';
}

export default function MonthlyReview() {
  const { selectedMonth, isHistorical, currencyMode, defaultCurrency } = useAppContext();

  const [reviewRows, setReviewRows] = useState<MonthlyReviewRow[]>([]);
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({});
  const [fxRates, setFxRates] = useState<Partial<Record<CurrencyCode, number | null>>>({});
  const requestVersion = useRef(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'updated' | 'liabilities' | 'assets' | 'negative'>('all');
  const isNative = currencyMode === 'native';

  const fetchData = useCallback(async () => {
    const version = ++requestVersion.current;
    setIsLoading(true);
    try {
      const data = await api.getMonthlyReviewData(selectedMonth);
      if (version !== requestVersion.current) return;
      setReviewRows(data);

      const initialStates: Record<string, RowState> = {};
      data.forEach((row: MonthlyReviewRow) => {
        const initialVal =
          row.currentSnapshot?.nativeValue ??
          row.priorSnapshot?.nativeValue ??
          0;
        initialStates[row.position.id] = {
          value: initialVal,
          notes: row.currentSnapshot?.notes ?? '',
          dirty: false,
          rawInput: String(initialVal),
        };
      });
      setRowStates(initialStates);
    } catch (err) {
      if (version !== requestVersion.current) return;
      console.error('Failed to load monthly review data:', err);
      setToastMessage('Failed to load review data. Please try again.');
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    setReviewRows([]);
    setRowStates({});
    void fetchData();
    return () => { requestVersion.current++; };
  }, [fetchData]);

  useEffect(() => {
    let active = true;
    setFxRates({});
    api.getFxRatesForMonth(selectedMonth, defaultCurrency)
      .then(rates => { if (active) setFxRates(rates); })
      .catch(() => { if (active) setToastMessage('Could not load exchange rates.'); });
    return () => { active = false; };
  }, [selectedMonth, defaultCurrency]);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const handleValueChange = (posId: string, rawStr: string) => {
    const num = parseFloat(rawStr);
    setRowStates((prev: Record<string, RowState>) => ({
      ...prev,
      [posId]: {
        ...(prev[posId] ?? { notes: '', dirty: false }),
        rawInput: rawStr,
        value: isNaN(num) ? 0 : num,
        dirty: true,
      },
    }));
  };

  const handleNotesChange = (posId: string, notes: string) => {
    setRowStates((prev: Record<string, RowState>) => ({
      ...prev,
      [posId]: {
        ...(prev[posId] ?? { value: 0, rawInput: '0', dirty: false }),
        notes,
        dirty: true,
      },
    }));
  };

  const handleCopyPrior = (posId: string, priorVal: number) => {
    handleValueChange(posId, String(priorVal));
  };

  const handleCopyAllPriorToPending = () => {
    setRowStates((prev: Record<string, RowState>) => {
      const next: Record<string, RowState> = { ...prev };
      reviewRows.forEach((row: MonthlyReviewRow) => {
        if (!row.currentSnapshot && row.priorSnapshot) {
          const priorVal = row.priorSnapshot.nativeValue;
          next[row.position.id] = {
            ...(next[row.position.id] ?? { notes: '' }),
            value: priorVal,
            rawInput: String(priorVal),
            dirty: true,
          };
        }
      });
      return next;
    });
    setToastMessage('Pre-filled all pending positions with prior valuations.');
  };

  const handleResetDirty = () => {
    const resetStates: Record<string, RowState> = {};
    reviewRows.forEach((row: MonthlyReviewRow) => {
      const initialVal =
        row.currentSnapshot?.nativeValue ??
        row.priorSnapshot?.nativeValue ??
        0;
      resetStates[row.position.id] = {
        value: initialVal,
        notes: row.currentSnapshot?.notes ?? '',
        dirty: false,
        rawInput: String(initialVal),
      };
    });
    setRowStates(resetStates);
    setToastMessage('Discarded unsaved modifications.');
  };

  const saveValuations = async (positionIds: string[], close = false) => {
    const valuations = positionIds.map(positionId => ({
      positionId, nativeValue: rowStates[positionId].value, notes: rowStates[positionId].notes,
    }));
    if (positionIds.some(id => rowStates[id].rawInput.trim() === '')) {
      setToastMessage('Enter a valuation before saving.');
      return;
    }
    const version = requestVersion.current;
    setIsSaving(true);
    try {
      const { snapshots } = await api.saveReview(selectedMonth, valuations, close);
      if (version !== requestVersion.current) return;
      const updated = new Map<string, PositionSnapshot>(snapshots.map(snapshot => [snapshot.positionId, snapshot]));
      setReviewRows(rows => rows.map(row => {
        const snapshot = updated.get(row.position.id);
        return snapshot ? { ...row, currentSnapshot: snapshot } : row;
      }));
      setRowStates(states => {
        const next = { ...states };
        for (const snapshot of snapshots) {
          next[snapshot.positionId] = {
            value: snapshot.nativeValue, notes: snapshot.notes, dirty: false, rawInput: String(snapshot.nativeValue),
          };
        }
        return next;
      });
      setToastMessage(close
        ? `Closed ${getMonthLabel(selectedMonth)}.`
        : `Saved ${snapshots.length} valuation${snapshots.length === 1 ? '' : 's'}.`);
    } catch (error) {
      setToastMessage(error instanceof Error ? error.message : 'Could not save the monthly review.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAll = () => saveValuations(Object.keys(rowStates).filter(id => rowStates[id].dirty));
  const handleSaveSingle = (id: string) => saveValuations([id]);

  const dirtyCount = useMemo(() => {
    return (Object.values(rowStates) as RowState[]).filter((s) => s.dirty).length;
  }, [rowStates]);

  const updatedCount = useMemo(() => {
    return reviewRows.filter((r: MonthlyReviewRow) => r.currentSnapshot !== null).length;
  }, [reviewRows]);

  const activeCount = reviewRows.filter(row => row.currentSnapshot || row.priorSnapshot
    || row.position.createdAt.slice(0, 7) <= selectedMonth).length;
  const pendingCount = activeCount - updatedCount;

  const valuedRows = useMemo(() => reviewRows.map(row => {
    const value = rowStates[row.position.id]?.value ?? 0;
    return { row, value, delta: value - (row.priorSnapshot?.nativeValue ?? 0) };
  }), [reviewRows, rowStates]);

  const negativeCount = valuedRows.filter(({ delta }) => delta < 0).length;

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return valuedRows.filter(({ row, delta }) => {
      const matchesSearch =
        !q ||
        row.position.name.toLowerCase().includes(q) ||
        row.accountName.toLowerCase().includes(q) ||
        row.accountOwner.toLowerCase().includes(q) ||
        row.accountNumber.toLowerCase().includes(q) ||
        row.institutionName.toLowerCase().includes(q) ||
        row.position.assetClass.toLowerCase().includes(q) ||
        row.position.currency.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      const hasSnap = row.currentSnapshot !== null;
      if (filterMode === 'pending') {
        return !hasSnap && (row.priorSnapshot !== null || row.position.createdAt.slice(0, 7) <= selectedMonth);
      }
      if (filterMode === 'updated') return hasSnap;
      if (filterMode === 'liabilities') return row.position.isLiability;
      if (filterMode === 'assets') return !row.position.isLiability;
      if (filterMode === 'negative') return delta < 0;
      return true;
    });
  }, [valuedRows, searchQuery, filterMode, selectedMonth]);

  const portfolioSummary = useMemo(() => {
    const pools = new Map<CurrencyCode, { assets: number; liabilities: number; delta: number }>();
    for (const { row, value, delta } of valuedRows) {
      const currency = row.position.currency;
      const pool = pools.get(currency) ?? { assets: 0, liabilities: 0, delta: 0 };
      if (row.position.isLiability) {
        pool.liabilities += value;
      } else {
        pool.assets += value;
      }
      pool.delta += delta;
      pools.set(currency, pool);
    }
    const currencies = CURRENCIES.flatMap(currency => {
      const pool = pools.get(currency);
      return pool ? [{ currency, ...pool, netWorth: pool.assets + pool.liabilities }] : [];
    });
    const missingRates = currencies.filter(pool => fxRates[pool.currency] == null
      && (pool.assets !== 0 || pool.liabilities !== 0 || pool.delta !== 0)).map(pool => pool.currency);
    const converted = currencies.reduce((total, pool) => {
      const fx = fxRates[pool.currency] ?? 0;
      return { netWorth: total.netWorth + pool.netWorth * fx, delta: total.delta + pool.delta * fx };
    }, { netWorth: 0, delta: 0 });
    return { currencies, converted, missingRates };
  }, [valuedRows, fxRates]);

  const groupByCurrency = isNative || filterMode === 'negative' || filterMode === 'liabilities';
  const tableRows = groupByCurrency
    ? CURRENCIES.flatMap(currency => {
        const positions = filteredRows.filter(({ row }) => row.position.currency === currency);
        return positions.length > 0 ? [{ currency, positions }, ...positions] : [];
      })
    : filteredRows;

  const getCurrencyBadgeClasses = (currency: CurrencyCode) => {
    switch (currency) {
      case 'CAD':
        return 'bg-slate-800 text-slate-300 border-slate-700';
      case 'USD':
        return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'EUR':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'GBP':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'CNY':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      case 'HKD':
        return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* ── 1. Header Banner ── */}
      <div
        className={`rounded-xl border p-5 transition-colors shadow-lg ${
          isHistorical
            ? 'bg-amber-950/20 border-amber-500/30'
            : 'bg-emerald-950/20 border-emerald-500/30'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold tracking-tight text-slate-100">
                Valuation &amp; Monthly Close — {getMonthLabel(selectedMonth)}
              </h2>
              {isHistorical ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <History className="w-3.5 h-3.5" />
                  Historical Edit
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <Check className="w-3.5 h-3.5" />
                  Active Period
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              {isHistorical
                ? 'You are editing valuations for a past accounting period. Updates will retroactively modify historical balances and trigger audit trail logs.'
                : 'Enter and save valuations for each position, then close the month to record the portfolio snapshot.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            {dirtyCount > 0 && (
              <button
                type="button"
                onClick={handleResetDirty}
                disabled={isSaving}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition-colors cursor-pointer"
              >
                Discard Edits ({dirtyCount})
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving || isLoading || dirtyCount === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 disabled:opacity-60 text-white font-medium text-sm transition-colors shadow-lg shadow-emerald-950/40 cursor-pointer disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Saving Snapshots...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>
                    Save All Snapshots{dirtyCount > 0 ? ` (${dirtyCount})` : ''}
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => saveValuations([], true)}
              disabled={isSaving || isLoading || dirtyCount > 0 || pendingCount > 0 || activeCount === 0}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              Close Month
            </button>
          </div>
        </div>
      </div>

      {/* ── Summary KPI Cards ── */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Total Positions</span>
            <Building2 className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-xl font-bold font-mono text-slate-100">
            {reviewRows.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {reviewRows.filter((r: MonthlyReviewRow) => !r.position.isLiability).length} Assets •{' '}
            {reviewRows.filter((r: MonthlyReviewRow) => r.position.isLiability).length} Liabilities
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Reconciliation Status</span>
            <BarChart3 className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-xl font-bold font-mono text-slate-100 flex items-center gap-2">
            <span>{updatedCount} / {activeCount}</span>
            <span className="text-xs font-normal text-emerald-400">
              ({activeCount > 0 ? Math.round((updatedCount / activeCount) * 100) : 0}%)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {activeCount === 0 ? 'No active positions this month'
              : pendingCount === 0 ? 'All active positions reconciled' : `${pendingCount} pending updates`}
          </div>
        </div>


      </div>

      <section aria-label="Portfolio summary" className="grid gap-3 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-100">Estimated Net Worth</h2>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          {!isNative && portfolioSummary.missingRates.length === 0 && (
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className={`font-mono text-2xl font-bold ${portfolioSummary.converted.netWorth < 0 ? 'text-rose-400' : 'text-slate-100'}`}>
                {formatCurrency(portfolioSummary.converted.netWorth, defaultCurrency)}
              </span>
              <span className="text-xs text-slate-400">{defaultCurrency} consolidated</span>
            </div>
          )}
          {portfolioSummary.currencies.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-800/60 text-slate-400">
                  <tr>
                    <th scope="col" className="px-2 py-2 text-left font-medium sm:px-3">Currency</th>
                    <th scope="col" className="px-2 py-2 font-medium sm:px-3">Assets</th>
                    <th scope="col" className="px-2 py-2 font-medium sm:px-3">Liabilities</th>
                    <th scope="col" className="px-2 py-2 font-medium sm:px-3">Net Worth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {portfolioSummary.currencies.map(({ currency, assets, liabilities, netWorth }) => (
                    <tr key={currency} className="font-mono tabular-nums">
                      <th scope="row" className="px-2 py-2 text-left sm:px-3">
                        <span className={`rounded-md border px-1.5 py-0.5 ${getCurrencyBadgeClasses(currency)}`}>{currency}</span>
                      </th>
                      <td className="whitespace-nowrap px-2 py-2 text-slate-300 sm:px-3">{formatCurrency(assets, currency)}</td>
                      <td className={`whitespace-nowrap px-2 py-2 sm:px-3 ${liabilities < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                        {formatCurrency(liabilities, currency)}
                      </td>
                      <td className={`whitespace-nowrap px-2 py-2 font-semibold sm:px-3 ${netWorth < 0 ? 'text-rose-400' : 'text-slate-100'}`}>
                        {formatCurrency(netWorth, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-100">Period Net Delta</h2>
            <TrendingUp className="h-4 w-4 text-slate-500" />
          </div>
          {!isNative && portfolioSummary.missingRates.length === 0 && (
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className={`font-mono text-2xl font-bold ${amountColor(portfolioSummary.converted.delta)}`}>
                {formatPeriodDelta(portfolioSummary.converted.delta, defaultCurrency)}
              </span>
              <span className="text-xs text-slate-400">{defaultCurrency} consolidated</span>
            </div>
          )}
          <p className="mt-1 text-xs text-slate-400">vs. {getMonthLabel(getPreviousMonth(selectedMonth))}</p>
          {portfolioSummary.currencies.length > 0 && (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {portfolioSummary.currencies.map(({ currency, delta }) => (
                <li key={currency} className={`flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 rounded-lg border px-3 py-2 ${getCurrencyBadgeClasses(currency)}`}>
                  <span className="text-xs font-semibold">{currency}</span>
                  <span className={`font-mono text-sm font-semibold tabular-nums ${amountColor(delta)}`}>
                    {formatPeriodDelta(delta, currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {!isNative && portfolioSummary.missingRates.length > 0 && (
        <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-4 py-2 text-sm text-amber-300">
          Consolidated values are unavailable for {portfolioSummary.missingRates.join(', ')} in {defaultCurrency}. Add the missing exchange rates to see the totals.
        </p>
      )}

      {/* ── Toolbar: Search, Filters & Quick Actions ── */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
              placeholder="Search positions, accounts, institutions..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center bg-slate-800 border border-slate-700 rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'all'
                  ? 'bg-slate-700 text-slate-100 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({reviewRows.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('pending')}
              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'pending'
                  ? 'bg-amber-500/20 text-amber-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('updated')}
              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'updated'
                  ? 'bg-emerald-500/20 text-emerald-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Updated ({updatedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('assets')}
              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'assets'
                  ? 'bg-slate-700 text-slate-100 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Assets
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('liabilities')}
              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'liabilities'
                  ? 'bg-rose-500/20 text-rose-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Liabilities
            </button>
            <button
              type="button"
              aria-pressed={filterMode === 'negative'}
              onClick={() => setFilterMode('negative')}
              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'negative'
                  ? 'bg-rose-500/20 text-rose-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Negative Delta ({negativeCount})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={handleCopyAllPriorToPending}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition-colors cursor-pointer"
              title="Copy prior valuation to all positions that have not been updated yet"
            >
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>Copy Prior to Pending</span>
            </button>
          )}

          <button
            type="button"
            onClick={fetchData}
            disabled={isLoading}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title="Refresh review data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── 2. Spreadsheet-style Table ── */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-900/95 border-b border-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Position &amp; Account</th>
                <th className="py-3 px-3 text-center">Currency</th>
                <th className="py-3 px-3 text-right">Prior Valuation</th>
                <th className="py-3 px-3 text-right">New Valuation Input</th>
                <th className="py-3 px-3 text-right">Period Delta</th>
                <th className="py-3 px-3 text-right">{isNative ? 'Native Value' : `${defaultCurrency} Equiv.`}</th>
                <th className="py-3 px-3">Audit Note</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3 px-4">
                      <div className="h-4 bg-slate-800 rounded w-36 mb-1.5"></div>
                      <div className="h-3 bg-slate-800/60 rounded w-24"></div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="h-5 bg-slate-800 rounded-full w-12 mx-auto"></div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="h-4 bg-slate-800 rounded w-20 ml-auto"></div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="h-8 bg-slate-800 rounded w-32 ml-auto"></div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="h-4 bg-slate-800 rounded w-16 ml-auto"></div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="h-4 bg-slate-800 rounded w-20 ml-auto"></div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-8 bg-slate-800 rounded w-full"></div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="h-5 bg-slate-800 rounded-full w-16 mx-auto"></div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="h-6 bg-slate-800 rounded w-6 mx-auto"></div>
                    </td>
                  </tr>
                ))
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 text-sm">
                    <Wallet className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
                    {searchQuery.trim() || filterMode !== 'all'
                      ? 'No positions match the current filters.'
                      : 'No positions available for monthly review.'}
                  </td>
                </tr>
              ) : (
                tableRows.map(item => {
                  if ('positions' in item) {
                    const { currency, positions } = item;
                    const subtotal = positions.reduce((total, { delta }) => total + delta, 0);
                    return (
                      <tr key={currency} className="bg-slate-800/70">
                        <th colSpan={4} className="px-4 py-2 text-left text-xs font-medium text-slate-300">
                          <span className={`mr-2 rounded-md border px-2 py-0.5 font-mono ${getCurrencyBadgeClasses(currency)}`}>{currency}</span>{' '}
                          {positions.length} {positions.length === 1 ? 'position' : 'positions'}
                        </th>
                        <td className={`whitespace-nowrap px-3 py-2 text-right font-mono text-xs font-semibold ${amountColor(subtotal)}`}>
                          {formatPeriodDelta(subtotal, currency)}
                        </td>
                        <td colSpan={4} className="px-3 py-2 text-xs text-slate-400">Period delta subtotal</td>
                      </tr>
                    );
                  }

                  const { row, value: currentVal, delta } = item;
                  const pos = row.position;
                  const isLiability = pos.isLiability;
                  const state = rowStates[pos.id] ?? {
                    value: 0,
                    notes: '',
                    dirty: false,
                    rawInput: '0',
                  };
                  const isDirty = state.dirty;
                  const hasCurrentSnapshot = row.currentSnapshot !== null;
                  const hasPriorSnapshot = row.priorSnapshot !== null;
                  const priorVal = row.priorSnapshot?.nativeValue ?? 0;
                  const deltaColor = amountColor(delta);

                  const deltaPct =
                    hasPriorSnapshot && priorVal !== 0
                      ? (delta / Math.abs(priorVal)) * 100
                      : 0;

                  const fxRate = fxRates[pos.currency];
                  const convertedEquiv = fxRate == null && currentVal !== 0 ? null : currentVal * (fxRate ?? 0);

                  const rowBg = isLiability
                    ? 'bg-rose-950/20 hover:bg-rose-950/30 border-b border-rose-900/30'
                    : 'bg-slate-900/40 hover:bg-slate-800/40 border-b border-slate-800/60';

                  return (
                    <tr key={pos.id} className={`${rowBg} transition-colors group`}>
                      {/* Column 1: Position & Account */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-100 text-sm">
                            {pos.name}
                          </span>
                          {isLiability && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/20">
                              Liability
                            </span>
                          )}
                          {isDirty && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                              title="Unsaved changes"
                            />
                          )}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center flex-wrap gap-1.5 mt-0.5">
                          <span>{row.institutionName}</span>
                          <span className="text-slate-600">•</span>
                          <span>{row.accountName}</span>
                          {row.accountNumber && (
                            <span className="text-slate-500 font-mono text-[11px]">
                              #{row.accountNumber}
                            </span>
                          )}
                          {row.accountOwner && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700/80 text-[10px] font-medium">
                              {row.accountOwner}
                            </span>
                          )}
                          <span className="text-slate-600">•</span>
                          <span className="text-slate-500 text-[11px] font-mono">
                            {pos.assetClass}
                          </span>
                        </div>
                      </td>

                      {/* Column 2: Currency */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-mono font-medium border ${getCurrencyBadgeClasses(
                            pos.currency
                          )}`}
                        >
                          {pos.currency}
                        </span>
                      </td>

                      {/* Column 3: Prior Valuation */}
                      <td className="py-3 px-3 text-right">
                        {hasPriorSnapshot ? (
                          <div>
                            <div className="font-mono text-sm text-slate-300">
                              {formatCurrency(priorVal, pos.currency)}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {getMonthLabel(row.priorSnapshot!.snapshotMonth)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs font-mono text-slate-500">
                            —
                          </span>
                        )}
                      </td>

                      {/* Column 4: New Valuation Input */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <input
                            type="number"
                            step="any"
                            disabled={isSaving}
                            aria-label={`New valuation for ${pos.name} (${pos.currency})`}
                            value={state.rawInput}
                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                              handleValueChange(pos.id, e.target.value)
                            }
                            placeholder="0.00"
                            className={`w-32 sm:w-36 px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-100 font-mono text-sm text-right border transition-colors focus:outline-none focus:ring-1 ${
                              isDirty
                                ? 'border-amber-500/60 focus:border-amber-400 focus:ring-amber-400/30'
                                : 'border-slate-700 focus:border-emerald-500 focus:ring-emerald-500/30'
                            }`}
                          />
                          {hasPriorSnapshot && priorVal !== currentVal && (
                            <button
                              type="button"
                              onClick={() => handleCopyPrior(pos.id, priorVal)}
                              title="Copy prior valuation"
                              className="text-slate-500 hover:text-slate-300 p-1 rounded hover:bg-slate-800 transition-colors opacity-0 group-hover:opacity-100"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Column 5: Period Delta */}
                      <td className="py-3 px-3 text-right">
                        <div>
                          <div className={`font-mono text-sm font-semibold ${deltaColor}`}>
                            {formatPeriodDelta(delta, pos.currency)}
                          </div>
                          {hasPriorSnapshot && priorVal !== 0 && (
                            <div className={`font-mono text-[10px] ${deltaColor} opacity-85`}>
                              {deltaPct > 0 ? '+' : ''}
                              {deltaPct.toFixed(1)}%
                            </div>
                          )}
                          {!hasPriorSnapshot && <span className="text-[10px] text-slate-500">New position</span>}
                        </div>
                      </td>

                      {/* Column 6: Converted Equivalent */}
                      <td className="py-3 px-3 text-right">
                        <div>
                          <div className="font-mono text-sm font-medium text-slate-200">
                            {isNative ? formatCurrency(currentVal, pos.currency)
                              : convertedEquiv === null ? 'Rate missing' : formatCurrency(convertedEquiv, defaultCurrency)}
                          </div>
                          {!isNative && pos.currency !== defaultCurrency && fxRate != null && (
                            <div className="font-mono text-[10px] text-slate-500">
                              @ {fxRate.toFixed(4)}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Column 7: Audit Note */}
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          disabled={isSaving}
                          value={state.notes}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            handleNotesChange(pos.id, e.target.value)
                          }
                          placeholder="Optional audit notes..."
                          className={`w-full min-w-[140px] px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs border transition-colors placeholder-slate-500 focus:outline-none focus:ring-1 ${
                            isDirty
                              ? 'border-amber-500/60 focus:border-amber-400 focus:ring-amber-400/30'
                              : 'border-slate-700 focus:border-emerald-500 focus:ring-emerald-500/30'
                          }`}
                        />
                      </td>

                      {/* Column 8: Status Badge */}
                      <td className="py-3 px-3 text-center">
                        {isDirty ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-400 border border-amber-500/25 whitespace-nowrap">
                            <Edit2 className="w-3 h-3" />
                            Modified
                          </span>
                        ) : hasCurrentSnapshot ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 whitespace-nowrap">
                            <Check className="w-3 h-3" />
                            Updated
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-800 text-slate-400 border border-slate-700 whitespace-nowrap">
                            <AlertCircle className="w-3 h-3" />
                            Pending
                          </span>
                        )}
                      </td>

                      {/* Column 9: Save Single Action */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleSaveSingle(pos.id)}
                          disabled={isSaving || !isDirty}
                          title={
                            isDirty
                              ? 'Save snapshot for this position'
                              : 'No unsaved changes'
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800 disabled:opacity-20 disabled:hover:text-slate-400 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Toast Notification ── */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-slate-900 border border-emerald-500/40 text-slate-100 px-4 py-3 rounded-xl shadow-2xl shadow-black/80">
          <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </div>
          <div className="text-xs sm:text-sm font-medium">{toastMessage}</div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-md transition-colors ml-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
