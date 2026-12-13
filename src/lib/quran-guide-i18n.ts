/**
 * Siraj — Quran Guide & Quran UI Multi-Language Translations
 * Complete, natural, idiomatic localization across supported app languages:
 * en (English), ur (اردو), ar (العربية), bn (বাংলা), ru (Русский), fr (Français)
 */

import type { LanguageCode } from './language-config';
import { QURAN_RECITERS } from './quran-reciters';

const RECITER_COUNT = QURAN_RECITERS.length;
const RECITER_COUNT_EN = String(RECITER_COUNT);
const RECITER_COUNT_AR = String(RECITER_COUNT).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const RECITER_COUNT_UR = String(RECITER_COUNT).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const RECITER_COUNT_BN = String(RECITER_COUNT).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

export interface QuranGuideCard {
  id: 'mushaf' | 'tilawah' | 'wbw' | 'tafsir' | 'hifz' | 'modes' | 'khatmah' | 'sajdah';
  badge: string;
  title: string;
  description: string;
  tip: string;
}

export interface QuranGuideData {
  title: string;
  subtitle: string;
  stepPrefix: string;
  stepSuffix?: string;
  tipLabel?: string;
  cards: QuranGuideCard[];
  footer: string;
  footerHighlight: string;
  gotIt: string;
}

export interface QuranUIStrings {
  welcomeBannerTitle: string;
  welcomeBannerDesc: string;
  seeHow: string;
  guideBtn: string;
  studyBtn: string;
  quranBack: string;
  page: string;
  juz: string;
  subToolbarHint: {
    tapWord: string;
    meaning: string;
    tapMedallion: string;
    tafsir: string;
  };
  autoPageOn: string;
  syncAudio: string;
  subtitleStats: string;
  continueReading: string;
  resume: string;
  khatmah: string;
  startPlan: string;
  tilawah: string;
  tilawahSub: string;
  oftenRead: string;
  searchPlaceholder: string;
  jump: string;
  surahsTab: string;
  juzTab: string;
  pagesTab: string;
  savedTab: string;
  all: string;
  meccan: string;
  medinan: string;
  verseOfTheDay: string;
  readInSurah: string;
  study: string;
  jewel: string;
  paper: string;
  night: string;
  scan: string;
  tajweed: string;
  prev: string;
  next: string;
  ayahs: string;
  mushafFormatHeader: string;
  format7Lines: string;
  format7LinesSub: string;
  format13Lines: string;
  format13LinesSub: string;
  format15Lines: string;
  format15LinesSub: string;
}

export interface AppearanceUIStrings {
  language: string;
  appThemeTitle: string;
  appThemeSubtitle: string;
  fluidAnimationsTitle: string;
  fluidAnimationsSubtitle: string;
  salamGreetingTitle: string;
  salamGreetingSubtitle: string;
  splashWelcomeTitle: string;
  splashWelcomeSubtitle: string;
  splashScreenTitle: string;
  splashScreenSubtitle: string;
  timeFormat24Title: string;
  timeFormat24Subtitle: string;
  themedIconsTitle: string;
  themedIconsSubtitle: string;
}

