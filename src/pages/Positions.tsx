import { useState, useEffect, useCallback, useMemo } from 'react';
import type {
  InstitutionWithAccounts,
  Account,
  Position,
  PositionSnapshot,
  CurrencyCode,
  AssetClass,
} from '../types';
import { api } from '../api/client';
import { useAppContext } from '../context/AppContext';
import { formatCurrency, getMonthLabel } from '../utils/currency';
import Modal from '../components/Modal';
import {
  Building2,
  Wallet,
  Landmark,
  Plus,
  History,
  Calendar,
  AlertCircle,
  Edit2,
  User,
} from 'lucide-react';

export default function Positions() {
  const { selectedMonth, isHistorical } = useAppContext();

  // ── Hierarchy State ──
  const [institutions, setInstitutions] = useState<InstitutionWithAccounts[]>([]);
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // ── Add / Edit Institution Modal State ──
  const [isAddInstitutionOpen, setIsAddInstitutionOpen] = useState(false);
  const [editingInstId, setEditingInstId] = useState<string | null>(null);
  const [instName, setInstName] = useState('');
  const [instType, setInstType] = useState('Bank');
  const [instNotes, setInstNotes] = useState('');
  const [isSubmittingInst, setIsSubmittingInst] = useState(false);
  const [instError, setInstError] = useState<string | null>(null);

  // ── Add / Edit Account Modal State ──
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [editingAcctId, setEditingAcctId] = useState<string | null>(null);
  const [acctInstId, setAcctInstId] = useState('');
  const [acctName, setAcctName] = useState('');
  const [acctType, setAcctType] = useState('Chequing');
  const [acctOwner, setAcctOwner] = useState('Self');
  const [acctNumber, setAcctNumber] = useState('');
  const [acctCurrency, setAcctCurrency] = useState<CurrencyCode>('CAD');
  const [acctNotes, setAcctNotes] = useState('');
  const [isSubmittingAcct, setIsSubmittingAcct] = useState(false);
  const [acctError, setAcctError] = useState<string | null>(null);

  // ── Add / Edit Position Modal State ──
  const [isAddPositionOpen, setIsAddPositionOpen] = useState(false);
  const [editingPosId, setEditingPosId] = useState<string | null>(null);
  const [posAccountId, setPosAccountId] = useState('');
  const [posName, setPosName] = useState('');
  const [posAssetClass, setPosAssetClass] = useState<AssetClass>('CASH');
  const [posCurrency, setPosCurrency] = useState<CurrencyCode>('CAD');
  const [posIsLiability, setPosIsLiability] = useState(false);
  const [posNotes, setPosNotes] = useState('');
  const [isSubmittingPos, setIsSubmittingPos] = useState(false);
  const [posError, setPosError] = useState<string | null>(null);

  // ── History Modal State ──
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyPosition, setHistoryPosition] = useState<Position | null>(null);
  const [historySnapshots, setHistorySnapshots] = useState<PositionSnapshot[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // ── Fetch Hierarchy ──
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const data = await api.getInstitutionsWithAccounts(selectedMonth);
      setInstitutions(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load positions data';
      setFetchError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Flat Accounts List for select dropdowns ──
  const allAccounts = useMemo(() => {
    return institutions.flatMap(inst =>
      inst.accounts.map(acc => ({
        ...acc,
        institutionName: inst.name,
      }))
    );
  }, [institutions]);

  // ── Unique Owners for Member Filter ──
  const uniqueOwners = useMemo(() => {
    const owners = new Set<string>();
    allAccounts.forEach(acc => {
      if (acc.owner) owners.add(acc.owner);
    });
    return Array.from(owners).sort();
  }, [allAccounts]);

  const filteredInstitutions = useMemo(() => {
    if (ownerFilter === 'ALL') return institutions;
    return institutions
      .map(inst => ({
        ...inst,
        accounts: inst.accounts.filter(acc => (acc.owner || 'Self') === ownerFilter),
      }))
      .filter(inst => inst.accounts.length > 0);
  }, [institutions, ownerFilter]);

  // ── Open Add / Edit Institution Modal ──
  const openAddInstitutionModal = () => {
    setEditingInstId(null);
    setInstName('');
    setInstType('Bank');
    setInstNotes('');
    setInstError(null);
    setIsAddInstitutionOpen(true);
  };

  const openEditInstitutionModal = (inst: InstitutionWithAccounts) => {
    setEditingInstId(inst.id);
    setInstName(inst.name);
    setInstType(inst.type);
    setInstNotes(inst.notes);
    setInstError(null);
    setIsAddInstitutionOpen(true);
  };

  // ── Open Add / Edit Account Modal ──
  const openAddAccountModal = (defaultInstId?: string) => {
    setEditingAcctId(null);
    const targetInstId = defaultInstId || (institutions.length > 0 ? institutions[0].id : '');
    setAcctInstId(targetInstId);
    setAcctName('');
    setAcctType('Chequing');
    setAcctOwner('Self');
    setAcctNumber('');
    setAcctCurrency('CAD');
    setAcctNotes('');
    setAcctError(null);
    setIsAddAccountOpen(true);
  };

  const openEditAccountModal = (acc: Account) => {
    setEditingAcctId(acc.id);
    setAcctInstId(acc.institutionId);
    setAcctName(acc.name);
    setAcctType(acc.accountType);
    setAcctOwner(acc.owner || 'Self');
    setAcctNumber(acc.accountNumber || '');
    setAcctCurrency(acc.currency);
    setAcctNotes(acc.notes);
    setAcctError(null);
    setIsAddAccountOpen(true);
  };

  // ── Open Add / Edit Position Modal ──
  const openAddPositionModal = (defaultAccountId?: string) => {
    setEditingPosId(null);
    const targetId = defaultAccountId || (allAccounts.length > 0 ? allAccounts[0].id : '');
    setPosAccountId(targetId);
    const selectedAcct = allAccounts.find(a => a.id === targetId);
    setPosCurrency(selectedAcct ? selectedAcct.currency : 'CAD');
    setPosName('');
    setPosAssetClass('CASH');
    setPosIsLiability(false);
    setPosNotes('');
    setPosError(null);
    setIsAddPositionOpen(true);
  };

  const openEditPositionModal = (pos: Position) => {
    setEditingPosId(pos.id);
    setPosAccountId(pos.accountId);
    setPosName(pos.name);
    setPosAssetClass(pos.assetClass);
    setPosCurrency(pos.currency);
    setPosIsLiability(pos.isLiability);
    setPosNotes(pos.notes);
    setPosError(null);
    setIsAddPositionOpen(true);
  };

  // ── Handle Account Change in Position Modal ──
  const handleAccountChange = (accId: string) => {
    setPosAccountId(accId);
    const selectedAcct = allAccounts.find(a => a.id === accId);
    if (selectedAcct) {
      setPosCurrency(selectedAcct.currency);
    }
  };

  // ── Handle Asset Class Change in Position Modal ──
  const handleAssetClassChange = (newClass: AssetClass) => {
    setPosAssetClass(newClass);
    if (newClass === 'LIABILITY') {
      setPosIsLiability(true);
    } else if (posAssetClass === 'LIABILITY') {
      setPosIsLiability(false);
    }
  };

  // ── Handle Open History Modal ──
  const handleOpenHistory = async (pos: Position) => {
    setHistoryPosition(pos);
    setIsHistoryOpen(true);
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const snapshots = await api.getPositionSnapshots(pos.id);
      setHistorySnapshots(snapshots);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load position snapshots';
      setHistoryError(msg);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // ── Submit Handlers ──
  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instName.trim()) return;

    setIsSubmittingInst(true);
    setInstError(null);
    try {
      if (editingInstId) {
        await api.updateInstitution(editingInstId, {
          name: instName.trim(),
          type: instType,
          notes: instNotes.trim(),
        });
      } else {
        await api.createInstitution({
          name: instName.trim(),
          type: instType,
          notes: instNotes.trim(),
        });
      }
      setEditingInstId(null);
      setInstName('');
      setInstType('Bank');
      setInstNotes('');
      setIsAddInstitutionOpen(false);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save institution';
      setInstError(msg);
    } finally {
      setIsSubmittingInst(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acctInstId || !acctName.trim()) return;

    setIsSubmittingAcct(true);
    setAcctError(null);
    try {
      if (editingAcctId) {
        await api.updateAccount(editingAcctId, {
          institutionId: acctInstId,
          name: acctName.trim(),
          accountType: acctType,
          owner: acctOwner.trim() || 'Self',
          accountNumber: acctNumber.trim(),
          currency: acctCurrency,
          notes: acctNotes.trim(),
        });
      } else {
        await api.createAccount({
          institutionId: acctInstId,
          name: acctName.trim(),
          accountType: acctType,
          owner: acctOwner.trim() || 'Self',
          accountNumber: acctNumber.trim(),
          currency: acctCurrency,
          notes: acctNotes.trim(),
        });
      }
      setEditingAcctId(null);
      setAcctName('');
      setAcctType('Chequing');
      setAcctOwner('Self');
      setAcctNumber('');
      setAcctCurrency('CAD');
      setAcctNotes('');
      setIsAddAccountOpen(false);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save account';
      setAcctError(msg);
    } finally {
      setIsSubmittingAcct(false);
    }
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posAccountId || !posName.trim()) return;

    setIsSubmittingPos(true);
    setPosError(null);
    try {
      if (editingPosId) {
        await api.updatePosition(editingPosId, {
          accountId: posAccountId,
          name: posName.trim(),
          assetClass: posAssetClass,
          currency: posCurrency,
          isLiability: posIsLiability,
          notes: posNotes.trim(),
        });
      } else {
        await api.createPosition({
          accountId: posAccountId,
          name: posName.trim(),
          assetClass: posAssetClass,
          currency: posCurrency,
          isLiability: posIsLiability,
          notes: posNotes.trim(),
        });
      }
      setEditingPosId(null);
      setPosName('');
      setPosNotes('');
      setIsAddPositionOpen(false);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save position';
      setPosError(msg);
    } finally {
      setIsSubmittingPos(false);
    }
  };

  // ── Asset Class Badge Component ──
  const renderAssetClassBadge = (assetClass: AssetClass) => {
    switch (assetClass) {
      case 'CASH':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            CASH
          </span>
        );
      case 'ETF':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-500/15 text-blue-400 border border-blue-500/30">
            ETF
          </span>
        );
      case 'STOCK':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
            STOCK
          </span>
        );
      case 'GIC':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
            GIC
          </span>
        );
      case 'PROPERTY':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-500/15 text-purple-400 border border-purple-500/30">
            PROPERTY
          </span>
        );
      case 'LIABILITY':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
            LIABILITY
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
            {assetClass}
          </span>
        );
    }
  };

  // ── Currency Badge Component ──
  const renderCurrencyBadge = (currency: CurrencyCode) => {
    switch (currency) {
      case 'CAD':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-slate-800 text-slate-300 border border-slate-700">
            CAD
          </span>
        );
      case 'USD':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30">
            USD
          </span>
        );
      case 'EUR':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
            EUR
          </span>
        );
      case 'GBP':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            GBP
          </span>
        );
      case 'CNY':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-rose-500/15 text-rose-300 border border-rose-500/30">
            CNY
          </span>
        );
      case 'HKD':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            HKD
          </span>
        );
    }
  };

  // ── Compute Derived Subtotal in Native Currencies for an Institution ──
  const getInstitutionSubtotals = (inst: InstitutionWithAccounts) => {
    const subtotals: Record<CurrencyCode, number> = { CAD: 0, USD: 0, EUR: 0, GBP: 0, CNY: 0, HKD: 0 };
    const counts: Record<CurrencyCode, number> = { CAD: 0, USD: 0, EUR: 0, GBP: 0, CNY: 0, HKD: 0 };

    inst.accounts.forEach(acc => {
      acc.positions.forEach(pos => {
        subtotals[pos.currency] = (subtotals[pos.currency] || 0) + pos.currentValue;
        counts[pos.currency] = (counts[pos.currency] || 0) + 1;
      });
    });

    const activeCurrencies = (['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'] as CurrencyCode[]).filter(
      cur => counts[cur] > 0
    );

    return { subtotals, activeCurrencies };
  };

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-100">
              Positions & Accounts
            </h1>
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${
                isHistorical
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : 'bg-slate-800/80 border-slate-700/80 text-slate-300'
              }`}
            >
              <Calendar className={`w-3.5 h-3.5 ${isHistorical ? 'text-amber-400' : 'text-emerald-400'}`} />
              <span>{getMonthLabel(selectedMonth)}</span>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Manage institutions, accounts, and tracked financial holdings.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openAddInstitutionModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-slate-300" />
            <span>Add Institution</span>
          </button>
          <button
            type="button"
            onClick={() => openAddPositionModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs sm:text-sm font-semibold transition-colors shadow-sm shadow-emerald-950/40 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Position</span>
          </button>
        </div>
      </div>

      {/* ── Error Notification ── */}
      {fetchError && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 flex items-center gap-3 text-rose-300 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {/* ── Loading Skeleton ── */}
      {isLoading && institutions.length === 0 && (
        <div className="space-y-4">
          {[1, 2].map(i => (
            <div
              key={i}
              className="bg-slate-900 border border-slate-800 rounded-xl p-6 animate-pulse space-y-4"
            >
              <div className="flex justify-between items-center">
                <div className="h-6 w-48 bg-slate-800 rounded" />
                <div className="h-6 w-32 bg-slate-800 rounded" />
              </div>
              <div className="h-28 bg-slate-950/60 rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {/* ── Member / Owner Filter Bar ── */}
      {!isLoading && uniqueOwners.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap bg-slate-900/60 border border-slate-800 rounded-xl px-4 py-2.5">
          <span className="text-xs font-medium text-slate-400 flex items-center gap-1.5 mr-1">
            <User className="w-3.5 h-3.5 text-emerald-400" />
            <span>Account Owner:</span>
          </span>
          <button
            type="button"
            onClick={() => setOwnerFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              ownerFilter === 'ALL'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            All Members
          </button>
          {uniqueOwners.map(owner => (
            <button
              key={owner}
              type="button"
              onClick={() => setOwnerFilter(owner)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                ownerFilter === owner
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {owner}
            </button>
          ))}
        </div>
      )}

      {/* ── Main Content: Institutions List / Empty State ── */}
      {!isLoading && institutions.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 sm:p-12 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center mb-4 text-slate-400">
            <Landmark className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-semibold text-slate-100 mb-1">
            No Institutions Configured
          </h3>
          <p className="text-sm text-slate-400 max-w-md mb-6">
            Get started by adding your first financial institution, bank, or brokerage to track accounts and positions.
          </p>
          <button
            type="button"
            onClick={openAddInstitutionModal}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm px-4 py-2.5 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Your First Institution</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredInstitutions.map(inst => {
            const { subtotals, activeCurrencies } = getInstitutionSubtotals(inst);

            return (
              <div
                key={inst.id}
                className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm"
              >
                {/* ── Institution Card Header ── */}
                <div className="p-4 sm:p-5 border-b border-slate-800/80 bg-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-300 shrink-0">
                      <Building2 className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base sm:text-lg font-bold text-slate-100">
                          {inst.name}
                        </h2>
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                          {inst.type}
                        </span>
                      </div>
                      {inst.notes && (
                        <p className="text-xs text-slate-400 mt-0.5">{inst.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
                    {/* Derived subtotal in native currencies */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-400 font-medium">Subtotal:</span>
                      {activeCurrencies.length === 0 ? (
                        <span className="font-mono text-xs sm:text-sm text-slate-500">
                          $0.00 CAD
                        </span>
                      ) : (
                        activeCurrencies.map(cur => {
                          const val = subtotals[cur];
                          const isNegative = val < 0;
                          return (
                            <span
                              key={cur}
                              className={`font-mono text-xs sm:text-sm font-semibold px-2 py-0.5 rounded-md border ${
                                isNegative
                                  ? 'text-rose-400 bg-rose-500/10 border-rose-500/20'
                                  : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                              }`}
                            >
                              {formatCurrency(val, cur)}{' '}
                              <span className="text-[10px] sm:text-xs font-normal opacity-80">
                                {cur}
                              </span>
                            </span>
                          );
                        })
                      )}
                    </div>

                    {/* Edit Institution & Add Account Buttons */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditInstitutionModal(inst)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 border border-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                        title={`Edit ${inst.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddAccountModal(inst.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 border border-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                        title={`Add account to ${inst.name}`}
                      >
                        <Plus className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Add Account</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ── Accounts Under Institution ── */}
                <div className="p-4 sm:p-5 space-y-4">
                  {inst.accounts.length === 0 ? (
                    <div className="py-6 px-4 bg-slate-950/40 border border-dashed border-slate-800 rounded-lg text-center">
                      <p className="text-xs sm:text-sm text-slate-400 mb-2">
                        No accounts created under {inst.name} yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => openAddAccountModal(inst.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create an account</span>
                      </button>
                    </div>
                  ) : (
                    inst.accounts.map(acc => {
                      const accountSubtotal = acc.positions.reduce(
                        (sum, p) => sum + p.currentValue,
                        0
                      );

                      return (
                        <div
                          key={acc.id}
                          className="bg-slate-950/60 border border-slate-800/80 rounded-xl overflow-hidden"
                        >
                          {/* Account Header */}
                          <div className="px-4 py-3 bg-slate-950 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm text-slate-200">
                                  {acc.name}
                                </span>
                                {acc.accountNumber && (
                                  <span className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-slate-900 text-slate-400 border border-slate-800">
                                    #{acc.accountNumber}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-indigo-500/10 text-indigo-300 border border-indigo-500/25 font-medium">
                                  <User className="w-3 h-3" />
                                  {acc.owner || 'Self'}
                                </span>
                                <span className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-400 border border-slate-700 font-medium">
                                  {acc.accountType}
                                </span>
                                {renderCurrencyBadge(acc.currency)}
                              </div>
                              {acc.notes && (
                                <span className="text-xs text-slate-500 hidden md:inline truncate max-w-xs">
                                  — {acc.notes}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3 justify-between sm:justify-end">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-slate-400">Total:</span>
                                <span
                                  className={`font-mono text-sm font-semibold ${
                                    accountSubtotal < 0
                                      ? 'text-rose-400'
                                      : 'text-slate-100'
                                  }`}
                                >
                                  {formatCurrency(accountSubtotal, acc.currency)}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditAccountModal(acc)}
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 border border-slate-700/80 rounded-md text-xs font-medium transition-colors cursor-pointer"
                                  title={`Edit ${acc.name}`}
                                >
                                  <Edit2 className="w-3 h-3 text-slate-400" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openAddPositionModal(acc.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 border border-slate-700/80 rounded-md text-xs font-medium transition-colors cursor-pointer"
                                  title={`Add position to ${acc.name}`}
                                >
                                  <Plus className="w-3 h-3 text-emerald-400" />
                                  <span>Position</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Positions Table Under Account */}
                          {acc.positions.length === 0 ? (
                            <div className="py-4 px-4 text-xs text-slate-500 italic flex items-center justify-between">
                              <span>No positions in this account yet.</span>
                              <button
                                type="button"
                                onClick={() => openAddPositionModal(acc.id)}
                                className="text-emerald-400 hover:text-emerald-300 font-medium not-italic transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Position</span>
                              </button>
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-800/80 text-slate-400 text-xs font-medium bg-slate-900/40">
                                    <th className="py-2.5 px-4">Position</th>
                                    <th className="py-2.5 px-4">Asset Class</th>
                                    <th className="py-2.5 px-4">Currency</th>
                                    <th className="py-2.5 px-4 text-right">Current Value</th>
                                    <th className="py-2.5 px-4">Last Valuation</th>
                                    <th className="py-2.5 px-4 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/40">
                                  {acc.positions.map(pos => (
                                    <tr
                                      key={pos.id}
                                      className="hover:bg-slate-800/25 transition-colors"
                                    >
                                      <td className="py-3 px-4">
                                        <div className="font-medium text-slate-200 flex items-center gap-2">
                                          <span>{pos.name}</span>
                                          {pos.isLiability && (
                                            <span className="text-[10px] uppercase font-semibold text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">
                                              Liability
                                            </span>
                                          )}
                                        </div>
                                        {pos.notes && (
                                          <div className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                                            {pos.notes}
                                          </div>
                                        )}
                                      </td>
                                      <td className="py-3 px-4 whitespace-nowrap">
                                        {renderAssetClassBadge(pos.assetClass)}
                                      </td>
                                      <td className="py-3 px-4 whitespace-nowrap">
                                        {renderCurrencyBadge(pos.currency)}
                                      </td>
                                      <td
                                        className={`py-3 px-4 text-right font-mono font-medium whitespace-nowrap ${
                                          pos.isLiability || pos.currentValue < 0
                                            ? 'text-rose-400'
                                            : 'text-emerald-400'
                                        }`}
                                      >
                                        {formatCurrency(pos.currentValue, pos.currency)}
                                      </td>
                                      <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                                        <span className="flex items-center gap-1.5">
                                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                                          {pos.lastValuationDate || '—'}
                                        </span>
                                      </td>
                                      <td className="py-3 px-4 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => openEditPositionModal(pos)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-md border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
                                            title={`Edit ${pos.name}`}
                                          >
                                            <Edit2 className="w-3.5 h-3.5" />
                                            <span>Edit</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleOpenHistory(pos)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded-md border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
                                          >
                                            <History className="w-3.5 h-3.5" />
                                            <span>History</span>
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Modal: Add / Edit Institution ── */}
      <Modal
        isOpen={isAddInstitutionOpen}
        onClose={() => setIsAddInstitutionOpen(false)}
        title={editingInstId ? 'Edit Institution' : 'Add Institution'}
        size="md"
      >
        <form onSubmit={handleSaveInstitution} className="space-y-4">
          {instError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {instError}
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">
              Institution Name
            </label>
            <input
              type="text"
              required
              value={instName}
              onChange={e => setInstName(e.target.value)}
              placeholder="Bank or brokerage name"
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">
              Institution Type
            </label>
            <select
              value={instType}
              onChange={e => setInstType(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
            >
              <option value="Bank">Bank</option>
              <option value="Brokerage">Brokerage</option>
              <option value="Real Estate">Real Estate</option>
              <option value="Private">Private</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">
              Notes
            </label>
            <textarea
              value={instNotes}
              onChange={e => setInstNotes(e.target.value)}
              rows={3}
              placeholder="Optional notes or reference information..."
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsAddInstitutionOpen(false)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingInst}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm px-4 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmittingInst ? 'Saving...' : editingInstId ? 'Save Changes' : 'Create Institution'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Add / Edit Account ── */}
      <Modal
        isOpen={isAddAccountOpen}
        onClose={() => setIsAddAccountOpen(false)}
        title={editingAcctId ? 'Edit Account' : 'Add Account'}
        size="md"
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          {acctError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {acctError}
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">
              Institution
            </label>
            <select
              value={acctInstId}
              onChange={e => setAcctInstId(e.target.value)}
              required
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
            >
              <option value="" disabled>
                Select an Institution
              </option>
              {institutions.map(inst => (
                <option key={inst.id} value={inst.id}>
                  {inst.name} ({inst.type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">
              Account Name
            </label>
            <input
              type="text"
              required
              value={acctName}
              onChange={e => setAcctName(e.target.value)}
              placeholder="e.g. TFSA Portfolio or Chequing"
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1 block">
                Account Owner
              </label>
              <input
                type="text"
                required
                list="account-owner-suggestions"
                value={acctOwner}
                onChange={e => setAcctOwner(e.target.value)}
                placeholder="e.g. Self, Spouse, Joint"
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
              />
              <datalist id="account-owner-suggestions">
                <option value="Self" />
                <option value="Spouse" />
                <option value="Joint" />
                {uniqueOwners
                  .filter(o => !['Self', 'Spouse', 'Joint'].includes(o))
                  .map(o => (
                    <option key={o} value={o} />
                  ))}
              </datalist>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-400 mb-1 block">
                Account Number
              </label>
              <input
                type="text"
                value={acctNumber}
                onChange={e => setAcctNumber(e.target.value)}
                placeholder="Optional account reference"
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1 block">
                Account Type
              </label>
              <select
                value={acctType}
                onChange={e => setAcctType(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
              >
                <option value="Chequing">Chequing</option>
                <option value="Savings">Savings</option>
                <option value="TFSA">TFSA</option>
                <option value="RRSP">RRSP</option>
                <option value="Non-Registered">Non-Registered</option>
                <option value="Mortgage">Mortgage</option>
                <option value="GIC">GIC</option>
                <option value="Property">Property</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-400 mb-1 block">
                Currency
              </label>
              <select
                value={acctCurrency}
                onChange={e => setAcctCurrency(e.target.value as CurrencyCode)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
              >
                <option value="CAD">CAD — Canadian Dollar</option>
                <option value="USD">USD — US Dollar</option>
                <option value="EUR">EUR — Euro</option>
                <option value="GBP">GBP — British Pound</option>
                <option value="CNY">CNY — Chinese Yuan</option>
                <option value="HKD">HKD — Hong Kong Dollar</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">
              Notes
            </label>
            <textarea
              value={acctNotes}
              onChange={e => setAcctNotes(e.target.value)}
              rows={3}
              placeholder="Optional notes or account description..."
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsAddAccountOpen(false)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingAcct || !acctInstId}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm px-4 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmittingAcct ? 'Saving...' : editingAcctId ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Add / Edit Position ── */}
      <Modal
        isOpen={isAddPositionOpen}
        onClose={() => setIsAddPositionOpen(false)}
        title={editingPosId ? 'Edit Position' : 'Add Position'}
        size="md"
      >
        <form onSubmit={handleSavePosition} className="space-y-4">
          {posError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {posError}
            </div>
          )}

          {allAccounts.length === 0 ? (
            <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-300 text-xs">
              <p className="font-semibold mb-1">No Accounts Available</p>
              <p className="mb-3 text-slate-300">
                You must have at least one account created before you can add a position.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsAddPositionOpen(false);
                  openAddAccountModal();
                }}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-md font-medium text-xs transition-colors cursor-pointer"
              >
                Create Account Now
              </button>
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1 block">
                  Account (Grouped by Institution)
                </label>
                <select
                  value={posAccountId}
                  onChange={e => handleAccountChange(e.target.value)}
                  required
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
                >
                  <option value="" disabled>
                    Select an Account
                  </option>
                  {institutions.map(inst => (
                    <optgroup key={inst.id} label={inst.name}>
                      {inst.accounts.map(acc => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                          {acc.accountNumber ? ` (#${acc.accountNumber})` : ''} — {acc.owner || 'Self'} • {acc.accountType} ({acc.currency})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-400 mb-1 block">
                  Position / Holding Name
                </label>
                <input
                  type="text"
                  required
                  value={posName}
                  onChange={e => setPosName(e.target.value)}
                  placeholder="e.g. Vanguard All-Equity (VEQT), Apple Inc. (AAPL)"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1 block">
                Account Owner
              </label>
              <input
                type="text"
                required
                list="account-owner-suggestions"
                value={acctOwner}
                onChange={e => setAcctOwner(e.target.value)}
                placeholder="e.g. Self, Spouse, Joint"
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
              />
              <datalist id="account-owner-suggestions">
                <option value="Self" />
                <option value="Spouse" />
                <option value="Joint" />
                {uniqueOwners
                  .filter(o => !['Self', 'Spouse', 'Joint'].includes(o))
                  .map(o => (
                    <option key={o} value={o} />
                  ))}
              </datalist>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-400 mb-1 block">
                Account Number
              </label>
              <input
                type="text"
                value={acctNumber}
                onChange={e => setAcctNumber(e.target.value)}
                placeholder="Optional account reference"
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-400 mb-1 block">
                    Asset Class
                  </label>
                  <select
                    value={posAssetClass}
                    onChange={e => handleAssetClassChange(e.target.value as AssetClass)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full"
                  >
                    <option value="CASH">CASH — Cash & Savings</option>
                    <option value="ETF">ETF — ETFs & Index Funds</option>
                    <option value="STOCK">STOCK — Individual Equities</option>
                    <option value="GIC">GIC — Guaranteed Investment Certificates</option>
                    <option value="PROPERTY">PROPERTY — Real Estate & Property</option>
                    <option value="LIABILITY">LIABILITY — Mortgage / Loans / Debts</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-400 mb-1 block">
                    Currency (from Account)
                  </label>
                  <input
                    type="text"
                    value={posCurrency}
                    readOnly
                    disabled
                    className="bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-400 w-full cursor-not-allowed font-mono"
                  />
                </div>
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={posIsLiability}
                    onChange={e => setPosIsLiability(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-900 cursor-pointer"
                  />
                  <span className="text-xs text-slate-300">
                    This position is a liability / debt (e.g. Mortgage, Student Loan)
                  </span>
                </label>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-400 mb-1 block">
                  Notes
                </label>
                <textarea
                  value={posNotes}
                  onChange={e => setPosNotes(e.target.value)}
                  rows={3}
                  placeholder="Optional notes (ticker symbol, interest rate, notes)..."
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none w-full resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddPositionOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPos || !posAccountId}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm px-4 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingPos ? 'Saving...' : editingPosId ? 'Save Changes' : 'Create Position'}
                </button>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* ── Modal: Position Valuation History ── */}
      <Modal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        title={historyPosition ? `History: ${historyPosition.name}` : 'Valuation History'}
        size="lg"
      >
        <div className="space-y-4">
          {historyPosition && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                {renderAssetClassBadge(historyPosition.assetClass)}
                {renderCurrencyBadge(historyPosition.currency)}
                {historyPosition.isLiability && (
                  <span className="text-[10px] uppercase font-semibold text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">
                    Liability
                  </span>
                )}
              </div>
              <div className="text-slate-400">
                Latest Valuation Date:{' '}
                <span className="font-mono text-slate-200">
                  {historyPosition.lastValuationDate || 'None'}
                </span>
              </div>
            </div>
          )}

          {isLoadingHistory && (
            <div className="py-12 text-center text-slate-400 text-sm">
              Loading snapshot history...
            </div>
          )}

          {historyError && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-lg text-sm">
              {historyError}
            </div>
          )}

          {!isLoadingHistory && !historyError && historySnapshots.length === 0 && (
            <div className="py-10 text-center text-slate-400 text-sm">
              No valuation snapshot records found for this position.
            </div>
          )}

          {!isLoadingHistory && !historyError && historySnapshots.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                    <th className="py-2.5 px-3.5">Month</th>
                    <th className="py-2.5 px-3.5 text-right">Native Value</th>
                    <th className="py-2.5 px-3.5 text-right">CAD Value</th>
                    <th className="py-2.5 px-3.5 text-right">FX Rate</th>
                    <th className="py-2.5 px-3.5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {historySnapshots.map(snap => (
                    <tr
                      key={snap.id}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-2.5 px-3.5 font-medium text-slate-200 whitespace-nowrap">
                        {getMonthLabel(snap.snapshotMonth)}
                        <span className="text-xs text-slate-500 font-mono ml-2">
                          ({snap.snapshotMonth})
                        </span>
                      </td>
                      <td
                        className={`py-2.5 px-3.5 text-right font-mono font-medium whitespace-nowrap ${
                          snap.nativeValue < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatCurrency(
                          snap.nativeValue,
                          historyPosition?.currency || 'CAD'
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono text-slate-200 whitespace-nowrap">
                        {snap.cadValue !== null
                          ? formatCurrency(snap.cadValue, 'CAD')
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono text-slate-400 text-xs whitespace-nowrap">
                        {snap.fxRateUsed !== null
                          ? snap.fxRateUsed.toFixed(4)
                          : historyPosition?.currency === 'CAD'
                          ? '1.0000'
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-xs text-slate-400 max-w-xs truncate">
                        {snap.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setIsHistoryOpen(false)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
