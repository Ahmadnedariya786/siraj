import type { ContentLang } from './content-translator';

export interface RamadanModeStrings {
  pageTitle: string;
  mubarakSubtitle: string;
  dayOf30Pill: (day: number, hijriYear: number) => string;
  preRamadanPill: (daysLeft: number, monthYear: string) => string;
  ramadanActive: string;
  dayXof30: (day: number) => string;
  ramadanNotStarted: string;
  startsInBanner: (days: number, monthYear: string) => string;
  currentDatePrefix: string;
  previewStartChip: (startDateLabel: string, hijriYear: number) => string;
  eidCountdown: string;
  daysUntilEid: (days: number) => string;
  prepareForEid: string;
  locationPrefix: string;
  suhoorEnds: string;
  iftarTime: string;
  precautionLabel: string;
  precaution10m: string;
  precaution0m: string;
  fastingDuration: string;
  hijriDate: string;
  dataSource: string;
  sourceAladhanSynced: string;
  sourceOfflineEngine: string;
  sourceIslamicApi: string;
  refreshTimes: string;
  updatingTimes: string;
  fastingProgress: string;
  daysRatio: (count: number) => string;
  syncedWithJournal: string;
  todayFastedBtn: string;
  markTodayFastedBtn: string;
  toastFastMarked: string;
  toastFastUnmarked: string;
  dailyDua: string;
  dailyHadith: string;
  transliterationLabel: string;
  translationLabel: string;
  referenceLabel: string;
  englishLabel: string;
  sourceLabel: string;
  gradeLabel: string;
  tarawihPrayers: string;
  nightsRatio: (count: number) => string;
  tonightTarawihDone: string;
  markTonightTarawih: string;
  toastTarawihMarked: string;
  toastTarawihUnmarked: string;
  waterReminders: string;
  afterIftarHeading: string;
  waterAfterList: string[];
  beforeSuhoorHeading: string;
  waterBeforeNote: string;
  waterHelpText: string;
  toastWaterEnabled: string;
  toastWaterEnabledDesc: string;
  toastWaterDisabled: string;
  toastWaterDisabledDesc: string;
  charity: string;
  currencyPickerSubtitle: string;
  totalGivenInCurrency: (code: string) => string;
  customAmountPlaceholder: string;
  addCustomBtn: string;
  toastCharityAdded: (formatted: string) => string;
  toastCharityDesc: string;
  goodDeeds: string;
  thisRamadan: string;
  addDeedBtn: string;
  toastGoodDeed: string;
  toastGoodDeedDesc: string;
  quranReading: string;
  juzProgress: (juz: number) => string;
  pagesReadCount: (count: number) => string;
  dailyGoalDesc: (goal: number, recommended: number) => string;
  syncedWithQuranProgress: string;
  ramadanProgressSummary: string;
  fastingLabel: string;
  tarawihLabel: string;
  quranLabel: string;
  goodDeedsLabel: string;
  hadithQuote: string;
  hadithAttribution: string;
  ramadanCalendar: string;
  weekdayShort: string[];
  nextEventSuhoor: string;
  nextEventIftar: string;
  inCountdown: (countdown: string) => string;
  resetTrackerBtn: string;
  resetModalTitle: string;
  resetModalDesc: string;
  resetModalCancel: string;
  resetModalConfirm: string;
  toastResetDone: string;
  huffazCardTitle: string;
  huffazCardSub: string;
  huffazCardAction: string;
}

