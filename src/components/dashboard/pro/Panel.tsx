import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { useReducedMotion } from '../../../hooks/useReducedMotion';

/** Bloc compact du tableau de bord (titre court, info au survol) */
export function Panel({
  title,
  info,
  action,
  children,
  className = '',
  bodyClassName = '',
  delay = 0,
}: {
  title?: ReactNode;
  info?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.section
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`glass data-scale flex min-w-0 flex-col p-[0.8em] ${className}`}
    >
      {(title || action) && (
        <header className="mb-[0.5em] flex items-center justify-between gap-2 border-b border-white/[0.06] pb-[0.45em]">
          <h2 className="flex items-center gap-1.5 text-[0.8em] font-semibold text-title/90">
            {title}
            {info && (
              <span className="cursor-help text-white/35" title={info} aria-label={info}>
                ⓘ
              </span>
            )}
          </h2>
          {action}
        </header>
      )}
      <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </motion.section>
  );
}
