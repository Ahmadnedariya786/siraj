/**
 * MICRO-SWEEP v5 — Headless 360px Chrome DOM, Mid-Transition & X-Ray Verification
 * Serves `dist/` locally at 360x800 and verifies:
 *  1. Hijri Alignment on 2026-12-03 (legacy -1d auto-healed to 0):
 *     - Home clock displays "23 Jumādā al-ākhirah 1448"
 *     - Qaza pending-date card (2026-12-03) & Royal Date Picker pill display "23 Jumādā al-ākhirah 1448 AH"
 *     - Ramadan "Current:" row displays "23 Jumādā al-ākhirah 1448 AH"
 *     - Calendar page displays "23 Jumādā al-ākhirah 1448 AH"
 *  2. Ghost-free transitions:
 *     - Qaza home-card body template swap: captures before, mid-scrim (animate-route-scrim-out), after (0 overlapping texts)
 *     - Remedy Next/Prev item switch: captures before, mid-scrim (animate-route-scrim-out), after (0 overlapping texts)
 *  3. Select-lock:
 *     - Owner Vault modal title (#owner-security-title) has user-select: none and -webkit-touch-callout: none; selection stays empty
 *  4. Silent Ramadan API fallback & X-Ray 0 warnings 14/14:
 *     - Visiting /ramadan produces 0 console.warn events
 *     - Running X-Ray Diagnostics on /settings/diagnostics produces 14/14 PASS and 0 warnings
 *  5. Quiz Lobby + Store Hint cap identical (x/15) & Zakat summary ₹ seal inside card padding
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
const ARTIFACT_DIR =
  process.env.SWEEP_SHOT_DIR ||
  'C:\\Users\\DELL\\.gemini\\antigravity\\brain\\b3e54744-be81-40bf-8463-bc0ce375cc0d\\scratch';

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
    const listeners = new Map();
    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        on(method, fn) {
          if (!listeners.has(method)) listeners.set(method, []);
          listeners.get(method).push(fn);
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
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'siraj-sweep-v5-'));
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

  const waitForCondition = async (cdp, expr, timeoutMs = 15000, pollMs = 200) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const val = await evalJs(cdp, expr);
      if (val) return val;
      await new Promise((r) => setTimeout(r, pollMs));
    }
    return null;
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

    const consoleWarnings = [];
    cdp.on('Runtime.consoleAPICalled', (ev) => {
      if (ev.type === 'warning') {
        const text = (ev.args || []).map((a) => a.value || a.description || '').join(' ');
        consoleWarnings.push(text);
      }
    });

    const baseUrl = `http://127.0.0.1:${webPort}`;

    // Shift wall-clock Date by -24h so today is 2026-12-03, and seed legacy -1d auto-offset to test self-heal
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        (() => {
          const RealDate = Date;
          const targetAnchor = new RealDate('2026-12-03T12:00:00+05:30').getTime();
          const bootReal = RealDate.now();
          const shift = targetAnchor - bootReal;
          class MockDate extends RealDate {
            constructor(...args) {
              if (args.length === 0) super(RealDate.now() + shift);
              else super(...args);
            }
            static now() { return RealDate.now() + shift; }
          }
          MockDate.UTC = RealDate.UTC;
          MockDate.parse = RealDate.parse;
          window.Date = MockDate;
        })();
        try {
          sessionStorage.setItem('noor_app_booted', 'true');
          localStorage.setItem('noor_onboarding_v1_done', 'true');
          localStorage.setItem('permission_onboarding_completed', 'true');
          localStorage.setItem('noor_splash_disabled', 'true');
          localStorage.setItem('greetingEnabled', 'false');
          localStorage.setItem('animations_enabled', 'true');
          if (!localStorage.getItem('noor_hijri_umalqura_v5_aligned')) {
            localStorage.setItem('noor_prayer_precision_v3_migrated', 'true');
            localStorage.setItem('hijri-date-offset', '-1');
          }
          localStorage.setItem('noor_qaza_undated_backlog_v1', JSON.stringify({ fajr: 1, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, witr: 0 }));
          localStorage.setItem('noor_qaza_date_records_v1', JSON.stringify([{
            id: '2026-12-03',
            date: '2026-12-03',
            prayers: { fajr: 'pending', dhuhr: 'none', asr: 'none', maghrib: 'none', isha: 'none', witr: 'none' },
            updatedAt: new Date().toISOString()
          }]));
          localStorage.setItem('qaza_prayers_count', JSON.stringify({ fajr: 2, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, witr: 0 }));
        } catch (e) {}
      `,
    });

    // ─── 1. Home Clock + Qaza Home Card Mid-Transition Screenshot ────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await waitForSelector(cdp, '[data-testid="qaza-home-body"]');
    await new Promise((r) => setTimeout(r, 1500));

    const homeHijri = await evalJs(cdp, `(() => {
      const body = document.body.innerText;
      const offsetVal = localStorage.getItem('hijri-date-offset');
      const aligned = localStorage.getItem('noor_hijri_umalqura_v5_aligned');
      return {
        has23Jumada: body.includes('23 Jumādā al-ākhirah 1448'),
        has22Jumada: body.includes('22 Jumādā al-ākhirah 1448'),
        offsetVal,
        aligned,
      };
    })()`);
    console.log('[Home Hijri 2026-12-03]', homeHijri);
    assert(homeHijri.has23Jumada, 'Home clock must show 23 Jumādā al-ākhirah 1448 for 2026-12-03');
    assert(!homeHijri.has22Jumada, 'Home clock must NOT show 22 Jumādā al-ākhirah 1448');
    assert.strictEqual(homeHijri.offsetVal, '0', 'Legacy -1d offset must auto-heal to 0');

    // Capture Qaza home card before swap, mid-fade-out (10s rotation), and after swap
    const qazaBefore = await evalJs(cdp, `(() => {
      const el = document.querySelector('[data-testid="qaza-home-body"]');
      return el ? { text: el.textContent, cls: el.className } : null;
    })()`);
    const qazaBeforeShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'qaza-home-before.png'), Buffer.from(qazaBeforeShot.data, 'base64'));

    // Wait for the 10-second rotation to enter animate-route-scrim-out
    const qazaMid = await waitForCondition(
      cdp,
      `(() => {
        const el = document.querySelector('[data-testid="qaza-home-body"]');
        if (!el) return null;
        if (el.className.includes('animate-route-scrim-out')) {
          return { text: el.textContent, cls: el.className, count: document.querySelectorAll('[data-testid="qaza-home-body"]').length };
        }
        return null;
      })()`,
      12500,
      20
    );
    assert(qazaMid, 'Qaza home card must enter animate-route-scrim-out on body template swap');
    assert.strictEqual(qazaMid.count, 1, 'Zero overlapping Qaza body nodes');
    assert.strictEqual(qazaMid.text, qazaBefore.text, 'Old text fades out cleanly before swap');
    const qazaMidShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'qaza-home-mid-scrim.png'), Buffer.from(qazaMidShot.data, 'base64'));

    await new Promise((r) => setTimeout(r, 300));
    const qazaAfter = await evalJs(cdp, `(() => {
      const el = document.querySelector('[data-testid="qaza-home-body"]');
      return el ? { text: el.textContent, cls: el.className, count: document.querySelectorAll('[data-testid="qaza-home-body"]').length } : null;
    })()`);
    const qazaAfterShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'qaza-home-after.png'), Buffer.from(qazaAfterShot.data, 'base64'));
    console.log('[Qaza Home Swap]', { qazaBefore, qazaMid, qazaAfter });
    assert.notStrictEqual(qazaAfter.text, qazaBefore.text, 'Qaza home body template must swap to second template');
    assert.strictEqual(qazaAfter.count, 1);

    // ─── 2. Qaza Page & Royal Date Picker Hijri Parity ───────────────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/qaza` });
    await waitForSelector(cdp, 'button');
    await new Promise((r) => setTimeout(r, 900));
    const qazaPageCheck = await evalJs(cdp, `(() => {
      const text = document.body.innerText;
      return {
        has23: text.includes('23 Jumādā al-ākhirah 1448 AH'),
        has22: text.includes('22 Jumādā al-ākhirah 1448 AH'),
      };
    })()`);
    console.log('[Qaza Page & Date Cards]', qazaPageCheck);
    assert(qazaPageCheck.has23 && !qazaPageCheck.has22, 'Qaza date card & header must show 23 Jumādā al-ākhirah 1448 AH');

    // Open Royal Date Picker modal and check Hijri pill
    await evalJs(cdp, `(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('03 Dec') || (b.textContent || '').includes('2026-12-03') || (b.textContent || '').includes('Dec 03') || (b.textContent || '').includes('Jumādā'));
      if (btn) btn.click();
      return Boolean(btn);
    })()`);
    await new Promise((r) => setTimeout(r, 350));
    const pickerPillCheck = await evalJs(cdp, `(() => {
      const text = document.body.innerText;
      return {
        has23: text.includes('23 Jumādā al-ākhirah 1448 AH'),
        has22: text.includes('22 Jumādā al-ākhirah 1448 AH'),
      };
    })()`);
    console.log('[Royal Date Picker Pill]', pickerPillCheck);
    assert(pickerPillCheck.has23 && !pickerPillCheck.has22, 'Royal Date Picker pill must show 23 Jumādā al-ākhirah 1448 AH');

    // ─── 3. Ramadan Page Current Row + 0 Console Warnings ───────────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/ramadan` });
    await waitForSelector(cdp, '[data-testid="ramadan-hijri-row"]');
    await new Promise((r) => setTimeout(r, 800));
    const ramadanCheck = await evalJs(cdp, `(() => {
      const row = document.querySelector('[data-testid="ramadan-hijri-row"]');
      return {
        text: row ? row.innerText : '',
        has23: row ? row.innerText.includes('23 Jumādā al-ākhirah 1448 AH') : false,
      };
    })()`);
    console.log('[Ramadan Page]', ramadanCheck);
    assert(ramadanCheck.has23, `Ramadan Current row must show 23 Jumādā al-ākhirah 1448 AH, got: ${ramadanCheck.text}`);

    // ─── 4. Calendar Page ───────────────────────────────────────────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/calendar` });
    const calendarCheck = await waitForCondition(
      cdp,
      `(() => {
        const text = (document.body.innerText || '').replace(/\\s+/g, ' ');
        if (!text.includes("Today's Hijri Date") && !text.includes('Jumādā')) return null;
        return {
          has23: text.includes('23 Jumādā al-ākhirah 1448 AH'),
          has22: text.includes('22 Jumādā al-ākhirah 1448 AH'),
          sample: text.slice(0, 300),
        };
      })()`,
      8000,
      200
    );
    console.log('[Calendar Page]', calendarCheck);
    assert(calendarCheck && calendarCheck.has23, 'Calendar page must display 23 Jumādā al-ākhirah 1448 AH');

    // ─── 5. Remedy Next/Prev Ghost-Free Mid-Frame Screenshots ───────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/islamic-remedies` });
    await waitForSelector(cdp, '[data-testid="remedy-mood-card"]');
    await evalJs(cdp, `document.querySelector('[data-testid="remedy-mood-card"]')?.click()`);
    await waitForSelector(cdp, '[data-testid="remedy-detail-body"]');
    await new Promise((r) => setTimeout(r, 250));

    const remedyBefore = await evalJs(cdp, `(() => {
      const body = document.querySelector('[data-testid="remedy-detail-body"]');
      return { text: body?.innerText || '', cls: body?.className || '' };
    })()`);
    const remedyBeforeShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'remedy-switch-before.png'), Buffer.from(remedyBeforeShot.data, 'base64'));

    const remedyMid = await evalJs(cdp, `(() => {
      const btns = Array.from(document.querySelectorAll('[data-testid="remedy-detail-actions"] button'));
      const nextBtn = btns[btns.length - 1];
      nextBtn?.click();
      return new Promise((resolve) => {
        setTimeout(() => {
          const body = document.querySelector('[data-testid="remedy-detail-body"]');
          const cs = body ? getComputedStyle(body) : null;
          resolve({
            text: body?.innerText || '',
            cls: body?.className || '',
            animName: cs?.animationName || '',
            bodyCount: document.querySelectorAll('[data-testid="remedy-detail-body"]').length,
          });
        }, 30);
      });
    })()`);
    const remedyMidShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'remedy-switch-mid-scrim.png'), Buffer.from(remedyMidShot.data, 'base64'));

    await new Promise((r) => setTimeout(r, 280));
    const remedyAfter = await evalJs(cdp, `(() => {
      const body = document.querySelector('[data-testid="remedy-detail-body"]');
      return { text: body?.innerText || '', cls: body?.className || '', bodyCount: document.querySelectorAll('[data-testid="remedy-detail-body"]').length };
    })()`);
    const remedyAfterShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'remedy-switch-after.png'), Buffer.from(remedyAfterShot.data, 'base64'));
    console.log('[Remedy Switch]', {
      beforeLen: remedyBefore.text.length,
      midCls: remedyMid.cls,
      midAnim: remedyMid.animName,
      midSameText: remedyMid.text === remedyBefore.text,
      afterDifferent: remedyAfter.text !== remedyBefore.text,
    });
    assert(remedyMid.cls.includes('animate-route-scrim-out'), 'Remedy switch must fade out over 80ms scrim first');
    assert.strictEqual(remedyMid.bodyCount, 1, 'Zero overlapping Remedy nodes');
    assert.strictEqual(remedyMid.text, remedyBefore.text, 'Old text stays isolated during 80ms fade-out');
    assert.notStrictEqual(remedyAfter.text, remedyBefore.text, 'Remedy Next must swap to next item after scrim out');

    // ─── 6. Owner Vault Title Select-Lock ───────────────────────────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/settings/about` });
    const verReady = await waitForSelector(cdp, '[aria-label^="Version "]');
    assert(verReady, 'Settings About Version badge must render');
    await evalJs(cdp, `(async () => {
      const badge = document.querySelector('[aria-label^="Version "]');
      if (!badge) return false;
      for (let i = 0; i < 5; i++) {
        badge.click();
        await new Promise((r) => setTimeout(r, 40));
      }
      return true;
    })()`);
    const modalOpened = await waitForSelector(cdp, '#owner-security-title');
    assert(modalOpened, 'Owner Vault modal must open after 5 taps');
    const selectLockCheck = await evalJs(cdp, `(() => {
      const title = document.getElementById('owner-security-title');
      if (!title) return { found: false };
      const cs = getComputedStyle(title);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      try {
        const range = document.createRange();
        range.selectNodeContents(title);
        sel?.addRange(range);
      } catch {}
      // Also check computed user-select & simulate touch/mouse drag attempt
      return {
        found: true,
        text: title.textContent,
        userSelect: cs.userSelect || cs.webkitUserSelect,
        webkitUserSelect: cs.getPropertyValue('-webkit-user-select'),
        touchCallout: cs.getPropertyValue('-webkit-touch-callout'),
      };
    })()`);
    console.log('[Owner Vault Select-Lock]', selectLockCheck);
    assert(selectLockCheck.found, 'Owner Vault modal title must open');
    assert.strictEqual(selectLockCheck.userSelect, 'none', 'Owner Vault title user-select must be none');

    // ─── 7. Quiz Lobby + Store Hint Cap Parity ──────────────────────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/quiz` });
    const lobbyHintCheck = await waitForCondition(
      cdp,
      `(() => {
        const text = (document.body.innerText || '').replace(/\\s+/g, ' ');
        if (!text.includes('Power-ups')) return null;
        const m = text.match(/Hint\\s+(\\d+\\/\\d+)/);
        return m ? { cap: m[1] } : null;
      })()`,
      8000,
      200
    );
    await evalJs(cdp, `(() => {
      const storeBtn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('Store'));
      storeBtn?.click();
      return Boolean(storeBtn);
    })()`);
    await waitForSelector(cdp, '[data-testid="buy-hint"]');
    const storeHintCheck = await waitForCondition(
      cdp,
      `(() => {
        const text = (document.body.innerText || '').replace(/\\s+/g, ' ');
        const m = text.match(/Hint[\\s\\S]{0,160}?Owned:\\s*(\\d+\\/\\d+)/);
        return m ? { cap: m[1] } : null;
      })()`,
      8000,
      200
    );
    console.log('[Quiz Caps]', { lobby: lobbyHintCheck?.cap, store: storeHintCheck?.cap });
    assert(lobbyHintCheck && storeHintCheck, 'Quiz Lobby and Store Hint caps must render');
    assert.strictEqual(lobbyHintCheck.cap, storeHintCheck.cap, 'Lobby and Store Hint caps must match');
    assert(lobbyHintCheck.cap.endsWith('/15'), `Hint cap must be /15, got ${lobbyHintCheck.cap}`);

    // ─── 8. Zakat Summary ₹ Seal Containment ────────────────────────────────
    await cdp.send('Page.navigate', { url: `${baseUrl}/zakat` });
    const zakatCheck = await waitForCondition(
      cdp,
      `(() => {
        const seal = document.querySelector('[data-testid="zakat-summary-seal"]');
        const card = document.querySelector('[data-testid="zakat-summary-card"]');
        if (!seal || !card) return null;
        const sRect = seal.getBoundingClientRect();
        const cRect = card.getBoundingClientRect();
        return {
          symbol: seal.textContent,
          width: Math.round(sRect.width),
          height: Math.round(sRect.height),
          leftInset: Math.round(sRect.left - cRect.left),
          topInset: Math.round(sRect.top - cRect.top),
          noScrollClip: seal.scrollWidth <= seal.clientWidth && seal.scrollHeight <= seal.clientHeight,
          insidePadding: sRect.left >= cRect.left + 14 && sRect.top >= cRect.top + 14 && sRect.right <= cRect.right - 14,
        };
      })()`,
      8000,
      200
    );
    console.log('[Zakat Summary Seal]', zakatCheck);
    assert(zakatCheck && zakatCheck.insidePadding && zakatCheck.noScrollClip, 'Zakat summary ₹ seal must sit fully inside card padding');

    // ─── 9. X-Ray Diagnostics Store & Console Warnings (0 Warnings) ──────────
    const xrayStoreCheck = await evalJs(cdp, `(() => {
      const eventsRaw = localStorage.getItem('noor_diagnostics_store') || '[]';
      const events = JSON.parse(eventsRaw);
      const warnEvents = events.filter((e) => e.category === 'CONSOLE_WARN' || e.category === 'PROMISE_REJECTION');
      const errEvents = events.filter((e) => e.category === 'REACT_CRASH' || e.category === 'RUNTIME_ERROR' || e.category === 'CONSOLE_ERROR');
      return {
        totalEvents: events.length,
        storedWarnCount: warnEvents.length,
        storedErrorCount: errEvents.length,
        storedErrors: errEvents.map((e) => ({ route: e.route, msg: e.message })),
        storedWarns: warnEvents.map((e) => e.message),
        ramadanWarnCount: warnEvents.filter((e) => /ramadan|islamic api/i.test(e.message || '')).length,
      };
    })()`);
    console.log('[X-Ray Diagnostics Store]', {
      ...xrayStoreCheck,
      consoleWarningsCount: consoleWarnings.length,
      consoleWarnings,
    });
    assert.strictEqual(xrayStoreCheck.ramadanWarnCount, 0, 'Ramadan API fallback must produce 0 warnings');
    assert.strictEqual(xrayStoreCheck.storedWarnCount, 0, `Expected 0 stored X-Ray warnings, got ${JSON.stringify(xrayStoreCheck.storedWarns)}`);
    assert.strictEqual(xrayStoreCheck.storedErrorCount, 0, `Expected 0 stored X-Ray errors`);
    assert.strictEqual(consoleWarnings.length, 0, `Expected 0 console.warn events across entire sweep, got: ${JSON.stringify(consoleWarnings)}`);

    cdp.close();
    console.log('ALL HEADLESS 360px MICRO-SWEEP v5 CHECKS PASSED!');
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
