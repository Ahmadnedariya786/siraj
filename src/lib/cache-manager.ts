// Siraj — Cache Manager
// Separates temporary API/Mushaf cache from protected personal data
// 100% offline-safe with zero personal data loss guarantee

import { getStorageStats, formatFileSize } from './ebooks-storage';

/**
 * Workbox precache and app-shell asset caches required for offline SPA reloads.
 * These buckets are NEVER deleted when clearing runtime/offline caches.
 */
export function isProtectedAppShellCache(cacheName: string): boolean {
  const lower = String(cacheName || '').toLowerCase();
  return (
    lower.startsWith('workbox-precache') ||
    lower.startsWith('siraj-shell-assets')
  );
}

/**
 * Whitelist patterns for protected personal user data.
 * These keys are NEVER purged by Clear Temporary Cache.
 */
const PROTECTED_KEY_PATTERNS: RegExp[] = [
  // Themes, Clocks, Logo Editions & Preferences
  /^(?:noor[_-])?theme$/,
  /^(?:siraj|noor)[_-]selected[_-]logo[_-]edition$/,
  /^siraj[_-]logo[_-](?:launch|manual)[_-]edition(?:[_-]v\d+)?$/,
  /^siraj[_-]follow[_-]themed[_-]icons$/,
  /^(?:noor[_-])?clock[_-]style$/,
  /^(?:noor[_-])?show[_-]tajweed$/,
  /^(?:noor[_-])?mushaf[_-]surface$/,
  /^(?:noor[_-])?mushaf[_-]line[_-]format(?:[_-]v\d+)?$/,
  /^(?:noor[_-])?time[_-]format$/,
  /^timeFormat$/,
  /^(?:noor[_-])?widget[_-]style(?:[_-]v1)?$/,
  /^(?:salam[_-])?greeting[_-]enabled$/,
  /^splash[_-](?:greeting[_-])?enabled$/,
  /^animations?[_-]enabled$/,
  /^hapticEnabled$/,
  /^haptic[_-]intensity$/,
  /^(?:app[_-])?language$/,
  /^noor[_-]content[_-]lang(?:[_-]v1)?$/,
  /^i18nextLng$/,
  /^preferred[_-]currency$/,

  // Locations & Fiqh / Madhab / Prayer Offsets
  /^user[_-]location(?:[_-]data)?$/,
  /^location[_-]storage$/,
  /^saved[_-]cities$/,
  /^last[_-]known[_-]location$/,
  /^noor[_-]saved[_-]locations$/,
  /^user[_-]city$/,
  /^user[_-]country$/,
  /^madhab$/,
  /^(?:prayer[_-])?calculation[_-]method(?:[_-]name)?$/,
  /^prayer[_-]method$/,
  /^hijri[_-]date[_-]offset$/,
  /^siraj[_-]hijri[_-]basis(?:[_-]chosen)?$/,
  /^siraj[_-]hijri[_-]nudge[_-]dismissed$/,
  /^prayer[_-]reminder[_-]minutes$/,
  /^prayer[_-]alarm[_-]enabled$/,
  /^adhan[_-](?:preferences|config)$/,
  /^azan[_-]files[_-]metadata$/,
  /^selected[_-]adhan(?:[_-]id)?$/,
  /^custom[_-]adhans$/,
  /^(?:fajr|dhuhr|asr|maghrib|isha)[_-]offset$/,
  /^prayer[_-](?:time[_-])?offsets$/,

  // Worship Logs, Fasting, Salah Tracker & Qaza
  /^salah[_-]tracker$/,
  /^salah[_-]streak$/,
  /^qaza[_-](?:prayers|history|daily[_-]goal)$/,
  /^processed[_-]salah[_-]qaza$/,
  /^haidh[_-]tracker[_-]v2$/,
  /^menstrual[_-](?:mode[_-]data|symptoms|mood[_-]entries)$/,
  /^noor[_-](?:worship[_-]log|daily[_-]worship|fasting)[_-]/,
  /^worship[_-]log$/,
  /^salah[_-](?:focus[_-]settings|current[_-]session|session[_-]history|audio[_-]backup)$/,

  // Khatmah Planner, Reading Progress & 5-Colour Bookmarks
  /^noor[_-]khatmah[_-]plan[_-]v1$/,
  /^noor[_-]quran[_-]read[_-]pages$/,
  /^quran[_-]recitation[_-]progress$/,
  /^quran[_-]reading[_-]streak$/,
  /^quran[_-]achievements$/,
  /^quran[_-]last[_-]read$/,
  /^quran[_-]reader[_-]last[_-](?:page|surah)$/,
  /^quran[_-]bookmarks$/,
  /^quran[_-]notes$/,
  /^quran[_-]auto[_-]bookmarks[_-]v1$/,
  /^quran[_-]font(?:[_-]size|[_-]manager[_-]settings)?$/,

  // Tafsir User Bookmarks & Notes
  /^tafsir[_-](?:bookmarks|notes|selected[_-]edition|settings)$/,

  // Tasbeeh
  /^tasbeeh[_-](?:total|history|target|count)$/,

  // Habits, Remedies, Quiz, Favorites
  /^habit[_-](?:tracker[_-]data|entries)$/,
  /^(?:islamic|custom|hidden)[_-]habits$/,
  /^(?:remedy|quiz)[_-](?:stats|favorites|achievements|history|power|level|xp|inventory)$/,
  /^(?:favorites|islamic[_-]names[_-]favorites|duas[_-]favorites)$/,
  /^mood[_-]history$/,
  /^zakat[_-]calc[_-]history$/,
  /^noor_zakat_history_v1$/,
  /^noor_quran_notes_v1$/,
  /^noor_quran_folders_v1$/,
  /^noor_offline_tafsirs/,
  /^noor_offline_trans_/,

  // Auto Backup Snapshots
  /^noor[_-]auto[_-]backup[_-]/,
  /^backup[_-]internal/,

  // Security, Permissions & Diagnostics
  /^user[_-]onboarded$/,
  /^permissions[_-]granted$/,
  /^onboarding_step_a_done$/,
  /^onboarding_step_b_done$/,
  /^onboarding_perms_v2_done$/,
  /^noor[_-]permission[_-]onboarded[_-]v1$/,
  /^noor[_-]owner[_-]/,
  /^noor[_-]upgradation[_-]lock[_-]v1$/,
  /^noor[_-]diagnostics[_-]log[_-]v1$/,
  /^noor[_-]flight[_-]breadcrumbs[_-]v1$/,
  /^noor[_-]quran[_-]guide[_-]dismissed[_-]v1$/,
  /^pwa[_-]install[_-]dismissed$/,

  // Notifications
  /^notification[_-](?:preferences|history|last[_-]asked|permission[_-]timestamp|permission[_-]denied)$/,
  /^(?:smart[_-]salah|prayer[_-]dnd|prayer[_-]advance|prayer[_-]alarm|prayer[_-]fullscreen|prayer[_-]countdown)(?:[_-].+)?$/,
  /^noor[_-]prayer[_-]hadith[_-]lang$/,

  // Qaza Records & Date Log
  /^noor[_-]qaza[_-]date[_-]records[_-]v1$/,
  /^noor[_-]qaza[_-]autosync(?:ed[_-]slots|ed[_-]slot|[_-]start[_-]date)[_-]v1$/,
  /^noor[_-]qaza[_-]autosync/,
  /^qaza[_-](?:prayers|history|daily[_-]goal)$/,

  // Sajdah-e-Tilawat Tracker & Reminder Preference
  /^siraj[_-]sajdah[_-]tracker[_-]v1$/,
  /^siraj[_-]sajdah[_-]reminder[_-]enabled[_-]v1$/,
];

