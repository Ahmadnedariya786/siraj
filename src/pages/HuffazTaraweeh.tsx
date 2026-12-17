import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Flame,
  Headphones,
  Layers,
  Minus,
  Moon,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { LayoutManager } from "@/components/LayoutManager";
import { AppBar } from "@/components/AppBar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { goBackOrFallback } from "@/lib/navigation";
import { useContentLanguage } from "@/lib/content-translator";
import { useTilawah } from "@/contexts/TilawahContext";
import { useModalScrollLock } from "@/hooks/useModalScrollLock";
import { formatDateKey } from "@/lib/worship-log";
import { getSurahInfo } from "@/lib/quran-service";
import {
  CANONICAL_JUZ_META,
  computeHuffazPace,
  computeRevisionStreak,
  getAllSurahSummaries,
  getCanonicalJuz,
  getSuggestedNightStop,
  getSuggestedReadyJuzSet,
  getSyncedTaraweehNightsStatus,
  HUFFAZ_STATE_CHANGED_EVENT,
  loadHuffazState,
  saveHuffazState,
  setSyncedTaraweehNightDone,
  type HuffazTaraweehState,
  type JuzMasteryStatus,
  type PacePreset,
} from "@/lib/huffaz-taraweeh";
import { getHuffazStrings } from "@/lib/huffaz-i18n";

type JuzFilterMode = "all" | "needs_work" | "ready";
type MutashabihStatusFilter = "all" | "unresolved" | "mastered";

