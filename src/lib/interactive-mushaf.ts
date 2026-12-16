// Siraj — Interactive Uthmani Mushaf Data Layer
// Fetches word-by-word data, audio urls, and authentic Tajweed tokens from Quran.com v4 API
// 100% offline-safe with localStorage caching and seamless fallback

import { quranService } from './quran-service';
import { SURAH_START_PAGES } from './mushaf-service';
import { safeSetLocalStorageItem } from './cache-manager';

export type MushafLineFormat = 7 | 13 | 15;
export const MUSHAF_LINE_FORMAT_KEY = 'noor_mushaf_line_format_v1';

export function getMushafLineFormat(): MushafLineFormat {
  if (typeof localStorage === 'undefined') return 15;
  try {
    const raw = localStorage.getItem(MUSHAF_LINE_FORMAT_KEY);
    if (raw === '7') return 7;
    if (raw === '13') return 13;
    if (raw === '15') return 15;
  } catch {
    // Safe storage read fallback
  }
  return 15;
}

export function setMushafLineFormat(format: MushafLineFormat): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MUSHAF_LINE_FORMAT_KEY, format.toString());
  } catch {
    // Safe storage write fallback
  }
  try {
    window.dispatchEvent(
      new CustomEvent('noor-mushaf-format-changed', { detail: { format } })
    );
  } catch {
    // Safe event dispatch fallback
  }
}

export interface MushafLineToken {
  type: 'word' | 'medallion' | 'header';
  word?: InteractiveWord;
  surahNumber: number;
  verseNumber: number;
  key: string;
  lineNum?: number;
}

export function getStrippedArabicCharLength(text: string): number {
  if (!text) return 0;
  return text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').length;
}

export function getTokenVisualUnits(token: MushafLineToken, format: MushafLineFormat = 15): number {
  if (token.type === 'medallion') {
    return 4; // Ayah End Medallion: 4 visual units
  }
  const text = (format === 13 ? (token.word?.text_indopak || token.word?.text_uthmani) : token.word?.text_uthmani) || '';
  const stripped = text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
  return Math.max(2, stripped.length + 1); // +1 accounts for space
}

export function getMaxLineUnits(format: MushafLineFormat): number {
  if (format === 7) return 29;
  if (format === 13) return 40;
  return 41; // 15-line mode
}

export function getIdealLineUnits(format: MushafLineFormat): number {
  if (format === 7) return 26;
  if (format === 13) return 36;
  return 37; // 15-line mode
}

export interface TokenItem {
  tokens: MushafLineToken[];
  units: number;
}

export function groupTokensIntoItems(tokens: MushafLineToken[], format: MushafLineFormat): TokenItem[] {
  const items: TokenItem[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (token.type === 'word') {
      const itemTokens: MushafLineToken[] = [token];
      let itemUnits = getTokenVisualUnits(token, format);
      // If the next token is an Ayah medallion, attach it to this word so it never gets orphaned
      if (i + 1 < tokens.length && tokens[i + 1].type === 'medallion') {
        itemTokens.push(tokens[i + 1]);
        itemUnits += getTokenVisualUnits(tokens[i + 1], format);
        i++;
      }
      items.push({ tokens: itemTokens, units: itemUnits });
    } else if (token.type === 'medallion') {
      if (items.length > 0) {
        items[items.length - 1].tokens.push(token);
        items[items.length - 1].units += getTokenVisualUnits(token, format);
      } else {
        items.push({ tokens: [token], units: getTokenVisualUnits(token, format) });
      }
    }
    i++;
  }
  return items;
}

export function packSurahTokensWithBudget(
  tokens: MushafLineToken[],
  format: MushafLineFormat
): MushafLineToken[][] {
  if (tokens.length === 0) return [];
  const maxUnits = getMaxLineUnits(format);
  const items = groupTokensIntoItems(tokens, format);

  if (items.length === 0) return [];

  const N = items.length;
  if (N === 1) {
    return [items[0].tokens];
  }

  // Dynamic Programming (Knuth-Plass Minimum-Raggedness Line Balancing)
  // Minimizes (maxUnits - W)^3 across all non-final lines with penalties for starved <=2 word lines
  const dp: number[] = new Array(N + 1).fill(Infinity);
  const parent: number[] = new Array(N + 1).fill(-1);
  dp[0] = 0;

  for (let i = 0; i < N; i++) {
    if (dp[i] === Infinity) continue;

    let W = 0;
    let wordCount = 0;

    for (let j = i; j < N; j++) {
      W += items[j].units;
      wordCount += items[j].tokens.filter((t) => t.type === 'word').length;

      // Allow a single item to occupy the line even if it exceeds maxUnits,
      // but break immediately if multi-item line exceeds maxUnits
      if (W > maxUnits && j > i) {
        break;
      }

      const LINE_COST = 900;
      let cost = LINE_COST;
      if (j === N - 1) {
        // Very last line of this Surah segment:
        // Anti-orphan penalty (+8000) if the final line is starved (<= 2 words or < 16 units while N > 4)
        if (N > 4 && (wordCount <= 2 || W < 16)) {
          cost += 8000;
        }
      } else {
        const slack = maxUnits - W;
        if (slack < 0) {
          cost = 1000000;
        } else {
          cost += Math.pow(slack, 3);
          // Strong penalty for starved lines (<= 2 words when significantly under budget)
          if (wordCount <= 2 && W < maxUnits - 6) {
            cost += 10000;
          }
        }
      }

      const totalCost = dp[i] + cost;
      if (totalCost < dp[j + 1]) {
        dp[j + 1] = totalCost;
        parent[j + 1] = i;
      }
    }
  }

  // Reconstruct lines from DP table
  const lines: MushafLineToken[][] = [];
  let curr = N;

  // Fallback to greedy if DP failed to reach N (defensive programming)
  if (parent[N] === -1) {
    let curLine: MushafLineToken[] = [];
    let curUnits = 0;
    for (const item of items) {
      if (curLine.length > 0 && curUnits + item.units > maxUnits) {
        lines.push(curLine);
        curLine = [...item.tokens];
        curUnits = item.units;
      } else {
        curLine.push(...item.tokens);
        curUnits += item.units;
      }
    }
    if (curLine.length > 0) {
      lines.push(curLine);
    }
    return lines;
  }

  while (curr > 0) {
    const prev = parent[curr];
    const lineTokens: MushafLineToken[] = [];
    for (let idx = prev; idx < curr; idx++) {
      lineTokens.push(...items[idx].tokens);
    }
    lines.unshift(lineTokens);
    curr = prev;
  }

  return lines;
}

