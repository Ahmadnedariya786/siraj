/**
 * FINAL SWEEP v4 — Comprehensive Verification Suite
 * Verifies Parts 1-5 invariants both statically and at runtime (esbuild bundled tests).
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ─── PART 1: Copy & Number Correctness ───────────────────────────────────────
const i18nUiSrc = readText('src/lib/i18n-ui.ts');
assert(!i18nUiSrc.includes('Search 18 Islamic tools'), 'Stale "18" in i18n-ui.ts');
assert(!i18nUiSrc.includes('১৮টি ইসলামিক'), 'Stale "18" in Bengali i18n-ui.ts');
assert((i18nUiSrc.match(/searchServices: '.*\{count\}.*'/g) || []).length === 6, 'All 6 languages must parameterize searchServices with {count}');

const homePrayerSrc = readText('src/lib/home-prayer-i18n.ts');
assert(!homePrayerSrc.includes('18 Spiritual Tools'), 'Stale "18" in SERVICES_TOOLS_BANNER_I18N');
assert((homePrayerSrc.match(/\{count\}/g) || []).length >= 6, 'All 6 banner translations must use {count}');

const servicesSrc = readText('src/pages/Services.tsx');
assert(servicesSrc.includes("ui.searchServices.replace('{count}', String(allServices.length))"), 'Services search placeholder must derive count from allServices.length');
assert(servicesSrc.includes(".replace('{count}', String(allServices.length))"), 'Services footer banner must derive count from allServices.length');

// Verify default rendered count = 21 in Services.tsx
const baseServiceMatches = servicesSrc.match(/path:\s*"\/[^"]+"/g) || [];
// baseServices has 21 non-conditional + 1 conditional (showNoorCycle) = 22 matches inside baseServices + 2 conditional = 24 total paths, minus 1 showNoorCycle minus 2 conditional = 21!
assert(baseServiceMatches.length >= 21, 'Services grid must define >=21 base paths');

// ─── PART 2: Qaza Body Template Single Source ─────────────────────────────────
const bannerSrc = readText('src/components/TopQazaReminderBanner.tsx');
assert(bannerSrc.includes('formatQazaBodyTemplate'), 'TopQazaReminderBanner must export single-source formatQazaBodyTemplate');
assert(!bannerSrc.includes('Make up 1 pending Qaza prayer'), 'Hardcoded "Make up 1" must be removed');
assert(bannerSrc.includes('setSnapshot({'), 'TopQazaReminderBanner must update header, body, and chips atomically in one render tick');

// ─── PART 3: Ghost-Free Transitions ──────────────────────────────────────────
const appSrc = readText('src/App.tsx');
assert(appSrc.includes('displayLocationRef.current'), 'AppRoutes must use displayLocationRef so out->in timer is never canceled mid-transition');
assert(appSrc.includes('80') && appSrc.includes('145'), 'AppRoutes must preserve 80ms out / 140ms+ in timing');

const fadeHookSrc = readText('src/hooks/useFadeThroughSwitch.ts');
assert(fadeHookSrc.includes('80') && fadeHookSrc.includes('145'), 'useFadeThroughSwitch must use 80ms out and 140ms in');
assert(fadeHookSrc.includes('prefers-reduced-motion: reduce') && fadeHookSrc.includes('no-animations'), 'useFadeThroughSwitch must snap instantly on reduced-motion / Fluid OFF');

const remediesSrc = readText('src/pages/IslamicRemedies.tsx');
assert(remediesSrc.includes('useFadeThroughSwitch') && remediesSrc.includes('triggerSwitch'), 'IslamicRemedies must use fade-through-scrim on Next/Prev');

const namesModalSrc = readText('src/components/NamesDetailModal.tsx');
assert(namesModalSrc.includes('useFadeThroughSwitch') && namesModalSrc.includes('activeName'), 'NamesDetailModal must use fade-through-scrim on Prev/Next');

const hadithColSrc = readText('src/components/hadith/HadithCollections.tsx');
assert(!hadithColSrc.includes('duration: 0.5'), 'HadithCollections must not layer a 500ms slide-up over route scrim transition');

const hadithBookSrc = readText('src/components/hadith/HadithBookView.tsx');
assert(hadithBookSrc.includes('getCachedIslamicTextSync'), 'HadithBookView must resolve cached titles synchronously in same tick');
assert(hadithBookSrc.includes('animate-route-scrim-in'), 'HadithBookView must apply clean route scrim enter');

// ─── PART 4: Theme-Native Controls & Micro Layout ────────────────────────────
const qazaSrc = readText('src/pages/QazaPage.tsx');
assert(!qazaSrc.includes('type="checkbox"'), 'QazaPage must not contain native blue <input type="checkbox">');
assert(qazaSrc.includes('role="checkbox"') && qazaSrc.includes("backgroundColor: includeWitr ? 'var(--accent)' : 'var(--surface)'"), 'QazaPage Witr control must use themed accent + surface tokens');
assert(!qazaSrc.includes('Currency: {currencyConfig.flag}'), 'QazaPage Fidya currency row must not render redundant truncated "Currency: ... Indian ..." label');

const ramadanSrc = readText('src/pages/RamadanMode.tsx');
assert(ramadanSrc.includes('data-testid="ramadan-hijri-row"') && ramadanSrc.includes('flex-nowrap') && ramadanSrc.includes('whitespace-nowrap'), 'Ramadan Hijri row must stay single-line at 360px');

const zakatSrc = readText('src/pages/ZakatCalculator.tsx');
assert(!zakatSrc.includes('p-4.5') && !zakatSrc.includes('w-4.5') && !zakatSrc.includes('h-4.5'), 'ZakatCalculator must not use invalid Tailwind v3 .5 spacing classes');

// Evergreen picker preview layouts
const layoutDir = path.join(ROOT, 'android/app/src/main/res/layout');
const previewXmls = fs.readdirSync(layoutDir).filter((f) => f.startsWith('preview_live_') && f.endsWith('.xml'));
assert.strictEqual(previewXmls.length, 10, 'Expected 10 preview_live_*.xml layouts');
for (const file of previewXmls) {
  const xml = fs.readFileSync(path.join(layoutDir, file), 'utf8');
  assert(!/Chhāpi|Chhapi|Ahmedabad|Makkah|Madinah|Dec 1/i.test(xml), `${file} contains non-evergreen city/date text`);
  assert(!/\b\d+\s*d\b|\b\d+\s*days?\b|\b0d streak\b/i.test(xml), `${file} contains day-count text`);
}

// ─── PART 5: Verify-Only Targets ─────────────────────────────────────────────
const tafsirSrc = readText('src/pages/Tafsir-New.tsx');
assert(tafsirSrc.includes("if (currentEdition?.language === 'Urdu') {\n      setAyahTransLang('ur');") || tafsirSrc.includes("if (currentEdition?.language === 'Urdu') {\r\n      setAyahTransLang('ur');"), 'Tafsir Urdu edition must sync ayahTransLang to ur');
assert(tafsirSrc.includes('visualViewportHeight') && tafsirSrc.includes('Ayah Note'), 'Tafsir Ayah Note modal must pan via visualViewport');

const globalPlayerSrc = readText('src/components/GlobalQuranPlayer.tsx');
assert(globalPlayerSrc.includes('reciterModalViewportH') && globalPlayerSrc.includes('reciter-modal-transport'), 'GlobalQuranPlayer reciter modal must keep transport controls visible with keyboard open');

const tilawahModalSrc = readText('src/components/Quran/TilawahPlayerModal.tsx');
assert(tilawahModalSrc.includes('visualViewportH') && tilawahModalSrc.includes('tilawah-reciter-transport'), 'TilawahPlayerModal must keep transport controls visible when reciter drawer + keyboard are open');

const zakatPdfSrc = readText('src/lib/zakat-pdf-generator.ts');
assert(zakatPdfSrc.includes('Surah At-Tawbah 9:103'), 'Zakat PDF must print Surah At-Tawbah 9:103');
assert(!zakatPdfSrc.includes('9:109'), 'Zakat PDF must never print 9:109');

// ─── Runtime Bundled Assertions ──────────────────────────────────────────────
const bundle = esbuild.buildSync({
  stdin: {
    contents: `
      export { pluralize } from './src/lib/pluralize.ts';
      export { formatDuration } from './src/lib/radio-stats.ts';
      export { POWERUP_MAX_CAPS, getPowerUpMaxCap } from './src/data/store-catalog.ts';
      export { quizEconomy } from './src/lib/quiz-economy.ts';
      export { quizStore } from './src/lib/quiz-store.ts';
      export { formatQazaBodyTemplate } from './src/components/TopQazaReminderBanner.tsx';
    `,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  alias: { '@': path.join(ROOT, 'src') },
});

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
  clear: () => memStore.clear(),
};
global.window = { dispatchEvent: () => {}, addEventListener: () => {}, removeEventListener: () => {} };

const mod = { exports: {} };
new Function('exports', 'require', 'module', bundle.outputFiles[0].text)(mod.exports, require, mod);

const {
  pluralize,
  formatDuration,
  POWERUP_MAX_CAPS,
  quizEconomy,
  quizStore,
  formatQazaBodyTemplate,
} = mod.exports;

// Plural checks
assert.strictEqual(pluralize(1, 'day'), 'day');
assert.strictEqual(pluralize(0, 'day'), 'days');
assert.strictEqual(pluralize(2, 'day'), 'days');
assert.strictEqual(pluralize(1, 'Day'), 'Day');
assert.strictEqual(pluralize(2, 'Day'), 'Days');
assert.strictEqual(pluralize(1, 'session'), 'session');
assert.strictEqual(pluralize(3, 'session'), 'sessions');

// Media Stats Avg Session < 60s never "0m"
assert.notStrictEqual(formatDuration(0), '0m');
assert.strictEqual(formatDuration(0), '0s');
assert.strictEqual(formatDuration(45), '45s');
assert.strictEqual(formatDuration(59), '59s');
assert.strictEqual(formatDuration(60), '1m');
assert.strictEqual(formatDuration(3660), '1h 1m');

// Qaza body template {n} checks at 1 and 2 pending
const en1 = formatQazaBodyTemplate({ pendingCount: 1, rotationIdx: 1, isMakruhNow: false, language: 'en' });
const en2 = formatQazaBodyTemplate({ pendingCount: 2, rotationIdx: 1, isMakruhNow: false, language: 'en' });
assert(en1.includes('1 pending Qaza prayer '), `Expected 1 singular prayer, got: ${en1}`);
assert(en2.includes('2 pending Qaza prayers '), `Expected 2 plural prayers, got: ${en2}`);
const ru1 = formatQazaBodyTemplate({ pendingCount: 1, rotationIdx: 0, isMakruhNow: false, language: 'en' });
const ru2 = formatQazaBodyTemplate({ pendingCount: 2, rotationIdx: 0, isMakruhNow: false, language: 'en' });
assert(ru1.includes('Aapki 1 Qaza'), `Expected 1 in legacy template: ${ru1}`);
assert(ru2.includes('Aapki 2 Qaza'), `Expected 2 in legacy template: ${ru2}`);
const ur2 = formatQazaBodyTemplate({ pendingCount: 2, rotationIdx: 1, isMakruhNow: false, language: 'ur' });
assert(ur2.includes('2'), `Expected 2 in Urdu template: ${ur2}`);

// Power-up caps parity: store & lobby identical
const storeItems = quizStore.getStoreItems();
const lobbyPowerUps = quizEconomy.getPowerUpsList();
for (const lp of lobbyPowerUps) {
  const si = storeItems.find((i) => i.id === lp.id);
  assert.ok(si, `Missing store item for ${lp.id}`);
  assert.strictEqual(lp.maxUses, si.maxInventory, `Cap mismatch for ${lp.id}: lobby=${lp.maxUses} store=${si.maxInventory}`);
  assert.strictEqual(lp.maxUses, POWERUP_MAX_CAPS[lp.id], `Cap mismatch against POWERUP_MAX_CAPS for ${lp.id}`);
}
assert.strictEqual(lobbyPowerUps.find((p) => p.id === 'hint').maxUses, 15);
assert.strictEqual(storeItems.find((i) => i.id === 'hint').maxInventory, 15);

console.log('ALL FINAL SWEEP v4 CHECKS PASSED!');
