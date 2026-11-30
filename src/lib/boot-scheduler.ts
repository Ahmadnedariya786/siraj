/**
 * Interactive-First Boot Scheduler & Trace Recorder (P0 -> P1 -> P2 -> P3)
 *
 * Ensures zero post-splash freeze on low/mid-range Android WebViews:
 *  - P0 (sync): theme attr, last-state home cache hydration, route shell, event handlers -> Interactive (TTI)
 *  - P1 (idle-chunked <=30ms): prayer recompute if stale, native alarm batch reschedule, widget sync
 *  - P2 (lazy-on-visit): translation cache hydration, nasheed/quiz metadata, audio index
 *  - P3 (network-idle): OTA update check, bullion rates prefetch
 */

function recordBootBreadcrumb(type: string, message: string): void {
  import('@/lib/diagnostics-engine')
    .then(({ recordBreadcrumb }) => {
      recordBreadcrumb(type, message);
    })
    .catch((err) => {
      console.debug('[BootScheduler] Deferred breadcrumb skipped:', err);
    });
}

export const BOOT_TRACE_STORAGE_KEY = 'noor_boot_traces_v1';
export const BOOT_P0_COMPLETE_EVENT = 'noor:boot-p0-complete';
export const BOOT_P1_SLOW_SYNC_EVENT = 'noor:boot-p1-slow-sync';
export const BOOT_P3_READY_EVENT = 'noor:boot-p3-ready';

export const SPLASH_HARD_CAP_MS = 900;
export const P1_SLOW_SYNC_THRESHOLD_MS = 3000;
export const P1_CHUNK_BUDGET_MS = 30;
export const TARGET_COLD_TTI_MS = 1500;
export const P1_SW_ALARMS_DELAY_MS = 350;
export const P1_WIDGET_SYNC_DELAY_MS = 900;
export const P1_EVENTS_PRAYER_DELAY_MS = 1500;
export const P3_NETWORK_IDLE_DELAY_MS = 2200;
export const WIDGET_SYNC_FRESHNESS_MS = 15 * 60 * 1000;
export const WIDGET_SYNC_META_KEY = 'noor_widget_sync_meta_v1';

export type P2FeatureKey = 'translations' | 'nasheeds' | 'quiz' | 'audio';
export type AlarmStatusReason = 'armed' | 'os-notifications-off' | 'user-disabled' | 'pending';
export type LongTaskDisconnectReason = 'route-change' | 'p1-complete' | 'window-cap';

export interface BootChunkMetric {
  name: string;
  phase: 'P1' | 'P3';
  startMs: number;
  durationMs: number;
  ok: boolean;
}

export interface BootJobMetric {
  job: string;
  phase: 'P0' | 'P1' | 'P3';
  startMs: number;
  endMs: number;
  ms: number;
  ok: boolean;
}

export interface BootLongTaskEntry {
  name: string;
  startMs: number;
  durationMs: number;
}

export interface BootTraceRecord {
  traceId: string;
  startedAtIso: string;
  launchMode: 'cold' | 'warm';
  homeCacheHit: boolean;
  fontStrategy: 'async-swap';
  p0StartMs: number;
  p0EndMs: number | null;
  ttiMs: number | null;
  splashDismissMs: number | null;
  p1StartMs: number | null;
  p1EndMs: number | null;
  p1DurationMs: number | null;
  alarmArmedAtMs: number | null;
  alarmArmedCount: number;
  alarmStatusReason?: AlarmStatusReason;
  p2Triggered: P2FeatureKey[];
  p3StartMs: number | null;
  p3EndMs: number | null;
  p3DurationMs: number | null;
  chunks: BootChunkMetric[];
  jobs: BootJobMetric[];
  preInteractiveLongTasks: BootLongTaskEntry[];
  longTasksFirst5s: BootLongTaskEntry[];
  severePostP0LongTasks: BootLongTaskEntry[];
  maxPostP0LongTaskMs: number;
  longTaskObserverDisconnectedReason?: LongTaskDisconnectReason;
  slowSyncShown: boolean;
  status: 'booting' | 'interactive' | 'p1-complete' | 'settled';
}

