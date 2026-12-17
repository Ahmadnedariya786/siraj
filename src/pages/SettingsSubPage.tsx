import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useModalScrollLock } from '@/hooks/useModalScrollLock';
import { HijriBasisControl } from '@/components/HijriBasisControl';
import { JumuahPreviewSimulatorCard } from '@/components/JumuahPreviewSimulatorCard';
import { getJumuahSunnahCopy } from '@/lib/jumuah-sunnah';
import {
  areJumuahRemindersEnabled,
  setJumuahRemindersEnabled,
  JUMUAH_REMINDERS_CHANGED_EVENT,
} from '@/lib/jumuah-reminders';
import { getAppearanceUIStrings } from '@/lib/quran-guide-i18n';
import {
  ArrowLeft,
  Palette,
  Vibrate,
  Clock,
  Bell,
  Volume2,
  Database,
  HardDrive,
  ShieldCheck,
  Info,
  Mail,
  Globe,
  Trash2,
  Copy,
  AlertTriangle,
  X,
  Check,
  Activity,
  Download,
  RefreshCw,
  RotateCcw,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  Terminal,
  Sparkles,
  Shield,
  Moon,
  Sun,
  Sunrise,
  Calendar,
  Bookmark,
  BookOpen,
  LayoutGrid,
  Calculator,
} from 'lucide-react';
import ZakatCalculator from '@/pages/ZakatCalculator';
import { WidgetSettings } from './WidgetSettings';
import {
  loadSmartSalahConfig,
  saveSmartSalahConfig,
  syncSmartSalahToNative,
  hasNativeDndAccess,
  openNativeDndSettings,
  getSmartSalahI18n,
  type SmartSalahConfig,
  type AdvanceReminderMinutes,
  type AutoDndDurationMinutes,
} from '@/lib/smart-salah';
import { rerunPermissionOnboarding } from '@/lib/onboarding-permissions';
import {
  ANDROID_APK_RELEASE_URL,
  platformCapabilities,
} from '@/lib/platform-capabilities';
import {
  getWebFallbackCopy,
  resolveWebFallbackLocale,
} from '@/lib/web-fallback-strings';
import { WebCapabilityMatrixCard } from '@/components/WebCapabilityMatrixCard';
import { StorageQuotaCard } from '@/components/StorageQuotaCard';
import {
  getDiagnosticEntries,
  getRecentBreadcrumbs,
  clearDiagnostics,
  runDeepSystemHealthScan,
  generateAiDiagnosticReport,
  generateAllErrorsReport,
  formatSingleErrorMarkdown,
  cleanStackTrace,
  subscribeDiagnostics,
  recordBreadcrumb,
  TOTAL_HEALTH_CHECKS,
  copyDiagnosticText,
  shareOrDownloadDiagnosticReport,
  type DiagnosticEvent,
  type FlightBreadcrumb,
  type DeepHealthScanReport,
  type WebRuntimeTelemetry,
} from '@/lib/diagnostics-engine';
import {
  checkNightlyUpdate,
  downloadAndInstallUpdate,
  triggerPendingInstall,
  openExternalBrowserFallback,
  cancelApkDownload,
  formatSpeedLabel,
  formatReleaseDate,
  formatDateTime,
  formatCommit,
  formatReleaseTag,
  formatUpdateError,
  getOtaLogTail,
  clearOtaLogs,
  subscribeOtaStatus,
  cancelOtaDownload,
  installReadyApk,
  type UpdateCheckResult,
  type ApkDownloadProgressDetail,
  type OtaEvent,
  type OtaStatus,
} from '@/lib/update-checker';
import { BUILD_TIME, BUILD_COMMIT } from '@/buildInfo';
import { getSajdahI18n } from '@/lib/sajdah-i18n';
import { setSajdahReminderEnabled } from '@/lib/sajdah-reminder';
import { isSajdahReminderEnabled, useSajdahTracker } from '@/lib/sajdah-tracker';
import { NoorLogoCrest } from '@/components/NoorLogoCrest';
import {
  getPrayerHadithLang,
  setPrayerHadithLang,
  getPrayerHadith,
  stripTrailingHadithRef,
  PRAYER_HADITH_LANG_OPTIONS,
  PRAYER_HADITH_LANG_EVENT,
  type PrayerHadithLang,
} from '@/lib/prayer-hadith-i18n';
import { adhanService } from '@/lib/adhan-service';
import { localNotifications, PRAYER_RAKAH_BREAKDOWN } from '@/lib/local-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { nativeAdhan, type AlarmKernelDiagnostics } from '@/lib/native-adhan';
import BatteryOptimization, { type OemGuidance } from '@/lib/battery-optimization';
import { NoorDynamicLogo, NoorLogoVisualPicker, cycleLogoEdition, getSelectedLogoEdition, setSelectedLogoEdition, NOOR_LOGO_EDITIONS, LOGO_EDITION_CHANGE_EVENT, LOGO_EDITION_CHANGED_EVENT } from '@/components/NoorDynamicLogo';
import { EDITION_PALETTES, type LogoEditionIndex } from '@/lib/logo-spec';
import { OwnerSecurityModal } from '@/components/OwnerSecurityModal';
import { OwnerSecurityVaultCard } from '@/components/OwnerSecurityVaultCard';
import { isOwnerSessionUnlocked, isUpgradationLockEnabled, subscribeOwnerSecurity, lockOwnerSession } from '@/lib/owner-security';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useSettings } from '@/contexts/SettingsContext';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { ClockStylePicker } from '@/components/clocks/ClockStylePicker';
import { useClockStyle } from '@/lib/clock-style';
import { CLOCK_STYLES } from '@/types/clock';
import { ThemePicker, NavbarOverrideSection, useAppTheme } from '@/components/themes';
import { APP_THEMES, type ThemeId } from '@/lib/theme-engine';
import { ThemedUpdateProgress, type UpdateProgressState } from '@/components/ThemedUpdateProgress';

import { getMadhab, setMadhab, type MadhabType } from '@/lib/storage';
import { getMaghribIhtiyatMin, setMaghribIhtiyatMin } from '@/lib/prayer-times';
import { AladhanAPI } from '@/lib/aladhan-api';
import { getStorageStats, clearAllBooks, formatFileSize } from '@/lib/ebooks-storage';
import { downloadManager } from '@/lib/download-manager';
import {
  getOfflineAudioStorageDetails,
  deleteReciterAudio,
  type ReciterStorageMeta,
} from '@/lib/offline-audio';
import { getStorageBreakdown, clearTemporaryCache, type StorageBreakdown } from '@/lib/cache-manager';
import { notificationManager, type NotificationPreferences } from '@/lib/notification-manager';
import { unifiedNotifications } from '@/lib/unified-notifications';
import { usePrayerAlarm } from '@/hooks/usePrayerAlarm';
import { CURRENT_APP_VERSION } from '@/lib/constants';

import { HapticSettings } from '@/components/HapticSettings';
import { AdhanSelector } from '@/components/AdhanSelector';
import { CustomAdhanUpload } from '@/components/CustomAdhanUpload';
import { PrayerMethodSelector } from '@/components/PrayerMethodSelector';
import PermissionManager from '@/components/PermissionManager';
import { Changelog } from '@/components/Changelog';
import { AutoBackupCard } from '@/components/AutoBackupCard';

const normalizeSection = (raw?: string): string => {
  if (!raw) return 'appearance';
  const s = raw.toLowerCase().trim();
  if (s === 'prayer-notifications' || s === 'prayer_notifications' || s === 'notifications') return 'notifications';
  if (s === 'prayer-calculation' || s === 'prayer_calculation' || s === 'prayer-calc' || s === 'prayer') return 'prayer';
  if (s === 'theme' || s === 'theme-appearance' || s === 'theme_appearance' || s === 'appearance') return 'appearance';
  if (s === 'home-widgets' || s === 'home_widgets' || s === 'widget' || s === 'widgets') return 'widgets';
  if (s === 'clock' || s === 'clocks' || s === 'clock_style' || s === 'clock-style') return 'clock-style';
  if (s === 'haptic' || s === 'haptics') return 'haptics';
  if (s === 'profile' || s === 'user' || s === 'personal') return 'personal';
  if (s === 'adhan-sounds' || s === 'sounds' || s === 'adhan') return 'adhan';
  if (s === 'backup-restore' || s === 'backup_restore' || s === 'backup') return 'backup';
  if (s === 'storage-cache' || s === 'storage_cache' || s === 'cache' || s === 'storage') return 'storage';
  if (s === 'privacy-security' || s === 'privacy_security' || s === 'privacy') return 'privacy';
  if (s === 'about-noor' || s === 'about_noor' || s === 'about') return 'about';
  if (s === 'contact-feedback' || s === 'feedback' || s === 'contact') return 'contact';
  return s;
};

const SECTION_TITLES: Record<string, { title: string; subtitle: string; icon: any; titleKey?: string }> = {
  appearance: { title: 'Theme & Appearance', subtitle: 'Display, animations & splash settings', icon: Palette, titleKey: 'themeAndAppearance' },
  widgets: { title: 'Home Screen Widgets', subtitle: 'Customize opacity, colors & layout', icon: LayoutGrid, titleKey: 'homeWidgets' },
  'app-theme': { title: 'App Theme', subtitle: 'Choose your full-app color theme', icon: Palette, titleKey: 'appTheme' },
  'clock-style': { title: 'Clock Style', subtitle: 'Select home screen clock design', icon: Clock, titleKey: 'clockStyle' },
  haptics: { title: 'Haptic Feedback', subtitle: 'Vibration & tactile feedback settings', icon: Vibrate, titleKey: 'hapticFeedback' },
  personal: { title: 'Zakat & Nisab', subtitle: 'Live Gold/Silver rates & 2.5% Zakat calculator', icon: Calculator, titleKey: 'personalInformation' },
  zakat: { title: 'Zakat & Nisab', subtitle: 'Live Gold/Silver rates & 2.5% Zakat calculator', icon: Calculator, titleKey: 'personalInformation' },
  prayer: { title: 'Prayer Calculation', subtitle: 'Calculation method, Madhab & Hijri offset', icon: Clock, titleKey: 'prayerCalculation' },
  'prayer-calculation': { title: 'Prayer Calculation', subtitle: 'Calculation method, Madhab & Hijri offset', icon: Clock, titleKey: 'prayerCalculation' },
  'prayer_calculation': { title: 'Prayer Calculation', subtitle: 'Calculation method, Madhab & Hijri offset', icon: Clock, titleKey: 'prayerCalculation' },
  notifications: { title: 'Prayer Notifications', subtitle: 'Reminders, daily notifications & alerts', icon: Bell, titleKey: 'prayerNotifications' },
  'prayer-notifications': { title: 'Prayer Notifications', subtitle: 'Reminders, daily notifications & alerts', icon: Bell, titleKey: 'prayerNotifications' },
  'prayer_notifications': { title: 'Prayer Notifications', subtitle: 'Reminders, daily notifications & alerts', icon: Bell, titleKey: 'prayerNotifications' },
  adhan: { title: 'Adhan & Sounds', subtitle: 'Adhan audio selection & custom uploads', icon: Volume2, titleKey: 'adhanAndSounds' },
  backup: { title: 'Backup & Restore', subtitle: 'Cloud backup, sync & export settings', icon: Database, titleKey: 'backupAndRestore' },
  storage: { title: 'Storage & Cache', subtitle: 'Manage temporary cache & protected local data', icon: HardDrive, titleKey: 'storageAndCache' },
  privacy: { title: 'Privacy & Security', subtitle: 'Data usage, local storage & permissions', icon: ShieldCheck, titleKey: 'privacyAndSecurity' },
  about: { title: 'About Siraj', subtitle: 'App version, release notes & updates', icon: Info, titleKey: 'aboutSiraj' },
  contact: { title: 'Contact & Feedback', subtitle: "We'd love to hear from you", icon: Mail, titleKey: 'contactAndFeedback' },
};

const SUPPORT_EMAIL = 'overstay-cobbler41@bravealias.com';
const MAILTO_FEEDBACK_URL = `mailto:${SUPPORT_EMAIL}?subject=Siraj%20Feedback`;

interface OtaThemeSimulatorCardProps {
  initialThemeId: ThemeId;
}

const SIM_TOTAL_BYTES = 86_300_000;

const OtaThemeSimulatorCard: React.FC<OtaThemeSimulatorCardProps> = ({ initialThemeId }) => {
  const [simThemeId, setSimThemeId] = useState<ThemeId>(initialThemeId);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simState, setSimState] = useState<UpdateProgressState>('downloading');
  const [simProgress, setSimProgress] = useState<number>(42);
  const [simSpeedLabel, setSimSpeedLabel] = useState<string>('14.2 MB/s');
  const [simEta, setSimEta] = useState<number>(14);

  useEffect(() => {
    if (!isSimulating) return;

    const startTime = Date.now();
    const totalDurationMs = 8000;
    setSimState('connecting');
    setSimProgress(0);

    const timer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      if (elapsed < 900) {
        setSimState('connecting');
        setSimProgress(0);
        setSimSpeedLabel('');
        setSimEta(8);
      } else if (elapsed < 6100) {
        const ratio = Math.min(1, (elapsed - 900) / 5200);
        const pct = Math.round(ratio * 100);
        setSimState('downloading');
        setSimProgress(pct);
        setSimSpeedLabel('14.2 MB/s');
        setSimEta(Math.max(1, Math.ceil((1 - ratio) * 6)));
      } else if (elapsed < 7300) {
        setSimState('verifying');
        setSimProgress(100);
        setSimSpeedLabel('');
        setSimEta(0);
      } else if (elapsed < totalDurationMs) {
        setSimState('ready');
        setSimProgress(100);
        setSimSpeedLabel('');
        setSimEta(0);
      } else {
        setSimState('ready');
        setSimProgress(100);
        setIsSimulating(false);
      }
    }, 100);

    return () => clearInterval(timer);
  }, [isSimulating]);

  const handleToggleSim = () => {
    if (isSimulating) {
      setIsSimulating(false);
      setSimState('downloading');
      setSimProgress(42);
      setSimSpeedLabel('14.2 MB/s');
      setSimEta(14);
    } else {
      setIsSimulating(true);
    }
  };

  const simDownloadedBytes = Math.round((simProgress / 100) * SIM_TOTAL_BYTES);

  return (
    <Card
      className="p-4 space-y-3 rounded-2xl border border-border bg-card w-full max-w-full box-border overflow-hidden"
      style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflow: 'hidden' }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
            <Palette className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
              Preview Update Progress (8 Themes)
            </Label>
            <span className="text-[10px] text-muted-foreground/80 block">
              Live theme simulator · zero global theme mutation
            </span>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant={isSimulating ? 'outline' : 'default'}
          className="h-8 px-2.5 rounded-xl text-[11px] font-semibold shrink-0"
          style={
            isSimulating
              ? undefined
              : {
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                }
          }
          onClick={handleToggleSim}
        >
          {isSimulating ? 'Stop' : 'Simulate 0 → 100%'}
        </Button>
      </div>

      {/* 8 Quick Theme-Switcher Chips */}
      <div className="flex flex-wrap gap-1.5 w-full">
        {APP_THEMES.map((t) => {
          const isSelected = simThemeId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSimThemeId(t.id)}
              className="px-2 py-1 rounded-lg text-[10.5px] font-semibold border transition-colors"
              style={{
                background: isSelected ? 'var(--accent-soft)' : 'var(--surface-2)',
                borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                color: isSelected ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              {t.name}
            </button>
          );
        })}
      </div>

      {/* Isolated Scoped Theme Preview Surface */}
      <div
        data-theme={simThemeId}
        className="p-3 rounded-xl border w-full max-w-full box-border overflow-hidden"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text-primary)',
        }}
      >
        <ThemedUpdateProgress
          themeId={simThemeId}
          state={simState}
          progress={simProgress}
          downloadedBytes={simDownloadedBytes}
          totalBytes={SIM_TOTAL_BYTES}
          speedLabel={simSpeedLabel}
          streamCount={6}
          etaSeconds={simEta}
          onCancel={() => {
            setIsSimulating(false);
            setSimState('cancelled');
          }}
          onInstall={() => {
            setIsSimulating(false);
            setSimState('downloading');
            setSimProgress(42);
            setSimSpeedLabel('14.2 MB/s');
            setSimEta(14);
          }}
          onRetry={() => setIsSimulating(true)}
        />
      </div>
    </Card>
  );
};

