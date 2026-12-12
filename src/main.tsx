import { initThemeEngine } from "@/lib/theme-engine";
import { initCrashLogger } from "@/lib/crash-logger";
import { freeUpLocalStorageQuota } from "@/lib/cache-manager";
import { installGlobalZoomLock, applyNativeAndroidViewportLock } from "@/lib/zoom-lock";
import { platformCapabilities } from "@/lib/platform-capabilities";
import {
  checkAndRecordStartupCrash,
  markStartupStep,
  completeStartupStep,
} from "@/lib/startup-breadcrumb";

// Global History Stack Guard:
// In a single-page Capacitor mobile application, hardware back navigation is managed
// deterministically via route hierarchy (Sub-page -> Parent Tab -> Home -> exitApp).
// Wrapping window.history.pushState to delegate to window.history.replaceState locks
// window.history.length <= 2 at all times, preventing WebView history bloating and loops.
if (typeof window !== 'undefined' && window.history && typeof window.history.replaceState === 'function') {
  try {
    const originalReplaceState = window.history.replaceState.bind(window.history);
    window.history.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
      return originalReplaceState(data, unused, url);
    };
  } catch (e) {
    // History pushState wrap fallback if window.history is restricted or read-only
    console.warn("Could not wrap window.history.pushState:", e);
  }
}

// 0. Initialize theme engine and global pinch/double-tap zoom lock before React mounts
try {
  initThemeEngine();
} catch {
  // Silent fallback for theme engine bootstrap
}
try {
  const isNativeAndroid = platformCapabilities.isNativeAndroid;
  applyNativeAndroidViewportLock(isNativeAndroid);
  if (platformCapabilities.isWeb && typeof document !== 'undefined') {
    document.documentElement.classList.add('siraj-web-shell');
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => undefined);
    }
  }
  installGlobalZoomLock(isNativeAndroid);
} catch (zoomErr) {
  console.warn("Global zoom lock initialization skipped:", zoomErr);
}

// 1. Initialize crash loggers and inspect breadcrumb from previous launch BEFORE anything else
try {
  initCrashLogger();
  checkAndRecordStartupCrash();
} catch (e) {
  console.warn("Crash logger / startup breadcrumb check failed:", e);
}

// 2. Proactively run Quota Guardian to prune any bloated temporary caches before mounting
try {
  freeUpLocalStorageQuota();
} catch (e) {
  console.warn("Quota guardian startup cleanup failed:", e);
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import './lib/i18n-new'; // Initialize offline-first i18n (EN synchronous; secondary locales lazy)
import { LanguageProvider } from "@/contexts/LanguageContext-new";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { isLowEndDevice } from "@/lib/performance-optimizations";

// 2. Mount React application root with breadcrumb tracing
markStartupStep('boot-main');
try {
  const rootElement = document.getElementById("root");
  if (rootElement) {
    createRoot(rootElement).render(
      <StrictMode>
        <AppErrorBoundary>
          <ErrorBoundary>
            <LanguageProvider>
              <App />
            </LanguageProvider>
          </ErrorBoundary>
        </AppErrorBoundary>
      </StrictMode>
    );
  } else {
    console.error("Root element not found");
  }
} catch (e) {
  console.error("boot-main rendering threw:", e);
  try {
    document.documentElement.classList.remove('splash-active');
    document.body.classList.remove('splash-active');
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    document.documentElement.style.touchAction = '';
    document.body.style.touchAction = '';
    document.getElementById('initial-splash')?.remove();
    document.getElementById('static-splash')?.remove();
  } catch (cleanErr) {
    console.warn("Failed to remove splash after boot error:", cleanErr);
  }
} finally {
  completeStartupStep('boot-main');
}

// Defer low-end device detection until after React root is created
try {
  if (isLowEndDevice()) {
    document.documentElement.classList.add("low-end-device");
  }
} catch (e) {
  console.warn("isLowEndDevice failed:", e);
}

// Stale Vite PWA SW cleanup in Dev AND Native Capacitor Android APK (never intercept Android WebView streams)
if ((import.meta.env.DEV || platformCapabilities.isNativeAndroid) && 'serviceWorker' in navigator) {
  const isNative = platformCapabilities.isNativeAndroid;
  (async () => {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      if (registrations.length > 0) {
        await Promise.all(registrations.map((r) => r.unregister()));
      }

      if ("caches" in window) {
        const keys = await caches.keys();
        // On Native APK preserve offline user downloads (`noor-offline-*`); purge only SW/shell runtime caches
        const toDelete = isNative
          ? keys.filter((k) => k.startsWith('workbox-') || k.startsWith('siraj-'))
          : keys;
        await Promise.all(toDelete.map((k) => caches.delete(k)));
      }

      if (navigator.serviceWorker.controller) {
        const reloadKey = isNative ? "native-sw-detach-reload" : "dev-sw-detach-reload";
        if (!sessionStorage.getItem(reloadKey)) {
          sessionStorage.setItem(reloadKey, "1");
          window.location.reload();
        }
      }
    } catch (err) {
      console.warn("Failed to unregister Service Worker:", err);
    }
  })();
}
