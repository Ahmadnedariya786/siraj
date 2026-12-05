import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampHijriOffset,
  convertGregorianToHijri,
  convertHijriToGregorian,
  detectDefaultHijriOffset,
  detectDeviceHijriRegion,
  dismissHijriBasisNudge,
  getHijriBasisInfo,
  getStoredHijriOffset,
  setStoredHijriBasis,
  shouldShowHijriBasisNudge,
} from '../hijri-date.ts';

function createMockStorage(initial: [string, string][] = []): Map<string, string> {
  const store = new Map<string, string>(initial);
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  return store;
}

describe('Hijri Single Source — Umm al-Qura & Jantri Basis Fixtures', () => {
  const FIXTURES = [
    { iso: '2026-12-01', day: 21, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-02', day: 22, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-03', day: 23, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-05', day: 25, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-09', day: 29, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-10', day: 1, monthNumber: 7, monthFull: 'Rajab', year: 1448 },
    { iso: '2026-11-01', day: 21, monthNumber: 5, monthFull: 'Jumādā al-ūlā', year: 1448 },
  ] as const;

  it('matches all Umm al-Qura boundary fixtures with 0-day offset', () => {
    for (const fx of FIXTURES) {
      const res = convertGregorianToHijri(fx.iso, 0);
      assert.ok(res, `Expected non-null Hijri result for ${fx.iso}`);
      assert.equal(res.hijriDay, fx.day, `${fx.iso}: day mismatch`);
      assert.equal(res.hijriMonthNumber, fx.monthNumber, `${fx.iso}: month number mismatch`);
      assert.equal(res.hijriMonthEn, fx.monthFull, `${fx.iso}: month name mismatch`);
      assert.equal(res.hijriYear, fx.year, `${fx.iso}: year mismatch`);
      assert.equal(res.formattedHijri, `${fx.day} ${fx.monthFull} ${fx.year} AH`);

      const roundTrip = convertHijriToGregorian(fx.year, fx.monthNumber, fx.day, 0);
      assert.ok(roundTrip, `Expected round-trip result for ${fx.iso}`);
      assert.equal(roundTrip.gregorianIso, fx.iso, `${fx.iso}: round-trip mismatch`);
    }
  });

  it('matches both Umm al-Qura (0) and Local Jantri (-1) fixtures for Dec 2026', () => {
    const dec05_uq = convertGregorianToHijri('2026-12-05', 0);
    const dec05_jn = convertGregorianToHijri('2026-12-05', -1);
    assert.ok(dec05_uq && dec05_jn);
    assert.equal(dec05_uq.formattedHijri, '25 Jumādā al-ākhirah 1448 AH');
    assert.equal(dec05_jn.formattedHijri, '24 Jumādā al-ākhirah 1448 AH');
    assert.equal(dec05_uq.formattedHijriUr, '25 جمادی الثانی 1448 ھ');
    assert.equal(dec05_jn.formattedHijriUr, '24 جمادی الثانی 1448 ھ');

    const dec03_uq = convertGregorianToHijri('2026-12-03', 0);
    const dec03_jn = convertGregorianToHijri('2026-12-03', -1);
    assert.ok(dec03_uq && dec03_jn);
    assert.equal(dec03_uq.hijriDay, 23);
    assert.equal(dec03_jn.hijriDay, 22);

    const dec10_uq = convertGregorianToHijri('2026-12-10', 0);
    const dec10_jn = convertGregorianToHijri('2026-12-10', -1);
    assert.ok(dec10_uq && dec10_jn);
    assert.equal(dec10_uq.hijriDay, 1);
    assert.equal(dec10_uq.hijriMonthNumber, 7);
    assert.equal(dec10_uq.hijriMonthEn, 'Rajab');
    // Jumādā al-ākhirah 1448 has 29 days in Umm al-Qura (2026-12-09 = 29 Jumādā II)
    assert.equal(dec10_jn.hijriDay, 29);
    assert.equal(dec10_jn.hijriMonthNumber, 6);
    assert.equal(dec10_jn.hijriMonthEn, 'Jumādā al-ākhirah');
  });

  it('manual offset +2 wins over Jantri preset and supports -5..+5 range', () => {
    createMockStorage();
    setStoredHijriBasis(-1, true);
    assert.equal(getStoredHijriOffset(), -1);
    assert.equal(getHijriBasisInfo(-1, 'en').label, 'Jantri');
    assert.equal(getHijriBasisInfo(-1, 'ur').label, 'جنتری');

    setStoredHijriBasis(2, true);
    assert.equal(getStoredHijriOffset(), 2);
    assert.equal(getHijriBasisInfo(2, 'en').label, 'Custom +2');
    assert.equal(getHijriBasisInfo(2, 'ur').label, 'کسٹم +2');

    const dec05_custom = convertGregorianToHijri('2026-12-05', getStoredHijriOffset());
    assert.ok(dec05_custom);
    assert.equal(dec05_custom.formattedHijri, '27 Jumādā al-ākhirah 1448 AH');

    assert.equal(clampHijriOffset(-5), -5);
    assert.equal(clampHijriOffset(5), 5);
    assert.equal(clampHijriOffset(-8), -5);
    assert.equal(clampHijriOffset(8), 5);
    assert.equal(getHijriBasisInfo(-5, 'en').label, 'Custom -5');
    assert.equal(getHijriBasisInfo(5, 'en').label, 'Custom +5');
  });

  it('auto-detects regional defaults for IN/PK/BD/SA/AE/US/GB locales', () => {
    assert.equal(detectDefaultHijriOffset({ locale: 'en-IN' }), -1);
    assert.equal(detectDefaultHijriOffset({ locale: 'hi-IN' }), -1);
    assert.equal(detectDefaultHijriOffset({ locale: 'ur-PK' }), -1);
    assert.equal(detectDefaultHijriOffset({ locale: 'bn-BD' }), -1);
    assert.equal(detectDefaultHijriOffset({ locale: 'ar-SA' }), 0);
    assert.equal(detectDefaultHijriOffset({ locale: 'ar-AE' }), 0);
    assert.equal(detectDefaultHijriOffset({ locale: 'en-US' }), 0);
    assert.equal(detectDefaultHijriOffset({ locale: 'en-GB' }), 0);
    assert.equal(detectDeviceHijriRegion({ locale: 'en-IN' }).region, 'south_asia_jantri');
    assert.equal(detectDeviceHijriRegion({ locale: 'ar-SA' }).region, 'saudi_gulf');
    assert.equal(detectDeviceHijriRegion({ locale: 'en-US' }).region, 'rest_of_world');
  });

  it('shows one-time nudge for India/Pakistan/Bangladesh only until chosen or dismissed and preserves Jantri default on dismiss', () => {
    createMockStorage();
    assert.equal(shouldShowHijriBasisNudge('India', 'Mumbai, India'), true);
    assert.equal(shouldShowHijriBasisNudge('Pakistan', 'Lahore, Pakistan'), true);
    assert.equal(shouldShowHijriBasisNudge('Bangladesh', 'Dhaka, Bangladesh'), true);
    assert.equal(shouldShowHijriBasisNudge('Saudi Arabia', 'Makkah, Saudi Arabia'), false);

    // Simulating preset-applied Jantri (-1) without explicit user choice: nudge still appears
    setStoredHijriBasis(-1, false);
    assert.equal(shouldShowHijriBasisNudge('India', 'Mumbai, India'), true);
    assert.equal(getStoredHijriOffset(), -1);

    // Dismissing nudge hides it forever and keeps Jantri (-1)
    dismissHijriBasisNudge();
    assert.equal(shouldShowHijriBasisNudge('India', 'Mumbai, India'), false);
    assert.equal(getStoredHijriOffset(), -1);

    // Explicit choice also hides nudge forever
    createMockStorage();
    setStoredHijriBasis(0, true);
    assert.equal(shouldShowHijriBasisNudge('Pakistan', 'Karachi, Pakistan'), false);
    assert.equal(getStoredHijriOffset(), 0);
  });
});
