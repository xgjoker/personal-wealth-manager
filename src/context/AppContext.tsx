import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { CurrencyCode, CurrencyMode } from '../types';
import { api } from '../api/mockApi';

interface AppState {
  selectedMonth: string;
  currentMonth: string;
  availableMonths: string[];
  currencyMode: CurrencyMode;
  defaultCurrency: CurrencyCode;
  isHistorical: boolean;
  setSelectedMonth: (month: string) => void;
  setCurrencyMode: (mode: CurrencyMode) => void;
  setDefaultCurrency: (currency: CurrencyCode) => void;
  navigateMonth: (direction: -1 | 1) => void;
  resetToCurrentMonth: () => void;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentMonth, setCurrentMonth] = useState('2026-11');
  const [selectedMonth, setSelectedMonth] = useState('2026-11');
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [currencyMode, setCurrencyMode] = useState<CurrencyMode>('default');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('CAD');

  useEffect(() => {
    api.getCurrentMonth().then(setCurrentMonth);
    api.getAvailableMonths().then(setAvailableMonths);
  }, []);

  const isHistorical = selectedMonth !== currentMonth;

  const navigateMonth = useCallback((direction: -1 | 1) => {
    const idx = availableMonths.indexOf(selectedMonth);
    const newIdx = idx + direction;
    if (newIdx >= 0 && newIdx < availableMonths.length) {
      setSelectedMonth(availableMonths[newIdx]);
    }
  }, [availableMonths, selectedMonth]);

  const resetToCurrentMonth = useCallback(() => {
    setSelectedMonth(currentMonth);
  }, [currentMonth]);

  return (
    <AppContext.Provider value={{
      selectedMonth,
      currentMonth,
      availableMonths,
      currencyMode,
      defaultCurrency,
      isHistorical,
      setSelectedMonth,
      setCurrencyMode,
      setDefaultCurrency,
      navigateMonth,
      resetToCurrentMonth,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be within AppProvider');
  return ctx;
}
