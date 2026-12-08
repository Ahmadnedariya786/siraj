const { spawn, execFileSync } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PREVIEW_PORT = 4174;
const CDP_PORT = 9223;
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || path.join(os.tmpdir(), 'noor-master-verify');

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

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
    this.consoleEvents = [];
    this.exceptions = [];
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.callbacks.has(msg.id)) {
        const { resolve, reject } = this.callbacks.get(msg.id);
        this.callbacks.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const args = (msg.params.args || []).map((a) => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ');
        this.consoleEvents.push({ type: msg.params.type, text: args });
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.exceptions.push(msg.params.exceptionDetails?.text || 'Exception');
      }
    });
  }
  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      const detail = res.exceptionDetails.exception?.description || res.exceptionDetails.text || JSON.stringify(res.exceptionDetails);
      throw new Error(detail);
    }
    return res.result ? res.result.value : undefined;
  }
  async screenshot(outPath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(outPath, Buffer.from(res.data, 'base64'));
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function runMonotonicSimulation() {
  console.log('\n[1/6] Running stale-manifest monotonic guard simulation...');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'noor-monotonic-'));
  const liveManifestPath = path.join(tmpDir, 'live-version.json');
  const outPath = path.join(tmpDir, 'gh_out.txt');
  const summaryPath = path.join(tmpDir, 'gh_summary.md');

  const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(liveManifestPath, JSON.stringify({
    commit: headSha,
    builtAt: '2099-01-01T00:00:00Z',
  }));

  const stdout = execFileSync(process.execPath, [
    path.join(__dirname, 'check-manifest-monotonic.cjs'),
    liveManifestPath,
  ], {
    encoding: 'utf8',
    env: {
      ...process.env,
      CANDIDATE_SHA: headSha,
      CANDIDATE_BUILT_AT: '2026-12-08T06:00:00Z',
      GITHUB_OUTPUT: outPath,
      GITHUB_STEP_SUMMARY: summaryPath,
    },
  });

  const ghOut = fs.readFileSync(outPath, 'utf8');
  const ghSummary = fs.readFileSync(summaryPath, 'utf8');
  if (!stdout.includes('publish skipped: manifest older than live channel')) {
    throw new Error('Monotonic guard stdout missing skip message: ' + stdout);
  }
  if (!ghSummary.includes('publish skipped: manifest older than live channel')) {
    throw new Error('Monotonic guard step-summary missing skip message');
  }
  if (!ghOut.includes('skip_publish=true')) {
    throw new Error('Monotonic guard output missing skip_publish=true');
  }
  console.log('  PASS: Monotonic guard skipped stale manifest ->', stdout.trim());
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