const MAX_TRACES = 10;

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function getBootOriginMs(): number {
  if (typeof window !== 'undefined') {
    const win = window as Window & { __NOOR_BOOT_T0?: number };
    if (typeof win.__NOOR_BOOT_T0 === 'number' && Number.isFinite(win.__NOOR_BOOT_T0)) {
      return win.__NOOR_BOOT_T0;
    }
  }
  return 0;
}

function elapsedSinceBootMs(): number {
  return Math.max(0, Math.round((nowMs() - getBootOriginMs()) * 10) / 10);
}

const isWarmLaunch =
  typeof sessionStorage !== 'undefined' &&
  sessionStorage.getItem('noor_app_booted') === 'true';

let currentTrace: BootTraceRecord = {
  traceId: `boot-${Date.now().toString(36)}`,
  startedAtIso: new Date().toISOString(),
  launchMode: isWarmLaunch ? 'warm' : 'cold',
  homeCacheHit: false,
  fontStrategy: 'async-swap',
  p0StartMs: getBootOriginMs(),
  p0EndMs: null,
  ttiMs: null,
  splashDismissMs: null,
  p1StartMs: null,
  p1EndMs: null,
  p1DurationMs: null,
  alarmArmedAtMs: null,
  alarmArmedCount: 0,
  alarmStatusReason: 'pending',
  p2Triggered: [],
  p3StartMs: null,
  p3EndMs: null,
  p3DurationMs: null,
  chunks: [],
  jobs: [],
  preInteractiveLongTasks: [],
  longTasksFirst5s: [],
  severePostP0LongTasks: [],
  maxPostP0LongTaskMs: 0,
  slowSyncShown: false,
  status: 'booting',
};

let slowSyncActive = false;
let bootOrchestratorStarted = false;
let p1Started = false;
let p1Completed = false;
let p1CompletionResolver: (() => void) | null = null;
let p1CompletionPromise: Promise<void> = Promise.resolve();
let p3Scheduled = false;
let p3ReadyFlag = false;
let longTaskObserverInstalled = false;
let longTaskObserverDisconnected = false;
let activeLongTaskObserver: PerformanceObserver | null = null;
let longTaskWindowTimer: ReturnType<typeof setTimeout> | null = null;
let longTaskRouteCleanup: (() => void) | null = null;
const recordedLongTaskKeys = new Set<string>();
const activeBootJobs = new Map<string, { startMs: number; phase: 'P0' | 'P1' | 'P3' }>();
const p2InitializedSet = new Set<P2FeatureKey>();
const slowSyncListeners = new Set<(slow: boolean) => void>();
const p3ReadyListeners = new Set<() => void>();

export function hasBootOrchestratorStarted(): boolean {
  return bootOrchestratorStarted;
}

export function markBootOrchestratorStarted(): boolean {
  if (bootOrchestratorStarted) return false;
  bootOrchestratorStarted = true;
  return true;
}

function persistCurrentTrace(): void {
  try {
    if (typeof window !== 'undefined') {
      (window as Window & { __NOOR_BOOT_TRACE__?: BootTraceRecord }).__NOOR_BOOT_TRACE__ = currentTrace;
    }
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(BOOT_TRACE_STORAGE_KEY);
    let existing: BootTraceRecord[] = [];
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) existing = parsed;
      } catch (parseErr) {
        console.debug('[BootTrace] Resetting malformed trace history:', parseErr);
      }
    }
    const idx = existing.findIndex((t) => t.traceId === currentTrace.traceId);
    if (idx >= 0) {
      existing[idx] = currentTrace;
    } else {
      existing.unshift(currentTrace);
    }
    localStorage.setItem(BOOT_TRACE_STORAGE_KEY, JSON.stringify(existing.slice(0, MAX_TRACES)));
  } catch (err) {
    console.debug('[BootTrace] Persist trace skipped:', err);
  }
}

export function getLatestBootTrace(): BootTraceRecord {
  if (typeof window !== 'undefined') {
    const winTrace = (window as Window & { __NOOR_BOOT_TRACE__?: BootTraceRecord }).__NOOR_BOOT_TRACE__;
    if (winTrace && (currentTrace.ttiMs === null || winTrace.traceId === currentTrace.traceId)) {
      return { ...winTrace };
    }
  }
  return { ...currentTrace };
}

