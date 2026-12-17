/**
 * Siraj — Shared Reliable Audio Loader (Timeout, Retry, Mirror Failover, Stale-Load Guard & X-Ray Telemetry)
 *
 * Used by both TilawahContext (ayah-by-ayah) and GlobalQuranPlayer (surah-level)
 * so buffering UX, 8s per-load timeouts, 1x same-URL retry, mirror failover,
 * and audio/tilawah diagnostics behave identically everywhere.
 */

import { recordBreadcrumb } from '@/lib/diagnostics-engine';
import { platformCapabilities } from '@/lib/platform-capabilities';

export const AUDIO_LOAD_TIMEOUT_MS = 4500;
export const MIRROR_FALLBACK_TIMEOUT_MS = 5000;
export const NATIVE_AUDIO_LOAD_TIMEOUT_MS = 4500;
export const MAX_TOTAL_AUDIO_LOAD_MS = 15000;
export const AUDIO_SLOW_NOTICE_MS = 3500;
export const HOST_CIRCUIT_COOLDOWN_MS = 300_000;

/**
 * Session-scoped host-health circuit breaker: maps degraded host -> cooldown expiry epoch ms.
 * Any host that times out or errors is demoted to the end of the mirror list for 5 minutes.
 */
const degradedHostUntil = new Map<string, number>();

function isTrackableHost(host: string): boolean {
  return Boolean(
    host &&
      host !== 'unknown' &&
      host !== 'offline-cache' &&
      host !== 'local' &&
      host !== 'invalid-url'
  );
}

export function markAudioHostDegraded(host: string, nowMs: number = Date.now()): void {
  if (!isTrackableHost(host)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  degradedHostUntil.set(host, nowMs + HOST_CIRCUIT_COOLDOWN_MS);
}

export function markAudioHostHealthy(host: string): void {
  if (!isTrackableHost(host)) return;
  degradedHostUntil.delete(host);
}

export function isAudioHostDegraded(host: string, nowMs: number = Date.now()): boolean {
  if (!isTrackableHost(host)) return false;
  const until = degradedHostUntil.get(host);
  if (until === undefined) return false;
  if (nowMs >= until) {
    degradedHostUntil.delete(host);
    return false;
  }
  return true;
}

export function prioritizeMirrorUrlsByHealth(urls: string[], nowMs: number = Date.now()): string[] {
  const unique = Array.from(new Set(urls.filter(Boolean)));
  if (unique.length <= 1) return unique;

  const healthy: string[] = [];
  const degraded: string[] = [];
  for (const url of unique) {
    if (url.startsWith('blob:')) {
      healthy.push(url);
      continue;
    }
    const host = getHostFromUrl(url);
    if (isAudioHostDegraded(host, nowMs)) {
      degraded.push(url);
    } else {
      healthy.push(url);
    }
  }
  return [...healthy, ...degraded];
}

export function getDegradedAudioHostsSnapshot(nowMs: number = Date.now()): Record<string, number> {
  const snapshot: Record<string, number> = {};
  for (const [host, until] of degradedHostUntil.entries()) {
    if (nowMs < until) {
      snapshot[host] = until - nowMs;
    } else {
      degradedHostUntil.delete(host);
    }
  }
  return snapshot;
}

export function resetAudioHostHealth(): void {
  degradedHostUntil.clear();
}

export interface AudioReliabilityStrings {
  errorToast: string;
  slowCaption: string;
  retryLabel: string;
}

export function getAudioReliabilityStrings(): AudioReliabilityStrings {
  let isUrdu = false;
  try {
    const lang =
      localStorage.getItem('app-language') ||
      localStorage.getItem('language') ||
      localStorage.getItem('i18nextLng') ||
      'en';
    isUrdu = lang.toLowerCase().startsWith('ur');
  } catch {
    isUrdu = false;
  }

  if (isUrdu) {
    return {
      errorToast: 'آڈیو سست یا دستیاب نہیں - کنکشن چیک کریں یا دوسرا قاری منتخب کریں',
      slowCaption: 'نیٹ ورک سست ہے - دوبارہ کوشش جاری ہے...',
      retryLabel: 'دوبارہ کوشش',
    };
  }

  return {
    errorToast: 'Audio slow or unavailable - check connection or try another reciter',
    slowCaption: 'Slow network - retrying...',
    retryLabel: 'Retry',
  };
}

export function getHostFromUrl(url: string): string {
  if (!url) return 'unknown';
  if (url.startsWith('blob:')) return 'offline-cache';
  try {
    return new URL(url).host || 'local';
  } catch {
    return 'invalid-url';
  }
}

export interface AudioFailureMeta {
  code: string;
  message: string;
  host: string;
  reciterId: string;
  platform: 'android' | 'web';
  module: 'audio/tilawah' | 'audio/quran-player';
}

export function emitAudioTilawahDiag(
  event: string,
  level: 'info' | 'warn' = 'info',
  meta?: AudioFailureMeta
): void {
  const tag = `[audio/tilawah] ${event}`;
  recordBreadcrumb('AUDIO_TILAWAH', tag);
  if (level === 'warn') {
    if (meta) {
      console.warn(tag, meta);
    } else {
      console.warn(tag);
    }
  } else if (meta) {
    console.info(tag, meta);
  } else {
    console.info(tag);
  }
}

export function isBenignAudioAbort(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybe = err as { name?: string; code?: number; message?: string };
  const msg = typeof maybe.message === 'string' ? maybe.message.toLowerCase() : '';
  return (
    maybe.name === 'AbortError' ||
    maybe.code === 20 ||
    msg.includes('interrupted by a call to pause') ||
    msg.includes('the play() request was interrupted') ||
    msg.includes('interrupted by a new load request')
  );
}

/**
 * Cleanly aborts any in-flight audio load without letting stale media buffers play.
 */
export function resetAudioElement(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    if (!audio.paused) {
      audio.pause();
    }
    if (audio.getAttribute('src')) {
      audio.removeAttribute('src');
      audio.load();
    }
  } catch {
    // Safe reset fallback
  }
}

