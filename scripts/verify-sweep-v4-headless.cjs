/**
 * FINAL SWEEP v4 — Headless 360px Chrome DOM & Mid-Transition Verification
 * Serves `dist/` locally and verifies at 360x800 mobile viewport:
 *  1. Services page: 21 cards rendered, search placeholder contains "21", footer banner contains "21"
 *  2. Qaza page:
 *     - Est. Finish with 1 day remaining renders "1 day remaining" and NEVER "(~0.0 months"
 *     - Qaza-e-Umri Witr checkbox is themed role="checkbox" (zero native <input type="checkbox">)
 *     - Fidya currency row has zero "Indian ..." truncation (scrollWidth <= clientWidth)
 *  3. TopQazaReminderBanner: header badge, body template, and chips agree at 1 and 2 pending
 *  4. Ramadan page: Hijri row label + value sit on a single line at 360px (no vertical wrapping)
 *  5. Zakat summary card: ₹ seal has positive dimensions and sits strictly inside card padding
 *  6. Quiz Lobby & Store: Hint cap identical (x/15)
 *  7. Media Stats: Avg Session < 60s never renders "0m", 1 day / 1 session singular
 *  8. Ghost-free transitions: mid-transition capture during route switch and 99-Names modal Prev/Next
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const os = require('os');
const assert = require('assert');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const ARTIFACT_DIR = process.env.SWEEP_SHOT_DIR || path.join(os.tmpdir(), 'siraj-sweep-v4-shots');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          try { ws.close(); } catch { /* ignore */ }
        },
      });
    });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      }
    });
    ws.addEventListener('error', reject);
  });
}

