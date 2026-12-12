/**
 * SIRAJ — SINGLE-SOURCE 5-EDITION LAYERED ICON & SPLASH MOTION SPEC
 *
 * Canonical 108×108 viewport (matching Android Adaptive Icon 108dp grid):
 *  - Full-bleed background: 0..108
 *  - Adaptive safe zone: 66dp circle centered at (54, 54) -> r <= 33 (21..87)
 *  - Structural foreground strokes: >= 6dp (6.0 - 6.4 in 108dp space)
 *  - Zero SVG <filter> / drop-shadow / backdrop-filter (depth via baked offset path)
 *  - Optical variants:
 *      * 'launcher'   : 108dp full detail (jewel bg + 8% guilloche + depth + >=6dp gold + gem dot)
 *      * 'compact'    : 24-48dp emblem core only (cropped to 66dp safe zone, NO rings/particles/dashed circles)
 *      * 'print'      : 512pt full detail high-precision vector
 *      * 'monochrome' : single-path silhouette per edition (Android 13+ themed icons, notif, QS tile)
 */

export type LogoEditionIndex = 0 | 1 | 2 | 3 | 4;
export type LogoOpticalVariant = 'launcher' | 'compact' | 'print' | 'monochrome';
export type PdfPrintMode = 'color' | 'grayscale';

export interface EditionJewelPalette {
  id: LogoEditionIndex;
  name: string;
  bgLabel: string;
  bgCenter: string;
  bgMid: string;
  bgEdge: string;
  depthColor: string;
  goldStart: string;
  goldEnd: string;
  gemColor: string;
}

export interface PrimaryStrokeSpec {
  d: string;
  strokeWidth: number;
  fill?: string;
  transform?: string;
  layer?: 'back' | 'front';
  role: 'arch' | 'orbit' | 'dome' | 'minaret' | 'crescent' | 'star-a' | 'star-b' | 'kaaba' | 'lamp';
}

export interface FillSpec {
  d: string;
  fill: 'gold' | 'gem' | 'kaaba-top' | 'kaaba-left' | 'kaaba-right' | 'jewel-glass';
  fillOpacity?: number;
  role: 'crescent' | 'kaaba' | 'flame' | 'jewel' | 'dome-glow';
}

export interface EditionGeometrySpec {
  id: LogoEditionIndex;
  palette: EditionJewelPalette;
  /** Backing fills rendered before primary strokes (e.g. Kaaba facets, dome glow) */
  backingFills: ReadonlyArray<FillSpec>;
  /** Primary stroked paths in 108x108 space (strokeWidth >= 6) */
  primaryStrokes: ReadonlyArray<PrimaryStrokeSpec>;
  /** Foreground accent fills rendered on top of backing/strokes (e.g. crescent, flame, inner diamond) */
  accentFills: ReadonlyArray<FillSpec>;
  /** Specular gem highlight dot */
  gemDot: {
    cx: number;
    cy: number;
    r: number;
  };
  /** Depth offset baked path behind foreground */
  depthOffset: {
    dx: number;
    dy: number;
    opacity: number;
  };
  /** Single compound path silhouette (fillRule=evenodd) for monochrome / notif / QS */
  monochromePath: string;
  /** Splash 600ms motion identity spec */
  splashMotion: {
    label: string;
    durationMs: number;
    description: string;
  };
}

/**
 * Generates an 8%-opacity guilloche rosette ring path centered at (54, 54) in 108x108 space.
 * Pure geometric Bezier/polyline wave rings — Sharia-safe (no hexagram, no cross/plus).
 */
function buildGuillocheRingPath(): string {
  const cx = 54;
  const cy = 54;
  const segments = 64;
  const outerParts: string[] = [];
  const innerParts: string[] = [];

  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const wave = Math.sin(theta * 16) * 2.4;
    const rOuter = 43.5 + wave;
    const rInner = 37.5 - wave * 0.7;
    const xo = (cx + Math.cos(theta) * rOuter).toFixed(2);
    const yo = (cy + Math.sin(theta) * rOuter).toFixed(2);
    const xi = (cx + Math.cos(theta) * rInner).toFixed(2);
    const yi = (cy + Math.sin(theta) * rInner).toFixed(2);
    outerParts.push(`${i === 0 ? 'M' : 'L'}${xo},${yo}`);
    innerParts.push(`${i === 0 ? 'M' : 'L'}${xi},${yi}`);
  }
  outerParts.push('Z');
  innerParts.push('Z');

  const circleGuide =
    'M54,14 A40,40 0 1,1 53.99,14 Z M54,18.5 A35.5,35.5 0 1,1 53.99,18.5 Z';

  return `${outerParts.join(' ')} ${innerParts.join(' ')} ${circleGuide}`;
}

