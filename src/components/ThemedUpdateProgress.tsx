import React, { useEffect, useId, useMemo, useState } from 'react';
import { Check, Download, ExternalLink, PauseCircle, RotateCw, ShieldAlert, X } from 'lucide-react';
import { useAppTheme } from '@/lib/theme-engine';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { type ThemeId } from '@/types/theme';

export type UpdateProgressState =
  | 'connecting'
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'permission_required'
  | 'ready'
  | 'cancelled'
  | 'error';

export type UpdateProgressVariantId =
  | 'mamluk-sunburst'
  | 'obsidian-eclipse'
  | 'amethyst-tide'
  | 'horizon-dome'
  | 'celestial-orbit'
  | 'velvet-ribbon'
  | 'caravan-dune'
  | 'astrolabe-pulse';

export const THEME_PROGRESS_VARIANT: Record<ThemeId, UpdateProgressVariantId> = {
  'oxford-gold': 'mamluk-sunburst',
  'kiswah-noir': 'obsidian-eclipse',
  'imperial-violet': 'amethyst-tide',
  'madinah-emerald': 'horizon-dome',
  'istanbul-sapphire': 'celestial-orbit',
  'burgundy-velvet': 'velvet-ribbon',
  'desert-scroll': 'caravan-dune',
  'persian-indigo': 'astrolabe-pulse',
};

const THEME_ALIAS_MAP: Record<string, ThemeId> = {
  'haramain-noir': 'kiswah-noir',
  'royal-sapphire': 'istanbul-sapphire',
};

export function resolveUpdateProgressVariant(themeId?: string | null): UpdateProgressVariantId {
  if (!themeId) return 'mamluk-sunburst';
  const normalized = themeId.trim().toLowerCase();
  const canonical = (THEME_ALIAS_MAP[normalized] || normalized) as ThemeId;
  return THEME_PROGRESS_VARIANT[canonical] || 'mamluk-sunburst';
}

export interface ThemedUpdateProgressProps {
  themeId?: string;
  state: UpdateProgressState;
  progress: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speedLabel?: string;
  streamCount?: number;
  etaSeconds?: number;
  errorMessage?: string;
  onCancel?: () => void;
  onInstall?: () => void;
  onRetry?: () => void;
  onBrowserFallback?: () => void;
  compact?: boolean;
  className?: string;
}

const CALMING_CAPTIONS: Record<'en' | 'ur', readonly string[]> = {
  en: [
    'SubhanAllah · multi-stream fast sync',
    'Alhamdulillah · verifying integrity',
    'Preparing seamless update...',
    'Allahu Akbar · keeping data safe',
  ],
  ur: [
    'سبحان اللہ · تیز رفتار اپڈیٹ جاری ہے',
    'الحمد للہ · فائل کی حفاظت کی تصدیق',
    'آپ کے لیے اپڈیٹ تیار ہو رہا ہے...',
    'اللہ اکبر · آپ کا ڈیٹا مکمل محفوظ ہے',
  ],
};

function formatMB(bytes?: number): string {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return '0.0';
  return (bytes / (1024 * 1024)).toFixed(1);
}

function formatEta(etaSeconds?: number): string {
  if (typeof etaSeconds !== 'number' || !Number.isFinite(etaSeconds) || etaSeconds <= 0) {
    return '';
  }
  const totalSec = Math.ceil(etaSeconds);
  if (totalSec < 60) return `~${totalSec}s left`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `~${mins}m ${secs}s left` : `~${mins}m left`;
}

const SUNBURST_TICKS = Array.from({ length: 24 }, (_, idx) => {
  const angle = (idx / 24) * Math.PI * 2 - Math.PI / 2;
  const x1 = 24 + Math.cos(angle) * 17.5;
  const y1 = 24 + Math.sin(angle) * 17.5;
  const x2 = 24 + Math.cos(angle) * 21.8;
  const y2 = 24 + Math.sin(angle) * 21.8;
  return { idx, x1, y1, x2, y2 };
});