async function main() {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  await runMonotonicSimulation();

  const previewProc = spawn(
    'node',
    [path.join(__dirname, '..', 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
    { cwd: path.join(__dirname, '..'), stdio: 'ignore' }
  );

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'noor-cdp-'));
  let chromeProc;
  let client;

  try {
    // Wait for vite preview HTTP server to be ready
    for (let i = 0; i < 30; i++) {
      try {
        await new Promise((resolve, reject) => {
          http.get(`http://127.0.0.1:${PREVIEW_PORT}/`, (r) => { r.resume(); resolve(); }).on('error', reject);
        });
        break;
      } catch {}
      await delay(300);
    }
    chromeProc = spawn(CHROME_PATH, [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=390,844',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ], { stdio: 'ignore' });

    let targets;
    for (let i = 0; i < 20; i++) {
      try {
        targets = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
        if (targets && targets.length > 0) break;
      } catch {}
      await delay(300);
    }
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    client = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    });

    // Freeze Date to 2026-12-08T12:00:00+05:30 and allow toggling offline flag via window.__NOOR_OFFLINE__
    await client.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        (() => {
          const OrigDate = Date;
          const fixedNow = new OrigDate('2026-12-08T12:00:00+05:30').getTime();
          class MockDate extends OrigDate {
            constructor(...args) {
              if (args.length === 0) super(fixedNow);
              else super(...args);
            }
            static now() { return fixedNow; }
          }
          window.Date = MockDate;
          Object.defineProperty(navigator, 'onLine', {
            configurable: true,
            get: () => {
              try { return sessionStorage.getItem('__NOOR_TEST_OFFLINE__') === '1' ? false : true; }
              catch { return true; }
            },
          });
        })();
      `,
    });

    const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}`;

    // [2/6] Before Widget Screenshot (New Delhi)
    console.log('\n[2/6] Capturing BEFORE widget screenshot (New Delhi)...');
    await client.send('Page.navigate', { url: `${BASE_URL}/settings/widgets` });
    await delay(2500);
    await client.eval(`(() => {
      localStorage.setItem('user-onboarded', 'true');
      localStorage.setItem('noor_location_repair_v1_done', '1');
      localStorage.setItem('location-storage', JSON.stringify({
        latitude: 28.6139, longitude: 77.2090, locationName: 'New Delhi', city: 'New Delhi', source: 'manual',
        lastUpdated: '2026-12-08T00:00:00.000Z', timestamp: '2026-12-08T00:00:00.000Z'
      }));
    })()`);
    await client.send('Page.navigate', { url: `${BASE_URL}/settings/widgets` });
    await delay(3000);
    await client.eval(`document.querySelector('[data-testid="widget-preview"], .live-widget-preview')?.scrollIntoView({ block: 'center' }) || window.scrollBy(0, 420)`);
    await delay(300);
    await client.screenshot(path.join(ARTIFACT_DIR, 'widget-before-new-delhi.png'));
    console.log('  Saved widget-before-new-delhi.png');

    // [3/6] Offline Boot Guard Test with Chhapi (>24h old)
    console.log('\n[3/6] Testing offline boot with saved city Chhapi...');
    await client.eval(`(() => {
      sessionStorage.setItem('__NOOR_TEST_OFFLINE__', '1');
      localStorage.setItem('noor_location_repair_v1_done', '1');
      localStorage.setItem('location-storage', JSON.stringify({
        latitude: 24.034072, longitude: 72.401621, locationName: 'Chhapi, India', city: 'Chhapi', country: 'India',
        timeZone: 'Asia/Kolkata', source: 'gps',
        lastUpdated: '2026-12-06T00:00:00.000Z', timestamp: '2026-12-06T00:00:00.000Z'
      }));
    })()`);
    await client.send('Network.setBlockedURLs', {
      urls: ['https://*/*', 'http://ipapi.co/*', 'http://get.geojs.io/*'],
    });
    await client.send('Page.navigate', { url: `${BASE_URL}/` });
    await delay(3000);
    const homeCheck = await client.eval(`(() => {
      const stored = JSON.parse(localStorage.getItem('location-storage') || '{}');
      const bodyText = document.body.innerText || '';
      return {
        storedName: stored.locationName,
        hasChhapiText: bodyText.includes('Chhapi'),
        hasDhuhr1232: bodyText.includes('12:32'),
        hasNewDelhi: bodyText.includes('New Delhi'),
      };
    })()`);
    console.log('  Home offline boot check:', homeCheck);
    if (!homeCheck.storedName?.includes('Chhapi') || !homeCheck.hasChhapiText || !homeCheck.hasDhuhr1232 || homeCheck.hasNewDelhi) {
      throw new Error('Offline boot Chhapi check failed: ' + JSON.stringify(homeCheck));
    }

    await client.send('Page.navigate', { url: `${BASE_URL}/settings/widgets` });
    await delay(3000);
    const widgetCheck = await client.eval(`(() => {
      const bodyText = document.body.innerText || '';
      return {
        hasChhapi: bodyText.includes('Chhapi'),
        has1232: bodyText.includes('12:32'),
      };
    })()`);
    console.log('  Widget offline check:', widgetCheck);
    if (!widgetCheck.hasChhapi || !widgetCheck.has1232) {
      throw new Error('Widget Chhapi 12:32 check failed: ' + JSON.stringify(widgetCheck));
    }
    await client.eval(`window.scrollBy(0, 420)`);
    await delay(300);
    await client.screenshot(path.join(ARTIFACT_DIR, 'widget-after-chhapi.png'));
    console.log('  Saved widget-after-chhapi.png');

    // [4/6] One-Time Repair Migration (with backup & without backup)
    console.log('\n[4/6] Testing one-time repair migration...');
    await client.eval(`(() => {
      localStorage.removeItem('noor_location_repair_v1_done');
      localStorage.removeItem('noor_location_reset_detected');
      localStorage.removeItem('noor_location_backup_v1');
      localStorage.setItem('location-storage', JSON.stringify({
        latitude: 28.6139, longitude: 77.2090, locationName: 'New Delhi', city: 'New Delhi', source: 'default'
      }));
      localStorage.setItem('noor_saved_locations', JSON.stringify([
        { id: 'chhapi', name: 'Chhapi, India', city: 'Chhapi', country: 'India', latitude: 24.034072, longitude: 72.401621, isCustom: true }
      ]));
    })()`);
    await client.send('Page.navigate', { url: `${BASE_URL}/` });
    await delay(2500);
    const repairedCity = await client.eval(`JSON.parse(localStorage.getItem('location-storage') || '{}').locationName`);
    console.log('  Repair with backup restored:', repairedCity);
    if (!repairedCity || !repairedCity.includes('Chhapi')) {
      throw new Error('Expected repair migration to restore Chhapi, got: ' + repairedCity);
    }

    // Subcase: no backup -> dismissible card appears once
    await client.eval(`(() => {
      localStorage.removeItem('noor_location_repair_v1_done');
      localStorage.removeItem('noor_location_reset_detected');
      localStorage.removeItem('noor_location_backup_v1');
      localStorage.removeItem('noor_saved_locations');
      localStorage.setItem('location-storage', JSON.stringify({
        latitude: 28.6139, longitude: 77.2090, locationName: 'New Delhi', city: 'New Delhi', source: 'default'
      }));
    })()`);
    await client.send('Page.navigate', { url: `${BASE_URL}/` });
    await delay(2500);
    const repairCardText = await client.eval(`document.querySelector('[data-testid="location-reset-card"]')?.innerText || ''`);
    console.log('  Repair card (no backup):', JSON.stringify(repairCardText));
    if (!repairCardText.includes('Location reset detected - re-confirm your city')) {
      throw new Error('Repair card not rendered when no backup exists');
    }

    // Restore Chhapi for remaining tests
    await client.eval(`(() => {
      localStorage.removeItem('noor_location_reset_detected');
      localStorage.setItem('location-storage', JSON.stringify({
        latitude: 24.034072, longitude: 72.401621, locationName: 'Chhapi, India', city: 'Chhapi', country: 'India',
        timeZone: 'Asia/Kolkata', source: 'manual', lastUpdated: '2026-12-08T00:00:00.000Z'
      }));
    })()`);

    // [5/6] Airplane-mode /quran-audio play
    console.log('\n[5/6] Testing airplane-mode /quran-audio play...');
    await client.eval(`(() => {
      sessionStorage.setItem('__NOOR_TEST_OFFLINE__', '1');
      localStorage.setItem('salam-greeting-enabled', 'false');
    })()`);
    await client.send('Page.navigate', { url: `${BASE_URL}/quran-audio` });
    await delay(3000);
    const beforeConsoleLen = client.consoleEvents.length;
    await client.eval(`(() => {
      const btn = document.querySelector('button[aria-label^="Play "]') || Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Start Listening'));
      if (btn) btn.click();
    })()`);
    await delay(1500);
    const audioResult = await client.eval(`(() => {
      const text = document.body.innerText || '';
      const offlineChip = document.querySelector('[data-testid="audio-offline-chip"], [data-testid="hero-offline-chip"]')?.textContent || '';
      return {
        hasToast: text.includes('Offline: stream unavailable - download this surah for offline'),
        offlineChip,
      };
    })()`);
    const newLogs = client.consoleEvents.slice(beforeConsoleLen);
    const hasHandledOfflineLog = newLogs.some((l) => l.type === 'info' && l.text.includes('[handled-offline]') && l.text.includes('audio/quran-player'));
    const newErrorsOrWarns = newLogs.filter(
      (l) => (l.type === 'error' || l.type === 'warning') && !l.text.includes('Greeting audio playback fallback')
    );
    console.log('  Offline audio check:', { ...audioResult, hasHandledOfflineLog, newErrorWarnCount: newErrorsOrWarns.length });
    if (!audioResult.hasToast || !audioResult.offlineChip.includes('Offline') || !hasHandledOfflineLog || newErrorsOrWarns.length > 0) {
      throw new Error('Offline audio grace failed: ' + JSON.stringify({ audioResult, newLogs }));
    }
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'offline-audio-forensics.json'), JSON.stringify({
      ...audioResult,
      consoleLogs: newLogs,
    }, null, 2));

    // [6/6] Checker stale-state + X-Ray 14/14
    console.log('\n[6/6] Testing stale-manifest checker state & X-Ray 14/14...');
    await client.send('Network.setBlockedURLs', {
      urls: ['https://api.github.com/*', 'https://github.com/*', 'https://raw.githubusercontent.com/*'],
    });
    await client.eval(`(() => {
      sessionStorage.removeItem('__NOOR_TEST_OFFLINE__');
      const stalePayload = {
        lastChecked: Date.now(),
        release: {
          tagName: 'nightly',
          releaseName: 'Nightly 3d44ea8',
          commitSha: '3d44ea8',
          publishedAt: '2020-01-01T00:00:00Z',
          latestAssetUploadedAt: '2020-01-01T00:00:00Z',
          apkUrl: 'https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/siraj-nightly.apk',
          htmlUrl: 'https://github.com/Ahmadnedariya786/siraj/releases/tag/nightly',
          sizeBytes: 25000000,
          expectedBytes: 25000000
        }
      };
      localStorage.setItem('noor_nightly_update_cache', JSON.stringify(stalePayload));
      localStorage.setItem('noor_update_check_cache_v2', JSON.stringify(stalePayload));
    })()`);
    await client.send('Page.navigate', { url: `${BASE_URL}/settings/about` });
    await delay(2500);
    const staleText = await client.eval(`document.querySelector('[data-testid="update-status-stale"]')?.innerText || ''`);
    console.log('  Checker stale status:', staleText);
    if (!staleText.includes('Channel stale - installed is newer (republish pending)')) {
      throw new Error('Expected stale status text, got: ' + staleText);
    }
    await client.eval(`document.querySelector('[data-testid="update-status-stale"]')?.scrollIntoView({ block: 'center' })`);
    await delay(300);
    await client.screenshot(path.join(ARTIFACT_DIR, 'checker-stale-state.png'));
    console.log('  Saved checker-stale-state.png');

    // Run Deep Health Scan (X-Ray 14/14) in a fresh tab on production preview
    await client.send('Network.setBlockedURLs', { urls: [] });
    const newTarget = await client.send('Target.createTarget', { url: `${BASE_URL}/` });
    const freshTargets = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const freshTab = freshTargets.find((t) => t.id === newTarget.targetId);
    const freshClient = new CdpClient(freshTab.webSocketDebuggerUrl);
    await freshClient.connect();
    await freshClient.send('Page.enable');
    await freshClient.send('Runtime.enable');
    await delay(2000);
    await freshClient.eval(`(() => {
      localStorage.setItem('user-onboarded', 'true');
      localStorage.removeItem('noor_diagnostics_store');
      localStorage.removeItem('noor_diagnostics_breadcrumbs');
      localStorage.setItem('location-storage', JSON.stringify({
        latitude: 24.034072, longitude: 72.401621, locationName: 'Chhapi, India', city: 'Chhapi', country: 'India',
        timeZone: 'Asia/Kolkata', source: 'manual', lastUpdated: '2026-12-08T00:00:00.000Z'
      }));
    })()`);
    await freshClient.send('Page.navigate', { url: `${BASE_URL}/` });
    await delay(3500);
    const xrayReport = await freshClient.eval(`window.__NOOR_XRAY_SCAN__()`);
    freshClient.close();
    const check3 = xrayReport.checks?.find((c) => c.id === 'clock-prayer');
    const nonPass = (xrayReport.checks || []).filter((c) => c.status !== 'PASS').map((c) => ({ id: c.id, status: c.status, summary: c.summary }));
    console.log('  X-Ray 14/14 check:', {
      passedCount: xrayReport.passedCount,
      totalChecks: xrayReport.totalChecks,
      warnCount: xrayReport.warnCount,
      failCount: xrayReport.failCount,
      check3Summary: check3?.summary,
      nonPass,
    });
    if (
      xrayReport.passedCount !== 14 ||
      xrayReport.totalChecks !== 14 ||
      xrayReport.warnCount !== 0 ||
      xrayReport.failCount !== 0 ||
      !check3?.summary?.includes('Prayer times OK (Chhapi, India)')
    ) {
      throw new Error('X-Ray 14/14 check failed: ' + JSON.stringify({
        passedCount: xrayReport.passedCount,
        totalChecks: xrayReport.totalChecks,
        warnCount: xrayReport.warnCount,
        failCount: xrayReport.failCount,
        check3Summary: check3?.summary,
        nonPass,
      }));
    }

    console.log('\nALL HEADLESS VERIFICATION CHECKS PASSED!');
  } finally {
    if (client) client.close();
    if (chromeProc) try { chromeProc.kill(); } catch {}
    if (previewProc) try { previewProc.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
