/**
 * Timeout-Hardened README Screenshot Capture for Siraj v3.0.0
 *
 * Serves production `dist/` over 127.0.0.1 and drives headless Chrome via CDP
 * (zero external npm dependencies) at 360x800 DPR 2.
 * Hard 60s global timeout; always closes HTTP server and Chrome in `finally`.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 4179;
const CDP_PORT = 9229;
const HARD_TIMEOUT_MS = 60_000;
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const SCREENSHOTS_DIR = path.resolve(__dirname, '..', 'assets', 'screenshots');
const TEMP_USER_DATA = path.resolve(__dirname, '..', '.chrome-temp-profile');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
};

const TARGETS = [
  { name: '1_home.png', path: '/', theme: 'oxford-gold', delay: 2200, label: 'Home Dashboard (Oxford Gold)' },
  { name: '2_quran_hub.png', path: '/quran', theme: 'madinah-emerald', delay: 1800, label: 'Quran Hub (Madinah Emerald)' },
  { name: '3_mushaf_tajweed.png', path: '/quran/55', theme: 'madinah-emerald', delay: 2500, label: 'Tajweed Mushaf (Madinah Emerald)' },
  { name: '4_zakat_calculator.png', path: '/zakat', theme: 'kiswah-noir', delay: 1800, label: 'Zakat Calculator (Haramain Noir)' },
  { name: '5_tafsir_hadith.png', path: '/hadith', theme: 'istanbul-sapphire', delay: 1800, label: 'Tafsir & Hadith Hub (Royal Sapphire)' },
  { name: '6_qibla_compass.png', path: '/qibla', theme: 'imperial-violet', delay: 1800, label: 'Qibla Compass (Imperial Violet)' },
  { name: '7_live_makkah.png', path: '/live', theme: 'burgundy-velvet', delay: 1800, label: 'Live Haramain (Burgundy Velvet)' },
  { name: '8_services_hub.png', path: '/services', theme: 'desert-scroll', delay: 1800, label: 'Services Hub (Desert Scroll)' },
  { name: '9_settings_themes.png', path: '/profile', theme: 'oxford-gold', delay: 1800, label: 'Settings & Theme Engine (Oxford Gold)' },
];

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let reqPath = decodeURI((req.url || '/').split('?')[0]);
      if (reqPath === '/') reqPath = '/index.html';

      let filePath = path.join(DIST_DIR, reqPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(500);
          res.end('Error loading file');
          return;
        }
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      });
    });

    server.listen(PORT, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
  });
}

function launchChrome(chromePath) {
  if (fs.existsSync(TEMP_USER_DATA)) {
    try { fs.rmSync(TEMP_USER_DATA, { recursive: true, force: true }); } catch (_) {}
  }
  fs.mkdirSync(TEMP_USER_DATA, { recursive: true });

  const args = [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${TEMP_USER_DATA}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-background-networking',
    '--disable-sync',
    '--disable-translate',
    '--hide-scrollbars',
    '--metrics-recording-only',
    '--mute-audio',
    '--window-size=360,800',
    'about:blank',
  ];

  return spawn(chromePath, args, { stdio: 'ignore' });
}

async function waitForCdp(maxRetries = 20) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      if (res.ok) return await res.json();
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('CDP_UNAVAILABLE: Timeout waiting for headless Chrome CDP');
}

async function connectToPage() {
  const listRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
  const pages = await listRes.json();
  const page = pages.find((p) => p.type === 'page') || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error('CDP_UNAVAILABLE: No inspectable page found');
  }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let idCounter = 1;
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = idCounter++;
      const timer = setTimeout(() => {
        ws.removeEventListener('message', onMsg);
        reject(new Error(`CDP timeout on ${method}`));
      }, 10_000);
      const onMsg = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            clearTimeout(timer);
            ws.removeEventListener('message', onMsg);
            if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        } catch (e) {
          clearTimeout(timer);
          reject(e);
        }
      };
      ws.addEventListener('message', onMsg);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  return { ws, send };
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('FALLBACK: dist/ directory not found. Run `npm run build` first.');
    process.exit(1);
  }

  const chromePath = findChrome();
  if (!chromePath) {
    console.error('FALLBACK: Headless Chrome/Edge not found. Device capture required for screenshots.');
    process.exit(1);
  }

  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

  let server = null;
  let chromeProc = null;
  let ws = null;

  const hardTimer = setTimeout(() => {
    console.error('TIMEOUT: Screenshot capture exceeded 60s hard limit.');
    try { ws?.close(); } catch (_) {}
    try { chromeProc?.kill('SIGKILL'); } catch (_) {}
    try { server?.close(); } catch (_) {}
    process.exit(1);
  }, HARD_TIMEOUT_MS);
  hardTimer.unref();

  try {
    server = await startServer();
    chromeProc = launchChrome(chromePath);
    await waitForCdp();
    const conn = await connectToPage();
    ws = conn.ws;
    const { send } = conn;

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 800,
      deviceScaleFactor: 2,
      mobile: true,
      fitWindow: false,
    });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });

    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        try {
          localStorage.setItem('splash_enabled', 'false');
          localStorage.setItem('splash_greeting_enabled', 'false');
          localStorage.setItem('greetingEnabled', 'false');
          localStorage.setItem('salam-greeting-enabled', 'false');
          localStorage.setItem('salam-greeting-played-session', 'true');
          localStorage.setItem('animations_enabled', 'true');
          localStorage.setItem('onboarding_step_a_done', 'true');
          localStorage.setItem('onboarding_step_b_done', 'true');
          localStorage.setItem('onboarding_perms_v2_done', 'true');
          localStorage.setItem('noor_onboarded', 'true');
          localStorage.setItem('onboarding_completed', 'true');
          localStorage.setItem('hasSeenOnboarding', 'true');
          localStorage.setItem('has_completed_onboarding', 'true');
          localStorage.setItem('hasSeenWelcome', 'true');
          localStorage.setItem('welcome_dismissed', 'true');
          localStorage.setItem('has_seen_quran_tutorial', 'true');
          localStorage.setItem('app-language', 'en');
          localStorage.setItem('user_location', 'Chhāpi');
          localStorage.setItem('noor_user_city', 'Chhāpi');
          localStorage.setItem('location-storage', JSON.stringify({
            latitude: 24.034072,
            longitude: 72.401621,
            locationName: 'Chhāpi, India',
            city: 'Chhāpi',
            country: 'India'
          }));
        } catch (e) {}
      `,
    });

    for (const target of TARGETS) {
      await send('Page.navigate', { url: `http://127.0.0.1:${PORT}${target.path}` });
      await new Promise((r) => setTimeout(r, target.delay));

      await send('Runtime.evaluate', {
        expression: `(async () => {
          try {
            localStorage.setItem('noor_theme', '${target.theme}');
            localStorage.setItem('noor-theme', '${target.theme}');
            localStorage.setItem('theme', '${target.theme}');
            document.documentElement.setAttribute('data-theme', '${target.theme}');
            window.dispatchEvent(new CustomEvent('noor-theme-changed', { detail: '${target.theme}' }));
            if (document.fonts && document.fonts.ready) await document.fonts.ready;
          } catch (e) {}
        })()`,
        awaitPromise: true,
      });

      await new Promise((r) => setTimeout(r, 600));

      const previewRes = await send('Runtime.evaluate', {
        expression: `(() => ({
          url: window.location.pathname,
          text: (document.body.innerText || '').slice(0, 90).replace(/\\s+/g, ' ')
        }))()`,
        returnByValue: true,
      });
      const preview = previewRes?.result?.value || {};
      const shot = await send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
      });
      const buffer = Buffer.from(shot.data, 'base64');
      const outPath = path.join(SCREENSHOTS_DIR, target.name);
      fs.writeFileSync(outPath, buffer);
      console.log(`Captured ${target.name} (${(buffer.length / 1024).toFixed(1)} KB) [${preview.url}] "${preview.text}"`);
    }

    console.log('ALL 9 SCREENSHOTS CAPTURED SUCCESSFULLY');
  } catch (err) {
    console.error('FALLBACK:', err.message || err);
    process.exitCode = 1;
  } finally {
    clearTimeout(hardTimer);
    try { ws?.close(); } catch (_) {}
    try { chromeProc?.kill(); } catch (_) {}
    try { server?.close(); } catch (_) {}
    try { fs.rmSync(TEMP_USER_DATA, { recursive: true, force: true }); } catch (_) {}
  }
}

main();
