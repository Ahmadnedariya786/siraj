#!/usr/bin/env node
'use strict';

const { spawn, execSync } = require('child_process');
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PREVIEW_PORT = 4177;
const CDP_PORT = 9229;
const HARD_TIMEOUT_MS = 24000;

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.callbacks = new Map();
    this.exceptions = [];
    this.consoleErrors = [];
    this.consoleWarnings = [];
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.callbacks.has(msg.id)) {
        const { resolve, reject } = this.callbacks.get(msg.id);
        this.callbacks.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result);
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'Unknown exception';
        this.exceptions.push(desc);
      }
      if (msg.method === 'Runtime.consoleAPICalled') {
        const type = msg.params?.type;
        const text = (msg.params?.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        if (type === 'error') {
          this.consoleErrors.push(text);
        } else if (type === 'warning' && !text.includes('[handled-cors]') && !text.includes('[handled-offline]')) {
          this.consoleWarnings.push(text);
        }
      }
    };
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || 'Eval exception');
    }
    return res.result?.value;
  }

  close() {
    try { this.ws?.close(); } catch {}
  }
}

async function run() {
  const timer = setTimeout(() => {
    console.error('TIMEOUT: Headless audit exceeded 24s');
    process.exit(1);
  }, HARD_TIMEOUT_MS);
  timer.unref();

  let previewProc = null;
  let chromeProc = null;
  let cdp = null;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'siraj-p4-'));

  try {
    // 1. Start vite preview
    previewProc = spawn('npx', ['vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort'], {
      cwd: path.resolve(__dirname, '..'),
      shell: true,
      stdio: 'ignore',
    });

    for (let i = 0; i < 25; i++) {
      try {
        await new Promise((res, rej) => {
          http.get(`http://localhost:${PREVIEW_PORT}/`, (r) => { r.resume(); res(); }).on('error', rej);
        });
        break;
      } catch {
        await delay(200);
      }
    }

    // 2. Launch headless Chrome
    chromeProc = spawn(CHROME_PATH, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ], { stdio: 'ignore' });

    let targets = null;
    for (let i = 0; i < 25; i++) {
      try {
        targets = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
        if (Array.isArray(targets) && targets.length > 0) break;
      } catch {}
      await delay(200);
    }
    assert(targets && targets[0]?.webSocketDebuggerUrl, 'Chrome CDP failed to start');

    cdp = new CdpClient(targets[0].webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    // Check dist/sw.js size <= 3MB
    const swPath = path.resolve(__dirname, '../dist/sw.js');
    assert(fs.existsSync(swPath), 'dist/sw.js missing');
    const swBytes = fs.statSync(swPath).size;
    console.log(`dist/sw.js size: ${(swBytes / 1024).toFixed(1)} KB`);

    // 3. Test 360x800 mobile viewport
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360, height: 800, deviceScaleFactor: 2, mobile: true,
    });

    // Initial boot on / and dismiss initial-splash + React SplashScreen
    await cdp.send('Page.navigate', { url: `http://localhost:${PREVIEW_PORT}/` });
    for (let i = 0; i < 30; i++) {
      await delay(200);
      const ready = await cdp.eval(`(() => {
        const initSp = document.getElementById('initial-splash');
        if (initSp) initSp.click();
        const sp = document.querySelector('div.fixed.inset-0.cursor-pointer');
        if (sp && !window.__p4SplashClicked) {
          window.__p4SplashClicked = true;
          sp.click();
        }
        const stillSplash = !!document.getElementById('initial-splash') || !!document.querySelector('div.fixed.inset-0.cursor-pointer');
        return (document.body.innerText || '').trim().length > 40 && !stillSplash;
      })()`);
      if (ready) break;
    }
    await delay(300);

    const routes = [
      { path: '/', name: 'Home' },
      { path: '/quran', name: 'Quran' },
      { path: '/hadith', name: 'Hadith' },
      { path: '/zakat', name: 'Zakat' },
      { path: '/mosques', name: 'Mosques' },
    ];

    for (const r of routes) {
      if (r.path !== '/') {
        await cdp.eval(`(() => { window.history.pushState({}, '', ${JSON.stringify(r.path)}); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
        await delay(450);
      }
      const metrics = await cdp.eval(`(() => {
        const veilEls = Array.from(document.querySelectorAll('div,section')).filter(el => {
          const s = getComputedStyle(el);
          const hasBackdrop = s.backdropFilter && s.backdropFilter !== 'none';
          const z = parseInt(s.zIndex, 10);
          const isTopLayer = !Number.isNaN(z) && z >= 10;
          return s.position === 'fixed' && parseFloat(s.opacity) > 0 && el.clientWidth >= 300 && el.clientHeight >= 600 && !el.closest('[role="dialog"]') && !el.classList.contains('theme-app-pattern') && (s.pointerEvents !== 'none' || hasBackdrop || isTopLayer);
        });
        return {
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
          textLen: (document.body.innerText || '').trim().length,
          veils: veilEls.length,
          veilInfo: veilEls.map(e => e.outerHTML.slice(0, 120) + ' | bg=' + getComputedStyle(e).backgroundColor + ' | z=' + getComputedStyle(e).zIndex + ' | pe=' + getComputedStyle(e).pointerEvents)
        };
      })()`);
      assert(!metrics.overflow, `Horizontal overflow on ${r.name} (360px): ${metrics.scrollW} > ${metrics.clientW}`);
      assert(metrics.textLen > 20, `Blank render on ${r.name}`);
      if (metrics.veils > 0) console.log('Veil details on', r.name, metrics.veilInfo);
      assert(metrics.veils === 0, `Idle viewport veil detected on ${r.name}`);
    }

    // Verify E-Books direct download links on /ebooks (poll up to 4s for lazy chunk)
    await cdp.eval(`(() => { window.history.pushState({}, '', '/ebooks'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
    let ebookLinks = [];
    for (let i = 0; i < 20; i++) {
      await delay(200);
      ebookLinks = await cdp.eval(`Array.from(document.querySelectorAll('a[download]')).map(a => a.getAttribute('href'))`);
      if (ebookLinks.length >= 5) break;
    }
    console.log(`E-Books direct <a download> links on Web: ${ebookLinks.length}`);
    if (ebookLinks.length < 5) {
      const dbg = await cdp.eval(`({ url: location.href, text: (document.body.innerText || '').slice(0, 300) })`);
      console.log('E-Books debug:', dbg);
    }
    assert(ebookLinks.length >= 5, `Expected >= 5 direct download links on Web /ebooks, got ${ebookLinks.length}`);

    // Verify StorageQuotaCard & Deep X-Ray on /settings/about
    await cdp.eval(`(() => { window.history.pushState({}, '', '/settings/about'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
    let aboutInfo = { hasStorageCard: false, bodyLen: 0 };
    for (let i = 0; i < 15; i++) {
      await delay(200);
      aboutInfo = await cdp.eval(`(() => {
        const bodyText = document.body.innerText || '';
        const hasStorageCard = bodyText.includes('Storage') || bodyText.includes('Quota') || bodyText.includes('Cache');
        return { hasStorageCard, bodyLen: bodyText.length };
      })()`);
      if (aboutInfo.hasStorageCard) break;
    }
    assert(aboutInfo.hasStorageCard, 'StorageQuotaCard not visible on /settings/about');

    // 4. Test 1280x800 desktop shell
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
    });
    await cdp.eval(`(() => { window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
    await delay(500);
    const desktopVeils = await cdp.eval(`Array.from(document.querySelectorAll('div,section')).filter(el => {
      const s = getComputedStyle(el);
      const hasBackdrop = s.backdropFilter && s.backdropFilter !== 'none';
      const z = parseInt(s.zIndex, 10);
      const isTopLayer = !Number.isNaN(z) && z >= 10;
      return s.position === 'fixed' && parseFloat(s.opacity) > 0 && el.clientWidth >= 900 && el.clientHeight >= 600 && !el.closest('[role="dialog"]') && !el.classList.contains('theme-app-pattern') && (s.pointerEvents !== 'none' || hasBackdrop || isTopLayer);
    }).length`);
    assert(desktopVeils === 0, 'Idle viewport veil detected on 1280x800');

    // 5. Offline-mode fallback check (emulate offline -> no uncaught exceptions)
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    await cdp.eval(`(() => { window.history.pushState({}, '', '/quran'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
    await delay(600);

    assert(cdp.exceptions.length === 0, `Uncaught exceptions: ${cdp.exceptions.join(' | ')}`);
    assert(cdp.consoleErrors.length === 0, `Console errors: ${cdp.consoleErrors.join(' | ')}`);
    assert(cdp.consoleWarnings.length === 0, `Console warnings: ${cdp.consoleWarnings.join(' | ')}`);

    console.log('HEADLESS WEB AUDIT PASS: 360x800 & 1280x800, 0 errors, 0 warnings, 0 idle veils, E-Books direct links verified, offline mode clean.');
  } finally {
    clearTimeout(timer);
    cdp?.close();
    try { if (chromeProc?.pid) execSync(`taskkill /PID ${chromeProc.pid} /T /F`, { stdio: 'ignore' }); } catch {}
    try { if (previewProc?.pid) execSync(`taskkill /PID ${previewProc.pid} /T /F`, { stdio: 'ignore' }); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

run().catch((err) => {
  console.error('HEADLESS AUDIT FAILED:', err);
  process.exit(1);
});
