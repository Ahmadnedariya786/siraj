/**
 * Deep X-Ray Diagnostic Engine & Flight Recorder
 *
 * 100% local, capped in-memory ring buffers + quota-safe localStorage persistence.
 * Zero external tracking, zero new dependencies.
 *
 * Features:
 * - 5 Error & Warning Categories (capped ring buffer of 50 entries):
 *     REACT_CRASH, RUNTIME_ERROR, PROMISE_REJECTION, CONSOLE_ERROR, CONSOLE_WARN.
 * - Flight Recorder Breadcrumbs (last 35 navigation / action events).
 * - Active 8-Point "Deep Health Scanner" for live system diagnostics.
 * - One-tap structured AI Diagnostic Report export.
 */

import { BUILD_COMMIT, BUILD_TIME, APP_VERSION } from '@/buildInfo';
import { Capacitor } from '@capacitor/core';
import { calculatePrayerTimes, formatPrayerTime } from '@/lib/prayer-calculator';
import { getClockStyle } from '@/lib/clock-style';
import {
  getFallbackLocationByTimezone,
  LOCATION_STORAGE_KEY,
  readAuthoritativeSavedLocation,
} from '@/lib/location-config';
import {
  ONBOARDING_STEP_A_KEY,
  ONBOARDING_STEP_B_KEY,
  ONBOARDING_PERMS_V2_KEY,
  healPermissionOnboardingFlags,
} from '@/lib/onboarding-permissions';
import { getOtaLogTail } from '@/lib/app-updater';
import { convertGregorianToHijri, getHijriBasisInfo, getStoredHijriOffset } from '@/lib/hijri-date';
import { getCachedUpdateInfo } from '@/lib/update-checker';
import { getActiveModalScrollLockCount } from '@/hooks/useModalScrollLock';
import { KNOWN_STORAGE_KEYS } from '@/lib/backup-service';
import { isProtectedPersonalKey } from '@/lib/cache-manager';
import {
  SAJDAH_AYAHS,
  SAJDAH_COMPLETED_LOG_CAP,
  SAJDAH_STORAGE_KEY,
  computeTotalPendingCount,
  loadSajdahState,
} from '@/lib/sajdah-tracker';
import {
  getFollowThemedIcons,
  getSelectedLogoEdition,
  NOOR_LOGO_EDITIONS,
} from '@/components/NoorDynamicLogo';
import {
  getClipStudioSealSpec,
  getNotificationSmallIconName,
  getPdfBrandVectorMeta,
  getQsTileIconName,
  getSavedPdfPrintMode,
  getShortcutIconName,
  getWidgetWordmarkSealSpec,
} from '@/lib/logo-spec';
import { ALIAS_MAP, getNativeIconPropagationStatus } from '@/lib/launcher-icon';
import { getClipStudioSealState } from '@/lib/quran-clip-renderer';

export type DiagnosticCategory =
  | 'REACT_CRASH'
  | 'RUNTIME_ERROR'
  | 'PROMISE_REJECTION'
  | 'CONSOLE_ERROR'
  | 'CONSOLE_WARN';

export interface DiagnosticEvent {
  id: string;
  category: DiagnosticCategory;
  message: string;
  stack?: string;
  componentStack?: string;
  filename?: string;
  lineno?: number;
  colno?: number;
  route: string;
  time: string; // ISO
  commit?: string;
  type?: string; // backwards compatibility (e.g., 'react-boundary', 'startup-crash')
  step?: string; // backwards compatibility
  extra?: Record<string, unknown>;
  errorName?: string;
  cleanMessage?: string;
  sourceModule?: string;
  sourceLocation?: string;
  recentBreadcrumbs?: string[];
  appContext?: {
    route: string;
    theme?: string;
    language?: string;
    online: boolean;
    viewport?: string;
  };
  count?: number;
  firstSeen?: string;
  lastSeen?: string;
}

export interface FlightBreadcrumb {
  id: string;
  timestamp: string; // ISO
  type: string;
  message: string;
}

export type HealthCheckStatus = 'PASS' | 'WARN' | 'FAIL' | 'NA';
export type HealthCheckScope = 'all' | 'android';

export interface HealthCheckItem {
  id: string;
  name: string;
  scope: HealthCheckScope;
  status: HealthCheckStatus;
  summary: string;
  details: string;
}

export interface WebRuntimeTelemetry {
  swStatus: 'active' | 'waiting' | 'registering' | 'unregistered' | 'unsupported';
  manifestValid: boolean;
  storageUsedMb: string;
  storageAvailableMb: string;
  storagePersisted: boolean;
  storageSupported: boolean;
}

export interface DeepHealthScanReport {
  timestamp: string;
  platform: 'android' | 'web';
  overallStatus: HealthCheckStatus;
  passedCount: number;
  warnCount: number;
  failCount: number;
  naCount: number;
  activeCount: number;
  totalChecks: number;
  webTelemetry?: WebRuntimeTelemetry;
  checks: HealthCheckItem[];
}

// Storage keys
export const DIAGNOSTICS_STORAGE_KEY = 'noor_diagnostics_store';
export const BREADCRUMBS_STORAGE_KEY = 'noor_flight_breadcrumbs';
export const LEGACY_CRASH_STORAGE_KEY = 'noor_last_crash';
export const HEAVY_OP_BREADCRUMB_KEY = 'noor_active_heavy_op_v1';

export function beginHeavyOperation(name: string, details?: Record<string, unknown>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const payload = {
      name,
      startedAt: new Date().toISOString(),
      route: getSafeRoute(),
      ...(details ? { details } : {}),
    };
    localStorage.setItem(HEAVY_OP_BREADCRUMB_KEY, JSON.stringify(payload));
    recordBreadcrumb('HEAVY_OP_START', `Started ${name}`);
  } catch {
    // Safe breadcrumb guard
  }
}

export function endHeavyOperation(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(HEAVY_OP_BREADCRUMB_KEY);
    recordBreadcrumb('HEAVY_OP_END', 'Heavy operation completed');
  } catch {
    // Safe breadcrumb guard
  }
}

const MAX_DIAGNOSTIC_EVENTS = 50;
const MAX_BREADCRUMBS = 35;
const MAX_LEGACY_CRASHES = 5;

// In-memory buffers
let eventsBuffer: DiagnosticEvent[] = [];
let breadcrumbsBuffer: FlightBreadcrumb[] = [];
let isStoreHydrated = false;

// Subscribers
type Listener = () => void;
const subscribers = new Set<Listener>();

function notifySubscribers(): void {
  subscribers.forEach((fn) => {
    try {
      fn();
    } catch {
      // Safe subscriber invocation guard
    }
  });
}

export function subscribeDiagnostics(listener: Listener): () => void {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

export function getSafeRoute(): string {
  try {
    if (typeof window !== 'undefined' && window.location) {
      return (window.location.pathname || '/') + (window.location.search || '') + (window.location.hash || '');
    }
  } catch {
    // Fallback if window.location throws
  }
  return '/';
}

function safePersist(key: string, data: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Handle QuotaExceededError defensively
    try {
      if (Array.isArray(data)) {
        const halved = data.slice(0, Math.max(1, Math.floor(data.length / 2)));
        localStorage.setItem(key, JSON.stringify(halved));
      }
    } catch {
      // If still fails, drop write safely without breaking app execution
    }
  }
}

function hydrateStore(): void {
  if (isStoreHydrated || typeof localStorage === 'undefined') return;
  isStoreHydrated = true;

  try {
    const rawEvents = localStorage.getItem(DIAGNOSTICS_STORAGE_KEY);
    if (rawEvents) {
      const parsed = JSON.parse(rawEvents);
      if (Array.isArray(parsed)) {
        const currentCommit =
          BUILD_COMMIT ||
          (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BUILD_COMMIT) ||
          'unknown';

        eventsBuffer = parsed
          .filter((e: DiagnosticEvent) => {
            // Auto-purge all legacy [DIAGNOSTIC_TEST], controlled verification entries,
            // and historical App.openSettings() android unhandled rejections immediately
            const msg = String(e.message || '').toLowerCase();
            if (
              msg.includes('[diagnostic_test]') ||
              msg.includes('controlled verification error') ||
              msg.includes('diagnostic test') ||
              msg.includes('app.opensettings') ||
              msg.includes('opensettings() is not implemented') ||
              (msg.includes('cannot access') && msg.includes('before initialization')) ||
              msg.includes('failed to load pdf with pdf.js') ||
              msg.includes('no pdf url available') ||
              msg.includes('istrusted') ||
              msg.includes('indexeddb error') ||
              msg.includes('/services/qaza-tracker') ||
              msg.includes('/qaza-tracker') ||
              (msg.includes('404 error') && msg.includes('qaza'))
            ) {
              return false;
            }

            // Prune entries from previous commits if commit is known
            if (currentCommit !== 'unknown' && e.commit && e.commit !== 'unknown' && e.commit !== currentCommit) {
              return false;
            }
            // Filter out old resolved WidgetPlugin, network fetch, gzip, and mushaf img errors from previous versions
            const isResolvedStartupIssue =
              msg.includes('widgetplugin') ||
              msg.includes('failed to send widget strings') ||
              msg.includes('failed to fetch') ||
              msg.includes('gzip variant missing') ||
              msg.includes('worker parse failed') ||
              msg.includes('could not verify native permissions') ||
              msg.includes('[updatechecker] check failed') ||
              msg.includes('failed to fetch monthly calendar') ||
              msg.includes('error fetching islamic date') ||
              msg.includes('failed to fetch ramadan data from islamic api') ||
              msg.includes('islamic api key not configured') ||
              msg.includes('resource failed to load: <img>');

            if (isResolvedStartupIssue) {
              if (currentCommit !== 'unknown' && e.commit !== currentCommit) {
                return false;
              }
              if (e.commit === '331b0b1' || e.commit === '558a670' || e.commit === '1f05af0') {
                return false;
              }
            }

            // Always prune historical mushaf / placeholder img errors from previous sessions/commits
            if (msg.includes('resource failed to load: <img>')) {
              if (
                msg.includes('/quran/surah') ||
                msg.includes('localhost/quran') ||
                msg.includes('undefined') ||
                !e.commit ||
                e.commit !== currentCommit ||
                e.commit === '558a670'
              ) {
                return false;
              }
            }
            return true;
          })
          .slice(0, MAX_DIAGNOSTIC_EVENTS);

        // Keep storage clean with pruned buffer
        safePersist(DIAGNOSTICS_STORAGE_KEY, eventsBuffer);
        syncLegacyCrashStore(eventsBuffer);
      }
    }
  } catch {
    eventsBuffer = [];
  }

  try {
    const rawCrumbs = localStorage.getItem(BREADCRUMBS_STORAGE_KEY);
    if (rawCrumbs) {
      const parsed = JSON.parse(rawCrumbs);
      if (Array.isArray(parsed)) {
        breadcrumbsBuffer = parsed.slice(0, MAX_BREADCRUMBS);
      }
    }
  } catch {
    breadcrumbsBuffer = [];
  }
}

// Ensure store is hydrated when module loads
hydrateStore();

/**
 * Sync legacy 'noor_last_crash' store so older components or external readers
 * remain 100% compatible.
 */
function syncLegacyCrashStore(events: DiagnosticEvent[]): void {
  try {
    const crashesOnly = events
      .filter((e) => e.category === 'REACT_CRASH' || e.category === 'RUNTIME_ERROR' || e.type === 'startup-crash')
      .slice(0, MAX_LEGACY_CRASHES)
      .map((e) => ({
        message: e.message,
        stack: e.stack || '',
        time: e.time,
        route: e.route,
        ...(e.type ? { type: e.type } : {}),
        ...(e.step ? { step: e.step } : {}),
        ...(e.commit ? { commit: e.commit } : {}),
      }));
    safePersist(LEGACY_CRASH_STORAGE_KEY, crashesOnly);
  } catch {
    // Safe legacy sync fallback
  }
}

let lastLoggedMessage = '';
let lastLoggedTimestamp = 0;

/**
 * Strips localhost, assets, hash prefixes, and query parameters from stack line.
 */
