/**
 * Siraj — Shared Reliable Audio Loader (Timeout, Retry, Mirror Failover, Stale-Load Guard & X-Ray Telemetry)
 *
 * Used by both TilawahContext (ayah-by-ayah) and GlobalQuranPlayer (surah-level)
 * so buffering UX, 8s per-load timeouts, 1x same-URL retry, mirror failover,
 * and audio/tilawah diagnostics behave identically everywhere.
 */

import { recordBreadcrumb } from '@/lib/diagnostics-engine';
import { platformCapabilities } from '@/lib/platform-capabilities';

export const AUDIO_LOAD_TIMEOUT_MS = 8000;
export const NATIVE_AUDIO_LOAD_TIMEOUT_MS = 15000;
export const AUDIO_SLOW_NOTICE_MS = 5000;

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
 * Loads and starts playback across an ordered list of mirror URLs:
 * - Each attempt enforces an 8s timeout if neither metadata nor playing is reached
 *   (and also guards post-metadata stall so spinner can never hang forever).
 * - Retries the same URL once (`RETRY(1)`), then fails over (`MIRROR_FAILOVER(host)`).
 * - Emits X-Ray breadcrumbs + console.info for handled paths, console.warn only on final failure.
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
  const effectiveTimeoutMs = timeoutMs ?? (isNative ? NATIVE_AUDIO_LOAD_TIMEOUT_MS : AUDIO_LOAD_TIMEOUT_MS);

  if (!isTokenCurrent()) return { status: 'stale' };
  if (!urls.length) {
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

  const totalStartedAt = performance.now();
  let slowTriggered = false;
  let lastCode = 'LOAD_FAILED';
  let lastMessage = 'Audio playback failed';
  let lastHost = getHostFromUrl(urls[0]);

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

  const attemptSingleUrl = (url: string, host: string, isSameUrlRetry: boolean): Promise<SingleAttemptOutcome> => {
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
            message: `Timed out after ${effectiveTimeoutMs}ms loading audio from ${host}`,
          });
        }, effectiveTimeoutMs);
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
        // Re-arm watchdog after metadata so a stalled body after header still cannot spin endlessly
        armTimeout();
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

      const onAudioError = () => {
        if (settled) return;
        if (!isTokenCurrent()) {
          finish({ kind: 'stale' });
          return;
        }
        const mediaCode = audio.error?.code ? `MEDIA_ERR_${audio.error.code}` : 'MEDIA_ERR';
        const mediaMessage = audio.error?.message || `Media element error (${mediaCode})`;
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
    for (let mirrorIdx = 0; mirrorIdx < urls.length; mirrorIdx++) {
      const url = urls[mirrorIdx];
      const host = getHostFromUrl(url);
      lastHost = host;

      if (mirrorIdx > 0) {
        if (!slowTriggered) {
          slowTriggered = true;
          onSlowNotice?.(true);
        }
        emitAudioTilawahDiag(`MIRROR_FAILOVER(${host})`, 'info');
      }

      // Native Android: fail over fast across distinct mirrors without burning a second 15s wait on the same slow host.
      // Web: retry primary once before failing over so transient browser hiccups recover smoothly.
      const maxAttempts = url.startsWith('blob:')
        ? 1
        : isNative && urls.length > 1
          ? 1
          : 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (!isTokenCurrent()) return { status: 'stale' };

        if (attempt > 0) {
          if (!slowTriggered) {
            slowTriggered = true;
            onSlowNotice?.(true);
          }
          emitAudioTilawahDiag(`RETRY(${attempt})`, 'info');
        }

        emitAudioTilawahDiag(`LOAD_START(${host})`, 'info');
        const outcome = await attemptSingleUrl(url, host, attempt > 0);

        if (outcome.kind === 'stale' || !isTokenCurrent()) {
          return { status: 'stale' };
        }

        if (outcome.kind === 'ok') {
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
