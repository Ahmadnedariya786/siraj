import React from 'react';
import { Globe, Smartphone, CheckCircle2, Lock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { ANDROID_APK_RELEASE_URL } from '@/lib/platform-capabilities';
import {
  WEB_CAPABILITY_MATRIX,
  getWebFallbackCopy,
  resolveWebFallbackLocale,
} from '@/lib/web-fallback-strings';

interface WebCapabilityMatrixCardProps {
  language?: string | null;
}

export const WebCapabilityMatrixCard: React.FC<WebCapabilityMatrixCardProps> = ({
  language,
}) => {
  const locale = resolveWebFallbackLocale(language);
  const copy = getWebFallbackCopy(locale);
  const isUrdu = locale === 'ur';

  return (
    <Card
      dir={isUrdu ? 'rtl' : 'ltr'}
      data-testid="web-capability-matrix"
      className="p-4 space-y-3 rounded-2xl border w-full max-w-full box-border overflow-hidden"
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
            <Label className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)] break-words">
              {copy.matrixTitle}
            </Label>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-snug break-words">
            {copy.matrixSubtitle}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {WEB_CAPABILITY_MATRIX.map((row) => {
          const isWebReady = row.status === 'web-ready';
          return (
            <div
              key={row.id}
              className="p-2.5 rounded-xl border space-y-1 w-full max-w-full box-border"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex items-center justify-between gap-2 min-w-0 flex-wrap">
                <span className="text-xs font-bold text-[var(--text-primary)] leading-snug break-words min-w-0">
                  {row.subsystem[locale]}
                </span>
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap"
                  style={
                    isWebReady
                      ? {
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                        }
                      : {
                          background: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  {isWebReady ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  ) : (
                    <Lock className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    {isWebReady ? copy.badgeWebReady : copy.badgeAndroidOnly}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed break-words">
                {row.reason[locale]}
              </p>
            </div>
          );
        })}
      </div>

      <div className="pt-1">
        <a
          href={ANDROID_APK_RELEASE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full h-10 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          style={{
            background: 'var(--accent)',
            color: 'var(--on-accent)',
          }}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{copy.downloadAndroidApk}</span>
        </a>
      </div>
    </Card>
  );
};

export default WebCapabilityMatrixCard;