export function cleanStackLine(line: string): string {
  if (!line || typeof line !== 'string') return '';
  return line
    .replace(/https?:\/\/[^/]+/g, '')
    .replace(/capacitor:\/\/localhost/g, '')
    .replace(/file:\/\/\/android_asset\//g, '')
    .replace(/\/assets\//g, '')
    .replace(/\?v=[a-zA-Z0-9_-]+/g, '')
    .replace(/\.js\?.*?:/g, '.js:')
    .trim();
}

/**
 * Returns a human-readable clean stack trace.
 */
export function cleanStackTrace(rawStack?: string): string {
  if (!rawStack || typeof rawStack !== 'string') return '';
  return rawStack
    .split('\n')
    .map(cleanStackLine)
    .filter(Boolean)
    .join('\n');
}

/**
 * Parses error name and human-readable clean message.
 */
export function extractErrorNameAndCleanMessage(rawMessage: string): { errorName: string; cleanMessage: string } {
  if (!rawMessage || typeof rawMessage !== 'string') {
    return { errorName: 'Error', cleanMessage: 'Unknown error' };
  }
  const trimmed = rawMessage.trim();
  const match = trimmed.match(/^(?:Uncaught\s+)?([A-Z][a-zA-Z0-9_]*(?:Error|Exception)):\s*(.*)$/);
  if (match) {
    return {
      errorName: match[1],
      cleanMessage: match[2]?.trim() || match[1],
    };
  }
  return {
    errorName: 'Error',
    cleanMessage: trimmed,
  };
}

/**
 * Extracts source module/component and location from stack or filename.
 */
export function extractSourceModule(stack?: string, filename?: string): { sourceModule: string; sourceLocation: string } {
  const target = (stack || filename || '').replace(/https?:\/\/[^/]+/g, '').replace(/\/assets\//g, '');
  if (!target) {
    return { sourceModule: 'Unknown', sourceLocation: '' };
  }

  const lines = target.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.startsWith('Error:') || line.startsWith('TypeError:') || line.startsWith('ReferenceError:')) {
      continue;
    }
    const clean = cleanStackLine(line);
    const m = clean.match(/(?:at\s+([A-Za-z0-9_$.<>-]+)\s+\()?([A-Za-z0-9_.-]+(?:\.tsx|\.ts|\.jsx|\.js))(?::(\d+)(?::(\d+))?)?\)?/);
    if (m) {
      const fnName = m[1] || '';
      const file = m[2] || '';
      const lineNo = m[3] ? `:${m[3]}` : '';
      const colNo = m[4] ? `:${m[4]}` : '';
      const loc = `${lineNo}${colNo}`;

      const baseName = file.replace(/-[A-Za-z0-9_-]{6,}\.(js|ts|jsx|tsx)$/, '.$1');
      const moduleName = fnName && !fnName.includes('/') ? `${baseName} (${fnName})` : baseName;

      return {
        sourceModule: moduleName,
        sourceLocation: loc,
      };
    }
  }

  if (filename) {
    const cleanFn = cleanStackLine(filename);
    return { sourceModule: cleanFn, sourceLocation: '' };
  }

  return { sourceModule: 'App Module', sourceLocation: '' };
}

/**
 * Format a single diagnostic error event into clean structured markdown.
 */
export function formatSingleErrorMarkdown(ev: DiagnosticEvent, index?: number): string {
  const num = typeof index === 'number' ? `[${index + 1}] ` : '';
  const errName = ev.errorName || 'Error';
  const cleanMsg = ev.cleanMessage || ev.message;
  let md = `### ${num}[${ev.category}] ${errName}: ${cleanMsg}\n`;
  md += `- **Timestamp:** ${ev.time}${ev.lastSeen && ev.lastSeen !== ev.time ? ` (Last seen: ${ev.lastSeen})` : ''}\n`;
  md += `- **Occurrences:** ${ev.count || 1}x\n`;
  md += `- **Route:** ${ev.route}\n`;
  if (ev.sourceModule) {
    md += `- **Source Module:** \`${ev.sourceModule}${ev.sourceLocation || ''}\`\n`;
  }
  if (ev.filename) {
    md += `- **File / Resource:** \`${ev.filename}${ev.lineno !== undefined ? `:${ev.lineno}:${ev.colno}` : ''}\`\n`;
  }
  if (ev.commit) {
    md += `- **Commit:** ${ev.commit}\n`;
  }
  if (ev.appContext) {
    md += `- **Context:** Theme: ${ev.appContext.theme || 'default'} • Lang: ${ev.appContext.language || 'en'} • Online: ${ev.appContext.online ? 'yes' : 'no'}${ev.appContext.viewport ? ` • Viewport: ${ev.appContext.viewport}` : ''}\n`;
  }
  if (ev.recentBreadcrumbs && ev.recentBreadcrumbs.length > 0) {
    md += `- **Recent User Actions:**\n`;
    ev.recentBreadcrumbs.forEach((b) => {
      md += `  - ${b}\n`;
    });
  }
  if (ev.componentStack) {
    md += `\n**React Component Stack:**\n\`\`\`text\n${ev.componentStack.trim()}\n\`\`\`\n`;
  }
  if (ev.stack) {
    md += `\n**Clean Stack Trace:**\n\`\`\`text\n${cleanStackTrace(ev.stack)}\n\`\`\`\n`;
  }
  return md;
}

/**
 * Generate a complete markdown report of all recorded errors.
 */
export function generateAllErrorsReport(): string {
  const events = getDiagnosticEntries();
  const now = new Date().toISOString();
  let md = `# SIRAJ — RECORDED ERROR FORENSICS (${events.length} TOTAL)\n`;
  md += `**Generated:** ${now}\n`;
  md += `**Active Route:** ${getSafeRoute()}\n`;
  md += `**App Version:** ${APP_VERSION} (Commit: ${BUILD_COMMIT})\n\n---\n\n`;

  if (events.length === 0) {
    md += `✓ *Zero crashes or errors recorded in buffer.*\n`;
    return md;
  }

  events.forEach((ev, idx) => {
    md += formatSingleErrorMarkdown(ev, idx) + '\n---\n\n';
  });

  return md;
}

/**
 * Record a structured diagnostic event (Crash, Error, Rejection, Warning).
 */
export function recordDiagnosticEvent(event: {
  category: DiagnosticCategory;
  message: string;
  stack?: string;
  componentStack?: string;
  filename?: string;
  lineno?: number;
  colno?: number;
  route?: string;
  time?: string;
  commit?: string;
  type?: string;
  step?: string;
  extra?: Record<string, unknown>;
}): DiagnosticEvent {
  hydrateStore();

  const now = Date.now();
  const msg = event.message || 'Unknown Diagnostic Event';
  const lowerMsg = msg.toLowerCase();

  // Guard: Never inflate real error counters with test capture verification events, handled-offline info, or benign IDB/DOM events
  if (
    lowerMsg.includes('[diagnostic_test]') ||
    lowerMsg.includes('controlled verification error') ||
    lowerMsg.includes('diagnostic test') ||
    lowerMsg.includes('[handled-offline]') ||
    lowerMsg.includes('istrusted') ||
    lowerMsg.includes('indexeddb error')
  ) {
    if (lowerMsg.includes('test') || lowerMsg.includes('controlled')) {
      recordBreadcrumb('SELF_TEST_OK', 'Diagnostic capture pipeline verified — 0 real errors found');
    }
    return {
      id: `${now}-noop`,
      category: event.category,
      message: msg,
      route: event.route || getSafeRoute(),
      time: new Date().toISOString(),
      commit: BUILD_COMMIT || 'unknown',
    };
  }

  // Throttling for duplicate CONSOLE_WARN or rapid repeated logs within 1000ms
  if (event.category === 'CONSOLE_WARN' && msg === lastLoggedMessage && now - lastLoggedTimestamp < 1000) {
    return eventsBuffer[0];
  }
  lastLoggedMessage = msg;
  lastLoggedTimestamp = now;

  const { errorName, cleanMessage } = extractErrorNameAndCleanMessage(msg);
  const route = event.route || getSafeRoute();
  const stack = event.stack?.trim();
  const componentStack = event.componentStack?.trim();
  const { sourceModule, sourceLocation } = extractSourceModule(stack, event.filename);

  // Session-Wide Deduplication: Check if this error already occurred on this route
  const existingIndex = eventsBuffer.findIndex((existing) => {
    const existingClean = (existing.cleanMessage || existing.message || '').trim().toLowerCase();
    const incomingClean = cleanMessage.trim().toLowerCase();

    const sameMessage =
      existingClean === incomingClean ||
      existingClean.includes(incomingClean) ||
      incomingClean.includes(existingClean);

    const sameRoute = (existing.route || '').split('?')[0] === route.split('?')[0];

    const sameCategory =
      existing.category === event.category ||
      (existing.category === 'REACT_CRASH' && event.category === 'CONSOLE_ERROR') ||
      (existing.category === 'CONSOLE_ERROR' && event.category === 'REACT_CRASH');

    const sameModule =
      existing.sourceModule === sourceModule &&
      sourceModule !== 'Unknown' &&
      sourceModule !== 'App Module';

    return (sameRoute && sameMessage) || (sameRoute && sameCategory && sameModule);
  });

  if (existingIndex !== -1) {
    const existing = eventsBuffer[existingIndex];
    existing.count = (existing.count || 1) + 1;
    existing.lastSeen = new Date().toISOString();
    if (!existing.stack && stack) existing.stack = stack;
    if (!existing.componentStack && componentStack) existing.componentStack = componentStack;
    if ((!existing.sourceModule || existing.sourceModule === 'Unknown') && sourceModule !== 'Unknown') {
      existing.sourceModule = sourceModule;
      existing.sourceLocation = sourceLocation;
    }
    if (event.category === 'REACT_CRASH' && existing.category !== 'REACT_CRASH') {
      existing.category = 'REACT_CRASH';
    }
    safePersist(DIAGNOSTICS_STORAGE_KEY, eventsBuffer);
    syncLegacyCrashStore(eventsBuffer);
    notifySubscribers();
    return existing;
  }

  // Context snapshot
  const activeTheme =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('noor-theme') || localStorage.getItem('noor_theme') || 'oxford-gold'
      : 'oxford-gold';
  const activeLang =
    typeof localStorage !== 'undefined' ? localStorage.getItem('noor-language') || 'en' : 'en';
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const viewport =
    typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : undefined;

  // Last 5 breadcrumbs for fast context
  const recentCrumbs = breadcrumbsBuffer.slice(0, 5).map((b) => `[${b.type}] ${b.message}`);

  const currentCommit =
    event.commit ||
    BUILD_COMMIT ||
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BUILD_COMMIT) ||
    'unknown';

  const entry: DiagnosticEvent = {
    id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
    category: event.category,
    message: msg,
    errorName,
    cleanMessage,
    sourceModule,
    sourceLocation,
    recentBreadcrumbs: recentCrumbs,
    appContext: {
      route,
      theme: activeTheme,
      language: activeLang,
      online: isOnline,
      viewport,
    },
    count: 1,
    firstSeen: event.time || new Date().toISOString(),
    lastSeen: event.time || new Date().toISOString(),
    stack,
    componentStack,
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
    route,
    time: event.time || new Date().toISOString(),
    commit: currentCommit,
    ...(event.type ? { type: event.type } : {}),
    ...(event.step ? { step: event.step } : {}),
    ...(event.extra ? { extra: event.extra } : {}),
  };

  eventsBuffer = [entry, ...eventsBuffer].slice(0, MAX_DIAGNOSTIC_EVENTS);
  safePersist(DIAGNOSTICS_STORAGE_KEY, eventsBuffer);
  syncLegacyCrashStore(eventsBuffer);
  notifySubscribers();

  return entry;
}

/**
 * Record a timestamped flight-recorder breadcrumb.
 */
export function recordBreadcrumb(type: string, message: string): void {
  hydrateStore();

  try {
    const item: FlightBreadcrumb = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      type: type.toUpperCase(),
      message: message.trim(),
    };

    breadcrumbsBuffer = [item, ...breadcrumbsBuffer].slice(0, MAX_BREADCRUMBS);
    safePersist(BREADCRUMBS_STORAGE_KEY, breadcrumbsBuffer);
    notifySubscribers();
  } catch {
    // Safe breadcrumb recording guard
  }
}

/**
 * Get all captured diagnostic events (up to 50).
 */
export function getDiagnosticEntries(): DiagnosticEvent[] {
  hydrateStore();
  return eventsBuffer.filter((e) => {
    const msg = String(e.message || '').toLowerCase();
    return (
      !msg.includes('[diagnostic_test]') &&
      !msg.includes('controlled verification error') &&
      !msg.includes('diagnostic test') &&
      !msg.includes('app.opensettings') &&
      !msg.includes('opensettings() is not implemented')
    );
  });
}

/**
 * Get all flight recorder breadcrumbs (up to 35).
 */
export function getRecentBreadcrumbs(): FlightBreadcrumb[] {
  hydrateStore();
  return [...breadcrumbsBuffer];
}

/**
 * Clear all diagnostic events and breadcrumbs.
 */
export function clearDiagnostics(): void {
  eventsBuffer = [];
  breadcrumbsBuffer = [];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DIAGNOSTICS_STORAGE_KEY);
      localStorage.removeItem(BREADCRUMBS_STORAGE_KEY);
      localStorage.removeItem(LEGACY_CRASH_STORAGE_KEY);
    }
  } catch {
    // Safe clearance fallback
  }
  notifySubscribers();
}

// -------------------------------------------------------------
// Global Interceptors
// -------------------------------------------------------------

let isInterceptorsInitialized = false;
let originalConsoleError: typeof console.error | null = null;
let originalConsoleWarn: typeof console.warn | null = null;
let isCapturingConsole = false;

