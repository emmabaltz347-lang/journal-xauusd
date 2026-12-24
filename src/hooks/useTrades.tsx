import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ComputedTrade, Movement, Trade } from '../types/trade';
import { computeTrades } from '../lib/calc/trade';
import {
  loadTrades,
  mutateTrades,
  parseTradesFile,
  removeScreenshot,
  uploadScreenshot,
} from '../lib/github/repository';
import { blobToDataUrl, type CompressedImage } from '../lib/image/compress';
import { clearLocalTrades, loadLocalMovements, loadLocalTrades, saveLocalMovements, saveLocalTrades } from '../lib/storage';
import { loadMovements, mutateMovements } from '../lib/github/repository';
import { mergeTrades } from '../lib/export/json';
import { useSettings } from './useSettings';

export type Mode = 'github' | 'local';
export type Status = 'loading' | 'ready' | 'error';

/** Modification d'image : nouvelle image compressée, suppression, ou inchangée (undefined) */
export type ImageChange = CompressedImage | 'remove' | undefined;

interface Ctx {
  mode: Mode;
  status: Status;
  error: string | null;
  syncing: boolean;
  trades: Trade[];
  computed: ComputedTrade[];
  saveTrade: (t: Trade, images: { before?: ImageChange; after?: ImageChange }) => Promise<void>;
  deleteTrade: (id: string) => Promise<void>;
  /** Retraits et dépôts */
  movements: Movement[];
  saveMovement: (m: Movement) => Promise<void>;
  deleteMovement: (id: string) => Promise<void>;
  /** Modifie plusieurs trades en un seul commit */
  updateMany: (ids: string[], patch: (t: Trade) => Trade) => Promise<void>;
  /** Supprime plusieurs trades (et leurs captures) en un seul commit */
  deleteMany: (ids: string[]) => Promise<void>;
  importTrades: (incoming: Trade[], replace: boolean) => Promise<void>;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  lastSync: Date | null;
  /** Trades saisis dans ce navigateur avant la connexion GitHub (hors démo) */
  localOnly: () => Promise<Trade[]>;
  resetDemo: () => Promise<void>;
}

const TradesContext = createContext<Ctx | null>(null);

