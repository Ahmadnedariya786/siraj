/**
 * Siraj — Tilawah Audio Data & Reciter Registry
 *
 * Curated online-first ayah-by-ayah recitation engine with dual CDN endpoints:
 * 1. Primary: cdn.islamic.network/quran/audio/128/{reciterId}/{globalAyahNumber}.mp3
 * 2. Secondary: everyayah.com/data/{everyAyahDir}/{surah3}{ayah3}.mp3
 */

import { quranService } from '@/lib/quran-service';
import {
  QURAN_RECITERS,
  DEFAULT_QURAN_RECITER,
  getReciterById,
  type AuthenticReciter,
  type ReciterStyle,
} from '@/lib/quran-reciters';

export type { AuthenticReciter, ReciterStyle };
export { getReciterById };

export interface TilawahReciter {
  id: string; // Reciter ID (e.g. 'ar.alafasy')
  name: string;
  arabicName: string;
  shortName: string;
  everyAyahDir: string;
  bitrate: string;
  style: string;
  country?: string;
  note?: string;
}

export const TILAWAH_RECITERS: TilawahReciter[] = QURAN_RECITERS;

export const DEFAULT_TILAWAH_RECITER: TilawahReciter = DEFAULT_QURAN_RECITER;

/**
 * 1-indexed cumulative ayah offset cache:
 * Surah 1 starts at global ayah 1, Surah 2 starts at global ayah 8, etc.
 */
const CUMULATIVE_AYAH_OFFSETS: number[] = (() => {
  const offsets: number[] = [0]; // index 0 unused
  let total = 0;
  for (let s = 1; s <= 114; s++) {
    offsets[s] = total;
    const info = quranService.getSurahInfo(s);
    total += info ? info.numberOfAyahs : 0;
  }
  return offsets;
})();

/**
 * Convert Surah and Ayah numbers to global 1..6236 ayah index
 */
export function getGlobalAyahNumber(surah: number, ayah: number): number {
  const safeSurah = Math.max(1, Math.min(114, surah));
  const base = CUMULATIVE_AYAH_OFFSETS[safeSurah] || 0;
  return base + Math.max(1, ayah);
}

/**
 * Convert global 1..6236 ayah number back to { surah, ayah }
 */
export function getSurahAndAyahFromGlobal(globalAyah: number): { surah: number; ayah: number } {
  const safeGlobal = Math.max(1, Math.min(6236, globalAyah));
  for (let s = 1; s <= 114; s++) {
    const nextBase = s === 114 ? 6237 : CUMULATIVE_AYAH_OFFSETS[s + 1];
    if (safeGlobal < nextBase) {
      const ayah = safeGlobal - CUMULATIVE_AYAH_OFFSETS[s];
      return { surah: s, ayah };
    }
  }
  return { surah: 114, ayah: 6 };
}

/**
 * Verified Quran.com / QDC edge CDN folder paths (BunnyCDN-SG1, HTTP 200, ACAO: *).
 * Served on both `https://audio.qurancdn.com/{path}/{s3}{a3}.mp3` and
 * `https://verses.quran.foundation/{path}/{s3}{a3}.mp3`.
 */
const QDC_CDN_PATH_MAP: Record<string, string> = {
  'ar.alafasy': 'Alafasy/mp3',
  'ar.abdurrahmaansudais': 'Sudais/mp3',
  'ar.saodalshuraim': 'Shuraym/mp3',
  'ar.abdulbasitmurattal': 'AbdulBaset/Murattal/mp3',
  'ar.abdulbasitmujawwad': 'AbdulBaset/Mujawwad/mp3',
  'ar.minshawimurattal': 'Minshawi/Murattal/mp3',
  'ar.minshawimujawwad': 'Minshawi/Mujawwad/mp3',
  'ar.shaatree': 'Shatri/mp3',
  'ar.hanirifai': 'Rifai/mp3',
};

/**
 * Verified QuranicAudio EveryAyah edge mirror paths (HTTP 200, ACAO: *)
 * at `https://mirrors.quranicaudio.com/everyayah/{dir}/{s3}{a3}.mp3`.
 */
const QURANICAUDIO_MIRROR_DIR_MAP: Record<string, string> = {
  'ar.alafasy': 'Alafasy_128kbps',
  'ar.yasseraldussary': 'Yasser_Ad-Dussary_128kbps',
  'ar.abdurrahmaansudais': 'Abdurrahmaan_As-Sudais_192kbps',
  'ar.saodalshuraim': 'Saood_ash-Shuraym_128kbps',
  'ar.mahermuaiqly': 'Maher_AlMuaiqly_64kbps',
  'ar.abdulbasitmurattal': 'Abdul_Basit_Murattal_192kbps',
  'ar.abdulbasitmujawwad': 'Abdul_Basit_Mujawwad_128kbps',
  'ar.saadalghamdi': 'Ghamadi_40kbps',
  'ar.shaatree': 'Abu_Bakr_Ash-Shaatree_128kbps',
  'ar.hanirifai': 'Hani_Rifai_192kbps',
  'ar.abdullahbasfar': 'Abdullah_Basfar_192kbps',
  'ar.husary': 'Husary_128kbps',
  'ar.husarymujawwad': 'Husary_128kbps_Mujawwad',
  'ar.husarymuallim': 'Husary_Muallim_128kbps',
  'ar.minshawimurattal': 'Minshawy_Murattal_128kbps',
  'ar.minshawimujawwad': 'Minshawy_Mujawwad_192kbps',
  'ar.muhammadayyoub': 'Muhammad_Ayyoub_128kbps',
  'ar.muhammadjibreel': 'Muhammad_Jibreel_128kbps',
  'ar.tablaway': 'Mohammad_al_Tablaway_128kbps',
  'ar.aymansowaid': 'Ayman_Sowaid_64kbps',
  'ar.yassersalamah': 'Yaser_Salamah_128kbps',
  'ar.hudhaify': 'Hudhaify_128kbps',
};

