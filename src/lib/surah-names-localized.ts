// Siraj — Localized Surah Names Mapping
// Supports full native script localization across English & Urdu (all 114 Surahs)

export interface LocalizedSurahNames {
  en: string;
  ur: string;
}

export const SURAH_LOCALIZED_NAMES: Record<number, LocalizedSurahNames> = {
  1: { en: "Al-Fatiha", ur: "الفاتحہ" },
  2: { en: "Al-Baqarah", ur: "البقرہ" },
  3: { en: "Ali 'Imran", ur: "آل عمران" },
  4: { en: "An-Nisa", ur: "النساء" },
  5: { en: "Al-Ma'idah", ur: "المائدہ" },
  6: { en: "Al-An'am", ur: "الانعام" },
  7: { en: "Al-A'raf", ur: "الاعراف" },
  8: { en: "Al-Anfal", ur: "الانفال" },
  9: { en: "At-Tawbah", ur: "التوبہ" },
  10: { en: "Yunus", ur: "یونس" },
  11: { en: "Hud", ur: "ہود" },
  12: { en: "Yusuf", ur: "یوسف" },
  13: { en: "Ar-Ra'd", ur: "الرعد" },
  14: { en: "Ibrahim", ur: "ابراہیم" },
  15: { en: "Al-Hijr", ur: "الحجر" },
  16: { en: "An-Nahl", ur: "النحل" },
  17: { en: "Al-Isra", ur: "الاسراء" },
  18: { en: "Al-Kahf", ur: "الکہف" },
  19: { en: "Maryam", ur: "مریم" },
  20: { en: "Ta-Ha", ur: "طٰہٰ" },
  21: { en: "Al-Anbiya", ur: "الانبیاء" },
  22: { en: "Al-Hajj", ur: "الحج" },
  23: { en: "Al-Mu'minun", ur: "المؤمنون" },
  24: { en: "An-Nur", ur: "النور" },
  25: { en: "Al-Furqan", ur: "الفرقان" },
  26: { en: "Ash-Shu'ara", ur: "الشعراء" },
  27: { en: "An-Naml", ur: "النمل" },
  28: { en: "Al-Qasas", ur: "القصص" },
  29: { en: "Al-Ankabut", ur: "العنکبوت" },
  30: { en: "Ar-Rum", ur: "الروم" },
  31: { en: "Luqman", ur: "لقمان" },
  32: { en: "As-Sajdah", ur: "السجدہ" },
  33: { en: "Al-Ahzab", ur: "الاحزاب" },
  34: { en: "Saba", ur: "سبا" },
  35: { en: "Fatir", ur: "فاطر" },
  36: { en: "Ya-Sin", ur: "یٰس" },
  37: { en: "As-Saffat", ur: "الصافات" },
  38: { en: "Sad", ur: "ص" },
  39: { en: "Az-Zumar", ur: "الزمر" },
  40: { en: "Ghafir", ur: "غافر" },
  41: { en: "Fussilat", ur: "فصلت" },
  42: { en: "Ash-Shura", ur: "الشوریٰ" },
  43: { en: "Az-Zukhruf", ur: "الزخرف" },
  44: { en: "Ad-Dukhan", ur: "الدخان" },
  45: { en: "Al-Jathiyah", ur: "الجاثیہ" },
  46: { en: "Al-Ahqaf", ur: "الاحقاف" },
  47: { en: "Muhammad", ur: "محمد" },
  48: { en: "Al-Fath", ur: "الفتح" },
  49: { en: "Al-Hujurat", ur: "الحجرات" },
  50: { en: "Qaf", ur: "ق" },
  51: { en: "Adh-Dhariyat", ur: "الذاریات" },
  52: { en: "At-Tur", ur: "الطور" },
  53: { en: "An-Najm", ur: "النجم" },
  54: { en: "Al-Qamar", ur: "القمر" },
  55: { en: "Ar-Rahman", ur: "الرحمن" },
  56: { en: "Al-Waqi'ah", ur: "الواقعہ" },
  57: { en: "Al-Hadid", ur: "الحدید" },
  58: { en: "Al-Mujadilah", ur: "المجادلہ" },
  59: { en: "Al-Hashr", ur: "الحشر" },
  60: { en: "Al-Mumtahanah", ur: "الممتحنہ" },
  61: { en: "As-Saff", ur: "الصف" },
  62: { en: "Al-Jumu'ah", ur: "الجمعہ" },
  63: { en: "Al-Munafiqun", ur: "المنافقون" },
  64: { en: "At-Taghabun", ur: "التغابن" },
  65: { en: "At-Talaq", ur: "الطلاق" },
  66: { en: "At-Tahrim", ur: "التحریم" },
  67: { en: "Al-Mulk", ur: "الملک" },
  68: { en: "Al-Qalam", ur: "القلم" },
  69: { en: "Al-Haqqah", ur: "الحاقہ" },
  70: { en: "Al-Ma'arij", ur: "المعارج" },
  71: { en: "Nuh", ur: "نوح" },
  72: { en: "Al-Jinn", ur: "الجن" },
  73: { en: "Al-Muzzammil", ur: "المزمل" },
  74: { en: "Al-Muddaththir", ur: "المدثر" },
  75: { en: "Al-Qiyamah", ur: "القیامہ" },
  76: { en: "Al-Insan", ur: "الانسان" },
  77: { en: "Al-Mursalat", ur: "المرسلات" },
  78: { en: "An-Naba", ur: "النباء" },
  79: { en: "An-Nazi'at", ur: "النازعات" },
  80: { en: "'Abasa", ur: "عبس" },
  81: { en: "At-Takwir", ur: "التکویر" },
  82: { en: "Al-Infitar", ur: "الانفطار" },
  83: { en: "Al-Mutaffifin", ur: "المطففین" },
  84: { en: "Al-Inshiqaq", ur: "الانشقاق" },
  85: { en: "Al-Buruj", ur: "البروج" },
  86: { en: "At-Tariq", ur: "الطارق" },
  87: { en: "Al-A'la", ur: "الاعلیٰ" },
  88: { en: "Al-Ghashiyah", ur: "الغاشیہ" },
  89: { en: "Al-Fajr", ur: "الفجر" },
  90: { en: "Al-Balad", ur: "البلد" },
  91: { en: "Ash-Shams", ur: "الشمس" },
  92: { en: "Al-Layl", ur: "اللیل" },
  93: { en: "Ad-Duha", ur: "الضحیٰ" },
  94: { en: "Ash-Sharh", ur: "الشرح" },
  95: { en: "At-Tin", ur: "التین" },
  96: { en: "Al-'Alaq", ur: "العلق" },
  97: { en: "Al-Qadr", ur: "القدر" },
  98: { en: "Al-Bayyinah", ur: "البینہ" },
  99: { en: "Az-Zalzalah", ur: "الزلزلہ" },
  100: { en: "Al-'Adiyat", ur: "العادیات" },
  101: { en: "Al-Qari'ah", ur: "القارئہ" },
  102: { en: "At-Takathur", ur: "التکاثر" },
  103: { en: "Al-'Asr", ur: "العصر" },
  104: { en: "Al-Humazah", ur: "الہمزہ" },
  105: { en: "Al-Fil", ur: "الفیل" },
  106: { en: "Quraysh", ur: "قریش" },
  107: { en: "Al-Ma'un", ur: "الماعون" },
  108: { en: "Al-Kawthar", ur: "الکوثر" },
  109: { en: "Al-Kafirun", ur: "الکافرون" },
  110: { en: "An-Nasr", ur: "النصر" },
  111: { en: "Al-Masad", ur: "المسد" },
  112: { en: "Al-Ikhlas", ur: "الاخلاص" },
  113: { en: "Al-Falaq", ur: "الفلق" },
  114: { en: "An-Nas", ur: "الناس" },
};

function normalizeKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Pre-computed normalized name lookup table to Surah number
const NAME_TO_SURAH_NUMBER: Record<string, number> = {};
Object.entries(SURAH_LOCALIZED_NAMES).forEach(([numStr, info]) => {
  const num = Number(numStr);
  NAME_TO_SURAH_NUMBER[normalizeKey(info.en)] = num;
});

// Common alternative aliases
const SURAH_ALIASES: Record<string, number> = {
  fatiha: 1,
  fatihah: 1,
  alfatihah: 1,
  baqara: 2,
  albaqara: 2,
  baqarah: 2,
  imran: 3,
  aliimran: 3,
  alimran: 3,
  almaidah: 5,
  talaq: 65,
  attalaq: 65,
  sharh: 94,
  ashsharh: 94,
  inshirah: 94,
  rad: 13,
  arrad: 13,
  dhariyat: 51,
  adhdhariyat: 51,
  yasin: 36,
  yaseen: 36,
  rahman: 55,
  arrahman: 55,
  mulk: 67,
  almulk: 67,
  kahf: 18,
  alkahf: 18,
  ikhlas: 112,
  alikhlas: 112,
  falaq: 113,
  alfalaq: 113,
  nas: 114,
  annas: 114,
  waqiah: 56,
  alwaqiah: 56,
  tawbah: 9,
  attawbah: 9,
  tawba: 9,
};

/**
 * Resolves a localized Surah name across Urdu or English.
 * Safely accepts either a Surah number (1-114) or any English Surah name string.
 */
export function getLocalizedSurahName(
  surah: number | string | undefined | null,
  lang: 'en' | 'ur' | string
): string {
  if (!surah) return '';

  let surahNum: number | undefined;

  if (typeof surah === 'number' && surah >= 1 && surah <= 114) {
    surahNum = surah;
  } else if (typeof surah === 'string') {
    const parsedNum = parseInt(surah, 10);
    if (!isNaN(parsedNum) && parsedNum >= 1 && parsedNum <= 114) {
      surahNum = parsedNum;
    } else {
      const key = normalizeKey(surah);
      surahNum = SURAH_ALIASES[key] ?? NAME_TO_SURAH_NUMBER[key];
    }
  }

  if (surahNum && SURAH_LOCALIZED_NAMES[surahNum]) {
    const info = SURAH_LOCALIZED_NAMES[surahNum];
    if (lang === 'ur') return info.ur;
    return info.en;
  }

  // Graceful fallback to input string
  return typeof surah === 'string' ? surah : String(surah);
}
