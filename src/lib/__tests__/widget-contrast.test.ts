import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContrastMatrix,
  evaluateContrastGuard,
  WCAG_AA_BODY_RATIO,
  MATRIX_SWATCHES,
  MATRIX_SURFACES,
} from '../widget-contrast.ts';
import {
  resolveCircadianWindow,
  resolveTickIntervalMs,
  computeExpectedUpdatesPerHour,
  resolveMaterialYouAccent,
  MATERIAL_YOU_ACCENT_FALLBACK,
  WIDGET_TYPE_CATALOG,
  DEFAULT_WIDGET_STYLE,
  saveInstanceWidgetStyleConfig,
  loadInstanceWidgetStyleConfig,
  applyConfigToAllWidgetInstancesOfType,
} from '../widget-customizer.ts';
import {
  computeRamadanWidgetSummary,
  daysUntilRamadan,
  formatRamadanStartBanner,
} from '../widget-ramadan.ts';

describe('Widget Premium Pass W1 — Contrast Guard Matrix', () => {
  it('verifies every shipped combo (6 swatches x 3 surfaces x 8 themes x opacities) meets 4.5:1 AA with guard enabled', () => {
    const matrix = buildContrastMatrix({ includeCircadian: true });
    assert.ok(matrix.length >= MATRIX_SWATCHES.length * MATRIX_SURFACES.length);

    const failures = matrix.filter((cell) => !cell.passesAA);
    assert.equal(
      failures.length,
      0,
      `Contrast matrix failures found: ${JSON.stringify(failures, null, 2)}`
    );

    for (const cell of matrix) {
      assert.ok(
        cell.minBodyContrastGuarded >= WCAG_AA_BODY_RATIO,
        `Combo ${cell.swatchId} / ${cell.surfaceStyle} (${cell.themeId}) @ ${cell.opacity}% = ${cell.minBodyContrastGuarded} < ${WCAG_AA_BODY_RATIO}`
      );
      if (cell.opacity < 40) {
        assert.equal(cell.guardActive, true, `Guard must activate when opacity (${cell.opacity}%) < 40%`);
      }
    }
  });

  it('activates guard when opacity < 40% OR swatch+surface fails AA', () => {
    const lowOpacity = evaluateContrastGuard({
      opacity: 35,
      surfaceStyle: 'oled',
      textHex: '#FFFFFF',
      subHex: '#CBD5E1',
      accentHex: '#FFFFFF',
    });
    assert.equal(lowOpacity.active, true);
    assert.equal(lowOpacity.reason, 'low-opacity');
    assert.ok(lowOpacity.minBodyContrastGuarded >= 4.5);

    const highOpacity = evaluateContrastGuard({
      opacity: 85,
      surfaceStyle: 'oled',
      textHex: '#FFFFFF',
      subHex: '#CBD5E1',
      accentHex: '#FFFFFF',
    });
    assert.equal(highOpacity.active, false);
    assert.equal(highOpacity.reason, 'none');
  });
});

describe('Widget Premium Pass W1 — Circadian Auto Accent & Adaptive Tick', () => {
  it('switches Circadian window cleanly across all 5 prayer boundaries', () => {
    const base = new Date('2026-12-01T00:00:00Z').getTime();
    const h = (hrs: number) => base + hrs * 3600_000;
    const prayers = [
      { id: 'fajr', time: h(5) },
      { id: 'sunrise', time: h(6.5) },
      { id: 'dhuhr', time: h(12) },
      { id: 'asr', time: h(15.5) },
      { id: 'maghrib', time: h(17.75) },
      { id: 'isha', time: h(19) },
    ];

    assert.equal(resolveCircadianWindow(prayers, h(3)).id, 'isha');
    assert.equal(resolveCircadianWindow(prayers, h(5.5)).id, 'fajr');
    assert.equal(resolveCircadianWindow(prayers, h(10)).id, 'fajr');
    assert.equal(resolveCircadianWindow(prayers, h(13)).id, 'dhuhr');
    assert.equal(resolveCircadianWindow(prayers, h(16)).id, 'asr');
    assert.equal(resolveCircadianWindow(prayers, h(18)).id, 'maghrib');
    assert.equal(resolveCircadianWindow(prayers, h(21)).id, 'isha');
  });

  it('enforces Adaptive Tick <= 60 updates/hr when screen off', () => {
    assert.equal(resolveTickIntervalMs('adaptive', { screenOn: true, charging: true, interactive: false }), 1000);
    assert.equal(resolveTickIntervalMs('adaptive', { screenOn: true, charging: false, interactive: true }), 1000);
    assert.equal(resolveTickIntervalMs('adaptive', { screenOn: true, charging: false, interactive: false }), 15000);
    assert.equal(resolveTickIntervalMs('adaptive', { screenOn: false, charging: true, interactive: false }), 60000);

    const screenOffAdaptiveRate = computeExpectedUpdatesPerHour('adaptive', {
      screenOn: false,
      charging: false,
      interactive: false,
    });
    assert.ok(screenOffAdaptiveRate <= 60, `Expected <=60/hr, got ${screenOffAdaptiveRate}`);
    assert.equal(
      computeExpectedUpdatesPerHour('saver_1m', { screenOn: true, charging: true, interactive: true }),
      60
    );
    assert.equal(
      computeExpectedUpdatesPerHour('premium_1s', { screenOn: false, charging: false, interactive: false }),
      3600
    );
  });
});