export function isProtectedPersonalKey(key: string): boolean {
  return PROTECTED_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

/**
 * Checks whether a key is strictly an explicit temporary cache key.
 * Any key not matching an explicit temporary-cache pattern returns false and remains 100% untouched!
 */
export function isTemporaryCacheKey(key: string): boolean {
  if (isProtectedPersonalKey(key)) return false;

  // Explicit temporary cache patterns ONLY
  return (
    key.startsWith('noor_ctr_v1_') ||
    key.startsWith('noor_word_timings_') ||
    key.includes('word_timing') ||
    key.startsWith('noor_mushaf_page_') ||
    key.startsWith('mushaf_page_') ||
    key === 'noor_mushaf_image_cache' ||
    key === 'noor_ayah_page_map_v1' ||
    key.startsWith('noor_ayah_') ||
    key.includes('tafsir_cache') ||
    key.startsWith('noor_tafsir_') ||
    key.startsWith('tafsir_text_') ||
    key.startsWith('tafsir_data_') ||
    key.startsWith('tafsir_edition_cache_') ||
    key.includes('translation_cache') ||
    key.startsWith('noor_translation_') ||
    key.startsWith('ayah_trans_') ||
    key.startsWith('quran_trans_') ||
    key.startsWith('quran_text_') ||
    key === 'quran-surahs-cache' ||
    key === 'mp3quran-reciters-v1' ||
    key === 'cached-prayer-times' ||
    key === 'cached_prayer_times' ||
    key === 'prayer-times-today' ||
    key.startsWith('aladhan_') ||
    key.includes('online_prayer') ||
    key.includes('prayer_calendar_cache') ||
    key.includes('calendar_cache') ||
    key.startsWith('nominatim_') ||
    key.startsWith('geocode_') ||
    key.includes('search_cache') ||
    key === 'daily-ayah-cache' ||
    key === 'daily-hadith-cache' ||
    key.startsWith('daily_ayah_') ||
    key.startsWith('daily_hadith_') ||
    key === 'app-version-cache' ||
    key === 'noor_update_check_cache_v1' ||
    key.startsWith('noor_update_check_cache_') ||
    key.includes('release_cache') ||
    key.startsWith('temp_') ||
    key.includes('_cache_')
  );
}

/**
 * Returns all keys currently in localStorage that strictly match temporary cache criteria.
 */
export function getTemporaryCacheKeys(): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && isTemporaryCacheKey(key)) {
        keys.push(key);
      }
    }
  } catch {
    // LocalStorage iteration fallback
  }
  return keys;
}