export interface InteractiveWord {
  id: number;
  position: number;
  audio_url: string | null;
  char_type_name: 'word' | 'end';
  text_uthmani: string;
  text_indopak?: string;
  text_uthmani_tajweed?: string;
  line_number?: number;
  translation?: {
    text: string;
    language_name: string;
  };
  transliteration?: {
    text: string;
    language_name: string;
  };
}

export interface InteractiveVerse {
  id: number;
  verse_number: number;
  verse_key: string; // e.g. "2:21"
  surah_number: number;
  page_number: number;
  juz_number: number;
  hizb_number?: number;
  words: InteractiveWord[];
  text_uthmani: string;
  text_indopak?: string;
  text_tajweed?: string;
}

export interface SurahHeaderInfo {
  surah_number: number;
  name_arabic: string;
  name_english: string;
  ayah_count: number;
  revelation_type: string;
  at_verse_number: number;
  show_bismillah: boolean;
}

export interface InteractivePageData {
  page_number: number;
  juz_number: number;
  surah_headers: SurahHeaderInfo[];
  verses: InteractiveVerse[];
  has_tajweed: boolean;
  is_fallback: boolean;
}

export interface TajweedRuleDefinition {
  name: string;
  arabicName: string;
  color: string;
  classes: string[];
  description: string;
  example: string;
}

export const TAJWEED_RULES: TajweedRuleDefinition[] = [
  {
    name: 'Ghunnah',
    arabicName: 'غُنَّة',
    color: '#10B981', // Emerald
    classes: ['ghunnah'],
    description: 'Nasal resonance held for 2 counts on Noon or Meem with Shaddah (نّ / مّ)',
    example: 'إِنَّ / عَمَّ',
  },
  {
    name: 'Ikhfa',
    arabicName: 'إِخْفَاء',
    color: '#F59E0B', // Amber
    classes: ['ikhfa', 'ikhfa_shafawi'],
    description: 'Concealing Nun Sakinah or Tanween before one of the 15 Ikhfa letters',
    example: 'مِن قَبْلُ / أَنتُم',
  },
  {
    name: 'Idgham',
    arabicName: 'إِدْغَام',
    color: '#A855F7', // Violet
    classes: [
      'idgham_with_ghunnah',
      'idgham_wo_ghunnah',
      'idgham_shafawi',
      'idgham_mutajanisayn',
      'idgham_mutaqaribayn',
    ],
    description: 'Merging of Sakin letter into the following letter (ي، ر، م، ل، و، ن)',
    example: 'مَن يَقُولُ / مِن رَّبِّهِم',
  },
  {
    name: 'Iqlab',
    arabicName: 'إِقْلَاب',
    color: '#06B6D4', // Cyan
    classes: ['iqlab'],
    description: 'Transforming Nun Sakinah or Tanween into a hidden Meem before Baa (ب)',
    example: 'مِن بَعْدِ / أَنبِئْهُم',
  },
  {
    name: 'Qalqalah',
    arabicName: 'قَلْقَلَة',
    color: '#38BDF8', // Sky Blue
    classes: ['qalqalah'],
    description: 'Echoing bounce produced when reciting the 5 letters of Qutb Jadd (ق، ط، ب، ج، د) when Sakin',
    example: 'الْفَلَقِ / يَدْخُلُونَ',
  },
  {
    name: 'Madd',
    arabicName: 'مَدّ',
    color: '#F43F5E', // Rose / Crimson
    classes: [
      'madda_necessary',
      'madda_obligatory',
      'madda_permissible',
      'madda_normal',
    ],
    description: 'Prolongation of the vowel sound for 2, 4, 5, or 6 harakat counts',
    example: 'الضَّآلِّينَ / جَآءَ / قَالُواْ',
  },
  {
    name: 'Waqf',
    arabicName: 'وَقْف',
    color: '#FACC15', // Gold
    classes: ['waqf'],
    description: 'Quranic stop, pause, and continuation marks (مـ / ط / ج / لا / صلے / قلے / ۘ / ۚ / ۖ / ۗ)',
    example: 'ج / صلے / قلے',
  },
];

