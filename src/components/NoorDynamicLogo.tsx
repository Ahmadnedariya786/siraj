/**
 * SIRAJ — 5-EDITION LAYERED ISLAMIC EMBLEM ENGINE (v3.1)
 *
 * Single-source layered icon & motion identity system:
 *  - Edition 0: Royal Mihrab (Deep Emerald-Teal + Pointed Sanctuary Arch & Siraj Crescent)
 *  - Edition 1: Kaaba Orbit (Onyx-Indigo + Isometric Kaaba & Tawaf Orbit)
 *  - Edition 2: Haramain Crest (Midnight-Blue + Twin Minarets, Dome & Cradling Crescent)
 *  - Edition 3: Mamluk Star (Indigo-Black + 8-Point Khatam Lattice & Sanctuary Jewel)
 *  - Edition 4: Siraj Star (Deep-Teal + Rub-el-Hizb Rosette & Fanous Lamp)
 *
 * Strict Guarantees:
 *  - Zero SVG <filter> / drop-shadow and ZERO backdrop-filter (depth via baked offset path)
 *  - Structural foreground strokes >= 6dp in 108dp canonical viewport
 *  - Optical variants: 'launcher' (108dp), 'compact' (24-48dp core only), 'print' (512pt), 'monochrome'
 *  - Splash 600ms motion identity (reduced-motion / Fluid OFF -> static final frame)
 *  - Synchronized with Android LauncherAliasPlugin & themed icon preference
 */

import React, { memo, useMemo, useEffect, useState, useCallback } from 'react';
import { setNativeLauncherIcon } from '@/lib/launcher-icon';
import {
  buildEditionSvgString,
  getEditionGeometry,
  GUILLOCHE_RING_PATH,
  type LogoEditionIndex,
  type LogoOpticalVariant,
} from '@/lib/logo-spec';

export type NoorLogoEditionId = LogoEditionIndex;
export type NoorLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type NoorLogoVariant = 'auto' | LogoOpticalVariant;

export interface LogoEditionMeta {
  id: NoorLogoEditionId;
  name: string;
  shortName: string;
  shortLabel: string;
  cardTitle: string;
  fullTitle: string;
  subtitle: string;
  arabicName: string;
  aliasKey: string;
}

export interface NoorDynamicLogoProps {
  edition?: NoorLogoEditionId;
  size?: NoorLogoSize;
  customSize?: number;
  variant?: NoorLogoVariant;
  splash?: boolean;
  animated?: boolean;
  showBadge?: boolean;
  className?: string;
  onClick?: () => void;
  noFilters?: boolean;
}

export const NOOR_LOGO_EDITIONS: readonly LogoEditionMeta[] = [
  {
    id: 0,
    name: 'Royal Mihrab & Mushaf',
    shortName: 'Royal Mihrab',
    shortLabel: 'Royal\nMihrab',
    cardTitle: 'Royal Mihrab',
    fullTitle: 'Royal Mihrab & Sacred Sanctuary (Flagship)',
    subtitle: 'Deep Emerald-Teal Jewel, Bold Pointed Arch & Siraj Crescent',
    arabicName: 'المحراب الملكي وصرح السراج الشريف',
    aliasKey: 'royal-mihrab',
  },
  {
    id: 1,
    name: 'Kaaba Orbit & Celestial Tawaf',
    shortName: 'Kaaba Orbit',
    shortLabel: 'Kaaba\nOrbit',
    cardTitle: 'Kaaba Orbit',
    fullTitle: 'Kaaba Orbit & Celestial Tawaf',
    subtitle: 'Onyx-Indigo Jewel, Isometric Kaaba & Sweeping Tawaf Orbit',
    arabicName: 'طواف الكعبة الشريفة المداري',
    aliasKey: 'kaaba-orbit',
  },
  {
    id: 2,
    name: 'Haramain Sanctuary Crest & Minarets',
    shortName: 'Haramain Crest',
    shortLabel: 'Haramain\nCrest',
    cardTitle: 'Haramain Crest',
    fullTitle: 'Haramain Crest & Twin Minarets',
    subtitle: 'Midnight-Blue Jewel, Illuminated Dome & Twin Minarets',
    arabicName: 'صرح الحرمين الشريفين والمآذن العالية',
    aliasKey: 'haramain-crest',
  },
  {
    id: 3,
    name: 'Mamluk Royal Starburst & Sanctuary',
    shortName: 'Mamluk Star',
    shortLabel: 'Mamluk\nStar',
    cardTitle: 'Mamluk Star',
    fullTitle: 'Mamluk Royal Starburst & Kaaba Sanctuary',
    subtitle: 'Indigo-Black Jewel, 8-Point Khatam Lattice & Sanctuary Diamond',
    arabicName: 'النجمة المملوكية ومحراب القبلة',
    aliasKey: 'mamluk-star',
  },
  {
    id: 4,
    name: 'Siraj Star Emblem & Rub el Hizb',
    shortName: 'Siraj Star',
    shortLabel: 'Siraj\nStar',
    cardTitle: 'Siraj Star',
    fullTitle: 'Siraj Star Emblem & Rub el Hizb',
    subtitle: 'Deep-Teal Jewel, Rub el Hizb Frame & Radiant Fanous Lamp',
    arabicName: 'نجمة السراج والمصباح المنير',
    aliasKey: 'siraj-star',
  },
] as const;

