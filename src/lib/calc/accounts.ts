import type { Account, ComputedTrade, Movement, Trade } from '../../types/trade';

export const DEFAULT_ACCOUNT_ID = 'principal';

export function defaultAccounts(startingCapital = 10000, defaultRiskPercent = 1): Account[] {
  return [{ id: DEFAULT_ACCOUNT_ID, name: 'Compte principal', startingCapital, defaultRiskPercent }];
}

/** Compte d'un trade : celui enregistré s'il existe encore, sinon le premier compte */
export function accountIdOf(t: Pick<Trade, 'accountId'>, accounts: Account[]): string {
  const id = t.accountId;
  if (id && accounts.some((a) => a.id === id)) return id;
  return accounts[0]?.id ?? DEFAULT_ACCOUNT_ID;
}

/** Nouveau compte : reprend les réglages du compte de référence (capital et % de risque) */
export function newAccount(accounts: Account[], from?: Account): Account {
  const ref = from ?? accounts[0];
  let n = accounts.length + 1;
  const names = new Set(accounts.map((a) => a.name));
  while (names.has(`Compte ${n}`)) n++;
  return {
    id: `cpt_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    name: `Compte ${n}`,
    startingCapital: ref?.startingCapital ?? 10000,
    defaultRiskPercent: ref?.defaultRiskPercent ?? 1,
  };
}

/**
 * Capital cumulé des comptes `ids` juste avant la date `at`
 * (capital de départ + résultats des trades antérieurs de chaque compte).
 */
export function capitalAt(computed: ComputedTrade[], accounts: Account[], ids: string[], at: number, movements: Movement[] = []): number {
  let total = 0;
  for (const id of ids) {
    const acc = accounts.find((a) => a.id === id);
    if (!acc) continue;
    let cap = acc.startingCapital;
    let lastTrade = Number.NEGATIVE_INFINITY;
    for (const t of computed) {
      const ts = new Date(t.entryAt).getTime();
      if (t.accountId === id && ts < at) {
        cap = t.capitalAfter; // inclut déjà les mouvements antérieurs à ce trade
        lastTrade = ts;
      }
    }
    // mouvements postérieurs au dernier trade (et antérieurs à `at`)
    for (const m of movements) {
      const ms = Date.parse(m.date);
      if (accountIdOf(m, accounts) === id && ms > lastTrade && ms < at) cap += m.kind === 'withdrawal' ? -m.amount : m.amount;
    }
    total += cap;
  }
  return Math.round(total * 100) / 100;
}

/** Total des retraits et des dépôts des comptes `ids` (jusqu'à `at`) */
export function movementTotals(movements: Movement[], accounts: Account[], ids: string[], at = Number.POSITIVE_INFINITY) {
  let withdrawals = 0;
  let deposits = 0;
  for (const m of movements) {
    if (!ids.includes(accountIdOf(m, accounts)) || Date.parse(m.date) >= at) continue;
    if (m.kind === 'withdrawal') withdrawals += m.amount;
    else deposits += m.amount;
  }
  return { withdrawals: Math.round(withdrawals * 100) / 100, deposits: Math.round(deposits * 100) / 100 };
}

/**
 * Capital actuel (après retraits), capital de départ et capital « sans retraits »
 * (= capital actuel + retraits − dépôts : ce que serait le compte si rien n'avait été retiré).
 */
export function currentCapital(computed: ComputedTrade[], accounts: Account[], ids: string[], movements: Movement[] = []) {
  const start = accounts.filter((a) => ids.includes(a.id)).reduce((s, a) => s + a.startingCapital, 0);
  const current = capitalAt(computed, accounts, ids, Number.POSITIVE_INFINITY, movements);
  const { withdrawals, deposits } = movementTotals(movements, accounts, ids);
  return { start, current, withdrawals, deposits, withoutWithdrawals: Math.round((current + withdrawals - deposits) * 100) / 100 };
}