const EN_STRINGS: RamadanModeStrings = {
  pageTitle: 'Ramadan Mode',
  mubarakSubtitle: 'Ramadan Mubarak',
  dayOf30Pill: (day, hijriYear) => `Day ${day} · Ramadan ${hijriYear}`,
  preRamadanPill: (daysLeft, monthYear) =>
    monthYear ? `${daysLeft}d left · ${monthYear}` : `${daysLeft}d left`,
  ramadanActive: 'Ramadan Active',
  dayXof30: (day) => `Day ${day} of 30`,
  ramadanNotStarted: 'Ramadan Preparation',
  startsInBanner: (days, monthYear) =>
    monthYear ? `Starts in ${days} ${days === 1 ? 'day' : 'days'} · ${monthYear}` : `Starts in ${days} ${days === 1 ? 'day' : 'days'}`,
  currentDatePrefix: 'Current',
  previewStartChip: (startDateLabel, hijriYear) =>
    `Starts ${startDateLabel} · 1 Ramadan ${hijriYear} AH`,
  eidCountdown: 'Eid Countdown',
  daysUntilEid: (days) =>
    days === 1 ? '1 day until Eid al-Fitr' : `${days} days until Eid al-Fitr`,
  prepareForEid: 'Prepare for celebration!',
  locationPrefix: 'Location',
  suhoorEnds: 'Suhoor Ends',
  iftarTime: 'Iftar Time',
  precautionLabel: 'Precaution',
  precaution10m: '10m',
  precaution0m: '0m',
  fastingDuration: 'Fasting Duration',
  hijriDate: 'Hijri Date',
  dataSource: 'Data Source',
  sourceAladhanSynced: 'Synced Timetable',
  sourceOfflineEngine: 'Offline Astronomical',
  sourceIslamicApi: 'Islamic API',
  refreshTimes: 'Refresh Ramadan Times',
  updatingTimes: 'Updating Times...',
  fastingProgress: 'Fasting Progress',
  daysRatio: (count) => `${count}/30 days`,
  syncedWithJournal: 'Synced with Worship & Fasting Journal',
  todayFastedBtn: 'Today Fasted ✓',
  markTodayFastedBtn: 'Mark Today as Fasted',
  toastFastMarked: 'Fast recorded! Mubarak!',
  toastFastUnmarked: 'Fast unmarked',
  dailyDua: 'Daily Dua',
  dailyHadith: 'Daily Hadith',
  transliterationLabel: 'Transliteration:',
  translationLabel: 'Translation:',
  referenceLabel: 'Reference:',
  englishLabel: 'Translation:',
  sourceLabel: 'Source:',
  gradeLabel: 'Grade:',
  tarawihPrayers: 'Tarawih Prayers',
  nightsRatio: (count) => `${count}/30 nights`,
  tonightTarawihDone: 'Tonight Tarawih ✓',
  markTonightTarawih: 'Mark Tonight Tarawih',
  toastTarawihMarked: 'Tarawih prayer recorded! May Allah accept it!',
  toastTarawihUnmarked: 'Tarawih prayer unmarked',
  waterReminders: 'Water Reminders',
  afterIftarHeading: 'After Iftar:',
  waterAfterList: [
    '• 15 min — First glass of water',
    '• 30 min — Stay hydrated',
    '• 45 min — Keep drinking water',
    '• 60 min — One hour after Iftar',
    '• 90 min — Hydration break',
    '• 120 min — Important hydration time',
    '• 150 min — Keep energy up',
    '• 180 min — Final reminder before Suhoor',
  ],
  beforeSuhoorHeading: 'Before Suhoor:',
  waterBeforeNote: '• 10 min before Suhoor ends — Final hydration before fasting',
  waterHelpText: 'Helps maintain steady hydration between Iftar and Suhoor.',
  toastWaterEnabled: 'Water Reminders Enabled',
  toastWaterEnabledDesc: 'You will receive hydration reminders after Iftar and before Suhoor.',
  toastWaterDisabled: 'Water Reminders Disabled',
  toastWaterDisabledDesc: 'Water reminders have been turned off.',
  charity: 'Charity',
  currencyPickerSubtitle: 'Ramadan Charity, Zakat & Fidya standard',
  totalGivenInCurrency: (code) => `total given (${code})`,
  customAmountPlaceholder: 'Custom amount',
  addCustomBtn: 'Add',
  toastCharityAdded: (formatted) => `Charity added: ${formatted}`,
  toastCharityDesc: 'May Allah accept and multiply your reward!',
  goodDeeds: 'Good Deeds',
  thisRamadan: 'this Ramadan',
  addDeedBtn: '+ Add Deed',
  toastGoodDeed: 'Good deed recorded!',
  toastGoodDeedDesc: 'Every good deed is multiplied in Ramadan!',
  quranReading: 'Quran Reading',
  juzProgress: (juz) => `Juz ${juz}/30`,
  pagesReadCount: (count) =>
    count === 1 ? '1 page read (of 604)' : `${count} pages read (of 604)`,
  dailyGoalDesc: (goal, recommended) =>
    `Daily goal: ${goal} pages (${recommended} pages/day to complete Khatmah)`,
  syncedWithQuranProgress: 'Synced with Global Quran Progress',
  ramadanProgressSummary: 'Ramadan Progress',
  fastingLabel: 'Fasting',
  tarawihLabel: 'Tarawih',
  quranLabel: 'Quran',
  goodDeedsLabel: 'Good Deeds',
  hadithQuote:
    '"Whoever fasts Ramadan out of faith and hope for reward, their past sins will be forgiven."',
  hadithAttribution: '— Prophet Muhammad ﷺ (Sahih al-Bukhari)',
  ramadanCalendar: 'Ramadan Calendar',
  weekdayShort: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  nextEventSuhoor: 'Suhoor Ends',
  nextEventIftar: 'Iftar Time',
  inCountdown: (countdown) => `in ${countdown}`,
  resetTrackerBtn: 'Reset Ramadan Tracker',
  resetModalTitle: 'Reset Ramadan Tracker?',
  resetModalDesc:
    'This resets your charity totals, good deeds counter, and Ramadan session trackers to 0 while keeping your chosen currency.',
  resetModalCancel: 'Cancel',
  resetModalConfirm: 'Reset Totals',
  toastResetDone: 'Ramadan tracker reset cleanly',
  huffazCardTitle: 'Huffaz Taraweeh Revision →',
  huffazCardSub: '30-Juz Daur matrix, Mutashabihat & night log',
  huffazCardAction: 'Open Hub',
};

