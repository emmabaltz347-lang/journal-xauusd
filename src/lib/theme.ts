/** Thème visuel du dashboard : couleurs et typographie, réglables dans les Réglages */

export type FontText = 'inter' | 'manrope' | 'jakarta' | 'dmsans' | 'outfit' | 'sora' | 'spacegrotesk';
export type FontNum = 'same' | 'jetbrains' | 'plexmono' | 'dmmono' | 'robotomono';
export type TextScale = 'sm' | 'md' | 'lg';

export interface Theme {
  preset: string;
  accent: string; // chiffres clés, boutons, sélection
  gain: string;
  loss: string;
  bgFrom: string; // dégradé de fond : haut gauche
  bgTo: string; // bas droite
  glow: string; // halo coloré du fond
  title: string; // titres et libellés
  text: string; // texte courant
  withdraw: string; // retraits (distinct des pertes)
  fontText: FontText;
  fontNum: FontNum;
  scale: TextScale;
  /** Opacité des cartes : 0 = très transparentes, 25 = verre d'origine, 100 = opaques */
  glass: number;
}

export const FONTS_TEXT: Record<FontText, { label: string; family: string }> = {
  manrope: { label: 'Manrope', family: "'Manrope'" },
  inter: { label: 'Inter', family: "'Inter'" },
  jakarta: { label: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans'" },
  dmsans: { label: 'DM Sans', family: "'DM Sans'" },
  outfit: { label: 'Outfit', family: "'Outfit'" },
  sora: { label: 'Sora', family: "'Sora'" },
  spacegrotesk: { label: 'Space Grotesk', family: "'Space Grotesk'" },
};

export const FONTS_NUM: Record<FontNum, { label: string; family: string | null }> = {
  same: { label: 'Comme le texte (chiffres alignés)', family: null },
  jetbrains: { label: 'JetBrains Mono', family: "'JetBrains Mono'" },
  plexmono: { label: 'IBM Plex Mono', family: "'IBM Plex Mono'" },
  dmmono: { label: 'DM Mono', family: "'DM Mono'" },
  robotomono: { label: 'Roboto Mono', family: "'Roboto Mono'" },
};

type PresetColors = Omit<Theme, 'preset' | 'fontText' | 'fontNum' | 'scale' | 'glass'>;

export const DEFAULT_GLASS = 25;

export const PRESETS: Record<string, { label: string; colors: PresetColors; fontText: FontText; fontNum: FontNum }> = {
  graphite: {
    label: 'Graphite',
    colors: { accent: '#d9b56c', gain: '#3ecf8e', loss: '#f2706b', bgFrom: '#0e0f13', bgTo: '#1c1d24', glow: '#3a3326', title: '#ffffff', text: '#ffffff', withdraw: '#8b8cf8' },
    fontText: 'manrope',
    fontNum: 'same',
  },
  nuit: {
    label: 'Or de nuit',
    colors: { accent: '#e6c068', gain: '#34d399', loss: '#ff6b6b', bgFrom: '#070a1f', bgTo: '#2a1250', glow: '#4a2078', title: '#ffffff', text: '#ffffff', withdraw: '#8b8cf8' },
    fontText: 'inter',
    fontNum: 'jetbrains',
  },
  ocean: {
    label: 'Océan',
    colors: { accent: '#5ec8e5', gain: '#4ade80', loss: '#fb7185', bgFrom: '#03121c', bgTo: '#0b2a3d', glow: '#0e4a5e', title: '#ffffff', text: '#ffffff', withdraw: '#8b8cf8' },
    fontText: 'dmsans',
    fontNum: 'same',
  },
  rose: {
    label: 'Or rose',
    colors: { accent: '#e8b4a0', gain: '#6ee7b7', loss: '#f87171', bgFrom: '#140b12', bgTo: '#2d1623', glow: '#5a2a3d', title: '#ffffff', text: '#ffffff', withdraw: '#8b8cf8' },
    fontText: 'jakarta',
    fontNum: 'same',
  },
  foret: {
    label: 'Forêt',
    colors: { accent: '#e2c275', gain: '#86efac', loss: '#fca5a5', bgFrom: '#06110d', bgTo: '#12261c', glow: '#1f4a35', title: '#ffffff', text: '#ffffff', withdraw: '#8b8cf8' },
    fontText: 'outfit',
    fontNum: 'dmmono',
  },
  minuit: {
    label: 'Noir absolu',
    colors: { accent: '#f5f5f4', gain: '#22c55e', loss: '#ef4444', bgFrom: '#000000', bgTo: '#0a0a0a', glow: '#1c1c1c', title: '#ffffff', text: '#ffffff', withdraw: '#8b8cf8' },
    fontText: 'sora',
    fontNum: 'plexmono',
  },
};

export function themeFromPreset(id: string, scale: TextScale = 'md'): Theme {
  const p = PRESETS[id] ?? PRESETS.graphite;
  return { preset: id, ...p.colors, fontText: p.fontText, fontNum: p.fontNum, scale, glass: DEFAULT_GLASS };
}

export const DEFAULT_THEME: Theme = themeFromPreset('graphite');

/** "#e6c068" → "230 192 104" (format attendu par Tailwind avec <alpha-value>) */
export function hexToChannels(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return '0 0 0';
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** Mélange deux couleurs hex (t = 0 → a, 1 → b) */
export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToChannels(a).split(' ').map(Number);
  const cb = hexToChannels(b).split(' ').map(Number);
  return '#' + ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const SCALE: Record<TextScale, string> = { sm: '15px', md: '16px', lg: '17.5px' };

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  const set = (k: string, v: string) => root.style.setProperty(k, v);
  set('--c-accent', hexToChannels(t.accent));
  set('--c-accent-light', hexToChannels(mixHex(t.accent, '#ffffff', 0.35)));
  set('--c-accent-dark', hexToChannels(mixHex(t.accent, '#000000', 0.25)));
  set('--c-gain', hexToChannels(t.gain));
  set('--c-loss', hexToChannels(t.loss));
  set('--c-bg-from', hexToChannels(t.bgFrom));
  set('--c-bg-to', hexToChannels(t.bgTo));
  set('--c-bg-mid', hexToChannels(mixHex(t.bgFrom, t.bgTo, 0.5)));
  set('--c-glow', hexToChannels(t.glow));
  set('--c-title', hexToChannels(t.title ?? '#ffffff'));
  set('--c-text', hexToChannels(t.text ?? '#ffffff'));
  set('--c-withdraw', hexToChannels(t.withdraw ?? '#8b8cf8'));
  set('--c-on-accent', hexToChannels(luminance(t.accent) > 0.45 ? '#111111' : '#ffffff'));
  set('--font-text', `${FONTS_TEXT[t.fontText].family}, system-ui, sans-serif`);
  const num = FONTS_NUM[t.fontNum].family;
  set('--font-num', num ? `${num}, ui-monospace, monospace` : 'var(--font-text)');
  root.style.fontSize = SCALE[t.scale];
  // transparence des cartes
  const g = Math.max(0, Math.min(100, Number.isFinite(t.glass) ? t.glass : DEFAULT_GLASS));
  const white = g < DEFAULT_GLASS ? 0.02 + (g / DEFAULT_GLASS) * 0.05 : 0.07;
  const solid = g <= DEFAULT_GLASS ? 0 : ((g - DEFAULT_GLASS) / (100 - DEFAULT_GLASS)) * 0.97;
  set('--glass-white', white.toFixed(3));
  set('--glass-solid', solid.toFixed(3));
  set('--glass-blur', `${Math.round(8 + Math.min(g, DEFAULT_GLASS) * 0.4)}px`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bgFrom);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToChannels(hex)
    .split(' ')
    .map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// --- Bibliothèque de thèmes (modifiable, sans limite) ------------------------------------

/** Thème enregistré : couleurs et polices (la taille du texte reste un réglage à part) */
export type ThemeStyle = Omit<Theme, 'preset' | 'scale'>;
export interface SavedTheme {
  id: string;
  name: string;
  style: ThemeStyle;
}

export const STYLE_KEYS: (keyof ThemeStyle)[] = ['accent', 'gain', 'loss', 'bgFrom', 'bgTo', 'glow', 'title', 'text', 'withdraw', 'fontText', 'fontNum', 'glass'];

export function styleOf(t: Theme | ThemeStyle): ThemeStyle {
  return Object.fromEntries(STYLE_KEYS.map((k) => [k, t[k]])) as unknown as ThemeStyle;
}

export const sameStyle = (a: ThemeStyle, b: ThemeStyle) => STYLE_KEYS.every((k) => String(a[k]).toLowerCase() === String(b[k]).toLowerCase());

/** Les thèmes d'origine, comme point de départ de la bibliothèque */
export function defaultThemeLibrary(): SavedTheme[] {
  return Object.entries(PRESETS).map(([id, p]) => ({
    id,
    name: p.label,
    style: { ...p.colors, fontText: p.fontText, fontNum: p.fontNum, glass: DEFAULT_GLASS },
  }));
}

export function themeFromSaved(saved: SavedTheme, scale: TextScale = 'md'): Theme {
  return { ...saved.style, preset: saved.id, scale };
}

export function newThemeId() {
  return `th_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Rapport de contraste WCAG entre deux couleurs (1 à 21) */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// --- Mise en page (marges du contenu sur ordinateur, taille des cartes de données) -------
export interface Layout {
  /** false = mise en page d'origine (largeur limitée et centrée) */
  custom: boolean;
  marginLeft: number; // px, entre la barre latérale et le contenu
  marginRight: number; // px, à droite du contenu
  /** taille des cartes de données en % (100 = d'origine) */
  cardScale: number;
}

export const DEFAULT_LAYOUT: Layout = { custom: false, marginLeft: 24, marginRight: 24, cardScale: 100 };

const clamp = (n: unknown, min: number, max: number, def: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : def;

export function sanitizeLayout(l: Partial<Layout> | undefined): Layout {
  return {
    custom: typeof l?.custom === 'boolean' ? l.custom : DEFAULT_LAYOUT.custom,
    marginLeft: clamp(l?.marginLeft, 0, 600, DEFAULT_LAYOUT.marginLeft),
    marginRight: clamp(l?.marginRight, 0, 600, DEFAULT_LAYOUT.marginRight),
    cardScale: clamp(l?.cardScale, 60, 160, DEFAULT_LAYOUT.cardScale),
  };
}

export function applyLayout(l: Layout) {
  const root = document.documentElement;
  root.classList.toggle('custom-margins', l.custom);
  root.style.setProperty('--page-ml', `${l.marginLeft}px`);
  root.style.setProperty('--page-mr', `${l.marginRight}px`);
  root.style.setProperty('--card-scale', String(l.cardScale / 100));
}