export const GUILLOCHE_RING_PATH = buildGuillocheRingPath();

export const GOLD_GRADIENT_STOPS = {
  start: '#FFF4B8',
  end: '#DFA82E',
  gem: '#FFFDF2',
} as const;

export const EDITION_PALETTES: Record<LogoEditionIndex, EditionJewelPalette> = {
  0: {
    id: 0,
    name: 'Royal Mihrab',
    bgLabel: 'Deep Emerald-Teal',
    bgCenter: '#0A4D40',
    bgMid: '#053029',
    bgEdge: '#021614',
    depthColor: '#03120F',
    goldStart: GOLD_GRADIENT_STOPS.start,
    goldEnd: GOLD_GRADIENT_STOPS.end,
    gemColor: GOLD_GRADIENT_STOPS.gem,
  },
  1: {
    id: 1,
    name: 'Kaaba Orbit',
    bgLabel: 'Onyx-Indigo',
    bgCenter: '#1D1A4A',
    bgMid: '#100E2B',
    bgEdge: '#060612',
    depthColor: '#04040C',
    goldStart: GOLD_GRADIENT_STOPS.start,
    goldEnd: GOLD_GRADIENT_STOPS.end,
    gemColor: GOLD_GRADIENT_STOPS.gem,
  },
  2: {
    id: 2,
    name: 'Haramain Crest',
    bgLabel: 'Midnight-Blue',
    bgCenter: '#0E355C',
    bgMid: '#071D36',
    bgEdge: '#030B17',
    depthColor: '#020913',
    goldStart: GOLD_GRADIENT_STOPS.start,
    goldEnd: GOLD_GRADIENT_STOPS.end,
    gemColor: GOLD_GRADIENT_STOPS.gem,
  },
  3: {
    id: 3,
    name: 'Mamluk Star',
    bgLabel: 'Indigo-Black',
    bgCenter: '#211542',
    bgMid: '#110B24',
    bgEdge: '#06040D',
    depthColor: '#04020A',
    goldStart: GOLD_GRADIENT_STOPS.start,
    goldEnd: GOLD_GRADIENT_STOPS.end,
    gemColor: GOLD_GRADIENT_STOPS.gem,
  },
  4: {
    id: 4,
    name: 'Siraj Star',
    bgLabel: 'Deep-Teal',
    bgCenter: '#0B4B52',
    bgMid: '#06292E',
    bgEdge: '#021316',
    depthColor: '#020E10',
    goldStart: GOLD_GRADIENT_STOPS.start,
    goldEnd: GOLD_GRADIENT_STOPS.end,
    gemColor: GOLD_GRADIENT_STOPS.gem,
  },
};

