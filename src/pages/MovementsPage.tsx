import { useMemo, useState } from 'react';
import { PageHeader } from '../components/ui/PageHeader';
import { GlassCard } from '../components/ui/GlassCard';
import { Segmented } from '../components/ui/Segmented';
import { Icon } from '../components/ui/Icon';
import { LoadState } from '../components/layout/LoadState';
import { useTrades } from '../hooks/useTrades';
import { useSettings } from '../hooks/useSettings';
import { useToast } from '../hooks/useToast';
import { accountIdOf, currentCapital } from '../lib/calc/accounts';
import { isoToLocalInput, localInputToIso, nowLocalInput } from '../lib/calc/paris';
import { fmtDateTime, fmtEur, parseDecimal, toInput } from '../lib/format';
import type { Movement } from '../types/trade';

type Kind = Movement['kind'];

/** Saisie et liste des retraits (et dépôts) */
export default function MovementsPage() {
  const { movements, computed, saveMovement, deleteMovement, syncing, mode } = useTrades();
  const { settings } = useSettings();
  const toast = useToast();
  const accounts = settings.accounts;

  const empty = () => ({ id: '', kind: 'withdrawal' as Kind, date: nowLocalInput(), accountId: accounts[0].id, amount: '', note: '' });
  const [form, setForm] = useState(empty);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const editing = !!form.id;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseDecimal(form.amount);
    if (!amount || amount <= 0) return toast('Indiquez un montant positif.', 'error');
    if (!form.date) return toast('Indiquez la date.', 'error');
    const old = movements.find((m) => m.id === form.id);
    const m: Movement = {
      ...(old ?? {}),
      id: form.id || `mv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      kind: form.kind,
      date: localInputToIso(form.date),
      accountId: form.accountId,
      amount: Math.round(amount * 100) / 100,
      note: form.note.trim(),
      createdAt: old?.createdAt ?? new Date().toISOString(),
    };
    try {
      await saveMovement(m);
      toast(`${m.kind === 'withdrawal' ? 'Retrait' : 'Dépôt'} de ${fmtEur(m.amount)} enregistré`, 'success');
      setForm(empty());
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const edit = (m: Movement) =>
    setForm({ id: m.id, kind: m.kind, date: isoToLocalInput(m.date), accountId: accountIdOf(m, accounts), amount: toInput(m.amount), note: m.note });

  const remove = async (id: string) => {
    try {
      await deleteMovement(id);
      toast('Supprimé', 'success');
      setConfirmId(null);
      if (form.id === id) setForm(empty());
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const sorted = useMemo(() => [...movements].sort((a, b) => b.date.localeCompare(a.date)), [movements]);
  const accountName = (m: Movement) => accounts.find((a) => a.id === accountIdOf(m, accounts))?.name ?? '';

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Retraits"
        subtitle={mode === 'local' ? 'Mode démo : enregistré dans ce navigateur uniquement' : 'Enregistrés dans votre repo privé · le capital se met à jour'}
      />
      <LoadState>
        {/* Résumé par compte */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a) => {
            const c = currentCapital(computed, accounts, [a.id], movements);
            return (
              <div key={a.id} className="glass p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-title/60">{a.name}</div>
                <div className="num mt-1 text-xl font-semibold text-gold">{fmtEur(c.current)}</div>
                <div className="mt-1 space-y-0.5 text-xs text-white/55">
                  <div>
                    Sans retraits : <span className="num text-white/80">{fmtEur(c.withoutWithdrawals)}</span>
                  </div>
                  <div>
                    Retraits : <span className="num text-withdraw">{fmtEur(-c.withdrawals)}</span>
                    {c.deposits > 0 && (
                      <>
                        {' '}
                        · Dépôts : <span className="num text-gain">{fmtEur(c.deposits, true)}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Formulaire */}
        <GlassCard title={editing ? 'Modifier le mouvement' : 'Nouveau retrait'}>
          <form onSubmit={submit} className="space-y-4">
            <div className="flex [&>div]:w-full">
              <Segmented
                size="lg"
                ariaLabel="Type"
                value={form.kind}
                onChange={(v) => setForm((f) => ({ ...f, kind: v }))}
                options={[
                  { value: 'withdrawal', label: '↑ Retrait' },
                  { value: 'deposit', label: '↓ Dépôt' },
                ]}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="label">Montant (€)</span>
                <input
                  className="field num"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                  autoFocus={!editing}
                />
              </label>
              <label className="block">
                <span className="label">Date (heure de Paris)</span>
                <input type="datetime-local" className="field" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
              </label>
              <label className="block">
                <span className="label">Compte</span>
                <select className="field" value={form.accountId} onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="label">Note (facultatif)</span>
              <input className="field" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="ex. retrait mensuel, frais…" />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              {editing && (
                <button type="button" className="btn-ghost" onClick={() => setForm(empty())}>
                  Annuler
                </button>
              )}
              <button type="submit" className="btn-gold" disabled={syncing}>
                <Icon name="check" size={16} /> {editing ? 'Enregistrer les modifications' : form.kind === 'withdrawal' ? 'Enregistrer le retrait' : 'Enregistrer le dépôt'}
              </button>
            </div>
          </form>
        </GlassCard>

        {/* Historique */}
        <GlassCard title={`Historique (${movements.length})`}>
          {sorted.length === 0 ? (
            <p className="py-6 text-center text-sm text-white/40">Aucun retrait pour l'instant.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {sorted.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className={`chip ${m.kind === 'withdrawal' ? 'border-withdraw/50 bg-withdraw/10 text-withdraw' : 'border-gain/40 text-gain'}`}>
                    {m.kind === 'withdrawal' ? 'Retrait' : 'Dépôt'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`num font-semibold ${m.kind === 'withdrawal' ? 'text-withdraw' : 'text-gain'}`}>
                      {m.kind === 'withdrawal' ? '−' : '+'}
                      {fmtEur(m.amount)}
                    </div>
                    <div className="truncate text-xs text-white/50">
                      {fmtDateTime(m.date)}
                      {accounts.length > 1 && ` · ${accountName(m)}`}
                      {m.note && ` · ${m.note}`}
                    </div>
                  </div>
                  {confirmId === m.id ? (
                    <div className="flex gap-2">
                      <button className="btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => setConfirmId(null)}>
                        Annuler
                      </button>
                      <button className="btn-danger !px-3 !py-1.5 !text-xs" onClick={() => void remove(m.id)}>
                        Supprimer
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      <button className="btn-ghost !p-2" onClick={() => edit(m)} aria-label="Modifier">
                        <Icon name="edit" size={15} />
                      </button>
                      <button className="btn-danger !p-2" onClick={() => setConfirmId(m.id)} aria-label="Supprimer">
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </LoadState>
    </div>
  );
}