const TAJWEED_CLASS_COLOR_MAP: Record<string, string> = {};
TAJWEED_RULES.forEach((rule) => {
  rule.classes.forEach((cls) => {
    TAJWEED_CLASS_COLOR_MAP[cls] = rule.color;
  });
});
TAJWEED_CLASS_COLOR_MAP['ham_wasl'] = '#9CA3AF'; // Muted
TAJWEED_CLASS_COLOR_MAP['slnt'] = '#6B7280'; // Silent

export function toArabicDigits(num: number): string {
  return num.toString().replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[parseInt(d, 10)]);
}

/**
 * Safely and iteratively strips all HTML tags in a do/while loop until completely stable,
 * eliminating CodeQL js/incomplete-multi-character-sanitization alerts.
 */
export function stripHtmlTagsSafely(input: string): string {
  if (!input) return '';
  let out = input;
  let prev = '';
  do {
    prev = out;
    out = out.replace(/<[^>]*>?/g, '');
  } while (out !== prev);
  return out.replace(/[<>]/g, '');
}

/**
 * Safely transforms raw `<tajweed class=...>` tags from Quran.com into sanitized inline styled spans.
 * Never allows arbitrary HTML or script injection.
 * CodeQL-compliant: Uses iterative do/while loop sanitization to prevent multi-character bypasses.
 */
export function sanitizeTajweedHtml(rawHtml: string): string {
  if (!rawHtml) return '';

  // Clean out any end marks or outer scripts safely in a loop until stable
  let cleaned = rawHtml;
  let prev = '';
  do {
    prev = cleaned;
    cleaned = cleaned.replace(/<span class=["']?end["']?>.*?<\/span>/gi, '');
  } while (cleaned !== prev);

  // Replace <tajweed class=XYZ> or <rule class=XYZ> with <span style="color: ...">
  cleaned = cleaned.replace(/<(?:tajweed|rule) class=["']?([a-z0-9_-]+)["']?>([\s\S]*?)<\/(?:tajweed|rule)>/gi, (_, cls, inner) => {
    const color = TAJWEED_CLASS_COLOR_MAP[cls];
    if (color) {
      return `<span style="color: ${color}; font-weight: 600;" data-tajweed="${cls}">${inner}</span>`;
    }
    return inner;
  });

  // Iteratively strip any remaining unwanted HTML tags, keeping only safe span tags
  do {
    prev = cleaned;
    cleaned = cleaned.replace(/<(?!span|\/span)[^>]*>?/gi, '');
  } while (cleaned !== prev);

  return cleaned;
}

/**
 * Remove unsupported waqf signs, PUA symbols, and end-of-ayah glyphs
 * that cause tofu missing character boxes (▯) in Indo-Pak and mobile Arabic fonts.
 */
export function cleanQuranicGlyphs(text: string): string {
  if (!text) return '';
  // eslint-disable-next-line no-misleading-character-class
  const stripped = text.replace(/[\u06DE\u06E9\u08F0-\u08FF\uFDD0-\uFDEF\uFEFF\uFFFD\uE000-\uF8FF]/g, '');
  return stripped.replace(/\u06DD[\u0660-\u0669\u06F0-\u06F9]*/g, '').trim();
}

/**
 * Deterministically applies Tajweed color spans to individual words
 * based on authentic Quranic orthography and phonetic rules.
 * Highlights Madd (#F43F5E), Ghunnah (#10B981), Iqlab (#06B6D4), Qalqalah (#38BDF8), and Waqf (#FACC15).
 */
export function applyTajweedToWord(wordText: string): string {
  if (!wordText || !wordText.trim()) return wordText;

  let styled = wordText;

  // 1. Madd (Madda sign \u0653 or prolonged letters with madd) -> #F43F5E
  styled = styled.replace(/([\u0621-\u064A\u0671-\u06D3][\u0653])/g, '<span style="color: #F43F5E; font-weight: 600;">$1</span>');

  // 2. Ghunnah (Nun/Meem with Shaddah: نّ or مّ) -> #10B981
  styled = styled.replace(/([نم][\u0651][\u064B-\u0650\u0652]?)/g, '<span style="color: #10B981; font-weight: 600;">$1</span>');

  // 3. Iqlab (Small high Meem \u06E2 or isolated mark) -> #06B6D4
  styled = styled.replace(/([\u06E2]|ن\u06E2)/g, '<span style="color: #06B6D4; font-weight: 600;">$1</span>');

  // 4. Qalqalah (Sakin letters of Qutb Jadd: ق، ط، ب، ج، د with sukun \u0652) -> #38BDF8
  styled = styled.replace(/([قطبجد][\u0652])/g, '<span style="color: #38BDF8; font-weight: 600;">$1</span>');

  // 5. Waqf marks (Quranic stop symbols) -> #FACC15
  styled = styled.replace(/([\u06D6-\u06DC])/g, '<span style="color: #FACC15; font-weight: 600;">$1</span>');

  return styled;
}

const PAGE_CACHE_PREFIX = 'noor_mushaf_page_v4_';
const TAJWEED_CACHE_PREFIX = 'noor_mushaf_tajweed_v1_';
export const AYAH_PAGE_CACHE_KEY = 'noor_ayah_page_map_v1';

// In-memory Verse-to-Page Index (e.g. "17:8" -> 283, "2:30" -> 6)
const verseToPageMap = new Map<string, number>();

// Seed initial known milestone and boundary verses
const INITIAL_SEED_MAP: Record<string, number> = {
  // 30 Canonical Juz Start Boundaries (Surah:Ayah -> Standard Page) for 0ms offline deep-links
  '1:1': 1, '1:2': 1, '1:3': 1, '1:4': 1, '1:5': 1, '1:6': 1, '1:7': 1,
  '2:1': 2, '2:2': 2, '2:3': 2, '2:4': 2, '2:5': 2,
  '2:25': 5, '2:26': 5, '2:27': 5, '2:28': 5, '2:29': 5,
  '2:30': 6,
  '2:142': 22, '2:253': 42, '3:92': 62, '4:24': 82, '4:148': 102,
  '5:82': 122, '6:111': 142, '7:88': 162, '8:41': 182, '9:93': 202,
  '11:6': 222, '12:53': 242, '15:1': 262, '17:1': 282, '18:75': 302,
  '21:1': 322, '23:1': 342, '25:21': 362, '27:56': 382, '29:46': 402,
  '33:31': 422, '36:28': 442, '39:32': 462, '41:47': 482, '46:1': 502,
  '51:31': 522, '58:1': 542, '67:1': 562, '78:1': 582,
  // Al-Isra & Al-Kahf boundaries
  '17:2': 282, '17:3': 282, '17:4': 282, '17:5': 282, '17:6': 282, '17:7': 282,
  '17:8': 283,
  '17:105': 293, '17:106': 293, '17:107': 293, '17:108': 293, '17:109': 293, '17:110': 293, '17:111': 293,
  '18:1': 293, '18:2': 293, '18:3': 293, '18:4': 293,
  '18:5': 294,
};

// Seed start page for Ayah 1 of all 114 Surahs
Object.entries(SURAH_START_PAGES).forEach(([sStr, page]) => {
  const sNum = parseInt(sStr, 10);
  if (!isNaN(sNum) && page >= 1 && page <= 604) {
    INITIAL_SEED_MAP[`${sNum}:1`] = page;
  }
});

// Populate initial seeds
Object.entries(INITIAL_SEED_MAP).forEach(([k, p]) => {
  verseToPageMap.set(k, p);
});

// Restore persisted map from localStorage
try {
  if (typeof localStorage !== 'undefined') {
    const raw = localStorage.getItem(AYAH_PAGE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([k, p]) => {
          if (typeof p === 'number' && p >= 1 && p <= 604) {
            verseToPageMap.set(k, p);
          }
        });
      }
    }
  }
} catch {
  // Safe storage parse fallback
}

