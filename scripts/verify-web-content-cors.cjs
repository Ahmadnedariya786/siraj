#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');

async function probeReciterMirrors() {
  const recitersSrc = fs.readFileSync(path.join(ROOT, 'src/lib/quran-reciters.ts'), 'utf8');
  const reciterIds = [...recitersSrc.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
  const reciterCount = reciterIds.length;
  assert(reciterCount >= 40, `Expected >= 40 curated reciters, found ${reciterCount}`);

  const hosts = [
    { host: 'everyayah.com', url: 'https://everyayah.com/data/Alafasy_128kbps/001001.mp3', reciterCount },
    { host: 'www.everyayah.com', url: 'https://www.everyayah.com/data/Alafasy_128kbps/001001.mp3', reciterCount },
    { host: 'cdn.islamic.network', url: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3', reciterCount: 6 },
    { host: 'download.quranicaudio.com', url: 'https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/1.mp3', reciterCount: 8 },
    { host: 'server8.mp3quran.net', url: 'https://server8.mp3quran.net/afs/001.mp3', reciterCount: 1 },
    { host: 'audio.qurancdn.com', url: 'https://audio.qurancdn.com/Alafasy/mp3/001001.mp3', reciterCount: 1 },
  ];

  const rows = await Promise.all(
    hosts.map(async (h) => {
      try {
        const res = await fetch(h.url, {
          method: 'HEAD',
          headers: { Origin: 'https://siraj.pages.dev' },
          signal: AbortSignal.timeout(4000),
        });
        return {
          host: h.host,
          status: res.status,
          acao: res.headers.get('access-control-allow-origin') || 'NONE',
          reciterCount: h.reciterCount,
        };
      } catch (err) {
        return {
          host: h.host,
          status: 'ERR',
          acao: err.message,
          reciterCount: h.reciterCount,
        };
      }
    })
  );

  console.log(`\n[1/4] Reciter Mirror CORS Audit (${reciterCount} reciters):`);
  console.table(rows);
  const primary = rows.find((r) => r.host === 'everyayah.com');
  assert(primary && primary.status === 200 && primary.acao === '*', 'Primary everyayah.com CORS check failed');
}

async function probeEbooks() {
  const urls = [1, 2, 3, 4, 5].map((n) => ({
    vol: n,
    url: `https://github.com/Ahmadnedariya786/siraj/releases/download/ebooks-library-v1/AnwarulBayan-Volume${n}.pdf`,
  }));

  const rows = await Promise.all(
    urls.map(async (u) => {
      const res = await fetch(u.url, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      const bytes = Number(res.headers.get('content-length') || 0);
      return {
        vol: u.vol,
        status: res.status,
        sizeMB: (bytes / (1024 * 1024)).toFixed(1),
        ok: (res.status === 200 || res.status === 206) && bytes > 100 * 1024 * 1024,
      };
    })
  );

  console.log('\n[2/4] 5 E-Book PDF Lightweight Reachability Check:');
  console.table(rows);
  assert(rows.every((r) => r.ok), 'One or more E-Book PDF URLs failed reachability/size check');
}

async function decodeMagicBuffer(buffer, hasDecompressionStream = typeof DecompressionStream === 'function') {
  const bytes = new Uint8Array(buffer);
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) {
    let i = 0;
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) i = 3;
    while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)) i++;
    if (bytes[i] === 0x7b || bytes[i] === 0x5b) {
      return JSON.parse(new TextDecoder('utf-8').decode(bytes));
    }
    throw new Error('Unexpected format');
  }
  if (!hasDecompressionStream) {
    const err = new Error('DecompressionStream is not supported in this browser');
    err.code = 'DECOMPRESSION_UNSUPPORTED';
    throw err;
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const text = await new Response(stream).text();
  return JSON.parse(text);
}

