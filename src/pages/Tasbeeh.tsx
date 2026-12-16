import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { createPortal } from "react-dom";
import { useToast } from "@/hooks/use-toast";
import {
  SALAWAT_DHIKR_ID,
  SALAWAT_DHIKR_PRESET,
  JUMUAH_DUROOD_GOAL,
} from "@/data/tasbeeh-dhikr";
import {
  getJumuahWindowState,
  loadJumuahSunnahState,
  incrementJumuahDuroodCount,
  resetJumuahDuroodCount,
  reconcileStaleJumuahStorage,
  subscribeJumuahSunnah,
  getJumuahSunnahCopy,
} from "@/lib/jumuah-sunnah";
import {
  RotateCcw, History, ChevronLeft, ChevronRight, ChevronDown,
  Volume2, VolumeX, Smartphone, Lock, Unlock, Maximize2, Minimize2,
  Play, Pause, Moon, Link2, ArrowLeft, ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTasbeehTotal, addTasbeehEntry } from "@/lib/storage";
import { motion, AnimatePresence } from "framer-motion";
import { PageTransition } from "@/components/PageTransition";
import { AppBar } from "@/components/AppBar";
import { useLanguage } from "@/contexts/LanguageContext-new";
import { useSettings } from "@/contexts/SettingsContext";
import { TASBEEH_I18N } from "@/lib/home-prayer-i18n";
import { TasbeehZenOverlay } from "@/components/TasbeehZenOverlay";
import { useFadeThroughSwitch } from "@/hooks/useFadeThroughSwitch";
import { TasbeehDhikrSheet, type CustomDhikrConfig } from "@/components/TasbeehDhikrSheet";
import { useModalScrollLock } from "@/hooks/useModalScrollLock";

export interface ChainStep {
  id: number;
  label: string;
  transliteration: string;
  translation: string;
  target: number;
}

export const SUNNAH_CHAIN_STEPS: ChainStep[] = [
  {
    id: 1,
    label: "سُبْحَانَ اللَّهِ",
    transliteration: "SubhanAllah",
    translation: "Glory be to Allah",
    target: 33,
  },
  {
    id: 2,
    label: "ٱلْحَمْدُ لِلَّٰهِ",
    transliteration: "Alhamdulillah",
    translation: "Praise be to Allah",
    target: 33,
  },
  {
    id: 3,
    label: "اللَّٰهُ أَكْبَرُ",
    transliteration: "Allahu Akbar",
    translation: "Allah is the Greatest",
    target: 33,
  },
  {
    id: 4,
    label: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
    transliteration: "LA ILAHA ILLALLAHU WAHDAHU LA SHARIKA LAHU, LAHUL-MULKU WA LAHUL-HAMDU WA HUWA 'ALA KULLI SHAY'IN QADIR",
    translation: "None has the right to be worshipped but Allah alone (100th Seal of Tawheed)",
    target: 1,
  },
  {
    id: 5,
    label: "أَسْتَغْفِرُ ٱللَّٰهَ",
    transliteration: "Astaghfirullah",
    translation: "I seek forgiveness from Allah",
    target: 100,
  },
  {
    id: 6,
    label: "اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ النَّبِيِّ الْأُمِّيِّ وَعَلَىٰ آلِهِ وَسَلِّمْ تَسْلِيمًا",
    transliteration: "ALLAHUMMA SALLI 'ALA MUHAMMADIN NABIYYIL UMMIYYI WA 'ALA ALIHI WA SALLIM TASLEEMA",
    translation: "O Allah, send blessings and peace upon Muhammad, the Unlettered Prophet, and upon his family",
    target: 10,
  },
];

const NEXT_CHAIN_PREVIEWS = [
  "Alhamdulillah ×33",
  "Allahu Akbar ×33",
  "Tawheed Seal ×1",
  "Astaghfirullah ×100",
  "Durood Shareef ×10",
  "Set 1 • SubhanAllah",
];

const CUSTOM_DHIKR_STORAGE_KEY = "siraj-custom-tasbeeh-dhikr";