export function getRecentBootTraces(limit = 3): BootTraceRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [currentTrace];
    const raw = localStorage.getItem(BOOT_TRACE_STORAGE_KEY);
    if (!raw) return [currentTrace];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [currentTrace];
    return parsed.slice(0, limit);
  } catch (err) {
    console.debug('[BootTrace] Read recent traces fallback:', err);
    return [currentTrace];
  }
}

export function setSlowSyncState(active: boolean): void {
  if (slowSyncActive === active) return;
  slowSyncActive = active;
  if (active) {
    currentTrace.slowSyncShown = true;
    persistCurrentTrace();
  }
  slowSyncListeners.forEach((cb) => {
    try {
      cb(active);
    } catch (err) {
      console.debug('[BootScheduler] Slow-sync listener error:', err);
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BOOT_P1_SLOW_SYNC_EVENT, { detail: { slowSyncing: active } }));
  }
}

export function isP1SlowSyncing(): boolean {
  return slowSyncActive;
}

export function subscribeP1SlowSync(listener: (slow: boolean) => void): () => void {
  slowSyncListeners.add(listener);
  listener(slowSyncActive);
  return () => {
    slowSyncListeners.delete(listener);
  };
}

export function isP3NetworkIdleReady(): boolean {
  return p3ReadyFlag;
}

export function subscribeP3NetworkIdle(listener: () => void): () => void {
  if (p3ReadyFlag) {
    listener();
    return () => {};
  }
  p3ReadyListeners.add(listener);
  return () => {
    p3ReadyListeners.delete(listener);
  };
}

function markPerf(name: string): void {
  try {
    if (typeof performance !== 'undefined' && typeof performance.mark === 'function') {
      performance.mark(name);
    }
  } catch (err) {
    console.debug('[BootTrace] performance.mark skipped:', err);
  }
}

function recordBootJobEntry(entry: BootJobMetric): void {
  if (!Array.isArray(currentTrace.jobs)) {
    currentTrace.jobs = [];
  }
  currentTrace.jobs.push(entry);
  persistCurrentTrace();
}

export function traceBootJobSync<T>(job: string, phase: 'P0' | 'P1' | 'P3', fn: () => T): T {
  const startPerf = nowMs();
  const startMs = elapsedSinceBootMs();
  activeBootJobs.set(job, { startMs, phase });
  markPerf(`${job}:start`);
  let ok = true;
  try {
    return fn();
  } catch (err) {
    ok = false;
    throw err;
  } finally {
    const endPerf = nowMs();
    const endMs = elapsedSinceBootMs();
    activeBootJobs.delete(job);
    markPerf(`${job}:end`);
    const ms = Math.max(0, Math.round((endPerf - startPerf) * 10) / 10);
    recordBootJobEntry({ job, phase, startMs, endMs, ms, ok });
  }
}

export async function traceBootJob<T>(
  job: string,
  phase: 'P0' | 'P1' | 'P3',
  fn: () => Promise<T> | T,
): Promise<T> {
  const startPerf = nowMs();
  const startMs = elapsedSinceBootMs();
  activeBootJobs.set(job, { startMs, phase });
  markPerf(`${job}:start`);
  let ok = true;
  try {
    return await fn();
  } catch (err) {
    ok = false;
    throw err;
  } finally {
    const endPerf = nowMs();
    const endMs = elapsedSinceBootMs();
    activeBootJobs.delete(job);
    markPerf(`${job}:end`);
    const ms = Math.max(0, Math.round((endPerf - startPerf) * 10) / 10);
    recordBootJobEntry({ job, phase, startMs, endMs, ms, ok });
  }
}

export function getTopBootJobs(trace: BootTraceRecord, limit = 5): BootJobMetric[] {
  const jobs = Array.isArray(trace.jobs) ? trace.jobs : [];
  const aggregated = new Map<string, BootJobMetric>();
  for (const item of jobs) {
    const existing = aggregated.get(item.job);
    if (!existing || item.ms > existing.ms) {
      aggregated.set(item.job, item);
    }
  }
  return Array.from(aggregated.values())
    .sort((a, b) => b.ms - a.ms)
    .slice(0, limit);
}

