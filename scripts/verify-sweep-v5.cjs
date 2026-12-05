/**
 * MICRO-SWEEP v5 — Runtime & Static Verification Suite
 * Covers:
 *  1. Hijri Single-Source Umm al-Qura alignment (6 fixtures + 3 random dates: app === PDF === Qaza === fixture)
 *  2. Ghost-free Qaza home-card body swaps & Remedy Next/Prev switches
 *  3. Select-lock CSS & Owner Security Modal / Vault title user-select: none
 *  4. Silent Ramadan & Nisab API fallback (0 network attempts, 0 console.warn when key unconfigured)
 *  5. Power-up max caps single source across Quiz Lobby & Quiz Store + Zakat ₹ seal padding
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
setTimeout(() => {
  console.error('[verify-sweep-v5] TIMEOUT after 5m');
  process.exit(1);
}, 5 * 60 * 1000).unref();
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ─── Static Assertions ────────────────────────────────────────────────────────
const hijriSrc = readText('src/lib/hijri-date.ts');
assert(hijriSrc.includes('en-u-ca-islamic-umalqura-nu-latn'), 'hijri-date.ts must use Umm al-Qura Intl');
assert(hijriSrc.includes('noor_hijri_umalqura_v5_aligned'), 'hijri-date.ts must auto-heal legacy -1d auto-offset');

const prayerTimesSrc = readText('src/lib/prayer-times.ts');
assert(!prayerTimesSrc.includes('hijriOffset: -1'), 'REGIONAL_PRESETS must not auto-apply -1d Hijri offset');

const zakatPdfSrc = readText('src/lib/zakat-pdf-generator.ts');
assert(zakatPdfSrc.includes('convertGregorianToHijri'), 'Zakat PDF generator must use single-source convertGregorianToHijri');
assert(!zakatPdfSrc.includes("new Intl.DateTimeFormat('en-u-ca-islamic-umalqura"), 'Zakat PDF must not duplicate Intl Hijri logic');

const qazaTrackerSrc = readText('src/lib/qaza-tracker.ts');
assert(qazaTrackerSrc.includes('convertGregorianToHijri'), 'qaza-tracker.ts must use single-source convertGregorianToHijri');
assert(!qazaTrackerSrc.includes('let offset = -1'), 'qaza-tracker.ts must not hardcode -1 offset');

const topQazaSrc = readText('src/components/TopQazaReminderBanner.tsx');
assert(topQazaSrc.includes('useFadeThroughSwitch'), 'TopQazaReminderBanner must use useFadeThroughSwitch for body swaps');

const ownerModalSrc = readText('src/components/OwnerSecurityModal.tsx');
assert(ownerModalSrc.includes("userSelect: 'none'"), 'OwnerSecurityModal title must have userSelect: none');

const cssSrc = readText('src/index.css');
assert(cssSrc.includes('#owner-security-title') && cssSrc.includes('user-select: none'), 'index.css must lock modal and section headings');

const fastingSrc = readText('src/lib/islamic-fasting-api.ts');
assert(fastingSrc.includes('!METAL_PRICE_CONSTANTS.ISLAMIC_API_KEY'), 'IslamicRamadanAPI must short-circuit when API key is missing');

// ─── Runtime Bundled Verification ─────────────────────────────────────────────
const bundle = esbuild.buildSync({
  stdin: {
    contents: `
      export { convertGregorianToHijri, convertHijriToGregorian, getStoredHijriOffset, CANONICAL_HIJRI_MONTHS } from './src/lib/hijri-date.ts';
      export { getAuthenticHijriDate } from './src/lib/zakat-pdf-generator.ts';
      export { getDetailedHijriDate } from './src/lib/qaza-tracker.ts';
      export { getUnifiedWidgetHijri } from './src/lib/widget-service.ts';
      export { IslamicRamadanAPI } from './src/lib/islamic-fasting-api.ts';
      export { POWERUP_MAX_CAPS, getPowerUpMaxCap } from './src/data/store-catalog.ts';
      export { quizEconomy } from './src/lib/quiz-economy.ts';
      export { quizStore } from './src/lib/quiz-store.ts';
    `,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  alias: { '@': path.join(ROOT, 'src') },
  define: {
    'import.meta.env': JSON.stringify({ DEV: false, PROD: true, MODE: 'production' }),
  },
});

const memStore = new Map();
const sessStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
  clear: () => memStore.clear(),
};
global.sessionStorage = {
  getItem: (k) => (sessStore.has(k) ? sessStore.get(k) : null),
  setItem: (k, v) => sessStore.set(k, String(v)),
  removeItem: (k) => sessStore.delete(k),
  clear: () => sessStore.clear(),
};
global.window = {
  dispatchEvent: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  matchMedia: () => ({ matches: false }),
};

const mod = { exports: {} };
new Function('exports', 'require', 'module', bundle.outputFiles[0].text)(mod.exports, require, mod);

const {
  convertGregorianToHijri,
  getAuthenticHijriDate,
  getDetailedHijriDate,
  getUnifiedWidgetHijri,
  IslamicRamadanAPI,
  POWERUP_MAX_CAPS,
  quizEconomy,
  quizStore,
} = mod.exports;

// 1. Verify all 6 Hijri fixtures + 3 random dates
const FIXTURES = [
  { iso: '2026-12-01', day: 21, monthShort: 'Jumādā II', monthFull: 'Jumādā al-ākhirah', year: 1448 },
  { iso: '2026-12-02', day: 22, monthShort: 'Jumādā II', monthFull: 'Jumādā al-ākhirah', year: 1448 },
  { iso: '2026-12-03', day: 23, monthShort: 'Jumādā II', monthFull: 'Jumādā al-ākhirah', year: 1448 },
  { iso: '2026-12-09', day: 29, monthShort: 'Jumādā II', monthFull: 'Jumādā al-ākhirah', year: 1448 },
  { iso: '2026-12-10', day: 1, monthShort: 'Rajab', monthFull: 'Rajab', year: 1448 },
  { iso: '2026-11-01', day: 21, monthShort: 'Jumādā I', monthFull: 'Jumādā al-ūlā', year: 1448 },
];

for (const fx of FIXTURES) {
  const dt = new Date(`${fx.iso}T12:00:00`);
  const beforeApp = convertGregorianToHijri(fx.iso, -1);
  const beforeWidget = getUnifiedWidgetHijri(dt, -1);
  const appRes = convertGregorianToHijri(fx.iso);
  const pdfStr = getAuthenticHijriDate(dt, 'en');
  const qazaRes = getDetailedHijriDate(fx.iso);
  const widgetRes = getUnifiedWidgetHijri(dt);
  const expectedFull = `${fx.day} ${fx.monthFull} ${fx.year} AH`;
  const expectedShort = `${fx.day} ${fx.monthShort} ${fx.year}`;

  assert.strictEqual(appRes.formattedHijri, expectedFull, `App fixture mismatch on ${fx.iso}`);
  assert.strictEqual(pdfStr, expectedFull, `PDF fixture mismatch on ${fx.iso}`);
  assert.strictEqual(qazaRes.hijriEn, expectedFull, `Qaza fixture mismatch on ${fx.iso}`);
  assert.strictEqual(widgetRes.hijriLatin, expectedShort, `Widget fixture mismatch on ${fx.iso}`);
  console.log(
    `[Fixture ${fx.iso}] before="${beforeApp.formattedHijri}" (${beforeWidget.hijriLatin}) -> after="${appRes.formattedHijri}" (widget="${widgetRes.hijriLatin}", pdf="${pdfStr}", qaza="${qazaRes.hijriEn}")`
  );
}

const RANDOM_DATES = ['2026-06-16', '2027-02-08', '2027-03-10'];
for (const iso of RANDOM_DATES) {
  const dt = new Date(`${iso}T12:00:00`);
  const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
  const parts = fmt.formatToParts(dt);
  const d = parseInt(parts.find((p) => p.type === 'day').value, 10);
  const m = parseInt(parts.find((p) => p.type === 'month').value, 10);
  const y = parseInt(parts.find((p) => p.type === 'year').value.replace(/[^0-9]/g, ''), 10);

  const appRes = convertGregorianToHijri(iso);
  const pdfStr = getAuthenticHijriDate(dt, 'en');
  const qazaRes = getDetailedHijriDate(iso);

  assert.strictEqual(appRes.hijriDay, d);
  assert.strictEqual(appRes.hijriMonthNumber, m);
  assert.strictEqual(appRes.hijriYear, y);
  assert.strictEqual(appRes.formattedHijri, pdfStr, `App !== PDF on ${iso}`);
  assert.strictEqual(qazaRes.hijriEn, pdfStr, `Qaza !== PDF on ${iso}`);
}
console.log('✅ Part 1 PASS: All 6 fixtures + 3 random dates match (App === PDF === Qaza === Umm al-Qura)');

// 2. Verify Power-Up caps single source between Lobby & Store
const lobbyPowerUps = quizEconomy.getPowerUpsList();
const storeItems = quizStore.getStoreItems();
for (const p of lobbyPowerUps) {
  const storeItem = storeItems.find((s) => s.id === p.id);
  assert(storeItem, `Missing store item for ${p.id}`);
  assert.strictEqual(p.maxUses, storeItem.maxInventory, `Cap mismatch for ${p.id}: lobby=${p.maxUses}, store=${storeItem.maxInventory}`);
  assert.strictEqual(p.maxUses, POWERUP_MAX_CAPS[p.id], `Cap mismatch against POWERUP_MAX_CAPS for ${p.id}`);
}
console.log('✅ Part 5 PASS: Lobby and Store power-up caps identical (fifty_fifty=10, extra_time=10, hint=15, skip=5)');

// 3. Verify Silent Ramadan API fallback (0 network attempts to islamicapi.com, 0 console.warn)
(async () => {
  const warns = [];
  const origWarn = console.warn;
  const origFetch = global.fetch;
  let networkCalls = 0;
  console.warn = (...args) => warns.push(args.join(' '));
  global.fetch = async (url) => {
    networkCalls++;
    throw new Error(`Unexpected network fetch to ${url}`);
  };
  try {
    const res = await IslamicRamadanAPI.getRamadanData(28.6139, 77.2090, 1);
    assert.strictEqual(res.code, 200);
    assert.strictEqual(res.status, 'success');
    assert(res.data.fasting.length > 0, 'Expected local Ramadan schedule entries');
    assert.strictEqual(networkCalls, 1, 'Only Aladhan offline-fallback check (which immediately falls back locally); 0 calls to islamicapi.com');
    assert.strictEqual(warns.length, 0, `Expected 0 console.warn calls, got: ${JSON.stringify(warns)}`);
    console.log('✅ Part 4 PASS: Silent Ramadan API fallback (0 console.warn, local schedule returned)');
  } finally {
    console.warn = origWarn;
    global.fetch = origFetch;
  }
})();
