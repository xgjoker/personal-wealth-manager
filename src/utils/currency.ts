import type { CurrencyCode } from '../types';

const SYMBOLS: Record<CurrencyCode, string> = {
  CAD: '$',
  USD: '$',
  EUR: '€',
  GBP: '£',
  CNY: '¥',
  HKD: 'HK$',
};

export function formatCurrency(value: number, currency: CurrencyCode = 'CAD'): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = value < 0 ? '-' : '';
  return `${sign}${SYMBOLS[currency]}${formatted}`;
}

export function formatCurrencyCompact(value: number, currency: CurrencyCode = 'CAD'): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${SYMBOLS[currency]}${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${SYMBOLS[currency]}${(abs / 1_000).toFixed(1)}K`;
  }
  return formatCurrency(value, currency);
}

export function formatPercent(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

export function formatDelta(newVal: number, oldVal: number, currency: CurrencyCode = 'CAD'): {
  delta: number;
  deltaFormatted: string;
  percentFormatted: string;
  isPositive: boolean;
} {
  const delta = newVal - oldVal;
  const pct = oldVal !== 0 ? (delta / Math.abs(oldVal)) * 100 : 0;
  return {
    delta,
    deltaFormatted: `${delta >= 0 ? '+' : ''}${formatCurrency(delta, currency)}`,
    percentFormatted: `(${formatPercent(pct)})`,
    isPositive: delta >= 0,
  };
}

export function currencyLabel(code: CurrencyCode): string {
  return `${SYMBOLS[code]} ${code}`;
}

export function getMonthLabel(month: string): string {
  const [y, m] = month.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[parseInt(m, 10) - 1]} ${y}`;
}

export function getCurrentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getPreviousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const prev = new Date(y, m - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export function getNextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const next = new Date(y, m, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function generateMonthRange(startMonth: string, endMonth: string): string[] {
  const months: string[] = [];
  let current = startMonth;
  while (current <= endMonth) {
    months.push(current);
    current = getNextMonth(current);
  }
  return months;
}