const DHIKR_OPTIONS = [
  { value: "subhanallah", label: "سُبْحَانَ اللَّهِ", transliteration: "SubhanAllah", translation: "Glory be to Allah", target: 33 },
  { value: "alhamdulillah", label: "ٱلْحَمْدُ لِلَّٰهِ", transliteration: "Alhamdulillah", translation: "Praise be to Allah", target: 33 },
  { value: "allahuakbar", label: "اللَّٰهُ أَكْبَرُ", transliteration: "Allahu Akbar", translation: "Allah is the Greatest", target: 33 },
  { value: "lailahaillallah", label: "لَا إِلَٰهَ إِلَّا ٱللَّٰهُ", transliteration: "La ilaha illallah", translation: "None has the right to be worshipped but Allah", target: 100 },
  { value: "astagfirullah", label: "أَسْتَغْفِرُ ٱللَّٰهَ", transliteration: "Astagfirullah", translation: "I seek forgiveness from Allah", target: 100 },
  SALAWAT_DHIKR_PRESET,
  { value: "hawqala", label: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ", transliteration: "LA HAWLA WA LA QUWWATA ILLA BILLAHIL 'ALIYYIL 'AZIM", translation: "There is no power nor strength except with Allah, the Most High, the Most Great", target: 33 },
];

const GOAL_OPTIONS = [33, 80, 100, 1000, Infinity];

type FeedbackMode = 'all' | 'vibrate' | 'silent';

const Tasbeeh = () => {
  const { t, language, isRTL } = useLanguage();
  const { animationEnabled } = useSettings();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const searchKey = searchParams.toString();
  const dhikrParam = searchParams.get("dhikr");
  const goalParam = searchParams.get("goal");
  const sourceParam = searchParams.get("source");
  const isJumuahSource = sourceParam === "jumuah";
  const tasbeehPack = TASBEEH_I18N[language] || TASBEEH_I18N.en;
  const jumuahCopy = getJumuahSunnahCopy(language);

  const [jumuahRevision, setJumuahRevision] = useState(0);
  useEffect(() => subscribeJumuahSunnah(() => setJumuahRevision((r) => r + 1)), []);
  const jumuahWindow = useMemo(() => {
    void jumuahRevision;
    return getJumuahWindowState();
  }, [jumuahRevision]);

  const [selectedDhikr, setSelectedDhikr] = useState(() => {
    if (dhikrParam && DHIKR_OPTIONS.some((d) => d.value === dhikrParam)) {
      return dhikrParam;
    }
    return DHIKR_OPTIONS[0].value;
  });

  const initialCount = (() => {
    const startDhikr =
      dhikrParam && DHIKR_OPTIONS.some((d) => d.value === dhikrParam)
        ? dhikrParam
        : DHIKR_OPTIONS[0].value;
    const active = startDhikr === SALAWAT_DHIKR_ID && (isJumuahSource || jumuahWindow.isActive);
    return active ? loadJumuahSunnahState(jumuahWindow.fridayDate).duroodCount : 0;
  })();

  const [count, setCount] = useState(initialCount);
  const countRef = useRef(initialCount);
  const [totalCount, setTotalCount] = useState(0);
  const [customDhikr, setCustomDhikr] = useState<CustomDhikrConfig | null>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_DHIKR_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CustomDhikrConfig;
      if (parsed && parsed.label && parsed.transliteration) {
        return {
          label: parsed.label,
          transliteration: parsed.transliteration,
          target: typeof parsed.target === "number" && parsed.target > 0 ? parsed.target : 33,
        };
      }
      return null;
    } catch {
      return null;
    }
  });
  const [dhikrSheetOpen, setDhikrSheetOpen] = useState(false);
  const [showResetDialog, setShowResetDialog] = useState(false);
  useModalScrollLock(showResetDialog);
  const [targetGoal, setTargetGoal] = useState<number>(() => {
    const parsed = goalParam ? parseInt(goalParam, 10) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 33;
  });
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [feedbackMode, setFeedbackMode] = useState<FeedbackMode>('all');
  const [isAutoCounting, setIsAutoCounting] = useState(false);
  const [autoPace, setAutoPace] = useState(2.0); // seconds: 1.5, 2.0, 2.5
  const [zenMode, setZenMode] = useState(false);
  const {
    phaseClassName: dhikrPhaseClassName,
    switchKey: dhikrSwitchKey,
    isScrimVisible: isDhikrScrimVisible,
    triggerSwitch: triggerDhikrSwitch,
  } = useFadeThroughSwitch();
  const [isChainMode, setIsChainMode] = useState(false);
  const [chainStepIndex, setChainStepIndex] = useState(0);

  const autoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activeChainStep = SUNNAH_CHAIN_STEPS[chainStepIndex];

  const currentDhikr = useMemo(() => {
    if (isChainMode) {
      return {
        value: `chain-${activeChainStep.id}`,
        label: activeChainStep.label,
        transliteration: activeChainStep.transliteration,
        translation: activeChainStep.translation,
      };
    }
    if (selectedDhikr === "custom" && customDhikr) {
      return {
        value: "custom",
        label: customDhikr.label,
        transliteration: customDhikr.transliteration,
        translation: "Custom Dhikr",
      };
    }
    return DHIKR_OPTIONS.find(d => d.value === selectedDhikr) || DHIKR_OPTIONS[0];
  }, [isChainMode, activeChainStep, selectedDhikr, customDhikr]);

  const currentIndex = useMemo(() => {
    if (selectedDhikr === "custom" && customDhikr) return DHIKR_OPTIONS.length;
    const idx = DHIKR_OPTIONS.findIndex(d => d.value === selectedDhikr);
    return idx >= 0 ? idx : 0;
  }, [selectedDhikr, customDhikr]);

  const label = currentDhikr.transliteration;

  // Initialize total from storage and reconcile stale Friday storage when active
  useEffect(() => {
    setTotalCount(getTasbeehTotal());
    if (!jumuahWindow.isPreview) {
      reconcileStaleJumuahStorage(jumuahWindow.fridayDate);
    }
  }, [jumuahWindow.fridayDate, jumuahWindow.isPreview]);

  // Sync deep-link query params when search changes without overriding manual goal cycling
  const prevSearchKeyRef = useRef(searchKey);
  useEffect(() => {
    if (prevSearchKeyRef.current === searchKey) return;
    prevSearchKeyRef.current = searchKey;
    const latestWin = getJumuahWindowState();
    const isValidDhikr = dhikrParam && DHIKR_OPTIONS.some((d) => d.value === dhikrParam);
    if (isValidDhikr) {
      setIsChainMode(false);
      setSelectedDhikr(dhikrParam);
      if (dhikrParam === SALAWAT_DHIKR_ID && (isJumuahSource || latestWin.isActive)) {
        const saved = loadJumuahSunnahState(latestWin.fridayDate).duroodCount;
        countRef.current = saved;
        setCount(saved);
      } else {
        countRef.current = 0;
        setCount(0);
      }
    }
    if (goalParam) {
      const parsed = parseInt(goalParam, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        setTargetGoal(parsed);
      }
    }
  }, [searchKey, dhikrParam, goalParam, isJumuahSource]);

  // Session timer that ticks cleanly while page is open
  useEffect(() => {
    const timer = setInterval(() => {
      setSessionSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format session time as MM:SS
  const formattedSessionTime = useMemo(() => {
    const m = Math.floor(sessionSeconds / 60);
    const s = sessionSeconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, [sessionSeconds]);

  // Audio click synthesizer (zero dependencies, 0 latency, 100% offline)
  const playAudioClick = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.035);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.035);
      setTimeout(() => {
        try { ctx.close(); } catch {
          // ignore audio context close error
        }
      }, 120);
    } catch {
      // Audio context guard
    }
  }, []);

  // Enhanced haptic feedback patterns
  const triggerHapticFeedback = useCallback((type: 'increment' | 'milestone' | 'reset' | 'select' = 'increment') => {
    if (!('vibrate' in navigator)) return;
    try {
      switch (type) {
        case 'increment':
          navigator.vibrate(8);
          break;
        case 'milestone':
          navigator.vibrate([10, 50, 10]);
          break;
        case 'reset':
          navigator.vibrate([15, 30, 15, 30, 15]);
          break;
        case 'select':
          navigator.vibrate(5);
          break;
      }
    } catch {
      // Vibration error guard
    }
  }, []);

  const isJumuahDuroodActive =
    !isChainMode &&
    selectedDhikr === SALAWAT_DHIKR_ID &&
    (isJumuahSource || jumuahWindow.isActive);

  // Core increment logic
  const handleIncrement = useCallback(() => {
    const target = isChainMode ? SUNNAH_CHAIN_STEPS[chainStepIndex].target : targetGoal;
    const activeLabel = isChainMode ? SUNNAH_CHAIN_STEPS[chainStepIndex].transliteration : label;

    if (isJumuahDuroodActive) {
      const latestWin = getJumuahWindowState();
      const { state: nextJumuah, justCompletedGoal } = incrementJumuahDuroodCount(
        latestWin.fridayDate,
        JUMUAH_DUROOD_GOAL
      );
      const newCount = nextJumuah.duroodCount;
      countRef.current = newCount;
      setCount(newCount);

      addTasbeehEntry(activeLabel);
      setTotalCount(getTasbeehTotal());

      if (justCompletedGoal) {
        toast({
          title: jumuahCopy.duroodCompleteToastTitle,
          description: jumuahCopy.duroodCompleteToastDesc,
          duration: 4500,
        });
        if (feedbackMode === 'all' || feedbackMode === 'vibrate') {
          triggerHapticFeedback('milestone');
        }
        if (feedbackMode === 'all') {
          playAudioClick();
        }
        return;
      }

      if (feedbackMode === 'all' || feedbackMode === 'vibrate') {
        const goalNum = target === Infinity ? 100 : target;
        if (
          newCount === 33 ||
          newCount === 80 ||
          newCount === 99 ||
          newCount === 100 ||
          (newCount % goalNum === 0 && newCount > 0)
        ) {
          triggerHapticFeedback('milestone');
        } else {
          triggerHapticFeedback('increment');
        }
      }
      if (feedbackMode === 'all') {
        playAudioClick();
      }
      return;
    }

    const newCount = countRef.current + 1;
    countRef.current = newCount;
    setCount(newCount);

    addTasbeehEntry(activeLabel);
    setTotalCount(getTasbeehTotal());

    if (isChainMode && newCount >= target) {
      triggerHapticFeedback('milestone');
      if (feedbackMode === 'all') {
        playAudioClick();
      }
      setTimeout(() => {
        triggerDhikrSwitch(() => {
          setChainStepIndex(prevStep => (prevStep + 1) % SUNNAH_CHAIN_STEPS.length);
          countRef.current = 0;
          setCount(0);
        });
      }, 180);
      return;
    }

    // Feedback
    if (feedbackMode === 'all' || feedbackMode === 'vibrate') {
      const goalNum = target === Infinity ? 100 : target;
      if (
        newCount === 33 ||
        newCount === 80 ||
        newCount === 99 ||
        newCount === 100 ||
        (newCount % goalNum === 0 && newCount > 0)
      ) {
        triggerHapticFeedback('milestone');
      } else {
        triggerHapticFeedback('increment');
      }
    }
    if (feedbackMode === 'all') {
      playAudioClick();
    }
  }, [
    chainStepIndex,
    feedbackMode,
    isChainMode,
    isJumuahDuroodActive,
    jumuahCopy.duroodCompleteToastDesc,
    jumuahCopy.duroodCompleteToastTitle,
    label,
    playAudioClick,
    targetGoal,
    toast,
    triggerHapticFeedback,
  ]);

  // Keep a stable ref for auto counter updated every render
  const latestIncrementRef = useRef(handleIncrement);
  latestIncrementRef.current = handleIncrement;

  // Hands-free rhythmic auto counter timer
  useEffect(() => {
    if (isAutoCounting) {
      autoIntervalRef.current = setInterval(() => {
        latestIncrementRef.current();
      }, autoPace * 1000);
    } else {
      if (autoIntervalRef.current) {
        clearInterval(autoIntervalRef.current);
        autoIntervalRef.current = null;
      }
    }
    return () => {
      if (autoIntervalRef.current) {
        clearInterval(autoIntervalRef.current);
        autoIntervalRef.current = null;
      }
    };
  }, [isAutoCounting, autoPace]);

  // Stop auto counter on unmount or when locked
  useEffect(() => {
    if (isLocked && isAutoCounting) {
      setIsAutoCounting(false);
    }
  }, [isLocked, isAutoCounting]);

  // Close reset dialog on Escape
  useEffect(() => {
    if (!showResetDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setShowResetDialog(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showResetDialog]);

  const confirmReset = () => {
    if (isJumuahDuroodActive) {
      resetJumuahDuroodCount(getJumuahWindowState().fridayDate);
    }
    countRef.current = 0;
    setCount(0);
    triggerHapticFeedback('reset');
    setShowResetDialog(false);
  };

  const applySelectedDhikr = (value: string) => {
    setSelectedDhikr(value);
    if (value === "custom" && customDhikr) {
      setTargetGoal(customDhikr.target);
    }
    const latestWin = getJumuahWindowState();
    if (value === SALAWAT_DHIKR_ID && (isJumuahSource || latestWin.isActive)) {
      const saved = loadJumuahSunnahState(latestWin.fridayDate).duroodCount;
      countRef.current = saved;
      setCount(saved);
    } else {
      countRef.current = 0;
      setCount(0);
    }
  };

  const handleDhikrChange = (value: string) => {
    if (isLocked) return;
    setIsAutoCounting(false);
    triggerDhikrSwitch(() => {
      applySelectedDhikr(value);
    });
    triggerHapticFeedback('select');
  };

  const handleSaveCustomDhikr = (config: CustomDhikrConfig) => {
    setCustomDhikr(config);
    try {
      localStorage.setItem(CUSTOM_DHIKR_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Storage fallback
    }
    setIsAutoCounting(false);
    triggerDhikrSwitch(() => {
      setSelectedDhikr("custom");
      setTargetGoal(config.target);
      countRef.current = 0;
      setCount(0);
    });
    triggerHapticFeedback('select');
  };

  const handlePrevDhikr = () => {
    if (isLocked) return;
    setIsAutoCounting(false);
    const idx = DHIKR_OPTIONS.findIndex(d => d.value === selectedDhikr);
    const prevIdx = (idx - 1 + DHIKR_OPTIONS.length) % DHIKR_OPTIONS.length;
    triggerDhikrSwitch(() => {
      applySelectedDhikr(DHIKR_OPTIONS[prevIdx].value);
    });
    triggerHapticFeedback('select');
  };

  const handleNextDhikr = () => {
    if (isLocked) return;
    setIsAutoCounting(false);
    const idx = DHIKR_OPTIONS.findIndex(d => d.value === selectedDhikr);
    const nextIdx = (idx + 1) % DHIKR_OPTIONS.length;
    triggerDhikrSwitch(() => {
      applySelectedDhikr(DHIKR_OPTIONS[nextIdx].value);
    });
    triggerHapticFeedback('select');
  };

  const handlePrevChain = () => {
    if (isLocked) return;
    triggerDhikrSwitch(() => {
      setChainStepIndex(prev => (prev - 1 + SUNNAH_CHAIN_STEPS.length) % SUNNAH_CHAIN_STEPS.length);
      countRef.current = 0;
      setCount(0);
    });
    triggerHapticFeedback('select');
  };

  const handleNextChain = () => {
    if (isLocked) return;
    triggerDhikrSwitch(() => {
      setChainStepIndex(prev => (prev + 1) % SUNNAH_CHAIN_STEPS.length);
      countRef.current = 0;
      setCount(0);
    });
    triggerHapticFeedback('select');
  };

  const cycleGoal = () => {
    if (isLocked) return;
    const currentIdx = GOAL_OPTIONS.indexOf(targetGoal);
    const nextIdx = (currentIdx + 1) % GOAL_OPTIONS.length;
    setTargetGoal(GOAL_OPTIONS[nextIdx]);
    triggerHapticFeedback('select');
  };

  const cycleFeedbackMode = () => {
    if (feedbackMode === 'all') setFeedbackMode('vibrate');
    else if (feedbackMode === 'vibrate') setFeedbackMode('silent');
    else setFeedbackMode('all');
    triggerHapticFeedback('select');
  };

  const toggleAutoCounter = () => {
    if (isLocked) return;
    setIsAutoCounting(prev => !prev);
    triggerHapticFeedback('select');
  };

  const cycleAutoPace = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLocked) return;
    if (autoPace === 1.5) setAutoPace(2.0);
    else if (autoPace === 2.0) setAutoPace(2.5);
    else setAutoPace(1.5);
    triggerHapticFeedback('select');
  };

  const toggleLock = () => {
    setIsLocked(prev => !prev);
    triggerHapticFeedback('select');
  };

  const toggleFullscreen = () => {
    setIsFullscreen(prev => !prev);
    triggerHapticFeedback('select');
  };

  const toggleZenMode = () => {
    setZenMode(prev => !prev);
    triggerHapticFeedback('select');
  };

  const effectiveTargetGoal = isChainMode ? SUNNAH_CHAIN_STEPS[chainStepIndex].target : targetGoal;

  // Progress percentage calculation
  const progress = useMemo(() => {
    if (effectiveTargetGoal === Infinity) {
      return Math.min(100, Math.round(((count % 100) / 100) * 100));
    }
    const lap = count % effectiveTargetGoal;
    if (count > 0 && lap === 0) return 100;
    return Math.min(100, Math.round((lap / effectiveTargetGoal) * 100));
  }, [count, effectiveTargetGoal]);

  // Completed rounds (Set #)
  const currentGoalNum = effectiveTargetGoal === Infinity ? 33 : effectiveTargetGoal;
  const setNumber = isChainMode ? chainStepIndex + 1 : Math.floor(count / currentGoalNum) + 1;

  // 3D Gemstone beads coordinates along quadratic curve M 15 28 Q 180 10 345 28
  const beadsData = useMemo(() => {
    const totalBeads = 7;
    const shift = count % totalBeads;
    return Array.from({ length: totalBeads }, (_, i) => {
      const frac = ((i + shift) % totalBeads) / (totalBeads - 1);
      const t = 0.08 + 0.84 * frac;
      const cx = (1 - t) * (1 - t) * 15 + 2 * (1 - t) * t * 180 + t * t * 345;
      const cy = (1 - t) * (1 - t) * 28 + 2 * (1 - t) * t * 10 + t * t * 28;
      const isLead = i === shift;
      return { id: i, cx, cy, isLead };
    });
  }, [count]);

  return (
    <PageTransition>
      <div
        data-tasbeeh-fullscreen={isFullscreen ? "true" : "false"}
        className={`min-h-screen pb-4 transition-all select-none relative z-10 ${isFullscreen ? 'fixed inset-0 z-40 overflow-y-auto safe-top' : ''}`}
        style={{
          background: 'transparent',
          color: 'var(--text-primary)',
          paddingTop: isFullscreen ? 'max(env(safe-area-inset-top, 0px), var(--safe-top, 34px))' : undefined,
          paddingBottom: isFullscreen ? '112px' : '96px',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
        }}
      >
        {!isFullscreen && <AppBar title={t('digitalTasbeeh')} showBack />}

        <div className="max-w-md mx-auto px-4 pt-2.5 sm:pt-4 space-y-2.5">

          {/* 1. Top Instrument Status Bar */}
          <div
            data-testid="tasbeeh-top-chip-row"
            className="flex items-center justify-between gap-1.5 flex-wrap"
          >
            {/* Left pills: Set # & Session Timer */}
            <div className="flex items-center gap-1.5">
              <div
                className="px-3 py-1 rounded-full text-xs font-bold select-none"
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                {tasbeehPack.set}: <span style={{ color: 'var(--accent-text)' }}>{setNumber}</span>
              </div>

              <div
                className="flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold tabular-nums select-none"
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>⏱</span>
                <span>{formattedSessionTime}</span>
              </div>
            </div>

            {/* Right pills: Touch Lock & Fullscreen & Zen */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleLock}
                className="flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-transform active:scale-95 select-none"
                style={{
                  background: isLocked ? 'var(--accent-soft)' : 'var(--surface-2)',
                  border: `1px solid ${isLocked ? 'var(--accent)' : 'var(--border)'}`,
                  color: isLocked ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
                title={isLocked ? "Touch is locked to prevent accidental taps" : "Lock screen controls"}
              >
                {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                <span>{isLocked ? tasbeehPack.locked : tasbeehPack.lock}</span>
              </button>

              <button
                type="button"
                data-testid="tasbeeh-fullscreen-toggle"
                onClick={toggleFullscreen}
                className="flex items-center justify-center w-8 h-8 rounded-full transition-transform active:scale-95"
                style={{
                  background: isFullscreen ? 'var(--accent-soft)' : 'var(--surface-2)',
                  border: `1px solid ${isFullscreen ? 'var(--accent)' : 'var(--border)'}`,
                  color: isFullscreen ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Mode"}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={toggleZenMode}
                className="flex items-center justify-center w-8 h-8 rounded-full transition-transform active:scale-95"
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--accent-text)',
                }}
                title="Zen Mode"
              >
                <Moon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Mode Switcher Pill: ⛓ Sunnah Chain (Set X of 6) */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                if (isLocked) return;
                setIsAutoCounting(false);
                triggerDhikrSwitch(() => {
                  const nextChain = !isChainMode;
                  setIsChainMode(nextChain);
                  if (!nextChain && selectedDhikr === SALAWAT_DHIKR_ID && (isJumuahSource || jumuahWindow.isActive)) {
                    const saved = loadJumuahSunnahState(jumuahWindow.fridayDate).duroodCount;
                    countRef.current = saved;
                    setCount(saved);
                  } else {
                    countRef.current = 0;
                    setCount(0);
                  }
                });
                triggerHapticFeedback('select');
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 border shadow-sm"
              style={{
                background: isChainMode ? 'var(--accent-soft)' : 'var(--surface-2)',
                borderColor: isChainMode ? 'var(--accent)' : 'var(--border)',
                color: isChainMode ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{isChainMode ? `${tasbeehPack.sunnahChainOn} (${chainStepIndex + 1}/6)` : tasbeehPack.sunnahChainMode}</span>
            </button>
          </div>

          {/* 2. Luminous Vocalized Dhikr Stage & Inline Goal Progress Bar */}
          <div
            className="relative overflow-hidden rounded-3xl border select-none"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: '0 12px 30px rgba(0,0,0,0.45), inset 0 1px 0 var(--card-sheen-line, var(--card-sheen))',
              position: 'relative',
              padding: '12px 16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            {/* Ambient radial glow */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: 'radial-gradient(circle at 50% 0%, var(--accent-soft), transparent 70%)',
              }}
            />

            {/* Top Selector Bar: Chain Step or Freeflow Carousel */}
            {isChainMode ? (
              <div
                className="relative z-10 flex items-center justify-between w-full mb-1.5"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                }}
              >
                <button
                  type="button"
                  disabled={isLocked || chainStepIndex === 0}
                  onClick={handlePrevChain}
                  aria-label="Previous Chain Step"
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-95 disabled:opacity-30 cursor-pointer shrink-0"
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div
                  className="px-3 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1.5"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span>{tasbeehPack.setOfTarget.replace('{step}', String(chainStepIndex + 1)).replace('{target}', String(activeChainStep.target))}</span>
                </div>

                <button
                  type="button"
                  disabled={isLocked}
                  onClick={handleNextChain}
                  aria-label="Skip Chain Step"
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer shrink-0"
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ChevronRight className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
                </button>
              </div>
            ) : (
              <div
                className="relative z-10 flex items-center justify-between w-full"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  marginBottom: '6px',
                }}
              >
                {/* Prev Carousel Button */}
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={handlePrevDhikr}
                  aria-label="Previous Dhikr"
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 cursor-pointer shrink-0"
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ChevronLeft className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
                </button>

                {/* Center Pill (Portaled Selector Sheet Trigger): Dhikr X of Y • Change */}
                <button
                  type="button"
                  data-testid="tasbeeh-dhikr-trigger"
                  disabled={isLocked}
                  onClick={() => {
                    if (isLocked) return;
                    setIsAutoCounting(false);
                    setDhikrSheetOpen(true);
                  }}
                  className="h-auto w-auto inline-flex items-center justify-center gap-1.5 font-semibold rounded-full select-none cursor-pointer active:scale-95 transition-transform disabled:opacity-40"
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    color: 'var(--accent-text)',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: '999px',
                    padding: '4px 12px',
                  }}
                >
                  <span>
                    {tasbeehPack.dhikrOfChange
                      .replace('{current}', String(Math.min(currentIndex + 1, DHIKR_OPTIONS.length + (customDhikr ? 1 : 0))))
                      .replace('{total}', String(DHIKR_OPTIONS.length + (customDhikr ? 1 : 0)))}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" />
                </button>

                {/* Next Carousel Button */}
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={handleNextDhikr}
                  aria-label="Next Dhikr"
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 cursor-pointer shrink-0"
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Transient-only dhikr scrim: mounted strictly during 80ms out-phase */}
            {isDhikrScrimVisible && (
              <div
                aria-hidden="true"
                data-transition-scrim="tasbeeh"
                className="absolute inset-0 pointer-events-none z-20 rounded-3xl"
                style={{ background: 'var(--surface)' }}
              />
            )}

            {/* Ghost-free fade-through-scrim dhikr content (single instance per frame) */}
            <div
              key={dhikrSwitchKey}
              data-testid="tasbeeh-dhikr-content"
              className={`relative z-10 w-full flex flex-col items-center gap-1 ${dhikrPhaseClassName}`}
            >
              {isJumuahDuroodActive && (
                <div
                  data-testid="tasbeeh-jumuah-pill"
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-bold border mb-1 inline-flex items-center gap-1"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                    fontFamily: language === 'ur' ? 'var(--font-urdu)' : undefined,
                  }}
                >
                  <span>
                    {jumuahCopy.tasbeehPill.split('80x').map((part, idx, arr) =>
                      idx < arr.length - 1 ? (
                        <span key={idx}>
                          {part}
                          <bdi dir="ltr">80x</bdi>
                        </span>
                      ) : (
                        part
                      )
                    )}
                  </span>
                </div>
              )}
              {/* Main Arabic Calligraphy (Rendered ONCE) */}
              <div
                className="relative z-10 quran-arabic select-none w-full px-2"
                dir="rtl"
                style={{
                  fontSize: 'clamp(1.18rem, 4.5vw, 1.45rem)',
                  fontWeight: 700,
                  color: 'var(--accent-text)',
                  textShadow: '0 0 16px var(--accent-glow)',
                  lineHeight: 1.45,
                  whiteSpace: 'normal',
                  textAlign: 'center',
                  marginTop: '2px',
                }}
              >
                {currentDhikr.label}
              </div>

              {/* Uppercase Transliteration (Rendered ONCE) */}
              <p
                className="relative z-10 uppercase select-none w-full px-2"
                style={{
                  fontSize: '0.72rem',
                  lineHeight: 1.35,
                  whiteSpace: 'normal',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  letterSpacing: '0.05em',
                  textAlign: 'center',
                }}
              >
                {currentDhikr.transliteration}
              </p>

              {/* English Meaning (Rendered ONCE) */}
              <p
                className="relative z-10 italic select-none"
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--text-secondary)',
                  textAlign: 'center',
                  lineHeight: 1.25,
                }}
              >
                "{currentDhikr.translation}"
              </p>
            </div>

            {/* Goal Pill & Progress Bar */}
            <div className="relative z-10 pt-1.5 w-full flex flex-col items-center gap-1.5">
              <button
                type="button"
                data-testid="tasbeeh-goal-pill"
                disabled={isLocked || isChainMode}
                onClick={cycleGoal}
                className="px-2.5 py-0.5 rounded-full font-bold transition-transform active:scale-95 select-none disabled:opacity-80"
                style={{
                  fontSize: '0.70rem',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--accent-text)',
                }}
                title={isChainMode ? "Target preset by Sunnah Chain" : "Tap to change target goal"}
              >
                {isChainMode
                  ? `${tasbeehPack.set.toUpperCase()} ${chainStepIndex + 1}/6 • ${tasbeehPack.goal.toUpperCase()}: ${activeChainStep.target} • ${progress}%`
                  : `${tasbeehPack.goal}: ${targetGoal === Infinity ? '∞' : targetGoal} • ${progress}% ✎`}
              </button>

              {/* Sleek 4px progress bar */}
              <div
                className="w-full h-1 rounded-full overflow-hidden"
                style={{
                  background: 'var(--surface-2)',
                }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progress}%`,
                    background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                    boxShadow: '0 0 8px var(--accent-glow)',
                  }}
                />
              </div>

              {/* Next preview bar in Chain Mode */}
              {isChainMode && (
                <div
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-xs font-semibold mt-1"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={handlePrevChain}
                    disabled={isLocked || chainStepIndex === 0}
                    className="px-2 py-0.5 rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 flex items-center gap-1 text-[11px]"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <ArrowLeft className={`w-3 h-3 ${isRTL ? 'rotate-180' : ''}`} />
                    <span>{tasbeehPack.prev}</span>
                  </button>

                  <div className="flex items-center gap-1 text-center truncate px-1">
                    <span className="text-[var(--text-secondary)] text-[11px]">{tasbeehPack.next}:</span>
                    <span className="text-[var(--accent-text)] font-bold truncate text-[11px]">
                      {NEXT_CHAIN_PREVIEWS[chainStepIndex] || 'Alhamdulillah ×33'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextChain}
                    disabled={isLocked}
                    className="px-2 py-0.5 rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 text-[11px]"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span>{tasbeehPack.skip}</span>
                    <ArrowRight className={`w-3 h-3 ${isRTL ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 3. Interactive Curved 3D Gemstone Bead String */}
          <div className="w-full px-2 pointer-events-none select-none">
            <svg
              className="w-full h-[40px] overflow-visible pointer-events-none"
              style={{ pointerEvents: 'none' }}
              viewBox="0 0 360 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <radialGradient id="tasbihBeadGrad" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="var(--accent-text)" />
                  <stop offset="55%" stopColor="var(--accent)" />
                  <stop offset="100%" stopColor="var(--bg-base)" />
                </radialGradient>
              </defs>

              {/* Thread wire */}
              <path
                d="M 15 28 Q 180 10 345 28"
                stroke="var(--border)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                opacity={0.65}
              />

              {/* 7 3D Gemstone Beads along the wire */}
              {beadsData.map((bead) => (
                <g key={bead.id} style={{ transition: animationEnabled ? 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)' : 'none' }}>
                  {/* Lead bead ambient aura */}
                  {bead.isLead && (
                    <circle cx={bead.cx} cy={bead.cy} r={12} fill="var(--accent)" opacity={0.32} />
                  )}

                  {/* Gemstone sphere body */}
                  <circle
                    cx={bead.cx}
                    cy={bead.cy}
                    r={7.5}
                    fill="url(#tasbihBeadGrad)"
                    stroke="var(--border)"
                    strokeWidth={1}
                  />

                  {/* Specular 3D highlight */}
                  <circle
                    cx={bead.cx - 2.2}
                    cy={bead.cy - 2.2}
                    r={2}
                    fill="#FFFFFF"
                    opacity={0.85}
                  />
                </g>
              ))}
            </svg>
          </div>

          {/* 4. 100% Theme-Tokenized Concentric Dark-Jewel Tap Pad */}
          <div className="flex flex-col items-center justify-center py-1 sm:py-2">
            <div className="relative w-[236px] h-[236px] flex items-center justify-center">
              {/* Outer Circular Progress Track */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 236 236"
                style={{ overflow: 'visible', pointerEvents: 'none' }}
              >
                <circle
                  cx={118}
                  cy={118}
                  r={108}
                  fill="transparent"
                  stroke="var(--surface-2)"
                  strokeWidth={8}
                />
                <circle
                  cx={118}
                  cy={118}
                  r={108}
                  fill="transparent"
                  stroke="var(--accent)"
                  strokeWidth={8}
                  strokeDasharray={679}
                  strokeDashoffset={679 - (679 * progress) / 100}
                  strokeLinecap="round"
                  transform="rotate(-90 118 118)"
                  style={{
                    transition: animationEnabled ? 'stroke-dashoffset 0.3s ease-out' : 'none',
                  }}
                />
                {/* Comet Tip Orb */}
                {progress > 0 && (() => {
                  const angleRad = ((progress / 100) * 360 - 90) * (Math.PI / 180);
                  const orbX = 118 + 108 * Math.cos(angleRad);
                  const orbY = 118 + 108 * Math.sin(angleRad);
                  return (
                    <g style={{ transition: 'all 0.3s ease-out' }}>
                      <circle cx={orbX} cy={orbY} r={6} fill="var(--accent)" opacity={0.4} />
                      <circle cx={orbX} cy={orbY} r={3} fill="var(--accent-text)" stroke="var(--accent)" strokeWidth={1.5} />
                    </g>
                  );
                })()}
              </svg>

              {/* Concentric Jewel Tap Pad */}
              <button
                type="button"
                onClick={handleIncrement}
                className="relative z-20 w-[196px] h-[196px] rounded-full flex flex-col items-center justify-center active:scale-95 transition-transform duration-100 select-none cursor-pointer outline-none pointer-events-auto"
                style={{
                  position: 'relative',
                  zIndex: 20,
                  cursor: 'pointer',
                  touchAction: 'manipulation',
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                  WebkitTouchCallout: 'none',
                  background: 'radial-gradient(circle at 50% 35%, var(--surface-2) 0%, var(--surface) 65%, var(--bg-base) 100%)',
                  border: '1.5px solid var(--border)',
                  boxShadow: 'inset 0 2px 12px var(--accent-soft), 0 10px 28px rgba(0,0,0,0.55)',
                }}
              >
                {/* Inner subtle geometric dashed ring */}
                <div
                  className="absolute inset-3 rounded-full pointer-events-none"
                  style={{
                    border: '1px dashed var(--card-sheen-line, var(--card-sheen))',
                    opacity: 0.6,
                  }}
                />

                {/* Center Count Readout */}
                <motion.span
                  key={count}
                  initial={{ scale: animationEnabled ? 0.85 : 1 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: animationEnabled ? 0.12 : 0 }}
                  className="text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums select-none pointer-events-none"
                  style={{
                    color: 'var(--accent-text)',
                    textShadow: '0 0 18px var(--accent-glow)',
                    fontVariantNumeric: 'tabular-nums',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    WebkitTouchCallout: 'none',
                    pointerEvents: 'none',
                  }}
                >
                  {count}
                </motion.span>

                {/* Subtitle */}
                <span
                  className="text-[9px] font-bold uppercase tracking-[0.2em] mt-1 select-none pointer-events-none"
                  style={{
                    color: 'var(--text-secondary)',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    WebkitTouchCallout: 'none',
                    pointerEvents: 'none',
                  }}
                >
                  {tasbeehPack.tapToCount}
                </span>
              </button>
            </div>
          </div>

          {/* 5. 3-Pill Bottom Control Deck */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 w-full px-1">
            {/* Left Pill: Reset */}
            <button
              type="button"
              disabled={isLocked}
              onClick={() => setShowResetDialog(true)}
              className="h-11 rounded-2xl flex items-center justify-center gap-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-40 select-none"
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>{tasbeehPack.reset}</span>
            </button>

            {/* Center Primary Pill: Auto Rhythm Counter */}
            <button
              type="button"
              disabled={isLocked}
              onClick={toggleAutoCounter}
              className="h-11 rounded-2xl flex items-center justify-center gap-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-40 select-none"
              style={{
                background: isAutoCounting ? 'var(--accent)' : 'var(--accent-soft)',
                border: '1px solid var(--accent)',
                color: isAutoCounting ? 'var(--on-accent)' : 'var(--accent-text)',
                boxShadow: isAutoCounting ? '0 0 14px var(--accent-glow)' : 'none',
              }}
              title="Hands-free rhythmic counter"
            >
              {isAutoCounting ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>{tasbeehPack.auto}</span>
                  <span
                    onClick={cycleAutoPace}
                    className="text-[10px] opacity-80 underline cursor-pointer px-0.5 py-0.5 rounded"
                  >
                    ({autoPace.toFixed(1)}s)
                  </span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{tasbeehPack.auto}</span>
                </>
              )}
            </button>

            {/* Right Pill: Sound / Vibrate */}
            <button
              type="button"
              onClick={cycleFeedbackMode}
              className="h-11 rounded-2xl flex items-center justify-center gap-1.5 text-xs font-bold transition-all active:scale-95 select-none"
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              {feedbackMode === 'all' && (
                <>
                  <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>{tasbeehPack.sound}</span>
                </>
              )}
              {feedbackMode === 'vibrate' && (
                <>
                  <Smartphone className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>{tasbeehPack.vibrate}</span>
                </>
              )}
              {feedbackMode === 'silent' && (
                <>
                  <VolumeX className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                  <span style={{ color: 'var(--text-secondary)' }}>{tasbeehPack.mute}</span>
                </>
              )}
            </button>
          </div>

          {/* Today's Lifetime Activity & History Card */}
          <div
            className="rounded-3xl p-4 border"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: 'inset 0 1px 0 var(--card-sheen-line, var(--card-sheen))',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center border"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--border)',
                    color: 'var(--accent)',
                  }}
                >
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    {tasbeehPack.totalDhikrRecorded}
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {tasbeehPack.lifetimeCount}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p className="text-xl font-black tabular-nums" style={{ color: 'var(--accent-text)' }}>
                  <span dir="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>
                    {totalCount.toLocaleString()}
                  </span>
                </p>
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                  {tasbeehPack.total}
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Portaled Dhikr Selector Sheet */}
        <TasbeehDhikrSheet
          open={dhikrSheetOpen}
          presets={DHIKR_OPTIONS}
          selectedValue={selectedDhikr}
          customDhikr={customDhikr}
          language={language}
          onSelectPreset={handleDhikrChange}
          onSaveCustom={handleSaveCustomDhikr}
          onClose={() => setDhikrSheetOpen(false)}
        />

        {/* Portaled Immersive Centered Zen Mode */}
        <TasbeehZenOverlay
          open={zenMode}
          count={count}
          targetGoal={effectiveTargetGoal}
          progress={progress}
          setNumber={setNumber}
          isChainMode={isChainMode}
          chainStepIndex={chainStepIndex}
          nextChainPreview={NEXT_CHAIN_PREVIEWS[chainStepIndex]}
          dhikrArabic={currentDhikr.label}
          dhikrTransliteration={currentDhikr.transliteration}
          dhikrPhaseClassName={dhikrPhaseClassName}
          dhikrSwitchKey={dhikrSwitchKey}
          feedbackMode={feedbackMode}
          language={language}
          exitLabel={tasbeehPack.exitZen}
          setLabel={tasbeehPack.set}
          resetLabel={tasbeehPack.reset}
          soundLabel={tasbeehPack.sound}
          vibrateLabel={tasbeehPack.vibrate}
          muteLabel={tasbeehPack.mute}
          onIncrement={handleIncrement}
          onExit={() => {
            setZenMode(false);
            triggerHapticFeedback('select');
          }}
          onReset={() => setShowResetDialog(true)}
          onCycleFeedback={cycleFeedbackMode}
        />

        {/* Portaled Reset Confirmation Modal (sits above both normal mode & Zen mode) */}
        {typeof document !== "undefined" && showResetDialog
          ? createPortal(
              <AnimatePresence>
                <div
                  role="dialog"
                  aria-modal="true"
                  data-state="open"
                  style={{ position: "fixed", inset: 0, zIndex: 10000 }}
                  className="bg-black/80 flex items-center justify-center p-4"
                  onClick={() => setShowResetDialog(false)}
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm rounded-[24px] p-6 space-y-4 shadow-2xl"
                    style={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="p-2.5 rounded-xl border"
                        style={{
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        <RotateCcw className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-base" style={{ color: 'var(--text-primary)' }}>{tasbeehPack.resetCounter}</h3>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{tasbeehPack.resetConfirmText}</p>
                      </div>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <Button
                        variant="outline"
                        className="flex-1 rounded-xl h-11 transition-all"
                        style={{
                          background: 'var(--surface-2)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-primary)',
                        }}
                        onClick={() => setShowResetDialog(false)}
                      >
                        {tasbeehPack.cancel}
                      </Button>
                      <Button
                        className="flex-1 rounded-xl h-11 font-bold shadow-md transition-all"
                        style={{
                          background: 'var(--accent)',
                          color: 'var(--on-accent)',
                        }}
                        onClick={confirmReset}
                      >
                        {tasbeehPack.reset}
                      </Button>
                    </div>
                  </motion.div>
                </div>
              </AnimatePresence>,
              document.body
            )
          : null}
      </div>
    </PageTransition>
  );
};

export default Tasbeeh;

