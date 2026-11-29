/**
 * Fast verification test for 8-Theme Bespoke Animated OTA Update Progress System.
 * Verifies:
 * 1. All 8 canonical Royal Theme IDs map 1:1 to 8 distinct variant keys in ThemedUpdateProgress.
 * 2. Zero backdrop-filter / backdrop-blur / SVG drop-shadow in new UI & keyframes.
 * 3. Zero Hindi (Devanagari) characters; EN/UR/GU calming captions present.
 * 4. prefers-reduced-motion disables all new .siraj-upd-* animation classes.
 * 5. Both UpdateBanner.tsx and SettingsSubPage.tsx wire ThemedUpdateProgress + Owner Simulator.
 * 6. Protected files (ApkParallelDownloader.java, MainActivity.java, update-checker.ts) untouched.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

console.log('🧪 Running 8-Theme Bespoke OTA Update Progress Verification...');

const themeTypesSrc = read('src/types/theme.ts');
const themeEngineSrc = read('src/lib/theme-engine.ts');
const themedProgressSrc = read('src/components/ThemedUpdateProgress.tsx');
const updateBannerSrc = read('src/components/UpdateBanner.tsx');
const settingsSubPageSrc = read('src/pages/SettingsSubPage.tsx');
const indexCssSrc = read('src/index.css');

// 1. Extract canonical ThemeIds from src/types/theme.ts & verify against APP_THEMES
const themeIdMatches = [...themeTypesSrc.match(/\n\s*\|\s*'([^']+)'/g)].map(
  (m) => m.match(/'([^']+)'/)[1]
);
assert.strictEqual(themeIdMatches.length, 8, `Expected 8 canonical ThemeIds, got ${themeIdMatches.length}`);

for (const id of themeIdMatches) {
  assert(
    themeEngineSrc.includes(`THEMES['${id}']`),
    `Canonical theme '${id}' missing from APP_THEMES in theme-engine.ts`
  );
}

// Parse THEME_PROGRESS_VARIANT mapping from ThemedUpdateProgress.tsx
const mapBlockMatch = themedProgressSrc.match(
  /export const THEME_PROGRESS_VARIANT:\s*Record<ThemeId,\s*UpdateProgressVariantId>\s*=\s*\{([\s\S]*?)\};/
);
assert(mapBlockMatch, 'THEME_PROGRESS_VARIANT record must exist in ThemedUpdateProgress.tsx');

const mappingPairs = [...mapBlockMatch[1].matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)].map(
  (m) => [m[1], m[2]]
);
assert.strictEqual(mappingPairs.length, 8, `Expected 8 entries in THEME_PROGRESS_VARIANT, got ${mappingPairs.length}`);

const mappedThemes = new Set(mappingPairs.map(([k]) => k));
const mappedVariants = new Set(mappingPairs.map(([, v]) => v));

for (const id of themeIdMatches) {
  assert(mappedThemes.has(id), `Theme '${id}' missing from THEME_PROGRESS_VARIANT`);
}
assert.strictEqual(mappedVariants.size, 8, `Expected 8 distinct variant keys, got ${mappedVariants.size}`);

// Verify aliases & fallback
assert(themedProgressSrc.includes("'haramain-noir': 'kiswah-noir'"), 'Missing haramain-noir alias');
assert(themedProgressSrc.includes("'royal-sapphire': 'istanbul-sapphire'"), 'Missing royal-sapphire alias');
assert(themedProgressSrc.includes("return THEME_PROGRESS_VARIANT[canonical] || 'mamluk-sunburst'"), 'Missing oxford-gold fallback');
console.log('✅ Test 1 PASS: All 8 canonical ThemeIds map 1:1 to 8 distinct variants');

// 2. Zero backdrop-filter / SVG drop-shadow / feDropShadow
const forbiddenPerfPatterns = [
  /backdrop-filter/i,
  /backdrop-blur/i,
  /drop-shadow/i,
  /feDropShadow/i,
];

for (const pat of forbiddenPerfPatterns) {
  assert(!pat.test(themedProgressSrc), `Forbidden pattern ${pat} found in ThemedUpdateProgress.tsx`);
  assert(!pat.test(updateBannerSrc), `Forbidden pattern ${pat} found in UpdateBanner.tsx`);
}

// Check added keyframes section in src/index.css
const updCssStart = indexCssSrc.indexOf('8-THEME BESPOKE ANIMATED OTA UPDATE PROGRESS KEYFRAMES');
assert(updCssStart !== -1, 'Added OTA progress keyframes section not found in src/index.css');
const updCssSection = indexCssSrc.slice(updCssStart);
for (const pat of forbiddenPerfPatterns) {
  assert(!pat.test(updCssSection), `Forbidden pattern ${pat} found in added src/index.css section`);
}
console.log('✅ Test 2 PASS: Zero backdrop-filter and zero SVG drop-shadow');

// 3. Zero Hindi (Devanagari \u0900-\u097F) & EN/UR/GU captions present
const devanagariRegex = /[\u0900-\u097F]/;
assert(!devanagariRegex.test(themedProgressSrc), 'Devanagari/Hindi characters found in ThemedUpdateProgress.tsx');
assert(!devanagariRegex.test(updateBannerSrc), 'Devanagari/Hindi characters found in UpdateBanner.tsx');
assert(!devanagariRegex.test(settingsSubPageSrc), 'Devanagari/Hindi characters found in SettingsSubPage.tsx');

assert(themedProgressSrc.includes('SubhanAllah'), 'Missing EN calming caption');
assert(themedProgressSrc.includes('سبحان اللہ'), 'Missing UR calming caption');
assert(themedProgressSrc.includes('સુબ્હાનલ્લાહ'), 'Missing GU calming caption');
console.log('✅ Test 3 PASS: Zero Hindi strings; EN/UR/GU captions verified');

// 4. Reduced motion check for all .siraj-upd-* classes
const classMatches = [...updCssSection.matchAll(/\.(siraj-upd-[a-z-]+)\s*\{/g)].map((m) => m[1]);
assert(classMatches.length >= 8, 'Expected at least 8 .siraj-upd-* animation classes');
const reducedMotionMatch = updCssSection.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\}\s*$/);
assert(reducedMotionMatch, 'Missing @media (prefers-reduced-motion: reduce) block for .siraj-upd-*');
for (const cls of classMatches) {
  assert(
    reducedMotionMatch[1].includes(`.${cls}`),
    `Class .${cls} missing from prefers-reduced-motion block`
  );
}
console.log(`✅ Test 4 PASS: prefers-reduced-motion covers all ${classMatches.length} .siraj-upd-* classes`);

// 5. Wiring check in UpdateBanner.tsx & SettingsSubPage.tsx
assert(updateBannerSrc.includes('<ThemedUpdateProgress'), 'UpdateBanner.tsx must render <ThemedUpdateProgress');
assert(updateBannerSrc.includes('compact'), 'UpdateBanner.tsx must pass compact prop');
assert(settingsSubPageSrc.includes('<ThemedUpdateProgress'), 'SettingsSubPage.tsx must render <ThemedUpdateProgress');
assert(settingsSubPageSrc.includes('OtaThemeSimulatorCard'), 'SettingsSubPage.tsx must include OtaThemeSimulatorCard');
assert(settingsSubPageSrc.includes('Simulate 0 → 100%'), 'OtaThemeSimulatorCard must include Simulate 0 → 100% toggle');
console.log('✅ Test 5 PASS: Wired into UpdateBanner.tsx, SettingsSubPage.tsx, and Owner Vault Simulator');

// 6. Protected files untouched in git diff
const diffNames = execSync('git diff --name-only', { cwd: root, encoding: 'utf8' });
assert(!diffNames.includes('ApkParallelDownloader.java'), 'ApkParallelDownloader.java must NOT be modified');
assert(!diffNames.includes('MainActivity.java'), 'MainActivity.java must NOT be modified');
assert(!diffNames.includes('update-checker.ts'), 'update-checker.ts must NOT be modified');
console.log('✅ Test 6 PASS: Protected native downloader and update-checker.ts untouched');

console.log('\n🎉 ALL 8-THEME OTA PROGRESS VERIFICATION TESTS PASSED!');
