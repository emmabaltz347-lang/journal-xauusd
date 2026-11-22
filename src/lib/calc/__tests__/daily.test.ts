import { describe, expect, it } from 'vitest';
import { dailySeries, dayWinrate, durationScatter, positiveWeeksShare, timeScatter, tradingScore } from '../daily';
import { computeStats } from '../stats';
import { computeTrades } from '../trade';
import { mkTrade } from './fixtures';

const trades = computeTrades(
  [
    mkTrade({ entryAt: '2026-11-02T09:00:00+01:00', exitAt: '2026-11-02T10:30:00+01:00' }), // +2
    mkTrade({ entryAt: '2026-11-02T14:15:00+01:00', exitPrice: 2647 }), // -1
    mkTrade({ entryAt: '2026-11-03T10:00:00+01:00', exitPrice: 2647 }), // -1
    mkTrade({ entryAt: '2026-11-10T10:00:00+01:00' }), // +2
  ],
  10000,
);

describe('séries journalières', () => {
  const d = dailySeries(trades, 10000);
  it('regroupe par jour avec cumul et drawdown', () => {
    expect(d.map((x) => [x.date, x.r, x.cumR, x.ddR])).toEqual([
      ['2026-11-02', 1, 1, 0],
      ['2026-11-03', -1, 0, -1],
      ['2026-11-10', 2, 2, 0],
    ]);
    expect(d.at(-1)!.capital).toBeCloseTo(trades.at(-1)!.capitalAfter, 2);
  });
  it('winrate des jours', () => expect(dayWinrate(d)).toMatchObject({ days: 3, winning: 2, losing: 1, flat: 0 }));
  it('semaines gagnantes', () => expect(positiveWeeksShare(d)).toBe(0.5));
});

describe('nuages de points', () => {
  it('heure d’entrée (Paris)', () => expect(timeScatter(trades).map((p) => p.x)).toEqual([9, 14.25, 10, 10]));
  it('durée en minutes', () => expect(durationScatter(trades)).toEqual([expect.objectContaining({ x: 90, r: 2 })]));
});

describe('score de trading', () => {
  it('entre 0 et 100, six critères', () => {
    const s = computeStats(trades, 10000);
    const { score, axes } = tradingScore(s, 0.5);
    expect(axes).toHaveLength(6);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(100);
    expect(axes.find((a) => a.key === 'consistency')!.value).toBe(50);
  });
  it('aucun trade → 0', () => expect(tradingScore(computeStats([]), 0).score).toBe(0));
});
