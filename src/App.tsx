import { Routes, Route, NavLink } from 'react-router-dom';
import { LayoutDashboard, Building2, ClipboardCheck, ArrowUpDown, Database, Shield } from 'lucide-react';
import MonthSelector from './components/MonthSelector';
import CurrencyToggle from './components/CurrencyToggle';
import HistoricalBanner from './components/HistoricalBanner';
import Dashboard from './pages/Dashboard';
import Accounts from './pages/Accounts';
import MonthlyReview from './pages/MonthlyReview';
import ExchangeRates from './pages/ExchangeRates';
import BackupAudit from './pages/BackupAudit';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/accounts', label: 'Accounts', icon: Building2 },
  { to: '/review', label: 'Monthly Review', icon: ClipboardCheck },
  { to: '/exchange-rates', label: 'Exchange Rates', icon: ArrowUpDown },
  { to: '/backup', label: 'Backup & Audit', icon: Database },
];

export default function App() {

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 py-3">
          {/* Top row: Logo + controls */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 font-bold text-sm">
                ◈
              </div>
              <div>
                <h1 className="font-bold text-base tracking-tight leading-tight">Personal Wealth Manager</h1>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    Local SQLite
                  </span>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden sm:inline">Local server</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <MonthSelector />
              <CurrencyToggle />
            </div>
          </div>

          {/* Nav tabs */}
          <nav className="flex gap-1 mt-3 overflow-x-auto pb-0.5 -mb-px">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                    isActive
                      ? 'border-emerald-400 text-emerald-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{label.split(' ')[0]}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {/* ── Historical Banner ── */}
      <div className="max-w-7xl mx-auto px-4 mt-3">
        <HistoricalBanner />
      </div>

      {/* ── Page Content ── */}
      <main className="max-w-7xl mx-auto px-4 py-4">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/positions" element={<Accounts />} />
          <Route path="/review" element={<MonthlyReview />} />
          <Route path="/exchange-rates" element={<ExchangeRates />} />
          <Route path="/backup" element={<BackupAudit />} />
        </Routes>
      </main>

      {/* ── Footer ── */}
      <footer className="max-w-7xl mx-auto px-4 py-6 mt-8 border-t border-slate-800/50">
        <div className="flex items-center justify-between text-[11px] text-slate-600">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3 h-3" />
            <span>Data stored locally • No cloud • No external APIs</span>
          </div>
          <span>Personal Wealth Manager v1.0 — Phase 1</span>
        </div>
      </footer>
    </div>
  );
}