export const EDITION_GEOMETRIES: Record<LogoEditionIndex, EditionGeometrySpec> = {
  // ─── EDITION 0: ROYAL MIHRAB ───
  0: {
    id: 0,
    palette: EDITION_PALETTES[0],
    backingFills: [],
    primaryStrokes: [
      {
        // Pointed Mihrab Sanctuary Arch (span: x=33..75, y=26..74 -> ~50x54dp with stroke)
        d: 'M 33 74 L 33 52 C 33 39 43 30 54 26 C 65 30 75 39 75 52 L 75 74 Z',
        strokeWidth: 6.4,
        fill: 'jewel-glass',
        role: 'arch',
      },
    ],
    accentFills: [
      {
        // Inner luminous crescent vessel inside the Mihrab niche
        d: 'M 52.5 46 C 46.2 46 41.5 50.8 41.5 57 C 41.5 63.2 46.5 68 53 68 C 57.2 68 60.6 65.5 62 62 C 57.4 63.5 51.8 61.4 50.2 56.6 C 48.8 52.2 50.6 48 52.5 46 Z',
        fill: 'gold',
        role: 'crescent',
      },
      {
        // Radiant Siraj lamp flame teardrop
        d: 'M 59 47.5 C 56.2 51 56.2 55 59 57.5 C 61.8 55 61.8 51 59 47.5 Z',
        fill: 'gem',
        role: 'flame',
      },
    ],
    gemDot: { cx: 54, cy: 26, r: 2.8 },
    depthOffset: { dx: 1.8, dy: 2.5, opacity: 0.62 },
    // Single-path silhouette (arch outer minus arch inner cutout + crescent + flame)
    monochromePath:
      'M54,22.5 C40.5,27.5 29.8,37.8 29.8,52 L29.8,77.2 L78.2,77.2 L78.2,52 C78.2,37.8 67.5,27.5 54,22.5 Z ' +
      'M36.5,70.6 L36.5,52 C36.5,41.6 44.4,34 54,30.2 C63.6,34 71.5,41.6 71.5,52 L71.5,70.6 Z ' +
      'M52.5,46 C46.2,46 41.5,50.8 41.5,57 C41.5,63.2 46.5,68 53,68 C57.2,68 60.6,65.5 62,62 C57.4,63.5 51.8,61.4 50.2,56.6 C48.8,52.2 50.6,48 52.5,46 Z ' +
      'M59,47.5 C56.2,51 56.2,55 59,57.5 C61.8,55 61.8,51 59,47.5 Z',
    splashMotion: {
      label: 'Arch Draw-In + Crescent Fade',
      durationMs: 600,
      description: 'Pointed Mihrab arch traces cleanly over 440ms while the inner crescent & lamp fade in to 600ms.',
    },
  },

  // ─── EDITION 1: KAABA ORBIT ───
  1: {
    id: 1,
    palette: EDITION_PALETTES[1],
    backingFills: [
      {
        // Top facet
        d: 'M 54 31 L 71 40.5 L 54 50 L 37 40.5 Z',
        fill: 'kaaba-top',
        role: 'kaaba',
      },
      {
        // Left facet
        d: 'M 37 40.5 L 54 50 L 54 71 L 37 61.5 Z',
        fill: 'kaaba-left',
        role: 'kaaba',
      },
      {
        // Right facet
        d: 'M 54 50 L 71 40.5 L 71 61.5 L 54 71 Z',
        fill: 'kaaba-right',
        role: 'kaaba',
      },
      {
        // Bold Golden Kiswah Belt across both visible walls
        d: 'M 37 47.5 L 54 57 L 71 47.5 L 71 53 L 54 62.5 L 37 53 Z',
        fill: 'gold',
        role: 'kaaba',
      },
    ],
    primaryStrokes: [
      {
        // Back half of tilted Tawaf Orbit Ring (passes behind upper Kaaba)
        d: 'M 25 56 A 29 11 0 0 1 83 56',
        strokeWidth: 6.0,
        transform: 'rotate(-18 54 56)',
        layer: 'back',
        role: 'orbit',
      },
      {
        // Isometric Kaaba outer hexagonal frame (x=37..71, y=31..71)
        d: 'M 54 31 L 71 40.5 L 71 61.5 L 54 71 L 37 61.5 L 37 40.5 Z',
        strokeWidth: 6.2,
        layer: 'front',
        role: 'kaaba',
      },
      {
        // Front half of tilted Tawaf Orbit Ring (sweeps in front of lower Kaaba)
        d: 'M 83 56 A 29 11 0 0 1 25 56',
        strokeWidth: 6.0,
        transform: 'rotate(-18 54 56)',
        layer: 'front',
        role: 'orbit',
      },
    ],
    accentFills: [],
    gemDot: { cx: 79, cy: 48, r: 3.0 },
    depthOffset: { dx: 1.8, dy: 2.5, opacity: 0.65 },
    // Single-path silhouette: bold Kaaba cube with Kiswah band cutout + tilted orbit crescent ring
    monochromePath:
      'M54,28 L74,39.2 L74,62.8 L54,74 L34,62.8 L34,39.2 Z ' +
      'M37.5,48.2 L54,57.4 L70.5,48.2 L70.5,52.8 L54,62 L37.5,52.8 Z ' +
      'M24.2,63.2 C22.5,57.4 33.8,48.8 50.6,43.4 C67.4,38 82.2,38.4 83.8,44.2 C85.4,49.8 74.2,58.6 57.4,64 C40.6,69.4 25.8,69 24.2,63.2 Z ' +
      'M29.4,61.6 C30.6,65.2 42.4,64.8 56.2,60.4 C70,56 79.8,49.4 78.6,45.8 C77.4,42.2 65.6,42.6 51.8,47 C38,51.4 28.2,58 29.4,61.6 Z',
    splashMotion: {
      label: 'Orbit Ellipse Draw + Kaaba Pop',
      durationMs: 600,
      description: 'Isometric Kaaba cube pops to scale over 340ms while the Tawaf orbit ellipse draws in through 600ms.',
    },
  },

  // ─── EDITION 2: HARAMAIN CREST ───
  2: {
    id: 2,
    palette: EDITION_PALETTES[2],
    backingFills: [
      {
        // Inner luminous dome halo
        d: 'M 46.5 61 L 46.5 53 C 46.5 46.5 54 41.5 54 41.5 C 54 41.5 61.5 46.5 61.5 53 L 61.5 61 Z',
        fill: 'gold',
        fillOpacity: 0.34,
        role: 'dome-glow',
      },
      {
        // Dome spire stem
        d: 'M 52.6 28 L 55.4 28 L 55.4 35 L 52.6 35 Z',
        fill: 'gold',
        role: 'dome-glow',
      },
    ],
    primaryStrokes: [
      {
        // Left Ottoman Minaret (clear architectural gap from dome)
        d: 'M 31 61 L 31 37',
        strokeWidth: 6.0,
        role: 'minaret',
      },
      {
        // Right Ottoman Minaret
        d: 'M 77 61 L 77 37',
        strokeWidth: 6.0,
        role: 'minaret',
      },
      {
        // Central Sanctuary Dome
        d: 'M 43 62 L 43 52 C 43 42.5 54 35.5 54 35.5 C 54 35.5 65 42.5 65 52 L 65 62',
        strokeWidth: 6.2,
        fill: 'jewel-glass',
        role: 'dome',
      },
      {
        // Majestic Cradling Crescent Arc
        d: 'M 29.5 64.5 C 36.5 79 71.5 79 78.5 64.5',
        strokeWidth: 6.4,
        role: 'crescent',
      },
    ],
    accentFills: [],
    gemDot: { cx: 54, cy: 27, r: 2.8 },
    depthOffset: { dx: 1.8, dy: 2.5, opacity: 0.62 },
    // Single-path silhouette: twin minarets + dome + cradling crescent
    monochromePath:
      'M28,37 C28,35.2 29.4,33.8 31,33.8 C32.6,33.8 34,35.2 34,37 L34,61 L28,61 Z ' +
      'M74,37 C74,35.2 75.4,33.8 77,33.8 C78.6,33.8 80,35.2 80,37 L80,61 L74,61 Z ' +
      'M54,24.2 A2.8,2.8 0 1,1 53.99,24.2 Z ' +
      'M54,32.5 C47,37 40,44 40,52 L40,62 L68,62 L68,52 C68,44 61,37 54,32.5 Z ' +
      'M46.2,59 L46.2,52.5 C46.2,47.2 50.6,42.5 54,40 C57.4,42.5 61.8,47.2 61.8,52.5 L61.8,59 Z ' +
      'M26.8,65.5 C34.5,82.8 73.5,82.8 81.2,65.5 L75.6,63 C69.5,75.4 38.5,75.4 32.4,63 Z',
    splashMotion: {
      label: 'Minarets Rise + Dome Glow Pulse',
      durationMs: 600,
      description: 'Twin minarets rise cleanly over 400ms as the central dome & crescent pulse to 600ms.',
    },
  },

  // ─── EDITION 3: MAMLUK STAR ───
  3: {
    id: 3,
    palette: EDITION_PALETTES[3],
    backingFills: [
      {
        // Central Sanctuary Octagon Jewel Backing
        d: 'M 54 40 L 68 54 L 54 68 L 40 54 Z',
        fill: 'jewel-glass',
        role: 'jewel',
      },
    ],
    primaryStrokes: [
      {
        // Khatam Square A (0 deg) — Sharia-safe 8-point star (two overlapping squares)
        d: 'M 36.5 34.5 L 71.5 34.5 Q 73.5 34.5 73.5 36.5 L 73.5 71.5 Q 73.5 73.5 71.5 73.5 L 36.5 73.5 Q 34.5 73.5 34.5 71.5 L 34.5 36.5 Q 34.5 34.5 36.5 34.5 Z',
        strokeWidth: 6.0,
        role: 'star-a',
      },
      {
        // Khatam Square B (rotated 45 deg)
        d: 'M 54 26.4 L 81.6 54 L 54 81.6 L 26.4 54 Z',
        strokeWidth: 6.0,
        role: 'star-b',
      },
    ],
    accentFills: [
      {
        // Inner Golden Sanctuary Diamond Crest
        d: 'M 54 44 L 63 54 L 54 64 L 45 54 Z',
        fill: 'gold',
        role: 'jewel',
      },
    ],
    gemDot: { cx: 54, cy: 54, r: 2.8 },
    depthOffset: { dx: 1.8, dy: 2.5, opacity: 0.65 },
    // Clean single-path 8-point Khatam outer contour + octagonal cutout + inner diamond jewel (no checkerboard corners)
    monochromePath:
      'M54,22.2 L62.1,30.3 L73.5,30.3 L73.5,41.7 L85.8,54 L73.5,66.3 L73.5,77.7 L62.1,77.7 L54,85.8 L45.9,77.7 L34.5,77.7 L34.5,66.3 L22.2,54 L34.5,41.7 L34.5,30.3 L45.9,30.3 Z ' +
      'M54,35.6 L46.4,39.2 L39.2,46.4 L35.6,54 L39.2,61.6 L46.4,68.8 L54,72.4 L61.6,68.8 L68.8,61.6 L72.4,54 L68.8,46.4 L61.6,39.2 Z ' +
      'M54,44.5 L62.5,54 L54,63.5 L45.5,54 Z',
    splashMotion: {
      label: 'Starburst Rotate-In',
      durationMs: 600,
      description: 'Interlocking 8-point Mamluk squares rotate into alignment over 600ms with central jewel reveal.',
    },
  },

  // ─── EDITION 4: SIRAJ STAR ───
  4: {
    id: 4,
    palette: EDITION_PALETTES[4],
    backingFills: [
      {
        // Fanous Dome Cap
        d: 'M 47.5 46 C 47.5 40.5 60.5 40.5 60.5 46 Z',
        fill: 'gold',
        role: 'flame',
      },
    ],
    primaryStrokes: [
      {
        // Rub el Hizb Square A (0 deg)
        d: 'M 36 35 L 72 35 Q 73 35 73 36 L 73 72 Q 73 73 72 73 L 36 73 Q 35 73 35 72 L 35 36 Q 35 35 36 35 Z',
        strokeWidth: 6.0,
        role: 'star-a',
      },
      {
        // Rub el Hizb Square B (45 deg)
        d: 'M 54 27.1 L 80.9 54 L 54 80.9 L 27.1 54 Z',
        strokeWidth: 6.0,
        role: 'star-b',
      },
      {
        // Bold Central Siraj Fanous Lamp Body
        d: 'M 46.5 46 L 61.5 46 L 58 63.5 L 50 63.5 Z',
        strokeWidth: 6.0,
        fill: 'gold',
        role: 'lamp',
      },
    ],
    accentFills: [
      {
        // Luminous Inner Flame Tear rendered ON TOP of lamp body
        d: 'M 54 47.5 C 50.2 52.5 50.2 58 54 61 C 57.8 58 57.8 52.5 54 47.5 Z',
        fill: 'jewel-glass',
        role: 'flame',
      },
    ],
    gemDot: { cx: 54, cy: 54.5, r: 2.6 },
    depthOffset: { dx: 1.8, dy: 2.5, opacity: 0.62 },
    // Clean single-path Rub el Hizb outer contour + octagonal cutout + Fanous lamp with flame cutout
    monochromePath:
      'M54,22.8 L61.9,30.7 L73.2,30.7 L73.2,42 L85.2,54 L73.2,66 L73.2,77.3 L61.9,77.3 L54,85.2 L46.1,77.3 L34.8,77.3 L34.8,66 L22.8,54 L34.8,42 L34.8,30.7 L46.1,30.7 Z ' +
      'M54,36.2 L46.8,39.6 L39.6,46.8 L36.2,54 L39.6,61.2 L46.8,68.4 L54,71.8 L61.2,68.4 L68.4,61.2 L71.8,54 L68.4,46.8 L61.2,39.6 Z ' +
      'M47.5,46 C47.5,40.5 60.5,40.5 60.5,46 L62.5,46 L59,65 L49,65 L45.5,46 Z ' +
      'M54,48 C50.8,52.8 50.8,57.5 54,60.5 C57.2,57.5 57.2,52.8 54,48 Z',
    splashMotion: {
      label: 'Lamp Glow Breathe',
      durationMs: 600,
      description: 'Rub-el-Hizb rosette settles as the central Siraj Fanous lamp breathes warmly into focus over 600ms.',
    },
  },
};

