import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import {
  getQazaStats,
  getDateWiseQazaList,
  markSingleDatePrayerCompleted,
  completeQazaPrayer,
  getUndatedBacklogTotal,
  getUndatedBacklogSummary,
  performQazaUndo,
  type QazaPrayerName,
  type DateWiseQazaRecord,
} from '@/lib/qaza-tracker';
import { evaluateMakruhState } from '@/lib/makruh-times';
import { MakruhQazaConfirmationModal } from '@/components/MakruhQazaConfirmationModal';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { pluralize } from '@/lib/pluralize';
import { useFadeThroughSwitch } from '@/hooks/useFadeThroughSwitch';

/**
 * Single-source parameterized Qaza body template builder.
 * Every template dynamically interpolates pending count `{n}` so header badge,
 * body message, and action chips always reflect the exact same count in one tick.
 */
export function formatQazaBodyTemplate(params: {
  pendingCount: number;
  rotationIdx: number;
  isMakruhNow: boolean;
  makruhEndTime?: string;
  language?: string;
}): string {
  const { pendingCount, rotationIdx, isMakruhNow, makruhEndTime, language } = params;
  const endTime = makruhEndTime || 'end of makruh time';
  const isUrdu = language === 'ur';

  if (isMakruhNow) {
    return isUrdu
      ? `⏳ مکروہ وقت جاری ہے — قضا نماز ادا کرنے کے لیے ${endTime} تک انتظار کریں۔`
      : `⏳ Makruh Waqt is active right now — wait until ${endTime} to offer Qaza.`;
  }

  if (isUrdu) {
    const prayerWord = pendingCount === 1 ? 'قضا نماز' : 'قضا نمازیں';
    if (rotationIdx === 0) {
      return `⚠️ آپ کی ${pendingCount} ${prayerWord} باقی ${pendingCount === 1 ? 'ہے' : 'ہیں'} — وقت ملتے ہی ادا کر لیں!`;
    }
    return `✨ ابھی ${pendingCount} باقی ${prayerWord} ادا کریں اور مکمل نشان لگانے کے لیے نیچے ٹیپ کریں۔`;
  }

  if (rotationIdx === 0) {
    return `⚠️ Aapki ${pendingCount} Qaza namaz baaki hai — waqt milte hi ada kar lein!`;
  }
  return `✨ Make up ${pendingCount} pending Qaza ${pluralize(pendingCount, 'prayer')} right now and tap below to mark ${pendingCount === 1 ? 'it' : 'one'} done.`;
}

interface TopQazaReminderBannerProps {
  prayers?: Array<{ name?: string; originalName?: string; time?: string; date?: Date }>;
  timeFormat?: '12' | '24' | '12h' | '24h';
}

const PRAYER_DISPLAY_NAMES: Record<QazaPrayerName, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
  witr: 'Witr',
};