function attributeLongTaskName(startPerfMs: number, durationMs: number): string {
  const offsetMs = Math.max(0, Math.round((startPerfMs - getBootOriginMs()) * 10) / 10);
  const endOffsetMs = offsetMs + Math.max(0, durationMs);

  let bestJob: string | null = null;
  let bestOverlap = 0;

  for (const [jobName, active] of activeBootJobs.entries()) {
    const overlap = Math.max(0, endOffsetMs - Math.max(offsetMs, active.startMs));
    if (overlap >= bestOverlap) {
      bestOverlap = overlap;
      bestJob = jobName;
    }
  }

  const jobs = Array.isArray(currentTrace.jobs) ? currentTrace.jobs : [];
  for (const job of jobs) {
    if (offsetMs <= job.endMs && endOffsetMs >= job.startMs) {
      const overlap = Math.min(endOffsetMs, job.endMs) - Math.max(offsetMs, job.startMs);
      if (overlap >= bestOverlap) {
        bestOverlap = overlap;
        bestJob = job.job;
      }
    }
  }

  return bestJob ?? `runtime:${offsetMs}`;
}

function assertColdBootLongTaskBudget(): void {
  if (!import.meta.env?.DEV) return;
  try {
    const coldBoots = getRecentBootTraces(10).filter((t) => t.launchMode === 'cold').slice(0, 3);
    if (coldBoots.length < 3) return;
    const violating = coldBoots.filter(
      (t) => t.maxPostP0LongTaskMs >= 150 || (t.severePostP0LongTasks?.length ?? 0) > 0,
    );
    if (violating.length > 0) {
      console.warn(
        '[BootScheduler] Dev cold-boot LongTask assertion failed across last 3 cold boots:',
        violating.map((t) => ({
          traceId: t.traceId,
          maxLongTask: t.maxPostP0LongTaskMs,
          severe: t.severePostP0LongTasks?.length ?? 0,
          topJobs: getTopBootJobs(t, 5),
        })),
      );
    }
  } catch (err) {
    console.debug('[BootScheduler] Dev cold-boot assertion skipped:', err);
  }
}

const recordedPreLongTaskKeys = new Set<string>();

function pushPreInteractiveLongTask(entry: BootLongTaskEntry): void {
  const key = `${entry.startMs}:${entry.durationMs}`;
  if (recordedPreLongTaskKeys.has(key)) return;
  recordedPreLongTaskKeys.add(key);
  currentTrace.preInteractiveLongTasks.push(entry);
}

function pushLongTaskEntry(entry: BootLongTaskEntry): void {
  const key = `${entry.startMs}:${entry.durationMs}`;
  if (recordedLongTaskKeys.has(key)) return;
  recordedLongTaskKeys.add(key);
  currentTrace.longTasksFirst5s.push(entry);
  if (entry.durationMs > currentTrace.maxPostP0LongTaskMs) {
    currentTrace.maxPostP0LongTaskMs = entry.durationMs;
  }
  if (entry.durationMs > 150) {
    currentTrace.severePostP0LongTasks.push(entry);
  }
}

export function disconnectBootLongTaskObserver(reason: LongTaskDisconnectReason = 'route-change'): void {
  if (longTaskObserverDisconnected) return;
  longTaskObserverDisconnected = true;
  currentTrace.longTaskObserverDisconnectedReason = reason;

  if (longTaskWindowTimer !== null) {
    clearTimeout(longTaskWindowTimer);
    longTaskWindowTimer = null;
  }
  if (longTaskRouteCleanup) {
    try {
      longTaskRouteCleanup();
    } catch (cleanupErr) {
      console.debug('[BootTrace] Route cleanup skipped:', cleanupErr);
    }
    longTaskRouteCleanup = null;
  }
  if (activeLongTaskObserver) {
    try {
      activeLongTaskObserver.disconnect();
    } catch (disconnectErr) {
      console.debug('[BootTrace] LongTaskObserver disconnect skipped:', disconnectErr);
    }
    activeLongTaskObserver = null;
  }
  persistCurrentTrace();
}

