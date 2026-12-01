/**
 * Widget Contrast Guard & Build-Time Luminance Matrix
 *
 * Computes WCAG 2.1 relative luminance and contrast ratios across the
 * 6 swatches x 3 surfaces matrix (plus Circadian windows across all 8 themes).
 * When opacity < 40% OR a swatch+surface combo fails AA (4.5:1) for body text,
 * enables a subtle dark scrim band behind text rows so every shipped combo
 * meets >= 4.5:1 even over bright (#FFFFFF) wallpapers.
 */

export const ROYAL_THEME_BG_HEX_MAP: Record<string, string> = {
  'oxford-gold': '#02081F',
  'kiswah-noir': '#080911',
  'imperial-violet': '#080312',
  'burgundy-velvet': '#0B0B0B',
  'desert-scroll': '#160302',
  'istanbul-sapphire': '#030B16',
  'madinah-emerald': '#071417',
  'persian-indigo': '#08051A',
};

export type ContrastSurfaceStyle = 'theme' | 'oled' | 'frosted';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ContrastGuardInput {
  opacity: number;
  surfaceStyle: ContrastSurfaceStyle;
  themeHex?: string;
  textHex: string;
  subHex: string;
  accentHex?: string;
  wallpaperHex?: string;
}

export interface ContrastGuardResult {
  active: boolean;
  reason: 'low-opacity' | 'low-contrast' | 'none';
  minBodyContrastUnguarded: number;
  minBodyContrastGuarded: number;
  textContrastGuarded: number;
  subContrastGuarded: number;
  scrimHex: string;
  scrimAlpha: number;
  scrimRgba: string;
}

export const WCAG_AA_BODY_RATIO = 4.5;
export const CONTRAST_GUARD_OPACITY_THRESHOLD = 40;
export const CONTRAST_GUARD_SCRIM_HEX = '#060A14';
export const CONTRAST_GUARD_SCRIM_ALPHA = 0.86;
export const CONTRAST_GUARD_SCRIM_RGBA = 'rgba(6, 10, 20, 0.86)';
export const WORST_CASE_BRIGHT_WALLPAPER = '#FFFFFF';