export interface LoadAndPlayOptions {
  audio: HTMLAudioElement;
  urls: string[];
  token: number;
  isTokenCurrent: () => boolean;
  reciterId?: string;
  module?: 'audio/tilawah' | 'audio/quran-player';
  playbackSpeed?: number;
  initialTimeSec?: number;
  timeoutMs?: number;
  slowNoticeMs?: number;
  onElapsedSec?: (sec: number) => void;
  onSlowNotice?: (isSlow: boolean) => void;
}

export type LoadAndPlayResult =
  | { status: 'ok'; url: string; host: string; elapsedMs: number }
  | { status: 'stale' }
  | { status: 'offline' }
  | { status: 'failed'; code: string; lastHost: string };

interface SingleAttemptOutcome {
  kind: 'ok' | 'stale' | 'retryable_fail' | 'fatal_fail';
  code?: string;
  message?: string;
}

/**
 * Loads and starts playback across a health-prioritized list of mirror URLs:
 * - Mirror #1 enforces a fast 4.5s timeout (`4500ms`) when alternates exist, and Mirror #2/#3
 *   enforce `5000ms` with a strict `<= 15000ms` worst-case total failure cap.
 * - Immediately aborts on `error` or pre-ready `stalled` and fails over (`MIRROR_FAILOVER(host)`).
 * - Demotes timed-out / errored hosts in the 5-minute circuit breaker so subsequent loads
 *   immediately start from a healthy mirror in < 500ms.
 * - Emits X-Ray breadcrumbs + console.info for handled paths; console.warn ONLY when all mirrors fail.
 */
