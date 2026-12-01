import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DashboardSummary, CurrencyCode } from '../types';
import { api } from '../api/client';
import { useAppContext } from '../context/AppContext';
import { formatCurrency, getMonthLabel } from '../utils/currency';
import {
  Wallet,
  TrendingUp,
  Landmark,
  FileText,
  Check,
  AlertCircle,
  Shield,
  History,
  Calendar,
} from 'lucide-react';

// ── Colour helpers ────────────────────────────────────────────────
const CURRENCY_CHIP: Record<CurrencyCode, { dot: string; label: string; card: string; text: string }> = {
  CAD: { dot: 'bg-slate-400',  label: 'text-slate-400',  card: 'bg-slate-800 border-slate-700',           text: 'text-slate-200' },
  USD: { dot: 'bg-blue-400',   label: 'text-blue-400',   card: 'bg-blue-950/40 border-blue-800/60',        text: 'text-blue-300' },
  EUR: { dot: 'bg-amber-400',  label: 'text-amber-400',  card: 'bg-amber-950/40 border-amber-800/60',      text: 'text-amber-300' },
  GBP: { dot: 'bg-purple-400', label: 'text-purple-400', card: 'bg-purple-950/40 border-purple-800/60',    text: 'text-purple-300' },
  CNY: { dot: 'bg-rose-400',   label: 'text-rose-400',   card: 'bg-rose-950/40 border-rose-800/60',        text: 'text-rose-300' },
  HKD: { dot: 'bg-cyan-400',   label: 'text-cyan-400',   card: 'bg-cyan-950/40 border-cyan-800/60',        text: 'text-cyan-300' },
};

const CURRENCY_PILL: Record<CurrencyCode, { base: string; dot: string; label: string }> = {
  CAD: { base: 'bg-slate-800 border-slate-700 text-slate-200',           dot: 'bg-slate-400',  label: 'text-slate-400' },
  USD: { base: 'bg-blue-950/50 border-blue-800/60 text-blue-300',        dot: 'bg-blue-400',   label: 'text-blue-400' },
  EUR: { base: 'bg-amber-950/50 border-amber-800/60 text-amber-300',     dot: 'bg-amber-400',  label: 'text-amber-400' },
  GBP: { base: 'bg-purple-950/50 border-purple-800/60 text-purple-300',  dot: 'bg-purple-400', label: 'text-purple-400' },
  CNY: { base: 'bg-rose-950/50 border-rose-800/60 text-rose-300',        dot: 'bg-rose-400',   label: 'text-rose-400' },
  HKD: { base: 'bg-cyan-950/50 border-cyan-800/60 text-cyan-300',        dot: 'bg-cyan-400',   label: 'text-cyan-400' },
};

const ORDERED_CURRENCIES: CurrencyCode[] = ['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'];

