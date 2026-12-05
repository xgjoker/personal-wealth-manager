import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Building2, History, Plus } from 'lucide-react';
import { api } from '../api/client';
import Modal from '../components/Modal';
import { useAppContext } from '../context/AppContext';
import type { Account, AccountBalance, BalanceLine, CurrencyCode, Institution, InstitutionWithAccounts } from '../types';
import { formatCurrency, getMonthLabel } from '../utils/currency';

const currencies: CurrencyCode[] = ['CAD', 'USD', 'EUR', 'GBP', 'CNY', 'HKD'];
const accountTypes = ['Chequing', 'Savings', 'TFSA', 'RRSP', 'Non-Registered', 'Mortgage', 'GIC', 'Property', 'Other'];
const institutionTypes = ['Bank', 'Brokerage', 'Real Estate', 'Private', 'Other'];
const input = 'w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100';
const secondary = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50';
const primary = 'inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1 text-sm text-slate-300"><span>{label}</span>{children}</label>;
}

function BalanceInput({ account, balance, month, onSaved }: {
  account: Account; balance: BalanceLine; month: string; onSaved: () => void;
}) {
  const snapshot = balance.currentSnapshot ?? balance.priorSnapshot;
  const [amount, setAmount] = useState(String(snapshot?.nativeValue ?? ''));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api.saveReview(month, [{ accountId: account.id, currency: balance.currency, nativeValue: Number(amount), notes: balance.currentSnapshot?.notes ?? '' }]);
      setMessage({ text: 'Balance saved.', error: false });
      onSaved();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Could not save the balance.', error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <span className="font-mono text-xs text-slate-400">{balance.currency}</span>
          <input aria-label={`Balance for ${account.name} (${balance.currency})`} className={`${input} max-w-36 text-right font-mono`}
            type="number" step="0.01" required disabled={saving} value={amount}
            onChange={event => { setAmount(event.target.value); setMessage(null); }} />
        </label>
        <button className={secondary} disabled={saving || !amount.trim()} type="submit">Save balance</button>
      </div>
      {message ? <p role={message.error ? 'alert' : 'status'} className={`text-xs ${message.error ? 'text-rose-400' : 'text-emerald-400'}`}>{message.text}</p>
        : <p className="text-xs text-slate-400">{balance.currentSnapshot ? 'Saved this month'
          : snapshot ? `Last saved in ${getMonthLabel(snapshot.snapshotMonth)}` : 'No saved balance'}</p>}
    </form>
  );
}

type Editor = { kind: 'institution'; record?: Institution } | { kind: 'account'; institutionId: string; record?: Account };
type HistoryState = { account: Account; entries: AccountBalance[] | null; error?: string };

