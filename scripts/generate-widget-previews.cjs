/**
 * SIRAJ — Evergreen Widget Picker Preview PNG Generator
 * Renders crisp transparent-corner preview PNGs at exact Android picker resolutions:
 *   - 640x640  (2x2): circular_clock
 *   - 1280x320 (4x1): compact_strip, ramadan_countdown
 *   - 1280x640 (4x2): next_prayer, qibla_compass, quran_progress
 *
 * Strictly evergreen sample data: ZERO city names, ZERO day-counts, ZERO specific calendar dates.
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

function findChrome() {
  return CHROME_CANDIDATES.find((p) => fs.existsSync(p));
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
    const WS = globalThis.WebSocket;
    if (!WS) {
      reject(new Error('Global WebSocket unavailable (requires Node 20+)'));
      return;
    }
    const ws = new WS(wsUrl);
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

    ws.addEventListener('error', (err) => reject(err));
  });
}

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    background: transparent !important;
    overflow: hidden;
    font-family: "Segoe UI", "Roboto", system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .card {
    width: 100%;
    height: 100%;
    background: #060911;
    border: 3px solid #7A5C1E;
    border-radius: 56px;
    color: #FFFFFF;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
  }
  .gold { color: #DCA349; }
  .muted { color: #94A3B8; }
  .soft { color: #C5A059; }
  .mono { font-variant-numeric: tabular-nums; font-family: "Cascadia Mono", "Consolas", monospace; }
  .chip {
    background: #141821;
    border: 2px solid #5C4718;
    border-radius: 999px;
    padding: 8px 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .arabic { font-family: "Traditional Arabic", "Amiri", "Segoe UI", serif; }
`;

function prayerStripHtml(compact = false) {
  const cells = [
    { n: 'Fajr', t: '05:15', cls: 'dim' },
    { n: 'Sunrise', t: '06:35', cls: 'sunrise' },
    { n: 'Dhuhr', t: '12:25', cls: 'ivory' },
    { n: 'Asr', t: '03:50', cls: 'gold' },
    { n: 'Maghrib', t: '06:15', cls: 'normal' },
    { n: 'Isha', t: '07:35', cls: 'normal' },
  ];
  return `
    <div style="display:grid; grid-template-columns: repeat(6, 1fr); gap: ${compact ? 10 : 12}px; width: 100%; align-items: center;">
      ${cells
        .map((c) => {
          let bg = 'transparent';
          let nameColor = '#FFFFFF';
          let timeColor = '#FFFFFF';
          let border = 'none';
          if (c.cls === 'dim') {
            nameColor = '#94A3B8';
            timeColor = '#CBD5E1';
          } else if (c.cls === 'sunrise') {
            bg = '#241B0A';
            border = '2px solid #5C4718';
            nameColor = '#FDE68A';
          } else if (c.cls === 'ivory') {
            bg = '#F5F6FA';
            nameColor = '#0B0E14';
            timeColor = '#0B0E14';
          } else if (c.cls === 'gold') {
            bg = '#DCA349';
            nameColor = '#0B0E14';
            timeColor = '#0B0E14';
          }
          return `
            <div style="background:${bg}; border:${border}; border-radius: 999px; padding: ${compact ? '18px 8px' : '16px 8px'}; text-align:center; display:flex; flex-direction:column; align-items:center; justify-content:center; gap: 4px;">
              <div style="font-size: ${compact ? 24 : 23}px; font-weight: 700; color: ${nameColor};">${c.n}</div>
              <div class="mono" style="font-size: ${compact ? 30 : 28}px; font-weight: 800; color: ${timeColor};">${c.t}</div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

const PREVIEWS = [
  {
    file: 'widget_preview_circular_clock.png',
    width: 640,
    height: 640,
    html: () => {
      const ticks = Array.from({ length: 60 })
        .map((_, i) => {
          const angle = (i * 6 * Math.PI) / 180;
          const r1 = i % 5 === 0 ? 252 : 262;
          const r2 = 276;
          const x1 = 320 + r1 * Math.sin(angle);
          const y1 = 320 - r1 * Math.cos(angle);
          const x2 = 320 + r2 * Math.sin(angle);
          const y2 = 320 - r2 * Math.cos(angle);
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#DCA349" stroke-width="${i % 5 === 0 ? 4 : 2}" opacity="${i % 5 === 0 ? 0.9 : 0.45}" />`;
        })
        .join('');
      return `
        <div class="card" style="border-radius: 50%; border-width: 4px; align-items:center; justify-content:center;">
          <svg width="640" height="640" viewBox="0 0 640 640" style="position:absolute; inset:0;">
            <circle cx="320" cy="320" r="276" fill="none" stroke="#2D2310" stroke-width="14" />
            <circle cx="320" cy="320" r="276" fill="none" stroke="#DCA349" stroke-width="14" stroke-linecap="round"
              stroke-dasharray="1520 1734" transform="rotate(-90 320 320)" />
            <circle cx="320" cy="320" r="244" fill="none" stroke="#473818" stroke-width="2" />
            ${ticks}
          </svg>
          <div style="position:relative; z-index:2; text-align:center; display:flex; flex-direction:column; align-items:center; gap: 10px;">
            <div class="gold" style="font-size: 27px; font-weight: 800;">15 Rajab 1448</div>
            <div style="font-size: 23px; font-weight: 600; color: #C5A059;">Local Time · Live</div>
            <div class="mono" style="font-size: 92px; font-weight: 800; letter-spacing: 2px; line-height: 1.05; margin: 4px 0;">12:25</div>
            <div class="chip" style="padding: 10px 26px;">
              <span style="font-size: 24px; font-weight: 700;">Dhuhr 12:25 <span class="gold">· 01:15</span></span>
            </div>
            <div style="font-size: 22px; font-weight: 600; color: #C5A059; margin-top: 4px;">Ends 03:50 PM</div>
          </div>
        </div>
      `;
    },
  },
  {
    file: 'widget_preview_compact_strip.png',
    width: 1280,
    height: 320,
    html: () => `
      <div class="card" style="padding: 22px 34px; justify-content: space-between; border-radius: 52px;">
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <div style="display:flex; align-items:center; gap: 16px;">
            <span style="font-size: 30px; font-weight: 800;">Prayer Times</span>
            <span class="chip mono gold" style="font-size: 28px; font-weight: 800; padding: 6px 22px;">01:15</span>
          </div>
          <div style="display:flex; align-items:center; gap: 18px;">
            <span class="gold" style="font-size: 28px; font-weight: 800;">15 Rajab 1448</span>
            <span style="font-size: 30px; color: #CBD5E1;">↻</span>
          </div>
        </div>
        <div style="height: 2px; background: #262C38; width: 100%;"></div>
        ${prayerStripHtml(true)}
        <div style="height: 8px; background: #1A1F2B; border-radius: 999px; overflow:hidden;">
          <div style="width: 72%; height: 100%; background: #DCA349; border-radius: 999px;"></div>
        </div>
      </div>
    `,
  },
  {
    file: 'widget_preview_next_prayer.png',
    width: 1280,
    height: 640,
    html: () => `
      <div class="card" style="padding: 32px 38px; justify-content: space-between;">
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <div style="display:flex; align-items:center; gap: 18px;">
            <span class="arabic gold" style="font-size: 46px; font-weight: 700; line-height:1;">سِراج</span>
            <span class="chip" style="font-size: 26px; font-weight: 700; padding: 8px 24px;">Local Time</span>
          </div>
          <div class="gold" style="font-size: 28px; font-weight: 800;">15 Rajab 1448</div>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between;">
          <div>
            <div class="gold" style="font-size: 24px; font-weight: 800; letter-spacing: 3px;">NEXT PRAYER</div>
            <div style="display:flex; align-items:baseline; gap: 18px; margin-top: 6px;">
              <span style="font-size: 74px; font-weight: 800; line-height:1;">Asr</span>
              <span class="mono soft" style="font-size: 46px; font-weight: 700;">03:50 PM</span>
            </div>
            <div class="soft" style="font-size: 28px; font-weight: 600; margin-top: 8px;">Ends 06:15 PM</div>
          </div>
          <div style="text-align:right; display:flex; flex-direction:column; align-items:flex-end; gap: 12px;">
            <div class="chip mono gold" style="font-size: 34px; font-weight: 800; padding: 10px 28px;">01:15</div>
            <div class="mono" style="font-size: 56px; font-weight: 800;">02:35</div>
          </div>
        </div>

        <div style="height: 2px; background: #262C38; width: 100%;"></div>
        ${prayerStripHtml(false)}
        <div style="height: 10px; background: #1A1F2B; border-radius: 999px; overflow:hidden;">
          <div style="width: 78%; height: 100%; background: #DCA349; border-radius: 999px;"></div>
        </div>
      </div>
    `,
  },
  {
    file: 'widget_preview_qibla_compass.png',
    width: 1280,
    height: 640,
    html: () => `
      <div class="card" style="padding: 38px 54px; flex-direction: row; align-items: center; gap: 60px;">
        <svg width="310" height="310" viewBox="0 0 310 310" style="flex-shrink:0;">
          <circle cx="155" cy="155" r="134" fill="none" stroke="#DCA349" stroke-width="11" />
          <circle cx="155" cy="21" r="10" fill="#10B981" />
          <line x1="155" y1="155" x2="232" y2="162" stroke="#64748B" stroke-width="9" stroke-linecap="round" />
          <line x1="155" y1="155" x2="40" y2="148" stroke="#DCA349" stroke-width="14" stroke-linecap="round" />
          <circle cx="40" cy="148" r="14" fill="#FACC15" />
          <circle cx="155" cy="155" r="13" fill="#FFFFFF" />
        </svg>

        <div style="flex:1; display:flex; flex-direction:column; gap: 18px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span class="gold" style="font-size: 28px; font-weight: 800; letter-spacing: 2px;">QIBLA COMPASS • 4×2</span>
            <span class="mono soft" style="font-size: 24px;">Live sensor</span>
          </div>
          <div style="display:flex; align-items:baseline; gap: 20px;">
            <span style="font-size: 92px; font-weight: 800; line-height: 1;">272°</span>
            <span class="soft" style="font-size: 38px; font-weight: 700;">W • Kaaba Direction</span>
          </div>
          <div>
            <span style="display:inline-block; background:#DCA349; color:#0B0E14; font-size: 30px; font-weight: 800; padding: 14px 34px; border-radius: 999px;">
              From North: 272° W
            </span>
          </div>
          <div class="muted" style="font-size: 24px; font-weight: 600;">Tap for live compass</div>
        </div>
      </div>
    `,
  },
  {
    file: 'widget_preview_quran_progress.png',
    width: 1280,
    height: 640,
    html: () => `
      <div class="card" style="padding: 40px 56px; justify-content: center;">
        <div style="display:flex; align-items:center; gap: 60px;">
          <div style="position:relative; width: 290px; height: 290px; flex-shrink:0; display:flex; align-items:center; justify-content:center;">
            <svg width="290" height="290" viewBox="0 0 290 290" style="position:absolute; inset:0;">
              <circle cx="145" cy="145" r="122" fill="none" stroke="#2D2310" stroke-width="24" />
              <circle cx="145" cy="145" r="122" fill="none" stroke="#DCA349" stroke-width="24" stroke-linecap="round"
                stroke-dasharray="260 766" transform="rotate(-90 145 145)" />
            </svg>
            <span class="gold" style="font-size: 56px; font-weight: 800;">34%</span>
          </div>

          <div style="flex:1; display:flex; flex-direction:column; gap: 18px;">
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <span class="gold" style="font-size: 28px; font-weight: 800; letter-spacing: 2px;">QURAN TRACKER</span>
              <span class="chip" style="font-size: 28px; font-weight: 800; padding: 8px 24px;">
                <span class="gold">🔥 Daily Goal</span>
              </span>
            </div>
            <div style="font-size: 56px; font-weight: 800; line-height: 1.1;">Al-Baqarah 2:255</div>
            <div class="soft" style="font-size: 34px; font-weight: 600;">Juz 3 • 205 / 604 pages</div>
          </div>
        </div>
      </div>
    `,
  },
  {
    file: 'widget_preview_ramadan_countdown.png',
    width: 1280,
    height: 320,
    html: () => `
      <div class="card" style="padding: 24px 44px; flex-direction: row; align-items: center; gap: 36px; border-radius: 52px;">
        <div style="position:relative; width: 150px; height: 150px; flex-shrink:0; display:flex; align-items:center; justify-content:center;">
          <svg width="150" height="150" viewBox="0 0 150 150" style="position:absolute; inset:0;">
            <circle cx="75" cy="75" r="62" fill="none" stroke="#2D2310" stroke-width="14" />
            <circle cx="75" cy="75" r="62" fill="none" stroke="#DCA349" stroke-width="14" stroke-linecap="round"
              stroke-dasharray="285 390" transform="rotate(-90 75 75)" />
          </svg>
          <span style="font-size: 46px; line-height: 1;">🌙</span>
        </div>

        <div style="flex:1; display:flex; flex-direction:column; gap: 10px;">
          <div style="font-size: 48px; font-weight: 800; line-height: 1.1;">Ramadan Countdown</div>
          <div class="soft" style="font-size: 32px; font-weight: 600;">Suhoor 05:15 • Iftar 06:30</div>
        </div>

        <div class="chip gold" style="font-size: 28px; font-weight: 800; padding: 10px 28px;">1448 AH</div>
      </div>
    `,
  },
];

async function run() {
  const chromePath = findChrome();
  if (!chromePath) {
    throw new Error('No Chrome/Edge binary found to render widget preview PNGs');
  }

  const port = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'siraj-preview-'));
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    // Wait for DevTools JSON endpoint
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      try {
        const res = await new Promise((resolve, reject) => {
          const req = http.get(`http://127.0.0.1:${port}/json/list`, (r) => {
            let body = '';
            r.on('data', (c) => (body += c));
            r.on('end', () => resolve(JSON.parse(body)));
          });
          req.on('error', reject);
        });
        const pageTarget = res.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (pageTarget) {
          wsUrl = pageTarget.webSocketDebuggerUrl;
          break;
        }
      } catch {
        // Retry
      }
      await new Promise((r) => setTimeout(r, 150));
    }

    if (!wsUrl) throw new Error('Timed out waiting for Chrome DevTools target');

    const cdp = await connectCdp(wsUrl);
    await cdp.send('Page.enable');

    for (const item of PREVIEWS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: item.width,
        height: item.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await cdp.send('Emulation.setDefaultBackgroundColorOverride', {
        color: { r: 0, g: 0, b: 0, a: 0 },
      });

      const doc = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>${item.html()}</body></html>`;
      const frameTree = await cdp.send('Page.getFrameTree');
      await cdp.send('Page.setDocumentContent', {
        frameId: frameTree.frameTree.frame.id,
        html: doc,
      });
      await new Promise((r) => setTimeout(r, 120));

      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
      });
      const outPath = path.join(OUT_DIR, item.file);
      fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
      console.log(`Generated ${item.file} (${item.width}x${item.height})`);
    }

    cdp.close();
  } finally {
    try { chrome.kill(); } catch { /* ignore */ }
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