let saveMapTimer: ReturnType<typeof setTimeout> | null = null;
function persistVersePageMap(): void {
  if (typeof localStorage === 'undefined') return;
  if (saveMapTimer) clearTimeout(saveMapTimer);
  saveMapTimer = setTimeout(() => {
    try {
      const obj: Record<string, number> = {};
      verseToPageMap.forEach((p, k) => {
        obj[k] = p;
      });
      safeSetLocalStorageItem(AYAH_PAGE_CACHE_KEY, JSON.stringify(obj));
    } catch {
      // Safe catch for storage limits
    }
  }, 400);
}

export function registerVersesForPage(
  pageNumber: number,
  verses: Array<{ verse_key?: string; surah_number?: number; verse_number?: number }>
): void {
  if (!Array.isArray(verses) || pageNumber < 1 || pageNumber > 604) return;
  let hasNew = false;
  for (const v of verses) {
    const key =
      v.verse_key ||
      (v.surah_number && v.verse_number ? `${v.surah_number}:${v.verse_number}` : null);
    if (key && verseToPageMap.get(key) !== pageNumber) {
      verseToPageMap.set(key, pageNumber);
      hasNew = true;
    }
  }
  if (hasNew) {
    persistVersePageMap();
  }
}

async function fetchFromCdnFallback(pageNumber: number): Promise<InteractiveVerse[] | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const surahEntries = Object.entries(SURAH_START_PAGES);
    let sNum = 1;
    for (const [s, p] of surahEntries) {
      if (pageNumber >= p) sNum = parseInt(s, 10);
    }
    const cdnUrl = `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/ara-quranuthmani/chapters/${sNum}.json`;
    const res = await fetch(cdnUrl, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && Array.isArray(data.chapter)) {
      const verses: InteractiveVerse[] = [];
      data.chapter.forEach((verseItem: { verse?: number; text?: string }) => {
        const aNum = verseItem.verse || 1;
        const knownPage = getKnownPageForAyah(sNum, aNum) || pageNumber;
        if (knownPage === pageNumber) {
          const rawText: string = cleanQuranicGlyphs(verseItem.text || '');
          const wordTokens = rawText.split(/\s+/).filter(Boolean);
          const words: InteractiveWord[] = wordTokens.map((w, idx) => ({
            id: sNum * 100000 + aNum * 100 + idx,
            position: idx + 1,
            audio_url: null,
            char_type_name: 'word',
            text_uthmani: cleanQuranicGlyphs(w),
            text_indopak: cleanQuranicGlyphs(w),
            line_number: Math.min(15, Math.max(1, Math.floor(idx / 5) + 1)),
          }));
          verses.push({
            id: sNum * 1000 + aNum,
            verse_number: aNum,
            verse_key: `${sNum}:${aNum}`,
            surah_number: sNum,
            page_number: pageNumber,
            juz_number: Math.ceil(pageNumber / 20),
            words,
            text_uthmani: rawText,
            text_indopak: rawText,
          });
        }
      });
      return verses.length > 0 ? verses : null;
    }
  } catch {
    // Safe CDN catch
  }
  return null;
}