const GUIDE_TRANSLATIONS: Record<LanguageCode, QuranGuideData> = {
  en: {
    title: 'Quran Features Guide',
    subtitle: 'v3.1.0 interactive tools across 114 Surahs & 604 Pages',
    stepPrefix: 'Step',
    tipLabel: '💡 Tip:',
    cards: [
      {
        id: 'mushaf',
        badge: '3 Mushaf Layouts',
        title: '📜 7L / 13L / 15L Mushaf & Cards View',
        description: 'Switch instantly between 7-Line (Large Print), 13-Line (Indo-Pak), and 15-Line (Madinah Uthmani) layouts, or switch to scrollable Cards View (20px–44px font).',
        tip: 'Tap 7L, 13L, or 15L in the Reader header anytime; large 7L pages show step indicators for effortless reading.',
      },
      {
        id: 'tilawah',
        badge: `${RECITER_COUNT_EN} Reciters`,
        title: '🎧 Siraj Tilawah Player & Auto-Page Turn',
        description: `Stream or save full Surahs from ${RECITER_COUNT_EN} curated reciters with 7 speeds (0.5×–2×), Ayah Pause (0–5s / Match Ayah), Sleep Timer (15m–End of Surah), Interval Loops & lock-screen controls.`,
        tip: 'Keep 🔄 Auto-Page ON so the Mushaf flips pages in real time with the highlighted Ayah.',
      },
      {
        id: 'wbw',
        badge: 'Word Study',
        title: '👆 Word-by-Word Tap & Qari Pronunciation',
        description: 'Tap any Arabic word on the Mushaf page to inspect its exact English meaning, transliteration, and Arabic root word.',
        tip: 'Tap the word audio button inside the popup (or word pills in Cards mode) to hear exact Qari pronunciation.',
      },
      {
        id: 'tafsir',
        badge: 'Tafsir, Trans & Notes',
        title: 'Translations (12), Tafsirs (13) & Notes',
        description: 'Tap any verse medallion or Study to compare 12 translations (English, Urdu, Bengali, Russian, French, Turkish, Indonesian) alongside 13 Tafsirs plus Personal Notes.',
        tip: 'Save offline Surah Translation/Tafsir packs and organize personal Ayah Notes across 4 tags: Reflection, Tafsir, Dua & Memorization.',
      },
      {
        id: 'hifz',
        badge: 'Hifz & Clip Studio',
        title: '🔁 Hifz Memorizer & Clip Studio',
        description: 'Inside Study → Hifz, loop any verse range (2×, 3×, 5×, ∞), enable Recite Pause after the Qari, and blur Arabic or translation words to test recall.',
        tip: 'Tap Clip Studio (🎬) from the Reader header or Study sheet to export shareable Ayah cards and reels.',
      },
      {
        id: 'modes',
        badge: '4 Modes + Tajweed',
        title: '🎨 4 Reading Modes & Tajweed Colours',
        description: 'Choose Jewel, Paper, Night (OLED), or Scan surfaces, and toggle live 🎨 Tajweed colour-coding for Ghunnah, Ikhfa, Idgham, Iqlab, Qalqalah, Madd & Waqf.',
        tip: 'Tap any coloured rule chip in the Tajweed legend bar to learn the exact rule while reading.',
      },
      {
        id: 'khatmah',
        badge: 'Smart Progress',
        title: '📖 Smart Khatmah & 5-Colour Auto-Bookmarks',
        description: 'Pick 7, 30, 60, or 90-day presets—or custom 7–365 days—with live Hasanat tracking and automatic daily page recalibration.',
        tip: 'Use 5 coloured bookmarks (Emerald, Gold, Sapphire, Violet, Ruby) with Auto-move to track every Juz seamlessly.',
      },
      {
        id: 'sajdah',
        badge: '14 + 1 Sajdah & Sunnah',
        title: '🕌 Sajdah Tracker & 5 Waqt Sunnah Surahs',
        description: "Tracks all 15 Quranic Sajdah verses (14 agreed + 1 Shafi'i) with in-reader detection, Tilawah prompts & Makruh time warnings.",
        tip: 'Jump directly from the Quran hub spotlight to the 5 daily Sunnah Surahs: Ya-Sin, Ar-Rahman, Al-Kahf (Jumu\'ah), Al-Waqi\'ah & Al-Mulk.',
      },
    ],
    footer: 'Open anytime via',
    footerHighlight: '? Guide',
    gotIt: 'Got It',
  },

  ur: {
    title: 'قرآن فیچرز گائیڈ',
    subtitle: '114 سورتوں اور 604 صفحات کے مکمل جدید فیچرز',
    stepPrefix: 'مرحلہ',
    tipLabel: '💡 مشورہ:',
    cards: [
      {
        id: 'mushaf',
        badge: '3 مصحف لے آؤٹ',
        title: '📜 7، 13 اور 15 سطری مصحف اور کارڈز ویو',
        description: 'کسی بھی وقت 7 سطری (بڑا خط)، 13 سطری (انڈو پاک) اور 15 سطری (مدنی مصحف) کے درمیان سوئچ کریں، یا 20px تا 44px فونٹ کے ساتھ کارڈز ویو استعمال کریں۔',
        tip: 'ریڈر کے اوپر موجود 7L، 13L یا 15L بٹن سے مصحف کی سطریں فوراً تبدیل کریں۔',
      },
      {
        id: 'tilawah',
        badge: `${RECITER_COUNT_EN} قاری صاحبان`,
        title: '🎧 سراج تلاوت پلیئر اور خودکار صفحہ پلٹنا',
        description: `${RECITER_COUNT_EN} منتخب قاری صاحبان کی آواز میں تلاوت 7 اسپیڈز (0.5× تا 2×)، آیت وقفہ، سلیپ ٹائمر، رینج لوپ اور لاک اسکرین کنٹرولز کے ساتھ سنیں یا آف لائن محفوظ کریں۔`,
        tip: '🔄 Auto-Page ON رکھیں تاکہ تلاوت کی جاری آیت کے ساتھ صفحہ خودکار طور پر آگے بڑھتا رہے۔',
      },
      {
        id: 'wbw',
        badge: 'لفظی مطالعہ',
        title: '👆 لفظ بہ لفظ معنی اور قاری کا تلفظ',
        description: 'مصحف کے صفحے پر کسی بھی عربی لفظ پر ٹیپ کر کے اس کا درست انگریزی ترجمہ، تلفظ اور عربی مادہ (Root) دیکھیں۔',
        tip: 'پاپ اپ میں اسپیکر بٹن پر ٹیپ کریں تاکہ قاری کی آواز میں اس مخصوص لفظ کا تلفظ سن سکیں۔',
      },
      {
        id: 'tafsir',
        badge: 'تراجم، تفاسیر و نوٹس',
        title: '12 تراجم، 13 تفاسیر اور ذاتی نوٹس',
        description: 'آیت نمبر یا Study پر ٹیپ کر کے 12 تراجم (اردو: جالندھری، مودودی، جوناگڑھی؛ انگریزی و دیگر زبانیں) اور 13 تفاسیر کے ساتھ ذاتی نوٹس دیکھیں۔',
        tip: 'آف لائن سورت پیک محفوظ کریں اور اپنے نوٹس کو 4 ٹیگز (Reflection، Tafsir، Dua، Memorization) میں منظم رکھیں۔',
      },
      {
        id: 'hifz',
        badge: 'حفظ و کلپ اسٹوڈیو',
        title: '🔁 حفظ انجن اور قرآن کلپ اسٹوڈیو',
        description: 'Study → Hifz میں آیات کا دائرہ منتخب کر کے بار بار دہرائیں، قاری کے بعد تلاوت کا وقفہ لگائیں اور عربی یا ترجمہ دھندلا کر کے یادداشت آزمائیں۔',
        tip: 'ریڈر سے کلپ اسٹوڈیو (🎬) کھول کر آیات کے خوبصورت کارڈز اور ویڈیو کلپس تیار کریں۔',
      },
      {
        id: 'modes',
        badge: '4 موڈز و تجوید',
        title: '🎨 4 تلاوت موڈز اور تجوید کے رنگ',
        description: 'جیول، پیپر، نائٹ (OLED) یا اسکین موڈ چنیں، اور غنہ، اخفاء، ادغام، اقلاب، قلقلہ، مد اور وقف کے قواعد کو رنگین دیکھیں۔',
        tip: 'تجوید بار میں کسی بھی رنگین قاعدے پر ٹیپ کر کے پڑھنے کا صحیح طریقہ فوری دیکھیں۔',
      },
      {
        id: 'khatmah',
        badge: 'سمارٹ پیش رفت',
        title: '📖 سمارٹ ختمہ اور 5 رنگین آٹو بوک مارکس',
        description: '7، 30، 60 یا 90 دن (یا اپنی مرضی کے 7 تا 365 دن) کا ختمہ ہدف سیٹ کریں جو روزانہ صفحات کا حساب اور حسنات خودکار اپڈیٹ رکھتا ہے۔',
        tip: '5 رنگین بوک مارکس (Emerald، Gold، Sapphire، Violet، Ruby) میں Auto-move فعال کریں تاکہ ربن ہر صفحے پر ساتھ چلے۔',
      },
      {
        id: 'sajdah',
        badge: '14+1 سجدے اور سنت سورتیں',
        title: '🕌 سجدہ تلاوت ٹریکر اور 5 مسنون سورتیں',
        description: 'قرآن کی تمام 15 سجدہ تلاوت آیات (14 متفقہ + 1 شافعی) کو ریڈر الرٹ، مکروہ اوقات کی تنبیہ اور مکمل ریکارڈ کے ساتھ ٹریک کریں۔',
        tip: 'قرآن ہب سے یٰسین، الرحمٰن، الکہف (جمعہ کی ترجیح)، الواقعہ اور الملک تک ایک ٹیپ میں پہنچیں۔',
      },
    ],
    footer: 'کسی بھی وقت دستیاب بذریعہ',
    footerHighlight: '? Guide',
    gotIt: 'سمجھ آ گیا',
  },

  ar: {
    title: 'دليل ميزات القرآن',
    subtitle: 'أدوات الإصدار 3.1.0 عبر ١١٤ سورة و٦٠٤ صفحات',
    stepPrefix: 'الخطوة',
    tipLabel: '💡 نصيحة:',
    cards: [
      {
        id: 'mushaf',
        badge: '٣ تخطيطات للمصحف',
        title: '📜 مصحف ٧ / ١٣ / ١٥ سطراً وعرض البطاقات',
        description: 'بدّل فوراً بين مصحف ٧ أسطر (خط كبير) و١٣ سطراً (نستعليق/باكستاني) و١٥ سطراً (مصحف المدينة)، أو عرض البطاقات بحجم خط من 20px إلى 44px.',
        tip: 'اضغط على 7L أو 13L أو 15L في الشريط العلوي داخل القارئ في أي وقت.',
      },
      {
        id: 'tilawah',
        badge: `${RECITER_COUNT_AR} قارئاً`,
        title: '🎧 مشغّل سراج للتلاوة وتقليب الصفحات التلقائي',
        description: `استمع أو احفظ السور بصوت ${RECITER_COUNT_AR} قارئاً مع ٧ سرعات (0.5×–2×) ومهلة الآية ومؤقت النوم وتكرار النطاق والتحكم من شاشة القفل.`,
        tip: 'أبقِ ميزة 🔄 Auto-Page مفعّلة لتقليب صفحة المصحف تلقائياً مع الآية المقروءة.',
      },
      {
        id: 'wbw',
        badge: 'معاني الكلمات',
        title: '👆 دراسة كلمة بكلمة والنطق الصوتي',
        description: 'اضغط على أي كلمة عربية في صفحة المصحف لعرض معناها الدقيق واللفظ اللاتيني وجذرها العربي.',
        tip: 'اضغط على زر الصوت في النافذة للاستماع إلى نطق الكلمة بصوت القارئ.',
      },
      {
        id: 'tafsir',
        badge: 'التفاسير والتراجم والملاحظات',
        title: '١٢ ترجمة و١٣ تفسيراً وملاحظات الآيات',
        description: 'افتح الدراسة الشاملة لأي آية للمقارنة بين ١٢ ترجمة و١٣ تفسيراً (بالعربية والأردية والإنجليزية والبنغالية) مع كتابة ملاحظاتك الشخصية.',
        tip: 'احفظ حزم التفسير والترجمة لكل سورة بدون إنترنت وصنّف ملاحظاتك في ٤ وسوم.',
      },
      {
        id: 'hifz',
        badge: 'الحفظ واستوديو المقاطع',
        title: '🔁 محرك الحفظ واستوديو المقاطع',
        description: 'في Study ← الحفظ، كرّر أي نطاق آيات مع مهلة للترديد وخيار إخفاء النص العربي أو الترجمة لاختبار الحفظ.',
        tip: 'افتح استوديو المقاطع (🎬) لإنشاء بطاقات ومقاطع قرآنية جاهزة للمشاركة.',
      },
      {
        id: 'modes',
        badge: '٤ أوضاع وتجويد',
        title: '🎨 ٤ أوضاع للقراءة وألوان التجويد',
        description: 'اختر الجوهرة أو الورقي أو الليلي (OLED) أو المصوّر، وفعّل تلوين أحكام الغنة والإخفاء والإدغام والإقلاب والقلقلة والمد والوقف.',
        tip: 'اضغط على أي حكم في شريط التجويد لمعرفة طريقة نطقه أثناء التلاوة.',
      },
      {
        id: 'khatmah',
        badge: 'المتابعة الذكية',
        title: '📖 الختمة الذكية و٥ علامات ملونة متحركة',
        description: 'اختر خطة ٧ أو ٣٠ أو ٦٠ أو ٩٠ يوماً (أو مدة مخصصة ٧–٣٦٥ يوماً) مع عداد الحسنات وتعديل الورد اليومي تلقائياً.',
        tip: 'فعّل النقل التلقائي في أي من العلامات الـ٥ الملونة لتتبع قراءتك مع كل صفحة.',
      },
      {
        id: 'sajdah',
        badge: '١٤+١ سجدة والسنن',
        title: '🕌 متتبّع سجدات التلاوة و٥ سور مسنونة',
        description: 'يرصد جميع آيات السجود الـ١٥ (١٤ متفق عليها + ١ عند الشافعية) مع تنبيه التلاوة والتحذير من الأوقات المكروهة.',
        tip: 'انتقل سريعاً من واجهة القرآن إلى سور يس والرحمن والكهف (يوم الجمعة) والواقعة والملك.',
      },
    ],
    footer: 'متاح في أي وقت عبر',
    footerHighlight: '? Guide',
    gotIt: 'حسناً فهمت',
  },

  bn: {
    title: 'কুরআন ফিচার গাইড',
    subtitle: '১১০+ সূরা ও ৬০৪ পৃষ্ঠাজুড়ে v3.1.0 এর সকল স্মার্ট ফিচার',
    stepPrefix: 'ধাপ',
    tipLabel: '💡 পরামর্শ:',
    cards: [
      {
        id: 'mushaf',
        badge: '৩টি মুসহাফ লেআউট',
        title: '📜 ৭, ১৩ ও ১৫ লাইনের মুসহাফ এবং কার্ডস ভিউ',
        description: 'যেকোনো সময় ৭-লাইন (বড় অক্ষর), ১৩-লাইন (ইন্দো-পাক) ও ১৫-লাইন (মদিনা মুসহাফ) বদলান অথবা ২০–৪৪ পিক্সেল ফন্টে কার্ডস ভিউতে পড়ুন।',
        tip: 'রিডারের উপরের বারে 7L, 13L বা 15L বোতামে ট্যাপ করে সহজেই ফরম্যাট পরিবর্তন করুন।',
      },
      {
        id: 'tilawah',
        badge: `${RECITER_COUNT_BN} জন কারী`,
        title: '🎧 সিরাজ তিলাওয়াত প্লেয়ার ও অটো-পেজ টার্ন',
        description: `${RECITER_COUNT_BN} জন কারীর তিলাওয়াত ৭টি স্পিড (0.5×–2×), আয়াত বিরতি, স্লিপ টাইমার, রেঞ্জ লুপ এবং লক-স্ক্রিন কন্ট্রোলসহ শুনুন বা অফলাইনে সংরক্ষণ করুন।`,
        tip: '🔄 Auto-Page ON চালু রাখলে তিলাওয়াতের সাথে সাথে মুসহাফের পৃষ্ঠা নিজেই উল্টে যাবে।',
      },
      {
        id: 'wbw',
        badge: 'শব্দার্থ পাঠ',
        title: '👆 শব্দে শব্দে অর্থ ও কারীর উচ্চারণ',
        description: 'মুসহাফের যেকোনো আরবি শব্দে ট্যাপ করে তার সঠিক ইংরেজি অর্থ, উচ্চারণ ও মূল শব্দ (Root Word) জানুন।',
        tip: 'পপআপে অডিও বোতামে চাপ দিয়ে কারীর কণ্ঠে সেই শব্দটির বিশুদ্ধ উচ্চারণ শুনুন।',
      },
      {
        id: 'tafsir',
        badge: 'তাফসির, অনুবাদ ও নোট',
        title: '১২টি অনুবাদ, ১৩টি তাফসির ও আয়াত নোটস',
        description: 'আয়াত নম্বর বা Study-তে ট্যাপ করে ১২টি ভাষার অনুবাদ ও ১৩টি তাফসিরের পাশাপাশি ৪টি ট্যাগে আপনার ব্যক্তিগত নোট সংরক্ষণ করুন।',
        tip: 'অফলাইনে সূরাভিত্তিক তাফসির ও অনুবাদ ডাউনলোড করে ইন্টারনেট ছাড়াই পড়ুন।',
      },
      {
        id: 'hifz',
        badge: 'হিফজ ও ক্লিপ স্টুডিও',
        title: '🔁 হিফজ ইঞ্জিন ও ক্লিপ স্টুডিও',
        description: 'Study → Hifz-এ আয়াতের রেঞ্জ লুপ করুন, কারীর পর আবৃত্তির বিরতি দিন এবং আরবি বা অনুবাদ ঝাপসা করে মুখস্থ যাচাই করুন।',
        tip: 'সুন্দর আয়াত কার্ড ও ভিডিও রিল বানাতে রিডার থেকে ক্লিপ স্টুডিও (🎬) খুলুন।',
      },
      {
        id: 'modes',
        badge: '৪টি মোড ও তাজবিদ',
        title: '🎨 ৪টি পাঠ মোড ও তাজবিদ রঙ',
        description: 'জুয়েল, পেপার, নাইট (OLED) বা স্ক্যান মোড বেছে নিন এবং গুন্নাহ, ইখফা, ইদগাম, ইকলাব, কলকলাহ, মাদ ও ওয়াকফের রঙিন নিয়ম দেখুন।',
        tip: 'তাজবিদ বারের যেকোনো রঙে ট্যাপ করে পড়ার সময়ই নিয়মটি দেখে নিন।',
      },
      {
        id: 'khatmah',
        badge: 'স্মার্ট অগ্রগতি',
        title: '📖 স্মার্ট খতম ও ৫-রঙিন অটো-বুকমার্ক',
        description: '৭, ৩০, ৬০, ৯০ দিন বা কাস্টম ৭–৩৬৫ দিনের খতম লক্ষ্য সেট করুন যা প্রতিদিন স্বয়ংক্রিয়ভাবে লক্ষ্যমাত্রা ও হাসানাত হিসাব রাখে।',
        tip: '৫টি রঙের বুকমার্কে Auto-move চালু থাকলে পৃষ্ঠা উল্টানোর সাথে বুকমার্ক এগিয়ে যাবে।',
      },
      {
        id: 'sajdah',
        badge: '১৪+১ সিজদাহ ও সুন্নাহ',
        title: '🕌 সিজদায়ে তিলাওয়াত ট্র্যাকার ও ৫টি সুন্নাহ সূরা',
        description: 'কুরআনের সব ১৫টি সিজদাহ আয়াত (১৪টি সর্বসম্মত + ১টি শাফেয়ি) রিডার এলার্ট ও মাকরুহ সময়ের সতর্কতাসহ ট্র্যাক করুন।',
        tip: 'ইয়াসিন, আর-রহমান, আল-কাহফ (জুমুআ), আল-ওয়াকিয়াহ ও আল-মুলক দ্রুত খুলুন।',
      },
    ],
    footer: 'যেকোনো সময় দেখুন',
    footerHighlight: '? Guide',
    gotIt: 'বুঝেছি',
  },

  ru: {
    title: 'Руководство по функциям Корана',
    subtitle: 'Инструменты v3.1.0 для всех 114 сур и 604 страниц',
    stepPrefix: 'Шаг',
    tipLabel: '💡 Совет:',
    cards: [
      {
        id: 'mushaf',
        badge: '3 формата Мусхафа',
        title: '📜 7 / 13 / 15 строк Мусхафа и режим карточек',
        description: 'Переключайтесь между 7-строчным (крупный шрифт), 13-строчным (индо-пак) и 15-строчным (мединским) Мусхафом или видом карточек (20–44px).',
        tip: 'Нажимайте 7L, 13L или 15L в верхней панели ридера в любое время.',
      },
      {
        id: 'tilawah',
        badge: `${RECITER_COUNT_EN} чтецов`,
        title: '🎧 Плеер Сирадж Тилява и автоперелистывание',
        description: `${RECITER_COUNT_EN} чтецов, 7 скоростей (0.5×–2×), пауза после аята, таймер сна, повтор фрагментов, управление с экрана блокировки и офлайн-загрузка сур.`,
        tip: 'Включите 🔄 Auto-Page ON, чтобы страницы Мусхафа перелистывались автоматически вслед за чтением.',
      },
      {
        id: 'wbw',
        badge: 'Пословный разбор',
        title: '👆 Пословный перевод и произношение',
        description: 'Нажмите на любое арабское слово в Мусхафе, чтобы увидеть его точный перевод, транскрипцию и арабский корень.',
        tip: 'Нажмите кнопку аудио во всплывающем окне, чтобы услышать произношение чтеца.',
      },
      {
        id: 'tafsir',
        badge: 'Тафсир, переводы и заметки',
        title: '12 переводов, 13 тафсиров и личные заметки',
        description: 'Сравнивайте 12 переводов и 13 тафсиров (на урду, английском, арабском, русском, французском и др.) и сохраняйте личные заметки по 4 тегам.',
        tip: 'Скачивайте пакеты переводов и тафсиров по сурам для чтения без интернета.',
      },
      {
        id: 'hifz',
        badge: 'Хифз и Клип-студия',
        title: '🔁 Движок Хифза и Клип-студия',
        description: 'В Study → Hifz зацикливайте диапазон аятов, включайте паузу для повтора и размытие текста для проверки памяти.',
        tip: 'Открывайте Клип-студию (🎬) из ридера для создания карточек и видеоклипов с аятами.',
      },
      {
        id: 'modes',
        badge: '4 режима и таджвид',
        title: '🎨 4 режима чтения и цвета таджвида',
        description: 'Темы Jewel, Paper, Night (OLED) и Scan, а также цветовая подсветка правил Гунна, Ихфа, Идгам, Икляб, Калькаля, Мадд и Вакф.',
        tip: 'Нажимайте на цветные теги в полосе таджвида для быстрой подсказки правила.',
      },
      {
        id: 'khatmah',
        badge: 'Умный хатм',
        title: '📖 Умный хатм и 5 цветных автозакладок',
        description: 'Планы на 7, 30, 60, 90 дней (или свой срок 7–365 дней) с подсчётом хасаната и автопересчётом страниц.',
        tip: 'Включите Auto-move на любой из 5 цветных закладок — она будет следовать за страницами.',
      },
      {
        id: 'sajdah',
        badge: '14+1 сажда и сунны',
        title: '🕌 Трекер Сажды тилява и 5 сур Сунны',
        description: 'Учёт всех 15 аятов сажды (14 общепризнанных + 1 шафиитский) с уведомлениями в ридере и проверкой времени макрух.',
        tip: 'Быстрый доступ к сурам Йа Син, Ар-Рахман, Аль-Кахф (пятница), Аль-Вакиа и Аль-Мульк.',
      },
    ],
    footer: 'Открыть в любой момент через',
    footerHighlight: '? Guide',
    gotIt: 'Понятно',
  },

  fr: {
    title: 'Guide des fonctionnalités du Coran',
    subtitle: 'Outils v3.1.0 sur les 114 sourates et 604 pages',
    stepPrefix: 'Étape',
    tipLabel: '💡 Conseil :',
    cards: [
      {
        id: 'mushaf',
        badge: '3 formats de Mushaf',
        title: '📜 Mushaf 7 / 13 / 15 lignes & vue Cartes',
        description: 'Basculez entre 7 lignes (grand format), 13 lignes (Indo-Pak) et 15 lignes (Médine), ou passez en mode Cartes défilables (20px–44px).',
        tip: 'Touchez 7L, 13L ou 15L dans la barre du lecteur pour changer de format à tout moment.',
      },
      {
        id: 'tilawah',
        badge: `${RECITER_COUNT_EN} récitateurs`,
        title: '🎧 Lecteur Siraj Tilawah & page automatique',
        description: `${RECITER_COUNT_EN} récitateurs, 7 vitesses (0.5×–2×), pause entre versets, minuterie de sommeil, boucles personnalisées, écran verrouillé et mode hors ligne.`,
        tip: 'Laissez 🔄 Auto-Page ON pour tourner les pages automatiquement au rythme de la récitation.',
      },
      {
        id: 'wbw',
        badge: 'Mot à mot',
        title: '👆 Étude mot à mot et prononciation audio',
        description: 'Touchez n’importe quel mot arabe sur le Mushaf pour consulter sa traduction exacte, sa phonétique et sa racine.',
        tip: 'Appuyez sur le bouton audio pour entendre le mot prononcé par le récitateur.',
      },
      {
        id: 'tafsir',
        badge: 'Tafsir, trad. & notes',
        title: '12 traductions, 13 Tafsirs & notes de verset',
        description: 'Comparez 12 traductions et 13 Tafsirs dans Étude, enregistrez des sourates hors ligne et classez vos notes personnelles selon 4 étiquettes.',
        tip: 'Appuyez sur un numéro de verset pour accéder aux Tafsirs, traductions et notes.',
      },
      {
        id: 'hifz',
        badge: 'Hifz & Studio Clip',
        title: '🔁 Moteur Hifz & Studio Clip',
        description: 'Dans Study → Hifz, bouclez une plage de versets, activez la pause de récitation et floutez les mots pour tester votre mémorisation.',
        tip: 'Ouvrez le Studio Clip (🎬) pour générer des cartes images et vidéos de versets.',
      },
      {
        id: 'modes',
        badge: '4 modes + Tajwid',
        title: '🎨 4 modes de lecture & couleurs de Tajwid',
        description: 'Choisissez Joyau, Papier, Nuit (OLED) ou Scan, et activez le code couleur Tajwid (Ghunnah, Ikhfa, Idgham, Iqlab, Qalqalah, Madd, Waqf).',
        tip: 'Touchez n’importe quel badge dans la barre Tajwid pour afficher sa règle.',
      },
      {
        id: 'khatmah',
        badge: 'Suivi intelligent',
        title: '📖 Khatmah & 5 marque-pages auto-mobiles',
        description: 'Objectifs sur 7, 30, 60 ou 90 jours (ou 7–365 jours sur mesure) avec compteur Hasanat et recalibrage quotidien.',
        tip: 'Activez Auto-move sur l’un des 5 marque-pages colorés pour qu’il suive chaque page.',
      },
      {
        id: 'sajdah',
        badge: '14+1 Sajdah & Sunnah',
        title: '🕌 Suivi Sajdah & 5 sourates quotidiennes Sunnah',
        description: 'Suit les 15 versets de prosternation (14 unanimes + 1 Chafiite) avec alerte en lecture et garde-fou contre les horaires Makruh.',
        tip: 'Accès direct depuis l’accueil Coran à Ya-Sin, Ar-Rahman, Al-Kahf (vendredi), Al-Waqi’ah et Al-Mulk.',
      },
    ],
    footer: 'Disponible à tout moment via',
    footerHighlight: '? Guide',
    gotIt: 'Compris',
  },
};

