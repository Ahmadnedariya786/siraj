/**
 * Siraj — Bilingual Web Fallback Strings (Strictly English & Nastaliq Urdu)
 *
 * All new web-fallback & capability-matrix strings are strictly provided in
 * proper English (`en`) and proper RTL Nastaliq Urdu (`ur`).
 */

export type WebFallbackLocale = 'en' | 'ur';

export function resolveWebFallbackLocale(lang?: string | null): WebFallbackLocale {
  return lang === 'ur' ? 'ur' : 'en';
}

export interface WebCapabilityRow {
  id: string;
  subsystem: { en: string; ur: string };
  status: 'web-ready' | 'android-only';
  reason: { en: string; ur: string };
}

export const WEB_CAPABILITY_MATRIX: readonly WebCapabilityRow[] = [
  {
    id: 'prayer-times',
    subsystem: { en: 'Prayer Times & Fiqh Engine', ur: 'اوقاتِ نماز اور فقہی حساب' },
    status: 'web-ready',
    reason: {
      en: 'Full Hanafi/Shafi, Makruh & Nafl windows with offline saved-city support.',
      ur: 'حنفی و شافعی مسلک، مکروہ و نوافل اوقات اور آف لائن محفوظ شہر کی سہولت دستیاب ہے۔',
    },
  },
  {
    id: 'quran-mushaf',
    subsystem: { en: 'Quran Reader & Mushaf', ur: 'تلاوتِ قرآن اور مصحف' },
    status: 'web-ready',
    reason: {
      en: 'Uthmani & Tajweed Mushaf, translations, Tafsir, and bookmarks work offline.',
      ur: 'عثمانی و تجویدی مصحف، تراجم، تفاسیر اور نشاناتِ تلاوت مکمل دستیاب ہیں۔',
    },
  },
  {
    id: 'audio-media',
    subsystem: { en: 'Tilawah, Radio & Media Controls', ur: 'تلاوت، ریڈیو اور لاک اسکرین کنٹرول' },
    status: 'web-ready',
    reason: {
      en: 'Background streaming with browser MediaSession lock-screen play/pause.',
      ur: 'براؤزر میڈیا سیشن کے ساتھ لاک اسکرین پلے اور پاز کنٹرولز دستیاب ہیں۔',
    },
  },
  {
    id: 'qibla-compass',
    subsystem: { en: 'Qibla Compass & Solar Reference', ur: 'قبلہ نما اور شمسی سمت' },
    status: 'web-ready',
    reason: {
      en: 'Live compass on supported sensors; static Qibla bearing & Sun azimuth on desktop.',
      ur: 'سینسر والی ڈیوائس پر لائیو کمپاس اور ڈیسک ٹاپ پر قبلہ زاویہ و سورج کی سمت دستیاب ہے۔',
    },
  },
  {
    id: 'exports-zakat',
    subsystem: { en: 'Zakat PDF, Ayah Card & Clip Studio', ur: 'زکوٰۃ پی ڈی ایف، آیت کارڈ اور کلپ اسٹوڈیو' },
    status: 'web-ready',
    reason: {
      en: 'Browser Share API file sharing and direct download with Siraj filenames.',
      ur: 'براؤزر شیئر یا براہِ راست ڈاؤن لوڈ کے ذریعے پی ڈی ایف اور تصاویر محفوظ کریں۔',
    },
  },
  {
    id: 'in-tab-adhan',
    subsystem: { en: 'In-Tab Adhan & Web Alerts', ur: 'ایپ کھلی رہنے پر اذان و براؤزر اطلاعات' },
    status: 'web-ready',
    reason: {
      en: 'Plays Adhan audio and browser notifications while the Siraj tab stays open.',
      ur: 'جب سِراج ٹیب کھلا ہو تو اذان کی آواز اور براؤزر اطلاعات کام کرتی ہیں۔',
    },
  },
  {
    id: 'exact-adhan-alarms',
    subsystem: { en: 'Screen-Off Exact Adhan Alarms', ur: 'اسکرین بند ہونے پر عین وقتِ اذان الارم' },
    status: 'android-only',
    reason: {
      en: 'Requires Android AlarmManager to wake the device reliably when screen is off.',
      ur: 'اسکرین بند ہونے پر بیدار کرنے کے لیے اینڈرائیڈ الارم سسٹم درکار ہوتا ہے۔',
    },
  },
  {
    id: 'home-widgets',
    subsystem: { en: 'Home Screen Widgets (10 Styles)', ur: 'ہوم اسکرین ویجٹس (۱۰ اقسام)' },
    status: 'android-only',
    reason: {
      en: 'Interactive preview works on web; pinning widgets to home screen requires Android.',
      ur: 'ویب پر لائیو پیش نظارہ دستیاب ہے؛ ہوم اسکرین پر ویجٹ لگانا صرف اینڈرائیڈ پر ممکن ہے۔',
    },
  },
  {
    id: 'launcher-icon',
    subsystem: { en: 'Home Screen Launcher Icon & Monochrome', ur: 'لانچر ایپ آئیکن تبدیلی' },
    status: 'android-only',
    reason: {
      en: 'Logo switching updates splash, headers, and PDF seal; home icon switch is Android-only.',
      ur: 'لوگو تبدیلی اسپلیش، ہیڈر اور پی ڈی ایف مہر بدلتی ہے؛ لانچر آئیکن صرف اینڈرائیڈ پر بدلتا ہے۔',
    },
  },
  {
    id: 'ota-apk',
    subsystem: { en: '6-Stream Native APK OTA Updater', ur: 'اینڈرائیڈ اے پی کے آٹو اپڈیٹ' },
    status: 'android-only',
    reason: {
      en: 'Native APK downloader and installer run inside the Siraj Android app.',
      ur: 'اے پی کے ڈاؤن لوڈر اور انسٹالر صرف سِراج اینڈرائیڈ ایپ میں کام کرتے ہیں۔',
    },
  },
];

