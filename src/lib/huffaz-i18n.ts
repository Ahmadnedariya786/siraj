/**
 * EN & Authentic Nastaliq Urdu Translations for Huffaz Taraweeh Revision Hub (`/huffaz-taraweeh`)
 * Zero Hindi/Devanagari strings. Full LTR/RTL parity.
 */

import type { JuzMasteryStatus, PacePreset } from './huffaz-taraweeh';

export interface HuffazStrings {
  pageTitle: string;
  headerArabicTitle: string;
  headerTitle: string;
  headerSubtitle: string;
  headerStatusReady: (ready: number, daur: number) => string;

  // Navigation / tabs or section headers
  summaryReadyLabel: (ready: number) => string;
  totalDaurLabel: (rounds: number) => string;
  allFilter: string;
  needsWorkFilter: string;
  readyFilter: string;
  suggestedReadyBadge: string;
  daurBadge: (rounds: number) => string;
  juzLabel: (n: number) => string;
  emptyFilterMsg: string;

  // Juz Sheet
  sheetRangeLabel: (startRef: string, endRef: string) => string;
  sheetPagesLabel: (startPage: number, endPage: number) => string;
  masteryStatusLabel: string;
  statusLabels: Record<JuzMasteryStatus, string>;
  daurRoundsLabel: string;
  openInMushafBtn: string;
  listenJuzStartBtn: string;
  practiceHifzLoopBtn: string;
  suggestedConfirmBanner: string;
  confirmReadyBtn: string;
  closeBtn: string;

  // Section 2: Daur & Sabaq / Sabqi / Manzil Pace Planner
  paceSectionTitle: string;
  paceSectionSub: string;
  pacePresets: Record<PacePreset, string>;
  autoPaceSummary: (rate: number, daysToRamadan: number, isRamadan: boolean, startLabel: string) => string;
  paceEstimateLine: (rate: number, days: number, remaining: number) => string;
  dailyChecklistTitle: string;
  sabaqTitle: string;
  sabaqDesc: string;
  sabqiTitle: string;
  sabqiDesc: string;
  manzilTitle: string;
  manzilDesc: string;
  streakBadge: (days: number) => string;

  // Section 3: Mutashabihat & Weak-Spot Log
  mutashabihatTitle: string;
  mutashabihatSub: string;
  juzSelectLabel: string;
  primarySurahLabel: string;
  primaryAyahLabel: string;
  similarSurahLabel: string;
  similarSurahNone: string;
  similarAyahLabel: string;
  noteLabel: string;
  notePlaceholder: string;
  addMutashabihBtn: string;
  filterAllJuz: string;
  filterUnresolved: string;
  filterMastered: string;
  mutashabihatEmpty: string;
  openPrimaryBtn: string;
  openSimilarBtn: string;
  markMasteredBtn: string;
  masteredPill: string;
  deleteBtn: string;

  // Section 4: Taraweeh Night Stopping-Point Log
  nightsTitle: string;
  nightsSub: string;
  format20Rakat: string;
  format8Rakat: string;
  shortSurahSplitLabel: string;
  shortSurahSplitDesc: string;
  lastNightResumeLabel: (night: number, juz: number, surahName: string, ayah: number) => string;
  openResumeMushafBtn: string;
  nightLabel: (night: number) => string;
  stoppedAtLabel: string;
  saveStopBtn: string;
  nightSyncedDone: string;
  markNightDoneBtn: string;
  rakatGuidance: (format: 20 | 8, isSplit: boolean) => string;

  // Toasts
  toastSaved: string;
  toastMutashabihAdded: string;
  toastNightDone: (night: number) => string;
  toastNightUndone: (night: number) => string;
  toastAudioStarted: (juz: number) => string;
  toastJuzReadyConfirmed: (juz: number) => string;
}