const EMERALD_SEGMENTS = Array.from({ length: 16 }, (_, idx) => idx);
const CARAVAN_SEGMENTS = Array.from({ length: 12 }, (_, idx) => idx);
const ASTROLABE_NODES = [15, 30, 45, 60, 75, 90];

interface VisualProps {
  variant: UpdateProgressVariantId;
  state: UpdateProgressState;
  clampedProgress: number;
  uid: string;
}

const Indicator48: React.FC<VisualProps> = ({ variant, state, clampedProgress, uid }) => {
  const isConnecting = state === 'connecting';
  const isVerifying = state === 'verifying';
  const isComplete = state === 'ready' || state === 'installing';
  const isError = state === 'error';
  const isPaused = state === 'cancelled';
  const isPermission = state === 'permission_required';
  const isActive = isConnecting || state === 'downloading' || isVerifying;

  const displayPercent = isComplete || isVerifying ? 100 : Math.round(clampedProgress);
  const ringStrokeColor = isError
    ? 'var(--danger)'
    : isPermission
    ? 'var(--warning)'
    : isComplete
    ? 'var(--success)'
    : 'var(--accent)';

  const renderCenterContent = () => {
    if (isComplete) {
      return <Check className="w-4 h-4 stroke-[2.75]" style={{ color: 'var(--success)' }} />;
    }
    if (isPermission) {
      return <ShieldAlert className="w-4 h-4 stroke-[2.25]" style={{ color: 'var(--warning)' }} />;
    }
    if (isError) {
      return <X className="w-4 h-4 stroke-[2.5]" style={{ color: 'var(--danger)' }} />;
    }
    if (isPaused) {
      return <PauseCircle className="w-4 h-4 stroke-[2.2]" style={{ color: 'var(--accent-text)' }} />;
    }
    if (isConnecting) {
      return <RotateCw className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent-text)' }} />;
    }
    return (
      <span
        className="text-[11px] font-bold leading-none select-none"
        dir="ltr"
        style={{
          color: 'var(--text-primary)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {displayPercent}%
      </span>
    );
  };

  const renderSvgBackdrop = () => {
    const rRing = 19.5;
    const circ = 2 * Math.PI * rRing;
    const dashOffset = circ * (1 - (isConnecting ? 0.22 : displayPercent / 100));

    switch (variant) {
      case 'mamluk-sunburst': {
        const litCount = isConnecting ? 6 : Math.round((displayPercent / 100) * 24);
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <g className={isConnecting ? 'siraj-upd-spin-orbit' : undefined}>
              {SUNBURST_TICKS.map((tick) => {
                const lit = tick.idx < litCount;
                return (
                  <line
                    key={tick.idx}
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    stroke={lit ? ringStrokeColor : 'var(--border)'}
                    strokeWidth={lit ? 2.1 : 1.4}
                    strokeLinecap="round"
                    opacity={lit ? 1 : 0.42}
                  />
                );
              })}
            </g>
            <circle
              cx="24"
              cy="24"
              r="14.2"
              fill="var(--surface-2)"
              stroke={isVerifying ? 'var(--accent)' : 'var(--border)'}
              strokeWidth="1.2"
            />
          </svg>
        );
      }

      case 'obsidian-eclipse': {
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <circle cx="24" cy="24" r="19.5" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="2.4" opacity="0.45" />
            <circle
              cx="24"
              cy="24"
              r={rRing}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 24 24)"
              style={{ transition: 'stroke-dashoffset 220ms ease-out' }}
            />
            {isActive && (
              <g className="siraj-upd-spin-orbit">
                <circle
                  cx="24"
                  cy="24"
                  r="22.3"
                  fill="none"
                  stroke="var(--accent-text)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeDasharray="16 125"
                  opacity="0.9"
                />
              </g>
            )}
            <circle cx="24" cy="24" r="15.5" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.9" />
          </svg>
        );
      }

      case 'amethyst-tide': {
        const clipId = `${uid}-tide-clip`;
        const fillRatio = isConnecting ? 0.35 : displayPercent / 100;
        const translateY = 40 - fillRatio * 38;
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <defs>
              <clipPath id={clipId}>
                <circle cx="24" cy="24" r="19.5" />
              </clipPath>
            </defs>
            <circle cx="24" cy="24" r="20" fill="var(--surface-2)" />
            <g clipPath={`url(#${clipId})`}>
              <g
                style={{
                  transform: `translateY(${translateY}px)`,
                  transition: 'transform 260ms ease-out',
                }}
              >
                <path
                  className={isActive ? 'siraj-upd-wave-a' : undefined}
                  d="M0 4 Q12 -1 24 4 T48 4 T72 4 T96 4 V48 H0 Z"
                  fill="var(--accent-2)"
                  opacity="0.72"
                />
                <path
                  className={isActive ? 'siraj-upd-wave-b' : undefined}
                  d="M0 6 Q12 11 24 6 T48 6 T72 6 T96 6 V48 H0 Z"
                  fill={ringStrokeColor}
                  opacity="0.58"
                />
              </g>
            </g>
            <circle cx="24" cy="24" r="20.2" fill="none" stroke={ringStrokeColor} strokeWidth="1.6" />
            <circle cx="24" cy="24" r="11.2" fill="var(--surface)" fillOpacity="0.88" stroke="var(--border)" strokeWidth="0.8" />
          </svg>
        );
      }

      case 'horizon-dome': {
        const clipId = `${uid}-dome-clip`;
        const fillRatio = isConnecting ? 0.3 : displayPercent / 100;
        const rectY = 44 - fillRatio * 40;
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <defs>
              <clipPath id={clipId}>
                <circle cx="24" cy="24" r="19" />
              </clipPath>
            </defs>
            <circle cx="24" cy="24" r="19.5" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="1.4" />
            <g clipPath={`url(#${clipId})`}>
              <rect
                x="4"
                y="0"
                width="40"
                height="44"
                fill={ringStrokeColor}
                opacity="0.24"
                style={{
                  transform: `translateY(${rectY}px)`,
                  transition: 'transform 240ms ease-out',
                }}
              />
              <rect
                x="4"
                y="0"
                width="40"
                height="2.2"
                fill={ringStrokeColor}
                opacity="0.92"
                style={{
                  transform: `translateY(${rectY}px)`,
                  transition: 'transform 240ms ease-out',
                }}
              />
            </g>
            <path
              d="M13 38 V23 Q13 13 24 9 Q35 13 35 23 V38"
              fill="none"
              stroke="var(--accent-text)"
              strokeWidth="1.2"
              opacity="0.5"
            />
            <circle
              cx="24"
              cy="24"
              r={rRing}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 24 24)"
              style={{ transition: 'stroke-dashoffset 220ms ease-out' }}
            />
          </svg>
        );
      }

      case 'celestial-orbit': {
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <circle cx="24" cy="24" r="19" fill="var(--surface-2)" />
            <g className={isActive ? 'siraj-upd-spin-orbit' : undefined}>
              <circle
                cx="24"
                cy="24"
                r="21.5"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="1.4"
                strokeDasharray="4 5 1.5 5"
                strokeLinecap="round"
                opacity="0.85"
              />
            </g>
            <g className={isActive ? 'siraj-upd-spin-reverse' : undefined}>
              <circle
                cx="24"
                cy="24"
                r="15.8"
                fill="none"
                stroke="var(--accent-2)"
                strokeWidth="1.3"
                strokeDasharray="9 4 2 4"
                strokeLinecap="round"
                opacity="0.75"
              />
            </g>
            <circle
              cx="24"
              cy="24"
              r="18.8"
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 18.8}
              strokeDashoffset={2 * Math.PI * 18.8 * (1 - (isConnecting ? 0.2 : displayPercent / 100))}
              transform="rotate(-90 24 24)"
              style={{ transition: 'stroke-dashoffset 220ms ease-out' }}
            />
          </svg>
        );
      }

      case 'velvet-ribbon': {
        const innerCirc = 2 * Math.PI * 17.5;
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <g className={isActive ? 'siraj-upd-spin-slow' : undefined}>
              <circle
                cx="24"
                cy="24"
                r="21.6"
                fill="none"
                stroke="var(--accent-2)"
                strokeWidth="1.5"
                strokeDasharray="1.8 4.2"
                strokeLinecap="round"
                opacity="0.75"
              />
            </g>
            <circle cx="24" cy="24" r="17.5" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="2.6" />
            <circle
              cx="24"
              cy="24"
              r="17.5"
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={innerCirc}
              strokeDashoffset={innerCirc * (1 - (isConnecting ? 0.25 : displayPercent / 100))}
              transform="rotate(-90 24 24)"
              style={{ transition: 'stroke-dashoffset 220ms ease-out' }}
            />
          </svg>
        );
      }

      case 'caravan-dune': {
        const clipId = `${uid}-dune-clip`;
        const fillRatio = isConnecting ? 0.35 : displayPercent / 100;
        const translateY = 40 - fillRatio * 36;
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <defs>
              <clipPath id={clipId}>
                <circle cx="24" cy="24" r="19.5" />
              </clipPath>
            </defs>
            <circle cx="24" cy="24" r="20" fill="var(--surface-2)" />
            <g clipPath={`url(#${clipId})`}>
              <g
                style={{
                  transform: `translateY(${translateY}px)`,
                  transition: 'transform 260ms ease-out',
                }}
              >
                <path
                  className={isActive ? 'siraj-upd-wave-a' : undefined}
                  d="M0 5 Q12 0 24 5 T48 5 T72 5 T96 5 V48 H0 Z"
                  fill="var(--accent-2)"
                  opacity="0.72"
                />
                <path
                  className={isActive ? 'siraj-upd-wave-b' : undefined}
                  d="M0 8 Q12 4 24 8 T48 8 T72 8 T96 8 V48 H0 Z"
                  fill={ringStrokeColor}
                  opacity="0.88"
                />
              </g>
            </g>
            <circle cx="24" cy="24" r="20" fill="none" stroke={ringStrokeColor} strokeWidth="1.8" />
            <circle cx="24" cy="24" r="11.6" fill="var(--surface)" stroke="var(--border)" strokeWidth="1" />
          </svg>
        );
      }

      case 'astrolabe-pulse': {
        return (
          <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
            <circle cx="24" cy="24" r="20.2" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="2.2" opacity="0.55" />
            <g className={isActive ? 'siraj-upd-spin-slow' : undefined} opacity="0.48">
              <rect x="13.5" y="13.5" width="21" height="21" fill="none" stroke="var(--accent-text)" strokeWidth="1.1" />
              <rect
                x="13.5"
                y="13.5"
                width="21"
                height="21"
                fill="none"
                stroke="var(--accent-text)"
                strokeWidth="1.1"
                transform="rotate(45 24 24)"
              />
            </g>
            <circle
              cx="24"
              cy="24"
              r="20.2"
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 20.2}
              strokeDashoffset={2 * Math.PI * 20.2 * (1 - (isConnecting ? 0.22 : displayPercent / 100))}
              transform="rotate(-90 24 24)"
              style={{ transition: 'stroke-dashoffset 220ms ease-out' }}
            />
            <circle cx="24" cy="24" r="11.6" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.9" />
          </svg>
        );
      }
    }
  };

  return (
    <div className="w-12 h-12 shrink-0 relative flex items-center justify-center">
      {renderSvgBackdrop()}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {renderCenterContent()}
      </div>
    </div>
  );
};

