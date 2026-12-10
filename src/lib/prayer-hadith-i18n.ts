import { safeSetLocalStorageItem } from './cache-manager';
import { platformCapabilities } from './platform-capabilities';

export type PrayerHadithLang = 'en' | 'ur';

export const PRAYER_HADITH_LANG_KEY = 'noor_prayer_hadith_lang';
export const PRAYER_HADITH_LANG_EVENT = 'noor-prayer-hadith-lang-change';

export interface PrayerHadithEntry {
  prayer: string;
  arabic: string;
  en: string;
  ur: string;
  referenceEn: string;
  referenceUr: string;
}

export const PRAYER_HADITHS: Record<string, PrayerHadithEntry> = {
  Fajr: {
    prayer: 'Fajr',
    arabic: '«الصَّلَاةُ فِي وَقْتِهَا»',
    en: '“The deed most beloved to Allah is prayer offered at its earliest appointed time.”',
    ur: '”اللّٰہ تعالیٰ کے نزدیک سب سے محبوب عمل نماز کو اس کے اول وقت پر ادا کرنا ہے۔“',
    referenceEn: 'Bukhari 527',
    referenceUr: 'صحیح بخاری 527',
  },
  Dhuhr: {
    prayer: 'Dhuhr',
    arabic: '«حَافِظُوا عَلَى الصَّلَوَاتِ»',
    en: '“Guard strictly your five obligatory prayers; the five daily prayers wipe out sins committed between them.”',
    ur: '”اپنی فرض نمازوں کی پابندی کرو، پانچوں نمازیں ان گناہوں کا کفارہ بن جاتی ہیں جو ان کے درمیان ہوں۔“',
    referenceEn: 'Muslim 233',
    referenceUr: 'صحیح مسلم 233',
  },
  Jummah: {
    prayer: 'Jummah',
    arabic: '«خَيْرُ يَوْمٍ طَلَعَتْ عَلَيْهِ الشَّمْسُ يَوْمُ الْجُمُعَةِ»',
    en: '“The best day on which the sun rises is Friday; on it Adam was created and on it he was admitted to Paradise.”',
    ur: '”سب سے بہترین دن جس پر سورج طلوع ہوا جمعہ کا دن ہے، اسی دن حضرت آدم علیہ السلام پیدا ہوئے۔“',
    referenceEn: 'Muslim 854',
    referenceUr: 'صحیح مسلم 854',
  },
  Asr: {
    prayer: 'Asr',
    arabic: '«مَنْ صَلَّى الْبَرْدَيْنِ دَخَلَ الْجَنَّةَ»',
    en: '“Whoever prays the two cool prayers (Fajr and Asr) on time will enter Paradise.”',
    ur: '”جو شخص دو ٹھنڈے وقتوں (فجر اور عصر) کی نماز پابندی سے پڑھے گا وہ جنت میں داخل ہوگا۔“',
    referenceEn: 'Bukhari 574',
    referenceUr: 'صحیح بخاری 574',
  },
  Maghrib: {
    prayer: 'Maghrib',
    arabic: '«أَقِمِ الصَّلَاةَ لِدُلُوكِ الشَّمْسِ»',
    en: '“My Ummah will remain upon goodness as long as they do not delay the Maghrib prayer.”',
    ur: '”میری امت اس وقت تک بھلائی اور فطرت پر رہے گی جب تک وہ مغرب کی نماز میں تاخیر نہ کرے۔“',
    referenceEn: 'Abu Dawud 418',
    referenceUr: 'ابو داؤد 418',
  },
  Isha: {
    prayer: 'Isha',
    arabic: '«مَنْ صَلَّى الْعِشَاءَ فِي جَمَاعَةٍ»',
    en: '“Whoever prays Isha in congregation, it is as if he stood in prayer for half the night.”',
    ur: '”جس نے عشاء کی نماز باجماعت ادا کی، گویا اس نے آدھی رات تک قیام کیا۔“',
    referenceEn: 'Muslim 656',
    referenceUr: 'صحیح مسلم 656',
  },
  Sunrise: {
    prayer: 'Sunrise',
    arabic: '«صَلَاةُ الْأَوَّابِينَ»',
    en: '“The prayer of the penitent is when the young camels’ feet are burned by the sun.”',
    ur: '”چاشت اور اشراق کی نماز رجوع کرنے والوں کی نماز ہے۔“',
    referenceEn: 'Muslim 748',
    referenceUr: 'صحیح مسلم 748',
  },
};

