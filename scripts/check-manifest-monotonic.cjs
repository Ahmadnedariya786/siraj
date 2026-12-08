#!/usr/bin/env node
/**
 * Release-Channel Monotonic Guard
 * Verifies:
 * 1. Candidate SHA equals run HEAD (`git rev-parse HEAD`).
 * 2. Candidate manifest is NOT older than the live channel manifest (by git ancestry or builtAt timestamp).
 *
 * Outputs `skip_publish=true|false` to GITHUB_OUTPUT and writes
 * "publish skipped: manifest older than live channel" to GITHUB_STEP_SUMMARY when skipped.
 */
const fs = require('fs');
const { execFileSync } = require('child_process');

function appendFile(filePath, line) {
  if (!filePath) return;
  try {
    fs.appendFileSync(filePath, `${line}\n`, 'utf8');
  } catch {
    // Ignore outside GitHub Actions
  }
}

function evaluateMonotonicGuard({ candidateSha, headSha, candidateBuiltAt, liveManifest, isCandidateAncestorOfLive }) {
  if (!candidateSha || !headSha || candidateSha.toLowerCase() !== headSha.toLowerCase()) {
    return {
      ok: false,
      skip: true,
      reason: `SHA mismatch: candidate (${candidateSha}) !== HEAD (${headSha})`,
    };
  }

  if (!liveManifest || typeof liveManifest !== 'object') {
    return { ok: true, skip: false, reason: 'No live manifest found; fresh publish allowed' };
  }

  const liveCommit = typeof liveManifest.commit === 'string' ? liveManifest.commit.trim() : '';
  const liveBuiltAt = typeof liveManifest.builtAt === 'string' ? liveManifest.builtAt : '';
  const liveMs = liveBuiltAt ? Date.parse(liveBuiltAt) : NaN;
  const candMs = candidateBuiltAt ? Date.parse(candidateBuiltAt) : NaN;

  if (liveCommit && liveCommit.toLowerCase() !== candidateSha.toLowerCase() && isCandidateAncestorOfLive) {
    return {
      ok: true,
      skip: true,
      reason: 'publish skipped: manifest older than live channel',
    };
  }

  if (Number.isFinite(liveMs) && Number.isFinite(candMs) && liveMs > candMs) {
    return {
      ok: true,
      skip: true,
      reason: 'publish skipped: manifest older than live channel',
    };
  }

  return { ok: true, skip: false, reason: 'Monotonic check passed' };
}

if (require.main === module) {
  const candidateSha = process.env.CANDIDATE_SHA || process.env.GITHUB_SHA || '';
  const candidateBuiltAt = process.env.CANDIDATE_BUILT_AT || new Date().toISOString();
  const livePath = process.argv[2] || 'live-version.json';

  let headSha = '';
  try {
    headSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch (err) {
    console.error('Failed to resolve git HEAD:', err.message);
    process.exit(1);
  }

  let liveManifest = null;
  if (fs.existsSync(livePath)) {
    try {
      liveManifest = JSON.parse(fs.readFileSync(livePath, 'utf8'));
    } catch {
      liveManifest = null;
    }
  }

  let isCandidateAncestorOfLive = false;
  if (liveManifest && typeof liveManifest.commit === 'string' && liveManifest.commit.trim() && liveManifest.commit.trim() !== candidateSha) {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', candidateSha, liveManifest.commit.trim()], { stdio: 'ignore' });
      isCandidateAncestorOfLive = true;
    } catch {
      isCandidateAncestorOfLive = false;
    }
  }

  const result = evaluateMonotonicGuard({
    candidateSha,
    headSha,
    candidateBuiltAt,
    liveManifest,
    isCandidateAncestorOfLive,
  });

  if (!result.ok) {
    console.error(result.reason);
    appendFile(process.env.GITHUB_STEP_SUMMARY, `❌ ${result.reason}`);
    process.exit(1);
  }

  if (result.skip) {
    console.log(result.reason);
    appendFile(process.env.GITHUB_OUTPUT, 'skip_publish=true');
    appendFile(process.env.GITHUB_STEP_SUMMARY, result.reason);
  } else {
    console.log(result.reason);
    appendFile(process.env.GITHUB_OUTPUT, 'skip_publish=false');
  }
}

module.exports = { evaluateMonotonicGuard };