export async function loadAndPlayWithReliability(
  opts: LoadAndPlayOptions
): Promise<LoadAndPlayResult> {
  const {
    audio,
    urls,
    isTokenCurrent,
    reciterId,
    module: moduleName = 'audio/tilawah',
    playbackSpeed,
    initialTimeSec,
    timeoutMs,
    slowNoticeMs = AUDIO_SLOW_NOTICE_MS,
    onElapsedSec,
    onSlowNotice,
  } = opts;

  const isNative = platformCapabilities.isNativeAndroid;
  const platformLabel: 'android' | 'web' = isNative ? 'android' : 'web';
  const orderedUrls = prioritizeMirrorUrlsByHealth(urls);

  if (!isTokenCurrent()) return { status: 'stale' };
  if (!orderedUrls.length) {
    emitAudioTilawahDiag('PLAY_FAIL(NO_URLS)', 'warn', {
      code: 'NO_URLS',
      message: 'No audio URLs provided',
      host: 'none',
      reciterId: reciterId || 'unknown',
      platform: platformLabel,
      module: moduleName,
    });
    return { status: 'failed', code: 'NO_URLS', lastHost: 'none' };
  }

  const candidateMirrors = orderedUrls.slice(0, 3);
  const totalStartedAt = performance.now();
  let slowTriggered = false;
  let lastCode = 'LOAD_FAILED';
  let lastMessage = 'Audio playback failed';
  let lastHost = getHostFromUrl(candidateMirrors[0]);

  onElapsedSec?.(0);
  onSlowNotice?.(false);

  const elapsedTimer = setInterval(() => {
    if (!isTokenCurrent()) return;
    const elapsedMs = performance.now() - totalStartedAt;
    const sec = Math.max(0, Math.floor(elapsedMs / 1000));
    onElapsedSec?.(sec);
    if (!slowTriggered && elapsedMs >= slowNoticeMs) {
      slowTriggered = true;
      onSlowNotice?.(true);
    }
  }, 500);

  const attemptSingleUrl = (
    url: string,
    host: string,
    isSameUrlRetry: boolean,
    attemptTimeoutMs: number
  ): Promise<SingleAttemptOutcome> => {
    return new Promise((resolve) => {
      if (!isTokenCurrent()) {
        resolve({ kind: 'stale' });
        return;
      }

      const isBlobUrl = url.startsWith('blob:');
      if (!isBlobUrl && typeof navigator !== 'undefined' && navigator.onLine === false) {
        resolve({ kind: 'fatal_fail', code: 'OFFLINE' });
        return;
      }

      let settled = false;
      let metadataReached = false;
      let playResolved = false;
      let timerId: ReturnType<typeof setTimeout> | null = null;
      let tokenPollId: ReturnType<typeof setInterval> | null = null;

      const cleanup = () => {
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        if (tokenPollId !== null) {
          clearInterval(tokenPollId);
          tokenPollId = null;
        }
        audio.removeEventListener('loadedmetadata', onLoadedMetadata);
        audio.removeEventListener('loadeddata', onLoadedData);
        audio.removeEventListener('canplay', onCanPlay);
        audio.removeEventListener('canplaythrough', onCanPlayThrough);
        audio.removeEventListener('playing', onPlaying);
        audio.removeEventListener('timeupdate', onTimeUpdate);
        audio.removeEventListener('stalled', onAudioStalled);
        audio.removeEventListener('error', onAudioError);
      };

      const finish = (outcome: SingleAttemptOutcome) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (outcome.kind === 'stale' || outcome.kind === 'fatal_fail') {
          resetAudioElement(audio);
        } else if (outcome.kind !== 'ok') {
          try {
            if (!audio.paused) audio.pause();
          } catch {
            // Safe pause fallback
          }
        }
        resolve(outcome);
      };

      const armTimeout = () => {
        if (timerId !== null) clearTimeout(timerId);
        timerId = setTimeout(() => {
          if (settled) return;
          if (!isTokenCurrent()) {
            finish({ kind: 'stale' });
            return;
          }
          emitAudioTilawahDiag(`LOAD_TIMEOUT(${host})`, 'info');
          finish({
            kind: 'retryable_fail',
            code: 'TIMEOUT',
            message: `Timed out after ${attemptTimeoutMs}ms loading audio from ${host}`,
          });
        }, attemptTimeoutMs);
      };

      const maybeSucceed = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        if (playResolved || (!audio.paused && audio.readyState >= 2)) {
          finish({ kind: 'ok' });
        }
      };

      const onLoadedMetadata = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        metadataReached = true;
        if (typeof initialTimeSec === 'number' && initialTimeSec > 0 && isFinite(audio.duration)) {
          try {
            audio.currentTime = Math.min(initialTimeSec, Math.max(0, audio.duration - 0.5));
          } catch {
            // Ignore seek before ready
          }
        }
        // Keep the original per-mirror deadline so stalled media body after headers still fails over cleanly within 4.5s/5s
        if (playResolved && audio.readyState >= 2) {
          maybeSucceed();
        }
      };

      const onLoadedData = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        metadataReached = true;
        maybeSucceed();
      };

      const onCanPlay = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        metadataReached = true;
        maybeSucceed();
      };

      const onCanPlayThrough = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        metadataReached = true;
        maybeSucceed();
      };

      const onPlaying = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        playResolved = true;
        finish({ kind: 'ok' });
      };

      const onTimeUpdate = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        if (!audio.paused && audio.currentTime > 0) {
          playResolved = true;
          finish({ kind: 'ok' });
        }
      };

      const onAudioStalled = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        // Abort immediately if the stream stalls before reaching playable media data
        if (!playResolved && audio.readyState < 2) {
          emitAudioTilawahDiag(`LOAD_STALLED(${host})`, 'info');
          finish({
            kind: 'retryable_fail',
            code: 'STALLED',
            message: `Stream stalled before playable data from ${host}`,
          });
        }
      };

      const onAudioError = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        const mediaCode = audio.error?.code ? `MEDIA_ERR_${audio.error.code}` : 'MEDIA_ERR';
        const mediaMessage = audio.error?.message || `Media element error (${mediaCode})`;
        emitAudioTilawahDiag(`LOAD_ERROR(${host},${mediaCode})`, 'info');
        finish({ kind: 'retryable_fail', code: mediaCode, message: mediaMessage });
      };

      // Poll token validity cheaply while pending so invalidated loads abort promptly
      tokenPollId = setInterval(() => {
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
        }
      }, 150);

      audio.dataset.managedAudio = 'true';
      // Standard <audio> Tilawah streaming never forces crossOrigin="anonymous" so mirrors without ACAO (and Android WebView https://localhost) stream directly
      audio.removeAttribute('crossorigin');
      audio.preload = isNative ? 'metadata' : 'auto';

      const prevSrc = audio.getAttribute('src');
      if (!audio.paused) {
        try {
          audio.pause();
        } catch {
          // Safe pause fallback
        }
      }
      if (!isTokenCurrent()) {
        finish({ kind: 'stale' });
        return;
      }

      audio.addEventListener('loadedmetadata', onLoadedMetadata);
      audio.addEventListener('loadeddata', onLoadedData);
      audio.addEventListener('canplay', onCanPlay);
      audio.addEventListener('canplaythrough', onCanPlayThrough);
      audio.addEventListener('playing', onPlaying);
      audio.addEventListener('timeupdate', onTimeUpdate);
      audio.addEventListener('stalled', onAudioStalled);
      audio.addEventListener('error', onAudioError);

      armTimeout();

      if (typeof playbackSpeed === 'number') {
        audio.playbackRate = playbackSpeed;
      }
      audio.src = url;
      if (isSameUrlRetry || prevSrc === url) {
        audio.load();
      }

      try {
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              playResolved = true;
              if (!isTokenCurrent()) {
                finish({ kind: 'stale' });
                return;
              }
              if (metadataReached || audio.readyState >= 2) {
                maybeSucceed();
              }
            })
            .catch((err: unknown) => {
              if (settled) return;
              if (!isTokenCurrent() || isBenignAudioAbort(err)) {
                finish({ kind: 'stale' });
                return;
              }
              const e = err as { name?: string; message?: string };
              const errName = e?.name || 'PLAY_REJECTED';
              const errMessage = e?.message || `play() rejected (${errName})`;
              if (errName === 'NotAllowedError') {
                finish({ kind: 'fatal_fail', code: 'NotAllowedError', message: errMessage });
              } else {
                finish({ kind: 'retryable_fail', code: errName, message: errMessage });
              }
            });
        }
      } catch (err: unknown) {
        if (!isTokenCurrent() || isBenignAudioAbort(err)) {
          finish({ kind: 'stale' });
          return;
        }
        const e = err as { name?: string; message?: string };
        const errName = e?.name || 'PLAY_THROW';
        finish({ kind: 'retryable_fail', code: errName, message: e?.message || `play() threw (${errName})` });
      }
    });
  };

  try {
    for (let mirrorIdx = 0; mirrorIdx < candidateMirrors.length; mirrorIdx++) {
      const url = candidateMirrors[mirrorIdx];
      const host = getHostFromUrl(url);
      lastHost = host;

      const remainingTotalBudgetMs = MAX_TOTAL_AUDIO_LOAD_MS - (performance.now() - totalStartedAt);
      if (remainingTotalBudgetMs < 350) {
        break;
      }

      if (mirrorIdx > 0) {
        if (!slowTriggered) {
          slowTriggered = true;
          onSlowNotice?.(true);
        }
        emitAudioTilawahDiag(`MIRROR_FAILOVER(${host})`, 'info');
      }

      // Multi-mirror fast failover: 1 attempt per distinct mirror (4.5s -> 5s -> 5s <= 15s total).
      // Single-URL HTTP fallback retries once within the same <= 15s total ceiling.
      const maxAttempts = url.startsWith('blob:')
        ? 1
        : candidateMirrors.length > 1
          ? 1
          : 2;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (!isTokenCurrent()) return { status: 'stale' };

        const attemptRemainingMs = MAX_TOTAL_AUDIO_LOAD_MS - (performance.now() - totalStartedAt);
        if (attemptRemainingMs < 350) {
          break;
        }

        const basePerAttemptMs =
          timeoutMs ?? (mirrorIdx === 0 && attempt === 0 ? AUDIO_LOAD_TIMEOUT_MS : MIRROR_FALLBACK_TIMEOUT_MS);
        const attemptTimeoutMs = Math.min(basePerAttemptMs, Math.max(350, Math.floor(attemptRemainingMs)));

        if (attempt > 0) {
          if (!slowTriggered) {
            slowTriggered = true;
            onSlowNotice?.(true);
          }
          emitAudioTilawahDiag(`RETRY(${attempt})`, 'info');
        }

        emitAudioTilawahDiag(`LOAD_START(${host})`, 'info');
        const outcome = await attemptSingleUrl(url, host, attempt > 0, attemptTimeoutMs);

        if (outcome.kind === 'stale' || !isTokenCurrent()) {
          return { status: 'stale' };
        }

        if (outcome.kind === 'ok') {
          markAudioHostHealthy(host);
          const elapsedMs = Math.round(performance.now() - totalStartedAt);
          emitAudioTilawahDiag(`PLAY_OK(${elapsedMs}ms)`, 'info');
          return { status: 'ok', url, host, elapsedMs };
        }

        lastCode = outcome.code || 'LOAD_FAILED';
        lastMessage = outcome.message || `Audio playback failed (${lastCode})`;
        if (
          lastCode === 'OFFLINE' ||
          (!url.startsWith('blob:') && typeof navigator !== 'undefined' && navigator.onLine === false)
        ) {
          resetAudioElement(audio);
          return { status: 'offline' };
        }
        if (outcome.kind === 'fatal_fail') {
          emitAudioTilawahDiag(`PLAY_FAIL(${lastCode})`, 'warn', {
            code: lastCode,
            message: lastMessage,
            host,
            reciterId: reciterId || 'unknown',
            platform: platformLabel,
            module: moduleName,
          });
          return { status: 'failed', code: lastCode, lastHost: host };
        }

        // Demote failing/timed-out host for 5 minutes so subsequent ayahs/reciter switches skip it immediately
        if (!url.startsWith('blob:')) {
          markAudioHostDegraded(host);
        }
      }
    }

    resetAudioElement(audio);
    emitAudioTilawahDiag(`PLAY_FAIL(${lastCode})`, 'warn', {
      code: lastCode,
      message: lastMessage,
      host: lastHost,
      reciterId: reciterId || 'unknown',
      platform: platformLabel,
      module: moduleName,
    });
    return { status: 'failed', code: lastCode, lastHost };
  } finally {
    clearInterval(elapsedTimer);
  }
}
