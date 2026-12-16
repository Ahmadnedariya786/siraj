import React, { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Check, Headphones, Sparkles } from 'lucide-react';
import { useTilawah } from '@/contexts/TilawahContext';
import { SALAWAT_DHIKR_ID, SALAWAT_DHIKR_PRESET } from '@/data/tasbeeh-dhikr';
import {
  getJumuahSunnahCopy,
  toggleJumuahDuroodDone,
  toggleJumuahKahfDone,
  type JumuahSunnahState,
  type JumuahWindowState,
} from '@/lib/jumuah-sunnah';
import type { LanguageCode } from '@/lib/language-config';

interface JumuahSunnahCardProps {
  windowState: JumuahWindowState;
  state: JumuahSunnahState;
  language: LanguageCode | string;
  isRTL: boolean;
}

function renderWithIsolatedToken(
  template: string,
  placeholder: string,
  value: string
): React.ReactNode {
  const idx = template.indexOf(placeholder);
  if (idx === -1) return template;
  const before = template.slice(0, idx);
  const after = template.slice(idx + placeholder.length);
  return (
    <>
      {before}
      <bdi dir="ltr">{value}</bdi>
      {after}
    </>
  );
}

export const JumuahSunnahCard = memo(function JumuahSunnahCard({
  windowState,
  state,
  language,
  isRTL,
}: JumuahSunnahCardProps) {
  const navigate = useNavigate();
  const { playAyah, openPlayer } = useTilawah();
  const copy = getJumuahSunnahCopy(language);
  const isUrdu = language === 'ur';
  const urduFontStyle = isUrdu ? { fontFamily: 'var(--font-urdu)' } : undefined;

  const doneCount = (state.kahfDone ? 1 : 0) + (state.duroodDone ? 1 : 0);
  const allDone = doneCount === 2;
  const kahfPulsing = windowState.isKahfActive && !state.kahfDone;
  const duroodPulsing = windowState.isDuroodActive && !state.duroodDone;
  const arrowGlyph = isRTL ? '←' : '→';

  const handleListenKahf = async () => {
    try {
      await playAyah(18, 1);
      openPlayer();
    } catch {
      // Offline audio grace (`[handled-offline]` toast & zero X-Ray errors) is handled inside TilawahContext
    }
  };

  const handleOpenDuroodTasbeeh = () => {
    navigate(`/tasbih?dhikr=${SALAWAT_DHIKR_ID}&goal=80&source=jumuah`);
  };

  const renderDuroodCtaContent = () => {
    if (state.duroodDone) {
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Check className="w-3 h-3 shrink-0" />
          <span>{renderWithIsolatedToken(copy.duroodCtaDone, '80/80', '80/80')}</span>
        </span>
      );
    }
    if (state.duroodCount > 0 && state.duroodCount < 80) {
      const ratio = `${state.duroodCount}/80`;
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span>
            {renderWithIsolatedToken(copy.duroodCtaContinue, '{count}/80', ratio)}
          </span>
          <span aria-hidden="true">{arrowGlyph}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <span>{renderWithIsolatedToken(copy.duroodCtaStart, '80x', '80x')}</span>
        <span aria-hidden="true">{arrowGlyph}</span>
      </span>
    );
  };

  return (
    <section
      data-testid="jumuah-sunnah-card"
      data-phase={windowState.phase}
      data-preview={windowState.isPreview ? 'true' : 'false'}
      aria-label={copy.title}
      className="p-4 sm:p-5 rounded-[22px] bg-[var(--surface)] border border-[var(--border)] relative overflow-hidden"
      style={{
        boxShadow:
          '0 12px 32px rgba(0, 0, 0, 0.35), inset 0 1px 0 var(--card-sheen-line, var(--card-sheen))',
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3
              className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]"
              style={urduFontStyle}
            >
              {copy.title}
            </h3>
            {windowState.isPreview && (
              <span
                data-testid="jumuah-preview-pill"
                className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0"
                style={{
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                  border: '1px solid var(--border)',
                  ...urduFontStyle,
                }}
              >
                {copy.previewBadge}
              </span>
            )}
          </div>
          <div
            className="w-6 h-[3px] rounded-full mt-1.5"
            style={{ background: 'linear-gradient(90deg, var(--accent), var(--accent-2))' }}
          />
        </div>

        <span
          data-testid="jumuah-completion-pill"
          className="px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1 shrink-0 whitespace-nowrap"
          style={{
            background: allDone ? 'var(--accent)' : 'var(--accent-soft)',
            color: allDone ? 'var(--on-accent)' : 'var(--accent-text)',
            borderColor: allDone ? 'var(--accent)' : 'var(--border)',
            ...urduFontStyle,
          }}
        >
          {allDone ? (
            <>
              <Check className="w-3 h-3 shrink-0" />
              <span>{renderWithIsolatedToken(copy.donePill, '{done}/2', '2/2')}</span>
            </>
          ) : (
            <span>
              {renderWithIsolatedToken(copy.progressPill, '{done}/2', `${doneCount}/2`)}
            </span>
          )}
        </span>
      </div>

      {/* Checklist Rows */}
      <div className="space-y-2.5">
        {/* Row 1: Surah Al-Kahf */}
        <div
          data-testid="jumuah-kahf-row"
          data-pulsing={kahfPulsing ? 'true' : 'false'}
          data-done={state.kahfDone ? 'true' : 'false'}
          className="rounded-2xl p-3 border transition-all"
          style={{
            background: state.kahfDone ? 'var(--surface-2)' : 'var(--accent-soft)',
            borderColor: kahfPulsing ? 'var(--accent)' : 'var(--border)',
            boxShadow: kahfPulsing ? '0 0 18px var(--accent-glow)' : undefined,
          }}
        >
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              role="checkbox"
              aria-checked={state.kahfDone}
              aria-label={copy.markKahfAria}
              data-testid="jumuah-kahf-checkbox"
              onClick={() => toggleJumuahKahfDone(windowState.fridayDate)}
              className="w-7 h-7 mt-0.5 rounded-lg border flex items-center justify-center shrink-0 transition-transform active:scale-95"
              style={{
                background: state.kahfDone ? 'var(--accent)' : 'var(--surface)',
                borderColor: state.kahfDone ? 'var(--accent)' : 'var(--border)',
                color: state.kahfDone ? 'var(--on-accent)' : 'transparent',
              }}
            >
              <Check className="w-4 h-4 stroke-[2.75]" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {kahfPulsing && (
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0 animate-pulse"
                      style={{ background: 'var(--accent)' }}
                    />
                  )}
                  <span
                    className={`text-sm font-bold leading-snug ${
                      state.kahfDone
                        ? 'line-through text-[var(--text-secondary)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                    style={urduFontStyle}
                  >
                    {copy.kahfTitle}
                  </span>
                </div>
              </div>

              <p
                className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug"
                style={urduFontStyle}
              >
                {copy.kahfMeta}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <button
                  type="button"
                  data-testid="jumuah-kahf-read-btn"
                  onClick={() => navigate('/quran/18')}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform active:scale-95"
                  style={{
                    background: 'var(--surface)',
                    color: 'var(--text-primary)',
                    borderColor: 'var(--border)',
                    ...urduFontStyle,
                  }}
                >
                  <BookOpen className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                  <span>{copy.readBtn}</span>
                </button>

                <button
                  type="button"
                  data-testid="jumuah-kahf-listen-btn"
                  onClick={handleListenKahf}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform active:scale-95"
                  style={{
                    background: 'var(--accent)',
                    color: 'var(--on-accent)',
                    borderColor: 'var(--accent)',
                    ...urduFontStyle,
                  }}
                >
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.listenBtn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: 80x Durood Shareef */}
        <div
          data-testid="jumuah-durood-row"
          data-phase={windowState.isDuroodActive ? 'active' : 'upcoming'}
          data-pulsing={duroodPulsing ? 'true' : 'false'}
          data-done={state.duroodDone ? 'true' : 'false'}
          className="rounded-2xl p-3 border transition-all"
          style={{
            background:
              duroodPulsing
                ? 'var(--accent-soft)'
                : 'var(--surface-2)',
            borderColor: duroodPulsing ? 'var(--accent)' : 'var(--border)',
            boxShadow: duroodPulsing ? '0 0 20px var(--accent-glow)' : undefined,
          }}
        >
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              role="checkbox"
              aria-checked={state.duroodDone}
              aria-label={copy.markDuroodAria}
              data-testid="jumuah-durood-checkbox"
              onClick={() => toggleJumuahDuroodDone(windowState.fridayDate)}
              className="w-7 h-7 mt-0.5 rounded-lg border flex items-center justify-center shrink-0 transition-transform active:scale-95"
              style={{
                background: state.duroodDone ? 'var(--accent)' : 'var(--surface)',
                borderColor: state.duroodDone ? 'var(--accent)' : 'var(--border)',
                color: state.duroodDone ? 'var(--on-accent)' : 'transparent',
              }}
            >
              <Check className="w-4 h-4 stroke-[2.75]" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  {duroodPulsing && (
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0 animate-pulse"
                      style={{ background: 'var(--accent)' }}
                    />
                  )}
                  <span
                    className={`text-sm font-bold leading-snug ${
                      state.duroodDone
                        ? 'line-through text-[var(--text-secondary)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                    style={urduFontStyle}
                  >
                    {renderWithIsolatedToken(copy.duroodTitle, '80x', '80x')}
                  </span>
                </div>

                <span
                  data-testid="jumuah-durood-status-pill"
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 border"
                  style={{
                    background: duroodPulsing ? 'var(--accent)' : 'var(--surface)',
                    color: duroodPulsing ? 'var(--on-accent)' : 'var(--text-secondary)',
                    borderColor: duroodPulsing ? 'var(--accent)' : 'var(--border)',
                    ...urduFontStyle,
                  }}
                >
                  {duroodPulsing && <Sparkles className="w-2.5 h-2.5 shrink-0" />}
                  <span>
                    {windowState.isDuroodActive
                      ? copy.duroodActive
                      : renderWithIsolatedToken(copy.duroodUpcoming, '80x', '80x')}
                  </span>
                </span>
              </div>

              <p
                dir="rtl"
                lang="ar"
                className="text-[13px] text-[var(--text-secondary)] mt-1 leading-relaxed font-arabic"
              >
                {SALAWAT_DHIKR_PRESET.label}
              </p>

              <div className="mt-2">
                <button
                  type="button"
                  data-testid="jumuah-durood-action-btn"
                  onClick={handleOpenDuroodTasbeeh}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap transition-transform active:scale-95"
                  style={{
                    background:
                      state.duroodDone
                        ? 'var(--surface)'
                        : windowState.isDuroodActive
                          ? 'var(--accent)'
                          : 'var(--surface)',
                    color:
                      state.duroodDone
                        ? 'var(--accent-text)'
                        : windowState.isDuroodActive
                          ? 'var(--on-accent)'
                          : 'var(--text-primary)',
                    borderColor:
                      windowState.isDuroodActive || state.duroodDone
                        ? 'var(--accent)'
                        : 'var(--border)',
                    ...urduFontStyle,
                  }}
                >
                  {renderDuroodCtaContent()}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
