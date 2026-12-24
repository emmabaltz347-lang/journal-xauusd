import type { ComputedTrade } from '../../types/trade';
import { parisDayKey } from './calendar';
import { parisParts } from './paris';
import { round } from './trade';
import type { Stats } from './stats';

export interface DayPoint {
  date: string; // AAAA-MM-JJ (Paris)
  r: number;
  pnl: number;
  count: number;
  cumR: number;
  cumPnl: number;
  /** drawdown cumulé depuis le plus haut (≤ 0) */
  ddR: number;
  ddPnl: number;
  /** capital en fin de journée (comptes concernés) */
  capital: number;
}

/** Résultats jour par jour (trades clôturés, heure de Paris), avec cumul et drawdown */
export function dailySeries(trades: ComputedTrade[], startCapital = 0): DayPoint[] {
  const map = new Map<string, { r: number; pnl: number; count: number }>();
  for (const t of trades) {
    if (!t.closed) continue;
    const k = parisDayKey(t.entryAt);
    const g = map.get(k) ?? { r: 0, pnl: 0, count: 0 };
    g.r += t.r;
    g.pnl += t.netEur;
    g.count++;
    map.set(k, g);
  }
  let cumR = 0;
  let cumPnl = 0;
  let peakR = 0;
  let peakPnl = 0;
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, g]) => {
      cumR = round(cumR + g.r, 2);
      cumPnl = round(cumPnl + g.pnl, 2);
      peakR = Math.max(peakR, cumR);
      peakPnl = Math.max(peakPnl, cumPnl);
      return {
        date,
        r: round(g.r, 2),
        pnl: round(g.pnl, 2),
        count: g.count,
        cumR,
        cumPnl,
        ddR: round(cumR - peakR, 2),
        ddPnl: round(cumPnl - peakPnl, 2),
        capital: round(startCapital + cumPnl, 2),
      };
    });
}

export interface DayWin {
  days: number;
  winning: number;
  flat: number;
  losing: number;
  rate: number; // 0..1
}

export function dayWinrate(days: DayPoint[]): DayWin {
  const winning = days.filter((d) => d.r > 0).length;
  const losing = days.filter((d) => d.r < 0).length;
  return { days: days.length, winning, losing, flat: days.length - winning - losing, rate: days.length ? winning / days.length : 0 };
}

export interface ScatterPoint {
  id: string;
  x: number;
  r: number;
  pnl: number;
}

/** Résultat de chaque trade selon l'heure d'entrée (heure de Paris, en heures décimales) */
export function timeScatter(trades: ComputedTrade[]): ScatterPoint[] {
  return trades
    .filter((t) => t.closed)
    .map((t) => {
      const p = parisParts(t.entryAt);
      return { id: t.id, x: round(p.hour + p.minute / 60, 3), r: t.r, pnl: t.pnlEur };
    });
}

/** Résultat de chaque trade selon sa durée (minutes), pour les trades avec heure de sortie */
export function durationScatter(trades: ComputedTrade[]): ScatterPoint[] {
  return trades
    .filter((t) => t.closed && t.exitAt)
    .map((t) => ({ id: t.id, x: Math.max(1, Math.round((Date.parse(t.exitAt!) - Date.parse(t.entryAt)) / 60000)), r: t.r, pnl: t.pnlEur }))
    .filter((p) => p.x > 0);
}

export interface ScoreAxis {
  key: string;
  label: string;
  value: number; // 0..100
  raw: string;
}

const clamp100 = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Score de trading (0 à 100) : moyenne de six critères ramenés sur 100.
 * Repères : winrate 60 % = 100, profit factor 2,5 = 100, gain/perte moyen 2,5 = 100,
 * facteur de récupération 3 = 100, drawdown 0 % = 100 et 20 % = 0, régularité = part des semaines gagnantes.
 */
export function tradingScore(s: Stats, weeksPositiveShare: number): { score: number; axes: ScoreAxis[] } {
  const pf = Number.isFinite(s.profitFactor) ? s.profitFactor : s.count ? 3 : 0;
  const ratio = s.avgLossR ? s.avgWinR / Math.abs(s.avgLossR) : s.avgWinR ? 3 : 0;
  const recovery = s.maxDrawdownR ? s.totalR / s.maxDrawdownR : s.totalR > 0 ? 3 : 0;
  const axes: ScoreAxis[] = [
    { key: 'win', label: 'Winrate', value: clamp100((s.winrate / 0.6) * 100), raw: `${Math.round(s.winrate * 100)} %` },
    { key: 'pf', label: 'Profit factor', value: clamp100((pf / 2.5) * 100), raw: pf.toFixed(2).replace('.', ',') },
    { key: 'ratio', label: 'Gain / perte', value: clamp100((ratio / 2.5) * 100), raw: ratio.toFixed(2).replace('.', ',') },
    { key: 'recovery', label: 'Récupération', value: clamp100((recovery / 3) * 100), raw: recovery.toFixed(2).replace('.', ',') },
    { key: 'dd', label: 'Drawdown', value: clamp100(100 - (s.maxDrawdownPct / 0.2) * 100), raw: `${(s.maxDrawdownPct * 100).toFixed(1).replace('.', ',')} %` },
    { key: 'consistency', label: 'Régularité', value: clamp100(weeksPositiveShare * 100), raw: `${Math.round(weeksPositiveShare * 100)} % sem.` },
  ];
  if (!s.count) return { score: 0, axes: axes.map((a) => ({ ...a, value: 0 })) };
  return { score: Math.round(axes.reduce((a, x) => a + x.value, 0) / axes.length), axes };
}

/** Part des semaines (lundi → dimanche, Paris) terminées en gain */
export function positiveWeeksShare(days: DayPoint[]): number {
  const weeks = new Map<string, number>();
  for (const d of days) {
    const dt = new Date(`${d.date}T12:00:00Z`);
    const monday = new Date(dt.getTime() - ((dt.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
    weeks.set(monday, (weeks.get(monday) ?? 0) + d.r);
  }
  if (!weeks.size) return 0;
  return [...weeks.values()].filter((r) => r > 0).length / weeks.size;
}