export interface StorageBreakdown {
  temporaryBytes: number;
  temporaryFormatted: string;
  tempFormatted: string;
  tempCacheFormatted: string;
  protectedBytes: number;
  protectedFormatted: string;
  ebooksBytes: number;
  ebooksFormatted: string;
  cacheStorageBytes: number;
  totalStorageBytes: number;
  totalFormatted: string;
}

/**
 * Computes storage breakdown separating temporary cache from protected personal data.
 */
export async function getStorageBreakdown(): Promise<StorageBreakdown> {
  let tempLocalStorageBytes = 0;
  let protectedBytes = 0;

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      const byteSize = (key.length + val.length) * 2;

      if (isTemporaryCacheKey(key)) {
        tempLocalStorageBytes += byteSize;
      } else {
        protectedBytes += byteSize;
      }
    }
  } catch {
    // LocalStorage read fallback
  }

  // Session storage bytes (all temporary)
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (!key) continue;
      const val = sessionStorage.getItem(key) || '';
      tempLocalStorageBytes += (key.length + val.length) * 2;
    }
  } catch {
    // SessionStorage read fallback
  }

  // E-books cache bytes
  let ebooksBytes = 0;
  try {
    const stats = await getStorageStats();
    ebooksBytes = stats.totalSize || 0;
  } catch {
    // Ebooks stats fallback
  }

  // Window.caches (CacheStorage) estimation
  let cacheStorageBytes = 0;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cacheNames = await caches.keys();
      if (cacheNames.length > 0) {
        if ('storage' in navigator && 'estimate' in navigator.storage) {
          const est = await navigator.storage.estimate();
          const details = est.usageDetails as Record<string, number> | undefined;
          if (typeof details?.caches === 'number' && details.caches > 0) {
            cacheStorageBytes = details.caches;
          }
        }
        if (cacheStorageBytes === 0) {
          for (const cacheName of cacheNames) {
            if (isProtectedAppShellCache(cacheName)) continue;
            try {
              const cache = await caches.open(cacheName);
              const reqs = await cache.keys();
              for (const req of reqs) {
                const res = await cache.match(req);
                if (!res) continue;
                const lenHeader = res.headers.get('content-length');
                if (lenHeader && Number.isFinite(Number(lenHeader))) {
                  cacheStorageBytes += Number(lenHeader);
                } else if (res.type !== 'opaque') {
                  const buf = await res.clone().arrayBuffer();
                  cacheStorageBytes += buf.byteLength;
                }
              }
            } catch {
              // Ignore individual cache read error
            }
          }
        }
      }
    } catch {
      // Estimate fallback
    }
  }

  const temporaryBytes = tempLocalStorageBytes + ebooksBytes + cacheStorageBytes;
  const totalStorageBytes = temporaryBytes + protectedBytes;
  const formattedTemp = formatFileSize(temporaryBytes);

  return {
    temporaryBytes,
    temporaryFormatted: formattedTemp,
    tempFormatted: formattedTemp,
    tempCacheFormatted: formattedTemp,
    protectedBytes,
    protectedFormatted: formatFileSize(protectedBytes),
    ebooksBytes,
    ebooksFormatted: formatFileSize(ebooksBytes),
    cacheStorageBytes,
    totalStorageBytes,
    totalFormatted: formatFileSize(totalStorageBytes),
  };
}

