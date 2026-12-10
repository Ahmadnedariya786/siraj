// Siraj — Android Home Screen Widgets Customizer
// Config, Swatches, Local Storage & Native Bridge Dispatcher
// 100% offline-first with zero personal data loss guarantee

import { evaluateContrastGuard, contrastRatio } from './widget-contrast.ts';
import { platformCapabilities } from './platform-capabilities.ts';

export type WidgetSurfaceStyle = 'theme' | 'oled' | 'frosted';
export type WidgetAccentPreset =
  | 'ivory'
  | 'white'
  | 'parchment'
  | 'mint'
  | 'sapphire'
  | 'rose'
  | 'circadian'
  | 'material_you';
export type WidgetHijriScript = 'arabic' | 'latin';
export type WidgetTickMode = 'premium_1s' | 'adaptive' | 'saver_1m';
export type CircadianWindowId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type WidgetTypeKey =
  | 'next_prayer'
  | 'circular_clock'
  | 'compact_strip'
  | 'qibla_compass'
  | 'ramadan_countdown'
  | 'daily_names'
  | 'daily_ayah'
  | 'daily_hadith'
  | 'quran_progress'
  | 'tasbeeh';

export interface WidgetTypeMeta {
  id: WidgetTypeKey;
  label: string;
  labelUr: string;
  sizeBadge: '4×2' | '4×1' | '2×2';
  route: string;
}

export const WIDGET_TYPE_CATALOG: readonly WidgetTypeMeta[] = [
  { id: 'next_prayer', label: 'Next Prayer', labelUr: 'اگلی نماز', sizeBadge: '4×2', route: '/' },
  { id: 'circular_clock', label: 'Circular Clock', labelUr: 'سرکلر کلاک', sizeBadge: '2×2', route: '/' },
  { id: 'compact_strip', label: '6-Prayer Strip', labelUr: '۶ نماز پٹی', sizeBadge: '4×1', route: '/' },
  { id: 'qibla_compass', label: 'Qibla Compass', labelUr: 'قبلہ کمپاس', sizeBadge: '4×2', route: '/qibla' },
  { id: 'ramadan_countdown', label: 'Ramadan Countdown', labelUr: 'رمضان کاؤنٹ ڈاؤن', sizeBadge: '4×1', route: '/ramadan' },
  { id: 'daily_names', label: 'Daily Names', labelUr: 'اسماء الحسنیٰ', sizeBadge: '2×2', route: '/names-of-allah' },
  { id: 'daily_ayah', label: 'Daily Ayah', labelUr: 'روزانہ آیت', sizeBadge: '4×2', route: '/quran' },
  { id: 'daily_hadith', label: 'Daily Hadith', labelUr: 'روزانہ حدیث', sizeBadge: '4×2', route: '/hadith' },
  { id: 'quran_progress', label: 'Quran Progress', labelUr: 'قرآن پیشرفت', sizeBadge: '2×2', route: '/quran-progress' },
  { id: 'tasbeeh', label: 'Tasbeeh', labelUr: 'تسبیح', sizeBadge: '2×2', route: '/tasbeeh' },
] as const;

export const MATERIAL_YOU_ACCENT_FALLBACK = '#E6C255';

export interface WidgetStyleConfig {
  surfaceStyle: WidgetSurfaceStyle;
  opacity: number; // 0 to 100 (in 5% steps)
  accentPreset: WidgetAccentPreset;
  showCity: boolean;
  showCountdown: boolean;
  showFullStrip: boolean;
  fontScale: number; // 85 to 120 (in 5% steps)
  showQazaEndTime: boolean; // Display "Ends HH:MM" before Qaza on prayer widgets
  hijriScript: WidgetHijriScript; // 'arabic' ("18 جمادى الثانية ١٤٤٨") vs 'latin' ("18 Jumādā II 1448")
  tickMode: WidgetTickMode; // 'premium_1s' | 'adaptive' | 'saver_1m'
  fluidAnimations?: boolean;
}

export const WIDGET_STORAGE_KEY = 'noor_widget_style_v1';

export const DEFAULT_WIDGET_STYLE: WidgetStyleConfig = {
  surfaceStyle: 'theme',
  opacity: 85,
  accentPreset: 'ivory',
  showCity: true,
  showCountdown: true,
  showFullStrip: true,
  fontScale: 100,
  showQazaEndTime: true,
  hijriScript: 'arabic',
  tickMode: 'adaptive',
};

export interface AccentPresetDef {
  id: WidgetAccentPreset;
  name: string;
  accentHex: string;
  textHex: string;
  subHex: string;
  borderHex: string;
}

export const ACCENT_PRESETS: Record<WidgetAccentPreset, AccentPresetDef> = {
  ivory: {
    id: 'ivory',
    name: 'Ivory & Gold',
    accentHex: '#D4AF37',
    textHex: '#FDFBF7',
    subHex: '#C5A059',
    borderHex: 'rgba(212, 175, 55, 0.35)',
  },
  white: {
    id: 'white',
    name: 'Pure White',
    accentHex: '#FFFFFF',
    textHex: '#FFFFFF',
    subHex: '#CBD5E1',
    borderHex: 'rgba(255, 255, 255, 0.35)',
  },
  parchment: {
    id: 'parchment',
    name: 'Warm Parchment',
    accentHex: '#E6C280',
    textHex: '#FDF6E2',
    subHex: '#C2A268',
    borderHex: 'rgba(230, 194, 128, 0.35)',
  },
  mint: {
    id: 'mint',
    name: 'Madinah Mint',
    accentHex: '#10B981',
    textHex: '#ECFDF5',
    subHex: '#34D399',
    borderHex: 'rgba(16, 185, 129, 0.35)',
  },
  sapphire: {
    id: 'sapphire',
    name: 'Sapphire Ice',
    accentHex: '#38BDF8',
    textHex: '#F0F9FF',
    subHex: '#7DD3FC',
    borderHex: 'rgba(56, 189, 248, 0.35)',
  },
  rose: {
    id: 'rose',
    name: 'Velvet Rose',
    accentHex: '#F43F5E',
    textHex: '#FFF1F2',
    subHex: '#FB7185',
    borderHex: 'rgba(244, 63, 94, 0.35)',
  },
  circadian: {
    id: 'circadian',
    name: 'Auto Circadian',
    accentHex: '#E6C255',
    textHex: '#F8FAFC',
    subHex: '#CBD5E1',
    borderHex: 'rgba(230, 194, 85, 0.38)',
  },
  material_you: {
    id: 'material_you',
    name: 'System Accent',
    accentHex: MATERIAL_YOU_ACCENT_FALLBACK,
    textHex: '#F8FAFC',
    subHex: '#CBD5E1',
    borderHex: 'rgba(230, 194, 85, 0.38)',
  },
};