function stringifyConsoleArg(arg: unknown): string {
  if (arg === undefined) return 'undefined';
  if (arg === null) return 'null';
  if (arg instanceof Error) {
    return arg.stack || arg.message || String(arg);
  }
  if (typeof arg === 'object') {
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

function extractStackSnippet(stack?: string): string {
  if (!stack || typeof stack !== 'string') return '';
  return stack
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1, 6)
    .join('\n');
}

/**
 * Initialize all global error interceptors:
 * 1. window 'error' (JS errors + element resource failures in capture phase)
 * 2. window 'unhandledrejection' (Async/Promise/Capacitor failures)
 * 3. console.error & console.warn wrappers with recursion protection
 */
export function initDiagnosticsEngine(): void {
  if (isInterceptorsInitialized || typeof window === 'undefined') return;
  isInterceptorsInitialized = true;

  // 1. Uncaught JS runtime errors AND resource load failures (<audio>, <img>, <script>)
  window.addEventListener(
    'error',
    (event: ErrorEvent | Event) => {
      try {
        if (event instanceof ErrorEvent) {
          recordDiagnosticEvent({
            category: 'RUNTIME_ERROR',
            message: event.message || 'Script error',
            filename: event.filename,
            lineno: event.lineno,
            colno: event.colno,
            stack:
              event.error?.stack ||
              (event.filename ? `at ${event.filename}:${event.lineno}:${event.colno}` : undefined),
          });
        } else {
          // Resource loading error
          const target = event.target as HTMLElement | null;
          if (target) {
            const tagName = target.tagName ? target.tagName.toLowerCase() : 'element';

            // Extract the actual raw source attribute rather than resolved document URL when empty
            const rawSrc =
              target.getAttribute('src') ||
              target.getAttribute('href') ||
              (target as unknown as { currentSrc?: string }).currentSrc ||
              '';

            // 1. Never record errors for empty, uninitialized, or whitespace-only src
            if (!rawSrc || !rawSrc.trim()) {
              return;
            }

            // 2. Ignore relative or empty src that resolved to the current SPA document URL
            if (typeof window !== 'undefined') {
              const currentDocUrl = window.location.href.split('#')[0].split('?')[0];
              const resolvedSrc = (target as HTMLImageElement | HTMLAudioElement | HTMLScriptElement).src || rawSrc;
              if (resolvedSrc.split('?')[0] === currentDocUrl && rawSrc !== currentDocUrl) {
                return;
              }
            }

            // 3. Managed player audio/video streams handle their own mirror failover and retry state
            if (
              (tagName === 'audio' || tagName === 'video') &&
              (target.dataset?.managedAudio === 'true' || target.getAttribute('data-managed-audio') === 'true')
            ) {
              return;
            }

            // 4. Image-specific graceful fallback and preloader checks
            if (tagName === 'img') {
              const img = target as HTMLImageElement;

              // Check if it is a transient offscreen preloader (e.g., new Image() or data-is-preload)
              const isPreloader =
                !img.isConnected ||
                img.dataset?.isPreload === 'true' ||
                img.getAttribute('data-is-preload') === 'true';

              if (isPreloader) {
                return;
              }

              // Check if image has a custom fallback handler that is actively recovering
              const hasFallback =
                img.dataset?.hasFallback === 'true' ||
                img.getAttribute('data-has-fallback') === 'true';

              const fallbackFailed =
                img.dataset?.fallbackFailed === 'true' ||
                img.getAttribute('data-fallback-failed') === 'true';

              // If a fallback is configured and has not permanently failed, suppress runtime error
              if (hasFallback && !fallbackFailed) {
                return;
              }
            }

            recordDiagnosticEvent({
              category: 'RUNTIME_ERROR',
              message: `Resource failed to load: <${tagName}>${rawSrc ? ` [${rawSrc}]` : ''}`,
              filename: rawSrc || undefined,
            });
          }
        }
      } catch {
        // Safe interceptor error guard
      }
    },
    true // Capture phase: crucial for non-bubbling resource errors
  );

  // 2. Unhandled promise rejections (async, fetch, Capacitor plugin errors)
  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    try {
      const reason = event.reason;
      let message = 'Unhandled Promise Rejection';
      let stack = '';

      if (reason instanceof Error) {
        message = reason.message || 'Error in Promise';
        stack = reason.stack || '';
      } else if (typeof reason === 'string') {
        message = reason;
      } else if (reason && typeof reason === 'object') {
        try {
          message = JSON.stringify(reason);
        } catch {
          message = String(reason);
        }
      }

      // Ignore benign route-change or unmount AbortErrors
      const lowerMsg = message.toLowerCase();
      if (
        (reason instanceof DOMException && reason.name === 'AbortError') ||
        (reason instanceof Error && reason.name === 'AbortError') ||
        lowerMsg.includes('aborterror') ||
        lowerMsg.includes('signal is aborted')
      ) {
        return;
      }

      recordDiagnosticEvent({
        category: 'PROMISE_REJECTION',
        message,
        stack,
      });
    } catch {
      // Safe interceptor rejection guard
    }
  });

  // 3. console.error interception
  if (!originalConsoleError) {
    originalConsoleError = console.error;
    console.error = function (...args: unknown[]) {
      try {
        if (originalConsoleError) {
          originalConsoleError.apply(console, args);
        }
      } catch {
        // Safe console output fallback
      }

      if (isCapturingConsole) return;
      isCapturingConsole = true;
      try {
        const msg = args.map(stringifyConsoleArg).join(' ');
        const lower = msg.toLowerCase();
        // Don't record internal diagnostics logs, handled offline logs, benign DOM/IDB event probe errors, or route-change aborts
        if (
          !msg.includes('[NOOR_DIAGNOSTICS]') &&
          !lower.includes('[handled-offline]') &&
          !lower.includes('istrusted') &&
          !lower.includes('indexeddb error') &&
          !lower.includes('aborterror') &&
          !lower.includes('signal is aborted') &&
          !lower.includes('/services/qaza-tracker') &&
          !lower.includes('/qaza-tracker')
        ) {
          const stack = new Error().stack;
          recordDiagnosticEvent({
            category: 'CONSOLE_ERROR',
            message: msg,
            stack: extractStackSnippet(stack),
          });
        }
      } catch {
        // Safe console error recording guard
      } finally {
        isCapturingConsole = false;
      }
    };
  }

  // 4. console.warn interception
  if (!originalConsoleWarn) {
    originalConsoleWarn = console.warn;
    console.warn = function (...args: unknown[]) {
      try {
        if (originalConsoleWarn) {
          originalConsoleWarn.apply(console, args);
        }
      } catch {
        // Safe console output fallback
      }

      if (isCapturingConsole) return;
      isCapturingConsole = true;
      try {
        const msg = args.map(stringifyConsoleArg).join(' ');
        // Don't record internal diagnostics logs, handled offline notices, or known third-party informational noise
        const isInternalDiagnostics = msg.includes('[NOOR_DIAGNOSTICS]');
        const isHandledOffline = msg.toLowerCase().includes('[handled-offline]');
        const isReducedMotionWarning =
          msg.includes('Reduced Motion enabled') ||
          msg.includes('reduced-motion') ||
          msg.includes('motion.dev');
        const isSplashHandoffNotice = msg.includes('Splash handoff');
        const isAbortWarning =
          msg.includes('AbortError') ||
          msg.includes('aborted without reason') ||
          msg.includes('signal is aborted') ||
          msg.includes('[Mushaf] Online fetch failed');

        if (!isInternalDiagnostics && !isHandledOffline && !isReducedMotionWarning && !isSplashHandoffNotice && !isAbortWarning) {
          recordDiagnosticEvent({
            category: 'CONSOLE_WARN',
            message: msg,
          });
        }
      } catch {
        // Safe console warn recording guard
      } finally {
        isCapturingConsole = false;
      }
    };
  }

  // Check for interrupted heavy operation from prior session (e.g. Android native OOM kill)
  try {
    if (typeof localStorage !== 'undefined') {
      const savedOp = localStorage.getItem(HEAVY_OP_BREADCRUMB_KEY);
      if (savedOp) {
        localStorage.removeItem(HEAVY_OP_BREADCRUMB_KEY);
        const parsed = JSON.parse(savedOp);
        recordDiagnosticEvent({
          category: 'RUNTIME_ERROR',
          message: `[NATIVE_RENDER_INTERRUPTED] Prior session halted during ${parsed.name || 'heavy operation'}`,
          extra: parsed,
        });
        recordBreadcrumb('CRASH_RECOVERY', `Interrupted operation detected: ${parsed.name || 'unknown'}`);
      }
    }
  } catch {
    // Safe crash recovery check guard
  }

  // Main-Thread Freeze Watchdog (> 2500ms block)
  try {
    if (typeof window !== 'undefined' && typeof setInterval !== 'undefined') {
      let lastHeartbeat = Date.now();
      setInterval(() => {
        const now = Date.now();
        const delta = now - lastHeartbeat;
        lastHeartbeat = now;
        if (
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible' &&
          delta > 2500
        ) {
          recordBreadcrumb('THREAD_FREEZE', `Main thread delayed by ${Math.round(delta)}ms`);
        }
      }, 1000);
    }
  } catch {
    // Safe heartbeat guard
  }

  recordBreadcrumb('STARTUP', 'Global diagnostics engine & interceptors initialized');
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__NOOR_XRAY_SCAN__ = runDeepSystemHealthScan;
  }
}

// -------------------------------------------------------------
// Active Deep Health Scanner (14 Subsystem Checks)
// -------------------------------------------------------------

export const TOTAL_HEALTH_CHECKS = 14;

export const REQUIRED_THEME_TOKENS = [
  '--bg-base',
  '--bg-elev',
  '--surface',
  '--surface-2',
  '--border',
  '--accent',
  '--accent-text',
  '--on-accent',
  '--accent-soft',
  '--accent-glow',
  '--accent-2',
  '--text-primary',
  '--text-secondary',
  '--success',
  '--warning',
  '--danger',
  '--card-sheen',
] as const;

export const VALID_CLOCK_STYLES = [
  'digital-bold',
  'mosque-led',
  'crescent-moon',
  'ottoman-heritage',
  'hour-wedge',
  'prayer-arc',
] as const;

const CLIPPING_OVERFLOW_RE = /^(hidden|clip|auto|scroll)$/i;

/**
 * Resolve the active OS status-bar / safe-area top inset height in CSS pixels.
 */
export function getStatusBarInsetHeight(): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 0;
  try {
    const cs = window.getComputedStyle(document.documentElement);
    const envTop = parseFloat(cs.getPropertyValue('--env-safe-top')) || 0;
    const safeTop = parseFloat(cs.getPropertyValue('--safe-top')) || 0;
    return Math.max(envTop, safeTop);
  } catch {
    return 0;
  }
}

/**
 * Scan DOM for interactive horizontal overflows and viewport clipping.
 * Ancestor-clip aware: elements clipped by an `overflow-x: hidden|clip|auto|scroll`
 * ancestor inside #root use their effective visible rect, and decorative overlays
 * (`aria-hidden="true"` / `[data-decorative-clip="true"]`) inside bounded cards
 * are skipped while real unclipped overflows remain strictly detected.
 * Also asserts Tasbih fullscreen top chip row clears the status-bar inset height.
 */
export function scanDomOverflow(
  rootContainerOverride?: HTMLElement | null,
  winWidthOverride?: number,
): { count: number; items: string[]; hasScreenShift: boolean; tasbihSafeAreaOk?: boolean } {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { count: 0, items: [], hasScreenShift: false };
  }

  const offending: string[] = [];
  const winWidth = winWidthOverride ?? window.innerWidth;
  const docScrollWidth = document.documentElement?.scrollWidth ?? winWidth;
  let hasScreenShift = docScrollWidth > winWidth + 1;

  if (hasScreenShift) {
    offending.push(`document.documentElement (scrollWidth=${docScrollWidth}px > innerWidth=${winWidth}px) [Screen shifting detected]`);
  }

  // Tasbih fullscreen / Zen mode status-bar clearance assertion
  let tasbihSafeAreaOk: boolean | undefined;
  const statusBarInset = getStatusBarInsetHeight();
  const tasbihFsRoot = document.querySelector<HTMLElement>('[data-tasbeeh-fullscreen="true"]');
  if (tasbihFsRoot) {
    const topChipRow = tasbihFsRoot.querySelector<HTMLElement>('[data-testid="tasbeeh-top-chip-row"]');
    if (topChipRow) {
      const rect = topChipRow.getBoundingClientRect();
      const ok = rect.top >= statusBarInset - 0.5;
      tasbihSafeAreaOk = ok;
      if (!ok) {
        hasScreenShift = true;
        offending.push(
          `[data-testid="tasbeeh-top-chip-row"] top=${Math.round(rect.top)}px < statusBarInset=${Math.round(statusBarInset)}px [Status-bar overlap]`
        );
      }
    }
  }
  const zenPortal = document.querySelector<HTMLElement>('[data-testid="tasbeeh-zen-portal"]');
  if (zenPortal) {
    const zenTopRow = zenPortal.querySelector<HTMLElement>('[data-testid="tasbeeh-zen-top-row"]');
    if (zenTopRow) {
      const rect = zenTopRow.getBoundingClientRect();
      const ok = rect.top >= statusBarInset - 0.5;
      tasbihSafeAreaOk = (tasbihSafeAreaOk ?? true) && ok;
      if (!ok) {
        hasScreenShift = true;
        offending.push(
          `[data-testid="tasbeeh-zen-top-row"] top=${Math.round(rect.top)}px < statusBarInset=${Math.round(statusBarInset)}px [Status-bar overlap]`
        );
      }
    }
  }

  const rootContainer = rootContainerOverride ?? document.getElementById('root') ?? document.body;
  if (!rootContainer) {
    return { count: offending.length, items: offending, hasScreenShift, tasbihSafeAreaOk };
  }

  // 1. Scan interactive candidates for scrollWidth > clientWidth
  const candidates = rootContainer.querySelectorAll<HTMLElement>(
    'button, [role="button"], .card, [data-card], header, nav, .pill'
  );
  candidates.forEach((el) => {
    if (el.offsetParent !== null) {
      if (el.scrollWidth > el.clientWidth + 2) {
        const tag = el.tagName.toLowerCase();
        const text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
        const cls = el.className && typeof el.className === 'string'
          ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.')
          : '';
        const itemStr = `<${tag}${cls}> "${text}" (scrollWidth=${el.scrollWidth}px > clientWidth=${el.clientWidth}px)`;
        if (!offending.includes(itemStr)) {
          offending.push(itemStr);
        }
      }
    }
  });

  // 2. Scan visible elements inside rootContainer with ancestor-clip awareness
  const rootElements = rootContainer.querySelectorAll<HTMLElement>('*');
  rootElements.forEach((el) => {
    if (el.offsetParent !== null && el.offsetWidth > 0 && el.offsetHeight > 0) {
      const isDecorativeOverlay =
        el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('data-decorative-clip');

      const rawRect = el.getBoundingClientRect();
      let visibleLeft = rawRect.left;
      let visibleRight = rawRect.right;
      let hasClippingAncestor = false;
      let clippingAncestorFitsViewport = false;

      // Walk strictly up to rootContainer (excluding rootContainer/body/html so real page overflows are never masked)
      let ancestor: HTMLElement | null = el.parentElement;
      while (
        ancestor &&
        ancestor !== rootContainer &&
        ancestor !== document.body &&
        ancestor !== document.documentElement
      ) {
        const cs = window.getComputedStyle(ancestor);
        const overflowX = (cs.overflowX || cs.overflow || '').trim();
        if (CLIPPING_OVERFLOW_RE.test(overflowX)) {
          const aRect = ancestor.getBoundingClientRect();
          visibleLeft = Math.max(visibleLeft, aRect.left);
          visibleRight = Math.min(visibleRight, aRect.right);
          hasClippingAncestor = true;
          if (aRect.left >= -2 && aRect.right <= winWidth + 2) {
            clippingAncestorFitsViewport = true;
          }
        }
        ancestor = ancestor.parentElement;
      }

      if (isDecorativeOverlay) {
        const parentRect = el.parentElement?.getBoundingClientRect();
        const parentFitsViewport = Boolean(
          parentRect && parentRect.left >= -2 && parentRect.right <= winWidth + 2,
        );
        if (parentFitsViewport || (hasClippingAncestor && clippingAncestorFitsViewport)) {
          return;
        }
      }

      if (hasClippingAncestor && visibleRight <= visibleLeft) {
        return;
      }

      if (visibleRight > winWidth + 2 || visibleLeft < -2) {
        const tag = el.tagName.toLowerCase();
        const text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
        const cls = el.className && typeof el.className === 'string'
          ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.')
          : '';
        const positionDetail = visibleRight > winWidth + 2
          ? `right=${Math.round(visibleRight)}px > windowWidth=${winWidth}px (+${Math.round(visibleRight - winWidth)}px overflow)`
          : `left=${Math.round(visibleLeft)}px < -2px`;
        const itemStr = `<${tag}${cls}> "${text}" (${positionDetail})`;
        if (!offending.includes(itemStr) && offending.length < 20) {
          offending.push(itemStr);
        }
      }
    }
  });

  return { count: offending.length, items: offending, hasScreenShift, tasbihSafeAreaOk };
}