/** Renders a row of native-currency pool chips for a given pool map. */
function NativeChipRow({ pools, size = 'lg' }: { pools: Partial<Record<CurrencyCode, number>>; size?: 'lg' | 'sm' }) {
  const nonZero = ORDERED_CURRENCIES.filter(c => (pools[c] ?? 0) !== 0);
  if (nonZero.length === 0) {
    return <span className="text-sm font-mono text-slate-500">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-2.5">
      {nonZero.map(cur => {
        const c = CURRENCY_CHIP[cur];
        return (
          <div
            key={cur}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border ${c.card}`}
          >
            <span className={`w-2 h-2 rounded-full ${c.dot}`} />
            <span className={`text-xs font-semibold ${c.label}`}>{cur}</span>
            <span className={`${size === 'lg' ? 'text-xl' : 'text-base'} font-bold font-mono ${c.text}`}>
              {formatCurrency(pools[cur]!, cur)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Inline small pills used in the Net Worth card footer & asset table. */
function NativePillRow({ pools }: { pools: Partial<Record<CurrencyCode, number>> }) {
  const nonZero = ORDERED_CURRENCIES.filter(c => (pools[c] ?? 0) !== 0);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {nonZero.map(cur => {
        const p = CURRENCY_PILL[cur];
        return (
          <span key={cur} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono ${p.base}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${p.dot} shrink-0`} />
            <span className={`font-semibold ${p.label}`}>{cur}</span>
            <span>{formatCurrency(pools[cur]!, cur)}</span>
          </span>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const { selectedMonth, currencyMode, defaultCurrency, isHistorical } = useAppContext();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);

    api.getDashboardSummary(selectedMonth, defaultCurrency)
      .then((data) => {
        if (isCurrent) {
          setSummary(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to load dashboard summary:', err);
        if (isCurrent) {
          setLoading(false);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [selectedMonth, defaultCurrency]);

  if (loading && !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-6 h-48 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="h-4 bg-slate-800 rounded w-36" />
              <div className="w-8 h-8 bg-slate-800 rounded-lg" />
            </div>
            <div className="h-10 bg-slate-800 rounded w-56 my-2" />
            <div className="h-6 bg-slate-800 rounded w-64" />
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 h-48 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="h-4 bg-slate-800 rounded w-24" />
              <div className="w-7 h-7 bg-slate-800 rounded-lg" />
            </div>
            <div className="h-8 bg-slate-800 rounded w-36" />
            <div className="h-4 bg-slate-800 rounded w-full" />
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 h-48 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="h-4 bg-slate-800 rounded w-28" />
              <div className="w-7 h-7 bg-slate-800 rounded-lg" />
            </div>
            <div className="h-8 bg-slate-800 rounded w-36" />
            <div className="h-4 bg-slate-800 rounded w-full" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-6 h-80">
            <div className="h-5 bg-slate-800 rounded w-44 mb-6" />
            <div className="space-y-3">
              <div className="h-8 bg-slate-800/60 rounded" />
              <div className="h-8 bg-slate-800/60 rounded" />
              <div className="h-8 bg-slate-800/60 rounded" />
              <div className="h-8 bg-slate-800/60 rounded" />
            </div>
          </div>
          <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-xl p-6 h-80 flex flex-col justify-between">
            <div className="h-5 bg-slate-800 rounded w-36" />
            <div className="space-y-4">
              <div className="h-4 bg-slate-800 rounded w-full" />
              <div className="h-20 bg-slate-800/50 rounded-lg" />
            </div>
            <div className="h-10 bg-slate-800 rounded-lg w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto mb-3" />
        <p className="text-sm">Unable to load dashboard data for {getMonthLabel(selectedMonth)}.</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            api.getDashboardSummary(selectedMonth, defaultCurrency)
              .then(setSummary)
              .finally(() => setLoading(false));
          }}
          className="mt-4 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
        >
          Try Again
        </button>
      </div>
    );
  }

  const hasConvertedTotals = summary.missingFxCurrencies.length === 0;
  const isNative = currencyMode === 'native' || !hasConvertedTotals;
  const targetCur = summary.targetCurrency;

  const assetPositionsCount = summary.assetClassBreakdown
    .filter((r) => r.assetClass !== 'LIABILITY')
    .reduce((acc, r) => acc + r.positionCount, 0);

  const valuationPercentage = summary.positionsTotal > 0
    ? Math.round((summary.positionsUpdated / summary.positionsTotal) * 100)
    : 0;

  return (
    <div className={`space-y-6 transition-opacity duration-200 ${loading ? 'opacity-80' : 'opacity-100'}`}>
      {summary.positionsTotal === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm">
          <p className="text-slate-300">No positions for this month. Add an institution, account, and position to get started.</p>
          <button type="button" onClick={() => navigate('/positions')} className="font-medium text-emerald-400">Open Positions</button>
        </div>
      )}
      {currencyMode === 'default' && !hasConvertedTotals && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-sm text-amber-300">
          <p>Showing native balances. Add exchange rates for {summary.missingFxCurrencies.join(', ')} to see totals in {targetCur}.</p>
          <button type="button" onClick={() => navigate('/exchange-rates')} className="font-medium text-amber-200">Open Exchange Rates</button>
        </div>
      )}
      {/* ── Top 4-Col Grid ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* 1. Net Worth Hero Card (md:col-span-2) */}
        <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                    Net Worth
                  </span>
                  <h2 className="text-sm font-medium text-slate-200">
                    {getMonthLabel(selectedMonth)}
                  </h2>
                </div>
              </div>

              {isHistorical && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-950/60 text-amber-300 border border-amber-800/60">
                  <AlertCircle className="w-3 h-3" />
                  Historical
                </span>
              )}
            </div>

            {isNative ? (
              <div className="my-2">
                <p className="text-xs text-slate-400 mb-2">Net Worth by Currency:</p>
                <NativeChipRow pools={summary.nativePools} size="lg" />
              </div>
            ) : (
              <div className="my-2">
                <div className="text-3xl sm:text-4xl font-bold font-mono text-slate-100 tracking-tight">
                  {formatCurrency(summary.netWorthConverted, targetCur)}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Consolidated Net Worth ({targetCur})
                </p>
              </div>
            )}
          </div>

          {/* Always-visible native pool pill row at the bottom */}
          <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 font-medium mr-1">Native Pools:</span>
            <NativePillRow pools={summary.nativePools} />
          </div>
        </div>

        {/* 2. Total Assets Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between hover:border-slate-700 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Total Assets
              </span>
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>

            {isNative ? (
              <div className="mt-1 space-y-1">
                <NativeChipRow pools={summary.nativeAssetsPools} size="sm" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold font-mono text-emerald-400 tracking-tight">
                  {formatCurrency(summary.totalAssetsConverted, targetCur)}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  {assetPositionsCount} {assetPositionsCount === 1 ? 'position' : 'positions'}
                </div>
              </>
            )}
          </div>

          {/* Mini stacked bar for allocation */}
          {hasConvertedTotals && assetPositionsCount > 0 && <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
              <span className="text-[11px] uppercase font-medium text-slate-500">Allocation</span>
              <span className="text-[11px] text-slate-400 font-mono">100%</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden flex">
              {summary.assetClassBreakdown
                .filter((r) => r.assetClass !== 'LIABILITY' && r.weight > 0)
                .map((r) => (
                  <div
                    key={r.assetClass}
                    className="h-full transition-all duration-300"
                    style={{ width: `${r.weight}%`, backgroundColor: r.color }}
                    title={`${r.label}: ${r.weight}%`}
                  />
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2 text-[11px] text-slate-400">
              {summary.assetClassBreakdown
                .filter((r) => r.assetClass !== 'LIABILITY' && r.weight > 0)
                .slice(0, 4)
                .map((r) => (
                  <div key={r.assetClass} className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                    <span className="text-slate-400 truncate max-w-[70px]">{r.label.split(' ')[0]}</span>
                    <span className="font-mono text-slate-500">{r.weight}%</span>
                  </div>
                ))}
            </div>
          </div>}
        </div>

        {/* 3. Total Liabilities Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between hover:border-slate-700 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Total Liabilities
              </span>
              <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                <Landmark className="w-4 h-4" />
              </div>
            </div>

            {isNative ? (
              <div className="mt-1 space-y-1">
                <NativeChipRow pools={summary.nativeLiabilitiesPools} size="sm" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold font-mono text-rose-400 tracking-tight">
                  {formatCurrency(summary.totalLiabilitiesConverted, targetCur)}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Debt obligations &amp; mortgages
                </div>
              </>
            )}
          </div>

          {hasConvertedTotals && summary.positionsTotal > 0 && <div className="mt-4">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[11px] uppercase font-medium text-slate-500">Debt-to-Asset Ratio</span>
              <span className="font-mono font-semibold text-rose-400">{summary.debtToAssetRatio.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              <div
                className="bg-rose-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(Math.max(summary.debtToAssetRatio, 0), 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
              <span>Financial Leverage</span>
              <span className={summary.debtToAssetRatio > 50 ? 'text-amber-400 font-medium' : 'text-slate-400'}>
                {summary.debtToAssetRatio > 50 ? 'High (>50%)' : 'Moderate (<50%)'}
              </span>
            </div>
          </div>}
        </div>
      </div>

      {/* ── Bottom 3-Col Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* 4. Asset Class Allocation Table (lg:col-span-2) */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm flex flex-col justify-between">
          <div>
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-100">Asset Class Allocation</h3>
                <p className="text-xs text-slate-400 mt-0.5">Distribution across asset categories and obligations</p>
              </div>
              <div className="text-xs font-mono text-slate-500">
                {summary.assetClassBreakdown.length} Categories
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/40 text-[11px] uppercase font-semibold text-slate-400 tracking-wider">
                    <th className="py-3 px-4">Class</th>
                    <th className="py-3 px-4">Positions</th>
                    <th className="py-3 px-4">Native Values</th>
                    <th className="py-3 px-4 text-right">
                      {isNative ? 'By Currency' : `${targetCur} Equivalent`}
                    </th>
                    <th className="py-3 px-4 text-right">Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-sm">
                  {summary.assetClassBreakdown.map((row) => {
                    const isLiability = row.assetClass === 'LIABILITY';
                    return (
                      <tr
                        key={row.assetClass}
                        className={`transition-colors ${
                          isLiability
                            ? 'bg-rose-950/20 hover:bg-rose-950/30 text-rose-200'
                            : 'hover:bg-slate-800/40 text-slate-300'
                        }`}
                      >
                        {/* Class (with colored dot) */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: row.color }}
                            />
                            <span className={`font-medium ${isLiability ? 'text-rose-200' : 'text-slate-100'}`}>
                              {row.label}
                            </span>
                          </div>
                        </td>

                        {/* Positions description */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-400">
                          {row.positionCount} {row.positionCount === 1 ? 'position' : 'positions'}
                        </td>

                        {/* Native Values (always shown as text) */}
                        <td
                          className="py-3.5 px-4 text-xs font-mono text-slate-400 max-w-[220px] truncate"
                          title={row.nativeValues}
                        >
                          {row.nativeValues || '—'}
                        </td>

                        {/* Converted or native chips */}
                        <td className={`py-3.5 px-4 text-right whitespace-nowrap ${
                          isLiability ? 'text-rose-400' : 'text-slate-100'
                        }`}>
                          {isNative ? (
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {Object.entries(row.nativeTotals)
                                .filter(([, v]) => v !== 0)
                                .map(([cur, v]) => {
                                  const p = CURRENCY_PILL[cur as CurrencyCode];
                                  return (
                                    <span
                                      key={cur}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-mono ${p.base}`}
                                    >
                                      <span className={`w-1 h-1 rounded-full ${p.dot}`} />
                                      {cur} {formatCurrency(v as number, cur as CurrencyCode)}
                                    </span>
                                  );
                                })}
                            </div>
                          ) : (
                            <span className="font-mono text-sm font-semibold">
                              {formatCurrency(row.convertedValue, targetCur)}
                            </span>
                          )}
                        </td>

                        {/* Weight % */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono text-sm text-slate-400">
                          {hasConvertedTotals && row.weight > 0 ? `${row.weight.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-4 border-t border-slate-800 bg-slate-950/30 flex items-center justify-between text-xs text-slate-500">
            <span>Portfolio breakdown based on current month snapshot</span>
            <span className="font-mono">Weights relative to gross assets</span>
          </div>
        </div>

        {/* 5. Month Snapshot Status Card (lg:col-span-1) */}
        <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">Month Snapshot</h3>
                  <span className="text-xs text-slate-400">{getMonthLabel(selectedMonth)}</span>
                </div>
              </div>

              {summary.portfolioSnapshotExists ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-950/60 text-emerald-400 border border-emerald-800/60">
                  <Check className="w-3 h-3" />
                  Closed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-950/60 text-amber-400 border border-amber-800/60">
                  <AlertCircle className="w-3 h-3" />
                  Open
                </span>
              )}
            </div>

            <div className="my-5 space-y-4">
              {/* Positions updated / positionsTotal */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-400">Valuations Updated</span>
                  <span className="font-mono text-slate-200">
                    <span className="font-bold text-emerald-400">{summary.positionsUpdated}</span>
                    <span className="text-slate-500"> / {summary.positionsTotal}</span>
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                    style={{ width: `${valuationPercentage}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                  <span>
                    {summary.positionsUpdated === summary.positionsTotal
                      ? 'All positions up to date'
                      : `${summary.positionsTotal - summary.positionsUpdated} pending update`}
                  </span>
                  <span className="font-mono">{valuationPercentage}%</span>
                </div>
              </div>

              {/* Portfolio Snapshot Status */}
              <div className="p-3.5 rounded-lg bg-slate-800/50 border border-slate-700/60">
                <div className="flex items-start gap-2.5">
                  <div className={`p-1.5 rounded-md mt-0.5 shrink-0 ${
                    summary.portfolioSnapshotExists
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  }`}>
                    {summary.portfolioSnapshotExists ? (
                      <Shield className="w-4 h-4" />
                    ) : (
                      <History className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      {summary.portfolioSnapshotExists
                        ? 'Portfolio Snapshot Committed'
                        : 'Snapshot Pending Close'}
                    </span>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      {summary.portfolioSnapshotExists
                        ? 'This monthly snapshot has been finalized and recorded in the local audit ledger.'
                        : 'Valuations are still open for updates and reconciliation before committing.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/review')}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
            >
              <FileText className="w-4 h-4" />
              <span>Open Monthly Review</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
