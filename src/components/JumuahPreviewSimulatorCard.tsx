import React, { memo, useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext-new';
import {
  getJumuahPreviewMode,
  getJumuahSunnahCopy,
  setJumuahPreviewMode,
  subscribeJumuahSunnah,
  type JumuahPreviewMode,
} from '@/lib/jumuah-sunnah';

/**
 * Owner Vault only simulator for previewing the Home Jumu'ah Sunnah Card.
 * State lives strictly inside `sessionStorage` (`siraj_jumuah_preview_session`)
 * and never mutates real `localStorage` or native AlarmManager schedules.
 */
export const JumuahPreviewSimulatorCard = memo(function JumuahPreviewSimulatorCard() {
  const { language } = useLanguage();
  const copy = getJumuahSunnahCopy(language);
  const [mode, setMode] = useState<JumuahPreviewMode>(() => getJumuahPreviewMode());

  useEffect(() => {
    const sync = () => setMode(getJumuahPreviewMode());
    const unsub = subscribeJumuahSunnah(sync);
    return unsub;
  }, []);

  const options: Array<{ id: JumuahPreviewMode; label: string; testId: string }> = [
    { id: 'live', label: copy.previewLiveLabel, testId: 'owner-jumuah-preview-live' },
    { id: 'fri-morning', label: copy.previewMorningLabel, testId: 'owner-jumuah-preview-morning' },
    { id: 'fri-after-asr', label: copy.previewAfterAsrLabel, testId: 'owner-jumuah-preview-after-asr' },
  ];

  return (
    <div
      data-testid="owner-jumuah-preview-card"
      className="p-4 rounded-2xl border space-y-3"
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
          style={{
            background: 'var(--accent-soft)',
            color: 'var(--accent-text)',
          }}
        >
          <CalendarDays className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">
              {copy.previewCardTitle}
            </span>
            {mode !== 'live' && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
                style={{
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                }}
              >
                {copy.previewBadge}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
            {copy.previewCardDesc}
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label={copy.previewCardTitle}
        className="grid grid-cols-3 gap-1.5"
      >
        {options.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={opt.testId}
              onClick={() => {
                setJumuahPreviewMode(opt.id);
                setMode(opt.id);
              }}
              className="px-1.5 py-2 rounded-xl text-[11px] font-semibold border text-center leading-tight transition-all active:scale-95 break-words"
              style={{
                background: active ? 'var(--accent)' : 'var(--surface-2)',
                color: active ? 'var(--on-accent)' : 'var(--text-primary)',
                borderColor: active ? 'var(--accent)' : 'var(--border)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
});