function installLongTaskObserver(ttiPerfMs: number): void {
  if (longTaskObserverInstalled || longTaskObserverDisconnected || typeof window === 'undefined') return;
  longTaskObserverInstalled = true;

  // Separate pre-interactive WebView cold-JS-parse tasks (< ttiPerfMs)
  // from post-interactive main-thread LongTasks (startMs >= ttiPerfMs within p0End + 4000ms).
  try {
    const win = window as Window & { __NOOR_BOOT_LONG_TASKS?: BootLongTaskEntry[] };
    if (Array.isArray(win.__NOOR_BOOT_LONG_TASKS)) {
      for (const entry of win.__NOOR_BOOT_LONG_TASKS) {
        if (entry.durationMs <= 50) continue;
        const attributed: BootLongTaskEntry = {
          ...entry,
          name:
            entry.name && entry.name !== 'self' && entry.name !== 'unknown'
              ? entry.name
              : attributeLongTaskName(entry.startMs, entry.durationMs),
        };
        if (entry.startMs < ttiPerfMs) {
          pushPreInteractiveLongTask(attributed);
        } else if (entry.startMs <= ttiPerfMs + 4000) {
          pushLongTaskEntry(attributed);
        }
      }
    }
  } catch (err) {
    console.debug('[BootTrace] Pre-JS long task import skipped:', err);
  }

  const onRouteChange = () => {
    disconnectBootLongTaskObserver('route-change');
  };
  window.addEventListener('popstate', onRouteChange, { once: true });
  window.addEventListener('noor:boot-route-changed', onRouteChange, { once: true });
  longTaskRouteCleanup = () => {
    window.removeEventListener('popstate', onRouteChange);
    window.removeEventListener('noor:boot-route-changed', onRouteChange);
  };

  try {
    if (typeof PerformanceObserver === 'undefined') return;
    const supported = (PerformanceObserver as unknown as { supportedEntryTypes?: string[] }).supportedEntryTypes;
    if (Array.isArray(supported) && !supported.includes('longtask')) return;

    const observer = new PerformanceObserver((list) => {
      if (longTaskObserverDisconnected) return;
      for (const entry of list.getEntries()) {
        if (entry.duration <= 50) continue;
        const startMs = Math.round(entry.startTime * 10) / 10;
        const durationMs = Math.round(entry.duration * 10) / 10;
        const attributedName = attributeLongTaskName(entry.startTime, durationMs);
        const formatted: BootLongTaskEntry = {
          name: attributedName,
          startMs,
          durationMs,
        };
        if (entry.startTime < ttiPerfMs) {
          pushPreInteractiveLongTask(formatted);
        } else if (entry.startTime <= ttiPerfMs + 4000) {
          pushLongTaskEntry(formatted);
        }
      }
      persistCurrentTrace();
    });
    activeLongTaskObserver = observer;
    observer.observe({ type: 'longtask', buffered: true });
    longTaskWindowTimer = setTimeout(() => {
      disconnectBootLongTaskObserver('window-cap');
    }, 4000);
  } catch (err) {
    console.debug('[BootTrace] LongTask PerformanceObserver unsupported:', err);
  }
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0 || typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => resolve());
      return;
    }
    setTimeout(resolve, 0);
  });
}

/**
 * Yields back to the browser event loop between P1/P3 chunks so main-thread slices stay <=30ms
 * and user touches/scrolls remain responsive at 60 FPS.
 */
export function yieldToMainThread(preferIdle = true, timeoutMs = 450): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (preferIdle && typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(() => resolve(), { timeout: timeoutMs });
      return;
    }
    setTimeout(resolve, 0);
  });
}

/**
 * Marks P0 complete (first paint interactive = TTI), unlocks splash listeners,
 * and starts the 5-second post-interactive long-task monitor.
 */
