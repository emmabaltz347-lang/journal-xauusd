import { describe, expect, it } from 'vitest';
import { capitalAt, currentCapital, movementTotals } from '../accounts';
import { computeTrades } from '../trade';
import { mkTrade } from './fixtures';
import type { Account, Movement } from '../../../types/trade';

const accounts: Account[] = [
  { id: 'principal', name: 'Compte principal', startingCapital: 10000, defaultRiskPercent: 1 },
  { id: 'b', name: 'B', startingCapital: 5000, defaultRiskPercent: 1 },
];
const mv = (p: Partial<Movement>): Movement => ({
  id: Math.random().toString(36),
  accountId: null,
  date: '2026-11-05T12:00:00+01:00',
  kind: 'withdrawal',
  amount: 1000,
  note: '',
  createdAt: 'x',
  ...p,
});

const trades = [
  mkTrade({ id: 'a', entryAt: '2026-11-03T09:00:00+01:00' }), // +2R sur 10 000 → +200
  mkTrade({ id: 'c', entryAt: '2026-11-10T09:00:00+01:00' }), // +2R sur 9 200 (après retrait) → +184
];
const moves = [mv({ date: '2026-11-05T12:00:00+01:00', amount: 1000 }), mv({ date: '2026-11-20T12:00:00+01:00', amount: 500 }), mv({ accountId: 'b', kind: 'deposit', amount: 300 })];

describe('retraits et dépôts', () => {
  const c = computeTrades(trades, accounts, undefined, moves);
  it('le retrait réduit le capital des trades suivants', () => {
    expect(c[0].capitalAfter).toBe(10200);
    expect(c[1].capitalBefore).toBe(9200);
    expect(c[1].pnlEur).toBe(184);
  });
  it('capital actuel : retrait après le dernier trade pris en compte', () => {
    expect(capitalAt(c, accounts, ['principal'], Number.POSITIVE_INFINITY, moves)).toBe(9384 - 500);
    expect(capitalAt(c, accounts, ['principal'], Date.parse('2026-11-15T00:00:00Z'), moves)).toBe(9384);
  });
  it('capital sans retraits', () => {
    const cc = currentCapital(c, accounts, ['principal'], moves);
    expect(cc).toMatchObject({ start: 10000, current: 8884, withdrawals: 1500, deposits: 0, withoutWithdrawals: 10384 });
  });
  it('dépôt sur un autre compte', () => {
    const all = currentCapital(c, accounts, ['principal', 'b'], moves);
    expect(all.current).toBe(8884 + 5300);
    expect(movementTotals(moves, accounts, ['b'])).toEqual({ withdrawals: 0, deposits: 300 });
    expect(all.withoutWithdrawals).toBe(8884 + 5300 + 1500 - 300);
  });
  it('sans mouvement : identique à avant', () => {
    const plain = computeTrades(trades, accounts);
    expect(plain[1].capitalBefore).toBe(10200);
    expect(currentCapital(plain, accounts, ['principal']).withoutWithdrawals).toBe(currentCapital(plain, accounts, ['principal']).current);
  });
});

describe('échange (swap)', () => {
  it("compte dans le capital et les totaux, sans modifier le résultat du trade", async () => {
    const { computeStats } = await import('../stats');
    const t = [
      mkTrade({ id: 'x', entryAt: '2026-11-03T09:00:00+01:00', exchangeEur: -2.35 }), // +200 €, échange -2,35 €
      mkTrade({ id: 'y', entryAt: '2026-11-04T09:00:00+01:00' }),
    ];
    const c = computeTrades(t, accounts);
    expect(c[0].pnlEur).toBe(200);
    expect(c[0].netEur).toBe(197.65);
    expect(c[0].capitalAfter).toBe(10197.65);
    expect(c[1].capitalBefore).toBe(10197.65);
    expect(computeStats(c).totalEur).toBeCloseTo(197.65 + c[1].pnlEur, 2);
  });
});
