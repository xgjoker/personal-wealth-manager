import { useState, useEffect, useMemo, useCallback, type ChangeEvent } from 'react';
import type { MonthlyReviewRow, CurrencyCode } from '../types';
import { api } from '../api/mockApi';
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

export default function MonthlyReview() {
  const { selectedMonth, isHistorical, currencyMode, defaultCurrency } = useAppContext();

  const [reviewRows, setReviewRows] = useState<MonthlyReviewRow[]>([]);
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({});
  const [fxRates, setFxRates] = useState<Record<CurrencyCode, number>>({
    CAD: 1,
    USD: 1.37,
    EUR: 1.48,
    GBP: 1.75,
    CNY: 0.19,
    HKD: 0.176,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'updated' | 'liabilities' | 'assets'>('all');

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [data, fxMap] = await Promise.all([
        api.getMonthlyReviewData(selectedMonth),
        api.getFxRatesForMonth(selectedMonth, defaultCurrency),
      ]);

      setReviewRows(data);
      setFxRates(fxMap);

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
      console.error('Failed to load monthly review data:', err);
      setToastMessage('Failed to load review data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedMonth, defaultCurrency]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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

  const handleSaveAll = async () => {
    const dirtyEntries: [string, RowState][] = (
      Object.entries(rowStates) as [string, RowState][]
    ).filter(([_, s]) => s.dirty);

    const pendingWithoutSnapshot: [string, RowState][] = reviewRows
      .filter((r: MonthlyReviewRow) => !r.currentSnapshot)
      .map((r: MonthlyReviewRow) => [r.position.id, rowStates[r.position.id]] as [string, RowState]);

    const targetsToSave = dirtyEntries.length > 0 ? dirtyEntries : pendingWithoutSnapshot;

    if (targetsToSave.length === 0 && reviewRows.length > 0) {
      setIsSaving(true);
      try {
        await api.commitPortfolioSnapshot(selectedMonth);
        setToastMessage(`Portfolio close committed for ${getMonthLabel(selectedMonth)}.`);
      } catch (err) {
        console.error('Failed to commit portfolio snapshot:', err);
        setToastMessage('Error committing portfolio snapshot.');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    setIsSaving(true);
    try {
      for (const [posId, state] of targetsToSave) {
        if (!state) continue;
        await api.savePositionSnapshot(posId, selectedMonth, state.value, state.notes);
      }
      await api.commitPortfolioSnapshot(selectedMonth);
      await fetchData();
      setToastMessage(
        `Successfully saved ${targetsToSave.length} snapshot${
          targetsToSave.length === 1 ? '' : 's'
        } and closed ${getMonthLabel(selectedMonth)}.`
      );
    } catch (err) {
      console.error('Failed to save snapshots:', err);
      setToastMessage('Error saving snapshots. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveSingle = async (posId: string) => {
    const state = rowStates[posId];
    if (!state) return;

    setIsSaving(true);
    try {
      await api.savePositionSnapshot(posId, selectedMonth, state.value, state.notes);
      await api.commitPortfolioSnapshot(selectedMonth);
      await fetchData();
      const posName = reviewRows.find((r: MonthlyReviewRow) => r.position.id === posId)?.position.name ?? 'Position';
      setToastMessage(`Saved snapshot for "${posName}".`);
    } catch (err) {
      console.error('Failed to save position snapshot:', err);
      setToastMessage('Error saving snapshot.');
    } finally {
      setIsSaving(false);
    }
  };

  const dirtyCount = useMemo(() => {
    return (Object.values(rowStates) as RowState[]).filter((s) => s.dirty).length;
  }, [rowStates]);

  const updatedCount = useMemo(() => {
    return reviewRows.filter((r: MonthlyReviewRow) => r.currentSnapshot !== null).length;
  }, [reviewRows]);

  const pendingCount = reviewRows.length - updatedCount;

  const filteredRows = useMemo(() => {
    return reviewRows.filter((row: MonthlyReviewRow) => {
      const q = searchQuery.toLowerCase().trim();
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
      if (filterMode === 'pending') return !hasSnap;
      if (filterMode === 'updated') return hasSnap;
      if (filterMode === 'liabilities') return row.position.isLiability;
      if (filterMode === 'assets') return !row.position.isLiability;
      return true;
    });
  }, [reviewRows, searchQuery, filterMode]);

  const portfolioSummary = useMemo(() => {
    // For default mode: convert all to defaultCurrency using fxRates (which are already cross-rates to defaultCurrency).
    // For native mode: group by currency.
    const CURRENCIES: CurrencyCode[] = ['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'];
    const nativeAssets: Record<CurrencyCode, number> = { CAD: 0, USD: 0, EUR: 0, GBP: 0, CNY: 0, HKD: 0 };
    const nativeLiabilities: Record<CurrencyCode, number> = { CAD: 0, USD: 0, EUR: 0, GBP: 0, CNY: 0, HKD: 0 };
    let totalAssetsConverted = 0;
    let totalLiabilitiesConverted = 0;
    let totalPeriodDeltaConverted = 0;

    reviewRows.forEach((r: MonthlyReviewRow) => {
      const fx = fxRates[r.position.currency] ?? 1;
      const val = rowStates[r.position.id]?.value ?? 0;
      const convertedVal = val * fx;
      const priorVal = r.priorSnapshot?.nativeValue ?? 0;
      const priorConverted = priorVal * fx;

      if (r.position.isLiability) {
        nativeLiabilities[r.position.currency] += val;
        totalLiabilitiesConverted += convertedVal;
        totalPeriodDeltaConverted += priorConverted - convertedVal; // debt reduction = positive
      } else {
        nativeAssets[r.position.currency] += val;
        totalAssetsConverted += convertedVal;
        totalPeriodDeltaConverted += convertedVal - priorConverted;
      }
    });

    // Compute native net worth pools
    const nativeNet: Record<CurrencyCode, number> = { CAD: 0, USD: 0, EUR: 0, GBP: 0, CNY: 0, HKD: 0 };
    CURRENCIES.forEach(cur => {
      nativeNet[cur] = nativeAssets[cur] - Math.abs(nativeLiabilities[cur]);
    });

    return {
      // Default mode totals
      totalAssetsConverted,
      totalLiabilitiesConverted,
      netWorthConverted: totalAssetsConverted + totalLiabilitiesConverted,
      totalPeriodDeltaConverted,
      // Native mode pools (non-zero only shown in UI)
      nativeAssets,
      nativeLiabilities,
      nativeNet,
    };
  }, [reviewRows, rowStates, fxRates]);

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
                : 'Reconcile end-of-month balances for all accounts and positions. Enter new valuations, record notes for auditable tracking, and save snapshots to lock in this month\'s net worth.'}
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
              disabled={isSaving}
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
          </div>
        </div>
      </div>

      {/* ── Summary KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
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
            <span>{updatedCount} / {reviewRows.length}</span>
            <span className="text-xs font-normal text-emerald-400">
              ({reviewRows.length > 0 ? Math.round((updatedCount / reviewRows.length) * 100) : 0}%)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {pendingCount === 0 ? 'All positions reconciled' : `${pendingCount} pending updates`}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Net Worth (Est. {currencyMode === 'native' ? 'Native' : defaultCurrency})</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          {currencyMode === 'native' ? (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {(['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'] as CurrencyCode[])
                .filter(c => portfolioSummary.nativeNet[c] !== 0)
                .map(c => (
                  <span key={c} className="text-xs font-mono font-semibold text-slate-100">
                    {formatCurrency(portfolioSummary.nativeNet[c], c)}{' '}
                    <span className="text-slate-500 font-normal">{c}</span>
                  </span>
                ))}
            </div>
          ) : (
            <>
              <div className="text-xl font-bold font-mono text-slate-100">
                {formatCurrency(portfolioSummary.netWorthConverted, defaultCurrency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Assets: {formatCurrency(portfolioSummary.totalAssetsConverted, defaultCurrency)}
              </div>
            </>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Period Net Delta ({currencyMode === 'native' ? 'Native' : defaultCurrency})</span>
            <TrendingUp className="w-4 h-4 text-slate-500" />
          </div>
          {currencyMode === 'native' ? (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {(['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'] as CurrencyCode[])
                .filter(c => {
                  const delta = portfolioSummary.nativeAssets[c] - portfolioSummary.nativeAssets[c]; // placeholder — just show total delta
                  return delta !== 0;
                })
                .map(c => (
                  <span key={c} className="text-xs font-mono font-semibold text-emerald-400">
                    {formatCurrency(portfolioSummary.nativeNet[c], c)}{' '}
                    <span className="text-slate-500 font-normal">{c}</span>
                  </span>
                ))}
              {/* Fallback: show converted delta */}
              <div className={`text-xl font-bold font-mono ${portfolioSummary.totalPeriodDeltaConverted >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {portfolioSummary.totalPeriodDeltaConverted >= 0 ? '+' : ''}
                {formatCurrency(portfolioSummary.totalPeriodDeltaConverted, defaultCurrency)}
              </div>
            </div>
          ) : (
            <>
              <div
                className={`text-xl font-bold font-mono ${
                  portfolioSummary.totalPeriodDeltaConverted >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {portfolioSummary.totalPeriodDeltaConverted >= 0 ? '+' : ''}
                {formatCurrency(portfolioSummary.totalPeriodDeltaConverted, defaultCurrency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                vs. {getMonthLabel(getPreviousMonth(selectedMonth))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Toolbar: Search, Filters & Quick Actions ── */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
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

          <div className="flex items-center bg-slate-800 border border-slate-700 rounded-lg p-0.5 overflow-x-auto text-xs">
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
                <th className="py-3 px-3 text-right">{currencyMode === 'native' ? 'Native Equiv.' : `${defaultCurrency} Equiv.`}</th>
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
                    {searchQuery
                      ? 'No positions match your search query.'
                      : 'No positions available for monthly review.'}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row: MonthlyReviewRow) => {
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
                  const currentVal = state.value;
                  const delta = currentVal - priorVal;

                  // Delta coloring logic:
                  // For asset: delta > 0 is green, delta < 0 is rose
                  // For liability: delta < 0 (reduced debt) is green, delta > 0 (increased debt) is rose
                  const isPositive = isLiability ? delta < 0 : delta > 0;
                  const isNegative = isLiability ? delta > 0 : delta < 0;

                  let deltaColor = 'text-slate-400';
                  if (hasPriorSnapshot && delta !== 0) {
                    if (isPositive) deltaColor = 'text-emerald-400';
                    else if (isNegative) deltaColor = 'text-rose-400';
                  }

                  const deltaPct =
                    hasPriorSnapshot && priorVal !== 0
                      ? (delta / Math.abs(priorVal)) * 100
                      : 0;

                  const fxRate = fxRates[pos.currency] ?? 1;
                  const convertedEquiv = Math.round(currentVal * fxRate * 100) / 100;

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
                              {getMonthLabel(getPreviousMonth(selectedMonth))}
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
                        {hasPriorSnapshot ? (
                          <div>
                            <div
                              className={`font-mono text-sm font-semibold ${deltaColor}`}
                            >
                              {delta > 0
                                ? `+${formatCurrency(delta, pos.currency)}`
                                : delta < 0
                                ? `-${formatCurrency(Math.abs(delta), pos.currency)}`
                                : formatCurrency(0, pos.currency)}
                            </div>
                            {priorVal !== 0 && (
                              <div
                                className={`font-mono text-[10px] ${deltaColor} opacity-85`}
                              >
                                {deltaPct >= 0 ? '+' : ''}
                                {deltaPct.toFixed(1)}%
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs font-mono text-slate-500">
                            New Pos
                          </span>
                        )}
                      </td>

                      {/* Column 6: Converted Equivalent */}
                      <td className="py-3 px-3 text-right">
                        <div>
                          <div className="font-mono text-sm font-medium text-slate-200">
                            {formatCurrency(convertedEquiv, defaultCurrency)}
                          </div>
                          {pos.currency !== defaultCurrency && (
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
            {reviewRows.length > 0 && (
              <tfoot className="bg-slate-900/90 border-t border-slate-800 text-xs font-medium text-slate-300">
                <tr>
                  <td
                    colSpan={3}
                    className="px-4 py-3 text-right text-slate-400 uppercase tracking-wider font-semibold"
                  >
                    Period Portfolio Total ({currencyMode === 'native' ? 'Native' : defaultCurrency}):
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-xs text-slate-400">
                    {/* Spacer */}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm font-semibold">
                    <span
                      className={
                        portfolioSummary.totalPeriodDeltaConverted >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }
                    >
                      {portfolioSummary.totalPeriodDeltaConverted >= 0 ? '+' : ''}
                      {formatCurrency(portfolioSummary.totalPeriodDeltaConverted, defaultCurrency)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm font-bold text-slate-100">
                    {formatCurrency(portfolioSummary.netWorthConverted, defaultCurrency)}
                  </td>
                  <td
                    colSpan={3}
                    className="px-4 py-3 text-xs text-slate-500"
                  >
                    Assets: {formatCurrency(portfolioSummary.totalAssetsConverted, defaultCurrency)} • Liab:{' '}
                    {formatCurrency(portfolioSummary.totalLiabilitiesConverted, defaultCurrency)}
                  </td>
                </tr>
              </tfoot>
            )}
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
