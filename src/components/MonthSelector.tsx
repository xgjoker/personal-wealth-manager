import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { getMonthLabel } from '../utils/currency';

export default function MonthSelector() {
  const {
    selectedMonth,
    availableMonths,
    currentMonth,
    navigateMonth,
    setSelectedMonth,
  } = useAppContext();

  const isHistorical = selectedMonth !== currentMonth;
  const currentIndex = availableMonths.indexOf(selectedMonth);
  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex >= 0 && currentIndex < availableMonths.length - 1;

  // Fallback to ensure selectedMonth is present in options even before async fetch resolves
  const months = availableMonths.length > 0
    ? availableMonths
    : (selectedMonth ? [selectedMonth] : []);
  const options = months.includes(selectedMonth)
    ? months
    : [...months, selectedMonth];

  return (
    <div
      className={`inline-flex items-center bg-slate-900 border rounded-lg transition-all duration-150 divide-x ${
        isHistorical
          ? 'border-amber-500/60 ring-1 ring-amber-500/30 divide-amber-500/20'
          : 'border-slate-700 divide-slate-800'
      }`}
    >
      <button
        type="button"
        onClick={() => navigateMonth(-1)}
        disabled={!canGoPrev}
        aria-label="Previous month"
        title="Previous month"
        className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-l-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 focus:outline-none"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="relative flex items-center">
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          aria-label="Select month"
          className="bg-transparent text-xs sm:text-sm font-medium text-slate-200 py-1 px-2.5 cursor-pointer focus:outline-none"
        >
          {options.map((month) => {
            const isCurrent = month === currentMonth;
            return (
              <option
                key={month}
                value={month}
                className="bg-slate-900 text-slate-200"
              >
                {getMonthLabel(month)}{isCurrent ? ' (Current)' : ''}
              </option>
            );
          })}
        </select>
      </div>

      <button
        type="button"
        onClick={() => navigateMonth(1)}
        disabled={!canGoNext}
        aria-label="Next month"
        title="Next month"
        className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-r-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 focus:outline-none"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