async function fetchDemo(): Promise<Trade[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}demo-trades.json`, { cache: 'no-cache' });
  if (!res.ok) return [];
  return parseTradesFile(await res.text()).trades;
}

export function TradesProvider({ children }: { children: ReactNode }) {
  const { repo, settings } = useSettings();
  const mode: Mode = repo ? 'github' : 'local';
  const [trades, setTrades] = useState<Trade[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const tradesRef = useRef(trades);
  tradesRef.current = trades;

  const [movements, setMovements] = useState<Movement[]>([]);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const syncingRef = useRef(false);
  syncingRef.current = syncing;

  /** Charge les trades. `silent` : rafraîchissement en arrière-plan sans écran de chargement */
  const load = useCallback(
    async (silent: boolean) => {
      if (!silent) {
        setStatus('loading');
        setError(null);
      }
      try {
        if (repo) {
          const [fresh, moves] = await Promise.all([loadTrades(repo), loadMovements(repo)]);
          // on n'écrase pas une sauvegarde en cours
          if (!syncingRef.current) {
            setTrades(fresh);
            setMovements(moves);
          }
          setLastSync(new Date());
        } else {
          setTrades(loadLocalTrades() ?? (await fetchDemo()));
          setMovements(loadLocalMovements());
        }
        setStatus('ready');
        setError(null);
      } catch (e) {
        if (silent) return; // une erreur réseau passagère ne casse pas l'affichage
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    },
    [repo],
  );
  const reload = useCallback(() => load(false), [load]);
  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Synchronisation entre appareils : on relit GitHub quand l'app revient au premier plan
  // (iPhone, onglet réactivé) et toutes les 60 s tant qu'elle est ouverte.
  useEffect(() => {
    if (!repo) return;
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onVisible);
    const timer = window.setInterval(onVisible, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onVisible);
      window.clearInterval(timer);
    };
  }, [repo, refresh]);

  /** Applique une mutation, de façon optimiste, puis la persiste */
  const persist = useCallback(
    async (mutate: (t: Trade[]) => Trade[], message: string) => {
      const previous = tradesRef.current;
      setTrades(mutate(previous));
      setSyncing(true);
      try {
        if (repo) {
          const saved = await mutateTrades(repo, mutate, message);
          setTrades(saved);
          setLastSync(new Date());
        } else if (!saveLocalTrades(mutate(previous))) {
          throw new Error('Stockage local plein : configurez GitHub ou exportez en JSON.');
        }
      } catch (e) {
        setTrades(previous);
        throw e;
      } finally {
        setSyncing(false);
      }
    },
    [repo],
  );

  const storeImage = useCallback(
    async (tradeId: string, kind: 'avant' | 'apres', img: CompressedImage) =>
      repo ? uploadScreenshot(repo, tradeId, kind, img.blob, img.ext) : blobToDataUrl(img.blob),
    [repo],
  );

  const saveTrade = useCallback<Ctx['saveTrade']>(
    async (trade, images) => {
      const old = tradesRef.current.find((t) => t.id === trade.id);
      const next: Trade = { ...trade, screenshots: { ...trade.screenshots }, updatedAt: new Date().toISOString() };
      const obsolete: string[] = [];

      setSyncing(true);
      try {
        for (const [key, kind] of [
          ['before', 'avant'],
          ['after', 'apres'],
        ] as const) {
          const change = images[key];
          if (change === undefined) continue;
          const prev = old?.screenshots[key];
          if (prev && !prev.startsWith('data:')) obsolete.push(prev);
          next.screenshots[key] = change === 'remove' ? null : await storeImage(trade.id, kind, change);
        }
      } finally {
        setSyncing(false);
      }

      const verb = old ? '✏️ Modification' : '➕ Ajout';
      await persist(
        (list) => (list.some((t) => t.id === next.id) ? list.map((t) => (t.id === next.id ? next : t)) : [...list, next]),
        `${verb} du trade ${next.id}`,
      );
      if (repo) obsolete.forEach((p) => void removeScreenshot(repo, p).catch(() => {}));
    },
    [persist, repo, storeImage],
  );

  const deleteTrade = useCallback<Ctx['deleteTrade']>(
    async (id) => {
      const old = tradesRef.current.find((t) => t.id === id);
      await persist((list) => list.filter((t) => t.id !== id), `🗑️ Suppression du trade ${id}`);
      if (repo && old) {
        [old.screenshots.before, old.screenshots.after]
          .filter((p): p is string => !!p && !p.startsWith('data:'))
          .forEach((p) => void removeScreenshot(repo, p).catch(() => {}));
      }
    },
    [persist, repo],
  );

  const updateMany = useCallback<Ctx['updateMany']>(
    async (ids, patch) => {
      const set = new Set(ids);
      const now = new Date().toISOString();
      await persist(
        (list) => list.map((t) => (set.has(t.id) ? { ...patch(t), updatedAt: now } : t)),
        `✏️ Modification groupée de ${ids.length} trade${ids.length > 1 ? 's' : ''}`,
      );
    },
    [persist],
  );

  const deleteMany = useCallback<Ctx['deleteMany']>(
    async (ids) => {
      const set = new Set(ids);
      const removed = tradesRef.current.filter((t) => set.has(t.id));
      await persist((list) => list.filter((t) => !set.has(t.id)), `🗑️ Suppression de ${ids.length} trade${ids.length > 1 ? 's' : ''}`);
      if (repo) {
        removed
          .flatMap((t) => [t.screenshots.before, t.screenshots.after])
          .filter((p): p is string => !!p && !p.startsWith('data:'))
          .forEach((p) => void removeScreenshot(repo, p).catch(() => {}));
      }
    },
    [persist, repo],
  );

  const importTrades = useCallback<Ctx['importTrades']>(
    (incoming, replace) =>
      persist(
        (list) => (replace ? incoming : mergeTrades(list, incoming)),
        `📥 Import JSON (${incoming.length} trades${replace ? ', remplacement' : ''})`,
      ),
    [persist],
  );

  const localOnly = useCallback(async () => {
    const local = loadLocalTrades() ?? [];
    if (!local.length) return [];
    const demoIds = new Set((await fetchDemo().catch(() => [])).map((t) => t.id));
    return local.filter((t) => !demoIds.has(t.id));
  }, []);

  const resetDemo = useCallback(async () => {
    clearLocalTrades();
    await reload();
  }, [reload]);

  const calc = useMemo(
    () => ({ pipsPerDollar: settings.pipsPerDollar, contractSize: settings.contractSize, eurUsd: settings.eurUsd }),
    [settings.pipsPerDollar, settings.contractSize, settings.eurUsd],
  );
  const computed = useMemo(() => computeTrades(trades, settings.accounts, calc, movements), [trades, settings.accounts, calc, movements]);

  const movementsRef = useRef(movements);
  movementsRef.current = movements;
  const persistMovements = useCallback(
    async (mutate: (l: Movement[]) => Movement[], message: string) => {
      const previous = movementsRef.current;
      setMovements(mutate(previous));
      setSyncing(true);
      try {
        if (repo) setMovements(await mutateMovements(repo, mutate, message));
        else if (!saveLocalMovements(mutate(previous))) throw new Error('Stockage local plein.');
      } catch (e) {
        setMovements(previous);
        throw e;
      } finally {
        setSyncing(false);
      }
    },
    [repo],
  );
  const saveMovement = useCallback<Ctx['saveMovement']>(
    (m) => {
      const label = `${m.kind === 'withdrawal' ? '💸 Retrait' : '💶 Dépôt'} de ${m.amount} €`;
      return persistMovements((l) => (l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m]), label);
    },
    [persistMovements],
  );
  const deleteMovement = useCallback<Ctx['deleteMovement']>(
    (id) => persistMovements((l) => l.filter((x) => x.id !== id), '🗑️ Suppression d\'un retrait/dépôt'),
    [persistMovements],
  );

  const value = useMemo(
    () => ({ mode, status, error, syncing, trades, computed, saveTrade, deleteTrade, updateMany, deleteMany, importTrades, reload, refresh, lastSync, localOnly, resetDemo, movements, saveMovement, deleteMovement }),
    [mode, status, error, syncing, trades, computed, saveTrade, deleteTrade, updateMany, deleteMany, importTrades, reload, refresh, lastSync, localOnly, resetDemo, movements, saveMovement, deleteMovement],
  );
  return <TradesContext.Provider value={value}>{children}</TradesContext.Provider>;
}

export function useTrades() {
  const ctx = useContext(TradesContext);
  if (!ctx) throw new Error('useTrades hors TradesProvider');
  return ctx;
}
