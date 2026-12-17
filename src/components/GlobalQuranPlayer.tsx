import { useEffect, useRef, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { useReciters } from "@/hooks/useReciters";
import { Pause, Play, User, X, ChevronDown, Repeat, SkipBack, SkipForward, Search, Check, RotateCcw, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Slider } from "./ui/slider";
import { useGlobalRadio } from "@/lib/global-radio"; // To pause radio
import { useGlobalQuran, setGlobalQuranAudioRef, Reciter } from "@/lib/global-quran";
import { downloadManager } from "@/lib/download-manager";
import { quranService } from "@/lib/quran-service";
import { usePlayerInsetRef } from "@/lib/player-inset";
import { useVisualViewportHeight } from "@/hooks/useVisualViewportHeight";
import { useModalScrollLock } from "@/hooks/useModalScrollLock";
import { recordBreadcrumb } from "@/lib/diagnostics-engine";
import { getOfflineAudioToastText, logHandledOfflineAudio, logStructuredMediaError } from "@/lib/offline-audio";
import { platformCapabilities } from "@/lib/platform-capabilities";
import {
    emitAudioTilawahDiag,
    getAudioReliabilityStrings,
    getHostFromUrl,
    isBenignAudioAbort,
    loadAndPlayWithReliability,
    resetAudioElement,
} from "@/lib/audio-loader";

const formatTime = (time: number): string => {
    if (!time || isNaN(time)) return "0:00";
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const RECITER_STORAGE_KEY = 'mp3quran-selected-reciter';

const getReciterMonogram = (name?: string): string => {
    const cleaned = (name || 'Q')
        .replace(/\(.*?\)/g, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (cleaned.length >= 2) {
        return `${cleaned[0][0]}${cleaned[1][0]}`.toUpperCase();
    }
    return (cleaned[0] || 'Q').slice(0, 2).toUpperCase();
};

const buildSurahUrl = (server: string, surahNumber: number): string => {
    const paddedSurah = surahNumber.toString().padStart(3, '0');
    const cleanServer = server.endsWith('/') ? server : `${server}/`;
    return `${cleanServer}${paddedSurah}.mp3`;
};

const getGlobalReciterMirrorUrls = (reciter: Reciter, allReciters: Reciter[], surahNumber: number): string[] => {
    const urls: string[] = [];
    if (reciter.server) {
        urls.push(buildSurahUrl(reciter.server, surahNumber));
    }
    const baseName = (reciter.name || '').split('(')[0].trim().toLowerCase();
    if (baseName) {
        for (const candidate of allReciters) {
            if (!candidate.server || candidate.id === reciter.id) continue;
            const candidateBase = (candidate.name || '').split('(')[0].trim().toLowerCase();
            if (candidateBase !== baseName) continue;
            const hasSurah = !candidate.surahList || candidate.surahList.length === 0 || candidate.surahList.includes(surahNumber);
            if (!hasSurah) continue;
            urls.push(buildSurahUrl(candidate.server, surahNumber));
        }
    }
    return Array.from(new Set(urls));
};

export function GlobalQuranPlayer() {
    const audioRef = useRef<HTMLAudioElement>(null);
    const location = useLocation();
    const isLiveRoute = location.pathname.startsWith('/live');

    const {
        isPlaying, surahNumber, surahName, reciter, volume, progress, duration,
        isOfflineUnavailable, updateState, pause, resume, setProgress, setDuration
    } = useGlobalQuran();
    const reciterIdRef = useRef<string | undefined>(reciter?.id);
    const surahNumberRef = useRef<number | null>(surahNumber);
    useEffect(() => {
        reciterIdRef.current = reciter?.id;
    }, [reciter?.id]);
    useEffect(() => {
        surahNumberRef.current = surahNumber;
    }, [surahNumber]);

    const { isPlaying: isRadioPlaying, updateRadioState: updateRadioState } = useGlobalRadio();

    const [isExpanded, setIsExpanded] = useState(false);
    const miniPlayerRef = usePlayerInsetRef('quran', Boolean(surahNumber) && !isLiveRoute && !isExpanded);
    const [isRepeating, setIsRepeating] = useState(false);
    const [isReciterPickerOpen, setIsReciterPickerOpen] = useState(false);
    const [reciterSearch, setReciterSearch] = useState("");
    const reciterModalViewportH = useVisualViewportHeight(isReciterPickerOpen);
    const reciterScrollRef = useRef<HTMLDivElement>(null);
    useModalScrollLock(Boolean(surahNumber) && !isLiveRoute && isExpanded);
    useModalScrollLock(isReciterPickerOpen, reciterScrollRef);
    // Local seek position drives the slider + time labels at full update rate
    // WITHOUT touching the global store (which notifies every useGlobalQuran
    // consumer and writes localStorage). Global progress is pushed at ~1Hz.
    const [seekValue, setSeekValue] = useState(0);
    const lastProgressPushRef = useRef(0);

    // Use shared reciter hook
    const { reciters, isLoading: isReciterLoading } = useReciters();
    const [isAudioLoading, setIsAudioLoading] = useState(false);
    const [loadingElapsedSec, setLoadingElapsedSec] = useState(0);
    const [isSlowNetwork, setIsSlowNetwork] = useState(false);
    const [audioError, setAudioError] = useState<string | null>(null);
    const [retryTrigger, setRetryTrigger] = useState(0);
    const loadTokenRef = useRef(0);
    const isManagedLoadRef = useRef(false);
    const loadedTrackKeyRef = useRef<string | null>(null);
    const activeBlobUrlRef = useRef<string | null>(null);
    const isLoading = isReciterLoading || isAudioLoading;
    const audioStrings = useMemo(() => getAudioReliabilityStrings(), []);

    // Auto-pause background audio when navigating to Live Mecca
    useEffect(() => {
        if (isLiveRoute && isPlaying) {
            pause();
        }
    }, [isLiveRoute, isPlaying, pause]);

    // Initialize Global Ref
    useEffect(() => {
        setGlobalQuranAudioRef(audioRef.current);
    }, []);

    // Set default reciter when loaded — prioritizing verified reciters with full 114 surahs
    useEffect(() => {
        if (!reciters.length || reciter) return;

        const isFullReciter = (r: Reciter) => !r.surahList || r.surahList.length === 0 || r.surahList.length >= 114;
        const savedId = localStorage.getItem(RECITER_STORAGE_KEY);
        const saved = savedId ? reciters.find(r => r.id === savedId) : null;

        const defaultReciter = (saved && isFullReciter(saved) ? saved : null)
            || reciters.find(r => r.name.includes('Mishary') && isFullReciter(r))
            || reciters.find(isFullReciter)
            || reciters[0];

        if (defaultReciter) updateState({ reciter: defaultReciter });
    }, [reciters, reciter, updateState]);

    const { toast } = useToast();

    // Sync Audio Source & Reliable Playback (8s timeout + 1x retry + mirror failover + stale-load guard)
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio || !surahNumber || !reciter) return;

        // Check availability — automatically fallback to a full reciter instead of failing
        if (reciter.surahList && reciter.surahList.length > 0 && !reciter.surahList.includes(surahNumber)) {
            const fallbackReciter = reciters.find(r => r.name.includes('Mishary') && (!r.surahList || r.surahList.includes(surahNumber)))
                || reciters.find(r => !r.surahList || r.surahList.length === 0 || r.surahList.includes(surahNumber));

            if (fallbackReciter && fallbackReciter.id !== reciter.id) {
                console.info(`[handled-fallback] [audio/reciter-resolver] Surah ${surahNumber} not in current reciter's list, auto-switching to ${fallbackReciter.name || fallbackReciter.id}`);
                recordBreadcrumb('INFO', `[handled-fallback] [audio/reciter-resolver] Surah ${surahNumber} not in current reciter's list, auto-switching to full-coverage stream`);
                updateState({ reciter: fallbackReciter });
                return;
            }

            console.warn(`Surah ${surahNumber} not in current reciter's list, and no full-coverage fallback stream was found`);
        }

        const trackKey = `${reciter.id}:${surahNumber}`;

        if (!isPlaying) {
            loadTokenRef.current++;
            isManagedLoadRef.current = false;
            setIsAudioLoading(false);
            setIsSlowNetwork(false);
            setLoadingElapsedSec(0);
            if (!audio.paused) {
                audio.pause();
            }
            if (loadedTrackKeyRef.current !== trackKey) {
                resetAudioElement(audio);
                loadedTrackKeyRef.current = null;
            }
            return;
        }

        // Pause Radio if it conflicts
        if (isRadioPlaying) updateRadioState({ isPlaying: false });

        // Resume existing loaded track cleanly if same track & no error
        if (loadedTrackKeyRef.current === trackKey && audio.src && !audioError) {
            const token = loadTokenRef.current;
            if (typeof navigator !== 'undefined' && navigator.onLine === false && !audio.src.startsWith('blob:')) {
                updateState({ isPlaying: false, isOfflineUnavailable: true });
                logHandledOfflineAudio(surahNumber, reciter.id);
                toast({ title: getOfflineAudioToastText() });
                return;
            }
            if (audio.paused) {
                audio.play().catch((err: unknown) => {
                    if (token !== loadTokenRef.current || isBenignAudioAbort(err)) return;
                    const e = err as { name?: string; message?: string };
                    const code = e?.name || 'PLAY_REJECTED';
                    emitAudioTilawahDiag(`PLAY_FAIL(${code})`, 'warn', {
                        code,
                        message: e?.message || `play() rejected (${code})`,
                        host: getHostFromUrl(audio.currentSrc || audio.src),
                        reciterId: reciter.id || 'unknown',
                        platform: platformCapabilities.isNativeAndroid ? 'android' : 'web',
                        module: 'audio/quran-player',
                    });
                    const strings = getAudioReliabilityStrings();
                    setAudioError(strings.errorToast);
                    updateState({ isPlaying: false });
                    toast({ title: strings.errorToast, variant: 'destructive' });
                });
            }
            return;
        }

        const token = ++loadTokenRef.current;
        isManagedLoadRef.current = true;
        loadedTrackKeyRef.current = null;
        setAudioError(null);
        setLoadingElapsedSec(0);
        setIsSlowNetwork(false);
        setIsAudioLoading(true);
        resetAudioElement(audio);

        const loadAudio = async () => {
            let cachedBlobUrl: string | null = null;
            try {
                let timerId: ReturnType<typeof setTimeout> | null = null;
                const blob = await Promise.race<Blob | null>([
                    downloadManager.getSurah(reciter.id, surahNumber),
                    new Promise<null>((resolve) => {
                        timerId = setTimeout(() => resolve(null), 400);
                    }),
                ]).finally(() => {
                    if (timerId !== null) clearTimeout(timerId);
                });
                if (token !== loadTokenRef.current) return;
                if (blob) {
                    if (activeBlobUrlRef.current) {
                        try { URL.revokeObjectURL(activeBlobUrlRef.current); } catch { /* ignore */ }
                    }
                    cachedBlobUrl = URL.createObjectURL(blob);
                    activeBlobUrlRef.current = cachedBlobUrl;
                }
            } catch (e) {
                console.info('[handled-offline] [audio/quran-player] Offline cache lookup failed, falling back to network', e);
            }

            if (token !== loadTokenRef.current) {
                if (cachedBlobUrl) {
                    try { URL.revokeObjectURL(cachedBlobUrl); } catch { /* ignore */ }
                }
                return;
            }

            if (!cachedBlobUrl && typeof navigator !== 'undefined' && navigator.onLine === false) {
                isManagedLoadRef.current = false;
                setIsAudioLoading(false);
                setIsSlowNetwork(false);
                setLoadingElapsedSec(0);
                updateState({ isPlaying: false, isOfflineUnavailable: true });
                logHandledOfflineAudio(surahNumber, reciter.id);
                toast({ title: getOfflineAudioToastText() });
                return;
            }

            updateState({ isOfflineUnavailable: false });

            const urls = cachedBlobUrl
                ? [cachedBlobUrl]
                : getGlobalReciterMirrorUrls(reciter, reciters, surahNumber);

            const res = await loadAndPlayWithReliability({
                audio,
                urls,
                token,
                isTokenCurrent: () => token === loadTokenRef.current,
                reciterId: reciter.id,
                module: 'audio/quran-player',
                playbackSpeed: 1,
                initialTimeSec: progress > 0 ? progress : undefined,
                onElapsedSec: (sec) => {
                    if (token === loadTokenRef.current) setLoadingElapsedSec(sec);
                },
                onSlowNotice: (slow) => {
                    if (token === loadTokenRef.current) setIsSlowNetwork(slow);
                },
            });

            if (token !== loadTokenRef.current) return;
            isManagedLoadRef.current = false;

            if (res.status === 'ok') {
                loadedTrackKeyRef.current = trackKey;
                setIsAudioLoading(false);
                setIsSlowNetwork(false);
                setLoadingElapsedSec(0);
                setAudioError(null);
                return;
            }

            if (res.status === 'offline') {
                setIsAudioLoading(false);
                setIsSlowNetwork(false);
                setLoadingElapsedSec(0);
                updateState({ isPlaying: false, isOfflineUnavailable: true });
                logHandledOfflineAudio(surahNumber, reciter.id);
                toast({ title: getOfflineAudioToastText() });
                return;
            }

            if (res.status === 'failed') {
                const strings = getAudioReliabilityStrings();
                setIsAudioLoading(false);
                setIsSlowNetwork(false);
                setLoadingElapsedSec(0);
                setAudioError(strings.errorToast);
                updateState({ isPlaying: false });
                toast({ title: strings.errorToast, variant: 'destructive' });
            }
        };

        loadAudio();
    }, [surahNumber, reciter?.id, isPlaying, retryTrigger]);

    // Sync the local seek display whenever a new track is loaded
    useEffect(() => {
        setSeekValue(progress);
        setAudioError(null);
    }, [surahNumber, reciter?.id]);

    // Pause Quran if Radio starts
    useEffect(() => {
        if (isRadioPlaying && isPlaying) {
            updateState({ isPlaying: false });
        }
    }, [isRadioPlaying]);

    // Handle Volume
    useEffect(() => {
        if (audioRef.current) audioRef.current.volume = volume / 100;
    }, [volume]);

    // Audio Event Listeners
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;

        const handleTimeUpdate = () => {
            const t = audio.currentTime;
            const dur = audio.duration || 0;
            // Smooth local UI: re-render only this component (~4Hz).
            setSeekValue(t);
            // Global store: throttle to ~1Hz so listeners + localStorage
            // writes don't run at timeupdate rate.
            const now = performance.now();
            if (now - lastProgressPushRef.current > 1000) {
                lastProgressPushRef.current = now;
                setProgress(t);
                if (dur && isFinite(dur)) setDuration(dur);
            }
        };
        const handleEnded = () => {
            if (isRepeating) {
                audio.currentTime = 0;
                audio.play().catch((err: unknown) => {
                    if (isBenignAudioAbort(err)) return;
                    const e = err as { name?: string; message?: string };
                    const code = e?.name || 'REPEAT_ERR';
                    emitAudioTilawahDiag(`PLAY_FAIL(${code})`, 'warn', {
                        code,
                        message: e?.message || `Repeat playback failed (${code})`,
                        host: getHostFromUrl(audio.currentSrc || audio.src),
                        reciterId: reciterIdRef.current || 'unknown',
                        platform: platformCapabilities.isNativeAndroid ? 'android' : 'web',
                        module: 'audio/quran-player',
                    });
                    const strings = getAudioReliabilityStrings();
                    setAudioError(strings.errorToast);
                    updateState({ isPlaying: false });
                    toast({ title: strings.errorToast, variant: 'destructive' });
                });
            } else {
                setSeekValue(0);
                updateState({ isPlaying: false, progress: 0 });
            }
        };
        const handleCanPlay = () => {
            if (!isManagedLoadRef.current) setIsAudioLoading(false);
        };
        const handleError = () => {
            if (isManagedLoadRef.current) return;
            if (!audio.getAttribute('src')) return;
            const src = audio.currentSrc || audio.src || '';
            if (!src.startsWith('blob:') && typeof navigator !== 'undefined' && navigator.onLine === false) {
                setIsAudioLoading(false);
                updateState({ isPlaying: false, isOfflineUnavailable: true });
                logHandledOfflineAudio(surahNumberRef.current, reciterIdRef.current);
                toast({ title: getOfflineAudioToastText() });
                return;
            }
            setIsAudioLoading(false);
            updateState({ isPlaying: false });
            logStructuredMediaError(audio, reciterIdRef.current, 'audio/quran-player');
            const strings = getAudioReliabilityStrings();
            setAudioError(strings.errorToast);
            toast({ title: strings.errorToast, variant: 'destructive' });
        };

        audio.addEventListener('timeupdate', handleTimeUpdate);
        audio.addEventListener('ended', handleEnded);
        audio.addEventListener('canplay', handleCanPlay);
        audio.addEventListener('error', handleError);

        return () => {
            audio.removeEventListener('timeupdate', handleTimeUpdate);
            audio.removeEventListener('ended', handleEnded);
            audio.removeEventListener('canplay', handleCanPlay);
            audio.removeEventListener('error', handleError);
        };
    }, []);

    // Media Session
    useEffect(() => {
        if (platformCapabilities.supportsMediaSession && surahName && reciter) {
            navigator.mediaSession.metadata = new MediaMetadata({
                title: surahName,
                artist: reciter.name,
                album: 'Quran Recitation',
                artwork: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }]
            });

            navigator.mediaSession.setActionHandler('play', resume);
            navigator.mediaSession.setActionHandler('pause', pause);

            return () => {
                navigator.mediaSession.setActionHandler('play', null);
                navigator.mediaSession.setActionHandler('pause', null);
            };
        }
    }, [surahName, reciter]);

    const filteredReciters = useMemo(() => {
        const q = reciterSearch.trim().toLowerCase();
        if (!q) return reciters;
        return reciters.filter((r) => r.name.toLowerCase().includes(q));
    }, [reciters, reciterSearch]);

    // Render nothing if no surah selected or if currently on Live Mecca
    if (!surahNumber || isLiveRoute) return <audio ref={audioRef} />;

    const togglePlayback = () => {
        if (isPlaying) {
            pause();
        } else if (audioError) {
            setRetryTrigger((c) => c + 1);
            updateState({ isPlaying: true });
        } else {
            resume();
        }
    };

    const handleRetry = () => {
        loadedTrackKeyRef.current = null;
        setAudioError(null);
        setRetryTrigger((c) => c + 1);
        updateState({ isPlaying: true });
    };

    const handleReciterChange = (id: string) => {
        const newReciter = reciters.find(r => r.id === id);
        if (newReciter) {
            const wasActive = isPlaying || isAudioLoading || audioError !== null;
            loadTokenRef.current++;
            isManagedLoadRef.current = false;
            loadedTrackKeyRef.current = null;
            resetAudioElement(audioRef.current);
            setAudioError(null);
            updateState({ reciter: newReciter, isPlaying: wasActive });
            localStorage.setItem(RECITER_STORAGE_KEY, id);
        }
    };

    // Mini Player (Floating Glass Pill)
    if (!isExpanded) {
        return (
            <>
                <audio ref={audioRef} data-managed-audio="true" />
                <div ref={miniPlayerRef} className="siraj-fixed-chrome fixed bottom-24 left-0 right-0 z-[100] px-4">
                    <Card className="w-full max-w-lg mx-auto bg-card border-border shadow-2xl rounded-full p-2 pr-4 flex items-center justify-between transition-transform duration-300 hover:scale-[1.02] animate-in slide-in-from-bottom border relative overflow-hidden">
                        {/* Progress bar in mini player */}
                        <div className="absolute left-4 right-4 bottom-2 h-1 bg-[var(--surface-2)] rounded-full">
                          <div
                            className="h-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2,var(--accent))] rounded-full transition-all duration-200 ease-linear"
                            style={{ width: duration > 0 ? `${Math.min(100, (seekValue / duration) * 100)}%` : "0%" }}
                          />
                        </div>

                        <div className="flex items-center gap-3 overflow-hidden flex-1 cursor-pointer" onClick={() => setIsExpanded(true)}>
                            {/* Left Thumbnail: Reciter Monogram & Wave Indicator (zero duplicate Play glyph) */}
                            <div
                                className="w-10 h-10 rounded-full bg-[var(--accent-soft)] flex flex-col items-center justify-center shrink-0 border border-[var(--border)] select-none"
                                aria-hidden="true"
                            >
                                {isPlaying ? (
                                    <span className="flex items-end gap-[2px] h-3.5 text-[var(--accent)]">
                                        <span className="w-[2.5px] h-2 rounded-full bg-current animate-pulse" />
                                        <span className="w-[2.5px] h-3.5 rounded-full bg-current animate-pulse" style={{ animationDelay: '120ms' }} />
                                        <span className="w-[2.5px] h-2.5 rounded-full bg-current animate-pulse" style={{ animationDelay: '240ms' }} />
                                    </span>
                                ) : (
                                    <span className="text-[11px] font-black tracking-tight text-[var(--accent-text)]">
                                        {getReciterMonogram(reciter?.name)}
                                    </span>
                                )}
                            </div>

                            <div className="min-w-0 pr-2">
                                <div className="flex items-center gap-1.5 mb-1">
                                    <p className="font-bold text-sm truncate leading-none text-[var(--text-primary)]">{surahName}</p>
                                    {isOfflineUnavailable && (
                                        <span data-testid="audio-offline-chip" className="shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-500 border border-amber-500/30 leading-none">
                                            Offline
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs truncate leading-none font-medium" style={{
                                    color: audioError
                                        ? 'var(--danger)'
                                        : isSlowNetwork
                                        ? 'var(--warning)'
                                        : 'var(--text-secondary)',
                                }}>
                                    {audioError
                                        ? audioError
                                        : isAudioLoading
                                        ? `${loadingElapsedSec}s${isSlowNetwork ? ` • ${audioStrings.slowCaption}` : ''}`
                                        : reciter?.name}
                                </p>
                            </div>
                        </div>

                        {/* Controls */}
                        <div className="flex items-center gap-1">
                            {/* Repeat/Loop Button - Mini */}
                            <Button
                                variant={isRepeating ? "default" : "ghost"}
                                size="icon"
                                className="h-8 w-8 rounded-full"
                                style={isRepeating ? { background: 'var(--accent)', color: 'var(--on-accent)' } : undefined}
                                onClick={() => setIsRepeating((prev) => !prev)}
                                title={isRepeating ? "Disable repeat" : "Enable repeat"}
                            >
                                <Repeat className="w-4 h-4" />
                            </Button>

                            <Button size="icon" variant="ghost" onClick={audioError ? handleRetry : togglePlayback} disabled={isLoading} className="text-[var(--text-primary)] hover:text-[var(--accent)] hover:bg-[var(--surface-2)] rounded-full w-9 h-9" aria-label={audioError ? audioStrings.retryLabel : isPlaying ? "Pause" : "Play"}>
                                {isLoading ? (
                                    <div className="w-4 h-4 border-2 border-[var(--accent)] border-t-transparent animate-spin rounded-full" />
                                ) : audioError ? (
                                    <RotateCcw className="w-4 h-4 text-[var(--danger)]" />
                                ) : isPlaying ? (
                                    <Pause className="w-4 h-4 fill-current" />
                                ) : (
                                    <Play className="w-4 h-4 fill-current ml-0.5" />
                                )}
                            </Button>

                            {/* Close/Stop Button */}
                            <Button size="icon" variant="ghost" onClick={() => { pause(); updateState({ surahNumber: null }); }} className="text-muted-foreground hover:text-destructive hover:bg-muted rounded-full w-8 h-8">
                                <X className="w-4 h-4" />
                            </Button>
                        </div>
                    </Card>
                </div>
            </>
        );
    }

    // Expanded Player (Popup Modal)
    return (
        <>
            <audio ref={audioRef} data-managed-audio="true" />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Quran Audio Player"
                className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center animate-in fade-in duration-200 p-4"
                onClick={() => setIsExpanded(false)}
            >
                <div
                    className="w-full max-w-md max-h-[90dvh] overflow-y-auto sheet-scroll-contain rounded-[24px] border border-[var(--border)] p-6 space-y-6 shadow-2xl transition-all"
                    style={{
                        background: 'linear-gradient(180deg, var(--surface) 0%, var(--surface-2) 100%)',
                        color: 'var(--text-primary)',
                        boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
                    }}
                    onClick={e => e.stopPropagation()}
                >
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                        <div className="min-w-0 flex-1 pr-2">
                            <h3 className="font-bold text-lg truncate leading-tight">{surahName}</h3>
                            <p className="text-xs text-[var(--accent-text)] font-semibold truncate mt-0.5">{reciter?.name}</p>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => setIsExpanded(false)} className="rounded-full hover:bg-muted shrink-0">
                            <ChevronDown className="w-5 h-5" />
                        </Button>
                    </div>

                    <div className="space-y-4">
                        {/* 1. Compact Illuminated Medallion (96px × 96px — Fits 800px Height Easily) */}
                        <div
                            style={{
                                width: '96px',
                                height: '96px',
                                margin: '0 auto 10px auto',
                                borderRadius: '50%',
                                background: 'radial-gradient(circle, var(--accent-soft) 0%, var(--bg-base) 75%)',
                                border: '1.5px solid var(--accent)',
                                boxShadow: '0 0 22px var(--accent-glow)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                position: 'relative',
                                overflow: 'hidden',
                                flexShrink: 0,
                            }}
                        >
                            {/* Rotating 8-Point Rub el Hizb Star Ring */}
                            <svg
                                viewBox="0 0 100 100"
                                className="absolute inset-0 w-full h-full pointer-events-none select-none"
                                style={{
                                    animation: 'spin 24s linear infinite',
                                    animationPlayState: isPlaying ? 'running' : 'paused',
                                    color: 'var(--accent)',
                                }}
                            >
                                <rect
                                    x="22"
                                    y="22"
                                    width="56"
                                    height="56"
                                    rx="2.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    opacity="0.55"
                                />
                                <rect
                                    x="22"
                                    y="22"
                                    width="56"
                                    height="56"
                                    rx="2.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    opacity="0.55"
                                    transform="rotate(45 50 50)"
                                />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r="39"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="0.8"
                                    strokeDasharray="2 3"
                                    opacity="0.4"
                                />
                            </svg>

                            {/* Center Arabic Surah Emblem */}
                            <span
                                className="relative z-10 font-bold select-none text-center"
                                style={{
                                    color: 'var(--accent-text)',
                                    fontSize: (surahNumber && quranService.getSurahInfo(surahNumber)?.name?.length || 0) > 8 ? '0.95rem' : '1.15rem',
                                    fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif",
                                    textShadow: '0 0 8px var(--accent-glow)',
                                    lineHeight: 1.1,
                                    padding: '0 6px',
                                    maxWidth: '82px',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {(surahNumber && quranService.getSurahInfo(surahNumber)?.name) || 'القرآن'}
                            </span>
                        </div>

                        {/* Themed Reciter Picker Trigger (replaces clipped dark system dropdown) */}
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Reciter</label>
                            <button
                                type="button"
                                onClick={() => {
                                    setReciterSearch("");
                                    setIsReciterPickerOpen(true);
                                }}
                                className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] flex items-center justify-between gap-2 text-left transition-colors hover:border-[var(--accent)]"
                            >
                                <span className="flex items-center gap-2 min-w-0 flex-1">
                                    <User className="w-4 h-4 shrink-0 text-[var(--accent-text)]" />
                                    <span className="text-sm font-medium truncate">
                                        {reciter?.name || "Select Reciter"}
                                    </span>
                                </span>
                                <ChevronDown className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" />
                            </button>
                        </div>

                        {/* 2. 20-Bar CSS Soundwave Visualizer (height: 20px) */}
                        <div className="space-y-1.5 pt-1">
                            <style>{`
                                @keyframes quranSoundwavePulse {
                                    0% { transform: scaleY(0.25); }
                                    100% { transform: scaleY(1); }
                                }
                            `}</style>
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '3px',
                                    height: '20px',
                                    margin: '6px 0',
                                }}
                                aria-hidden="true"
                            >
                                {Array.from({ length: 20 }).map((_, i) => {
                                    const progressPct = duration > 0 ? (seekValue / duration) * 100 : 0;
                                    const isFilled = (i / 19) * 100 <= progressPct;
                                    const baseScales = [0.4, 0.7, 0.5, 0.9, 0.6, 1.0, 0.75, 0.45, 0.85, 0.55, 0.95, 0.65, 0.8, 0.5, 0.9, 0.7, 0.4, 0.85, 0.6, 0.35];

                                    return (
                                        <span
                                            key={i}
                                            style={{
                                                width: '3px',
                                                height: '100%',
                                                borderRadius: '999px',
                                                background: isFilled ? 'var(--accent)' : 'var(--surface-2)',
                                                boxShadow: isFilled ? '0 0 6px var(--accent-glow)' : 'none',
                                                transformOrigin: 'bottom',
                                                transform: isPlaying ? undefined : `scaleY(${baseScales[i]})`,
                                                animation: isPlaying ? `quranSoundwavePulse ${0.8 + (i % 5) * 0.15}s ease-in-out infinite alternate` : 'none',
                                                animationDelay: `${(i * 0.06).toFixed(2)}s`,
                                                transition: 'background 0.2s ease',
                                            }}
                                        />
                                    );
                                })}
                            </div>

                            {/* Scrubber Progress Slider */}
                            <Slider
                                value={[seekValue]}
                                max={duration || 100}
                                onValueChange={([v]) => {
                                    setSeekValue(v);
                                    if (audioRef.current) audioRef.current.currentTime = v;
                                    setProgress(v);
                                }}
                                className="cursor-pointer"
                            />
                            <div className="flex justify-between text-xs font-mono text-muted-foreground pt-0.5">
                                <span>{formatTime(seekValue)}</span>
                                <span>{formatTime(duration)}</span>
                            </div>
                        </div>

                        {/* Controls */}
                        <div className="flex items-center justify-center gap-4 pt-2">
                            {/* Repeat/Loop Button */}
                            <Button
                                variant={isRepeating ? "default" : "outline"}
                                size="icon"
                                className="h-10 w-10 rounded-full"
                                onClick={() => setIsRepeating((prev) => !prev)}
                                title={isRepeating ? "Disable repeat" : "Enable repeat"}
                            >
                                <Repeat className="w-5 h-5" />
                            </Button>

                            <Button variant="outline" size="icon" className="h-10 w-10 rounded-full" onClick={() => {
                                if (audioRef.current) audioRef.current.currentTime -= 10;
                            }}>
                                <SkipBack className="w-5 h-5" />
                            </Button>

                            <Button
                                size="icon"
                                className="h-16 w-16 rounded-full shadow-lg hover:scale-105 transition-transform border-0 flex flex-col items-center justify-center"
                                style={{
                                    background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-2, var(--accent)) 100%)',
                                    color: 'var(--on-accent)',
                                    boxShadow: '0 6px 20px var(--accent-glow)',
                                }}
                                onClick={audioError ? handleRetry : togglePlayback}
                                disabled={isLoading}
                                aria-label={audioError ? audioStrings.retryLabel : isPlaying ? "Pause" : "Play"}
                            >
                                {isLoading ? (
                                    <div className="flex flex-col items-center leading-none">
                                        <div className="w-5 h-5 border-2 border-[var(--on-accent)] border-t-transparent animate-spin rounded-full" />
                                        <span className="text-[10px] font-mono font-bold mt-1">{loadingElapsedSec}s</span>
                                    </div>
                                ) : audioError ? (
                                    <RotateCcw className="w-6 h-6" />
                                ) : isPlaying ? (
                                    <Pause className="w-8 h-8 fill-current" />
                                ) : (
                                    <Play className="w-8 h-8 ml-1 fill-current" />
                                )}
                            </Button>

                            <Button variant="outline" size="icon" className="h-10 w-10 rounded-full" onClick={() => {
                                if (audioRef.current) audioRef.current.currentTime += 10;
                            }}>
                                <SkipForward className="w-5 h-5" />
                            </Button>
                        </div>

                        {isAudioLoading && (
                            <div className="flex items-center justify-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]" style={{ color: isSlowNetwork ? 'var(--warning)' : 'var(--text-secondary)' }}>
                                <span className="font-mono">{loadingElapsedSec}s</span>
                                {isSlowNetwork && <span>• {audioStrings.slowCaption}</span>}
                            </div>
                        )}

                        {audioError && !isAudioLoading && (
                            <div className="p-3 rounded-2xl border border-[var(--danger)] bg-[var(--surface-2)] flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <AlertCircle className="w-4 h-4 shrink-0 text-[var(--danger)]" />
                                    <span className="text-xs font-semibold text-[var(--text-primary)] leading-snug">{audioError}</span>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleRetry}
                                    className="h-8 px-3 rounded-xl text-xs font-bold shrink-0 gap-1"
                                    style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>{audioStrings.retryLabel}</span>
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {isReciterPickerOpen && typeof document !== 'undefined' && createPortal(
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Choose Reciter"
                    className="fixed inset-0 flex items-start sm:items-center justify-center p-2 sm:p-4"
                    style={{
                        zIndex: 99999,
                        background: 'rgba(0, 0, 0, 0.72)',
                        paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))',
                    }}
                    onClick={() => setIsReciterPickerOpen(false)}
                >
                    <div
                        className="w-full max-w-[calc(100vw-16px)] sm:max-w-md rounded-2xl border border-[var(--border)] shadow-2xl flex flex-col overflow-hidden"
                        style={{
                            maxHeight: reciterModalViewportH
                                ? `${Math.max(240, reciterModalViewportH - 24)}px`
                                : '78dvh',
                            background: 'var(--surface)',
                            color: 'var(--text-primary)',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] shrink-0">
                            <div className="min-w-0">
                                <h4 className="text-sm font-bold text-[var(--text-primary)]">Select Reciter</h4>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                    {filteredReciters.length} of {reciters.length} reciters
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsReciterPickerOpen(false)}
                                aria-label="Close reciter picker"
                                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-3 border-b border-[var(--border)] shrink-0">
                            <div className="relative">
                                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={reciterSearch}
                                    onChange={(e) => setReciterSearch(e.target.value)}
                                    placeholder="Search reciter or riwayah..."
                                    autoFocus
                                    className="w-full h-10 pl-9 pr-9 rounded-xl text-sm border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:border-[var(--accent)]"
                                />
                                {reciterSearch && (
                                    <button
                                        type="button"
                                        onClick={() => setReciterSearch("")}
                                        aria-label="Clear reciter search"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface)]"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div
                            ref={reciterScrollRef}
                            className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 sheet-scroll-contain"
                            style={{ overscrollBehavior: 'contain', touchAction: 'pan-y' }}
                        >
                            {filteredReciters.length === 0 ? (
                                <p className="text-center text-xs text-[var(--text-secondary)] py-8">
                                    No reciters match "{reciterSearch}".
                                </p>
                            ) : (
                                filteredReciters.map((r) => {
                                    const selected = reciter?.id === r.id;
                                    return (
                                        <button
                                            key={r.id}
                                            type="button"
                                            onClick={() => {
                                                handleReciterChange(r.id);
                                                setIsReciterPickerOpen(false);
                                            }}
                                            className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left border transition-colors"
                                            style={selected ? {
                                                background: 'var(--accent-soft)',
                                                borderColor: 'var(--accent)',
                                                color: 'var(--text-primary)',
                                            } : {
                                                background: 'transparent',
                                                borderColor: 'transparent',
                                                color: 'var(--text-primary)',
                                            }}
                                        >
                                            <span className="text-xs sm:text-sm font-medium leading-snug line-clamp-2 break-words flex-1 min-w-0">
                                                {r.name}
                                            </span>
                                            {selected && (
                                                <Check className="w-4 h-4 shrink-0 text-[var(--accent-text)]" />
                                            )}
                                        </button>
                                    );
                                })
                            )}
                        </div>

                        {/* Sticky Keyboard-Safe Transport Controls */}
                        <div
                            data-testid="reciter-modal-transport"
                            className="px-3 py-2 border-t border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between gap-2 shrink-0"
                        >
                            <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate min-w-0 flex-1">
                                {surahName || 'Quran Player'}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-8 w-8 rounded-full"
                                    aria-label="Rewind 10 seconds"
                                    onClick={() => {
                                        if (audioRef.current) audioRef.current.currentTime -= 10;
                                    }}
                                >
                                    <SkipBack className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                    type="button"
                                    size="icon"
                                    className="h-9 w-9 rounded-full border-0"
                                    aria-label={isPlaying ? "Pause" : "Play"}
                                    style={{
                                        background: 'var(--accent)',
                                        color: 'var(--on-accent)',
                                    }}
                                    onClick={togglePlayback}
                                    disabled={isLoading}
                                >
                                    {isLoading ? (
                                        <div className="w-4 h-4 border-2 border-[var(--on-accent)] border-t-transparent animate-spin rounded-full" />
                                    ) : isPlaying ? (
                                        <Pause className="w-4 h-4 fill-current" />
                                    ) : (
                                        <Play className="w-4 h-4 ml-0.5 fill-current" />
                                    )}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-8 w-8 rounded-full"
                                    aria-label="Forward 10 seconds"
                                    onClick={() => {
                                        if (audioRef.current) audioRef.current.currentTime += 10;
                                    }}
                                >
                                    <SkipForward className="w-3.5 h-3.5" />
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
