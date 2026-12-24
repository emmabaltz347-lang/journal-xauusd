import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { useFilters } from '../../../hooks/useFilters';
import { useAccountScope, useStats } from '../../../hooks/useStats';
import { useTrades } from '../../../hooks/useTrades';
import { useSettings } from '../../../hooks/useSettings';
import { useReducedMotion } from '../../../hooks/useReducedMotion';
import { accountIdOf, capitalAt, currentCapital, movementTotals } from '../../../lib/calc/accounts';
import { parisDayKey } from '../../../lib/calc/calendar';
import { dailySeries, dayWinrate, durationScatter, positiveWeeksShare, timeScatter, tradingScore, type DayPoint } from '../../../lib/calc/daily';
import { fmtCompactR, fmtDate, fmtEur, fmtPF, fmtPct, fmtR, fmtTime, resultClass } from '../../../lib/format';
import { CalendarCard } from '../CalendarCard';
import { HourChart, RDistributionChart, WeekdayChart } from '../BarCharts';
import { CountUp } from '../KpiCard';
import { EmptyChart, GlassTooltip, SignedBar, axisProps, useChartColors } from '../chartParts';
import { DirectionBadge } from '../../trades/TradeDetailModal';
import { Panel } from './Panel';
import { Ring, SemiGauge, WinLossBar } from './Gauges';

export type Unit = 'R' | 'EUR';

