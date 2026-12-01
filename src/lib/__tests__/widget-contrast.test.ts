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
} from '../widget-customizer.ts';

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
