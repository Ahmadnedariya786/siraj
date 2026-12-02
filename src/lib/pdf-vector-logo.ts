/**
 * SIRAJ — PURE PDF VECTOR LOGO COMPILER (RESOLUTION-INDEPENDENT PRINT & WATERMARK ENGINE)
 *
 * Converts canonical 108×108 SVG geometries from `src/lib/logo-spec.ts` into native PDF 1.4
 * graphic operators (`m`, `l`, `c`, `h`, `f`, `f*`, `S`, `B`, `cm`, `rg`, `RG`, `w`, `1 J 1 j`).
 * Zero rasterization, crisp at 300dpi+ / 6400% PDF zoom, with automatic monochrome-gold variant
 * for grayscale / B&W print mode.
 */

import {
  getEditionGeometry,
  GUILLOCHE_RING_PATH,
  type LogoEditionIndex,
  type PdfPrintMode,
} from './logo-spec';

function hexToPdfRgb(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '0.875 0.659 0.180';
  const r = (parseInt(clean.slice(0, 2), 16) / 255).toFixed(3);
  const g = (parseInt(clean.slice(2, 4), 16) / 255).toFixed(3);
  const b = (parseInt(clean.slice(4, 6), 16) / 255).toFixed(3);
  return `${r} ${g} ${b}`;
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(3).replace(/\.?0+$/, '') || '0' : '0';
}

/**
 * Converts SVG elliptical arc `(x1, y1) -> (x2, y2)` into PDF cubic Bezier curves.
 */
function arcToCubicSegments(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArcFlag: number,
  sweepFlag: number,
  x2: number,
  y2: number
): Array<[number, number, number, number, number, number]> {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return [[x1, y1, x2, y2, x2, y2]];

  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;

  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const sign = largeArcFlag === sweepFlag ? -1 : 1;
  const num = Math.max(
    0,
    rx * rx * ry * ry - rx * rx * y1pSq - ry * ry * x1pSq
  );
  const den = rx * rx * y1pSq + ry * ry * x1pSq || 1e-9;
  const coef = sign * Math.sqrt(num / den);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const angle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    let ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    if (ux * vy - uy * vx < 0) ang = -ang;
    return ang;
  };

  const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = angle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );

  if (sweepFlag === 0 && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweepFlag === 1 && dTheta < 0) dTheta += Math.PI * 2;

  const segments = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segments;
  const out: Array<[number, number, number, number, number, number]> = [];

  for (let i = 0; i < segments; i++) {
    const t1 = theta1 + i * delta;
    const t2 = t1 + delta;
    const alpha = (4 / 3) * Math.tan((t2 - t1) / 4);

    const cos1 = Math.cos(t1);
    const sin1 = Math.sin(t1);
    const cos2 = Math.cos(t2);
    const sin2 = Math.sin(t2);

    const p1x = cos1 - alpha * sin1;
    const p1y = sin1 + alpha * cos1;
    const p2x = cos2 + alpha * sin2;
    const p2y = sin2 - alpha * cos2;

    const mapPt = (px: number, py: number): [number, number] => [
      cx + cosPhi * rx * px - sinPhi * ry * py,
      cy + sinPhi * rx * px + cosPhi * ry * py,
    ];

    const [c1x, c1y] = mapPt(p1x, p1y);
    const [c2x, c2y] = mapPt(p2x, p2y);
    const [ex, ey] = mapPt(cos2, sin2);
    out.push([c1x, c1y, c2x, c2y, ex, ey]);
  }
  return out;
}

/**
 * Compiles SVG `d` string (in 108x108 SVG top-down coordinates) into PDF path operators
 * evaluated in the active PDF transformation matrix (where `svgY -> 108 - svgY` flips Y upright).
 */
