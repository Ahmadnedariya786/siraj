import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { App as CapacitorApp } from '@capacitor/app';
import { platformCapabilities } from '@/lib/platform-capabilities';
import { Pause, Play, Repeat, RotateCcw, X } from 'lucide-react';
import { useModalScrollLock } from '@/hooks/useModalScrollLock';
import { NAMES_OF_ALLAH } from '@/components/NamesOfAllahData';
import {
  NAMES_AUDIO_CUES,
  NAMES_AUDIO_DURATION_SEC,
  NAMES_AUDIO_URL,
  getActiveNameIndex,
  getContinuousNamePosition,
  getCueTimeForIndex,
} from '@/data/names-audio-cues';
import { useGlobalRadio, getGlobalAudioRef } from '@/lib/global-radio';
import { useGlobalQuran, getGlobalQuranAudioRef } from '@/lib/global-quran';
import { useGlobalNasheed } from '@/lib/global-nasheed';
import { useTilawah } from '@/contexts/TilawahContext';

export type NamesPlayerMode = 'en' | 'ur';
type PlayerThemeMode = 'cinema' | 'theme';

interface NamesRadialPlayerProps {
  isOpen: boolean;
  initialMode: NamesPlayerMode;
  onClose: () => void;
}

const DIAL_SIZE = 310;
const DIAL_CENTER = DIAL_SIZE / 2; // 155
const TICK_INNER_R = 141;
const TICK_OUTER_R = 148;
const ACTIVE_TICK_INNER_R = 136;
const ACTIVE_TICK_OUTER_R = 151;
const LABEL_RADIUS = 93;
const HUB_RADIUS = 50;
const STRESS_SEGMENT_COUNT = 25;

function getStressColor(stressValue: number): string {
  if (stressValue >= 75) return '#EF4444';
  if (stressValue >= 50) return '#F97316';
  if (stressValue >= 25) return '#EAB308';
  return '#22C55E';
}

function formatClockTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export const NamesRadialPlayer: React.FC<NamesRadialPlayerProps> = ({
  isOpen,
  initialMode,
  onClose,
}) => {
  const [mode, setMode] = useState<NamesPlayerMode>(initialMode);
  const [visualTheme, setVisualTheme] = useState<PlayerThemeMode>('cinema');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1>(1);
  const [durationSec, setDurationSec] = useState(NAMES_AUDIO_DURATION_SEC);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [guidedFallback, setGuidedFallback] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const needleRef = useRef<SVGGElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastUiSyncMsRef = useRef<number>(0);
  const guidedStartWallMsRef = useRef<number>(0);
  const guidedOffsetSecRef = useRef<number>(0);
  const activeIndexRef = useRef<number>(0);

  const { isPlaying: isRadioPlaying, pauseRadio } = useGlobalRadio();
  const { isPlaying: isQuranPlaying, pause: pauseQuran } = useGlobalQuran();
  const { isPlaying: isNasheedPlaying, pause: pauseNasheed } = useGlobalNasheed();
  const tilawah = useTilawah();

  useModalScrollLock(isOpen);

  const isCinema = visualTheme === 'cinema';
  const isUrdu = mode === 'ur';

  const pauseOtherAppAudio = useCallback(() => {
    try {
      if (isRadioPlaying) {
        pauseRadio();
      }
      const radioEl = getGlobalAudioRef();
      if (radioEl && !radioEl.paused) {
        radioEl.pause();
      }
      if (isQuranPlaying) {
        pauseQuran();
      }
      const quranEl = getGlobalQuranAudioRef();
      if (quranEl && !quranEl.paused) {
        quranEl.pause();
      }
      if (isNasheedPlaying) {
        pauseNasheed();
      }
      if (tilawah?.isPlaying) {
        tilawah.pause();
      }
    } catch (err) {
      console.debug('[NamesRadialPlayer] pauseOtherAppAudio skipped:', err);
    }
  }, [isNasheedPlaying, isQuranPlaying, isRadioPlaying, pauseNasheed, pauseQuran, pauseRadio, tilawah]);

  const updateDialNeedleAtTime = useCallback((timeSec: number) => {
    const continuousIdx = getContinuousNamePosition(timeSec);
    const angleDeg = (continuousIdx / 99) * 360 - 90;
    if (needleRef.current) {
      needleRef.current.style.transform = `rotate(${angleDeg}deg)`;
    }
    const nextIdx = getActiveNameIndex(timeSec);
    if (nextIdx !== activeIndexRef.current) {
      activeIndexRef.current = nextIdx;
      setActiveIndex(nextIdx);
    }
  }, []);

  // Sync mode when reopened in English vs Urdu
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
    }
  }, [initialMode, isOpen]);

  // Reset & start playback cleanly on open; clean up on close/unmount
  useEffect(() => {
    if (!isOpen) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore seek reset when audio not yet loaded
        }
      }
      setIsPlaying(false);
      setCurrentTimeSec(0);
      setActiveIndex(0);
      activeIndexRef.current = 0;
      return;
    }

    pauseOtherAppAudio();
    setCurrentTimeSec(0);
    setActiveIndex(0);
    activeIndexRef.current = 0;
    guidedOffsetSecRef.current = 0;
    guidedStartWallMsRef.current = performance.now();
    updateDialNeedleAtTime(0);

    const audio = audioRef.current;
    if (audio && !guidedFallback) {
      audio.currentTime = 0;
      audio.playbackRate = playbackRate;
      audio.loop = isLooping;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setIsPlaying(true);
          })
          .catch(() => {
            setIsPlaying(false);
          });
      } else {
        setIsPlaying(true);
      }
    } else if (guidedFallback) {
      setIsPlaying(true);
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep audio element playbackRate & loop synced
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = playbackRate;
      audio.loop = isLooping;
    }
  }, [isLooping, playbackRate]);

  // 60fps requestAnimationFrame loop driving needle + active index + scrubber
  useEffect(() => {
    if (!isOpen || !isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    guidedStartWallMsRef.current = performance.now();

    const tick = (nowMs: number) => {
      let current = 0;
      const audio = audioRef.current;

      if (guidedFallback || !audio) {
        const elapsedSec = ((nowMs - guidedStartWallMsRef.current) / 1000) * playbackRate;
        current = guidedOffsetSecRef.current + elapsedSec;
        if (current >= NAMES_AUDIO_DURATION_SEC) {
          if (isLooping) {
            guidedOffsetSecRef.current = 0;
            guidedStartWallMsRef.current = nowMs;
            current = 0;
          } else {
            current = NAMES_AUDIO_DURATION_SEC;
            setCurrentTimeSec(current);
            updateDialNeedleAtTime(current);
            setIsPlaying(false);
            return;
          }
        }
      } else {
        current = audio.currentTime;
      }

      updateDialNeedleAtTime(current);
      if (nowMs - lastUiSyncMsRef.current >= 80) {
        lastUiSyncMsRef.current = nowMs;
        setCurrentTimeSec(current);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [guidedFallback, isLooping, isOpen, isPlaying, playbackRate, updateDialNeedleAtTime]);

  // Keyboard Escape + Android hardware backButton
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let subscribed = true;
    let backHandle: { remove: () => Promise<void> } | null = null;
    if (platformCapabilities.isNativeAndroid) {
      CapacitorApp.addListener('backButton', () => {
        if (subscribed) onClose();
      })
        .then((h) => {
          if (subscribed) backHandle = h;
          else h.remove().catch((err) => console.debug('[NamesRadialPlayer] backHandle remove:', err));
        })
        .catch((err) => console.debug('[NamesRadialPlayer] backButton skipped:', err));
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      subscribed = false;
      backHandle?.remove().catch((err) => console.debug('[NamesRadialPlayer] backHandle cleanup:', err));
    };
  }, [isOpen, onClose]);

  const seekToTime = useCallback(
    (targetSec: number) => {
      const clamped = Math.max(0, Math.min(durationSec, targetSec));
      const audio = audioRef.current;
      if (audio && !guidedFallback) {
        try {
          audio.currentTime = clamped;
        } catch {
          // Audio not ready yet
        }
      }
      guidedOffsetSecRef.current = clamped;
      guidedStartWallMsRef.current = performance.now();
      setCurrentTimeSec(clamped);
      updateDialNeedleAtTime(clamped);
    },
    [durationSec, guidedFallback, updateDialNeedleAtTime]
  );

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      if (guidedFallback) {
        const elapsed = ((performance.now() - guidedStartWallMsRef.current) / 1000) * playbackRate;
        guidedOffsetSecRef.current = Math.min(NAMES_AUDIO_DURATION_SEC, guidedOffsetSecRef.current + elapsed);
      } else {
        audioRef.current?.pause();
      }
      setIsPlaying(false);
      return;
    }

    pauseOtherAppAudio();
    if (guidedFallback) {
      if (currentTimeSec >= NAMES_AUDIO_DURATION_SEC - 0.1) {
        guidedOffsetSecRef.current = 0;
        setCurrentTimeSec(0);
        updateDialNeedleAtTime(0);
      }
      guidedStartWallMsRef.current = performance.now();
      setIsPlaying(true);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    if (audio.currentTime >= durationSec - 0.1) {
      audio.currentTime = 0;
    }
    audio.playbackRate = playbackRate;
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [
    currentTimeSec,
    durationSec,
    guidedFallback,
    isPlaying,
    pauseOtherAppAudio,
    playbackRate,
    updateDialNeedleAtTime,
  ]);

  const handleRestart = useCallback(() => {
    pauseOtherAppAudio();
    seekToTime(0);
    if (!isPlaying) {
      if (guidedFallback) {
        guidedStartWallMsRef.current = performance.now();
        setIsPlaying(true);
      } else {
        audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }
    }
  }, [guidedFallback, isPlaying, pauseOtherAppAudio, seekToTime]);

  const handleDialClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((e.clientX - rect.left) / rect.width) * DIAL_SIZE - DIAL_CENTER;
      const y = ((e.clientY - rect.top) / rect.height) * DIAL_SIZE - DIAL_CENTER;
      const dist = Math.hypot(x, y);
      if (dist < HUB_RADIUS * 0.65) {
        togglePlayPause();
        return;
      }

      // Convert polar angle so 12 o'clock (-90deg) maps to index 0 clockwise
      let deg = (Math.atan2(y, x) * 180) / Math.PI + 90;
      if (deg < 0) deg += 360;
      const targetIndex = Math.max(0, Math.min(98, Math.round((deg / 360) * 99) % 99));
      const cueSec = getCueTimeForIndex(targetIndex);
      seekToTime(cueSec);
    },
    [seekToTime, togglePlayPause]
  );

  // Precompute static geometry for the 99 ticks and labels once
  const radialItems = useMemo(() => {
    return NAMES_OF_ALLAH.map((item, idx) => {
      const angleDeg = (idx / 99) * 360 - 90;
      const rad = (angleDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const flipLeft = idx >= 50;
      const labelAngle = flipLeft ? angleDeg + 180 : angleDeg;
      const labelX = flipLeft ? DIAL_CENTER - LABEL_RADIUS : DIAL_CENTER + LABEL_RADIUS;

      return {
        idx,
        item,
        angleDeg,
        tickX1: DIAL_CENTER + cos * TICK_INNER_R,
        tickY1: DIAL_CENTER + sin * TICK_INNER_R,
        tickX2: DIAL_CENTER + cos * TICK_OUTER_R,
        tickY2: DIAL_CENTER + sin * TICK_OUTER_R,
        activeTickX1: DIAL_CENTER + cos * ACTIVE_TICK_INNER_R,
        activeTickY1: DIAL_CENTER + sin * ACTIVE_TICK_INNER_R,
        activeTickX2: DIAL_CENTER + cos * ACTIVE_TICK_OUTER_R,
        activeTickY2: DIAL_CENTER + sin * ACTIVE_TICK_OUTER_R,
        labelAngle,
        labelX,
        anchor: flipLeft ? ('end' as const) : ('start' as const),
      };
    });
  }, []);

  if (!isOpen || typeof document === 'undefined') return null;

  const activeName = NAMES_OF_ALLAH[activeIndex] || NAMES_OF_ALLAH[0];
  const stressValue = 99 - activeIndex; // 99 -> 1
  const stressColor = getStressColor(stressValue);
  const filledSegments = Math.max(1, Math.round((stressValue / 99) * STRESS_SEGMENT_COUNT));

  const accentColor = isCinema ? '#EF4444' : 'var(--accent)';
  const onAccentColor = isCinema ? '#FFFFFF' : 'var(--on-accent)';
  const bgPage = isCinema ? '#060709' : 'var(--bg-base)';
  const dialSurface = isCinema ? '#14161A' : 'var(--surface)';
  const surfaceControl = isCinema ? '#14161A' : 'var(--surface-2)';
  const borderSubtle = isCinema ? 'rgba(255, 255, 255, 0.14)' : 'var(--border)';
  const textPrimary = isCinema ? '#FFFFFF' : 'var(--text-primary)';
  const textMuted = isCinema ? 'rgba(255, 255, 255, 0.56)' : 'var(--text-secondary)';
  const dimLabelColor = isCinema ? 'rgba(255, 255, 255, 0.24)' : 'var(--text-secondary)';
  const dimTickColor = isCinema ? 'rgba(255, 255, 255, 0.16)' : 'var(--border)';

  const modalContent = (
    <div
      data-testid="names-radial-player-portal"
      role="dialog"
      aria-modal="true"
      aria-label={isUrdu ? 'اللہ کے ۹۹ نام آڈیو پلیئر' : '99 Names of Allah Audio Recitation Player'}
      className="fixed inset-0 flex flex-col justify-between overflow-hidden select-none"
      style={{
        zIndex: 9999,
        backgroundColor: bgPage,
        color: textPrimary,
        paddingTop: 'max(10px, env(safe-area-inset-top, 10px))',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom, 12px))',
      }}
    >
      <audio
        ref={audioRef}
        src={NAMES_AUDIO_URL}
        preload="auto"
        data-managed-audio="true"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const d = el.duration;
          if (Number.isFinite(d) && d > 10) {
            setDurationSec(d);
          }
          el.playbackRate = playbackRate;
          el.loop = isLooping;
        }}
        onPlay={(e) => {
          const el = e.currentTarget;
          el.playbackRate = playbackRate;
          el.loop = isLooping;
          updateDialNeedleAtTime(el.currentTime);
        }}
        onEnded={() => {
          if (!isLooping) {
            setIsPlaying(false);
          }
        }}
        onError={() => {
          setGuidedFallback(true);
          guidedOffsetSecRef.current = currentTimeSec;
          guidedStartWallMsRef.current = performance.now();
          setIsPlaying(true);
        }}
      />

      {/* Top Navigation & Mode Switchers */}
      <div className="w-full max-w-[360px] mx-auto px-3.5 shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2">
          {/* Language 2-pill toggle: EN | اردو */}
          <div
            className="inline-flex items-center p-0.5 rounded-full border"
            style={{ backgroundColor: surfaceControl, borderColor: borderSubtle }}
            role="radiogroup"
            aria-label="Player Language Mode"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'en'}
              onClick={() => setMode('en')}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'en' ? accentColor : 'transparent',
                color: mode === 'en' ? onAccentColor : textMuted,
              }}
            >
              EN
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'ur'}
              onClick={() => setMode('ur')}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold font-urdu transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'ur' ? accentColor : 'transparent',
                color: mode === 'ur' ? onAccentColor : textMuted,
              }}
            >
              اردو
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Cinema / Royal Theme Switcher */}
            <button
              type="button"
              onClick={() => setVisualTheme((prev) => (prev === 'cinema' ? 'theme' : 'cinema'))}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer"
              style={{
                backgroundColor: surfaceControl,
                borderColor: borderSubtle,
                color: textMuted,
              }}
            >
              {isCinema ? 'Cinema' : 'Theme'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close 99 Names Audio Player"
              className="w-8 h-8 rounded-full border flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              style={{
                backgroundColor: surfaceControl,
                borderColor: borderSubtle,
                color: textPrimary,
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Heading + Segmented Stress-Relief Countdown Meter (99 -> 1) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2
              dir={isUrdu ? 'rtl' : 'ltr'}
              className={`text-sm font-extrabold tracking-wider ${
                isUrdu ? 'font-urdu text-base tracking-normal' : 'uppercase'
              }`}
              style={{ color: textPrimary }}
            >
              {isUrdu ? 'اللہ کے ۹۹ نام' : '99 NAMES OF ALLAH'}
            </h2>
            {guidedFallback && (
              <span
                className="text-[10px] font-medium px-2 py-0.5 rounded-full border"
                style={{ borderColor: borderSubtle, color: textMuted }}
              >
                Audio file ready to bundle
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span
              dir={isUrdu ? 'rtl' : 'ltr'}
              className={`text-[10px] font-bold tracking-[0.18em] ${
                isUrdu ? 'font-urdu text-xs tracking-normal' : 'uppercase'
              }`}
              style={{ color: stressColor }}
            >
              {isUrdu ? 'بے چینی' : 'STRESS'}
            </span>
            <span
              data-testid="stress-countdown-value"
              dir="ltr"
              className="text-xs font-extrabold tabular-nums font-mono"
              style={{ color: stressColor }}
            >
              {stressValue}
            </span>
          </div>

          {/* 25-segment draining bar */}
          <div
            data-testid="stress-meter-track"
            className="w-full h-3 rounded-full border p-[2px] flex items-center gap-[2px]"
            style={{
              backgroundColor: surfaceControl,
              borderColor: borderSubtle,
            }}
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={99}
            aria-valuenow={stressValue}
            aria-label={isUrdu ? 'بے چینی میں کمی کا پیمانہ' : 'Stress relief countdown'}
          >
            {Array.from({ length: STRESS_SEGMENT_COUNT }, (_, segIdx) => {
              const isLit = segIdx < filledSegments;
              return (
                <span
                  key={segIdx}
                  className="flex-1 h-full rounded-[3px] transition-colors duration-200"
                  style={{
                    backgroundColor: isLit ? stressColor : 'rgba(255, 255, 255, 0.08)',
                    opacity: isLit ? 1 : 0.45,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Center 360° Interactive Radial 99-Names Wheel */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-3 py-1">
        <div className="w-full max-w-[300px] sm:max-w-[310px] aspect-square relative flex items-center justify-center">
          <svg
            viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}
            onClick={handleDialClick}
            className="w-full h-full cursor-pointer touch-manipulation"
            role="slider"
            aria-label={isUrdu ? 'اللہ کے ۹۹ ناموں کا دائرہ' : 'Interactive 99 Names Radial Dial'}
            aria-valuemin={1}
            aria-valuemax={99}
            aria-valuenow={activeName.number}
          >
            {/* Outer Dial Disc */}
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={151}
              fill={dialSurface}
              stroke={borderSubtle}
              strokeWidth="1"
            />
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={84}
              fill="none"
              stroke={dimTickColor}
              strokeWidth="0.7"
              strokeDasharray="2 3"
            />

            {/* 99 Ticks + Radial Labels */}
            {radialItems.map((entry) => {
              const isCurrent = entry.idx === activeIndex;
              return (
                <g key={entry.item.number}>
                  <line
                    x1={isCurrent ? entry.activeTickX1 : entry.tickX1}
                    y1={isCurrent ? entry.activeTickY1 : entry.tickY1}
                    x2={isCurrent ? entry.activeTickX2 : entry.tickX2}
                    y2={isCurrent ? entry.activeTickY2 : entry.tickY2}
                    stroke={isCurrent ? accentColor : dimTickColor}
                    strokeWidth={isCurrent ? 2.1 : 0.75}
                    strokeLinecap="round"
                  />
                  <text
                    x={entry.labelX}
                    y={DIAL_CENTER}
                    textAnchor={entry.anchor}
                    dominantBaseline="central"
                    transform={`rotate(${entry.labelAngle} ${DIAL_CENTER} ${DIAL_CENTER})`}
                    fill={isCurrent ? textPrimary : dimLabelColor}
                    opacity={isCurrent ? 1 : isCinema ? 1 : 0.42}
                    fontSize={isCurrent ? '5.5' : '4.4'}
                    fontWeight={isCurrent ? '700' : '500'}
                    style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
                  >
                    {entry.item.transliteration}
                  </text>
                </g>
              );
            })}

            {/* GPU-Smooth Rotating Pointer Needle (points at active Name at 0 deg) */}
            <g
              ref={needleRef}
              style={{
                transformOrigin: `${DIAL_CENTER}px ${DIAL_CENTER}px`,
                transform: `rotate(${(activeIndex / 99) * 360 - 90}deg)`,
                willChange: 'transform',
              }}
            >
              <line
                x1={DIAL_CENTER + HUB_RADIUS - 4}
                y1={DIAL_CENTER}
                x2={DIAL_CENTER + 89}
                y2={DIAL_CENTER}
                stroke={accentColor}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle
                cx={DIAL_CENTER + 89}
                cy={DIAL_CENTER}
                r="2.4"
                fill={accentColor}
              />
            </g>

            {/* Center Hub + Meditating/Reciting Silhouette + Tranquility Sound Waves */}
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={HUB_RADIUS}
              fill={isCinema ? '#0B0D11' : 'var(--bg-elev)'}
              stroke={borderSubtle}
              strokeWidth="1.2"
            />
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={HUB_RADIUS - 6}
              fill="none"
              stroke={accentColor}
              strokeWidth="0.9"
              opacity="0.35"
            />

            {/* Tranquility sound-wave arcs (respect motion preferences via CSS animation class if playing) */}
            <path
              d={`M ${DIAL_CENTER - 25} ${DIAL_CENTER - 9} Q ${DIAL_CENTER - 31} ${DIAL_CENTER} ${DIAL_CENTER - 25} ${DIAL_CENTER + 9}`}
              fill="none"
              stroke={accentColor}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity={isPlaying ? 0.85 : 0.35}
            />
            <path
              d={`M ${DIAL_CENTER + 25} ${DIAL_CENTER - 9} Q ${DIAL_CENTER + 31} ${DIAL_CENTER} ${DIAL_CENTER + 25} ${DIAL_CENTER + 9}`}
              fill="none"
              stroke={accentColor}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity={isPlaying ? 0.85 : 0.35}
            />
            <path
              d={`M ${DIAL_CENTER - 31} ${DIAL_CENTER - 14} Q ${DIAL_CENTER - 39} ${DIAL_CENTER} ${DIAL_CENTER - 31} ${DIAL_CENTER + 14}`}
              fill="none"
              stroke={accentColor}
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity={isPlaying ? 0.48 : 0.18}
            />
            <path
              d={`M ${DIAL_CENTER + 31} ${DIAL_CENTER - 14} Q ${DIAL_CENTER + 39} ${DIAL_CENTER} ${DIAL_CENTER + 31} ${DIAL_CENTER + 14}`}
              fill="none"
              stroke={accentColor}
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity={isPlaying ? 0.48 : 0.18}
            />

            {/* Clean Seated Reciting Figure Silhouette */}
            <circle cx={DIAL_CENTER} cy={DIAL_CENTER - 13} r="6.2" fill={textPrimary} opacity="0.92" />
            <path
              d={`M ${DIAL_CENTER - 12} ${DIAL_CENTER + 5} C ${DIAL_CENTER - 12} ${DIAL_CENTER - 4} ${DIAL_CENTER + 12} ${DIAL_CENTER - 4} ${DIAL_CENTER + 12} ${DIAL_CENTER + 5} L ${DIAL_CENTER + 16} ${DIAL_CENTER + 16} Q ${DIAL_CENTER} ${DIAL_CENTER + 21} ${DIAL_CENTER - 16} ${DIAL_CENTER + 16} Z`}
              fill={textPrimary}
              opacity="0.9"
            />
            <text
              x={DIAL_CENTER}
              y={DIAL_CENTER + 31}
              textAnchor="middle"
              fill={textMuted}
              fontSize="7"
              fontWeight="700"
              style={{ fontFamily: 'ui-monospace, monospace' }}
            >
              {activeName.number} / 99
            </text>
          </svg>
        </div>
      </div>

      {/* Bottom Focused Recitation Stage + Compact Playback Controls */}
      <div className="w-full max-w-[360px] mx-auto px-4 shrink-0 space-y-2.5">
        {/* Focused Name Display */}
        <div className="text-center flex flex-col items-center justify-center min-h-[104px] px-2">
          {mode === 'en' ? (
            <>
              <p
                dir="rtl"
                className="text-lg font-arabic font-bold leading-snug"
                style={{ color: isCinema ? '#FCA5A5' : 'var(--accent-text)', letterSpacing: '0px' }}
              >
                {activeName.arabic}
              </p>
              <h3
                dir="ltr"
                className="text-3xl font-serif font-semibold leading-tight mt-0.5 truncate max-w-full"
                style={{ color: textPrimary }}
              >
                {activeName.transliteration}
              </h3>
              <p
                className="text-sm font-medium mt-0.5 line-clamp-1"
                style={{ color: isCinema ? 'rgba(255,255,255,0.82)' : 'var(--text-secondary)' }}
              >
                {activeName.en.meaning}
              </p>
              <p
                className="text-[10px] tracking-[0.22em] uppercase mt-1.5 font-semibold"
                style={{ color: isCinema ? 'rgba(255,255,255,0.45)' : 'var(--text-secondary)' }}
              >
                SAY IT IN YOUR HEART
              </p>
            </>
          ) : (
            <>
              <p
                dir="rtl"
                className="text-2xl font-arabic font-bold leading-snug"
                style={{ color: isCinema ? '#FCA5A5' : 'var(--accent-text)', letterSpacing: '0px' }}
              >
                {activeName.arabic}
              </p>
              <h3
                dir="ltr"
                className="text-lg font-medium leading-tight mt-0.5"
                style={{ color: isCinema ? 'rgba(255,255,255,0.9)' : textPrimary }}
              >
                {activeName.transliteration}
              </h3>
              <p
                dir="rtl"
                className="text-xl font-semibold font-urdu leading-[1.9] mt-0.5 line-clamp-1"
                style={{ color: textPrimary }}
              >
                {activeName.ur.meaning}
              </p>
              <p
                dir="rtl"
                className="text-xs font-urdu mt-0.5"
                style={{ color: isCinema ? 'rgba(255,255,255,0.55)' : 'var(--text-secondary)' }}
              >
                دل میں دہرائیں
              </p>
            </>
          )}
        </div>

        {/* Sleek Thin Scrubber Bar */}
        <div className="space-y-1">
          <input
            type="range"
            min={0}
            max={durationSec}
            step={0.05}
            value={Math.min(currentTimeSec, durationSec)}
            onChange={(e) => seekToTime(Number(e.target.value))}
            aria-label="Audio scrub timeline"
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
            style={{
              accentColor,
              backgroundColor: isCinema ? 'rgba(255,255,255,0.18)' : 'var(--surface-2)',
            }}
          />
          <div
            className="flex items-center justify-between text-[11px] font-mono tabular-nums"
            dir="ltr"
            style={{ color: textMuted }}
          >
            <span>{formatClockTime(currentTimeSec)}</span>
            <span>{formatClockTime(NAMES_AUDIO_CUES[NAMES_AUDIO_CUES.length - 1] ? durationSec : 95)}</span>
          </div>
        </div>

        {/* Compact Playback Controls Row */}
        <div className="flex items-center justify-between gap-2 pb-1">
          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart recitation"
            className="h-10 px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold active:scale-95 transition-transform cursor-pointer"
            style={{
              backgroundColor: surfaceControl,
              borderColor: borderSubtle,
              color: textPrimary,
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause recitation' : 'Play recitation'}
            className="w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            style={{
              backgroundColor: accentColor,
              color: onAccentColor,
            }}
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 translate-x-[1px]" />}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsLooping((prev) => !prev)}
              aria-label="Toggle loop"
              aria-pressed={isLooping}
              className="h-10 w-10 rounded-xl border flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              style={{
                backgroundColor: isLooping ? accentColor : surfaceControl,
                borderColor: isLooping ? accentColor : borderSubtle,
                color: isLooping ? onAccentColor : textMuted,
              }}
            >
              <Repeat className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setPlaybackRate((prev) => (prev === 1 ? 0.85 : 1))}
              aria-label="Toggle playback speed"
              dir="ltr"
              className="h-10 px-2.5 rounded-xl border text-xs font-bold font-mono tabular-nums active:scale-95 transition-transform cursor-pointer"
              style={{
                backgroundColor: surfaceControl,
                borderColor: borderSubtle,
                color: playbackRate === 0.85 ? accentColor : textPrimary,
              }}
            >
              {playbackRate === 1 ? '1.0x' : '0.85x'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default NamesRadialPlayer;