export const SELECTED_LOGO_KEY = 'siraj_selected_logo_edition';
const LEGACY_SELECTED_LOGO_KEY = 'noor_selected_logo_edition';
const STORAGE_LAUNCH_KEY = 'siraj_logo_launch_edition_v1';
const STORAGE_MANUAL_KEY = 'siraj_logo_manual_edition';
export const FOLLOW_THEMED_ICONS_KEY = 'siraj_follow_themed_icons';
export const LOGO_EDITION_CHANGE_EVENT = 'siraj-logo-edition-change';
export const LOGO_EDITION_CHANGED_EVENT = 'siraj-logo-edition-changed';

export function getSelectedLogoEdition(): NoorLogoEditionId {
  if (typeof window === 'undefined') return 0;
  try {
    const val = localStorage.getItem(SELECTED_LOGO_KEY) || localStorage.getItem(LEGACY_SELECTED_LOGO_KEY);
    if (val !== null) {
      const idx = parseInt(val, 10);
      if (!isNaN(idx) && idx >= 0 && idx <= 4) {
        return idx as NoorLogoEditionId;
      }
    }
    const manual = localStorage.getItem(STORAGE_MANUAL_KEY);
    if (manual !== null) {
      const idx = parseInt(manual, 10);
      if (!isNaN(idx) && idx >= 0 && idx <= 4) {
        return idx as NoorLogoEditionId;
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

export function getActiveLogoEdition(): NoorLogoEditionId {
  return getSelectedLogoEdition();
}

export function getFollowThemedIcons(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(FOLLOW_THEMED_ICONS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSelectedLogoEdition(edition: NoorLogoEditionId): void {
  if (typeof window === 'undefined') return;
  try {
    const safeId = (Math.max(0, Math.min(4, Math.floor(edition))) || 0) as NoorLogoEditionId;
    localStorage.setItem(SELECTED_LOGO_KEY, String(safeId));
    localStorage.setItem(LEGACY_SELECTED_LOGO_KEY, String(safeId));
    localStorage.setItem(STORAGE_MANUAL_KEY, String(safeId));
    localStorage.setItem(STORAGE_LAUNCH_KEY, String(safeId));

    (window as unknown as { __NOOR_LOGO_EDITION?: number }).__NOOR_LOGO_EDITION = safeId;
    if (typeof document !== 'undefined') {
      document.getElementById('initial-splash-emblem')?.setAttribute('data-edition', String(safeId));
    }

    window.dispatchEvent(new CustomEvent(LOGO_EDITION_CHANGE_EVENT, { detail: { edition: safeId } }));
    window.dispatchEvent(new CustomEvent(LOGO_EDITION_CHANGED_EVENT, { detail: safeId }));
    window.dispatchEvent(new CustomEvent('noor-logo-edition-change', { detail: { edition: safeId } }));
    window.dispatchEvent(new CustomEvent('noor-logo-edition-changed', { detail: safeId }));

    const aliasKey = NOOR_LOGO_EDITIONS[safeId]?.aliasKey || 'royal-mihrab';
    void setNativeLauncherIcon(safeId, aliasKey, getFollowThemedIcons());
  } catch (e) {
    console.warn('Failed to persist logo edition:', e);
  }
}

export function cycleLogoEdition(): NoorLogoEditionId {
  const current = getSelectedLogoEdition();
  const next = ((current + 1) % 5) as NoorLogoEditionId;
  setSelectedLogoEdition(next);
  return next;
}

const SIZE_MAP: Record<NoorLogoSize, number> = {
  xs: 24,
  sm: 36,
  md: 48,
  lg: 72,
  xl: 108,
};

function resolveOpticalVariant(variant: NoorLogoVariant, dimension: number): LogoOpticalVariant {
  if (variant !== 'auto') return variant;
  if (dimension <= 48) return 'compact';
  if (dimension >= 256) return 'print';
  return 'launcher';
}

/**
 * Returns a self-contained SVG string for offscreen HTML5 canvas rendering / PDF export / print.
 */
export function getLogoEditionStaticSvgString(
  edition: NoorLogoEditionId = 0,
  size = 200,
  variant?: LogoOpticalVariant
): string {
  const safeId = (Math.max(0, Math.min(4, Math.floor(edition))) || 0) as NoorLogoEditionId;
  const resolvedVariant: LogoOpticalVariant =
    variant ?? (size <= 48 ? 'compact' : size >= 256 ? 'print' : 'launcher');
  return buildEditionSvgString(safeId, { size, variant: resolvedVariant });
}

// ─── SPLASH 600ms MOTION IDENTITY CLASS MAPPING ───

function getSplashRoleStyle(
  edition: NoorLogoEditionId,
  role: string,
  shouldSplashAnimate: boolean
): React.CSSProperties | undefined {
  if (!shouldSplashAnimate) return undefined;

  if (edition === 0) {
    if (role === 'arch') {
      return {
        strokeDasharray: '180',
        strokeDashoffset: '0',
        animation: 'sirajSplashArchDraw 440ms cubic-bezier(0.22, 1, 0.36, 1) both',
      };
    }
    if (role === 'crescent' || role === 'flame' || role === 'gem') {
      return {
        animation: 'sirajSplashCrescentFade 380ms ease-out 220ms both',
      };
    }
  }

  if (edition === 1) {
    if (role === 'kaaba') {
      return {
        transformOrigin: '54px 51px',
        animation: 'sirajSplashKaabaPop 340ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
      };
    }
    if (role === 'orbit' || role === 'gem') {
      return {
        strokeDasharray: '140',
        strokeDashoffset: '0',
        animation: 'sirajSplashOrbitDraw 460ms cubic-bezier(0.22, 1, 0.36, 1) 140ms both',
      };
    }
  }

  if (edition === 2) {
    if (role === 'minaret') {
      return {
        transformOrigin: '54px 63px',
        animation: 'sirajSplashMinaretsRise 400ms cubic-bezier(0.22, 1, 0.36, 1) both',
      };
    }
    if (role === 'dome' || role === 'dome-glow' || role === 'crescent' || role === 'gem') {
      return {
        transformOrigin: '54px 54px',
        animation: 'sirajSplashDomeGlow 420ms ease-out 180ms both',
      };
    }
  }

  if (edition === 3) {
    if (role === 'star-a' || role === 'star-b') {
      return {
        transformOrigin: '54px 54px',
        animation: 'sirajSplashStarRotate 600ms cubic-bezier(0.22, 1, 0.36, 1) both',
      };
    }
    if (role === 'jewel' || role === 'gem') {
      return {
        transformOrigin: '54px 54px',
        animation: 'sirajSplashCrescentFade 360ms ease-out 240ms both',
      };
    }
  }

  if (edition === 4) {
    if (role === 'star-a' || role === 'star-b') {
      return {
        transformOrigin: '54px 54px',
        animation: 'sirajSplashRosetteSettle 360ms cubic-bezier(0.22, 1, 0.36, 1) both',
      };
    }
    if (role === 'lamp' || role === 'flame' || role === 'gem') {
      return {
        transformOrigin: '54px 54px',
        animation: 'sirajSplashLampBreathe 600ms ease-in-out both',
      };
    }
  }

  return undefined;
}

// ─── MAIN LAYERED EMBLEM COMPONENT ───

export const NoorDynamicLogo: React.FC<NoorDynamicLogoProps> = ({
  edition,
  size = 'md',
  customSize,
  variant = 'auto',
  splash = false,
  animated = true,
  showBadge = false,
  className = '',
  onClick,
}) => {
  const [selectedEdition, setSelectedEdition] = useState<NoorLogoEditionId>(() => getSelectedLogoEdition());

  useEffect(() => {
    if (edition !== undefined) return;
    const handleUpdate = () => {
      setSelectedEdition(getSelectedLogoEdition());
    };
    window.addEventListener(LOGO_EDITION_CHANGE_EVENT, handleUpdate);
    window.addEventListener(LOGO_EDITION_CHANGED_EVENT, handleUpdate);
    window.addEventListener('noor-logo-edition-change', handleUpdate);
    window.addEventListener('noor-logo-edition-changed', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(LOGO_EDITION_CHANGE_EVENT, handleUpdate);
      window.removeEventListener(LOGO_EDITION_CHANGED_EVENT, handleUpdate);
      window.removeEventListener('noor-logo-edition-change', handleUpdate);
      window.removeEventListener('noor-logo-edition-changed', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [edition]);

  const activeEdition: NoorLogoEditionId = useMemo(() => {
    if (edition !== undefined) {
      return (Math.max(0, Math.min(4, Math.floor(edition))) || 0) as NoorLogoEditionId;
    }
    return selectedEdition;
  }, [edition, selectedEdition]);

  const currentMeta = NOOR_LOGO_EDITIONS[activeEdition] || NOOR_LOGO_EDITIONS[0];
  const dimension = customSize ?? SIZE_MAP[size];
  const opticalVariant = resolveOpticalVariant(variant, dimension);
  const spec = getEditionGeometry(activeEdition);

  const isCompact = opticalVariant === 'compact';
  const isMonochrome = opticalVariant === 'monochrome';
  const viewBox = isCompact ? '18 18 72 72' : '0 0 108 108';
  const prefix = `siraj-logo-${activeEdition}-${opticalVariant}-${splash ? 'sp' : 'ui'}`;

  const shouldSplashAnimate = splash && animated && !isCompact && !isMonochrome;
  const shouldIdleAnimate = !splash && animated && !isCompact && !isMonochrome;

  const resolveFill = (fill?: string): string => {
    if (!fill) return 'none';
    if (fill === 'gold') return `url(#${prefix}-gold)`;
    if (fill === 'gem') return spec.palette.gemColor;
    if (fill === 'jewel-glass') return `url(#${prefix}-glass)`;
    if (fill === 'kaaba-top') return '#273043';
    if (fill === 'kaaba-left') return '#151B29';
    if (fill === 'kaaba-right') return '#0B0F18';
    return fill;
  };

  const backStrokes = spec.primaryStrokes.filter((s) => s.layer === 'back');
  const frontStrokes = spec.primaryStrokes.filter((s) => s.layer !== 'back');

  return (
    <div
      className={`inline-flex flex-col items-center justify-center select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={`Siraj Logo — ${currentMeta.name}`}
      data-logo-edition={activeEdition}
      data-logo-variant={opticalVariant}
    >
      {/* Pure GPU-Composited Keyframes (No backdrop-filter, No SVG drop-shadow) */}
      <style>{`
        @keyframes sirajSplashArchDraw {
          0% { stroke-dashoffset: 180; opacity: 0.35; }
          100% { stroke-dashoffset: 0; opacity: 1; }
        }
        @keyframes sirajSplashCrescentFade {
          0% { opacity: 0; transform: scale(0.88); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes sirajSplashKaabaPop {
          0% { opacity: 0; transform: scale(0.72); }
          70% { opacity: 1; transform: scale(1.05); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes sirajSplashOrbitDraw {
          0% { stroke-dashoffset: 140; opacity: 0; }
          100% { stroke-dashoffset: 0; opacity: 1; }
        }
        @keyframes sirajSplashMinaretsRise {
          0% { opacity: 0; transform: translateY(14px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes sirajSplashDomeGlow {
          0% { opacity: 0.25; transform: scale(0.92); }
          60% { opacity: 1; transform: scale(1.04); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes sirajSplashStarRotate {
          0% { opacity: 0; transform: rotate(-45deg) scale(0.78); }
          100% { opacity: 1; transform: rotate(0deg) scale(1); }
        }
        @keyframes sirajSplashRosetteSettle {
          0% { opacity: 0.3; transform: scale(0.88); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes sirajSplashLampBreathe {
          0% { opacity: 0.3; transform: scale(0.86); }
          55% { opacity: 1; transform: scale(1.06); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes sirajIdleBreathe {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.025); }
        }
        html.no-animations .siraj-splash-anim,
        [data-animations="off"] .siraj-splash-anim {
          animation: none !important;
          stroke-dashoffset: 0 !important;
          opacity: 1 !important;
          transform: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .siraj-splash-anim,
          .siraj-idle-anim {
            animation: none !important;
            stroke-dashoffset: 0 !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      <svg
        width={dimension}
        height={dimension}
        viewBox={viewBox}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none"
      >
        {isMonochrome ? (
          <path
            d={spec.monochromePath}
            fill="currentColor"
            fillRule="evenodd"
            clipRule="evenodd"
          />
        ) : (
          <>
            <defs>
              <radialGradient id={`${prefix}-bg`} cx="50%" cy="46%" r="64%">
                <stop offset="0%" stopColor={spec.palette.bgCenter} />
                <stop offset="55%" stopColor={spec.palette.bgMid} />
                <stop offset="100%" stopColor={spec.palette.bgEdge} />
              </radialGradient>
              <linearGradient id={`${prefix}-gold`} gradientUnits="userSpaceOnUse" x1="22" y1="22" x2="86" y2="86">
                <stop offset="0%" stopColor={splash ? `var(--accent-secondary, ${spec.palette.goldStart})` : spec.palette.goldStart} />
                <stop offset="100%" stopColor={splash ? `var(--accent-primary, ${spec.palette.goldEnd})` : spec.palette.goldEnd} />
              </linearGradient>
              <linearGradient id={`${prefix}-glass`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={spec.palette.bgCenter} stopOpacity="0.72" />
                <stop offset="100%" stopColor={spec.palette.bgEdge} stopOpacity="0.92" />
              </linearGradient>
            </defs>

            {/* Layer 1: Baked Jewel Gradient + 8% Guilloche Ring (launcher / print / splash only; omitted in compact) */}
            {!isCompact && (
              <g data-layer="background">
                {opticalVariant === 'print' ? (
                  <circle
                    cx="54"
                    cy="54"
                    r="52"
                    fill={`url(#${prefix}-bg)`}
                    stroke={`url(#${prefix}-gold)`}
                    strokeWidth="1.6"
                  />
                ) : (
                  <rect x="0" y="0" width="108" height="108" rx="24" fill={`url(#${prefix}-bg)`} />
                )}
                <path
                  d={GUILLOCHE_RING_PATH}
                  fill="none"
                  stroke="#FFF4B8"
                  strokeWidth="0.75"
                  opacity={0.08}
                />
              </g>
            )}

            {/* Layer 2: Baked Darker Offset Depth Path behind Emblem (Zero SVG filters) */}
            <g
              data-layer="depth"
              transform={`translate(${spec.depthOffset.dx} ${spec.depthOffset.dy})`}
              opacity={spec.depthOffset.opacity}
            >
              {spec.backingFills.map((f, idx) => (
                <path key={`df-${idx}`} d={f.d} fill={spec.palette.depthColor} />
              ))}
              {spec.primaryStrokes.map((s, idx) => (
                <path
                  key={`ds-${idx}`}
                  d={s.d}
                  stroke={spec.palette.depthColor}
                  strokeWidth={s.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill={s.fill ? spec.palette.depthColor : 'none'}
                  transform={s.transform}
                />
              ))}
              {spec.accentFills.map((f, idx) => (
                <path key={`da-${idx}`} d={f.d} fill={spec.palette.depthColor} />
              ))}
            </g>

            {/* Layer 3: Redrawn >=6dp Two-Stop Gold Gradient Emblem + Gem Highlight Dot */}
            <g
              data-layer="foreground"
              className={shouldIdleAnimate ? 'siraj-idle-anim' : undefined}
              style={
                shouldIdleAnimate
                  ? { transformOrigin: '54px 54px', animation: 'sirajIdleBreathe 4.2s ease-in-out infinite' }
                  : undefined
              }
            >
              {backStrokes.map((s, idx) => (
                <path
                  key={`bs-${idx}`}
                  d={s.d}
                  stroke={`url(#${prefix}-gold)`}
                  strokeWidth={s.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill={resolveFill(s.fill)}
                  transform={s.transform}
                  className={shouldSplashAnimate ? 'siraj-splash-anim' : undefined}
                  style={getSplashRoleStyle(activeEdition, s.role, shouldSplashAnimate)}
                />
              ))}

              {spec.backingFills.map((f, idx) => (
                <path
                  key={`bf-${idx}`}
                  d={f.d}
                  fill={resolveFill(f.fill)}
                  fillOpacity={f.fillOpacity}
                  className={shouldSplashAnimate ? 'siraj-splash-anim' : undefined}
                  style={getSplashRoleStyle(activeEdition, f.role, shouldSplashAnimate)}
                />
              ))}

              {frontStrokes.map((s, idx) => (
                <path
                  key={`fs-${idx}`}
                  d={s.d}
                  stroke={`url(#${prefix}-gold)`}
                  strokeWidth={s.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill={resolveFill(s.fill)}
                  transform={s.transform}
                  className={shouldSplashAnimate ? 'siraj-splash-anim' : undefined}
                  style={getSplashRoleStyle(activeEdition, s.role, shouldSplashAnimate)}
                />
              ))}

              {spec.accentFills.map((f, idx) => (
                <path
                  key={`af-${idx}`}
                  d={f.d}
                  fill={resolveFill(f.fill)}
                  fillOpacity={f.fillOpacity}
                  className={shouldSplashAnimate ? 'siraj-splash-anim' : undefined}
                  style={getSplashRoleStyle(activeEdition, f.role, shouldSplashAnimate)}
                />
              ))}

              <circle
                cx={spec.gemDot.cx}
                cy={spec.gemDot.cy}
                r={spec.gemDot.r}
                fill={spec.palette.gemColor}
                className={shouldSplashAnimate ? 'siraj-splash-anim' : undefined}
                style={getSplashRoleStyle(activeEdition, 'gem', shouldSplashAnimate)}
              />
            </g>
          </>
        )}
      </svg>

      {showBadge && (
        <div
          className="mt-2 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase border"
          style={{
            background: 'var(--accent-soft, rgba(212,175,55,0.12))',
            borderColor: 'var(--border, rgba(212,175,55,0.3))',
            color: 'var(--accent-text, #F3E5AB)',
          }}
        >
          ✦ {currentMeta.shortName} ✦
        </div>
      )}
    </div>
  );
};

// ─── 5-LOGO VISUAL SELECTOR GRID COMPONENT ───

export interface NoorLogoVisualPickerProps {
  className?: string;
  onSelect?: (edition: NoorLogoEditionId) => void;
}

interface LogoEditionCardProps {
  editionId: NoorLogoEditionId;
  isActive: boolean;
  onSelect: (editionId: NoorLogoEditionId) => void;
}

export const LogoEditionCard = memo<LogoEditionCardProps>(({
  editionId,
  isActive,
  onSelect,
}) => {
  const ed = NOOR_LOGO_EDITIONS[editionId];
  const palette = getEditionGeometry(editionId).palette;

  const handleClick = () => {
    onSelect(editionId);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`group relative flex flex-col items-center justify-between rounded-xl border select-none min-w-0 cursor-pointer ${
        isActive
          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border)] hover:border-[var(--accent)]/40 bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] opacity-90 hover:opacity-100'
      }`}
      style={{
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 74px',
        padding: '10px 6px',
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        position: 'relative',
        transition: 'border-color 0.15s ease, background-color 0.15s ease',
        boxShadow: isActive ? '0 2px 8px rgba(0, 0, 0, 0.25)' : 'none',
      }}
      title={`${ed.name} (Tap to set as App & Launcher Icon)`}
      aria-label={`Select ${ed.name}`}
    >
      {isActive && (
        <div
          className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center shadow-sm z-10"
          style={{ background: 'var(--accent)', color: 'var(--on-accent, #000)' }}
        >
          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      )}

      {/* Compact optical size (36dp core only inside edition jewel badge) */}
      <div
        className="flex items-center justify-center pointer-events-none shrink-0 my-0.5 mx-auto rounded-xl border border-[var(--border)]/50"
        style={{
          width: '40px',
          height: '40px',
          maxWidth: '100%',
          overflow: 'hidden',
          background: `radial-gradient(circle at 50% 45%, ${palette.bgCenter}, ${palette.bgEdge})`,
        }}
      >
        <NoorDynamicLogo edition={editionId} customSize={32} variant="compact" animated={false} noFilters={true} />
      </div>

      <span
        style={{
          fontSize: '0.68rem',
          lineHeight: 1.25,
          fontWeight: 700,
          textAlign: 'center',
          display: 'block',
          width: '100%',
          whiteSpace: 'normal',
          wordBreak: 'keep-all',
          color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)',
        }}
      >
        {ed.cardTitle || ed.shortLabel?.replace('\n', ' ') || ed.shortName}
      </span>
    </button>
  );
});

LogoEditionCard.displayName = 'LogoEditionCard';

export const NoorLogoVisualPicker: React.FC<NoorLogoVisualPickerProps> = ({
  className = '',
  onSelect,
}) => {
  const [selected, setSelected] = useState<NoorLogoEditionId>(() => getSelectedLogoEdition());

  useEffect(() => {
    const handleUpdate = () => {
      setSelected(getSelectedLogoEdition());
    };
    window.addEventListener(LOGO_EDITION_CHANGE_EVENT, handleUpdate);
    window.addEventListener(LOGO_EDITION_CHANGED_EVENT, handleUpdate);
    window.addEventListener('noor-logo-edition-change', handleUpdate);
    window.addEventListener('noor-logo-edition-changed', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(LOGO_EDITION_CHANGE_EVENT, handleUpdate);
      window.removeEventListener(LOGO_EDITION_CHANGED_EVENT, handleUpdate);
      window.removeEventListener('noor-logo-edition-change', handleUpdate);
      window.removeEventListener('noor-logo-edition-changed', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const handlePick = useCallback((edition: NoorLogoEditionId) => {
    setSelected(edition);
    setSelectedLogoEdition(edition);
    if (onSelect) {
      onSelect(edition);
    }
  }, [onSelect]);

  return (
    <div className={`space-y-2 select-none w-full ${className}`}>
      <div className="grid grid-cols-3 gap-2.5 w-full">
        {NOOR_LOGO_EDITIONS.map((ed) => (
          <LogoEditionCard
            key={ed.id}
            editionId={ed.id}
            isActive={selected === ed.id}
            onSelect={handlePick}
          />
        ))}
      </div>
    </div>
  );
};

export default NoorDynamicLogo;