const UR_STRINGS: RamadanModeStrings = {
  pageTitle: 'رمضان موڈ',
  mubarakSubtitle: 'رمضان مبارک',
  dayOf30Pill: (day, hijriYear) => `دن ${day} · رمضان ${hijriYear}`,
  preRamadanPill: (daysLeft, monthYear) =>
    monthYear ? `${daysLeft} دن باقی · ${monthYear}` : `${daysLeft} دن باقی`,
  ramadanActive: 'ماہِ رمضان جاری ہے',
  dayXof30: (day) => `30 میں سے دن ${day}`,
  ramadanNotStarted: 'رمضان المبارک کی تیاری',
  startsInBanner: (days, monthYear) =>
    monthYear ? `${days} دن بعد آغاز · ${monthYear}` : `${days} دن بعد آغاز`,
  currentDatePrefix: 'آج',
  previewStartChip: (startDateLabel, hijriYear) =>
    `آغاز ${startDateLabel} · 1 رمضان ${hijriYear} ھ`,
  eidCountdown: 'عید الفطر کا شمار',
  daysUntilEid: (days) => `عید الفطر میں ${days} دن باقی`,
  prepareForEid: 'عید کی مبارک تیاری کریں!',
  locationPrefix: 'مقام',
  suhoorEnds: 'اختتامِ سحری',
  iftarTime: 'وقتِ افطار',
  precautionLabel: 'احتیاط',
  precaution10m: '10 منٹ',
  precaution0m: '0 منٹ',
  fastingDuration: 'روزے کا دورانیہ',
  hijriDate: 'ہجری تاریخ',
  dataSource: 'ذریعہ اوقات',
  sourceAladhanSynced: 'ہم آہنگ اوقات',
  sourceOfflineEngine: 'آف لائن فلکی حساب',
  sourceIslamicApi: 'اسلامی اے پی آئی',
  refreshTimes: 'رمضان کے اوقات تازہ کریں',
  updatingTimes: 'اوقات اپڈیٹ ہو رہے ہیں...',
  fastingProgress: 'روزوں کی پیش رفت',
  daysRatio: (count) => `${count}/30 دن`,
  syncedWithJournal: 'عبادات اور روزہ جرنل سے مربوط',
  todayFastedBtn: 'آج کا روزہ رکھا ✓',
  markTodayFastedBtn: 'آج کا روزہ درج کریں',
  toastFastMarked: 'آج کا روزہ محفوظ ہو گیا! رمضان مبارک!',
  toastFastUnmarked: 'آج کا روزہ ہٹا دیا گیا',
  dailyDua: 'آج کی دعا',
  dailyHadith: 'آج کی حدیث',
  transliterationLabel: 'تلفظ:',
  translationLabel: 'ترجمہ:',
  referenceLabel: 'حوالہ:',
  englishLabel: 'ترجمہ:',
  sourceLabel: 'ماخذ:',
  gradeLabel: 'درجہ:',
  tarawihPrayers: 'نمازِ تراویح',
  nightsRatio: (count) => `${count}/30 راتیں`,
  tonightTarawihDone: 'آج کی تراویح ادا ہو گئی ✓',
  markTonightTarawih: 'آج کی تراویح درج کریں',
  toastTarawihMarked: 'نمازِ تراویح درج ہو گئی! اللہ قبول فرمائے!',
  toastTarawihUnmarked: 'نمازِ تراویح کا اندراج ہٹا دیا گیا',
  waterReminders: 'پانی کی یاددہانی',
  afterIftarHeading: 'افطار کے بعد:',
  waterAfterList: [
    '• 15 منٹ — افطار کے بعد پہلا گلاس پانی',
    '• 30 منٹ — جسم میں پانی کی کمی نہ ہونے دیں',
    '• 45 منٹ — وقفے وقفے سے پانی پیتے رہیں',
    '• 60 منٹ — افطار کے ایک گھنٹے بعد پانی',
    '• 90 منٹ — تازہ دم رہنے کے لیے پانی پئیں',
    '• 120 منٹ — پانی پینے کا اہم وقت',
    '• 150 منٹ — توانائی بحال رکھنے کے لیے پانی',
    '• 180 منٹ — سحری کی تیاری سے قبل آخری یاددہانی',
  ],
  beforeSuhoorHeading: 'سحری سے پہلے:',
  waterBeforeNote: '• اختتامِ سحری سے 10 منٹ پہلے — روزے سے قبل آخری بار پانی پئیں',
  waterHelpText: 'افطار سے سحری کے درمیان مناسب ہائیڈریشن برقرار رکھنے میں مددگار۔',
  toastWaterEnabled: 'پانی کی یاددہانی فعال ہو گئی',
  toastWaterEnabledDesc: 'آپ کو افطار کے بعد اور سحری سے پہلے یاددہانیاں ملیں گی۔',
  toastWaterDisabled: 'پانی کی یاددہانی بند کر دی گئی',
  toastWaterDisabledDesc: 'پانی کی یاددہانیاں بند کر دی گئی ہیں۔',
  charity: 'صدقہ و خیرات',
  currencyPickerSubtitle: 'صدقہ، زکوٰۃ اور فدیہ کے لیے مشترکہ کرنسی',
  totalGivenInCurrency: (code) => `کل صدقہ (${code})`,
  customAmountPlaceholder: 'اپنی رقم درج کریں',
  addCustomBtn: 'شامل کریں',
  toastCharityAdded: (formatted) => `صدقہ درج کیا گیا: ${formatted}`,
  toastCharityDesc: 'اللہ آپ کے صدقہ کو قبول فرمائے اور برکت عطا کرے!',
  goodDeeds: 'نیک اعمال',
  thisRamadan: 'اس رمضان',
  addDeedBtn: '+ نیکی درج کریں',
  toastGoodDeed: 'نیکی محفوظ ہو گئی!',
  toastGoodDeedDesc: 'رمضان میں ہر نیکی کا اجر کئی گنا بڑھا دیا جاتا ہے!',
  quranReading: 'تلاوتِ قرآن',
  juzProgress: (juz) => `پارہ ${juz}/30`,
  pagesReadCount: (count) =>
    count === 1 ? '1 صفحہ تلاوت (کل 604)' : `${count} صفحات تلاوت (کل 604)`,
  dailyGoalDesc: (goal, recommended) =>
    `روزانہ ہدف: ${goal} صفحات (مکمل ختم کے لیے روزانہ ${recommended} صفحات)`,
  syncedWithQuranProgress: 'مجموعی قرآن پیش رفت سے مربوط',
  ramadanProgressSummary: 'رمضان کی مجموعی کارکردگی',
  fastingLabel: 'روزے',
  tarawihLabel: 'تراویح',
  quranLabel: 'تلاوت',
  goodDeedsLabel: 'نیکیاں',
  hadithQuote:
    '"جس نے ایمان اور ثواب کی نیت سے رمضان کے روزے رکھے، اس کے پچھلے گناہ معاف کر دیے جائیں گے۔"',
  hadithAttribution: '— رسول اللہ ﷺ (صحیح بخاری)',
  ramadanCalendar: 'رمضان کیلنڈر',
  weekdayShort: ['اتوار', 'پیر', 'منگل', 'بدھ', 'جمعرات', 'جمعہ', 'ہفتہ'],
  nextEventSuhoor: 'اختتامِ سحری',
  nextEventIftar: 'وقتِ افطار',
  inCountdown: (countdown) => `${countdown} باقی`,
  resetTrackerBtn: 'رمضان ٹریکر ری سیٹ کریں',
  resetModalTitle: 'رمضان ٹریکر ری سیٹ کریں؟',
  resetModalDesc:
    'اس سے آپ کا صدقہ، نیک اعمال اور رمضان سیشن کا ریکارڈ صفر ہو جائے گا جبکہ منتخب کرنسی برقرار رہے گی۔',
  resetModalCancel: 'منسوخ کریں',
  resetModalConfirm: 'ری سیٹ کریں',
  toastResetDone: 'رمضان ٹریکر کامیابی سے ری سیٹ ہو گیا',
  huffazCardTitle: 'حفاظِ تراویح مراجعت ←',
  huffazCardSub: '۳۰ پاروں کا دور، متشابہات اور تراویح موقف ریکارڈ',
  huffazCardAction: 'حب کھولیں',
};

export function getRamadanStrings(lang: ContentLang | string): RamadanModeStrings {
  return lang === 'ur' ? UR_STRINGS : EN_STRINGS;
}
