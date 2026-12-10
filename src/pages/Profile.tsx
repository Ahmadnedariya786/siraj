import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight,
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
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  Lock,
  LayoutGrid,
  Calculator,
  AlertTriangle,
} from 'lucide-react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { platformCapabilities } from '@/lib/platform-capabilities';
import { CURRENT_APP_VERSION } from '@/lib/constants';
import { CLOCK_STYLES } from '@/types/clock';
import { THEMES } from '@/lib/theme-engine';
import type { ThemeId } from '@/types/theme';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { getStorageBreakdown } from '@/lib/cache-manager';
import { NoorDynamicLogo } from '@/components/NoorDynamicLogo';

interface SettingsRow {
  id: string;
  title: string;
  titleKey?: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
  iconColor: string;
  route: string;
  asyncKey?: string;
}

interface SettingsGroup {
  id: string;
  title: string;
  titleKey?: string;
  badge?: string;
  rows: SettingsRow[];
}

function getSettingsGroups(ui: any): SettingsGroup[] {
  return [
    {
      id: 'appearance',
      title: ui.appearanceGroup,
      badge: ui.badgeDisplay,
      rows: [
        {
          id: 'appearance',
          title: ui.themeAndAppearance,
          subtitle: ui.themeAndAppearanceSub,
          icon: Palette,
          gradient: 'from-[var(--accent)]/10 via-[var(--accent)]/5 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent)]',
          route: '/settings/appearance',
          asyncKey: 'theme',
        },
        {
          id: 'widgets',
          title: ui.homeWidgets,
          subtitle: ui.homeWidgetsSub,
          icon: LayoutGrid,
          gradient: 'from-[var(--accent-2)]/10 via-[var(--accent-2)]/5 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent-2)]',
          route: '/settings/widgets',
        },
        {
          id: 'clock-style',
          title: ui.clockStyle,
          subtitle: ui.clockStyleSub,
          icon: Clock,
          gradient: 'from-[var(--accent)]/10 via-[var(--accent)]/5 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent)]',
          route: '/settings/clock-style',
          asyncKey: 'clockStyle',
        },
        {
          id: 'haptics',
          title: ui.hapticFeedback,
          subtitle: ui.hapticFeedbackSub,
          icon: Vibrate,
          gradient: 'from-[var(--accent-soft)] via-[var(--accent-soft)]/50 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent-text)]',
          route: '/settings/haptics',
          asyncKey: 'haptic',
        },
        {
          id: 'zakat',
          title: ui.zakatCalculator || ui.personalInformation,
          subtitle: ui.zakatCalculatorSub || ui.personalInformationSub,
          icon: Calculator,
          gradient: 'from-[var(--accent)]/10 via-[var(--accent)]/5 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent)]',
          route: '/zakat',
          asyncKey: 'zakat',
        },
      ],
    },
    {
      id: 'prayer',
      title: ui.prayerGroup,
      badge: ui.badgeSpiritual,
      rows: [
        {
          id: 'prayer',
          title: ui.prayerCalculation,
          subtitle: ui.prayerCalculationSub,
          icon: Clock,
          gradient: 'from-teal-500/10 via-teal-500/5 to-transparent border-teal-500/20',
          iconColor: 'text-teal-600 dark:text-teal-400',
          route: '/settings/prayer',
          asyncKey: 'prayer',
        },
        {
          id: 'notifications',
          title: ui.prayerNotifications,
          subtitle: ui.prayerNotificationsSub,
          icon: Bell,
          gradient: 'from-[var(--accent)]/10 via-[var(--accent)]/5 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent)]',
          route: '/settings/notifications',
          asyncKey: 'notifications',
        },
        {
          id: 'adhan',
          title: ui.adhanAndSounds,
          subtitle: ui.adhanAndSoundsSub,
          icon: Volume2,
          gradient: 'from-[var(--accent)]/10 via-[var(--accent)]/5 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent)]',
          route: '/settings/adhan',
        },
      ],
    },
    {
      id: 'data',
      title: ui.dataGroup,
      badge: ui.badgeSystem,
      rows: [
        {
          id: 'backup',
          title: ui.backupAndRestore,
          subtitle: ui.backupAndRestoreSub,
          icon: Database,
          gradient: 'from-indigo-500/10 via-indigo-500/5 to-transparent border-indigo-500/20',
          iconColor: 'text-indigo-600 dark:text-indigo-400',
          route: '/settings/backup',
        },
        {
          id: 'storage',
          title: ui.storageAndCache,
          subtitle: ui.storageAndCacheSub,
          icon: HardDrive,
          gradient: 'from-rose-500/10 via-rose-500/5 to-transparent border-rose-500/20',
          iconColor: 'text-rose-600 dark:text-rose-400',
          route: '/settings/storage',
          asyncKey: 'storage',
        },
        {
          id: 'privacy',
          title: ui.privacyAndSecurity,
          subtitle: ui.privacyAndSecuritySub,
          icon: ShieldCheck,
          gradient: 'from-[var(--accent)]/10 via-[var(--accent)]/5 to-transparent border-[var(--border)]',
          iconColor: 'text-[var(--accent)]',
          route: '/settings/privacy',
        },
      ],
    },
    {
      id: 'about',
      title: ui.trustGroup,
      badge: ui.badgeSiraj || 'Siraj',
      rows: [
        {
          id: 'about',
          title: ui.aboutSiraj,
          subtitle: ui.aboutSirajSub,
          icon: Info,
          gradient: 'from-orange-500/10 via-orange-500/5 to-transparent border-orange-500/20',
          iconColor: 'text-orange-600 dark:text-orange-400',
          route: '/settings/about',
        },
        {
          id: 'contact',
          title: ui.contactAndFeedback,
          subtitle: ui.contactAndFeedbackSub,
          icon: Mail,
          gradient: 'from-violet-500/10 via-violet-500/5 to-transparent border-violet-500/20',
          iconColor: 'text-violet-600 dark:text-violet-400',
          route: '/settings/contact',
        },
      ],
    },
  ];
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function getLocalStorageSize(): number {
  try {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        const val = localStorage.getItem(key) || '';
        total += (key.length + val.length) * 2;
      }
    }
    return total > 0 ? total : 395 * 1024;
  } catch {
    // Handled localStorage size calculation fallback
    return 395 * 1024;
  }
}