const EN_STRINGS: HuffazStrings = {
  pageTitle: 'Huffaz Taraweeh Revision',
  headerArabicTitle: 'مراجعة الحفّاظ للتراويح',
  headerTitle: 'Huffaz Taraweeh Hub',
  headerSubtitle: '30-Juz Daur, Mutashabihat & Night Stopping-Point Log',
  headerStatusReady: (ready, daur) => `${ready}/30 Ready · ${daur} Daur`,

  summaryReadyLabel: (ready) => `${ready}/30 Juz Ready`,
  totalDaurLabel: (rounds) => `${rounds} Daur ${rounds === 1 ? 'round' : 'rounds'}`,
  allFilter: 'All',
  needsWorkFilter: 'Needs Work',
  readyFilter: 'Ready',
  suggestedReadyBadge: 'Suggested Ready ✓',
  daurBadge: (rounds) => `${rounds}×`,
  juzLabel: (n) => `Juz ${n}`,
  emptyFilterMsg: 'No Juz match this filter yet.',

  sheetRangeLabel: (startRef, endRef) => `Starts ${startRef} · Ends ${endRef}`,
  sheetPagesLabel: (s, e) => `Ref Pages ${s}–${e} (auto-adapts to 7L / 13L / 15L)`,
  masteryStatusLabel: 'Mastery Status',
  statusLabels: {
    not_started: 'Not Started',
    needs_work: 'Needs Work',
    good: 'Good',
    ready: 'Taraweeh Ready ✓',
  },
  daurRoundsLabel: 'Daur Rounds Completed',
  openInMushafBtn: 'Open Juz in Mushaf →',
  listenJuzStartBtn: 'Listen Juz Start',
  practiceHifzLoopBtn: 'Practice Weak Ayahs (Hifz Loop) →',
  suggestedConfirmBanner: 'Global Quran reading shows this Juz completed.',
  confirmReadyBtn: 'Confirm Ready ✓',
  closeBtn: 'Close',

  paceSectionTitle: 'Daur & Sabaq / Sabqi / Manzil Planner',
  paceSectionSub: 'Target your pre-Ramadan & nightly Manzil cycle',
  pacePresets: {
    '1': '1 Juz/day (30-Day)',
    '1.25': '1.25 Juz/day (27th Night)',
    '2': '2 Juz/day (15-Day Daur)',
    '3': '3 Juz/day (10-Day Daur)',
    auto_ramadan: 'Auto-Pace to Ramadan',
  },
  autoPaceSummary: (rate, daysLeft, isRamadan, startLabel) =>
    isRamadan
      ? `In Ramadan · Target ${rate} Juz/day to finish cleanly`
      : `${daysLeft}d left (${startLabel}) · Auto-pace: ${rate} Juz/day`,
  paceEstimateLine: (rate, days, remaining) =>
    `${rate} Juz/day · ~${days} ${days === 1 ? 'day' : 'days'} for ${remaining === 0 ? 30 : remaining} Juz`,
  dailyChecklistTitle: "Today's Revision Checklist",
  sabaqTitle: 'Sabaq (New / Highlight)',
  sabaqDesc: 'Fresh or toughest Juz portion',
  sabqiTitle: 'Sabqi (Recent Juz)',
  sabqiDesc: 'Last 3–7 Juz consolidation',
  manzilTitle: 'Manzil (Standing Cycle)',
  manzilDesc: 'Steady full-Quran Daur',
  streakBadge: (days) => `${days}d streak`,

  mutashabihatTitle: 'Mutashabihat & Weak-Spot Log',
  mutashabihatSub: 'Compare similar verses & jump straight to Mushaf',
  juzSelectLabel: 'Juz',
  primarySurahLabel: 'Primary Surah',
  primaryAyahLabel: 'Ayah',
  similarSurahLabel: 'Similar Surah (Mutashabih)',
  similarSurahNone: 'None (Weak spot only)',
  similarAyahLabel: 'Similar Ayah',
  noteLabel: 'Transition / Ending Note',
  notePlaceholder: "e.g., Similar ending in Al-A'raf 7:19",
  addMutashabihBtn: 'Add Mutashabih Entry',
  filterAllJuz: 'All Juz',
  filterUnresolved: 'Unresolved',
  filterMastered: 'Mastered ✓',
  mutashabihatEmpty: 'No weak spots or Mutashabihat logged for this filter.',
  openPrimaryBtn: 'Open Primary',
  openSimilarBtn: 'Open Similar',
  markMasteredBtn: 'Mark Mastered ✓',
  masteredPill: 'Mastered ✓',
  deleteBtn: 'Remove',

  nightsTitle: 'Taraweeh Night Stopping-Point Log',
  nightsSub: 'Synced directly with Worship & Ramadan Taraweeh log',
  format20Rakat: "20 Rak'at",
  format8Rakat: "8 Rak'at",
  shortSurahSplitLabel: 'Short-Surah Split (Nights 29–30)',
  shortSurahSplitDesc: 'Auto-balance Juz Amma across final nights',
  lastNightResumeLabel: (night, juz, surahName, ayah) =>
    `Last Night (Night ${night}): Stopped at Juz ${juz} · ${surahName} (${ayah})`,
  openResumeMushafBtn: 'Open in Mushaf →',
  nightLabel: (night) => `Night ${night}`,
  stoppedAtLabel: 'Stopped at',
  saveStopBtn: 'Save Stop',
  nightSyncedDone: 'Logged ✓',
  markNightDoneBtn: 'Mark Night Done',
  rakatGuidance: (format, isSplit) =>
    format === 20
      ? `20 Rak'at cadence: ~1.25 Juz/night finishes 27th Night${isSplit ? ' with balanced short surahs on 29–30' : ''}.`
      : `8 Rak'at cadence: ~1 Juz/night finishes complete Khatam cleanly across 29–30 nights.`,

  toastSaved: 'Saved revision update',
  toastMutashabihAdded: 'Mutashabih pair saved',
  toastNightDone: (night) => `Night ${night} synced to Taraweeh worship log`,
  toastNightUndone: (night) => `Night ${night} unmarked from Taraweeh log`,
  toastAudioStarted: (juz) => `Starting recitation of Juz ${juz}`,
  toastJuzReadyConfirmed: (juz) => `Juz ${juz} confirmed Taraweeh Ready ✓`,
};