/**
 * Verified Islamic Network CDN reciter endpoints (independent nginx origin, HTTP 200)
 * at `https://cdn.islamic.network/quran/audio/{bitrate}/{id}/{globalAyah}.mp3`.
 * Played via standard `<audio>` without forced `crossOrigin` so both Web and Native Android stream directly.
 */
const ISLAMIC_NETWORK_HOSTED_MAP: Record<string, { bitrate: number; id: string }> = {
  'ar.alafasy': { bitrate: 128, id: 'ar.alafasy' },
  'ar.abdurrahmaansudais': { bitrate: 192, id: 'ar.abdurrahmaansudais' },
  'ar.saodalshuraim': { bitrate: 64, id: 'ar.saoodshuraym' },
  'ar.mahermuaiqly': { bitrate: 128, id: 'ar.mahermuaiqly' },
  'ar.abdulbasitmurattal': { bitrate: 192, id: 'ar.abdulbasitmurattal' },
  'ar.abdulsamad': { bitrate: 64, id: 'ar.abdulsamad' },
  'ar.shaatree': { bitrate: 128, id: 'ar.shaatree' },
  'ar.ahmedajamy': { bitrate: 128, id: 'ar.ahmedajamy' },
  'ar.hanirifai': { bitrate: 192, id: 'ar.hanirifai' },
  'ar.abdullahbasfar': { bitrate: 192, id: 'ar.abdullahbasfar' },
  'ar.husary': { bitrate: 128, id: 'ar.husary' },
  'ar.husarymujawwad': { bitrate: 128, id: 'ar.husarymujawwad' },
  'ar.minshawimurattal': { bitrate: 128, id: 'ar.minshawi' },
  'ar.minshawimujawwad': { bitrate: 64, id: 'ar.minshawimujawwad' },
  'ar.muhammadayyoub': { bitrate: 128, id: 'ar.muhammadayyoub' },
  'ar.muhammadjibreel': { bitrate: 128, id: 'ar.muhammadjibreel' },
  'ar.aymansowaid': { bitrate: 64, id: 'ar.aymanswoaid' },
  'ar.ibrahimakhdar': { bitrate: 32, id: 'ar.ibrahimakhbar' },
  'ar.hudhaify': { bitrate: 128, id: 'ar.hudhaify' },
  'ar.parhizgar': { bitrate: 48, id: 'ar.parhizgar' },
};

/**
 * Return primary audio URL:
 * EveryAyah CDN is the primary authentic source for verse recitation with BunnyCDN CORS headers.
 */
export function getPrimaryAyahAudioUrl(reciterId: string, surah: number, ayah: number): string {
  const reciter = getReciterById(reciterId);
  const everyAyahDir = reciter.everyAyahDir;
  const sStr = String(surah).padStart(3, '0');
  const aStr = String(ayah).padStart(3, '0');

  if (everyAyahDir) {
    return `https://everyayah.com/data/${everyAyahDir}/${sStr}${aStr}.mp3`;
  }

  const isl = ISLAMIC_NETWORK_HOSTED_MAP[reciter.id];
  const globalAyah = getGlobalAyahNumber(surah, ayah);
  if (isl) {
    return `https://cdn.islamic.network/quran/audio/${isl.bitrate}/${isl.id}/${globalAyah}.mp3`;
  }

  return `https://cdn.islamic.network/quran/audio/128/${reciter.id}/${globalAyah}.mp3`;
}

/**
 * Return secondary audio URL (QuranicAudio mirror, Islamic Network CDN, or www.everyayah.com)
 * Safely accepts either an everyAyahDir or reciterId.
 */
export function getSecondaryAyahAudioUrl(everyAyahDirOrReciterId: string, surah: number, ayah: number): string {
  const reciter = getReciterById(everyAyahDirOrReciterId);
  const dir = reciter?.everyAyahDir || everyAyahDirOrReciterId;
  const sStr = String(surah).padStart(3, '0');
  const aStr = String(ayah).padStart(3, '0');

  if (reciter && ISLAMIC_NETWORK_HOSTED_MAP[reciter.id]) {
    const isl = ISLAMIC_NETWORK_HOSTED_MAP[reciter.id];
    const globalAyah = getGlobalAyahNumber(surah, ayah);
    return `https://cdn.islamic.network/quran/audio/${isl.bitrate}/${isl.id}/${globalAyah}.mp3`;
  }

  return `https://www.everyayah.com/data/${dir}/${sStr}${aStr}.mp3`;
}

