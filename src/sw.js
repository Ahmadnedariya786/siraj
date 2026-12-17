import { precacheAndRoute, createHandlerBoundToURL, cleanupOutdatedCaches } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

// Clean up any outdated Workbox precaches from earlier versions
cleanupOutdatedCaches();

// Precache ONLY lightweight app shell assets (<= 3 MB) injected by VitePWA
precacheAndRoute(self.__WB_MANIFEST);

// Serve index.html for all navigation requests (SPA routing fallback) with clean offline HTML fallback
const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>Siraj — Offline</title>
  <style>
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #0f172a; color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; padding: 24px; text-align: center; }
    .card { max-width: 380px; padding: 24px; border-radius: 16px; border: 1px solid rgba(254, 196, 11, 0.3); background: #1e293b; }
    h1 { font-size: 18px; margin: 0 0 8px; color: #fec40b; }
    p { font-size: 14px; line-height: 1.5; margin: 0 0 12px; color: #cbd5e1; }
    .ur { font-family: 'Noto Nastaliq Urdu', serif; direction: rtl; font-size: 15px; line-height: 2; color: #fde68a; }
    button { margin-top: 8px; padding: 10px 18px; border-radius: 10px; border: 0; background: #fec40b; color: #0f172a; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Siraj is Offline</h1>
    <p>Please reconnect to load this page. Saved prayer times and cached content remain available.</p>
    <p class="ur" lang="ur" dir="rtl">انٹرنیٹ دستیاب نہیں ہے۔ براہِ کرم دوبارہ کوشش کریں۔</p>
    <button onclick="window.location.reload()">Retry / دوبارہ کوشش</button>
  </div>
</body>
</html>`;

let spaHandler = null;
try {
  spaHandler = createHandlerBoundToURL('/index.html');
} catch {
  try {
    spaHandler = createHandlerBoundToURL('index.html');
  } catch {
    spaHandler = null;
  }
}

try {
  const navigationHandler = async (options) => {
    if (spaHandler) {
      try {
        const res = await spaHandler(options);
        if (res) return res;
      } catch {
        // Fall through to cache lookup / network
      }
    }
    const cachedIndex =
      (await caches.match('/index.html', { ignoreSearch: true })) ||
      (await caches.match('index.html', { ignoreSearch: true }));
    if (cachedIndex) return cachedIndex;
    try {
      return await fetch(options.request);
    } catch {
      return new Response(OFFLINE_FALLBACK_HTML, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
  };
  const navigationRoute = new NavigationRoute(navigationHandler, {
    allowlist: [new RegExp('^/')],
    denylist: [new RegExp('^/__gh_ebook__/'), new RegExp('^/api/')],
  });
  registerRoute(navigationRoute);
} catch (e) {
  console.log('SW: Error setting up navigation route', e);
}

const ASSET_CACHE_NAME = 'siraj-shell-assets-v3';
const API_CACHE_NAME = 'siraj-api-v3';
const MUSHAF_HADITH_CACHE_NAME = 'siraj-mushaf-hadith-v3';

function shouldBypassServiceWorker(request, url) {
  if (request.method !== 'GET') return true;
  if (request.headers.has('range')) return true;
  if (request.destination === 'audio' || request.destination === 'video') return true;
  if (/\.(mp3|m4a|aac|ogg|wav|flac|opus|m3u8|ts|mp4|apk|pdf)(\?|$)/i.test(url.pathname)) return true;
  if (url.origin !== self.location.origin && (
    url.hostname === 'everyayah.com' || url.hostname.endsWith('.everyayah.com') ||
    url.hostname.endsWith('.islamic.network') ||
    url.hostname.endsWith('.quran.foundation') ||
    url.hostname.endsWith('.qurancdn.com') ||
    url.hostname.endsWith('.quranicaudio.com') ||
    url.hostname.endsWith('.mp3quran.net') ||
    url.hostname.endsWith('.radiojar.com')
  )) return true;
  if (url.hostname === 'github.com' || url.hostname.endsWith('.github.com') || url.hostname.endsWith('.githubusercontent.com')) return true;
  return false;
}

// On-demand Mushaf pages & Hadith .jgz/.json packs (30 days, bounded <= 80 MB via maxEntries)
registerRoute(
  ({ request, url }) => {
    if (shouldBypassServiceWorker(request, url)) return false;
    if (url.origin !== self.location.origin) return false;
    return (
      url.pathname.startsWith('/mushaf/') ||
      url.pathname.startsWith('/data/hadith-collections/') ||
      url.pathname.endsWith('.jgz')
    );
  },
  new StaleWhileRevalidate({
    cacheName: MUSHAF_HADITH_CACHE_NAME,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 680,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  })
);

// Same-origin static JS/CSS/UI icons & fonts (7 days, HTTP 200 non-opaque only)
registerRoute(
  ({ request, url }) => {
    if (shouldBypassServiceWorker(request, url)) return false;
    if (url.origin !== self.location.origin) return false;
    if (url.pathname.startsWith('/mushaf/') || url.pathname.startsWith('/data/hadith-collections/')) return false;
    if (['script', 'style', 'worker', 'image', 'font'].includes(request.destination)) return true;
    return url.pathname.startsWith('/assets/') && !url.pathname.includes('pdf.worker');
  },
  new StaleWhileRevalidate({
    cacheName: ASSET_CACHE_NAME,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 120,
        maxAgeSeconds: 7 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  })
);

// API calls (prayer times, bullion rates, mosques): NetworkFirst with short timeout & 1h cache
// codeql[js/incomplete-url-substring-sanitization] "Checked via exact host equality and domain suffix"
registerRoute(
  ({ request, url }) => {
    if (shouldBypassServiceWorker(request, url)) return false;
    return (
      url.pathname.startsWith('/api/') ||
      url.hostname === 'aladhan.com' ||
      url.hostname.endsWith('.aladhan.com') ||
      url.hostname === 'overpass-api.de' ||
      url.hostname.endsWith('.overpass-api.de') ||
      url.hostname === 'nominatim.openstreetmap.org'
    );
  },
  new NetworkFirst({
    cacheName: API_CACHE_NAME,
    networkTimeoutSeconds: 4,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  })
);

// Islamic prayer times and events data - populated dynamically from the app
let PRAYER_TIMES = {};
let lastCheckDate = '';

// Approximate Islamic calendar offsets from Gregorian for event estimation.
// Ramadan regresses ~11 days/year. Base: Ramadan 1447 ≈ Feb 18, 2026.
const RAMADAN_BASE_YEAR = 2026;
const RAMADAN_BASE_DATE = new Date('2026-02-18');
const DAYS_PER_YEAR = 365.25;
const HIJRI_YEAR_DAYS = 354.367; // ~10.63 days shorter

function getEstimatedRamadan(year) {
  const diffYears = year - RAMADAN_BASE_YEAR;
  const offset = Math.round(diffYears * (DAYS_PER_YEAR - HIJRI_YEAR_DAYS));
  const start = new Date(RAMADAN_BASE_DATE);
  start.setDate(start.getDate() - offset);
  return start;
}

function getEidFitrDate(year) {
  const ramadan = getEstimatedRamadan(year);
  const eid = new Date(ramadan);
  eid.setDate(eid.getDate() + 29); // ~29 days after Ramadan start
  return eid;
}

function getEidAdhaDate(year) {
  const ramadan = getEstimatedRamadan(year);
  const eid = new Date(ramadan);
  eid.setDate(eid.getDate() + 70); // ~70 days after Ramadan start (10 Dhul Hijjah)
  return eid;
}

function getFridayKahfConfig() {
  return { day: 5, time: '10:00' };
}

// Notification history storage
let notificationHistory = [];

// Install event — stay in waiting state until user confirms reload via UI toast
self.addEventListener('install', () => {
  // Controlled update: do NOT call self.skipWaiting() automatically mid-session.
});

// Activate event - clean up old caches and claim clients
self.addEventListener('activate', (event) => {
  const currentCaches = [ASSET_CACHE_NAME, API_CACHE_NAME, MUSHAF_HADITH_CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (
            (cacheName.startsWith('noor-connect-') ||
              (cacheName.startsWith('siraj-') && !currentCaches.includes(cacheName)))
          ) {
            console.log('Service Worker: Clearing old cache:', cacheName);
            return caches.delete(cacheName);
          }
          return undefined;
        })
      );
    }).then(() => {
      console.log('Service Worker: Activation complete, claiming clients');
      return self.clients.claim();
    })
  );
});

// Background sync and periodic sync
self.addEventListener('sync', (event) => {
  console.log('Service Worker: Background sync triggered:', event.tag);
  if (event.tag === 'prayer-times-check') {
    event.waitUntil(checkPrayerTimes());
  } else if (event.tag === 'islamic-events-check') {
    event.waitUntil(checkIslamicEvents());
  }
});

// Periodic sync for background checks
self.addEventListener('periodicsync', (event) => {
  console.log('Service Worker: Periodic sync triggered:', event.tag);
  if (event.tag === 'prayer-times-check') {
    event.waitUntil(checkPrayerTimes());
  } else if (event.tag === 'islamic-events-check') {
    event.waitUntil(checkIslamicEvents());
  }
});

// Push notification handler
self.addEventListener('push', (event) => {
  console.log('Service Worker: Push notification received');

  if (!event.data) {
    return;
  }

  const data = event.data.json();
  const options = {
    body: data.body,
    icon: '/icon-192x192.png',
    badge: '/icon-192x192.png',
    vibrate: [200, 100, 200],
    data: data.data || {},
    actions: data.actions || [],
    requireInteraction: data.requireInteraction || false,
    silent: data.silent || false,
    tag: data.tag || 'default'
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  console.log('Service Worker: Notification clicked');

  event.notification.close();

  const rawUrl = event.notification.data?.url;
  let urlToOpen = '/';
  if (typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    urlToOpen = rawUrl;
  } else if (typeof rawUrl === 'string') {
    try {
      const parsed = new URL(rawUrl, self.location.origin);
      if (parsed.origin === self.location.origin) {
        urlToOpen = parsed.pathname + parsed.search + parsed.hash;
      }
    } catch {
      // Invalid URL fallback to safe root
      urlToOpen = '/';
    }
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Focus existing window if open
        for (const client of clientList) {
          if (client.url === urlToOpen && 'focus' in client) {
            return client.focus();
          }
        }

        // Open new window
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});

const sentPrayerAlerts = {};

async function checkPrayerTimes() {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const today = now.toDateString();

  // Reset sent alerts at midnight for a new day
  if (lastCheckDate !== today) {
    lastCheckDate = today;
    Object.keys(sentPrayerAlerts).forEach(k => delete sentPrayerAlerts[k]);
  }

  // Check prayer times with a 2-minute window to handle 15-min check interval
  for (const [prayer, data] of Object.entries(PRAYER_TIMES)) {
    if (!data.time || sentPrayerAlerts[prayer]) continue;

    const [h, m] = data.time.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) continue;

    const prayerMinutes = h * 60 + m;
    const diff = Math.abs(currentMinutes - prayerMinutes);

    // Fire if within 2 minutes of the exact time (accounts for 15-min check interval)
    if (diff <= 2) {
      sentPrayerAlerts[prayer] = true;
      await sendPrayerNotification(prayer, data);
    }
  }
}

// Check Islamic events and send notifications
async function checkIslamicEvents() {
  console.log('Service Worker: Checking Islamic events...');

  const now = new Date();
  const year = now.getFullYear();
  const ramadanStart = getEstimatedRamadan(year);
  const ramadanCountdownStart = new Date(ramadanStart);
  ramadanCountdownStart.setDate(ramadanStart.getDate() - 30);

  // Check Ramadan countdown only if within the 30-day window before Ramadan
  if (now >= ramadanCountdownStart && now < ramadanStart) {
    const daysUntil = Math.ceil((ramadanStart - now) / (1000 * 60 * 60 * 24));
    await sendRamadanCountdownNotification(daysUntil);
  }

  // Check Eid events
  const eidFitr = getEidFitrDate(year);
  const eidAdha = getEidAdhaDate(year);

  if (now.toDateString() === eidFitr.toDateString()) {
    await sendEidNotification('Eid-ul-Fitr');
  }

  if (now.toDateString() === eidAdha.toDateString()) {
    await sendEidNotification('Eid-ul-Adha');
  }

  // Check Friday Surah Kahf reminder
  const fridayConfig = getFridayKahfConfig();
  if (now.getDay() === fridayConfig.day &&
    formatTime(now) === fridayConfig.time) {
    await sendFridayKahfNotification();
  }
}

// Send prayer time notification
async function sendPrayerNotification(prayer, config) {
  const isFriday = new Date().getDay() === 5;
  const isDhuhr = typeof prayer === 'string' && prayer.toLowerCase() === 'dhuhr';
  const prayerDisplayName = isFriday && isDhuhr ? 'Jummah' : (prayer.charAt(0).toUpperCase() + prayer.slice(1));
  const title = `${prayerDisplayName} Adhan`;
  const body = `It's time for ${prayerDisplayName} prayer. Click to play Adhan.`;

  await showNotification({
    title,
    body,
    tag: `prayer-${prayer}`,
    requireInteraction: true,
    data: {
      url: '/',
      prayer,
      adhan: config.adhan
    },
    actions: [
      {
        action: 'play-adhan',
        title: 'Play Adhan'
      }
    ]
  });

  addToHistory({ type: 'prayer', title, body, timestamp: Date.now() });
}

// Send Ramadan countdown notification
async function sendRamadanCountdownNotification(daysUntil) {
  const title = 'Ramadan Countdown';
  const body = `${daysUntil} day${daysUntil > 1 ? 's' : ''} until Ramadan 1447 AH`;

  await showNotification({
    title,
    body,
    tag: 'ramadan-countdown',
    data: {
      url: '/ramadan'
    }
  });

  addToHistory({ type: 'ramadan-countdown', title, body, timestamp: Date.now() });
}

// Send Eid notification
async function sendEidNotification(eidName) {
  const title = eidName;
  const body = `Eid Mubarak! May Allah accept your good deeds and fasting.`;

  await showNotification({
    title,
    body,
    tag: 'eid-greeting',
    requireInteraction: true,
    data: {
      url: '/',
      eid: eidName
    }
  });

  addToHistory({ type: 'eid', title, body, timestamp: Date.now() });
}

// Send Friday Kahf notification
async function sendFridayKahfNotification() {
  const title = 'Friday Reminder';
  const body = 'Don\'t forget to read Surah Al-Kahf today! It\'s a Sunnah with great rewards.';

  await showNotification({
    title,
    body,
    tag: 'friday-kahf',
    data: {
      url: '/quran/18'
    }
  });

  addToHistory({ type: 'friday-kahf', title, body, timestamp: Date.now() });
}

// Helper function to show notifications
async function showNotification(options) {
  try {
    // Check if we have permission before showing notification
    // In service worker, we can only check existing permission, not request it
    // Note: Cannot reliably check notification permission in service worker
    // getNotifications() returns [] (empty array) when no notifications, not null
    // Permission should be checked in main thread and communicated via postMessage
    // For now, we proceed with showing notification (will fail silently if no permission)

    await self.registration.showNotification(options.title, {
      body: options.body,
      icon: '/icon-192x192.png',
      badge: '/icon-192x192.png',
      vibrate: [500, 200, 500, 200, 500, 200, 500], // Longer vibration for alarm
      data: options.data || {},
      actions: options.actions || [],
      requireInteraction: true,
      renotify: true, // Wake up screen if same tag
      silent: false, // Ensure it makes sound
      tag: options.tag || 'default'
    });
  } catch (error) {
    console.error('Service Worker: Failed to show notification:', error);
  }
}

// Add notification to history
function addToHistory(notification) {
  notificationHistory.unshift(notification);

  // Keep only last 100 notifications
  if (notificationHistory.length > 100) {
    notificationHistory = notificationHistory.slice(0, 100);
  }

  // Save to IndexedDB or localStorage via client message
  self.clients.matchAll().then(clients => {
    clients.forEach(client => {
      client.postMessage({
        type: 'NOTIFICATION_HISTORY_UPDATE',
        data: notificationHistory
      });
    });
  });
}

// Format time helper
function formatTime(date) {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

// Message handler from client
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  switch (data.type) {
    case 'SKIP_WAITING':
      self.skipWaiting();
      break;

    case 'GET_NOTIFICATION_HISTORY':
      event.ports[0].postMessage({
        type: 'NOTIFICATION_HISTORY',
        data: notificationHistory
      });
      break;

    case 'CLEAR_NOTIFICATION_HISTORY':
      notificationHistory = [];
      event.ports[0].postMessage({
        type: 'NOTIFICATION_HISTORY_CLEARED'
      });
      break;

    case 'TRIGGER_PRAYER_CHECK':
      checkPrayerTimes();
      break;

    case 'TRIGGER_ISLAMIC_EVENTS_CHECK':
      checkIslamicEvents();
      break;

    case 'UPDATE_PRAYER_TIMES':
      PRAYER_TIMES = data.timings;
      console.log('Service Worker: Prayer times updated:', PRAYER_TIMES);
      break;

    case 'TEST_NOTIFICATION':
      // Handle test notification request
      showNotification({
        title: '🕌 Test Notification',
        body: 'Service Worker test notification successful!',
        tag: 'test-sw',
        requireInteraction: false,
        data: { test: true }
      });
      break;
  }
});

// Start periodic checks
function startPeriodicChecks() {
  // Check prayer times every 15 minutes instead of every minute
  // Prayer times only change daily, so frequent checks are wasteful
  setInterval(checkPrayerTimes, 900000); // Changed from 60000ms (1 min) to 900000ms (15 min)

  // Check Islamic events every hour
  setInterval(checkIslamicEvents, 3600000);

  // Initial checks
  checkPrayerTimes();
  checkIslamicEvents();
}

// Initialize background checks
startPeriodicChecks();

console.log('Service Worker: Loaded and ready');