/**
 * Purges all temporary API/Mushaf caches from localStorage, sessionStorage,
 * and window.caches. NEVER touches protected personal data or offline e-books.
 */
export async function clearTemporaryCache(): Promise<{
  sizeBefore: number;
  sizeAfter: number;
  freedBytes: number;
  freedFormatted: string;
  formattedFreed: string;
  breakdown: StorageBreakdown;
}> {
  const beforeBreakdown = await getStorageBreakdown();

  // 1. Purge temporary keys from localStorage
  try {
    const keysToRemove = getTemporaryCacheKeys();

    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // LocalStorage write fallback
  }

  // 2. Clear sessionStorage
  try {
    sessionStorage.clear();
  } catch {
    // SessionStorage clear fallback
  }

  // 3. Clear runtime CacheStorage buckets while strictly preserving Workbox precache & app-shell caches
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => !isProtectedAppShellCache(name))
          .map(async (name) => {
            try {
              await caches.delete(name);
            } catch {
              // Safe single cache delete catch
            }
          })
      );
    } catch {
      // Caches keys read fallback
    }
  }

  // Compute freed bytes strictly from sizeBefore - sizeAfter using the exact same breakdown source
  const newBreakdown = await getStorageBreakdown();
  const sizeBefore = beforeBreakdown.temporaryBytes;
  const sizeAfter = newBreakdown.temporaryBytes;
  const freedBytes = Math.max(0, sizeBefore - sizeAfter);
  const freedFormatted = freedBytes > 0 ? formatFileSize(freedBytes) : '0 B';

  // 5. Notify the rest of the app (e.g. Profile.tsx, Settings.tsx)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('noor-cache-updated', {
        detail: { freedBytes, sizeBefore, sizeAfter, breakdown: newBreakdown },
      })
    );
  }

  return {
    sizeBefore,
    sizeAfter,
    freedBytes,
    freedFormatted,
    formattedFreed: freedFormatted,
    breakdown: newBreakdown,
  };
}

/**
 * Scans localStorage and frees up space if quota is tight or exceeded.
 * Purges heavy temporary keys (> 40KB or matching temporary cache patterns).
 * Never touches protected personal keys (themes, prayer offsets, worship logs, bookmarks, etc.).
 */
export function freeUpLocalStorageQuota(): number {
  if (typeof localStorage === 'undefined') return 0;
  let freedBytes = 0;

  try {
    const keysToRemove: string[] = [];
    const heavyKeys: { key: string; size: number }[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      if (isProtectedPersonalKey(key)) continue;

      const val = localStorage.getItem(key) || '';
      const size = (key.length + val.length) * 2;

      // Automatically purge explicit temporary cache keys
      if (isTemporaryCacheKey(key)) {
        keysToRemove.push(key);
        freedBytes += size;
      } else if (size > 40 * 1024) {
        // Unprotected large payloads
        heavyKeys.push({ key, size });
      }
    }

    for (const key of keysToRemove) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Safe remove fallback
      }
    }

    // If still need space, remove heavy unprotected keys
    heavyKeys.sort((a, b) => b.size - a.size);
    for (const item of heavyKeys) {
      try {
        localStorage.removeItem(item.key);
        freedBytes += item.size;
      } catch {
        // Safe remove fallback
      }
    }
  } catch (err) {
    console.warn('[CacheManager] Error during freeUpLocalStorageQuota:', err);
  }

  return freedBytes;
}

/**
 * Safe wrapper for localStorage.setItem with QuotaExceededError recovery and retry.
 */
export function safeSetLocalStorageItem(key: string, value: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error: any) {
    const isQuotaError =
      error?.name === 'QuotaExceededError' ||
      error?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error?.code === 22 ||
      error?.code === 1014;

    if (isQuotaError) {
      console.warn(`[CacheManager] Quota exceeded on key "${key}", freeing temporary caches and retrying...`);
      freeUpLocalStorageQuota();
      try {
        localStorage.setItem(key, value);
        return true;
      } catch (retryError) {
        console.error(`[CacheManager] Quota still exceeded after freeing cache for "${key}":`, retryError);
        return false;
      }
    }
    console.error(`[CacheManager] Failed to set localStorage key "${key}":`, error);
    return false;
  }
}

