/** Petits visuels des indicateurs : demi-jauge à segments, anneau, barre gain/perte */

const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
};
function arc(cx: number, cy: number, r: number, from: number, to: number) {
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  const large = Math.abs(from - to) > 180 ? 1 : 0;
  return `M${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2}`;
}

/** Demi-jauge : segments proportionnels (ex. gagnants / équilibre / perdants), de gauche à droite */
export function SemiGauge({ parts, labels }: { parts: { value: number; color: string }[]; labels?: (string | number)[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const cx = 40;
  const cy = 38;
  const r = 30;
  let start = 180;
  const gap = total ? 3 : 0;
  return (
    <svg viewBox="0 0 80 48" className="h-[2.7em] w-[4.5em] shrink-0" aria-hidden>
      <path d={arc(cx, cy, r, 180, 0)} stroke="rgb(255 255 255 / 0.08)" strokeWidth={7} fill="none" strokeLinecap="round" />
      {total > 0 &&
        parts.map((p, i) => {
          if (!p.value) return null;
          const span = (p.value / total) * 180;
          const from = start - (i ? gap / 2 : 0);
          const to = start - span + (i < parts.length - 1 ? gap / 2 : 0);
          start -= span;
          return to < from ? <path key={i} d={arc(cx, cy, r, from, to)} stroke={p.color} strokeWidth={7} fill="none" strokeLinecap="round" /> : null;
        })}
      {labels?.map((l, i) => (
        <text key={i} x={[12, 40, 68][i]} y={47} textAnchor="middle" fontSize="8.5" fill={parts[i]?.color} className="num">
          {l}
        </text>
      ))}
    </svg>
  );
}

/** Anneau : part des gains (couleur gain) et des pertes (couleur perte) */
export function Ring({ gain, loss, gainColor, lossColor }: { gain: number; loss: number; gainColor: string; lossColor: string }) {
  const total = gain + loss;
  const c = 2 * Math.PI * 15;
  const g = total ? (gain / total) * c : 0;
  return (
    <svg viewBox="0 0 40 40" className="h-[2.8em] w-[2.8em] shrink-0 -rotate-90" aria-hidden>
      <circle cx="20" cy="20" r="15" fill="none" stroke={total ? lossColor : 'rgb(255 255 255 / 0.08)'} strokeWidth="6" />
      {total > 0 && <circle cx="20" cy="20" r="15" fill="none" stroke={gainColor} strokeWidth="6" strokeDasharray={`${g} ${c - g}`} />}
    </svg>
  );
}

/** Barre horizontale gain moyen / perte moyenne */
export function WinLossBar({ win, loss, gainColor, lossColor, winLabel, lossLabel }: { win: number; loss: number; gainColor: string; lossColor: string; winLabel: string; lossLabel: string }) {
  const total = win + loss;
  const w = total ? (win / total) * 100 : 50;
  return (
    <div className="w-full min-w-0">
      <div className="flex h-[0.4em] overflow-hidden rounded-full bg-white/[0.08]">
        <div style={{ width: `${w}%`, background: gainColor }} />
        <div className="ml-[2px] flex-1" style={{ background: total ? lossColor : undefined }} />
      </div>
      <div className="num mt-[0.3em] flex justify-between gap-1 whitespace-nowrap text-[0.62em]">
        <span style={{ color: gainColor }}>{winLabel}</span>
        <span style={{ color: lossColor }}>{lossLabel}</span>
      </div>
    </div>
  );
}
