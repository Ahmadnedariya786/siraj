import React, { useMemo, memo } from 'react';
import { type ClockProps } from '@/types/clock';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/contexts/LanguageContext-new';
import {
  useClockMinuteTick,
  useDirectSecondTextRef,
  DigitalBoldCountdownPill,
} from './ClockMinuteParts';

export const DigitalBoldClock: React.FC<ClockProps> = memo(({
  now,
  timeFormat,
  hijriDate,
  nextPrayer,
  isStaticPreview = false,
}) => {
  const { language } = useLanguage();
  const minuteTimestamp = useClockMinuteTick(isStaticPreview, now);
  const { secondRef, initialText: initialSecondText } = useDirectSecondTextRef(isStaticPreview, now, ':');
  const minuteDate = useMemo(() => new Date(minuteTimestamp), [minuteTimestamp]);
  const is12 = timeFormat === '12h';
  const hours = minuteDate.getHours();
  const minutes = minuteDate.getMinutes();

  const displayHours = is12
    ? String(hours % 12 || 12).padStart(2, '0')
    : String(hours).padStart(2, '0');
  const displayMinutes = String(minutes).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';

  // Normalized progress (0 to 1)
  const prayerProgress = useMemo(() => {
    if (!nextPrayer || typeof nextPrayer.progress !== 'number') return 0;
    const p = nextPrayer.progress > 1 ? nextPrayer.progress / 100 : nextPrayer.progress;
    return Math.max(0, Math.min(1, p));
  }, [nextPrayer]);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center select-none w-full",
        isStaticPreview ? "py-1 px-1" : "pt-2 pb-3 px-2 sm:px-4"
      )}
    >
      {/* ── Luxury Glassmorphic Chrono Card ── */}
      <div
        className={cn(
          "w-full relative overflow-hidden transition-all flex flex-col justify-between items-center",
          isStaticPreview
            ? "max-w-[210px] p-2.5 rounded-xl shadow-md"
            : "max-w-md p-5 sm:p-6 rounded-[24px] shadow-2xl"
        )}
        style={{
          background: 'linear-gradient(145deg, var(--surface) 0%, var(--surface-2) 100%)',
          border: '1px solid var(--border)',
          boxShadow: isStaticPreview
            ? '0 4px 14px rgba(0,0,0,0.3)'
            : '0 12px 32px rgba(0,0,0,0.35), inset 0 1px 0 var(--card-sheen-line, var(--card-sheen))',
        }}
      >
        {/* Subtle Ambient Radial Glow Behind Numerals */}
        {!isStaticPreview && (
          <div
            className="absolute inset-0 pointer-events-none select-none"
            style={{
              background: 'radial-gradient(circle at 50% 35%, var(--accent-glow) 0%, transparent 65%)',
              opacity: 0.22,
            }}
            aria-hidden="true"
          />
        )}

        {/* Per-Theme Signature Watermark Motif for Static Previews (Guarded Layer) */}
        {isStaticPreview && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
            aria-hidden="true"
          >
            <div
              className="sig-motif-layer"
              style={{
                width: '80px',
                height: '80px',
              }}
            />
          </div>
        )}

        {/* ── Main Single-Row Luxury Horology Layout (1000588780.jpg Fix) ── */}
        <div
          className="relative z-10 flex items-baseline justify-center ltr-num"
          dir="ltr"
          style={{
            direction: 'ltr',
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'center',
            gap: isStaticPreview ? '4px' : '8px',
            whiteSpace: 'nowrap',
            width: '100%',
          }}
        >
          {/* Hours & Minutes (11:45) */}
          <div
            className="font-extrabold tracking-tight tabular-nums leading-none select-none"
            style={{
              fontSize: isStaticPreview ? '1.8rem' : '3.35rem',
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: '-0.03em',
              color: 'var(--text-primary)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {displayHours}:{displayMinutes}
          </div>

          {/* Seconds & AM/PM Stacked Badge Column */}
          <div
            className="inline-flex flex-col items-start justify-center shrink-0"
            style={{
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              justifyContent: 'center',
              gap: isStaticPreview ? '2px' : '3px',
              transform: isStaticPreview ? 'translateY(-2px)' : 'translateY(-4px)',
            }}
          >
            {/* Top: :02 Live Ticking Seconds (direct DOM ref, zero React re-renders) */}
            <span
              ref={secondRef}
              className="font-bold tabular-nums leading-none select-none"
              style={{
                color: 'var(--accent-text)',
                fontSize: isStaticPreview ? '0.75rem' : '1.15rem',
                fontWeight: 700,
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {initialSecondText}
            </span>

            {/* Bottom: AM/PM Pill (Only in 12h mode) */}
            {is12 && (
              <span
                className="font-extrabold tracking-wider leading-none select-none uppercase"
                style={{
                  fontSize: isStaticPreview ? '0.50rem' : '0.62rem',
                  fontWeight: 800,
                  padding: isStaticPreview ? '1px 4px' : '2px 6px',
                  borderRadius: '6px',
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                  letterSpacing: '0.06em',
                }}
              >
                {ampm}
              </span>
            )}
          </div>
        </div>

        {/* ── Gradient Divider Line ── */}
        <div
          className="relative z-10 w-full h-[1px] my-2 sm:my-2.5 opacity-60"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, var(--border) 20%, var(--accent) 50%, var(--border) 80%, transparent 100%)',
          }}
        />

        {/* ── Centered Hijri Date Row ── */}
        <div
          className="relative z-10 w-full flex flex-col items-center justify-center text-center select-none"
          style={{
            gap: isStaticPreview ? '4px' : '7px',
          }}
        >
          {/* Full Hijri Date with Decorative Diamond Stars */}
          <div
            className="flex items-center justify-center gap-1.5 font-semibold text-center select-none min-h-[20px]"
            style={{
              fontSize: isStaticPreview ? '0.68rem' : '0.80rem',
              fontWeight: 600,
              color: 'var(--accent-text)',
              whiteSpace: 'nowrap',
              overflow: 'visible',
              lineHeight: 1.2,
              textAlign: 'center',
            }}
            title={hijriDate}
          >
            <span
              className="inline-block shrink-0 select-none"
              style={{
                fontSize: isStaticPreview ? '0.60rem' : '0.72rem',
                color: 'var(--accent)',
              }}
            >
              ✦
            </span>
            <span className="tracking-wide select-none">
              {(hijriDate || '')
                .replace(/[\u014d\u014c\u00f4\u00d4]/g, 'ū')
                .replace(/al-ola/gi, 'al-ūlā')
                .replace(/al-ōlā/gi, 'al-ūlā')
                .replace(/ō/g, 'ū')}
            </span>
            <span
              className="inline-block shrink-0 select-none"
              style={{
                fontSize: isStaticPreview ? '0.60rem' : '0.72rem',
                color: 'var(--accent)',
              }}
            >
              ✦
            </span>
          </div>

          {/* Next Prayer Countdown Pill (isolated minute-level memoized component) */}
          <DigitalBoldCountdownPill
            nextPrayerName={nextPrayer?.name}
            targetTime={nextPrayer?.targetTime}
            language={language}
            isStaticPreview={isStaticPreview}
            externalNow={now}
          />

          {/* Sleek Subtle Progress Bar (always reserve 4px slot on Home to avoid async height jump) */}
          {!isStaticPreview && (
            <div
              className="w-28 sm:w-36 h-1 rounded-full overflow-hidden bg-[var(--surface-2)] mt-0.5"
              style={{ border: '1px solid rgba(212, 175, 55, 0.15)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${prayerProgress > 0 ? Math.round(prayerProgress * 100) : 0}%`,
                  background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

DigitalBoldClock.displayName = 'DigitalBoldClock';

export default DigitalBoldClock;