export interface PrayerRakahDetail {
  arabicName: string;
  rakahEn: string;
  rakahUr: string;
}

export const PRAYER_RAKAH_DETAILS: Record<string, PrayerRakahDetail> = {
  Fajr: {
    arabicName: 'الفَجْر',
    rakahEn: '2 Sunnah • 2 Fardh (4 Rak\'ah)',
    rakahUr: '2 سنت موکدہ • 2 فرض (4 رکعات)',
  },
  Dhuhr: {
    arabicName: 'الظُّهْر',
    rakahEn: '4 Sunnah • 4 Fardh • 2 Sunnah • 2 Nafl (12 Rak\'ah)',
    rakahUr: '4 سنت • 4 فرض • 2 سنت • 2 نفل (12 رکعات)',
  },
  Jummah: {
    arabicName: 'الجُمُعَة',
    rakahEn: '4 Sunnah • 2 Fardh • 4 Sunnah • 2 Sunnah • 2 Nafl (14 Rak\'ah)',
    rakahUr: '4 سنت • 2 فرض • 4 سنت • 2 سنت • 2 نفل (14 رکعات)',
  },
  Asr: {
    arabicName: 'العَصْر',
    rakahEn: '4 Sunnah • 4 Fardh (8 Rak\'ah)',
    rakahUr: '4 سنت غیر موکدہ • 4 فرض (8 رکعات)',
  },
  Maghrib: {
    arabicName: 'المَغْرِب',
    rakahEn: '3 Fardh • 2 Sunnah • 2 Nafl Awwabin (7 Rak\'ah)',
    rakahUr: '3 فرض • 2 سنت موکدہ • 2 نفل اوابین (7 رکعات)',
  },
  Isha: {
    arabicName: 'العِشَاء',
    rakahEn: '4 Sunnah • 4 Fardh • 2 Sunnah • 2 Nafl • 3 Witr • 2 Nafl (17 Rak\'ah)',
    rakahUr: '4 سنت • 4 فرض • 2 سنت • 2 نفل • 3 وتر • 2 نفل (17 رکعات)',
  },
  Sunrise: {
    arabicName: 'الشُّرُوق',
    rakahEn: 'Duha / Ishraq Sunnah',
    rakahUr: 'اشراق اور چاشت کی سنت نماز',
  },
};

export const PRAYER_HADITH_LANG_OPTIONS: Array<{
  id: PrayerHadithLang;
  label: string;
  nativeLabel: string;
  pillLabel: string;
}> = [
    { id: 'ur', label: 'Urdu', nativeLabel: 'اردو (Urdu)', pillLabel: 'اردو' },
    { id: 'en', label: 'English', nativeLabel: 'English', pillLabel: 'EN' },
  ];

/**
 * Returns user's active prayer notification Hadith language preference.
 * Defaults to 'ur' (Urdu); migrates legacy 'gu' or 'hi' to 'en'.
 */
export function getPrayerHadithLang(): PrayerHadithLang {
  if (typeof localStorage === 'undefined') return 'ur';
  try {
    const saved = localStorage.getItem(PRAYER_HADITH_LANG_KEY);
    if (saved === 'gu' || saved === 'hi') {
      try {
        localStorage.setItem(PRAYER_HADITH_LANG_KEY, 'en');
      } catch {
        // Ignore storage write error
      }
      return 'en';
    }
    if (saved === 'en' || saved === 'ur') {
      return saved;
    }
  } catch (err) {
    console.warn('Failed to read prayer hadith lang from localStorage:', err);
  }
  return 'ur';
}

/**
 * Updates prayer Hadith language preference, dispatches window change event,
 * and synchronizes with native Android background notification engine.
 */