export function compileSvgPathToPdfOps(d: string): string {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return '';

  const ops: string[] = [];
  let i = 0;
  let cmd = '';
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;

  const pdfY = (y: number) => 108 - y;
  const nextNum = () => parseFloat(tokens[i++]);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z' || cmd === 'z') {
        ops.push('h');
        curX = startX;
        curY = startY;
      }
      continue;
    }

    const upper = cmd.toUpperCase();
    const isRel = cmd === cmd.toLowerCase();

    if (upper === 'M') {
      const x = nextNum() + (isRel ? curX : 0);
      const y = nextNum() + (isRel ? curY : 0);
      curX = x;
      curY = y;
      startX = x;
      startY = y;
      ops.push(`${fmt(x)} ${fmt(pdfY(y))} m`);
      cmd = isRel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = nextNum() + (isRel ? curX : 0);
      const y = nextNum() + (isRel ? curY : 0);
      curX = x;
      curY = y;
      ops.push(`${fmt(x)} ${fmt(pdfY(y))} l`);
    } else if (upper === 'H') {
      const x = nextNum() + (isRel ? curX : 0);
      curX = x;
      ops.push(`${fmt(x)} ${fmt(pdfY(curY))} l`);
    } else if (upper === 'V') {
      const y = nextNum() + (isRel ? curY : 0);
      curY = y;
      ops.push(`${fmt(curX)} ${fmt(pdfY(y))} l`);
    } else if (upper === 'C') {
      const x1 = nextNum() + (isRel ? curX : 0);
      const y1 = nextNum() + (isRel ? curY : 0);
      const x2 = nextNum() + (isRel ? curX : 0);
      const y2 = nextNum() + (isRel ? curY : 0);
      const x = nextNum() + (isRel ? curX : 0);
      const y = nextNum() + (isRel ? curY : 0);
      curX = x;
      curY = y;
      ops.push(
        `${fmt(x1)} ${fmt(pdfY(y1))} ${fmt(x2)} ${fmt(pdfY(y2))} ${fmt(x)} ${fmt(pdfY(y))} c`
      );
    } else if (upper === 'Q') {
      const qx = nextNum() + (isRel ? curX : 0);
      const qy = nextNum() + (isRel ? curY : 0);
      const x = nextNum() + (isRel ? curX : 0);
      const y = nextNum() + (isRel ? curY : 0);
      const c1x = curX + (2 / 3) * (qx - curX);
      const c1y = curY + (2 / 3) * (qy - curY);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);
      curX = x;
      curY = y;
      ops.push(
        `${fmt(c1x)} ${fmt(pdfY(c1y))} ${fmt(c2x)} ${fmt(pdfY(c2y))} ${fmt(x)} ${fmt(pdfY(y))} c`
      );
    } else if (upper === 'A') {
      const rx = nextNum();
      const ry = nextNum();
      const xRot = nextNum();
      const largeArc = nextNum();
      const sweep = nextNum();
      const x = nextNum() + (isRel ? curX : 0);
      const y = nextNum() + (isRel ? curY : 0);
      const cubics = arcToCubicSegments(curX, curY, rx, ry, xRot, largeArc, sweep, x, y);
      for (const [c1x, c1y, c2x, c2y, ex, ey] of cubics) {
        ops.push(
          `${fmt(c1x)} ${fmt(pdfY(c1y))} ${fmt(c2x)} ${fmt(pdfY(c2y))} ${fmt(ex)} ${fmt(pdfY(ey))} c`
        );
      }
      curX = x;
      curY = y;
    } else {
      i++;
    }
  }
  return ops.join('\n');
}

function pdfCirclePath(cx: number, svgCy: number, r: number): string {
  const cy = 108 - svgCy;
  const k = 0.5522847498 * r;
  return [
    `${fmt(cx)} ${fmt(cy + r)} m`,
    `${fmt(cx + k)} ${fmt(cy + r)} ${fmt(cx + r)} ${fmt(cy + k)} ${fmt(cx + r)} ${fmt(cy)} c`,
    `${fmt(cx + r)} ${fmt(cy - k)} ${fmt(cx + k)} ${fmt(cy - r)} ${fmt(cx)} ${fmt(cy - r)} c`,
    `${fmt(cx - k)} ${fmt(cy - r)} ${fmt(cx - r)} ${fmt(cy - k)} ${fmt(cx - r)} ${fmt(cy)} c`,
    `${fmt(cx - r)} ${fmt(cy + k)} ${fmt(cx - k)} ${fmt(cy + r)} ${fmt(cx)} ${fmt(cy + r)} c`,
    'h',
  ].join('\n');
}