export function markP0Interactive(opts?: { homeCacheHit?: boolean }): number {
  if (currentTrace.p0EndMs !== null) {
    return currentTrace.ttiMs ?? currentTrace.p0EndMs;
  }
  const elapsed = elapsedSinceBootMs();
  const perfNow = nowMs();
  currentTrace.p0EndMs = elapsed;
  currentTrace.ttiMs = elapsed;
  currentTrace.homeCacheHit = Boolean(opts?.homeCacheHit);
  currentTrace.status = 'interactive';
  installLongTaskObserver(perfNow);
  persistCurrentTrace();
  recordBootBreadcrumb('BOOT_P0', `Interactive (TTI=${elapsed}ms, cacheHit=${currentTrace.homeCacheHit})`);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BOOT_P0_COMPLETE_EVENT, { detail: { ttiMs: elapsed } }));
  }
  return elapsed;
}

export function getRemainingSplashBudgetMs(targetCapMs = 750): number {
  return Math.max(0, Math.round(targetCapMs - elapsedSinceBootMs()));
}

export function markSplashDismissed(): void {
  if (currentTrace.splashDismissMs !== null) return;
  const bootOrigin = getBootOriginMs();
  let dismissAtMs = elapsedSinceBootMs();
  if (typeof window !== 'undefined') {
    const win = window as Window & {
      __NOOR_SPLASH_DISMISSED_AT?: number;
      __NOOR_DISMISS_SPLASH?: () => void;
    };
    win.__NOOR_DISMISS_SPLASH?.();
    if (typeof win.__NOOR_SPLASH_DISMISSED_AT === 'number' && Number.isFinite(win.__NOOR_SPLASH_DISMISSED_AT)) {
      const preBootElapsed = Math.max(0, Math.round((win.__NOOR_SPLASH_DISMISSED_AT - bootOrigin) * 10) / 10);
      dismissAtMs = Math.min(dismissAtMs, preBootElapsed);
    } else if (typeof window.requestAnimationFrame === 'function') {
      currentTrace.splashDismissMs = dismissAtMs;
      window.requestAnimationFrame((rafTs) => {
        const ts = typeof win.__NOOR_SPLASH_DISMISSED_AT === 'number' && Number.isFinite(win.__NOOR_SPLASH_DISMISSED_AT)
          ? win.__NOOR_SPLASH_DISMISSED_AT
          : rafTs;
        const rafElapsed = Math.max(0, Math.round((ts - bootOrigin) * 10) / 10);
        currentTrace.splashDismissMs = rafElapsed;
        persistCurrentTrace();
        recordBootBreadcrumb('BOOT_SPLASH', `Splash dismissed at ${currentTrace.splashDismissMs}ms (rAF)`);
      });
      persistCurrentTrace();
      return;
    }
  }
  currentTrace.splashDismissMs = dismissAtMs;
  persistCurrentTrace();
  recordBootBreadcrumb('BOOT_SPLASH', `Splash dismissed at ${currentTrace.splashDismissMs}ms`);
}

export function recordAlarmArmed(count: number, reason?: AlarmStatusReason): void {
  // Latch boot-time alarm readiness once non-zero alarms are armed (or on first boot report)
  // so subsequent route changes and reschedules never overwrite the initial boot timing.
  if (
    currentTrace.alarmArmedAtMs === null ||
    (currentTrace.alarmArmedCount === 0 && count > 0 && elapsedSinceBootMs() <= 10000)
  ) {
    currentTrace.alarmArmedAtMs = elapsedSinceBootMs();
  }
  currentTrace.alarmArmedCount = Math.max(currentTrace.alarmArmedCount, count);
  if (reason) {
    currentTrace.alarmStatusReason = reason;
  } else if (count > 0) {
    currentTrace.alarmStatusReason = 'armed';
  }
  persistCurrentTrace();
  recordBootBreadcrumb('BOOT_ALARM', `Alarms (${currentTrace.alarmStatusReason ?? 'armed'}: ${count}) at ${currentTrace.alarmArmedAtMs}ms`);
}

export interface P1TaskSpec {
  name: string;
  job?: string;
  delayMs?: number;
  allowOffline?: boolean;
  run: () => Promise<void> | void;
}

