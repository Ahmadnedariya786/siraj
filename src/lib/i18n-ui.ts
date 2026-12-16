/**
 * Siraj — Centralized Multi-Language UI Strings
 * Single source of truth for Home, Services, Settings, Qibla, and Quran chrome.
 * Supports: en, ar, ur, bn, ru, fr with graceful English fallback.
 */

import type { LanguageCode } from './language-config';

export interface AppUIStrings {
  // Navigation & Settings Hub
  settings: string;
  settingsSubtitle: string;
  performanceOptimized: string;
  islamicMobileExp: string;
  heroDesc: string;
  podTheme: string;
  podClock: string;
  podPersonalData: string;
  podLocal: string;
  privacyNotice: string;

  // Settings Group Badges & Headers
  appearanceGroup: string;
  badgeDisplay: string;
  prayerGroup: string;
  badgeSpiritual: string;
  dataGroup: string;
  badgeSystem: string;
  trustGroup: string;
  badgeNoor: string;
  badgeSiraj?: string;

  // 12 Settings Row Titles & Subtitles
  themeAndAppearance: string;
  themeAndAppearanceSub: string;
  homeWidgets: string;
  homeWidgetsSub: string;
  clockStyle: string;
  clockStyleSub: string;
  hapticFeedback: string;
  hapticFeedbackSub: string;
  personalInformation: string;
  personalInformationSub: string;
  zakatCalculator: string;
  zakatCalculatorSub: string;
  prayerCalculation: string;
  prayerCalculationSub: string;
  prayerNotifications: string;
  prayerNotificationsSub: string;
  adhanAndSounds: string;
  adhanAndSoundsSub: string;
  backupAndRestore: string;
  backupAndRestoreSub: string;
  storageAndCache: string;
  storageAndCacheSub: string;
  privacyAndSecurity: string;
  privacyAndSecuritySub: string;
  aboutSiraj: string;
  aboutSirajSub: string;
  contactAndFeedback: string;
  contactAndFeedbackSub: string;

  // Subpage Headers
  appearanceSubpageTitle: string;
  appearanceSubpageSubtitle: string;
  language: string;

  // Services Hub
  services: string;
  islamicHub: string;
  discoverResources: string;
  servicesSubtitle: string;
  searchServices: string;
  catWorship: string;
  catAudio: string;
  catLive: string;
  catKnowledge: string;
  catWellness: string;
  catTools: string;
  explore: string;

  // Service Card Titles & Subtitles
  salahTracker: string;
  salahTrackerSub: string;
  qazaTracker: string;
  qazaTrackerSub: string;
  quranAudio: string;
  quranAudioSub: string;
  nasheeds: string;
  nasheedsSub: string;
  liveMecca: string;
  liveMeccaSub: string;
  hadith: string;
  hadithSub: string;
  seerah: string;
  seerahSub: string;
  prophets: string;
  prophetsSub: string;
  radio: string;
  radioSub: string;
  habits: string;
  habitsSub: string;
  duas: string;
  duasSub: string;
  noorCycle: string;
  noorCycleSub: string;
  remedies: string;
  remediesSub: string;
  tasbih: string;
  tasbihSub: string;
  namesOfAllah: string;
  namesOfAllahSub: string;
  quiz: string;
  quizSub: string;
  zakat: string;
  zakatSub: string;
  calendar: string;
  calendarSub: string;
  ebooks: string;
  ebooksSub: string;
  tafsir: string;
  tafsirSub: string;
  fitranaCalc: string;
  fitranaCalcSub: string;
  eidChecklist: string;
  eidChecklistSub: string;
  ramadanMode: string;
  ramadanModeSub: string;
  huffazTaraweeh: string;
  huffazTaraweehSub: string;

  // Home Dashboard & Prayers
  prayerTimes: string;
  changeCity: string;
  setCity: string;
  next: string;
  inPrefix: string;
  dueNow: string;
  suhoor: string;
  iftaar: string;
  today: string;
  tomorrow: string;
  yesterday: string;
  backToToday: string;
  monthlyTimetable: string;
  monthlyTimetableSub: string;
  shareOrPrint: string;
  remainingSuffix: string;
  afterPrefix: string;
  view: string;
  nobleQuran: string;
  dailyAyah: string;
  readSurah: string;
  allSurahs: string;
  dailyWisdom: string;
  dailyHadith: string;
  readMore: string;
  showLess: string;
  bookmarks: string;
  moreHadith: string;
  dailySalah: string;
  journal: string;
  sunnah: string;
  fastLog: string;
  fastKept: string;
  weeklyProgress: string;
  prayersThisWeek: string;
  past7Days: string;
  quranProgress: string;
  completed: string;
  surahsCompleted: string;
  pagesRead: string;
  totalAyahs: string;
  startQuranJourney: string;
  continueReading: string;
  viewDetails: string;
  qazaPrayers: string;
  toMakeUp: string;
  pending: string;
  done: string;
  tapMinusOne: string;

  // Prayer Names
  fajr: string;
  sunrise: string;
  dhuhr: string;
  jummah: string;
  asr: string;
  maghrib: string;
  isha: string;

  // Qibla Screen
  qibla: string;
  qiblaDirection: string;
  tapEnableCompass: string;
  compassSensorOffline: string;
  compassSignal: string;
  alignedWithQibla: string;
  turnPrefix: string;
  left: string;
  right: string;
  distanceToBaitullah: string;
  road: string;
  flight: string;
  you: string;
  makkah: string;
  theJourneyEstimate: string;
  roadEstimate: (hours: number) => string;
  flightEstimate: (hours: number) => string;
  currentHeading: string;
  phoneAzimuth: string;
  compassPaused: string;
  standby: string;
  qiblaOffset: string;
  sensorIdle: string;
  turnDeviceToAlign: string;
  perfectlyAligned: string;
  locked: string;
  enableLiveCompass: string;
  pauseLiveCompass: string;
  startingCompass: string;
  qiblaCalibrationTip: string;

  // Quran
  verseOfTheDay: string;
  readInSurah: string;
  resume: string;
  khatmah: string;
  tilawah: string;
}

