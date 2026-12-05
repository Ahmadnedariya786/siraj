import { useMemo, useState, useEffect, memo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { goBackOrFallback } from "@/lib/navigation";
import { AppBar } from "@/components/AppBar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar, Moon, Sun, CheckCircle, TrendingUp, AlertCircle, ArrowLeft, MapPin, Clock, RefreshCw, Flame, Check, BookOpen, Minus, Plus, Star, Heart, Gift, Trophy, Droplet } from "lucide-react";
import { LayoutManager } from "@/components/LayoutManager";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useLocationState } from "@/lib/location-state";
import { AladhanAPI } from "@/lib/aladhan-api";
import { IslamicRamadanAPI } from "@/lib/islamic-fasting-api";
import { useIslamicCalendar } from "@/hooks/useIslamicCalendar";
import { RamadanNotifications } from "@/lib/ramadan-notifications";
import { useLanguage } from "@/contexts/LanguageContext-new";
import { convertGregorianToHijri, getStoredHijriOffset } from "@/lib/hijri-date";
import { computeRamadanWidgetSummary, daysUntilRamadan as getCanonicalDaysUntilRamadan, formatRamadanStartBanner } from "@/lib/widget-ramadan";
import { calculatePrayerTimes } from "@/lib/prayer-calculator";

const RAMADAN_STORAGE = 'ramadan-data';

interface RamadanData {
  fastingDays: string[]; // Array of date strings
  quranProgress: number; // Pages read (out of 604)
  dailyQuranGoal: number;
  startDate: string; // Ramadan start date
  tarawihPrayers: string[]; // Tarawih nights completed
  charityAmount: number; // Total charity given
  goodDeeds: number; // Daily good deeds counter
  eidCountdown: number; // Days until Eid
  waterRemindersEnabled: boolean; // Water reminders after Iftar
}

interface NextEventCountdownCardProps {
  enabled: boolean;
  suhoorTime: string;
  iftarTime: string;
}

/**
 * Self-contained countdown card.
 * Owns its own interval and local state. Does NOT re-render the parent page.
 */
const NextEventCountdownCard = memo(function NextEventCountdownCard({
  enabled,
  suhoorTime,
  iftarTime,
}: NextEventCountdownCardProps) {
  const [event, setEvent] = useState<{ name: string; time: string; countdown: string } | null>(null);

  useEffect(() => {
    if (!enabled || !suhoorTime || !iftarTime) {
      setEvent(null);
      return;
    }

    const parseTimeToDate = (timeStr: string): Date => {
      const cleaned = timeStr.replace(/\s*\(.*?\)\s*/g, '').trim();
      const [time, period] = cleaned.split(' ');
      const [hours, minutes] = time.split(':').map(Number);
      const date = new Date();
      let hour24 = hours;
      if (period === 'PM' && hours !== 12) hour24 += 12;
      if (period === 'AM' && hours === 12) hour24 = 0;
      if (isNaN(hour24) || isNaN(minutes)) return date;
      date.setHours(hour24, minutes, 0, 0);
      return date;
    };

    const update = () => {
      const now = new Date();
      const suhoor = parseTimeToDate(suhoorTime);
      const iftar = parseTimeToDate(iftarTime);

      let next: { name: string; time: string; countdown: string } | null = null;

      if (suhoor > now) {
        const diff = suhoor.getTime() - now.getTime();
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        next = {
          name: 'Suhoor Ends',
          time: suhoorTime,
          countdown: hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`,
        };
      } else if (iftar > now) {
        const diff = iftar.getTime() - now.getTime();
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        next = {
          name: 'Iftar Time',
          time: iftarTime,
          countdown: hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`,
        };
      }

      setEvent(prev => {
        if (!prev && !next) return null;
        if (prev && next && prev.name === next.name && prev.time === next.time && prev.countdown === next.countdown) {
          return prev;
        }
        return next;
      });
    };

    update();
    const handle = setInterval(update, 1000);
    return () => clearInterval(handle);
  }, [enabled, suhoorTime, iftarTime]);

  if (!event) return null;

  return (
    <Card className="p-4 bg-gradient-to-r from-primary/10 to-primary/5 border-primary/20">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
            <Clock className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-sm font-medium text-primary">{event.name}</p>
            <p className="text-xs text-muted-foreground">in {event.countdown}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-primary">{event.time}</p>
        </div>
      </div>
    </Card>
  );
});

