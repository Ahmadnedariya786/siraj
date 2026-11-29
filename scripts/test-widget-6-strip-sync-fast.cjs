/**
 * Fast verification test for 6-Prayer Strip Redesign & Hijri/City Sync Fix.
 * Runs in < 3s with zero external servers.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

console.log('🧪 Starting 6-Prayer Strip & Hijri/City Sync Verification...');

// Helper to load a TS module cleanly in Node for unit testing
function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(root, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const localRequire = (reqPath) => {
    if (mocks[reqPath]) return mocks[reqPath];
    if (reqPath.startsWith('./') || reqPath.startsWith('../')) {
      const resolved = path.resolve(path.dirname(fullPath), reqPath);
      const tsFile = resolved.endsWith('.ts') ? resolved : `${resolved}.ts`;
      if (fs.existsSync(tsFile)) {
        return loadTsModule(path.relative(root, tsFile), mocks);
      }
    }
    if (reqPath.startsWith('@/')) {
      const resolved = path.join(root, 'src', reqPath.slice(2));
      const tsFile = resolved.endsWith('.ts') ? resolved : `${resolved}.ts`;
      if (fs.existsSync(tsFile)) {
        return loadTsModule(path.relative(root, tsFile), mocks);
      }
    }
    return require(reqPath);
  };

  const sandbox = {
    module: mod,
    exports: mod.exports,
    require: localRequire,
    console,
    Date,
    Math,
    Intl,
    Number,
    String,
    Array,
    Object,
    JSON,
    parseInt,
    isNaN,
    localStorage: {
      getItem: (k) => (k === 'hijri-date-offset' ? '-1' : null),
      setItem: () => {},
    },
  };
  vm.runInNewContext(transpiled, sandbox, { filename: fullPath });
  return mod.exports;
}

// 1. Test Unified Hijri Date Parity for 2026-11-29 (hilalOffset = -1) & 7-Day Window
const hijriDateMod = loadTsModule('src/lib/hijri-date.ts');
const widgetServiceMod = loadTsModule('src/lib/widget-service.ts', {
  './widgetBridge': { syncPrayerData: async () => {}, syncDailyContent: async () => {} },
  './prayer-times': { computeFullPrayerSchedule: () => null, getCalculationMethod: () => 'KARACHI' },
  './makruh-times': { evaluateMakruhState: () => ({ allWindows: [] }) },
  './storage': { getMadhab: () => 'hanafi', get24HourTime: () => false },
  './capacitor-utils': { isNativePlatform: () => false },
  './daily-content': { getDailyHadith: () => ({ arabic: '', translation: '', reference: '' }) },
  './widget-customizer': {
    loadWidgetStyleConfig: () => ({ hijriScript: 'arabic' }),
    ACCENT_PRESETS: { ivory: { accentHex: '#D4AF37' } },
    getActiveThemeHex: () => '#02081F',
  },
  './i18n-new': { default: { language: 'en' }, language: 'en' },
});

const testDate = new Date('2026-11-29T12:00:00');
const homeHijri = hijriDateMod.convertGregorianToHijri(testDate, -1);
assert(homeHijri, 'convertGregorianToHijri must return a valid result');
assert.strictEqual(homeHijri.hijriDay, 18, `Expected Home Hijri day 18 for 2026-11-29 (-1 offset), got ${homeHijri.hijriDay}`);

const widgetPair = widgetServiceMod.getUnifiedWidgetHijri(testDate, -1);
assert.strictEqual(
  widgetPair.hijriLatin,
  '18 Jumādā II 1448',
  `Expected hijriLatin "18 Jumādā II 1448", got "${widgetPair.hijriLatin}"`
);
assert.strictEqual(
  widgetPair.hijriArabic,
  '18 جمادى الثانية ١٤٤٨',
  `Expected hijriArabic "18 جمادى الثانية ١٤٤٨", got "${widgetPair.hijriArabic}"`
);

// Verify 7-day parity (0 day drift vs convertGregorianToHijri)
for (let offset = 0; offset < 7; offset++) {
  const d = new Date(testDate.getFullYear(), testDate.getMonth(), testDate.getDate() + offset, 12, 0, 0, 0);
  const expected = hijriDateMod.convertGregorianToHijri(d, -1);
  const actual = widgetServiceMod.getUnifiedWidgetHijri(d, -1);
  assert(
    actual.hijriLatin.startsWith(`${expected.hijriDay} `) &&
    actual.hijriArabic.startsWith(`${expected.hijriDay} `),
    `Day +${offset} parity mismatch: expected day ${expected.hijriDay}, got "${actual.hijriLatin}" / "${actual.hijriArabic}"`
  );
}
console.log('✅ Test 1 PASS: Exact 7-day Hijri parity (2026-11-29 @ -1d => 18 Jumādā II 1448 / 18 جمادى الثانية ١٤٤٨)');

// 2. Verify TypeScript Widget Service fixes (no stale user_location-only read, no Intl Islamic drift)
const widgetServiceSrc = read('src/lib/widget-service.ts');
assert(widgetServiceSrc.includes('LOCATION_STORAGE_KEY'), 'widget-service.ts must read LOCATION_STORAGE_KEY');
assert(widgetServiceSrc.includes('convertGregorianToHijri'), 'widget-service.ts must use convertGregorianToHijri');
assert(!widgetServiceSrc.includes('noor_cached_hijri_date'), 'widget-service.ts must NOT read stale noor_cached_hijri_date');
console.log('✅ Test 2 PASS: widget-service.ts unified location & Hijri serializer verified');

// 3. Verify Native Kotlin/XML Contracts
const stripKt = read('android/app/src/main/java/com/siraj/app/widgets/compactstrip/NoorCompactStripWidget.kt');
const stripXml = read('android/app/src/main/res/layout/widget_compact_strip.xml');
const stripInfoXml = read('android/app/src/main/res/xml/widget_compact_strip_info.xml');
const styleHelperKt = read('android/app/src/main/java/com/siraj/app/widgets/WidgetStyleHelper.kt');
const prefsKt = read('android/app/src/main/java/com/siraj/app/widgets/WidgetPrefs.kt');
const bridgeKt = read('android/app/src/main/java/com/siraj/app/widgets/WidgetBridge.kt');
const workerKt = read('android/app/src/main/java/com/siraj/app/widgets/WidgetRefreshWorker.kt');

assert(stripKt.includes('WidgetStyleHelper.resolveSyncedHijri'), 'NoorCompactStripWidget must use resolveSyncedHijri');
assert(stripKt.includes('WidgetStyleHelper.resolveSyncedCity'), 'NoorCompactStripWidget must use resolveSyncedCity');
assert(stripKt.includes('setChronometerCountDown'), 'NoorCompactStripWidget must use native Chronometer countdown');
assert(stripKt.includes('setChronometer('), 'NoorCompactStripWidget must configure Chronometer target');
assert(stripKt.includes('renderStripBackgroundBitmap'), 'NoorCompactStripWidget must use renderStripBackgroundBitmap');
assert(stripKt.includes('renderStripProgressBitmap'), 'NoorCompactStripWidget must use renderStripProgressBitmap');

const stripXmlNoComments = stripXml.replace(/<!--[\s\S]*?-->/g, '');
assert(!/<View[\s/>]/.test(stripXmlNoComments), 'widget_compact_strip.xml must contain ZERO <View> tags (RemoteViews safety)');
assert(stripXml.includes('<Chronometer'), 'widget_compact_strip.xml must use <Chronometer');
assert(stripXml.includes('widget_date_line'), 'widget_compact_strip.xml missing widget_date_line');
assert(stripXml.includes('widget_city_name'), 'widget_compact_strip.xml missing widget_city_name');
assert(stripXml.includes('widget_hijri_date'), 'widget_compact_strip.xml missing widget_hijri_date');
assert(stripXml.includes('widget_btn_refresh'), 'widget_compact_strip.xml missing widget_btn_refresh');
assert(stripXml.includes('widget_header_divider'), 'widget_compact_strip.xml missing widget_header_divider');
assert(stripXml.includes('widget_strip_progress'), 'widget_compact_strip.xml missing widget_strip_progress');
assert(stripInfoXml.includes('horizontal|vertical'), 'widget_compact_strip_info.xml must be resizable');

assert(styleHelperKt.includes('resolveTodaySchedule'), 'WidgetStyleHelper must resolve today schedule by YYYY-MM-DD');
assert(prefsKt.includes('edit(commit = true)'), 'WidgetPrefs must commit synchronously');
assert(bridgeKt.includes('refreshAllWidgetsNow'), 'WidgetBridge must trigger immediate refreshAllWidgetsNow');
assert(workerKt.includes('NoorCompactStripWidget()'), 'WidgetRefreshWorker must register NoorCompactStripWidget');
console.log('✅ Test 3 PASS: Native Android Chronometer, RemoteViews safety, sync commit & broadcast verified');

// 4. Verify Zero backdrop-filter, Zero SVG drop-shadow, and Zero Hindi in Widget UI
const widgetSettingsSrc = read('src/pages/WidgetSettings.tsx');
const widgetCustomizerSrc = read('src/lib/widget-customizer.ts');
const devanagariLetterRegex = /[\u0904-\u0939\u0958-\u0963]/;

for (const [name, content] of [
  ['WidgetSettings.tsx', widgetSettingsSrc],
  ['widget-customizer.ts', widgetCustomizerSrc],
  ['widget-service.ts', widgetServiceSrc],
]) {
  assert(!/backdrop-filter|backdropFilter|backdrop-blur/i.test(content), `Forbidden backdrop-filter in ${name}`);
  assert(!/drop-shadow|feDropShadow/i.test(content), `Forbidden drop-shadow in ${name}`);
  assert(!devanagariLetterRegex.test(content), `Forbidden Hindi/Devanagari characters in ${name}`);
}

assert(widgetSettingsSrc.includes('hijriScript'), 'WidgetSettings.tsx must expose hijriScript toggle');
assert(widgetSettingsSrc.includes('prayerStripMeta.countdownText'), 'WidgetSettings.tsx 6-Prayer Strip preview must show live countdown');
console.log('✅ Test 4 PASS: Zero backdrop-filter, zero SVG drop-shadow, zero Hindi, 1:1 Settings preview verified');

console.log('\n🎉 ALL 6-PRAYER STRIP & HIJRI/CITY SYNC TESTS PASSED!');
