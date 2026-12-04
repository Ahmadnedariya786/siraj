import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertGregorianToHijri,
  convertHijriToGregorian,
  getStoredHijriOffset,
} from '../hijri-date.ts';

describe('Hijri Single Source — Umm al-Qura Alignment Fixtures', () => {
  const FIXTURES = [
    { iso: '2026-12-01', day: 21, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-02', day: 22, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-03', day: 23, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-09', day: 29, monthNumber: 6, monthFull: 'Jumādā al-ākhirah', year: 1448 },
    { iso: '2026-12-10', day: 1, monthNumber: 7, monthFull: 'Rajab', year: 1448 },
    { iso: '2026-11-01', day: 21, monthNumber: 5, monthFull: 'Jumādā al-ūlā', year: 1448 },
  ] as const;

  it('matches all 6 Umm al-Qura boundary fixtures with 0-day offset', () => {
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

  it('auto-heals legacy -1d South Asia auto-offset on v5 migration', () => {
    const store = new Map<string, string>([
      ['noor_prayer_precision_v3_migrated', 'true'],
      ['hijri-date-offset', '-1'],
    ]);
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    };

    assert.equal(getStoredHijriOffset(), 0);
    assert.equal(store.get('hijri-date-offset'), '0');
    assert.equal(store.get('noor_hijri_umalqura_v5_aligned'), 'true');
  });
});