export default function Accounts() {
  const { selectedMonth } = useAppContext();
  const [institutions, setInstitutions] = useState<InstitutionWithAccounts[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<HistoryState | null>(null);
  const refresh = () => setRevision(previous => previous + 1);

  useEffect(() => {
    let active = true;
    api.getInstitutionsWithAccounts(selectedMonth)
      .then(data => { if (active) { setInstitutions(data); setLoadError(''); } })
      .catch(error => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedMonth, revision]);

  function edit(next: Editor) {
    setEditError('');
    setEditor(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? '').trim();
    setSaving(true);
    setEditError('');
    try {
      const common = { name: read('name'), notes: read('notes') };
      if (editor.kind === 'institution') {
        const data = { ...common, type: read('type') };
        if (editor.record) await api.updateInstitution(editor.record.id, data);
        else await api.createInstitution(data);
      } else {
        const data = {
          ...common, institutionId: read('institution'), accountType: read('type'),
          owner: read('owner'), accountNumber: read('reference'), currency: read('currency') as CurrencyCode,
        };
        if (editor.record) await api.updateAccount(editor.record.id, data);
        else await api.createAccount({ ...data, ...(read('balance') ? { initialBalance: Number(read('balance')), balanceMonth: selectedMonth } : {}) });
      }
      setEditor(null);
      refresh();
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function showHistory(account: Account) {
    setHistory({ account, entries: null });
    try {
      const entries = await api.getAccountHistory(account.id);
      setHistory(previous => previous?.account.id === account.id ? { account, entries } : previous);
    } catch (error) {
      setHistory(previous => previous?.account.id === account.id
        ? { account, entries: [], error: error instanceof Error ? error.message : 'Could not load balance history.' } : previous);
    }
  }

  const accountEditor = editor?.kind === 'account' ? editor : null;
  const institutionEditor = editor?.kind === 'institution' ? editor : null;
  const recordType = accountEditor?.record?.accountType ?? institutionEditor?.record?.type;
  const types = accountEditor ? accountTypes : institutionTypes;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-bold">Accounts</h1>
          <p className="mt-1 text-sm text-slate-400">{getMonthLabel(selectedMonth)} · Enter negative balances for debt.</p>
        </div>
        <button className={primary} onClick={() => edit({ kind: 'institution' })}><Plus size={16} /> Add institution</button>
      </div>
      {loadError && <p role="alert" className="text-sm text-rose-400">{loadError} <button className="underline" onClick={refresh}>Retry</button></p>}
      {loading && <p className="text-sm text-slate-400">Loading accounts…</p>}
      {!loading && !loadError && institutions.length === 0 && <p className="rounded-xl border border-slate-800 bg-slate-900 p-5 text-sm text-slate-300">
        Add an institution, then create an account to enter its balance.
      </p>}
      {institutions.map(institution => (
        <section key={institution.id} className="rounded-xl border border-slate-800 bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4">
            <div className="flex items-center gap-2"><Building2 size={17} className="text-emerald-400" />
              <div><h2 className="font-semibold">{institution.name}</h2><p className="text-xs text-slate-400">{institution.type}</p></div>
            </div>
            <div className="flex gap-2">
              <button className={secondary} onClick={() => edit({ kind: 'institution', record: institution })}>Edit institution</button>
              <button className={secondary} onClick={() => edit({ kind: 'account', institutionId: institution.id })}><Plus size={14} /> Add account</button>
            </div>
          </div>
          {institution.accounts.length === 0 && <p className="p-4 text-sm text-slate-400">No accounts at this institution.</p>}
          <ul className="divide-y divide-slate-800">
            {institution.accounts.map(account => (
              <li key={account.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 p-4">
                <div className="min-w-36 flex-1">
                  <h3 className="font-medium">{account.name}</h3>
                  <p className="text-xs text-slate-400">{[account.accountType, account.owner, account.accountNumber].filter(Boolean).join(' · ')}</p>
                  {account.notes && <p className="mt-1 text-xs text-slate-400">{account.notes}</p>}
                </div>
                <div className="space-y-3">
                  {account.balances.map(balance => <BalanceInput key={`${selectedMonth}:${balance.key}`}
                    account={account} balance={balance} month={selectedMonth} onSaved={refresh} />)}
                </div>
                <div className="flex gap-2">
                  <button className={secondary} onClick={() => void showHistory(account)} aria-label={`History for ${account.name}`}><History size={14} /> History</button>
                  <button className={secondary} onClick={() => edit({ kind: 'account', institutionId: institution.id, record: account })} aria-label={`Edit ${account.name}`}>Edit</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <Modal isOpen={editor !== null} title={`${editor?.record ? 'Edit' : 'Add'} ${accountEditor ? 'account' : 'institution'}`}
        onClose={() => { if (!saving) setEditor(null); }}>
        {editor && <form onSubmit={save} className="space-y-3">
          {editError && <p role="alert" className="text-sm text-rose-400">{editError}</p>}
          {accountEditor && <Field label="Institution">
            <select name="institution" className={input} defaultValue={accountEditor.institutionId}>
              {institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>}
          <Field label={accountEditor ? 'Account name' : 'Institution name'}>
            <input className={input} name="name" required defaultValue={editor.record?.name} />
          </Field>
          <Field label={accountEditor ? 'Account type' : 'Institution type'}>
            <select className={input} name="type" defaultValue={recordType ?? types[0]}>
              {recordType && !types.includes(recordType) && <option>{recordType}</option>}
              {types.map(type => <option key={type}>{type}</option>)}
            </select>
          </Field>
          {accountEditor && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Owner"><input className={input} name="owner" defaultValue={accountEditor.record?.owner} /></Field>
              <Field label="Account reference"><input className={input} name="reference" defaultValue={accountEditor.record?.accountNumber} /></Field>
            </div>
            <Field label="Currency">
              <select className={input} name="currency" defaultValue={accountEditor.record?.currency ?? 'CAD'}>
                {currencies.map(currency => <option key={currency}>{currency}</option>)}
              </select>
            </Field>
            {!accountEditor.record && <Field label={`Balance for ${getMonthLabel(selectedMonth)} (optional)`}>
              <input className={input} name="balance" type="number" step="0.01" />
            </Field>}
          </>}
          <Field label="Notes"><textarea className={input} name="notes" defaultValue={editor.record?.notes} rows={2} /></Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondary} disabled={saving} onClick={() => setEditor(null)}>Cancel</button>
            <button className={primary} type="submit" disabled={saving}>{saving ? 'Saving…' : editor.record ? 'Save changes' : accountEditor ? 'Create account' : 'Create institution'}</button>
          </div>
        </form>}
      </Modal>

      <Modal isOpen={history !== null} title={`Balance history${history ? ` · ${history.account.name}` : ''}`} onClose={() => setHistory(null)}>
        {history?.error ? <p role="alert" className="text-sm text-rose-400">{history.error}</p>
          : !history?.entries ? <p className="text-sm text-slate-400">Loading history…</p>
          : history.entries.length === 0 ? <p className="text-sm text-slate-400">No saved balances.</p>
          : <ul className="divide-y divide-slate-800 text-sm">
            {history.entries.map(entry => (
              <li key={entry.id} className="flex justify-between gap-3 py-2">
                <div><p>{getMonthLabel(entry.snapshotMonth)}</p>{entry.notes && <p className="whitespace-pre-wrap text-xs text-slate-400">{entry.notes}</p>}</div>
                <p className="text-right font-mono">{formatCurrency(entry.nativeValue, entry.currency)} {entry.currency}</p>
              </li>
            ))}
          </ul>}
      </Modal>
    </div>
  );
}