export interface MaterialYouResolution {
  accentHex: string;
  source: 'dynamic' | 'theme' | 'fallback';
  chipLabel: string;
}

export const THEME_ACCENT_HEX_MAP: Record<string, string> = {
  'oxford-gold': '#D4AF37',
  'kiswah-noir': '#C9A227',
  'imperial-violet': '#A855F7',
  'burgundy-velvet': '#F43F5E',
  'desert-scroll': '#E07A5F',
  'istanbul-sapphire': '#38BDF8',
  'madinah-emerald': '#10B981',
  'persian-indigo': '#818CF8',
};

function isValidHex6(value?: string | null): value is string {
  return Boolean(value && /^#[0-9a-fA-F]{6}$/.test(value.trim()));
}

/**
 * Resolve System Accent (Material You) via strict 3-step fallback chain:
 * 1. Dynamic color (?attr/colorAccent / wallpaper palette on Android 12+)
 * 2. Active Royal Theme accent (--accent)
 * 3. @color/accent_fallback (#E6C255)
 */
export function resolveMaterialYouAccent(options?: {
  dynamicColorHex?: string | null;
  themeAccentHex?: string | null;
  fallbackHex?: string;
}): MaterialYouResolution {
  const safeFallback = isValidHex6(options?.fallbackHex)
    ? options.fallbackHex.trim().toUpperCase()
    : MATERIAL_YOU_ACCENT_FALLBACK;

  if (isValidHex6(options?.dynamicColorHex)) {
    return {
      accentHex: options.dynamicColorHex.trim().toUpperCase(),
      source: 'dynamic',
      chipLabel: 'System Accent • Material You',
    };
  }

  let resolvedTheme = options?.themeAccentHex?.trim() || null;
  if (!isValidHex6(resolvedTheme) && typeof document !== 'undefined' && typeof getComputedStyle !== 'undefined') {
    const cssAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    if (isValidHex6(cssAccent)) resolvedTheme = cssAccent;
  }
  if (!isValidHex6(resolvedTheme) && typeof localStorage !== 'undefined') {
    try {
      const themeId = localStorage.getItem('noor-theme') || '';
      if (THEME_ACCENT_HEX_MAP[themeId]) resolvedTheme = THEME_ACCENT_HEX_MAP[themeId];
    } catch {
      // ignore storage errors
    }
  }

  if (isValidHex6(resolvedTheme)) {
    return {
      accentHex: resolvedTheme.trim().toUpperCase(),
      source: 'theme',
      chipLabel: 'System Accent • Material You',
    };
  }

  return {
    accentHex: safeFallback,
    source: 'fallback',
    chipLabel: 'System Accent • Material You',
  };
}

export interface CircadianWindowDef {
  id: CircadianWindowId;
  windowName: string;
  label: string;
  tokenName: string;
  fallbackToken: string;
  cssVar: string;
  textCssVar: string;
  subCssVar: string;
  fallbackHex: string;
}

export const CIRCADIAN_WINDOWS: Record<CircadianWindowId, CircadianWindowDef> = {
  fajr: {
    id: 'fajr',
    windowName: 'Fajr',
    label: 'Dawn Mint',
    tokenName: '--widget-circadian-fajr',
    fallbackToken: '--success',
    cssVar: 'var(--widget-circadian-fajr, var(--success))',
    textCssVar: 'var(--widget-circadian-text, var(--text-primary))',
    subCssVar: 'var(--widget-circadian-sub, var(--text-secondary))',
    fallbackHex: '#34D399',
  },
  dhuhr: {
    id: 'dhuhr',
    windowName: 'Dhuhr',
    label: 'Day Gold',
    tokenName: '--widget-circadian-dhuhr',
    fallbackToken: '--accent',
    cssVar: 'var(--widget-circadian-dhuhr, var(--accent))',
    textCssVar: 'var(--widget-circadian-text, var(--text-primary))',
    subCssVar: 'var(--widget-circadian-sub, var(--text-secondary))',
    fallbackHex: '#E6C255',
  },
  asr: {
    id: 'asr',
    windowName: 'Asr',
    label: 'Amber',
    tokenName: '--widget-circadian-asr',
    fallbackToken: '--warning',
    cssVar: 'var(--widget-circadian-asr, var(--warning))',
    textCssVar: 'var(--widget-circadian-text, var(--text-primary))',
    subCssVar: 'var(--widget-circadian-sub, var(--text-secondary))',
    fallbackHex: '#FBBF24',
  },
  maghrib: {
    id: 'maghrib',
    windowName: 'Maghrib',
    label: 'Dusk Rose',
    tokenName: '--widget-circadian-maghrib',
    fallbackToken: '--danger',
    cssVar: 'var(--widget-circadian-maghrib, var(--danger))',
    textCssVar: 'var(--widget-circadian-text, var(--text-primary))',
    subCssVar: 'var(--widget-circadian-sub, var(--text-secondary))',
    fallbackHex: '#FB7185',
  },
  isha: {
    id: 'isha',
    windowName: 'Isha',
    label: 'Night Indigo',
    tokenName: '--widget-circadian-isha',
    fallbackToken: '--accent-2',
    cssVar: 'var(--widget-circadian-isha, var(--accent-2))',
    textCssVar: 'var(--widget-circadian-text, var(--text-primary))',
    subCssVar: 'var(--widget-circadian-sub, var(--text-secondary))',
    fallbackHex: '#818CF8',
  },
};

export interface CircadianWindowResolved extends CircadianWindowDef {
  accentHex: string;
  textHex: string;
  subHex: string;
  borderCss: string;
  ongoingPillInk: string;
}

function readDomCssTokenHex(tokenName: string, fallbackToken: string, fallbackHex: string): string {
  try {
    if (typeof document !== 'undefined' && typeof getComputedStyle !== 'undefined') {
      const cs = getComputedStyle(document.documentElement);
      const primary = cs.getPropertyValue(tokenName).trim();
      if (/^#[0-9a-fA-F]{6}$/.test(primary)) return primary;
      const secondary = cs.getPropertyValue(fallbackToken).trim();
      if (/^#[0-9a-fA-F]{6}$/.test(secondary)) return secondary;
    }
  } catch {
    // Non-DOM fallback
  }
  return fallbackHex;
}

export function resolveCircadianWindow(
  prayers?: Array<{ id?: string; name?: string; epochMs?: number; time?: number | string }>,
  nowMs: number = Date.now()
): CircadianWindowResolved {
  let activeId: CircadianWindowId = 'dhuhr';

  const getMs = (key: string): number | null => {
    if (!prayers || prayers.length === 0) return null;
    const hit = prayers.find((p) => {
      const id = (p.id || p.name || '').toLowerCase();
      if (key === 'dhuhr') return id.includes('dhuhr') || id.includes('jumu') || id.includes('juma');
      return id.includes(key);
    });
    const val = typeof hit?.epochMs === 'number' ? hit.epochMs : hit?.time;
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  };

  const fajrMs = getMs('fajr');
  const dhuhrMs = getMs('dhuhr');
  const asrMs = getMs('asr');
  const maghribMs = getMs('maghrib');
  const ishaMs = getMs('isha');

  if (fajrMs !== null && dhuhrMs !== null && asrMs !== null && maghribMs !== null && ishaMs !== null) {
    if (nowMs >= ishaMs || nowMs < fajrMs) {
      activeId = 'isha';
    } else if (nowMs >= maghribMs) {
      activeId = 'maghrib';
    } else if (nowMs >= asrMs) {
      activeId = 'asr';
    } else if (nowMs >= dhuhrMs) {
      activeId = 'dhuhr';
    } else {
      activeId = 'fajr';
    }
  } else {
    const d = new Date(nowMs);
    const mins = d.getHours() * 60 + d.getMinutes();
    if (mins >= 19 * 60 + 30 || mins < 4 * 60 + 30) activeId = 'isha';
    else if (mins >= 18 * 60) activeId = 'maghrib';
    else if (mins >= 15 * 60 + 45) activeId = 'asr';
    else if (mins >= 12 * 60) activeId = 'dhuhr';
    else activeId = 'fajr';
  }

  const def = CIRCADIAN_WINDOWS[activeId];
  const accentHex = readDomCssTokenHex(def.tokenName, def.fallbackToken, def.fallbackHex);
  const textHex = readDomCssTokenHex('--widget-circadian-text', '--text-primary', '#F8FAFC');
  const subHex = readDomCssTokenHex('--widget-circadian-sub', '--text-secondary', '#CBD5E1');
  const darkInkRatio = contrastRatio('#0B0E14', accentHex);
  const whiteInkRatio = contrastRatio('#FFFFFF', accentHex);
  const ongoingPillInk = darkInkRatio >= whiteInkRatio ? '#0B0E14' : '#FFFFFF';

  return {
    ...def,
    accentHex,
    textHex,
    subHex,
    borderCss: `color-mix(in srgb, ${def.cssVar} 42%, transparent)`,
    ongoingPillInk,
  };
}

export interface TickModeDef {
  id: WidgetTickMode;
  label: string;
  badge: string;
  description: string;
  screenOnChargingIntervalMs: number;
  screenOnBatteryIntervalMs: number;
  screenOffIntervalMs: number;
}

export const TICK_MODES: Record<WidgetTickMode, TickModeDef> = {
  premium_1s: {
    id: 'premium_1s',
    label: 'Premium 1s',
    badge: '3600/hr',
    description: 'Continuous 1s countdown precision regardless of power state',
    screenOnChargingIntervalMs: 1000,
    screenOnBatteryIntervalMs: 1000,
    screenOffIntervalMs: 1000,
  },
  adaptive: {
    id: 'adaptive',
    label: 'Adaptive (recommended)',
    badge: '≤60/hr off',
    description: '1s when charging/active • 15s screen-on battery • 60s screen-off',
    screenOnChargingIntervalMs: 1000,
    screenOnBatteryIntervalMs: 15000,
    screenOffIntervalMs: 60000,
  },
  saver_1m: {
    id: 'saver_1m',
    label: 'Saver 1m',
    badge: '60/hr',
    description: '60s wall-clock sync interval for maximum battery conservation',
    screenOnChargingIntervalMs: 60000,
    screenOnBatteryIntervalMs: 60000,
    screenOffIntervalMs: 60000,
  },
};

export function resolveTickIntervalMs(
  tickMode: WidgetTickMode,
  state: { screenOn: boolean; charging: boolean; interactive: boolean }
): number {
  if (tickMode === 'premium_1s') return 1000;
  if (tickMode === 'saver_1m') return 60000;
  if (state.screenOn && (state.charging || state.interactive)) return 1000;
  if (state.screenOn) return 15000;
  return 60000;
}

export function computeExpectedUpdatesPerHour(
  tickMode: WidgetTickMode,
  state: { screenOn: boolean; charging: boolean; interactive: boolean }
): number {
  const intervalMs = resolveTickIntervalMs(tickMode, state);
  return Math.round(3600_000 / intervalMs);
}

export function isFluidAnimationsEnabled(): boolean {
  try {
    if (typeof document !== 'undefined') {
      if (document.documentElement.dataset.animations === 'off') return false;
      if (document.documentElement.classList.contains('no-animations')) return false;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('animations_enabled') !== 'false';
    }
  } catch {
    return true;
  }
  return true;
}

export const WIDGET_INSTANCES_STORAGE_KEY = 'noor_widget_instances_v1';

export interface StoredWidgetInstanceRecord {
  widgetId: number;
  widgetType: WidgetTypeKey;
  config: WidgetStyleConfig;
  updatedAt: number;
}

export function normalizeWidgetStyleConfig(
  raw: Partial<WidgetStyleConfig> | null | undefined,
  fallback: WidgetStyleConfig = DEFAULT_WIDGET_STYLE
): WidgetStyleConfig {
  const parsed = raw || {};
  return {
    surfaceStyle:
      parsed.surfaceStyle && ['theme', 'oled', 'frosted'].includes(parsed.surfaceStyle)
        ? parsed.surfaceStyle
        : fallback.surfaceStyle,
    opacity:
      typeof parsed.opacity === 'number'
        ? Math.min(100, Math.max(0, parsed.opacity))
        : fallback.opacity,
    accentPreset:
      parsed.accentPreset && parsed.accentPreset in ACCENT_PRESETS
        ? parsed.accentPreset
        : fallback.accentPreset,
    showCity: typeof parsed.showCity === 'boolean' ? parsed.showCity : fallback.showCity,
    showCountdown: typeof parsed.showCountdown === 'boolean' ? parsed.showCountdown : fallback.showCountdown,
    showFullStrip: typeof parsed.showFullStrip === 'boolean' ? parsed.showFullStrip : fallback.showFullStrip,
    fontScale:
      typeof parsed.fontScale === 'number'
        ? Math.min(120, Math.max(85, parsed.fontScale))
        : fallback.fontScale,
    showQazaEndTime:
      typeof parsed.showQazaEndTime === 'boolean' ? parsed.showQazaEndTime : fallback.showQazaEndTime,
    hijriScript:
      parsed.hijriScript === 'latin' || parsed.hijriScript === 'arabic'
        ? parsed.hijriScript
        : fallback.hijriScript,
    tickMode:
      parsed.tickMode && ['premium_1s', 'adaptive', 'saver_1m'].includes(parsed.tickMode)
        ? parsed.tickMode
        : fallback.tickMode,
    fluidAnimations:
      typeof parsed.fluidAnimations === 'boolean' ? parsed.fluidAnimations : fallback.fluidAnimations,
  };
}

/**
 * Load saved widget style configuration from localStorage with defensive fallbacks.
 */
export function loadWidgetStyleConfig(): WidgetStyleConfig {
  try {
    const raw = localStorage.getItem(WIDGET_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WIDGET_STYLE };
    return normalizeWidgetStyleConfig(JSON.parse(raw), DEFAULT_WIDGET_STYLE);
  } catch {
    return { ...DEFAULT_WIDGET_STYLE };
  }
}

/**
 * Save widget style configuration to localStorage.
 */
export function saveWidgetStyleConfig(config: WidgetStyleConfig): void {
  try {
    localStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Handled localStorage error safely
  }
}

export function loadAllWidgetInstanceRecords(): Record<string, StoredWidgetInstanceRecord> {
  try {
    const raw = localStorage.getItem(WIDGET_INSTANCES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, StoredWidgetInstanceRecord>;
  } catch {
    return {};
  }
}

export function loadInstanceWidgetStyleConfig(
  instanceId: number,
  fallbackBase?: WidgetStyleConfig
): WidgetStyleConfig {
  const base = fallbackBase || loadWidgetStyleConfig();
  const records = loadAllWidgetInstanceRecords();
  const rec = records[String(instanceId)];
  if (!rec || !rec.config) return { ...base };
  return normalizeWidgetStyleConfig(rec.config, base);
}

export function saveInstanceWidgetStyleConfig(
  instanceId: number,
  widgetType: WidgetTypeKey,
  config: WidgetStyleConfig
): StoredWidgetInstanceRecord {
  const records = loadAllWidgetInstanceRecords();
  const normalized = normalizeWidgetStyleConfig(config, DEFAULT_WIDGET_STYLE);
  const record: StoredWidgetInstanceRecord = {
    widgetId: instanceId,
    widgetType,
    config: normalized,
    updatedAt: Date.now(),
  };
  records[String(instanceId)] = record;
  try {
    localStorage.setItem(WIDGET_INSTANCES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
  return record;
}

export function applyConfigToAllWidgetInstancesOfType(
  widgetType: WidgetTypeKey,
  config: WidgetStyleConfig
): number {
  const records = loadAllWidgetInstanceRecords();
  const normalized = normalizeWidgetStyleConfig(config, DEFAULT_WIDGET_STYLE);
  let count = 0;
  for (const key of Object.keys(records)) {
    const rec = records[key];
    if (rec && rec.widgetType === widgetType) {
      records[key] = {
        ...rec,
        config: { ...normalized },
        updatedAt: Date.now(),
      };
      count++;
    }
  }
  try {
    localStorage.setItem(WIDGET_INSTANCES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
  return count;
}

export interface WidgetSyncPayload extends WidgetStyleConfig {
  themeHex?: string;
  themeName?: string;
  city?: string;
  hijriDateFormatted?: string;
  hijriArabic?: string;
  hijriLatin?: string;
  contrastGuardActive?: boolean;
  circadianWindow?: CircadianWindowId;
  prayers?: Array<{ id: string; name: string; time: string; active?: boolean }>;
}

export const THEME_HEX_MAP: Record<string, string> = {
  'oxford-gold': '#02081F',
  'kiswah-noir': '#080911',
  'imperial-violet': '#080312',
  'burgundy-velvet': '#0B0B0B',
  'desert-scroll': '#160302',
  'istanbul-sapphire': '#030B16',
  'madinah-emerald': '#071417',
  'persian-indigo': '#08051A',
};

export function getActiveThemeHex(): string {
  try {
    const theme = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme'))
      || (typeof localStorage !== 'undefined' && localStorage.getItem('noor-theme'))
      || 'oxford-gold';
    return THEME_HEX_MAP[theme] || '#0B101B';
  } catch {
    return '#0B101B';
  }
}

export function cleanConciseHijri(raw?: string): string {
  if (!raw || !raw.trim()) return '18 Jumādā I 1448';
  return raw
    .trim()
    .replace(/[\u014d\u014c\u00f4\u00d4]/g, 'ū')
    .replace(/Jum[aā]d[aā]\s*(al-)?(ula|ūlā|ōlā|ola|1|i)\b/gi, 'Jumādā I')
    .replace(/Jum[aā]d[aā]\s*(al-)?(akhirah|ākhirah|akhira|thani|thānī|2|ii)\b/gi, 'Jumādā II')
    .replace(/Rab[iī]ʿ?\s*(al-)?(awwal|1|i)\b/gi, 'Rabīʿ I')
    .replace(/Rab[iī]ʿ?\s*(al-)?(thani|thānī|akhir|ākhir|2|ii)\b/gi, 'Rabīʿ II')
    .replace(/\s+(AH|هـ)\.?$/i, '')
    .replace(/\bBC\b/g, '')
    .replace(/\bBCE\b/g, '')
    .trim();
}

/**
 * Dispatch widget style configuration to Native Android Bridge.
 */
export function syncWidgetStyleToNative(config: WidgetStyleConfig, extra?: Partial<WidgetSyncPayload>): boolean {
  if (!platformCapabilities.supportsWidgets) return false;
  try {
    const bridge = (window as any).AndroidBridge;
    const themeHex = extra?.themeHex || getActiveThemeHex();
    const activeSwatch = ACCENT_PRESETS[config.accentPreset] || ACCENT_PRESETS.ivory;
    const circadian = config.accentPreset === 'circadian'
      ? resolveCircadianWindow(undefined, Date.now())
      : null;
    const materialYou = config.accentPreset === 'material_you'
      ? resolveMaterialYouAccent()
      : null;
    const effectiveAccentHex = circadian
      ? circadian.accentHex
      : materialYou
        ? materialYou.accentHex
        : activeSwatch.accentHex;
    const guard = evaluateContrastGuard({
      opacity: config.opacity,
      surfaceStyle: config.surfaceStyle,
      themeHex,
      textHex: circadian ? circadian.textHex : activeSwatch.textHex,
      subHex: circadian ? circadian.subHex : activeSwatch.subHex,
      accentHex: effectiveAccentHex,
    });

    if (bridge && typeof bridge.syncWidgetCustomization === 'function') {
      const fullPayload: WidgetSyncPayload = {
        ...config,
        fluidAnimations: extra?.fluidAnimations ?? isFluidAnimationsEnabled(),
        contrastGuardActive: extra?.contrastGuardActive ?? guard.active,
        circadianWindow: extra?.circadianWindow ?? circadian?.id,
        themeHex,
        city: extra?.city || '',
        hijriDateFormatted: cleanConciseHijri(extra?.hijriDateFormatted || ''),
        hijriArabic: extra?.hijriArabic || '',
        hijriLatin: cleanConciseHijri(extra?.hijriLatin || extra?.hijriDateFormatted || ''),
        prayers: extra?.prayers,
        ...extra,
      };
      // Ensure sanitized concise latin hijri is passed even if extra overrode it
      fullPayload.hijriDateFormatted = cleanConciseHijri(fullPayload.hijriDateFormatted);
      fullPayload.hijriLatin = cleanConciseHijri(fullPayload.hijriLatin || fullPayload.hijriDateFormatted);
      bridge.syncWidgetCustomization(JSON.stringify(fullPayload));
      return true;
    }
  } catch (err) {
    console.warn('[WidgetCustomizer] syncWidgetStyleToNative error:', err);
  }
  return false;
}

/**
 * Request system 1-tap widget pin prompt.
 */
export function pinWidgetNative(widgetType: string): boolean {
  if (!platformCapabilities.supportsWidgets) return false;
  try {
    const bridge = (window as any).AndroidBridge;
    if (bridge && typeof bridge.requestPinWidget === 'function') {
      return Boolean(bridge.requestPinWidget(widgetType));
    }
  } catch (err) {
    console.warn('[WidgetCustomizer] pinWidgetNative error:', err);
  }
  return false;
}

// ─────────────────────────────────────────────────────────
// Full 8-Language Localization for Widget Customizer
// ─────────────────────────────────────────────────────────

export interface WidgetCustomizerI18n {
  title: string;
  subtitle: string;
  livePreview: string;
  previewNextPrayer: string;
  previewCircularClock: string;
  previewCompactStrip: string;
  surfaceStyleTitle: string;
  surfaceStyleSub: string;
  surfaceTheme: string;
  surfaceOled: string;
  surfaceFrosted: string;
  opacityTitle: string;
  opacitySub: string;
  accentTitle: string;
  accentSub: string;
  layoutTitle: string;
  layoutSub: string;
  showCity: string;
  showCitySub: string;
  showCountdown: string;
  showCountdownSub: string;
  showFullStrip: string;
  showFullStripSub: string;
  showQazaEndTime: string;
  showQazaEndTimeSub: string;
  hijriScriptTitle: string;
  hijriScriptSub: string;
  hijriScriptArabic: string;
  hijriScriptLatin: string;
  fontScaleTitle: string;
  fontScaleSub: string;
  tickModeTitle: string;
  tickModeSub: string;
  contrastGuardChip: string;
  applyButton: string;
  syncedToastTitle: string;
  syncedToastDesc: string;
  howToAddTitle: string;
  howToAddStep1: string;
  howToAddStep2: string;
  howToAddStep3: string;
  howToAddStep4: string;
  sampleCity: string;
  nextPrayerLabel: string;
  pinSectionTitle: string;
  pinSectionSub: string;
  pinNextPrayer: string;
  pinCircularClock: string;
  pinCompactStrip: string;
  pinDailyAyah: string;
  pinDailyHadith: string;
  pinQuranProgress: string;
  pinTasbeeh: string;
  pinQiblaCompass: string;
  pinRamadanCountdown: string;
  pinDailyNames: string;
  applyToAllType: string;
  materialYouChip: string;
  pinNoteTip: string;
  pinSuccessToast: string;
  pinSuccessDesc: string;
  pinFailedToast: string;
  pinFailedDesc: string;
}

const WIDGET_I18N: Record<string, Partial<WidgetCustomizerI18n>> = {
  en: {
    title: 'Home Screen Widgets',
    subtitle: 'Customize opacity, colors & layout',
    livePreview: 'Live Widget Preview',
    previewNextPrayer: 'Next Prayer',
    previewCircularClock: 'Circular Clock',
    previewCompactStrip: '6-Prayer Strip',
    surfaceStyleTitle: 'Widget Surface Style',
    surfaceStyleSub: 'Select the visual background base for your widgets',
    surfaceTheme: 'Match Theme',
    surfaceOled: 'Pure OLED',
    surfaceFrosted: 'Frosted Glass',
    opacityTitle: 'Background Strength (Opacity)',
    opacitySub: 'Adjust transparency from sheer glass to solid backdrop',
    accentTitle: 'Color & Accent Swatches',
    accentSub: 'High-contrast jewel tones for time, countdown & highlights',
    layoutTitle: 'Prayer Times Widget Layout',
    layoutSub: 'Choose which details appear on your home screen',
    showCity: 'Show City Name',
    showCitySub: 'Display current detected or selected city pill',
    showCountdown: 'Show Live Countdown',
    showCountdownSub: 'Display remaining time until next prayer',
    showFullStrip: 'Show Full 5-Prayer Strip',
    showFullStripSub: 'Display complete Fajr–Isha row across the widget',
    showQazaEndTime: 'Show Qaza End Time',
    showQazaEndTimeSub: 'Display "Ends HH:MM" before Qaza on prayer widgets',
    hijriScriptTitle: 'Hijri Date Script',
    hijriScriptSub: 'Choose Arabic/Urdu or English script on home widgets',
    hijriScriptArabic: 'اردو / عربي',
    hijriScriptLatin: 'English',
    fontScaleTitle: 'Font Size Scale',
    fontScaleSub: 'Adjust text size for better readability on small screens',
    tickModeTitle: 'Countdown Refresh Cadence',
    tickModeSub: 'Adaptive syncs 1s when active/charging, 15s on battery, 60s screen-off',
    contrastGuardChip: 'Contrast guard active',
    applyButton: 'Apply & Refresh Home Widgets',
    syncedToastTitle: 'Home widgets refreshed',
    syncedToastDesc: 'Your home screen widgets have been synced successfully.',
    howToAddTitle: 'How to Add Widgets to Android Home Screen',
    howToAddStep1: 'Long-press any empty area on your Android Home screen.',
    howToAddStep2: 'Tap "Widgets" from the menu that appears.',
    howToAddStep3: 'Scroll or search for "Siraj".',
    howToAddStep4: 'Touch and drag your desired widget to your home screen.',
    sampleCity: 'Makkah al-Mukarramah',
    nextPrayerLabel: 'NEXT PRAYER',
    pinSectionTitle: '📌 Pin Widget to Home Screen',
    pinSectionSub: 'Add widgets in 1 tap without dragging',
    pinNextPrayer: '+ Pin Next Prayer Widget',
    pinCircularClock: 'Circular Clock',
    pinCompactStrip: '6-Prayer Strip',
    pinDailyAyah: 'Daily Ayah',
    pinDailyHadith: 'Daily Hadith',
    pinQuranProgress: 'Quran Progress',
    pinTasbeeh: 'Tasbeeh',
    pinQiblaCompass: 'Qibla Compass',
    pinRamadanCountdown: 'Ramadan',
    pinDailyNames: 'Daily Names',
    applyToAllType: 'Apply to all of this type',
    materialYouChip: 'System Accent • Material You',
    pinNoteTip: "Note: If dragging the widget onto your Home Screen doesn't add it, tap '+ Pin Next Prayer Widget' above or ensure your Home Screen has at least 2 empty rows (without app icons).",
    pinSuccessToast: 'Pin Request Sent',
    pinSuccessDesc: "Please confirm 'Add to Home screen' on the system dialog.",
    pinFailedToast: 'Pinning Not Available',
    pinFailedDesc: 'Please add widgets manually from your home screen widget menu.',
  },
  ar: {
    title: 'عناصر الشاشة الرئيسية',
    subtitle: 'تخصيص الشفافية والألوان والتنسيق',
    livePreview: 'معاينة مباشرة للعنصر',
    surfaceStyleTitle: 'نمط خلفية العنصر',
    surfaceStyleSub: 'اختر المظهر المرئي لخلفية عناصر واجهة المستخدم',
    surfaceTheme: 'مطابقة السمة',
    surfaceOled: 'أسود خالص (OLED)',
    surfaceFrosted: 'زجاج غير لامع',
    opacityTitle: 'قوة الخلفية (الشفافية)',
    opacitySub: 'ضبط الشفافية من الزجاج الشفاف إلى الخلفية المصمتة',
    accentTitle: 'لوحات الألوان والتمييز',
    accentSub: 'درجات جوهرية عالية التباين للوقت والعد التنازلي',
    layoutTitle: 'تنسيق مواقيت الصلاة',
    layoutSub: 'اختر التفاصيل التي تظهر على شاشتك الرئيسية',
    showCity: 'إظهار اسم المدينة',
    showCitySub: 'عرض شارة المدينة المحددة أو الحالية',
    showCountdown: 'إظهار العد التنازلي الحي',
    showCountdownSub: 'عرض الوقت المتبقي حتى الأذان القادم',
    showFullStrip: 'شريط الصلوات الخمس الكامل',
    showFullStripSub: 'عرض أوقات الصلوات من الفجر إلى العشاء',
    fontScaleTitle: 'مقياس حجم الخط',
    fontScaleSub: 'ضبط حجم الخط لقراءة أوضح على الشاشات المختلفة',
    applyButton: 'تطبيق وتحديث العناصر',
    syncedToastTitle: 'تم تحديث العناصر',
    syncedToastDesc: 'تمت مزامنة عناصر الشاشة الرئيسية بنجاح.',
    howToAddTitle: 'طريقة إضافة عناصر سِراج إلى الشاشة الرئيسية',
    howToAddStep1: 'اضغط مطولاً على أي مساحة فارغة في شاشتك الرئيسية.',
    howToAddStep2: 'اضغط على "عناصر واجهة المستخدم" (Widgets).',
    howToAddStep3: 'ابحث عن تطبيق "Siraj".',
    howToAddStep4: 'المس مع الاستمرار العنصر واسحبه إلى شاشتك.',
    sampleCity: 'مكة المكرمة',
    nextPrayerLabel: 'الصلاة القادمة',
    pinSectionTitle: '📌 إضافة العنصر للشاشة الرئيسية (بنقرة واحدة)',
    pinSectionSub: 'تثبيت عناصر واجهة المستخدم مباشرة دون سحب يدوي',
    pinNextPrayer: '+ تثبيت عنصر الصلاة القادمة',
    pinDailyAyah: '+ آية اليوم',
    pinDailyHadith: '+ حديث اليوم',
    pinQuranProgress: '+ تقدم الختمة',
    pinTasbeeh: '+ التسبيح',
    pinNoteTip: 'ملاحظة: إذا تعذر إضافة العنصر بالسحب إلى الشاشة الرئيسية، اضغط على زر التثبيت أعلاه أو تأكد من وجود صفين فارغين على الأقل بدون أيقونات تطبيقات.',
    pinSuccessToast: 'تم إرسال طلب التثبيت',
    pinSuccessDesc: "يرجى تأكيد 'الإضافة إلى الشاشة الرئيسية' في نافذة النظام.",
    pinFailedToast: 'التثبيت التلقائي غير مدعوم',
  },
  ur: {
    title: 'ہوم اسکرین وجٹس',
    subtitle: 'شفافیت، رنگ اور لے آؤٹ کو اپنی پسند کے مطابق بنائیں',
    livePreview: 'وجٹ کا لائیو پیش نظارہ',
    surfaceStyleTitle: 'وجٹ کا پس منظر کا انداز',
    surfaceStyleSub: 'اپنے وجٹس کے لیے بصری پس منظر منتخب کریں',
    surfaceTheme: 'موجودہ تھیم',
    surfaceOled: 'خالص بلیک (OLED)',
    surfaceFrosted: 'فراسٹڈ گلاس',
    opacityTitle: 'پس منظر کی شفافیت (اوپیسٹی)',
    opacitySub: 'شفاف شیشے سے لے کر مکمل پس منظر تک ایڈجسٹ کریں',
    accentTitle: 'رنگ اور ہائی لائٹ کے نمونے',
    accentSub: 'اوقات اور کاؤنٹ ڈاؤن کے لیے پرکشش اعلیٰ کنٹراسٹ رنگ',
    layoutTitle: 'اوقاتِ نماز کے وجٹ کا لے آؤٹ',
    layoutSub: 'منتخب کریں کہ ہوم اسکرین پر کون سی تفصیلات ظاہر ہوں',
    showCity: 'شہر کا نام دکھائیں',
    showCitySub: 'موجودہ یا منتخب شدہ شہر کا نام ظاہر کریں',
    showCountdown: 'لائیو کاؤنٹ ڈاؤن دکھائیں',
    showCountdownSub: 'اگلی نماز تک باقی وقت دکھائیں',
    showFullStrip: 'پانچوں نمازوں کی مکمل پٹی',
    showFullStripSub: 'وجٹ میں فجر تا عشاء مکمل اوقات دکھائیں',
    hijriScriptTitle: 'ہجری تاریخ کا رسم الخط',
    hijriScriptSub: 'وجٹس پر اردو/عربی یا انگریزی ہجری تاریخ منتخب کریں',
    hijriScriptArabic: 'اردو / عربي',
    hijriScriptLatin: 'English',
    fontScaleTitle: 'فونٹ سائز اسکیل',
    fontScaleSub: 'چھوٹی اسکرینوں پر واضح پڑھنے کے لیے فونٹ سائز بڑھائیں',
    applyButton: 'وجٹس لاگو اور ریفریش کریں',
    syncedToastTitle: 'وجٹس اپ ڈیٹ ہو گئے',
    syncedToastDesc: 'ہوم اسکرین وجٹس کامیابی کے ساتھ سنک ہو چکے ہیں۔',
    howToAddTitle: 'اینڈرائیڈ ہوم اسکرین پر وجٹ شامل کرنے کا طریقہ',
    howToAddStep1: 'اپنی اینڈرائیڈ ہوم اسکرین کی خالی جگہ پر دیر تک دبائے رکھیں۔',
    howToAddStep2: 'سامنے آنے والے مینو سے "Widgets" پر ٹیپ کریں۔',
    howToAddStep3: '"Siraj" تلاش کریں۔',
    howToAddStep4: 'اپنے پسندیدہ وجٹ کو دبائے رکھ کر ہوم اسکرین پر لے آئیں۔',
    sampleCity: 'مکہ مکرمہ',
    nextPrayerLabel: 'اگلی نماز',
    pinSectionTitle: '📌 ہوم اسکرین پر وجٹ لگائیں (1-ٹیپ)',
    pinSectionSub: 'بغیر ڈریگ اور ڈراپ کے براہِ راست وجٹ ہوم اسکرین پر پن کریں',
    pinNextPrayer: '+ پن اگلی نماز وجٹ',
    pinDailyAyah: '+ روزانہ کی آیت',
    pinDailyHadith: '+ روزانہ کی حدیث',
    pinQuranProgress: '+ قرآن پروگریس',
    pinTasbeeh: '+ تسبیح کاؤنٹر',
    pinNoteTip: 'نوٹ: اگر ہوم اسکرین پر ڈریگ کرتے وقت وجٹ ایڈ نہ ہو، تو اوپر "+ پن اگلی نماز وجٹ" دبائیں یا ہوم اسکرین پر کم از کم 2 خالی قطاریں (بغیر کسی ایپ آئیکن کے) رکھیں۔',
    pinSuccessToast: 'پن کرنے کی درخواست بھیج دی گئی',
    pinSuccessDesc: 'سسٹم کے پاپ اپ پر "Add to Home screen" کی تصدیق کریں۔',
    pinFailedToast: 'براہِ راست پن دستیاب نہیں',
    pinFailedDesc: 'براہِ کرم ہوم اسکرین کے وجٹس مینو سے دستی طور پر شامل کریں۔',
  },
  bn: {
    title: 'হোম স্ক্রিন উইজেটস',
    subtitle: 'স্বচ্ছতা, রঙ এবং লেআউট পরিবর্তন করুন',
    livePreview: 'লাইভ উইজেট প্রিভিউ',
    surfaceStyleTitle: 'উইজেটের ব্যাকগ্রাউন্ড স্টাইল',
    surfaceStyleSub: 'উইজেটের জন্য ব্যাকগ্রাউন্ড বেছে নিন',
    surfaceTheme: 'থিমের সাথে মেলান',
    surfaceOled: 'বিশুদ্ধ কালো (OLED)',
    surfaceFrosted: 'ফ্রস্টেড গ্লাস',
    opacityTitle: 'ব্যাকগ্রাউন্ড অস্বচ্ছতা (Opacity)',
    opacitySub: 'স্বচ্ছ কাচ থেকে সম্পূর্ণ পটভূমি নির্ধারণ করুন',
    accentTitle: 'রঙ ও হাইলাইট প্যালেট',
    accentSub: 'সময় ও কাউন্টডাউনের জন্য স্পষ্ট হাইলাইট রঙ',
    layoutTitle: 'নামাজের সময় উইজেট লেআউট',
    layoutSub: 'হোম স্ক্রিনে কোন তথ্য প্রদর্শিত হবে তা নির্বাচন করুন',
    showCity: 'শহরের নাম দেখান',
    showCitySub: 'বর্তমান বা নির্ধারিত শহরের নাম দেখান',
    showCountdown: 'লাইভ কাউন্টডাউন দেখান',
    showCountdownSub: 'পরবর্তী নামাজ পর্যন্ত বাকি সময় দেখান',
    showFullStrip: 'সম্পূর্ণ ৫ ওয়াক্তের নামাজের সারি',
    showFullStripSub: 'ফজর থেকে এশা পর্যন্ত সম্পূর্ণ নামাজের সময় দেখান',
    fontScaleTitle: 'ফন্ট সাইজ স্কেল',
    fontScaleSub: 'সহজে পড়ার জন্য লেখার আকার পরিবর্তন করুন',
    applyButton: 'প্রয়োগ ও উইজেট রিফ্রেশ করুন',
    syncedToastTitle: 'উইজেট আপডেট হয়েছে',
    syncedToastDesc: 'আপনার হোম স্ক্রিন উইজেট সফলভাবে সিঙ্ক হয়েছে।',
    howToAddTitle: 'হোম স্ক্রিনে উইজেট যুক্ত করার নিয়ম',
    howToAddStep1: 'হোম স্ক্রিনের ফাঁকা জায়গায় চেপে ধরে রাখুন।',
    howToAddStep2: 'মেনু থেকে "Widgets" নির্বাচন করুন।',
    howToAddStep3: '"Siraj" খুঁজুন।',
    howToAddStep4: 'পছন্দের উইজেটটি চেপে ধরে হোম স্ক্রিনে টেনে আনুন।',
    sampleCity: 'মক্কা আল-মুকাররমা',
    nextPrayerLabel: 'পরবর্তী নামাজ',
    pinSectionTitle: '📌 হোম স্ক্রিনে উইজেট পিন করুন (১-ট্যাপ)',
    pinSectionSub: 'টেনে না এনে সরাসরি হোম স্ক্রিনে উইজেট পিন করুন',
    pinNextPrayer: '+ পরবর্তী নামাজ উইজেট পিন করুন',
    pinDailyAyah: '+ দৈনিক আয়াত',
    pinDailyHadith: '+ দৈনিক হাদিস',
    pinQuranProgress: '+ কুরআন অগ্রগতি',
    pinTasbeeh: '+ তাসবীহ কাউন্টার',
    pinNoteTip: "নোট: হোম স্ক্রিনে টেনে আনার সময় উইজেট যোগ না হলে, উপরের '+ পরবর্তী নামাজ উইজেট পিন করুন' বোতামে চাপুন বা হোম স্ক্রিনে অন্তত ২টি খালি সারি রাখুন।",
    pinSuccessToast: 'পিন অনুরোধ পাঠানো হয়েছে',
    pinSuccessDesc: "সিস্টেম ডায়ালগে 'Add to Home screen' নিশ্চিত করুন।",
    pinFailedToast: 'সরাসরি পিন করা সমর্থিত নয়',
    pinFailedDesc: 'অনুগ্রহ করে হোম স্ক্রিন উইজেট মেনু থেকে নিজে যুক্ত করুন।',
  },
  ru: {
    title: 'Виджеты на главном экране',
    subtitle: 'Настройте прозрачность, цвета и макет',
    livePreview: 'Живой предпросмотр виджета',
    surfaceStyleTitle: 'Стиль фона виджета',
    surfaceStyleSub: 'Выберите визуальный фон для ваших виджетов',
    surfaceTheme: 'В тон теме',
    surfaceOled: 'Чистый OLED (черный)',
    surfaceFrosted: 'Матовое стекло',
    opacityTitle: 'Интенсивность фона (непрозрачность)',
    opacitySub: 'Настройте прозрачность от легкого стекла до сплошного фона',
    accentTitle: 'Цветовые акценты',
    accentSub: 'Контрастные оттенки для времени, отсчета и акцентов',
    layoutTitle: 'Макет виджета времени намаза',
    layoutSub: 'Выберите детали для отображения на экране',
    showCity: 'Показывать город',
    showCitySub: 'Отображать метку текущего города',
    showCountdown: 'Живой обратный отсчет',
    showCountdownSub: 'Показывать время до следующего намаза',
    showFullStrip: 'Полоса всех 5 намазов',
    showFullStripSub: 'Отображать строку от Фаджра до Иша',
    fontScaleTitle: 'Масштаб шрифта',
    fontScaleSub: 'Настройте размер текста для удобного чтения',
    applyButton: 'Применить и обновить виджеты',
    syncedToastTitle: 'Виджеты обновлены',
    syncedToastDesc: 'Виджеты главного экрана успешно синхронизированы.',
    howToAddTitle: 'Как добавить виджет на экран Android',
    howToAddStep1: 'Удерживайте палец на свободном месте экрана.',
    howToAddStep2: 'Нажмите «Виджеты» в появившемся меню.',
    howToAddStep3: 'Найдите в списке «Siraj».',
    howToAddStep4: 'Перетащите нужный виджет на свой экран.',
    sampleCity: 'Мекка аль-Мукаррама',
    nextPrayerLabel: 'СЛЕДУЮЩИЙ НАМАЗ',
    pinSectionTitle: '📌 Добавить виджет на экран (1 касание)',
    pinSectionSub: 'Закрепите виджеты прямо без перетаскивания',
    pinNextPrayer: '+ Закрепить намаз-виджет',
    pinDailyAyah: '+ Аят дня',
    pinDailyHadith: '+ Хадис дня',
    pinQuranProgress: '+ Прогресс Корана',
    pinTasbeeh: '+ Тасбих',
    pinNoteTip: 'Примечание: если виджет не добавляется перетаскиванием, нажмите кнопку выше или убедитесь, что на экране есть минимум 2 свободные строки.',
    pinSuccessToast: 'Запрос на закрепление отправлен',
    pinSuccessDesc: "Подтвердите 'Добавить на главный экран' в системном окне.",
    pinFailedToast: 'Закрепление не поддерживается',
    pinFailedDesc: 'Пожалуйста, добавьте виджет вручную из меню виджетов.',
  },
  fr: {
    title: "Widgets de l'écran d'accueil",
    subtitle: "Personnalisez l'opacité, les couleurs et la disposition",
    livePreview: 'Aperçu en direct du widget',
    surfaceStyleTitle: 'Style de surface du widget',
    surfaceStyleSub: 'Sélectionnez le fond visuel pour vos widgets',
    surfaceTheme: 'Assorti au thème',
    surfaceOled: 'Noir OLED pur',
    surfaceFrosted: 'Verre dépoli',
    opacityTitle: "Intensité de l'arrière-plan (Opacité)",
    opacitySub: 'Ajustez de verre translucide à arrière-plan uni',
    accentTitle: 'Couleurs et accents',
    accentSub: 'Teintes contrastées pour l’heure et le compte à rebours',
    layoutTitle: 'Disposition des heures de prière',
    layoutSub: "Choisissez les détails affichés sur l'écran d'accueil",
    showCity: 'Afficher le nom de la ville',
    showCitySub: 'Afficher la pastille de la ville actuelle',
    showCountdown: 'Compte à rebours en direct',
    showCountdownSub: "Afficher le temps restant jusqu'à la prochaine prière",
    showFullStrip: 'Bande complète des 5 prières',
    showFullStripSub: 'Afficher la rangée complète de Fajr à Isha',
    fontScaleTitle: 'Échelle de police',
    fontScaleSub: 'Ajustez la taille du texte pour une meilleure lisibilité',
    applyButton: 'Appliquer et actualiser les widgets',
    syncedToastTitle: 'Widgets mis à jour',
    syncedToastDesc: "Les widgets de l'écran d'accueil ont été synchronisés.",
    howToAddTitle: "Comment ajouter des widgets sur l'écran d'accueil",
    howToAddStep1: "Appuyez longuement sur un espace vide de l'écran d'accueil.",
    howToAddStep2: 'Appuyez sur "Widgets" dans le menu.',
    howToAddStep3: 'Recherchez "Siraj".',
    howToAddStep4: 'Faites glisser le widget souhaité vers votre écran.',
    sampleCity: 'La Mecque al-Mukarramah',
    nextPrayerLabel: 'PROCHAINE PRIÈRE',
    pinSectionTitle: "📌 Épingler le widget à l'écran (1 geste)",
    pinSectionSub: 'Épinglez des widgets directement sans glisser-déposer',
    pinNextPrayer: '+ Épingler Prochaine Prière',
    pinDailyAyah: '+ Verset du jour',
    pinDailyHadith: '+ Hadith du jour',
    pinQuranProgress: '+ Progression Coran',
    pinTasbeeh: '+ Tasbih',
    pinNoteTip: "Remarque : Si le glisser-déposer ne fonctionne pas, appuyez sur le bouton ci-dessus ou assurez-vous d'avoir au moins 2 lignes vides sur l'écran d'accueil.",
    pinSuccessToast: "Demande d'épinglage envoyée",
    pinSuccessDesc: "Veuillez confirmer 'Ajouter à l'écran d'accueil' sur la boîte de dialogue système.",
    pinFailedToast: 'Épinglage non disponible',
    pinFailedDesc: "Veuillez ajouter les widgets manuellement depuis le menu d'accueil.",
  },
};

export function getWidgetCustomizerI18n(lang: string): WidgetCustomizerI18n {
  const code = (lang || 'en').toLowerCase().split('-')[0];
  const dict = WIDGET_I18N[code] || WIDGET_I18N.en;
  return {
    ...(WIDGET_I18N.en as WidgetCustomizerI18n),
    ...(dict as Partial<WidgetCustomizerI18n>),
  };
}
