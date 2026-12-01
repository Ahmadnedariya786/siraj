#!/usr/bin/env node
/**
 * scripts/build-widget-names.cjs
 *
 * Extracts the 99 Names of Allah (Asma-ul-Husna) from
 *   src/components/NamesOfAllahData.ts
 * into a flat JSON asset at
 *   android/app/src/main/assets/widget_names.json
 *
 * Consumed by DailyNamesWidget.kt for 100% offline Fajr-boundary rotation.
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE_PATH = path.resolve(__dirname, '..', 'src', 'components', 'NamesOfAllahData.ts');
const OUTPUT_PATH = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'widget_names.json');

function main() {
  const src = fs.readFileSync(SOURCE_PATH, 'utf8');
  const marker = 'export const NAMES_OF_ALLAH: AsmaNameItem[] =';
  const startIdx = src.indexOf(marker);
  if (startIdx === -1) {
    throw new Error('Could not locate NAMES_OF_ALLAH export in NamesOfAllahData.ts');
  }

  const arrayLiteral = src.slice(startIdx + marker.length).trim().replace(/;?\s*$/, '');
  const sandbox = {};
  const names = vm.runInNewContext(`(${arrayLiteral})`, sandbox);

  if (!Array.isArray(names) || names.length !== 99) {
    throw new Error(`Expected 99 Names of Allah, parsed ${Array.isArray(names) ? names.length : 'non-array'}`);
  }

  const compact = names.map((item) => ({
    number: Number(item.number),
    arabic: String(item.arabic || ''),
    transliteration: String(item.transliteration || ''),
    meaning: String(item.en?.meaning || ''),
    meaningUr: String(item.ur?.meaning || ''),
    reflection: String(item.en?.reflection || ''),
  }));

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(compact, null, 2), 'utf8');
  const sizeKb = (Buffer.byteLength(fs.readFileSync(OUTPUT_PATH)) / 1024).toFixed(1);
  console.log(`[build-widget-names] Wrote ${compact.length} names (${sizeKb} KB) to ${OUTPUT_PATH}`);
}

main();