const UR_STRINGS: HuffazStrings = {
  pageTitle: 'حفاظِ تراویح مراجعت',
  headerArabicTitle: 'مراجعة الحفّاظ للتراويح',
  headerTitle: 'حفاظِ تراویح حب',
  headerSubtitle: '۳۰ پاروں کا دور، متشابہات اور تراویح موقف ریکارڈ',
  headerStatusReady: (ready, daur) => `${ready}/30 تیار · ${daur} دور`,

  summaryReadyLabel: (ready) => `${ready}/30 پارے تیار`,
  totalDaurLabel: (rounds) => `${rounds} مرتبہ دور`,
  allFilter: 'تمام',
  needsWorkFilter: 'محنت درکار',
  readyFilter: 'تیار',
  suggestedReadyBadge: 'تجویز کردہ تیار ✓',
  daurBadge: (rounds) => `${rounds}×`,
  juzLabel: (n) => `پارہ ${n}`,
  emptyFilterMsg: 'اس فلٹر کے تحت ابھی کوئی پارہ نہیں۔',

  sheetRangeLabel: (startRef, endRef) => `آغاز ${startRef} · اختتام ${endRef}`,
  sheetPagesLabel: (s, e) => `حوالہ صفحات ${s}–${e} (۷، ۱۳ اور ۱۵ سطری مصحف سے خودکار مطابقت)`,
  masteryStatusLabel: 'مہارت کی کیفیت',
  statusLabels: {
    not_started: 'شروع نہیں ہوا',
    needs_work: 'مزید محنت درکار',
    good: 'بہتر',
    ready: 'تراویح کے لیے تیار ✓',
  },
  daurRoundsLabel: 'مکمل کیے گئے دور',
  openInMushafBtn: 'مصحف میں پارہ کھولیں ←',
  listenJuzStartBtn: 'پارہ کا آغاز سنیں',
  practiceHifzLoopBtn: 'کمزور آیات کی مشق (حفظ لوپ) ←',
  suggestedConfirmBanner: 'عالمی تلاوت ریکارڈ کے مطابق یہ پارہ مکمل ہو چکا ہے۔',
  confirmReadyBtn: 'تیار کی تصدیق ✓',
  closeBtn: 'بند کریں',

  paceSectionTitle: 'دور اور سبق / سبقی / منزل پلانر',
  paceSectionSub: 'رمضان سے قبل اور شبانہ منزل کی رفتار طے کریں',
  pacePresets: {
    '1': '۱ پارہ یومیہ (۳۰ دن)',
    '1.25': '۱.۲۵ پارے یومیہ (۲۷ویں شب)',
    '2': '۲ پارے یومیہ (۱۵ روزہ دور)',
    '3': '۳ پارے یومیہ (۱۰ روزہ دور)',
    auto_ramadan: 'رمضان تک خودکار رفتار',
  },
  autoPaceSummary: (rate, daysLeft, isRamadan, startLabel) =>
    isRamadan
      ? `ماہِ رمضان · مکمل کرنے کی یومیہ رفتار: ${rate} پارہ`
      : `${daysLeft} دن باقی (${startLabel}) · خودکار رفتار: ${rate} پارہ یومیہ`,
  paceEstimateLine: (rate, days, remaining) =>
    `${rate} پارہ یومیہ · ${remaining === 0 ? 30 : remaining} پاروں کے لیے تقریباً ${days} دن`,
  dailyChecklistTitle: 'آج کی مراجعت چیک لسٹ',
  sabaqTitle: 'سبق (اہم / نیا حصہ)',
  sabaqDesc: 'مشکل یا تازہ یاد کردہ حصہ',
  sabqiTitle: 'سبقی (حالیہ پارے)',
  sabqiDesc: 'گزشتہ ۳ تا ۷ پاروں کی پختگی',
  manzilTitle: 'منزل (مکمل قرآن دور)',
  manzilDesc: 'تسلسل کے ساتھ پختہ دور',
  streakBadge: (days) => `${days} دن تسلسل`,

  mutashabihatTitle: 'متشابہات اور کمزور مقامات',
  mutashabihatSub: 'مشابہ آیات کا تقابل کریں اور براہِ راست مصحف کھولیں',
  juzSelectLabel: 'پارہ',
  primarySurahLabel: 'اصل سورت',
  primaryAyahLabel: 'آیت',
  similarSurahLabel: 'مشابہ سورت (متشابہ)',
  similarSurahNone: 'کوئی نہیں (صرف کمزور مقام)',
  similarAyahLabel: 'مشابہ آیت',
  noteLabel: 'اختتامی فرق یا یادداشت',
  notePlaceholder: 'مثال: سورۃ الاعراف 7:19 سے مشابہ اختتام',
  addMutashabihBtn: 'متشابہ اندراج شامل کریں',
  filterAllJuz: 'تمام پارے',
  filterUnresolved: 'زیرِ مشق',
  filterMastered: 'پختہ ✓',
  mutashabihatEmpty: 'اس فلٹر میں کوئی متشابہ یا کمزور مقام درج نہیں ہے۔',
  openPrimaryBtn: 'اصل آیت کھولیں',
  openSimilarBtn: 'مشابہ آیت کھولیں',
  markMasteredBtn: 'پختہ نشان زد کریں ✓',
  masteredPill: 'پختہ ✓',
  deleteBtn: 'حذف کریں',

  nightsTitle: 'تراویح شبانہ موقف ریکارڈ',
  nightsSub: 'رمضان موڈ اور عبادت جرنل کے ساتھ براہِ راست منسلک',
  format20Rakat: '۲۰ رکعات',
  format8Rakat: '۸ رکعات',
  shortSurahSplitLabel: 'آخری سورتوں کی تقسیم (شب ۲۹–۳۰)',
  shortSurahSplitDesc: 'آخری دو راتوں میں عمّ پارے کی متوازن تقسیم',
  lastNightResumeLabel: (night, juz, surahName, ayah) =>
    `گزشتہ شب (رات ${night}): پارہ ${juz} · ${surahName} (${ayah}) پر موقف`,
  openResumeMushafBtn: 'مصحف میں کھولیں ←',
  nightLabel: (night) => `رات ${night}`,
  stoppedAtLabel: 'موقف بمقام',
  saveStopBtn: 'موقف محفوظ کریں',
  nightSyncedDone: 'مکمل ✓',
  markNightDoneBtn: 'رات مکمل کریں',
  rakatGuidance: (format, isSplit) =>
    format === 20
      ? `۲۰ رکعات ترتیب: یومیہ ~۱.۲۵ پارے سے ۲۷ویں شب تک تکمیل${isSplit ? '، شب ۲۹–۳۰ میں آخری سورتوں کی تقسیم کے ساتھ' : ''}۔`
      : `۸ رکعات ترتیب: یومیہ ~۱ پارے سے ۲۹–۳۰ راتوں میں باوقار ختمِ قرآن۔`,

  toastSaved: 'مراجعت ریکارڈ محفوظ ہو گیا',
  toastMutashabihAdded: 'متشابہ اندراج محفوظ ہو گیا',
  toastNightDone: (night) => `شب ${night} تراویح عبادت لاگ میں شامل ہو گئی`,
  toastNightUndone: (night) => `شب ${night} تراویح لاگ سے ہٹا دی گئی`,
  toastAudioStarted: (juz) => `پارہ ${juz} کی تلاوت شروع کی جا رہی ہے`,
  toastJuzReadyConfirmed: (juz) => `پارہ ${juz} تراویح کے لیے تیار تسلیم ہو گیا ✓`,
};

export function getHuffazStrings(lang: string): HuffazStrings {
  return lang === 'ur' ? UR_STRINGS : EN_STRINGS;
}