describe('Widget Premium Pass W2 — 10 Widgets, Material You Fallback & Per-Instance Config', () => {
  it('registers all 10 widget types with valid sizes and routes', () => {
    assert.equal(WIDGET_TYPE_CATALOG.length, 10);
    const qibla = WIDGET_TYPE_CATALOG.find((w) => w.id === 'qibla_compass');
    const ramadan = WIDGET_TYPE_CATALOG.find((w) => w.id === 'ramadan_countdown');
    const names = WIDGET_TYPE_CATALOG.find((w) => w.id === 'daily_names');
    assert.equal(qibla?.sizeBadge, '4×2');
    assert.equal(qibla?.route, '/qibla');
    assert.equal(ramadan?.sizeBadge, '4×1');
    assert.equal(ramadan?.route, '/ramadan');
    assert.equal(names?.sizeBadge, '2×2');
    assert.equal(names?.route, '/names-of-allah');
  });

  it('resolves Material You 3-step fallback chain (dynamic -> theme -> #E6C255)', () => {
    const step1 = resolveMaterialYouAccent({
      dynamicColorHex: '#7DD3FC',
      themeAccentHex: '#10B981',
    });
    assert.equal(step1.source, 'dynamic');
    assert.equal(step1.accentHex, '#7DD3FC');
    assert.equal(step1.chipLabel, 'System Accent • Material You');

    const step2 = resolveMaterialYouAccent({
      dynamicColorHex: null,
      themeAccentHex: '#10B981',
    });
    assert.equal(step2.source, 'theme');
    assert.equal(step2.accentHex, '#10B981');

    const step3 = resolveMaterialYouAccent({
      dynamicColorHex: '',
      themeAccentHex: '',
    });
    assert.equal(step3.source, 'fallback');
    assert.equal(step3.accentHex, MATERIAL_YOU_ACCENT_FALLBACK);
    assert.equal(step3.accentHex, '#E6C255');
  });

  it('stores isolated per-instance configs and applies-to-all by widget type', () => {
    const store = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    };

    saveInstanceWidgetStyleConfig(101, 'qibla_compass', {
      ...DEFAULT_WIDGET_STYLE,
      accentPreset: 'sapphire',
      opacity: 65,
    });
    saveInstanceWidgetStyleConfig(102, 'qibla_compass', {
      ...DEFAULT_WIDGET_STYLE,
      accentPreset: 'rose',
      opacity: 90,
    });
    saveInstanceWidgetStyleConfig(201, 'daily_names', {
      ...DEFAULT_WIDGET_STYLE,
      accentPreset: 'mint',
      opacity: 80,
    });

    assert.equal(loadInstanceWidgetStyleConfig(101).accentPreset, 'sapphire');
    assert.equal(loadInstanceWidgetStyleConfig(102).accentPreset, 'rose');
    assert.equal(loadInstanceWidgetStyleConfig(201).accentPreset, 'mint');

    const count = applyConfigToAllWidgetInstancesOfType('qibla_compass', {
      ...DEFAULT_WIDGET_STYLE,
      accentPreset: 'material_you',
      opacity: 75,
    });
    assert.equal(count, 2);
    assert.equal(loadInstanceWidgetStyleConfig(101).accentPreset, 'material_you');
    assert.equal(loadInstanceWidgetStyleConfig(102).opacity, 75);
    assert.equal(loadInstanceWidgetStyleConfig(201).accentPreset, 'mint');
  });

  it('computes offline Ramadan countdown and Suhoor/Iftar/Eid cards cleanly', () => {
    const offSeason = computeRamadanWidgetSummary(new Date('2026-12-01T08:00:00Z'), {
      hijriOffset: 0,
      suhoorTime: '05:46 AM',
      iftarTime: '05:55 PM',
    });
    assert.ok(offSeason.daysUntilRamadan > 0);
    assert.equal(offSeason.ramadanHijriYear, 1448);
    assert.equal(offSeason.ramadanStartMonthYear, 'February 2027');
    assert.ok(offSeason.headline.startsWith('Ramadan '));
    assert.equal(offSeason.suhoorTime, '05:46');
    assert.equal(offSeason.iftarTime, '05:55');
  });

  it('enforces single-source Ramadan page vs widget day-count parity across 3 fixture dates', () => {
    const fixtures = [
      new Date('2026-12-01T12:00:00Z'),
      new Date('2027-01-15T12:00:00Z'),
      new Date('2027-02-07T12:00:00Z'),
    ];
    for (const fixtureDate of fixtures) {
      for (const offset of [0, -1]) {
        const canonicalDays = daysUntilRamadan(fixtureDate, offset);
        const widgetSummary = computeRamadanWidgetSummary(fixtureDate, { hijriOffset: offset });
        const pageBanner = formatRamadanStartBanner(canonicalDays, widgetSummary.ramadanStartMonthYear);
        assert.equal(widgetSummary.daysUntilRamadan, canonicalDays);
        assert.ok(
          widgetSummary.headline.includes(`${canonicalDays} day`) &&
            pageBanner.startsWith(`Starts in ${canonicalDays} day`),
          `Mismatch on ${fixtureDate.toISOString()} (offset ${offset}): page="${pageBanner}" vs widget="${widgetSummary.headline}"`
        );
      }
    }
  });
});