export function getEditionGeometry(edition: number): EditionGeometrySpec {
  const safeId = (Math.max(0, Math.min(4, Math.floor(edition))) || 0) as LogoEditionIndex;
  return EDITION_GEOMETRIES[safeId];
}

/**
 * Generates a self-contained SVG string for any edition and optical variant.
 * Zero SVG <filter> / drop-shadow / backdrop-filter.
 */
export function buildEditionSvgString(
  edition: LogoEditionIndex,
  options: {
    size?: number;
    variant?: LogoOpticalVariant;
    idPrefix?: string;
    themeTokens?: boolean;
    printMode?: PdfPrintMode;
  } = {}
): string {
  const spec = getEditionGeometry(edition);
  const {
    size = 108,
    variant = 'launcher',
    idPrefix = `siraj-icon-${spec.id}-${variant}`,
    themeTokens = false,
    printMode = 'color',
  } = options;

  if (variant === 'monochrome') {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="${size}" height="${size}" fill="none">` +
      `<path d="${spec.monochromePath}" fill="currentColor" fill-rule="evenodd" clip-rule="evenodd"/>` +
      `</svg>`
    );
  }

  const isGrayscalePrint = printMode === 'grayscale';
  const isCompact = variant === 'compact';
  // Compact 24-48dp crops tightly to the 66dp safe zone (18..90 -> 72x72) and removes outer rings/particles
  const viewBox = isCompact ? '18 18 72 72' : '0 0 108 108';

  const bgCenter = isGrayscalePrint ? '#272E3B' : spec.palette.bgCenter;
  const bgMid = isGrayscalePrint ? '#181E29' : spec.palette.bgMid;
  const bgEdge = isGrayscalePrint ? '#0B0F17' : spec.palette.bgEdge;
  const depthColor = isGrayscalePrint ? '#05070B' : spec.palette.depthColor;
  const goldStart = isGrayscalePrint
    ? '#E2C96B'
    : themeTokens
      ? `var(--accent-secondary, ${spec.palette.goldStart})`
      : spec.palette.goldStart;
  const goldEnd = isGrayscalePrint
    ? '#A37E1B'
    : themeTokens
      ? `var(--accent-primary, ${spec.palette.goldEnd})`
      : spec.palette.goldEnd;
  const gemColor = isGrayscalePrint ? '#F3F4F6' : spec.palette.gemColor;

  if (isGrayscalePrint && variant === 'print') {
    // Auto monochrome-gold variant for B&W / grayscale print mode
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="${size}" height="${size}" fill="none">` +
      `<defs><linearGradient id="${idPrefix}-mono-gold" gradientUnits="userSpaceOnUse" x1="22" y1="22" x2="86" y2="86">` +
      `<stop offset="0%" stop-color="#E2C96B"/><stop offset="100%" stop-color="#9A7818"/></linearGradient></defs>` +
      `<circle cx="54" cy="54" r="52" fill="#181E29" stroke="url(#${idPrefix}-mono-gold)" stroke-width="2.2"/>` +
      `<circle cx="54" cy="54" r="46" fill="none" stroke="#9A7818" stroke-width="0.75" opacity="0.45"/>` +
      `<path d="${spec.monochromePath}" fill="url(#${idPrefix}-mono-gold)" fill-rule="evenodd" clip-rule="evenodd"/>` +
      `<circle cx="${spec.gemDot.cx}" cy="${spec.gemDot.cy}" r="${spec.gemDot.r}" fill="#F8FAFC"/>` +
      `</svg>`
    );
  }

  const defs =
    `<defs>` +
    `<radialGradient id="${idPrefix}-bg" cx="50%" cy="46%" r="64%">` +
    `<stop offset="0%" stop-color="${bgCenter}"/>` +
    `<stop offset="55%" stop-color="${bgMid}"/>` +
    `<stop offset="100%" stop-color="${bgEdge}"/>` +
    `</radialGradient>` +
    `<linearGradient id="${idPrefix}-gold" gradientUnits="userSpaceOnUse" x1="22" y1="22" x2="86" y2="86">` +
    `<stop offset="0%" stop-color="${goldStart}"/>` +
    `<stop offset="100%" stop-color="${goldEnd}"/>` +
    `</linearGradient>` +
    `<linearGradient id="${idPrefix}-glass" x1="0%" y1="0%" x2="0%" y2="100%">` +
    `<stop offset="0%" stop-color="${bgCenter}" stop-opacity="0.72"/>` +
    `<stop offset="100%" stop-color="${bgEdge}" stop-opacity="0.92"/>` +
    `</linearGradient>` +
    `</defs>`;

  const bgLayer = isCompact
    ? ''
    : `<g id="${idPrefix}-bg-layer">` +
      (variant === 'print'
        ? `<circle cx="54" cy="54" r="52" fill="url(#${idPrefix}-bg)" stroke="url(#${idPrefix}-gold)" stroke-width="1.6"/>`
        : `<rect x="0" y="0" width="108" height="108" rx="24" fill="url(#${idPrefix}-bg)"/>`) +
      `<path d="${GUILLOCHE_RING_PATH}" fill="none" stroke="#FFF4B8" stroke-width="0.75" opacity="0.08"/>` +
      `</g>`;

  // Baked darker offset path behind emblem (NO SVG filters)
  const depthLayer =
    `<g transform="translate(${spec.depthOffset.dx} ${spec.depthOffset.dy})" opacity="${spec.depthOffset.opacity}">` +
    spec.backingFills
      .map((f) => `<path d="${f.d}" fill="${depthColor}"/>`)
      .join('') +
    spec.primaryStrokes
      .map(
        (s) =>
          `<path d="${s.d}" stroke="${depthColor}" stroke-width="${s.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" fill="${s.fill ? depthColor : 'none'}"${s.transform ? ` transform="${s.transform}"` : ''}/>`
      )
      .join('') +
    spec.accentFills
      .map((f) => `<path d="${f.d}" fill="${depthColor}"/>`)
      .join('') +
    `</g>`;

  const resolveFill = (fill?: string): string => {
    if (!fill) return 'none';
    if (fill === 'gold') return `url(#${idPrefix}-gold)`;
    if (fill === 'gem') return gemColor;
    if (fill === 'jewel-glass') return `url(#${idPrefix}-glass)`;
    if (fill === 'kaaba-top') return '#273043';
    if (fill === 'kaaba-left') return '#151B29';
    if (fill === 'kaaba-right') return '#0B0F18';
    return fill;
  };

  const backStrokes = spec.primaryStrokes.filter((s) => s.layer === 'back');
  const frontStrokes = spec.primaryStrokes.filter((s) => s.layer !== 'back');

  const fgLayer =
    `<g id="${idPrefix}-fg-layer">` +
    backStrokes
      .map(
        (s) =>
          `<path d="${s.d}" stroke="url(#${idPrefix}-gold)" stroke-width="${s.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" fill="${resolveFill(s.fill)}"${s.transform ? ` transform="${s.transform}"` : ''}/>`
      )
      .join('') +
    spec.backingFills
      .map(
        (f) =>
          `<path d="${f.d}" fill="${resolveFill(f.fill)}"${f.fillOpacity !== undefined ? ` fill-opacity="${f.fillOpacity}"` : ''}/>`
      )
      .join('') +
    frontStrokes
      .map(
        (s) =>
          `<path d="${s.d}" stroke="url(#${idPrefix}-gold)" stroke-width="${s.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" fill="${resolveFill(s.fill)}"${s.transform ? ` transform="${s.transform}"` : ''}/>`
      )
      .join('') +
    spec.accentFills
      .map(
        (f) =>
          `<path d="${f.d}" fill="${resolveFill(f.fill)}"${f.fillOpacity !== undefined ? ` fill-opacity="${f.fillOpacity}"` : ''}/>`
      )
      .join('') +
    `<circle cx="${spec.gemDot.cx}" cy="${spec.gemDot.cy}" r="${spec.gemDot.r}" fill="${gemColor}"/>` +
    `</g>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}" fill="none">` +
    defs +
    bgLayer +
    depthLayer +
    fgLayer +
    `</svg>`
  );
}