export default function HuffazTaraweeh() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { contentLang, setContentLang } = useContentLanguage();
  const isRtl = contentLang === "ur";
  const strings = useMemo(() => getHuffazStrings(contentLang), [contentLang]);
  const { playAyah, openPlayer } = useTilawah();

  const todayKey = formatDateKey(new Date());

  const [state, setState] = useState<HuffazTaraweehState>(() => loadHuffazState(todayKey));
  const [suggestedReadySet, setSuggestedReadySet] = useState<Set<number>>(() => getSuggestedReadyJuzSet());
  const [syncedNightsDone, setSyncedNightsDone] = useState<Record<number, boolean>>(() =>
    getSyncedTaraweehNightsStatus(new Date())
  );

  // Filters & Modal Sheet
  const [juzFilter, setJuzFilter] = useState<JuzFilterMode>("all");
  const [selectedJuzNum, setSelectedJuzNum] = useState<number | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement>(null);
  useModalScrollLock(selectedJuzNum !== null, sheetScrollRef);

  // Mutashabihat Form State
  const [mutJuz, setMutJuz] = useState<number>(1);
  const [mutPrimarySurah, setMutPrimarySurah] = useState<number>(2);
  const [mutPrimaryAyah, setMutPrimaryAyah] = useState<string>("35");
  const [mutPairSurah, setMutPairSurah] = useState<string>("7");
  const [mutPairAyah, setMutPairAyah] = useState<string>("19");
  const [mutNote, setMutNote] = useState<string>("");
  const [mutFilterJuz, setMutFilterJuz] = useState<string>("all");
  const [mutFilterStatus, setMutFilterStatus] = useState<MutashabihStatusFilter>("all");

  // Taraweeh Night Editor State
  const [activeNightNum, setActiveNightNum] = useState<number>(() => {
    const initial = loadHuffazState(todayKey);
    const savedKeys = Object.keys(initial.nights).map(Number).filter((n) => n >= 1 && n <= 30);
    if (savedKeys.length > 0) return Math.min(30, Math.max(...savedKeys));
    return 1;
  });

  const getNightDefaults = useCallback(
    (nightNum: number, s: HuffazTaraweehState) => {
      const saved = s.nights[nightNum];
      if (saved) return { juz: saved.juz, surah: saved.surah, ayah: saved.ayah };
      return getSuggestedNightStop(nightNum, s.shortSurahSplit29_30);
    },
    []
  );

  const [nightJuzInput, setNightJuzInput] = useState<number>(() => getNightDefaults(activeNightNum, state).juz);
  const [nightSurahInput, setNightSurahInput] = useState<number>(() => getNightDefaults(activeNightNum, state).surah);
  const [nightAyahInput, setNightAyahInput] = useState<string>(() => String(getNightDefaults(activeNightNum, state).ayah));

  const surahSummaries = useMemo(() => getAllSurahSummaries(), []);
  const formatSurahOption = useCallback(
    (s: { number: number; englishName: string; name: string }) =>
      isRtl ? `${s.number} — ${s.name}` : `${s.number}. ${s.englishName}`,
    [isRtl]
  );
  const formatSurahDisplayName = useCallback(
    (surahNum: number) => {
      const info = getSurahInfo(surahNum);
      if (!info) return `Surah ${surahNum}`;
      return isRtl ? info.name : info.englishName;
    },
    [isRtl]
  );

  const persistState = useCallback(
    (updater: (prev: HuffazTaraweehState) => HuffazTaraweehState) => {
      setState((prev) => {
        const next = updater(prev);
        saveHuffazState(next);
        return next;
      });
    },
    []
  );

  // Sync external Quran progress & Worship Taraweeh updates live
  useEffect(() => {
    const refreshSync = () => {
      setSuggestedReadySet(getSuggestedReadyJuzSet());
      setSyncedNightsDone(getSyncedTaraweehNightsStatus(new Date()));
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "siraj_huffaz_taraweeh_v1") {
        setState(loadHuffazState(formatDateKey(new Date())));
      }
      refreshSync();
    };
    window.addEventListener("noorconnect:quran-progress-changed", refreshSync);
    window.addEventListener("salah-updated", refreshSync);
    window.addEventListener("worship-log-updated", refreshSync);
    window.addEventListener(HUFFAZ_STATE_CHANGED_EVENT, refreshSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("noorconnect:quran-progress-changed", refreshSync);
      window.removeEventListener("salah-updated", refreshSync);
      window.removeEventListener("worship-log-updated", refreshSync);
      window.removeEventListener(HUFFAZ_STATE_CHANGED_EVENT, refreshSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  // Select Night helper
  const handleSelectNight = (nightNum: number) => {
    setActiveNightNum(nightNum);
    const def = getNightDefaults(nightNum, state);
    setNightJuzInput(def.juz);
    setNightSurahInput(def.surah);
    setNightAyahInput(String(def.ayah));
  };

  // Summary Stats
  const { readyCount, totalDaurRounds } = useMemo(() => {
    let ready = 0;
    let daur = 0;
    for (let j = 1; j <= 30; j++) {
      const m = state.juzMastery[j];
      if (m?.status === "ready") ready += 1;
      daur += m?.daurRounds || 0;
    }
    return { readyCount: ready, totalDaurRounds: daur };
  }, [state.juzMastery]);

  const filteredJuzList = useMemo(() => {
    return CANONICAL_JUZ_META.filter((j) => {
      const status = state.juzMastery[j.number]?.status || "not_started";
      if (juzFilter === "ready") return status === "ready";
      if (juzFilter === "needs_work") return status === "needs_work";
      return true;
    });
  }, [state.juzMastery, juzFilter]);

  const paceInfo = useMemo(
    () => computeHuffazPace(state.pacePreset, readyCount, new Date()),
    [state.pacePreset, readyCount]
  );

  const revisionStreak = useMemo(
    () => computeRevisionStreak(state.dailyRevision.completedDates, todayKey),
    [state.dailyRevision.completedDates, todayKey]
  );

  // Juz Actions
  const updateJuzMastery = (
    juzNum: number,
    patch: Partial<{ status: JuzMasteryStatus; daurRounds: number; daurDelta: number }>
  ) => {
    persistState((prev) => {
      const existing = prev.juzMastery[juzNum] || {
        status: "not_started" as JuzMasteryStatus,
        daurRounds: 0,
        updatedAt: Date.now(),
      };
      const nextDaur =
        typeof patch.daurDelta === "number"
          ? existing.daurRounds + patch.daurDelta
          : typeof patch.daurRounds === "number"
            ? patch.daurRounds
            : existing.daurRounds;
      return {
        ...prev,
        juzMastery: {
          ...prev.juzMastery,
          [juzNum]: {
            status: patch.status ?? existing.status,
            daurRounds: Math.max(0, Math.min(999, nextDaur)),
            updatedAt: Date.now(),
          },
        },
      };
    });
  };

  const handleOpenJuzMushaf = (surah: number, ayah: number) => {
    setSelectedJuzNum(null);
    // Mushaf-Layout-Safe deep-link: pass canonical (surah, ayah), NEVER hardcoded 604 page
    navigate(`/quran/${surah}?ayah=${ayah}`);
  };

  const handleOpenJuzHifzLoop = (surah: number, ayah: number) => {
    setSelectedJuzNum(null);
    navigate(`/quran/${surah}?ayah=${ayah}&hifz=1`);
  };

  const handleListenJuzStart = async (juzNum: number, surah: number, ayah: number) => {
    await playAyah(surah, ayah);
    if (typeof navigator === "undefined" || navigator.onLine !== false) {
      openPlayer();
      toast({ title: strings.toastAudioStarted(juzNum) });
    }
  };

  // Daily Sabaq / Sabqi / Manzil toggle
  const toggleDailyTask = (task: "sabaq" | "sabqi" | "manzil") => {
    persistState((prev) => {
      const sameDay = prev.dailyRevision.dateKey === todayKey;
      const base = sameDay
        ? prev.dailyRevision
        : {
            dateKey: todayKey,
            sabaq: false,
            sabqi: false,
            manzil: false,
            completedDates: prev.dailyRevision.completedDates,
          };
      const updatedTaskState = {
        ...base,
        dateKey: todayKey,
        [task]: !base[task],
      };
      const allCompleted =
        updatedTaskState.sabaq && updatedTaskState.sabqi && updatedTaskState.manzil;
      const nextDates = new Set(base.completedDates);
      if (allCompleted) {
        nextDates.add(todayKey);
      } else {
        nextDates.delete(todayKey);
      }
      return {
        ...prev,
        dailyRevision: {
          ...updatedTaskState,
          completedDates: Array.from(nextDates).sort().slice(-90),
        },
      };
    });
  };

  // Mutashabihat Actions
  const handleAddMutashabih = (e: React.FormEvent) => {
    e.preventDefault();
    const maxPrimary = getSurahInfo(mutPrimarySurah)?.numberOfAyahs || 286;
    const pAyah = Math.max(1, Math.min(maxPrimary, parseInt(mutPrimaryAyah, 10) || 1));

    const pairSurahNum = mutPairSurah ? parseInt(mutPairSurah, 10) : 0;
    const hasPair = pairSurahNum >= 1 && pairSurahNum <= 114;
    const maxPair = hasPair ? getSurahInfo(pairSurahNum)?.numberOfAyahs || 286 : 286;
    const pPairAyah = hasPair
      ? Math.max(1, Math.min(maxPair, parseInt(mutPairAyah, 10) || 1))
      : undefined;

    const entryId = `mut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    persistState((prev) => ({
      ...prev,
      mutashabihat: [
        {
          id: entryId,
          juz: mutJuz,
          primarySurah: mutPrimarySurah,
          primaryAyah: pAyah,
          pairSurah: hasPair ? pairSurahNum : undefined,
          pairAyah: hasPair ? pPairAyah : undefined,
          note: mutNote.trim().slice(0, 280),
          mastered: false,
          createdAt: Date.now(),
        },
        ...prev.mutashabihat,
      ],
    }));
    setMutNote("");
    toast({ title: strings.toastMutashabihAdded });
  };

  const filteredMutashabihat = useMemo(() => {
    return state.mutashabihat.filter((m) => {
      if (mutFilterJuz !== "all" && String(m.juz) !== mutFilterJuz) return false;
      if (mutFilterStatus === "unresolved" && m.mastered) return false;
      if (mutFilterStatus === "mastered" && !m.mastered) return false;
      return true;
    });
  }, [state.mutashabihat, mutFilterJuz, mutFilterStatus]);

  // Taraweeh Night Actions
  const latestSavedNight = useMemo(() => {
    const savedNights = Object.entries(state.nights)
      .map(([k, v]) => ({ night: Number(k), ...v }))
      .filter((n) => n.night >= 1 && n.night <= 30)
      .sort((a, b) => b.night - a.night);
    return savedNights[0] || null;
  }, [state.nights]);

  const handleSaveNightStop = () => {
    const maxAyah = getSurahInfo(nightSurahInput)?.numberOfAyahs || 286;
    const cleanAyah = Math.max(1, Math.min(maxAyah, parseInt(nightAyahInput, 10) || 1));
    setNightAyahInput(String(cleanAyah));
    persistState((prev) => ({
      ...prev,
      nights: {
        ...prev.nights,
        [activeNightNum]: {
          juz: nightJuzInput,
          surah: nightSurahInput,
          ayah: cleanAyah,
          updatedAt: Date.now(),
        },
      },
    }));
    toast({ title: strings.toastSaved });
  };

  const handleToggleNightDone = (nightNum: number) => {
    const maxAyah = getSurahInfo(nightSurahInput)?.numberOfAyahs || 286;
    const cleanAyah = Math.max(1, Math.min(maxAyah, parseInt(nightAyahInput, 10) || 1));
    const currentDone = Boolean(syncedNightsDone[nightNum]);
    const nextDone = !currentDone;

    // Ensure stop point is stored too when marking done on active night
    if (nightNum === activeNightNum && nextDone) {
      persistState((prev) => ({
        ...prev,
        nights: {
          ...prev.nights,
          [nightNum]: {
            juz: nightJuzInput,
            surah: nightSurahInput,
            ayah: cleanAyah,
            updatedAt: Date.now(),
          },
        },
      }));
    }

    setSyncedTaraweehNightDone(nightNum, nextDone, new Date());
    setSyncedNightsDone(getSyncedTaraweehNightsStatus(new Date()));
    toast({
      title: nextDone ? strings.toastNightDone(nightNum) : strings.toastNightUndone(nightNum),
    });
  };

  const selectedJuzMeta = selectedJuzNum ? getCanonicalJuz(selectedJuzNum) : null;
  const selectedJuzEntry = selectedJuzNum
    ? state.juzMastery[selectedJuzNum] || { status: "not_started" as JuzMasteryStatus, daurRounds: 0, updatedAt: 0 }
    : null;
  const isSelectedJuzSuggested = selectedJuzNum ? suggestedReadySet.has(selectedJuzNum) : false;

  const isActiveNightDone = Boolean(syncedNightsDone[activeNightNum]);

  const progressPercentage = Math.round((readyCount / 30) * 100);

  return (
    <LayoutManager>
      <div
        dir={isRtl ? "rtl" : "ltr"}
        data-testid="huffaz-page-root"
        className={`min-h-screen w-full min-w-0 overflow-x-clip bg-transparent relative z-10 ${isRtl ? "font-urdu" : ""}`}
        style={{ fontFamily: isRtl ? "var(--font-urdu), serif" : undefined }}
      >
        <AppBar title={strings.pageTitle} />

        <div className="max-w-lg mx-auto w-full min-w-0 px-3 sm:px-4 pt-3 pb-10 space-y-4">
          {/* ── Clean 2-Row Responsive Header (320px–480px safe, zero overflow/clipping) ── */}
          <header className="space-y-2 min-w-0">
            {/* Row 1: Back | Arabic + Localized Title (no truncate) | English / اردو Toggle */}
            <div
              data-testid="huffaz-header-row"
              className="flex items-center justify-between gap-2 min-w-0"
            >
              <Button
                variant="ghost"
                size="icon"
                onClick={() => goBackOrFallback(navigate, "/services")}
                className="w-8 h-8 rounded-full shrink-0 border border-[var(--border)] bg-[var(--surface)]"
                aria-label={isRtl ? "واپس" : "Back"}
              >
                <ArrowLeft className={`w-4 h-4 ${isRtl ? "rotate-180" : ""}`} />
              </Button>

              <div className="flex-1 min-w-0">
                <h1
                  className="text-sm sm:text-base font-bold font-arabic leading-[1.7] py-0.5 whitespace-normal break-words text-[var(--text-primary)]"
                  dir="rtl"
                  style={{ textAlign: isRtl ? "right" : "left" }}
                >
                  {strings.headerArabicTitle}
                </h1>
                <p
                  className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words ${
                    isRtl ? "leading-[1.9] py-0.5" : "leading-tight"
                  }`}
                >
                  {strings.headerTitle}
                </p>
              </div>

              <div
                className="inline-flex items-center gap-0.5 p-0.5 rounded-full border border-[var(--border)] select-none shrink-0"
                style={{ background: "var(--surface-2)" }}
                role="radiogroup"
                aria-label="Language toggle"
                data-testid="huffaz-lang-toggle"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={contentLang === "en"}
                  data-testid="huffaz-lang-en"
                  onClick={() => setContentLang("en")}
                  className="px-2 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold cursor-pointer transition-colors leading-normal"
                  style={{
                    background: contentLang === "en" ? "var(--accent)" : "transparent",
                    color: contentLang === "en" ? "var(--on-accent)" : "var(--text-secondary)",
                    fontFamily: "var(--font-sans, sans-serif)",
                  }}
                >
                  English
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={contentLang === "ur"}
                  data-testid="huffaz-lang-ur"
                  onClick={() => setContentLang("ur")}
                  className="px-2 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold cursor-pointer transition-colors font-urdu leading-normal"
                  style={{
                    background: contentLang === "ur" ? "var(--accent)" : "transparent",
                    color: contentLang === "ur" ? "var(--on-accent)" : "var(--text-secondary)",
                  }}
                >
                  اردو
                </button>
              </div>
            </div>

            {/* Row 2: Full-width wrapping BiDi-isolated metadata pill */}
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                data-testid="huffaz-header-pill"
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full tabular-nums border whitespace-normal break-words max-w-full ${
                  isRtl ? "leading-[1.9]" : "leading-normal"
                }`}
                style={{
                  background: "var(--accent-soft)",
                  borderColor: "var(--border)",
                  color: "var(--accent-text)",
                }}
              >
                {isRtl ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5" dir="rtl">
                    <span>
                      <bdi dir="ltr">{readyCount}/30</bdi> تیار
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <bdi dir="ltr">{totalDaurRounds}</bdi> دور
                    </span>
                  </span>
                ) : (
                  <span dir="ltr">
                    <bdi dir="ltr">{readyCount}/30</bdi> Ready ·{" "}
                    <bdi dir="ltr">{totalDaurRounds}</bdi> Daur
                  </span>
                )}
              </span>
            </div>
          </header>

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* SECTION 1: 30-JUZ MASTERY MATRIX (Mushaf-Safe + Global-Quran Sync) */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          <Card className="p-3.5 sm:p-4 space-y-3.5 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <h2
                    className={`text-sm font-bold text-[var(--text-primary)] whitespace-normal break-words ${
                      isRtl ? "leading-[1.9] py-0.5" : "leading-snug"
                    }`}
                    data-testid="huffaz-summary-ready"
                  >
                    {isRtl ? (
                      <span>
                        <bdi dir="ltr">{readyCount}/30</bdi> پارے تیار
                      </span>
                    ) : (
                      strings.summaryReadyLabel(readyCount)
                    )}
                  </h2>
                </div>
                <p
                  className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words mt-0.5 ${
                    isRtl ? "leading-[1.95] py-0.5" : "leading-snug"
                  }`}
                >
                  {strings.headerSubtitle}
                </p>
              </div>

              <span
                data-testid="huffaz-total-daur"
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border shrink-0 text-xs font-bold whitespace-nowrap ${
                  isRtl ? "leading-[1.8]" : "leading-normal"
                }`}
                style={{
                  background: "var(--surface-2)",
                  borderColor: "var(--border)",
                  color: "var(--accent-text)",
                }}
              >
                {isRtl ? (
                  <>
                    <span
                      dir="ltr"
                      className="inline-block font-sans tabular-nums leading-none"
                      style={{ direction: "ltr", unicodeBidi: "isolate" }}
                    >
                      {totalDaurRounds}
                    </span>
                    <span>مرتبہ دور</span>
                  </>
                ) : (
                  strings.totalDaurLabel(totalDaurRounds)
                )}
              </span>
            </div>

            <Progress value={progressPercentage} className="h-2.5" />

            {/* Filter Chips */}
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              {(
                [
                  { id: "all" as JuzFilterMode, label: strings.allFilter },
                  { id: "needs_work" as JuzFilterMode, label: strings.needsWorkFilter },
                  { id: "ready" as JuzFilterMode, label: strings.readyFilter },
                ] as const
              ).map((f) => {
                const active = juzFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    data-testid={`huffaz-filter-${f.id}`}
                    onClick={() => setJuzFilter(f.id)}
                    className="px-3 min-h-[34px] py-1.5 rounded-full text-xs font-semibold border transition-colors leading-normal whitespace-nowrap"
                    style={{
                      background: active ? "var(--accent)" : "var(--surface-2)",
                      color: active ? "var(--on-accent)" : "var(--text-secondary)",
                      borderColor: active ? "var(--accent)" : "var(--border)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* 3-Column Mobile (<420px) / 5-Column Wider Responsive Matrix (Zero clipping) */}
            {filteredJuzList.length === 0 ? (
              <p className={`text-xs text-center text-[var(--text-secondary)] py-4 border border-dashed border-[var(--border)] rounded-xl ${isRtl ? "leading-[2.0]" : ""}`}>
                {strings.emptyFilterMsg}
              </p>
            ) : (
              <div className="grid grid-cols-3 min-[420px]:grid-cols-5 gap-2 min-w-0" data-testid="huffaz-juz-grid">
                {filteredJuzList.map((juz) => {
                  const m = state.juzMastery[juz.number];
                  const status: JuzMasteryStatus = m?.status || "not_started";
                  const rounds = m?.daurRounds || 0;
                  const isSuggested = status !== "ready" && suggestedReadySet.has(juz.number);

                  let cellStyle: React.CSSProperties = {
                    background: "var(--surface-2)",
                    borderColor: "var(--border)",
                    color: "var(--text-primary)",
                  };
                  if (status === "ready") {
                    cellStyle = {
                      background: "var(--accent)",
                      borderColor: "var(--accent)",
                      color: "var(--on-accent)",
                    };
                  } else if (status === "good") {
                    cellStyle = {
                      background: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                      color: "var(--accent-text)",
                    };
                  } else if (status === "needs_work") {
                    cellStyle = {
                      background: "var(--surface-2)",
                      borderColor: "var(--warning, #f59e0b)",
                      color: "var(--warning, #f59e0b)",
                    };
                  }

                  return (
                    <button
                      key={juz.number}
                      type="button"
                      data-testid={`huffaz-juz-cell-${juz.number}`}
                      onClick={() => setSelectedJuzNum(juz.number)}
                      className="relative rounded-xl border px-2 py-2.5 flex flex-col items-center justify-center gap-1 min-h-[76px] min-w-0 transition-transform active:scale-95 text-center"
                      style={cellStyle}
                    >
                      <span className="text-xs font-bold font-sans tabular-nums leading-none">
                        <bdi dir="ltr">{juz.number}</bdi>
                      </span>
                      <span
                        className="text-[11px] font-arabic whitespace-normal break-words leading-relaxed max-w-full py-0.5 opacity-90"
                        dir="rtl"
                      >
                        {juz.nameArabic}
                      </span>
                      {rounds > 0 && (
                        <span
                          className="text-[9px] font-bold tabular-nums px-1.5 py-0.5 rounded leading-tight"
                          style={{
                            background: status === "ready" ? "rgba(0,0,0,0.22)" : "var(--surface)",
                            color: status === "ready" ? "var(--on-accent)" : "var(--accent-text)",
                          }}
                        >
                          <bdi dir="ltr">{strings.daurBadge(rounds)}</bdi>
                        </span>
                      )}
                      {isSuggested && (
                        <span
                          data-testid={`huffaz-juz-suggested-${juz.number}`}
                          title={strings.suggestedReadyBadge}
                          className="absolute top-1 end-1 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black border"
                          style={{
                            background: "var(--accent)",
                            color: "var(--on-accent)",
                            borderColor: "var(--surface)",
                          }}
                        >
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* SECTION 2: DAUR & SABAQ / SABQI / MANZIL PACE PLANNER              */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          <Card className="p-3.5 sm:p-4 space-y-3.5 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <h2
                    className={`text-sm font-bold text-[var(--text-primary)] whitespace-normal break-words ${
                      isRtl ? "leading-[1.95] py-0.5" : "leading-snug"
                    }`}
                  >
                    {strings.paceSectionTitle}
                  </h2>
                </div>
                <p
                  className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words mt-0.5 ${
                    isRtl ? "leading-[1.95] py-0.5" : "leading-snug"
                  }`}
                >
                  {strings.paceSectionSub}
                </p>
              </div>
              <span
                data-testid="huffaz-revision-streak"
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border shrink-0 text-[11px] font-bold whitespace-nowrap ${
                  isRtl ? "leading-[1.8]" : "leading-normal"
                }`}
                style={{
                  background: "var(--accent-soft)",
                  borderColor: "var(--border)",
                  color: "var(--accent-text)",
                }}
              >
                <Flame className="w-3 h-3 shrink-0" />
                {isRtl ? (
                  <>
                    <span
                      dir="ltr"
                      className="inline-block font-sans tabular-nums leading-none"
                      style={{ direction: "ltr", unicodeBidi: "isolate" }}
                    >
                      {revisionStreak}
                    </span>
                    <span>دن تسلسل</span>
                  </>
                ) : (
                  <span>{strings.streakBadge(revisionStreak)}</span>
                )}
              </span>
            </div>

            {/* Pace Presets */}
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {(["1", "1.25", "2", "3", "auto_ramadan"] as PacePreset[]).map((preset) => {
                const active = state.pacePreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    data-testid={`huffaz-pace-${preset}`}
                    onClick={() => persistState((prev) => ({ ...prev, pacePreset: preset }))}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors whitespace-normal break-words leading-normal ${
                      isRtl ? "leading-[1.9]" : ""
                    }`}
                    style={{
                      background: active ? "var(--accent)" : "var(--surface-2)",
                      color: active ? "var(--on-accent)" : "var(--text-secondary)",
                      borderColor: active ? "var(--accent)" : "var(--border)",
                    }}
                  >
                    {strings.pacePresets[preset]}
                  </button>
                );
              })}
            </div>

            {/* Live Pace Summary Chip */}
            <div
              className="p-2.5 rounded-xl border text-xs space-y-1 min-w-0"
              style={{
                background: "var(--surface-2)",
                borderColor: "var(--border)",
              }}
              data-testid="huffaz-pace-summary"
            >
              <p className={`font-semibold text-[var(--accent-text)] whitespace-normal break-words ${isRtl ? "leading-[2.0] py-0.5" : "leading-snug"}`}>
                {strings.autoPaceSummary(
                  paceInfo.juzPerDay,
                  paceInfo.daysLeftToRamadan,
                  paceInfo.isRamadan,
                  isRtl ? paceInfo.ramadanStartLabelUr : paceInfo.ramadanStartLabel
                )}
              </p>
              <p className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[2.0] py-0.5" : "leading-snug"}`}>
                {strings.paceEstimateLine(
                  paceInfo.juzPerDay,
                  paceInfo.estimatedDaysToComplete,
                  paceInfo.remainingJuz
                )}
              </p>
            </div>

            {/* Daily Sabaq / Sabqi / Manzil Checklist */}
            <div className="space-y-2 min-w-0">
              <p className={`text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                {strings.dailyChecklistTitle}
              </p>
              {(
                [
                  { key: "sabaq" as const, title: strings.sabaqTitle, desc: strings.sabaqDesc },
                  { key: "sabqi" as const, title: strings.sabqiTitle, desc: strings.sabqiDesc },
                  { key: "manzil" as const, title: strings.manzilTitle, desc: strings.manzilDesc },
                ] as const
              ).map((item) => {
                const checked =
                  state.dailyRevision.dateKey === todayKey && Boolean(state.dailyRevision[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    data-testid={`huffaz-check-${item.key}`}
                    onClick={() => toggleDailyTask(item.key)}
                    className="w-full min-w-0 p-2.5 rounded-xl border flex items-center justify-between gap-2.5 text-left rtl:text-right transition-colors active:scale-[0.99]"
                    style={{
                      background: checked ? "var(--accent-soft)" : "var(--surface-2)",
                      borderColor: checked ? "var(--accent)" : "var(--border)",
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-bold text-[var(--text-primary)] whitespace-normal break-words ${
                          isRtl ? "leading-[2.0] py-0.5" : "leading-snug"
                        }`}
                      >
                        {item.title}
                      </p>
                      <p
                        className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words ${
                          isRtl ? "leading-[2.05] py-0.5" : "leading-snug"
                        }`}
                      >
                        {item.desc}
                      </p>
                    </div>
                    <span
                      className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0"
                      style={{
                        background: checked ? "var(--accent)" : "var(--surface)",
                        borderColor: checked ? "var(--accent)" : "var(--border)",
                        color: checked ? "var(--on-accent)" : "transparent",
                      }}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* SECTION 3: MUTASHABIHAT & WEAK-SPOT LOG                           */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          <Card className="p-3.5 sm:p-4 space-y-3.5 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Repeat className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <h2
                  className={`text-sm font-bold text-[var(--text-primary)] whitespace-normal break-words ${
                    isRtl ? "leading-[1.95] py-0.5" : "leading-snug"
                  }`}
                >
                  {strings.mutashabihatTitle}
                </h2>
              </div>
              <p
                className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words mt-0.5 ${
                  isRtl ? "leading-[1.95] py-0.5" : "leading-snug"
                }`}
              >
                {strings.mutashabihatSub}
              </p>
            </div>

            <form
              onSubmit={handleAddMutashabih}
              className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-2.5 min-w-0"
            >
              {/* Compact 2-Column Numeric Pair (Juz + Ayah) */}
              <div className="grid grid-cols-2 gap-2 min-w-0">
                <div className="min-w-0">
                  <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                    {strings.juzSelectLabel}
                  </label>
                  <select
                    data-testid="mut-juz-select"
                    value={mutJuz}
                    onChange={(e) => setMutJuz(Number(e.target.value) || 1)}
                    className="w-full min-w-0 min-h-[40px] py-1.5 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)]"
                  >
                    {CANONICAL_JUZ_META.map((j) => (
                      <option key={j.number} value={j.number}>
                        {j.number}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                    {strings.primaryAyahLabel}
                  </label>
                  <input
                    data-testid="mut-primary-ayah"
                    type="number"
                    dir="ltr"
                    style={{ fontFamily: "var(--font-sans, sans-serif)" }}
                    min={1}
                    max={getSurahInfo(mutPrimarySurah)?.numberOfAyahs || 286}
                    value={mutPrimaryAyah}
                    onChange={(e) => setMutPrimaryAyah(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] py-2 leading-normal px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] tabular-nums"
                  />
                </div>
              </div>

              {/* Full-Width Primary Surah Select (localized deterministic script) */}
              <div className="w-full min-w-0">
                <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                  {strings.primarySurahLabel}
                </label>
                <select
                  data-testid="mut-primary-surah"
                  dir={isRtl ? "rtl" : "ltr"}
                  value={mutPrimarySurah}
                  onChange={(e) => setMutPrimarySurah(Number(e.target.value) || 1)}
                  className="w-full min-w-0 min-h-[42px] py-2 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] leading-normal"
                >
                  {surahSummaries.map((s) => (
                    <option key={s.number} value={s.number}>
                      {formatSurahOption(s)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Full-Width Similar Surah Select (localized deterministic script) */}
              <div className="w-full min-w-0">
                <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                  {strings.similarSurahLabel}
                </label>
                <select
                  data-testid="mut-pair-surah"
                  dir={isRtl ? "rtl" : "ltr"}
                  value={mutPairSurah}
                  onChange={(e) => setMutPairSurah(e.target.value)}
                  className="w-full min-w-0 min-h-[42px] py-2 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] leading-normal"
                >
                  <option value="">{strings.similarSurahNone}</option>
                  {surahSummaries.map((s) => (
                    <option key={s.number} value={String(s.number)}>
                      {formatSurahOption(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-full min-w-0">
                <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                  {strings.similarAyahLabel}
                </label>
                <input
                  data-testid="mut-pair-ayah"
                  type="number"
                  dir="ltr"
                  style={{ fontFamily: "var(--font-sans, sans-serif)" }}
                  min={1}
                  max={mutPairSurah ? getSurahInfo(Number(mutPairSurah))?.numberOfAyahs || 286 : 286}
                  disabled={!mutPairSurah}
                  value={mutPairAyah}
                  onChange={(e) => setMutPairAyah(e.target.value)}
                  className="w-full min-w-0 min-h-[44px] py-2 leading-normal px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] tabular-nums disabled:opacity-50"
                />
              </div>

              <div className="w-full min-w-0">
                <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                  {strings.noteLabel}
                </label>
                <input
                  data-testid="mut-note-input"
                  type="text"
                  value={mutNote}
                  onChange={(e) => setMutNote(e.target.value)}
                  placeholder={strings.notePlaceholder}
                  className={`w-full min-w-0 min-h-[42px] py-2 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] ${
                    isRtl ? "leading-[1.9]" : "leading-normal"
                  }`}
                />
              </div>

              <Button
                type="submit"
                size="sm"
                data-testid="huffaz-add-mutashabih"
                className="w-full min-h-[42px] h-auto py-2 text-xs font-bold whitespace-normal leading-normal"
              >
                <Plus className="w-3.5 h-3.5 me-1 shrink-0" />
                {strings.addMutashabihBtn}
              </Button>
            </form>

            {/* Filter Strip (wraps cleanly, zero left-edge clipping of پختہ ✓) */}
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <select
                data-testid="mut-filter-juz"
                value={mutFilterJuz}
                onChange={(e) => setMutFilterJuz(e.target.value)}
                className="min-h-[36px] py-1.5 px-2.5 max-w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[11px] font-semibold text-[var(--text-primary)] leading-normal"
              >
                <option value="all">{strings.filterAllJuz}</option>
                {CANONICAL_JUZ_META.map((j) => (
                  <option key={j.number} value={String(j.number)}>
                    {strings.juzLabel(j.number)}
                  </option>
                ))}
              </select>

              {(
                [
                  { id: "all" as MutashabihStatusFilter, label: strings.allFilter },
                  { id: "unresolved" as MutashabihStatusFilter, label: strings.filterUnresolved },
                  { id: "mastered" as MutashabihStatusFilter, label: strings.filterMastered },
                ] as const
              ).map((f) => {
                const active = mutFilterStatus === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    data-testid={`mut-filter-status-${f.id}`}
                    onClick={() => setMutFilterStatus(f.id)}
                    className="px-3 min-h-[34px] py-1.5 rounded-full text-[11px] font-semibold border transition-colors leading-normal whitespace-nowrap"
                    style={{
                      background: active ? "var(--accent)" : "var(--surface-2)",
                      color: active ? "var(--on-accent)" : "var(--text-secondary)",
                      borderColor: active ? "var(--accent)" : "var(--border)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Mutashabihat Entries */}
            {filteredMutashabihat.length === 0 ? (
              <p className={`text-xs text-center text-[var(--text-secondary)] py-4 border border-dashed border-[var(--border)] rounded-xl ${isRtl ? "leading-[2.0]" : ""}`}>
                {strings.mutashabihatEmpty}
              </p>
            ) : (
              <div className="space-y-2 min-w-0" data-testid="huffaz-mutashabihat-list">
                {filteredMutashabihat.map((item) => {
                  const pSurahName = formatSurahDisplayName(item.primarySurah);
                  const pairSurahName = item.pairSurah
                    ? formatSurahDisplayName(item.pairSurah)
                    : "";
                  return (
                    <div
                      key={item.id}
                      data-testid={`mut-item-${item.primarySurah}-${item.primaryAyah}`}
                      className="p-3 rounded-xl border space-y-2 min-w-0"
                      style={{
                        background: item.mastered ? "var(--accent-soft)" : "var(--surface-2)",
                        borderColor: item.mastered ? "var(--accent)" : "var(--border)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className={`flex items-center gap-1.5 flex-wrap text-xs font-bold text-[var(--text-primary)] ${isRtl ? "leading-[1.9]" : ""}`}>
                            <span
                              className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--accent-text)]"
                            >
                              {isRtl ? (
                                <>
                                  پارہ <bdi dir="ltr">{item.juz}</bdi>
                                </>
                              ) : (
                                strings.juzLabel(item.juz)
                              )}
                            </span>
                            <span>
                              {pSurahName}{" "}
                              <bdi dir="ltr">
                                {item.primarySurah}:{item.primaryAyah}
                              </bdi>
                            </span>
                            {item.pairSurah && (
                              <span className="text-[var(--accent-text)]">
                                ↔ {pairSurahName}{" "}
                                <bdi dir="ltr">
                                  {item.pairSurah}:{item.pairAyah}
                                </bdi>
                              </span>
                            )}
                          </div>
                          {item.note && (
                            <p className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[1.9]" : "leading-snug"}`}>
                              {item.note}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            persistState((prev) => ({
                              ...prev,
                              mutashabihat: prev.mutashabihat.filter((m) => m.id !== item.id),
                            }))
                          }
                          aria-label={strings.deleteBtn}
                          className="p-1 text-[var(--text-secondary)] hover:text-rose-500 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            navigate(`/quran/${item.primarySurah}?ayah=${item.primaryAyah}`)
                          }
                          className="min-h-[32px] h-auto py-1 px-2.5 text-[11px] leading-normal"
                        >
                          <BookOpen className="w-3 h-3 me-1 shrink-0" />
                          {strings.openPrimaryBtn}
                        </Button>
                        {item.pairSurah && item.pairAyah && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              navigate(`/quran/${item.pairSurah}?ayah=${item.pairAyah}`)
                            }
                            className="min-h-[32px] h-auto py-1 px-2.5 text-[11px] leading-normal"
                          >
                            <BookOpen className="w-3 h-3 me-1 shrink-0" />
                            {strings.openSimilarBtn}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant={item.mastered ? "default" : "secondary"}
                          onClick={() =>
                            persistState((prev) => ({
                              ...prev,
                              mutashabihat: prev.mutashabihat.map((m) =>
                                m.id === item.id ? { ...m, mastered: !m.mastered } : m
                              ),
                            }))
                          }
                          className="min-h-[32px] h-auto py-1 px-2.5 text-[11px] ms-auto leading-normal"
                        >
                          <Check className="w-3 h-3 me-1 shrink-0" />
                          {item.mastered ? strings.masteredPill : strings.markMasteredBtn}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* SECTION 4: TARAWEEH NIGHT STOPPING-POINT LOG (Worship Log Synced)  */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          <Card className="p-3.5 sm:p-4 space-y-3.5 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <Moon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <h2
                    className={`text-sm font-bold text-[var(--text-primary)] whitespace-normal break-words ${
                      isRtl ? "leading-[1.95] py-0.5" : "leading-snug"
                    }`}
                  >
                    {strings.nightsTitle}
                  </h2>
                </div>
                <p
                  className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words mt-0.5 ${
                    isRtl ? "leading-[1.95] py-0.5" : "leading-snug"
                  }`}
                >
                  {strings.nightsSub}
                </p>
              </div>
            </div>

            {/* 20 / 8 Rak'at Toggle + Short-Surah Split 29-30 (clean wrapping rows) */}
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] max-w-full"
                role="radiogroup"
              >
                {([20, 8] as const).map((fmt) => {
                  const active = state.taraweehFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      data-testid={`huffaz-format-${fmt}`}
                      onClick={() => persistState((prev) => ({ ...prev, taraweehFormat: fmt }))}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors leading-normal whitespace-nowrap"
                      style={{
                        background: active ? "var(--accent)" : "transparent",
                        color: active ? "var(--on-accent)" : "var(--text-secondary)",
                      }}
                    >
                      {fmt === 20 ? strings.format20Rakat : strings.format8Rakat}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 min-w-0 max-w-full">
                <span
                  className={`text-[11px] font-medium text-[var(--text-secondary)] whitespace-normal break-words min-w-0 ${
                    isRtl ? "leading-[1.9] py-0.5" : "leading-snug"
                  }`}
                >
                  {strings.shortSurahSplitLabel}
                </span>
                <Switch
                  data-testid="huffaz-short-split-switch"
                  checked={state.shortSurahSplit29_30}
                  onCheckedChange={(checked) =>
                    persistState((prev) => ({ ...prev, shortSurahSplit29_30: checked }))
                  }
                />
              </div>
            </div>

            <p className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[2.0] py-0.5" : "leading-relaxed"}`}>
              {strings.rakatGuidance(state.taraweehFormat, state.shortSurahSplit29_30)}
            </p>

            {/* Quick-Resume Banner */}
            {latestSavedNight && (
              <div
                data-testid="huffaz-night-resume-banner"
                className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 min-w-0"
                style={{
                  background: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                }}
              >
                <p className={`text-xs font-bold text-[var(--accent-text)] whitespace-normal break-words min-w-0 flex-1 ${isRtl ? "leading-[1.95]" : "leading-snug"}`}>
                  {strings.lastNightResumeLabel(
                    latestSavedNight.night,
                    latestSavedNight.juz,
                    formatSurahDisplayName(latestSavedNight.surah),
                    latestSavedNight.ayah
                  )}
                </p>
                <Button
                  type="button"
                  size="sm"
                  data-testid="huffaz-resume-mushaf-btn"
                  onClick={() =>
                    navigate(`/quran/${latestSavedNight.surah}?ayah=${latestSavedNight.ayah}`)
                  }
                  className="shrink-0 min-h-[34px] h-auto py-1.5 px-2.5 text-[11px] font-bold leading-normal"
                >
                  {strings.openResumeMushafBtn}
                </Button>
              </div>
            )}

            {/* 6-Column x 5-Row Night Grid (Zero cramping on 320px–360px) */}
            <div className="grid grid-cols-6 gap-1.5 min-w-0" data-testid="huffaz-nights-grid">
              {Array.from({ length: 30 }).map((_, idx) => {
                const n = idx + 1;
                const isDone = Boolean(syncedNightsDone[n]);
                const isSelected = activeNightNum === n;
                const hasStop = Boolean(state.nights[n]);
                return (
                  <button
                    key={n}
                    type="button"
                    data-testid={`huffaz-night-cell-${n}`}
                    data-done={isDone ? "true" : "false"}
                    onClick={() => handleSelectNight(n)}
                    className="min-h-[38px] rounded-lg flex items-center justify-center text-center text-xs font-bold p-0 transition-transform active:scale-95"
                    style={
                      isDone
                        ? {
                            background: "var(--accent)",
                            color: "var(--on-accent)",
                            border: isSelected ? "2px solid var(--text-primary)" : "1px solid var(--accent)",
                          }
                        : isSelected
                          ? {
                              background: "var(--accent-soft)",
                              color: "var(--accent-text)",
                              border: "2px solid var(--accent)",
                            }
                          : hasStop
                            ? {
                                background: "var(--surface-2)",
                                color: "var(--accent-text)",
                                border: "1px solid var(--accent)",
                              }
                            : {
                                background: "var(--surface-2)",
                                color: "var(--text-secondary)",
                                border: "1px solid var(--border)",
                              }
                    }
                  >
                    <span dir="ltr" className="inline-block font-sans tabular-nums leading-none text-center">
                      {n}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Night Editor Card */}
            <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <span className={`text-xs font-bold text-[var(--text-primary)] whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                  {strings.nightLabel(activeNightNum)} · {strings.stoppedAtLabel}
                </span>
                <span
                  className="text-[10px] font-bold px-2.5 py-0.5 rounded-full leading-normal shrink-0"
                  style={{
                    background: isActiveNightDone ? "var(--accent)" : "var(--surface)",
                    color: isActiveNightDone ? "var(--on-accent)" : "var(--text-secondary)",
                    border: "1px solid var(--border)",
                  }}
                >
                  {isActiveNightDone ? strings.nightSyncedDone : strings.juzLabel(nightJuzInput)}
                </span>
              </div>

              {/* Paired numeric inputs (Juz + Ayah) */}
              <div className="grid grid-cols-2 gap-2 min-w-0">
                <div className="min-w-0">
                  <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                    {strings.juzSelectLabel}
                  </label>
                  <select
                    data-testid="night-stop-juz"
                    value={nightJuzInput}
                    onChange={(e) => setNightJuzInput(Number(e.target.value) || 1)}
                    className="w-full min-w-0 min-h-[40px] py-1.5 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)]"
                  >
                    {CANONICAL_JUZ_META.map((j) => (
                      <option key={j.number} value={j.number}>
                        {j.number}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                    {strings.primaryAyahLabel}
                  </label>
                  <input
                    data-testid="night-stop-ayah"
                    type="number"
                    dir="ltr"
                    style={{ fontFamily: "var(--font-sans, sans-serif)" }}
                    min={1}
                    max={getSurahInfo(nightSurahInput)?.numberOfAyahs || 286}
                    value={nightAyahInput}
                    onChange={(e) => setNightAyahInput(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] py-2 leading-normal px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] tabular-nums"
                  />
                </div>
              </div>

              {/* Full-Width Primary Surah Select (localized deterministic script) */}
              <div className="w-full min-w-0">
                <label className={`block text-[10px] font-semibold text-[var(--text-secondary)] mb-1 ${isRtl ? "leading-[1.8]" : ""}`}>
                  {strings.primarySurahLabel}
                </label>
                <select
                  data-testid="night-stop-surah"
                  dir={isRtl ? "rtl" : "ltr"}
                  value={nightSurahInput}
                  onChange={(e) => setNightSurahInput(Number(e.target.value) || 1)}
                  className="w-full min-w-0 min-h-[42px] py-2 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] leading-normal"
                >
                  {surahSummaries.map((s) => (
                    <option key={s.number} value={s.number}>
                      {formatSurahOption(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-stretch gap-2 min-w-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="huffaz-save-night-stop"
                  onClick={handleSaveNightStop}
                  className="flex-1 min-w-[120px] min-h-[48px] h-auto py-2.5 px-3 text-xs font-bold whitespace-normal leading-[1.8]"
                >
                  {strings.saveStopBtn}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={isActiveNightDone ? "outline" : "default"}
                  data-testid="huffaz-toggle-night-done"
                  onClick={() => handleToggleNightDone(activeNightNum)}
                  className="flex-1 min-w-[120px] min-h-[48px] h-auto py-2.5 px-3 text-xs font-bold whitespace-normal leading-[1.8]"
                >
                  <Star className="w-3.5 h-3.5 me-1 shrink-0" />
                  {isActiveNightDone ? strings.nightSyncedDone : strings.markNightDoneBtn}
                </Button>
              </div>
            </div>
          </Card>
        </div>

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* PORTALED JUZ DETAIL SHEET (<= 480px shell safe, Mushaf-safe jump) */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {selectedJuzMeta &&
          selectedJuzEntry &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
              onClick={() => setSelectedJuzNum(null)}
              role="dialog"
              aria-modal="true"
            >
              <div
                ref={sheetScrollRef}
                dir={isRtl ? "rtl" : "ltr"}
                data-testid="huffaz-juz-sheet"
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-[420px] max-h-[85vh] overflow-y-auto rounded-2xl p-4 sm:p-5 border border-[var(--border)] bg-[var(--surface)] shadow-xl space-y-4 ${isRtl ? "font-urdu" : ""}`}
                style={{ fontFamily: isRtl ? "var(--font-urdu), serif" : undefined }}
              >
                {/* Sheet Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-xs font-bold px-2 py-0.5 rounded-full"
                        style={{ background: "var(--accent)", color: "var(--on-accent)" }}
                      >
                        {strings.juzLabel(selectedJuzMeta.number)}
                      </span>
                      <span className="font-arabic text-base font-bold text-[var(--accent-text)]" dir="rtl">
                        {selectedJuzMeta.nameArabic}
                      </span>
                    </div>
                    <p className={`text-xs font-semibold text-[var(--text-primary)] mt-1 ${isRtl ? "leading-[1.9]" : ""}`}>
                      {strings.sheetRangeLabel(
                        `${formatSurahDisplayName(selectedJuzMeta.startSurahNumber)} (${selectedJuzMeta.startSurahNumber}:${selectedJuzMeta.startAyah})`,
                        `${formatSurahDisplayName(selectedJuzMeta.endSurahNumber)} (${selectedJuzMeta.endSurahNumber}:${selectedJuzMeta.endAyah})`
                      )}
                    </p>
                    <p className={`text-[11px] text-[var(--text-secondary)] ${isRtl ? "leading-[1.9]" : ""}`}>
                      {strings.sheetPagesLabel(selectedJuzMeta.startPage, selectedJuzMeta.endPage)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedJuzNum(null)}
                    aria-label={strings.closeBtn}
                    className="w-8 h-8 rounded-full border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Global Quran Progress Suggestion Banner */}
                {isSelectedJuzSuggested && selectedJuzEntry.status !== "ready" && (
                  <div
                    className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                    style={{
                      background: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                    }}
                  >
                    <span className="text-[11px] font-medium text-[var(--accent-text)]">
                      {strings.suggestedConfirmBanner}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      data-testid="huffaz-confirm-suggested-ready"
                      onClick={() => {
                        updateJuzMastery(selectedJuzMeta.number, { status: "ready" });
                        toast({ title: strings.toastJuzReadyConfirmed(selectedJuzMeta.number) });
                      }}
                      className="h-7 px-2.5 text-[11px] font-bold shrink-0"
                    >
                      {strings.confirmReadyBtn}
                    </Button>
                  </div>
                )}

                {/* Mastery Status Selector */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[var(--text-secondary)] block">
                    {strings.masteryStatusLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      ["not_started", "needs_work", "good", "ready"] as JuzMasteryStatus[]
                    ).map((st) => {
                      const active = selectedJuzEntry.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          data-testid={`huffaz-status-${st}`}
                          onClick={() => updateJuzMastery(selectedJuzMeta.number, { status: st })}
                          className="py-2 px-2.5 rounded-xl border text-xs font-bold transition-colors text-center"
                          style={{
                            background: active ? "var(--accent)" : "var(--surface-2)",
                            color: active ? "var(--on-accent)" : "var(--text-primary)",
                            borderColor: active ? "var(--accent)" : "var(--border)",
                          }}
                        >
                          {strings.statusLabels[st]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Daur Rounds Counter */}
                <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {strings.daurRoundsLabel}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      data-testid="huffaz-daur-dec"
                      onClick={() =>
                        updateJuzMastery(selectedJuzMeta.number, { daurDelta: -1 })
                      }
                      className="w-8 h-8"
                      disabled={selectedJuzEntry.daurRounds <= 0}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </Button>
                    <span
                      data-testid="huffaz-daur-count"
                      className="w-8 text-center text-sm font-bold tabular-nums text-[var(--accent-text)]"
                    >
                      <bdi dir="ltr">{selectedJuzEntry.daurRounds}</bdi>
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      data-testid="huffaz-daur-inc"
                      onClick={() =>
                        updateJuzMastery(selectedJuzMeta.number, { daurDelta: 1 })
                      }
                      className="w-8 h-8"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Deep-Link Actions: Open Juz in Mushaf / Listen / Hifz Loop */}
                <div className="space-y-2 pt-1">
                  <Button
                    type="button"
                    data-testid="huffaz-open-juz-mushaf"
                    onClick={() =>
                      handleOpenJuzMushaf(
                        selectedJuzMeta.startSurahNumber,
                        selectedJuzMeta.startAyah
                      )
                    }
                    className="w-full min-h-[42px] h-auto py-2 text-xs font-bold whitespace-normal leading-normal"
                  >
                    <BookOpen className="w-4 h-4 me-1.5 shrink-0" />
                    {strings.openInMushafBtn}
                  </Button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      data-testid="huffaz-listen-juz-start"
                      onClick={() =>
                        handleListenJuzStart(
                          selectedJuzMeta.number,
                          selectedJuzMeta.startSurahNumber,
                          selectedJuzMeta.startAyah
                        )
                      }
                      className="min-h-[38px] h-auto py-2 text-xs font-semibold whitespace-normal leading-normal"
                    >
                      <Headphones className="w-3.5 h-3.5 me-1.5 shrink-0" />
                      {strings.listenJuzStartBtn}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      data-testid="huffaz-practice-hifz-loop"
                      onClick={() =>
                        handleOpenJuzHifzLoop(
                          selectedJuzMeta.startSurahNumber,
                          selectedJuzMeta.startAyah
                        )
                      }
                      className="min-h-[38px] h-auto py-2 text-xs font-semibold whitespace-normal leading-normal"
                    >
                      <RotateCcw className="w-3.5 h-3.5 me-1.5 shrink-0" />
                      {strings.practiceHifzLoopBtn}
                    </Button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    </LayoutManager>
  );
}