const UI_DICTIONARIES: Record<LanguageCode, AppUIStrings> = {
  en: {
    settings: 'Settings',
    settingsSubtitle: 'Siraj • Mobile Control Hub',
    performanceOptimized: 'Performance Optimized',
    islamicMobileExp: 'Islamic Mobile Experience',
    heroDesc: 'Configure prayer alerts, themes, and notifications with zero lag.',
    podTheme: 'Theme',
    podClock: 'Clock',
    podPersonalData: 'Personal Data',
    podLocal: '100% Local',
    privacyNotice: '100% Private • Local Data Security',
    appearanceGroup: 'Appearance & Personalization',
    badgeDisplay: 'Display',
    prayerGroup: 'Prayer & Adhan',
    badgeSpiritual: 'Spiritual',
    dataGroup: 'Data & Storage',
    badgeSystem: 'System',
    trustGroup: 'Trust & Identity',
    badgeNoor: 'Siraj',
    badgeSiraj: 'Siraj',
    themeAndAppearance: 'App Themes',
    themeAndAppearanceSub: '8 royal themes',
    homeWidgets: 'Home Screen Widgets',
    homeWidgetsSub: 'Customize opacity, colors & layout',
    clockStyle: 'Clock Style',
    clockStyleSub: '6 watch faces',
    hapticFeedback: 'Haptic Feedback',
    hapticFeedbackSub: 'Vibration & pulse intensity',
    personalInformation: 'Zakat & Nisab',
    personalInformationSub: 'Live Gold/Silver rates & 2.5% Zakat calculator',
    zakatCalculator: 'Zakat & Nisab',
    zakatCalculatorSub: 'Live Gold/Silver rates & 2.5% Zakat calculator',
    prayerCalculation: 'Prayer Calculation',
    prayerCalculationSub: 'Angles, Madhab & Hijri offset',
    prayerNotifications: 'Prayer Notifications',
    prayerNotificationsSub: 'Daily reminders & Sunnah alerts',
    adhanAndSounds: 'Adhan & Sounds',
    adhanAndSoundsSub: 'Muadhin voices & custom MP3s',
    backupAndRestore: 'Backup & Restore',
    backupAndRestoreSub: 'Auto-backup & JSON file export',
    storageAndCache: 'Storage & Cache',
    storageAndCacheSub: 'Cached media & data',
    privacyAndSecurity: 'Privacy & Security',
    privacyAndSecuritySub: '100% local data & app permissions',
    aboutSiraj: 'About Siraj',
    aboutSirajSub: 'Version 3.1.0, changelog & updates',
    contactAndFeedback: 'Contact & Feedback',
    contactAndFeedbackSub: "We'd love to hear from you",
    appearanceSubpageTitle: 'Theme & Appearance',
    appearanceSubpageSubtitle: 'Display, animations & splash settings',
    language: 'Language',

    services: 'Services',
    islamicHub: 'Islamic Hub',
    discoverResources: 'Discover Resources',
    servicesSubtitle: 'Complete spiritual companion tools for prayer, knowledge, and daily Sunnah.',
    searchServices: 'Search {count} Islamic tools...',
    catWorship: 'Worship',
    catAudio: 'Audio',
    catLive: 'Live',
    catKnowledge: 'Knowledge',
    catWellness: 'Wellness',
    catTools: 'Tools',
    explore: 'Explore',

    salahTracker: 'Salah Tracker',
    salahTrackerSub: 'Worship & fasting journal',
    qazaTracker: 'Qaza Tracker',
    qazaTrackerSub: 'Missed prayer makeup',
    quranAudio: 'Quran Audio',
    quranAudioSub: '299 reciters (MP3Quran) • HD',
    nasheeds: 'Nasheeds',
    nasheedsSub: 'Vocals-only Islamic nasheeds',
    liveMecca: 'Live Mecca',
    liveMeccaSub: '24/7 Makkah & Madinah',
    hadith: 'Hadith',
    hadithSub: '16 authentic books',
    seerah: 'Seerah',
    seerahSub: 'Prophetic biography',
    prophets: 'Prophets',
    prophetsSub: '24 Quranic stories',
    radio: 'Radio',
    radioSub: '24/7 live stations',
    habits: 'Habits',
    habitsSub: 'Daily Sunnah deeds',
    duas: 'Duas',
    duasSub: '80 authentic duas',
    noorCycle: 'Noor Cycle',
    noorCycleSub: 'Menstrual & worship guidance',
    remedies: 'Remedies',
    remediesSub: 'Mood-based healing',
    tasbih: 'Tasbih',
    tasbihSub: 'Tactile dhikr counter',
    namesOfAllah: 'Names',
    namesOfAllahSub: "99 Asma'ul Husna",
    quiz: 'Quiz',
    quizSub: 'Islamic knowledge quiz',
    zakat: 'Zakat',
    zakatSub: 'Nisab & wealth calc',
    calendar: 'Calendar',
    calendarSub: 'Hijri dates & events',
    ebooks: 'E-Books',
    ebooksSub: 'Islamic book library',
    tafsir: 'Tafsir',
    tafsirSub: 'Ayah commentary',
    fitranaCalc: 'Fitrana Calc',
    fitranaCalcSub: 'Ramadan charity calculation',
    eidChecklist: 'Eid Checklist',
    eidChecklistSub: 'Sunnahs & preparation guide',
    ramadanMode: 'Ramadan Mode',
    ramadanModeSub: 'Fasting tracker, Suhoor & Iftar, Quran',
    huffazTaraweeh: 'Huffaz Taraweeh',
    huffazTaraweehSub: '30-Juz Daur & Taraweeh revision',

    prayerTimes: 'Prayer Times',
    changeCity: 'Change City',
    setCity: 'Set City',
    next: 'NEXT',
    inPrefix: 'In',
    dueNow: 'due now',
    suhoor: 'Suhoor',
    iftaar: 'Iftaar',
    today: 'Today',
    tomorrow: 'Tomorrow',
    yesterday: 'Yesterday',
    backToToday: 'Back to today',
    monthlyTimetable: 'Monthly Prayer Timetable',
    monthlyTimetableSub: 'Share image or print A4 PDF',
    view: 'View',
    nobleQuran: 'Noble Quran',
    dailyAyah: 'Daily Ayah',
    readSurah: 'Read Surah',
    allSurahs: 'All Surahs',
    dailyWisdom: 'Daily Wisdom',
    dailyHadith: 'Daily Hadith',
    readMore: 'Read More',
    showLess: 'Show Less',
    bookmarks: 'Bookmarks',
    moreHadith: 'More Hadith',
    dailySalah: 'Daily Salah',
    journal: 'Journal',
    sunnah: 'Sunnah',
    fastLog: 'Fast • Log',
    fastKept: 'Fast Kept ✓',
    weeklyProgress: 'Weekly Progress',
    prayersThisWeek: 'prayers this week',
    past7Days: 'Past 7 Days',
    quranProgress: 'Quran Progress',
    completed: 'Completed',
    surahsCompleted: 'Surahs Completed',
    pagesRead: 'Pages Read',
    totalAyahs: 'TOTAL AYAHS',
    startQuranJourney: 'Start your Quran journey today!',
    continueReading: 'Continue Reading',
    viewDetails: 'View Details',
    qazaPrayers: 'Qaza Prayers',
    toMakeUp: 'to make up',
    pending: 'pending',
    done: 'done',
    tapMinusOne: 'tap -1',

    fajr: 'Fajr',
    sunrise: 'Sunrise',
    dhuhr: 'Dhuhr',
    jummah: 'Jummah',
    asr: 'Asr',
    maghrib: 'Maghrib',
    isha: 'Isha',

    qibla: 'Qibla',
    qiblaDirection: 'Qibla Direction',
    tapEnableCompass: 'Tap Enable Live Compass below',
    compassSensorOffline: 'Compass sensor offline',
    compassSignal: 'Compass signal',
    alignedWithQibla: '✓ Aligned with Qibla (Baitullah)',
    turnPrefix: 'Turn',
    left: 'Left',
    right: 'Right',
    distanceToBaitullah: 'Distance to Baitullah',
    road: 'Road',
    flight: 'Flight',
    you: 'You',
    makkah: 'Makkah',
    theJourneyEstimate: 'The Journey Estimate',
    roadEstimate: (hours) => `A spiritual road journey would take approx. ${hours} hours of driving via regional highways.`,
    flightEstimate: (hours) => `A direct flight would take approx. ${hours} hours to King Abdulaziz International Airport (JED).`,
    currentHeading: 'Current Heading',
    phoneAzimuth: 'Phone Azimuth',
    compassPaused: 'Compass Paused',
    standby: 'Standby',
    qiblaOffset: 'Qibla Offset',
    sensorIdle: 'Sensor Idle',
    turnDeviceToAlign: 'Turn device to align',
    perfectlyAligned: '✓ Perfectly Aligned',
    locked: 'Locked',
    enableLiveCompass: 'Enable Live Compass',
    pauseLiveCompass: 'Pause Live Compass',
    startingCompass: 'Starting Compass...',
    qiblaCalibrationTip: 'Tip: Keep your phone flat away from metal/magnetic cases and move it in a figure-8 motion to calibrate the compass sensor.',

    verseOfTheDay: 'Verse of the Day',
    readInSurah: 'Read in Surah',
    resume: 'Resume',
    khatmah: 'Khatmah',
    tilawah: 'Tilawah',
  },

  ar: {
    settings: 'الإعدادات',
    settingsSubtitle: 'سِراج • مركز التحكم',
    performanceOptimized: 'أداء فائق السرعة',
    islamicMobileExp: 'تجربة إسلامية متكاملة',
    heroDesc: 'اضبط تنبيهات الصلاة، الثيمات، والإشعارات بسلاسة تامة.',
    podTheme: 'المظهر',
    podClock: 'الساعة',
    podPersonalData: 'البيانات الشخصية',
    podLocal: 'محلي 100%',
    privacyNotice: 'خصوصية 100% • أمان البيانات محلياً',
    appearanceGroup: 'المظهر والتخصيص',
    badgeDisplay: 'العرض',
    prayerGroup: 'الصلاة والأذان',
    badgeSpiritual: 'روحاني',
    dataGroup: 'البيانات والتخزين',
    badgeSystem: 'النظام',
    trustGroup: 'الأمان والهوية',
    badgeNoor: 'سِراج',
    badgeSiraj: 'سِراج',
    themeAndAppearance: 'المظهر والثيمات',
    themeAndAppearanceSub: '8 ثيمات إسلامية ملكية',
    homeWidgets: 'عناصر الشاشة الرئيسية',
    homeWidgetsSub: 'تخصيص الشفافية والألوان والتنسيق',
    clockStyle: 'نمط الساعة',
    clockStyleSub: '6 واجهات ساعات أنيقة',
    hapticFeedback: 'الاستجابة اللمسية',
    hapticFeedbackSub: 'شدة الاهتزاز والنبض',
    personalInformation: 'زكاة المال وحاسبة النصاب',
    personalInformationSub: 'أسعار الذهب والفضة المباشرة، زكاة 2.5٪ والنصاب الشرعي',
    zakatCalculator: 'زكاة المال وحاسبة النصاب',
    zakatCalculatorSub: 'أسعار الذهب والفضة المباشرة، زكاة 2.5٪ والنصاب الشرعي',
    prayerCalculation: 'حساب الصلاة',
    prayerCalculationSub: 'الزوايا، المذهب وتعديل الهجري',
    prayerNotifications: 'إشعارات الصلاة',
    prayerNotificationsSub: 'تذكيرات يومية وتنبيهات السنن',
    adhanAndSounds: 'الأذان والأصوات',
    adhanAndSoundsSub: 'أصوات المؤذنين وملفات MP3',
    backupAndRestore: 'النسخ الاحتياطي والاستعادة',
    backupAndRestoreSub: 'نسخ تلقائي وتصدير JSON',
    storageAndCache: 'التخزين والذاكرة المؤقتة',
    storageAndCacheSub: 'الوسائط والبيانات المخزنة',
    privacyAndSecurity: 'الخصوصية والأمان',
    privacyAndSecuritySub: 'بيانات محلية 100% وأذونات التطبيق',
    aboutSiraj: 'عن سِراج',
    aboutSirajSub: 'الإصدار 3.1.0، التحديثات والسجل',
    contactAndFeedback: 'التواصل والملاحظات',
    contactAndFeedbackSub: 'يسعدنا دائماً سماع رأيك',
    appearanceSubpageTitle: 'المظهر والثيمات',
    appearanceSubpageSubtitle: 'إعدادات العرض والحركات وشاشة البداية',
    language: 'اللغة',

    services: 'الخدمات',
    islamicHub: 'المركز الإسلامي',
    discoverResources: 'استكشف الموارد',
    servicesSubtitle: 'أدوات روحانية متكاملة للصلاة، المعرفة، وسنن اليوم والليلة.',
    searchServices: 'ابحث في {count} أداة إسلامية...',
    catWorship: 'العبادات',
    catAudio: 'الصوتيات',
    catLive: 'البث المباشر',
    catKnowledge: 'المعرفة',
    catWellness: 'الصحة والعافية',
    catTools: 'الأدوات',
    explore: 'استكشف',

    salahTracker: 'متتبع الصلاة',
    salahTrackerSub: 'سجل العبادة والصيام',
    qazaTracker: 'متتبع القضاء',
    qazaTrackerSub: 'قضاء الصلوات الفائتة',
    quranAudio: 'صوتيات القرآن',
    quranAudioSub: '299 قارئاً بجودة عالية',
    nasheeds: 'أناشيد إسلامية',
    nasheedsSub: 'أناشيد إسلامية بدون معازف',
    liveMecca: 'بث مكة المباشر',
    liveMeccaSub: 'مكة المكرمة والمدينة 24/7',
    hadith: 'الحديث الشريف',
    hadithSub: '16 كتاباً معتمداً',
    seerah: 'السيرة النبوية',
    seerahSub: 'سيرة خير الأنام',
    prophets: 'قصص الأنبياء',
    prophetsSub: '24 قصة قرآنية',
    radio: 'إذاعة القرآن',
    radioSub: 'محطات إذاعية مباشرة',
    habits: 'العادات اليومية',
    habitsSub: 'سنن وأعمال الخير',
    duas: 'الأدعية المأثورة',
    duasSub: '80 دعاءً مأثوراً',
    noorCycle: 'دورة نور',
    noorCycleSub: 'إرشادات العبادة والطهارة',
    remedies: 'الطب النبوي',
    remediesSub: 'شفاء وراحة للقلب',
    tasbih: 'المسبحة الإلكترونية',
    tasbihSub: 'عدّاد الذكر التفاعلي',
    namesOfAllah: 'أسماء الله الحسنى',
    namesOfAllahSub: '99 اسماً ومعانيها',
    quiz: 'المسابقة الإسلامية',
    quizSub: 'اختبر معلوماتك الدينية',
    zakat: 'حاسبة الزكاة',
    zakatSub: 'حساب النصاب والأموال',
    calendar: 'التقويم الهجري',
    calendarSub: 'التواريخ والمناسبات',
    ebooks: 'المكتبة الإسلامية',
    ebooksSub: 'كتب وكتيبات إسلامية',
    tafsir: 'تفسير القرآن',
    tafsirSub: 'بيان معاني الآيات',
    fitranaCalc: 'حاسبة الفطرة',
    fitranaCalcSub: 'حساب زكاة الفطر',
    eidChecklist: 'قائمة سنن العيد',
    eidChecklistSub: 'السنن والاستعداد للعيد',
    ramadanMode: 'وضع رمضان',
    ramadanModeSub: 'متابعة الصيام والسحور والإفطار والقرآن',
    huffazTaraweeh: 'مراجعة الحفّاظ للتراويح',
    huffazTaraweehSub: 'دور ٣٠ جزءاً وتتبع ليالي التراويح',

    prayerTimes: 'أوقات الصلاة',
    changeCity: 'تغيير المدينة',
    setCity: 'تحديد المدينة',
    next: 'القادمة',
    inPrefix: 'خلال',
    dueNow: 'حان الآن',
    suhoor: 'السحور',
    iftaar: 'الإفطار',
    today: 'اليوم',
    tomorrow: 'غداً',
    yesterday: 'أمس',
    backToToday: 'العودة لليوم',
    monthlyTimetable: 'جدول مواقيت الصلاة الشهري',
    monthlyTimetableSub: 'مشاركة صورة أو طباعة A4 PDF',
    view: 'عرض',
    nobleQuran: 'القرآن الكريم',
    dailyAyah: 'آية اليوم',
    readSurah: 'قراءة السورة',
    allSurahs: 'جميع السور',
    dailyWisdom: 'حكمة اليوم',
    dailyHadith: 'حديث اليوم',
    readMore: 'المزيد',
    showLess: 'أقل',
    bookmarks: 'المحفوظات',
    moreHadith: 'المزيد من الأحاديث',
    dailySalah: 'صلوات اليوم',
    journal: 'السجل',
    sunnah: 'السنن',
    fastLog: 'تسجيل الصيام',
    fastKept: 'تم الصيام ✓',
    weeklyProgress: 'التقدم الأسبوعي',
    prayersThisWeek: 'صلوات هذا الأسبوع',
    past7Days: 'آخر 7 أيام',
    quranProgress: 'ختم القرآن',
    completed: 'مكتمل',
    surahsCompleted: 'السور المكتملة',
    pagesRead: 'الصفحات المقروءة',
    totalAyahs: 'مجموع الآيات',
    startQuranJourney: 'ابدأ رحلتك مع القرآن اليوم!',
    continueReading: 'متابعة القراءة',
    viewDetails: 'عرض التفاصيل',
    qazaPrayers: 'الصلوات الفائتة',
    toMakeUp: 'للقضاء',
    pending: 'متبقية',
    done: 'تم',
    tapMinusOne: 'انقر -1',

    fajr: 'الفجر',
    sunrise: 'الشروق',
    dhuhr: 'الظهر',
    jummah: 'الجمعة',
    asr: 'العصر',
    maghrib: 'المغرب',
    isha: 'العشاء',

    qibla: 'القبلة',
    qiblaDirection: 'اتجاه القبلة',
    tapEnableCompass: 'اضغط لتفعيل البوصلة المباشرة',
    compassSensorOffline: 'حساس البوصلة غير نشط',
    compassSignal: 'إشارة البوصلة',
    alignedWithQibla: '✓ بمحاذاة القبلة (الكعبة المشرفة)',
    turnPrefix: 'استدر',
    left: 'يساراً',
    right: 'يميناً',
    distanceToBaitullah: 'المسافة إلى بيت الله الحرام',
    road: 'براً',
    flight: 'جواً',
    you: 'أنت',
    makkah: 'مكة المكرمة',
    theJourneyEstimate: 'تقدير مسافة الرحلة',
    roadEstimate: (hours) => `تستغرق الرحلة البرية حوالي ${hours} ساعة عبر الطرق السريعة.`,
    flightEstimate: (hours) => `تستغرق الرحلة الجوية المباشرة حوالي ${hours} ساعة إلى مطار الملك عبدالعزيز (JED).`,
    currentHeading: 'الاتجاه الحالي',
    phoneAzimuth: 'سمت الهاتف',
    compassPaused: 'البوصلة متوقفة',
    standby: 'استعداد',
    qiblaOffset: 'انحراف القبلة',
    sensorIdle: 'الحساس خامل',
    turnDeviceToAlign: 'أدر الجهاز للمحاذاة',
    perfectlyAligned: '✓ محاذاة دقيقة',
    locked: 'ثابت',
    enableLiveCompass: 'تفعيل البوصلة الحية',
    pauseLiveCompass: 'إيقاف البوصلة',
    startingCompass: 'جارٍ تشغيل البوصلة...',
    qiblaCalibrationTip: 'نصيحة: ضع الهاتف مستوياً بعيداً عن المعادن والمغناطيس وحركه على شكل رقم 8 لمعايرة الحساس.',

    verseOfTheDay: 'آية اليوم',
    readInSurah: 'اقرأ في السورة',
    resume: 'استئناف',
    khatmah: 'الختمة',
    tilawah: 'التلاوة',
  },

  ur: {
    settings: 'ترتیبات',
    settingsSubtitle: 'سِراج • کنٹرول مرکز',
    performanceOptimized: 'اعلیٰ کارکردگی',
    islamicMobileExp: 'اسلامی موبائل تجربہ',
    heroDesc: 'نماز کے اوقات، تھیمز اور اطلاعات کو بغیر کسی تاخیر کے ترتیب دیں۔',
    podTheme: 'تھیم',
    podClock: 'گھڑی',
    podPersonalData: 'ذاتی ڈیٹا',
    podLocal: '100% مقامی',
    privacyNotice: '100% نجی • مقامی ڈیٹا سیکیورٹی',
    appearanceGroup: 'ظاہری شکل اور تخصیص',
    badgeDisplay: 'ڈسپلے',
    prayerGroup: 'نماز اور اذان',
    badgeSpiritual: 'روحانی',
    dataGroup: 'ڈیٹا اور اسٹوریج',
    badgeSystem: 'سسٹم',
    trustGroup: 'اعتماد اور شناخت',
    badgeNoor: 'سِراج',
    badgeSiraj: 'سِراج',
    themeAndAppearance: 'تھیم اور ظاہری شکل',
    themeAndAppearanceSub: '8 شاہی اسلامی تھیمز',
    homeWidgets: 'ہوم اسکرین وجٹس',
    homeWidgetsSub: 'شفافیت، رنگ اور لے آؤٹ سیٹ کریں',
    clockStyle: 'گھڑی کا انداز',
    clockStyleSub: '6 خوبصورت ڈائلز',
    hapticFeedback: 'ہیپٹک فیڈ بیک',
    hapticFeedbackSub: 'ارتعاش اور وائبریشن کی شدت',
    personalInformation: 'زکوٰۃ اور نصاب کیلکولیٹر',
    personalInformationSub: 'سونے اور چاندی کے لائیو ریٹس، 2.5٪ زکوٰۃ اور شرعی نصاب',
    zakatCalculator: 'زکوٰۃ اور نصاب کیلکولیٹر',
    zakatCalculatorSub: 'سونے اور چاندی کے لائیو ریٹس، 2.5٪ زکوٰۃ اور شرعی نصاب',
    prayerCalculation: 'نماز کا حساب',
    prayerCalculationSub: 'زاویے، فقہی مسلک اور ہجری تاریخ',
    prayerNotifications: 'نماز کی اطلاعات',
    prayerNotificationsSub: 'روزانہ یاد دہانی اور سنن الرٹس',
    adhanAndSounds: 'اذان اور آوازیں',
    adhanAndSoundsSub: 'موذنین کی آوازیں اور کسٹم MP3',
    backupAndRestore: 'بیک اپ اور بحالی',
    backupAndRestoreSub: 'خودکار بیک اپ اور JSON برآمد',
    storageAndCache: 'اسٹوریج اور کیشے',
    storageAndCacheSub: 'محفوظ میڈیا اور عارضی ڈیٹا',
    privacyAndSecurity: 'رازداری اور تحفظ',
    privacyAndSecuritySub: '100% مقامی ڈیٹا اور اجازتیں',
    aboutSiraj: 'سِراج کے بارے میں',
    aboutSirajSub: 'ورژن 3.1.0، اپ ڈیٹس اور لاگ',
    contactAndFeedback: 'رابطہ اور آراء',
    contactAndFeedbackSub: 'ہمیں آپ کی رائے جان کر خوشی ہوگی',
    appearanceSubpageTitle: 'تھیم اور ظاہری شکل',
    appearanceSubpageSubtitle: 'ڈسپلے، اینیمیشنز اور ویلکم اسکرین ترتیبات',
    language: 'زبان',

    services: 'خدمات',
    islamicHub: 'اسلامی مرکز',
    discoverResources: 'اسلامی ذرائع',
    servicesSubtitle: 'نماز، علم اور روزمرہ کی سنتوں کے لیے مکمل رفیق۔',
    searchServices: '{count} اسلامی ٹولز تلاش کریں...',
    catWorship: 'عبادات',
    catAudio: 'آڈیو',
    catLive: 'براہِ راست',
    catKnowledge: 'علم و آگہی',
    catWellness: 'صحت و سکون',
    catTools: 'ٹولز',
    explore: 'دیکھیں',

    salahTracker: 'نماز ٹریکر',
    salahTrackerSub: 'عبادت اور روزے کا جریدہ',
    qazaTracker: 'قضا نمازیں',
    qazaTrackerSub: 'قضا نمازوں کا ریکارڈ',
    quranAudio: 'تلاوت قرآن',
    quranAudioSub: '299 قراء اور بہترین آڈیو',
    nasheeds: 'اسلامی نعتیں',
    nasheedsSub: 'بغیر موسیقی کے اسلامی کلام',
    liveMecca: 'براہ راست مکہ',
    liveMeccaSub: 'مکہ اور مدینہ 24/7 لائیو',
    hadith: 'کتب حدیث',
    hadithSub: '16 مستند کتب احادیث',
    seerah: 'سیرت النبی ﷺ',
    seerahSub: 'حضور ﷺ کی حیات مبارکہ',
    prophets: 'قصص الانبیاء',
    prophetsSub: 'قرآنی انبیاء کے 24 واقعات',
    radio: 'قرآن ریڈیو',
    radioSub: '24/7 براہ راست اسٹیشنز',
    habits: 'روزانہ عادات',
    habitsSub: 'روزمرہ کی مسنون دعائیں',
    duas: 'مسنون دعائیں',
    duasSub: '80 مستند دعائیں',
    noorCycle: 'نور سائیکل',
    noorCycleSub: 'طہارت اور نماز کی رہنمائی',
    remedies: 'نبوی علاج',
    remediesSub: 'طب نبوی اور قلبی سکون',
    tasbih: 'ڈیجیٹل تسبیح',
    tasbihSub: 'ذکر و تسبیح کا کاؤنٹر',
    namesOfAllah: 'اسمائے حسنیٰ',
    namesOfAllahSub: 'اللہ کے 99 بابرکت نام',
    quiz: 'اسلامی کوئز',
    quizSub: 'دینی معلومات کا امتحان',
    zakat: 'زکوٰۃ کیلکولیٹر',
    zakatSub: 'نصاب اور مال کا درست حساب',
    calendar: 'ہجری کیلنڈر',
    calendarSub: 'اسلامی تواریخ اور ایام',
    ebooks: 'اسلامی کتب خانہ',
    ebooksSub: 'دینی کتب اور رسائل',
    tafsir: 'تفسیر قرآن',
    tafsirSub: 'آیات کا ترجمہ و تفسیر',
    fitranaCalc: 'فطرانہ کیلکولیٹر',
    fitranaCalcSub: 'صدقۃ الفطر کا حساب',
    eidChecklist: 'عید چیک لسٹ',
    eidChecklistSub: 'عید کی مسنون تیاری',
    ramadanMode: 'رمضان موڈ',
    ramadanModeSub: 'روزہ، سحری و افطار اور تلاوت ٹریکر',
    huffazTaraweeh: 'حفاظِ تراویح مراجعت',
    huffazTaraweehSub: '۳۰ پاروں کا دور اور تراویح کی تیاری',

    prayerTimes: 'اوقات نماز',
    changeCity: 'شہر تبدیل کریں',
    setCity: 'شہر منتخب کریں',
    next: 'اگلی نماز',
    inPrefix: 'میں',
    dueNow: 'وقت ہو گیا',
    suhoor: 'سحری',
    iftaar: 'افطار',
    today: 'آج',
    tomorrow: 'کل',
    yesterday: 'گزشتہ کل',
    backToToday: 'آج پر واپس جائیں',
    monthlyTimetable: 'ماہانہ نماز کیلنڈر',
    monthlyTimetableSub: 'تصویر شیئر کریں یا A4 پرنٹ نکالیں',
    view: 'دیکھیں',
    nobleQuran: 'قرآن مجید',
    dailyAyah: 'آج کی آیت',
    readSurah: 'سورت پڑھیں',
    allSurahs: 'تمام سورتیں',
    dailyWisdom: 'آج کی حکمت',
    dailyHadith: 'آج کی حدیث',
    readMore: 'مزید پڑھیں',
    showLess: 'کم دیکھیں',
    bookmarks: 'محفوظ شدہ',
    moreHadith: 'مزید احادیث',
    dailySalah: 'آج کی نمازیں',
    journal: 'جریدہ',
    sunnah: 'سنتیں',
    fastLog: 'روزہ اندراج',
    fastKept: 'روزہ رکھا ✓',
    weeklyProgress: 'ہفتہ وار پیش رفت',
    prayersThisWeek: 'نمازیں اس ہفتے',
    past7Days: 'گزشتہ 7 ایام',
    quranProgress: 'قرآن پیش رفت',
    completed: 'مکمل',
    surahsCompleted: 'مکمل سورتیں',
    pagesRead: 'پڑھے گئے صفحات',
    totalAyahs: 'کل آیات',
    startQuranJourney: 'قرآن کا سفر آج ہی شروع کریں!',
    continueReading: 'جاری رکھیں',
    viewDetails: 'تفصیلات دیکھیں',
    qazaPrayers: 'قضا نمازیں',
    toMakeUp: 'قضا ادا کرنی ہے',
    pending: 'باقی',
    done: 'مکمل',
    tapMinusOne: 'ٹیپ کریں -1',

    fajr: 'فجر',
    sunrise: 'طلوع آفتاب',
    dhuhr: 'ظہر',
    jummah: 'جمعہ',
    asr: 'عصر',
    maghrib: 'مغرب',
    isha: 'عشاء',

    qibla: 'قبلہ',
    qiblaDirection: 'رخ قبلہ',
    tapEnableCompass: 'براہ راست قطب نما شروع کریں',
    compassSensorOffline: 'قطب نما سینسر آف لائن ہے',
    compassSignal: 'سینسر سگنل',
    alignedWithQibla: '✓ عین قبلہ رخ (بیت اللہ)',
    turnPrefix: 'مڑیں',
    left: 'بائیں',
    right: 'دائیں',
    distanceToBaitullah: 'بیت اللہ سے فاصلہ',
    road: 'براستہ سڑک',
    flight: 'براستہ ہوائی جہاز',
    you: 'آپ',
    makkah: 'مکہ مکرمہ',
    theJourneyEstimate: 'سفر کا تخمینہ',
    roadEstimate: (hours) => `ہائی وے کے ذریعے روڈ کا روحانی سفر تقریباً ${hours} گھنٹے لے گا۔`,
    flightEstimate: (hours) => `براہ راست پرواز شاہ عبدالعزیز ایئرپورٹ تک تقریباً ${hours} گھنٹے لے گی۔`,
    currentHeading: 'موجودہ رخ',
    phoneAzimuth: 'فون کا زاویہ',
    compassPaused: 'قطب نما رکا ہوا ہے',
    standby: 'تیار',
    qiblaOffset: 'قبلہ سے فرق',
    sensorIdle: 'سینسر غیر متحرک',
    turnDeviceToAlign: 'فون کو گھما کر سیدھ میں لائیں',
    perfectlyAligned: '✓ مکمل درست رخ',
    locked: 'لاک',
    enableLiveCompass: 'لائیو قطب نما شروع کریں',
    pauseLiveCompass: 'قطب نما روکیں',
    startingCompass: 'قطب نما شروع ہو رہا ہے...',
    qiblaCalibrationTip: 'مشورہ: فون کو دھات اور مقناطیس سے دور رکھیں اور 8 کے ہندسے کی شکل میں ہلا کر کیلیبریٹ کریں۔',

    verseOfTheDay: 'آج کی آیت',
    readInSurah: 'سورت میں پڑھیں',
    resume: 'جاری رکھیں',
    khatmah: 'ختمہ',
    tilawah: 'تلاوت',
  },

  bn: {
    settings: 'সেটিংস',
    settingsSubtitle: 'নূর কানেক্ট • মোবাইল কন্ট্রোল হাব',
    performanceOptimized: 'দ্রুত ও নিরবচ্ছিন্ন',
    islamicMobileExp: 'ইসলামিক মোবাইল অভিজ্ঞতা',
    heroDesc: 'নামাজের অ্যালার্ট, থিম ও নোটিফিকেশন কোনো বিলম্ব ছাড়া সাজান।',
    podTheme: 'থিম',
    podClock: 'ঘড়ি',
    podPersonalData: 'ব্যক্তিগত ডেটা',
    podLocal: '১০০% লোকাল',
    privacyNotice: '১০০% ব্যক্তিগত • নিরাপদ লোকাল ডেটা',
    appearanceGroup: 'চেহারা ও রূপরেখা',
    badgeDisplay: 'ডিসপ্লে',
    prayerGroup: 'নামাজ ও আজান',
    badgeSpiritual: 'আত্মিক',
    dataGroup: 'ডেটা ও স্টোরেজ',
    badgeSystem: 'সিস্টেম',
    trustGroup: 'বিশ্বাস ও নিরাপত্তা',
    badgeNoor: 'সিরাজ',
    badgeSiraj: 'সিরাজ',
    themeAndAppearance: 'থিম ও রূপরেখা',
    themeAndAppearanceSub: '৮টি রাজকীয় থিম',
    homeWidgets: 'হোম স্ক্রিন উইজেটস',
    homeWidgetsSub: 'স্বচ্ছতা, রঙ এবং লেআউট পরিবর্তন করুন',
    clockStyle: 'ঘড়ির ধরন',
    clockStyleSub: '৬টি দৃষ্টিনন্দন ডায়াল',
    hapticFeedback: 'হ্যাপটিক ভাইব্রেশন',
    hapticFeedbackSub: 'স্পন্দন ও কম্পনের মাত্রা',
    personalInformation: 'যাকাত ও নিসাব ক্যালকুলেটর',
    personalInformationSub: 'লাইভ সোনা ও রূপার দর, ২.৫% যাকাত ও শরীয়াহ নিসাব',
    zakatCalculator: 'যাকাত ও নিসাব ক্যালকুলেটর',
    zakatCalculatorSub: 'লাইভ সোনা ও রূপার দর, ২.৫% যাকাত ও শরীয়াহ নিসাব',
    prayerCalculation: 'নামাজ গণনা পদ্ধতি',
    prayerCalculationSub: 'কোণ, মাজহাব ও হিজরি তারিখ',
    prayerNotifications: 'নামাজের নোটিফিকেশন',
    prayerNotificationsSub: 'দৈনিক স্মারক ও সুন্নাত অ্যালার্ট',
    adhanAndSounds: 'আজান ও ধ্বনি',
    adhanAndSoundsSub: 'মুয়াজ্জিন কণ্ঠ ও কাস্টম MP3',
    backupAndRestore: 'ব্যাকআপ ও পুনরুদ্ধার',
    backupAndRestoreSub: 'অটো-ব্যাকআপ ও JSON এক্সপোর্ট',
    storageAndCache: 'স্টোরেজ ও ক্যাশ',
    storageAndCacheSub: 'সংরক্ষিত মিডিয়া ও ডেটা',
    privacyAndSecurity: 'গোপনীয়তা ও নিরাপত্তা',
    privacyAndSecuritySub: '১০০% লোকাল ডেটা ও অনুমতিসমূহ',
    aboutSiraj: 'সিরাজ সম্পর্কে',
    aboutSirajSub: 'সংস্করণ ৩.১.০, আপডেট ও লগ',
    contactAndFeedback: 'যোগাযোগ ও মতামত',
    contactAndFeedbackSub: 'আমরা আপনার মতামত সানন্দে গ্রহণ করি',
    appearanceSubpageTitle: 'থিম ও রূপরেখা',
    appearanceSubpageSubtitle: 'ডিসপ্লে, অ্যানিমেশন ও স্প্ল্যাশ সেটিংস',
    language: 'ভাষা',

    services: 'সেবাসমূহ',
    islamicHub: 'ইসলামিক হাব',
    discoverResources: 'ইসলামিক রিসোর্স',
    servicesSubtitle: 'নামাজ, জ্ঞান ও প্রতিদিনের সুন্নতের জন্য পূর্ণাঙ্গ সঙ্গী।',
    searchServices: '{count}টি ইসলামিক টুল খুঁজুন...',
    catWorship: 'ইবাদত',
    catAudio: 'অডিও',
    catLive: 'লাইভ',
    catKnowledge: 'জ্ঞান',
    catWellness: 'স্বাস্থ্য',
    catTools: 'টুলস',
    explore: 'দেখুন',

    salahTracker: 'নামাজ ট্র্যাকার',
    salahTrackerSub: 'ইবাদত ও রোজা ডায়েরি',
    qazaTracker: 'কাজা ট্র্যাকার',
    qazaTrackerSub: 'ছুটে যাওয়া নামাজের হিসাব',
    quranAudio: 'কুরআন অডিও',
    quranAudioSub: '২৯৯ জন ক্বারী ও এইচডি অডিও',
    nasheeds: 'ইসলামিক নাশিদ',
    nasheedsSub: 'বাদ্যযন্ত্রহীন ইসলামিক নাশিদ',
    liveMecca: 'লাইভ মক্কা',
    liveMeccaSub: 'মক্কা ও মদিনা ২৪/৭ লাইভ',
    hadith: 'হাদিস গ্রন্থাবলী',
    hadithSub: '১৬টি বিশুদ্ধ হাদিস গ্রন্থ',
    seerah: 'সিরাতুন্নবী ﷺ',
    seerahSub: 'নবীজির জীবনচরিত',
    prophets: 'নবীদের কাহিনী',
    prophetsSub: '২৪টি কুরআনিক কাহিনী',
    radio: 'কুরআন রেডিও',
    radioSub: '২৪/৭ লাইভ স্টেশন',
    habits: 'দৈনিক অভ্যাস',
    habitsSub: 'প্রতিদিনের সুন্নত আমল',
    duas: 'মাসনূন দোয়া',
    duasSub: '৮০টি বিশুদ্ধ দোয়া',
    noorCycle: 'নূর সাইকেল',
    noorCycleSub: 'পবিত্রতা ও ইবাদত নির্দেশিকা',
    remedies: 'তিব্বে নববী',
    remediesSub: 'সুন্নতি চিকিৎসা ও মানসিক প্রশান্তি',
    tasbih: 'ডিজিটাল তাসবীহ',
    tasbihSub: 'সহজ জিকির কাউন্টার',
    namesOfAllah: 'আল্লাহর ৯৯টি নাম',
    namesOfAllahSub: 'আসমাউল হুসনা ও অর্থ',
    quiz: 'ইসলামিক কুইজ',
    quizSub: 'দ্বীনি জ্ঞানের পরীক্ষা',
    zakat: 'জাকাত ক্যালকুলেটর',
    zakatSub: 'নিসাব ও সম্পদের সঠিক হিসাব',
    calendar: 'হিজরি ক্যালেন্ডার',
    calendarSub: 'তারিখ ও ঘটনাবলী',
    ebooks: 'ইসলামিক ই-বুকস',
    ebooksSub: 'দ্বীনি বইয়ের সমৃদ্ধ সংগ্রহ',
    tafsir: 'কুরআন তাফসির',
    tafsirSub: 'আয়াতের সরল ব্যাখ্যা',
    fitranaCalc: 'ফিতরা ক্যালকুলেটর',
    fitranaCalcSub: 'রমজান ফিতরার হিসাব',
    eidChecklist: 'ঈদ চেকলিস্ট',
    eidChecklistSub: 'ঈদের সুন্নতি প্রস্তুতি',
    ramadanMode: 'রমজান মোড',
    ramadanModeSub: 'রোজা, সেহরি, ইফতার ও কুরআন ট্র্যাকার',
    huffazTaraweeh: 'হুফফাজ তারাবিহ',
    huffazTaraweehSub: '৩০ পারা দাওর ও তারাবিহ রিভিশন',

    prayerTimes: 'নামাজের সময়সূচি',
    changeCity: 'শহর পরিবর্তন',
    setCity: 'শহর নির্বাচন',
    next: 'পরবর্তী',
    inPrefix: 'বাকি',
    dueNow: 'সময় হয়েছে',
    suhoor: 'সেহরি',
    iftaar: 'ইফতার',
    today: 'আজ',
    tomorrow: 'আগামীকাল',
    yesterday: 'গতকাল',
    backToToday: 'আজকের দিনে ফিরুন',
    monthlyTimetable: 'মাসিক নামাজের ক্যালেন্ডার',
    monthlyTimetableSub: 'ছবি শেয়ার বা A4 প্রিন্ট করুন',
    view: 'দেখুন',
    nobleQuran: 'পবিত্র কুরআন',
    dailyAyah: 'আজকের আয়াত',
    readSurah: 'সূরা পড়ুন',
    allSurahs: 'সকল সূরা',
    dailyWisdom: 'আজকের হিকমত',
    dailyHadith: 'আজকের হাদিস',
    readMore: 'আরও পড়ুন',
    showLess: 'সংক্ষেপ করুন',
    bookmarks: 'বুকমার্কস',
    moreHadith: 'আরও হাদিস',
    dailySalah: 'আজকের নামাজ',
    journal: 'জার্নাল',
    sunnah: 'সুন্নাত',
    fastLog: 'রোজার হিসাব',
    fastKept: 'রোজা রাখা হয়েছে ✓',
    weeklyProgress: 'সাপ্তাহিক অগ্রগতি',
    prayersThisWeek: 'এই সপ্তাহে নামাজ',
    past7Days: 'বিগত ৭ দিন',
    quranProgress: 'কুরআন খতমের অগ্রগতি',
    completed: 'সম্পন্ন',
    surahsCompleted: 'সম্পূর্ণ সূরা',
    pagesRead: 'পঠিত পৃষ্ঠা',
    totalAyahs: 'মোট আয়াত',
    startQuranJourney: 'কুরআনের সাথে পথচলা আজই শুরু করুন!',
    continueReading: 'পড়া চালিয়ে যান',
    viewDetails: 'বিস্তারিত দেখুন',
    qazaPrayers: 'কাজা নামাজ',
    toMakeUp: 'আদায় করতে হবে',
    pending: 'বাকি',
    done: 'সম্পন্ন',
    tapMinusOne: '-১ চাপুন',

    fajr: 'ফজর',
    sunrise: 'সূর্যোদয়',
    dhuhr: 'যোহর',
    jummah: 'জুমা',
    asr: 'আসর',
    maghrib: 'মাগরিব',
    isha: 'ইশা',

    qibla: 'কিবলা',
    qiblaDirection: 'কিবলার দিক',
    tapEnableCompass: 'লাইভ কম্পাস চালু করতে নিচে চাপুন',
    compassSensorOffline: 'কম্পাস সেন্সর নিষ্ক্রিয়',
    compassSignal: 'কম্পাস সিগন্যাল',
    alignedWithQibla: '✓ কিবলার সঠিক অভিমুখে (বায়তুল্লাহ)',
    turnPrefix: 'ঘুরুন',
    left: 'বামে',
    right: 'ডানে',
    distanceToBaitullah: 'বায়তুল্লাহ থেকে দূরত্ব',
    road: 'সড়কপথে',
    flight: 'আকাশপথে',
    you: 'আপনি',
    makkah: 'মক্কা মুকাররমা',
    theJourneyEstimate: 'যাত্রাপথের আনুমানিক হিসাব',
    roadEstimate: (hours) => `সড়কপথে এই আধ্যাত্মিক যাত্রায় প্রায় ${hours} ঘণ্টা সময় লাগবে।`,
    flightEstimate: (hours) => `কিং আবদুলআজিজ এয়ারপোর্টে (JED) সরাসরি ফ্লাইটে প্রায় ${hours} ঘণ্টা সময় লাগবে।`,
    currentHeading: 'বর্তমান অভিমুখ',
    phoneAzimuth: 'ফোন অ্যার্জিমুথ',
    compassPaused: 'কম্পাস স্থগিত',
    standby: 'প্রস্তুত',
    qiblaOffset: 'কিবলা বিচ্যুতি',
    sensorIdle: 'সেন্সর অলস',
    turnDeviceToAlign: 'সঠিক দিকে ফোন ঘোরান',
    perfectlyAligned: '✓ নিখুঁত অভিমুখ',
    locked: 'লক করা',
    enableLiveCompass: 'লাইভ কম্পাস চালু করুন',
    pauseLiveCompass: 'কম্পাস থামান',
    startingCompass: 'কম্পাস চালু হচ্ছে...',
    qiblaCalibrationTip: 'পরামর্শ: ফোনকে ধাতু বা চুম্বক থেকে দূরে সমতলে রাখুন এবং ৮-এর মতো ঘুরিয়ে ক্যালিব্রেট করুন।',

    verseOfTheDay: 'আজকের আয়াত',
    readInSurah: 'সূরা থেকে পড়ুন',
    resume: 'চালিয়ে যান',
    khatmah: 'খতম',
    tilawah: 'তিলাওয়াত',
  },

  ru: {
    settings: 'Настройки',
    settingsSubtitle: 'Siraj • Центр управления',
    performanceOptimized: 'Оптимизированная скорость',
    islamicMobileExp: 'Исламский мобильный опыт',
    heroDesc: 'Настройте время намаза, темы и уведомления без задержек.',
    podTheme: 'Тема',
    podClock: 'Часы',
    podPersonalData: 'Личные данные',
    podLocal: '100% Локально',
    privacyNotice: '100% Конфиденциально • Локальная безопасность',
    appearanceGroup: 'Оформление и персонализация',
    badgeDisplay: 'Экран',
    prayerGroup: 'Намаз и азан',
    badgeSpiritual: 'Духовное',
    dataGroup: 'Данные и память',
    badgeSystem: 'Система',
    trustGroup: 'Безопасность и доверие',
    badgeNoor: 'Сирадж',
    badgeSiraj: 'Сирадж',
    themeAndAppearance: 'Тема и оформление',
    themeAndAppearanceSub: '8 благородных тем',
    homeWidgets: 'Виджеты на главном экране',
    homeWidgetsSub: 'Настройте прозрачность, цвета и макет',
    clockStyle: 'Стиль часов',
    clockStyleSub: '6 стильных циферблатов',
    hapticFeedback: 'Тактильный отклик',
    hapticFeedbackSub: 'Вибрация и сила импульса',
    personalInformation: 'Калькулятор закята и нисаба',
    personalInformationSub: 'Курсы золота/серебра онлайн, закят 2.5% и шариатский нисаб',
    zakatCalculator: 'Калькулятор закята и нисаба',
    zakatCalculatorSub: 'Курсы золота/серебра онлайн, закят 2.5% и шариатский нисаб',
    prayerCalculation: 'Расчет намаза',
    prayerCalculationSub: 'Углы, мазхаб и хиджра',
    prayerNotifications: 'Уведомления о намазе',
    prayerNotificationsSub: 'Напоминания и сунна-оповещения',
    adhanAndSounds: 'Азан и звуки',
    adhanAndSoundsSub: 'Голоса муэдзинов и свои MP3',
    backupAndRestore: 'Резервное копирование',
    backupAndRestoreSub: 'Автобэкап и экспорт в JSON',
    storageAndCache: 'Память и кэш',
    storageAndCacheSub: 'Сохраненные медиа и данные',
    privacyAndSecurity: 'Приватность и защита',
    privacyAndSecuritySub: '100% локальные данные и доступы',
    aboutSiraj: 'О приложении Siraj',
    aboutSirajSub: 'Версия 3.1.0, журнал обновлений',
    contactAndFeedback: 'Связь и отзывы',
    contactAndFeedbackSub: 'Мы всегда рады вашим отзывам',
    appearanceSubpageTitle: 'Тема и оформление',
    appearanceSubpageSubtitle: 'Настройки экрана, анимаций и заставки',
    language: 'Язык',

    services: 'Сервисы',
    islamicHub: 'Исламский хаб',
    discoverResources: 'Полезные разделы',
    servicesSubtitle: 'Полный набор духовных инструментов для намаза, знаний и сунны.',
    searchServices: 'Поиск по {count} исламским сервисам...',
    catWorship: 'Поклонение',
    catAudio: 'Аудио',
    catLive: 'Прямой эфир',
    catKnowledge: 'Знания',
    catWellness: 'Здоровье',
    catTools: 'Инструменты',
    explore: 'Открыть',

    salahTracker: 'Трекер намаза',
    salahTrackerSub: 'Дневник поклонения и поста',
    qazaTracker: 'Возмещение намазов',
    qazaTrackerSub: 'Учет пропущенных молитв',
    quranAudio: 'Аудио Корана',
    quranAudioSub: '299 чтецов в HD качестве',
    nasheeds: 'Нашиды',
    nasheedsSub: 'Исламские нашиды без музыки',
    liveMecca: 'Прямой эфир Мекки',
    liveMeccaSub: 'Мекка и Медина 24/7',
    hadith: 'Сборники хадисов',
    hadithSub: '16 достоверных книг',
    seerah: 'Жизнеописание Пророка',
    seerahSub: 'Благородная биография',
    prophets: 'Истории пророков',
    prophetsSub: '24 коранических историй',
    radio: 'Радио Коран',
    radioSub: '24/7 прямой эфир радиостанций',
    habits: 'Ежедневные сунны',
    habitsSub: 'Благодеяния на каждый день',
    duas: 'Мольбы (Дуа)',
    duasSub: '80 достоверных дуа',
    noorCycle: 'Цикл Нур',
    noorCycleSub: 'Руководство по чистоте и поклонению',
    remedies: 'Медицина Пророка',
    remediesSub: 'Лечение по Сунне и покой души',
    tasbih: 'Электронный тасбих',
    tasbihSub: 'Удобный счетчик зикра',
    namesOfAllah: 'Имена Аллаха',
    namesOfAllahSub: '99 Прекрасных Имен',
    quiz: 'Исламская викторина',
    quizSub: 'Проверьте свои знания',
    zakat: 'Калькулятор закята',
    zakatSub: 'Расчет нисаба и накоплений',
    calendar: 'Календарь Хиджры',
    calendarSub: 'Даты и памятные дни',
    ebooks: 'Библиотека книг',
    ebooksSub: 'Собрание исламской литературы',
    tafsir: 'Тафсир Корана',
    tafsirSub: 'Толкование аятов',
    fitranaCalc: 'Калькулятор фитра',
    fitranaCalcSub: 'Расчет закят аль-фитр',
    eidChecklist: 'Чек-лист праздника',
    eidChecklistSub: 'Сунны подготовки к Иду',
    ramadanMode: 'Режим Рамадана',
    ramadanModeSub: 'Пост, сухур и ифтар, Коран-трекер',
    huffazTaraweeh: 'Таравих для хафизов',
    huffazTaraweehSub: 'Повторение 30 джузов и таравих',

    prayerTimes: 'Время намаза',
    changeCity: 'Сменить город',
    setCity: 'Выбрать город',
    next: 'СЛЕДУЮЩИЙ',
    inPrefix: 'Через',
    dueNow: 'Время настало',
    suhoor: 'Сухур',
    iftaar: 'Ифтар',
    today: 'Сегодня',
    tomorrow: 'Завтра',
    yesterday: 'Вчера',
    backToToday: 'Вернуться к сегодняшнему',
    monthlyTimetable: 'Расписание намазов на месяц',
    monthlyTimetableSub: 'Поделиться или распечатать A4 PDF',
    view: 'Открыть',
    nobleQuran: 'Священный Коран',
    dailyAyah: 'Аят дня',
    readSurah: 'Читать суру',
    allSurahs: 'Все суры',
    dailyWisdom: 'Мудрость дня',
    dailyHadith: 'Хадис дня',
    readMore: 'Подробнее',
    showLess: 'Свернуть',
    bookmarks: 'Закладки',
    moreHadith: 'Еще хадисы',
    dailySalah: 'Намазы за сегодня',
    journal: 'Журнал',
    sunnah: 'Сунна',
    fastLog: 'Запись поста',
    fastKept: 'Пост соблюден ✓',
    weeklyProgress: 'Прогресс за неделю',
    prayersThisWeek: 'намазов на этой неделе',
    past7Days: 'За последние 7 дней',
    quranProgress: 'Чтение Корана',
    completed: 'Завершено',
    surahsCompleted: 'Прочитано сур',
    pagesRead: 'Прочитано страниц',
    totalAyahs: 'ВСЕГО АЯТОВ',
    startQuranJourney: 'Начните чтение Корана уже сегодня!',
    continueReading: 'Продолжить чтение',
    viewDetails: 'Подробнее',
    qazaPrayers: 'Пропущенные намазы',
    toMakeUp: 'к возмещению',
    pending: 'осталось',
    done: 'сделано',
    tapMinusOne: 'нажмите -1',

    fajr: 'Фаджр',
    sunrise: 'Восход',
    dhuhr: 'Зухр',
    jummah: 'Джума',
    asr: 'Аср',
    maghrib: 'Магриб',
    isha: 'Иша',

    qibla: 'Кибла',
    qiblaDirection: 'Направление Киблы',
    tapEnableCompass: 'Нажмите ниже для включения компаса',
    compassSensorOffline: 'Датчик компаса недоступен',
    compassSignal: 'Сигнал датчика',
    alignedWithQibla: '✓ Точно на Киблу (Кааба)',
    turnPrefix: 'Поверните',
    left: 'влево',
    right: 'вправо',
    distanceToBaitullah: 'Расстояние до Каабы',
    road: 'На авто',
    flight: 'Самолетом',
    you: 'Вы',
    makkah: 'Мекка',
    theJourneyEstimate: 'Оценка маршрута',
    roadEstimate: (hours) => `Духовное путешествие на автомобиле займет около ${hours} ч по шоссе.`,
    flightEstimate: (hours) => `Прямой рейс до аэропорта им. короля Абдул-Азиза (JED) займет около ${hours} ч.`,
    currentHeading: 'Текущий курс',
    phoneAzimuth: 'Азимут телефона',
    compassPaused: 'Компас на паузе',
    standby: 'Ожидание',
    qiblaOffset: 'Отклонение',
    sensorIdle: 'Датчик в покое',
    turnDeviceToAlign: 'Поверните устройство для калибровки',
    perfectlyAligned: '✓ Идеальное направление',
    locked: 'Зафиксировано',
    enableLiveCompass: 'Включить живой компас',
    pauseLiveCompass: 'Остановить компас',
    startingCompass: 'Запуск компаса...',
    qiblaCalibrationTip: 'Совет: держите телефон ровно, вдали от магнитов, и плавно опишите восьмерку в воздухе.',

    verseOfTheDay: 'Аят дня',
    readInSurah: 'Читать в суре',
    resume: 'Продолжить',
    khatmah: 'Хатм',
    tilawah: 'Тиляват',
  },

  fr: {
    settings: 'Paramètres',
    settingsSubtitle: 'Siraj • Centre de contrôle',
    performanceOptimized: 'Performance Optimisée',
    islamicMobileExp: 'Expérience Mobile Islamique',
    heroDesc: 'Configurez vos rappels de prière, thèmes et alertes sans latence.',
    podTheme: 'Thème',
    podClock: 'Horloge',
    podPersonalData: 'Données Personnelles',
    podLocal: '100% Local',
    privacyNotice: '100% Privé • Sécurité Locale des Données',
    appearanceGroup: 'Apparence & Personnalisation',
    badgeDisplay: 'Affichage',
    prayerGroup: 'Prière & Adhan',
    badgeSpiritual: 'Spirituel',
    dataGroup: 'Données & Stockage',
    badgeSystem: 'Système',
    trustGroup: 'Confiance & Sécurité',
    badgeNoor: 'Siraj',
    badgeSiraj: 'Siraj',
    themeAndAppearance: 'Thème & Apparence',
    themeAndAppearanceSub: '8 thèmes royaux',
    homeWidgets: "Widgets de l'écran d'accueil",
    homeWidgetsSub: "Personnalisez l'opacité, les couleurs et la disposition",
    clockStyle: "Style d'Horloge",
    clockStyleSub: '6 cadrans élégants',
    hapticFeedback: 'Retour Haptique',
    hapticFeedbackSub: "Vibration et intensité d'impulsion",
    personalInformation: 'Calculateur de Zakat & Nissab',
    personalInformationSub: 'Cours en direct Or/Argent, Zakat 2.5% & Nissab',
    zakatCalculator: 'Calculateur de Zakat & Nissab',
    zakatCalculatorSub: 'Cours en direct Or/Argent, Zakat 2.5% & Nissab',
    prayerCalculation: 'Calcul des Prières',
    prayerCalculationSub: 'Angles, Madhab et ajustement Hégire',
    prayerNotifications: 'Notifications de Prière',
    prayerNotificationsSub: 'Rappels quotidiens et alertes Sunnah',
    adhanAndSounds: 'Adhan & Sons',
    adhanAndSoundsSub: 'Voix de muezzins et MP3 personnalisés',
    backupAndRestore: 'Sauvegarde & Restauration',
    backupAndRestoreSub: 'Sauvegarde auto et export JSON',
    storageAndCache: 'Stockage & Cache',
    storageAndCacheSub: 'Médias et données en cache',
    privacyAndSecurity: 'Confidentialité & Sécurité',
    privacyAndSecuritySub: 'Données 100% locales et autorisations',
    aboutSiraj: 'À propos de Siraj',
    aboutSirajSub: 'Version 3.1.0, notes de version et mises à jour',
    contactAndFeedback: 'Contact & Retour',
    contactAndFeedbackSub: 'Votre avis compte beaucoup pour nous',
    appearanceSubpageTitle: 'Thème & Apparence',
    appearanceSubpageSubtitle: "Paramètres d'affichage, animations et écran d'accueil",
    language: 'Langue',

    services: 'Services',
    islamicHub: 'Pôle Islamique',
    discoverResources: 'Découvrir les Ressources',
    servicesSubtitle: 'Compagnon spirituel complet pour la prière, la science et les sunnahs.',
    searchServices: 'Rechercher parmi {count} outils...',
    catWorship: 'Adoration',
    catAudio: 'Audio',
    catLive: 'En Direct',
    catKnowledge: 'Savoir',
    catWellness: 'Bien-être',
    catTools: 'Outils',
    explore: 'Explorer',

    salahTracker: 'Suivi de la Prière',
    salahTrackerSub: 'Journal de prière et de jeûne',
    qazaTracker: 'Suivi des Prières Manquées',
    qazaTrackerSub: 'Rattrapage des prières omises',
    quranAudio: 'Audio du Coran',
    quranAudioSub: '299 récitateurs en haute qualité',
    nasheeds: 'Anasheeds',
    nasheedsSub: 'Chants islamiques sans instruments',
    liveMecca: 'La Mecque en Direct',
    liveMeccaSub: 'La Mecque et Médine 24/7',
    hadith: 'Recueils de Hadiths',
    hadithSub: '16 livres authentiques',
    seerah: 'Biographie du Prophète',
    seerahSub: 'La vie bénie du Messager ﷺ',
    prophets: 'Histoires des Prophètes',
    prophetsSub: '24 récits coraniques',
    radio: 'Radio Coran',
    radioSub: 'Stations en direct 24/7',
    habits: 'Habitudes Quotidiennes',
    habitsSub: 'Bonnes œuvres et sunnahs',
    duas: 'Invocations (Duas)',
    duasSub: '80 invocations authentiques',
    noorCycle: 'Cycle Noor',
    noorCycleSub: 'Conseils de pureté et prière',
    remedies: 'Médecine Prophétique',
    remediesSub: 'Guérison et sérénité du cœur',
    tasbih: 'Chapelet Électronique',
    tasbihSub: 'Compteur de dhikr tactile',
    namesOfAllah: "Noms d'Allah",
    namesOfAllahSub: '99 Noms Sublimes et significations',
    quiz: 'Quiz Islamique',
    quizSub: 'Testez vos connaissances',
    zakat: 'Calculateur de Zakat',
    zakatSub: 'Calcul du Nisab et de votre épargne',
    calendar: 'Calendrier Hégirien',
    calendarSub: 'Dates et événements islamiques',
    ebooks: 'Bibliothèque Islamique',
    ebooksSub: 'Livres et fascicules islamiques',
    tafsir: 'Tafsir du Coran',
    tafsirSub: 'Explication des versets',
    fitranaCalc: 'Calcul de la Fitrah',
    fitranaCalcSub: 'Zakat al-Fitr pour le Ramadan',
    eidChecklist: "Checklist de l'Aïd",
    eidChecklistSub: "Préparatifs et sunnahs de l'Aïd",
    ramadanMode: 'Mode Ramadan',
    ramadanModeSub: 'Suivi du jeûne, Suhoor, Iftar et Coran',
    huffazTaraweeh: 'Révision Tarawih Huffaz',
    huffazTaraweehSub: 'Daur des 30 Juz & suivi Tarawih',

    prayerTimes: 'Horaires de Prière',
    changeCity: 'Changer de Ville',
    setCity: 'Définir la Ville',
    next: 'SUIVANTE',
    inPrefix: 'Dans',
    dueNow: 'À l’heure',
    suhoor: 'Souhour',
    iftaar: 'Iftar',
    today: "Aujourd'hui",
    tomorrow: 'Demain',
    yesterday: 'Hier',
    backToToday: "Revenir à aujourd'hui",
    monthlyTimetable: 'Calendrier Mensuel de Prière',
    monthlyTimetableSub: 'Partager une image ou imprimer en A4 PDF',
    view: 'Voir',
    nobleQuran: 'Noble Coran',
    dailyAyah: 'Verset du Jour',
    readSurah: 'Lire la Sourate',
    allSurahs: 'Toutes les Sourates',
    dailyWisdom: 'Sagesse du Jour',
    dailyHadith: 'Hadith du Jour',
    readMore: 'Lire Plus',
    showLess: 'Réduire',
    bookmarks: 'Favoris',
    moreHadith: 'Plus de Hadiths',
    dailySalah: 'Prières du Jour',
    journal: 'Journal',
    sunnah: 'Sunnah',
    fastLog: 'Jeûne • Noter',
    fastKept: 'Jeûne accompli ✓',
    weeklyProgress: 'Progrès Hebdomadaire',
    prayersThisWeek: 'prières cette semaine',
    past7Days: '7 derniers jours',
    quranProgress: 'Progression Coranique',
    completed: 'Terminé',
    surahsCompleted: 'Sourates Terminées',
    pagesRead: 'Pages Lues',
    totalAyahs: 'TOTAL DES VERSETS',
    startQuranJourney: 'Commencez votre voyage avec le Coran dès aujourd’hui !',
    continueReading: 'Reprendre la Lecture',
    viewDetails: 'Voir les Détails',
    qazaPrayers: 'Prières à Rattraper',
    toMakeUp: 'à accomplir',
    pending: 'restantes',
    done: 'fait',
    tapMinusOne: 'toucher -1',

    fajr: 'Fajr',
    sunrise: 'Lever du Soleil',
    dhuhr: 'Dhuhr',
    jummah: 'Joumouaa',
    asr: 'Asr',
    maghrib: 'Maghrib',
    isha: 'Icha',

    qibla: 'Qibla',
    qiblaDirection: 'Direction de la Qibla',
    tapEnableCompass: 'Appuyez ci-dessous pour activer la boussole',
    compassSensorOffline: 'Capteur de boussole hors ligne',
    compassSignal: 'Signal du capteur',
    alignedWithQibla: '✓ Aligné avec la Qibla (Kaaba)',
    turnPrefix: 'Tournez',
    left: 'à gauche',
    right: 'à droite',
    distanceToBaitullah: 'Distance de la Kaaba',
    road: 'Par la route',
    flight: 'En avion',
    you: 'Vous',
    makkah: 'La Mecque',
    theJourneyEstimate: 'Estimation du Trajet',
    roadEstimate: (hours) => `Un voyage spirituel par la route prendrait environ ${hours} h de conduite.`,
    flightEstimate: (hours) => `Un vol direct jusqu'à l'aéroport Roi-Abdelaziz (JED) prendrait environ ${hours} h.`,
    currentHeading: 'Cap Actuel',
    phoneAzimuth: 'Azimut du Téléphone',
    compassPaused: 'Boussole en Pause',
    standby: 'En attente',
    qiblaOffset: 'Écart Qibla',
    sensorIdle: 'Capteur au repos',
    turnDeviceToAlign: 'Tournez l’appareil pour aligner',
    perfectlyAligned: '✓ Parfaitement Aligné',
    locked: 'Verrouillé',
    enableLiveCompass: 'Activer la Boussole en Direct',
    pauseLiveCompass: 'Mettre en Pause la Boussole',
    startingCompass: 'Démarrage de la boussole...',
    qiblaCalibrationTip: 'Conseil : gardez le téléphone à plat, loin des métaux et aimants, puis décrivez un 8 en l’air pour calibrer.',

    verseOfTheDay: 'Verset du Jour',
    readInSurah: 'Lire dans la sourate',
    resume: 'Reprendre',
    khatmah: 'Khatmah',
    tilawah: 'Récitation',
  },
};

/**
 * Returns complete UI strings dictionary for a given language code.
 * Falls back safely to English if language code is not recognized.
 */
export function getAppUIStrings(lang: LanguageCode | string = 'en'): AppUIStrings {
  const code = (lang || 'en').toLowerCase().slice(0, 2) as LanguageCode;
  const dict = UI_DICTIONARIES[code] || UI_DICTIONARIES.en;
  return {
    ...dict,
    remainingSuffix:
      code === 'ar' ? 'متبقي' :
      code === 'ur' ? 'باقی' :
      code === 'bn' ? 'বাকি' :
      code === 'ru' ? 'осталось' :
      code === 'fr' ? 'restant' : 'remaining',
    afterPrefix:
      code === 'ar' ? 'بعد' :
      code === 'ur' ? 'بعد' :
      code === 'bn' ? 'পরে' :
      code === 'ru' ? 'После' :
      code === 'fr' ? 'Après' : 'After',
    shareOrPrint: dict.monthlyTimetableSub || 'Share image or print A4 PDF',
  };
}