export const WEB_FALLBACK_COPY = {
  en: {
    // 1. Widgets
    widgetsAndroidOnlyNote: 'Home-screen widgets are available in the Siraj Android app.',
    widgetsPreviewHint: 'Explore all 10 live widget styles and customize colors below.',
    downloadAndroidApk: 'Download Android APK',
    getAndroidApk: 'Get Android APK',

    // 2. Exact Adhan Alarms
    adhanWebBannerTitle: 'In-Tab Adhan & Browser Notifications',
    adhanWebBannerDesc:
      'In-tab Adhan audio and browser notifications work while Siraj stays open. Screen-off background Adhan alarms require the Siraj Android app.',
    webNotificationsCardTitle: 'Web Prayer Alerts',
    webNotificationsCardSub:
      'Browser Notification API & in-tab reminder audio status',
    browserPermLabel: 'Browser Permission',
    permGranted: 'Allowed',
    permDenied: 'Blocked',
    permPrompt: 'Not Requested',
    permUnsupported: 'Unsupported',
    enableBrowserNotifBtn: 'Enable Browser Alerts',
    testBrowserNotifBtn: 'Test Browser Alert',

    // 3. About > Web Build
    webAppBuildLabel: 'Web App Build',
    webBuildCommitLabel: 'Commit',
    webBuildTimeLabel: 'Built',
    webBuildVersionLabel: 'Version',
    webBuildStatusReady: 'Web App Active',

    // 5. Clip Studio MediaRecorder fallback
    clipVideoUnsupportedTitle: 'Video Reel Recording Unavailable in This Browser',
    clipVideoUnsupportedDesc:
      'Your browser does not support MediaRecorder video capture (VP9/WebM/MP4). Use Ayah Image (1080p) mode here or open the Siraj Android app for 30FPS reels.',
    switchToAyahImage: 'Use 1080p Ayah Image',

    // 6. Living Logo Editions
    appAndSplashLogoTitle: 'App & Splash Logo',
    appAndSplashLogoDesc:
      'Choose from 5 royal emblem editions. Updates the splash screen, headers, About screen, and Zakat PDF seal.',
    appAndSplashLogoToastPrefix: 'App & Splash Logo set to:',
    launcherIconAndroidOnlyNote:
      'Home-screen app icon switching and themed monochrome icons are available on Android only.',

    // 7. Qibla Compass
    qiblaEnableLiveBtn: 'Tap to Enable Live Compass',
    qiblaStaticCardTitle: 'Static Qibla & Sun-Azimuth Reference',
    qiblaStaticCardDesc:
      'No live compass sensor detected on this device. Use the True North bearing and Sun-Azimuth reference below to align toward Makkah.',
    qiblaBearingLabel: 'Qibla Bearing (True North)',
    qiblaSunAzimuthLabel: 'Sun Azimuth Reference',
    qiblaNightPolarisNote: 'Nighttime: verify True North using Polaris (North Star) and align clockwise.',

    // Part 3: Capability Matrix
    matrixTitle: 'Web & Android Capabilities',
    matrixSubtitle: 'Live feature availability for your current browser session',
    badgeWebReady: 'Web-Ready',
    badgeAndroidOnly: 'Android-Only',

    // Phase 1 / Prompt 2: SW Update Toast & Storage Quota UI
    swUpdateReady: 'Update ready — Reload',
    swReloadBtn: 'Reload',
    swDismissLabel: 'Dismiss update',
    storageTitle: 'Offline Storage',
    storageSubtitle: 'Browser cache usage & offline persistence',
    storagePersistent: 'Persistent',
    storageBrowserManaged: 'Browser-Managed',
    storageUsedLabel: 'used',
    storageAvailableLabel: 'available',
    storageBreakdownShell: 'App Shell',
    storageBreakdownMushaf: 'Mushaf & Hadith',
    storageBreakdownMedia: 'Audio & Media',
    storageBreakdownOther: 'Other Caches',
    storageClearBtn: 'Clear Offline Cache',
    storageClearNote:
      'Clears browser caches only. Saved city, Qaza, Sajdah, habits, theme, and settings remain safe.',
    storageClearedToast: 'Offline cache cleared. Personal data preserved.',
    storageUnsupported: 'Storage estimate unavailable in this browser.',

    // Phase 1 / Prompt 3: Web-Aware Deep X-Ray & Forensics
    xrayPlatformWeb: 'WEB (PWA)',
    xrayPlatformAndroid: 'ANDROID (Native)',
    xraySwLabel: 'Service Worker',
    xraySwActive: 'Active',
    xraySwWaiting: 'Waiting',
    xraySwRegistering: 'Registering',
    xraySwUnsupported: 'Not Supported',
    xrayManifestLabel: 'PWA Manifest',
    xrayManifestValid: 'Valid',
    xrayManifestMissing: 'Missing',
    xrayStorageLabel: 'Web Storage',
    xrayBuildLabel: 'Build',
    xrayWebPassLabel: 'WEB PASS',
    xrayAndroidOnlyNaNote: 'Android-only checks marked N/A',
    xrayBadgeNaAndroid: 'N/A · Android',
    xrayShareExportBtn: 'Share / Export .txt',
    xrayCopiedToast: 'Diagnostic report copied to clipboard.',
    xrayDownloadedToast: 'Diagnostic report downloaded as .txt.',
  },
  ur: {
    // 1. Widgets
    widgetsAndroidOnlyNote: 'ہوم اسکرین ویجٹس سِراج اینڈرائیڈ ایپ میں دستیاب ہیں۔',
    widgetsPreviewHint: 'نیچے تمام ۱۰ لائیو ویجٹ انداز اور رنگوں کا پیش نظارہ دیکھیں۔',
    downloadAndroidApk: 'اینڈرائیڈ اے پی کے ڈاؤن لوڈ کریں',
    getAndroidApk: 'اینڈرائیڈ ایپ حاصل کریں',

    // 2. Exact Adhan Alarms
    adhanWebBannerTitle: 'ایپ کھلی رہنے پر اذان اور براؤزر اطلاعات',
    adhanWebBannerDesc:
      'سِراج کھلا رہنے پر اذان کی آواز اور براؤزر اطلاعات کام کرتی ہیں۔ اسکرین بند ہونے پر پسِ منظر میں اذان الارم کے لیے سِراج اینڈرائیڈ ایپ درکار ہے۔',
    webNotificationsCardTitle: 'ویب نماز اطلاعات',
    webNotificationsCardSub: 'براؤزر اطلاعات کی اجازت اور ایپ میں یاددہانی کی صورتحال',
    browserPermLabel: 'براؤزر اجازت',
    permGranted: 'اجازت ہے',
    permDenied: 'بلاک شدہ',
    permPrompt: 'درخواست باقی',
    permUnsupported: 'دستیاب نہیں',
    enableBrowserNotifBtn: 'براؤزر اطلاعات فعال کریں',
    testBrowserNotifBtn: 'ٹیسٹ اطلاع بھیجیں',

    // 3. About > Web Build
    webAppBuildLabel: 'ویب ایپ بلڈ',
    webBuildCommitLabel: 'کمِٹ',
    webBuildTimeLabel: 'تیاری کا وقت',
    webBuildVersionLabel: 'ورژن',
    webBuildStatusReady: 'ویب ایپ فعال ہے',

    // 5. Clip Studio MediaRecorder fallback
    clipVideoUnsupportedTitle: 'اس براؤزر میں ویڈیو ریل ریکارڈنگ دستیاب نہیں ہے',
    clipVideoUnsupportedDesc:
      'آپ کا براؤزر ویڈیو ریکارڈنگ (MediaRecorder) کو سپورٹ نہیں کرتا۔ براہِ کرم ۱۰۸۰p آیت تصویر موڈ استعمال کریں یا ریلز کے لیے سِراج اینڈرائیڈ ایپ استعمال کریں۔',
    switchToAyahImage: '۱۰۸۰p آیت تصویر استعمال کریں',

    // 6. Living Logo Editions
    appAndSplashLogoTitle: 'ایپ اور اسپلیش لوگو',
    appAndSplashLogoDesc:
      '۵ شاہی نشانوں میں سے منتخب کریں۔ یہ اسپلیش اسکرین، ہیڈر، تعارف صفحہ اور زکوٰۃ پی ڈی ایف مہر کو اپڈیٹ کرتا ہے۔',
    appAndSplashLogoToastPrefix: 'ایپ اور اسپلیش لوگو منتخب ہو گیا:',
    launcherIconAndroidOnlyNote:
      'ہوم اسکرین ایپ آئیکن تبدیلی اور سسٹم مونوکروم آئیکن صرف اینڈرائیڈ پر دستیاب ہیں۔',

    // 7. Qibla Compass
    qiblaEnableLiveBtn: 'لائیو کمپاس فعال کرنے کے لیے ٹیپ کریں',
    qiblaStaticCardTitle: 'ساکن قبلہ زاویہ اور شمسی سمت کا حوالہ',
    qiblaStaticCardDesc:
      'اس ڈیوائس پر لائیو مقناطیسی سینسر دستیاب نہیں ہے۔ مکہ مکرمہ کی سمت جاننے کے لیے نیچے حقیقی شمال اور سورج کی سمت کا حوالہ استعمال کریں۔',
    qiblaBearingLabel: 'سمتِ قبلہ (حقیقی شمال سے)',
    qiblaSunAzimuthLabel: 'سورج کی سمت کا حوالہ',
    qiblaNightPolarisNote: 'رات کے وقت قطب ستارہ (شمال) کی مدد سے سمتِ قبلہ کی تصدیق کریں۔',

    // Part 3: Capability Matrix
    matrixTitle: 'ویب اور اینڈرائیڈ سہولیات',
    matrixSubtitle: 'موجودہ براؤزر میں دستیاب اور اینڈرائیڈ سے مخصوص فیچرز کی فہرست',
    badgeWebReady: 'ویب پر دستیاب',
    badgeAndroidOnly: 'صرف اینڈرائیڈ',

    // Phase 1 / Prompt 2: SW Update Toast & Storage Quota UI
    swUpdateReady: 'نیا اپ ڈیٹ تیار ہے — دوبارہ لوڈ کریں',
    swReloadBtn: 'دوبارہ لوڈ کریں',
    swDismissLabel: 'بند کریں',
    storageTitle: 'آف لائن اسٹوریج',
    storageSubtitle: 'براؤزر کیشے کا استعمال اور آف لائن تحفظ',
    storagePersistent: 'مستقل محفوظ',
    storageBrowserManaged: 'براؤزر کے زیرِ انتظام',
    storageUsedLabel: 'استعمال شدہ',
    storageAvailableLabel: 'دستیاب',
    storageBreakdownShell: 'ایپ شیل',
    storageBreakdownMushaf: 'مصحف و حدیث',
    storageBreakdownMedia: 'آڈیو و میڈیا',
    storageBreakdownOther: 'دیگر کیشے',
    storageClearBtn: 'آف لائن کیشے صاف کریں',
    storageClearNote:
      'صرف براؤزر کیشے صاف ہوتا ہے۔ محفوظ شہر، قضا، سجدہ، عادات، تھیم اور ترتیبات محفوظ رہتی ہیں۔',
    storageClearedToast: 'آف لائن کیشے صاف ہو گیا۔ ذاتی ڈیٹا محفوظ ہے۔',
    storageUnsupported: 'اس براؤزر میں اسٹوریج کا اندازہ دستیاب نہیں ہے۔',

    // Phase 1 / Prompt 3: Web-Aware Deep X-Ray & Forensics
    xrayPlatformWeb: 'ویب (PWA)',
    xrayPlatformAndroid: 'اینڈرائیڈ (نیٹو)',
    xraySwLabel: 'سروس ورکر',
    xraySwActive: 'فعال',
    xraySwWaiting: 'انتظار میں',
    xraySwRegistering: 'رجسٹر ہو رہا ہے',
    xraySwUnsupported: 'دستیاب نہیں',
    xrayManifestLabel: 'پی ڈبلیو اے مینی فیسٹ',
    xrayManifestValid: 'درست',
    xrayManifestMissing: 'غائب',
    xrayStorageLabel: 'ویب اسٹوریج',
    xrayBuildLabel: 'بلڈ',
    xrayWebPassLabel: 'ویب پاس',
    xrayAndroidOnlyNaNote: 'صرف اینڈرائیڈ چیکس N/A ہیں',
    xrayBadgeNaAndroid: 'N/A · اینڈرائیڈ',
    xrayShareExportBtn: 'شیئر / .txt ڈاؤن لوڈ',
    xrayCopiedToast: 'تشخیصی رپورٹ کلپ بورڈ پر کاپی ہو گئی۔',
    xrayDownloadedToast: 'تشخیصی رپورٹ .txt فائل کے طور پر محفوظ ہو گئی۔',
  },
} as const;

export function getWebFallbackCopy(lang?: string | null) {
  return WEB_FALLBACK_COPY[resolveWebFallbackLocale(lang)];
}
