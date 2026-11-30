import { useAppContext } from '../context/AppContext';
import type { CurrencyCode } from '../types';

const SUPPORTED_CURRENCIES: CurrencyCode[] = ['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'];

export default function CurrencyToggle() {
  const { currencyMode, defaultCurrency, setCurrencyMode, setDefaultCurrency } = useAppContext();

  return (
    <div className="flex items-center bg-slate-800 border border-slate-700 rounded-lg p-1 gap-1">
      <div
        className={`flex items-center rounded-md transition-colors ${
          currencyMode === 'default'
            ? 'bg-emerald-600 text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => setCurrencyMode('default')}
          className="pl-2.5 pr-1 py-1 text-xs font-medium cursor-pointer"
          title="Convert all amounts into your selected default currency"
        >
          Default:
        </button>
        <select
          value={defaultCurrency}
          onChange={(e) => {
            setDefaultCurrency(e.target.value as CurrencyCode);
            setCurrencyMode('default');
          }}
          aria-label="Default Currency"
          className={`bg-transparent pr-1.5 py-1 text-xs font-mono font-semibold focus:outline-none cursor-pointer ${
            currencyMode === 'default' ? 'text-white' : 'text-slate-300'
          }`}
        >
          {SUPPORTED_CURRENCIES.map((cur) => (
            <option key={cur} value={cur} className="bg-slate-900 text-slate-100">
              {cur}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={() => setCurrencyMode('native')}
        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
          currencyMode === 'native'
            ? 'bg-emerald-600 text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
        title="Group amounts by original currencies without conversion"
      >
        Native
      </button>
    </div>
  );
}