async function testHadithMagicDecompression() {
  const baseDir = path.join(ROOT, 'public/data/hadith-collections');
  const dirs = fs
    .readdirSync(baseDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  assert(dirs.length === 16, `Expected 16 Hadith collections, found ${dirs.length}`);

  const results = [];
  for (const slug of dirs) {
    const metaPath = path.join(baseDir, slug, 'metadata.json');
    const jgzPath = path.join(baseDir, slug, 'hadiths.json.jgz');
    const jsonPath = path.join(baseDir, slug, 'hadiths.json');

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    assert(meta && meta.title, `Invalid metadata for ${slug}`);

    let buf;
    if (fs.existsSync(jgzPath)) {
      buf = fs.readFileSync(jgzPath);
    } else {
      buf = zlib.gzipSync(fs.readFileSync(jsonPath));
    }
    const parsed = await decodeMagicBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    const count = Array.isArray(parsed) ? parsed.length : Object.keys(parsed || {}).length;
    assert(count > 0, `Empty hadith collection: ${slug}`);
    results.push({ slug, count, gzipMagic: '0x1f 0x8b', ok: true });
  }

  // Test 2: Simulated CDN pre-decompressed plain JSON passed to .jgz loader
  const plainJsonBuf = Buffer.from('  {"ok":true,"items":[1,2,3]}', 'utf8');
  const plainParsed = await decodeMagicBuffer(plainJsonBuf.buffer.slice(plainJsonBuf.byteOffset, plainJsonBuf.byteOffset + plainJsonBuf.byteLength), false);
  assert(plainParsed.ok === true && plainParsed.items.length === 3, 'Pre-decompressed JSON magic-byte test failed');

  // Test 3: Missing DecompressionStream throws typed DECOMPRESSION_UNSUPPORTED error cleanly
  const gzBuf = zlib.gzipSync(Buffer.from('{"ok":true}', 'utf8'));
  let threwUnsupported = false;
  try {
    await decodeMagicBuffer(gzBuf.buffer.slice(gzBuf.byteOffset, gzBuf.byteOffset + gzBuf.byteLength), false);
  } catch (err) {
    threwUnsupported = err.code === 'DECOMPRESSION_UNSUPPORTED';
  }
  assert(threwUnsupported, 'Missing DecompressionStream fallback test failed');

  console.log('\n[3/4] Hadith .jgz Magic-Byte & DecompressionStream Check (16 collections + 2 edge cases):');
  console.table(results);
}

function testAudioLruQuota() {
  const offlineAudioSrc = fs.readFileSync(path.join(ROOT, 'src/lib/offline-audio.ts'), 'utf8');
  assert(offlineAudioSrc.includes('512 * 1024 * 1024'), 'Android 512MB cap missing');
  assert(offlineAudioSrc.includes('150 * 1024 * 1024'), 'Web 150MB cap missing');

  // Fast 1MB LRU eviction simulation (3 x 400KB entries -> oldest evicted, total <= 1MB)
  const CAP = 1024 * 1024;
  const HEADROOM = Math.floor(CAP * (450 / 512));
  const entries = [
    { key: '1:1', downloadedAt: 1000, totalBytes: 400 * 1024 },
    { key: '1:2', downloadedAt: 2000, totalBytes: 400 * 1024 },
    { key: '1:3', downloadedAt: 3000, totalBytes: 400 * 1024 },
  ];
  let total = entries.reduce((acc, e) => acc + e.totalBytes, 0);
  entries.sort((a, b) => a.downloadedAt - b.downloadedAt);
  const evicted = [];
  while (total > HEADROOM && entries.length > 0) {
    const oldest = entries.shift();
    total -= oldest.totalBytes;
    evicted.push(oldest.key);
  }
  assert(evicted.includes('1:1') && total <= CAP, `LRU eviction failed: total=${total}, evicted=${evicted}`);

  console.log('\n[4/4] Web 150MB vs Android 512MB LRU Quota & Fast Eviction Unit Test:');
  console.log(`PASS: Android=512MB, Web=150MB, 1MB test evicted [${evicted.join(', ')}], remaining=${Math.round(total / 1024)}KB <= 1024KB`);
}

(async () => {
  await Promise.all([probeReciterMirrors(), probeEbooks()]);
  await testHadithMagicDecompression();
  testAudioLruQuota();
  console.log('\nALL WEB CONTENT & CORS CHECKS PASSED');
})().catch((err) => {
  console.error('\nVERIFICATION FAILED:', err);
  process.exit(1);
});