function formatPillDate(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return dt.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

export const TopQazaReminderBannerComponent: React.FC<TopQazaReminderBannerProps> = ({
  prayers,
  timeFormat = '12h',
}) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { language } = useLanguage();

  const [snapshot, setSnapshot] = useState(() => ({
    stats: getQazaStats(),
    dateRecords: getDateWiseQazaList(),
    undatedBacklogTotal: getUndatedBacklogTotal(),
    undatedBacklogSummary: getUndatedBacklogSummary(),
  }));
  const { stats, dateRecords, undatedBacklogTotal, undatedBacklogSummary } = snapshot;
  const [rotationIdx, setRotationIdx] = useState(0);
  const [boundaryKey, setBoundaryKey] = useState(0);
  const { phaseClassName: bodyPhaseClass, triggerSwitch: triggerBodySwitch } = useFadeThroughSwitch();

  const refreshData = useCallback(() => {
    setSnapshot({
      stats: getQazaStats(),
      dateRecords: getDateWiseQazaList(),
      undatedBacklogTotal: getUndatedBacklogTotal(),
      undatedBacklogSummary: getUndatedBacklogSummary(),
    });
  }, []);

  useEffect(() => {
    const handleUpdate = () => refreshData();
    window.addEventListener('qaza-updated', handleUpdate);
    window.addEventListener('qaza-date-updated', handleUpdate);
    window.addEventListener('noor-qaza-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('qaza-updated', handleUpdate);
      window.removeEventListener('qaza-date-updated', handleUpdate);
      window.removeEventListener('noor-qaza-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [refreshData]);

  // Rotate reminder message every 10 seconds using ghost-free fade-through-scrim (80ms out -> swap -> 140ms in)
  useEffect(() => {
    const interval = setInterval(() => {
      triggerBodySwitch(() => {
        setRotationIdx((prev) => (prev + 1) % 2);
      });
    }, 10000);

    return () => clearInterval(interval);
  }, [triggerBodySwitch]);

  // Makruh time calculation updated on boundaries
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const now = new Date();
    const nowMs = now.getTime();
    const normalizedFmt: '12h' | '24h' = timeFormat === '24' || timeFormat === '24h' ? '24h' : '12h';
    const candidates: number[] = [];

    try {
      const currentMakruh = evaluateMakruhState(prayers || [], now, normalizedFmt);
      if (currentMakruh?.activeWindow?.end instanceof Date && !isNaN(currentMakruh.activeWindow.end.getTime())) {
        candidates.push(currentMakruh.activeWindow.end.getTime() + 50);
      }
      if (Array.isArray(currentMakruh?.allWindows)) {
        for (const w of currentMakruh.allWindows) {
          if (w?.start instanceof Date && !isNaN(w.start.getTime()) && w.start.getTime() > nowMs) {
            candidates.push(w.start.getTime() + 50);
          }
        }
      }
    } catch (err) {
      console.warn('[TopQazaReminderBanner] Makruh boundary evaluation fallback:', err);
    }
    candidates.push(nowMs + 3600000); // 1-hour failsafe

    const validCandidates = candidates.filter((c) => Number.isFinite(c) && c > nowMs);
    const earliest = validCandidates.length > 0 ? Math.min(...validCandidates) : (nowMs + 3600000);
    const rawDelay = earliest - nowMs;
    const delay = Number.isFinite(rawDelay) ? Math.max(1000, rawDelay) : 60000;

    timerId = setTimeout(() => {
      setBoundaryKey((k) => k + 1);
    }, delay);

    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, [prayers, timeFormat, boundaryKey]);

  const makruhState = useMemo(() => {
    const normalizedFmt: '12h' | '24h' = timeFormat === '24' || timeFormat === '24h' ? '24h' : '12h';
    return evaluateMakruhState(prayers || [], new Date(), normalizedFmt);
  }, [prayers, timeFormat, boundaryKey]);

  const totalPendingQaza = stats.total;

  // Pending date-wise records
  const pendingDates = useMemo(() => {
    return dateRecords
      .filter((r) => Object.values(r.prayers).some((status) => status === 'pending'))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [dateRecords]);

  const [makruhModalOpen, setMakruhModalOpen] = useState(false);
  const [pendingMakruhAction, setPendingMakruhAction] = useState<(() => void) | null>(null);

  // Actions
  const executeMarkDateCompleted = useCallback((date: string, prayer: QazaPrayerName) => {
    markSingleDatePrayerCompleted(date, prayer);
    refreshData();
    const displayName = PRAYER_DISPLAY_NAMES[prayer] || prayer;
    toast({
      title: 'Alhamdulillah! ✨',
      description: (
        <div className="flex items-center justify-between gap-2 w-full">
          <span>Qaza {displayName} ({formatPillDate(date)}) done.</span>
          <button
            type="button"
            onClick={() => {
              performQazaUndo();
              refreshData();
            }}
            className="px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--accent)] text-[var(--on-accent)] shrink-0 active:scale-95 cursor-pointer"
          >
            Undo
          </button>
        </div>
      ),
      duration: 5000,
    });
  }, [refreshData, toast]);

  const handleMarkDateCompleted = useCallback((date: string, prayer: QazaPrayerName) => {
    if (makruhState.isMakruhNow && makruhState.activeWindow) {
      setPendingMakruhAction(() => () => executeMarkDateCompleted(date, prayer));
      setMakruhModalOpen(true);
      return;
    }
    executeMarkDateCompleted(date, prayer);
  }, [makruhState, executeMarkDateCompleted]);

  const executeMarkCountCompleted = useCallback((prayer: QazaPrayerName) => {
    completeQazaPrayer(prayer, 1);
    refreshData();
    const displayName = PRAYER_DISPLAY_NAMES[prayer] || prayer;
    toast({
      title: 'Alhamdulillah! ✨',
      description: (
        <div className="flex items-center justify-between gap-2 w-full">
          <span>1 {displayName} Qaza done.</span>
          <button
            type="button"
            onClick={() => {
              performQazaUndo();
              refreshData();
            }}
            className="px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--accent)] text-[var(--on-accent)] shrink-0 active:scale-95 cursor-pointer"
          >
            Undo
          </button>
        </div>
      ),
      duration: 5000,
    });
  }, [refreshData, toast]);

  const handleMarkCountCompleted = useCallback((prayer: QazaPrayerName) => {
    if (makruhState.isMakruhNow && makruhState.activeWindow) {
      setPendingMakruhAction(() => () => executeMarkCountCompleted(prayer));
      setMakruhModalOpen(true);
      return;
    }
    executeMarkCountCompleted(prayer);
  }, [makruhState, executeMarkCountCompleted]);

  if (totalPendingQaza <= 0) {
    return null;
  }

  // Dynamic context message from single-source `{n}` parameterized template
  const reminderMessage = formatQazaBodyTemplate({
    pendingCount: totalPendingQaza,
    rotationIdx,
    isMakruhNow: Boolean(makruhState.isMakruhNow && makruhState.activeWindow),
    makruhEndTime: makruhState.activeWindow?.endFormatted,
    language,
  });

  return (
    <div
      className="w-full qaza-pending-blink border transition-all duration-300 select-none overflow-hidden theme-card"
      style={{
        borderRadius: 'var(--sig-radius, 16px)',
        background: 'var(--surface-2)',
        borderColor: 'var(--accent)',
        padding: '10px 12px',
        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.28), 0 0 14px var(--accent-glow)',
      }}
    >
      {/* ── Row 1: Header + Quick Nav (Zero mid-title ellipsis) ── */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0" style={{ flexShrink: 0 }}>
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent)]" />
          </span>
          <span
            className="leading-tight"
            style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              color: 'var(--accent-text)',
              letterSpacing: '0.01em',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            🕌 QAZA • {totalPendingQaza} PENDING
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigate('/qaza')}
          className="shrink-0 flex items-center gap-1 transition-all hover:scale-105 active:scale-95 shadow-sm"
          style={{
            fontSize: '0.68rem',
            fontWeight: 800,
            padding: '3px 10px',
            borderRadius: '9999px',
            background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
            color: 'var(--on-accent)',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <span>Tracker</span>
          <span className="text-[10px]">→</span>
        </button>
      </div>

      {/* ── Row 2: Dynamic Context Reminder Message ── */}
      <div className="mt-1.5 mb-2">
        <p
          data-testid="qaza-home-body"
          className={`leading-snug ${bodyPhaseClass}`}
          style={{
            fontSize: '0.72rem',
            fontWeight: 600,
            color: makruhState.isMakruhNow ? 'var(--warning)' : 'var(--text-primary)',
          }}
        >
          {reminderMessage}
        </p>
      </div>

      {/* ── Row 3: Inline 1-Tap Completion Pills ── */}
      <div className="pt-1.5 border-t border-[var(--border)] flex flex-wrap items-center gap-1.5">
        {pendingDates.length > 0 ? (
          // Date-wise pending pills
          pendingDates.slice(0, 2).map((rec) => {
            const pendingPrayerEntries = (Object.entries(rec.prayers) as [QazaPrayerName, string][])
              .filter(([, status]) => status === 'pending');

            if (pendingPrayerEntries.length === 0) return null;

            return (
              <div key={rec.id} className="flex flex-wrap items-center gap-1.5 w-full">
                <span
                  className="font-bold shrink-0"
                  style={{
                    fontSize: '0.68rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  📅 {formatPillDate(rec.date)}:
                </span>
                <div className="flex flex-wrap items-center gap-1 flex-1">
                  {pendingPrayerEntries.map(([prayer]) => {
                    const label = PRAYER_DISPLAY_NAMES[prayer] || prayer;
                    return (
                      <button
                        key={`${rec.date}-${prayer}`}
                        type="button"
                        onClick={() => handleMarkDateCompleted(rec.date, prayer)}
                        className="inline-flex items-center gap-1 transition-all hover:scale-105 active:scale-95 border"
                        style={{
                          background: 'var(--surface)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '3px 7px',
                          borderRadius: '8px',
                          whiteSpace: 'nowrap',
                        }}
                        title={`Tap to mark ${label} for ${rec.date} completed`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                        <span>{label}</span>
                        <span
                          className="px-1 py-0.2 rounded text-[9px] font-extrabold"
                          style={{
                            background: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }}
                        >
                          ✓
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        ) : (
          // General count-based pending pills
          <div className="flex flex-wrap items-center gap-1.5 w-full">
            <span
              className="font-bold shrink-0"
              style={{
                fontSize: '0.68rem',
                color: 'var(--text-secondary)',
              }}
            >
              1-Tap Complete:
            </span>
            {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'witr'] as QazaPrayerName[])
              .filter((p) => stats.byPrayer[p] > 0)
              .map((p) => {
                const count = stats.byPrayer[p];
                const label = PRAYER_DISPLAY_NAMES[p] || p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleMarkCountCompleted(p)}
                    className="inline-flex items-center gap-1 transition-all hover:scale-105 active:scale-95 border"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '3px 7px',
                      borderRadius: '8px',
                      whiteSpace: 'nowrap',
                    }}
                    title={`Tap to mark 1 ${label} completed`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                    <span>{label}</span>
                    <span className="text-[10px] opacity-80 tabular-nums">({count})</span>
                    <span
                      className="px-1 py-0.2 rounded text-[9px] font-extrabold"
                      style={{
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      ✓
                    </span>
                  </button>
                );
              })}
          </div>
        )}
      </div>

      {/* ── Row 4: Undated Backlog Transparency Pill ── */}
      {undatedBacklogTotal > 0 && (
        <div className="mt-2 pt-1.5 border-t border-[var(--border)] flex items-center justify-between gap-1.5 flex-wrap">
          <div
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--accent-text)',
            }}
          >
            <span>📦 Undated Backlog: {undatedBacklogTotal}</span>
            {undatedBacklogSummary && (
              <span className="opacity-80 font-normal">({undatedBacklogSummary})</span>
            )}
          </div>
          <span className="text-[10px] text-[var(--text-secondary)]">Bulk logged</span>
        </div>
      )}

      {/* Makruh Waqt Instant Guard Dialog */}
      <MakruhQazaConfirmationModal
        isOpen={makruhModalOpen}
        makruhName={makruhState.activeWindow?.name || 'Makruh Waqt'}
        makruhEndTime={makruhState.activeWindow?.endFormatted || 'end of makruh time'}
        onConfirm={() => {
          if (pendingMakruhAction) {
            pendingMakruhAction();
            setPendingMakruhAction(null);
          }
        }}
        onClose={() => {
          setMakruhModalOpen(false);
          setPendingMakruhAction(null);
        }}
      />
    </div>
  );
};

export const TopQazaReminderBanner = memo(TopQazaReminderBannerComponent);
export default TopQazaReminderBanner;
