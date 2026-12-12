import React, { useCallback, useEffect, useState } from 'react';
import { HardDrive, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  getWebFallbackCopy,
  resolveWebFallbackLocale,
} from '@/lib/web-fallback-strings';
import { isProtectedAppShellCache } from '@/lib/cache-manager';

interface StorageQuotaCardProps {
  language?: string | null;
}

interface CacheBreakdown {
  shell: number;
  mushaf: number;
  media: number;
  other: number;
}

interface StorageSnapshot {
  supported: boolean;
  usageMb: string;
  availableMb: string;
  usageRatio: number;
  persisted: boolean;
  breakdown: CacheBreakdown;
}

function formatMb(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    return '0.0';
  }
  return (bytes / (1024 * 1024)).toFixed(1);
}

function categorizeCacheName(name: string): keyof CacheBreakdown {
  const lower = name.toLowerCase();
  if (lower.includes('workbox-precache') || lower.includes('shell') || lower.includes('assets')) {
    return 'shell';
  }
  if (lower.includes('mushaf') || lower.includes('hadith')) {
    return 'mushaf';
  }
  if (lower.includes('audio') || lower.includes('media')) {
    return 'media';
  }
  return 'other';
}

export async function clearBrowserCachesOnly(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const keys = await caches.keys();
  // Inspect every cache bucket name: preserve Workbox precache & app-shell caches so offline reloads never break.
  const purgeableKeys = keys.filter((key) => !isProtectedAppShellCache(key));
  await Promise.all(purgeableKeys.map((key) => caches.delete(key)));
  return purgeableKeys.length;
}