const SettingsSubPage: React.FC = () => {
  const { sectionId: rawSectionId = 'appearance' } = useParams<{ sectionId: string }>();
  const [searchParams] = useSearchParams();
  const sectionId = normalizeSection(rawSectionId);

  useEffect(() => {
    if (sectionId === 'about' && searchParams.get('focus') === 'logo-picker') {
      const timer = setTimeout(() => {
        document.getElementById('about-logo-edition-grid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 160);
      return () => clearTimeout(timer);
    }
  }, [sectionId, searchParams]);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { language, setLanguage, t, ui, isRTL } = useLanguage();
  const appearanceStrings = useMemo(() => getAppearanceUIStrings(language), [language]);
  const webLocale = resolveWebFallbackLocale(language);
  const webCopy = getWebFallbackCopy(webLocale);
  const isNativeAndroid = platformCapabilities.isNativeAndroid;
  const supportsExactAlarms = platformCapabilities.supportsExactAlarms;
  const supportsOtaApk = platformCapabilities.supportsOtaApk;
  const supportsLauncherAlias = platformCapabilities.supportsLauncherAlias;
  const {
    animationEnabled,
    setAnimationEnabled,
    greetingEnabled,
    setGreetingEnabled,
    splashGreetingEnabled,
    setSplashGreetingEnabled,
    splashEnabled,
    setSplashEnabled,
    timeFormat,
    setTimeFormat,
    followSystemThemedIcons,
    setFollowSystemThemedIcons,
  } = useSettings();

  const { clockStyle } = useClockStyle();
  const currentClockStyleName = CLOCK_STYLES.find(s => s.id === clockStyle)?.name || 'Digital Bold';
  const { currentTheme, theme } = useAppTheme();
  const currentThemeName = theme?.name || 'Oxford Gold';

  const [madhab, setMadhabState] = useState<MadhabType>('shafi');
  const [maghribIhtiyat, setMaghribIhtiyatState] = useState<number>(() => getMaghribIhtiyatMin());
  const [storageStats, setStorageStats] = useState({ totalBooks: 0, totalSize: 0 });
  const [storageBreakdown, setStorageBreakdown] = useState<StorageBreakdown | null>(null);
  const [quranDownloads, setQuranDownloads] = useState({ count: 0, size: 0, reciters: 0 });
  const [audioStorageDetails, setAudioStorageDetails] = useState<{
    totalBytes: number;
    totalSurahs: number;
    recitersCount: number;
    topReciters: ReciterStorageMeta[];
  } | null>(null);
  const [showClearCacheDialog, setShowClearCacheDialog] = useState(false);
  const [showClearQuranDialog, setShowClearQuranDialog] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showLogoPickerModal, setShowLogoPickerModal] = useState(false);

  // Owner Security Authorization Lock state
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [securityActionTitle, setSecurityActionTitle] = useState('Owner Security Key Required');
  const [securityActionDesc, setSecurityActionDesc] = useState(
    'Protected customization & upgradation action. Enter your private Owner Master Key to proceed.'
  );
  const pendingSecurityActionRef = useRef<(() => void) | null>(null);

  useModalScrollLock(showChangelog || showClearCacheDialog || showClearQuranDialog || securityModalOpen || showLogoPickerModal);

  const notifyLogoEditionChanged = (ed: number) => {
    const editionInfo = NOOR_LOGO_EDITIONS[ed];
    toast({
      title: supportsLauncherAlias
        ? `✓ App Logo & Home Screen Icon set to: ${editionInfo?.name}`
        : `✓ ${webCopy.appAndSplashLogoToastPrefix} ${editionInfo?.name}`,
    });
  };

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    ramadanCountdowns: true,
    eidGreetings: true,
    fridayKahfReminders: true,
    dailyHadithNotifications: false,
    morningReminders: false,
    eveningReminders: false,
    quranicVerses: true,
    dhikrReminders: true,
    islamicKnowledge: true,
    motivationalMessages: true,
    maxDailyNotifications: 5,
    tahajjudReminders: true,
    duhaReminders: true,
    fastingDaysReminders: true,
    quranTrackerReminders: true,
    bedtimeDuaReminders: true,
  });

  const { isEnabled: isAlarmEnabled, testAdhan, enableAlarm, disableAlarm } = usePrayerAlarm();

  const [smartSalah, setSmartSalah] = useState<SmartSalahConfig>(() => loadSmartSalahConfig());
  const [hasDndAccess, setHasDndAccess] = useState<boolean>(() => hasNativeDndAccess());
  const smartSalahStrings = useMemo(() => getSmartSalahI18n(language), [language]);
  const sajdahStrings = useMemo(() => getSajdahI18n(language), [language]);
  const { totalPendingCount: sajdahPendingCount } = useSajdahTracker();
  const [sajdahReminderOn, setSajdahReminderOn] = useState<boolean>(() => isSajdahReminderEnabled());

  const handleSajdahReminderToggle = async (checked: boolean) => {
    setSajdahReminderOn(checked);
    await setSajdahReminderEnabled(checked, language);
    toast({
      title: checked
        ? sajdahStrings.settingsReminderEnabledToast
        : sajdahStrings.settingsReminderDisabledToast,
    });
  };

  const updateSmartSalah = (patch: Partial<SmartSalahConfig>) => {
    setSmartSalah((prev) => {
      const next = { ...prev, ...patch };
      saveSmartSalahConfig(next);
      try {
        const rawPayload = localStorage.getItem('cached_prayer_times');
        const prayerData = rawPayload ? JSON.parse(rawPayload) : undefined;
        syncSmartSalahToNative(next, prayerData);
      } catch {
        syncSmartSalahToNative(next);
      }
      return next;
    });
  };

  useEffect(() => {
    const checkDnd = () => setHasDndAccess(hasNativeDndAccess());
    window.addEventListener('focus', checkDnd);
    return () => window.removeEventListener('focus', checkDnd);
  }, []);

  useEffect(() => {
    if (sectionId === 'support' || sectionId === 'donate') {
      navigate('/settings/about', { replace: true });
    }
  }, [sectionId, navigate]);

  useEffect(() => {
    setMadhabState(getMadhab());
    setNotificationPrefs(notificationManager.getPreferences());

    getStorageStats().then(setStorageStats);
    getStorageBreakdown().then(setStorageBreakdown).catch(() => {});
    const refreshAudioDetails = () => {
      getOfflineAudioStorageDetails().then(setAudioStorageDetails).catch(() => {});
    };
    refreshAudioDetails();

    const handleCacheUpdated = () => {
      getStorageBreakdown().then(setStorageBreakdown).catch(() => {});
      getStorageStats().then(setStorageStats).catch(() => {});
      refreshAudioDetails();
    };
    const handleMadhabUpdated = () => {
      setMadhabState(getMadhab());
    };
    window.addEventListener('noor-cache-updated', handleCacheUpdated);
    window.addEventListener('cache-updated', handleCacheUpdated);
    window.addEventListener('madhab-changed', handleMadhabUpdated);
    window.addEventListener('prayer-method-changed', handleMadhabUpdated);

    downloadManager.listDownloaded()
      .then((items) => {
        const reciterIds = new Set(items.map((it) => it.reciterId));
        setQuranDownloads({
          count: items.length,
          size: items.reduce((acc, it) => acc + it.size, 0),
          reciters: reciterIds.size,
        });
      })
      .catch(() => {
        // Handled initial downloaded list error
      });

    return () => {
      window.removeEventListener('noor-cache-updated', handleCacheUpdated);
      window.removeEventListener('madhab-changed', handleMadhabUpdated);
      window.removeEventListener('prayer-method-changed', handleMadhabUpdated);
    };
  }, []);

  const activeRemindersCount = [
    notificationPrefs.fridayKahfReminders,
    notificationPrefs.ramadanCountdowns,
    notificationPrefs.quranicVerses,
    notificationPrefs.tahajjudReminders ?? true,
    notificationPrefs.duhaReminders ?? true,
    notificationPrefs.fastingDaysReminders ?? true,
    notificationPrefs.quranTrackerReminders ?? true,
    notificationPrefs.bedtimeDuaReminders ?? true,
  ].filter(Boolean).length;

  const handleToggleAllReminders = () => {
    const shouldEnable = activeRemindersCount < 8;
    const updated: NotificationPreferences = {
      ...notificationPrefs,
      fridayKahfReminders: shouldEnable,
      ramadanCountdowns: shouldEnable,
      quranicVerses: shouldEnable,
      tahajjudReminders: shouldEnable,
      duhaReminders: shouldEnable,
      fastingDaysReminders: shouldEnable,
      quranTrackerReminders: shouldEnable,
      bedtimeDuaReminders: shouldEnable,
    };
    setNotificationPrefs(updated);
    notificationManager.updatePreferences(updated);
    toast({
      title: shouldEnable ? 'All Reminders Enabled' : 'All Reminders Disabled',
      description: shouldEnable ? 'All 8 spiritual notifications active' : 'Spiritual notifications silenced',
    });
  };

  const meta = useMemo(() => {
    const icon = SECTION_TITLES[sectionId]?.icon || Palette;
    if (sectionId === 'appearance') {
      return {
        title: ui.appearanceSubpageTitle,
        subtitle: ui.appearanceSubpageSubtitle,
        icon,
      };
    }
    if (sectionId === 'clock-style') {
      return {
        title: ui.clockStyle,
        subtitle: ui.clockStyleSub,
        icon,
      };
    }
    if (sectionId === 'haptics') {
      return {
        title: ui.hapticFeedback,
        subtitle: ui.hapticFeedbackSub,
        icon,
      };
    }
    if (sectionId === 'personal') {
      return {
        title: ui.personalInformation,
        subtitle: ui.personalInformationSub,
        icon,
      };
    }
    if (sectionId === 'prayer') {
      return {
        title: ui.prayerCalculation,
        subtitle: ui.prayerCalculationSub,
        icon,
      };
    }
    if (sectionId === 'notifications') {
      return {
        title: ui.prayerNotifications,
        subtitle: ui.prayerNotificationsSub,
        icon,
      };
    }
    if (sectionId === 'adhan') {
      return {
        title: ui.adhanAndSounds,
        subtitle: ui.adhanAndSoundsSub,
        icon,
      };
    }
    if (sectionId === 'backup') {
      return {
        title: ui.backupAndRestore,
        subtitle: ui.backupAndRestoreSub,
        icon,
      };
    }
    if (sectionId === 'storage') {
      return {
        title: ui.storageAndCache,
        subtitle: ui.storageAndCacheSub,
        icon,
      };
    }
    if (sectionId === 'privacy') {
      return {
        title: ui.privacyAndSecurity,
        subtitle: ui.privacyAndSecuritySub,
        icon,
      };
    }
    if (sectionId === 'about') {
      return {
        title: ui.aboutSiraj,
        subtitle: ui.aboutSirajSub,
        icon,
      };
    }
    if (sectionId === 'contact') {
      return {
        title: ui.contactAndFeedback,
        subtitle: ui.contactAndFeedbackSub,
        icon,
      };
    }
    const sectionConfig = SECTION_TITLES[sectionId];
    return {
      title: sectionConfig?.title || ui.settings,
      subtitle: sectionConfig?.subtitle || ui.settingsSubtitle,
      icon,
    };
  }, [sectionId, ui]);
  const IconComponent = meta.icon;

  const [diagnosticEvents, setDiagnosticEvents] = useState<DiagnosticEvent[]>([]);
  const [flightBreadcrumbs, setFlightBreadcrumbs] = useState<FlightBreadcrumb[]>([]);
  const [healthScanReport, setHealthScanReport] = useState<DeepHealthScanReport | null>(null);
  const [webXrayTelemetry, setWebXrayTelemetry] = useState<WebRuntimeTelemetry | null>(null);

  useEffect(() => {
    if (isNativeAndroid) return;
    let cancelled = false;
    (async () => {
      let swStatus: WebRuntimeTelemetry['swStatus'] = 'unsupported';
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          swStatus = !reg
            ? 'unregistered'
            : reg.waiting
              ? 'waiting'
              : reg.active
                ? 'active'
                : reg.installing
                  ? 'registering'
                  : 'unregistered';
        } catch {
          swStatus = 'unregistered';
        }
      }
      const manifestValid =
        typeof document !== 'undefined' &&
        Boolean(document.querySelector('link[rel="manifest"]')?.getAttribute('href')?.includes('manifest'));
      let storageSupported = false;
      let storageUsedMb = '0.0';
      let storageAvailableMb = '0.0';
      let storagePersisted = false;
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        storageSupported = true;
        try {
          const [est, persisted] = await Promise.all([
            navigator.storage.estimate(),
            typeof navigator.storage.persisted === 'function'
              ? navigator.storage.persisted().catch(() => false)
              : Promise.resolve(false),
          ]);
          const usage = est.usage ?? 0;
          const quota = est.quota ?? 0;
          storageUsedMb = (usage / (1024 * 1024)).toFixed(1);
          storageAvailableMb = (Math.max(0, quota - usage) / (1024 * 1024)).toFixed(1);
          storagePersisted = Boolean(persisted);
        } catch {
          storageSupported = false;
        }
      }
      if (!cancelled) {
        setWebXrayTelemetry({
          swStatus,
          manifestValid,
          storageUsedMb,
          storageAvailableMb,
          storagePersisted,
          storageSupported,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isNativeAndroid]);
  const [isScanningHealth, setIsScanningHealth] = useState(false);
  const [copiedDiagnostics, setCopiedDiagnostics] = useState(false);
  const [copiedAllErrors, setCopiedAllErrors] = useState(false);
  const [copiedEventId, setCopiedEventId] = useState<string | null>(null);

  const [isChecklistExpanded, setIsChecklistExpanded] = useState(false);
  const [isEventsExpanded, setIsEventsExpanded] = useState(false);
  const [isBreadcrumbsExpanded, setIsBreadcrumbsExpanded] = useState(false);
  const [expandedCheckId, setExpandedCheckId] = useState<string | null>(null);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [apkDownloadProgress, setApkDownloadProgress] = useState<ApkDownloadProgressDetail | null>(null);
  const [isOtaLogExpanded, setIsOtaLogExpanded] = useState(false);
  const [otaLogEntries, setOtaLogEntries] = useState<OtaEvent[]>(() => getOtaLogTail());
  const [otaStatus, setOtaStatus] = useState<OtaStatus>({
    state: 'idle',
    engine: 'none',
    downloadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    speedMBps: 0,
    error: '',
    downloadedMB: 0,
    totalMB: 0,
  });
  const [logoEdition, setLogoEdition] = useState(() => getSelectedLogoEdition());

  useEffect(() => {
    const handleSyncLogo = (e?: Event) => {
      if (e && 'detail' in e) {
        const detail = (e as CustomEvent).detail;
        if (typeof detail === 'number') {
          setLogoEdition(detail as any);
          return;
        }
        if (detail && typeof detail === 'object' && typeof detail.edition === 'number') {
          setLogoEdition(detail.edition as any);
          return;
        }
      }
      setLogoEdition(getSelectedLogoEdition());
    };
    window.addEventListener(LOGO_EDITION_CHANGE_EVENT, handleSyncLogo);
    window.addEventListener(LOGO_EDITION_CHANGED_EVENT, handleSyncLogo);
    window.addEventListener('storage', handleSyncLogo);
    return () => {
      window.removeEventListener(LOGO_EDITION_CHANGE_EVENT, handleSyncLogo);
      window.removeEventListener(LOGO_EDITION_CHANGED_EVENT, handleSyncLogo);
      window.removeEventListener('storage', handleSyncLogo);
    };
  }, []);

  // Prayer notification Hadith translation language preference ('ur' | 'en')
  const [hadithLang, setHadithLang] = useState<PrayerHadithLang>(() => getPrayerHadithLang());

  useEffect(() => {
    const handleHadithLangChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ lang: PrayerHadithLang }>;
      if (customEvent.detail?.lang) {
        setHadithLang(customEvent.detail.lang);
      }
    };
    window.addEventListener(PRAYER_HADITH_LANG_EVENT, handleHadithLangChange);
    return () => {
      window.removeEventListener(PRAYER_HADITH_LANG_EVENT, handleHadithLangChange);
    };
  }, []);

  const handlePrayerHadithLangSelect = (lang: PrayerHadithLang) => {
    setHadithLang(lang);
    setPrayerHadithLang(lang);
    toast({
      title: '✨ Hadith Translation Language Updated',
      description: `Prayer alerts will display Hadith translation in ${
        lang === 'ur' ? 'Urdu (اردو)' : 'English'
      }.`,
    });
  };

  // 5 Fard Prayer Drawer Alert toggles (defaults to ON)
  const [fardAlerts, setFardAlerts] = useState(() => {
    const cfg = adhanService.getAdhanConfig();
    return {
      Fajr: cfg.fajrEnabled ?? true,
      Dhuhr: cfg.dhuhrEnabled ?? true,
      Asr: cfg.asrEnabled ?? true,
      Maghrib: cfg.maghribEnabled ?? true,
      Isha: cfg.ishaEnabled ?? true,
    };
  });

  const [jumuahRemindersEnabled, setJumuahRemindersEnabledState] = useState(() =>
    areJumuahRemindersEnabled()
  );

  useEffect(() => {
    const syncPref = () => setJumuahRemindersEnabledState(areJumuahRemindersEnabled());
    window.addEventListener(JUMUAH_REMINDERS_CHANGED_EVENT, syncPref);
    return () => window.removeEventListener(JUMUAH_REMINDERS_CHANGED_EVENT, syncPref);
  }, []);

  const handleJumuahRemindersToggle = async (enabled: boolean) => {
    setJumuahRemindersEnabledState(enabled);
    await setJumuahRemindersEnabled(enabled);
    setNotificationPrefs((prev) => ({ ...prev, fridayKahfReminders: enabled }));
    notificationManager.updatePreferences({ fridayKahfReminders: enabled });
    toast({ title: `Notification ${enabled ? 'enabled' : 'disabled'}` });
  };

  const handleFardAlertToggle = async (prayerName: 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha', enabled: boolean) => {
    setFardAlerts((prev) => ({ ...prev, [prayerName]: enabled }));
    const keyMap: Record<string, 'fajrEnabled' | 'dhuhrEnabled' | 'asrEnabled' | 'maghribEnabled' | 'ishaEnabled'> = {
      Fajr: 'fajrEnabled',
      Dhuhr: 'dhuhrEnabled',
      Asr: 'asrEnabled',
      Maghrib: 'maghribEnabled',
      Isha: 'ishaEnabled',
    };
    const cfg = adhanService.getAdhanConfig();
    cfg[keyMap[prayerName]] = enabled;
    adhanService.saveAdhanConfig(cfg);
    window.dispatchEvent(new CustomEvent('adhan-config-changed'));
    toast({ title: `${prayerName} notification ${enabled ? 'enabled' : 'disabled'}` });
    try {
      await localNotifications.schedulePrayerNotificationsFromAPI();
      await refreshOsNotificationStatus();
    } catch {
      // Non-blocking refresh fallback
    }
  };

function getNextUpcomingPrayerInfo(): { name: string; time: string } {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('cached_prayer_times') : null;
    if (raw) {
      const timesObj = JSON.parse(raw);
      if (timesObj && typeof timesObj === 'object') {
        const keys = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
        const names = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
        const nowMs = Date.now();
        for (let i = 0; i < keys.length; i++) {
          const val = timesObj[keys[i]];
          if (val) {
            const d = new Date(val);
            if (!isNaN(d.getTime()) && d.getTime() > nowMs) {
              let h = d.getHours();
              const m = d.getMinutes().toString().padStart(2, '0');
              const ampm = h >= 12 ? 'PM' : 'AM';
              h = h % 12;
              if (h === 0) h = 12;
              return { name: names[i], time: `${h}:${m} ${ampm}` };
            }
          }
        }
        if (timesObj.fajr) {
          const d = new Date(timesObj.fajr);
          if (!isNaN(d.getTime())) {
            let h = d.getHours();
            const m = d.getMinutes().toString().padStart(2, '0');
            const ampm = h >= 12 ? 'PM' : 'AM';
            h = h % 12;
            if (h === 0) h = 12;
            return { name: 'Fajr', time: `${h}:${m} ${ampm}` };
          }
        }
      }
    }
  } catch (err) {
    console.debug('[OSNotif] getNextUpcomingPrayerInfo fallback:', err);
  }
  return { name: 'Dhuhr', time: '12:30 PM' };
}

  // Real-Time OS Notification & Kernel Alarm Diagnostics
  const [osNotificationStatus, setOsNotificationStatus] = useState<{
    notifications: boolean | null;
    exactAlarm: boolean | null;
    pendingCount: number;
  }>({
    notifications: null,
    exactAlarm: null,
    pendingCount: 0,
  });
  const [kernelDiag, setKernelDiag] = useState<AlarmKernelDiagnostics | null>(null);
  const [oemGuidance, setOemGuidance] = useState<OemGuidance | null>(null);
  const [showNativeTraceLog, setShowNativeTraceLog] = useState(false);
  const [isTestingDrawer, setIsTestingDrawer] = useState(false);
  const [alarmCountdown, setAlarmCountdown] = useState<number | null>(null);

  const [isResyncingAlarms, setIsResyncingAlarms] = useState(false);

  const refreshOsNotificationStatus = useCallback(async (allowAutoHeal: boolean = false) => {
    let notifAllowed: boolean | null = null;
    let exactAllowed: boolean | null = null;
    let nativeCount = 0;
    let kDiag: AlarmKernelDiagnostics | null = null;

    if (supportsExactAlarms) {
      const [diagRes, oem] = await Promise.all([
        nativeAdhan.getAlarmKernelDiagnostics().catch(() => null),
        BatteryOptimization.getOemGuidance().catch(() => null),
      ]);
      kDiag = diagRes;

      if (allowAutoHeal && localNotifications.arePrayerNotificationsEnabled()) {
        const cfg = adhanService.getAdhanConfig();
        const anyFardOn =
          (cfg.fajrEnabled ?? true) ||
          (cfg.dhuhrEnabled ?? true) ||
          (cfg.asrEnabled ?? true) ||
          (cfg.maghribEnabled ?? true) ||
          (cfg.ishaEnabled ?? true);

        if (anyFardOn && (!kDiag || kDiag.scheduledCount === 0)) {
          await localNotifications.schedulePrayerNotificationsFromAPI().catch(() => {});
          kDiag = await nativeAdhan.getAlarmKernelDiagnostics().catch(() => kDiag);
        }
      }

      if (kDiag) {
        setKernelDiag(kDiag);
        notifAllowed = kDiag.notificationsEnabled;
        exactAllowed = kDiag.canScheduleExactAlarms;
        nativeCount = kDiag.scheduledCount;
      }
      if (oem) {
        setOemGuidance(oem);
      }
    }

    if (!supportsExactAlarms) {
      const browserAllowed =
        typeof Notification !== 'undefined' && Notification.permission === 'granted';
      setOsNotificationStatus({
        notifications: browserAllowed,
        exactAlarm: false,
        pendingCount: 0,
      });
      return;
    }

    const bridge = typeof window !== 'undefined' ? (window as any).AndroidBridge : undefined;
    if (bridge) {
      if (notifAllowed === null && typeof bridge.areNotificationsEnabled === 'function') {
        try {
          notifAllowed = bridge.areNotificationsEnabled();
        } catch (err) {
          console.debug('[OSNotif] bridge areNotificationsEnabled failed:', err);
        }
      }
      if (exactAllowed === null && typeof bridge.canScheduleExactAlarms === 'function') {
        try {
          exactAllowed = bridge.canScheduleExactAlarms();
        } catch (err) {
          console.debug('[OSNotif] bridge canScheduleExactAlarms failed:', err);
        }
      }
      if (nativeCount === 0 && typeof bridge.getNativeScheduledAlarmCount === 'function') {
        try {
          const nc = Number(bridge.getNativeScheduledAlarmCount());
          if (!isNaN(nc) && nc >= 0) {
            nativeCount = nc;
          }
        } catch (err) {
          console.debug('[OSNotif] bridge getNativeScheduledAlarmCount failed:', err);
        }
      }
    }

    if (notifAllowed === null && typeof LocalNotifications !== 'undefined') {
      try {
        const perm = await LocalNotifications.checkPermissions();
        notifAllowed = perm.display === 'granted';
      } catch (err) {
        console.debug('[OSNotif] LocalNotifications checkPermissions failed:', err);
      }
    }

    let reminderCount = 0;
    if (typeof LocalNotifications !== 'undefined') {
      try {
        const pending = await LocalNotifications.getPending();
        const items = pending.notifications || [];
        if (supportsExactAlarms) {
          reminderCount = items.filter(
            (n) =>
              n.extra?.type !== 'prayer_reminder' &&
              n.channelId !== 'siraj_prayers_v3' &&
              n.id !== 4999 &&
              n.id !== 9901
          ).length;
        } else {
          reminderCount = items.length;
        }
      } catch (err) {
        console.debug('[OSNotif] LocalNotifications getPending failed:', err);
      }
    }

    setOsNotificationStatus({
      notifications: notifAllowed !== null ? notifAllowed : true,
      exactAlarm: exactAllowed !== null ? exactAllowed : true,
      pendingCount: nativeCount + reminderCount,
    });
  }, [supportsExactAlarms]);

  const handleResyncPrayerAlarms = async () => {
    setIsResyncingAlarms(true);
    try {
      localStorage.removeItem('last-prayer-notification-signature');
      await localNotifications.schedulePrayerNotificationsFromAPI();
      await refreshOsNotificationStatus(false);
      toast({ title: '✓ Prayer alarms resynced with OS kernel' });
    } catch {
      toast({ title: 'Could not resync alarms', variant: 'destructive' });
    } finally {
      setIsResyncingAlarms(false);
    }
  };

  useEffect(() => {
    if (sectionId === 'notifications') {
      refreshOsNotificationStatus(true);
      const onFocus = () => refreshOsNotificationStatus(true);
      window.addEventListener('focus', onFocus);
      return () => window.removeEventListener('focus', onFocus);
    }
  }, [sectionId, refreshOsNotificationStatus]);

  const handleTestDrawerNow = async () => {
    setIsTestingDrawer(true);
    const { name: pName, time: pTime } = getNextUpcomingPrayerInfo();
    const hadith = getPrayerHadith(pName, hadithLang);
    const cleanRef = stripTrailingHadithRef(hadith.translation, hadith.reference);
    const rakah = PRAYER_RAKAH_BREAKDOWN[pName] || '2 Sunnah • 2 Fardh';

    // Single-Pipeline: on native Android use AndroidBridge exclusively (no duplicate LocalNotifications!)
    if (!supportsExactAlarms) {
      if (typeof Notification !== 'undefined') {
        try {
          if (Notification.permission === 'default') {
            await Notification.requestPermission();
          }
          if (Notification.permission === 'granted') {
            new Notification(`🕌 ${pName} Prayer • ${pTime}`, {
              body: `${hadith.arabic} — ${cleanRef} (${hadith.reference})`,
              icon: '/icon-192x192.png',
              tag: 'siraj-test-prayer',
            });
          }
        } catch (webNotifErr) {
          console.debug('[WebNotif] Test notification skipped:', webNotifErr);
        }
      }
      refreshOsNotificationStatus(false);
      setTimeout(() => setIsTestingDrawer(false), 600);
      toast({
        title: webCopy.testBrowserNotifBtn,
        description:
          typeof Notification !== 'undefined' && Notification.permission === 'granted'
            ? `${pName} (${pTime})`
            : webCopy.adhanWebBannerDesc,
      });
      return;
    }

    const bridge = typeof window !== 'undefined' ? (window as any).AndroidBridge : undefined;
    if (bridge && typeof bridge.triggerTestPrayerNotification === 'function') {
      try {
        bridge.setPrayerNotificationLang?.(hadithLang);
        bridge.triggerTestPrayerNotification(pName, pTime);
      } catch (err) {
        console.warn('Native test prayer notification bridge failed:', err);
      }
    } else {
      // Web / Non-Bridge Fallback: Capacitor LocalNotifications
      try {
        await localNotifications.ensureHadithChannel();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 9901,
              title: `🕌 ${pName} Prayer • ${pTime}`,
              body: `${hadith.arabic} — ${cleanRef} (${hadith.reference})`,
              largeBody: `Hayya 'alas-Salah — Time for ${pName}\n📿 ${rakah}\n${hadith.arabic}\n${cleanRef}\n— ${hadith.reference}`,
              summaryText: `${pName} Prayer • Siraj`,
              channelId: 'siraj_prayers_v3',
              schedule: { at: new Date(Date.now() + 500), allowWhileIdle: true },
              sound: 'default',
              smallIcon: 'ic_stat_siraj',
              iconColor: '#D4AF37',
            },
          ],
        });
      } catch (err) {
        console.warn('LocalNotifications test schedule failed:', err);
      }
    }

    // Log into Notification History
    try {
      const raw = localStorage.getItem('notification-history');
      const list = raw ? JSON.parse(raw) : [];
      list.unshift({
        type: 'prayer',
        title: `🕌 ${pName} Prayer • ${pTime}`,
        body: `${hadith.arabic} — ${cleanRef} (${hadith.reference})`,
        timestamp: Date.now(),
      });
      if (list.length > 50) list.splice(50);
      localStorage.setItem('notification-history', JSON.stringify(list));
      window.dispatchEvent(new CustomEvent('notificationHistoryUpdate', { detail: list }));
    } catch (err) {
      console.debug('[OSNotif] Log notification history failed:', err);
    }

    setTimeout(() => {
      setIsTestingDrawer(false);
      refreshOsNotificationStatus();
    }, 1000);

    toast({
      title: '✨ Test Notification Delivered to Drawer',
      description: 'Check your phone’s status bar and swipe down to view the alert.',
    });
  };

  const handleTest60sAlarm = async () => {
    const { name: pName, time: pTime } = getNextUpcomingPrayerInfo();

    setAlarmCountdown(60);

    // 100% identical AlarmManager.setAlarmClock() -> PrayerAlarmReceiver path for now + 60_000ms
    if (supportsExactAlarms) {
      try {
        await nativeAdhan.scheduleTest60sAlarm(pName, pTime, true);
        setTimeout(() => {
          refreshOsNotificationStatus();
        }, 300);
      } catch (err) {
        console.warn('Native scheduleTest60sAlarm failed:', err);
      }
    }

    let rem = 60;
    const interval = setInterval(() => {
      rem -= 1;
      if (rem <= 0) {
        clearInterval(interval);
        setAlarmCountdown(null);
        refreshOsNotificationStatus();
      } else {
        setAlarmCountdown(rem);
      }
    }, 1000);

    toast({
      title: '⏰ 60s OS Alarm Scheduled!',
      description: 'Close app or lock phone NOW — real PrayerAlarmReceiver wakes in 60s.',
    });
  };

  // Stealth Owner Security Vault state (revealed via 5-tap on Version 2.3.0 when unlocked)
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(() => isOwnerSessionUnlocked());
  const versionTapTimesRef = useRef<number[]>([]);

  const handleVersionTap = () => {
    const now = Date.now();
    const recentTaps = versionTapTimesRef.current.filter((t) => now - t <= 3000);
    recentTaps.push(now);
    versionTapTimesRef.current = recentTaps;

    if (recentTaps.length >= 5) {
      versionTapTimesRef.current = [];
      if (isOwnerSessionUnlocked()) {
        setIsOwnerUnlocked(true);
        toast({
          title: '🔓 Owner Vault Unlocked',
          description: 'Owner administrative session is active.',
        });
      } else {
        // True Stealth: ONLY reveal vault card upon successful Master Key verification!
        executeWithSecurity(
          () => {
            setIsOwnerUnlocked(true);
          },
          'Unlock Owner Security Vault',
          'Enter your private Owner Master Key to unlock administrative settings.'
        );
      }
    }
  };

  const executeWithSecurity = (
    action: () => void,
    title?: string,
    desc?: string,
    requiresUpgradeLock = false
  ) => {
    // If action is only gated by upgradation lock and owner disabled it, allow immediately
    if (requiresUpgradeLock && !isUpgradationLockEnabled()) {
      action();
      return;
    }

    // If session is already unlocked for 15 minutes, proceed immediately
    if (isOwnerUnlocked || isOwnerSessionUnlocked()) {
      action();
      return;
    }

    pendingSecurityActionRef.current = action;
    setSecurityActionTitle(title || 'Owner Security Key Required');
    setSecurityActionDesc(
      desc || 'Protected customization & upgradation action. Enter your private Owner Master Key to proceed.'
    );
    setSecurityModalOpen(true);
  };

  useEffect(() => {
    // Reset stealth vault visibility and lock session on navigating away from about section
    if (sectionId !== 'about') {
      lockOwnerSession();
      setIsOwnerUnlocked(false);
    }
    versionTapTimesRef.current = [];
  }, [sectionId]);

  useEffect(() => {
    // Auto-sync vault if session locks or expires
    const syncUnlocked = () => {
      setIsOwnerUnlocked(isOwnerSessionUnlocked());
    };
    syncUnlocked();
    const unsub = subscribeOwnerSecurity(syncUnlocked);
    return unsub;
  }, []);

  useEffect(() => {
    const handleApkProgress = (e: CustomEvent<ApkDownloadProgressDetail>) => {
      if (e.detail) {
        setApkDownloadProgress(e.detail);
      }
    };
    window.addEventListener('apkDownloadProgress', handleApkProgress as EventListener);

    const unsubOta = subscribeOtaStatus((status) => {
      setOtaStatus(status);
    });

    const handleOtaEventLogged = () => {
      setOtaLogEntries(getOtaLogTail());
    };
    window.addEventListener('noor-ota-event-logged', handleOtaEventLogged);

    if (sectionId === 'about') {
      const refreshData = () => {
        setDiagnosticEvents(getDiagnosticEntries());
        setFlightBreadcrumbs(getRecentBreadcrumbs());
        setOtaLogEntries(getOtaLogTail());
      };
      refreshData();
      const unsubscribe = subscribeDiagnostics(refreshData);

      if (supportsOtaApk) {
        checkNightlyUpdate(false)
          .then(setUpdateResult)
          .catch((err) => {
            // Handled initial background update check error
            const msg = formatUpdateError(err);
            setUpdateResult({
              hasUpdate: false,
              status: 'Check failed',
              statusReason: msg,
              installedCommit: BUILD_COMMIT,
              installedBuildTime: BUILD_TIME,
              currentBuildTime: BUILD_TIME,
              currentBuildCommit: BUILD_COMMIT,
              remoteCommit: undefined,
              latestApkUploadedAt: undefined,
              release: null,
              lastChecked: Date.now(),
              fromCache: false,
              error: msg,
            });
          });
      }

      return () => {
        unsubscribe();
        unsubOta();
        window.removeEventListener('apkDownloadProgress', handleApkProgress as EventListener);
        window.removeEventListener('noor-ota-event-logged', handleOtaEventLogged);
      };
    }

    return () => {
      unsubOta();
      window.removeEventListener('apkDownloadProgress', handleApkProgress as EventListener);
      window.removeEventListener('noor-ota-event-logged', handleOtaEventLogged);
    };
  }, [sectionId, supportsOtaApk]);

  const handleManualCheckUpdate = async () => {
    recordBreadcrumb('UPDATE_CHECK', 'Manual check triggered in Settings > About');
    setIsCheckingUpdate(true);
    try {
      try {
        localStorage.removeItem('noor_update_check_cache_v1');
        localStorage.removeItem('noor_nightly_update_cache');
        localStorage.removeItem('noor_update_last_checked');
        localStorage.removeItem('noor_last_update_check');
      } catch (storageErr) {
        // Handled storage cleanup fallback before manual update check
        console.warn('Could not clear update cache before manual check:', storageErr);
      }
      const res = await checkNightlyUpdate(true);
      setUpdateResult(res);
      if (res.hasUpdate) {
        toast({
          title: 'Nightly Update Available',
          description: `Released ${formatReleaseDate(res.release?.publishedAt)}. Tap download to install.`,
        });
      } else if (res.status === 'Check failed' || res.error) {
        toast({
          title: 'Check Failed',
          description: res.statusReason || res.error || 'Network error - check internet',
          variant: 'destructive',
        });
      } else {
        toast({
          title: 'Up to Date',
          description: 'You are running the latest build.',
        });
      }
    } catch (manualErr: any) {
      // Handled manual check error fallback
      const errorMsg = formatUpdateError(manualErr);
      setUpdateResult({
        hasUpdate: false,
        status: 'Check failed',
        statusReason: errorMsg,
        installedCommit: BUILD_COMMIT,
        installedBuildTime: BUILD_TIME,
        currentBuildTime: BUILD_TIME,
        currentBuildCommit: BUILD_COMMIT,
        remoteCommit: undefined,
        latestApkUploadedAt: undefined,
        release: null,
        lastChecked: Date.now(),
        fromCache: false,
        error: errorMsg,
      });
      toast({
        title: 'Check Failed',
        description: errorMsg,
        variant: 'destructive',
      });
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleRunHealthScan = async () => {
    setIsScanningHealth(true);
    try {
      const report = await runDeepSystemHealthScan();
      setHealthScanReport(report);
      if (report.webTelemetry) {
        setWebXrayTelemetry(report.webTelemetry);
      }
      setIsChecklistExpanded(true);
      const passedSummary = report.platform === 'web'
        ? `${report.passedCount}/${report.activeCount} Web Subsystems Passed (${report.naCount} N/A, ${report.warnCount} warnings, ${report.failCount} failed).`
        : `${report.passedCount}/${report.totalChecks} Subsystems Passed (${report.warnCount} warnings, ${report.failCount} failed).`;
      toast({
        title: 'Health Scan Complete',
        description: passedSummary,
      });
    } catch (err) {
      toast({
        title: 'Health Scan Failed',
        description: String(err),
        variant: 'destructive',
      });
    } finally {
      setIsScanningHealth(false);
    }
  };

  const handleCopyAiReport = async () => {
    try {
      const reportMarkdown = await generateAiDiagnosticReport(healthScanReport);
      const ok = await copyDiagnosticText(reportMarkdown);
      if (!ok) throw new Error('Clipboard unavailable');
      setCopiedDiagnostics(true);
      toast({
        title: 'Report Copied!',
        description: webCopy.xrayCopiedToast,
      });
      setTimeout(() => setCopiedDiagnostics(false), 2500);
    } catch {
      toast({
        title: 'Copy Failed',
        description: 'Could not access clipboard to copy diagnostic report.',
        variant: 'destructive',
      });
    }
  };

  const handleShareOrExportAiReport = async () => {
    try {
      const reportMarkdown = await generateAiDiagnosticReport(healthScanReport);
      const result = await shareOrDownloadDiagnosticReport(reportMarkdown, BUILD_COMMIT);
      if (result === 'downloaded') {
        toast({
          title: 'Report Downloaded',
          description: webCopy.xrayDownloadedToast,
        });
      } else if (result === 'shared') {
        toast({
          title: 'Report Shared',
          description: webCopy.xrayCopiedToast,
        });
      }
    } catch {
      toast({
        title: 'Export Failed',
        description: 'Could not export diagnostic report.',
        variant: 'destructive',
      });
    }
  };

  const handleTestErrorCapture = () => {
    try {
      // Real-Time Live App & DOM Health Verification
      let domIssues = 0;
      if (typeof document !== 'undefined') {
        // 1. Check DOM horizontal overflow
        if (document.body && document.body.scrollWidth > window.innerWidth + 2) {
          domIssues++;
        }
        // 2. Check broken image elements
        const imgs = Array.from(document.querySelectorAll('img'));
        const brokenImgs = imgs.filter(img => img.complete && img.naturalWidth === 0);
        if (brokenImgs.length > 0) {
          domIssues += brokenImgs.length;
        }
      }

      // Check localStorage integrity
      let storageIssues = 0;
      if (typeof localStorage !== 'undefined') {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('noor_') || k.startsWith('quran-') || k.startsWith('prayer-'))) {
            const val = localStorage.getItem(k);
            if (val && (val.startsWith('{') || val.startsWith('['))) {
              try {
                JSON.parse(val);
              } catch {
                storageIssues++;
              }
            }
          }
        }
      }

      const recordedEntries = getDiagnosticEntries();
      const recordedErrors = recordedEntries.filter(
        (e) =>
          e.category === 'REACT_CRASH' ||
          e.category === 'RUNTIME_ERROR' ||
          e.category === 'PROMISE_REJECTION' ||
          e.category === 'CONSOLE_ERROR'
      );
      const recordedErrorCount = recordedErrors.length;
      const totalIssues = recordedErrorCount + domIssues + storageIssues;

      const summaryMsg =
        recordedErrorCount > 0
          ? `Diagnostic Capture Verified — ${recordedErrorCount} recorded error(s) captured`
          : totalIssues > 0
          ? `Diagnostic Capture Verified — ${totalIssues} diagnostic issue(s) captured`
          : 'Diagnostic Capture Verified — 0 real errors found';

      // Update flight breadcrumbs with accurate capture verification status
      recordBreadcrumb('SELF_TEST_OK', summaryMsg);

      // Refresh diagnostic state and breadcrumbs
      setDiagnosticEvents(getDiagnosticEntries());
      setFlightBreadcrumbs(getRecentBreadcrumbs());

      toast({
        title: 'Diagnostic Capture Verified',
        description: `✓ ${summaryMsg}`,
      });
    } catch (err) {
      toast({
        title: 'Verification Error',
        description: String(err),
        variant: 'destructive',
      });
    }
  };

  const handleClearDiagnostics = () => {
    clearDiagnostics();
    setDiagnosticEvents([]);
    setFlightBreadcrumbs([]);
    setHealthScanReport(null);
    toast({
      title: 'Diagnostics Cleared',
      description: 'Error log buffer and flight breadcrumbs have been reset.',
    });
  };

  const handleCopySingleEvent = (ev: DiagnosticEvent) => {
    try {
      const text = formatSingleErrorMarkdown(ev);
      navigator.clipboard?.writeText(text);
      setCopiedEventId(ev.id);
      toast({
        title: 'Error Copied',
        description: 'Individual error details copied to clipboard in clean Markdown.',
      });
      setTimeout(() => setCopiedEventId(null), 2000);
    } catch {
      toast({
        title: 'Copy Failed',
        description: 'Could not copy error to clipboard.',
        variant: 'destructive',
      });
    }
  };

  const handleCopyAllErrors = async () => {
    try {
      const text = generateAllErrorsReport();
      const ok = await copyDiagnosticText(text);
      if (!ok) throw new Error('Clipboard unavailable');
      setCopiedAllErrors(true);
      toast({
        title: 'All Errors Copied!',
        description: `Forensics for ${diagnosticEvents.length} error(s) copied to clipboard.`,
      });
      setTimeout(() => setCopiedAllErrors(false), 2500);
    } catch {
      toast({
        title: 'Copy Failed',
        description: 'Could not access clipboard to copy error forensics.',
        variant: 'destructive',
      });
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      toast({ title: 'Email copied!' });
    } catch {
      // Clipboard write fallback
      toast({ title: 'Could not copy email', variant: 'destructive' });
    }
  };

  const handleClearCache = async () => {
    const res = await clearTemporaryCache();
    setStorageBreakdown(res.breakdown);
    setShowClearCacheDialog(false);
    const description =
      res.freedBytes > 0
        ? `Cleared ${res.freedFormatted} of temporary cache. Personal data is safe.`
        : 'Temporary cache is already clean (0 B). Personal data is safe.';
    toast({
      title: 'Temporary Cache Cleared',
      description,
    });
    getStorageStats().then(setStorageStats).catch(() => {});
  };

  const handleClearQuranDownloads = async () => {
    try {
      await downloadManager.clearAll();
      setQuranDownloads({ count: 0, size: 0, reciters: 0 });
      toast({ title: 'Offline surahs deleted', description: 'All downloaded Quran audio has been removed from this device.' });
    } catch {
      toast({ title: 'Could not delete downloads', variant: 'destructive' });
    }
    setShowClearQuranDialog(false);
  };

  const handleClearBooks = async () => {
    await clearAllBooks();
    const stats = await getStorageStats();
    setStorageStats(stats);
    toast({ title: 'E-books deleted' });
  };

  const handleDeleteReciter = async (reciterId: string, reciterName: string) => {
    try {
      const freed = await deleteReciterAudio(reciterId);
      getOfflineAudioStorageDetails().then(setAudioStorageDetails).catch(() => {});
      const downloaded = await downloadManager.listDownloaded();
      const reciterIds = new Set(downloaded.map((it) => it.reciterId));
      setQuranDownloads({
        count: downloaded.length,
        size: downloaded.reduce((acc, it) => acc + it.size, 0),
        reciters: reciterIds.size,
      });
      toast({
        title: `Deleted audio for ${reciterName}`,
        description: `Freed ${formatFileSize(freed)} of storage.`,
      });
    } catch {
      toast({ title: 'Could not delete reciter audio', variant: 'destructive' });
    }
  };

  const handleNotificationToggle = (key: keyof NotificationPreferences, checked: boolean) => {
    const updated = { ...notificationPrefs, [key]: checked };
    setNotificationPrefs(updated);
    notificationManager.updatePreferences({ [key]: checked });
    if (key === 'fridayKahfReminders') {
      setJumuahRemindersEnabledState(checked);
      void setJumuahRemindersEnabled(checked);
    }
    toast({ title: `Notification ${checked ? 'enabled' : 'disabled'}` });
  };

  return (
    <div className="min-h-screen bg-transparent pb-4 relative z-10">
      {/* Header */}
      <header className="sticky top-0 z-30 sticky-glass-header px-4 pb-3.5 safe-top shadow-sm" style={{ paddingTop: 'calc(var(--safe-top) + 0.875rem)' }}>
        <div className="max-w-md mx-auto flex items-center gap-3">
          <button
            onClick={() => navigate('/profile', { replace: true })}
            className="p-2 -ml-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-2)] active:scale-95 transition-all"
            aria-label="Go back to Profile"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold text-[var(--text-primary)] leading-tight truncate sm:whitespace-normal">
              {meta.title}
            </h1>
            <p className="text-[11px] text-[var(--text-secondary)] bidi-plaintext truncate sm:whitespace-normal" style={{ unicodeBidi: 'plaintext' }}>
              {meta.subtitle}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center text-[var(--accent-text)]">
            <IconComponent className="w-4 h-4" />
          </div>
        </div>
      </header>

      {/* Main Content Body */}
      <div className="max-w-md mx-auto px-4 pt-5 space-y-5 pb-4">
        {/* APPEARANCE SECTION */}
        {sectionId === 'appearance' && (
          <div className="space-y-4">
            <Card className="p-4 space-y-4 rounded-2xl">
              <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
                <Globe className="w-4 h-4" />
                {appearanceStrings.language}
              </Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as any)}>
                <SelectTrigger className="w-full h-11 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="ar">العربية (Arabic)</SelectItem>
                  <SelectItem value="ur">اردو (Urdu)</SelectItem>
                  <SelectItem value="bn">বাংলা (Bengali)</SelectItem>
                  <SelectItem value="ru">Русский (Russian)</SelectItem>
                  <SelectItem value="fr">Français (French)</SelectItem>
                </SelectContent>
              </Select>
            </Card>

            <Card className="p-4 space-y-4 rounded-2xl" style={{ paddingBottom: '20px', overflow: 'visible', maxHeight: 'none' }}>
              <div
                className="flex items-center justify-between py-1 cursor-pointer group gap-2.5 w-full"
                onClick={() => navigate('/settings/app-theme', { replace: true })}
                role="button"
                tabIndex={0}
              >
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
                  <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                    <Label className="text-sm font-bold cursor-pointer group-hover:text-[var(--accent-text)] transition-colors truncate block">
                      {appearanceStrings.appThemeTitle}
                    </Label>
                    <span
                      className="settings-value-chip shrink-0"
                      dir="ltr"
                    >
                      <span style={{ unicodeBidi: 'isolate' }} className="truncate block">{currentThemeName}</span>
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate block w-full leading-tight">
                    {appearanceStrings.appThemeSubtitle}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] rtl:rotate-180 group-hover:translate-x-0.5 transition-transform shrink-0 opacity-55" />
              </div>

              {/* Navbar Style Override Row & Expandable 8-Style Dock Picker */}
              <NavbarOverrideSection />

              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div>
                  <Label className="text-sm font-bold">{appearanceStrings.fluidAnimationsTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{appearanceStrings.fluidAnimationsSubtitle}</p>
                </div>
                <Switch checked={animationEnabled} onCheckedChange={setAnimationEnabled} />
              </div>

              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div>
                  <Label className="text-sm font-bold">{appearanceStrings.salamGreetingTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{appearanceStrings.salamGreetingSubtitle}</p>
                </div>
                <Switch checked={greetingEnabled} onCheckedChange={setGreetingEnabled} />
              </div>

              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div>
                  <Label className="text-sm font-bold">{appearanceStrings.splashWelcomeTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{appearanceStrings.splashWelcomeSubtitle}</p>
                </div>
                <Switch checked={splashGreetingEnabled} onCheckedChange={setSplashGreetingEnabled} />
              </div>

              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div>
                  <Label className="text-sm font-bold">{appearanceStrings.splashScreenTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{appearanceStrings.splashScreenSubtitle}</p>
                </div>
                <Switch checked={splashEnabled} onCheckedChange={setSplashEnabled} />
              </div>

              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div>
                  <Label className="text-sm font-bold bidi-plaintext" style={{ unicodeBidi: 'plaintext' }}>{appearanceStrings.timeFormat24Title}</Label>
                  <p className="text-xs text-[var(--text-secondary)] bidi-plaintext" style={{ unicodeBidi: 'plaintext' }}>{appearanceStrings.timeFormat24Subtitle}</p>
                </div>
                <Switch
                  checked={timeFormat === '24h'}
                  onCheckedChange={(checked) => setTimeFormat(checked ? '24h' : '12h')}
                />
              </div>

              {supportsLauncherAlias ? (
                <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3 gap-3">
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">{appearanceStrings.themedIconsTitle}</Label>
                    <p className="text-xs text-[var(--text-secondary)]">{appearanceStrings.themedIconsSubtitle}</p>
                  </div>
                  <Switch
                    checked={followSystemThemedIcons}
                    onCheckedChange={(checked) => {
                      setFollowSystemThemedIcons(checked);
                      toast({
                        title: checked
                          ? 'System themed monochrome icons enabled'
                          : 'System themed icons disabled (Royal Jewel active)',
                      });
                    }}
                  />
                </div>
              ) : (
                <div
                  dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
                  className="border-t border-[var(--border)] pt-3"
                >
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    {webCopy.launcherIconAndroidOnlyNote}
                  </p>
                </div>
              )}
            </Card>

            {/* Icon Identity Preview Card (6 real optical & surface sizes + deep-link to About grid) */}
            {(() => {
              const activeId = (Math.max(0, Math.min(4, logoEdition)) || 0) as LogoEditionIndex;
              const edInfo = NOOR_LOGO_EDITIONS[activeId] || NOOR_LOGO_EDITIONS[0];
              const edPalette = EDITION_PALETTES[activeId] || EDITION_PALETTES[0];
              return (
                <Card
                  id="appearance-icon-identity"
                  data-icon-identity-edition={activeId}
                  className="p-4 space-y-3 rounded-2xl w-full max-w-full box-border overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Label className="text-sm font-bold truncate">
                          {supportsLauncherAlias ? 'Icon Identity' : webCopy.appAndSplashLogoTitle}
                        </Label>
                        {supportsLauncherAlias && followSystemThemedIcons && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--border)] shrink-0">
                            Themed
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {edInfo.shortName} • {edPalette.bgLabel}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid="appearance-switch-logo-btn"
                      onClick={() => setShowLogoPickerModal(true)}
                      className="h-8 px-2.5 rounded-xl text-[11px] font-semibold border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent-text)] hover:bg-[var(--accent-soft)] shrink-0"
                    >
                      Switch Logo
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 w-full min-w-0">
                    {/* 1. Launcher 48dp */}
                    <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)]/50 min-w-0">
                      <div className="w-12 h-12 flex items-center justify-center">
                        <NoorDynamicLogo edition={activeId} customSize={48} variant="launcher" animated={false} />
                      </div>
                      <span className="text-[9.5px] font-medium text-[var(--text-secondary)] truncate w-full text-center">
                        Launcher 48dp
                      </span>
                    </div>

                    {/* 2. UI Chip 24dp */}
                    <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)]/50 min-w-0">
                      <div className="w-12 h-12 flex items-center justify-center">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center border"
                          style={{ background: edPalette.bgMid, borderColor: edPalette.goldEnd }}
                        >
                          <NoorDynamicLogo edition={activeId} customSize={24} variant="compact" animated={false} />
                        </div>
                      </div>
                      <span className="text-[9.5px] font-medium text-[var(--text-secondary)] truncate w-full text-center">
                        Chip 24dp
                      </span>
                    </div>

                    {/* 3. Splash Thumb */}
                    <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)]/50 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#040914] flex items-center justify-center border border-[var(--border)]/60">
                        <NoorDynamicLogo
                          edition={activeId}
                          customSize={38}
                          variant="launcher"
                          splash={animationEnabled}
                          animated={animationEnabled}
                        />
                      </div>
                      <span className="text-[9.5px] font-medium text-[var(--text-secondary)] truncate w-full text-center">
                        Splash Thumb
                      </span>
                    </div>

                    {/* 4. Notification 24dp Mono */}
                    <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)]/50 min-w-0">
                      <div className="w-12 h-12 flex items-center justify-center">
                        <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-600/60 flex items-center justify-center text-white">
                          <NoorDynamicLogo edition={activeId} customSize={20} variant="monochrome" animated={false} />
                        </div>
                      </div>
                      <span className="text-[9.5px] font-medium text-[var(--text-secondary)] truncate w-full text-center">
                        Notif 24dp Mono
                      </span>
                    </div>

                    {/* 5. Shortcut 48dp */}
                    <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)]/50 min-w-0">
                      <div className="w-12 h-12 flex items-center justify-center">
                        <div
                          className="w-11 h-11 rounded-full flex items-center justify-center border"
                          style={{
                            background: `radial-gradient(circle at 50% 42%, ${edPalette.bgCenter}, ${edPalette.bgEdge})`,
                            borderColor: edPalette.goldStart,
                            color: edPalette.goldStart,
                          }}
                        >
                          <NoorDynamicLogo edition={activeId} customSize={28} variant="monochrome" animated={false} />
                        </div>
                      </div>
                      <span className="text-[9.5px] font-medium text-[var(--text-secondary)] truncate w-full text-center">
                        Shortcut 48dp
                      </span>
                    </div>

                    {/* 6. PDF Vector Thumb */}
                    <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)]/50 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#FDFBF7] border border-[#C59B27]/60 flex items-center justify-center">
                        <NoorDynamicLogo edition={activeId} customSize={34} variant="print" animated={false} />
                      </div>
                      <span className="text-[9.5px] font-medium text-[var(--text-secondary)] truncate w-full text-center">
                        PDF Thumb
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })()}
          </div>
        )}

        {/* WIDGETS SECTION */}
        {sectionId === 'widgets' && <WidgetSettings />}

        {/* APP THEME SECTION */}
        {sectionId === 'app-theme' && (
          <div className="space-y-4">
            <ThemePicker />

            {/* App Logo & Home Icon / App & Splash Logo (5 Royal Emblems) Card */}
            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <div dir={!supportsLauncherAlias && webLocale === 'ur' ? 'rtl' : 'ltr'}>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {supportsLauncherAlias ? 'App Logo & Home Icon' : webCopy.appAndSplashLogoTitle}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {supportsLauncherAlias
                    ? 'Choose from 5 royal emblem editions. Synchronized across splash, in-app headers, and Android home screen icon.'
                    : webCopy.appAndSplashLogoDesc}
                </p>
              </div>
              <NoorLogoVisualPicker
                onSelect={(ed) => {
                  notifyLogoEditionChanged(ed);
                }}
              />
              {!supportsLauncherAlias && (
                <p
                  dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
                  className="text-[11px] text-[var(--text-secondary)] leading-relaxed pt-1 border-t border-[var(--border)]"
                >
                  {webCopy.launcherIconAndroidOnlyNote}
                </p>
              )}
            </Card>
          </div>
        )}

        {/* CLOCK STYLE SECTION */}
        {sectionId === 'clock-style' && (
          <div className="space-y-4">
            <ClockStylePicker />
          </div>
        )}

        {/* HAPTICS SECTION */}
        {sectionId === 'haptics' && <HapticSettings />}

        {/* PERSONAL / ZAKAT SECTION */}
        {(sectionId === 'personal' || sectionId === 'zakat') && (
          <div className="space-y-4">
            <ZakatCalculator isEmbedded onBack={() => navigate('/profile')} />
          </div>
        )}

        {/* PRAYER SECTION */}
        {sectionId === 'prayer' && (
          <div className="space-y-4">
            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-bold bidi-plaintext" style={{ unicodeBidi: 'plaintext' }}>24-Hour Time Format</Label>
                  <p className="text-xs text-[var(--text-secondary)] bidi-plaintext" style={{ unicodeBidi: 'plaintext' }}>Display prayer times in 24-hour format (e.g. 17:30)</p>
                </div>
                <Switch
                  checked={timeFormat === '24h'}
                  onCheckedChange={(checked) => setTimeFormat(checked ? '24h' : '12h')}
                />
              </div>
            </Card>

            <PrayerMethodSelector />

            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Madhab (Asr School of Jurisprudence)
                </Label>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                  {madhab === 'shafi' ? 'Standard' : 'Hanafi'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                <button
                  type="button"
                  onClick={() => {
                    setMadhabState('shafi');
                    setMadhab('shafi');
                    try {
                      localStorage.removeItem('cached_prayer_times');
                    } catch {
                      // Handled cache purge fallback
                    }
                    toast({ title: 'Madhab set to Shafi / Maliki / Hanbali' });
                  }}
                  className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center"
                  style={{
                    background: madhab === 'shafi' ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                    color: madhab === 'shafi' ? 'var(--on-accent)' : 'var(--text-secondary)',
                    boxShadow: madhab === 'shafi' ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  <span>Shafi / Maliki / Hanbali</span>
                  <span className="text-[10px] font-normal opacity-80">Shadow length = 1×</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMadhabState('hanafi');
                    setMadhab('hanafi');
                    try {
                      localStorage.removeItem('cached_prayer_times');
                    } catch {
                      // Handled cache purge fallback
                    }
                    toast({ title: 'Madhab set to Hanafi' });
                  }}
                  className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center"
                  style={{
                    background: madhab === 'hanafi' ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                    color: madhab === 'hanafi' ? 'var(--on-accent)' : 'var(--text-secondary)',
                    boxShadow: madhab === 'hanafi' ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  <span>Hanafi</span>
                  <span className="text-[10px] font-normal opacity-80">Shadow length = 2×</span>
                </button>
              </div>
            </Card>

            {/* Maghrib Precautionary Ihtiyat (+3m) Toggle */}
            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between mb-1">
                <div>
                  <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Maghrib Precaution (Ihtiyat)
                  </Label>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    Precautionary sunset buffer for fasting and Maghrib (Deeniyat timetable standard)
                  </p>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                  {maghribIhtiyat === 3 ? '+3 min' : '0 min'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                <button
                  type="button"
                  onClick={() => {
                    setMaghribIhtiyatState(0);
                    setMaghribIhtiyatMin(0);
                    toast({ title: 'Maghrib set to Exact Sunset (0m)' });
                  }}
                  className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                  style={{
                    background: maghribIhtiyat === 0 ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                    color: maghribIhtiyat === 0 ? 'var(--on-accent)' : 'var(--text-secondary)',
                    boxShadow: maghribIhtiyat === 0 ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  <span>Exact Sunset (0m)</span>
                  <span className="text-[10px] font-normal opacity-80">Astronomical (Default)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMaghribIhtiyatState(3);
                    setMaghribIhtiyatMin(3);
                    toast({ title: 'Maghrib set to Precautionary (+3m)' });
                  }}
                  className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                  style={{
                    background: maghribIhtiyat === 3 ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                    color: maghribIhtiyat === 3 ? 'var(--on-accent)' : 'var(--text-secondary)',
                    boxShadow: maghribIhtiyat === 3 ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  <span>Precautionary (+3m)</span>
                  <span className="text-[10px] font-normal opacity-80">Deeniyat / South Asia</span>
                </button>
              </div>
            </Card>

            <HijriBasisControl />
          </div>
        )}

        {/* NOTIFICATIONS SECTION */}
        {sectionId === 'notifications' && (
          <div className="space-y-4">
            {!supportsExactAlarms ? (
              <Card
                dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
                data-testid="web-notifications-card"
                className="p-4 space-y-3 rounded-2xl border overflow-hidden"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <Label className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)] flex items-center gap-1.5">
                      <Bell className="w-4 h-4 shrink-0" />
                      <span>{webCopy.webNotificationsCardTitle}</span>
                    </Label>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                      {webCopy.webNotificationsCardSub}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => refreshOsNotificationStatus(false)}
                    title="Refresh status"
                    className="p-1.5 rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all shrink-0"
                    style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className="p-3 rounded-xl border space-y-2"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {webCopy.browserPermLabel}:
                    </span>
                    <span className="text-xs font-bold text-[var(--accent-text)]">
                      {typeof Notification === 'undefined'
                        ? webCopy.permUnsupported
                        : Notification.permission === 'granted'
                        ? webCopy.permGranted
                        : Notification.permission === 'denied'
                        ? webCopy.permDenied
                        : webCopy.permPrompt}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    {webCopy.adhanWebBannerDesc}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isTestingDrawer}
                    onClick={handleTestDrawerNow}
                    className="rounded-xl font-bold text-xs h-10 px-3 gap-1.5 active:scale-95 transition-all"
                    style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
                  >
                    <Bell className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                    <span>
                      {typeof Notification !== 'undefined' && Notification.permission === 'granted'
                        ? webCopy.testBrowserNotifBtn
                        : webCopy.enableBrowserNotifBtn}
                    </span>
                  </Button>
                  <a
                    href={ANDROID_APK_RELEASE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95"
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--on-accent)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{webCopy.getAndroidApk}</span>
                  </a>
                </div>
              </Card>
            ) : (
            /* Live OS Alarm Status Card & Kernel Inspector (Native Android Only) */
            <Card
              className="p-4 space-y-3 rounded-2xl border overflow-hidden"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <Label className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>OS Alarm Status</span>
                  </Label>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                    Live OS kernel alarm clock, battery sleep &amp; drawer status
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => refreshOsNotificationStatus(true)}
                  title="Refresh status"
                  className="p-1.5 rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all shrink-0"
                  style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Live OS Kernel Next + Battery Mode Rows */}
              <div
                className="p-2.5 rounded-xl border space-y-2"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                {(() => {
                  const anyFardEnabled =
                    Object.values(fardAlerts).some(Boolean) &&
                    localNotifications.arePrayerNotificationsEnabled();
                  const isNative = isNativeAndroid;
                  const osNext = kernelDiag?.osNextAlarmClock || 'NONE';
                  const fallbackNext = kernelDiag?.nextScheduledPrayer || 'NONE';
                  const nativeArmedCount = kernelDiag?.scheduledCount ?? 0;
                  const method = kernelDiag?.alarmMethod || 'none';
                  const isFallbackArmed =
                    isNative &&
                    osNext === 'NONE' &&
                    nativeArmedCount > 0 &&
                    fallbackNext !== 'NONE' &&
                    (method === 'exactIdle' || method === 'inexactIdle');

                  let labelText = 'Web Mode';
                  let toneClass = 'text-[var(--text-secondary)]';
                  let showResyncCta = false;

                  if (isNative) {
                    if (!anyFardEnabled) {
                      labelText =
                        osNotificationStatus.pendingCount > 0
                          ? 'Fard alerts off • Reminder active'
                          : 'Fard alerts off';
                      toneClass = 'text-sky-400';
                    } else if (osNext !== 'NONE') {
                      labelText = osNext;
                      toneClass = 'text-emerald-400';
                    } else if (isFallbackArmed) {
                      labelText = `Standard exact alarm active • Next: ${fallbackNext}`;
                      toneClass = 'text-sky-400';
                    } else {
                      labelText = 'No prayer alarms armed — tap Resync';
                      toneClass = 'text-rose-400';
                      showResyncCta = true;
                    }
                  }

                  return (
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        OS Kernel Next:
                      </span>
                      <div className="flex items-center gap-2 flex-wrap justify-end">
                        <span className={`text-xs font-mono font-bold ${toneClass}`}>
                          {labelText}
                        </span>
                        {showResyncCta && (
                          <button
                            type="button"
                            disabled={isResyncingAlarms}
                            onClick={handleResyncPrayerAlarms}
                            className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/40 active:scale-95 transition-all"
                          >
                            {isResyncingAlarms ? 'Resyncing...' : 'Resync Now'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-[var(--border)]">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Battery Mode:
                  </span>
                  {!isNativeAndroid || kernelDiag?.batteryUnrestricted !== false ? (
                    <span className="text-xs font-bold text-emerald-400">
                      Unrestricted ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        BatteryOptimization.openOemBackgroundSettings({ mode: 'battery' }).catch(() => {});
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/40 active:scale-95 transition-all"
                    >
                      Fix Battery Sleep →
                    </button>
                  )}
                </div>

                {isNativeAndroid && oemGuidance?.tip && (
                  <div className="pt-1.5 border-t border-[var(--border)] space-y-1.5">
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {oemGuidance.manufacturer}:
                      </span>{' '}
                      {oemGuidance.tip}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        BatteryOptimization.openOemBackgroundSettings({ mode: 'autostart' }).catch(() => {});
                      }}
                      className="text-[11px] font-bold text-[var(--accent-text)] underline text-left"
                    >
                      Auto-Start / OEM Sleep Settings →
                    </button>
                  </div>
                )}
              </div>

              {/* 3 Metric Pills */}
              <div className="grid grid-cols-3 gap-2">
                <div
                  className="p-2.5 rounded-xl border flex flex-col justify-between min-w-0"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <span className="text-[10px] text-[var(--text-secondary)] font-medium">OS Drawer</span>
                  <div className="mt-1 flex items-center gap-1">
                    <span
                      className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                        osNotificationStatus.notifications ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse'
                      }`}
                    />
                    <span className="text-xs font-bold">
                      {osNotificationStatus.notifications ? 'Allowed' : 'Blocked'}
                    </span>
                  </div>
                  {!osNotificationStatus.notifications && (
                    <button
                      type="button"
                      onClick={() => (window as any).AndroidBridge?.openNotificationSettings?.()}
                      className="mt-1.5 text-[10px] text-[var(--accent-text)] underline text-left font-semibold"
                    >
                      Enable in OS →
                    </button>
                  )}
                </div>

                <div
                  className="p-2.5 rounded-xl border flex flex-col justify-between min-w-0"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <span className="text-[10px] text-[var(--text-secondary)] font-medium">Exact Alarms</span>
                  <div className="mt-1 flex items-center gap-1">
                    <span
                      className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                        osNotificationStatus.exactAlarm ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    <span className="text-xs font-bold">
                      {osNotificationStatus.exactAlarm ? 'Active' : 'Standard'}
                    </span>
                  </div>
                  {!osNotificationStatus.exactAlarm && (
                    <button
                      type="button"
                      onClick={() => (window as any).AndroidBridge?.openExactAlarmSettings?.()}
                      className="mt-1.5 text-[10px] text-[var(--accent-text)] underline text-left font-semibold"
                    >
                      Grant Exact →
                    </button>
                  )}
                </div>

                <div
                  className="p-2.5 rounded-xl border flex flex-col justify-between min-w-0"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <span className="text-[10px] text-[var(--text-secondary)] font-medium">Scheduled</span>
                  <div className="mt-1 flex items-center gap-1">
                    <Bell className="w-3 h-3 text-[var(--accent-text)] shrink-0" />
                    <span className="text-xs font-mono font-bold">
                      {osNotificationStatus.pendingCount} Active
                    </span>
                  </div>
                  <span className="mt-1.5 text-[9.5px] text-[var(--text-secondary)]">
                    7-Day Sync
                  </span>
                </div>
              </div>

              {/* 2 Unclipped Side-by-side Test Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isTestingDrawer}
                  onClick={handleTestDrawerNow}
                  className="rounded-xl font-bold text-xs h-10 px-2.5 gap-1.5 active:scale-95 transition-all"
                  style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
                >
                  <Bell className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                  <span className="text-[12px] font-bold">Test Drawer</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={alarmCountdown !== null}
                  onClick={handleTest60sAlarm}
                  className="rounded-xl font-bold text-xs h-10 px-2.5 gap-1.5 active:scale-95 transition-all"
                  style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
                >
                  <Clock className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                  <span className="text-[12px] font-bold">
                    {alarmCountdown !== null ? `Firing ${alarmCountdown}s...` : 'Test 60s Alarm'}
                  </span>
                </Button>
              </div>

              {/* Collapsible Native Alarm Trace Log */}
              {isNativeAndroid && (
                <div className="pt-1 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setShowNativeTraceLog((v) => !v)}
                    className="w-full flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] py-1"
                  >
                    <span className="flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      View Native Alarm Log ({kernelDiag?.nativeTraceLog?.length ?? 0})
                    </span>
                    {showNativeTraceLog ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>

                  {showNativeTraceLog && (
                    <div
                      className="mt-2 p-2.5 rounded-xl border text-[10px] font-mono space-y-1 max-h-40 overflow-y-auto break-words"
                      style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                    >
                      {kernelDiag?.nativeTraceLog && kernelDiag.nativeTraceLog.length > 0 ? (
                        kernelDiag.nativeTraceLog.map((line, i) => (
                          <div key={i} className="text-[var(--text-secondary)] leading-relaxed">
                            {line}
                          </div>
                        ))
                      ) : (
                        <div className="text-[var(--text-secondary)]">No native alarm trace events yet.</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </Card>
            )}

            {/* 5 Fard Prayer OS Notification Drawer Toggles */}
            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <div>
                <Label className="text-sm font-bold flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[var(--accent-text)]" />
                  Daily Fard Prayer Drawer Alerts
                </Label>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Authentic Android OS notification drawer alerts on channel siraj_prayers_v3 with Rak'ah info and single Hadith guidance
                </p>
              </div>
              <div className="grid grid-cols-1 divide-y divide-[var(--border)] pt-1">
                {(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map((pName) => (
                  <div key={pName} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="text-xs font-bold text-[var(--text-primary)]">{pName}</span>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {PRAYER_RAKAH_BREAKDOWN[pName] || 'Obligatory Prayer'}
                      </p>
                    </div>
                    <Switch
                      className="shrink-0"
                      checked={fardAlerts[pName] ?? true}
                      onCheckedChange={(c) => handleFardAlertToggle(pName, c)}
                    />
                  </div>
                ))}
              </div>
            </Card>

            {/* JUMU'AH SUNNAH REMINDERS CARD */}
            {(() => {
              const masterOn = localNotifications.arePrayerNotificationsEnabled();
              const jumuahCopy = getJumuahSunnahCopy(language);
              return (
                <Card className="p-4 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                      >
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Label
                          className="text-sm font-bold"
                          style={{ fontFamily: language === 'ur' ? 'var(--font-urdu)' : undefined }}
                        >
                          {jumuahCopy.reminderToggleTitle}
                        </Label>
                        <p
                          className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug"
                          style={{ fontFamily: language === 'ur' ? 'var(--font-urdu)' : undefined }}
                        >
                          {jumuahCopy.reminderToggleDesc}
                        </p>
                      </div>
                    </div>
                    <Switch
                      data-testid="settings-jumuah-reminders-switch"
                      className="shrink-0"
                      disabled={!masterOn}
                      checked={masterOn && jumuahRemindersEnabled}
                      onCheckedChange={(c) => {
                        void handleJumuahRemindersToggle(c);
                      }}
                    />
                  </div>
                </Card>
              );
            })()}

            {/* SMART SALAH ALERTS & AUTO-DND CARD */}
            <Card className="p-4 space-y-4 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <div>
                <Label className="text-sm font-bold flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[var(--accent-text)]" />
                  {smartSalahStrings.engineTitle}
                </Label>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {smartSalahStrings.engineSub}
                </p>
              </div>

              {/* 1. Advance Pre-Prayer Reminder */}
              <div className="pt-2 border-t border-[var(--border)]">
                <div className="mb-2">
                  <Label className="text-sm font-bold">{smartSalahStrings.advanceTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{smartSalahStrings.advanceSub}</p>
                </div>
                <div className="grid grid-cols-5 gap-1.5 pt-1">
                  {([0, 5, 10, 15, 30] as AdvanceReminderMinutes[]).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => updateSmartSalah({ advanceReminderMinutes: mins })}
                      className={`py-2 px-1 rounded-xl text-xs font-bold border transition-all text-center active:scale-95 ${
                        smartSalah.advanceReminderMinutes === mins
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent)]/30'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {mins === 0 ? smartSalahStrings.advanceOff : `${mins}m`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hadith Translation Language Selector */}
              <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
                <div>
                  <Label className="text-sm font-bold flex items-center justify-between">
                    <span>Hadith Translation Language</span>
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent-text)]">
                      {hadithLang.toUpperCase()}
                    </span>
                  </Label>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Choose language for Hadith translation inside prayer alerts (Urdu or English)
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {PRAYER_HADITH_LANG_OPTIONS.map((opt) => {
                    const isSelected = hadithLang === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handlePrayerHadithLangSelect(opt.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all text-center active:scale-95 cursor-pointer ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent)]/30 shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/40'
                        }`}
                        style={{
                          fontFamily: opt.id === 'ur' ? 'var(--font-urdu), serif' : undefined,
                          lineHeight: opt.id === 'ur' ? 1.5 : undefined,
                          paddingTop: opt.id === 'ur' ? '6px' : undefined,
                          paddingBottom: opt.id === 'ur' ? '6px' : undefined,
                        }}
                      >
                        {opt.nativeLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Live Preview Box */}
                {(() => {
                  const previewHadith = getPrayerHadith('Fajr', hadithLang);
                  return (
                    <div
                      className="mt-2 p-3 rounded-xl border space-y-1.5 transition-all"
                      style={{
                        background: 'var(--surface-2)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="flex items-center gap-1.5 text-[var(--accent-text)]">
                          <Sparkles className="w-3.5 h-3.5" />
                          Live Notification Preview (Fajr)
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                          {previewHadith.reference}
                        </span>
                      </div>

                      <p
                        className="font-arabic font-bold text-xs"
                        style={{ color: 'var(--accent)' }}
                      >
                        {previewHadith.arabic}
                      </p>

                      <p
                        style={{
                          fontFamily: hadithLang === 'ur' ? 'var(--font-urdu), serif' : undefined,
                          direction: hadithLang === 'ur' ? 'rtl' : 'ltr',
                          textAlign: hadithLang === 'ur' ? 'right' : 'left',
                          fontSize: hadithLang === 'ur' ? '0.96rem' : '0.84rem',
                          lineHeight: hadithLang === 'ur' ? 2.05 : 1.55,
                          fontStyle: hadithLang === 'en' ? 'italic' : 'normal',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {previewHadith.translation}
                      </p>
                    </div>
                  );
                })()}
              </div>

              {/* 2. Play Adhan as Alarm Volume */}
              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div className="pe-2">
                  <Label className="text-sm font-bold">{smartSalahStrings.alarmStreamTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{smartSalahStrings.alarmStreamSub}</p>
                </div>
                <Switch
                  checked={smartSalah.playAdhanAsAlarm}
                  onCheckedChange={(checked) => updateSmartSalah({ playAdhanAsAlarm: checked })}
                />
              </div>

              {/* 3. Full-Screen Lockscreen Prayer Alert */}
              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div className="pe-2">
                  <Label className="text-sm font-bold">{smartSalahStrings.fullScreenTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{smartSalahStrings.fullScreenSub}</p>
                </div>
                <Switch
                  checked={smartSalah.fullScreenAlerts}
                  onCheckedChange={(checked) => updateSmartSalah({ fullScreenAlerts: checked })}
                />
              </div>

              {/* 4. Silence Phone at Prayer Time (Auto-DND) */}
              <div className="border-t border-[var(--border)] pt-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="pe-2">
                    <Label className="text-sm font-bold">{smartSalahStrings.dndTitle}</Label>
                    <p className="text-xs text-[var(--text-secondary)]">{smartSalahStrings.dndSub}</p>
                  </div>
                  <Switch
                    checked={smartSalah.autoDndEnabled}
                    onCheckedChange={(checked) => {
                      updateSmartSalah({ autoDndEnabled: checked });
                      if (checked && !hasDndAccess) {
                        openNativeDndSettings();
                      }
                    }}
                  />
                </div>

                {smartSalah.autoDndEnabled && (
                  <div className="space-y-3 pt-2">
                    {/* DND Permission Prompt Card if missing access */}
                    {!hasDndAccess && (
                      <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold">
                          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                          <span>{smartSalahStrings.dndPermissionTitle}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          {smartSalahStrings.dndPermissionDesc}
                        </p>
                        <button
                          type="button"
                          onClick={openNativeDndSettings}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 transition-all active:scale-95 inline-flex items-center gap-1"
                        >
                          {smartSalahStrings.dndGrantButton}
                        </button>
                      </div>
                    )}

                    {/* Silence Duration Pills */}
                    <div>
                      <Label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                        {smartSalahStrings.dndDurationLabel}
                      </Label>
                      <div className="grid grid-cols-3 gap-2 pt-1.5">
                        {([15, 20, 30] as AutoDndDurationMinutes[]).map((dur) => (
                          <button
                            key={dur}
                            type="button"
                            onClick={() => updateSmartSalah({ autoDndDuration: dur })}
                            className={`py-2 px-1 rounded-xl text-xs font-bold border transition-all text-center active:scale-95 ${
                              smartSalah.autoDndDuration === dur
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent)]/30'
                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {dur} min
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Friday Extended */}
                    <div className="flex items-center justify-between py-1 pt-2 border-t border-[var(--border)]">
                      <div>
                        <Label className="text-xs font-bold">{smartSalahStrings.dndFridayExtendedLabel}</Label>
                        <p className="text-[11px] text-[var(--text-secondary)]">{smartSalahStrings.dndFridayExtendedSub}</p>
                      </div>
                      <Switch
                        checked={smartSalah.autoDndFridayExtended}
                        onCheckedChange={(checked) => updateSmartSalah({ autoDndFridayExtended: checked })}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Pinned Live Prayer Countdown Notification */}
              <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
                <div className="pe-2">
                  <Label className="text-sm font-bold">{smartSalahStrings.countdownTitle}</Label>
                  <p className="text-xs text-[var(--text-secondary)]">{smartSalahStrings.countdownSub}</p>
                </div>
                <Switch
                  checked={smartSalah.liveCountdownEnabled}
                  onCheckedChange={(checked) => updateSmartSalah({ liveCountdownEnabled: checked })}
                />
              </div>
            </Card>

            {/* Top Summary Banner */}
            <div
              className="p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-sm"
              style={{
                background: 'linear-gradient(135deg, var(--surface) 0%, var(--surface-2) 100%)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Bell className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] leading-tight">
                    {activeRemindersCount} of 8 Reminders Active
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    Spiritual & Sunnah alerts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleAllReminders}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all active:scale-95 border"
                style={{
                  background: activeRemindersCount > 0 ? 'var(--accent-soft)' : 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--accent-text)',
                }}
              >
                {activeRemindersCount === 8 ? 'Disable All' : 'Enable All'}
              </button>
            </div>

            <Card className="p-4 space-y-3 rounded-2xl divide-y divide-[var(--border)]" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              {/* Friday Kahf */}
              <div className="flex items-center justify-between pb-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Friday Surah Al-Kahf Reminders</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Weekly reminder on Friday mornings</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.fridayKahfReminders}
                  onCheckedChange={(c) => handleNotificationToggle('fridayKahfReminders', c)}
                />
              </div>

              {/* Ramadan & Eid */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <Moon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Ramadan & Eid Reminders</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Countdown & event notifications</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.ramadanCountdowns}
                  onCheckedChange={(c) => handleNotificationToggle('ramadanCountdowns', c)}
                />
              </div>

              {/* Dhikr & Quran */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Dhikr & Quran Verses</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Daily spiritual verse pushes</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.quranicVerses}
                  onCheckedChange={(c) => handleNotificationToggle('quranicVerses', c)}
                />
              </div>

              {/* Tahajjud */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <Sunrise className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Tahajjud & Night Prayer</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Pre-Fajr reminders during last third of night</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.tahajjudReminders ?? true}
                  onCheckedChange={(c) => handleNotificationToggle('tahajjudReminders', c)}
                />
              </div>

              {/* Salat al-Duha */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <Sun className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Salat al-Duha Reminders</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Mid-morning Duha prayer alerts</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.duhaReminders ?? true}
                  onCheckedChange={(c) => handleNotificationToggle('duhaReminders', c)}
                />
              </div>

              {/* Sunnah Fasting */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Sunnah Fasting Alerts</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Monday & Thursday Sunnah fasting reminders</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.fastingDaysReminders ?? true}
                  onCheckedChange={(c) => handleNotificationToggle('fastingDaysReminders', c)}
                />
              </div>

              {/* Daily Quran Tilawat */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <Bookmark className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Daily Quran Tilawat Goal</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Evening recitation reminder</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.quranTrackerReminders ?? true}
                  onCheckedChange={(c) => handleNotificationToggle('quranTrackerReminders', c)}
                />
              </div>

              {/* Bedtime Azkar */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">Bedtime Sunnah Azkar</Label>
                    <p className="text-xs text-[var(--text-secondary)]">Nightly Ayatul Kursi & protection dua alerts</p>
                  </div>
                </div>
                <Switch
                  className="shrink-0"
                  checked={notificationPrefs.bedtimeDuaReminders ?? true}
                  onCheckedChange={(c) => handleNotificationToggle('bedtimeDuaReminders', c)}
                />
              </div>

              {/* Sajdah-e-Tilawat Daily 20:00 Reminder (single-pipeline channel siraj_reminders_v3, ID 1099) */}
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-bold text-sm" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                    ۩
                  </div>
                  <div className="min-w-0 flex-1">
                    <Label className="text-sm font-bold">{sajdahStrings.settingsReminderTitle}</Label>
                    <p className="text-xs text-[var(--text-secondary)]">{sajdahStrings.settingsReminderDesc}</p>
                    {sajdahReminderOn && (
                      <p className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--accent-text)' }}>
                        {sajdahPendingCount > 0
                          ? sajdahStrings.settingsReminderActiveHint
                          : sajdahStrings.settingsReminderIdleHint}
                      </p>
                    )}
                  </div>
                </div>
                <Switch
                  data-testid="sajdah-reminder-switch"
                  className="shrink-0"
                  checked={sajdahReminderOn}
                  onCheckedChange={handleSajdahReminderToggle}
                />
              </div>
            </Card>
          </div>
        )}

        {/* ADHAN SECTION */}
        {sectionId === 'adhan' && (
          <div className="space-y-4">
            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-bold">Prayer Alarm</Label>
                  <p className="text-xs text-[var(--text-secondary)]">Play full Adhan sound at prayer times</p>
                </div>
                <Switch
                  checked={isAlarmEnabled}
                  onCheckedChange={(c) => (c ? enableAlarm() : disableAlarm())}
                />
              </div>
              <Button variant="outline" className="w-full rounded-xl gap-2 mt-2" onClick={testAdhan}>
                <Volume2 className="w-4 h-4" />
                Test Adhan Sound
              </Button>
            </Card>

            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Adhan Reciter Selection</Label>
              <AdhanSelector />
            </Card>

            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Custom Adhan Sound</Label>
              <CustomAdhanUpload />
            </Card>
          </div>
        )}

        {/* BACKUP SECTION */}
        {sectionId === 'backup' && <AutoBackupCard />}

        {/* STORAGE SECTION */}
        {sectionId === 'storage' && (
          <div className="space-y-4">
            <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Storage Usage</Label>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm font-semibold">
                <span className="text-[var(--text-primary)]">Temporary Mushaf, Tafsir & API Cache</span>
                <span className="text-[var(--accent)] text-xs sm:text-sm font-bold">
                  {storageBreakdown ? `${storageBreakdown.temporaryFormatted || storageBreakdown.tempFormatted || '0 B'} • Safe to clear anytime` : '0 B • Safe to clear anytime'}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm font-semibold border-t border-[var(--border)] pt-2">
                <span className="text-[var(--text-primary)]">Personal Settings & Worship Logs (Protected)</span>
                <span className="text-xs sm:text-sm text-[var(--text-secondary)] font-medium">
                  {storageBreakdown ? `${storageBreakdown.protectedFormatted} • Never deleted by cache clear` : 'Protected'}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm font-semibold border-t border-[var(--border)] pt-2">
                <span className="text-[var(--text-primary)]">Offline Quran Audio</span>
                <span className="text-[var(--accent)] text-xs sm:text-sm font-medium">
                  {audioStorageDetails
                    ? `${audioStorageDetails.recitersCount} reciter${audioStorageDetails.recitersCount !== 1 ? "s" : ""} • ${audioStorageDetails.totalSurahs} surah${audioStorageDetails.totalSurahs !== 1 ? "s" : ""} • ${formatFileSize(audioStorageDetails.totalBytes)}`
                    : `${quranDownloads.reciters} reciters • ${formatFileSize(quranDownloads.size)}`}
                </span>
              </div>

              {/* Top 3 Cached Reciters Breakdown with 1-Tap Delete */}
              {audioStorageDetails && audioStorageDetails.topReciters.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--border)]/40">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--text-secondary)]">
                    <span>Top Cached Reciters</span>
                    <span className="text-[10px] font-mono text-[var(--accent-text)]">512 MB LRU Cap</span>
                  </div>
                  <div className="space-y-1.5">
                    {audioStorageDetails.topReciters.slice(0, 3).map((r) => (
                      <div
                        key={r.reciterId}
                        className="flex items-center justify-between p-2 rounded-xl text-xs transition-colors"
                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                      >
                        <div className="min-w-0 flex-1 pr-2">
                          <p className="font-bold text-[var(--text-primary)] truncate">{r.name}</p>
                          <p className="text-[10px] text-[var(--text-secondary)]">
                            {r.count} surah{r.count !== 1 ? 's' : ''} • {formatFileSize(r.size)}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteReciter(r.reciterId, r.name)}
                          className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 rounded-lg shrink-0"
                          title={`Delete all downloaded audio for ${r.name}`}
                          aria-label={`Delete all downloaded audio for ${r.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm font-semibold border-t border-[var(--border)] pt-2">
                <span className="text-[var(--text-primary)]">Downloaded E-books</span>
                <span className="text-[var(--accent)] text-xs sm:text-sm font-medium">{formatFileSize(storageStats.totalSize)} ({storageStats.totalBooks} files)</span>
              </div>
            </Card>

            <Card className="p-4 space-y-3 rounded-2xl">
              <Button
                variant="destructive"
                className="w-full rounded-xl gap-2"
                onClick={() => setShowClearCacheDialog(true)}
              >
                <Trash2 className="w-4 h-4" />
                Clear Temporary Cache
              </Button>
              <Button
                variant="outline"
                className="w-full rounded-xl gap-2"
                onClick={() => setShowClearQuranDialog(true)}
                disabled={quranDownloads.count === 0}
              >
                Delete Downloaded Surahs
              </Button>
              <Button
                variant="outline"
                className="w-full rounded-xl gap-2"
                onClick={handleClearBooks}
              >
                Delete Downloaded E-books
              </Button>
            </Card>

            <AlertDialog open={showClearCacheDialog} onOpenChange={setShowClearCacheDialog}>
              <AlertDialogContent
                className="rounded-2xl max-w-[92vw] sm:max-w-lg"
                style={{
                  background: 'var(--surface)',
                  border: '1.5px solid var(--accent)',
                  color: 'var(--text-primary)',
                  boxShadow: '0 20px 50px rgba(0,0,0,0.85)',
                }}
              >
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <AlertTriangle className="w-5 h-5 text-amber-500" />
                    Clear Temporary Cache?
                  </AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-4" style={{ color: 'var(--text-secondary)' }}>
                      <p>This will remove temporary API, Mushaf page, and Tafsir cache files to free up space.</p>
                      <div className="space-y-2">
                        <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Will be removed:</p>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-sm">
                            <X className="w-3.5 h-3.5 text-destructive shrink-0" />
                            <span>Temporary Mushaf pages & Tafsir cache</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <X className="w-3.5 h-3.5 text-destructive shrink-0" />
                            <span>Cached live prayer times & translation texts</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <X className="w-3.5 h-3.5 text-destructive shrink-0" />
                            <span>Cached audio metadata & temporary API responses</span>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Your personal data is 100% safe:</p>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-sm">
                            <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                            <span>Prayer records, 5-colour bookmarks, qaza tracker</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                            <span>Settings, preferences, worship & fasting journals</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                            <span>Auto backup snapshots & security vault</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearCache} className="rounded-xl bg-destructive text-white">
                    Clear Temporary Cache
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* DELETE DOWNLOADED SURAHS DIALOG */}
            <AlertDialog open={showClearQuranDialog} onOpenChange={setShowClearQuranDialog}>
              <AlertDialogContent
                className="rounded-2xl max-w-[92vw] sm:max-w-lg"
                style={{
                  background: 'var(--surface)',
                  border: '1.5px solid var(--accent)',
                  color: 'var(--text-primary)',
                  boxShadow: '0 20px 50px rgba(0,0,0,0.85)',
                }}
              >
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <AlertTriangle className="w-5 h-5 text-amber-500" />
                    Delete Downloaded Surahs?
                  </AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-3" style={{ color: 'var(--text-secondary)' }}>
                      <p>
                        This removes all offline Quran recitations from {quranDownloads.reciters} reciter{quranDownloads.reciters !== 1 ? "s" : ""}
                        ({quranDownloads.count} surah{quranDownloads.count !== 1 ? "s" : ""}, {formatFileSize(quranDownloads.size)}).
                      </p>
                      <p>Streaming will still work online. You can re-download any surah anytime from the Quran Audio page.</p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearQuranDownloads} className="rounded-xl bg-destructive text-white">
                    Delete Surahs
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}

        {/* PRIVACY SECTION */}
        {sectionId === 'privacy' && (
          <div className="space-y-4">
            <Card className="p-4 space-y-2 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border)]">
              <Label className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)]">Privacy First Guarantee</Label>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Siraj stores all your prayer history, bookmarks, and settings locally on your device. We do not track or sell user data.
              </p>
            </Card>

            <PermissionManager />
          </div>
        )}

        {/* ABOUT SECTION */}
        {sectionId === 'about' && (
          <div className="space-y-4">
            <Card className="p-5 text-center space-y-2 rounded-2xl">
              <NoorDynamicLogo
                size="lg"
                animated={animationEnabled}
                className="mx-auto my-1 cursor-pointer active:scale-95 transition-transform"
                onClick={handleVersionTap}
              />
              <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>Siraj</h2>
              <p
                className="text-xs select-none cursor-pointer active:opacity-60 transition-opacity inline-block font-mono"
                style={{ color: 'var(--text-secondary)' }}
                onClick={handleVersionTap}
                role="button"
                tabIndex={0}
                aria-label={`Version ${CURRENT_APP_VERSION}`}
              >
                Version {CURRENT_APP_VERSION}
              </p>

              {/* Interactive Switch Logo Style Button */}
              <div className="pt-1 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => {
                    const next = cycleLogoEdition();
                    setLogoEdition(next);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border active:scale-95 transition-all shadow-sm max-w-full"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--border)',
                    color: 'var(--accent-text)',
                  }}
                  title="Switch between the 5 living sacred logo editions"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate">Switch Logo ({logoEdition + 1}/5) • {NOOR_LOGO_EDITIONS[logoEdition]?.shortName}</span>
                </button>
              </div>

              {/* 5-Logo Visual Selector Grid */}
              <div
                id="about-logo-edition-grid"
                data-about-active-edition={logoEdition}
                className="pt-2 pb-1 w-full max-w-sm mx-auto space-y-2"
              >
                {!supportsLauncherAlias && (
                  <p
                    dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
                    className="text-[11px] font-bold text-[var(--accent-text)]"
                  >
                    {webCopy.appAndSplashLogoTitle}
                  </p>
                )}
                <NoorLogoVisualPicker
                  onSelect={(ed) => {
                    notifyLogoEditionChanged(ed);
                  }}
                />
                {!supportsLauncherAlias && (
                  <p
                    dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
                    className="text-[10.5px] text-[var(--text-secondary)] leading-relaxed"
                  >
                    {webCopy.launcherIconAndroidOnlyNote}
                  </p>
                )}
              </div>
              <div className="pt-2 space-y-1 max-w-xs mx-auto">
                <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Crafted with love for the Ummah — Siraj Team
                </p>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Personal data stays on your device; prayer times & location sync live with full offline fallback.
                </p>
              </div>
            </Card>

            <Button
              variant="outline"
              className="w-full rounded-xl gap-2"
              onClick={() => setShowChangelog(true)}
            >
              View Release Changelog
            </Button>

            {/* Software Updates (Android OTA vs Web App Build) */}
            {!supportsOtaApk ? (
              <Card
                dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
                data-testid="web-software-updates-card"
                className="p-4 space-y-3 rounded-2xl border border-border w-full max-w-full box-border overflow-hidden"
                style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflow: 'hidden' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {webCopy.webAppBuildLabel}
                    </Label>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--success)]">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{webCopy.webBuildStatusReady}</span>
                  </span>
                </div>

                <div className="space-y-1.5 p-3 rounded-xl bg-muted/40 text-xs">
                  <div className="flex items-baseline gap-1.5 truncate">
                    <span className="font-semibold text-foreground/80 shrink-0">
                      {webCopy.webBuildVersionLabel}:
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground truncate" dir="ltr">
                      <bdi dir="ltr">v{CURRENT_APP_VERSION}</bdi>
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5 truncate">
                    <span className="font-semibold text-foreground/80 shrink-0">
                      {webCopy.webBuildCommitLabel}:
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground truncate" dir="ltr">
                      <bdi dir="ltr">{formatCommit(BUILD_COMMIT)}</bdi>
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5 truncate">
                    <span className="font-semibold text-foreground/80 shrink-0">
                      {webCopy.webBuildTimeLabel}:
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground truncate" dir="ltr">
                      <bdi dir="ltr">{formatDateTime(BUILD_TIME)}</bdi>
                    </span>
                  </div>
                </div>

                <a
                  href={ANDROID_APK_RELEASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-10 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  style={{
                    background: 'var(--accent)',
                    color: 'var(--on-accent)',
                  }}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{webCopy.getAndroidApk}</span>
                </a>
              </Card>
            ) : (
            <Card
              className="p-4 space-y-3 rounded-2xl border border-border w-full max-w-full box-border overflow-hidden"
              style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflow: 'hidden' }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <RefreshCw className={`w-4 h-4 text-[var(--accent)] ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Software Updates
                  </Label>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground"
                  onClick={handleManualCheckUpdate}
                  disabled={isCheckingUpdate}
                >
                  {isCheckingUpdate ? 'Checking...' : 'Check now'}
                </Button>
              </div>

              {/* Always-visible build metadata lines for instant self-verifying diagnosis */}
              <div className="space-y-1.5 p-3 rounded-xl bg-muted/40 text-xs">
                {/* Line 1: Installed */}
                <div className="flex items-baseline gap-1.5 truncate">
                  <span className="font-semibold text-foreground/80 shrink-0">Installed:</span>
                  <span className="font-mono text-[11px] text-muted-foreground truncate">
                    {formatCommit(updateResult?.installedCommit || BUILD_COMMIT)} · {formatDateTime(updateResult?.installedBuildTime || BUILD_TIME)}
                  </span>
                </div>

                {/* Line 2: Latest */}
                <div className="flex items-baseline gap-1.5 truncate">
                  <span className="font-semibold text-foreground/80 shrink-0">Latest:</span>
                  <span className="font-mono text-[11px] text-muted-foreground truncate">
                    {formatCommit(updateResult?.remoteCommit || updateResult?.release?.commitSha || 'unknown')} · {formatDateTime(updateResult?.latestApkUploadedAt || updateResult?.release?.latestAssetUploadedAt || updateResult?.release?.publishedAt || 'unknown')}
                  </span>
                </div>

                {/* Line 3: Status */}
                <div className="flex items-center gap-1.5 pt-0.5 min-w-0">
                  <span className="font-semibold text-foreground/80 shrink-0">Status:</span>
                  {isCheckingUpdate ? (
                    <span className="text-amber-500 font-semibold text-[11px] flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                      Checking for updates...
                    </span>
                  ) : updateResult?.status === 'Update available' || updateResult?.hasUpdate ? (
                    <span className="flex items-center gap-1 text-amber-500 font-semibold text-[11px]">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                      Update available
                    </span>
                  ) : updateResult?.status === 'Channel stale - installed is newer (republish pending)' ? (
                    <span data-testid="update-status-stale" className="flex items-center gap-1 text-amber-500 font-semibold text-[11px]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Channel stale - installed is newer (republish pending)
                    </span>
                  ) : updateResult?.status === 'Check failed' || updateResult?.error ? (
                    <span className="flex items-center gap-1 text-rose-500 font-semibold text-[11px] truncate">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Check failed: {updateResult?.statusReason || updateResult?.error || 'Network error - check internet'}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[var(--success)] font-semibold text-[11px]">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      Up to date
                    </span>
                  )}
                </div>
              </div>

              {/* Download update button or live bespoke themed progress when update is available */}
              {updateResult?.hasUpdate && updateResult.release && (
                otaStatus.state === 'idle' ? (
                  <div
                    className="flex flex-col p-3 rounded-xl border gap-2.5"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full animate-pulse shrink-0"
                            style={{ background: 'var(--accent)' }}
                          />
                          <p
                            className="text-xs font-bold truncate"
                            style={{ color: 'var(--accent-text)' }}
                          >
                            Update available
                          </p>
                        </div>
                        <p
                          className="text-[11px] text-muted-foreground truncate"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatReleaseTag(
                            updateResult.release.tagName,
                            updateResult.release.commitSha
                          )}
                        </p>
                      </div>

                      <Button
                        size="sm"
                        className="rounded-xl font-semibold text-xs h-8 px-3 shrink-0 w-full sm:w-auto"
                        style={{
                          background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)',
                          color: 'var(--on-accent)',
                        }}
                        onClick={() => downloadAndInstallUpdate(
                          updateResult.release?.apkUrl,
                          updateResult.expectedBytes || updateResult.release?.expectedBytes,
                          {
                            downloadMirrors: updateResult.downloadMirrors || updateResult.release?.downloadMirrors,
                            commitSha: updateResult.release?.commitSha || updateResult.remoteCommit,
                            sha256: updateResult.sha256 || updateResult.release?.sha256,
                          }
                        )}
                      >
                        <Download className="w-3.5 h-3.5 mr-1" />
                        Download update
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="p-3 rounded-xl border w-full max-w-full box-border overflow-hidden"
                    style={{
                      background: 'var(--surface-2)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <ThemedUpdateProgress
                      themeId={currentTheme}
                      state={otaStatus.state}
                      progress={
                        otaStatus.state === 'verifying' || otaStatus.state === 'installing'
                          ? 100
                          : otaStatus.totalBytes > 0
                          ? otaStatus.percent
                          : 0
                      }
                      downloadedBytes={otaStatus.downloadedBytes}
                      totalBytes={otaStatus.totalBytes}
                      speedLabel={formatSpeedLabel(
                        typeof otaStatus.speedBps === 'number' && otaStatus.speedBps > 0
                          ? otaStatus.speedBps
                          : otaStatus.speedMBps > 0
                          ? otaStatus.speedMBps * 1024 * 1024
                          : 0
                      )}
                      streamCount={otaStatus.activeStreams}
                      etaSeconds={otaStatus.etaSeconds}
                      errorMessage={otaStatus.error}
                      onCancel={cancelOtaDownload}
                      onInstall={installReadyApk}
                      onRetry={() => downloadAndInstallUpdate(
                        updateResult.release?.apkUrl,
                        updateResult.expectedBytes || updateResult.release?.expectedBytes,
                        {
                          downloadMirrors: updateResult.downloadMirrors || updateResult.release?.downloadMirrors,
                          commitSha: updateResult.release?.commitSha || updateResult.remoteCommit,
                          sha256: updateResult.sha256 || updateResult.release?.sha256,
                        }
                      )}
                      onBrowserFallback={() => {
                        cancelOtaDownload();
                        openExternalBrowserFallback(
                          updateResult.release?.apkUrl,
                          updateResult.downloadMirrors || updateResult.release?.downloadMirrors
                        );
                      }}
                    />
                  </div>
                )
              )}
            </Card>
            )}

            {/* Web & Android Capabilities Matrix (Web Only) */}
            {!isNativeAndroid && <WebCapabilityMatrixCard language={language} />}

            {/* Safe Web Storage Quota UI (Web Only) */}
            {!isNativeAndroid && <StorageQuotaCard language={language} />}

            {/* OWNER SECURITY VAULT & DEEP X-RAY DIAGNOSTICS (Stealth 5-Tap Mode: Both Appear & Lock Together) */}
            {isOwnerUnlocked && (
              <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                {/* Diagnostics Black Box & Flight Recorder */}
                <Card
                  className="p-4 space-y-3.5 rounded-2xl border border-border bg-card w-full max-w-full box-border overflow-hidden"
                  style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflow: 'hidden' }}
                >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div>
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                      Deep X-Ray Diagnostics
                    </Label>
                    <span className="text-[10px] text-muted-foreground/80">
                      6-layer diagnostic & flight recorder
                    </span>
                  </div>
                </div>
                <div
                  data-testid="xray-platform-pill"
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--border)]"
                >
                  {isNativeAndroid ? webCopy.xrayPlatformAndroid : webCopy.xrayPlatformWeb}
                </div>
              </div>

              {/* Web Runtime Telemetry Header (Web Only — Zero backdrop-filter / drop-shadow) */}
              {!isNativeAndroid && (
                <div
                  data-testid="xray-web-telemetry"
                  className="grid grid-cols-2 gap-1.5 p-2.5 rounded-xl border border-border/60 bg-muted/30 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <span className="text-muted-foreground truncate">{webCopy.xraySwLabel}:</span>
                    <span className="font-mono font-semibold text-[var(--accent-text)] shrink-0">
                      {webXrayTelemetry?.swStatus === 'active'
                        ? webCopy.xraySwActive
                        : webXrayTelemetry?.swStatus === 'waiting'
                          ? webCopy.xraySwWaiting
                          : webXrayTelemetry?.swStatus === 'registering'
                            ? webCopy.xraySwRegistering
                            : webCopy.xraySwUnsupported}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <span className="text-muted-foreground truncate">{webCopy.xrayManifestLabel}:</span>
                    <span className="font-mono font-semibold text-[var(--success)] shrink-0">
                      {webXrayTelemetry?.manifestValid ? webCopy.xrayManifestValid : webCopy.xrayManifestMissing}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-between gap-1 min-w-0">
                    <span className="text-muted-foreground shrink-0">{webCopy.xrayStorageLabel}:</span>
                    <span className="font-mono font-semibold text-foreground/90 truncate" dir="ltr">
                      {webXrayTelemetry?.storageSupported
                        ? `${webXrayTelemetry.storageUsedMb} MB / ${webXrayTelemetry.storageAvailableMb} MB (${webXrayTelemetry.storagePersisted ? webCopy.storagePersistent : webCopy.storageBrowserManaged})`
                        : webCopy.storageUnsupported}
                    </span>
                  </div>
                </div>
              )}

              {/* Installed Build & Environment Identity (No-collision pills with gap-2) */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono w-full max-w-full box-border">
                {/* Pill 1: Commit */}
                <div className="px-2.5 py-1 rounded-lg bg-muted/40 border border-border/60 flex items-center gap-1.5">
                  <span className="text-muted-foreground text-[10px]">Commit:</span>
                  <span className="font-bold text-[var(--accent-text)]">
                    {BUILD_COMMIT !== 'unknown' ? BUILD_COMMIT.slice(0, 7) : 'dev'}
                  </span>
                </div>

                {/* Pill 2: Built */}
                <div className="px-2.5 py-1 rounded-lg bg-muted/40 border border-border/60 flex items-center gap-1.5">
                  <span className="text-muted-foreground text-[10px]">Built:</span>
                  <span className="font-semibold text-foreground/80 text-[10px]">
                    {new Date(BUILD_TIME).toLocaleDateString()} {new Date(BUILD_TIME).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {/* Pill 3: Platform & Viewport */}
                <div className="px-2.5 py-1 rounded-lg bg-muted/40 border border-border/60 flex items-center gap-1.5">
                  <span className="text-muted-foreground text-[10px]">Device:</span>
                  <span className="font-semibold text-foreground/80 text-[10px]">
                    {isNativeAndroid ? 'Android' : 'Web'} • {typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : '360×800'}
                  </span>
                </div>
              </div>

              {/* Live Health Summary Counters */}
              {(() => {
                const errorCount = diagnosticEvents.filter(
                  (e) => e.category === 'REACT_CRASH' || e.category === 'RUNTIME_ERROR' || e.category === 'CONSOLE_ERROR'
                ).length;
                const warningCount = diagnosticEvents.filter(
                  (e) => e.category === 'CONSOLE_WARN' || e.category === 'PROMISE_REJECTION'
                ).length;

                return (
                  <div className="grid grid-cols-3 gap-2 w-full max-w-full box-border">
                    {/* Crashes & Errors */}
                    <div className="p-2.5 rounded-xl bg-muted/30 border border-border/50 text-center flex flex-col justify-center items-center">
                      <div className={`text-base font-bold font-mono ${errorCount > 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'}`}>
                        {errorCount}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                        {errorCount === 1 ? 'Error' : 'Errors'}
                      </div>
                    </div>

                    {/* Warnings */}
                    <div className="p-2.5 rounded-xl bg-muted/30 border border-border/50 text-center flex flex-col justify-center items-center">
                      <div className={`text-base font-bold font-mono ${warningCount > 0 ? 'text-[var(--warning)]' : 'text-[var(--success)]'}`}>
                        {warningCount}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                        {warningCount === 1 ? 'Warning' : 'Warnings'}
                      </div>
                    </div>

                    {/* Health Checks */}
                    <div className="p-2.5 rounded-xl bg-muted/30 border border-border/50 text-center flex flex-col justify-center items-center">
                      <div
                        data-testid="xray-score-summary"
                        className={`text-base font-bold font-mono ${
                          healthScanReport
                            ? healthScanReport.failCount > 0
                              ? 'text-[var(--danger)]'
                              : healthScanReport.warnCount > 0
                              ? 'text-[var(--warning)]'
                              : 'text-[var(--success)]'
                            : 'text-amber-500'
                        }`}
                      >
                        {healthScanReport
                          ? isNativeAndroid
                            ? `${healthScanReport.passedCount}/${healthScanReport.totalChecks}`
                            : `${healthScanReport.passedCount}/${healthScanReport.activeCount}`
                          : `${TOTAL_HEALTH_CHECKS} Ready`}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                        {healthScanReport && !isNativeAndroid ? webCopy.xrayWebPassLabel : 'Health Scan'}
                      </div>
                    </div>
                  </div>
                );
              })()}
              {healthScanReport && !isNativeAndroid && healthScanReport.naCount > 0 && (
                <p
                  data-testid="xray-na-subtitle"
                  className="text-[11px] text-muted-foreground text-center pt-0.5"
                >
                  {healthScanReport.naCount} {webCopy.xrayAndroidOnlyNaNote}
                </p>
              )}

              {/* Interactive Action Buttons */}
              <div className="space-y-2 pt-1">
                {/* Button 1: Run Deep Health Scan (Primary Accent Gradient) */}
                <Button
                  size="sm"
                  className="w-full h-9 rounded-xl font-semibold text-xs shadow-sm flex items-center justify-center gap-2"
                  style={{
                    background: "linear-gradient(135deg, var(--accent) 0%, var(--accent-2, var(--accent)) 100%)",
                    color: "var(--on-accent, #000000)",
                  }}
                  onClick={handleRunHealthScan}
                  disabled={isScanningHealth}
                >
                  {isScanningHealth ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Scanning {TOTAL_HEALTH_CHECKS} Subsystems...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Run Deep Health Scan</span>
                    </>
                  )}
                </Button>

                {/* Button 2: Copy Full AI Diagnostic Report + Share/Export .txt */}
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="xray-copy-report-btn"
                    className="w-full h-8 rounded-xl border-border/80 bg-muted/20 hover:bg-muted/40 text-xs font-medium flex items-center justify-center gap-1.5"
                    onClick={handleCopyAiReport}
                  >
                    {copiedDiagnostics ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                        <span className="text-[var(--success)] font-semibold truncate">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">Copy Full AI Report</span>
                      </>
                    )}
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="xray-export-report-btn"
                    className="w-full h-8 rounded-xl border-border/80 bg-muted/20 hover:bg-muted/40 text-xs font-medium flex items-center justify-center gap-1.5"
                    onClick={handleShareOrExportAiReport}
                  >
                    <Download className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{webCopy.xrayShareExportBtn}</span>
                  </Button>
                </div>

                {/* Button 3: Copy All Errors (Dedicated Error Report) */}
                {diagnosticEvents.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full h-8 rounded-xl border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-xs font-medium flex items-center justify-center gap-1.5 text-red-400"
                    onClick={handleCopyAllErrors}
                  >
                    {copiedAllErrors ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                        <span className="text-[var(--success)] font-semibold">All Errors Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy All Errors ({diagnosticEvents.length})</span>
                      </>
                    )}
                  </Button>
                )}

                {/* 2×2 Diagnostics Action Grid (No horizontal overflow) */}
                <div
                  className="grid grid-cols-2 gap-2 w-full max-w-full box-border mt-2"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '8px',
                    width: '100%',
                    maxWidth: '100%',
                    boxSizing: 'border-box',
                    marginTop: '8px',
                  }}
                >
                  {/* Button 1: Test Capture */}
                  <button
                    type="button"
                    className="w-full min-w-0 box-border inline-flex items-center justify-center gap-1.5 rounded-[10px] text-[0.76rem] font-semibold whitespace-nowrap overflow-hidden text-ellipsis transition-colors hover:opacity-90 active:scale-[0.98]"
                    style={{
                      width: '100%',
                      minWidth: 0,
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    onClick={() => {
                      if (isOwnerUnlocked || isOwnerSessionUnlocked()) {
                        handleTestErrorCapture();
                      } else {
                        executeWithSecurity(
                          handleTestErrorCapture,
                          'Test Diagnostic Capture',
                          'Triggering diagnostic test errors requires owner authorization.'
                        );
                      }
                    }}
                  >
                    <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">Test Capture</span>
                  </button>

                  {/* Button 2: Logs */}
                  <button
                    type="button"
                    className="w-full min-w-0 box-border inline-flex items-center justify-center gap-1.5 rounded-[10px] text-[0.76rem] font-semibold whitespace-nowrap overflow-hidden text-ellipsis transition-colors hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{
                      width: '100%',
                      minWidth: 0,
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    onClick={() => setIsEventsExpanded(!isEventsExpanded)}
                    disabled={diagnosticEvents.length === 0}
                  >
                    <Terminal className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{isEventsExpanded ? 'Hide Logs' : `Logs (${diagnosticEvents.length})`}</span>
                  </button>

                  {/* Button 3: Trail */}
                  <button
                    type="button"
                    className="w-full min-w-0 box-border inline-flex items-center justify-center gap-1.5 rounded-[10px] text-[0.76rem] font-semibold whitespace-nowrap overflow-hidden text-ellipsis transition-colors hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{
                      width: '100%',
                      minWidth: 0,
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    onClick={() => setIsBreadcrumbsExpanded(!isBreadcrumbsExpanded)}
                    disabled={flightBreadcrumbs.length === 0}
                  >
                    <Activity className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span className="truncate">{isBreadcrumbsExpanded ? 'Hide Trail' : `Trail (${flightBreadcrumbs.length})`}</span>
                  </button>

                  {/* Button 4: Clear */}
                  <button
                    type="button"
                    className="w-full min-w-0 box-border inline-flex items-center justify-center gap-1.5 rounded-[10px] text-[0.76rem] font-semibold whitespace-nowrap overflow-hidden text-ellipsis transition-colors hover:opacity-90 active:scale-[0.98]"
                    style={{
                      width: '100%',
                      minWidth: 0,
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    onClick={() => {
                      if (isOwnerUnlocked || isOwnerSessionUnlocked()) {
                        handleClearDiagnostics();
                      } else {
                        executeWithSecurity(
                          handleClearDiagnostics,
                          'Clear Diagnostic Logs',
                          'Wiping diagnostic flight recorder data requires owner authorization.'
                        );
                      }
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span className="truncate">Clear</span>
                  </button>
                </div>

                {/* Read-Only In-App OTA Update Event Log Toggle */}
                <button
                  type="button"
                  className="w-full min-w-0 box-border inline-flex items-center justify-between p-2 rounded-xl bg-muted/20 hover:bg-muted/40 border border-border/50 text-left transition-colors mt-2"
                  onClick={() => {
                    setOtaLogEntries(getOtaLogTail());
                    setIsOtaLogExpanded(!isOtaLogExpanded);
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span className="text-xs font-semibold text-foreground">
                      OTA Update Event Log ({otaLogEntries.length})
                    </span>
                  </div>
                  {isOtaLogExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                </button>
              </div>

              {/* Zero Crashes / Errors Empty State Banner */}
              {diagnosticEvents.length === 0 && (
                <div className="flex items-center gap-2 py-2.5 px-3 rounded-xl bg-[var(--success)]/10 text-[var(--success)] text-xs font-medium border border-[var(--success)]/20">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>0 crashes or errors recorded in buffer</span>
                </div>
              )}

              {/* 8-Point Health Scan Expandable Checklist */}
              {healthScanReport && (
                <div className="pt-2 border-t border-border/50 space-y-2">
                  <button
                    type="button"
                    className="w-full flex items-center justify-between p-2 rounded-xl bg-muted/30 hover:bg-muted/50 border border-border/60 text-left transition-colors"
                    onClick={() => setIsChecklistExpanded(!isChecklistExpanded)}
                  >
                    <div className="flex items-center gap-2">
                      <Shield className={`w-3.5 h-3.5 ${
                        healthScanReport.overallStatus === 'PASS'
                          ? 'text-[var(--success)]'
                          : healthScanReport.overallStatus === 'WARN'
                          ? 'text-[var(--warning)]'
                          : 'text-[var(--danger)]'
                      }`} />
                      <span className="text-xs font-semibold text-foreground">
                        {isNativeAndroid
                          ? `${healthScanReport.totalChecks} Subsystem Checks (${healthScanReport.passedCount}/${healthScanReport.totalChecks} Passed)`
                          : `${healthScanReport.activeCount} Web Checks (${healthScanReport.passedCount}/${healthScanReport.activeCount} Passed • ${healthScanReport.naCount} N/A)`}
                      </span>
                    </div>
                    {isChecklistExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                    )}
                  </button>

                  {isChecklistExpanded && (
                    <div className="space-y-1.5 pl-0.5 pr-0.5">
                      {healthScanReport.checks.map((chk, i) => {
                        const isExpanded = expandedCheckId === chk.id;
                        return (
                          <div
                            key={chk.id}
                            className="p-2.5 rounded-xl bg-muted/40 border border-border/60 space-y-1.5 text-left"
                          >
                            <div
                              className="flex items-center justify-between cursor-pointer"
                              onClick={() => setExpandedCheckId(isExpanded ? null : chk.id)}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[11px] font-mono text-muted-foreground shrink-0">{i + 1}.</span>
                                <span className="text-xs font-medium text-foreground truncate">{chk.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  data-testid={`xray-check-badge-${chk.id}`}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                    chk.status === 'PASS'
                                      ? 'bg-[var(--success)]/15 text-[var(--success)] border border-[var(--success)]/30'
                                      : chk.status === 'WARN'
                                      ? 'bg-[var(--warning)]/15 text-[var(--warning)] border border-[var(--warning)]/30'
                                      : chk.status === 'NA'
                                      ? 'bg-muted/60 text-muted-foreground border border-border/60'
                                      : 'bg-[var(--danger)]/15 text-[var(--danger)] border border-[var(--danger)]/30'
                                  }`}
                                >
                                  {chk.status === 'PASS'
                                    ? '✓ PASS'
                                    : chk.status === 'WARN'
                                    ? '⚠ WARN'
                                    : chk.status === 'NA'
                                    ? webCopy.xrayBadgeNaAndroid
                                    : '✕ FAIL'}
                                </span>
                                {isExpanded ? (
                                  <ChevronDown className="w-3 h-3 text-muted-foreground" />
                                ) : (
                                  <ChevronRight className="w-3 h-3 text-muted-foreground" />
                                )}
                              </div>
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-snug">
                              {chk.summary}
                            </p>
                            {isExpanded && chk.details && (
                              <pre
                                className="text-[10px] font-mono p-2 rounded-lg bg-background/80 border border-border/40 text-muted-foreground overflow-x-auto whitespace-pre-wrap max-h-36 max-w-full"
                                style={{ overflowWrap: 'anywhere', wordBreak: 'break-word', maxWidth: '100%' }}
                              >
                                {chk.details}
                              </pre>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Captured Diagnostic Events Inspector */}
              {isEventsExpanded && diagnosticEvents.length > 0 && (
                <div className="pt-2 border-t border-border/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Recorded Events ({diagnosticEvents.length})
                    </Label>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground font-medium"
                      onClick={handleCopyAllErrors}
                    >
                      {copiedAllErrors ? <Check className="w-2.5 h-2.5 mr-1 text-[var(--success)]" /> : <Copy className="w-2.5 h-2.5 mr-1" />}
                      {copiedAllErrors ? 'Copied All' : 'Copy All'}
                    </Button>
                  </div>
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {diagnosticEvents.map((entry) => {
                      const isExpanded = expandedEventId === entry.id;
                      const isCopied = copiedEventId === entry.id;
                      const badgeColor =
                        entry.category === 'REACT_CRASH'
                          ? 'bg-red-500/15 text-red-400 border-red-500/30'
                          : entry.category === 'RUNTIME_ERROR'
                          ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                          : entry.category === 'PROMISE_REJECTION'
                          ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                          : entry.category === 'CONSOLE_ERROR'
                          ? 'bg-red-500/15 text-red-400 border-red-500/30'
                          : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

                      const cleanStack = cleanStackTrace(entry.stack);
                      const errTitle = entry.errorName || 'Error';
                      const cleanMsg = entry.cleanMessage || entry.message;

                      return (
                        <div
                          key={entry.id}
                          className="p-3 rounded-xl bg-card border border-border text-left space-y-2 w-full max-w-full box-border overflow-hidden shadow-xs"
                          style={{ overflowWrap: 'anywhere', wordBreak: 'break-word', maxWidth: '100%' }}
                        >
                          {/* Header Row: Category Badge + Count Pill + Time + Route */}
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`px-1.5 py-0.5 rounded font-mono font-bold text-[9px] border ${badgeColor}`}>
                                {entry.category.replace('_', ' ')}
                              </span>
                              {entry.count && entry.count > 1 ? (
                                <span className="px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-300 font-mono font-bold text-[9px] border border-red-500/30">
                                  ×{entry.count}
                                </span>
                              ) : null}
                              <span className="font-mono">
                                {new Date(entry.time).toLocaleTimeString()}
                              </span>
                            </div>
                            <span className="font-semibold text-foreground/80 font-mono truncate max-w-[130px] px-1.5 py-0.5 rounded bg-muted/40 border border-border/40 text-[9px]">
                              {entry.route}
                            </span>
                          </div>

                          {/* Highlighted Root Cause Box */}
                          <div
                            className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 cursor-pointer hover:bg-red-500/15 transition-colors"
                            onClick={() => setExpandedEventId(isExpanded ? null : entry.id)}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-foreground break-words leading-snug">
                                <span className="text-red-400 font-bold">{errTitle}:</span> {cleanMsg}
                              </p>
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                              )}
                            </div>
                          </div>

                          {/* Quick Facts Grid */}
                          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono pt-0.5">
                            <div className="p-1.5 rounded-md bg-muted/40 border border-border/40 truncate">
                              <span className="text-muted-foreground block text-[9px] uppercase font-sans font-semibold">Source Module</span>
                              <span className="text-foreground truncate block font-medium" title={entry.sourceModule}>
                                {entry.sourceModule || entry.filename || 'App Module'}{entry.sourceLocation || ''}
                              </span>
                            </div>
                            <div className="p-1.5 rounded-md bg-muted/40 border border-border/40 truncate">
                              <span className="text-muted-foreground block text-[9px] uppercase font-sans font-semibold">Last Action</span>
                              <span className="text-foreground truncate block font-medium" title={entry.recentBreadcrumbs?.[0]}>
                                {entry.recentBreadcrumbs?.[0] || 'App Navigation'}
                              </span>
                            </div>
                          </div>

                          {/* Collapsible Clean Stack Trace */}
                          {isExpanded && (
                            <div className="space-y-1.5 pt-1">
                              {entry.componentStack && (
                                <div>
                                  <span className="text-[9px] font-mono text-muted-foreground">React Component Stack:</span>
                                  <pre
                                    className="text-[10px] text-muted-foreground font-mono whitespace-pre-wrap overflow-x-auto max-h-24 bg-background/80 p-1.5 rounded border border-border/40 max-w-full"
                                    style={{ overflowWrap: 'anywhere', wordBreak: 'break-word', maxWidth: '100%' }}
                                  >
                                    {entry.componentStack}
                                  </pre>
                                </div>
                              )}
                              {cleanStack && (
                                <div>
                                  <span className="text-[9px] font-mono text-muted-foreground">Clean Stack Trace:</span>
                                  <pre
                                    className="text-[10px] text-muted-foreground font-mono whitespace-pre-wrap overflow-x-auto max-h-32 bg-background/80 p-1.5 rounded border border-border/40 max-w-full"
                                    style={{ overflowWrap: 'anywhere', wordBreak: 'break-word', maxWidth: '100%' }}
                                  >
                                    {cleanStack}
                                  </pre>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Bottom Action Footer */}
                          <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[10px]">
                            <span className="text-muted-foreground/80 font-mono text-[9px]">
                              {entry.commit ? `Commit: ${entry.commit.slice(0, 7)}` : ''}
                            </span>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground font-medium"
                              onClick={() => handleCopySingleEvent(entry)}
                            >
                              {isCopied ? <Check className="w-2.5 h-2.5 mr-1 text-[var(--success)]" /> : <Copy className="w-2.5 h-2.5 mr-1" />}
                              {isCopied ? 'Copied Details' : 'Copy Full Error Details'}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Flight Recorder Breadcrumbs Inspector */}
              {isBreadcrumbsExpanded && flightBreadcrumbs.length > 0 && (
                <div className="pt-2 border-t border-border/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Flight Recorder Trail ({flightBreadcrumbs.length})
                    </Label>
                    <span className="text-[10px] text-muted-foreground">Last 35 actions</span>
                  </div>
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {flightBreadcrumbs.map((crumb) => (
                      <div
                        key={crumb.id}
                        className="px-2 py-1.5 rounded-lg bg-muted/30 border border-border/40 flex items-start gap-2 text-[10px] w-full max-w-full box-border overflow-hidden"
                        style={{ overflowWrap: 'anywhere', wordBreak: 'break-word', maxWidth: '100%' }}
                      >
                        <span className="font-mono text-muted-foreground shrink-0 text-[9px] pt-0.5">
                          {new Date(crumb.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                        <span className="px-1.5 py-0.5 rounded font-mono font-bold text-[9px] bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--border)] shrink-0">
                          {crumb.type}
                        </span>
                        <span
                          className="text-muted-foreground break-words flex-1 min-w-0"
                          style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                        >
                          {crumb.message}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* In-App OTA Update Event Log Inspector (Read-Only) */}
              {isOtaLogExpanded && (
                <div className="pt-2 border-t border-border/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      OTA Update Events ({otaLogEntries.length})
                    </Label>
                    <span className="text-[10px] text-muted-foreground">Ring buffer (last 50)</span>
                  </div>

                  {/* OTA Subsystem Target Summary */}
                  <div className="p-2.5 rounded-xl bg-muted/40 border border-border/60 text-xs font-mono space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground text-[10px] shrink-0">Installed:</span>
                      <span className="font-bold text-[var(--accent-text)] truncate text-[11px]">
                        {formatCommit(updateResult?.installedCommit || BUILD_COMMIT)} · {formatDateTime(updateResult?.installedBuildTime || BUILD_TIME)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground text-[10px] shrink-0">Latest:</span>
                      <span className="font-bold text-foreground/90 truncate text-[11px]">
                        {formatCommit(updateResult?.remoteCommit || updateResult?.release?.commitSha || 'unknown')} · {formatDateTime(updateResult?.latestApkUploadedAt || updateResult?.release?.latestAssetUploadedAt || updateResult?.release?.publishedAt || 'unknown')}
                      </span>
                    </div>
                  </div>
                  {otaLogEntries.length === 0 ? (
                    <div className="p-3 rounded-xl bg-muted/20 border border-border/40 text-center text-xs text-muted-foreground">
                      No OTA update events recorded in buffer.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {otaLogEntries.map((log, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded-lg bg-muted/30 border border-border/40 flex flex-col gap-1 text-[10px] w-full max-w-full box-border"
                          style={{ overflowWrap: 'anywhere', wordBreak: 'break-word', maxWidth: '100%' }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-muted-foreground shrink-0 text-[9px]">
                                {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                              </span>
                              <span className="px-1.5 py-0.5 rounded font-mono font-bold text-[9px] bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--border)] shrink-0 uppercase">
                                {log.phase}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono font-bold text-[9px] shrink-0 ${
                                  log.state === 'error'
                                    ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                                    : log.state === 'cancelled'
                                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                    : log.state === 'installing' || log.state === 'verifying'
                                    ? 'bg-[var(--success)]/15 text-[var(--success)] border border-[var(--success)]/30'
                                    : 'bg-muted/50 text-foreground border border-border/50'
                                }`}
                              >
                                {log.state}
                              </span>
                            </div>
                            {log.engine && log.engine !== 'none' && (
                              <span className="text-[9px] font-mono text-muted-foreground shrink-0">
                                [{log.engine}]
                              </span>
                            )}
                          </div>
                          {(log.message || log.errorCode || log.bytes) && (
                            <p className="text-muted-foreground text-[10px] pl-0.5">
                              {log.errorCode && (
                                <span className="text-red-400 font-mono font-bold mr-1">[{log.errorCode}]</span>
                              )}
                              {log.bytes ? (
                                <span className="font-mono mr-1">({(log.bytes / (1024 * 1024)).toFixed(1)} MB)</span>
                              ) : null}
                              {log.message || ''}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Keep Re-run permission onboarding Button Intact */}
              <div className="pt-2 border-t border-border/50">
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full h-8 text-xs rounded-xl border-[var(--border)] hover:bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium flex items-center justify-center gap-1.5"
                  onClick={async () => {
                    const rerunAction = async () => {
                      if (!supportsExactAlarms) {
                        toast({
                          title: 'Native Only',
                          description: 'Permission onboarding flow is only available on Android native app.',
                        });
                        return;
                      }
                      try {
                        toast({
                          title: 'Resetting Onboarding',
                          description: 'Clearing flags and restarting permission sequence...',
                        });
                        await rerunPermissionOnboarding();
                      } catch (err) {
                        // Handled manual permission onboarding rerun error
                        console.warn('Failed to rerun permission onboarding:', err);
                      }
                    };

                    if (isOwnerUnlocked || isOwnerSessionUnlocked()) {
                      await rerunAction();
                    } else {
                      executeWithSecurity(
                        rerunAction,
                        'Reset Permission Sequence',
                        'Resetting system permission state requires owner authorization.'
                      );
                    }
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Re-run permission onboarding
                </Button>
              </div>
            </Card>

            {/* Live 8-Theme OTA Update Progress Simulator (Owner Vault Only) */}
            <OtaThemeSimulatorCard initialThemeId={currentTheme} />

            {/* Isolated Jumu'ah Sunnah Card Preview Simulator (Owner Vault Only) */}
            <JumuahPreviewSimulatorCard />

            {/* Cryptographic Owner Authorization Vault Card */}
            <OwnerSecurityVaultCard
              onRequireUnlock={(title, desc) =>
                executeWithSecurity(
                  () => {},
                  title || 'Unlock Owner Vault',
                  desc || 'Enter your private Owner Master Key to unlock administrative settings.'
                )
              }
              onLockVault={() => {
                lockOwnerSession();
                setIsOwnerUnlocked(false);
              }}
            />
              </div>
            )}

            {showChangelog &&
              createPortal(
                <div
                  className="fixed inset-0 flex items-center justify-center p-3 sm:p-4 bg-black/85 animate-in fade-in duration-150"
                  style={{ position: 'fixed', inset: 0, zIndex: 9996 }}
                  onClick={() => setShowChangelog(false)}
                  onTouchMove={(e) => {
                    if (e.target === e.currentTarget) e.preventDefault();
                  }}
                >
                  <div
                    className="w-full max-w-2xl max-h-[85vh] flex flex-col sheet-scroll-contain"
                    style={{ overscrollBehavior: 'contain' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Changelog onClose={() => setShowChangelog(false)} />
                  </div>
                </div>,
                document.body
              )}
          </div>
        )}

        {/* CONTACT SECTION — Clean, single-purpose email contact */}
        {sectionId === 'contact' && (
          <div className="space-y-4">
            <Card
              className="p-5 space-y-4 rounded-2xl border"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--border)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Mail className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className="text-xs uppercase tracking-wider font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Support & Feedback Email
                  </p>
                  <p
                    className="font-semibold select-all mt-0.5"
                    style={{
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      wordBreak: 'break-all',
                      whiteSpace: 'normal',
                    }}
                  >
                    {SUPPORT_EMAIL}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <Button
                  className="w-full h-11 shadow-sm font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-2, var(--accent)) 100%)',
                    color: 'var(--on-accent, #000000)',
                  }}
                  onClick={() => {
                    window.location.href = MAILTO_FEEDBACK_URL;
                  }}
                >
                  <Mail className="w-4 h-4" />
                  <span>Send Email</span>
                </Button>

                <Button
                  variant="outline"
                  className="w-full h-11 font-semibold text-xs rounded-xl flex items-center justify-center gap-2 border transition-all active:scale-[0.98]"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                  }}
                  onClick={handleCopyEmail}
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy Email</span>
                </Button>
              </div>
            </Card>

            <p
              className="text-xs text-center px-2 leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              For bugs, suggestions, or feature requests — we read every message.
            </p>
          </div>
        )}
      </div>

      {/* Owner Security Modal for Protected Actions */}
      <OwnerSecurityModal
        isOpen={securityModalOpen}
        onClose={() => {
          setSecurityModalOpen(false);
          pendingSecurityActionRef.current = null;
        }}
        onSuccess={() => {
          setIsOwnerUnlocked(true);
          const action = pendingSecurityActionRef.current;
          pendingSecurityActionRef.current = null;
          if (action) {
            action();
          }
        }}
        actionTitle={securityActionTitle}
        actionDescription={securityActionDesc}
      />

      {/* Appearance Switch Logo Picker Dialog */}
      <Dialog open={showLogoPickerModal} onOpenChange={setShowLogoPickerModal}>
        <DialogContent
          data-testid="appearance-logo-picker-dialog"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] p-4 sm:p-5 space-y-3"
        >
          <DialogHeader dir={!supportsLauncherAlias && webLocale === 'ur' ? 'rtl' : 'ltr'}>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-[var(--text-primary)]">
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>{supportsLauncherAlias ? 'App Logo & Home Icon' : webCopy.appAndSplashLogoTitle}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">
              {supportsLauncherAlias
                ? 'Choose from 5 royal emblem editions. Synchronized across splash, in-app headers, and Android home screen icon.'
                : webCopy.appAndSplashLogoDesc}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-center">
            <button
              type="button"
              data-testid="appearance-cycle-logo-btn"
              onClick={() => {
                const next = cycleLogoEdition();
                setLogoEdition(next);
                notifyLogoEditionChanged(next);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border active:scale-95 transition-all shadow-sm max-w-full"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--border)',
                color: 'var(--accent-text)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="truncate">
                Switch Logo ({logoEdition + 1}/5) • {NOOR_LOGO_EDITIONS[logoEdition]?.shortName}
              </span>
            </button>
          </div>

          <NoorLogoVisualPicker
            onSelect={(ed) => {
              notifyLogoEditionChanged(ed);
            }}
          />

          {!supportsLauncherAlias && (
            <p
              dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
              className="text-[11px] text-[var(--text-secondary)] leading-relaxed pt-1 border-t border-[var(--border)]"
            >
              {webCopy.launcherIconAndroidOnlyNote}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SettingsSubPage;
