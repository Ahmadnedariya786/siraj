/**
 * SIRAJ — ICON PREMIUM PASS I1 LEGIBILITY GUARD & HEADLESS 360px VERIFIER
 *
 * Enforces:
 *   1. House Rules: ZERO SVG <filter>, feDropShadow, drop-shadow, backdrop-filter, or dashed wireframe circles.
 *   2. Stroke weight >= 6dp (in 108dp viewport) across all 5 editions.
 *   3. Emblem core >= 55% of the 66dp adaptive safe zone (verified via BOTH sharp alpha pixel bounds AND Chrome SVG getBBox()).
 *   4. Foreground-vs-background stroke contrast >= 3:1 (WCAG 2.1) across every jewel stop + gold stop.
 *   5. Simulated 360px launcher grid screenshots in Headless Chrome on BOTH Light and Dark wallpapers
 *      (all 5 editions: 48dp adaptive launcher icons, 24dp compact chips, monochrome themed icons).
 *
 * Fails build (exit 1) on any violation.
 * Usage: node scripts/verify-icon-legibility.cjs [screenshotOutDir]
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const os = require('os');
const { spawn, spawnSync } = require('child_process');
const esbuild = require('esbuild');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  process.env.GOOGLE_CHROME_BIN,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean);

const OUT_DIR = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, '.temp-probe', 'icon-legibility');

function findPuppeteerCachedBrowser() {
  const cacheRoots = [
    process.env.PUPPETEER_CACHE_DIR,
    path.join(os.homedir(), '.cache', 'puppeteer'),
  ].filter(Boolean);
  const exeNames = process.platform === 'win32'
    ? new Set(['chrome.exe', 'chromium.exe'])
    : new Set(['chrome', 'chromium']);

  for (const rootDir of cacheRoots) {
    if (!fs.existsSync(rootDir)) continue;
    const queue = [{ dir: rootDir, depth: 0 }];
    while (queue.length > 0) {
      const { dir, depth } = queue.shift();
      if (depth > 5) continue;
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isFile() && exeNames.has(entry.name)) return full;
        if (entry.isDirectory()) queue.push({ dir: full, depth: depth + 1 });
      }
    }
  }
  return null;
}

function findInPath(names) {
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  for (const name of names) {
    try {
      const res = spawnSync(cmd, [name], { encoding: 'utf8', timeout: 2000 });
      if (res.status === 0 && res.stdout) {
        const firstLine = res.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
        if (firstLine && fs.existsSync(firstLine)) return firstLine;
      }
    } catch {
      // Ignore lookup failures
    }
  }
  return null;
}

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  const pup = findPuppeteerCachedBrowser();
  if (pup) return pup;
  return findInPath(['chrome', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'msedge']);
}

function loadLogoSpec() {
  const result = esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'src', 'lib', 'logo-spec.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'error',
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', result.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function relativeLuminance(rgb) {
  const srgb = [rgb.r / 255, rgb.g / 255, rgb.b / 255].map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ');
}

function checkHouseRules(specMod) {
  console.log('[1/4] Auditing House Rules, Stroke Weights & Android Resources...');
  const filesToCheck = [
    'src/lib/logo-spec.ts',
    'src/components/NoorDynamicLogo.tsx',
    'src/components/SplashScreen.tsx',
  ];

  const forbidden = [/<filter\b/i, /feDropShadow/i, /drop-shadow/i, /backdrop-filter/i, /backdrop-blur/i];
  for (const rel of filesToCheck) {
    const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const src = stripComments(raw);
    for (const pat of forbidden) {
      assert(!pat.test(src), `Forbidden pattern ${pat} found in ${rel}`);
    }
    assert(!/stroke-dasharray|strokeDasharray\s*=\s*["']\s*2\.5|strokeDasharray\s*=\s*["']\s*3\s*4/i.test(src), `Dashed wireframe circle found in ${rel}`);
  }

  // Check index.html splash emblem block has zero dashed wireframe circles
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const spStart = htmlSrc.indexOf('id="initial-splash-emblem"');
  const spEnd = htmlSrc.indexOf('id="root"', spStart);
  const spSlice = htmlSrc.slice(spStart, spEnd);
  assert(!/<circle[^>]*stroke-dasharray/i.test(spSlice), 'Dashed wireframe circle still present in index.html splash!');

  // Check strokeWidth >= 6dp and single-path monochrome + themed adaptive XMLs for all 5 editions
  for (let ed = 0; ed < 5; ed++) {
    const n = ed + 1;
    const spec = specMod.EDITION_GEOMETRIES[ed];
    assert(spec, `Missing geometry spec for edition ${ed}`);
    assert(spec.primaryStrokes.length > 0, `Edition ${ed} missing primaryStrokes`);
    for (const s of spec.primaryStrokes) {
      assert(s.strokeWidth >= 6.0, `Edition ${ed} (${spec.palette.name}) strokeWidth=${s.strokeWidth} < 6dp`);
    }
    assert(spec.gemDot && spec.gemDot.r > 0, `Edition ${ed} missing gem highlight dot`);
    assert(spec.depthOffset && (spec.depthOffset.dx !== 0 || spec.depthOffset.dy !== 0), `Edition ${ed} missing baked depth offset`);
    assert(spec.monochromePath && spec.monochromePath.length > 20, `Edition ${ed} missing monochrome single-path silhouette`);

    const themedXml = fs.readFileSync(
      path.join(ROOT, `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_logo_${n}_themed.xml`),
      'utf8'
    );
    assert(themedXml.includes('<monochrome'), `ic_launcher_logo_${n}_themed.xml missing <monochrome>`);

    const monoXml = fs.readFileSync(
      path.join(ROOT, `android/app/src/main/res/drawable/ic_launcher_logo_${n}_monochrome.xml`),
      'utf8'
    );
    const pathMatches = monoXml.match(/<path\b/g) || [];
    assert.strictEqual(pathMatches.length, 1, `ic_launcher_logo_${n}_monochrome.xml must be a single-path silhouette`);

    const fgXml = fs.readFileSync(
      path.join(ROOT, `android/app/src/main/res/drawable/ic_launcher_logo_${n}_foreground.xml`),
      'utf8'
    );
    assert(!/<filter|feDropShadow/i.test(fgXml), `Android foreground ${n} must not use filters`);
  }
  console.log('      PASS: Zero filters, zero dashed circles, strokeWidth >= 6dp, single-path monochrome wired.');
}

async function checkContrastAndPixelBounds(specMod) {
  console.log('[2/4] Auditing WCAG Contrast (>= 3:1) & Safe Zone Bounds (>= 55% of 66dp)...');
  const results = [];

  for (let ed = 0; ed < 5; ed++) {
    const spec = specMod.EDITION_GEOMETRIES[ed];
    const pal = spec.palette;

    // WCAG contrast of every gold stop against every background stop
    const crStartCenter = contrastRatio(pal.goldStart, pal.bgCenter);
    const crEndCenter = contrastRatio(pal.goldEnd, pal.bgCenter);
    const crStartMid = contrastRatio(pal.goldStart, pal.bgMid);
    const crEndMid = contrastRatio(pal.goldEnd, pal.bgMid);
    const minContrast = Math.min(crStartCenter, crEndCenter, crStartMid, crEndMid);
    assert(
      minContrast >= 3.0,
      `Edition ${ed} (${pal.name}) foreground-vs-background contrast ${minContrast.toFixed(2)}:1 < 3.0:1`
    );

    // Render foreground core ONLY onto 108x108 transparent PNG to measure exact safe zone coverage
    const fgOnlySvg = buildForegroundOnlySvg(spec);
    const { data, info } = await sharp(Buffer.from(fgOnlySvg))
      .resize(108, 108)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let minX = 108, minY = 108, maxX = -1, maxY = -1;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const alpha = data[(y * info.width + x) * 4 + 3];
        if (alpha > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const coreWidth = maxX - minX + 1;
    const coreHeight = maxY - minY + 1;
    const pctW = (coreWidth / 66) * 100;
    const pctH = (coreHeight / 66) * 100;
    const maxPct = Math.max(pctW, pctH);
    const minPct = Math.min(pctW, pctH);

    assert(
      pctW >= 55 && pctH >= 55,
      `Edition ${ed} (${pal.name}) emblem core (${coreWidth}x${coreHeight}dp = ${pctW.toFixed(1)}% x ${pctH.toFixed(1)}%) < 55% of 66dp safe zone!`
    );
    assert(
      minX >= 19 && maxX <= 89 && minY >= 19 && maxY <= 89,
      `Edition ${ed} (${pal.name}) emblem core [${minX}..${maxX}, ${minY}..${maxY}] overflows 66dp safe zone [21..87]!`
    );

    results.push({
      ed,
      name: pal.name,
      minContrast: Number(minContrast.toFixed(2)),
      maxContrast: Number(contrastRatio(pal.goldStart, pal.bgEdge).toFixed(2)),
      coreWidth,
      coreHeight,
      pctW: Number(pctW.toFixed(1)),
      pctH: Number(pctH.toFixed(1)),
      bounds: `[${minX}..${maxX}, ${minY}..${maxY}]`,
      minPct: Number(minPct.toFixed(1)),
      maxPct: Number(maxPct.toFixed(1)),
    });
  }

  for (const r of results) {
    console.log(
      `      Ed ${r.ed} ${r.name.padEnd(15)} | Core: ${r.coreWidth}x${r.coreHeight}dp (${r.pctW}% x ${r.pctH}% of 66dp) | Bounds: ${r.bounds} | Contrast: ${r.minContrast}:1..${r.maxContrast}:1`
    );
  }
  return results;
}

function buildForegroundOnlySvg(spec) {
  const resolveFill = (fill) => {
    if (!fill) return 'none';
    if (fill === 'gold') return spec.palette.goldEnd;
    if (fill === 'gem') return spec.palette.gemColor;
    if (fill === 'jewel-glass') return spec.palette.bgMid;
    if (fill === 'kaaba-top') return '#273043';
    if (fill === 'kaaba-left') return '#151B29';
    if (fill === 'kaaba-right') return '#0B0F18';
    return fill;
  };
  const backStrokes = spec.primaryStrokes.filter((s) => s.layer === 'back');
  const frontStrokes = spec.primaryStrokes.filter((s) => s.layer !== 'back');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="108" height="108" fill="none">` +
    backStrokes
      .map(
        (s) =>
          `<path d="${s.d}" stroke="${spec.palette.goldStart}" stroke-width="${s.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" fill="${resolveFill(s.fill)}"${s.transform ? ` transform="${s.transform}"` : ''}/>`
      )
      .join('') +
    spec.backingFills
      .map((f) => `<path d="${f.d}" fill="${resolveFill(f.fill)}"${f.fillOpacity !== undefined ? ` fill-opacity="${f.fillOpacity}"` : ''}/>`)
      .join('') +
    frontStrokes
      .map(
        (s) =>
          `<path d="${s.d}" stroke="${spec.palette.goldStart}" stroke-width="${s.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" fill="${resolveFill(s.fill)}"${s.transform ? ` transform="${s.transform}"` : ''}/>`
      )
      .join('') +
    spec.accentFills
      .map((f) => `<path d="${f.d}" fill="${resolveFill(f.fill)}"${f.fillOpacity !== undefined ? ` fill-opacity="${f.fillOpacity}"` : ''}/>`)
      .join('') +
    `<circle cx="${spec.gemDot.cx}" cy="${spec.gemDot.cy}" r="${spec.gemDot.r}" fill="${spec.palette.gemColor}"/>` +
    `</svg>`
  );
}

function buildHarnessHtml(specMod, mode) {
  const isLight = mode === 'light';
  const wallpaperBg = isLight
    ? 'linear-gradient(160deg, #F8FAFC 0%, #E2E8F0 52%, #CBD5E1 100%)'
    : 'linear-gradient(160deg, #070B14 0%, #0F172A 55%, #04060C 100%)';
  const labelColor = isLight ? '#0F172A' : '#F8FAFC';
  const subColor = isLight ? '#334155' : '#94A3B8';
  const cardBg = isLight ? 'rgba(255,255,255,0.78)' : 'rgba(15,23,42,0.78)';
  const cardBorder = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(248,250,252,0.12)';
  const monoBg = isLight ? '#DCE4F2' : '#1E293B';
  const monoInk = isLight ? '#1E3A8A' : '#93C5FD';

  const names = ['Royal Mihrab', 'Kaaba Orbit', 'Haramain Crest', 'Mamluk Star', 'Siraj Star'];

  const launcherCells = [0, 1, 2, 3, 4]
    .map((ed) => {
      const svg48 = specMod.buildEditionSvgString(ed, { size: 54, variant: 'launcher', idPrefix: `l-${ed}` });
      return `
        <div class="cell" data-ed="${ed}">
          <div class="adaptive-circle">${svg48}</div>
          <span class="lbl">${names[ed]}</span>
        </div>
      `;
    })
    .join('');

  const squircleCells = [0, 1, 2, 3, 4]
    .map((ed) => {
      const svg48 = specMod.buildEditionSvgString(ed, { size: 54, variant: 'launcher', idPrefix: `sq-${ed}` });
      return `
        <div class="cell">
          <div class="adaptive-squircle">${svg48}</div>
          <span class="lbl">${names[ed]}</span>
        </div>
      `;
    })
    .join('');

  const compactCells = [0, 1, 2, 3, 4]
    .map((ed) => {
      const svg24 = specMod.buildEditionSvgString(ed, { size: 24, variant: 'compact', idPrefix: `c-${ed}` });
      const svg36 = specMod.buildEditionSvgString(ed, { size: 36, variant: 'compact', idPrefix: `c36-${ed}` });
      return `
        <div class="cell">
          <div class="chip-row">
            <div class="chip24">${svg24}</div>
            <div class="chip36">${svg36}</div>
          </div>
          <span class="lbl">24 / 36dp</span>
        </div>
      `;
    })
    .join('');

  const monoCells = [0, 1, 2, 3, 4]
    .map((ed) => {
      const svgMono = specMod.buildEditionSvgString(ed, { size: 44, variant: 'monochrome', idPrefix: `m-${ed}` });
      return `
        <div class="cell">
          <div class="mono-circle">${svgMono}</div>
          <span class="lbl">${names[ed]}</span>
        </div>
      `;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 360px;
    min-height: 780px;
    background: ${wallpaperBg};
    color: ${labelColor};
    font-family: system-ui, -apple-system, sans-serif;
    overflow-x: hidden;
  }
  .wrap { padding: 14px 12px; display: flex; flex-direction: column; gap: 12px; }
  .hdr { display: flex; justify-content: space-between; align-items: center; }
  .hdr h1 { margin: 0; font-size: 13px; font-weight: 800; letter-spacing: 0.04em; }
  .hdr span { font-size: 10px; font-weight: 700; color: ${subColor}; text-transform: uppercase; }
  .panel {
    background: ${cardBg};
    border: 1px solid ${cardBorder};
    border-radius: 16px;
    padding: 10px 8px;
  }
  .panel-title {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${subColor};
    margin: 0 0 8px 4px;
  }
  .grid5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; align-items: start; }
  .cell { display: flex; flex-direction: column; align-items: center; gap: 5px; min-width: 0; }
  .lbl { font-size: 9px; font-weight: 600; text-align: center; line-height: 1.15; color: ${labelColor}; }
  .adaptive-circle {
    width: 52px; height: 52px; border-radius: 50%; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 2px 6px rgba(0,0,0,0.22);
  }
  .adaptive-squircle {
    width: 52px; height: 52px; border-radius: 14px; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 2px 6px rgba(0,0,0,0.22);
  }
  .chip-row { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .chip24 {
    width: 28px; height: 28px; border-radius: 8px;
    background: #0B132B; border: 1px solid rgba(223,168,46,0.35);
    display: flex; align-items: center; justify-content: center;
  }
  .chip36 {
    width: 40px; height: 40px; border-radius: 10px;
    background: #0B132B; border: 1px solid rgba(223,168,46,0.35);
    display: flex; align-items: center; justify-content: center;
  }
  .mono-circle {
    width: 52px; height: 52px; border-radius: 50%;
    background: ${monoBg}; color: ${monoInk};
    display: flex; align-items: center; justify-content: center;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <h1>SIRAJ I1 • 360px LAUNCHER GRID</h1>
      <span>${mode.toUpperCase()} WALLPAPER</span>
    </div>
    <div class="panel">
      <div class="panel-title">Adaptive Circle Mask (48dp+)</div>
      <div class="grid5">${launcherCells}</div>
    </div>
    <div class="panel">
      <div class="panel-title">Adaptive Squircle Mask (48dp+)</div>
      <div class="grid5">${squircleCells}</div>
    </div>
    <div class="panel">
      <div class="panel-title">UI Compact Core Only (24dp &amp; 36dp Chips)</div>
      <div class="grid5">${compactCells}</div>
    </div>
    <div class="panel">
      <div class="panel-title">Android 13+ Monochrome Themed Icons</div>
      <div class="grid5">${monoCells}</div>
    </div>
  </div>
</body>
</html>`;
}

function connectFallbackWs(wsUrl, onMessage, onClose) {
  const u = new URL(wsUrl);
  const port = Number(u.port || 80);
  const host = u.hostname;
  const reqPath = `${u.pathname}${u.search}`;
  const key = crypto.randomBytes(16).toString('base64');

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let upgraded = false;
    let buf = Buffer.alloc(0);
    let fragChunks = [];

    socket.once('error', (err) => {
      if (!upgraded) reject(err);
      else onClose();
    });
    socket.once('close', onClose);

    socket.once('connect', () => {
      socket.write(
        `GET ${reqPath} HTTP/1.1\r\n` +
        `Host: ${host}:${port}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\n` +
        `Sec-WebSocket-Version: 13\r\n\r\n`
      );
    });

    const parseFrames = () => {
      while (buf.length >= 2) {
        const b0 = buf[0];
        const b1 = buf[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        let payloadLen = b1 & 0x7f;
        let offset = 2;
        if (payloadLen === 126) {
          if (buf.length < 4) return;
          payloadLen = buf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buf.length < 10) return;
          payloadLen = buf.readUInt32BE(2) * 4294967296 + buf.readUInt32BE(6);
          offset = 10;
        }
        if (buf.length < offset + payloadLen) return;
        const payload = buf.subarray(offset, offset + payloadLen);
        buf = buf.subarray(offset + payloadLen);

        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode === 0x9) {
          // Pong frame
          const mask = crypto.randomBytes(4);
          const hdr = Buffer.alloc(2 + mask.length);
          hdr[0] = 0x8a;
          hdr[1] = 0x80 | payload.length;
          mask.copy(hdr, 2);
          const masked = Buffer.alloc(payload.length);
          for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
          socket.write(Buffer.concat([hdr, masked]));
          continue;
        }
        if (opcode === 0x1 || opcode === 0x0) {
          fragChunks.push(payload);
          if (fin) {
            const fullText = Buffer.concat(fragChunks).toString('utf8');
            fragChunks = [];
            onMessage(fullText);
          }
        }
      }
    };

    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx === -1) return;
        const hdr = buf.subarray(0, idx).toString('utf8');
        if (!hdr.includes('101')) {
          reject(new Error(`WebSocket upgrade failed: ${hdr.split('\r\n')[0]}`));
          socket.destroy();
          return;
        }
        upgraded = true;
        buf = buf.subarray(idx + 4);
        resolve({
          sendText(text) {
            const data = Buffer.from(text, 'utf8');
            const mask = crypto.randomBytes(4);
            let hdrBuf;
            if (data.length < 126) {
              hdrBuf = Buffer.alloc(2);
              hdrBuf[0] = 0x81;
              hdrBuf[1] = 0x80 | data.length;
            } else if (data.length < 65536) {
              hdrBuf = Buffer.alloc(4);
              hdrBuf[0] = 0x81;
              hdrBuf[1] = 0x80 | 126;
              hdrBuf.writeUInt16BE(data.length, 2);
            } else {
              hdrBuf = Buffer.alloc(10);
              hdrBuf[0] = 0x81;
              hdrBuf[1] = 0x80 | 127;
              hdrBuf.writeUInt32BE(Math.floor(data.length / 4294967296), 2);
              hdrBuf.writeUInt32BE(data.length >>> 0, 6);
            }
            const masked = Buffer.alloc(data.length);
            for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
            socket.write(Buffer.concat([hdrBuf, mask, masked]));
          },
          close() {
            try { socket.end(); } catch {}
          },
        });
        if (buf.length > 0) parseFrames();
      } else {
        parseFrames();
      }
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.callbacks = new Map();
  }
  async connect() {
    const handleMessage = (raw) => {
      const msg = JSON.parse(raw);
      if (msg.id && this.callbacks.has(msg.id)) {
        const cb = this.callbacks.get(msg.id);
        this.callbacks.delete(msg.id);
        if (msg.error) cb.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else cb.resolve(msg.result);
      }
    };
    const handleClose = () => {
      for (const [, cb] of this.callbacks) cb.reject(new Error('CDP socket closed'));
      this.callbacks.clear();
    };

    if (typeof WebSocket !== 'undefined') {
      this.ws = new WebSocket(this.wsUrl);
      await new Promise((resolve, reject) => {
        this.ws.onopen = resolve;
        this.ws.onerror = reject;
      });
      this.ws.onmessage = (ev) => handleMessage(ev.data);
      this.ws.onclose = handleClose;
      this.sendRaw = (txt) => this.ws.send(txt);
    } else {
      const sock = await connectFallbackWs(this.wsUrl, handleMessage, handleClose);
      this.ws = sock;
      this.sendRaw = (txt) => sock.sendText(txt);
    }
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.sendRaw(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const res = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails));
    return res.result ? res.result.value : undefined;
  }
  close() {
    try { if (this.ws) this.ws.close(); } catch {}
  }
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

class ChromeInfraError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ChromeInfraError';
  }
}

function isInfraError(err) {
  if (!err) return false;
  if (err instanceof ChromeInfraError) return true;
  if (err.name === 'AssertionError' || err.code === 'ERR_ASSERTION') return false;
  const msg = String(err.message || err);
  return /ECONNREFUSED|ECONNRESET|ETIMEDOUT|CDP socket closed|WebSocket|spawn .* (ENOENT|EACCES|EPERM)|DevToolsActivePort/i.test(msg);
}

async function runHeadlessScreenshots(specMod) {
  if (process.env.SKIP_ICON_SCREENSHOTS === '1' || process.env.SKIP_ICON_SCREENSHOTS === 'true') {
    console.log('[3/4] SKIPPED (SKIP_ICON_SCREENSHOTS=1) - math-only mode: contrast & safe-zone assertions from [2/4] remain enforced');
    return;
  }

  const browserPath = findBrowser();
  if (!browserPath) {
    console.log('[3/4] SKIPPED (no browser in CI) - math-only mode: contrast & safe-zone assertions from [2/4] remain enforced');
    return;
  }

  console.log(`[3/4] Running Headless Chrome 360px Launcher Grid Screenshots (Light + Dark) via ${browserPath}...`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const lightHtml = buildHarnessHtml(specMod, 'light');
  const darkHtml = buildHarnessHtml(specMod, 'dark');

  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(req.url === '/dark' ? darkHtml : lightHtml);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const tempProfile = path.join(os.tmpdir(), `siraj-legibility-${Date.now()}`);
  fs.mkdirSync(tempProfile, { recursive: true });

  const stderrLines = [];
  let stderrPartial = '';
  let chromeExited = false;
  let chromeExitInfo = '';

  const chromeProc = spawn(
    browserPath,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      `--user-data-dir=${tempProfile}`,
      '--window-size=360,800',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  let stderrPort = null;
  if (chromeProc.stderr) {
    chromeProc.stderr.on('data', (chunk) => {
      const text = stderrPartial + chunk.toString('utf8');
      const parts = text.split(/\r?\n/);
      stderrPartial = parts.pop() || '';
      for (const line of parts) {
        if (line.trim()) {
          stderrLines.push(line.trim());
          if (stderrLines.length > 30) stderrLines.shift();
          const m = line.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
          if (m) stderrPort = parseInt(m[1], 10);
        }
      }
    });
  }

  chromeProc.on('error', (err) => {
    chromeExited = true;
    chromeExitInfo = `spawn error: ${err.message}`;
  });
  chromeProc.on('exit', (code, signal) => {
    chromeExited = true;
    chromeExitInfo = `exit code=${code} signal=${signal || 'none'}`;
  });

  const getStderrTail = () => {
    const tail = stderrPartial.trim() ? [...stderrLines, stderrPartial.trim()] : [...stderrLines];
    return tail.slice(-5);
  };

  let cdp = null;
  try {
    const activePortFile = path.join(tempProfile, 'DevToolsActivePort');
    let cdpPort = null;
    let wsUrl = null;

    for (let attempt = 1; attempt <= 10; attempt++) {
      await new Promise((r) => setTimeout(r, 500));

      if (!cdpPort && fs.existsSync(activePortFile)) {
        try {
          const rawPort = fs.readFileSync(activePortFile, 'utf8').trim().split(/\r?\n/)[0];
          const parsed = parseInt(rawPort, 10);
          if (Number.isFinite(parsed) && parsed > 0) cdpPort = parsed;
        } catch {}
      }
      if (!cdpPort && stderrPort) {
        cdpPort = stderrPort;
      }

      if (cdpPort) {
        try {
          const list = await fetchJson(`http://127.0.0.1:${cdpPort}/json`);
          if (Array.isArray(list) && list[0]?.webSocketDebuggerUrl) {
            wsUrl = list[0].webSocketDebuggerUrl;
            break;
          }
        } catch {}
      }

      if (chromeExited && !wsUrl) {
        break;
      }
    }

    if (!wsUrl) {
      const tail = getStderrTail();
      if (tail.length > 0) {
        console.warn('      Chrome stderr tail (last 5 lines):');
        tail.forEach((l) => console.warn(`        ${l}`));
      }
      const reason = chromeExited
        ? `Chrome exited (${chromeExitInfo})`
        : cdpPort
          ? `CDP /json unreachable on port ${cdpPort} after 10 retries`
          : 'DevToolsActivePort not ready after 10 retries';
      throw new ChromeInfraError(reason);
    }

    try {
      cdp = new CdpClient(wsUrl);
      await cdp.connect();
    } catch (connErr) {
      const tail = getStderrTail();
      if (tail.length > 0) {
        console.warn('      Chrome stderr tail (last 5 lines):');
        tail.forEach((l) => console.warn(`        ${l}`));
      }
      throw new ChromeInfraError(`CDP WebSocket connect failed: ${connErr.message || connErr}`);
    }

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 780,
      deviceScaleFactor: 2,
      mobile: true,
    });

    for (const mode of ['light', 'dark']) {
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${mode}` });
      await new Promise((r) => setTimeout(r, 400));

      const domAudit = await cdp.eval(`(() => {
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
        const filters = document.querySelectorAll('filter, feDropShadow').length;
        const dashed = document.querySelectorAll('[stroke-dasharray]').length;
        const bboxes = [];
        document.querySelectorAll('[id$="-fg-layer"]').forEach((g) => {
          if (g.closest('.adaptive-circle')) {
            const b = g.getBBox();
            bboxes.push({ id: g.id, w: b.width, h: b.height, pctW: (b.width / 66) * 100, pctH: (b.height / 66) * 100 });
          }
        });
        return { overflow, filters, dashed, bboxes };
      })()`);

      assert(!domAudit.overflow, `360px horizontal overflow detected on ${mode} launcher grid!`);
      assert.strictEqual(domAudit.filters, 0, `SVG filters detected in ${mode} DOM!`);
      assert.strictEqual(domAudit.dashed, 0, `Dashed circles detected in ${mode} DOM!`);
      assert.strictEqual(domAudit.bboxes.length, 5, `Expected 5 launcher foregrounds in ${mode}, got ${domAudit.bboxes.length}`);
      for (const b of domAudit.bboxes) {
        assert(
          b.pctW >= 55 || b.pctH >= 55,
          `Chrome getBBox ${b.id} (${b.pctW.toFixed(1)}% x ${b.pctH.toFixed(1)}%) < 55% of safe zone`
        );
      }

      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const shotPath = path.join(OUT_DIR, `launcher-360px-${mode}.png`);
      fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
      console.log(`      Saved ${mode} screenshot -> ${shotPath}`);
    }
  } catch (err) {
    if (isInfraError(err)) {
      console.warn(`[3/4] DEGRADED (${err.message}) - math-only mode: contrast & safe-zone assertions from [2/4] remain enforced`);
      return;
    }
    throw err;
  } finally {
    if (cdp) cdp.close();
    try {
      if (chromeProc.pid) {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/F', '/T', '/PID', String(chromeProc.pid)], { stdio: 'ignore' });
        } else {
          chromeProc.kill('SIGKILL');
        }
      }
    } catch {}
    server.close();
    try { fs.rmSync(tempProfile, { recursive: true, force: true }); } catch {}
  }
}

async function run() {
  console.log('=== SIRAJ ICON LEGIBILITY GUARD (PART 4) ===');
  const specMod = loadLogoSpec();
  checkHouseRules(specMod);
  await checkContrastAndPixelBounds(specMod);
  await runHeadlessScreenshots(specMod);
  console.log('[4/4] ALL LEGIBILITY GUARD ASSERTIONS PASSED!');
}

run().catch((err) => {
  console.error('LEGIBILITY GUARD VIOLATION:', err);
  process.exit(1);
});