export const memoryPageCache = new Map<number, InteractivePageData>();

/**
 * Synchronous in-memory & fast local cache lookup (0.01ms).
 * Returns preloaded Mushaf page data immediately on the initial render frame,
 * completely eliminating spinner flashing and page-turn buffering.
 */
export function getCachedMushafPageSync(pageNumber: number): InteractivePageData | null {
  if (pageNumber < 1 || pageNumber > 604) return null;
  const inMemory = memoryPageCache.get(pageNumber);
  if (inMemory) return inMemory;

  // Check localStorage synchronous cache if present
  try {
    if (typeof localStorage !== 'undefined') {
      const pageKey = `${PAGE_CACHE_PREFIX}${pageNumber}`;
      const rawPage = localStorage.getItem(pageKey);
      if (rawPage) {
        const verses = JSON.parse(rawPage);
        if (Array.isArray(verses) && verses.length > 0) {
          let tajweedMap: Record<string, string> = {};
          try {
            const rawTajweed = localStorage.getItem(`${TAJWEED_CACHE_PREFIX}${pageNumber}`);
            if (rawTajweed) {
              tajweedMap = JSON.parse(rawTajweed);
            }
          } catch {
            // Non-critical tajweed fallback
          }
          registerVersesForPage(pageNumber, verses);
          const data = buildPageData(pageNumber, verses, tajweedMap, false);
          memoryPageCache.set(pageNumber, data);
          return data;
        }
      }
    }
  } catch {
    // Non-critical local cache read catch
  }

  return null;
}

const MUSHAF_CACHE_NAME = 'noor-mushaf-pages-v1';

async function getCachedPageFromCacheStorage(
  pageNumber: number
): Promise<{ verses: InteractiveVerse[]; tajweed: Record<string, string> } | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(MUSHAF_CACHE_NAME);
    const res = await cache.match(`/api/mushaf/page-${pageNumber}.json`);
    if (res && res.ok) {
      return await res.json();
    }
  } catch {
    // Cache match fallback
  }
  return null;
}

async function setCachedPageInCacheStorage(
  pageNumber: number,
  data: { verses: InteractiveVerse[]; tajweed: Record<string, string> }
): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await caches.open(MUSHAF_CACHE_NAME);
    const response = new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' },
    });
    await cache.put(`/api/mushaf/page-${pageNumber}.json`, response);
  } catch {
    // Cache write fallback
  }
}