function pdfRotateMatrixForSvg(transformStr?: string): string | null {
  if (!transformStr) return null;
  const m = transformStr.match(/rotate\(\s*([-+\d.]+)\s+([-+\d.]+)\s+([-+\d.]+)\s*\)/);
  if (!m) return null;
  const deg = parseFloat(m[1]);
  const px = parseFloat(m[2]);
  const py = 108 - parseFloat(m[3]);
  // SVG rotate(+deg) clockwise in Y-down corresponds to -deg in Y-up PDF coordinates
  const rad = (-deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const tx = px - c * px + s * py;
  const ty = py - s * px - c * py;
  return `${fmt(c)} ${fmt(s)} ${fmt(-s)} ${fmt(c)} ${fmt(tx)} ${fmt(ty)} cm`;
}

export interface PdfVectorPlacement {
  centerXPt: number;
  centerYPt: number; // PDF points from bottom edge
  sizePt: number;
  variant?: 'print' | 'compact' | 'watermark';
  printMode?: PdfPrintMode;
}

/**
 * Generates resolution-independent PDF 1.4 vector commands for one placement of the active edition.
 * Automatically renders the monochrome-gold silhouette variant when `printMode === 'grayscale'`.
 */
export function buildPdfEditionVectorOps(
  edition: LogoEditionIndex | number,
  placement: PdfVectorPlacement
): string {
  const spec = getEditionGeometry(edition);
  const { centerXPt, centerYPt, sizePt, variant = 'print', printMode = 'color' } = placement;

  const unitScale = variant === 'compact' ? sizePt / 72 : sizePt / 108;
  const originX = centerXPt - 54 * unitScale;
  const originY = centerYPt - 54 * unitScale;

  const isGrayscale = printMode === 'grayscale';
  const lines: string[] = [
    `% SIRAJ_PDF_VECTOR_BEGIN edition=${spec.id} variant=${variant} printMode=${printMode}`,
    'q',
    `${fmt(unitScale)} 0 0 ${fmt(unitScale)} ${fmt(originX)} ${fmt(originY)} cm`,
    '1 J 1 j', // round caps & joins
  ];

  const bgRgb = hexToPdfRgb(isGrayscale ? '#181E29' : spec.palette.bgMid);
  const edgeRgb = hexToPdfRgb(isGrayscale ? '#0B0F17' : spec.palette.bgEdge);
  const depthRgb = hexToPdfRgb(isGrayscale ? '#05070B' : spec.palette.depthColor);
  const goldRgb = hexToPdfRgb(isGrayscale ? '#C9A227' : spec.palette.goldStart);
  const goldStrokeRgb = hexToPdfRgb(isGrayscale ? '#A88218' : spec.palette.goldEnd);
  const gemRgb = hexToPdfRgb(isGrayscale ? '#F8FAFC' : spec.palette.gemColor);

  const resolveFillRgb = (fill?: string): string | null => {
    if (!fill) return null;
    if (fill === 'gold') return goldRgb;
    if (fill === 'gem') return gemRgb;
    if (fill === 'jewel-glass') return edgeRgb;
    if (fill === 'kaaba-top') return isGrayscale ? '0.220 0.240 0.280' : '0.153 0.188 0.263';
    if (fill === 'kaaba-left') return isGrayscale ? '0.130 0.145 0.175' : '0.082 0.106 0.161';
    if (fill === 'kaaba-right') return isGrayscale ? '0.075 0.085 0.105' : '0.043 0.059 0.094';
    return goldRgb;
  };

  if (variant === 'watermark') {
    // Delicate translucent-weight stroke watermark rings in footer (zero opaque fill)
    const wmRing = isGrayscale ? '0.420 0.360 0.180' : '0.773 0.608 0.153';
    lines.push(`${wmRing} RG`, '1.2 w', pdfCirclePath(54, 54, 49), 'S');
    lines.push('0.7 w', pdfCirclePath(54, 54, 43), 'S');
    lines.push(
      'q',
      '0.5 w',
      compileSvgPathToPdfOps(GUILLOCHE_RING_PATH),
      'S',
      'Q'
    );
    lines.push('Q', '% SIRAJ_PDF_VECTOR_END');
    return lines.join('\n');
  }

  // Background seal & guilloche ring for 'print' variant
  if (variant === 'print') {
    lines.push(`${bgRgb} rg`, pdfCirclePath(54, 54, 52), 'f');
    lines.push(`${goldStrokeRgb} RG`, '1.8 w', pdfCirclePath(54, 54, 52), 'S');
    lines.push(
      'q',
      `${goldRgb} RG`,
      '0.45 w',
      compileSvgPathToPdfOps(GUILLOCHE_RING_PATH),
      'S',
      'Q'
    );
  } else {
    // Compact badge subtle backdrop disc inside 72x72 viewBox
    lines.push(`${bgRgb} rg`, pdfCirclePath(54, 54, 34), 'f');
    lines.push(`${goldStrokeRgb} RG`, '1.5 w', pdfCirclePath(54, 54, 34), 'S');
  }

  if (isGrayscale) {
    // Monochrome-gold vector crest for grayscale / B&W print mode
    lines.push(`${goldRgb} rg`, compileSvgPathToPdfOps(spec.monochromePath), 'f*');
    lines.push(`${gemRgb} rg`, pdfCirclePath(spec.gemDot.cx, spec.gemDot.cy, spec.gemDot.r), 'f');
    lines.push('Q', '% SIRAJ_PDF_VECTOR_END');
    return lines.join('\n');
  }

  // 1. Baked depth offset layer
  lines.push(
    'q',
    `1 0 0 1 ${fmt(spec.depthOffset.dx)} ${fmt(-spec.depthOffset.dy)} cm`
  );
  for (const f of spec.backingFills) {
    lines.push(`${depthRgb} rg`, compileSvgPathToPdfOps(f.d), 'f');
  }
  for (const s of spec.primaryStrokes) {
    const rot = pdfRotateMatrixForSvg(s.transform);
    lines.push('q');
    if (rot) lines.push(rot);
    lines.push(
      `${depthRgb} RG`,
      `${fmt(s.strokeWidth)} w`,
      compileSvgPathToPdfOps(s.d),
      s.fill ? `${depthRgb} rg\nB` : 'S',
      'Q'
    );
  }
  for (const f of spec.accentFills) {
    lines.push(`${depthRgb} rg`, compileSvgPathToPdfOps(f.d), 'f');
  }
  lines.push('Q');

  // 2. Crisp Foreground Layer (>=6dp primary gold strokes, faceted backing, accent fills, gem dot)
  const renderStroke = (s: (typeof spec.primaryStrokes)[number]) => {
    const rot = pdfRotateMatrixForSvg(s.transform);
    const fillRgb = resolveFillRgb(s.fill);
    lines.push('q');
    if (rot) lines.push(rot);
    lines.push(`${goldRgb} RG`, `${fmt(s.strokeWidth)} w`, compileSvgPathToPdfOps(s.d));
    if (fillRgb) {
      lines.push(`${fillRgb} rg`, 'B');
    } else {
      lines.push('S');
    }
    lines.push('Q');
  };

  for (const s of spec.primaryStrokes.filter((x) => x.layer === 'back')) {
    renderStroke(s);
  }
  for (const f of spec.backingFills) {
    const fillRgb = resolveFillRgb(f.fill) || goldRgb;
    lines.push(`${fillRgb} rg`, compileSvgPathToPdfOps(f.d), 'f');
  }
  for (const s of spec.primaryStrokes.filter((x) => x.layer !== 'back')) {
    renderStroke(s);
  }
  for (const f of spec.accentFills) {
    const fillRgb = resolveFillRgb(f.fill) || goldRgb;
    lines.push(`${fillRgb} rg`, compileSvgPathToPdfOps(f.d), 'f');
  }

  // Gem highlight dot
  lines.push(`${gemRgb} rg`, pdfCirclePath(spec.gemDot.cx, spec.gemDot.cy, spec.gemDot.r), 'f');

  lines.push('Q', '% SIRAJ_PDF_VECTOR_END');
  return lines.join('\n');
}

/**
 * Generates combined A4 PDF vector overlay commands for Zakat & Worship certificates:
 * - Left Header Logo (`print` vector)
 * - Right Header Logo (`print` vector)
 * - Footer Watermark / Seal (`watermark` + `compact` vector)
 */
export function buildA4CertificatePdfVectorStream(params: {
  edition: LogoEditionIndex | number;
  canvasWidthPx?: number;
  canvasHeightPx?: number;
  headerPositions: Array<{ cxPx: number; cyPx: number; sizePx: number }>;
  footerWatermark?: { cxPx: number; cyPx: number; sizePx: number };
  footerCompact?: { cxPx: number; cyPx: number; sizePx: number };
  printMode?: PdfPrintMode;
}): string {
  const a4W = 595.28;
  const a4H = 841.89;
  const cw = params.canvasWidthPx || 1240;
  const ch = params.canvasHeightPx || 1754;
  const scaleX = a4W / cw;
  const scaleY = a4H / ch;
  const mode = params.printMode || 'color';

  const blocks: string[] = [];

  if (params.footerWatermark) {
    const fw = params.footerWatermark;
    blocks.push(
      buildPdfEditionVectorOps(params.edition, {
        centerXPt: fw.cxPx * scaleX,
        centerYPt: a4H - fw.cyPx * scaleY,
        sizePt: fw.sizePx * scaleX,
        variant: 'watermark',
        printMode: mode,
      })
    );
  }

  for (const hp of params.headerPositions) {
    blocks.push(
      buildPdfEditionVectorOps(params.edition, {
        centerXPt: hp.cxPx * scaleX,
        centerYPt: a4H - hp.cyPx * scaleY,
        sizePt: hp.sizePx * scaleX,
        variant: 'print',
        printMode: mode,
      })
    );
  }

  if (params.footerCompact) {
    const fc = params.footerCompact;
    blocks.push(
      buildPdfEditionVectorOps(params.edition, {
        centerXPt: fc.cxPx * scaleX,
        centerYPt: a4H - fc.cyPx * scaleY,
        sizePt: fc.sizePx * scaleX,
        variant: 'compact',
        printMode: mode,
      })
    );
  }

  return blocks.join('\n');
}