/**
 * Executes P1 initialization tasks sequentially across staggered idle slices
 * (rAF + setTimeout/requestIdleCallback, <=30ms per slice) while NEVER blocking Home pointer-events.
 * Shows the header "Syncing alarms..." chip only if P1 exceeds 3000ms.
 */
export async function runP1IdleChunks(tasks: P1TaskSpec[]): Promise<void> {
  if (p1Started) return;
  p1Started = true;
  bootOrchestratorStarted = true;
  p1Completed = false;
  p1CompletionPromise = new Promise<void>((resolve) => {
    p1CompletionResolver = resolve;
  });
  currentTrace.p1StartMs = elapsedSinceBootMs();
  persistCurrentTrace();

  const slowTimer =
    typeof window !== 'undefined'
      ? setTimeout(() => {
          if (!p1Completed) {
            setSlowSyncState(true);
          }
        }, P1_SLOW_SYNC_THRESHOLD_MS)
      : null;

  try {
    for (const task of tasks) {
      if (typeof task.delayMs === 'number' && task.delayMs > 0) {
        const remaining = task.delayMs - elapsedSinceBootMs();
        if (remaining > 0) {
          await waitMs(remaining);
        }
      }
      await yieldFrame();
      await yieldToMainThread(true, 350);
      const t0 = nowMs();
      const startSinceBoot = elapsedSinceBootMs();
      const jobName = task.job ?? task.name;
      let ok = true;
      try {
        await traceBootJob(jobName, 'P1', task.run);
      } catch (err) {
        ok = false;
        console.warn(`[BootScheduler] P1 chunk "${task.name}" failed:`, err);
      }
      const durationMs = Math.round((nowMs() - t0) * 10) / 10;
      currentTrace.chunks.push({
        name: task.name,
        phase: 'P1',
        startMs: startSinceBoot,
        durationMs,
        ok,
      });
      persistCurrentTrace();
    }
  } finally {
    p1Completed = true;
    p1CompletionResolver?.();
    p1CompletionResolver = null;
    if (slowTimer !== null) clearTimeout(slowTimer);
    setSlowSyncState(false);
    currentTrace.p1EndMs = elapsedSinceBootMs();
    currentTrace.p1DurationMs =
      currentTrace.p1StartMs !== null
        ? Math.max(0, Math.round((currentTrace.p1EndMs - currentTrace.p1StartMs) * 10) / 10)
        : 0;
    if (currentTrace.status !== 'settled') {
      currentTrace.status = 'p1-complete';
    }
    disconnectBootLongTaskObserver('p1-complete');
    persistCurrentTrace();
    assertColdBootLongTaskBudget();
    recordBootBreadcrumb('BOOT_P1', `P1 complete in ${currentTrace.p1DurationMs}ms`);
  }
}

/**
 * P2 — Lazy-on-first-visit feature initialization (0ms on Home cold boot).
 */
export function markP2FeatureVisited(feature: P2FeatureKey, initFn?: () => void | Promise<unknown>): void {
  if (p2InitializedSet.has(feature)) return;
  p2InitializedSet.add(feature);
  if (!currentTrace.p2Triggered.includes(feature)) {
    currentTrace.p2Triggered.push(feature);
    persistCurrentTrace();
  }
  recordBootBreadcrumb('BOOT_P2', `Lazy-initialized P2 feature: ${feature}`);
  if (initFn) {
    Promise.resolve()
      .then(() => initFn())
      .catch((err) => console.debug(`[BootScheduler] P2 ${feature} init skipped:`, err));
  }
}

/**
 * P3 — Network-idle background prefetch (OTA update check, greeting warm-up, bullion rates, mosques prefetch).
 * Runs strictly AFTER interactive + P1 (>= 2200ms, never in first 2s) and skips network hits when offline.
 */
