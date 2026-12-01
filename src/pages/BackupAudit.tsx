import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import type { DbStatus, AuditLog, AuditAction } from '../types';
import { api } from '../api/client';
import { useAppContext } from '../context/AppContext';
import { getMonthLabel } from '../utils/currency';
import Modal from '../components/Modal';
import {
  Database,
  Download,
  Upload,
  Shield,
  History,
  Building2,
  Wallet,
  TrendingUp,
  FileText,
  Calendar,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ArrowUpDown,
  BarChart3,
  HardDrive,
  Check,
  X,
} from 'lucide-react';

interface RestorePreview {
  fileName: string;
  fileSize: number;
  isValid: boolean;
  errorMessage?: string;
  counts?: {
    institutions: number;
    accounts: number;
    positions: number;
    snapshots: number;
    auditLogs: number;
  };
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function formatAuditTimestamp(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString('en-CA', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return isoString;
  }
}

function formatActionName(action: string): string {
  return action.replace(/_/g, ' ');
}

function getActionBadgeConfig(action: AuditAction | string): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (action) {
    case 'SNAPSHOT_CREATED':
    case 'POSITION_CREATED':
      return {
        bg: 'bg-emerald-500/10',
        text: 'text-emerald-400',
        border: 'border-emerald-500/20',
        dot: 'bg-emerald-400',
      };
    case 'INSTITUTION_CREATED':
    case 'ACCOUNT_CREATED':
      return {
        bg: 'bg-cyan-500/10',
        text: 'text-cyan-400',
        border: 'border-cyan-500/20',
        dot: 'bg-cyan-400',
      };
    case 'FX_RATE_SET':
    case 'FX_CSV_IMPORTED':
      return {
        bg: 'bg-blue-500/10',
        text: 'text-blue-400',
        border: 'border-blue-500/20',
        dot: 'bg-blue-400',
      };
    case 'PORTFOLIO_SNAPSHOT_CREATED':
      return {
        bg: 'bg-purple-500/10',
        text: 'text-purple-400',
        border: 'border-purple-500/20',
        dot: 'bg-purple-400',
      };
    case 'DB_BACKED_UP':
    case 'DB_RESTORED':
      return {
        bg: 'bg-amber-500/10',
        text: 'text-amber-400',
        border: 'border-amber-500/20',
        dot: 'bg-amber-400',
      };
    case 'POSITION_UPDATED':
    case 'INSTITUTION_UPDATED':
    case 'ACCOUNT_UPDATED':
    case 'SNAPSHOT_UPDATED':
      return {
        bg: 'bg-amber-500/10',
        text: 'text-amber-400',
        border: 'border-amber-500/20',
        dot: 'bg-amber-400',
      };
    case 'POSITION_DELETED':
    case 'INSTITUTION_DELETED':
    case 'ACCOUNT_DELETED':
      return {
        bg: 'bg-rose-500/10',
        text: 'text-rose-400',
        border: 'border-rose-500/20',
        dot: 'bg-rose-400',
      };
    default:
      return {
        bg: 'bg-slate-800',
        text: 'text-slate-300',
        border: 'border-slate-700',
        dot: 'bg-slate-400',
      };
  }
}

function getEntityIcon(type: string) {
  switch (type.toLowerCase()) {
    case 'position':
      return <TrendingUp className="w-3.5 h-3.5 text-slate-400" />;
    case 'account':
      return <Wallet className="w-3.5 h-3.5 text-slate-400" />;
    case 'institution':
      return <Building2 className="w-3.5 h-3.5 text-slate-400" />;
    case 'exchangerate':
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    case 'portfolio':
      return <BarChart3 className="w-3.5 h-3.5 text-slate-400" />;
    case 'system':
      return <Database className="w-3.5 h-3.5 text-slate-400" />;
    default:
      return <FileText className="w-3.5 h-3.5 text-slate-400" />;
  }
}