interface BarProps {
  variant: UpdateProgressVariantId;
  state: UpdateProgressState;
  clampedProgress: number;
}

const ThemedProgressBar: React.FC<BarProps> = ({ variant, state, clampedProgress }) => {
  const isConnecting = state === 'connecting';
  const isVerifying = state === 'verifying';
  const isComplete = state === 'ready' || state === 'installing';
  const isError = state === 'error';
  const isPaused = state === 'cancelled';
  const isDownloading = state === 'downloading';

  const fillWidthPct = isComplete || isVerifying
    ? 100
    : isConnecting
    ? 36
    : Math.max(4, Math.min(100, clampedProgress));

  const primaryBarColor = isError
    ? 'var(--danger)'
    : isComplete
    ? 'var(--success)'
    : 'var(--accent)';

  const secondaryBarColor = isError
    ? 'var(--danger)'
    : isComplete
    ? 'var(--success)'
    : 'var(--accent-2)';

  const barGradient = `linear-gradient(90deg, ${secondaryBarColor}, ${primaryBarColor})`;

  if (variant === 'horizon-dome') {
    const activeBlocks = isComplete || isVerifying
      ? 16
      : isConnecting
      ? 4
      : Math.max(1, Math.round((clampedProgress / 100) * 16));
    return (
      <div
        className="w-full h-[11px] relative flex items-center gap-[2px] px-[2px] py-[1.5px] rounded-md border overflow-hidden"
        style={{
          background: 'var(--surface-2)',
          borderColor: 'var(--border)',
          contain: 'layout paint',
        }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clampedProgress)}
      >
        {EMERALD_SEGMENTS.map((idx) => {
          const isLit = isConnecting
            ? idx >= 2 && idx <= 5
            : idx < activeBlocks;
          return (
            <div
              key={idx}
              className={`flex-1 h-full rounded-[2px] transition-opacity duration-200 ${
                isLit && (isDownloading || isVerifying) ? 'siraj-upd-block-wave' : ''
              }`}
              style={{
                background: isLit ? primaryBarColor : 'var(--accent-soft)',
                opacity: isLit ? (isPaused ? 0.6 : 1) : 0.35,
                animationDelay: isLit ? `${idx * 70}ms` : undefined,
              }}
            />
          );
        })}
      </div>
    );
  }

  if (variant === 'caravan-dune') {
    const activeBlocks = isComplete || isVerifying
      ? 12
      : isConnecting
      ? 3
      : Math.max(1, Math.round((clampedProgress / 100) * 12));
    return (
      <div
        className="w-full h-[11px] relative rounded-full border p-[2px] flex items-center gap-[2px] overflow-hidden"
        style={{
          background: 'var(--surface-2)',
          borderColor: 'var(--border)',
          contain: 'layout paint',
        }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clampedProgress)}
      >
        {CARAVAN_SEGMENTS.map((idx) => {
          const isLit = idx < activeBlocks;
          return (
            <div
              key={idx}
              className="flex-1 h-full rounded-sm transition-colors duration-200 relative overflow-hidden"
              style={{
                background: isLit ? barGradient : 'var(--accent-soft)',
                opacity: isLit ? (isPaused ? 0.65 : 1) : 0.38,
              }}
            />
          );
        })}
        {(isDownloading || isVerifying || isConnecting) && (
          <div
            aria-hidden="true"
            data-decorative-clip="true"
            className="absolute inset-y-0 left-0 w-1/3 pointer-events-none siraj-upd-glint"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.42), transparent)',
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className="w-full h-[11px] rounded-full border overflow-hidden relative"
      style={{
        background: 'var(--surface-2)',
        borderColor: 'var(--border)',
        contain: 'layout paint',
      }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clampedProgress)}
    >
      {/* Persian Indigo subtle geometric node markers on track */}
      {variant === 'astrolabe-pulse' && (
        <div
          aria-hidden="true"
          data-decorative-clip="true"
          className="absolute inset-0 overflow-hidden pointer-events-none"
        >
          {ASTROLABE_NODES.map((pct) => (
            <span
              key={pct}
              className="absolute top-1/2 -translate-y-1/2 w-[3px] h-[3px] rounded-full"
              style={{
                left: `${pct}%`,
                background: 'var(--border)',
                opacity: 0.75,
              }}
            />
          ))}
        </div>
      )}

      {/* Filled Bar */}
      <div
        className={`h-full rounded-full relative overflow-hidden ${
          isConnecting ? 'siraj-upd-indeterminate' : 'transition-all duration-200 ease-out'
        }`}
        style={{
          width: `${fillWidthPct}%`,
          background: barGradient,
          opacity: isPaused ? 0.65 : 1,
          contain: 'layout paint',
        }}
      >
        {/* Burgundy Velvet: Diagonal woven velvet ribbon */}
        {variant === 'velvet-ribbon' && !isError && !isComplete && (
          <div
            aria-hidden="true"
            data-decorative-clip="true"
            className={`absolute inset-y-0 left-0 w-[200%] pointer-events-none ${
              isDownloading || isVerifying || isConnecting ? 'siraj-upd-braid-slide' : ''
            }`}
            style={{
              backgroundImage:
                'repeating-linear-gradient(45deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 6px, transparent 6px, transparent 12px)',
            }}
          />
        )}

        {/* Imperial Violet: Liquid wave crest overlay */}
        {variant === 'amethyst-tide' && !isError && !isComplete && (
          <div
            aria-hidden="true"
            data-decorative-clip="true"
            className={`absolute inset-y-0 left-0 w-[200%] pointer-events-none opacity-45 ${
              isDownloading || isVerifying || isConnecting ? 'siraj-upd-braid-slide' : ''
            }`}
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent 0px, rgba(255,255,255,0.35) 10px, transparent 20px)',
            }}
          />
        )}

        {/* Royal Sapphire: Traveling constellation star-nodes */}
        {variant === 'celestial-orbit' && (isDownloading || isVerifying || isConnecting) && (
          <div
            aria-hidden="true"
            data-decorative-clip="true"
            className="absolute inset-y-0 left-0 w-[200%] flex items-center gap-4 px-2 pointer-events-none siraj-upd-braid-slide"
          >
            <span className="w-1 h-1 rounded-full bg-white/85 shrink-0" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 shrink-0" />
            <span className="w-1 h-1 rounded-full bg-white/90 shrink-0" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/65 shrink-0" />
            <span className="w-1 h-1 rounded-full bg-white/85 shrink-0" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 shrink-0" />
          </div>
        )}

        {/* Glint / Kinetic light pulse sweep (Oxford Gold, Kiswah Noir, Persian Indigo, Verifying) */}
        {(variant === 'mamluk-sunburst' ||
          variant === 'obsidian-eclipse' ||
          variant === 'astrolabe-pulse' ||
          isVerifying) &&
          (isDownloading || isVerifying) && (
            <div
              aria-hidden="true"
              data-decorative-clip="true"
              className="absolute inset-y-0 left-0 w-1/3 pointer-events-none siraj-upd-glint"
              style={{
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.48), transparent)',
              }}
            />
          )}

        {/* Leading Tip Bead / Spark (Oxford Gold & Kiswah Noir) */}
        {(variant === 'mamluk-sunburst' || variant === 'obsidian-eclipse') &&
          isDownloading &&
          fillWidthPct >= 8 && (
            <span
              aria-hidden="true"
              data-decorative-clip="true"
              className={`absolute right-[2px] top-1/2 -translate-y-1/2 w-[7px] h-[7px] rounded-full pointer-events-none ${
                variant === 'obsidian-eclipse' ? 'siraj-upd-pulse-soft' : ''
              }`}
              style={{
                background: 'var(--accent-text)',
              }}
            />
          )}
      </div>
    </div>
  );
};