export function scheduleP3NetworkIdle(tasks: P1TaskSpec[], delayMs = P3_NETWORK_IDLE_DELAY_MS): void {
  if (p3Scheduled || typeof window === 'undefined') return;
  p3Scheduled = true;
  const effectiveDelayMs = Math.max(P3_NETWORK_IDLE_DELAY_MS, delayMs);

  setTimeout(async () => {
    await p1CompletionPromise;
    await yieldFrame();
    await yieldToMainThread(true, 1500);
    currentTrace.p3StartMs = elapsedSinceBootMs();
    p3ReadyFlag = true;
    p3ReadyListeners.forEach((cb) => {
      try {
        cb();
      } catch (err) {
        console.debug('[BootScheduler] P3 listener error:', err);
      }
    });
    window.dispatchEvent(new CustomEvent(BOOT_P3_READY_EVENT));

    const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    for (const task of tasks) {
      if (!online && !task.allowOffline) {
        currentTrace.chunks.push({
          name: `${task.name}:offline-skipped`,
          phase: 'P3',
          startMs: elapsedSinceBootMs(),
          durationMs: 0,
          ok: true,
        });
        continue;
      }
      await yieldFrame();
      await yieldToMainThread(true, 1500);
      const t0 = nowMs();
      const startSinceBoot = elapsedSinceBootMs();
      const jobName = task.job ?? task.name;
      let ok = true;
      try {
        await traceBootJob(jobName, 'P3', task.run);
      } catch (err) {
        ok = false;
        console.debug(`[BootScheduler] P3 "${task.name}" skipped cleanly:`, err);
      }
      currentTrace.chunks.push({
        name: task.name,
        phase: 'P3',
        startMs: startSinceBoot,
        durationMs: Math.round((nowMs() - t0) * 10) / 10,
        ok,
      });
    }

    currentTrace.p3EndMs = elapsedSinceBootMs();
    currentTrace.p3DurationMs =
      currentTrace.p3StartMs !== null
        ? Math.max(0, Math.round((currentTrace.p3EndMs - currentTrace.p3StartMs) * 10) / 10)
        : 0;
    currentTrace.status = 'settled';
    persistCurrentTrace();
    recordBootBreadcrumb('BOOT_P3', `P3 network-idle settled (${tasks.length} tasks)`);
  }, effectiveDelayMs);
}

/**
 * Helper for test harness: resets scheduler state between synthetic trace runs.
 */
export function __resetBootSchedulerForTest(launchMode: 'cold' | 'warm' = 'cold'): void {
  bootOrchestratorStarted = false;
  p1Started = false;
  p1Completed = false;
  p1CompletionResolver = null;
  p1CompletionPromise = Promise.resolve();
  p3Scheduled = false;
  p3ReadyFlag = false;
  slowSyncActive = false;
  longTaskObserverInstalled = false;
  longTaskObserverDisconnected = false;
  if (longTaskWindowTimer !== null) {
    clearTimeout(longTaskWindowTimer);
    longTaskWindowTimer = null;
  }
  if (longTaskRouteCleanup) {
    longTaskRouteCleanup();
    longTaskRouteCleanup = null;
  }
  if (activeLongTaskObserver) {
    try {
      activeLongTaskObserver.disconnect();
    } catch (disconnectErr) {
      console.debug('[BootTrace] Reset disconnect skipped:', disconnectErr);
    }
    activeLongTaskObserver = null;
  }
  recordedLongTaskKeys.clear();
  recordedPreLongTaskKeys.clear();
  activeBootJobs.clear();
  p2InitializedSet.clear();
  currentTrace = {
    traceId: `boot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    startedAtIso: new Date().toISOString(),
    launchMode,
    homeCacheHit: false,
    fontStrategy: 'async-swap',
    p0StartMs: getBootOriginMs(),
    p0EndMs: null,
    ttiMs: null,
    splashDismissMs: null,
    p1StartMs: null,
    p1EndMs: null,
    p1DurationMs: null,
    alarmArmedAtMs: null,
    alarmArmedCount: 0,
    alarmStatusReason: 'pending',
    p2Triggered: [],
    p3StartMs: null,
    p3EndMs: null,
    p3DurationMs: null,
    chunks: [],
    jobs: [],
    preInteractiveLongTasks: [],
    longTasksFirst5s: [],
    severePostP0LongTasks: [],
    maxPostP0LongTaskMs: 0,
    slowSyncShown: false,
    status: 'booting',
  };
  persistCurrentTrace();
}