function formatSyncPrayerClock(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function subtractMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() - minutes * 60_000);
}

function getSyncLocalHijriFormatted(): string {
  const unified = convertGregorianToHijri(new Date(), getStoredHijriOffset());
  return unified?.formattedHijri || '';
}

export default function RamadanMode() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { toast } = useToast();
  const location = useLocationState();
  const [hijriOffset, setHijriOffset] = useState<number>(() => getStoredHijriOffset());

  useEffect(() => {
    const syncOffset = () => {
      const next = getStoredHijriOffset();
      setHijriOffset(next);
      setHijriDate(getSyncLocalHijriFormatted());
    };
    window.addEventListener('hijri-date-offset-changed', syncOffset);
    return () => window.removeEventListener('hijri-date-offset-changed', syncOffset);
  }, []);

  const syncRamadanSummary = useMemo(
    () => computeRamadanWidgetSummary(new Date(), { hijriOffset }),
    [hijriOffset]
  );
  const initialOfflineTimes = useMemo(() => {
    try {
      const times = calculatePrayerTimes(location.latitude, location.longitude, new Date());
      const suhoor = subtractMinutes(times.fajr, 10);
      const iftar = times.sunset || times.maghrib;
      const diffMs = Math.max(0, iftar.getTime() - suhoor.getTime());
      const hrs = Math.floor(diffMs / 3_600_000);
      const mins = Math.floor((diffMs % 3_600_000) / 60_000);
      return {
        suhoor: formatSyncPrayerClock(suhoor),
        iftar: formatSyncPrayerClock(iftar),
        duration: `${hrs}h ${mins}m`,
      };
    } catch {
      return { suhoor: '05:46 AM', iftar: '05:55 PM', duration: '12h 09m' };
    }
  }, [location.latitude, location.longitude]);

  const [suhoorTime, setSuhoorTime] = useState<string>(initialOfflineTimes.suhoor);
  const [iftarTime, setIftarTime] = useState<string>(initialOfflineTimes.iftar);
  const [loadingTimes, setLoadingTimes] = useState(false);
  const [apiSource, setApiSource] = useState<'islamic' | 'aladhan' | 'fallback'>('fallback');
  const [fastingDuration, setFastingDuration] = useState<string>(initialOfflineTimes.duration);
  const [hijriDate, setHijriDate] = useState<string>(() => getSyncLocalHijriFormatted());
  const [dailyDua, setDailyDua] = useState<{ title: string; arabic: string; translation: string; transliteration: string; reference: string } | null>(null);
  const [dailyHadith, setDailyHadith] = useState<{ arabic: string; english: string; source: string; grade: string } | null>(null);
  const [ramadanYear, setRamadanYear] = useState<number>(() => syncRamadanSummary.ramadanHijriYear);

  // Use Islamic calendar hook alongside synchronous single-source local Hijri helper
  const { isRamadan, ramadanDay, error: islamicError } = useIslamicCalendar();
  const effectiveIsRamadan = syncRamadanSummary.isRamadan || isRamadan;
  const effectiveRamadanDay = syncRamadanSummary.isRamadan ? syncRamadanSummary.ramadanDay : ramadanDay;
  const effectiveDaysUntilRamadan = effectiveIsRamadan
    ? 0
    : getCanonicalDaysUntilRamadan(new Date(), hijriOffset);
  const nextRamadanBanner = formatRamadanStartBanner(
    effectiveDaysUntilRamadan,
    syncRamadanSummary.ramadanStartMonthYear
  );
  const nextRamadanHijriYear = Math.max(ramadanYear, syncRamadanSummary.ramadanHijriYear);
  const effectiveHijriDate = hijriDate || getSyncLocalHijriFormatted();
  
  const [data, setData] = useState<RamadanData>({
    fastingDays: [],
    quranProgress: 0,
    dailyQuranGoal: 20,
    startDate: new Date().toISOString(),
    tarawihPrayers: [],
    charityAmount: 0,
    goodDeeds: 0,
    eidCountdown: 30,
    waterRemindersEnabled: true
  });
  const [currentDay, setCurrentDay] = useState(1);
  const [todayFasted, setTodayFasted] = useState(false);

  useEffect(() => {
    // Load saved data
    const saved = localStorage.getItem(RAMADAN_STORAGE);
    if (saved) {
      const parsed = JSON.parse(saved) as RamadanData;
      setData(parsed);

      // Update current Ramadan day only from 1 Ramadan onward
      if (effectiveIsRamadan && effectiveRamadanDay > 0) {
        setCurrentDay(effectiveRamadanDay);
      }

      // Check if today is fasted
      setTodayFasted(parsed.fastingDays.includes(new Date().toDateString()));
    }

    // Background API refresh for Suhoor/Iftar
    loadRamadanTimes();
  }, []);

  const loadRamadanTimes = async () => {
    try {
      // Refresh Suhoor/Iftar from Aladhan API (precaution: Suhoor = Fajr -10m, Iftar = sunset base)
      const hasValidCache = AladhanAPI.isCachedDataValid();

      if (!hasValidCache) {
        await AladhanAPI.fetchMonthlyCalendar(
          location.latitude,
          location.longitude,
          undefined,
          undefined,
          3 // Muslim World League method
        );
      }

      const result = await AladhanAPI.getTodaysPrayerTimes(location.latitude, location.longitude, 3);
      const timings = result.timings;
      const fajrDate = parseTimeToDate(formatTime(timings.Fajr));
      const suhoorPrecaution = timings.Imsak
        ? formatTime(timings.Imsak)
        : formatTimeFromDate(subtractMinutes(fajrDate, 10));
      const iftarSunset = formatTime(timings.Sunset || timings.Maghrib);

      setSuhoorTime(suhoorPrecaution);
      setIftarTime(iftarSunset);
      setFastingDuration(calculateDuration(suhoorPrecaution, iftarSunset));
      setApiSource('aladhan');
      setRamadanYear(syncRamadanSummary.ramadanHijriYear);

      // Optional Islamic API enrichment for dua/hadith only
      try {
        const ramadanData = await IslamicRamadanAPI.getTodaysRamadanTimes(
          location.latitude,
          location.longitude,
          3
        );
        if (ramadanData.fullData.status === 'success' && ramadanData.fullData.resource) {
          setDailyDua(ramadanData.fullData.resource.dua);
          setDailyHadith(ramadanData.fullData.resource.hadith);
        }
      } catch (islamicErr) {
        console.debug('Islamic Ramadan resource enrich skipped:', islamicErr);
      }

      // Schedule Ramadan notifications if it's Ramadan
      if (effectiveIsRamadan && effectiveRamadanDay > 0) {
        const ramadanNotifications = RamadanNotifications.getInstance();
        await ramadanNotifications.scheduleDailyRamadanNotifications(
          timings.Fajr,
          timings.Maghrib,
          timings.Isha,
          location.locationName,
          effectiveRamadanDay,
          data.waterRemindersEnabled
        );
      }
    } catch (error) {
      console.error('Aladhan refresh failed, keeping offline Fajr -10m calculation:', error);
      setApiSource('fallback');
      setSuhoorTime(initialOfflineTimes.suhoor);
      setIftarTime(initialOfflineTimes.iftar);
      setFastingDuration(initialOfflineTimes.duration);
      setHijriDate(getSyncLocalHijriFormatted());
    } finally {
      setLoadingTimes(false);
    }
  };


  // Helper function to parse time string to Date
  const parseTimeToDate = (timeStr: string): Date => {
    const cleaned = timeStr.replace(/\s*\(.*?\)\s*/g, '').trim();
    const [time, period] = cleaned.split(' ');
    const [hours, minutes] = time.split(':').map(Number);
    
    const date = new Date();
    let hour24 = hours;
    
    if (period === 'PM' && hours !== 12) hour24 += 12;
    if (period === 'AM' && hours === 12) hour24 = 0;
    
    if (isNaN(hour24) || isNaN(minutes)) return date;
    date.setHours(hour24, minutes, 0, 0);
    return date;
  };

  // Helper function to calculate duration between time strings
  const calculateDuration = (suhoorStr: string, iftarStr: string): string => {
    try {
      const suhoor = parseTimeToDate(suhoorStr);
      const iftar = parseTimeToDate(iftarStr);
      
      let diff = iftar.getTime() - suhoor.getTime();
      if (diff < 0) diff += 24 * 60 * 60 * 1000; // Add 24 hours if next day
      
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      
      return `${hours}h ${minutes}m`;
    } catch {
      return initialOfflineTimes.duration;
    }
  };

  // Helper function to calculate duration between Date objects
  const calculateDurationFromDates = (suhoor: Date, iftar: Date): string => {
    try {
      let diff = iftar.getTime() - suhoor.getTime();
      if (diff < 0) diff += 24 * 60 * 60 * 1000; // Add 24 hours if next day
      
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      
      return `${hours}h ${minutes}m`;
    } catch {
      return initialOfflineTimes.duration;
    }
  };

  // Helper function to format time from API
  const formatTime = (timeStr: string): string => {
    const cleaned = timeStr.replace(/\s*\(.*?\)\s*/g, '').trim();
    const [hours, minutes] = cleaned.split(':').map(Number);
    const date = new Date();
    if (isNaN(hours) || isNaN(minutes)) return '--:--';
    date.setHours(hours, minutes, 0, 0);

    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  // Helper function to format Date to time string
  const formatTimeFromDate = (date: Date): string => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  // Initialize prayer times when location changes
  useEffect(() => {
    if (location.latitude && location.longitude) {
      loadRamadanTimes();
    }
  }, [location.latitude, location.longitude]);


  const saveData = (newData: RamadanData) => {
    setData(newData);
    localStorage.setItem(RAMADAN_STORAGE, JSON.stringify(newData));
  };

  const toggleTodayFast = () => {
    const today = new Date().toDateString();
    let newFastingDays = [...data.fastingDays];

    if (todayFasted) {
      newFastingDays = newFastingDays.filter(d => d !== today);
      setTodayFasted(false);
    } else {
      newFastingDays.push(today);
      setTodayFasted(true);
    }

    saveData({ ...data, fastingDays: newFastingDays });
    toast({ title: todayFasted ? "Fast unmarked" : "Fast recorded! Mubarak!" });
  };

  const updateQuranProgress = (delta: number) => {
    const newProgress = Math.max(0, Math.min(604, data.quranProgress + delta));
    saveData({ ...data, quranProgress: newProgress });
  };

  const toggleTarawih = () => {
    const tonight = new Date().toDateString();
    let newTarawihPrayers = [...data.tarawihPrayers];

    if (newTarawihPrayers.includes(tonight)) {
      newTarawihPrayers = newTarawihPrayers.filter(d => d !== tonight);
      toast({ title: "Tarawih prayer unmarked" });
    } else {
      newTarawihPrayers.push(tonight);
      toast({ title: "Tarawih prayer recorded! May Allah accept it!" });
    }

    saveData({ ...data, tarawihPrayers: newTarawihPrayers });
  };

  const addCharity = (amount: number) => {
    const newAmount = Math.max(0, data.charityAmount + amount);
    saveData({ ...data, charityAmount: newAmount });
    if (amount > 0) {
      toast({ title: `Charity added: $${amount}`, description: "May Allah multiply your reward!" });
    }
  };

  const addGoodDeed = () => {
    const newCount = data.goodDeeds + 1;
    saveData({ ...data, goodDeeds: newCount });
    toast({ title: "Good deed recorded!", description: "Every good deed is multiplied in Ramadan!" });
  };

  const toggleWaterReminders = () => {
    const newEnabled = !data.waterRemindersEnabled;
    saveData({ ...data, waterRemindersEnabled: newEnabled });
    toast({ 
      title: newEnabled ? "Water reminders enabled!" : "Water reminders disabled",
      description: newEnabled 
        ? "You'll receive water reminders after Iftar to stay hydrated."
        : "Water reminders have been turned off."
    });
  };

  const calculateEidCountdown = () => {
    if (!isRamadan) return data.eidCountdown;
    const remainingDays = 30 - ramadanDay;
    return Math.max(0, remainingDays);
  };

  const quranPercentage = (data.quranProgress / 604) * 100;
  const juzCompleted = Math.floor(data.quranProgress / 20);
  const fastingPercentage = (data.fastingDays.length / 30) * 100;

  const resetRamadan = () => {
    const newData: RamadanData = {
      fastingDays: [],
      quranProgress: 0,
      dailyQuranGoal: 20,
      startDate: new Date().toISOString(),
      tarawihPrayers: [],
      charityAmount: 0,
      goodDeeds: 0,
      eidCountdown: 30,
      waterRemindersEnabled: data.waterRemindersEnabled
    };
    saveData(newData);
    setCurrentDay(1);
    setTodayFasted(false);
    toast({ title: "Ramadan tracker reset" });
  };

  return (
    <LayoutManager>
      <div className="min-h-screen bg-transparent relative z-10">
        <AppBar title={t("ramadanMode") || "Ramadan Mode"} />

        <div className="max-w-lg mx-auto p-4 space-y-4">
          {/* Header */}
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => goBackOrFallback(navigate, '/dashboard')} className="rounded-full">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-bold font-arabic">رمضان مبارك</h1>
              <p className="text-sm text-muted-foreground">Ramadan Mubarak</p>
            </div>
            <div className="text-right shrink-0" data-testid="ramadan-header-counter">
              {effectiveIsRamadan ? (
                <>
                  <p className="text-2xl font-bold text-primary">Day {effectiveRamadanDay}</p>
                  <p className="text-xs text-muted-foreground">of 30</p>
                </>
              ) : (
                <p className="text-xs font-semibold text-primary leading-snug max-w-[165px]">
                  {nextRamadanBanner}
                </p>
              )}
            </div>
          </div>

          {/* Ramadan Status */}
          <>
              <Card className={`p-4 ${effectiveIsRamadan ? 'bg-[var(--accent-soft)] border border-[var(--border)]' : 'bg-muted/30'}`}>
                <div className="text-center space-y-2">
                                    
                  {effectiveIsRamadan ? (
                    <>
                      <div className="flex items-center justify-center gap-2">
                        <Moon className="w-5 h-5 text-[var(--accent)]" />
                        <p className="font-semibold text-[var(--accent-text)]">Ramadan Active</p>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Day {effectiveRamadanDay} of 30
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {effectiveHijriDate}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-center gap-2">
                        <Calendar className="w-5 h-5 text-muted-foreground" />
                        <p className="font-semibold text-muted-foreground">Ramadan Not Started</p>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {nextRamadanBanner}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Current: {effectiveHijriDate}
                      </p>
                    </>
                  )}
                  {islamicError && (
                    <p className="text-xs text-red-500">
                      Calendar data unavailable
                    </p>
                  )}
                </div>
              </Card>

              {/* Eid Countdown */}
              {effectiveIsRamadan && (
                <Card className="p-4 bg-gradient-to-br from-yellow-500/20 to-orange-600/5 border-yellow-500/20">
                  <div className="text-center space-y-2">
                    <div className="flex items-center justify-center gap-2">
                      <Gift className="w-5 h-5 text-yellow-500" />
                      <p className="font-semibold text-yellow-600 dark:text-yellow-400">Eid Countdown</p>
                    </div>
                    <p className="text-3xl font-bold text-yellow-600 dark:text-yellow-400">
                      {calculateEidCountdown()}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      days until Eid al-Fitr
                    </p>
                    <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
                      <Star className="w-3 h-3" />
                      <span>Prepare for celebration!</span>
                      <Star className="w-3 h-3" />
                    </div>
                  </div>
                </Card>
              )}
          </>

          {/* Location Info */}
          <Card className="p-3 bg-muted/30">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <MapPin className="w-4 h-4" />
              <span>Location: {location.locationName}</span>
            </div>
          </Card>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4 bg-gradient-to-br from-blue-500/20 to-blue-600/5 border-blue-500/20">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center">
                    <Moon className="w-6 h-6 text-blue-500" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Suhoor Ends</p>
                    <p className="text-xl font-bold">
                      {loadingTimes ? initialOfflineTimes.suhoor : suhoorTime || initialOfflineTimes.suhoor}
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="p-4 bg-gradient-to-br from-orange-500/20 to-orange-600/5 border-orange-500/20">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-orange-500/20 flex items-center justify-center">
                    <Sun className="w-6 h-6 text-orange-500" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Iftar Time</p>
                    <p className="text-xl font-bold">
                      {loadingTimes ? initialOfflineTimes.iftar : iftarTime || initialOfflineTimes.iftar}
                    </p>
                  </div>
                </div>
              </Card>
            </div>
            <p className="text-[11px] text-center text-muted-foreground" data-testid="suhoor-iftar-caption">
              Suhoor = Fajr -10m precaution • Iftar = sunset base
            </p>

            {/* Fasting Duration */}
            {fastingDuration && (
              <Card className="p-3 bg-muted/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Fasting Duration</span>
                  </div>
                  <span className="text-sm font-bold text-primary">{fastingDuration}</span>
                </div>
              </Card>
            )}

            {/* Hijri Date (synchronous local Hijri service, strictly single-line at 360px) */}
            <Card className="p-3 bg-muted/30" data-testid="ramadan-hijri-row">
              <div className="flex items-center justify-between gap-2 flex-nowrap">
                <div className="flex items-center gap-1.5 shrink-0">
                  <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="text-xs sm:text-sm font-medium whitespace-nowrap">Hijri Date</span>
                </div>
                <span className="text-xs sm:text-sm text-muted-foreground whitespace-nowrap shrink-0 text-right">
                  {effectiveHijriDate}
                </span>
              </div>
            </Card>

            {/* API Source Indicator */}
            <Card className="p-3 bg-muted/30" data-testid="ramadan-source-row">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${
                    apiSource === 'islamic' ? 'bg-[var(--success)]' : 
                    apiSource === 'aladhan' ? 'bg-blue-500' : 'bg-orange-500'
                  }`} />
                  <span className="text-sm font-medium">Data Source</span>
                </div>
                <div className="text-right">
                  <span className={`text-xs capitalize block ${
                    apiSource === 'islamic' ? 'text-[var(--success)]' : 
                    apiSource === 'aladhan' ? 'text-blue-600' : 'text-orange-600'
                  }`}>
                    {apiSource === 'islamic' ? 'Islamic API' : 
                     apiSource === 'aladhan' ? 'Aladhan API' : 'Offline + Aladhan'}
                  </span>
                  <span className="text-xs text-muted-foreground block" data-testid="ramadan-data-source-year">
                    Ramadan {nextRamadanHijriYear} AH
                  </span>
                </div>
              </div>
            </Card>

            {/* Next Event Countdown */}
            <NextEventCountdownCard
              enabled={isRamadan}
              suhoorTime={suhoorTime}
              iftarTime={iftarTime}
            />

            {/* Refresh Button */}
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                IslamicRamadanAPI.clearCache();
                AladhanAPI.clearCachedData();
                loadRamadanTimes();
              }}
              disabled={loadingTimes}
            >
              {loadingTimes ? (
                <>
                  <RefreshCw className="w-4 h-4 ms-2 animate-spin" />
                  Updating Times...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4 ms-2" />
                  Refresh Ramadan Times
                </>
              )}
            </Button>
          </div>

          {/* Fasting Tracker */}
          <Card className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-5 h-5 text-primary" />
                <span className="font-medium">Fasting Progress</span>
              </div>
              <span className="text-sm text-muted-foreground">{data.fastingDays.length}/30 days</span>
            </div>

            <Progress value={fastingPercentage} className="h-3" />

            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 30 }).map((_, i) => {
                const dayDate = new Date(data.startDate);
                dayDate.setDate(dayDate.getDate() + i);
                const isFasted = data.fastingDays.includes(dayDate.toDateString());
                const isToday = i + 1 === currentDay;

                return (
                  <div
                    key={i}
                    className={`aspect-square rounded flex items-center justify-center text-xs font-medium ${isFasted
                      ? 'bg-[var(--success)] text-white'
                      : isToday
                        ? 'bg-primary/20 text-primary border-2 border-primary'
                        : 'bg-muted'
                      }`}
                  >
                    {i + 1}
                  </div>
                );
              })}
            </div>

            <Button
              className="w-full"
              variant={todayFasted ? "outline" : "default"}
              onClick={toggleTodayFast}
            >
              {todayFasted ? (
                <>
                  <Check className="w-4 h-4 ms-2" />
                  Today Fasted ✓
                </>
              ) : (
                "Mark Today as Fasted"
              )}
            </Button>
          </Card>

          {/* Daily Dua */}
          {dailyDua && (
            <Card className="p-4 space-y-4 bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface)] border border-[var(--border)]">
              <div className="flex items-center gap-2 mb-3">
                <BookOpen className="w-5 h-5 text-[var(--accent)]" />
                <span className="font-medium text-[var(--accent)]">Daily Dua</span>
              </div>
              
              <div className="space-y-3">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-2">{dailyDua.title}</h4>
                  <p className="text-right text-lg arabic-text leading-loose mb-2" dir="rtl">
                    {dailyDua.arabic}
                  </p>
                </div>
                
                <div className="text-xs text-muted-foreground space-y-1">
                  <p><strong>Transliteration:</strong> {dailyDua.transliteration}</p>
                  <p><strong>Translation:</strong> {dailyDua.translation}</p>
                  <p><strong>Reference:</strong> {dailyDua.reference}</p>
                </div>
              </div>
            </Card>
          )}

          {/* Daily Hadith */}
          {dailyHadith && (
            <Card className="p-4 space-y-4 bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-blue-500/20">
              <div className="flex items-center gap-2 mb-3">
                <BookOpen className="w-5 h-5 text-blue-600" />
                <span className="font-medium text-blue-600">Daily Hadith</span>
              </div>
              
              <div className="space-y-3">
                <div>
                  <p className="text-right text-lg arabic-text leading-loose mb-2" dir="rtl">
                    {dailyHadith.arabic}
                  </p>
                </div>
                
                <div className="text-xs text-muted-foreground space-y-1">
                  <p><strong>English:</strong> {dailyHadith.english}</p>
                  <p><strong>Source:</strong> {dailyHadith.source}</p>
                  <p><strong>Grade:</strong> {dailyHadith.grade}</p>
                </div>
              </div>
            </Card>
          )}
          <Card className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Star className="w-5 h-5 text-primary" />
                <span className="font-medium">Tarawih Prayers</span>
              </div>
              <span className="text-sm text-muted-foreground">{data.tarawihPrayers.length}/30 nights</span>
            </div>

            <Progress value={(data.tarawihPrayers.length / 30) * 100} className="h-3" />

            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 30 }).map((_, i) => {
                const nightDate = new Date(data.startDate);
                nightDate.setDate(nightDate.getDate() + i);
                const isCompleted = data.tarawihPrayers.includes(nightDate.toDateString());
                const isTonight = i + 1 === currentDay;

                return (
                  <div
                    key={i}
                    className={`aspect-square rounded flex items-center justify-center text-xs font-medium ${isCompleted
                      ? 'bg-purple-500 text-white'
                      : isTonight
                        ? 'bg-primary/20 text-primary border-2 border-primary'
                        : 'bg-muted'
                      }`}
                  >
                    {i + 1}
                  </div>
                );
              })}
            </div>

            <Button
              className="w-full"
              variant={data.tarawihPrayers.includes(new Date().toDateString()) ? "outline" : "default"}
              onClick={toggleTarawih}
            >
              {data.tarawihPrayers.includes(new Date().toDateString()) ? (
                <>
                  <Check className="w-4 h-4 ms-2" />
                  Tonight Tarawih ✓
                </>
              ) : (
                <>
                  <Star className="w-4 h-4 ms-2" />
                  Mark Tonight Tarawih
                </>
              )}
            </Button>
          </Card>

          {/* Water Reminders Settings */}
          <Card className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplet className="w-5 h-5 text-blue-500" />
                <span className="font-medium">Water Reminders</span>
              </div>
              <Switch
                checked={data.waterRemindersEnabled}
                onCheckedChange={toggleWaterReminders}
              />
            </div>
            
            <div className="text-sm text-muted-foreground space-y-2">
              <p>💧 <strong>After Iftar:</strong></p>
              <ul className="ms-4 space-y-1 text-xs">
                <li>• 15 min - First glass of water</li>
                <li>• 30 min - Stay hydrated</li>
                <li>• 45 min - Keep drinking water</li>
                <li>• 60 min - One hour after Iftar</li>
                <li>• 90 min - Hydration break</li>
                <li>• 120 min - Important hydration time</li>
                <li>• 150 min - Keep energy up</li>
                <li>• 180 min - Final reminder before Suhoor</li>
              </ul>
              
              <p className="mt-3">🌙 <strong>Before Suhoor:</strong></p>
              <ul className="ms-4 space-y-1 text-xs">
                <li>• 20 min after Suhoor starts - Final hydration before fasting</li>
              </ul>
              
              <p className="mt-3 text-xs text-muted-foreground">
                Helps maintain proper hydration during Ramadan fasting hours
              </p>
            </div>
          </Card>

          {/* Charity & Good Deeds */}
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4 bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface)] border border-[var(--border)]">
              <div className="flex items-center gap-2 mb-3">
                <Heart className="w-5 h-5 text-[var(--accent)]" />
                <span className="font-medium text-[var(--accent)]">Charity</span>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-[var(--text-primary)]">${data.charityAmount}</p>
                <p className="text-xs text-muted-foreground mb-3">total given</p>
                <div className="flex gap-1">
                  <Button variant="outline" size="sm" onClick={() => addCharity(-10)} disabled={data.charityAmount < 10}>
                    -$10
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => addCharity(10)}>
                    +$10
                  </Button>
                </div>
              </div>
            </Card>

            <Card className="p-4 bg-gradient-to-br from-blue-500/20 to-blue-600/5 border-blue-500/20">
              <div className="flex items-center gap-2 mb-3">
                <Trophy className="w-5 h-5 text-blue-500" />
                <span className="font-medium text-blue-600 dark:text-blue-400">Good Deeds</span>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{data.goodDeeds}</p>
                <p className="text-xs text-muted-foreground mb-3">this Ramadan</p>
                <Button variant="outline" size="sm" onClick={addGoodDeed} className="w-full">
                  + Add Deed
                </Button>
              </div>
            </Card>
          </div>
          <Card className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-primary" />
                <span className="font-medium">Quran Reading</span>
              </div>
              <span className="text-sm text-muted-foreground">Juz {juzCompleted}/30</span>
            </div>

            <Progress value={quranPercentage} className="h-3" />

            <div className="flex items-center justify-between">
              <div>
                <p className="text-3xl font-bold text-primary">{data.quranProgress}</p>
                <p className="text-xs text-muted-foreground">pages read (of 604)</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => updateQuranProgress(-1)}
                  disabled={data.quranProgress <= 0}
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => updateQuranProgress(1)}
                >
                  <Plus className="w-4 h-4" />
                </Button>
                <Button
                  variant="default"
                  onClick={() => updateQuranProgress(data.dailyQuranGoal)}
                >
                  +{data.dailyQuranGoal}
                </Button>
              </div>
            </div>

            <p className="text-xs text-muted-foreground text-center">
              Daily goal: {data.dailyQuranGoal} pages ({Math.round(604 / 30)} pages/day to finish)
            </p>
          </Card>

          {/* Ramadan Progress Summary */}
          <Card className="p-4 bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="w-5 h-5 text-primary" />
              <span className="font-medium text-primary">Ramadan Progress</span>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-[var(--accent)]">
                  {Math.round((data.fastingDays.length / 30) * 100)}%
                </div>
                <p className="text-xs text-muted-foreground">Fasting</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-500">
                  {Math.round((data.tarawihPrayers.length / 30) * 100)}%
                </div>
                <p className="text-xs text-muted-foreground">Tarawih</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-500">
                  {Math.round(quranPercentage)}%
                </div>
                <p className="text-xs text-muted-foreground">Quran</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-500">
                  {data.goodDeeds}
                </div>
                <p className="text-xs text-muted-foreground">Good Deeds</p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-primary/20">
              <p className="text-center text-sm text-muted-foreground">
                "Whoever fasts Ramadan out of faith and hope for reward, their past sins will be forgiven."
              </p>
              <p className="text-center text-xs text-muted-foreground mt-1">
                - Prophet Muhammad ﷺ
              </p>
            </div>
          </Card>
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              <span className="font-medium">Ramadan Calendar</span>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => (
                <div key={i} className="text-xs text-muted-foreground font-medium py-1">{day}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {/* Calculate starting day offset */}
              {Array.from({ length: new Date(data.startDate).getDay() }).map((_, i) => (
                <div key={`empty-${i}`} className="aspect-square" />
              ))}
              {Array.from({ length: 30 }).map((_, i) => {
                const dayDate = new Date(data.startDate);
                dayDate.setDate(dayDate.getDate() + i);
                const isFasted = data.fastingDays.includes(dayDate.toDateString());
                const isToday = i + 1 === currentDay;

                return (
                  <div
                    key={i}
                    className={`aspect-square rounded-full flex items-center justify-center text-xs ${isFasted
                      ? 'bg-[var(--success)] text-white'
                      : isToday
                        ? 'bg-primary text-primary-foreground'
                        : i + 1 < currentDay
                          ? 'bg-muted text-muted-foreground'
                          : 'text-foreground'
                      }`}
                  >
                    {i + 1}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Reset */}
          <Button variant="outline" className="w-full" onClick={resetRamadan}>
            Reset Ramadan Tracker
          </Button>
        </div>
      </div>

    </LayoutManager>
  );
}