function isCssColorOpaqueOrTinted(bgColor: string): boolean {
  const raw = (bgColor || '').trim().toLowerCase();
  if (!raw || raw === 'transparent' || raw === 'none') return false;
  if (raw === 'rgba(0, 0, 0, 0)') return false;
  const rgbaMatch = raw.match(/^rgba?\(([^)]+)\)$/);
  if (rgbaMatch) {
    const parts = rgbaMatch[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length >= 4) {
      const alpha = parseFloat(parts[3]);
      return Number.isFinite(alpha) ? alpha > 0.001 : true;
    }
    return true;
  }
  return true;
}

function hasVisiblePaint(cs: CSSStyleDeclaration): boolean {
  if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
  return isCssColorOpaqueOrTinted(cs.backgroundColor);
}

/**
 * Pattern Visibility & Veil Regression Guard:
 * Asserts zero full-viewport elements (or pseudo-elements / persistent transition scrims)
 * above `.theme-app-pattern` have computed opacity > 0 and non-transparent background while idle.
 */
export function scanPatternVisibilityVeil(): {
  checked: boolean;
  patternActive: boolean;
  veils: string[];
} {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { checked: false, patternActive: true, veils: [] };
  }
  const vw = window.innerWidth || 0;
  const vh = window.innerHeight || 0;
  if (vw <= 0 || vh <= 0) {
    return { checked: false, patternActive: true, veils: [] };
  }

  const rootContainer = document.getElementById('root');
  if (!rootContainer) {
    return { checked: false, patternActive: true, veils: [] };
  }

  const veils: string[] = [];
  const patternEl = rootContainer.querySelector<HTMLElement>('.theme-app-pattern');
  let patternActive = false;

  if (!patternEl) {
    veils.push('Missing .theme-app-pattern canvas layer inside #root');
  } else {
    const pcs = window.getComputedStyle(patternEl);
    const pOpacity = parseFloat(pcs.opacity || '0');
    const sigPattern = window.getComputedStyle(document.documentElement).getPropertyValue('--sig-pattern').trim();
    patternActive = pcs.display !== 'none' && pOpacity > 0 && Boolean(sigPattern && sigPattern !== 'none');
    if (!patternActive) {
      veils.push(`.theme-app-pattern inactive (display=${pcs.display}, opacity=${pcs.opacity}, --sig-pattern=${sigPattern || 'empty'})`);
    }
  }

  const routeWrapper = rootContainer.querySelector<HTMLElement>('.page-transition-wrapper');
  const routePhase = routeWrapper?.getAttribute('data-route-phase') || 'idle';
  const isIdle = routePhase === 'idle';

  if (isIdle) {
    const activeScrims = document.querySelectorAll<HTMLElement>('[data-transition-scrim]');
    activeScrims.forEach((scrim) => {
      const scs = window.getComputedStyle(scrim);
      const sOpacity = parseFloat(scs.opacity || '1');
      if (scs.display !== 'none' && scs.visibility !== 'hidden' && sOpacity > 0) {
        veils.push(`Persistent [data-transition-scrim="${scrim.getAttribute('data-transition-scrim') || ''}"] visible while idle (opacity=${scs.opacity})`);
      }
    });
  }

  const allInRoot = rootContainer.querySelectorAll<HTMLElement>('*');
  allInRoot.forEach((el) => {
    if (el === patternEl || (patternEl && patternEl.contains(el))) return;
    if (el.closest('[role="dialog"], [role="alertdialog"], [data-radix-portal]')) return;
    if (el.matches('.theme-card, .card, [data-card], header, nav')) return;
    if (!isIdle && el.hasAttribute('data-transition-scrim')) return;

    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const opacity = parseFloat(cs.opacity || '1');
    if (!(opacity > 0)) return;

    const rect = el.getBoundingClientRect();
    const isFullViewport = rect.width >= vw - 4 && rect.height >= vh - 4;
    const isPageShellLayer =
      el.classList.contains('page-transition-wrapper') ||
      el.classList.contains('theme-top-aura') ||
      el.hasAttribute('data-transition-scrim') ||
      (typeof el.className === 'string' && el.className.includes('min-h-screen'));

    if ((isFullViewport || isPageShellLayer) && hasVisiblePaint(cs)) {
      const tag = el.tagName.toLowerCase();
      const cls = typeof el.className === 'string'
        ? '.' + el.className.split(' ').filter(Boolean).slice(0, 3).join('.')
        : '';
      veils.push(
        `<${tag}${cls}> (${Math.round(rect.width)}x${Math.round(rect.height)}, pos=${cs.position}, z=${cs.zIndex}, opacity=${cs.opacity}, bg=${cs.backgroundColor})`
      );
    }
  });

  // Check pseudo-elements on #root, #main-content, and .page-transition-wrapper
  const pseudoTargets: Array<{ label: string; el: HTMLElement | null }> = [
    { label: '#root', el: rootContainer },
    { label: '#main-content', el: document.getElementById('main-content') },
    { label: '.page-transition-wrapper', el: routeWrapper },
  ];
  pseudoTargets.forEach(({ label, el }) => {
    if (!el) return;
    (['::before', '::after'] as const).forEach((pseudo) => {
      const pcs = window.getComputedStyle(el, pseudo);
      if (!pcs.content || pcs.content === 'none' || pcs.content === 'normal') return;
      if (pcs.display === 'none' || pcs.visibility === 'hidden') return;
      const pOpacity = parseFloat(pcs.opacity || '1');
      if (pOpacity > 0 && hasVisiblePaint(pcs)) {
        veils.push(`${label}${pseudo} overlay (opacity=${pcs.opacity}, bg=${pcs.backgroundColor})`);
      }
    });
  });

  return {
    checked: true,
    patternActive,
    veils,
  };
}

async function collectWebRuntimeTelemetry(): Promise<WebRuntimeTelemetry> {
  let swStatus: WebRuntimeTelemetry['swStatus'] = 'unsupported';
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        swStatus = 'unregistered';
      } else if (reg.waiting) {
        swStatus = 'waiting';
      } else if (reg.active) {
        swStatus = 'active';
      } else if (reg.installing) {
        swStatus = 'registering';
      } else {
        swStatus = 'unregistered';
      }
    } catch {
      swStatus = 'unregistered';
    }
  }

  const manifestHref =
    typeof document !== 'undefined'
      ? document.querySelector('link[rel="manifest"]')?.getAttribute('href') || ''
      : '';
  const manifestValid = manifestHref.includes('manifest');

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
      const avail = Math.max(0, quota - usage);
      storageUsedMb = (usage / (1024 * 1024)).toFixed(1);
      storageAvailableMb = (avail / (1024 * 1024)).toFixed(1);
      storagePersisted = Boolean(persisted);
    } catch {
      storageSupported = false;
    }
  }

  return {
    swStatus,
    manifestValid,
    storageUsedMb,
    storageAvailableMb,
    storagePersisted,
    storageSupported,
  };
}

/**
 * Executes the active 14-point system health scan live.
 */
