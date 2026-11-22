import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { useCountUp } from '../../hooks/useCountUp';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export function CountUp({ value, format, className = '' }: { value: number; format: (n: number) => string; className?: string }) {
  const v = useCountUp(value);
  return <span className={`num ${className}`}>{format(Number.isFinite(value) ? v : value)}</span>;
}

export function KpiCard({
  label,
  children,
  sub,
  className = '',
  index = 0,
  hint,
}: {
  label: string;
  children: ReactNode;
  sub?: ReactNode;
  className?: string;
  index?: number;
  hint?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className={`glass data-scale relative overflow-hidden p-[1em] md:p-[1.25em] ${className}`}
      title={hint}
    >
      <div className="text-[0.6875em] font-medium uppercase tracking-wider text-title/60">{label}</div>
      <div className="mt-[0.5em] text-[1.5em] font-semibold leading-tight md:text-[1.7em]">{children}</div>
      {sub && <div className="mt-[0.375em] text-[0.75em] text-white/50">{sub}</div>}
    </motion.div>
  );
}