export async function fetchMushafPage(
  pageNumber: number,
  includeTajweed: boolean = true
): Promise<InteractivePageData> {
  if (pageNumber < 1 || pageNumber > 604) {
    pageNumber = 1;
  }

  // 1. In-memory cache hit (0ms synchronous return!)
  const memCached = memoryPageCache.get(pageNumber);
  if (memCached && (!includeTajweed || memCached.has_tajweed)) {
    prefetchAdjacentMushafPages(pageNumber, includeTajweed);
    return memCached;
  }

  // 2. CacheStorage hit (unlimited origin quota, non-blocking)
  const diskCached = await getCachedPageFromCacheStorage(pageNumber);
  if (diskCached?.verses && diskCached.verses.length > 0 && (!includeTajweed || diskCached.tajweed)) {
    registerVersesForPage(pageNumber, diskCached.verses);
    const data = buildPageData(pageNumber, diskCached.verses, diskCached.tajweed || {}, false);
    memoryPageCache.set(pageNumber, data);
    prefetchAdjacentMushafPages(pageNumber, includeTajweed);
    return data;
  }

  const pageKey = `${PAGE_CACHE_PREFIX}${pageNumber}`;
  const tajweedKey = `${TAJWEED_CACHE_PREFIX}${pageNumber}`;

  // 3. Check legacy localStorage cache and immediately migrate to CacheStorage
  let cachedVerses: InteractiveVerse[] | null = null;
  let cachedTajweed: Record<string, string> | null = null;

  try {
    const rawPage = localStorage.getItem(pageKey);
    if (rawPage) {
      cachedVerses = JSON.parse(rawPage);
      localStorage.removeItem(pageKey); // Migrate out of localStorage to free up quota
    }
  } catch {
    // Safe cache read catch
  }

  try {
    const rawTajweed = localStorage.getItem(tajweedKey);
    if (rawTajweed) {
      cachedTajweed = JSON.parse(rawTajweed);
      localStorage.removeItem(tajweedKey); // Migrate out of localStorage to free up quota
    }
  } catch {
    // Safe cache read catch
  }

  // If already cached in legacy storage and tajweed matches requirement, return immediately
  if (cachedVerses && (!includeTajweed || cachedTajweed)) {
    registerVersesForPage(pageNumber, cachedVerses);
    const data = buildPageData(pageNumber, cachedVerses, cachedTajweed, false);
    memoryPageCache.set(pageNumber, data);
    void setCachedPageInCacheStorage(pageNumber, { verses: cachedVerses, tajweed: cachedTajweed || {} });
    prefetchAdjacentMushafPages(pageNumber, includeTajweed);
    return data;
  }

  // Online fetch with timeout
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const versesUrl = `https://api.quran.com/api/v4/verses/by_page/${pageNumber}?language=en&words=true&per_page=50&fields=text_uthmani,text_indopak,chapter_id,verse_number,verse_key,page_number,juz_number&word_fields=text_uthmani,text_indopak,line_number,page_number,audio_url,char_type_name`;
    const tajweedUrl = `https://api.quran.com/api/v4/quran/verses/uthmani_tajweed?page_number=${pageNumber}`;

    const [versesRes, tajweedRes] = await Promise.allSettled([
      fetch(versesUrl, { signal: controller.signal }),
      includeTajweed ? fetch(tajweedUrl, { signal: controller.signal }) : Promise.resolve(null),
    ]);

    clearTimeout(timeoutId);

    let fetchedVerses: InteractiveVerse[] = [];
    if (versesRes.status === 'fulfilled' && versesRes.value && versesRes.value.ok) {
      const data = await versesRes.value.json();
      if (Array.isArray(data.verses)) {
        fetchedVerses = data.verses.map((v: { verse_key?: string; verse_number?: number; words?: Array<Record<string, unknown>> }) => {
          const parts = (v.verse_key || '').split(':');
          const surahNum = parseInt(parts[0], 10) || 1;
          const ayahNum = parseInt(parts[1], 10) || v.verse_number || 1;

          const words: InteractiveWord[] = Array.isArray(v.words)
            ? (v.words as Array<Record<string, unknown>>).map((w) => ({
                id: (w.id as number) || 0,
                position: (w.position as number) || 0,
                audio_url: (w.audio_url as string) || null,
                char_type_name: w.char_type_name === 'end' ? 'end' : 'word',
                text_uthmani: cleanQuranicGlyphs((w.text_uthmani as string) || (w.text as string) || ''),
                text_indopak: cleanQuranicGlyphs((w.text_indopak as string) || (w.text_uthmani as string) || (w.text as string) || ''),
                text_uthmani_tajweed: w.text_uthmani_tajweed ? cleanQuranicGlyphs(w.text_uthmani_tajweed as string) : undefined,
                line_number: typeof w.line_number === 'number' ? w.line_number : undefined,
                translation: w.translation ? { text: (w.translation as { text: string }).text, language_name: 'english' } : undefined,
                transliteration: w.transliteration ? { text: (w.transliteration as { text: string }).text, language_name: 'english' } : undefined,
              }))
            : [];

          return {
            id: v.id,
            verse_number: ayahNum,
            verse_key: v.verse_key || `${surahNum}:${ayahNum}`,
            surah_number: surahNum,
            page_number: v.page_number || pageNumber,
            juz_number: v.juz_number || 1,
            hizb_number: v.hizb_number,
            words,
            text_uthmani: cleanQuranicGlyphs(
              v.text_uthmani ||
                words
                  .filter((w) => w.char_type_name === 'word')
                  .map((w) => w.text_uthmani)
                  .join(' ')
            ),
            text_indopak: cleanQuranicGlyphs(
              v.text_indopak ||
                words
                  .filter((w) => w.char_type_name === 'word')
                  .map((w) => w.text_indopak || w.text_uthmani)
                  .join(' ')
            ),
          };
        });

        // Verses parsed successfully
      }
    }

    const tajweedMap: Record<string, string> = {};
    if (tajweedRes.status === 'fulfilled' && tajweedRes.value && tajweedRes.value.ok) {
      try {
        const tData = await tajweedRes.value.json();
        if (Array.isArray(tData.verses)) {
          tData.verses.forEach((item: { verse_key?: string; text_uthmani_tajweed?: string }) => {
            if (item.verse_key && item.text_uthmani_tajweed) {
              tajweedMap[item.verse_key] = sanitizeTajweedHtml(item.text_uthmani_tajweed);
            }
          });
        }
      } catch {
        // Safe catch for parsing tajweed
      }
    }

    if (fetchedVerses.length > 0) {
      void setCachedPageInCacheStorage(pageNumber, { verses: fetchedVerses, tajweed: tajweedMap });
      registerVersesForPage(pageNumber, fetchedVerses);
      const data = buildPageData(pageNumber, fetchedVerses, tajweedMap, false);
      memoryPageCache.set(pageNumber, data);
      prefetchAdjacentMushafPages(pageNumber, includeTajweed);
      return data;
    }

    // Try CDN fallback if API returned no verses
    const cdnVerses = await fetchFromCdnFallback(pageNumber);
    if (cdnVerses && cdnVerses.length > 0) {
      registerVersesForPage(pageNumber, cdnVerses);
      const data = buildPageData(pageNumber, cdnVerses, tajweedMap, false);
      memoryPageCache.set(pageNumber, data);
      prefetchAdjacentMushafPages(pageNumber, includeTajweed);
      return data;
    }
  } catch (err) {
    // If request was aborted (e.g. user navigated away or component unmounted), don't warn or fallback
    const isAbort =
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && (err.name === 'AbortError' || err.message.toLowerCase().includes('abort')));

    if (isAbort) {
      if (cachedVerses && cachedVerses.length > 0) {
        registerVersesForPage(pageNumber, cachedVerses);
        return buildPageData(pageNumber, cachedVerses, cachedTajweed, false);
      }
      return buildOfflineFallbackPage(pageNumber);
    }

    // Network offline or timeout - proceed to cached/fallback
    console.warn(`[Mushaf] Online fetch failed for page ${pageNumber}, trying CDN fallback:`, err);
    try {
      const cdnVerses = await fetchFromCdnFallback(pageNumber);
      if (cdnVerses && cdnVerses.length > 0) {
        registerVersesForPage(pageNumber, cdnVerses);
        const data = buildPageData(pageNumber, cdnVerses, null, false);
        memoryPageCache.set(pageNumber, data);
        prefetchAdjacentMushafPages(pageNumber, includeTajweed);
        return data;
      }
    } catch {
      // Safe fallback
    }
  }

  // If online failed but we have any cached data, use that
  if (cachedVerses && cachedVerses.length > 0) {
    registerVersesForPage(pageNumber, cachedVerses);
    const data = buildPageData(pageNumber, cachedVerses, cachedTajweed, false);
    memoryPageCache.set(pageNumber, data);
    prefetchAdjacentMushafPages(pageNumber, includeTajweed);
    return data;
  }

  // Full offline fallback: construct structured page data from metadata
  const fallbackData = buildOfflineFallbackPage(pageNumber);
  memoryPageCache.set(pageNumber, fallbackData);
  return fallbackData;
}