/**
 * Multi-Tier CORS-Safe Candidate URLs Chain for Clip Studio AudioBuffer decoding:
 * 1. EveryAyah Primary CDN (ACAO: *)
 * 2. QuranicAudio / QDC Edge CDN mirrors (ACAO: *)
 * 3. EveryAyah www Mirror CDN (ACAO: *)
 * 4. Reliable Emergency Fallback (Mishary Alafasy)
 */
export function getCandidateAudioUrls(reciterId: string, surah: number, ayah: number): string[] {
  const reciter = getReciterById(reciterId);
  const sStr = String(surah).padStart(3, '0');
  const aStr = String(ayah).padStart(3, '0');
  const globalAyah = getGlobalAyahNumber(surah, ayah);
  const urls: string[] = [];

  if (reciter.everyAyahDir) {
    urls.push(`https://everyayah.com/data/${reciter.everyAyahDir}/${sStr}${aStr}.mp3`);
  }
  const qaDir = QURANICAUDIO_MIRROR_DIR_MAP[reciter.id];
  if (qaDir) {
    urls.push(`https://mirrors.quranicaudio.com/everyayah/${qaDir}/${sStr}${aStr}.mp3`);
  }
  const qdcPath = QDC_CDN_PATH_MAP[reciter.id];
  if (qdcPath) {
    urls.push(`https://audio.qurancdn.com/${qdcPath}/${sStr}${aStr}.mp3`);
    urls.push(`https://verses.quran.foundation/${qdcPath}/${sStr}${aStr}.mp3`);
  }
  if (reciter.everyAyahDir) {
    urls.push(`https://www.everyayah.com/data/${reciter.everyAyahDir}/${sStr}${aStr}.mp3`);
  }

  // Emergency reciter fallback (Alafasy) for offline Clip Studio rendering only
  if (reciter.id !== 'ar.alafasy') {
    urls.push(`https://everyayah.com/data/Alafasy_128kbps/${sStr}${aStr}.mp3`);
    urls.push(`https://audio.qurancdn.com/Alafasy/mp3/${sStr}${aStr}.mp3`);
    urls.push(`https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalAyah}.mp3`);
  }

  return Array.from(new Set(urls));
}

/**
 * Ordered per-reciter mirror list for the exact same reciter + ayah:
 * Orders fastest independent edge CDN mirrors FIRST (QDC SG1 / QuranicAudio / Islamic Network)
 * and keeps `www.everyayah.com` (and `everyayah.com`) as seamless fallback so a stalled
 * EveryAyah host never blocks playback across top reciters.
 */
export function getTilawahMirrorUrls(reciterId: string, surah: number, ayah: number): string[] {
  const reciter = getReciterById(reciterId);
  const sStr = String(surah).padStart(3, '0');
  const aStr = String(ayah).padStart(3, '0');
  const globalAyah = getGlobalAyahNumber(surah, ayah);
  const urls: string[] = [];

  const qdcPath = QDC_CDN_PATH_MAP[reciter.id];
  const qaDir = QURANICAUDIO_MIRROR_DIR_MAP[reciter.id];
  const islamic = ISLAMIC_NETWORK_HOSTED_MAP[reciter.id];
  const dir = reciter.everyAyahDir;

  // 1. Fastest global edge CDN first
  if (qdcPath) {
    urls.push(`https://audio.qurancdn.com/${qdcPath}/${sStr}${aStr}.mp3`);
  } else if (qaDir) {
    urls.push(`https://mirrors.quranicaudio.com/everyayah/${qaDir}/${sStr}${aStr}.mp3`);
  } else if (islamic) {
    urls.push(`https://cdn.islamic.network/quran/audio/${islamic.bitrate}/${islamic.id}/${globalAyah}.mp3`);
  }

  // 2. Second completely independent origin / edge CDN
  if (islamic) {
    urls.push(`https://cdn.islamic.network/quran/audio/${islamic.bitrate}/${islamic.id}/${globalAyah}.mp3`);
  }
  if (qaDir) {
    urls.push(`https://mirrors.quranicaudio.com/everyayah/${qaDir}/${sStr}${aStr}.mp3`);
  }
  if (qdcPath) {
    urls.push(`https://verses.quran.foundation/${qdcPath}/${sStr}${aStr}.mp3`);
  }

  // 3. Seamless EveryAyah fallback (never put everyayah.com and www.everyayah.com ahead of fast edge CDNs)
  if (dir) {
    urls.push(`https://www.everyayah.com/data/${dir}/${sStr}${aStr}.mp3`);
    urls.push(`https://everyayah.com/data/${dir}/${sStr}${aStr}.mp3`);
  }

  return Array.from(new Set(urls));
}