export function parseHexRgb(hex: string): RgbColor {
  const clean = (hex || '').replace('#', '').trim();
  const six = clean.length === 8 ? clean.slice(2) : clean;
  if (six.length !== 6) {
    return { r: 11, g: 16, b: 27 };
  }
  const r = parseInt(six.slice(0, 2), 16);
  const g = parseInt(six.slice(2, 4), 16);
  const b = parseInt(six.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return { r: 11, g: 16, b: 27 };
  }
  return { r, g, b };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (v: number) =>
    Math.min(255, Math.max(0, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHexRgb(hex);
  const lin = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function blendOver(fgHex: string, alpha: number, backdropHex: string): string {
  const a = Math.min(1, Math.max(0, alpha));
  const fg = parseHexRgb(fgHex);
  const bg = parseHexRgb(backdropHex);
  return rgbToHex({
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
  });
}

export function resolveSurfaceBaseHex(
  surfaceStyle: ContrastSurfaceStyle,
  themeHex: string = '#02081F'
): string {
  if (surfaceStyle === 'oled') return '#000000';
  if (surfaceStyle === 'frosted') return '#141B29';
  return themeHex || '#02081F';
}

export function evaluateContrastGuard(input: ContrastGuardInput): ContrastGuardResult {
  const opacity = Math.min(100, Math.max(0, input.opacity));
  const surfaceBase = resolveSurfaceBaseHex(input.surfaceStyle, input.themeHex);
  const wallpaper = input.wallpaperHex || WORST_CASE_BRIGHT_WALLPAPER;

  // Frosted surface renders with a minimum 35% base alpha in WidgetSettings preview,
  // while native bitmap uses exact opacity%; evaluate worst-case exact opacity% over bright wallpaper.
  const effectiveAlpha = opacity / 100;
  const unguardedBg = blendOver(surfaceBase, effectiveAlpha, wallpaper);

  const unguardedTextCr = contrastRatio(input.textHex, unguardedBg);
  const unguardedSubCr = contrastRatio(input.subHex, unguardedBg);
  const minUnguarded = Math.min(unguardedTextCr, unguardedSubCr);

  const surfaceTextCr = contrastRatio(input.textHex, surfaceBase);
  const surfaceSubCr = contrastRatio(input.subHex, surfaceBase);
  const minSurfaceCr = Math.min(surfaceTextCr, surfaceSubCr);

  const lowOpacity = opacity < CONTRAST_GUARD_OPACITY_THRESHOLD;
  const lowContrast = minUnguarded < WCAG_AA_BODY_RATIO || minSurfaceCr < WCAG_AA_BODY_RATIO;
  const active = lowOpacity || lowContrast;

  const reason: ContrastGuardResult['reason'] = lowOpacity
    ? 'low-opacity'
    : lowContrast
      ? 'low-contrast'
      : 'none';

  const guardedBg = active
    ? blendOver(CONTRAST_GUARD_SCRIM_HEX, CONTRAST_GUARD_SCRIM_ALPHA, unguardedBg)
    : unguardedBg;

  const textContrastGuarded = Number(contrastRatio(input.textHex, guardedBg).toFixed(2));
  const subContrastGuarded = Number(contrastRatio(input.subHex, guardedBg).toFixed(2));

  return {
    active,
    reason,
    minBodyContrastUnguarded: Number(minUnguarded.toFixed(2)),
    minBodyContrastGuarded: Number(Math.min(textContrastGuarded, subContrastGuarded).toFixed(2)),
    textContrastGuarded,
    subContrastGuarded,
    scrimHex: CONTRAST_GUARD_SCRIM_HEX,
    scrimAlpha: CONTRAST_GUARD_SCRIM_ALPHA,
    scrimRgba: CONTRAST_GUARD_SCRIM_RGBA,
  };
}

export interface SwatchDefForMatrix {
  id: string;
  name: string;
  accentHex: string;
  textHex: string;
  subHex: string;
}

export interface ContrastMatrixCell {
  swatchId: string;
  surfaceStyle: ContrastSurfaceStyle;
  themeId: string;
  opacity: number;
  guardActive: boolean;
  reason: ContrastGuardResult['reason'];
  minBodyContrastUnguarded: number;
  minBodyContrastGuarded: number;
  passesAA: boolean;
}

export const MATRIX_SWATCHES: readonly SwatchDefForMatrix[] = [
  { id: 'ivory', name: 'Ivory & Gold', accentHex: '#D4AF37', textHex: '#FDFBF7', subHex: '#C5A059' },
  { id: 'white', name: 'Pure White', accentHex: '#FFFFFF', textHex: '#FFFFFF', subHex: '#CBD5E1' },
  { id: 'parchment', name: 'Warm Parchment', accentHex: '#E6C280', textHex: '#FDF6E2', subHex: '#C2A268' },
  { id: 'mint', name: 'Madinah Mint', accentHex: '#10B981', textHex: '#ECFDF5', subHex: '#34D399' },
  { id: 'sapphire', name: 'Sapphire Ice', accentHex: '#38BDF8', textHex: '#F0F9FF', subHex: '#7DD3FC' },
  { id: 'rose', name: 'Velvet Rose', accentHex: '#F43F5E', textHex: '#FFF1F2', subHex: '#FB7185' },
];

export const MATRIX_CIRCADIAN_WINDOWS: readonly SwatchDefForMatrix[] = [
  { id: 'circadian:fajr', name: 'Circadian • Fajr', accentHex: '#34D399', textHex: '#F8FAFC', subHex: '#CBD5E1' },
  { id: 'circadian:dhuhr', name: 'Circadian • Dhuhr', accentHex: '#E6C255', textHex: '#F8FAFC', subHex: '#CBD5E1' },
  { id: 'circadian:asr', name: 'Circadian • Asr', accentHex: '#FBBF24', textHex: '#F8FAFC', subHex: '#CBD5E1' },
  { id: 'circadian:maghrib', name: 'Circadian • Maghrib', accentHex: '#FB7185', textHex: '#F8FAFC', subHex: '#CBD5E1' },
  { id: 'circadian:isha', name: 'Circadian • Isha', accentHex: '#818CF8', textHex: '#F8FAFC', subHex: '#CBD5E1' },
];

export const MATRIX_SURFACES: readonly ContrastSurfaceStyle[] = ['theme', 'oled', 'frosted'];
export const MATRIX_OPACITIES: readonly number[] = [0, 25, 35, 40, 65, 85, 100];

/**
 * Computes the build-time luminance & AA contrast matrix across all
 * 6 swatches (+ 5 circadian windows) x 3 surfaces x all 8 Royal Themes x opacities.
 */
export function buildContrastMatrix(options?: {
  includeCircadian?: boolean;
  opacities?: readonly number[];
}): ContrastMatrixCell[] {
  const swatches = options?.includeCircadian
    ? [...MATRIX_SWATCHES, ...MATRIX_CIRCADIAN_WINDOWS]
    : [...MATRIX_SWATCHES];
  const opacities = options?.opacities || MATRIX_OPACITIES;
  const themeEntries = Object.entries(ROYAL_THEME_BG_HEX_MAP);
  const cells: ContrastMatrixCell[] = [];

  for (const swatch of swatches) {
    for (const surfaceStyle of MATRIX_SURFACES) {
      const themesForSurface = surfaceStyle === 'theme' ? themeEntries : [['all', resolveSurfaceBaseHex(surfaceStyle)]];
      for (const [themeId, themeHex] of themesForSurface) {
        for (const opacity of opacities) {
          const res = evaluateContrastGuard({
            opacity,
            surfaceStyle,
            themeHex,
            textHex: swatch.textHex,
            subHex: swatch.subHex,
            accentHex: swatch.accentHex,
          });
          cells.push({
            swatchId: swatch.id,
            surfaceStyle,
            themeId,
            opacity,
            guardActive: res.active,
            reason: res.reason,
            minBodyContrastUnguarded: res.minBodyContrastUnguarded,
            minBodyContrastGuarded: res.minBodyContrastGuarded,
            passesAA: res.minBodyContrastGuarded >= WCAG_AA_BODY_RATIO,
          });
        }
      }
    }
  }
  return cells;
}