export function setPrayerHadithLang(lang: PrayerHadithLang): void {
  const raw = lang as string;
  const target: PrayerHadithLang = (raw === 'gu' || raw === 'hi') ? 'en' : (lang === 'en' || lang === 'ur') ? lang : 'ur';

  if (typeof localStorage !== 'undefined') {
    try {
      safeSetLocalStorageItem(PRAYER_HADITH_LANG_KEY, target);
    } catch {
      try {
        localStorage.setItem(PRAYER_HADITH_LANG_KEY, target);
      } catch (storageErr) {
        console.warn('Failed to persist prayer hadith lang:', storageErr);
      }
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(PRAYER_HADITH_LANG_EVENT, { detail: { lang: target } })
      );
    } catch (evtErr) {
      console.warn('Failed to dispatch prayer hadith lang event:', evtErr);
    }

    try {
      if (platformCapabilities.isNativeAndroid && (window as any).AndroidBridge?.setPrayerNotificationLang) {
        (window as any).AndroidBridge.setPrayerNotificationLang(target);
      }
    } catch (bridgeErr) {
      console.warn('Failed to notify AndroidBridge of prayer hadith lang:', bridgeErr);
    }
  }
}

/**
 * Strips any trailing parenthetical or bracketed Hadith reference from a text string.
 * Prevents duplicate references like "(Bukhari 527) — Bukhari 527".
 */
export function stripTrailingHadithRef(text: string, ref?: string): string {
  if (!text) return '';
  let cleaned = text.trim();

  // 1. If explicit ref provided, remove it if wrapped at the end
  if (ref && ref.trim()) {
    const escapedRef = ref.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const refRegex = new RegExp(`\\s*[\\(\\[（\\s]*${escapedRef}[\\)\\]）\\s]*$`, 'i');
    cleaned = cleaned.replace(refRegex, '').trim();
  }

  // 2. Generic removal of any trailing citations in parentheses/brackets
  cleaned = cleaned.replace(
    new RegExp('\\s*[(（\\[](?:Bukhari|Muslim|Abu Dawud|Dawud|Tirmidhi|Nasai|Ibn Majah|صحیح بخاری|صحیح مسلم|بخاری|مسلم|ابو داؤد|ترمذی|نسائی|ابن ماجہ)[\\s\\d\\w.-]*[)）\\]]\\s*$', 'i'),
    ''
  ).trim();

  // 3. Ensure closing quotes are properly restored if stripped
  if (cleaned.startsWith('“') && !cleaned.endsWith('”') && !cleaned.endsWith('"')) {
    cleaned = cleaned + '”';
  } else if (cleaned.startsWith('”') && !cleaned.endsWith('“') && !cleaned.endsWith('”')) {
    cleaned = cleaned + '“';
  }

  return cleaned;
}

/**
 * Resolves authentic Arabic phrase, localized translation, and rakat details for a given prayer.
 */
export function getPrayerHadith(prayerName: string, lang?: PrayerHadithLang): {
  prayer: string;
  arabic: string;
  translation: string;
  reference: string;
  rakah: string;
  lang: PrayerHadithLang;
} {
  const activeLang = lang || getPrayerHadithLang();
  const normalized = (prayerName || 'Fajr').trim();
  const key = normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase();

  const entry = PRAYER_HADITHS[key] || PRAYER_HADITHS.Fajr;
  const rakahDetail = PRAYER_RAKAH_DETAILS[key] || PRAYER_RAKAH_DETAILS.Fajr;

  let translation = entry.ur;
  let reference = entry.referenceUr;
  let rakah = rakahDetail.rakahUr;

  if (activeLang === 'en') {
    translation = entry.en;
    reference = entry.referenceEn;
    rakah = rakahDetail.rakahEn;
  }

  const cleanTranslation = stripTrailingHadithRef(translation, reference);

  return {
    prayer: entry.prayer,
    arabic: entry.arabic,
    translation: cleanTranslation,
    reference,
    rakah,
    lang: activeLang,
  };
}
