import { memo, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Play, Pause, Volume2, VolumeX, Radio, X, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/hooks/use-toast";
import { useGlobalRadio, getGlobalAudioRef, setGlobalAudioRef } from "@/lib/global-radio";
import { useGlobalNasheed, getGlobalNasheedAudioRef } from "@/lib/global-nasheed";
import { getStationImage, getLocalizedStation } from "@/data/radio-stations-extra";
import { useContentLanguage } from "@/lib/content-translator";
import { recordListeningTime } from "@/lib/radio-stats";
import { usePlayerInsetRef } from "@/lib/player-inset";
import { platformCapabilities } from "@/lib/platform-capabilities";
import type HlsType from 'hls.js';

// Helper to format seconds to MM:SS or HH:MM:SS
const formatDuration = (totalSeconds: number): string => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

interface ElapsedTimerProps {
  isPlaying: boolean;
  sessionStartTime: number | null;
  accumulatedTime: number;
}

/**
 * Elapsed listening time. Runs its own 1s interval so only this tiny
 * memoized <span> re-renders each second — the rest of the (always-mounted,
 * HLS-capable) player stays untouched. When paused, it simply displays the
 * accumulated total with no interval running at all.
 */
const ElapsedTimer = memo(function ElapsedTimer({ isPlaying, sessionStartTime, accumulatedTime }: ElapsedTimerProps) {
  const [display, setDisplay] = useState(accumulatedTime);

  useEffect(() => {
    if (!isPlaying || !sessionStartTime) {
      setDisplay(accumulatedTime);
      return;
    }

    const update = () => {
      const next = accumulatedTime + Math.floor((Date.now() - sessionStartTime) / 1000);
      setDisplay(prev => (prev === next ? prev : next));
    };

    update(); // Show correct value immediately on (re)start
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [isPlaying, sessionStartTime, accumulatedTime]);

  return <span className="font-mono">{formatDuration(display)}</span>;
});

export function GlobalRadioPlayer() {
  const { toast } = useToast();
  const audioRef = useRef<HTMLAudioElement>(null);
  const hlsRef = useRef<HlsType | null>(null);
  const globalRadio = useGlobalRadio();
  const { contentLang } = useContentLanguage();
  const { isPlaying: isNasheedPlaying, pause: pauseNasheed } = useGlobalNasheed();
  const location = useLocation();
  const isLiveRoute = location.pathname.startsWith('/live');
  const [isLoading, setIsLoading] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const miniPlayerRef = usePlayerInsetRef('radio', Boolean(globalRadio?.currentStation && isVisible && !isLiveRoute));
  const [retryCount, setRetryCount] = useState(0);
  const MAX_RETRIES = 2;
  const watchdogTimerRef = useRef<NodeJS.Timeout | null>(null);
  const mirrorTriedForRef = useRef<string | null>(null);
  const fallbackTriedForRef = useRef<string | null>(null);

  const getMirrorStreamUrl = (url: string): string | null => {
    const cleanUrl = (url || '').split('?')[0];
    if (cleanUrl.includes('https://backup.qurango.net/radio/')) {
      return cleanUrl.replace('https://backup.qurango.net/radio/', 'https://qurango.net/radio/');
    }
    if (cleanUrl.includes('https://qurango.net/radio/')) {
      return cleanUrl.replace('https://qurango.net/radio/', 'https://backup.qurango.net/radio/');
    }
    return null;
  };

  // Fallback stream when an audio stream hangs or is unreachable
  const FALLBACK_STREAM = {
    id: 21,
    name: "إذاعة تلاوات خاشعة - سكينة",
    url: "https://backup.qurango.net/radio/salma",
  };

  // Mutual exclusion: pause nasheed if radio starts playing
  useEffect(() => {
    if (globalRadio.isPlaying) {
      if (isNasheedPlaying) {
        pauseNasheed();
      }
      const nasheedAudio = getGlobalNasheedAudioRef();
      if (nasheedAudio && !nasheedAudio.paused) {
        nasheedAudio.pause();
      }
    }
  }, [globalRadio.isPlaying, isNasheedPlaying, pauseNasheed]);

  // Auto-pause radio when navigating to Live Mecca
  useEffect(() => {
    if (isLiveRoute && globalRadio.isPlaying) {
      if (audioRef.current) audioRef.current.pause();
      globalRadio.stopRadio();
      setIsVisible(false);
    }
  }, [isLiveRoute, globalRadio.isPlaying]);

  // Protection refs
  const playPromiseRef = useRef<Promise<void> | null>(null);
  const isTransitioning = useRef(false);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Initialize global audio reference
  const destroyHls = () => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
  };

  // Initialize global audio reference
  useEffect(() => {
    setGlobalAudioRef(audioRef.current);
    return () => {
      destroyHls();
    };
  }, []);

  // Listening timer: handled inside the memoized <ElapsedTimer /> child so
  // per-second ticks only re-render that tiny span, never this component.

  // Media Session API - for lock screen controls and background stability
  useEffect(() => {
    if (!platformCapabilities.supportsMediaSession || !globalRadio.currentStation) return;

    try {
      const station = globalRadio.currentStation;
      const artworkUrl = getStationImage(station.url, station.id);

      const artworkMime = artworkUrl.endsWith('.webp')
        ? 'image/webp'
        : artworkUrl.endsWith('.jpg')
          ? 'image/jpeg'
          : 'image/png';

      navigator.mediaSession.metadata = new MediaMetadata({
        title: station.name,
        artist: 'Quran Reciter',
        album: 'Siraj Radio',
        artwork: [
          { src: artworkUrl, sizes: '96x96', type: artworkMime },
          { src: artworkUrl, sizes: '128x128', type: artworkMime },
          { src: artworkUrl, sizes: '192x192', type: artworkMime },
          { src: artworkUrl, sizes: '256x256', type: artworkMime },
          { src: artworkUrl, sizes: '384x384', type: artworkMime },
          { src: artworkUrl, sizes: '512x512', type: artworkMime },
        ]
      });

      const updatePlaybackState = () => {
        if ('playbackState' in navigator.mediaSession) {
          navigator.mediaSession.playbackState = globalRadio.isPlaying ? 'playing' : 'paused';
        }
      };

      updatePlaybackState();

      navigator.mediaSession.setActionHandler('play', () => {
        if (!globalRadio.isPlaying) {
          void handlePlayPause();
        } else {
          audioRef.current?.play().catch(() => {});
        }
      });

      navigator.mediaSession.setActionHandler('pause', () => {
        if (globalRadio.isPlaying) {
          void handlePlayPause();
        } else {
          audioRef.current?.pause();
        }
      });

      navigator.mediaSession.setActionHandler('stop', () => {
        globalRadio.stopRadio();
        setIsVisible(false);
      });
    } catch (error) {
      console.warn('Media Session API setup failed:', error);
    }

    return () => {
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('stop', null);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [globalRadio.currentStation, globalRadio.isPlaying, globalRadio]);

  // Handle audio element events
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handlePlaying = () => {
      isTransitioning.current = false;
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      globalRadio.updateRadioState({ isPlaying: true, sessionStartTime: Date.now() });
      setIsLoading(false);
      setRetryCount(0); // Reset retry count on success
    };

    const handlePause = () => {
      isTransitioning.current = false;
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }

      // Calculate additional time before updating state
      const additionalTime = globalRadio.sessionStartTime
        ? Math.floor((Date.now() - globalRadio.sessionStartTime) / 1000)
        : 0;

      globalRadio.updateRadioState({
        isPlaying: false,
        sessionStartTime: null,
        accumulatedTime: globalRadio.accumulatedTime + additionalTime
      });
      setIsLoading(false);

      // Record listening time for statistics (non-blocking)
      if (globalRadio.currentStation && additionalTime > 0) {
        console.log('Recording listening time:', {
          stationId: globalRadio.currentStation.id,
          stationName: globalRadio.currentStation.name,
          seconds: additionalTime
        });
        recordListeningTime(
          String(globalRadio.currentStation.id),
          globalRadio.currentStation.name,
          additionalTime
        ).catch(err => console.warn('[GlobalRadioPlayer] Failed to record listening time:', err instanceof Error ? err.message : String(err)));
      }
    };

    const handleEnded = () => {
      isTransitioning.current = false;
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      globalRadio.updateRadioState({ isPlaying: false });
    };

    const handleError = (e: Event) => {
      const audioElem = e.target as HTMLAudioElement;

      // Ignore spurious errors resulting from empty/cleared sources
      if (!audioElem.src || audioElem.src === window.location.href) {
        return;
      }

      // Ignore error if it's not the currently expected station (or its active mirror)
      const currentRequestedUrl = globalRadio.currentStation?.url?.replace("http://", "https://") || "";
      const expectedMirrorUrl = currentRequestedUrl ? (getMirrorStreamUrl(currentRequestedUrl) || "") : "";
      const matchesExpectedStation =
        !currentRequestedUrl ||
        audioElem.src.includes(currentRequestedUrl) ||
        (expectedMirrorUrl.length > 0 && audioElem.src.includes(expectedMirrorUrl));
      if (!matchesExpectedStation) {
        return;
      }

      isTransitioning.current = false;
      console.warn('[GlobalRadioPlayer] Audio stream warning:', {
        code: audioElem.error?.code ?? null,
        src: audioElem.currentSrc || audioElem.src,
      });

      const isAborted = audioElem.error?.code === MediaError.MEDIA_ERR_ABORTED;
      if (!isAborted) {
        // Step 1: Try alternate mirror host once before consuming generic retries (e.g. backup.qurango.net <-> qurango.net)
        const mirrorUrl = getMirrorStreamUrl(audioElem.src);
        if (mirrorUrl && mirrorTriedForRef.current !== (currentRequestedUrl || audioElem.src)) {
          mirrorTriedForRef.current = currentRequestedUrl || audioElem.src;
          setRetryCount(prev => prev + 1);
          console.warn('[GlobalRadioPlayer] Failing over to mirror host:', mirrorUrl);
          audioElem.src = mirrorUrl;
          audioElem.load();
          audioElem.play().catch(playErr => {
            if (playErr?.name !== 'AbortError') {
              console.warn('[GlobalRadioPlayer] Mirror playback retry deferred:', playErr?.message || playErr?.name || 'unknown');
            }
          });
          return;
        }

        // Step 2: Handle automatic format/cache-buster retry
        if (retryCount < MAX_RETRIES) {
          console.warn(`[GlobalRadioPlayer] Retrying playback (${retryCount + 1}/${MAX_RETRIES})...`);
          setRetryCount(prev => prev + 1);

          setTimeout(() => {
            if (globalRadio.isPlaying && globalRadio.currentStation) {
              const currentUrl = audioElem.src.split('?')[0];
              let retryUrl = currentUrl;
              if (retryCount === 0) {
                if (!currentUrl.includes('.mp3') && !currentUrl.includes('.aac') && !currentUrl.includes('.m3u8')) {
                  retryUrl = `${currentUrl}.mp3`;
                }
              } else if (retryCount === 1) {
                retryUrl = `${currentUrl}?cb=${Date.now()}`;
              }

              audioElem.src = retryUrl;
              audioElem.load();
              audioElem.play().catch(playErr => {
                if (playErr?.name !== 'AbortError' && playErr?.name !== 'NotSupportedError') {
                  console.warn('[GlobalRadioPlayer] Retry play warning:', playErr?.message || playErr?.name || 'unknown');
                }
              });
            }
          }, 1200);
          return;
        }
      }

      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }

      // Step 3: If retries exhausted and not already on fallback stream, switch once to fallback stream
      if (
        !isAborted &&
        globalRadio.currentStation &&
        globalRadio.currentStation.url !== FALLBACK_STREAM.url &&
        fallbackTriedForRef.current !== (currentRequestedUrl || audioElem.src)
      ) {
        fallbackTriedForRef.current = currentRequestedUrl || audioElem.src;
        console.warn('[GlobalRadioPlayer] Retries exhausted, switching to stable fallback stream.');
        setRetryCount(0);
        globalRadio.playRadio(FALLBACK_STREAM);
        toast({
          title: "Stream Recovered",
          description: "Switched to a stable live backup recitation stream.",
        });
        return;
      }

      // Step 4: Clean stop (zero infinite spinner) + friendly user message
      globalRadio.updateRadioState({ isPlaying: false });
      setIsLoading(false);
      setRetryCount(0);

      if (!isAborted) {
        toast({
          title: "Radio Unavailable",
          description: "Radio station temporarily unavailable — please try another station",
        });
      }
    };

    const handleLoadStart = () => setIsLoading(true);
    const handleCanPlay = () => setIsLoading(false);

    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    audio.addEventListener('loadstart', handleLoadStart);
    audio.addEventListener('canplay', handleCanPlay);

    return () => {
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('loadstart', handleLoadStart);
      audio.removeEventListener('canplay', handleCanPlay);
    };
  }, [globalRadio]);

  // Update audio properties when global state changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !globalRadio) return;

    const volume = globalRadio.isMuted ? 0 : globalRadio.volume / 100;
    if (isFinite(volume)) {
      audio.volume = volume;
    }
  }, [globalRadio?.volume, globalRadio?.isMuted]);

  // Integrated Player Controller (Handles station changes and play/pause intents)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !globalRadio.currentStation) return;

    const stationUrl = globalRadio.currentStation.url;
    if (!stationUrl || typeof stationUrl !== 'string') return;

    // Force HTTPS
    const secureUrl = stationUrl.replace("http://", "https://");

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(async () => {
      // Check if we need to change the source (also recognize active mirror URL for same station)
      const mirrorCandidate = getMirrorStreamUrl(secureUrl);
      const isMatchingSource =
        audio.src.includes(secureUrl) ||
        (mirrorCandidate !== null && audio.src.includes(mirrorCandidate));
      const isDifferentStation = !isMatchingSource && !hlsRef.current;
      const isSwitchingToHls = secureUrl.toLowerCase().includes(".m3u8") && !hlsRef.current;
      const isSwitchingFromHls = !secureUrl.toLowerCase().includes(".m3u8") && hlsRef.current;

      if (isDifferentStation || isSwitchingToHls || isSwitchingFromHls) {
        mirrorTriedForRef.current = null;
        if (isTransitioning.current) {
          // Retry later if transitioning
          debounceTimerRef.current = setTimeout(() => {
            if (globalRadio.currentStation && audio.src !== secureUrl) {
              globalRadio.updateRadioState({ isPlaying: false });
            }
          }, 200);
          return;
        }

        try {
          isTransitioning.current = true;
          audio.pause();
          destroyHls();

          const isM3U8 = secureUrl.toLowerCase().includes(".m3u8");
          const supportsNativeHls = audio.canPlayType('application/vnd.apple.mpegurl') ||
            audio.canPlayType('application/x-mpegURL');

          if (isM3U8 && !supportsNativeHls) {
            const { default: Hls } = await import('hls.js');
            if (!Hls.isSupported()) {
              audio.src = secureUrl;
              return;
            }
            const hls = new Hls();
            hlsRef.current = hls;
            hls.loadSource(secureUrl);
            hls.attachMedia(audio);
            hls.on(Hls.Events.MANIFEST_PARSED, async () => {
              if (globalRadio.isPlaying) {
                try {
                  const promise = audio.play();
                  playPromiseRef.current = promise;
                  await promise;
                } catch (e: any) {
                  if (e.name !== 'AbortError') console.warn('[GlobalRadioPlayer] HLS play warning:', e?.message || String(e));
                }
              }
            });
          } else {
            // Standard audio stream - add format detection and fallback
            let audioUrl = secureUrl;
            
            // Try to detect missing format and add appropriate extension
            if (!audioUrl.includes('.mp3') && !audioUrl.includes('.aac') && !audioUrl.includes('.m3u8') && !audioUrl.includes('.ogg')) {
              // Most radio streams are MP3, try that first
              audioUrl = `${audioUrl}.mp3`;
            }
            
            audio.src = audioUrl;
            if (platformCapabilities.isNativeAndroid) {
              audio.removeAttribute('crossorigin');
            } else {
              audio.crossOrigin = "anonymous"; // Handle CORS issues on Web
            }

            if (globalRadio.isPlaying) {
              // Schedule 3.5s watchdog fallback timer in case stream fails to connect
              if (watchdogTimerRef.current) clearTimeout(watchdogTimerRef.current);
              watchdogTimerRef.current = setTimeout(() => {
                const cur = audioRef.current;
                if (cur && cur.paused && globalRadio.isPlaying) {
                  console.warn("Watchdog 3.5s: stream stalled, auto-switching to fallback stream");
                  if (globalRadio.currentStation && globalRadio.currentStation.url !== FALLBACK_STREAM.url) {
                    globalRadio.playRadio(FALLBACK_STREAM);
                    toast({
                      title: "Stream Switched",
                      description: "Switched to a stable live backup recitation stream.",
                    });
                  }
                }
              }, 3500);

              const promise = audio.play();
              if (promise !== undefined) {
                promise.catch(e => {
                  if (e.name !== 'AbortError' && e.name !== 'NotSupportedError') {
                    // If format fails, try without extension
                    if (e.name === 'NotSupportedError' && audioUrl !== secureUrl) {
                      console.log('Format not supported, trying original URL');
                      audio.src = secureUrl;
                      audio.load();
                    audio.play().catch(playError => {
                        if (playError.name !== 'AbortError' && playError.name !== 'NotSupportedError') {
                          console.warn('[GlobalRadioPlayer] Playback warning:', playError?.message || String(playError));
                        }
                      });
                    } else {
                      console.warn('[GlobalRadioPlayer] Playback warning:', e?.message || String(e));
                    }
                  }
                });
              }
            }
          }
        } catch (e: any) {
          if (e.name !== 'AbortError' && e.name !== 'NotSupportedError') {
            console.warn('[GlobalRadioPlayer] Station change play warning:', e?.message || String(e));
          }
        } finally {
          isTransitioning.current = false;
        }
        return;
      }

      // 2. Handle Play/Pause Sync
      if (isTransitioning.current) return;

      try {
        if (globalRadio.isPlaying && audio.paused) {
          isTransitioning.current = true;
          // Schedule 3.5s watchdog fallback timer
          if (watchdogTimerRef.current) clearTimeout(watchdogTimerRef.current);
          watchdogTimerRef.current = setTimeout(() => {
            const cur = audioRef.current;
            if (cur && cur.paused && globalRadio.isPlaying) {
              console.warn("Watchdog 3.5s: play sync stalled, auto-switching to fallback stream");
              if (globalRadio.currentStation && globalRadio.currentStation.url !== FALLBACK_STREAM.url) {
                globalRadio.playRadio(FALLBACK_STREAM);
                toast({
                  title: "Stream Switched",
                  description: "Switched to a stable live backup recitation stream.",
                });
              }
            }
          }, 3500);

          const promise = audio.play();
          if (promise !== undefined) {
            promise.catch(e => {
              if (e.name !== 'AbortError' && e.name !== 'NotSupportedError') {
                console.warn('[GlobalRadioPlayer] Sync play warning:', e?.message || String(e));
              }
            }).finally(() => {
              isTransitioning.current = false;
            });
          } else {
            isTransitioning.current = false;
          }
        } else if (!globalRadio.isPlaying && !audio.paused) {
          if (watchdogTimerRef.current) {
            clearTimeout(watchdogTimerRef.current);
            watchdogTimerRef.current = null;
          }
          audio.pause();
        }
      } catch (error: any) {
        isTransitioning.current = false;
        if (error.name !== 'AbortError' && error.name !== 'NotSupportedError') {
          console.warn('[GlobalRadioPlayer] Remote sync warning:', error?.message || String(error));
        }
      }
    }, 200);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (watchdogTimerRef.current) clearTimeout(watchdogTimerRef.current);
    };
  }, [globalRadio.currentStation?.url, globalRadio.isPlaying]);

  // Auto-show player when radio starts playing
  useEffect(() => {
    if (globalRadio.isPlaying && globalRadio.currentStation) {
      setIsVisible(true);
    }
  }, [globalRadio.isPlaying, globalRadio.currentStation]);

  const handlePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio || !globalRadio.currentStation || isTransitioning.current) return;

    try {
      isTransitioning.current = true;
      if (globalRadio.isPlaying) {
        audio.pause();
        // UI state updates via handlePause listener
      } else {
        setIsLoading(true);
        const promise = audio.play();
        if (promise !== undefined) {
          promise.catch(e => {
            if (e.name !== 'AbortError' && e.name !== 'NotSupportedError') {
              console.warn('[GlobalRadioPlayer] Manual play warning:', e?.message || String(e));
              setIsLoading(false);
            }
          }).finally(() => {
            isTransitioning.current = false;
          });
        } else {
          isTransitioning.current = false;
        }
        // UI state updates via handlePlaying listener
      }
    } catch (error: any) {
      isTransitioning.current = false;
      if (error.name !== 'AbortError' && error.name !== 'NotSupportedError') {
        console.warn('[GlobalRadioPlayer] Manual play/pause warning:', error?.message || String(error));
        toast({
          title: "Radio Unavailable",
          description: "Radio station temporarily unavailable — please try another station",
        });
      }
    } finally {
      isTransitioning.current = false;
      playPromiseRef.current = null;
    }
  };

  const handleVolumeChange = (value: number[]) => {
    globalRadio?.setVolume(value[0]);
  };

  const toggleMute = () => {
    globalRadio?.toggleMute();
  };

  const handleClose = () => {
    // Record listening time before stopping
    if (globalRadio.currentStation && globalRadio.isPlaying && globalRadio.sessionStartTime) {
      const additionalTime = Math.floor((Date.now() - globalRadio.sessionStartTime) / 1000);
      if (additionalTime > 0) {
        recordListeningTime(
          String(globalRadio.currentStation.id),
          globalRadio.currentStation.name,
          additionalTime
        ).catch(err => console.warn('[GlobalRadioPlayer] Failed to record listening time:', err instanceof Error ? err.message : String(err)));
      }
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }
    destroyHls();
    globalRadio?.stopRadio();
    setIsVisible(false);
  };

  // Always render audio element, but conditionally show UI
  return (
    <>
      {/* Hidden Audio Element - ALWAYS rendered */}
      <audio
        ref={audioRef}
        data-managed-audio="true"
        preload={platformCapabilities.isNativeAndroid ? "metadata" : "auto"}
        playsInline
        crossOrigin={platformCapabilities.isNativeAndroid ? undefined : "anonymous"}
        style={{ display: 'none' }}
        onError={(e) => {
          // Prevent extension-related errors from bubbling up
          e.stopPropagation();
        }}
      />

      {/* Mini Player UI - only shown when visible and station selected, hidden on Live route */}
      {globalRadio?.currentStation && isVisible && !isLiveRoute && (() => {
        const stationLoc = globalRadio?.currentStation
          ? getLocalizedStation(globalRadio.currentStation, contentLang)
          : null;
        const displayTitle = stationLoc?.title || globalRadio?.currentTrackInfo || 'Unknown Station';
        const isUrdu = contentLang === 'ur';
        const liveLabel = isUrdu
          ? (globalRadio.isPlaying ? 'لائیو' : 'روک دیا گیا')
          : (globalRadio.isPlaying ? 'Live' : 'Paused');

        return (
          <div
            ref={miniPlayerRef}
            className="siraj-fixed-chrome fixed left-0 right-0 z-[100] px-4"
            style={{ bottom: 'calc(82px + env(safe-area-inset-bottom, 0px))' }}
          >
            <Card className="max-w-lg mx-auto shadow-2xl bg-card border-border border shadow-primary/10 overflow-hidden animate-in slide-in-from-bottom duration-300">
              <div className="p-3">
                {/* Compact Header with Station Info and Timer */}
                <div className="flex items-center gap-3">
                  {/* Radio Icon & Station Info */}
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 animate-pulse-slow">
                      <Radio className="w-5 h-5 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-bold truncate text-foreground ${isUrdu ? 'font-urdu text-[15px]' : ''}`}>
                        {displayTitle}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium uppercase tracking-wider">
                        <Clock className="w-3 h-3" />
                        <ElapsedTimer
                          isPlaying={globalRadio.isPlaying}
                          sessionStartTime={globalRadio.sessionStartTime}
                          accumulatedTime={globalRadio.accumulatedTime}
                        />
                        <span className="text-primary/50">•</span>
                        <span className={isUrdu ? 'font-urdu text-[11px]' : ''}>{liveLabel}</span>
                      </div>
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center gap-1">
                    {/* Play/Pause Button */}
                    <Button
                      size="icon"
                      variant="default"
                      onClick={handlePlayPause}
                      disabled={isLoading}
                      className="rounded-full w-10 h-10 shadow-md transform active:scale-95 transition-transform"
                    >
                      {isLoading ? (
                        <div className="w-4 h-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent"></div>
                      ) : globalRadio?.isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 ml-0.5 fill-current" />
                      )}
                    </Button>

                    {/* Mute Toggle */}
                    <Button variant="ghost" size="icon" onClick={toggleMute} className="w-8 h-8 rounded-full">
                      {globalRadio?.isMuted ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </Button>

                    {/* Close */}
                    <Button variant="ghost" size="icon" onClick={handleClose} className="w-8 h-8 rounded-full opacity-50 hover:opacity-100">
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                {/* Volume Slider & Progress Visual */}
                <div className="mt-3 flex items-center gap-2">
                  <Slider
                    value={[globalRadio?.volume || 0]}
                    onValueChange={handleVolumeChange}
                    max={100}
                    step={1}
                    className="flex-1 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-muted-foreground w-8 text-right font-mono">{globalRadio?.volume || 0}%</span>
                </div>
              </div>
            </Card>
          </div>
        );
      })()}

    </>
  );
}