const UI_STRINGS: Record<LanguageCode, QuranUIStrings> = {
  en: {
    welcomeBannerTitle: 'Explore New Quran Tools',
    welcomeBannerDesc: 'Word meaning, Hifz & Tajweed',
    seeHow: 'See How →',
    guideBtn: 'Guide',
    studyBtn: 'Study',
    quranBack: 'Quran',
    page: 'Page',
    juz: 'Juz',
    subToolbarHint: {
      tapWord: 'Tap word',
      meaning: 'Meaning',
      tapMedallion: 'Tap',
      tafsir: 'Tafsir',
    },
    autoPageOn: '🔄 Auto-Page ON',
    syncAudio: '📍 Sync Audio',
    subtitleStats: '114 Surahs • 30 Juz • 604 Pages',
    continueReading: 'Continue:',
    resume: 'Resume →',
    khatmah: 'Khatmah',
    startPlan: 'Start 30–90d Plan',
    tilawah: 'Tilawah',
    tilawahSub: `${RECITER_COUNT_EN} Reciters • Gapless`,
    oftenRead: 'Sunnah Surahs',
    searchPlaceholder: 'Search Surah, Juz, Page...',
    jump: 'Jump',
    surahsTab: 'Surahs',
    juzTab: 'Juz',
    pagesTab: 'Pages',
    savedTab: '★ Saved',
    all: 'All',
    meccan: 'Meccan',
    medinan: 'Medinan',
    verseOfTheDay: 'Verse of the Day',
    readInSurah: 'Read in Surah',
    study: 'Study',
    jewel: 'Jewel',
    paper: 'Paper',
    night: 'Night',
    scan: 'Scan',
    tajweed: 'Tajweed',
    prev: 'Prev',
    next: 'Next',
    ayahs: 'AYAHS',
    mushafFormatHeader: '📖 Quran Mushaf Format',
    format7Lines: '7 Lines',
    format7LinesSub: 'Large Print',
    format13Lines: '13 Lines',
    format13LinesSub: 'Indo-Pak',
    format15Lines: '15 Lines',
    format15LinesSub: 'Madinah',
  },
  ur: {
    welcomeBannerTitle: 'قرآن کے نئے فیچرز دریافت کریں',
    welcomeBannerDesc: 'لفظی معانی، حفظ اور تجوید',
    seeHow: 'طریقہ دیکھیں ←',
    guideBtn: 'گائیڈ',
    studyBtn: 'مطالعہ',
    quranBack: 'قرآن',
    page: 'صفحہ',
    juz: 'پارہ',
    subToolbarHint: {
      tapWord: 'لفظ پر ٹیپ',
      meaning: 'معنی',
      tapMedallion: 'ٹیپ',
      tafsir: 'تفسیر',
    },
    autoPageOn: '🔄 خودکار صفحہ فعال',
    syncAudio: '📍 آڈیو پر جائیں',
    subtitleStats: '۱۱۴ سورتیں • ۳۰ پارے • ۶۰۴ صفحات',
    continueReading: 'جاری رکھیں:',
    resume: 'دوبارہ شروع کریں ←',
    khatmah: 'ختمہ',
    startPlan: '۳۰–۹۰ دن کا منصوبہ شروع کریں',
    tilawah: 'تلاوت',
    tilawahSub: `${RECITER_COUNT_UR} قراء • بلاتعطل`,
    oftenRead: 'مسنون سورتیں',
    searchPlaceholder: 'سورہ، پارہ، یا صفحہ تلاش کریں...',
    jump: 'چھلانگ',
    surahsTab: 'سورتیں',
    juzTab: 'پارے',
    pagesTab: 'صفحات',
    savedTab: '★ محفوظ شدہ',
    all: 'تمام',
    meccan: 'مکی',
    medinan: 'مدنی',
    verseOfTheDay: 'آج کی آیت',
    readInSurah: 'سورہ میں پڑھیں',
    study: 'مطالعہ',
    jewel: 'جواہر',
    paper: 'کاغذ',
    night: 'رات',
    scan: 'اسکین',
    tajweed: 'تجوید',
    prev: 'پچھلا',
    next: 'اگلا',
    ayahs: 'آیات',
    mushafFormatHeader: '📖 قرآن مصحف فارمیٹ',
    format7Lines: '7 سطری',
    format7LinesSub: 'بڑے حروف',
    format13Lines: '13 سطری',
    format13LinesSub: 'انڈو پاک',
    format15Lines: '15 سطری',
    format15LinesSub: 'مدینہ منورہ',
  },
  ar: {
    welcomeBannerTitle: 'اكتشف أدوات القرآن الجديدة',
    welcomeBannerDesc: 'معاني الكلمات، الحفظ والتجويد',
    seeHow: 'تعرّف عليها ←',
    guideBtn: 'الدليل',
    studyBtn: 'دراسة',
    quranBack: 'القرآن',
    page: 'صفحة',
    juz: 'جزء',
    subToolbarHint: {
      tapWord: 'اضغط الكلمة',
      meaning: 'المعنى',
      tapMedallion: 'اضغط',
      tafsir: 'التفسير',
    },
    autoPageOn: '🔄 تقليب تلقائي',
    syncAudio: '📍 مزامنة التلاوة',
    subtitleStats: '١١٤ سورة • ٣٠ جزء • ٦٠٤ صفحة',
    continueReading: 'متابعة:',
    resume: 'استئناف ←',
    khatmah: 'ختمة',
    startPlan: 'ابدأ خطة ٣٠–٩٠ يوم',
    tilawah: 'تلاوة',
    tilawahSub: `${RECITER_COUNT_AR} قارئ • متواصل`,
    oftenRead: 'السور المسنونة',
    searchPlaceholder: 'ابحث عن سورة، جزء، صفحة...',
    jump: 'انتقال',
    surahsTab: 'السور',
    juzTab: 'الأجزاء',
    pagesTab: 'الصفحات',
    savedTab: '★ المحفوظات',
    all: 'الكل',
    meccan: 'مكية',
    medinan: 'مدنية',
    verseOfTheDay: 'آية اليوم',
    readInSurah: 'اقرأ في السورة',
    study: 'دراسة',
    jewel: 'جوهر',
    paper: 'ورق',
    night: 'ليلي',
    scan: 'مسح',
    tajweed: 'تجويد',
    prev: 'السابق',
    next: 'التالي',
    ayahs: 'آيات',
    mushafFormatHeader: '📖 نوع المصحف الشريف',
    format7Lines: '٧ أسطر',
    format7LinesSub: 'خط كبير',
    format13Lines: '١٣ سطرًا',
    format13LinesSub: 'إندو-باك',
    format15Lines: '١٥ سطرًا',
    format15LinesSub: 'المدينة',
  },
  bn: {
    welcomeBannerTitle: 'কুরআনের নতুন ফিচারসমূহ জানুন',
    welcomeBannerDesc: 'শব্দার্থ, হিফজ ও তাজবিদ',
    seeHow: 'কীভাবে দেখুন →',
    guideBtn: 'গাইড',
    studyBtn: 'পাঠ',
    quranBack: 'কুরআন',
    page: 'পৃষ্ঠা',
    juz: 'পারা',
    subToolbarHint: {
      tapWord: 'শব্দে ট্যাপ',
      meaning: 'অর্থ',
      tapMedallion: 'ট্যাপ',
      tafsir: 'তাফসির',
    },
    autoPageOn: '🔄 অটো-পৃষ্ঠা চালু',
    syncAudio: '📍 অডিও মিলান',
    subtitleStats: '১১৪ টি সূরা • ৩০ পারা • ৬০৪ পৃষ্ঠা',
    continueReading: 'চালিয়ে যান:',
    resume: 'পুনরায় শুরু →',
    khatmah: 'খতম',
    startPlan: '৩০–৯০ দিনের পরিকল্পনা শুরু করুন',
    tilawah: 'তিলাওয়াত',
    tilawahSub: `${RECITER_COUNT_BN} ক্বারী • বিরতিহীন`,
    oftenRead: 'সুন্নাত সূরাসমূহ',
    searchPlaceholder: 'সূরা, পারা, পৃষ্ঠা খুঁজুন...',
    jump: 'যান',
    surahsTab: 'সূরাসমূহ',
    juzTab: 'পারা',
    pagesTab: 'পৃষ্ঠা',
    savedTab: '★ সংরক্ষিত',
    all: 'সব',
    meccan: 'মাক্কী',
    medinan: 'মাদানী',
    verseOfTheDay: 'আজকের আয়াত',
    readInSurah: 'সূরা থেকে পড়ুন',
    study: 'অধ্যয়ন',
    jewel: 'রত্ন',
    paper: 'কাগজ',
    night: 'রাত',
    scan: 'স্ক্যান',
    tajweed: 'তাজবীদ',
    prev: 'পূর্ববর্তী',
    next: 'পরবর্তী',
    ayahs: 'আয়াত',
    mushafFormatHeader: '📖 কুরআন মুসহাফ ফরম্যাট',
    format7Lines: '৭ লাইন',
    format7LinesSub: 'বড় অক্ষর',
    format13Lines: '১৩ লাইন',
    format13LinesSub: 'ইন্দো-পাক',
    format15Lines: '১৫ লাইন',
    format15LinesSub: 'মদিনা',
  },
  ru: {
    welcomeBannerTitle: 'Новые инструменты для Корана',
    welcomeBannerDesc: 'Значения слов, хифз и таджвид',
    seeHow: 'Подробнее →',
    guideBtn: 'Инфо',
    studyBtn: 'Учеба',
    quranBack: 'Коран',
    page: 'Стр.',
    juz: 'Джуз',
    subToolbarHint: {
      tapWord: 'Слово',
      meaning: 'перевод',
      tapMedallion: 'Нажмите',
      tafsir: 'тафсир',
    },
    autoPageOn: '🔄 Авто-страница ВКЛ',
    syncAudio: '📍 К аудио',
    subtitleStats: '114 сур • 30 джузов • 604 страницы',
    continueReading: 'Продолжить:',
    resume: 'Продолжить →',
    khatmah: 'Хатма',
    startPlan: 'Начать план 30–90 дней',
    tilawah: 'Тиляват',
    tilawahSub: `${RECITER_COUNT_EN} чтецов • Без пауз`,
    oftenRead: 'Сунна-суры',
    searchPlaceholder: 'Поиск суры, джуза, страницы...',
    jump: 'Перейти',
    surahsTab: 'Суры',
    juzTab: 'Джузы',
    pagesTab: 'Страницы',
    savedTab: '★ Закладки',
    all: 'Все',
    meccan: 'Мекканские',
    medinan: 'Мединские',
    verseOfTheDay: 'Аят дня',
    readInSurah: 'Читать в суре',
    study: 'Изучение',
    jewel: 'Жемчуг',
    paper: 'Бумага',
    night: 'Ночь',
    scan: 'Скан',
    tajweed: 'Таджвид',
    prev: 'Назад',
    next: 'Вперед',
    ayahs: 'АЯТОВ',
    mushafFormatHeader: '📖 Формат Корана',
    format7Lines: '7 строк',
    format7LinesSub: 'Крупный шрифт',
    format13Lines: '13 строк',
    format13LinesSub: 'Индо-пак',
    format15Lines: '15 строк',
    format15LinesSub: 'Мединский',
  },
  fr: {
    welcomeBannerTitle: 'Découvrez les nouveaux outils du Coran',
    welcomeBannerDesc: 'Sens des mots, Hifz et Tajwid',
    seeHow: 'Découvrir →',
    guideBtn: 'Guide',
    studyBtn: 'Étude',
    quranBack: 'Coran',
    page: 'Page',
    juz: 'Juz',
    subToolbarHint: {
      tapWord: 'Mot',
      meaning: 'sens',
      tapMedallion: 'Touchez',
      tafsir: 'tafsir',
    },
    autoPageOn: '🔄 Auto-Page ACTIF',
    syncAudio: '📍 Sync Audio',
    subtitleStats: '114 Sourates • 30 Juz • 604 Pages',
    continueReading: 'Continuer :',
    resume: 'Reprendre →',
    khatmah: 'Khatmah',
    startPlan: 'Démarrer plan 30–90j',
    tilawah: 'Tilawah',
    tilawahSub: `${RECITER_COUNT_EN} Récitateurs • Sans pause`,
    oftenRead: 'Sourates Sunnah',
    searchPlaceholder: 'Rechercher sourate, juz, page...',
    jump: 'Aller',
    surahsTab: 'Sourates',
    juzTab: 'Juz',
    pagesTab: 'Pages',
    savedTab: '★ Enregistrés',
    all: 'Tous',
    meccan: 'Mecquoise',
    medinan: 'Médinoise',
    verseOfTheDay: 'Verset du Jour',
    readInSurah: 'Lire dans la sourate',
    study: 'Étude',
    jewel: 'Joyau',
    paper: 'Papier',
    night: 'Nuit',
    scan: 'Scan',
    tajweed: 'Tajweed',
    prev: 'Préc.',
    next: 'Suiv.',
    ayahs: 'VERSETS',
    mushafFormatHeader: '📖 Format du Coran',
    format7Lines: '7 Lignes',
    format7LinesSub: 'Grandes Lettres',
    format13Lines: '13 Lignes',
    format13LinesSub: 'Indo-Pak',
    format15Lines: '15 Lignes',
    format15LinesSub: 'Médine',
  },
};

