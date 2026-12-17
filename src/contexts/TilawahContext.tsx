/**
 * Siraj — Global Persistent Tilawah Audio Engine & Context
 *
 * Provides a single persistent ayah-by-ayah recitation controller at the root App level
 * with gapless preloading, MediaSession lockscreen integration, sleep timer,
 * and Hifz memorization loop engine.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import {
  TilawahReciter,
  TILAWAH_RECITERS,
  DEFAULT_TILAWAH_RECITER,
  getReciterById,
  getPrimaryAyahAudioUrl,
  getTilawahMirrorUrls,
} from '@/lib/tilawah-data';
import { quranService, SurahInfo } from '@/lib/quran-service';
import { useToast } from '@/hooks/use-toast';
import {
  cacheAyahAudio,
  cacheSurahAudio,
  getAyahAudioUrl,
  getOfflineAudioToastText,
  logHandledOfflineAudio,
  logStructuredMediaError,
  resolveAudioPlaybackUrl,
} from '@/lib/offline-audio';
import { platformCapabilities } from '@/lib/platform-capabilities';
import {
  emitAudioTilawahDiag,
  getAudioReliabilityStrings,
  getHostFromUrl,
  isBenignAudioAbort,
  loadAndPlayWithReliability,
  prioritizeMirrorUrlsByHealth,
  resetAudioElement,
} from '@/lib/audio-loader';
import { getMadhab } from '@/lib/storage';
import {
  getSajdahForAyah,
  hasTilawahPromptedToday,
  markTilawahPromptedToday,
  type SajdahAyahEntry,
} from '@/lib/sajdah-tracker';

export type PlaybackSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 1.75 | 2;
export type SleepTimerOption = null | 15 | 30 | 45 | 60 | 'end-of-surah';
export type HifzHideMode = 'none' | 'arabic' | 'translation';
export type AyahDelayOption = 0 | 1 | 2 | 3 | 5 | 'match';

export interface IntervalRangeConfig {
  isActive: boolean;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
  repeatInterval: number | 'infinite'; // Once (1), 2x, 3x, 5x, 'infinite'
  currentInterval: number;
  repeatEachAyah: number; // 1, 2, 3, 5, 10
  currentAyahRepeat: number;
}

export interface HifzConfig {
  isActive: boolean;
  repeatCount: number; // repeats per ayah (1, 2, 3, 5, 10)
  currentRepeat: number;
  rangeStart: number;
  rangeEnd: number;
  rangeLoops: number | 'infinite';
  currentRangeLoop: number;
  pauseFactor: number; // 0, 0.5, 1
  hideMode: HifzHideMode;
}

export interface TilawahContextValue {
  // Playback state
  isPlaying: boolean;
  isLoading: boolean;
  loadingElapsedSec: number;
  isSlowNetwork: boolean;
  audioError: string | null;
  currentSurah: number;
  currentAyah: number;
  surahInfo: SurahInfo | null;
  totalAyahs: number;
  reciter: TilawahReciter;
  playbackSpeed: PlaybackSpeed;
  currentTime: number;
  duration: number;
  progressPercent: number;
  playbackTimeMs: number;

  // Active Ayah synchronized text
  activeAyahArabic: string;
  activeAyahTranslation: string;

  // Sleep Timer
  sleepTimerOption: SleepTimerOption;
  sleepRemainingSeconds: number | null;

  // Ayah Delay & Interval Looping
  ayahDelay: AyahDelayOption;
  intervalRange: IntervalRangeConfig;

  // Hifz Engine
  hifzConfig: HifzConfig;

  // UI state
  isBarVisible: boolean;
  isPlayerOpen: boolean;
  autoContinueNextSurah: boolean;

  // Sajdah-e-Tilawat ayah-end detection (nag-guarded once per day per ayah)
  sajdahAudioPrompt: SajdahAyahEntry | null;
  dismissSajdahPrompt: () => void;

  // Actions
  setAutoContinueNextSurah: (val: boolean) => void;
  playAyah: (surah: number, ayah: number, reciterParam?: string | TilawahReciter) => Promise<void>;
  retryPlayback: () => void;
  togglePlay: () => void;
  pause: () => void;
  resume: () => void;
  nextAyah: () => void;
  prevAyah: () => void;
  seekAyah: (ayah: number) => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  setReciter: (reciterId: string) => void;
  setSleepTimer: (option: SleepTimerOption) => void;
  setAyahDelay: (delay: AyahDelayOption) => void;
  startIntervalRange: (config: Partial<IntervalRangeConfig>) => void;
  stopIntervalRange: () => void;
  downloadSurahAudio: (surahNumber?: number) => void;
  downloadCurrentAyahAudio: (surahNumber?: number, ayahNumber?: number) => void;
  startHifzLoop: (config: Partial<HifzConfig>) => void;
  stopHifzLoop: () => void;
  setHifzHideMode: (mode: HifzHideMode) => void;
  openPlayer: () => void;
  closePlayer: () => void;
  dismissBar: () => void;
}

const STORAGE_STATE_KEY = 'noor_tilawah_state';

const TilawahContext = createContext<TilawahContextValue | null>(null);

export const TilawahProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { toast } = useToast();

  // Load initial saved state or defaults
  const initialSaved = useMemo(() => {
    try {
      const raw = localStorage.getItem(STORAGE_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            surah: typeof parsed.surah === 'number' && parsed.surah >= 1 && parsed.surah <= 114 ? parsed.surah : 1,
            ayah: typeof parsed.ayah === 'number' && parsed.ayah >= 1 ? parsed.ayah : 1,
            reciterId: parsed.reciterId || parsed.reciter?.id || DEFAULT_TILAWAH_RECITER.id,
            speed: typeof parsed.speed === 'number' ? (parsed.speed as PlaybackSpeed) : (1 as PlaybackSpeed),
          };
        }
      }
    } catch {
      // Fallback
    }
    return {
      surah: 1,
      ayah: 1,
      reciterId: DEFAULT_TILAWAH_RECITER.id,
      speed: 1 as PlaybackSpeed,
    };
  }, []);

  const [currentSurah, setCurrentSurah] = useState<number>(initialSaved.surah || 1);
  const [currentAyah, setCurrentAyah] = useState<number>(initialSaved.ayah || 1);
  const [reciter, setReciterState] = useState<TilawahReciter>(() => {
    const resolved = getReciterById(initialSaved.reciterId);
    // Persist valid fallback ID immediately if a stale/removed reciter ID was stored
    if (initialSaved.reciterId && resolved.id !== initialSaved.reciterId) {
      try {
        const raw = localStorage.getItem(STORAGE_STATE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        localStorage.setItem(
          STORAGE_STATE_KEY,
          JSON.stringify({
            ...(parsed && typeof parsed === 'object' ? parsed : {}),
            surah: initialSaved.surah || 1,
            ayah: initialSaved.ayah || 1,
            reciterId: resolved.id,
            speed: initialSaved.speed || 1,
          })
        );
      } catch {
        // Storage safe fallback
      }
    }
    return resolved;
  });
  const [playbackSpeed, setPlaybackSpeedState] = useState<PlaybackSpeed>(
    initialSaved.speed || 1
  );

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingElapsedSec, setLoadingElapsedSec] = useState<number>(0);
  const [isSlowNetwork, setIsSlowNetwork] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [playbackTimeMs, setPlaybackTimeMs] = useState<number>(0);

  // Synchronized text state
  const [activeAyahArabic, setActiveAyahArabic] = useState<string>('');
  const [activeAyahTranslation, setActiveAyahTranslation] = useState<string>('');

  // Mini-player bar visibility
  const [isBarVisible, setIsBarVisible] = useState<boolean>(false);
  const [isPlayerOpen, setIsPlayerOpen] = useState<boolean>(false);
  const [sajdahAudioPrompt, setSajdahAudioPrompt] = useState<SajdahAyahEntry | null>(null);
  const dismissSajdahPrompt = useCallback(() => {
    setSajdahAudioPrompt(null);
  }, []);
  const [autoContinueNextSurah, setAutoContinueNextSurahState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('siraj_auto_continue_next_surah');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const setAutoContinueNextSurah = useCallback((val: boolean) => {
    setAutoContinueNextSurahState(val);
    try {
      localStorage.setItem('siraj_auto_continue_next_surah', String(val));
    } catch {
      // Storage safe
    }
  }, []);

  // Sleep Timer state
  const [sleepTimerOption, setSleepTimerOption] = useState<SleepTimerOption>(null);
  const [sleepRemainingSeconds, setSleepRemainingSeconds] = useState<number | null>(null);

  // Ayah Delay & Interval Range state
  const [ayahDelay, setAyahDelayState] = useState<AyahDelayOption>(() => {
    try {
      const saved = localStorage.getItem('noor_ayah_delay_v1');
      if (saved !== null) {
        if (saved === 'match') return 'match';
        const num = parseInt(saved, 10);
        if ([0, 1, 2, 3, 5].includes(num)) return num as AyahDelayOption;
      }
    } catch {
      // Safe catch
    }
    return 0;
  });

  const [intervalRange, setIntervalRange] = useState<IntervalRangeConfig>({
    isActive: false,
    startSurah: 1,
    startAyah: 1,
    endSurah: 1,
    endAyah: 7,
    repeatInterval: 1,
    currentInterval: 1,
    repeatEachAyah: 1,
    currentAyahRepeat: 1,
  });

  const setAyahDelay = useCallback((delay: AyahDelayOption) => {
    setAyahDelayState(delay);
    try {
      localStorage.setItem('noor_ayah_delay_v1', String(delay));
    } catch {
      // Safe catch
    }
  }, []);

  // Hifz Engine state
  const [hifzConfig, setHifzConfig] = useState<HifzConfig>({
    isActive: false,
    repeatCount: 1,
    currentRepeat: 1,
    rangeStart: 1,
    rangeEnd: 7,
    rangeLoops: 1,
    currentRangeLoop: 1,
    pauseFactor: 0,
    hideMode: 'none',
  });

  // Audio elements & refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTransitioningRef = useRef<boolean>(false);
  const activeRequestIdRef = useRef<number>(0);
  const isManagedLoadActiveRef = useRef<boolean>(false);
  const loadedTrackKeyRef = useRef<string | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const reciterIdRef = useRef<string>(reciter.id);
  const currentPosRef = useRef<{ surah: number; ayah: number }>({ surah: currentSurah, ayah: currentAyah });
  const toastRef = useRef(toast);

  useEffect(() => {
    reciterIdRef.current = reciter.id;
  }, [reciter.id]);

  useEffect(() => {
    currentPosRef.current = { surah: currentSurah, ayah: currentAyah };
  }, [currentSurah, currentAyah]);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  // Surah info
  const surahInfo = useMemo(() => {
    return quranService.getSurahInfo(currentSurah);
  }, [currentSurah]);

  const totalAyahs = surahInfo ? surahInfo.numberOfAyahs : 7;
  const progressPercent = totalAyahs > 0 ? (currentAyah / totalAyahs) * 100 : 0;

  // Persist state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_STATE_KEY,
        JSON.stringify({
          surah: currentSurah,
          ayah: currentAyah,
          reciterId: reciter.id,
          speed: playbackSpeed,
        })
      );
    } catch {
      // Storage fallback
    }
  }, [currentSurah, currentAyah, reciter, playbackSpeed]);

  // Fetch Ayah Text & Translation for live preview
  useEffect(() => {
    let cancelled = false;
    const fetchAyahContent = async () => {
      // Check cache first
      const cacheKey = `noor_ayah_preview_${currentSurah}_${currentAyah}`;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (!cancelled) {
            setActiveAyahArabic(parsed.arabic);
            setActiveAyahTranslation(parsed.translation);
          }
          return;
        }
      } catch {
        // Safe cache check
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!cancelled) {
          setActiveAyahArabic((prev) => prev || `${surahInfo?.name || 'القرآن'} — آية ${currentAyah}`);
          setActiveAyahTranslation(
            `${surahInfo?.englishName || 'Surah'} Verse ${currentAyah}`
          );
        }
        return;
      }

      try {
        const res = await fetch(
          `https://api.alquran.cloud/v1/ayah/${currentSurah}:${currentAyah}/editions/quran-uthmani,en.sahih`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (res.ok) {
          const json = await res.json();
          if (json.data && json.data.length >= 2) {
            const arText = json.data[0].text;
            const enText = json.data[1].text;
            if (!cancelled) {
              setActiveAyahArabic(arText);
              setActiveAyahTranslation(enText);
            }
            try {
              localStorage.setItem(
                cacheKey,
                JSON.stringify({ arabic: arText, translation: enText })
              );
            } catch {
              // Ignore cache write
            }
          }
        }
      } catch {
        // Fallback for offline or network delay
        if (!cancelled) {
          setActiveAyahArabic((prev) => prev || `${surahInfo?.name || 'القرآن'} — آية ${currentAyah}`);
          setActiveAyahTranslation(
            `${surahInfo?.englishName || 'Surah'} Verse ${currentAyah}`
          );
        }
      }
    };

    fetchAyahContent();
    return () => {
      cancelled = true;
    };
  }, [currentSurah, currentAyah, surahInfo]);

  // Preload Next Ayah
  const preloadNextAyah = useCallback(
    (surah: number, ayah: number, reciterId: string) => {
      let nextSurah = surah;
      let nextAyah = ayah + 1;
      const sInfo = quranService.getSurahInfo(surah);
      if (sInfo && nextAyah > sInfo.numberOfAyahs) {
        if (surah < 114) {
          nextSurah = surah + 1;
          nextAyah = 1;
        } else {
          return; // End of Quran
        }
      }

      const nextCandidates = prioritizeMirrorUrlsByHealth(
        getTilawahMirrorUrls(reciterId, nextSurah, nextAyah)
      );
      const nextUrl = nextCandidates[0] || getPrimaryAyahAudioUrl(reciterId, nextSurah, nextAyah);
      try {
        if (platformCapabilities.isNativeAndroid) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (!preloadAudioRef.current) {
          preloadAudioRef.current = new Audio();
          preloadAudioRef.current.dataset.managedAudio = 'true';
        }
        preloadAudioRef.current.removeAttribute('crossorigin');
        preloadAudioRef.current.src = nextUrl;
        preloadAudioRef.current.preload = 'auto';
      } catch {
        // Preload failure handled silently
      }
    },
    []
  );

  // Setup / Initialize Persistent HTMLAudioElement
  useEffect(() => {
    const audio = new Audio();
    audio.preload = platformCapabilities.isNativeAndroid ? 'metadata' : 'auto';
    audio.removeAttribute('crossorigin');
    audio.dataset.managedAudio = 'true';
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const onDurationChange = () => {
      setDuration(audio.duration || 0);
    };

    const onPlay = () => {
      if (isManagedLoadActiveRef.current) return;
      setIsPlaying(true);
      setIsLoading(false);
      setIsSlowNetwork(false);
      setLoadingElapsedSec(0);
      setAudioError(null);
      setIsBarVisible(true);
    };

    const onPlaying = () => {
      setIsPlaying(true);
      setIsLoading(false);
      setIsSlowNetwork(false);
      setLoadingElapsedSec(0);
      setAudioError(null);
      setIsBarVisible(true);
    };

    const onPause = () => {
      if (isManagedLoadActiveRef.current) return;
      setIsPlaying(false);
    };

    const onWaiting = () => {
      if (!isManagedLoadActiveRef.current) {
        setIsLoading(true);
      }
    };

    const onCanPlay = () => {
      if (!isManagedLoadActiveRef.current) {
        setIsLoading(false);
      }
    };

    const onError = () => {
      if (isManagedLoadActiveRef.current) return;
      if (!audio.getAttribute('src')) return;
      const src = audio.currentSrc || audio.src || '';
      loadedTrackKeyRef.current = null;
      if (!src.startsWith('blob:') && typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsPlaying(false);
        setIsLoading(false);
        setIsSlowNetwork(false);
        setLoadingElapsedSec(0);
        logHandledOfflineAudio(currentPosRef.current.surah, reciterIdRef.current, {
          ayahNumber: currentPosRef.current.ayah,
          host: getHostFromUrl(src),
          module: 'audio/tilawah',
        });
        toastRef.current({ title: getOfflineAudioToastText() });
        return;
      }
      logStructuredMediaError(audio, reciterIdRef.current, 'audio/tilawah');
      const strings = getAudioReliabilityStrings();
      setIsPlaying(false);
      setIsLoading(false);
      setIsSlowNetwork(false);
      setLoadingElapsedSec(0);
      setAudioError(strings.errorToast);
      toastRef.current({ title: strings.errorToast, variant: 'destructive' });
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('error', onError);
      resetAudioElement(audio);
      if (activeBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        } catch {
          // Ignore revoke failure
        }
        activeBlobUrlRef.current = null;
      }
    };
  }, []);

  // Throttled (~33ms / 30fps) audio playback time polling for word-by-word highlight
  useEffect(() => {
    if (!isPlaying) {
      setPlaybackTimeMs(0);
      return;
    }
    let animId: number | null = null;
    let lastMs = -1;
    let isCancelled = false;

    const tick = () => {
      if (isCancelled) return;
      const audio = audioRef.current;
      if (audio && !audio.paused) {
        const ms = Math.round(audio.currentTime * 1000);
        // Throttle updates to >= 35ms (~28fps) to eliminate React render thrashing while keeping smooth highlight
        if (lastMs === -1 || Math.abs(ms - lastMs) >= 35) {
          lastMs = ms;
          setPlaybackTimeMs(ms);
        }
        animId = requestAnimationFrame(tick);
      }
    };

    if (isPlaying) {
      animId = requestAnimationFrame(tick);
    }
    return () => {
      isCancelled = true;
      if (animId !== null) {
        cancelAnimationFrame(animId);
      }
    };
  }, [isPlaying]);

  // Update MediaSession lock-screen & notification metadata
  useEffect(() => {
    if (!platformCapabilities.supportsMediaSession || !surahInfo) return;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${surahInfo.englishName} • Ayah ${currentSurah}:${currentAyah}`,
        artist: reciter.name,
        album: 'Siraj Tilawah',
        artwork: [
          { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      });

      if ('playbackState' in navigator.mediaSession) {
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      }

      navigator.mediaSession.setActionHandler('play', () => {
        audioRef.current?.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        handlePrevAyah();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        handleNextAyah();
      });
    } catch {
      // MediaSession safe catch
    }

    return () => {
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('previoustrack', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
      } catch {
        // MediaSession cleanup safe catch
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSurah, currentAyah, surahInfo, reciter, isPlaying]);

  // Execute playback of a given ayah with 8s timeout, 1x retry, mirror failover, and stale-load guard
  const playAyahInternal = useCallback(
    async (surah: number, ayah: number, reciterParam?: string | TilawahReciter) => {
      let reciterObj = reciter;
      if (typeof reciterParam === 'string') {
        reciterObj = getReciterById(reciterParam);
      } else if (reciterParam) {
        reciterObj = getReciterById(reciterParam.id);
      }
      const audio = audioRef.current;
      if (!audio) return;

      if (pauseTimerRef.current) {
        clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }

      const currentReqId = ++activeRequestIdRef.current;
      // Pause prior audio cleanly before switching; avoid synchronous load()/src clear race on Android WebView
      isManagedLoadActiveRef.current = true;
      try {
        if (!audio.paused) audio.pause();
      } catch {
        // Safe pause fallback
      }

      setAudioError(null);
      setLoadingElapsedSec(0);
      setIsSlowNetwork(false);
      setIsLoading(true);
      setIsPlaying(false);
      setCurrentSurah(surah);
      setCurrentAyah(ayah);
      setIsBarVisible(true);

      const mirrorUrls = prioritizeMirrorUrlsByHealth(
        getTilawahMirrorUrls(reciterObj.id, surah, ayah)
      );
      const primaryUrl = mirrorUrls[0] || getPrimaryAyahAudioUrl(reciterObj.id, surah, ayah);
      const targetTrackKey = `${reciterObj.id}:${surah}:${ayah}`;
      const cacheCandidates = Array.from(
        new Set([
          primaryUrl,
          ...mirrorUrls,
          ...(reciterObj.everyAyahDir ? [getAyahAudioUrl(reciterObj.everyAyahDir, surah, ayah)] : []),
        ].filter(Boolean))
      );

      let resolvedUrl = primaryUrl;
      try {
        resolvedUrl = await Promise.race<string>([
          resolveAudioPlaybackUrl(cacheCandidates, 400),
          new Promise<string>((resolve) => setTimeout(() => resolve(primaryUrl), 400)),
        ]);
      } catch {
        resolvedUrl = primaryUrl;
      }

      if (currentReqId !== activeRequestIdRef.current) {
        if (resolvedUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(resolvedUrl);
          } catch {
            // Ignore revoke failure
          }
        }
        return;
      }

      const isCachedBlob = resolvedUrl.startsWith('blob:');
      if (isCachedBlob) {
        if (activeBlobUrlRef.current && activeBlobUrlRef.current !== resolvedUrl) {
          try {
            URL.revokeObjectURL(activeBlobUrlRef.current);
          } catch {
            // Ignore revoke failure
          }
        }
        activeBlobUrlRef.current = resolvedUrl;
      } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        loadedTrackKeyRef.current = null;
        resetAudioElement(audio);
        isManagedLoadActiveRef.current = false;
        setIsLoading(false);
        setIsPlaying(false);
        logHandledOfflineAudio(surah, reciterObj.id, {
          ayahNumber: ayah,
          host: getHostFromUrl(primaryUrl),
          module: 'audio/tilawah',
        });
        toast({ title: getOfflineAudioToastText() });
        return;
      }

      const urlsToTry = isCachedBlob ? [resolvedUrl] : mirrorUrls;
      const result = await loadAndPlayWithReliability({
        audio,
        urls: urlsToTry,
        token: currentReqId,
        isTokenCurrent: () => currentReqId === activeRequestIdRef.current,
        reciterId: reciterObj.id,
        module: 'audio/tilawah',
        playbackSpeed,
        onElapsedSec: (sec) => {
          if (currentReqId === activeRequestIdRef.current) {
            setLoadingElapsedSec(sec);
          }
        },
        onSlowNotice: (slow) => {
          if (currentReqId === activeRequestIdRef.current) {
            setIsSlowNetwork(slow);
          }
        },
      });

      if (currentReqId !== activeRequestIdRef.current) return;
      isManagedLoadActiveRef.current = false;

      if (result.status === 'ok') {
        loadedTrackKeyRef.current = targetTrackKey;
        setIsPlaying(true);
        setIsLoading(false);
        setIsSlowNetwork(false);
        setLoadingElapsedSec(0);
        setAudioError(null);
        preloadNextAyah(surah, ayah, reciterObj.id);
        return;
      }

      loadedTrackKeyRef.current = null;

      if (result.status === 'offline') {
        setIsPlaying(false);
        setIsLoading(false);
        setIsSlowNetwork(false);
        setLoadingElapsedSec(0);
        logHandledOfflineAudio(surah, reciterObj.id, {
          ayahNumber: ayah,
          host: getHostFromUrl(primaryUrl),
          module: 'audio/tilawah',
        });
        toast({ title: getOfflineAudioToastText() });
        return;
      }

      if (result.status === 'failed') {
        const strings = getAudioReliabilityStrings();
        setIsPlaying(false);
        setIsLoading(false);
        setIsSlowNetwork(false);
        setLoadingElapsedSec(0);
        setAudioError(strings.errorToast);
        toast({
          title: strings.errorToast,
          variant: 'destructive',
        });
      }
    },
    [reciter, playbackSpeed, toast, preloadNextAyah]
  );

  const retryPlayback = useCallback(() => {
    playAyahInternal(currentSurah, currentAyah, reciter);
  }, [playAyahInternal, currentSurah, currentAyah, reciter]);

  // Transition handler when an ayah completes
  const handleAyahCompletion = useCallback(() => {
    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;

    // Detect Sajdah-e-Tilawat ayah completion with once-per-day Nag-Guard
    try {
      const completedSajdah = getSajdahForAyah(currentSurah, currentAyah, getMadhab());
      if (completedSajdah && !hasTilawahPromptedToday(completedSajdah.id)) {
        markTilawahPromptedToday(completedSajdah.id);
        setSajdahAudioPrompt(completedSajdah);
      }
    } catch (err) {
      console.warn('[TilawahContext] Sajdah ayah detection failed:', err);
    }

    const computeDelayMs = () => {
      if (ayahDelay === 'match') {
        return Math.max(1000, Math.min(15000, (duration || 3) * 1000));
      }
      return typeof ayahDelay === 'number' ? ayahDelay * 1000 : 0;
    };

    // 1. Check Interval Range Looping
    if (intervalRange.isActive) {
      if (intervalRange.currentAyahRepeat < intervalRange.repeatEachAyah) {
        setIntervalRange((prev) => ({ ...prev, currentAyahRepeat: prev.currentAyahRepeat + 1 }));
        const dMs = computeDelayMs();
        if (dMs > 0) {
          pauseTimerRef.current = setTimeout(() => {
            playAyahInternal(currentSurah, currentAyah);
            isTransitioningRef.current = false;
          }, dMs);
        } else {
          playAyahInternal(currentSurah, currentAyah);
          isTransitioningRef.current = false;
        }
        return;
      }

      // Reached repeat limit for current ayah
      setIntervalRange((prev) => ({ ...prev, currentAyahRepeat: 1 }));

      const isAtEnd =
        currentSurah === intervalRange.endSurah && currentAyah === intervalRange.endAyah;

      if (!isAtEnd) {
        let nextS = currentSurah;
        let nextA = currentAyah + 1;
        const curInfo = quranService.getSurahInfo(currentSurah);
        if (curInfo && nextA > curInfo.numberOfAyahs) {
          if (currentSurah < 114) {
            nextS = currentSurah + 1;
            nextA = 1;
          }
        }

        const dMs = computeDelayMs();
        if (dMs > 0) {
          pauseTimerRef.current = setTimeout(() => {
            playAyahInternal(nextS, nextA);
            isTransitioningRef.current = false;
          }, dMs);
        } else {
          playAyahInternal(nextS, nextA);
          isTransitioningRef.current = false;
        }
        return;
      }

      // Reached end of interval range: check repeatInterval loop
      const isInfinite = intervalRange.repeatInterval === 'infinite';
      const maxIntervals =
        typeof intervalRange.repeatInterval === 'number' ? intervalRange.repeatInterval : 1;

      if (isInfinite || intervalRange.currentInterval < maxIntervals) {
        setIntervalRange((prev) => ({
          ...prev,
          currentInterval: prev.currentInterval + 1,
          currentAyahRepeat: 1,
        }));
        const dMs = computeDelayMs();
        if (dMs > 0) {
          pauseTimerRef.current = setTimeout(() => {
            playAyahInternal(intervalRange.startSurah, intervalRange.startAyah);
            isTransitioningRef.current = false;
          }, dMs);
        } else {
          playAyahInternal(intervalRange.startSurah, intervalRange.startAyah);
          isTransitioningRef.current = false;
        }
        return;
      }

      // Interval range finished!
      setIntervalRange((prev) => ({ ...prev, isActive: false }));
      setIsPlaying(false);
      isTransitioningRef.current = false;
      toast({
        title: 'Interval Range Completed! 🔁',
        description: `Completed looping ${intervalRange.startSurah}:${intervalRange.startAyah} to ${intervalRange.endSurah}:${intervalRange.endAyah}.`,
      });
      return;
    }

    // 2. Check Hifz loop engine
    if (hifzConfig.isActive) {
      if (hifzConfig.currentRepeat < hifzConfig.repeatCount) {
        // Repeat the same ayah again
        setHifzConfig((prev) => ({ ...prev, currentRepeat: prev.currentRepeat + 1 }));

        const pauseDurationMs =
          hifzConfig.pauseFactor > 0 ? (duration || 3) * hifzConfig.pauseFactor * 1000 : 0;

        if (pauseDurationMs > 0) {
          pauseTimerRef.current = setTimeout(() => {
            playAyahInternal(currentSurah, currentAyah);
            isTransitioningRef.current = false;
          }, pauseDurationMs);
        } else {
          playAyahInternal(currentSurah, currentAyah);
          isTransitioningRef.current = false;
        }
        return;
      }

      // Reached repeat limit for this ayah -> advance in range
      setHifzConfig((prev) => ({ ...prev, currentRepeat: 1 }));

      if (currentAyah < hifzConfig.rangeEnd) {
        const next = currentAyah + 1;
        playAyahInternal(currentSurah, next);
        isTransitioningRef.current = false;
        return;
      }

      // Reached end of range: check range loop limit
      const isInfinite = hifzConfig.rangeLoops === 'infinite';
      const maxLoops = typeof hifzConfig.rangeLoops === 'number' ? hifzConfig.rangeLoops : 1;

      if (isInfinite || hifzConfig.currentRangeLoop < maxLoops) {
        setHifzConfig((prev) => ({
          ...prev,
          currentRangeLoop: prev.currentRangeLoop + 1,
          currentRepeat: 1,
        }));
        playAyahInternal(currentSurah, hifzConfig.rangeStart);
        isTransitioningRef.current = false;
        return;
      }

      // Hifz loop completed!
      setHifzConfig((prev) => ({ ...prev, isActive: false }));
      setIsPlaying(false);
      isTransitioningRef.current = false;
      toast({
        title: 'Hifz Session Completed! 🎯',
        description: `Completed memorization loop for Ayahs ${hifzConfig.rangeStart}–${hifzConfig.rangeEnd}.`,
      });
      return;
    }

    // 3. Normal Tilawah flow
    // Check Sleep Timer "End of Surah"
    if (sleepTimerOption === 'end-of-surah' && currentAyah >= totalAyahs) {
      setIsPlaying(false);
      setSleepTimerOption(null);
      setSleepRemainingSeconds(null);
      isTransitioningRef.current = false;
      toast({
        title: 'Sleep Timer',
        description: 'Recitation paused at the end of the Surah. 🌙',
      });
      return;
    }

    const dMs = computeDelayMs();
    const scheduleNext = (nextS: number, nextA: number) => {
      if (dMs > 0) {
        pauseTimerRef.current = setTimeout(() => {
          playAyahInternal(nextS, nextA);
          isTransitioningRef.current = false;
        }, dMs);
      } else {
        playAyahInternal(nextS, nextA);
        isTransitioningRef.current = false;
      }
    };

    // Advance to next ayah in current surah
    if (currentAyah < totalAyahs) {
      scheduleNext(currentSurah, currentAyah + 1);
      return;
    }

    // Advance to next surah
    if (currentSurah < 114) {
      if (!autoContinueNextSurah) {
        setIsPlaying(false);
        isTransitioningRef.current = false;
        toast({
          title: 'Surah Completed 📖',
          description: `Finished Surah ${surahInfo?.englishName || currentSurah}. Auto-continue to next surah is OFF.`,
        });
        return;
      }
      scheduleNext(currentSurah + 1, 1);
      return;
    }

    // End of whole Quran
    setIsPlaying(false);
    isTransitioningRef.current = false;
  }, [
    intervalRange,
    hifzConfig,
    duration,
    ayahDelay,
    currentSurah,
    currentAyah,
    totalAyahs,
    sleepTimerOption,
    playAyahInternal,
    toast,
  ]);

  // Wire 'ended' event to completion handler
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.onended = handleAyahCompletion;
    return () => {
      audio.onended = null;
    };
  }, [handleAyahCompletion]);

  // Navigation handlers
  const handleNextAyah = useCallback(() => {
    if (currentAyah < totalAyahs) {
      playAyahInternal(currentSurah, currentAyah + 1);
    } else if (currentSurah < 114) {
      playAyahInternal(currentSurah + 1, 1);
    }
  }, [currentAyah, totalAyahs, currentSurah, playAyahInternal]);

  const handlePrevAyah = useCallback(() => {
    if (currentAyah > 1) {
      playAyahInternal(currentSurah, currentAyah - 1);
    } else if (currentSurah > 1) {
      const prevSurahInfo = quranService.getSurahInfo(currentSurah - 1);
      const prevTotal = prevSurahInfo ? prevSurahInfo.numberOfAyahs : 1;
      playAyahInternal(currentSurah - 1, prevTotal);
    }
  }, [currentAyah, currentSurah, playAyahInternal]);

  const seekAyah = useCallback(
    (ayah: number) => {
      const clamped = Math.max(1, Math.min(totalAyahs, ayah));
      playAyahInternal(currentSurah, clamped);
    },
    [totalAyahs, currentSurah, playAyahInternal]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      activeRequestIdRef.current++;
      isManagedLoadActiveRef.current = false;
      setIsLoading(false);
      setIsSlowNetwork(false);
      setLoadingElapsedSec(0);
      audio.pause();
    } else {
      if (isLoading) return;
      const currentTrackKey = `${reciter.id}:${currentSurah}:${currentAyah}`;
      if (audioError || !audio.src || audio.src === '' || loadedTrackKeyRef.current !== currentTrackKey) {
        playAyahInternal(currentSurah, currentAyah);
      } else {
        if (typeof navigator !== 'undefined' && navigator.onLine === false && !audio.src.startsWith('blob:')) {
          logHandledOfflineAudio(currentSurah, reciter.id, {
            ayahNumber: currentAyah,
            host: getHostFromUrl(audio.currentSrc || audio.src),
            module: 'audio/tilawah',
          });
          toast({ title: getOfflineAudioToastText() });
          setIsPlaying(false);
          return;
        }
        const reqId = activeRequestIdRef.current;
        audio.play().catch((err: unknown) => {
          if (reqId !== activeRequestIdRef.current || isBenignAudioAbort(err)) return;
          const e = err as { name?: string; message?: string };
          const code = e?.name || 'PLAY_REJECTED';
          if (typeof navigator !== 'undefined' && navigator.onLine === false && !audio.src.startsWith('blob:')) {
            logHandledOfflineAudio(currentSurah, reciter.id, {
              ayahNumber: currentAyah,
              host: getHostFromUrl(audio.currentSrc || audio.src),
              module: 'audio/tilawah',
            });
            toast({ title: getOfflineAudioToastText() });
            setIsPlaying(false);
            return;
          }
          emitAudioTilawahDiag(`PLAY_FAIL(${code})`, 'warn', {
            code,
            message: e?.message || `play() rejected (${code})`,
            host: getHostFromUrl(audio.currentSrc || audio.src),
            reciterId: reciter.id,
            platform: platformCapabilities.isNativeAndroid ? 'android' : 'web',
            module: 'audio/tilawah',
          });
          const strings = getAudioReliabilityStrings();
          setIsPlaying(false);
          setIsLoading(false);
          setAudioError(strings.errorToast);
          toast({ title: strings.errorToast, variant: 'destructive' });
        });
      }
    }
  }, [isPlaying, isLoading, audioError, currentSurah, currentAyah, reciter.id, playAyahInternal, toast]);

  const pause = useCallback(() => {
    activeRequestIdRef.current++;
    isManagedLoadActiveRef.current = false;
    setIsLoading(false);
    setIsSlowNetwork(false);
    setLoadingElapsedSec(0);
    audioRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const currentTrackKey = `${reciter.id}:${currentSurah}:${currentAyah}`;
    if (audioError || !audio.src || audio.src === '' || loadedTrackKeyRef.current !== currentTrackKey) {
      playAyahInternal(currentSurah, currentAyah);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false && !audio.src.startsWith('blob:')) {
      logHandledOfflineAudio(currentSurah, reciter.id, {
        ayahNumber: currentAyah,
        host: getHostFromUrl(audio.currentSrc || audio.src),
        module: 'audio/tilawah',
      });
      toast({ title: getOfflineAudioToastText() });
      setIsPlaying(false);
      return;
    }
    const reqId = activeRequestIdRef.current;
    audio.play().catch((err: unknown) => {
      if (reqId !== activeRequestIdRef.current || isBenignAudioAbort(err)) return;
      const e = err as { name?: string; message?: string };
      const code = e?.name || 'PLAY_REJECTED';
      if (typeof navigator !== 'undefined' && navigator.onLine === false && !audio.src.startsWith('blob:')) {
        logHandledOfflineAudio(currentSurah, reciter.id, {
          ayahNumber: currentAyah,
          host: getHostFromUrl(audio.currentSrc || audio.src),
          module: 'audio/tilawah',
        });
        toast({ title: getOfflineAudioToastText() });
        setIsPlaying(false);
        return;
      }
      emitAudioTilawahDiag(`PLAY_FAIL(${code})`, 'warn', {
        code,
        message: e?.message || `play() rejected (${code})`,
        host: getHostFromUrl(audio.currentSrc || audio.src),
        reciterId: reciter.id,
        platform: platformCapabilities.isNativeAndroid ? 'android' : 'web',
        module: 'audio/tilawah',
      });
      const strings = getAudioReliabilityStrings();
      setIsPlaying(false);
      setIsLoading(false);
      setAudioError(strings.errorToast);
      toast({ title: strings.errorToast, variant: 'destructive' });
    });
  }, [audioError, currentSurah, currentAyah, reciter.id, playAyahInternal, toast]);

  const setSpeed = useCallback((speed: PlaybackSpeed) => {
    setPlaybackSpeedState(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, []);

  const setReciter = useCallback(
    (reciterId: string) => {
      const target = getReciterById(reciterId);
      // Invalidate any pending load and clear old src immediately so stale load never starts over new reciter
      activeRequestIdRef.current++;
      isManagedLoadActiveRef.current = false;
      loadedTrackKeyRef.current = null;
      resetAudioElement(audioRef.current);
      setAudioError(null);
      setReciterState(target);
      if (isPlaying || isLoading || audioError !== null) {
        playAyahInternal(currentSurah, currentAyah, target);
      }
    },
    [isPlaying, isLoading, audioError, currentSurah, currentAyah, playAyahInternal]
  );

  // Sleep Timer countdown ticker
  useEffect(() => {
    if (typeof sleepTimerOption !== 'number' || sleepRemainingSeconds === null) return;

    if (sleepRemainingSeconds <= 0) {
      // Gently fade out & pause
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.volume = 1;
      }
      setSleepTimerOption(null);
      setSleepRemainingSeconds(null);
      toast({
        title: 'Sleep Timer Finished',
        description: 'Recitation paused gently. May Allah grant you peaceful rest. 🌙',
      });
      return;
    }

    const interval = setInterval(() => {
      setSleepRemainingSeconds((prev) => {
        if (prev === null || prev <= 1) return 0;

        // Gentle volume fade over final 10 seconds
        if (prev <= 10 && audioRef.current) {
          audioRef.current.volume = Math.max(0, (prev - 1) / 10);
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [sleepTimerOption, sleepRemainingSeconds, toast]);

  const setSleepTimer = useCallback(
    (option: SleepTimerOption) => {
      setSleepTimerOption(option);
      if (typeof option === 'number') {
        setSleepRemainingSeconds(option * 60);
        if (audioRef.current) audioRef.current.volume = 1;
        toast({
          title: 'Sleep Timer Set',
          description: `Audio will gently turn off in ${option} minutes. 🌙`,
        });
      } else if (option === 'end-of-surah') {
        setSleepRemainingSeconds(null);
        if (audioRef.current) audioRef.current.volume = 1;
        toast({
          title: 'Sleep Timer Set',
          description: 'Audio will pause at the end of the current Surah. 🌙',
        });
      } else {
        setSleepRemainingSeconds(null);
        if (audioRef.current) audioRef.current.volume = 1;
        toast({
          title: 'Sleep Timer Cancelled',
          description: 'Playback will continue normally.',
        });
      }
    },
    [toast]
  );

  // Hifz Engine actions
  const startHifzLoop = useCallback(
    (config: Partial<HifzConfig>) => {
      const merged: HifzConfig = {
        isActive: true,
        repeatCount: config.repeatCount ?? hifzConfig.repeatCount,
        currentRepeat: 1,
        rangeStart: config.rangeStart ?? currentAyah,
        rangeEnd: config.rangeEnd ?? Math.min(totalAyahs, currentAyah + 4),
        rangeLoops: config.rangeLoops ?? hifzConfig.rangeLoops,
        currentRangeLoop: 1,
        pauseFactor: config.pauseFactor ?? hifzConfig.pauseFactor,
        hideMode: config.hideMode ?? hifzConfig.hideMode,
      };
      setHifzConfig(merged);
      playAyahInternal(currentSurah, merged.rangeStart);
      toast({
        title: 'Hifz Memorization Loop Started',
        description: `Repeating Ayahs ${merged.rangeStart}–${merged.rangeEnd} (${merged.repeatCount}× each).`,
      });
    },
    [hifzConfig, currentAyah, totalAyahs, currentSurah, playAyahInternal, toast]
  );

  const stopHifzLoop = useCallback(() => {
    setHifzConfig((prev) => ({ ...prev, isActive: false }));
    toast({ title: 'Hifz Loop Stopped' });
  }, [toast]);

  const setHifzHideMode = useCallback((mode: HifzHideMode) => {
    setHifzConfig((prev) => ({ ...prev, hideMode: mode }));
  }, []);

  const startIntervalRange = useCallback(
    (config: Partial<IntervalRangeConfig>) => {
      const merged: IntervalRangeConfig = {
        isActive: true,
        startSurah: config.startSurah ?? currentSurah,
        startAyah: config.startAyah ?? currentAyah,
        endSurah: config.endSurah ?? currentSurah,
        endAyah: config.endAyah ?? Math.min(totalAyahs, currentAyah + 5),
        repeatInterval: config.repeatInterval ?? 1,
        currentInterval: 1,
        repeatEachAyah: config.repeatEachAyah ?? 1,
        currentAyahRepeat: 1,
      };
      setIntervalRange(merged);
      playAyahInternal(merged.startSurah, merged.startAyah);
      toast({
        title: 'Interval Looping Started 🔁',
        description: `Repeating ${merged.startSurah}:${merged.startAyah} to ${merged.endSurah}:${merged.endAyah} (${merged.repeatEachAyah}× each).`,
      });
    },
    [currentSurah, currentAyah, totalAyahs, playAyahInternal, toast]
  );

  const stopIntervalRange = useCallback(() => {
    setIntervalRange((prev) => ({ ...prev, isActive: false }));
    toast({ title: 'Interval Looping Stopped' });
  }, [toast]);

  const downloadCurrentAyahAudio = useCallback(async (surahNumber?: number, ayahNumber?: number) => {
    const targetSurah = surahNumber || currentSurah || 1;
    const targetAyah = ayahNumber || currentAyah || 1;
    try {
      toast({
        title: 'Saving Ayah MP3...',
        description: `Downloading Ayah ${targetSurah}:${targetAyah} (${reciter.shortName}) for offline playback.`,
      });
      await cacheAyahAudio(reciter.everyAyahDir, targetSurah, targetAyah, reciter.id);
      toast({
        title: '✓ Ayah Saved Offline',
        description: `Ayah ${targetSurah}:${targetAyah} is saved and available without internet.`,
      });
    } catch (err) {
      console.warn('Failed to cache ayah audio:', err);
      toast({
        title: 'Download Failed',
        description: 'Could not complete in-app audio download. Check internet connection.',
        variant: 'destructive',
      });
    }
  }, [reciter, currentSurah, currentAyah, toast]);

  const downloadSurahAudio = useCallback(
    async (surahNumber?: number) => {
      const targetSurah = surahNumber || currentSurah;
      const sInfo = quranService.getSurahInfo(targetSurah);
      const ayahs = sInfo?.numberOfAyahs || 7;
      try {
        toast({
          title: `Downloading Surah ${targetSurah} Audio...`,
          description: `Caching ${ayahs} ayahs (${reciter.shortName}) for offline recitation.`,
        });
        await cacheSurahAudio(
          reciter.everyAyahDir,
          targetSurah,
          ayahs,
          reciter.id,
          (done, total, pct) => {
            if (pct % 25 === 0 || done === total) {
              toast({
                title: `Downloading Surah ${targetSurah}`,
                description: `${done} of ${total} Ayahs cached (${pct}%)...`,
              });
            }
          }
        );
        toast({
          title: '✓ Surah Saved Offline',
          description: `Surah ${targetSurah} is fully cached for offline recitation.`,
        });
      } catch (err) {
        console.warn('Failed to cache surah audio:', err);
        toast({
          title: 'Download Failed',
          description: 'Could not complete Surah audio download.',
          variant: 'destructive',
        });
      }
    },
    [currentSurah, reciter, toast]
  );

  const openPlayer = useCallback(() => setIsPlayerOpen(true), []);
  const closePlayer = useCallback(() => setIsPlayerOpen(false), []);
  const dismissBar = useCallback(() => {
    activeRequestIdRef.current++;
    isManagedLoadActiveRef.current = false;
    loadedTrackKeyRef.current = null;
    setIsLoading(false);
    setIsSlowNetwork(false);
    setLoadingElapsedSec(0);
    setAudioError(null);
    resetAudioElement(audioRef.current);
    setIsPlaying(false);
    setIsBarVisible(false);
  }, []);

  const value = useMemo<TilawahContextValue>(
    () => ({
      isPlaying,
      isLoading,
      loadingElapsedSec,
      isSlowNetwork,
      audioError,
      currentSurah,
      currentAyah,
      surahInfo,
      totalAyahs,
      reciter,
      playbackSpeed,
      currentTime,
      duration,
      progressPercent,
      playbackTimeMs,
      activeAyahArabic,
      activeAyahTranslation,
      sleepTimerOption,
      sleepRemainingSeconds,
      ayahDelay,
      intervalRange,
      hifzConfig,
      isBarVisible,
      isPlayerOpen,
      playAyah: playAyahInternal,
      retryPlayback,
      togglePlay,
      pause,
      resume,
      nextAyah: handleNextAyah,
      prevAyah: handlePrevAyah,
      seekAyah,
      setSpeed,
      setReciter,
      setSleepTimer,
      setAyahDelay,
      startIntervalRange,
      stopIntervalRange,
      downloadSurahAudio,
      downloadCurrentAyahAudio,
      startHifzLoop,
      stopHifzLoop,
      setHifzHideMode,
      openPlayer,
      closePlayer,
      dismissBar,
      autoContinueNextSurah,
      setAutoContinueNextSurah,
      sajdahAudioPrompt,
      dismissSajdahPrompt,
    }),
    [
      isPlaying,
      isLoading,
      loadingElapsedSec,
      isSlowNetwork,
      audioError,
      currentSurah,
      currentAyah,
      surahInfo,
      totalAyahs,
      reciter,
      playbackSpeed,
      currentTime,
      duration,
      progressPercent,
      playbackTimeMs,
      activeAyahArabic,
      activeAyahTranslation,
      sleepTimerOption,
      sleepRemainingSeconds,
      ayahDelay,
      intervalRange,
      hifzConfig,
      isBarVisible,
      isPlayerOpen,
      playAyahInternal,
      retryPlayback,
      togglePlay,
      pause,
      resume,
      handleNextAyah,
      handlePrevAyah,
      seekAyah,
      setSpeed,
      setReciter,
      setSleepTimer,
      setAyahDelay,
      startIntervalRange,
      stopIntervalRange,
      downloadSurahAudio,
      downloadCurrentAyahAudio,
      startHifzLoop,
      stopHifzLoop,
      setHifzHideMode,
      openPlayer,
      closePlayer,
      dismissBar,
      autoContinueNextSurah,
      setAutoContinueNextSurah,
      sajdahAudioPrompt,
      dismissSajdahPrompt,
    ]
  );

  return <TilawahContext.Provider value={value}>{children}</TilawahContext.Provider>;
};

export const useTilawah = (): TilawahContextValue => {
  const ctx = useContext(TilawahContext);
  if (!ctx) {
    throw new Error('useTilawah must be used within a TilawahProvider');
  }
  return ctx;
};
