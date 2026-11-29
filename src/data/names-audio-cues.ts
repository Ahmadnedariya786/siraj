/**
 * Precision 99-Name Audio Cue Map (`public/audio/asma-ul-husna-99.mp3`, 95.26s)
 * Interpolated cleanly across the 29 video-verified anchor timestamps from the
 * 95-second Arabic recitation recording (`#1 Ar-Rahman` -> `#99 As-Sabur`).
 */

export const NAMES_AUDIO_URL = '/audio/asma-ul-husna-99.mp3';
export const NAMES_AUDIO_DURATION_SEC = 95.26;
export const NAMES_AUDIO_END_SEC = 95.2;

interface CueAnchor {
  index: number; // 0-based (0..98)
  timeSec: number;
}

const VERIFIED_ANCHORS: readonly CueAnchor[] = [
  { index: 0, timeSec: 0.0 },   // #1 Ar-Rahman
  { index: 4, timeSec: 3.0 },   // #5 As-Salam
  { index: 7, timeSec: 6.0 },   // #8 Al-Aziz
  { index: 11, timeSec: 10.0 }, // #12 Al-Bari
  { index: 14, timeSec: 13.0 }, // #15 Al-Qahhar
  { index: 17, timeSec: 16.0 }, // #18 Al-Fattah
  { index: 21, timeSec: 20.0 }, // #22 Al-Khafid
  { index: 24, timeSec: 23.0 }, // #25 Al-Mudhill
  { index: 28, timeSec: 26.0 }, // #29 Al-Adl
  { index: 32, timeSec: 30.0 }, // #33 Al-Azim
  { index: 35, timeSec: 33.0 }, // #36 Al-Aliyy
  { index: 39, timeSec: 36.0 }, // #40 Al-Hasib
  { index: 42, timeSec: 40.0 }, // #43 Ar-Raqib
  { index: 46, timeSec: 43.0 }, // #47 Al-Wadud
  { index: 49, timeSec: 46.0 }, // #50 Ash-Shahid
  { index: 53, timeSec: 50.0 }, // #54 Al-Matin
  { index: 57, timeSec: 53.0 }, // #58 Al-Mubdi
  { index: 60, timeSec: 56.0 }, // #61 Al-Hayy
  { index: 64, timeSec: 60.0 }, // #65 Al-Maajid
  { index: 68, timeSec: 63.0 }, // #69 Al-Qadir
  { index: 71, timeSec: 66.0 }, // #72 Al-Awwal
  { index: 75, timeSec: 70.0 }, // #76 Al-Batin
  { index: 79, timeSec: 73.0 }, // #80 At-Tawwab
  { index: 82, timeSec: 76.0 }, // #83 Ar-Ra'uf
  { index: 85, timeSec: 80.0 }, // #86 Al-Muqsit
  { index: 89, timeSec: 83.0 }, // #90 Al-Mani
  { index: 93, timeSec: 86.0 }, // #94 Al-Hadi
  { index: 96, timeSec: 90.0 }, // #97 Al-Warith
  { index: 98, timeSec: 93.0 }, // #99 As-Sabur (ends 95.2s)
];

function buildInterpolatedCueTimes(): readonly number[] {
  const cues = new Array<number>(99);
  for (let a = 0; a < VERIFIED_ANCHORS.length - 1; a++) {
    const start = VERIFIED_ANCHORS[a];
    const end = VERIFIED_ANCHORS[a + 1];
    const span = end.index - start.index;
    const timeSpan = end.timeSec - start.timeSec;
    for (let idx = start.index; idx <= end.index; idx++) {
      const ratio = (idx - start.index) / span;
      cues[idx] = Number((start.timeSec + ratio * timeSpan).toFixed(3));
    }
  }
  return Object.freeze(cues);
}

/**
 * 99 strictly increasing start timestamps (seconds) for Names #1..#99 (indices 0..98).
 */
export const NAMES_AUDIO_CUES: readonly number[] = buildInterpolatedCueTimes();

/**
 * Binary-search helper returning the active 0-based Name index (0..98)
 * for any audio playback position in O(log n).
 */
export function getActiveNameIndex(currentTimeSec: number): number {
  if (!Number.isFinite(currentTimeSec) || currentTimeSec <= 0) {
    return 0;
  }
  if (currentTimeSec >= NAMES_AUDIO_CUES[98]) {
    return 98;
  }

  let lo = 0;
  let hi = NAMES_AUDIO_CUES.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const cue = NAMES_AUDIO_CUES[mid];
    if (cue <= currentTimeSec) {
      if (mid === NAMES_AUDIO_CUES.length - 1 || NAMES_AUDIO_CUES[mid + 1] > currentTimeSec) {
        return mid;
      }
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return 0;
}

/**
 * Returns the exact audio cue timestamp (seconds) for a given 0-based Name index (0..98).
 */
export function getCueTimeForIndex(index: number): number {
  const clamped = Math.max(0, Math.min(98, Math.round(index)));
  return NAMES_AUDIO_CUES[clamped];
}

/**
 * Smoothly interpolated fractional index (0..98.999) for 60fps needle rotation.
 */
export function getContinuousNamePosition(currentTimeSec: number): number {
  if (!Number.isFinite(currentTimeSec) || currentTimeSec <= 0) return 0;
  const idx = getActiveNameIndex(currentTimeSec);
  const start = NAMES_AUDIO_CUES[idx];
  const end = idx < 98 ? NAMES_AUDIO_CUES[idx + 1] : NAMES_AUDIO_END_SEC;
  const span = Math.max(0.1, end - start);
  const frac = Math.max(0, Math.min(0.999, (currentTimeSec - start) / span));
  return idx + frac;
}
