import { useState, useEffect, useCallback, useRef, memo } from 'react';
import { Shield, ShieldCheck, ShieldOff, MapPin, Bell, Clock, Smartphone, Globe, AlertTriangle, RefreshCw, Settings as SettingsIcon, Info } from 'lucide-react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { platformCapabilities } from '@/lib/platform-capabilities';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { permissionManager, type PermissionType, type PermissionInfo } from '@/lib/permission-manager';
import { useToast } from '@/hooks/use-toast';
import { nativeAdhan } from '@/lib/native-adhan';
import { executeStepB } from '@/lib/onboarding-permissions';
import { openDeviceAppSettings } from '@/lib/device-settings';

interface PermissionManagerProps {
  className?: string;
}

const PermissionManager = ({ className }: PermissionManagerProps) => {
  const { toast } = useToast();
  const [permissions, setPermissions] = useState<Map<PermissionType, PermissionInfo>>(new Map());
  const [loading, setLoading] = useState<string | null>(null);
  const [platform, setPlatform] = useState<'mobile' | 'web'>('web');
  const [exactAlarmGranted, setExactAlarmGranted] = useState<boolean | null>(null);
  const [loadingAlarms, setLoadingAlarms] = useState<boolean>(false);

  const isCheckingRef = useRef(false);
  const lastCheckTimeRef = useRef(0);
  const mountedRef = useRef(true);

  const loadPermissions = useCallback(async (force = false) => {
    const now = Date.now();
    if (isCheckingRef.current) return;
    // Throttle background/resume checks to at most once per 20 seconds
    if (!force && lastCheckTimeRef.current !== 0 && now - lastCheckTimeRef.current < 20000) {
      return;
    }
    isCheckingRef.current = true;
    lastCheckTimeRef.current = now;

    try {
      const allPermissions = await permissionManager.getAllPermissions(force);
      if (!mountedRef.current) return;

      setPermissions((prev) => {
        // Only update state if values actually changed to prevent render loops
        let hasChanged = false;
        if (prev.size !== allPermissions.length) {
          hasChanged = true;
        } else {
          for (const p of allPermissions) {
            const existing = prev.get(p.type);
            if (!existing || existing.status !== p.status) {
              hasChanged = true;
              break;
            }
          }
        }
        if (!hasChanged && prev.size > 0) return prev;

        const permissionMap = new Map<PermissionType, PermissionInfo>();
        allPermissions.forEach((p) => permissionMap.set(p.type, p));
        return permissionMap;
      });

      if (platformCapabilities.supportsExactAlarms) {
        try {
          const canSchedule = await nativeAdhan.canScheduleExactAlarms();
          if (mountedRef.current) {
            setExactAlarmGranted(canSchedule);
          }
        } catch (err) {
          // Handled exact alarm check error in PermissionManager
          console.warn('Failed to check exact alarm status in PermissionManager:', err);
        }
      }
    } catch (err) {
      console.warn('Failed to load permissions:', err);
    } finally {
      isCheckingRef.current = false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    setPlatform(platformCapabilities.isNativeAndroid ? 'mobile' : 'web');
    loadPermissions(false);

    // Throttle checks on app resume (max 1 check per page visit + on resume with 30s throttle)
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastCheckTimeRef.current >= 30000) {
          loadPermissions(true);
        }
      }
    };

    document.addEventListener('visibilitychange', handleResume);

    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [loadPermissions]);

  const handleRequestPermission = async (type: PermissionType) => {
    setLoading(type);
    try {
      const success = await permissionManager.requestPermission(type);

      if (success) {
        if (type === 'notifications' && platformCapabilities.supportsExactAlarms) {
          try {
            await nativeAdhan.ensureExactAlarmPermission(true);
          } catch {
            // Handled exact alarm check silently
          }
        }
        toast({
          title: 'Permission Granted',
          description: `The ${type} permission has been successfully granted.`,
        });
      } else {
        if (type === 'location') {
          // Check if user already has city or coordinates in localStorage
          const hasLocation = Boolean(localStorage.getItem('user_location') || localStorage.getItem('noor_user_city'));
          if (hasLocation) {
            toast({
              title: 'City Location Active',
              description: 'Using your configured city coordinates for prayer times.',
            });
          } else {
            toast({
              title: 'Location Permission',
              description: 'Please allow location in your browser or configure your city in settings.',
            });
          }
        } else if (type === 'notifications') {
          if (platformCapabilities.supportsExactAlarms) {
            try {
              const canSchedule = await nativeAdhan.canScheduleExactAlarms();
              if (!canSchedule) {
                await nativeAdhan.ensureExactAlarmPermission(true);
              } else {
                await LocalNotifications.requestPermissions();
              }
            } catch {
              // Handled native notification request fallback
            }
          } else if ('Notification' in window) {
            try {
              await Notification.requestPermission();
            } catch {
              // Handled web notification request fallback
            }
          }

          toast({
            title: 'Permission Notice',
            description: `Please enable ${type} permissions in device settings to receive timely alerts.`,
          });
        }
      }
    } catch {
      // Handled permission request error gracefully without console warnings
      toast({
        title: 'Notice',
        description: `Could not update ${type} permission automatically. You can configure it in settings.`,
      });
    } finally {
      setLoading(null);
      loadPermissions(true);
    }
  };

  const handleOpenSettings = (type: PermissionType) => {
    if (platformCapabilities.isWeb) {
      toast({
        title: 'Browser Settings',
        description: `Please allow ${type} access using the lock/settings icon in your browser address bar.`,
      });
      return;
    }
    openDeviceAppSettings(type).catch((err) => {
      console.warn('Failed to open device settings:', err);
    });
  };

  const handleEnableAlarms = async () => {
    setLoadingAlarms(true);
    try {
      await executeStepB();
    } catch {
      // Handled error during manual exact alarm request
    } finally {
      setLoadingAlarms(false);
      if (mountedRef.current) {
        try {
          const canSchedule = await nativeAdhan.canScheduleExactAlarms();
          setExactAlarmGranted(canSchedule);
        } catch {
          // Safe fallback
        }
      }
      loadPermissions(true);
    }
  };

  const getStatusIcon = (status: PermissionInfo['status']) => {
    switch (status) {
      case 'granted':
        return <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0" />;
      case 'denied':
        return <ShieldOff className="w-4 h-4 text-rose-500 shrink-0" />;
      case 'prompt':
      case 'prompt-with-rationale':
        return <Shield className="w-4 h-4 text-[var(--accent)] shrink-0" />;
      default:
        return <AlertTriangle className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />;
    }
  };

  const getStatusBadge = (status: PermissionInfo['status']) => {
    switch (status) {
      case 'granted':
        return <Badge variant="default" className="bg-[var(--success)] hover:opacity-90 text-white text-[11px] px-2 py-0.5">Granted</Badge>;
      case 'denied':
        return <Badge variant="destructive" className="text-[11px] px-2 py-0.5">Denied</Badge>;
      case 'prompt':
      case 'prompt-with-rationale':
        return <Badge variant="outline" className="text-[var(--accent-text)] border-[var(--border)] bg-[var(--surface-2)] text-[11px] px-2 py-0.5">Action Needed</Badge>;
      case 'not-supported':
        return <Badge variant="secondary" className="text-[11px] px-2 py-0.5">Not Supported</Badge>;
      default:
        return <Badge variant="secondary" className="text-[11px] px-2 py-0.5">Unknown</Badge>;
    }
  };

  const locationPermission = permissions.get('location');
  const notificationPermission = permissions.get('notifications');

  return (
    <Card className={`p-4 space-y-6 ${className || ''}`}>
      <div className="flex items-center gap-2 mb-2">
        <Shield className="w-5 h-5 text-primary" />
        <h3 className="text-lg font-semibold text-foreground">Privacy & Permissions</h3>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        Siraj is privacy-first. We only request permissions necessary for core features like prayer times and notifications. All data stays strictly on your device.
      </p>

      {/* Location Permission */}
      <div className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 space-y-3.5">
        {/* Row 1: Icon + Title + Description in a column */}
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center shrink-0 mt-0.5">
            <MapPin className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <h4 className="font-semibold text-sm text-[var(--text-primary)] leading-snug">
              {locationPermission?.title || 'Location Access'}
            </h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
              {locationPermission?.description || 'Access device location to calculate accurate prayer times and Qibla direction.'}
            </p>
          </div>
        </div>

        {/* Row 2: Status badge in its own full-width row */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/40">
          <div className="flex items-center gap-1.5 min-w-0">
            {getStatusIcon(locationPermission?.status || 'prompt')}
            <span className="text-xs font-medium text-[var(--text-secondary)]">Permission Status:</span>
          </div>
          {getStatusBadge(locationPermission?.status || 'prompt')}
        </div>

        {locationPermission?.status === 'granted' && (
          <div className="bg-[var(--success)]/10 text-[var(--success)] border border-[var(--success)]/20 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
            <span>✅</span>
            <span className="font-medium">Accurate Prayer Times & Qibla Enabled</span>
          </div>
        )}

        {locationPermission?.status === 'denied' && (
          <div className="space-y-2">
            <div className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
              <span>❌</span>
              <span className="font-medium">Location Access Denied</span>
            </div>
            <div className="text-xs text-[var(--text-secondary)] bg-[var(--surface-2)] p-3 rounded-xl border border-[var(--border)] space-y-1.5">
              <p className="font-medium text-[var(--text-primary)]">Why Location Is Needed:</p>
              <ul className="list-disc list-inside space-y-0.5 ml-1">
                {locationPermission?.benefits.map((benefit, index) => (
                  <li key={index} className="leading-relaxed">{benefit}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {locationPermission?.status === 'prompt' && (
          <div className="bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]/30 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
            <span>⚠️</span>
            <span className="font-medium">Location Needed for Precise Prayer Calculations</span>
          </div>
        )}

        {/* Row 3: Action button in its own full-width row */}
        <div className="pt-1">
          {locationPermission?.status === 'prompt' && (
            <Button
              variant="default"
              size="sm"
              onClick={() => handleRequestPermission('location')}
              disabled={loading === 'location'}
              className="w-full h-10 rounded-xl font-medium"
            >
              {loading === 'location' ? (
                <>
                  <RefreshCw className="w-4 h-4 me-2 animate-spin" />
                  Requesting...
                </>
              ) : (
                <>
                  <MapPin className="w-4 h-4 me-2" />
                  Enable Location
                </>
              )}
            </Button>
          )}

          {locationPermission?.status === 'denied' && (
            <div className="space-y-2.5">
              <div className="p-3 bg-muted/40 rounded-xl border border-border/50 space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  {platform === 'mobile' ? (
                    <Smartphone className="w-4 h-4 text-muted-foreground shrink-0" />
                  ) : (
                    <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
                  )}
                  <span>{platform === 'mobile' ? 'Mobile App Instructions:' : 'Browser Instructions:'}</span>
                </div>
                <div className="text-xs text-foreground bg-background p-2.5 rounded-lg border border-border/60 break-words leading-relaxed">
                  <strong>How to Fix:</strong> {locationPermission?.instructions?.[platform] || 'Check device settings'}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                {platform === 'web' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleRequestPermission('location')}
                    className="w-full h-10 rounded-xl"
                  >
                    <MapPin className="w-4 h-4 me-2" />
                    Request Location Again
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenSettings('location')}
                  className="w-full h-10 rounded-xl"
                >
                  <SettingsIcon className="w-4 h-4 me-2" />
                  Open {platform === 'mobile' ? 'App Settings' : 'Browser Settings'}
                </Button>
              </div>
            </div>
          )}

          {locationPermission?.status === 'granted' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenSettings('location')}
              className="w-full h-9 rounded-xl text-xs text-muted-foreground hover:text-foreground"
            >
              <SettingsIcon className="w-3.5 h-3.5 me-2" />
              Manage in Device Settings
            </Button>
          )}
        </div>
      </div>

      {/* Notification Permission */}
      {/* Notification Permission */}
      <div className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 space-y-3.5">
        {/* Row 1: Icon + Title + Description in a column */}
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center shrink-0 mt-0.5">
            <Bell className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <h4 className="font-semibold text-sm text-[var(--text-primary)] leading-snug">
              {notificationPermission?.title || 'Notification Access'}
            </h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
              {notificationPermission?.description || 'Receive timely Adhan prayer alarms and Islamic reminders.'}
            </p>
          </div>
        </div>

        {/* Row 2: Status badge in its own full-width row */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/40">
          <div className="flex items-center gap-1.5 min-w-0">
            {getStatusIcon(notificationPermission?.status || 'prompt')}
            <span className="text-xs font-medium text-[var(--text-secondary)]">Permission Status:</span>
          </div>
          {getStatusBadge(notificationPermission?.status || 'prompt')}
        </div>

        {notificationPermission?.status === 'granted' && (
          <div className="bg-[var(--success)]/10 text-[var(--success)] border border-[var(--success)]/20 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
            <span>✅</span>
            <span className="font-medium">Adhan & Prayer Notifications Enabled</span>
          </div>
        )}

        {notificationPermission?.status === 'denied' && (
          <div className="space-y-2">
            <div className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
              <span>❌</span>
              <span className="font-medium">Notifications Denied</span>
            </div>
            <div className="text-xs text-[var(--text-secondary)] bg-[var(--surface-2)] p-3 rounded-xl border border-[var(--border)] space-y-1.5">
              <p className="font-medium text-[var(--text-primary)]">Why Notifications Are Needed:</p>
              <ul className="list-disc list-inside space-y-0.5 ml-1">
                {notificationPermission?.benefits.map((benefit, index) => (
                  <li key={index} className="leading-relaxed">{benefit}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {notificationPermission?.status === 'prompt' && (
          <div className="bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]/30 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
            <span>⚠️</span>
            <span className="font-medium">Notification Permission Needed for Adhan Alerts</span>
          </div>
        )}

        {notificationPermission?.status === 'not-supported' && (
          <div className="bg-muted text-muted-foreground text-xs px-3 py-2 rounded-xl">
            Notifications Not Supported on this browser/environment
          </div>
        )}

        {/* Row 3: Action button in its own full-width row */}
        <div className="pt-1">
          {notificationPermission?.status === 'prompt' && (
            <Button
              variant="default"
              size="sm"
              onClick={() => handleRequestPermission('notifications')}
              disabled={loading === 'notifications'}
              className="w-full h-10 rounded-xl font-medium"
            >
              {loading === 'notifications' ? (
                <>
                  <RefreshCw className="w-4 h-4 me-2 animate-spin" />
                  Requesting...
                </>
              ) : (
                <>
                  <Bell className="w-4 h-4 me-2" />
                  Enable Notifications
                </>
              )}
            </Button>
          )}

          {notificationPermission?.status === 'denied' && (
            <div className="space-y-2.5">
              <div className="p-3 bg-[var(--surface-2)] rounded-xl border border-[var(--border)] space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  {platform === 'mobile' ? (
                    <Smartphone className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  ) : (
                    <Globe className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  )}
                  <span>{platform === 'mobile' ? 'Mobile App Instructions:' : 'Browser Instructions:'}</span>
                </div>
                <div className="text-xs text-[var(--text-primary)] bg-[var(--surface)] p-2.5 rounded-lg border border-[var(--border)] break-words leading-relaxed">
                  <strong>How to Fix:</strong> {notificationPermission?.instructions?.[platform] || 'Check device settings'}
                </div>
              </div>
              <div className="space-y-2">
                {platform === 'web' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleRequestPermission('notifications')}
                    className="w-full h-10 rounded-xl"
                  >
                    <Bell className="w-4 h-4 me-2" />
                    Request Permission
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenSettings('notifications')}
                  className="w-full h-10 rounded-xl"
                >
                  <SettingsIcon className="w-4 h-4 me-2" />
                  Open {platform === 'mobile' ? 'Notification Settings' : 'Browser Settings'}
                </Button>
              </div>
            </div>
          )}

          {notificationPermission?.status === 'granted' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenSettings('notifications')}
              className="w-full h-9 rounded-xl text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <SettingsIcon className="w-3.5 h-3.5 me-2" />
              Manage in Device Settings
            </Button>
          )}
        </div>
      </div>

      {/* Alarms & Reminders Permission (Android Native) */}
      {platform === 'mobile' && (
        <div className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 space-y-3.5">
          {/* Row 1: Icon + Title + Description in a column */}
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center shrink-0 mt-0.5">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <h4 className="font-semibold text-sm text-[var(--text-primary)] leading-snug">
                Alarms & Reminders
              </h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                Allows Siraj to schedule exact prayer alarms that alert on time, even during Doze and battery saver modes.
              </p>
            </div>
          </div>

          {/* Row 2: Status badge in its own full-width row */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/40">
            <div className="flex items-center gap-1.5 min-w-0">
              {exactAlarmGranted ? (
                <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0" />
              ) : (
                <ShieldOff className="w-4 h-4 text-[var(--accent)] shrink-0" />
              )}
              <span className="text-xs font-medium text-[var(--text-secondary)]">Permission Status:</span>
            </div>
            {exactAlarmGranted ? (
              <Badge variant="default" className="bg-[var(--success)] hover:opacity-90 text-white text-[11px] px-2 py-0.5">
                Granted
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[var(--accent-text)] border-[var(--border)] bg-[var(--surface-2)] text-[11px] px-2 py-0.5">
                Action Needed
              </Badge>
            )}
          </div>

          {exactAlarmGranted ? (
            <div className="bg-[var(--success)]/10 text-[var(--success)] border border-[var(--success)]/20 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
              <span>✅</span>
              <span className="font-medium">Exact Prayer Alarms Enabled</span>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]/30 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
                <span>⚠️</span>
                <span className="font-medium">Exact Alarm Permission Required</span>
              </div>
              <div className="text-xs text-[var(--text-secondary)] bg-[var(--surface-2)] p-3 rounded-xl border border-[var(--border)] space-y-1.5">
                <p className="font-medium text-[var(--text-primary)]">Why Exact Alarms Are Needed:</p>
                <ul className="list-disc list-inside space-y-0.5 ml-1">
                  <li className="leading-relaxed">Play Adhan audio precisely at prayer time without system delays</li>
                  <li className="leading-relaxed">Prevent Android battery saver from silencing notifications</li>
                </ul>
              </div>
            </div>
          )}

          {/* Row 3: Action button in its own full-width row */}
          <div className="pt-1">
            {!exactAlarmGranted ? (
              <Button
                variant="default"
                size="sm"
                onClick={handleEnableAlarms}
                disabled={loadingAlarms}
                className="w-full h-10 rounded-xl font-medium"
              >
                {loadingAlarms ? (
                  <>
                    <RefreshCw className="w-4 h-4 me-2 animate-spin" />
                    Opening Settings...
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 me-2" />
                    Enable Alarms Permission
                  </>
                )}
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={handleEnableAlarms}
                className="w-full h-9 rounded-xl text-xs text-muted-foreground hover:text-foreground"
              >
                <SettingsIcon className="w-3.5 h-3.5 me-2" />
                Manage in Device Settings
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Overall Status */}
      <div className="p-3.5 bg-muted/30 rounded-2xl border border-border/50">
        <div className="flex items-center gap-2 mb-2">
          <Info className="w-4 h-4 text-muted-foreground" />
          <h4 className="font-semibold text-xs text-foreground uppercase tracking-wider">Permission Summary</h4>
        </div>
        <div className="grid grid-cols-1 gap-2 text-xs">
          <div className="flex items-center justify-between p-2.5 bg-background rounded-xl border border-border/60">
            <span className="text-muted-foreground">Platform:</span>
            <span className="font-medium text-foreground">{platform === 'mobile' ? 'Android Native' : 'Web Browser'}</span>
          </div>
          <div className="flex items-center justify-between p-2.5 bg-background rounded-xl border border-border/60">
            <span className="text-muted-foreground">Overall Status:</span>
            <span className={`font-semibold ${
              Array.from(permissions.values()).every(p => p.status === 'granted') && (platform !== 'mobile' || exactAlarmGranted === true)
                ? 'text-[var(--success)]'
                : Array.from(permissions.values()).some(p => p.status === 'denied') || (platform === 'mobile' && exactAlarmGranted === false)
                ? 'text-rose-500'
                : 'text-amber-500'
            }`}>
              {Array.from(permissions.values()).every(p => p.status === 'granted') && (platform !== 'mobile' || exactAlarmGranted === true)
                ? 'All Permissions Granted'
                : Array.from(permissions.values()).some(p => p.status === 'denied') || (platform === 'mobile' && exactAlarmGranted === false)
                ? 'Some Permissions Denied'
                : 'Action Needed'}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default memo(PermissionManager);