export default function BackupAudit() {
  const { availableMonths, refreshCalendar } = useAppContext();

  const [dbStatus, setDbStatus] = useState<DbStatus | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>('ALL');

  // Restore Modal & File State
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState<boolean>(false);
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null);
  const [restorePayload, setRestorePayload] = useState<unknown>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // User notification banner
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Load Database Status and Audit Logs
  const loadData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }

      const [statusData, logsData] = await Promise.all([
        api.getDbStatus(),
        api.getAuditLogs(),
      ]);

      setDbStatus(statusData);
      setAuditLogs(logsData);
    } catch (err) {
      console.error('Failed to load backup and audit data:', err);
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to fetch database information.',
      });
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Month Options for the Filter
  const monthOptions = useMemo(() => {
    const monthsSet = new Set<string>();
    if (availableMonths && availableMonths.length > 0) {
      availableMonths.forEach((m) => monthsSet.add(m));
    }
    auditLogs.forEach((log) => {
      if (log.month) {
        monthsSet.add(log.month);
      }
    });
    return Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, auditLogs]);

  // Filtered Audit Logs
  const filteredLogs = useMemo(() => {
    if (selectedMonthFilter === 'ALL') {
      return auditLogs;
    }
    return auditLogs.filter((log) => log.month === selectedMonthFilter);
  }, [auditLogs, selectedMonthFilter]);

  // Export JSON Backup
  const handleDownloadBackup = async () => {
    try {
      setIsExporting(true);
      const blob = await api.exportBackup();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `personal-wealth-manager-backup-${timestamp}.json`;

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      setToast({
        type: 'success',
        message: `Database backup downloaded successfully as "${filename}".`,
      });

      // Reload to reflect new DB_BACKED_UP audit log and refreshed counts
      await loadData(true);
    } catch (err) {
      console.error('Export failed:', err);
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export backup.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Handle File Select for Restore
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        if (typeof parsed !== 'object' || parsed === null) {
          throw new Error('File does not contain a valid JSON object.');
        }
        const tables = ['institutions', 'accounts', 'positions', 'positionSnapshots', 'exchangeRates', 'portfolioSnapshots', 'auditLogs'];
        if (tables.some(table => !Array.isArray(parsed[table]))) {
          throw new Error('The backup is missing one or more required tables.');
        }

        const counts = {
          institutions: Array.isArray(parsed.institutions) ? parsed.institutions.length : 0,
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts.length : 0,
          positions: Array.isArray(parsed.positions) ? parsed.positions.length : 0,
          snapshots: Array.isArray(parsed.positionSnapshots) ? parsed.positionSnapshots.length : 0,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.length : 0,
        };

        setRestorePreview({
          fileName: file.name,
          fileSize: file.size,
          isValid: true,
          counts,
        });
        setRestorePayload(parsed);
        setIsRestoreModalOpen(true);
      } catch (err) {
        setRestorePreview({
          fileName: file.name,
          fileSize: file.size,
          isValid: false,
          errorMessage: err instanceof Error ? err.message : 'Invalid JSON file format.',
        });
        setIsRestoreModalOpen(true);
      }
    };

    reader.onerror = () => {
      setRestorePreview({
        fileName: file.name,
        fileSize: file.size,
        isValid: false,
        errorMessage: 'Failed to read the selected file.',
      });
      setIsRestoreModalOpen(true);
    };

    reader.readAsText(file);
  };

  // Confirm Restore
  const handleConfirmRestore = async () => {
    if (!restorePreview?.isValid || !restorePayload) return;
    setIsRestoring(true);
    try {
      await api.restoreBackup(restorePayload);

      setIsRestoreModalOpen(false);
      setRestorePayload(null);
      setToast({
        type: 'success',
        message: `Database restored from "${restorePreview.fileName}".`,
      });

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      await loadData(true);
      await refreshCalendar();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to restore database.',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleCloseModal = () => {
    setIsRestoreModalOpen(false);
    setRestorePayload(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  if (loading && !dbStatus) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 bg-slate-900 border border-slate-800 rounded-lg w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 h-96" />
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 h-96" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-800/80">
        <div>
          <h1 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2">
            <Database className="w-5 h-5 text-emerald-400" />
            Backup & Audit Log
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Verify local database integrity, manage JSON backups, and inspect complete audit trail history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
          title="Reload database status and audit records"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-emerald-400' : 'text-slate-400'}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* ── Notification Banner ── */}
      {toast && (
        <div
          className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 text-sm transition-all duration-200 ${
            toast.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="text-xs font-medium">{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-200 p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── 2-Column Grid Layout on Desktop ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* ── Column 1: Database Status & Backup Card ── */}
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 md:p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-100">Local Database</h2>
                <p className="text-xs text-slate-500">Embedded SQLite storage</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {dbStatus ? 'Active • Read/Write' : 'Unavailable'}
            </span>
          </div>

          {/* Database File & Size Details */}
          <div className="bg-slate-950/70 rounded-lg p-3.5 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <HardDrive className="w-3.5 h-3.5 text-slate-400" />
                Database File Path
              </span>
              <span className="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full font-medium">
                Local SQLite
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-mono text-xs text-slate-200 bg-slate-900 px-2.5 py-1.5 rounded border border-slate-800 break-all select-all">
                {dbStatus?.filePath ?? 'Database unavailable'}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-400">Size:</span>
                <span className="font-mono text-sm font-semibold text-slate-100 bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                  {dbStatus ? formatBytes(dbStatus.sizeBytes) : '0 B'}
                </span>
              </div>
            </div>
          </div>

          {/* Entity Counts & Closed Months Grid */}
          <div className="space-y-2">
            <h3 className="text-xs font-medium text-slate-400 tracking-wide uppercase">
              Storage Statistics
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {/* Institutions */}
              <div className="bg-slate-950/50 rounded-lg p-3 border border-slate-800/80 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-xs font-medium">Institutions</span>
                  <Building2 className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="font-mono text-lg font-bold text-slate-100">
                  {dbStatus?.institutionCount ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Banks & brokers</div>
              </div>

              {/* Accounts */}
              <div className="bg-slate-950/50 rounded-lg p-3 border border-slate-800/80 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-xs font-medium">Accounts</span>
                  <Wallet className="w-4 h-4 text-blue-400" />
                </div>
                <div className="font-mono text-lg font-bold text-slate-100">
                  {dbStatus?.accountCount ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">TFSA, RRSP, etc.</div>
              </div>

              {/* Positions */}
              <div className="bg-slate-950/50 rounded-lg p-3 border border-slate-800/80 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-xs font-medium">Positions</span>
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="font-mono text-lg font-bold text-slate-100">
                  {dbStatus?.positionCount ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Assets & debts</div>
              </div>

              {/* Snapshots */}
              <div className="bg-slate-950/50 rounded-lg p-3 border border-slate-800/80 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-xs font-medium">Snapshots</span>
                  <History className="w-4 h-4 text-purple-400" />
                </div>
                <div className="font-mono text-lg font-bold text-slate-100">
                  {dbStatus?.snapshotCount ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Valuation checks</div>
              </div>

              {/* Audit Entries */}
              <div className="bg-slate-950/50 rounded-lg p-3 border border-slate-800/80 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-xs font-medium">Audit Entries</span>
                  <FileText className="w-4 h-4 text-amber-400" />
                </div>
                <div className="font-mono text-lg font-bold text-slate-100">
                  {dbStatus?.auditLogCount ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Logged events</div>
              </div>

              {/* Closed Months */}
              <div className="bg-slate-950/50 rounded-lg p-3 border border-slate-800/80 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-xs font-medium">Closed Months</span>
                  <Calendar className="w-4 h-4 text-indigo-400" />
                </div>
                <div className="font-mono text-lg font-bold text-slate-100">
                  {dbStatus?.closedMonths.length ?? 0}
                </div>
                <div
                  className="text-[11px] text-slate-500 mt-0.5 truncate"
                  title={dbStatus?.closedMonths.join(', ')}
                >
                  {dbStatus && dbStatus.closedMonths.length > 0
                    ? `Thru ${getMonthLabel(dbStatus.closedMonths[dbStatus.closedMonths.length - 1])}`
                    : 'None yet'}
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons: Download & Restore */}
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Download Backup Button */}
              <button
                type="button"
                onClick={handleDownloadBackup}
                disabled={isExporting}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-sm transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExporting ? 'Exporting...' : 'Download Backup (.json)'}</span>
              </button>

              {/* Restore from Backup Button (Styled File Input) */}
              <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium text-sm transition-colors cursor-pointer shadow-sm">
                <Upload className="w-4 h-4 text-slate-400" />
                <span>Restore from Backup</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileSelect}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="flex items-start gap-2.5 p-3.5 bg-slate-950/60 rounded-lg border border-slate-800 text-xs text-slate-400">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-semibold text-slate-200">Your data never leaves this device. </span>
              Accounts and snapshots are stored in the local SQLite file. Downloaded backups are saved by your browser.
            </div>
          </div>
        </section>

        {/* ── Column 2: Audit Log Card ── */}
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 md:p-6 shadow-sm flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400">
                <History className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                  Audit Trail
                  <span className="px-2 py-0.5 text-xs font-mono rounded bg-slate-800 text-slate-400 border border-slate-700">
                    {filteredLogs.length}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">Immutable change log</p>
              </div>
            </div>

            {/* Month Filter Dropdown */}
            <div className="flex items-center gap-2">
              <label htmlFor="audit-month-filter" className="text-xs text-slate-400">
                Filter:
              </label>
              <select
                id="audit-month-filter"
                value={selectedMonthFilter}
                onChange={(e) => setSelectedMonthFilter(e.target.value)}
                className="bg-slate-800 text-slate-200 text-xs font-medium rounded-lg px-2.5 py-1.5 border border-slate-700 hover:border-slate-600 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="ALL">All Months</option>
                {monthOptions.map((month) => (
                  <option key={month} value={month}>
                    {getMonthLabel(month)} ({month})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Scrollable list of audit entries */}
          <div className="max-h-96 overflow-y-auto pr-1 space-y-2.5">
            {filteredLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center text-slate-500 bg-slate-950/40 rounded-lg border border-slate-800/60">
                <FileText className="w-8 h-8 mb-2 text-slate-600" />
                <p className="text-sm font-medium text-slate-400">No audit records found</p>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedMonthFilter === 'ALL'
                    ? 'No activity has been logged yet.'
                    : `No audit log events recorded for ${getMonthLabel(selectedMonthFilter)}.`}
                </p>
              </div>
            ) : (
              filteredLogs.map((entry) => {
                const badge = getActionBadgeConfig(entry.action);

                return (
                  <div
                    key={entry.id}
                    className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 hover:border-slate-700 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Color-coded Action Badge */}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border flex items-center gap-1.5 ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {formatActionName(entry.action)}
                        </span>

                        {/* Entity Info */}
                        <span className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                          {getEntityIcon(entry.entityType)}
                          <span>{entry.entityType}</span>
                          {entry.entityId && (
                            <span className="font-mono text-slate-500 text-[11px]">
                              #{entry.entityId}
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Timestamp & Month */}
                      <div className="flex items-center gap-2">
                        {entry.month && (
                          <span className="text-[10px] font-mono text-slate-500 bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded">
                            {entry.month}
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatAuditTimestamp(entry.createdAt)}
                        </span>
                      </div>
                    </div>

                    {/* Details Text */}
                    <p className="text-sm text-slate-200 mt-2 font-normal leading-relaxed">
                      {entry.details}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* ── Confirmation Modal for Restore ── */}
      <Modal
        isOpen={isRestoreModalOpen}
        onClose={handleCloseModal}
        title={restorePreview?.isValid ? 'Confirm Database Restore' : 'Invalid Backup File'}
        size="md"
      >
        {restorePreview?.isValid ? (
          <div className="space-y-4">
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-300">
                <p className="font-semibold text-amber-200">Caution: Existing Data Replacement</p>
                <p className="mt-1 leading-relaxed">
                  Restoring from backup will replace current local database records with the snapshot data.
                  Ensure you have saved a recent backup if you wish to preserve existing changes.
                </p>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3.5 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Selected File:</span>
                <span
                  className="font-mono text-slate-200 font-medium truncate max-w-[220px]"
                  title={restorePreview.fileName}
                >
                  {restorePreview.fileName}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">File Size:</span>
                <span className="font-mono text-slate-200">
                  {formatBytes(restorePreview.fileSize)}
                </span>
              </div>
            </div>

            {restorePreview.counts && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-400">Records detected in backup:</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-950/50 p-2.5 rounded border border-slate-800 flex justify-between items-center">
                    <span className="text-slate-400">Institutions:</span>
                    <span className="font-mono font-medium text-slate-200">
                      {restorePreview.counts.institutions}
                    </span>
                  </div>
                  <div className="bg-slate-950/50 p-2.5 rounded border border-slate-800 flex justify-between items-center">
                    <span className="text-slate-400">Accounts:</span>
                    <span className="font-mono font-medium text-slate-200">
                      {restorePreview.counts.accounts}
                    </span>
                  </div>
                  <div className="bg-slate-950/50 p-2.5 rounded border border-slate-800 flex justify-between items-center">
                    <span className="text-slate-400">Positions:</span>
                    <span className="font-mono font-medium text-slate-200">
                      {restorePreview.counts.positions}
                    </span>
                  </div>
                  <div className="bg-slate-950/50 p-2.5 rounded border border-slate-800 flex justify-between items-center">
                    <span className="text-slate-400">Snapshots:</span>
                    <span className="font-mono font-medium text-slate-200">
                      {restorePreview.counts.snapshots}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={isRestoring}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                {isRestoring ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Restoring...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm Restore</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-300">
                <p className="font-semibold text-rose-200">Invalid Backup File</p>
                <p className="mt-1 leading-relaxed">
                  {restorePreview?.errorMessage ||
                    'The selected file could not be parsed as a valid JSON backup.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