const prefetchingPages = new Set<number>();

/**
 * Background Preload of next page (P + 1) with low priority.
 * Ensures zero-delay and zero-spinner page turns during recitation.
 */
export function prefetchNextMushafPage(currentPage: number, includeTajweed: boolean = true): void {
  prefetchAdjacentMushafPages(currentPage, includeTajweed);
}

/**
 * Background Preload of adjacent pages (5 pages ahead and 2 pages behind) with low priority.
 * Ensures zero-delay and zero-spinner page turns during rapid recitation and study.
 */
export function prefetchAdjacentMushafPages(currentPage: number, includeTajweed: boolean = true): void {
  const candidatePages = [
    currentPage + 1,
    currentPage - 1,
    currentPage + 2,
    currentPage + 3,
    currentPage - 2,
    currentPage + 4,
    currentPage + 5,
  ];
  const targets = candidatePages.filter(
    (p) => p >= 1 && p <= 604 && !memoryPageCache.has(p) && !prefetchingPages.has(p)
  );
  if (targets.length === 0) return;

  const executePrefetch = async () => {
    for (const p of targets) {
      if (memoryPageCache.has(p) || prefetchingPages.has(p)) continue;
      prefetchingPages.add(p);
      try {
        await fetchMushafPage(p, includeTajweed);
      } catch {
        // Handled silent background prefetch failure
      } finally {
        prefetchingPages.delete(p);
      }
    }
  };

  const win = typeof window !== 'undefined' ? (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }) : null;
  if (win?.requestIdleCallback) {
    win.requestIdleCallback(executePrefetch, { timeout: 2500 });
  } else {
    setTimeout(executePrefetch, 250);
  }
}

/**
 * Pre-warm the 5 Sunnah Surah pages (293, 440, 531, 534, 562) and pages 1–2
 * so tapping Ar-Rahman, Al-Kahf, Ya-Sin, Al-Waqi'ah, or Al-Mulk opens in 0ms!
 */
export function prewarmSunnahMushafPages(): void {
  const sunnahPages = [1, 2, 293, 440, 531, 534, 562];
  const executePrewarm = () => {
    sunnahPages.forEach((p) => {
      if (!memoryPageCache.has(p)) {
        fetchMushafPage(p, true).catch(() => {});
      }
    });
  };

  const win = typeof window !== 'undefined' ? (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }) : null;
  if (win?.requestIdleCallback) {
    win.requestIdleCallback(executePrewarm, { timeout: 3000 });
  } else {
    setTimeout(executePrewarm, 300);
  }
}

function buildPageData(
  pageNumber: number,
  verses: InteractiveVerse[],
  tajweedMap: Record<string, string> | null,
  isFallback: boolean
): InteractivePageData {
  const surahHeaderMap = new Map<number, SurahHeaderInfo>();

  verses.forEach((v) => {
    v.text_uthmani = cleanQuranicGlyphs(v.text_uthmani);
    if (v.text_indopak) v.text_indopak = cleanQuranicGlyphs(v.text_indopak);
    v.words.forEach((w) => {
      w.text_uthmani = cleanQuranicGlyphs(w.text_uthmani);
      if (w.text_indopak) w.text_indopak = cleanQuranicGlyphs(w.text_indopak);
    });

    if (tajweedMap && tajweedMap[v.verse_key]) {
      v.text_tajweed = tajweedMap[v.verse_key];
      try {
        const tajweedChunks = v.text_tajweed.trim().split(/\s+/);
        const actualWords = v.words.filter((w) => w.char_type_name === 'word');
        if (tajweedChunks.length === actualWords.length) {
          actualWords.forEach((w, idx) => {
            if (tajweedChunks[idx]) {
              w.text_uthmani_tajweed = tajweedChunks[idx];
            }
          });
        }
      } catch {
        // Safe mapping fallback
      }
    }

    // Authentic Madinah Mushaf Rule: A Surah Opening Header is ONLY registered at Ayah 1 (v.verse_number === 1)
    if (v.verse_number === 1 && !surahHeaderMap.has(v.surah_number)) {
      const sInfo = quranService.getSurahInfo(v.surah_number);
      if (sInfo) {
        surahHeaderMap.set(v.surah_number, {
          surah_number: v.surah_number,
          name_arabic: sInfo.name,
          name_english: sInfo.englishName,
          ayah_count: sInfo.numberOfAyahs,
          revelation_type: sInfo.revelationType,
          at_verse_number: 1,
          show_bismillah: v.surah_number !== 1 && v.surah_number !== 9,
        });
      }
    }
  });

  const juz = verses.length > 0 ? verses[0].juz_number : Math.ceil(pageNumber / 20);

  return {
    page_number: pageNumber,
    juz_number: juz,
    surah_headers: Array.from(surahHeaderMap.values()),
    verses,
    has_tajweed: Boolean(tajweedMap && Object.keys(tajweedMap).length > 0),
    is_fallback: isFallback,
  };
}