export const ThemedUpdateProgress: React.FC<ThemedUpdateProgressProps> = ({
  themeId,
  state,
  progress,
  downloadedBytes = 0,
  totalBytes = 0,
  speedLabel,
  streamCount,
  etaSeconds,
  errorMessage,
  onCancel,
  onInstall,
  onRetry,
  onBrowserFallback,
  compact = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const { currentTheme } = useAppTheme();
  const { language, isRTL } = useLanguage();

  const resolvedThemeId = themeId || currentTheme;
  const variant = useMemo(() => resolveUpdateProgressVariant(resolvedThemeId), [resolvedThemeId]);

  const clampedProgress = useMemo(() => {
    if (!Number.isFinite(progress)) return 0;
    return Math.max(0, Math.min(100, progress));
  }, [progress]);

  const langKey: 'en' | 'ur' = language === 'ur' ? 'ur' : 'en';
  const captions = CALMING_CAPTIONS[langKey];
  const [captionIndex, setCaptionIndex] = useState(0);
  const [captionVisible, setCaptionVisible] = useState(true);

  useEffect(() => {
    const isAnimatable = state === 'connecting' || state === 'downloading' || state === 'verifying';
    if (!isAnimatable) {
      setCaptionVisible(true);
      return;
    }

    let fadeTimeout: ReturnType<typeof setTimeout> | null = null;
    const interval = setInterval(() => {
      setCaptionVisible(false);
      fadeTimeout = setTimeout(() => {
        setCaptionIndex((prev) => (prev + 1) % captions.length);
        setCaptionVisible(true);
      }, 220);
    }, 4500);

    return () => {
      clearInterval(interval);
      if (fadeTimeout) clearTimeout(fadeTimeout);
    };
  }, [state, captions.length]);

  const isConnecting = state === 'connecting';
  const isDownloading = state === 'downloading';
  const isVerifying = state === 'verifying';
  const isInstalling = state === 'installing' || state === 'ready';
  const isPermission = state === 'permission_required';
  const isError = state === 'error';
  const isPaused = state === 'cancelled';

  const statusLabel = isConnecting
    ? downloadedBytes > 0
      ? 'Resuming mirror...'
      : 'Connecting to mirror...'
    : isDownloading
    ? 'Downloading'
    : isVerifying
    ? 'Verifying SHA-256 package...'
    : isInstalling
    ? 'Update ready to install'
    : isPermission
    ? 'Permission needed'
    : isPaused
    ? 'Download paused'
    : 'Download failed';

  const downloadedStr = formatMB(downloadedBytes);
  const totalStr = formatMB(totalBytes);
  const etaStr = formatEta(etaSeconds);
  const showCancel = (isConnecting || isDownloading) && Boolean(onCancel);

  const metaLine = isConnecting
    ? downloadedBytes > 0
      ? `Resuming from ${downloadedStr} MB`
      : 'Starting 6-stream sync...'
    : isDownloading
    ? totalBytes > 0
      ? `${downloadedStr} / ${totalStr} MB${etaStr ? ` • ${etaStr}` : ''}`
      : `${downloadedStr} MB${etaStr ? ` • ${etaStr}` : ''}`
    : isVerifying
    ? 'Checking SHA-256 integrity'
    : isInstalling
    ? 'Tap below if installer closed'
    : isPermission
    ? 'Allow app installs to continue'
    : isPaused
    ? downloadedBytes > 0
      ? `Paused at ${downloadedStr} MB`
      : 'Tap Resume to continue'
    : downloadedBytes > 0
    ? `Saved ${downloadedStr} MB • Tap Resume`
    : errorMessage || 'Retry or use Browser';

  const captionText = isInstalling
    ? langKey === 'ur'
      ? 'الحمد للہ · پیکج انسٹال کے لیے تیار ہے'
      : 'Alhamdulillah · ready to install'
    : isError || isPaused
    ? langKey === 'ur'
      ? 'آپ کی ڈاؤن لوڈ محفوظ ہے · وہیں سے دوبارہ شروع کریں'
      : 'Downloaded bytes preserved for instant resume'
    : captions[captionIndex % captions.length];

  return (
    <div
      className={`relative w-full max-w-full box-border overflow-hidden flex flex-col ${
        compact ? 'gap-2' : 'gap-2.5'
      } ${className}`}
      style={{ contain: 'layout paint' }}
    >
      {/* Main 360px-Safe 2-Column Row: 48x48 Visual Indicator + Progress Details */}
      <div className={`flex items-start w-full min-w-0 ${compact ? 'gap-2.5' : 'gap-3'}`}>
        <Indicator48
          variant={variant}
          state={state}
          clampedProgress={clampedProgress}
          uid={uid}
        />

        <div className="min-w-0 flex-1 flex flex-col gap-1.5">
          {/* Top Row: Status Pill + Stream/Speed Badges + 36px Cancel Target */}
          <div className="flex items-start justify-between gap-1.5 min-w-0 w-full">
            <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5 pt-0.5">
              <span
                className="text-xs font-bold leading-tight"
                style={{
                  color: isError
                    ? 'var(--danger)'
                    : isPermission
                    ? 'var(--warning)'
                    : isInstalling
                    ? 'var(--success)'
                    : 'var(--accent-text)',
                }}
              >
                {statusLabel}
              </span>

              {isDownloading && typeof streamCount === 'number' && streamCount > 1 && (
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none border"
                  dir="ltr"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--border)',
                    color: 'var(--accent-text)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {streamCount}×
                </span>
              )}

              {isDownloading && speedLabel && (
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none border"
                  dir="ltr"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {speedLabel}
                </span>
              )}
            </div>

            {showCancel && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCancel?.();
                }}
                className="w-9 h-9 -mr-1.5 -mt-1.5 rounded-xl flex items-center justify-center shrink-0 transition-colors active:scale-95"
                style={{
                  color: 'var(--text-secondary)',
                }}
                aria-label="Pause download"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Middle Row: Theme-Specific Bespoke Animated Progress Bar */}
          <ThemedProgressBar
            variant={variant}
            state={state}
            clampedProgress={clampedProgress}
          />

          {/* Bottom Meta Row: Bytes + ETA + Calming Rotating Micro-Caption */}
          <div className="flex flex-col gap-0.5 min-w-0">
            <div
              className="text-[11px] font-medium leading-snug"
              style={{
                color: 'var(--text-secondary)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <bdi dir="ltr">{metaLine}</bdi>
            </div>

            <div
              className={`text-[10.5px] leading-snug transition-opacity duration-200 ${
                langKey === 'ur' ? 'font-urdu' : ''
              }`}
              dir={isRTL ? 'rtl' : 'ltr'}
              style={{
                color: 'var(--text-secondary)',
                opacity: captionVisible ? 0.86 : 0,
              }}
            >
              {captionText}
            </div>
          </div>
        </div>
      </div>

      {/* Action CTA Row for Ready / Installing / Permission / Error / Paused */}
      {isInstalling && onInstall && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInstall();
          }}
          className="w-full h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98]"
          style={{
            background: 'var(--accent)',
            color: 'var(--on-accent)',
          }}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Tap to install APK</span>
        </button>
      )}

      {isPermission && onInstall && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInstall();
          }}
          className="w-full h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98]"
          style={{
            background: 'var(--warning)',
            color: '#000000',
          }}
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Allow</span>
        </button>
      )}

      {(isError || isPaused) && onRetry && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRetry();
          }}
          className="w-full h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-transform active:scale-[0.98]"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--border)',
            color: 'var(--accent-text)',
          }}
        >
          <RotateCw className="w-3.5 h-3.5 shrink-0" />
          <span>Resume Download</span>
        </button>
      )}

      {/* Preserved Browser Fallback Footer */}
      {onBrowserFallback && (
        <div
          className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-0.5 text-[10px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>{isError ? 'Stream failed' : 'Stuck or prompt closed?'}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBrowserFallback();
            }}
            className="inline-flex items-center gap-1 font-semibold hover:underline"
            style={{ color: 'var(--accent-text)' }}
          >
            <span>Download via Browser</span>
            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
          </button>
        </div>
      )}
    </div>
  );
};
