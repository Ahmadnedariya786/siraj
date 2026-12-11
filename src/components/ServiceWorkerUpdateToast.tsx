import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { getWebFallbackCopy, resolveWebFallbackLocale } from '@/lib/web-fallback-strings';
import {
  serviceWorkerManager,
  SW_UPDATE_AVAILABLE_EVENT,
} from '@/lib/service-worker-registration';

export const ServiceWorkerUpdateToast: React.FC = () => {
  const { language } = useLanguage();
  const locale = resolveWebFallbackLocale(language);
  const copy = getWebFallbackCopy(locale);
  const isUrdu = locale === 'ur';

  const [visible, setVisible] = useState(false);
  const [reloading, setReloading] = useState(false);
  const userConfirmedReloadRef = useRef(false);
  const reloadTriggeredRef = useRef(false);

  useEffect(() => {
    if (serviceWorkerManager.getWaitingWorker()) {
      setVisible(true);
    }

    const onUpdateAvailable = () => {
      setVisible(true);
    };

    const onControllerChange = () => {
      if (!userConfirmedReloadRef.current || reloadTriggeredRef.current) return;
      reloadTriggeredRef.current = true;
      window.location.reload();
    };

    window.addEventListener(SW_UPDATE_AVAILABLE_EVENT, onUpdateAvailable);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    return () => {
      window.removeEventListener(SW_UPDATE_AVAILABLE_EVENT, onUpdateAvailable);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, []);

  if (!visible) return null;

  const handleReload = () => {
    userConfirmedReloadRef.current = true;
    setReloading(true);
    const applied = serviceWorkerManager.applyUpdate();
    if (!applied && !reloadTriggeredRef.current) {
      reloadTriggeredRef.current = true;
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[86px] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-[456px] pointer-events-auto"
    >
      <div
        dir={isUrdu ? 'rtl' : 'ltr'}
        className="flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-lg"
        style={{
          backgroundColor: 'var(--surface, #0f172a)',
          borderColor: 'var(--border, rgba(254, 196, 11, 0.3))',
          color: 'var(--text-primary, #f8fafc)',
        }}
      >
        <span
          className={`text-xs font-medium leading-snug ${isUrdu ? 'font-urdu text-sm' : ''}`}
          lang={locale}
        >
          {copy.swUpdateReady}
        </span>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={handleReload}
            disabled={reloading}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent, #fec40b)',
              color: '#0f172a',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
            <span className={isUrdu ? 'font-urdu' : ''}>{copy.swReloadBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label={copy.swDismissLabel}
            className="p-1.5 rounded-lg opacity-75 hover:opacity-100 transition-opacity"
            style={{ color: 'var(--text-muted, #94a3b8)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ServiceWorkerUpdateToast;