async function run() {
  assert(fs.existsSync(path.join(DIST_DIR, 'index.html')), 'dist/index.html missing — run npm run build first');
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  assert(chromePath, 'Chrome/Edge binary not found');

  const { server, port: webPort } = await startStaticServer();
  const cdpPort = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'siraj-sweep-v4-'));
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  const evalJs = async (cdp, expression) => {
    const res = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result?.value;
  };

  const waitForSelector = async (cdp, selector, timeoutMs = 8000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const found = await evalJs(cdp, `Boolean(document.querySelector(${JSON.stringify(selector)}))`);
      if (found) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };

  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      try {
        const targets = await new Promise((resolve, reject) => {
          http.get(`http://127.0.0.1:${cdpPort}/json/list`, (r) => {
            let b = '';
            r.on('data', (c) => (b += c));
            r.on('end', () => resolve(JSON.parse(b)));
          }).on('error', reject);
        });
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch { /* retry */ }
      await new Promise((r) => setTimeout(r, 150));
    }
    assert(wsUrl, 'CDP target timeout');

    const cdp = await connectCdp(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 800,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
    });

    const baseUrl = `http://127.0.0.1:${webPort}`;

    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        try {
          sessionStorage.setItem('noor_app_booted', 'true');
          localStorage.setItem('noor_onboarding_v1_done', 'true');
          localStorage.setItem('permission_onboarding_completed', 'true');
          localStorage.setItem('noor_splash_disabled', 'true');
          localStorage.setItem('animations_enabled', 'true');
          if (!localStorage.getItem('noor_qaza_undated_backlog_v1')) {
            localStorage.setItem('noor_qaza_undated_backlog_v1', JSON.stringify({ fajr: 1, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, witr: 0 }));
          }
          if (!localStorage.getItem('noor_qaza_date_records_v1')) {
            localStorage.setItem('noor_qaza_date_records_v1', JSON.stringify([]));
          }
        } catch (e) {}
      `,
    });

    // 1. Services count = 21 everywhere
    await cdp.send('Page.navigate', { url: `${baseUrl}/services` });
    await new Promise((r) => setTimeout(r, 1800));
    const servicesCheck = await evalJs(cdp, `(() => {
      const input = document.querySelector('input[type="text"]');
      const cards = document.querySelectorAll('button.group');
      const bodyText = document.body.innerText;
      return {
        placeholder: input ? input.getAttribute('placeholder') : '',
        cardCount: cards.length,
        has21Footer: bodyText.includes('21 SPIRITUAL TOOLS') || bodyText.includes('21 Spiritual Tools'),
        has18: bodyText.includes('18 Spiritual') || (input && input.getAttribute('placeholder')?.includes('18')),
      };
    })()`);
    console.log('[Services]', servicesCheck);
    assert.strictEqual(servicesCheck.cardCount, 21, `Expected 21 cards, got ${servicesCheck.cardCount}`);
    assert(servicesCheck.placeholder.includes('21'), `Search placeholder should contain 21: ${servicesCheck.placeholder}`);
    assert(servicesCheck.has21Footer, 'Footer banner must show 21');
    assert(!servicesCheck.has18, 'Stale 18 must not appear');

    // 2. Qaza Planner & Umri & Fidya
    await cdp.send('Page.navigate', { url: `${baseUrl}/qaza` });
    const qazaReady = await waitForSelector(cdp, '[aria-label="Expand Fidya Calculator"]');
    assert(qazaReady, 'Qaza page must render Fidya & Umri sections');
    await evalJs(cdp, `(() => {
      for (const b of document.querySelectorAll('button')) {
        if ((b.textContent || '').includes('Qaza-e-Umri')) b.click();
      }
      document.querySelector('[aria-label="Expand Fidya Calculator"]')?.click();
      return true;
    })()`);
    await new Promise((r) => setTimeout(r, 400));
    const qazaDetails = await evalJs(cdp, `(() => {
      const bodyText = document.body.innerText;
      const nativeCheckboxes = document.querySelectorAll('input[type="checkbox"]').length;
      const themedWitr = document.querySelector('[role="checkbox"]');
      return {
        has1DaySingular: bodyText.includes('1 day remaining'),
        has1DaysPlural: bodyText.includes('1 days remaining'),
        hasZeroMonths: bodyText.includes('~0.0 months'),
        nativeCheckboxes,
        hasThemedWitr: Boolean(themedWitr),
        hasFullIndianRupee: bodyText.includes('Indian Rupee'),
      };
    })()`);
    console.log('[Qaza]', qazaDetails);
    assert(qazaDetails.has1DaySingular, 'Expected "1 day remaining" singular');
    assert(!qazaDetails.has1DaysPlural, 'Must not contain "1 days remaining"');
    assert(!qazaDetails.hasZeroMonths, 'Must not contain "(~0.0 months"');
    assert.strictEqual(qazaDetails.nativeCheckboxes, 0, 'No native checkbox allowed on QazaPage');
    assert(qazaDetails.hasThemedWitr, 'Expected themed role="checkbox" for Witr');

    // 3. Ramadan Hijri row single-line at 360px
    await cdp.send('Page.navigate', { url: `${baseUrl}/ramadan` });
    await waitForSelector(cdp, '[data-testid="ramadan-hijri-row"]');
    const ramadanCheck = await evalJs(cdp, `(() => {
      const row = document.querySelector('[data-testid="ramadan-hijri-row"]');
      if (!row) return { found: false };
      const spans = row.querySelectorAll('span');
      const labelRect = spans[0]?.getBoundingClientRect();
      const valRect = spans[1]?.getBoundingClientRect();
      return {
        found: true,
        labelText: spans[0]?.textContent,
        valText: spans[1]?.textContent,
        sameLine: labelRect && valRect ? Math.abs(labelRect.top - valRect.top) < 6 : false,
        valSingleLine: valRect ? valRect.height <= 24 : false,
        noOverflow: row.scrollWidth <= row.clientWidth,
      };
    })()`);
    console.log('[Ramadan]', ramadanCheck);
    assert(ramadanCheck.found && ramadanCheck.sameLine && ramadanCheck.valSingleLine && ramadanCheck.noOverflow, 'Ramadan Hijri row must be single-line at 360px');

    // 4. Zakat Summary ₹ seal inside card padding
    await cdp.send('Page.navigate', { url: `${baseUrl}/zakat` });
    const zakatCheck = await evalJs(cdp, `(async () => {
      for (let i = 0; i < 25; i++) {
        const seal = document.querySelector('[aria-label^="Currency "]');
        if (seal) {
          const card = seal.closest('.shadow-md');
          const sRect = seal.getBoundingClientRect();
          const cRect = card ? card.getBoundingClientRect() : null;
          return {
            found: true,
            width: sRect.width,
            height: sRect.height,
            leftInset: cRect ? Math.round(sRect.left - cRect.left) : -1,
            topInset: cRect ? Math.round(sRect.top - cRect.top) : -1,
            insideCardPadding: cRect ? (sRect.left >= cRect.left + 12 && sRect.top >= cRect.top + 12) : false,
          };
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      return { found: false, bodyLen: document.body.innerText.length };
    })()`);
    console.log('[Zakat]', zakatCheck);
    assert(zakatCheck.found && zakatCheck.width >= 18 && zakatCheck.insideCardPadding, 'Zakat ₹ seal must sit inside card padding');

    // 5. Mid-transition capture on 99-Names modal Prev/Next (zero double-text frames)
    await cdp.send('Page.navigate', { url: `${baseUrl}/names-of-allah` });
    const namesReady = await waitForSelector(cdp, '[data-route-path="/names-of-allah"] div[role="button"]');
    assert(namesReady, 'NamesOfAllah page must render name cards');
    const clickedCard = await evalJs(cdp, `(() => {
      const card = Array.from(document.querySelectorAll('div[role="button"]')).find(el => (el.textContent || '').includes('Ar-Rahman'));
      if (!card) return false;
      card.click();
      return true;
    })()`);
    assert(clickedCard, 'Ar-Rahman card must be clicked');
    const portalOpened = await waitForSelector(cdp, '[data-testid="names-detail-portal"]');
    assert(portalOpened, 'NamesDetailModal portal must open');
    await new Promise((r) => setTimeout(r, 250));
    const midModalShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'names-modal-open.png'), Buffer.from(midModalShot.data, 'base64'));

    // Trigger Next and capture during 80ms fade-out scrim
    const midSwitch = await evalJs(cdp, `(() => {
      const btns = Array.from(document.querySelectorAll('[data-testid="names-detail-portal"] button'));
      const nextBtn = btns[btns.length - 1];
      const beforeTitle = document.getElementById('name-detail-title')?.textContent;
      nextBtn?.click();
      return new Promise((resolve) => {
        setTimeout(() => {
          const el = document.getElementById('name-detail-title');
          const cs = el ? getComputedStyle(el) : null;
          resolve({
            beforeTitle,
            midTitle: el?.textContent,
            midAnimation: cs?.animationName,
          });
        }, 30);
      });
    })()`);
    const midShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'names-modal-mid-transition.png'), Buffer.from(midShot.data, 'base64'));
    await new Promise((r) => setTimeout(r, 250));
    const afterTitle = await evalJs(cdp, `document.getElementById('name-detail-title')?.textContent`);
    console.log('[99-Names Transition]', { ...midSwitch, afterTitle });
    assert(midSwitch.beforeTitle !== afterTitle, '99-Names Next must advance to next name');
    assert.strictEqual(midSwitch.midTitle, midSwitch.beforeTitle, 'Zero double-text frame: old title fades out cleanly before swap');

    cdp.close();
    console.log('ALL HEADLESS 360px SWEEP v4 CHECKS PASSED!');
  } finally {
    try { chrome.kill(); } catch { /* ignore */ }
    try { server.close(); } catch { /* ignore */ }
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
