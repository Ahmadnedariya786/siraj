// Siraj — Worship & Fasting Journal Localization
// en, ar, ur, bn, ru, fr

import type { LanguageCode } from './language-config';

export interface WorshipJournalStrings {
  pageTitle: string;
  streak: string;
  day: string;
  days: string;
  ontimeSalah: string;
  sunnah: string;
  rawatibThisMo: string;
  fasted: string;
  thisMonth: string;
  qazaOwed: string;
  clearZero: string;
  left: string;
  pendingMakeup: string;
  heatmapTitle: string;
  tapCellToEdit: string;
  fastedDay: string;
  less: string;
  today: string;
  backToToday: string;
  offlineTimes: string;
  sunnahLabel: string;
  statusOnTime: string;
  statusLate: string;
  statusMissed: string;
  statusMakeup: string;
  nightWorship: string;
  witrPrayedDone: string;
  witrPrayed: string;
  rakats: string;
  qiyam: string;
  fastingJournal: string;
  suhoor: string;
  iftaar: string;
  catSunnah: string;
  catRamadan: string;
  catQaza: string;
  catNafl: string;
  markFasted: string;
  fastKept: string;
  weekdays: [string, string, string, string]; // M, W, F, S
}

const WORSHIP_DICTIONARIES: Record<LanguageCode, WorshipJournalStrings> = {
  en: {
    pageTitle: 'Worship & Fasting Journal',
    streak: 'Streak',
    day: 'Day',
    days: 'Days',
    ontimeSalah: 'On-time Salah',
    sunnah: 'Sunnah',
    rawatibThisMo: 'Rawatib this mo.',
    fasted: 'Fasted',
    thisMonth: 'This month',
    qazaOwed: 'Qaza Owed',
    clearZero: '0 • Clear',
    left: 'Left',
    pendingMakeup: 'Pending makeup',
    heatmapTitle: '3-Month Consistency Heatmap',
    tapCellToEdit: 'Tap cell to edit',
    fastedDay: 'Fasted day',
    less: 'Less',
    today: 'Today',
    backToToday: 'Back to today',
    offlineTimes: 'offline times',
    sunnahLabel: 'Sunnah',
    statusOnTime: 'On time',
    statusLate: 'Late',
    statusMissed: 'Missed',
    statusMakeup: 'Make-up',
    nightWorship: 'Night Worship (Qiyam & Witr)',
    witrPrayedDone: 'Witr Prayed ✓',
    witrPrayed: 'Witr Prayed',
    rakats: "Rak'ats",
    qiyam: 'Qiyam',
    fastingJournal: 'Fasting Journal',
    suhoor: 'Suhoor (Fajr/Imsak)',
    iftaar: 'Iftaar (Maghrib)',
    catSunnah: 'Sunnah',
    catRamadan: 'Ramadan',
    catQaza: 'Qaza',
    catNafl: 'Nafl',
    markFasted: 'Mark as Fasted Today',
    fastKept: '✓ Fast Kept — BarakAllahu Feek',
    weekdays: ['M', 'W', 'F', 'S'],
  },
  ar: {
    pageTitle: 'سجل العبادة والصيام',
    streak: 'التتابع',
    day: 'يوم',
    days: 'أيام',
    ontimeSalah: 'صلاة في وقتها',
    sunnah: 'السنن',
    rawatibThisMo: 'الرواتب هذا الشهر',
    fasted: 'صيام',
    thisMonth: 'هذا الشهر',
    qazaOwed: 'قضاء واجب',
    clearZero: '٠ • تام',
    left: 'متبقي',
    pendingMakeup: 'قضاء قيد الانتظار',
    heatmapTitle: 'مخطط الثبات لـ ٣ أشهر',
    tapCellToEdit: 'المس للتعديل',
    fastedDay: 'يوم صيام',
    less: 'أقل',
    today: 'اليوم',
    backToToday: 'العودة لليوم',
    offlineTimes: 'أوقات غير متصلة',
    sunnahLabel: 'سنّة',
    statusOnTime: 'في وقتها',
    statusLate: 'متأخرة',
    statusMissed: 'فائتة',
    statusMakeup: 'قضاء',
    nightWorship: 'قيام الليل والوتر',
    witrPrayedDone: 'صُلِّيَ الوتر ✓',
    witrPrayed: 'صلاة الوتر',
    rakats: 'ركعات',
    qiyam: 'قیام',
    fastingJournal: 'سجل الصيام',
    suhoor: 'السحور (الفجر/الإمساك)',
    iftaar: 'الإفطار (المغرب)',
    catSunnah: 'سنة',
    catRamadan: 'رمضان',
    catQaza: 'قضاء',
    catNafl: 'نفل',
    markFasted: 'تسجيل الصيام اليوم',
    fastKept: '✓ تم الصيام — بارك الله فيك',
    weekdays: ['اث', 'ار', 'جم', 'سب'],
  },
  ur: {
    pageTitle: 'عبادت اور روزوں کی ڈائری',
    streak: 'تسلسل',
    day: 'دن',
    days: 'دن',
    ontimeSalah: 'وقت پر نماز',
    sunnah: 'سنتیں',
    rawatibThisMo: 'رواتب اس ماہ',
    fasted: 'روزے',
    thisMonth: 'اس ماہ',
    qazaOwed: 'قضا واجب',
    clearZero: '۰ • مکمل',
    left: 'باقی',
    pendingMakeup: 'باقی نمازیں',
    heatmapTitle: '۳ ماہ کا مستقل تسلسل',
    tapCellToEdit: 'ترمیم کے لیے ٹیپ کریں',
    fastedDay: 'روزے کا دن',
    less: 'کم',
    today: 'آج',
    backToToday: 'آج پر جائیں',
    offlineTimes: 'آف لائن اوقات',
    sunnahLabel: 'سنت',
    statusOnTime: 'وقت پر',
    statusLate: 'قضا کے قریب',
    statusMissed: 'چھوٹی',
    statusMakeup: 'قضا ادا',
    nightWorship: 'قیام اللیل اور وتر',
    witrPrayedDone: 'وتر ادا ہوئے ✓',
    witrPrayed: 'وتر ادا کریں',
    rakats: 'رکعتیں',
    qiyam: 'قیام',
    fastingJournal: 'روزوں کی ڈائری',
    suhoor: 'سحری (فجر/امساک)',
    iftaar: 'افطار (مغرب)',
    catSunnah: 'سنت',
    catRamadan: 'رمضان',
    catQaza: 'قضا',
    catNafl: 'نفل',
    markFasted: 'آج روزہ درج کریں',
    fastKept: '✓ روزہ مکمل — بارک اللہ فیک',
    weekdays: ['پ', 'ب', 'ج', 'ہ'],
  },
  bn: {
    pageTitle: 'ইবাদত ও রোজার জার্নাল',
    streak: 'ধারাবাহিকতা',
    day: 'দিন',
    days: 'দিন',
    ontimeSalah: 'সময়মতো সালাত',
    sunnah: 'সুন্নাহ',
    rawatibThisMo: 'এই মাসে রাওয়াতীব',
    fasted: 'রোজা',
    thisMonth: 'এই মাসে',
    qazaOwed: 'কাজ়া বাকি',
    clearZero: '০ • সম্পন্ন',
    left: 'বাকি',
    pendingMakeup: 'অনাদায়ী কাজ়া',
    heatmapTitle: '৩ মাসের ধারাবাহিকতা চার্ট',
    tapCellToEdit: 'সম্পাদনা করতে ট্যাপ করুন',
    fastedDay: 'রোজার দিন',
    less: 'কম',
    today: 'আজ',
    backToToday: 'আজকের দিনে ফিরুন',
    offlineTimes: 'অফলাইন সময়',
    sunnahLabel: 'সুন্নাহ',
    statusOnTime: 'সময়মতো',
    statusLate: 'দেরিতে',
    statusMissed: 'মিস হয়েছে',
    statusMakeup: 'কাজ়া আদায়',
    nightWorship: 'কিয়ামুল লাইল ও বিতর',
    witrPrayedDone: 'বিতর আদায় হয়েছে ✓',
    witrPrayed: 'বিতর পড়ুন',
    rakats: 'রাকাআত',
    qiyam: 'কিয়াম',
    fastingJournal: 'রোজার জার্নাল',
    suhoor: 'সেহরি (ফজর/ইমসাক)',
    iftaar: 'ইফতার (মাগরিব)',
    catSunnah: 'সুন্নাহ',
    catRamadan: 'রমজান',
    catQaza: 'কাজ়া',
    catNafl: 'নফল',
    markFasted: 'আজ রোজা চিহ্নিত করুন',
    fastKept: '✓ রোজা রাখা হয়েছে — বারাকাল্লাহু ফিক',
    weekdays: ['সো', 'বু', 'শু', 'র'],
  },
  ru: {
    pageTitle: 'Дневник поклонения и поста',
    streak: 'Серия',
    day: 'день',
    days: 'дней',
    ontimeSalah: 'Намаз вовремя',
    sunnah: 'Сунна',
    rawatibThisMo: 'Сунна в этом мес.',
    fasted: 'Пост',
    thisMonth: 'В этом месяце',
    qazaOwed: 'Долг каза',
    clearZero: '0 • Выполнено',
    left: 'осталось',
    pendingMakeup: 'Осталось возместить',
    heatmapTitle: 'Карта регулярности за 3 месяца',
    tapCellToEdit: 'Нажмите для изменения',
    fastedDay: 'День поста',
    less: 'Меньше',
    today: 'Сегодня',
    backToToday: 'Вернуться к сегодня',
    offlineTimes: 'офлайн расписание',
    sunnahLabel: 'Сунна',
    statusOnTime: 'Вовремя',
    statusLate: 'Поздно',
    statusMissed: 'Пропущено',
    statusMakeup: 'Каза',
    nightWorship: 'Ночное поклонение (Киям и Витр)',
    witrPrayedDone: 'Витр прочитан ✓',
    witrPrayed: 'Прочитать витр',
    rakats: 'Ракаатов',
    qiyam: 'Киям',
    fastingJournal: 'Дневник поста',
    suhoor: 'Сухур (Фаджр/Имсак)',
    iftaar: 'Ифтар (Магриб)',
    catSunnah: 'Сунна',
    catRamadan: 'Рамадан',
    catQaza: 'Каза',
    catNafl: 'Нафль',
    markFasted: 'Отметить пост сегодня',
    fastKept: '✓ Пост соблюден — Баракаллаху фик',
    weekdays: ['П', 'С', 'П', 'В'],
  },
  fr: {
    pageTitle: 'Journal d’Adoration & de Jeûne',
    streak: 'Série',
    day: 'Jour',
    days: 'Jours',
    ontimeSalah: 'Prières à l’heure',
    sunnah: 'Sunnah',
    rawatibThisMo: 'Rawatib ce mois',
    fasted: 'Jeûne',
    thisMonth: 'Ce mois-ci',
    qazaOwed: 'Qaza dus',
    clearZero: '0 • Acquitté',
    left: 'Restants',
    pendingMakeup: 'Rattrapages en attente',
    heatmapTitle: 'Tableau de Régularité sur 3 Mois',
    tapCellToEdit: 'Touchez pour modifier',
    fastedDay: 'Jour de jeûne',
    less: 'Moins',
    today: 'Aujourd’hui',
    backToToday: 'Retour à aujourd’hui',
    offlineTimes: 'horaires hors ligne',
    sunnahLabel: 'Sunnah',
    statusOnTime: 'À l’heure',
    statusLate: 'En retard',
    statusMissed: 'Manquée',
    statusMakeup: 'Rattrapée',
    nightWorship: 'Prière Nocturne (Qiyam & Witr)',
    witrPrayedDone: 'Witr accompli ✓',
    witrPrayed: 'Prier le Witr',
    rakats: 'Rak’ats',
    qiyam: 'Qiyam',
    fastingJournal: 'Journal de Jeûne',
    suhoor: 'Souhour (Fajr/Imsak)',
    iftaar: 'Iftar (Maghrib)',
    catSunnah: 'Sunnah',
    catRamadan: 'Ramadan',
    catQaza: 'Qaza',
    catNafl: 'Nafl',
    markFasted: 'Marquer le jeûne aujourd’hui',
    fastKept: '✓ Jeûne accompli — BarakAllahu Feek',
    weekdays: ['L', 'M', 'V', 'D'],
  },
};

export function getWorshipJournalStrings(lang?: LanguageCode | string): WorshipJournalStrings {
  const code = (lang || 'en').toLowerCase().slice(0, 2) as LanguageCode;
  return WORSHIP_DICTIONARIES[code] || WORSHIP_DICTIONARIES.en;
}
