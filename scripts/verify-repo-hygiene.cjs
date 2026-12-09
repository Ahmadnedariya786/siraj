#!/usr/bin/env node
/**
 * Siraj — Permanent Branding & Repo Hygiene Guard (< 5s)
 *
 * Verifies:
 *  1. Zero tracked .mp4, .keystore, or keystore-base64.txt files.
 *  2. Zero forbidden legacy strings outside explicit GPL attribution allowlist.
 *  3. LICENSE contains both required GPL-3.0 copyright lines.
 *  4. SECURITY.md exists.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

const FORBIDDEN_PATTERNS = [
  { label: 'NoorConnect', regex: /\bNoorConnect\b/ },
  { label: 'com.noorconnect.app', regex: /com\.noorconnect\.app/ },
  { label: '400 tracks', regex: /400 tracks/ },
  { label: 'Nasheed Partner', regex: /Nasheed Partner/ },
  { label: 'Full Urdu, Gujarati, & Hindi', regex: /Full Urdu, Gujarati, & Hindi/ },
];

const EXCLUDED_DIRS = new Set([
  'dist',
  'node_modules',
  '.git',
  'android/build',
  'android/app/build',
]);

const SELF_RELATIVE = 'scripts/verify-repo-hygiene.cjs';

const ATTRIBUTION_ALLOWLIST = new Set([
  'LICENSE',
  'CHANGELOG.md',
  'README.md',
]);

const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.json', '.md', '.yml', '.yaml', '.xml', '.txt',
  '.html', '.css', '.java', '.kt', '.gradle', '.pro',
  '.sh', '.bat',
]);

function fail(msg) {
  console.error(`❌ [HYGIENE FAIL] ${msg}`);
  process.exitCode = 1;
}

function getTrackedFiles() {
  const raw = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
  return raw.split(/\r?\n/).filter(Boolean);
}

function isExcludedPath(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm === SELF_RELATIVE) return true;
  for (const dir of EXCLUDED_DIRS) {
    if (norm === dir || norm.startsWith(`${dir}/`)) return true;
  }
  return false;
}

function isAttributionLine(relPath, line) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm === 'LICENSE' || norm === 'CHANGELOG.md') return true;
  if (norm === 'README.md') {
    const lower = line.toLowerCase();
    return (
      lower.includes('attribution') ||
      lower.includes('theredhacker0345/noor-connect') ||
      lower.includes('ubaid ur rehman')
    );
  }
  // Verification/test scripts asserting absence of legacy branding or internal mock/UA strings
  if (norm.startsWith('scripts/verify-') || norm === 'scripts/test-interactive-boot.cjs' || norm === 'scripts/fetch-reciter-image.mjs') {
    return true;
  }
  return false;
}

function main() {
  const start = Date.now();
  const tracked = getTrackedFiles();

  // 1. Forbidden tracked binary/secret files
  for (const rel of tracked) {
    const lower = rel.toLowerCase();
    if (lower.endsWith('.mp4') || lower.endsWith('.keystore') || path.basename(lower) === 'keystore-base64.txt') {
      fail(`Forbidden tracked file: ${rel}`);
    }
  }

  // 2. LICENSE check (both copyright lines intact)
  const licensePath = path.join(ROOT, 'LICENSE');
  if (!fs.existsSync(licensePath)) {
    fail('Missing LICENSE file');
  } else {
    const license = fs.readFileSync(licensePath, 'utf8');
    if (!license.includes('Ubaid ur Rehman (Noor Connect)')) {
      fail('LICENSE missing copyright line: Ubaid ur Rehman (Noor Connect)');
    }
    if (!license.includes('Ahmadnedariya786 (Siraj modifications)')) {
      fail('LICENSE missing copyright line: Ahmadnedariya786 (Siraj modifications)');
    }
  }

  // 3. SECURITY.md exists
  if (!fs.existsSync(path.join(ROOT, 'SECURITY.md'))) {
    fail('Missing SECURITY.md at repo root');
  }

  // 4. Scan tracked text files for forbidden legacy strings
  for (const rel of tracked) {
    if (isExcludedPath(rel)) continue;
    const ext = path.extname(rel).toLowerCase();
    const base = path.basename(rel);
    if (!TEXT_EXTENSIONS.has(ext) && !ATTRIBUTION_ALLOWLIST.has(base)) continue;

    const fullPath = path.join(ROOT, rel);
    if (!fs.existsSync(fullPath)) continue;
    const stat = fs.statSync(fullPath);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;

    const content = fs.readFileSync(fullPath, 'utf8');
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const { label, regex } of FORBIDDEN_PATTERNS) {
        if (regex.test(line) && !isAttributionLine(rel, line)) {
          fail(`Forbidden legacy string "${label}" in ${rel}:${i + 1}`);
        }
      }
    }
  }

  const elapsed = Date.now() - start;
  if (process.exitCode) {
    console.error(`\nRepo hygiene check failed in ${elapsed}ms.`);
    process.exit(1);
  }
  console.log(`PASS: Repo hygiene verified (${tracked.length} tracked files scanned in ${elapsed}ms)`);
}

main();