// ─── CANONICAL SURFACE DESCRIPTORS (I2 PROPAGATION MATRIX) ───

export function getNotificationSmallIconName(edition: number): string {
  const spec = getEditionGeometry(edition);
  return `ic_stat_siraj_ed${spec.id}`;
}

export function getNotificationLargeIconName(edition: number): string {
  const spec = getEditionGeometry(edition);
  return `ic_launcher_logo_${spec.id + 1}_foreground`;
}

export function getQsTileIconName(edition: number): string {
  const spec = getEditionGeometry(edition);
  return `ic_qs_siraj_ed${spec.id}`;
}

export function getShortcutIconName(edition: number): string {
  const spec = getEditionGeometry(edition);
  return `ic_shortcut_siraj_ed${spec.id}`;
}

export function getWidgetSealIconName(edition: number): string {
  const spec = getEditionGeometry(edition);
  return `ic_widget_seal_ed${spec.id}`;
}

export function getClipStudioSealSpec(edition: number) {
  const spec = getEditionGeometry(edition);
  return {
    edition: spec.id,
    name: spec.palette.name,
    ringColor: spec.palette.goldStart,
    secondaryColor: spec.palette.goldEnd,
    backdropColor: spec.palette.bgMid,
    svgCompact: buildEditionSvgString(spec.id, { size: 64, variant: 'compact', idPrefix: `clip-seal-ed${spec.id}` }),
  };
}