const eurCompact = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 });
const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const fmtMinutes = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.round((m / 60) * 10) / 10} h`.replace('.', ',') : `${Math.round((m / 1440) * 10) / 10} j`.replace('.', ','));

function Tile({ label, info, children, visual }: { label: string; info?: string; children: React.ReactNode; visual?: React.ReactNode }) {
  return (
    <div className="glass data-scale flex min-w-0 flex-col overflow-hidden p-[0.85em]" title={info}>
      <div className="text-[0.68em] font-medium uppercase leading-tight tracking-wider text-title/60">{label}</div>
      <div className="mt-[0.35em] flex flex-1 items-center justify-between gap-2">
        <div className="min-w-0 whitespace-nowrap text-[1.35em] font-semibold leading-tight">{children}</div>
        {visual}
      </div>
    </div>
  );
}

export function ProDashboard({ unit }: { unit: Unit }) {
  const C = useChartColors();
  const reduced = useReducedMotion();
  const navigate = useNavigate();
  const { filtered } = useFilters();
  const { computed, movements } = useTrades();
  const { settings } = useSettings();
  const scope = useAccountScope();
  const { stats: s, startCapital, grossGainEur, grossLossEur } = useStats();
  const isR = unit === 'R';

  const capital = currentCapital(computed, settings.accounts, scope, movements);

  // Évolution du capital (comptes concernés, tous les trades) : avec et sans retraits
  const capitalSeries = useMemo(() => {
    const accs = settings.accounts;
    const inScope = computed.filter((t) => t.closed && scope.includes(t.accountId));
    const moves = movements.filter((m) => scope.includes(accountIdOf(m, accs)));
    const dates = [...new Set([...inScope.map((t) => parisDayKey(t.entryAt)), ...moves.map((m) => parisDayKey(m.date))])].sort();
    if (!dates.length) return [];
    const endOfDay = (d: string) => Date.parse(`${d}T23:59:59+01:00`);
    const first = new Date(Date.parse(`${dates[0]}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
    return [first, ...dates].map((date) => {
      const at = endOfDay(date);
      const cap = capitalAt(computed, accs, scope, at, movements);
      const { withdrawals, deposits } = movementTotals(movements, accs, scope, at);
      return { date, capital: cap, sans: Math.round((cap + withdrawals - deposits) * 100) / 100, withdrawals };
    });
  }, [computed, movements, settings.accounts, scope]);
  const withdrawalDays = useMemo(() => {
    const accs = settings.accounts;
    return [...new Set(movements.filter((m) => m.kind === 'withdrawal' && scope.includes(accountIdOf(m, accs))).map((m) => parisDayKey(m.date)))];
  }, [computed, movements, settings.accounts, scope]);
  const hasMoves = capital.withdrawals > 0 || capital.deposits > 0;
  const days = useMemo(() => dailySeries(filtered, startCapital), [filtered, startCapital]);
  const dw = dayWinrate(days);
  const score = useMemo(() => tradingScore(s, positiveWeeksShare(days)), [s, days]);
  const times = useMemo(() => timeScatter(filtered), [filtered]);
  const durations = useMemo(() => durationScatter(filtered), [filtered]);
  const recent = useMemo(() => [...filtered].filter((t) => t.closed).sort((a, b) => b.entryAt.localeCompare(a.entryAt)).slice(0, 40), [filtered]);
  const disc = filtered.filter((t) => t.discipline != null);
  const avgDisc = disc.length ? disc.reduce((a, t) => a + (t.discipline ?? 0), 0) / disc.length : null;
  const ratio = s.avgLossR ? s.avgWinR / Math.abs(s.avgLossR) : 0;
  const gainsR = filtered.filter((t) => t.closed && t.r > 0).reduce((a, t) => a + t.r, 0);
  const lossesR = -filtered.filter((t) => t.closed && t.r < 0).reduce((a, t) => a + t.r, 0);

  const val = (r: number, eur: number) => (isR ? r : eur);
  const fmtVal = (n: number) => (isR ? fmtR(n) : fmtEur(n, true));
  const fmtAxis = (n: number) => (isR ? fmtCompactR(n) : eurCompact.format(n));
  const key = (k: 'cum' | 'day' | 'dd') => (k === 'cum' ? (isR ? 'cumR' : 'cumPnl') : k === 'day' ? (isR ? 'r' : 'pnl') : isR ? 'ddR' : 'ddPnl');
  const H = 'h-[15em]';

  const dayTooltip = ({ active, payload }: { active?: boolean; payload?: { payload?: unknown }[] }) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload as DayPoint;
    return (
      <GlassTooltip
        title={fmtDate(`${d.date}T12:00:00Z`)}
        rows={[
          { label: 'Jour', value: fmtVal(val(d.r, d.pnl)), color: val(d.r, d.pnl) >= 0 ? C.gain : C.loss },
          { label: 'Cumul', value: fmtVal(val(d.cumR, d.cumPnl)), color: C.gold },
          { label: 'Trades', value: d.count },
        ]}
      />
    );
  };

  return (
    <div className="space-y-3">
      {/* 1. Indicateurs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Résultat net" info="Somme des R des trades affichés (filtres appliqués)">
          <CountUp value={s.totalR} format={(n) => fmtR(n)} className={resultClass(s.totalR)} />
          <div className={`num text-[0.55em] font-normal ${resultClass(s.totalEur)}`}>{fmtEur(s.totalEur, true)}</div>
        </Tile>
        <Tile label="Capital" info="Capital de départ + gains cumulés − retraits + dépôts. « Sans retraits » = capital actuel + total des retraits − dépôts.">
          <CountUp value={capital.current} format={(n) => fmtEur(n)} className="text-gold" />
          <div className="num text-[0.55em] font-normal text-white/50">
            {hasMoves ? (
              <>
                sans retraits <span className="text-white/80">{fmtEur(capital.withoutWithdrawals)}</span>
              </>
            ) : (
              <>départ {fmtEur(capital.start)}</>
            )}
          </div>
        </Tile>
        <Tile
          label="Winrate trades"
          info="Trades gagnants / trades clôturés"
          visual={<SemiGauge parts={[{ value: s.wins, color: C.gain }, { value: s.breakeven, color: 'rgb(255 255 255 / 0.45)' }, { value: s.losses, color: C.loss }]} labels={[s.wins, s.breakeven, s.losses]} />}
        >
          <CountUp value={s.winrate} format={(n) => fmtPct(n)} />
        </Tile>
        <Tile label="Profit factor" info="Somme des R gagnés / somme des R perdus" visual={<Ring gain={gainsR} loss={lossesR} gainColor={C.gain} lossColor={C.loss} />}>
          <CountUp value={s.profitFactor} format={fmtPF} className={s.profitFactor >= 1 ? 'text-gain' : 'text-loss'} />
        </Tile>
        <Tile
          label="Winrate jours"
          info="Jours terminés en gain / jours tradés"
          visual={<SemiGauge parts={[{ value: dw.winning, color: C.gain }, { value: dw.flat, color: 'rgb(255 255 255 / 0.45)' }, { value: dw.losing, color: C.loss }]} labels={[dw.winning, dw.flat, dw.losing]} />}
        >
          <CountUp value={dw.rate} format={(n) => fmtPct(n)} />
        </Tile>
        <Tile
          label="Gain / perte moyen"
          info="Gain moyen des trades gagnants / perte moyenne des perdants (en R)"
          visual={
            <div className="w-[48%] min-w-0 shrink">
              <WinLossBar win={s.avgWinR} loss={Math.abs(s.avgLossR)} gainColor={C.gain} lossColor={C.loss} winLabel={fmtR(s.avgWinR)} lossLabel={fmtR(s.avgLossR)} />
            </div>
          }
        >
          <span className="num">{ratio ? ratio.toFixed(2).replace('.', ',') : '—'}</span>
        </Tile>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Résultat en €" info="Gains et pertes en € des trades affichés">
          <CountUp value={s.totalEur} format={(n) => fmtEur(n, true)} className={resultClass(s.totalEur)} />
          <div className="num text-[0.5em] font-normal">
            <span className="text-gain">{fmtEur(grossGainEur, true)}</span> <span className="text-loss">{fmtEur(grossLossEur, true)}</span>
          </div>
        </Tile>
        <Tile label="Espérance" info="R moyen par trade">
          <CountUp value={s.expectancy} format={(n) => fmtR(n)} className={resultClass(s.expectancy)} />
        </Tile>
        <Tile label="Drawdown max" info="Plus forte baisse depuis un sommet">
          <CountUp value={-s.maxDrawdownR} format={(n) => (n === 0 ? '0,00 R' : fmtR(n))} className={s.maxDrawdownR ? 'text-loss' : ''} />
          <div className="num text-[0.55em] font-normal text-white/50">{fmtPct(-s.maxDrawdownPct)}</div>
        </Tile>
        <Tile label="Séries max" info="Plus longues séries gagnante et perdante">
          <span className="num text-gain">{s.longestWinStreak}</span>
          <span className="mx-1 text-white/30">·</span>
          <span className="num text-loss">{s.longestLossStreak}</span>
        </Tile>
        <Tile label="Trades" info="Trades clôturés (jours tradés)">
          <span className="num">{s.count}</span>
          <div className="num text-[0.55em] font-normal text-white/50">
            {dw.days} jour{dw.days > 1 ? 's' : ''}
          </div>
        </Tile>
        <Tile label="Discipline" info="Note moyenne de discipline (sur 5)">
          <span className="num text-gold">{avgDisc == null ? '—' : avgDisc.toFixed(1).replace('.', ',')}</span>
          <span className="text-[0.55em] font-normal text-white/50"> / 5</span>
        </Tile>
      </div>

      {/* 2. Score, cumul, résultat par jour */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel
          title="Score de trading"
          info="Moyenne de 6 critères notés sur 100 : winrate (60 % = 100), profit factor (2,5 = 100), gain/perte moyen (2,5 = 100), récupération = résultat / drawdown max (3 = 100), drawdown max (0 % = 100, 20 % = 0), régularité = part des semaines gagnantes."
          delay={0.05}
        >
          <div className={`${H} flex flex-col`}>
            <div className="min-h-0 flex-1">
              {s.count ? (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={score.axes} outerRadius="72%">
                    <PolarGrid stroke="rgb(255 255 255 / 0.1)" />
                    <PolarAngleAxis dataKey="label" tick={{ fill: 'rgb(var(--c-text) / 0.6)', fontSize: 10 }} />
                    <Radar dataKey="value" stroke={C.gold} fill={C.gold} fillOpacity={0.25} isAnimationActive={!reduced} />
                    <Tooltip
                      content={({ active, payload }) =>
                        active && payload?.length ? (
                          <GlassTooltip
                            title={(payload[0].payload as { label: string }).label}
                            rows={[
                              { label: 'Note', value: `${(payload[0].payload as { value: number }).value}/100`, color: C.gold },
                              { label: 'Valeur', value: (payload[0].payload as { raw: string }).raw },
                            ]}
                          />
                        ) : null
                      }
                    />
                  </RadarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </div>
            <div className="flex items-center gap-3 pt-1">
              <div>
                <div className="text-[0.65em] text-white/50">Votre score</div>
                <div className="num text-[1.3em] font-semibold text-gold">{score.score}</div>
              </div>
              <div className="flex-1">
                <div className="relative h-[0.45em] rounded-full" style={{ background: `linear-gradient(90deg, ${C.loss}, ${C.gold}, ${C.gain})` }}>
                  <span className="absolute -top-[0.25em] h-[0.95em] w-[0.25em] rounded-full bg-white shadow" style={{ left: `calc(${score.score}% - 0.125em)` }} />
                </div>
                <div className="num mt-0.5 flex justify-between text-[0.6em] text-white/35">
                  {[0, 20, 40, 60, 80, 100].map((n) => (
                    <span key={n}>{n}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Résultat cumulé par jour" info="Cumul des résultats, jour après jour" delay={0.08}>
          <div className={H}>
            {days.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={days} margin={{ top: 6, right: 14, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="proCum" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.gold} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={C.gold} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="date" {...axisProps} tickFormatter={dayLabel} minTickGap={28} />
                  <YAxis {...axisProps} width={isR ? 38 : 56} tickFormatter={fmtAxis} />
                  <ReferenceLine y={0} stroke="rgb(255 255 255 / 0.2)" />
                  <Tooltip content={dayTooltip} cursor={{ stroke: 'rgb(255 255 255 / 0.25)', strokeDasharray: '3 3' }} />
                  <Area type="monotone" dataKey={key('cum')} stroke={C.gold} strokeWidth={2} fill="url(#proCum)" isAnimationActive={!reduced} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
          </div>
        </Panel>

        <Panel title="Résultat net par jour" info="Somme des résultats de chaque jour tradé" delay={0.11}>
          <div className={H}>
            {days.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={days} margin={{ top: 6, right: 14, left: 0, bottom: 0 }} barCategoryGap="18%">
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="date" {...axisProps} tickFormatter={dayLabel} minTickGap={28} />
                  <YAxis {...axisProps} width={isR ? 38 : 56} tickFormatter={fmtAxis} />
                  <ReferenceLine y={0} stroke="rgb(255 255 255 / 0.25)" />
                  <Tooltip content={dayTooltip} cursor={{ fill: 'rgb(255 255 255 / 0.05)' }} />
                  <Bar dataKey={key('day')} isAnimationActive={!reduced} shape={<SignedBar colors={C} />} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
          </div>
        </Panel>
      </div>

      {/* 3. Derniers trades + capital | calendrier */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="grid gap-3">
          <Panel title="Derniers trades" info="Cliquer sur un trade pour ouvrir son détail" delay={0.14}>
            <div className="h-[13em] overflow-y-auto">
              {recent.length ? (
                <table className="w-full text-[0.78em]">
                  <thead className="sticky top-0 bg-night-800/95 backdrop-blur">
                    <tr className="text-left text-[0.85em] uppercase tracking-wider text-title/50">
                      <th className="py-1.5 font-medium">Date</th>
                      <th className="py-1.5 font-medium">Sens</th>
                      <th className="py-1.5 text-right font-medium">R</th>
                      <th className="py-1.5 text-right font-medium">€</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((t) => (
                      <tr key={t.id} onClick={() => navigate(`/trades/${t.id}`)} className="cursor-pointer border-t border-white/[0.05] hover:bg-white/[0.05]">
                        <td className="num py-1.5 text-white/75">
                          {fmtDate(t.entryAt)} <span className="text-white/40">{fmtTime(t.entryAt)}</span>
                        </td>
                        <td className="py-1.5">
                          <DirectionBadge d={t.direction} />
                        </td>
                        <td className={`num py-1.5 text-right font-semibold ${resultClass(t.r)}`}>{fmtR(t.r)}</td>
                        <td className={`num py-1.5 text-right ${resultClass(t.pnlEur)}`}>{fmtEur(t.pnlEur, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <EmptyChart text="Aucun trade clôturé" />
              )}
            </div>
          </Panel>
          <Panel
            title="Évolution du capital"
            info="Capital en fin de journée des comptes concernés. La courbe en pointillés montre le capital sans les retraits (et sans les dépôts)."
            action={
              <button type="button" onClick={() => navigate('/retraits')} className="chip hover:border-gold/50 hover:text-gold">
                + Retrait
              </button>
            }
            delay={0.17}
          >
            <div className="h-[11em]">
              {capitalSeries.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={capitalSeries} margin={{ top: 6, right: 14, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="proCap" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C.gain} stopOpacity={0.3} />
                        <stop offset="100%" stopColor={C.gain} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="date" {...axisProps} tickFormatter={dayLabel} minTickGap={28} />
                    <YAxis {...axisProps} width={56} domain={['auto', 'auto']} tickFormatter={(n) => eurCompact.format(n)} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const p = payload[0].payload as { date: string; capital: number; sans: number; withdrawals: number };
                        return (
                          <GlassTooltip
                            title={fmtDate(`${p.date}T12:00:00Z`)}
                            rows={[
                              { label: 'Capital', value: fmtEur(p.capital), color: C.gain },
                              ...(hasMoves ? [{ label: 'Sans retraits', value: fmtEur(p.sans), color: C.gold }] : []),
                              ...(p.withdrawals ? [{ label: 'Retraits cumulés', value: fmtEur(-p.withdrawals), color: C.withdraw }] : []),
                            ]}
                          />
                        );
                      }}
                    />
                    {withdrawalDays.map((d) => (
                      <ReferenceLine key={d} x={d} stroke={C.withdraw} strokeDasharray="3 3" strokeOpacity={0.8} />
                    ))}
                    {hasMoves && (
                      <Area type="monotone" dataKey="sans" stroke={C.gold} strokeWidth={1.5} strokeDasharray="5 4" fill="none" isAnimationActive={!reduced} />
                    )}
                    <Area type="monotone" dataKey="capital" stroke={C.gain} strokeWidth={2} fill="url(#proCap)" isAnimationActive={!reduced} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </div>
            {hasMoves && (
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[0.7em] text-white/55">
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded" style={{ background: C.gain }} /> Capital
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: C.gold }} /> Sans retraits
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-0 border-l-2 border-dashed" style={{ borderColor: C.withdraw }} /> Retraits :{' '}
                  <span className="num text-withdraw">{fmtEur(-capital.withdrawals)}</span>
                </span>
              </div>
            )}
          </Panel>
        </div>
        <div className="lg:col-span-2">
          <CalendarCard />
        </div>
      </div>

      {/* 4. Drawdown, heure, durée */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Drawdown" info="Écart avec le plus haut du résultat cumulé, jour après jour" delay={0.2}>
          <div className={H}>
            {days.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={days} margin={{ top: 6, right: 14, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="proDd" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.loss} stopOpacity={0.05} />
                      <stop offset="100%" stopColor={C.loss} stopOpacity={0.45} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="date" {...axisProps} tickFormatter={dayLabel} minTickGap={28} />
                  <YAxis {...axisProps} width={isR ? 38 : 56} tickFormatter={fmtAxis} />
                  <Tooltip
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <GlassTooltip
                          title={fmtDate(`${(payload[0].payload as DayPoint).date}T12:00:00Z`)}
                          rows={[{ label: 'Drawdown', value: fmtVal(val((payload[0].payload as DayPoint).ddR, (payload[0].payload as DayPoint).ddPnl)), color: C.loss }]}
                        />
                      ) : null
                    }
                  />
                  <Area type="linear" dataKey={key('dd')} stroke={C.loss} strokeWidth={1.5} fill="url(#proDd)" isAnimationActive={!reduced} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
          </div>
        </Panel>

        <ScatterPanel
          title="Performance selon l'heure d'entrée"
          info="Un point par trade : heure d'entrée (Paris) et résultat"
          points={times}
          isR={isR}
          fmtAxis={fmtAxis}
          fmtVal={fmtVal}
          xDomain={[0, 24]}
          xTicks={[0, 3, 6, 9, 12, 15, 18, 21, 24]}
          fmtX={(x) => `${String(Math.floor(x)).padStart(2, '0')}h${x % 1 ? String(Math.round((x % 1) * 60)).padStart(2, '0') : ''}`}
          fmtTick={(x) => `${x}h`}
          delay={0.23}
        />
        <ScatterPanel
          title="Performance selon la durée"
          info="Un point par trade ayant une heure de sortie : durée du trade (échelle logarithmique) et résultat"
          points={durations}
          isR={isR}
          fmtAxis={fmtAxis}
          fmtVal={fmtVal}
          log
          xTicks={durationTicks(durations.map((p) => p.x))}
          fmtX={fmtMinutes}
          fmtTick={fmtMinutes}
          delay={0.26}
          empty="Renseignez l'heure de sortie des trades pour voir ce graphique"
        />
      </div>

      {/* 5. Répartitions */}
      <div className="grid gap-3 lg:grid-cols-3">
        <RDistributionChart />
        <WeekdayChart />
        <HourChart />
      </div>
    </div>
  );
}

/** Graduations lisibles pour l'axe des durées (échelle logarithmique) */
function durationTicks(xs: number[]): number[] | undefined {
  if (!xs.length) return undefined;
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  const all = [1, 2, 5, 10, 15, 30, 60, 120, 240, 480, 1440, 2880, 10080];
  const ticks = all.filter((t) => t >= min / 1.5 && t <= max * 1.5);
  return ticks.length >= 2 ? ticks : [min, max];
}

function ScatterPanel({
  title,
  info,
  points,
  isR,
  fmtAxis,
  fmtVal,
  xDomain,
  xTicks,
  fmtX,
  fmtTick,
  log,
  delay,
  empty,
}: {
  title: string;
  info: string;
  points: { id: string; x: number; r: number; pnl: number }[];
  isR: boolean;
  fmtAxis: (n: number) => string;
  fmtVal: (n: number) => string;
  xDomain?: [number, number];
  xTicks?: number[];
  fmtX: (x: number) => string;
  fmtTick: (x: number) => string;
  log?: boolean;
  delay: number;
  empty?: string;
}) {
  const C = useChartColors();
  const reduced = useReducedMotion();
  const data = points.map((p) => ({ ...p, y: isR ? p.r : p.pnl }));
  return (
    <Panel title={title} info={info} delay={delay}>
      <div className="h-[15em]">
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid />
              <XAxis
                type="number"
                dataKey="x"
                {...axisProps}
                scale={log ? 'log' : 'auto'}
                domain={xDomain ?? (log && xTicks ? [Math.min(xTicks[0], ...data.map((p) => p.x)), Math.max(xTicks[xTicks.length - 1], ...data.map((p) => p.x))] : ['auto', 'auto'])}
                ticks={xTicks}
                tickFormatter={fmtTick}
                allowDataOverflow={!!xDomain}
                interval={0}
              />
              <YAxis type="number" dataKey="y" {...axisProps} width={isR ? 38 : 56} tickFormatter={fmtAxis} />
              <ZAxis range={[36, 36]} />
              <ReferenceLine y={0} stroke="rgb(255 255 255 / 0.25)" />
              <Tooltip
                cursor={{ strokeDasharray: '3 3', stroke: 'rgb(255 255 255 / 0.2)' }}
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <GlassTooltip
                      rows={[
                        { label: log ? 'Durée' : 'Heure', value: fmtX((payload[0].payload as { x: number }).x) },
                        { label: 'Résultat', value: fmtVal((payload[0].payload as { y: number }).y), color: (payload[0].payload as { y: number }).y >= 0 ? C.gain : C.loss },
                      ]}
                    />
                  ) : null
                }
              />
              <Scatter data={data} isAnimationActive={!reduced}>
                {data.map((p) => (
                  <Cell key={p.id} fill={p.y > 0 ? C.gain : p.y < 0 ? C.loss : 'rgb(255 255 255 / 0.5)'} stroke={C.bg} strokeWidth={1.5} />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart text={empty} />
        )}
      </div>
    </Panel>
  );
}