const APPEARANCE_STRINGS: Record<LanguageCode, AppearanceUIStrings> = {
  en: {
    language: 'Language',
    appThemeTitle: 'App Theme',
    appThemeSubtitle: 'Choose your full-app color theme',
    fluidAnimationsTitle: 'Fluid Animations',
    fluidAnimationsSubtitle: 'Enable smooth UI transitions. Turn off for flat, lightweight surfaces.',
    salamGreetingTitle: 'Salam Greeting',
    salamGreetingSubtitle: 'Show daily salam on home screen',
    splashWelcomeTitle: 'Splash Welcome',
    splashWelcomeSubtitle: 'Show "Islamic Companion" on launch',
    splashScreenTitle: 'Splash Screen',
    splashScreenSubtitle: 'Enable app startup animation',
    timeFormat24Title: '24-Hour Time Format',
    timeFormat24Subtitle: 'Use 24-hour clock (17:30) instead of 12-hour AM/PM',
    themedIconsTitle: 'Follow system themed icons',
    themedIconsSubtitle: 'Use Android 13+ monochrome tinting on your launcher icon',
  },
  ur: {
    language: 'زبان',
    appThemeTitle: 'ایپ تھیم',
    appThemeSubtitle: 'اپنی پوری ایپ کا رنگ منتخب کریں',
    fluidAnimationsTitle: 'ہموار اینیمیشنز',
    fluidAnimationsSubtitle: 'ہموار انٹرفیس ٹرانزیشنز فعال کریں۔ ہلکی پھلکی اور مسطح سطحوں کے لیے بند کریں۔',
    salamGreetingTitle: 'سلام و تحیات',
    salamGreetingSubtitle: 'ہوم اسکرین پر روزانہ سلام دکھائیں',
    splashWelcomeTitle: 'ویلکم اسپلش',
    splashWelcomeSubtitle: 'ایپ کھلتے وقت "Islamic Companion" دکھائیں',
    splashScreenTitle: 'اسپلش اسکرین',
    splashScreenSubtitle: 'ایپ شروع ہونے کی اینیمیشن فعال کریں',
    timeFormat24Title: '۲۴ گھنٹے فارمیٹ',
    timeFormat24Subtitle: '۱۲ گھنٹے AM/PM کے بجائے ۲۴ گھنٹے کی گھڑی (17:30) استعمال کریں',
    themedIconsTitle: 'سسٹم تھیمڈ آئیکنز کی پیروی کریں',
    themedIconsSubtitle: 'لانچر آئیکن پر Android 13+ مونوکروم رنگ استعمال کریں',
  },
  ar: {
    language: 'اللغة',
    appThemeTitle: 'مظهر التطبيق',
    appThemeSubtitle: 'اختر نسق الألوان لجميع شاشات التطبيق',
    fluidAnimationsTitle: 'الحركات السلسة',
    fluidAnimationsSubtitle: 'تفعيل الانتقالات السلسة. أوقف التشغيل للأسطح البسيطة وخفيفة الوزن.',
    salamGreetingTitle: 'تحية السلام',
    salamGreetingSubtitle: 'إظهار تحية السلام اليومية على الشاشة الرئيسية',
    splashWelcomeTitle: 'شاشة الترحيب',
    splashWelcomeSubtitle: 'إظهار "الرفيق الإسلامي" عند تشغيل التطبيق',
    splashScreenTitle: 'شاشة البدء',
    splashScreenSubtitle: 'تفعيل حركة بدء تشغيل التطبيق',
    timeFormat24Title: 'تنسيق الوقت ٢٤ ساعة',
    timeFormat24Subtitle: 'استخدام نظام ٢٤ ساعة (١٧:٣٠) بدلاً من نظام ١٢ ساعة',
    themedIconsTitle: 'اتّباع الأيقونات الملوّنة للنظام',
    themedIconsSubtitle: 'استخدام التلوين الأحادي في Android 13+ لأيقونة التطبيق',
  },
  bn: {
    language: 'ভাষা',
    appThemeTitle: 'অ্যাপের থিম',
    appThemeSubtitle: 'আপনার পুরো অ্যাপের রঙের থিম নির্বাচন করুন',
    fluidAnimationsTitle: 'সাবলীল অ্যানিমেশন',
    fluidAnimationsSubtitle: 'সহজ UI রূপান্তর সক্রিয় করুন। সমতল ও হালকা পৃষ্ঠের জন্য বন্ধ করুন।',
    salamGreetingTitle: 'সালাম অভিবাদন',
    salamGreetingSubtitle: 'হোম স্ক্রিনে প্রতিদিনের সালাম প্রদর্শন করুন',
    splashWelcomeTitle: 'স্প্ল্যাশ স্বাগতম',
    splashWelcomeSubtitle: 'অ্যাপ খোলার সময় "Islamic Companion" দেখান',
    splashScreenTitle: 'স্প্ল্যাশ স্ক্রিন',
    splashScreenSubtitle: 'অ্যাপ স্টার্টআপ অ্যানিমেশন সক্রিয় করুন',
    timeFormat24Title: '২৪ ঘণ্টার সময় বিন্যাস',
    timeFormat24Subtitle: '১২-ঘণ্টা AM/PM এর পরিবর্তে ২৪-ঘণ্টা ঘড়ি (17:30) ব্যবহার করুন',
    themedIconsTitle: 'সিস্টেম থিমড আইকন অনুসরণ করুন',
    themedIconsSubtitle: 'লঞ্চার আইকনে Android 13+ মনোক্রোম টিন্টিং ব্যবহার করুন',
  },
  ru: {
    language: 'Язык',
    appThemeTitle: 'Тема приложения',
    appThemeSubtitle: 'Выберите цветовую тему оформления приложения',
    fluidAnimationsTitle: 'Плавные анимации',
    fluidAnimationsSubtitle: 'Включить плавные переходы. Отключите для плоских и легких поверхностей.',
    salamGreetingTitle: 'Приветствие Салам',
    salamGreetingSubtitle: 'Показывать ежедневное приветствие на главном экране',
    splashWelcomeTitle: 'Приветственный экран',
    splashWelcomeSubtitle: 'Показывать "Исламский спутник" при запуске',
    splashScreenTitle: 'Заставка запуска',
    splashScreenSubtitle: 'Включить анимацию запуска приложения',
    timeFormat24Title: '24-часовой формат времени',
    timeFormat24Subtitle: 'Использовать 24-часовой формат (17:30) вместо 12-часового AM/PM',
    themedIconsTitle: 'Тематические значки системы',
    themedIconsSubtitle: 'Использовать монохромный оттенок Android 13+ для значка',
  },
  fr: {
    language: 'Langue',
    appThemeTitle: "Thème de l'application",
    appThemeSubtitle: "Choisissez le thème de couleur de l'application",
    fluidAnimationsTitle: 'Animations fluides',
    fluidAnimationsSubtitle: "Activer les transitions fluides. Désactiver pour des surfaces légères et plates.",
    salamGreetingTitle: 'Salutations de Salam',
    salamGreetingSubtitle: "Afficher le salam quotidien sur l'écran d'accueil",
    splashWelcomeTitle: 'Accueil Splash',
    splashWelcomeSubtitle: 'Afficher "Compagnon Islamique" au lancement',
    splashScreenTitle: 'Écran de démarrage',
    splashScreenSubtitle: "Activer l'animation de démarrage",
    timeFormat24Title: "Format de l'heure 24h",
    timeFormat24Subtitle: "Utiliser le format 24h (17:30) au lieu de 12h AM/PM",
    themedIconsTitle: 'Suivre les icônes thématiques du système',
    themedIconsSubtitle: 'Utiliser la teinte monochrome Android 13+ sur l’icône du lanceur',
  },
};

