import { z } from 'zod';

export const EMOTIONS = [
  'calme',
  'confiante',
  'impatiente',
  'stressée',
  'frustrée',
  'euphorique',
  'fatiguée',
] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const EMOTION_EMOJI: Record<Emotion, string> = {
  calme: '😌',
  confiante: '💪',
  impatiente: '⏳',
  stressée: '😰',
  frustrée: '😤',
  euphorique: '🤩',
  fatiguée: '😴',
};

export const DEFAULT_ERROR_TAGS = [
  'entrée trop tôt',
  'entrée trop tard',
  'hors plan',
  'revenge trade',
  'SL déplacé',
  'taille trop grosse',
  'news ignorée',
  'surtrading',
];

export const TradeSchema = z.object({
  id: z.string().min(1),
  symbol: z.literal('XAUUSD'),
  entryAt: z.string(),
  exitAt: z.string().nullable(),
  direction: z.enum(['buy', 'sell']),
  entryPrice: z.number(),
  stopLoss: z.number(),
  takeProfit: z.number(),
  exitPrice: z.number().nullable(),
  outcome: z.enum(['tp', 'sl']).nullable(),
  riskPercent: z.number().positive(),
  /** Taille de position en lots (facultatif, ajouté après la v1) */
  lots: z.number().positive().nullable().default(null),
  /** Résultat en € saisi à la main (montant exact du broker), prioritaire sur le calcul */
  pnlManual: z.number().nullable().default(null),
  /** Montant de l'échange (swap) en €, saisi à part : ne modifie pas le résultat du trade */
  exchangeEur: z.number().nullable().default(null),
  /** Compte de trading (null = compte principal) */
  accountId: z.string().nullable().default(null),
  /** Taux EUR/USD utilisé pour ce trade (figé à l'enregistrement) */
  eurUsd: z.number().positive().nullable().default(null),
  rMultiple: z.number().nullable(),
  rManual: z.boolean(),
  screenshots: z.object({
    before: z.string().nullable(),
    after: z.string().nullable(),
  }),
  notes: z.string(),
  emotionBefore: z.enum(EMOTIONS).nullable(),
  emotionAfter: z.enum(EMOTIONS).nullable(),
  discipline: z.number().int().min(1).max(5).nullable(),
  errorTags: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
})
  // conserve les champs inconnus : une ancienne version de l'app n'efface pas ceux d'une plus récente
  .passthrough();

export type Trade = z.infer<typeof TradeSchema>;
export type Direction = Trade['direction'];

export const TradesFileSchema = z.object({
  version: z.literal(1),
  trades: z.array(TradeSchema),
}).passthrough();
export type TradesFile = z.infer<typeof TradesFileSchema>;

import type { Layout, SavedTheme, Theme } from '../lib/theme';

export interface Account {
  id: string;
  name: string;
  startingCapital: number;
  defaultRiskPercent: number;
}

export interface Settings {
  githubToken: string;
  owner: string;
  repo: string;
  branch: string;
  startingCapital: number;
  defaultRiskPercent: number;
  knownErrorTags: string[];
  theme: Theme;
  /** Comptes de trading (le premier est le compte principal) */
  accounts: Account[];
  /** Bibliothèque de thèmes (modifiable) */
  themeLibrary: SavedTheme[];
  /** Marges du contenu et taille des cartes */
  layout: Layout;
  /** Nombre de pips pour 1 $ de mouvement sur l'or (10 : 3903,56 → 3913,56 = 100 pips) */
  pipsPerDollar: number;
  /** Onces par lot standard (100 chez la plupart des brokers) */
  contractSize: number;
  /** Taux de change EUR/USD utilisé pour convertir les gains en $ en € */
  eurUsd: number;
}

/** Trade enrichi par les calculs (jamais stocké) */
export type ComputedTrade = Trade & {
  /** Compte résolu (jamais null) */
  accountId: string;
  r: number; // R effectif (0 si trade ouvert)
  capitalBefore: number;
  pnlEur: number;
  capitalAfter: number;
  slPips: number;
  closed: boolean;
  /** Montant risqué prévu en € (capital × % de risque saisi) */
  riskEur: number;
  /** Résultat net en € = résultat du trade + échange (utilisé pour le capital et les totaux) */
  netEur: number;
  /** Résultat en $ (mouvement × lots × onces), si les lots sont renseignés */
  pnlUsd: number | null;
  /** Origine du résultat en € */
  pnlSource: 'manual' | 'lots' | 'risk';
};

/** Mouvement d'argent sur un compte : retrait (ou dépôt) */
export const MovementSchema = z
  .object({
    id: z.string().min(1),
    accountId: z.string().nullable().default(null),
    /** date ISO (heure de Paris à la saisie) */
    date: z.string(),
    kind: z.enum(['withdrawal', 'deposit']),
    /** montant en €, toujours positif */
    amount: z.number().positive(),
    note: z.string().default(''),
    createdAt: z.string(),
  })
  .passthrough();
export type Movement = z.infer<typeof MovementSchema>;

export const MovementsFileSchema = z.object({ version: z.literal(1), movements: z.array(MovementSchema) }).passthrough();