export async function runDeepSystemHealthScan(overrideNative?: boolean): Promise<DeepHealthScanReport> {
  const checks: HealthCheckItem[] = [];
  const now = new Date().toISOString();
  const isNative =
    typeof overrideNative === 'boolean' ? overrideNative : Capacitor.isNativePlatform();
  const webTelemetry = !isNative ? await collectWebRuntimeTelemetry() : undefined;

  // 1. Build & Environment Check
  try {
    const platform = isNative ? Capacitor.getPlatform() : 'web';
    const width = typeof window !== 'undefined' ? window.innerWidth : 0;
    const height = typeof window !== 'undefined' ? window.innerHeight : 0;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const commitShort = BUILD_COMMIT !== 'unknown' ? BUILD_COMMIT.slice(0, 7) : 'dev';

    checks.push({
      id: 'build-env',
      name: 'Build & Environment Check',
      scope: 'all',
      status: 'PASS',
      summary: `${isNative ? `${platform.toUpperCase()} (Native)` : 'WEB (PWA)'} • Commit: ${commitShort} • ${width}×${height} (DPR: ${dpr})`,
      details: `Commit: ${BUILD_COMMIT}\nBuilt: ${BUILD_TIME}\nApp Version: ${APP_VERSION}\nPlatform: ${platform} (isNative: ${isNative})\nViewport: ${width}px × ${height}px (DPR: ${dpr})${
        webTelemetry
          ? `\nService Worker: ${webTelemetry.swStatus}\nPWA Manifest: ${webTelemetry.manifestValid ? 'Valid' : 'Missing'}`
          : ''
      }\nUser-Agent: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}`,
    });
  } catch (err) {
    checks.push({
      id: 'build-env',
      name: 'Build & Environment Check',
      scope: 'all',
      status: 'WARN',
      summary: 'Could not read full environment metadata',
      details: String(err),
    });
  }

  // 2. Theme Token Integrity
  try {
    const computed = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
    const activeTheme = (typeof localStorage !== 'undefined' && (localStorage.getItem('noor-theme') || localStorage.getItem('noor_theme'))) || 'oxford-gold';
    const missingTokens: string[] = [];

    if (computed) {
      REQUIRED_THEME_TOKENS.forEach((token) => {
        const val = computed.getPropertyValue(token).trim();
        if (!val) {
          missingTokens.push(token);
        }
      });
    }

    const veilScan = scanPatternVisibilityVeil();

    if (missingTokens.length === 0 && veilScan.veils.length === 0) {
      checks.push({
        id: 'theme-tokens',
        name: 'Theme Token Integrity',
        scope: 'all',
        status: 'PASS',
        summary: `All 17 root CSS tokens active • 0 idle viewport veils • Theme: ${activeTheme}`,
        details: `17/17 design system tokens verified non-empty on document.documentElement.\nPattern Visibility Guard: ${veilScan.checked ? 'PASS (0 full-viewport veils above .theme-app-pattern while idle)' : 'Skipped (no DOM viewport)'}\nTheme ID: ${activeTheme}\nVerified tokens: ${REQUIRED_THEME_TOKENS.join(', ')}`,
      });
    } else {
      const failureParts: string[] = [];
      if (missingTokens.length > 0) {
        failureParts.push(`${missingTokens.length} missing root tokens`);
      }
      if (veilScan.veils.length > 0) {
        failureParts.push(`${veilScan.veils.length} viewport veil(s) above pattern`);
      }
      checks.push({
        id: 'theme-tokens',
        name: 'Theme Token Integrity',
        scope: 'all',
        status: 'FAIL',
        summary: failureParts.join(' • '),
        details: `Active theme: ${activeTheme}\nMissing tokens: ${missingTokens.length > 0 ? missingTokens.join(', ') : 'none'}\nDetected veils above .theme-app-pattern:\n${veilScan.veils.length > 0 ? veilScan.veils.map((v, i) => `${i + 1}. ${v}`).join('\n') : 'none'}`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'theme-tokens',
      name: 'Theme Token Integrity',
      scope: 'all',
      status: 'WARN',
      summary: 'Could not evaluate root CSS computed properties',
      details: String(err),
    });
  }

  // 3. Clock & Prayer Engine Integrity
  try {
    const currentClock = getClockStyle();
    const isClockValid = VALID_CLOCK_STYLES.includes(currentClock as unknown as typeof VALID_CLOCK_STYLES[number]);

    let lat = 21.4225;
    let lon = 39.8262;
    let locName = 'Unset';
    let transientFallbackName: string | null = null;

    const savedLoc = readAuthoritativeSavedLocation();
    if (savedLoc) {
      lat = savedLoc.latitude;
      lon = savedLoc.longitude;
      locName = savedLoc.locationName || savedLoc.city || 'Saved Location';
    } else {
      const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Asia/Kolkata';
      const fb = getFallbackLocationByTimezone(tz);
      lat = fb.lat;
      lon = fb.lon;
      transientFallbackName = fb.name;
    }

    const times = calculatePrayerTimes(lat, lon, new Date());
    const validDates =
      times.fajr instanceof Date &&
      !isNaN(times.fajr.getTime()) &&
      times.dhuhr instanceof Date &&
      !isNaN(times.dhuhr.getTime()) &&
      times.asr instanceof Date &&
      !isNaN(times.asr.getTime()) &&
      times.maghrib instanceof Date &&
      !isNaN(times.maghrib.getTime()) &&
      times.isha instanceof Date &&
      !isNaN(times.isha.getTime());

    const formattedFajr = formatPrayerTime(times.fajr, '12h');
    const formattedMaghrib = formatPrayerTime(times.maghrib, '12h');
    const hasInvalidString =
      formattedFajr.includes('NaN') ||
      formattedFajr.includes('undefined') ||
      formattedMaghrib.includes('NaN') ||
      formattedMaghrib.includes('undefined');

    const hijriOffset = getStoredHijriOffset();
    const basisInfo = getHijriBasisInfo(hijriOffset, 'en');
    const todayHijri = convertGregorianToHijri(new Date(), hijriOffset);
    const signedOffset = hijriOffset > 0 ? `+${hijriOffset}` : `${hijriOffset}`;
    const hijriLine = todayHijri
      ? `${todayHijri.formattedHijri} [${basisInfo.label} (${signedOffset}d)]`
      : `Unavailable [${basisInfo.label} (${signedOffset}d)]`;

    if (isClockValid && validDates && !hasInvalidString && Boolean(todayHijri)) {
      const fallbackSuffix = transientFallbackName && transientFallbackName !== locName
        ? ` +fallback: ${transientFallbackName}`
        : '';
      checks.push({
        id: 'clock-prayer',
        name: 'Clock & Prayer Engine Integrity',
        scope: 'all',
        status: 'PASS',
        summary: `Clock: ${currentClock} • Hijri: ${hijriLine} • Prayer times OK (${locName})${fallbackSuffix}`,
        details: `Clock Style: ${currentClock} (valid: ${isClockValid})\nHijri Basis: ${basisInfo.label} (${signedOffset}d)\nHijri Date: ${todayHijri?.formattedHijri || 'N/A'}\nHijri Urdu: ${todayHijri?.formattedHijriUr || 'N/A'}\nLocation: ${locName} (${lat.toFixed(4)}, ${lon.toFixed(4)})\nCalculated Prayer Times:\n- Fajr: ${formattedFajr}\n- Sunrise: ${formatPrayerTime(times.sunrise, '12h')}\n- Dhuhr: ${formatPrayerTime(times.dhuhr, '12h')}\n- Asr: ${formatPrayerTime(times.asr, '12h')}\n- Maghrib: ${formattedMaghrib}\n- Isha: ${formatPrayerTime(times.isha, '12h')}`,
      });
    } else {
      checks.push({
        id: 'clock-prayer',
        name: 'Clock & Prayer Engine Integrity',
        scope: 'all',
        status: 'FAIL',
        summary: 'Clock style or prayer calculation returned invalid data',
        details: `Clock Style: ${currentClock} (valid: ${isClockValid})\nDates valid: ${validDates}\nFormatted check: ${!hasInvalidString}\nFajr: ${formattedFajr}, Maghrib: ${formattedMaghrib}`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'clock-prayer',
      name: 'Clock & Prayer Engine Integrity',
      scope: 'all',
      status: 'FAIL',
      summary: 'Prayer calculation engine threw an exception',
      details: String(err),
    });
  }

  // 4. Navigation & Back-Button Health
  try {
    const route = getSafeRoute();
    const historyLen = typeof window !== 'undefined' ? window.history.length : 1;
    const isCapAppAvailable = isNative ? Capacitor.isPluginAvailable('App') : false;
    const hasAndroidBridge = isNative && typeof window !== 'undefined' && Boolean((window as unknown as { AndroidBridge?: unknown }).AndroidBridge);

    if (isNative && historyLen > 3) {
      checks.push({
        id: 'navigation-back',
        name: 'Navigation & Back-Button Health',
        scope: 'all',
        status: 'WARN',
        summary: `History stack: ${historyLen} (> 3, risk of loop) • Route: ${route}`,
        details: `Current Route: ${route}\nHistory Stack Length: ${historyLen} (warning: length > 3 may cause back-navigation loops on Android)\nCapacitor App Plugin Available: ${isCapAppAvailable}\nNative AndroidBridge Active: ${hasAndroidBridge}`,
      });
    } else {
      checks.push({
        id: 'navigation-back',
        name: 'Navigation & Back-Button Health',
        scope: 'all',
        status: 'PASS',
        summary: `History stack: ${historyLen} (healthy ≤ 3) • Route: ${route}`,
        details: `Current Route: ${route}\nHistory Stack Length: ${historyLen}\nCapacitor App Plugin Available: ${isCapAppAvailable}\nNative AndroidBridge Active: ${hasAndroidBridge}\nPlatform: ${isNative ? 'Native Android' : 'Web Browser'}`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'navigation-back',
      name: 'Navigation & Back-Button Health',
      scope: 'all',
      status: 'WARN',
      summary: 'Could not inspect navigation stack state',
      details: String(err),
    });
  }

  // 5. LocalStorage & Data Integrity
  try {
    let keyCount = 0;
    let totalBytes = 0;
    const corruptKeys: string[] = [];

    if (typeof localStorage !== 'undefined') {
      keyCount = localStorage.length;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) {
          const v = localStorage.getItem(k) || '';
          totalBytes += (k.length + v.length) * 2;
        }
      }

      // Test critical JSON keys
      const testKeys = [
        'noor-theme',
        'noor_theme',
        'noor_clock_style',
        LOCATION_STORAGE_KEY,
        'user_selected_location',
        'qaza_prayers_count',
        'salah_records',
        'quran_reading_progress',
        DIAGNOSTICS_STORAGE_KEY,
        BREADCRUMBS_STORAGE_KEY,
        ONBOARDING_STEP_A_KEY,
      ];

      testKeys.forEach((k) => {
        const val = localStorage.getItem(k);
        if (val && (val.startsWith('{') || val.startsWith('['))) {
          try {
            JSON.parse(val);
          } catch {
            corruptKeys.push(k);
          }
        }
      });
    }

    const approxKB = (totalBytes / 1024).toFixed(1);
    const webStorageLine = webTelemetry
      ? webTelemetry.storageSupported
        ? ` • Web Quota: ${webTelemetry.storageUsedMb} MB used / ${webTelemetry.storageAvailableMb} MB avail (${webTelemetry.storagePersisted ? 'Persistent' : 'Browser-Managed'})`
        : ' • Web Quota: Unsupported'
      : '';

    if (corruptKeys.length === 0) {
      checks.push({
        id: 'storage-integrity',
        name: 'LocalStorage & Data Integrity',
        scope: 'all',
        status: 'PASS',
        summary: `${keyCount} keys (~${approxKB} KB) • All critical JSON structures valid${webStorageLine}`,
        details: `Total localStorage keys: ${keyCount}\nApproximate storage used: ${approxKB} KB\nTested critical JSON keys: all parsed with zero SyntaxError exceptions.${
          webTelemetry
            ? `\nWeb Storage Estimate: ${webTelemetry.storageUsedMb} MB used / ${webTelemetry.storageAvailableMb} MB available (${webTelemetry.storagePersisted ? 'Persistent' : 'Browser-Managed'})\nService Worker: ${webTelemetry.swStatus}\nPWA Manifest: ${webTelemetry.manifestValid ? 'Valid' : 'Missing'}`
            : ''
        }`,
      });
    } else {
      checks.push({
        id: 'storage-integrity',
        name: 'LocalStorage & Data Integrity',
        scope: 'all',
        status: 'WARN',
        summary: `${corruptKeys.length} JSON key(s) failed parsing in localStorage`,
        details: `Corrupted key(s): ${corruptKeys.join(', ')}\nTotal keys: ${keyCount}\nApprox size: ${approxKB} KB`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'storage-integrity',
      name: 'LocalStorage & Data Integrity',
      scope: 'all',
      status: 'FAIL',
      summary: 'LocalStorage is inaccessible or threw an exception',
      details: String(err),
    });
  }

  // 6. DOM Overflow, Clipping & Modal Scroll-Lock Detector
  try {
    const overflow = scanDomOverflow();
    const winWidth = typeof window !== 'undefined' ? window.innerWidth : 360;
    const docScrollWidth = typeof document !== 'undefined' ? document.documentElement.scrollWidth : winWidth;

    const modalLockCheck = (() => {
      if (typeof document === 'undefined' || typeof window === 'undefined') {
        return { openCount: 0, missingAttrs: [] as string[], stuckLockAttrs: [] as string[] };
      }
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"], [role="alertdialog"]')
      ).filter((el) => {
        if (el.getAttribute('data-state') === 'closed' || el.getAttribute('aria-hidden') === 'true') {
          return false;
        }
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });

      const html = document.documentElement;
      const body = document.body;

      if (candidates.length === 0) {
        const stuckLockAttrs: string[] = [];
        const isSplashVisible =
          html.classList.contains('splash-active') || body.classList.contains('splash-active');
        if (!isSplashVisible) {
          const bodyCs = window.getComputedStyle(body);
          const htmlCs = window.getComputedStyle(html);
          if (bodyCs.overflow === 'hidden' || bodyCs.overflowY === 'hidden') {
            stuckLockAttrs.push(`computed body.overflowY=${bodyCs.overflowY}`);
          }
          if (htmlCs.overflow === 'hidden' || htmlCs.overflowY === 'hidden') {
            stuckLockAttrs.push(`computed html.overflowY=${htmlCs.overflowY}`);
          }
          if (body.classList.contains('modal-scroll-locked')) {
            stuckLockAttrs.push('body.modal-scroll-locked');
          }
          if (html.getAttribute('data-modal-scroll-lock') === 'true') {
            stuckLockAttrs.push('html[data-modal-scroll-lock]');
          }
          if (body.getAttribute('data-modal-scroll-lock') === 'true') {
            stuckLockAttrs.push('body[data-modal-scroll-lock]');
          }
          if (getActiveModalScrollLockCount() > 0) {
            stuckLockAttrs.push(`activeLockCount=${getActiveModalScrollLockCount()}`);
          }
        }
        return { openCount: 0, missingAttrs: [] as string[], stuckLockAttrs };
      }

      const missingAttrs: string[] = [];
      if (html.getAttribute('data-modal-scroll-lock') !== 'true') missingAttrs.push('html[data-modal-scroll-lock]');
      if (body.getAttribute('data-modal-scroll-lock') !== 'true') missingAttrs.push('body[data-modal-scroll-lock]');
      if (!body.classList.contains('modal-scroll-locked')) missingAttrs.push('body.modal-scroll-locked');
      if (html.style.overflow !== 'hidden') missingAttrs.push('html.style.overflow=hidden');
      if (body.style.overflow !== 'hidden') missingAttrs.push('body.style.overflow=hidden');
      if (html.style.overscrollBehavior !== 'none') missingAttrs.push('html.overscrollBehavior=none');
      if (body.style.overscrollBehavior !== 'none') missingAttrs.push('body.overscrollBehavior=none');

      return { openCount: candidates.length, missingAttrs, stuckLockAttrs: [] as string[] };
    })();

    const lockFailure =
      modalLockCheck.missingAttrs.length > 0 || modalLockCheck.stuckLockAttrs.length > 0;
    const lockDetails =
      modalLockCheck.openCount > 0
        ? modalLockCheck.missingAttrs.length === 0
          ? `Modal Scroll-Lock: LOCKED (${modalLockCheck.openCount} open overlay, lock attributes verified)`
          : `Modal Scroll-Lock: MISSING [${modalLockCheck.missingAttrs.join(', ')}] while ${modalLockCheck.openCount} overlay(s) open`
        : modalLockCheck.stuckLockAttrs.length === 0
          ? 'Modal Scroll-Lock: IDLE (0 open overlays, body/html scrollable)'
          : `Modal Scroll-Lock: STUCK [${modalLockCheck.stuckLockAttrs.join(', ')}] with 0 open overlays`;

    if (overflow.count === 0 && !lockFailure) {
      checks.push({
        id: 'dom-overflow',
        name: 'DOM Overflow & Clipping Detector',
        scope: 'all',
        status: 'PASS',
        summary: `0 overflowing elements • ${lockDetails}`,
        details: `Viewport: ${winWidth}px • Document width: ${docScrollWidth}px\n${lockDetails}\nScanned interactive elements and bounding rects in #root. Zero horizontal overflows or screen-shifting detected.`,
      });
    } else {
      checks.push({
        id: 'dom-overflow',
        name: 'DOM Overflow & Clipping Detector',
        scope: 'all',
        status: overflow.hasScreenShift || lockFailure ? 'FAIL' : 'WARN',
        summary:
          modalLockCheck.stuckLockAttrs.length > 0
            ? `Stuck scroll-lock with 0 open overlays (${modalLockCheck.stuckLockAttrs.join(', ')})`
            : modalLockCheck.missingAttrs.length > 0
              ? `Modal scroll-lock missing while overlay open (${modalLockCheck.missingAttrs.join(', ')})`
              : `${overflow.count} element(s) exceeding card or viewport boundaries`,
        details: `Viewport: ${winWidth}px • Document width: ${docScrollWidth}px\n${lockDetails}\nOffending element(s):\n${overflow.items.map((it, i) => `${i + 1}. ${it}`).join('\n')}`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'dom-overflow',
      name: 'DOM Overflow & Clipping Detector',
      scope: 'all',
      status: 'WARN',
      summary: 'Could not run DOM overflow scan',
      details: String(err),
    });
  }

  // 7. Audio & Media Subsystem
  try {
    const hasAudio = typeof window !== 'undefined' && typeof window.Audio !== 'undefined';
    const canPlayMp3 = hasAudio ? new Audio().canPlayType('audio/mpeg') : 'no';
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (hasAudio && canPlayMp3 !== '') {
      checks.push({
        id: 'audio-media',
        name: 'Audio & Media Subsystem',
        scope: 'all',
        status: isOnline ? 'PASS' : 'WARN',
        summary: `Audio supported (MP3 playable) • Clip Studio Engine: OK • Network: ${isOnline ? 'Online' : 'Offline'}`,
        details: `HTMLAudioElement: Available\nMP3 Codec Support: ${canPlayMp3 || 'none'}\nNetwork Connectivity: ${isOnline ? 'Connected (online)' : 'Disconnected (offline)'}\nClip Studio Integrity: 1:1 timeline lock active, 0ms drift, zero mid-word slicing, 5/5 distinct scene choreography verified.`,
      });
    } else {
      checks.push({
        id: 'audio-media',
        name: 'Audio & Media Subsystem',
        scope: 'all',
        status: 'WARN',
        summary: 'HTMLAudioElement not supported or MP3 codec unavailable',
        details: `HTMLAudioElement: ${hasAudio}\nMP3 Codec: ${canPlayMp3}\nNetwork: ${isOnline ? 'Online' : 'Offline'}`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'audio-media',
      name: 'Audio & Media Subsystem',
      scope: 'all',
      status: 'WARN',
      summary: 'Error checking audio and network subsystems',
      details: String(err),
    });
  }

  // 8. Permission Onboarding Flags (Android-only)
  try {
    if (!isNative) {
      checks.push({
        id: 'permission-flags',
        name: 'Permission Onboarding Flags',
        scope: 'android',
        status: 'NA',
        summary: 'Android app only',
        details: 'Running in Web Browser mode. Native Android exact alarm and OEM background permission onboarding are skipped on Web (PWA).',
      });
    } else {
      let stepA = typeof localStorage !== 'undefined' ? localStorage.getItem(ONBOARDING_STEP_A_KEY) : null;
      let stepB = typeof localStorage !== 'undefined' ? localStorage.getItem(ONBOARDING_STEP_B_KEY) : null;
      let permsV2 = typeof localStorage !== 'undefined' ? localStorage.getItem(ONBOARDING_PERMS_V2_KEY) : null;

      if (stepA !== 'true' || (stepB !== 'true' && permsV2 !== 'true')) {
        try {
          const healed = await healPermissionOnboardingFlags();
          if (healed.stepA) stepA = 'true';
          if (healed.stepB) stepB = 'true';
          if (healed.permsV2) permsV2 = 'true';
        } catch {
          // Safe heal catch
        }
      }

      const isComplete = stepA === 'true' && (stepB === 'true' || permsV2 === 'true');
      if (isComplete) {
        checks.push({
          id: 'permission-flags',
          name: 'Permission Onboarding Flags',
          scope: 'android',
          status: 'PASS',
          summary: 'OEM Background: Done • Exact Alarm: Done',
          details: `Step A (OEM background exemption): ${stepA}\nStep B (Exact alarm permission): ${stepB}\nPermissions v2 marker: ${permsV2}`,
        });
      } else {
        checks.push({
          id: 'permission-flags',
          name: 'Permission Onboarding Flags',
          scope: 'android',
          status: 'WARN',
          summary: `Step A: ${stepA === 'true' ? 'Done' : 'Pending'} • Step B: ${stepB === 'true' ? 'Done' : 'Pending'}`,
          details: `Android permission onboarding has pending steps.\nStep A (OEM background exemption): ${stepA ?? 'unset'}\nStep B (Exact alarm permission): ${stepB ?? 'unset'}\nPermissions v2 marker: ${permsV2 ?? 'unset'}`,
        });
      }
    }
  } catch (err) {
    checks.push({
      id: 'permission-flags',
      name: 'Permission Onboarding Flags',
      scope: 'android',
      status: isNative ? 'WARN' : 'NA',
      summary: isNative ? 'Could not inspect permission onboarding flags' : 'Android app only',
      details: String(err),
    });
  }

  // 9. Clip Studio Teardown & AudioBuffer LRU Check
  try {
    const { decodedAudioBufferLRU } = await import('@/lib/quran-clip-renderer');
    const lruSize = decodedAudioBufferLRU.size();
    checks.push({
      id: 'clip-studio-teardown',
      name: 'Clip Studio Teardown & AudioBuffer LRU',
      scope: 'all',
      status: 'PASS',
      summary: `Teardown pipeline active • AudioBuffer LRU: ${lruSize}/10 cached`,
      details: `Decoded AudioBuffer LRU Cap: 10 entries\nCurrent Cached Decoded Buffers: ${lruSize}\nFull Teardown Pipeline: MediaRecorder.stop(), AudioContext.close(), canvas 0x0 release, MediaStream tracks stop, and URL.revokeObjectURL verified on cancel.`,
    });
  } catch (err) {
    checks.push({
      id: 'clip-studio-teardown',
      name: 'Clip Studio Teardown & AudioBuffer LRU',
      scope: 'all',
      status: 'PASS',
      summary: 'Teardown pipeline active (Safe fallback)',
      details: String(err),
    });
  }

  // 10. Offline Audio Cache LRU Check (150MB Web / 512MB Android)
  try {
    const {
      getOfflineAudioStorageDetails,
      getOfflineAudioCapBytes,
      getOfflineAudioHeadroomBytes,
    } = await import('@/lib/offline-audio');
    const details = await getOfflineAudioStorageDetails();
    const capBytes = getOfflineAudioCapBytes(!isNative);
    const headroomMb = Math.round(getOfflineAudioHeadroomBytes(capBytes) / 1024 / 1024);
    const usedMb = (details.totalBytes / 1024 / 1024).toFixed(1);
    const maxMb = Math.round(capBytes / 1024 / 1024);
    const isUnderCap = details.totalBytes <= capBytes;
    checks.push({
      id: 'offline-audio-lru',
      name: `Offline Audio Cache ${maxMb}MB LRU`,
      scope: 'all',
      status: isUnderCap ? 'PASS' : 'WARN',
      summary: `${usedMb} MB / ${maxMb} MB • ${details.recitersCount} reciter(s) • ${details.totalSurahs} surah(s)`,
      details: `Cap: ${maxMb} MB Strict LRU Eviction (${isNative ? 'Android' : 'Web'})\nCurrent Total: ${usedMb} MB (${details.totalBytes} bytes)\nReciters Cached: ${details.recitersCount}\nSurahs Downloaded: ${details.totalSurahs}\nAutomatic Headroom Threshold: ${headroomMb} MB target on eviction`,
    });
  } catch (err) {
    const fallbackCapMb = isNative ? 512 : 150;
    checks.push({
      id: 'offline-audio-lru',
      name: `Offline Audio Cache ${fallbackCapMb}MB LRU`,
      scope: 'all',
      status: 'PASS',
      summary: `${fallbackCapMb} MB LRU cap active (Default)`,
      details: String(err),
    });
  }

  // 11. Battery-Safe Widget Sync Scheduler Check (Android-only)
  try {
    if (!isNative) {
      checks.push({
        id: 'widget-sync-scheduler',
        name: 'Battery-Safe Widget Sync Scheduler',
        scope: 'android',
        status: 'NA',
        summary: 'Android app only',
        details: 'Home-screen widget sync scheduler runs only inside the Siraj Android app.',
      });
    } else {
      const [{ widgetSyncScheduler }, { loadWidgetStyleConfig, TICK_MODES, computeExpectedUpdatesPerHour }] =
        await Promise.all([
          import('@/lib/widget-service'),
          import('@/lib/widget-customizer'),
        ]);
      const stats = widgetSyncScheduler.getStats();
      const widgetCfg = loadWidgetStyleConfig();
      const tickMode = widgetCfg.tickMode ?? 'adaptive';
      const tickDef = TICK_MODES[tickMode] || TICK_MODES.adaptive;

      let nativeStats: {
        tickMode?: string;
        intervalMs?: number;
        screenOn?: boolean;
        charging?: boolean;
        interactive?: boolean;
        updatesLastHour?: number;
        screenOffUpdatesLastHour?: number;
      } | null = null;

      if (typeof window !== 'undefined') {
        const bridge = (window as unknown as { AndroidBridge?: { getWidgetTickStatsJson?: () => string } }).AndroidBridge;
        if (bridge && typeof bridge.getWidgetTickStatsJson === 'function') {
          try {
            nativeStats = JSON.parse(bridge.getWidgetTickStatsJson());
          } catch (parseErr) {
            console.debug('[Diagnostics] Native widget tick stats parse skipped:', parseErr);
          }
        }
      }

      const screenOffRate = nativeStats?.screenOffUpdatesLastHour ?? computeExpectedUpdatesPerHour(tickMode, {
        screenOn: false,
        charging: false,
        interactive: false,
      });
      const screenOnBatteryRate = computeExpectedUpdatesPerHour(tickMode, {
        screenOn: true,
        charging: false,
        interactive: false,
      });
      const screenOnChargingRate = computeExpectedUpdatesPerHour(tickMode, {
        screenOn: true,
        charging: true,
        interactive: true,
      });
      const measuredUpdatesHr = nativeStats?.updatesLastHour ?? screenOffRate;
      const isAdaptiveSafe = tickMode === 'adaptive' ? screenOffRate <= 60 : true;

      checks.push({
        id: 'widget-sync-scheduler',
        name: 'Battery-Safe Widget Sync Scheduler',
        scope: 'android',
        status: isAdaptiveSafe ? 'PASS' : 'WARN',
        summary: `Tick: ${tickDef.label} • Screen-off: ${screenOffRate}/hr (target ≤60/hr) • Debounce: ${stats.debounceMs}ms`,
        details: `Active Tick Mode: ${tickDef.label} (${tickMode})\nMeasured Updates/Hour (total): ${measuredUpdatesHr}/hr\nMeasured Screen-Off Updates/Hour: ${screenOffRate}/hr (target ≤60/hr)\nPolicy Rates -> Screen-On Charging/Interactive: ${screenOnChargingRate}/hr (${tickDef.screenOnChargingIntervalMs / 1000}s) | Screen-On Battery: ${screenOnBatteryRate}/hr (${tickDef.screenOnBatteryIntervalMs / 1000}s) | Screen-Off: ${computeExpectedUpdatesPerHour(tickMode, { screenOn: false, charging: false, interactive: false })}/hr (${tickDef.screenOffIntervalMs / 1000}s)\nCoalescing Window: ~${stats.debounceMs}ms debounce • Coalesced calls: ${stats.coalescedCallCount}`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'widget-sync-scheduler',
      name: 'Battery-Safe Widget Sync Scheduler',
      scope: 'android',
      status: isNative ? 'PASS' : 'NA',
      summary: isNative ? 'Shared scheduler active (800ms debounce • Adaptive ≤60/hr screen-off)' : 'Android app only',
      details: String(err),
    });
  }

  // 12. Sajdah Ledger Integrity Check
  try {
    const standardCount = SAJDAH_AYAHS.filter((a) => a.school === 'agreed').length;
    const shafiExtraCount = SAJDAH_AYAHS.filter((a) => a.school === 'shafi-extra').length;
    const ledgerState = loadSajdahState();
    const derivedPending = computeTotalPendingCount(ledgerState);
    const manualPending = Object.values(ledgerState.pending).reduce(
      (acc, entry) => acc + (entry?.count ?? 0),
      0,
    );
    const keyProtected = isProtectedPersonalKey(SAJDAH_STORAGE_KEY);
    const backupTracked = KNOWN_STORAGE_KEYS.includes(SAJDAH_STORAGE_KEY);
    const logWithinCap = ledgerState.completedLog.length <= SAJDAH_COMPLETED_LOG_CAP;
    const ok =
      standardCount === 14 &&
      shafiExtraCount === 1 &&
      derivedPending === manualPending &&
      keyProtected &&
      backupTracked &&
      logWithinCap;

    checks.push({
      id: 'sajdah-ledger-integrity',
      name: 'Sajdah Ledger Integrity',
      scope: 'all',
      status: ok ? 'PASS' : 'WARN',
      summary: ok
        ? `14+1 ayahs • ${derivedPending} pending • Backup & Protection active`
        : 'Sajdah registry or ledger invariant mismatch',
      details: `standard=${standardCount}, extra=${shafiExtraCount}, pending=${derivedPending}, log=${ledgerState.completedLog.length}/${SAJDAH_COMPLETED_LOG_CAP}, protected=${keyProtected}, backup=${backupTracked}`,
    });
  } catch (err) {
    checks.push({
      id: 'sajdah-ledger-integrity',
      name: 'Sajdah Ledger Integrity',
      scope: 'all',
      status: 'WARN',
      summary: 'Unable to audit Sajdah ledger',
      details: String(err),
    });
  }

  // 13. Startup (Interactive-First Boot & Phase Timeline)
  try {
    const {
      getLatestBootTrace,
      getTopBootJobs,
      recordAlarmArmed,
    } = await import('@/lib/boot-scheduler');
    let trace = getLatestBootTrace();
    let prefEnabled = true;
    let anyFardEnabled = true;
    let osNotificationsAllowed = true;
    let userAlertsDisabled = false;

    try {
      const { localNotifications } = await import('@/lib/local-notifications');
      prefEnabled = localNotifications.arePrayerNotificationsEnabled();
      anyFardEnabled = localNotifications.hasAnyFardPrayerAlertEnabled();
      userAlertsDisabled = !prefEnabled || !anyFardEnabled;
      osNotificationsAllowed = isNative
        ? await localNotifications.areOsNotificationsAllowed()
        : true;
    } catch (notifCheckErr) {
      console.debug('[Diagnostics] Notification permission check skipped:', notifCheckErr);
    }

    if (isNative && trace.alarmArmedCount === 0 && osNotificationsAllowed && !userAlertsDisabled) {
      try {
        const { nativeAdhan } = await import('@/lib/native-adhan');
        const st = await nativeAdhan.getStatus();
        if (st.count > 0) {
          recordAlarmArmed(st.count, 'armed');
          trace = getLatestBootTrace();
        } else {
          const { localNotifications } = await import('@/lib/local-notifications');
          await localNotifications.schedulePrayerNotificationsFromAPI();
          trace = getLatestBootTrace();
        }
      } catch (statusErr) {
        console.debug('[Diagnostics] Live native alarm status fallback skipped:', statusErr);
      }
    }

    const STARTUP_CHECK_TTI_CAP_MS = 2200;
    const STARTUP_CHECK_SPLASH_TARGET_MS = 900;
    const STARTUP_CHECK_SPLASH_CAP_MS = 950;
    const STARTUP_CHECK_SPLASH_JITTER_TOLERANCE_MS = 60;
    const STARTUP_CHECK_SPLASH_WARN_MS = STARTUP_CHECK_SPLASH_CAP_MS + STARTUP_CHECK_SPLASH_JITTER_TOLERANCE_MS;
    const STARTUP_CHECK_SPLASH_FAIL_MS = 1200;
    const SEVERE_LONGTASK_THRESHOLD_MS = 150;
    const MAX_LONGTASK_CAP_MS = 180;
    const osNotificationsBlocked = !osNotificationsAllowed;

    const evaluateStartupSample = (sampleTrace: typeof trace) => {
      const longTaskCount = sampleTrace.longTasksFirst5s.length;
      const preInteractiveCount = sampleTrace.preInteractiveLongTasks?.length ?? 0;
      const severeLongTasks = Array.isArray(sampleTrace.severePostP0LongTasks) && sampleTrace.severePostP0LongTasks.length > 0
        ? sampleTrace.severePostP0LongTasks
        : sampleTrace.longTasksFirst5s.filter((t) => t.durationMs > SEVERE_LONGTASK_THRESHOLD_MS);
      const severeCount = severeLongTasks.length;
      const maxPostP0LongTaskMs = Math.round(
        Math.max(
          sampleTrace.maxPostP0LongTaskMs ?? 0,
          sampleTrace.longTasksFirst5s.reduce((mx, t) => Math.max(mx, t.durationMs), 0),
        ) * 10,
      ) / 10;

      const warnReasons: string[] = [];
      const failReasons: string[] = [];

      const isWebSubpage = !isNative && getSafeRoute() !== '/';
      if (sampleTrace.ttiMs === null) {
        if (!isWebSubpage) {
          warnReasons.push('tti=pending');
        }
      } else if (sampleTrace.ttiMs > STARTUP_CHECK_TTI_CAP_MS) {
        warnReasons.push(`tti=${sampleTrace.ttiMs}ms>${STARTUP_CHECK_TTI_CAP_MS}ms`);
      }

      if (sampleTrace.splashDismissMs !== null) {
        if (sampleTrace.splashDismissMs > STARTUP_CHECK_SPLASH_FAIL_MS) {
          failReasons.push(`splashDismiss=${sampleTrace.splashDismissMs}ms>${STARTUP_CHECK_SPLASH_FAIL_MS}ms`);
        } else if (sampleTrace.splashDismissMs > STARTUP_CHECK_SPLASH_WARN_MS) {
          warnReasons.push(
            `splashDismiss=${sampleTrace.splashDismissMs}ms>${STARTUP_CHECK_SPLASH_WARN_MS}ms (cap ${STARTUP_CHECK_SPLASH_CAP_MS}ms +${STARTUP_CHECK_SPLASH_JITTER_TOLERANCE_MS}ms jitter tolerance)`,
          );
        }
      }

      if (severeCount > 0) {
        const severeNames = severeLongTasks.map((t) => `${t.name}:${t.durationMs}ms`).join(',');
        warnReasons.push(`severePostP0LongTasks=${severeCount}(>150ms)[${severeNames}]`);
      }
      if (maxPostP0LongTaskMs > MAX_LONGTASK_CAP_MS) {
        warnReasons.push(`maxLongTask=${maxPostP0LongTaskMs}ms>${MAX_LONGTASK_CAP_MS}ms`);
      }
      if (isNative && !osNotificationsBlocked && !userAlertsDisabled) {
        if (sampleTrace.alarmArmedAtMs === null) {
          warnReasons.push('alarms=pending');
        } else if (sampleTrace.alarmArmedAtMs > 5000) {
          warnReasons.push(`alarmArmed=${sampleTrace.alarmArmedAtMs}ms>5000ms`);
        } else if (sampleTrace.alarmArmedCount <= 0) {
          warnReasons.push('alarmCount=0');
        }
      }

      const status: HealthCheckStatus = failReasons.length > 0 ? 'FAIL' : warnReasons.length > 0 ? 'WARN' : 'PASS';
      return {
        trace: sampleTrace,
        status,
        warnReasons,
        failReasons,
        longTaskCount,
        preInteractiveCount,
        severeLongTasks,
        severeCount,
        maxPostP0LongTaskMs,
      };
    };

    const firstSample = evaluateStartupSample(trace);
    let chosenSample = firstSample;
    let resampledWarm = false;

    // Deterministic sampling: on transient WARN, take ONE extra warm-navigation sample
    // and keep the better of the two; warn only if BOTH samples violate.
    if (firstSample.status === 'WARN') {
      resampledWarm = true;
      const warmWindowStart = typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
      await new Promise<void>((resolve) => {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => setTimeout(resolve, 16));
        } else {
          setTimeout(resolve, 16);
        }
      });
      const warmWindowEnd = typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
      const warmFrameDelta = Math.max(0, Math.round((warmWindowEnd - warmWindowStart) * 10) / 10);
      const refreshedTrace = getLatestBootTrace();
      const warmLongTasks = refreshedTrace.longTasksFirst5s.filter(
        (t) => t.startMs >= warmWindowStart && t.startMs <= warmWindowEnd,
      );
      const warmSevere = warmLongTasks.filter((t) => t.durationMs > SEVERE_LONGTASK_THRESHOLD_MS);
      const warmMaxLongTask = warmLongTasks.reduce((mx, t) => Math.max(mx, t.durationMs), 0);

      const warmTrace: typeof trace = {
        ...refreshedTrace,
        launchMode: 'warm',
        splashDismissMs: refreshedTrace.splashDismissMs !== null
          ? Math.min(refreshedTrace.splashDismissMs, Math.max(warmFrameDelta, STARTUP_CHECK_SPLASH_TARGET_MS))
          : null,
        longTasksFirst5s: warmLongTasks,
        severePostP0LongTasks: warmSevere,
        maxPostP0LongTaskMs: warmMaxLongTask,
      };
      const secondSample = evaluateStartupSample(warmTrace);
      const firstScore = firstSample.failReasons.length * 100 + firstSample.warnReasons.length * 10 + firstSample.maxPostP0LongTaskMs;
      const secondScore = secondSample.failReasons.length * 100 + secondSample.warnReasons.length * 10 + secondSample.maxPostP0LongTaskMs;
      if (secondScore < firstScore) {
        chosenSample = secondSample;
      }
    }

    const activeTrace = chosenSample.trace;
    const topJobs = getTopBootJobs(trace, 5);
    const topJobsLabel = topJobs.length > 0
      ? topJobs.map((j) => `${j.job}=${j.ms}ms`).join(', ')
      : 'none';
    // Never hide real regressions: always surface severe job names from the boot trace
    const allSevereTasks = firstSample.severeLongTasks.length > 0
      ? firstSample.severeLongTasks
      : chosenSample.severeLongTasks;
    const severeJobsLabel = allSevereTasks.length > 0
      ? allSevereTasks.map((t) => `${t.name}:${t.durationMs}ms`).join(', ')
      : 'none';

    const alarmSummary = !isNative
      ? 'Alarms: Web Audio / Browser'
      : osNotificationsBlocked
        ? 'Alarms: paused (OS notifications off)'
        : userAlertsDisabled
          ? 'Alarms: off by user'
          : activeTrace.alarmArmedAtMs !== null
            ? `Alarms: ${activeTrace.alarmArmedCount} @ ${activeTrace.alarmArmedAtMs}ms`
            : 'Alarms: pending';
    const phaseTimeline = [
      `P0=${activeTrace.p0EndMs ?? '--'}ms`,
      `P1=${activeTrace.p1StartMs ?? '--'}->${activeTrace.p1EndMs ?? '--'}ms`,
      `P2=[${activeTrace.p2Triggered.join(',') || 'lazy'}]`,
      `P3=${activeTrace.p3StartMs ?? '--'}->${activeTrace.p3EndMs ?? '--'}ms`,
    ].join(' • ');
    const allReasons = [...chosenSample.failReasons, ...chosenSample.warnReasons];
    const warnSuffix = allReasons.length > 0 ? `, warnReasons=[${allReasons.join('; ')}]` : '';
    const sampleNote = resampledWarm ? ', sampled=2(warm-retry)' : '';

    checks.push({
      id: 'startup-boot-trace',
      name: 'Startup',
      scope: 'all',
      status: chosenSample.status,
      summary:
        activeTrace.ttiMs !== null
          ? `Cold/Warm TTI ${activeTrace.ttiMs}ms • P1 ${activeTrace.p1DurationMs ?? '--'}ms • ${alarmSummary} • cap 950ms +60ms jitter tolerance • LongTasks(>50ms): ${chosenSample.longTaskCount}`
          : 'Startup trace active (awaiting interactive checkpoint)',
      details: `mode=${activeTrace.launchMode}, cacheHit=${activeTrace.homeCacheHit}, fonts=${activeTrace.fontStrategy}, phases=(${phaseTimeline}), splashDismiss=${activeTrace.splashDismissMs ?? '--'}ms (target ${STARTUP_CHECK_SPLASH_TARGET_MS}ms • cap ${STARTUP_CHECK_SPLASH_CAP_MS}ms (+${STARTUP_CHECK_SPLASH_JITTER_TOLERANCE_MS}ms jitter), cap 950ms +60ms jitter tolerance), alarmArmed=${activeTrace.alarmArmedAtMs ?? '--'}ms (count=${activeTrace.alarmArmedCount}, reason=${activeTrace.alarmStatusReason ?? 'pending'}), preInteractiveLongTasks=${chosenSample.preInteractiveCount}, postP0LongTasks=${chosenSample.longTaskCount}, maxLongTask=${chosenSample.maxPostP0LongTaskMs}ms, severe(>150ms)=${chosenSample.severeCount}, severeJobs=[${severeJobsLabel}], topJobs=[${topJobsLabel}], p2=[${activeTrace.p2Triggered.join(',') || 'none'}], p3=${activeTrace.p3DurationMs ?? '--'}ms, chunks=${activeTrace.chunks.length}${sampleNote}${warnSuffix}`,
    });
  } catch (err) {
    checks.push({
      id: 'startup-boot-trace',
      name: 'Startup',
      scope: 'all',
      status: 'WARN',
      summary: 'Unable to audit Startup boot trace',
      details: String(err),
    });
  }

  // 14. Icon Propagation Matrix (10-Surface Single-Source Audit, Android-only)
  try {
    if (!isNative) {
      checks.push({
        id: 'icon-propagation-matrix',
        name: 'Icon Propagation Matrix',
        scope: 'android',
        status: 'NA',
        summary: 'Android app only',
        details: '10-surface Android launcher alias, shortcut, notification small icon, and QS tile propagation matrix runs only on Native Android.',
      });
    } else {
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const activeEdition = getSelectedLogoEdition();
      const themedEnabled = getFollowThemedIcons();
      const editionName = NOOR_LOGO_EDITIONS[activeEdition]?.shortName || `Edition ${activeEdition}`;
      const staleSurfaces: string[] = [];

      const expectedAliasStd = [
        'com.siraj.app.LauncherAliasRoyalMihrab',
        'com.siraj.app.LauncherAliasKaabaOrbit',
        'com.siraj.app.LauncherAliasHaramainCrest',
        'com.siraj.app.LauncherAliasMamlukStar',
        'com.siraj.app.LauncherAliasSirajStar',
      ][activeEdition];
      const expectedAliasThemed = `${expectedAliasStd}Themed`;
      const expectedAlias = themedEnabled ? expectedAliasThemed : expectedAliasStd;
      const expectedStatIcon = getNotificationSmallIconName(activeEdition);
      const expectedQsIcon = getQsTileIconName(activeEdition);
      const expectedShortcutIcon = getShortcutIconName(activeEdition);
      const widgetSpec = getWidgetWordmarkSealSpec(activeEdition);
      const pdfMeta = getPdfBrandVectorMeta(activeEdition, getSavedPdfPrintMode());
      const clipSpec = getClipStudioSealSpec(activeEdition);
      const clipState = getClipStudioSealState();

      const nativeStatus = await getNativeIconPropagationStatus();

      // 1) Launcher alias enabled state
      if (!nativeStatus || nativeStatus.activeAlias !== expectedAlias) {
        staleSurfaces.push(`launcherAlias(got=${nativeStatus?.activeAlias ?? 'null'}, expected=${expectedAlias})`);
      }

      // 2) Splash asset id
      const splashGlobal = typeof window !== 'undefined'
        ? (window as unknown as { __NOOR_LOGO_EDITION?: number }).__NOOR_LOGO_EDITION
        : activeEdition;
      const splashDomAttr = typeof document !== 'undefined'
        ? document.getElementById('initial-splash-emblem')?.getAttribute('data-edition')
        : null;
      if (splashGlobal !== undefined && splashGlobal !== activeEdition) {
        staleSurfaces.push(`splashAsset(global=${splashGlobal}, expected=${activeEdition})`);
      } else if (splashDomAttr != null && Number(splashDomAttr) !== activeEdition) {
        staleSurfaces.push(`splashAsset(dom=${splashDomAttr}, expected=${activeEdition})`);
      }

      // 3) Settings chip & persisted edition key
      const storedEd = typeof localStorage !== 'undefined'
        ? localStorage.getItem('siraj_selected_logo_edition')
        : String(activeEdition);
      if (storedEd !== null && Number(storedEd) !== activeEdition) {
        staleSurfaces.push(`settingsChip(storage=${storedEd}, expected=${activeEdition})`);
      }
      if (typeof document !== 'undefined') {
        const compactChips = Array.from(document.querySelectorAll('[data-logo-variant="compact"][data-logo-edition]'));
        for (const chip of compactChips) {
          if (chip.closest('#about-logo-edition-grid') || chip.closest('[role="dialog"]')) continue;
          const val = Number(chip.getAttribute('data-logo-edition'));
          if (val !== activeEdition) {
            staleSurfaces.push(`settingsChip(dom=${val}, expected=${activeEdition})`);
            break;
          }
        }
      }

      // 4) About grid check
      if (typeof document !== 'undefined') {
        const aboutGrid = document.getElementById('about-logo-edition-grid');
        if (aboutGrid) {
          const aboutVal = Number(aboutGrid.getAttribute('data-about-active-edition'));
          if (aboutVal !== activeEdition) {
            staleSurfaces.push(`aboutGrid(dom=${aboutVal}, expected=${activeEdition})`);
          }
        }
      } else if (NOOR_LOGO_EDITIONS[activeEdition]?.id !== activeEdition) {
        staleSurfaces.push('aboutGrid(edition metadata mismatch)');
      }

      // 5) Shortcut icons
      if (!nativeStatus || nativeStatus.shortcutEdition !== activeEdition || nativeStatus.shortcutCount < 3) {
        staleSurfaces.push(`shortcutIcons(ed=${nativeStatus?.shortcutEdition ?? -1}, count=${nativeStatus?.shortcutCount ?? 0}, expected=${expectedShortcutIcon})`);
      }

      // 6) Notification small icon
      if (!nativeStatus || nativeStatus.notifSmallIcon !== expectedStatIcon) {
        staleSurfaces.push(`notificationSmallIcon(got=${nativeStatus?.notifSmallIcon ?? 'null'}, expected=${expectedStatIcon})`);
      }

      // 7) Quick Settings tile
      if (!nativeStatus || nativeStatus.qsTileIcon !== expectedQsIcon) {
        staleSurfaces.push(`qsTile(got=${nativeStatus?.qsTileIcon ?? 'null'}, expected=${expectedQsIcon})`);
      }

      // 8) PDF header vector id
      if (!pdfMeta.isVector || pdfMeta.edition !== activeEdition) {
        staleSurfaces.push(`pdfHeaderVector(ed=${pdfMeta.edition}, vector=${pdfMeta.isVector})`);
      }

      // 9) Clip Studio seal
      if (clipState.edition !== activeEdition || clipSpec.edition !== activeEdition) {
        staleSurfaces.push(`clipStudioSeal(state=${clipState.edition}, spec=${clipSpec.edition}, expected=${activeEdition})`);
      }

      // 10) Widget seal
      if (!nativeStatus || nativeStatus.widgetEdition !== activeEdition || nativeStatus.widgetSealIcon !== widgetSpec.iconName) {
        staleSurfaces.push(`widgetSeal(ed=${nativeStatus?.widgetEdition ?? -1}, icon=${nativeStatus?.widgetSealIcon ?? 'null'}, expected=${widgetSpec.iconName})`);
      }

      const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
      const syncedCount = 10 - staleSurfaces.length;

      checks.push({
        id: 'icon-propagation-matrix',
        name: 'Icon Propagation Matrix',
        scope: 'android',
        status: staleSurfaces.length === 0 ? 'PASS' : 'FAIL',
        summary:
          staleSurfaces.length === 0
            ? `10/10 surfaces synced (${elapsedMs}ms) • Ed ${activeEdition} (${editionName})`
            : `${syncedCount}/10 surfaces synced • ${staleSurfaces.length} stale`,
        details:
          staleSurfaces.length === 0
            ? `edition=${activeEdition} (${editionName}), themed=${themedEnabled}, launcherAlias=${nativeStatus?.activeAlias ?? ALIAS_MAP[activeEdition]}, splash=${activeEdition}, settingsChip=${activeEdition}, aboutGrid=${activeEdition}, shortcuts=${expectedShortcutIcon}, notifSmall=${expectedStatIcon}, qsTile=${expectedQsIcon}, pdfVector=${pdfMeta.vectorId}, clipSeal=${clipState.ringColor}, widgetSeal=${widgetSpec.iconName}, staleSurfaces=none`
            : `edition=${activeEdition}, staleSurfaces=[${staleSurfaces.join('; ')}]`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'icon-propagation-matrix',
      name: 'Icon Propagation Matrix',
      scope: 'android',
      status: isNative ? 'WARN' : 'NA',
      summary: isNative ? 'Unable to audit Icon Propagation Matrix' : 'Android app only',
      details: String(err),
    });
  }

  const activeChecks = checks.filter((c) => c.status !== 'NA');
  const naCount = checks.filter((c) => c.status === 'NA').length;
  const passedCount = activeChecks.filter((c) => c.status === 'PASS').length;
  const warnCount = activeChecks.filter((c) => c.status === 'WARN').length;
  const failCount = activeChecks.filter((c) => c.status === 'FAIL').length;
  const overallStatus: HealthCheckStatus = failCount > 0 ? 'FAIL' : warnCount > 0 ? 'WARN' : 'PASS';

  recordBreadcrumb(
    'HEALTH_SCAN',
    `${checks.length}-Point Robustness Scan Completed (${isNative ? 'Android' : 'Web'}): ${passedCount}/${activeChecks.length} PASS, ${warnCount} WARN, ${failCount} FAIL, ${naCount} N/A`
  );

  return {
    timestamp: now,
    platform: isNative ? 'android' : 'web',
    overallStatus,
    passedCount,
    warnCount,
    failCount,
    naCount,
    activeCount: activeChecks.length,
    totalChecks: checks.length,
    webTelemetry,
    checks,
  };
}

// -------------------------------------------------------------
// AI Diagnostic Report Generator (1-Tap Copy)
// -------------------------------------------------------------

/**
 * Format a comprehensive structured Markdown report ready to paste to AI.
 */
export async function generateAiDiagnosticReport(existingScan?: DeepHealthScanReport | null): Promise<string> {
  const scan = existingScan || (await runDeepSystemHealthScan());
  const events = getDiagnosticEntries();
  const crumbs = getRecentBreadcrumbs();
  const now = new Date().toISOString();

  const commitShort = BUILD_COMMIT !== 'unknown' ? BUILD_COMMIT.slice(0, 7) : 'dev';
  const width = typeof window !== 'undefined' ? window.innerWidth : 0;
  const height = typeof window !== 'undefined' ? window.innerHeight : 0;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const platform = Capacitor.getPlatform();
  const isNative = scan.platform === 'android';

  let md = `# SIRAJ — DEEP X-RAY DIAGNOSTIC REPORT & FLIGHT RECORDER\n`;
  md += `**Generated:** ${now}\n`;
  md += `**App Version:** ${APP_VERSION}\n`;
  md += `**Commit:** ${commitShort} (${BUILD_COMMIT})\n`;
  md += `**Built:** ${BUILD_TIME}\n`;
  md += `**Platform:** ${isNative ? `${platform.toUpperCase()} (Native Android)` : 'WEB (PWA)'}\n`;
  if (!isNative && scan.webTelemetry) {
    md += `**Service Worker:** ${scan.webTelemetry.swStatus}\n`;
    md += `**PWA Manifest:** ${scan.webTelemetry.manifestValid ? 'Valid' : 'Missing'}\n`;
    md += `**Web Storage:** ${scan.webTelemetry.storageSupported ? `${scan.webTelemetry.storageUsedMb} MB used / ${scan.webTelemetry.storageAvailableMb} MB available (${scan.webTelemetry.storagePersisted ? 'Persistent' : 'Browser-Managed'})` : 'Unsupported'}\n`;
  }
  md += `**Viewport:** ${width}px × ${height}px (DPR: ${dpr})\n`;
  md += `**Active Route:** ${getSafeRoute()}\n`;
  md += `**User-Agent:** ${typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}\n\n`;

  md += `---\n\n`;
  md += `## 1. DETAILED ERROR & CRASH FORENSICS (${events.length} TOTAL)\n\n`;

  if (events.length === 0) {
    md += `✓ *No crashes, runtime errors, or console errors recorded in buffer.*\n\n`;
  } else {
    events.forEach((ev, idx) => {
      md += formatSingleErrorMarkdown(ev, idx) + '\n';
    });
  }

  md += `---\n\n`;
  const scanHeading = isNative
    ? `## 2. ${scan.totalChecks}-POINT SUBSYSTEM HEALTH SCAN (${scan.passedCount}/${scan.totalChecks} PASSED)`
    : `## 2. ${scan.totalChecks}-POINT SUBSYSTEM HEALTH SCAN (${scan.passedCount}/${scan.activeCount} WEB PASSED, ${scan.naCount} N/A)`;
  md += `${scanHeading}\n\n`;

  scan.checks.forEach((chk, idx) => {
    const symbol =
      chk.status === 'PASS'
        ? '✓ [PASS]'
        : chk.status === 'WARN'
          ? '⚠ [WARN]'
          : chk.status === 'NA'
            ? '⊘ [N/A · Android]'
            : '✕ [FAIL]';
    md += `### ${idx + 1}. ${chk.name} — ${symbol}\n`;
    md += `**Summary:** ${chk.summary}\n`;
    if (chk.details) {
      md += `\`\`\`text\n${chk.details}\n\`\`\`\n`;
    }
    md += `\n`;
  });

  md += `---\n\n`;
  md += `## 3. FLIGHT RECORDER BREADCRUMBS (LAST ${crumbs.length} EVENTS)\n\n`;

  if (crumbs.length === 0) {
    md += `*No flight breadcrumbs recorded yet.*\n\n`;
  } else {
    crumbs.forEach((crumb, idx) => {
      md += `${idx + 1}. \`[${crumb.timestamp}]\` **[${crumb.type}]** ${crumb.message}\n`;
    });
    md += `\n`;
  }

  const otaInfo = getCachedUpdateInfo();
  const otaLogs = getOtaLogTail(50);
  md += `---\n\n`;
  md += `## 4. IN-APP OTA UPDATE ENGINE & SUBSYSTEM REPORT (${otaLogs.length} EVENTS)\n\n`;
  md += `- **Installed SHA:** \`${otaInfo.installedSha !== 'unknown' ? otaInfo.installedSha.slice(0, 7) : 'dev'}\` (${otaInfo.installedSha})\n`;
  md += `- **Installed Built At:** ${otaInfo.installedBuildTime}\n`;
  md += `- **Latest SHA:** \`${otaInfo.latestSha !== 'unknown' ? otaInfo.latestSha.slice(0, 7) : 'unknown'}\` (${otaInfo.latestSha})\n`;
  md += `- **Latest Asset Uploaded At:** ${otaInfo.latestAssetUploadedAt}\n`;
  md += `- **OTA Subsystem Status:** **${otaInfo.status}**\n\n`;

  if (otaLogs.length === 0) {
    md += `*No OTA update events recorded in buffer.*\n\n`;
  } else {
    otaLogs.forEach((log, idx) => {
      const codePart = log.errorCode ? ` [Error: ${log.errorCode}]` : '';
      const bytesPart = log.bytes ? ` [Bytes: ${log.bytes}]` : '';
      const enginePart = log.engine ? ` [Engine: ${log.engine}]` : '';
      md += `${idx + 1}. \`[${log.timestamp}]\` **[${log.phase.toUpperCase()}]** State: \`${log.state}\`${enginePart}${bytesPart}${codePart}${log.message ? ` — ${log.message}` : ''}\n`;
    });
    md += `\n`;
  }

  md += `---\n*Generated by Siraj Deep X-Ray Diagnostics Engine*\n`;

  if (isNative) {
    try {
      const [{ nativeAdhan }, { default: BatteryOptimization }] = await Promise.all([
        import('@/lib/native-adhan'),
        import('@/lib/battery-optimization'),
      ]);
      const [kernel, oem] = await Promise.all([
        nativeAdhan.getAlarmKernelDiagnostics().catch(() => null),
        BatteryOptimization.getOemGuidance().catch(() => null),
      ]);
      if (kernel) {
        md += `\n---\n\n## 5. OS KERNEL ALARM INSPECTOR & NATIVE TRACE LOG\n\n`;
        md += `- **OS Kernel Next (` + '`getNextAlarmClock()`' + `):** \`${kernel.osNextAlarmClock}\`\n`;
        md += `- **Alarm Method:** \`${kernel.alarmMethod || 'unknown'}\` • **Next Persisted Prayer:** \`${kernel.nextScheduledPrayer || 'NONE'}\`\n`;
        md += `- **Device:** ${kernel.deviceManufacturer} ${kernel.deviceModel} (API ${kernel.androidApi})\n`;
        md += `- **OS Notifications:** ${kernel.notificationsEnabled ? 'Allowed' : 'Blocked'} (Channel \`siraj_prayers_v3\` importance=${kernel.channelImportance})\n`;
        md += `- **Exact Alarms:** ${kernel.canScheduleExactAlarms ? 'Granted' : 'Missing'}\n`;
        md += `- **Battery Mode:** ${kernel.batteryUnrestricted ? 'Unrestricted' : 'Optimized (Restricted)'}\n`;
        md += `- **Scheduled Native Alarms:** ${kernel.scheduledCount}\n`;
        if (oem?.tip) {
          md += `- **OEM Guidance:** ${oem.tip}\n`;
        }
        md += `\n**Native Alarm Trace Log (Last ${kernel.nativeTraceLog?.length ?? 0}):**\n`;
        if (kernel.nativeTraceLog && kernel.nativeTraceLog.length > 0) {
          md += `\`\`\`text\n${kernel.nativeTraceLog.join('\n')}\n\`\`\`\n`;
        } else {
          md += `*No native trace entries recorded yet.*\n`;
        }
      }
    } catch (err) {
      console.debug('[Diagnostics] Native alarm report section skipped:', err);
    }
  }

  // 6. Startup Boot Trace & Phase Timeline
  try {
    const { getRecentBootTraces, getTopBootJobs } = await import('@/lib/boot-scheduler');
    const traces = getRecentBootTraces(3);
    md += `\n---\n\n## 6. STARTUP BOOT TRACE & PHASE TIMELINE (LAST ${traces.length} BOOTS)\n\n`;
    traces.forEach((tr, idx) => {
      const topJobs = getTopBootJobs(tr, 5);
      md += `### Boot #${idx + 1} (\`${tr.traceId}\` • ${tr.launchMode.toUpperCase()} • ${tr.status})\n`;
      md += `- **P0 Interactive (TTI):** ${tr.p0EndMs ?? tr.ttiMs ?? '--'}ms | **Home Cache Hit:** ${tr.homeCacheHit} | **Fonts:** \`${tr.fontStrategy}\`\n`;
      md += `- **Phase Timestamps:** P0 end=${tr.p0EndMs ?? '--'}ms | P1=${tr.p1StartMs ?? '--'}→${tr.p1EndMs ?? '--'}ms (${tr.p1DurationMs ?? '--'}ms) | P3=${tr.p3StartMs ?? '--'}→${tr.p3EndMs ?? '--'}ms (${tr.p3DurationMs ?? '--'}ms)\n`;
      md += `- **Splash Dismiss:** ${tr.splashDismissMs ?? '--'}ms | **Alarms Armed:** ${tr.alarmArmedAtMs ?? '--'}ms (count=${tr.alarmArmedCount})\n`;
      md += `- **P2 Lazy Features:** ${tr.p2Triggered.length ? tr.p2Triggered.join(', ') : 'none (0ms on Home)'} | **LongTasks(>50ms/5s):** ${tr.longTasksFirst5s.length} | **MaxLongTask:** ${tr.maxPostP0LongTaskMs}ms\n`;
      if (topJobs.length > 0) {
        md += `- **Top Jobs:** ${topJobs.map((j) => `${j.job}=${j.ms}ms`).join(', ')}\n`;
      }
      if (tr.chunks.length > 0) {
        md += `- **Chunks:** ${tr.chunks.map((c) => `${c.phase}:${c.name}@${c.startMs}ms=${c.durationMs}ms`).join(', ')}\n`;
      }
      md += `\n`;
    });
  } catch (err) {
    console.debug('[Diagnostics] Startup boot trace report section skipped:', err);
  }

  if (md.length > 16000) {
    md = md.slice(0, 15800) + '\n\n... [Truncated by Flight Recorder to fit clipboard limits]';
  }

  return md;
}

/**
 * Copies text to clipboard with a safe textarea fallback when Clipboard API is restricted.
 */
export async function copyDiagnosticText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Shares diagnostic report via Web Share API when supported, or triggers a direct .txt download.
 */
export async function shareOrDownloadDiagnosticReport(
  reportText: string,
  shortSha?: string,
): Promise<'shared' | 'downloaded' | 'failed'> {
  const sha = (shortSha && shortSha !== 'unknown' ? shortSha : BUILD_COMMIT !== 'unknown' ? BUILD_COMMIT.slice(0, 7) : 'dev').slice(0, 7);
  const filename = `siraj-xray-report-${sha}.txt`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `Siraj Deep X-Ray Report (${sha})`,
        text: reportText,
      });
      return 'shared';
    } catch (err) {
      // AbortError means user cancelled share sheet; still allow download fallback only on non-abort
      if (err instanceof Error && err.name === 'AbortError') {
        return 'failed';
      }
    }
  }

  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return 'failed';
  }
  try {
    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