export function getWidgetWordmarkSealSpec(edition: number) {
  const spec = getEditionGeometry(edition);
  return {
    edition: spec.id,
    name: spec.palette.name,
    accentColor: spec.palette.goldStart,
    backdropColor: spec.palette.bgMid,
    iconName: getWidgetSealIconName(spec.id),
    svgCompact: buildEditionSvgString(spec.id, { size: 32, variant: 'compact', idPrefix: `widget-seal-ed${spec.id}` }),
  };
}

export function getPdfBrandVectorMeta(edition: number, printMode: PdfPrintMode = 'color') {
  const spec = getEditionGeometry(edition);
  return {
    edition: spec.id,
    name: spec.palette.name,
    variant: 'print' as const,
    printMode,
    isVector: true,
    vectorId: `siraj-pdf-vector-ed${spec.id}-${printMode}`,
    palette: spec.palette,
  };
}

export const PDF_PRINT_MODE_KEY = 'siraj_pdf_print_mode';

export function getSavedPdfPrintMode(): PdfPrintMode {
  if (typeof window === 'undefined') return 'color';
  try {
    const saved = localStorage.getItem(PDF_PRINT_MODE_KEY);
    if (saved === 'grayscale' || saved === 'color') return saved;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(monochrome)').matches) {
      return 'grayscale';
    }
  } catch {
    // non-fatal
  }
  return 'color';
}

export function setSavedPdfPrintMode(mode: PdfPrintMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PDF_PRINT_MODE_KEY, mode);
  } catch {
    // non-fatal
  }
}