export function getQuranGuideData(lang: LanguageCode | string | undefined): QuranGuideData {
  if (lang && lang in GUIDE_TRANSLATIONS) {
    return GUIDE_TRANSLATIONS[lang as LanguageCode];
  }
  return GUIDE_TRANSLATIONS.en;
}

export function getQuranUIStrings(lang: LanguageCode | string | undefined): QuranUIStrings {
  if (lang && lang in UI_STRINGS) {
    return UI_STRINGS[lang as LanguageCode];
  }
  return UI_STRINGS.en;
}

export function getAppearanceUIStrings(lang: LanguageCode | string | undefined): AppearanceUIStrings {
  if (lang && lang in APPEARANCE_STRINGS) {
    return APPEARANCE_STRINGS[lang as LanguageCode];
  }
  return APPEARANCE_STRINGS.en;
}

export function formatStepBadge(stepIdx: number, lang: LanguageCode | string | undefined): string {
  const guide = getQuranGuideData(lang);
  const arabicNumerals = ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '١٠'];
  const bengaliNumerals = ['১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯', '১০'];

  if (lang === 'ur' || lang === 'ar') {
    const num = arabicNumerals[stepIdx] || String(stepIdx + 1);
    return `${guide.stepPrefix} ${num}`;
  }
  if (lang === 'bn') {
    const num = bengaliNumerals[stepIdx] || String(stepIdx + 1);
    return `${guide.stepPrefix} ${num}`;
  }
  return `${guide.stepPrefix} ${stepIdx + 1}`;
}