export const StorageQuotaCard: React.FC<StorageQuotaCardProps> = ({ language }) => {
  const locale = resolveWebFallbackLocale(language);
  const copy = getWebFallbackCopy(locale);
  const isUrdu = locale === 'ur';

  const [snapshot, setSnapshot] = useState<StorageSnapshot>({
    supported: typeof navigator !== 'undefined' && Boolean(navigator.storage?.estimate),
    usageMb: '0.0',
    availableMb: '0.0',
    usageRatio: 0,
    persisted: false,
    breakdown: { shell: 0, mushaf: 0, media: 0, other: 0 },
  });
  const [clearing, setClearing] = useState(false);

  const refreshEstimate = useCallback(async () => {
    const breakdown: CacheBreakdown = { shell: 0, mushaf: 0, media: 0, other: 0 };

    try {
      if (typeof caches !== 'undefined') {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.map(async (name) => {
            try {
              const cache = await caches.open(name);
              const reqs = await cache.keys();
              breakdown[categorizeCacheName(name)] += reqs.length;
            } catch {
              // Ignore individual cache read error
            }
          })
        );
      }
    } catch {
      // Ignore Cache API enumeration failure
    }

    // Flush cache bucket counts immediately so Storage breakdown & clear button don't stall on storage.estimate()
    setSnapshot((prev) => ({
      ...prev,
      breakdown,
    }));

    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      setSnapshot((prev) => ({
        ...prev,
        supported: false,
        breakdown,
      }));
      return;
    }

    try {
      const withTimeout = <T,>(promise: Promise<T>, fallback: T, ms = 1500): Promise<T> =>
        Promise.race([
          promise.catch(() => fallback),
          new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
        ]);

      const [estimate, persisted] = await Promise.all([
        withTimeout(navigator.storage.estimate(), { usage: 0, quota: 0 }),
        typeof navigator.storage.persisted === 'function'
          ? withTimeout(navigator.storage.persisted(), false)
          : Promise.resolve(false),
      ]);

      const usage = estimate.usage ?? 0;
      const quota = estimate.quota ?? 0;
      const available = Math.max(0, quota - usage);
      const ratio = quota > 0 ? Math.min(1, usage / quota) : 0;

      setSnapshot({
        supported: true,
        usageMb: formatMb(usage),
        availableMb: formatMb(available),
        usageRatio: ratio,
        persisted: Boolean(persisted),
        breakdown,
      });
    } catch {
      setSnapshot((prev) => ({
        ...prev,
        supported: false,
        breakdown,
      }));
    }
  }, []);

  useEffect(() => {
    void refreshEstimate();
    const onCacheChange = () => {
      void refreshEstimate();
    };
    window.addEventListener('cache-updated', onCacheChange);
    window.addEventListener('noor-cache-updated', onCacheChange);
    return () => {
      window.removeEventListener('cache-updated', onCacheChange);
      window.removeEventListener('noor-cache-updated', onCacheChange);
    };
  }, [refreshEstimate]);

  const handleClearCache = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      // Purges runtime/media/API caches ONLY; Workbox precache, localStorage & IndexedDB user data stay intact.
      await clearBrowserCachesOnly();
      toast.success(copy.storageClearedToast);
      await refreshEstimate();
    } finally {
      setClearing(false);
    }
  };

  const clearableCachedItems =
    snapshot.breakdown.mushaf +
    snapshot.breakdown.media +
    snapshot.breakdown.other;

  return (
    <Card
      dir={isUrdu ? 'rtl' : 'ltr'}
      data-testid="storage-quota-card"
      className="p-4 space-y-3 rounded-2xl border w-full max-w-full box-border overflow-hidden"
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-start justify-between gap-2 min-w-0 flex-wrap">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <HardDrive className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
            <Label
              className={`text-xs font-bold uppercase tracking-wider text-[var(--accent-text)] break-words ${
                isUrdu ? 'font-urdu normal-case tracking-normal text-sm' : ''
              }`}
              lang={locale}
            >
              {copy.storageTitle}
            </Label>
          </div>
          <p
            className={`text-[11px] text-[var(--text-secondary)] leading-snug break-words ${
              isUrdu ? 'font-urdu text-xs' : ''
            }`}
            lang={locale}
          >
            {copy.storageSubtitle}
          </p>
        </div>

        <span
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap"
          style={
            snapshot.persisted
              ? {
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }
              : {
                  background: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-secondary)',
                }
          }
        >
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span className={isUrdu ? 'font-urdu text-[11px]' : ''}>
            {snapshot.persisted ? copy.storagePersistent : copy.storageBrowserManaged}
          </span>
        </span>
      </div>

      {snapshot.supported ? (
        <div
          className="p-3 rounded-xl border space-y-2"
          style={{
            background: 'var(--surface-2)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)] flex-wrap">
            <span>
              <bdi dir="ltr">{snapshot.usageMb} MB</bdi> {copy.storageUsedLabel}
            </span>
            <span className="text-[var(--text-secondary)]">
              <bdi dir="ltr">{snapshot.availableMb} MB</bdi> {copy.storageAvailableLabel}
            </span>
          </div>

          <div
            className="w-full h-2 rounded-full overflow-hidden"
            style={{ background: 'var(--surface)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(snapshot.usageRatio * 100, snapshot.usageRatio > 0 ? 3 : 0)}%`,
                background: 'var(--accent)',
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-[var(--text-secondary)]">
            <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg" style={{ background: 'var(--surface)' }}>
              <span className={isUrdu ? 'font-urdu' : ''}>{copy.storageBreakdownShell}</span>
              <bdi dir="ltr" className="font-mono text-[var(--text-primary)]">{snapshot.breakdown.shell}</bdi>
            </div>
            <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg" style={{ background: 'var(--surface)' }}>
              <span className={isUrdu ? 'font-urdu' : ''}>{copy.storageBreakdownMushaf}</span>
              <bdi dir="ltr" className="font-mono text-[var(--text-primary)]">{snapshot.breakdown.mushaf}</bdi>
            </div>
            <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg" style={{ background: 'var(--surface)' }}>
              <span className={isUrdu ? 'font-urdu' : ''}>{copy.storageBreakdownMedia}</span>
              <bdi dir="ltr" className="font-mono text-[var(--text-primary)]">{snapshot.breakdown.media}</bdi>
            </div>
            <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg" style={{ background: 'var(--surface)' }}>
              <span className={isUrdu ? 'font-urdu' : ''}>{copy.storageBreakdownOther}</span>
              <bdi dir="ltr" className="font-mono text-[var(--text-primary)]">{snapshot.breakdown.other}</bdi>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[var(--text-secondary)]">{copy.storageUnsupported}</p>
      )}

      <div className="space-y-1.5">
        <button
          type="button"
          onClick={handleClearCache}
          disabled={clearing || clearableCachedItems === 0}
          className="w-full h-10 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all active:scale-[0.98] disabled:opacity-50"
          style={{
            background: 'var(--surface-2)',
            borderColor: 'var(--border)',
            color: 'var(--text-primary)',
          }}
        >
          <Trash2 className="w-4 h-4 shrink-0 text-[var(--accent-text)]" />
          <span className={isUrdu ? 'font-urdu text-sm' : ''}>{copy.storageClearBtn}</span>
        </button>
        <p
          className={`text-[11px] text-[var(--text-secondary)] leading-relaxed break-words ${
            isUrdu ? 'font-urdu text-xs' : ''
          }`}
          lang={locale}
        >
          {copy.storageClearNote}
        </p>
      </div>
    </Card>
  );
};

export default StorageQuotaCard;
