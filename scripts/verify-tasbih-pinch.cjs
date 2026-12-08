const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PREVIEW_PORT = 4177;
const CDP_PORT = 9224;
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || path.join(os.tmpdir(), 'noor-tasbih-pinch-verify');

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
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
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

async function main() {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const previewProc = spawn(
    'node',
    [path.join(__dirname, '..', 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
    { cwd: path.join(__dirname, '..'), stdio: 'ignore' }
  );

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'noor-tasbih-cdp-'));
  let chromeProc;
  let client;

  try {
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
      '--window-size=360,800',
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
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 360, height: 800, deviceScaleFactor: 2, mobile: true,
    });
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

    const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}`;

    // Seed onboarding + Chhapi
    await client.send('Page.navigate', { url: `${BASE_URL}/` });
    await delay(2000);
    await client.eval(`(() => {
      localStorage.setItem('user-onboarded', 'true');
      localStorage.setItem('location-storage', JSON.stringify({
        latitude: 24.034072, longitude: 72.401621, locationName: 'Chhapi, India', city: 'Chhapi', country: 'India',
        timeZone: 'Asia/Kolkata', source: 'manual', lastUpdated: '2026-12-08T00:00:00.000Z'
      }));
    })()`);

    // [1/3] Tasbeeh ghost-free dhikr switch
    console.log('\n[1/3] Testing Tasbeeh ghost-free dhikr switch...');
    await client.send('Page.navigate', { url: `${BASE_URL}/tasbeeh` });
    await delay(2500);
    const beforeText = await client.eval(`document.querySelector('[data-testid="tasbeeh-dhikr-content"]')?.innerText || ''`);
    await client.screenshot(path.join(ARTIFACT_DIR, 'tasbih-before.png'));

    await client.eval(`document.querySelector('button[aria-label="Next Dhikr"]')?.click()`);
    await delay(45);
    const midCount = await client.eval(`document.querySelectorAll('[data-testid="tasbeeh-dhikr-content"]').length`);
    await client.screenshot(path.join(ARTIFACT_DIR, 'tasbih-mid-switch.png'));
    await delay(280);
    const afterText = await client.eval(`document.querySelector('[data-testid="tasbeeh-dhikr-content"]')?.innerText || ''`);
    await client.screenshot(path.join(ARTIFACT_DIR, 'tasbih-after.png'));

    console.log('  Tasbeeh switch:', {
      before: beforeText.replace(/\s+/g, ' ').trim(),
      midCardCount: midCount,
      after: afterText.replace(/\s+/g, ' ').trim(),
    });
    if (midCount !== 1 || beforeText === afterText) {
      throw new Error('Tasbeeh ghost-free switch failed');
    }

    // [2/3] Mid-pinch visualViewport.scale at 360x800
    console.log('\n[2/3] Testing zero mid-pinch scale at 360x800...');
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: 160, y: 400, id: 0 },
        { x: 200, y: 400, id: 1 },
      ],
    });
    await delay(30);
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: 100, y: 400, id: 0 },
        { x: 260, y: 400, id: 1 },
      ],
    });
    await delay(60);
    const midPinchScale = await client.eval(`window.visualViewport ? window.visualViewport.scale : 1`);
    await client.screenshot(path.join(ARTIFACT_DIR, 'mid-pinch-360x800.png'));
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    console.log('  Mid-pinch visualViewport.scale:', midPinchScale);
    if (midPinchScale !== 1) {
      throw new Error(`Expected mid-pinch visualViewport.scale === 1, got ${midPinchScale}`);
    }

    // [3/3] X-Ray 14/14 with 0 warnings
    console.log('\n[3/3] Running X-Ray 14/14...');
    const newTarget = await client.send('Target.createTarget', { url: `${BASE_URL}/` });
    const freshTargets = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const freshTab = freshTargets.find((t) => t.id === newTarget.targetId);
    const freshClient = new CdpClient(freshTab.webSocketDebuggerUrl);
    await freshClient.connect();
    await freshClient.send('Page.enable');
    await freshClient.send('Runtime.enable');
    await delay(2000);
    await freshClient.eval(`(() => {
      localStorage.removeItem('noor_diagnostics_store');
      localStorage.removeItem('noor_diagnostics_breadcrumbs');
    })()`);
    await freshClient.send('Page.navigate', { url: `${BASE_URL}/` });
    await delay(3500);
    const xrayReport = await freshClient.eval(`window.__NOOR_XRAY_SCAN__()`);
    freshClient.close();
    console.log('  X-Ray 14/14:', {
      passedCount: xrayReport.passedCount,
      totalChecks: xrayReport.totalChecks,
      warnCount: xrayReport.warnCount,
      failCount: xrayReport.failCount,
    });
    if (xrayReport.passedCount !== 14 || xrayReport.totalChecks !== 14 || xrayReport.warnCount !== 0 || xrayReport.failCount !== 0) {
      throw new Error('X-Ray 14/14 failed');
    }

    console.log('\nALL TASBIH + PINCH VERIFICATION CHECKS PASSED!');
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