function buildOfflineFallbackPage(pageNumber: number): InteractivePageData {
  const surahs = Object.entries(SURAH_START_PAGES);
  let surahNum = 1;
  for (const [s, p] of surahs) {
    if (pageNumber >= p) {
      surahNum = parseInt(s, 10);
    }
  }

  const sInfo = quranService.getSurahInfo(surahNum);
  const juz = Math.max(1, Math.min(30, Math.ceil(pageNumber / 20)));
  const isStartPage = SURAH_START_PAGES[surahNum] === pageNumber;

  return {
    page_number: pageNumber,
    juz_number: juz,
    surah_headers: sInfo && isStartPage
      ? [
          {
            surah_number: surahNum,
            name_arabic: sInfo.name,
            name_english: sInfo.englishName,
            ayah_count: sInfo.numberOfAyahs,
            revelation_type: sInfo.revelationType,
            at_verse_number: 1,
            show_bismillah: surahNum !== 9 && surahNum !== 1,
          },
        ]
      : [],
    verses: [],
    has_tajweed: false,
    is_fallback: true,
  };
}

/**
 * Returns the exact known page number for an Ayah if present in memory/localStorage cache.
 */
export function getKnownPageForAyah(surah: number, ayah: number): number | null {
  const key = `${surah}:${ayah}`;
  const known = verseToPageMap.get(key);
  if (typeof known === 'number' && known >= 1 && known <= 604) {
    return known;
  }
  return null;
}

/**
 * Resolves exact Madinah Mushaf Page (1..604) for any (surah, ayah) with 3-tier lookup:
 * 1. Synchronous Cache Hit (0ms)
 * 2. Quran.com API lookup (~80ms, 3500ms timeout)
 * 3. Offline calculated progression fallback
 */
export async function resolveMushafPageForAyah(surah: number, ayah: number): Promise<number> {
  if (surah < 1 || surah > 114) return 1;
  if (ayah < 1) ayah = 1;

  const key = `${surah}:${ayah}`;

  // 1. Synchronous Cache Hit (0ms)
  const cachedPage = verseToPageMap.get(key);
  if (typeof cachedPage === 'number' && cachedPage >= 1 && cachedPage <= 604) {
    return cachedPage;
  }

  // 2. Live API Lookup (~80ms, 3500ms timeout)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://api.quran.com/api/v4/verses/by_key/${surah}:${ayah}?fields=page_number`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      const pageNum = data?.verse?.page_number;
      if (typeof pageNum === 'number' && pageNum >= 1 && pageNum <= 604) {
        verseToPageMap.set(key, pageNum);
        persistVersePageMap();
        return pageNum;
      }
    }
  } catch {
    // Network offline or timeout - proceed to fallback without throwing
  }

  // 3. Airplane-Mode Safe Fallback
  return getPageForSurahAndAyah(surah, ayah);
}

/**
 * Lookup the exact Madinah Mushaf page (1..604) for any Surah and Ayah.
 * Checks known index first, with safe interpolation fallback.
 */
export function getPageForSurahAndAyah(surahNumber: number, ayahNumber: number): number {
  if (surahNumber < 1 || surahNumber > 114) return 1;
  if (ayahNumber < 1) ayahNumber = 1;

  // 1. Check known index
  const known = getKnownPageForAyah(surahNumber, ayahNumber);
  if (known !== null) {
    return known;
  }

  const startPage = SURAH_START_PAGES[surahNumber] || 1;
  const nextSurahStart = surahNumber < 114 ? (SURAH_START_PAGES[surahNumber + 1] || 604) : 605;
  const surahPages = Math.max(1, nextSurahStart - startPage);
  const sInfo = quranService.getSurahInfo(surahNumber);
  const totalAyahs = sInfo?.numberOfAyahs || 1;

  if (ayahNumber <= 1 || surahPages === 1) {
    return startPage;
  }

  const fraction = Math.min(1, Math.max(0, (ayahNumber - 1) / totalAyahs));
  const estimatedPage = startPage + Math.floor(fraction * surahPages);
  return Math.min(nextSurahStart - 1, Math.max(startPage, estimatedPage));
}
