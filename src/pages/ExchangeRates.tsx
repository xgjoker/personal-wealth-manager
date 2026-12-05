import { useState, useEffect, useMemo, type ChangeEvent, type FormEvent } from 'react';
import type { ExchangeRate, CurrencyCode } from '../types';
import { api } from '../api/client';
import { useAppContext } from '../context/AppContext';
import { getMonthLabel, getCurrentMonth } from '../utils/currency';
import {
  ArrowUpDown,
  Plus,
  Check,
  AlertCircle,
  RefreshCw,
  X,
  FileText,
} from 'lucide-react';

export default function ExchangeRates() {
  const { selectedMonth, refreshCalendar } = useAppContext();

  // Exchange rates list state
  const [rates, setRates] = useState<ExchangeRate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterCurrency, setFilterCurrency] = useState<'ALL' | CurrencyCode>('ALL');

  // Manual entry form state
  const [fromCurrency, setFromCurrency] = useState<CurrencyCode>('USD');
  const [rate, setRate] = useState<string>('');
  const [effectiveMonth, setEffectiveMonth] = useState<string>(selectedMonth || getCurrentMonth());
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);

  // Synchronize effectiveMonth when selectedMonth in context updates
  useEffect(() => {
    if (selectedMonth) {
      setEffectiveMonth(selectedMonth);
    }
  }, [selectedMonth]);

  const loadRates = async () => {
    try {
      setIsLoading(true);
      const data = await api.getExchangeRates();
      setRates(data);
    } catch (err) {
      console.error('Failed to load exchange rates:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRates();
  }, []);

  // Handle Manual Form Submission
  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setManualSuccess(null);
    setManualError(null);

    const parsedRate = parseFloat(rate);
    if (isNaN(parsedRate) || parsedRate <= 0) {
      setManualError('Please enter a valid positive exchange rate.');
      return;
    }

    if (!effectiveMonth || !/^\d{4}-\d{2}$/.test(effectiveMonth)) {
      setManualError('Please specify an effective month in YYYY-MM format.');
      return;
    }

    try {
      setIsSubmittingManual(true);
      await api.setExchangeRate(fromCurrency, parsedRate, effectiveMonth);
      setManualSuccess(`Saved ${fromCurrency}/CAD (${parsedRate.toFixed(4)}) for ${effectiveMonth}.`);
      await loadRates();
      await refreshCalendar();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Failed to save exchange rate.');
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const handleCsvUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setManualSuccess(null);
    setManualError(null);
    setIsSubmittingManual(true);
    try {
      const [header, ...lines] = (await file.text()).trim().split(/\r?\n/);
      const clean = (value: string) => value.trim().replace(/^"([^"]*)"$/, '$1');
      if (header.split(',').map(clean).join(',') !== 'fromCurrency,rate,effectiveMonth') {
        throw new Error('Use CSV columns fromCurrency,rate,effectiveMonth.');
      }
      const rows = lines.filter(line => line.trim()).map((line, index) => {
        const cells = line.split(',').map(clean);
        if (cells.length !== 3 || !cells[1]) throw new Error(`Invalid CSV row ${index + 2}.`);
        const [currency, value, month] = cells;
        return { fromCurrency: currency as CurrencyCode, rate: Number(value), effectiveMonth: month };
      });
      const count = await api.importFxCsv(rows);
      setManualSuccess(`Imported ${count} exchange rates.`);
      await loadRates();
      await refreshCalendar();
    } catch (error) {
      setManualError(error instanceof Error ? error.message : 'Could not import exchange rates.');
    } finally {
      setIsSubmittingManual(false);
    }
  };

  // Stored rates sorted descending by month
  const sortedRates = useMemo(() => {
    let list = [...rates].sort((a, b) => {
      const monthComparison = b.effectiveMonth.localeCompare(a.effectiveMonth);
      if (monthComparison !== 0) return monthComparison;
      return a.fromCurrency.localeCompare(b.fromCurrency);
    });

    if (filterCurrency !== 'ALL') {
      list = list.filter((r) => r.fromCurrency === filterCurrency);
    }

    return list;
  }, [rates, filterCurrency]);

  // Currency color mapping helper
  const getPairStyle = (currency: CurrencyCode) => {
    switch (currency) {
      case 'USD':
        return {
          badge: 'bg-blue-950/60 text-blue-400 border-blue-800/60',
          dot: 'bg-blue-400',
        };
      case 'EUR':
        return {
          badge: 'bg-amber-950/60 text-amber-400 border-amber-800/60',
          dot: 'bg-amber-400',
        };
      case 'GBP':
        return {
          badge: 'bg-indigo-950/60 text-indigo-400 border-indigo-800/60',
          dot: 'bg-indigo-400',
        };
      case 'CNY':
        return {
          badge: 'bg-rose-950/60 text-rose-400 border-rose-800/60',
          dot: 'bg-rose-400',
        };
      case 'HKD':
        return {
          badge: 'bg-cyan-950/60 text-cyan-400 border-cyan-800/60',
          dot: 'bg-cyan-400',
        };
      default:
        return {
          badge: 'bg-slate-800 text-slate-300 border-slate-700',
          dot: 'bg-slate-400',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/10 rounded-xl text-emerald-400 border border-emerald-500/20">
            <ArrowUpDown className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100 tracking-tight">Exchange Rates</h1>
            <p className="text-xs text-slate-400">
              Manage currency conversion rates into Canadian Dollars (CAD)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadRates}
          disabled={isLoading}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition-colors disabled:opacity-50 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Rates</span>
        </button>
      </div>

      {/* ── 2-Column Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* ── Column 1: Manual Entry Form Card ── */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-slate-100">Add Exchange Rate</h2>
              </div>
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                Manual Entry
              </span>
            </div>

            {manualSuccess && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded-lg flex items-center justify-between text-xs text-emerald-300">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{manualSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setManualSuccess(null)}
                  className="text-emerald-400 hover:text-emerald-200 p-0.5 cursor-pointer"
                  aria-label="Dismiss message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {manualError && (
              <div className="p-3 bg-rose-950/40 border border-rose-800/60 rounded-lg flex items-center justify-between text-xs text-rose-300">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{manualError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setManualError(null)}
                  className="text-rose-400 hover:text-rose-200 p-0.5 cursor-pointer"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div>
                <label htmlFor="fromCurrency" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Currency
                </label>
                <select
                  id="fromCurrency"
                  value={fromCurrency}
                  onChange={(e) => setFromCurrency(e.target.value as CurrencyCode)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500 transition-colors"
                >
                  <option value="USD">USD - US Dollar</option>
                  <option value="EUR">EUR - Euro</option>
                  <option value="GBP">GBP - British Pound</option>
                  <option value="CNY">CNY - Chinese Yuan</option>
                  <option value="HKD">HKD - Hong Kong Dollar</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Target destination currency is fixed to CAD
                </p>
              </div>

              <div>
                <label htmlFor="rateInput" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Exchange Rate
                </label>
                <div className="flex items-center bg-slate-800 border border-slate-700 rounded-lg focus-within:border-emerald-500 transition-colors overflow-hidden">
                  <input
                    id="rateInput"
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    required
                    className="w-full bg-transparent px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none"
                  />
                  <span className="px-3 py-2 bg-slate-900/70 border-l border-slate-700 text-xs font-mono text-slate-400 select-none shrink-0">
                    CAD
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 font-mono">
                  1 {fromCurrency} = {rate || '0.0000'} CAD
                </p>
              </div>

              <div>
                <label htmlFor="effectiveMonthInput" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Effective Month
                </label>
                <input
                  id="effectiveMonthInput"
                  type="month"
                  value={effectiveMonth}
                  onChange={(e) => setEffectiveMonth(e.target.value)}
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500 transition-colors"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Valuation period: {effectiveMonth ? getMonthLabel(effectiveMonth) : 'N/A'}
                </p>
              </div>

              <button
                type="submit"
                disabled={isSubmittingManual}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-emerald-950 cursor-pointer"
              >
                {isSubmittingManual ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Rate...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save Exchange Rate</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Explanation Text Below Form */}
          <div className="pt-4 border-t border-slate-800/80">
            <label className="mb-4 block text-xs text-slate-300">
              <span className="block font-semibold">Import exchange rates from CSV</span>
              <span className="mb-2 block font-mono text-slate-400">fromCurrency,rate,effectiveMonth</span>
              <input type="file" accept=".csv,text/csv" disabled={isSubmittingManual} onChange={handleCsvUpload} className="max-w-full text-xs" />
            </label>
            <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3.5">
              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-slate-300">How Rates Convert CAD</p>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    Valuations are stored in their original currency. Conversions use the latest rate on or before the selected month.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Column 2: Rates History Table Card ── */}
        <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-100">Stored Rates</h2>
            </div>
            <span className="text-[11px] font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full border border-slate-700">
              {rates.length} {rates.length === 1 ? 'rate' : 'rates'}
            </span>
          </div>

          {/* Currency Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {(['ALL', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setFilterCurrency(code)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filterCurrency === code
                    ? 'bg-slate-700 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {code === 'ALL' ? 'All' : `${code}/CAD`}
              </button>
            ))}
          </div>

          {/* Rates Table */}
          <div className="max-h-80 overflow-y-auto border border-slate-800 rounded-lg bg-slate-950/60">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-400 border-b border-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Pair</th>
                  <th className="py-2.5 px-3 font-medium text-right">Rate</th>
                  <th className="py-2.5 px-3 font-medium">Month</th>
                  <th className="py-2.5 px-3 font-medium text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {isLoading && rates.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                      <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-slate-400" />
                      Loading rates...
                    </td>
                  </tr>
                ) : sortedRates.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                      No exchange rates recorded.
                    </td>
                  </tr>
                ) : (
                  sortedRates.map((r) => {
                    const style = getPairStyle(r.fromCurrency);
                    return (
                      <tr key={r.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold border ${style.badge}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                            {r.fromCurrency}/CAD
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-100">
                          {r.rate.toFixed(4)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 font-mono text-[11px]">
                          <span>{r.effectiveMonth}</span>
                          <span className="hidden xl:inline text-slate-500 ml-1">
                            ({getMonthLabel(r.effectiveMonth)})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span
                            className={`inline-block px-1.5 py-0.5 text-[10px] font-mono rounded uppercase tracking-wider ${
                              r.source === 'CSV'
                                ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-800/40'
                                : 'bg-slate-800 text-slate-400 border border-slate-700/60'
                            }`}
                          >
                            {r.source}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="pt-2 text-[11px] text-slate-500 text-right">
            Sorted by month descending
          </div>
        </div>
      </div>
    </div>
  );
}
