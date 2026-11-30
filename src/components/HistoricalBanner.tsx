import { AlertCircle } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { getMonthLabel } from '../utils/currency';

export default function HistoricalBanner() {
  const { isHistorical, selectedMonth, resetToCurrentMonth } = useAppContext();

  if (!isHistorical) {
    return null;
  }

  return (
    <div className="bg-amber-950/40 border border-amber-700/40 rounded-xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
        <div className="text-sm">
          <span className="font-bold text-amber-200">Historical Snapshot Mode</span>
          <span className="text-amber-400/60 mx-2 hidden sm:inline">•</span>
          <span className="text-amber-300 block sm:inline mt-0.5 sm:mt-0">
            Viewing {getMonthLabel(selectedMonth)}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={resetToCurrentMonth}
        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-900/30 hover:bg-amber-900/50 text-amber-200 border border-amber-700/50 transition-colors whitespace-nowrap cursor-pointer self-start sm:self-auto"
      >
        Return to Current Month
      </button>
    </div>
  );
}