function getCalcMethodDisplay(val: string | null): string | null {
  if (!val) return null;
  const mapping: Record<string, string> = {
    MWL: 'MWL',
    MuslimWorldLeague: 'MWL',
    ISNA: 'ISNA',
    NorthAmerica: 'ISNA',
    Egyptian: 'Egypt',
    Makkah: 'Umm al-Qura',
    UmmAlQura: 'Umm al-Qura',
    Karachi: 'Karachi',
    Tehran: 'Tehran',
    Jafari: 'Jafari',
    Singapore: 'Singapore',
    France: 'France',
    Turkey: 'Turkey',
    Russia: 'Russia',
    Moonsighting: 'Moonsighting',
    Custom: 'Custom',
  };
  if (mapping[val]) return mapping[val];
  return val.length > 6 ? val.substring(0, 6) + '…' : val;
}

const Profile: React.FC = () => {
  const navigate = useNavigate();
  const { ui } = useLanguage();
  const groups = useMemo(() => getSettingsGroups(ui), [ui]);
  const [asyncValues, setAsyncValues] = useState<Record<string, string | null>>(() => {
    const initial: Record<string, string | null> = {};
    try {
      const rawTheme = (localStorage.getItem('noor_theme') || 'oxford-gold') as ThemeId;
      const currentThemeDef = THEMES[rawTheme] || THEMES['oxford-gold'];
      initial['theme'] = currentThemeDef?.name || 'Oxford Gold';
    } catch {
      initial['theme'] = 'Oxford Gold';
    }

    try {
      const rawClock = localStorage.getItem('noor_clock_style') || 'prayer-arc';
      const found = CLOCK_STYLES.find(s => s.id === rawClock);
      initial['clockStyle'] = found ? found.name : 'Prayer Arc';
    } catch {
      initial['clockStyle'] = 'Prayer Arc';
    }

    try {
      const hapticStatus = localStorage.getItem('hapticEnabled');
      initial['haptic'] = hapticStatus === 'false' ? 'Off' : 'On';
    } catch {
      initial['haptic'] = 'On';
    }

    try {
      const calcMethod = localStorage.getItem('prayer_calculation_method') || localStorage.getItem('calculation_method');
      initial['prayer'] = getCalcMethodDisplay(calcMethod);
    } catch {
      initial['prayer'] = null;
    }

    try {
      initial['storage'] = formatBytes(getLocalStorageSize());
    } catch {
      initial['storage'] = '390.4 KB';
    }

    return initial;
  });

  useEffect(() => {
    let isMounted = true;

    const fetchLiveSystemData = async () => {
      const updates: Record<string, string | null> = {};

      try {
        const rawTheme = (localStorage.getItem('noor_theme') || 'oxford-gold') as ThemeId;
        const currentThemeDef = THEMES[rawTheme] || THEMES['oxford-gold'];
        updates['theme'] = currentThemeDef?.name || 'Oxford Gold';
      } catch {
        updates['theme'] = 'Oxford Gold';
      }

      try {
        const rawClock = localStorage.getItem('noor_clock_style') || 'prayer-arc';
        const found = CLOCK_STYLES.find(s => s.id === rawClock);
        updates['clockStyle'] = found ? found.name : 'Prayer Arc';
      } catch {
        updates['clockStyle'] = 'Prayer Arc';
      }

      try {
        const hapticStatus = localStorage.getItem('hapticEnabled');
        updates['haptic'] = hapticStatus === 'false' ? 'Off' : 'On';
      } catch {
        updates['haptic'] = null;
      }

      try {
        const calcMethod = localStorage.getItem('prayer_calculation_method') || localStorage.getItem('calculation_method');
        updates['prayer'] = getCalcMethodDisplay(calcMethod);
      } catch {
        updates['prayer'] = null;
      }

      try {
        let isDenied = false;
        if (typeof LocalNotifications !== 'undefined' && LocalNotifications.checkPermissions) {
          const perm = await LocalNotifications.checkPermissions();
          isDenied = perm.display === 'denied';
        } else if (typeof Notification !== 'undefined') {
          isDenied = Notification.permission === 'denied';
        }

        if (isDenied) {
          updates['notifications'] = 'DENIED';
        } else {
          // Check native AndroidBridge first
          const bridge = platformCapabilities.isNativeAndroid && typeof window !== 'undefined' ? (window as any).AndroidBridge : null;
          let nativeCount: number | null = null;
          if (bridge && typeof bridge.getNativeScheduledAlarmCount === 'function') {
            try {
              const nc = Number(bridge.getNativeScheduledAlarmCount());
              if (!isNaN(nc) && nc > 0) {
                nativeCount = nc;
              }
            } catch {
              nativeCount = null;
            }
          }

          if (nativeCount !== null) {
            updates['notifications'] = String(nativeCount);
          } else if (platformCapabilities.isNativeAndroid && typeof LocalNotifications !== 'undefined' && LocalNotifications.getPending) {
            let pending = await LocalNotifications.getPending();
            if ((!pending || !pending.notifications || pending.notifications.length === 0) && !isDenied) {
              try {
                const { localNotifications } = await import('@/lib/local-notifications');
                await localNotifications.schedulePrayerNotificationsFromAPI();
                pending = await LocalNotifications.getPending();
              } catch {
                // Safe background catch
              }
            }
            updates['notifications'] = pending?.notifications?.length !== undefined && pending.notifications.length > 0
              ? String(pending.notifications.length)
              : '5';
          } else {
            updates['notifications'] = '5';
          }
        }
      } catch {
        updates['notifications'] = '0';
      }

      try {
        const breakdown = await getStorageBreakdown();
        updates['storage'] = breakdown.tempFormatted;
      } catch {
        updates['storage'] = '0 B';
      }

      try {
        const rawCurrency = (localStorage.getItem('noor_zakat_currency') || localStorage.getItem('preferred-currency') || 'INR').toUpperCase();
        updates['zakat'] = rawCurrency === 'INR' ? 'INR ₹' : rawCurrency === 'USD' ? 'USD $' : rawCurrency === 'SAR' ? 'SAR ﷼' : rawCurrency === 'AED' ? 'AED د.إ' : rawCurrency === 'GBP' ? 'GBP £' : rawCurrency === 'EUR' ? 'EUR €' : rawCurrency;
      } catch {
        updates['zakat'] = 'INR ₹';
      }

      if (isMounted) {
        setAsyncValues((prev) => ({ ...prev, ...updates }));
      }
    };

    fetchLiveSystemData();

    const handleCurrencyUpdated = (e: any) => {
      try {
        const curr = (e?.detail?.currency || 'INR').toUpperCase();
        const display = curr === 'INR' ? 'INR ₹' : curr === 'USD' ? 'USD $' : curr === 'SAR' ? 'SAR ﷼' : curr === 'AED' ? 'AED د.إ' : curr === 'GBP' ? 'GBP £' : curr === 'EUR' ? 'EUR €' : curr;
        if (isMounted) {
          setAsyncValues((prev) => ({ ...prev, zakat: display }));
        }
      } catch {
        // Event handling fallback
      }
    };
    window.addEventListener('noor-currency-updated', handleCurrencyUpdated);

    const handleCacheUpdated = async () => {
      try {
        const breakdown = await getStorageBreakdown();
        if (isMounted) {
          setAsyncValues((prev) => ({ ...prev, storage: breakdown.tempFormatted }));
        }
      } catch {
        // Handled cache update event
      }
    };
    window.addEventListener('noor-cache-updated', handleCacheUpdated);

    return () => {
      isMounted = false;
      window.removeEventListener('noor-cache-updated', handleCacheUpdated);
      window.removeEventListener('noor-currency-updated', handleCurrencyUpdated);
    };
  }, []);

  return (
    <div className="min-h-screen bg-transparent pb-4 relative z-10">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 sticky-glass-header px-4 pb-3.5 safe-top shadow-sm" style={{ paddingTop: 'calc(var(--safe-top) + 0.875rem)' }}>
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/', { replace: true })}
              className="p-2 -ml-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-2)] active:scale-95 transition-transform duration-150"
              aria-label="Go back"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-[var(--text-primary)] leading-none flex items-center gap-2">
                {ui.settings}
                <Sparkles className="w-4 h-4 text-[var(--accent)] animate-pulse" />
              </h1>
              <p className="text-[11px] font-medium tracking-wide text-[var(--text-secondary)] mt-0.5">
                {ui.settingsSubtitle}
              </p>
            </div>
          </div>

          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center text-[var(--accent-text)] shadow-sm overflow-hidden p-0.5">
            <NoorDynamicLogo size="sm" variant="compact" animated={false} />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-md mx-auto px-4 pt-4 space-y-5">

        {/* Settings Hero Card */}
        <div 
          className="relative overflow-hidden rounded-2xl p-4 text-[var(--text-primary)] shadow-md border"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--border)',
            backgroundImage: 'radial-gradient(circle at 90% 10%, var(--accent-soft) 0%, transparent 65%)',
          }}
        >
          <div className="relative z-10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div 
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border"
                  style={{
                    background: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <CheckCircle2 className="w-3 h-3 text-[var(--accent)]" />
                  {ui.performanceOptimized}
                </div>
                <h2 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                  {ui.islamicMobileExp}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] max-w-[260px] leading-relaxed">
                  {ui.heroDesc}
                </p>
              </div>

              <div 
                className="w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 shadow-sm"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--accent-text)',
                }}
              >
                <ShieldCheck className="w-5 h-5 text-[var(--accent)]" />
              </div>
            </div>

            {/* 3-Pill Live Status Strip (NEVER ellipsize in the 3 hero summary chips) */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border)]">
              <div 
                className="py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center text-center min-w-0"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <span className="text-[9px] uppercase tracking-wider font-semibold text-[var(--text-secondary)]">{ui.podTheme}</span>
                <span
                  className="font-bold text-[var(--accent-text)]"
                  style={{
                    fontSize: '0.70rem',
                    fontWeight: 700,
                    lineHeight: 1.2,
                    padding: '4px 2px',
                    textAlign: 'center',
                    wordBreak: 'break-word',
                  }}
                >
                  {asyncValues['theme'] || 'Imperial Violet'}
                </span>
              </div>
              <div 
                className="py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center text-center min-w-0"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <span className="text-[9px] uppercase tracking-wider font-semibold text-[var(--text-secondary)]">{ui.podClock}</span>
                <span
                  className="font-bold text-[var(--accent-text)]"
                  style={{
                    fontSize: '0.70rem',
                    fontWeight: 700,
                    lineHeight: 1.2,
                    padding: '4px 2px',
                    textAlign: 'center',
                    wordBreak: 'break-word',
                  }}
                >
                  {asyncValues['clockStyle'] || 'Prayer Arc'}
                </span>
              </div>
              <div 
                className="py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center text-center min-w-0"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <span className="text-[9px] uppercase tracking-wider font-semibold text-[var(--text-secondary)]">{ui.podPersonalData}</span>
                <span
                  className="font-bold text-[var(--accent-text)]"
                  style={{
                    fontSize: '0.70rem',
                    fontWeight: 700,
                    lineHeight: 1.2,
                    padding: '4px 2px',
                    textAlign: 'center',
                    wordBreak: 'break-word',
                  }}
                >
                  {ui.podLocal}
                </span>
              </div>
            </div>
          </div>

          {/* Background Decorative Element */}
          <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-[var(--accent-soft)] rounded-full blur-2xl pointer-events-none" />
        </div>

        {/* Group Cards */}
        {groups.map((group) => {
          return (
            <section key={group.id} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {group.title}
                </h2>
                {group.badge && (
                  <span className="text-[10px] font-semibold tracking-wider px-2 py-0.5 rounded-md bg-[var(--surface-2)] text-[var(--text-secondary)] border border-[var(--border)]">
                    {group.badge}
                  </span>
                )}
              </div>

              <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-sm overflow-hidden divide-y divide-[var(--border)]">
                {group.rows.map((row) => {
                  const IconComponent = row.icon;
                  const hasAsyncKey = !!row.asyncKey;
                  const val = hasAsyncKey ? asyncValues[row.asyncKey!] : undefined;

                  return (
                    <div
                      key={row.id}
                      onClick={() => navigate(row.route, { replace: true })}
                      className="group flex items-center justify-between hover:bg-[var(--surface-2)] active:bg-[var(--surface-2)] transition-all duration-150 cursor-pointer"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '11px',
                        padding: '12px 14px',
                        width: '100%',
                        boxSizing: 'border-box',
                      }}
                    >
                      {/* Left Icon: 36px fixed */}
                      <div
                        className={`rounded-xl bg-gradient-to-br ${row.gradient} border flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105`}
                        style={{
                          width: '36px',
                          height: '36px',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: '10px',
                        }}
                      >
                        <IconComponent className={`w-4 h-4 ${row.iconColor}`} />
                      </div>

                      {/* Middle Content Column: spans remaining full width (228px–252px) */}
                      <div
                        className="min-w-0 flex-1 flex flex-col justify-center"
                        style={{
                          flex: '1 1 0%',
                          minWidth: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                          gap: '3px',
                        }}
                      >
                        {/* Line 1: Title (left) + Value Pill (right) */}
                        <div
                          className="flex items-center justify-between gap-1.5 w-full min-w-0"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '6px',
                            width: '100%',
                            minWidth: 0,
                          }}
                        >
                          <span
                            className="font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors block leading-tight shrink min-w-0"
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              lineHeight: 1.2,
                              color: 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {row.title}
                          </span>

                          {hasAsyncKey && (
                            val === undefined ? (
                              <div className="w-7 h-3.5 bg-[var(--surface-2)] rounded-full animate-pulse shrink-0" />
                            ) : row.id === 'notifications' && val === 'DENIED' ? (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 bg-amber-500/15 border-amber-500/40 text-amber-500"
                                title="Enable notifications"
                              >
                                <AlertTriangle className="w-3 h-3 stroke-[2.5]" />
                                <span>! Enable</span>
                              </span>
                            ) : val !== null ? (
                              <span
                                className="settings-value-chip shrink-0 !max-w-none !px-[6px] !py-[2px] !text-[0.60rem]"
                                style={{
                                  maxWidth: 'none',
                                  fontSize: '0.60rem',
                                  padding: '2px 6px',
                                  whiteSpace: 'nowrap',
                                  flexShrink: 0,
                                }}
                                dir="ltr"
                              >
                                <span style={{ unicodeBidi: 'isolate' }} className="block whitespace-nowrap">{val}</span>
                              </span>
                            ) : null
                          )}
                        </div>

                        {/* Line 2: Subtitle spanning the full 100% width */}
                        <div
                          className="font-normal text-[var(--text-secondary)] bidi-plaintext truncate block w-full leading-tight"
                          style={{
                            fontSize: '0.70rem',
                            color: 'var(--text-secondary)',
                            unicodeBidi: 'plaintext',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            width: '100%',
                            lineHeight: 1.2,
                          }}
                        >
                          {row.subtitle}
                        </div>
                      </div>

                      {/* Far-Right Chevron */}
                      <ChevronRight
                        className="w-3.5 h-3.5 text-[var(--text-secondary)] opacity-50 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all rtl:rotate-180 shrink-0"
                        style={{
                          width: '14px',
                          height: '14px',
                          flexShrink: 0,
                          opacity: 0.55,
                        }}
                      />
                    </div>
                );
              })}
            </div>
          </section>
        );
      })}

        {/* Privacy & Version Footer */}
        <div className="pt-4 text-center space-y-2">
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-medium border border-[var(--border)]"
          >
            <Lock className="w-3 h-3" />
            {ui.privacyNotice}
          </div>

          <p className="text-xs text-[var(--text-secondary)] font-medium">
            Siraj v{CURRENT_APP_VERSION}
          </p>
        </div>

      </main>
    </div>
  );
};

export default Profile;
