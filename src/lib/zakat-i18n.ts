import type { ContentLang } from './content-translator';

export interface ZakatUIStrings {
  title: string;
  shariahRate: string;
  tabCalculator: string;
  tabHistory: string;
  heroBadge: string;
  heroPill: string;
  heroTitle: string;
  heroSub: string;
  rulesBtn: string;
  liveRatesTitle: string;
  overrideBtn: string;
  fineGold24k: string;
  fineSilver999: string;
  nisabSectionTitle: string;
  silverNisab: string;
  recommended: string;
  goldNisab: string;
  std75tola: string;
  nisabNote: string;
  // Wealth sections
  cashTitle: string;
  cashSub: string;
  cashHome: string;
  bankAccounts: string;
  receivables: string;
  goldTitle: string;
  goldSub: string;
  silverTitle: string;
  silverSub: string;
  investmentsTitle: string;
  investmentsSub: string;
  businessTitle: string;
  businessSub: string;
  otherTitle: string;
  otherSub: string;
  ushrTitle: string;
  ushrSub: string;
  livestockTitle: string;
  livestockSub: string;
  debtsTitle: string;
  debtsSub: string;
  // Placeholders & Units
  weightGramsPlaceholder: string;
  weightTolasPlaceholder: string;
  amountPlaceholder: string;
  unitGrams: string;
  unitTolas: string;
  unitValue: string;
  purityLabel: string;
  rainIrrigation: string;
  paidIrrigation: string;
  mixedIrrigation: string;
  harvestPlaceholder: string;
  goatsLabel: string;
  cattleLabel: string;
  camelsLabel: string;
  debtsPlaceholder: string;
  // Summary
  summaryTitle: string;
  resetBtn: string;
  grossWealth: string;
  lessLiabilities: string;
  netWealth: string;
  activeNisabLabel: string;
  nisabReached: string;
  belowNisab: string;
  enterAssetsHint: string;
  zakatDueTitle: string;
  monthlyOpt: string;
  saveHistoryBtn: string;
  shareBtn: string;
  sharePdfBtn: string;
  copyTextBtn: string;
  generatingPdf: string;
  reportTitle: string;
  // History
  savedCalculations: string;
  clearAll: string;
  noHistoryTitle: string;
  noHistorySub: string;
  goToCalc: string;
  paidBadge: string;
  markPaidBtn: string;
  loadBtn: string;
  // Shariah rules modal
  rulesModalTitle: string;
  rulesWhatIsZakat: string;
  rulesWhatIsZakatDesc: string;
  rulesWhoMustPay: string;
  rulesWhoMustPayDesc: string;
  rulesNisab: string;
  rulesNisabDesc: string;
  rulesExempt: string;
  rulesExemptDesc: string;
  rulesRecipients: string;
  rulesRecipientsDesc: string;
  closeBtn: string;
}

const STRINGS: Record<ContentLang, ZakatUIStrings> = {
  en: {
    title: 'Zakat Calculator',
    shariahRate: 'Shariah 2.5%',
    tabCalculator: 'Calculator',
    tabHistory: 'History',
    heroBadge: '♡ ZAKAT AL-MĀL',
    heroPill: '2.5% (1/40th)',
    heroTitle: 'Purify Your Wealth',
    heroSub: 'Calculated strictly according to authentic Islamic Shariah (Hawl & Nisab).',
    rulesBtn: '📖 Simple Shariah Rules (Who Must Pay?)',
    liveRatesTitle: 'Live Bullion Rates',
    overrideBtn: 'Override',
    fineGold24k: '24K FINE GOLD',
    fineSilver999: '999 FINE SILVER',
    nisabSectionTitle: 'Select Nisab Threshold Standard',
    silverNisab: 'Silver Nisab',
    recommended: 'Recommended',
    goldNisab: 'Gold Nisab',
    std75tola: '7.5 Tola Std',
    nisabNote: '* Note: Classical Hanafi scholars and contemporary fiqh councils recommend the Silver Nisab for cash and mixed wealth so more aid reaches the poor and needy.',
    cashTitle: '1. Cash & Bank Balances',
    cashSub: 'Cash at home, bank savings, and loans given out',
    cashHome: 'Cash at Home / Hand',
    bankAccounts: 'Bank Balances (Savings / FD)',
    receivables: 'Money Lent (Receivables)',
    goldTitle: '2. Gold (Jewelry, Coins & Bars)',
    goldSub: 'Supports Grams, Tolas & 24K/22K/21K/18K',
    silverTitle: '3. Silver (Utensils, Coins & Bars)',
    silverSub: 'Supports Grams, Tolas & Direct Value',
    investmentsTitle: '4. Investments, Shares & Crypto',
    investmentsSub: 'Stocks, mutual funds, ETFs, Sukuk & crypto portfolio',
    businessTitle: '5. Business Inventory & Goods',
    businessSub: 'Wholesale stock, finished merchandise & goods for resale',
    otherTitle: '6. Other Zakatable Assets',
    otherSub: 'Rental savings, property for resale & withdrawable PF',
    ushrTitle: '7. Agricultural Produce (Ushr)',
    ushrSub: 'Due at harvest if ≥ 653kg (5 Wasq), no 1-yr Hawl wait',
    livestockTitle: '8. Livestock (An\'am Shariah Helper)',
    livestockSub: 'Grazing goats/sheep, cattle/buffaloes, and camels held 1 year',
    debtsTitle: '9. Liabilities & Immediate Debts',
    debtsSub: 'Loans due immediately, unpaid utility bills, rent & unpaid wages',
    weightGramsPlaceholder: 'Weight in grams (e.g. 50)',
    weightTolasPlaceholder: 'Weight in tolas (e.g. 5)',
    amountPlaceholder: '0',
    unitGrams: 'Grams',
    unitTolas: 'Tolas',
    unitValue: 'Direct Value',
    purityLabel: 'Purity:',
    rainIrrigation: 'Rain / River (10%)',
    paidIrrigation: 'Paid / Well (5%)',
    mixedIrrigation: 'Mixed (7.5%)',
    harvestPlaceholder: 'Harvest value in currency',
    goatsLabel: 'GOATS / SHEEP',
    cattleLabel: 'CATTLE / COWS',
    camelsLabel: 'CAMELS',
    debtsPlaceholder: 'Total deductible liabilities due immediately',
    summaryTitle: 'Zakat Al-Māl Calculation Summary',
    resetBtn: 'Reset',
    grossWealth: 'Gross Zakatable Wealth:',
    lessLiabilities: 'Less Deductible Liabilities:',
    netWealth: 'Net Zakatable Wealth:',
    activeNisabLabel: 'Active Nisab Threshold',
    nisabReached: '✓ NISAB REACHED — ZAKAT IS OBLIGATORY (2.5%)',
    belowNisab: 'BELOW NISAB — NO ZAKAT OBLIGATORY',
    enterAssetsHint: 'Enter your assets above to check your Nisab status.',
    zakatDueTitle: 'Zakat Al-Māl Due (2.5%)',
    monthlyOpt: 'Or pay in installments:',
    saveHistoryBtn: 'Save to History',
    shareBtn: 'Share / Copy',
    sharePdfBtn: 'Share / Download PDF Report',
    copyTextBtn: 'Copy Text',
    generatingPdf: 'Generating PDF...',
    reportTitle: 'Zakat Al-Māl Calculation Report',
    savedCalculations: 'Saved Calculations',
    clearAll: 'Clear All',
    noHistoryTitle: 'No Saved Calculations Yet',
    noHistorySub: 'When you calculate your Zakat in the Calculator tab, tap Save to History to keep track across lunar years.',
    goToCalc: 'Go to Calculator',
    paidBadge: 'Paid',
    markPaidBtn: 'Mark as Paid',
    loadBtn: 'Load',
    rulesModalTitle: 'Simple Shariah Zakat Rules',
    rulesWhatIsZakat: 'What is Zakat al-Māl?',
    rulesWhatIsZakatDesc: 'Zakat is the third pillar of Islam. It is a mandatory 2.5% (1/40th) purification due annually on qualifying surplus wealth held for one lunar year (Hawl) above the minimum threshold (Nisab).',
    rulesWhoMustPay: '1. Who Must Pay Zakat?',
    rulesWhoMustPayDesc: 'Every adult Muslim who is sane, free, and possesses surplus wealth equal to or greater than the Nisab threshold for a full lunar year (approx. 354 days).',
    rulesNisab: '2. What is Nisab?',
    rulesNisabDesc: 'Nisab is the minimum qualifying wealth threshold: Silver Nisab is 612.36g (52.5 Tola); Gold Nisab is 87.48g (7.5 Tola).',
    rulesExempt: '3. What Assets are EXEMPT? (No Zakat Due)',
    rulesExemptDesc: 'Primary personal residence, personal transport vehicles, daily clothes, furniture, appliances, and tools/machinery of trade.',
    rulesRecipients: '4. Who Receives Zakat? (Surah At-Tawbah 9:60)',
    rulesRecipientsDesc: 'The poor, the needy, zakat administrators, hearts to be reconciled, freeing captives, overburdened debtors, in the cause of Allah, and travelers in need.',
    closeBtn: 'Close & Return',
  },
  ur: {
    title: 'زکوٰۃ کیلکولیٹر',
    shariahRate: 'شرعی 2.5٪',
    tabCalculator: 'کیلکولیٹر',
    tabHistory: 'تاریخچہ',
    heroBadge: '♡ زکوٰۃ المال',
    heroPill: '2.5٪ (چالیسواں حصہ)',
    heroTitle: 'اپنا مال پاک کریں',
    heroSub: 'مستند اسلامی شریعت (حول اور نصاب) کے عین مطابق حساب کریں۔',
    rulesBtn: '📖 آسان شرعی احکام (زکوٰۃ کس پر فرض ہے؟)',
    liveRatesTitle: 'لائیو مارکیٹ ریٹس',
    overrideBtn: 'ریٹ بدلیں',
    fineGold24k: '24 قیراط سونا',
    fineSilver999: '999 چاندی',
    nisabSectionTitle: 'نصاب کا معیار منتخب کریں',
    silverNisab: 'چاندی کا نصاب',
    recommended: 'افضل و مستحب',
    goldNisab: 'سونے کا نصاب',
    std75tola: '7.5 تولہ معیار',
    nisabNote: '* نوٹ: فقہائے احناف اور معاصر فقہی کونسلوں کے مطابق نقدی اور مخلوط مال کے لیے چاندی کا نصاب افضل ہے تاکہ غریبوں کو زیادہ فائدہ پہنچے۔',
    cashTitle: '1. نقد رقم اور بینک بیلنس',
    cashSub: 'گھر پر موجود رقم، بینک کھاتے اور قابل واپسی قرض',
    cashHome: 'گھر پر نقد رقم',
    bankAccounts: 'بینک بیلنس (بچت / فکسڈ)',
    receivables: 'دیا گیا قرض (واپسی متوقع)',
    goldTitle: '2. سونا (زیورات، سکے اور بسکٹ)',
    goldSub: 'گرام، تولہ اور 24K/22K/21K/18K کی سہولت',
    silverTitle: '3. چاندی (برتن، سکے اور سلاخیں)',
    silverSub: 'گرام، تولہ اور براہ راست قیمت',
    investmentsTitle: '4. سرمایہ کاری، شیئرز اور کرپٹو',
    investmentsSub: 'اسٹاکس، میوچل فنڈز، صکوک اور کرپٹو پورٹ فولیو',
    businessTitle: '5. تجارتی مال اور اسٹاک',
    businessSub: 'فروخت کے لیے تیار مال، خام مال اور تجارتی اسٹاک',
    otherTitle: '6. دیگر قابل زکوٰۃ اثاثے',
    otherSub: 'کرایہ کی بچت، تجارت کی غرض سے خریدی گئی جائیداد اور پی ایف',
    ushrTitle: '7. زرعی پیداوار (عشر)',
    ushrSub: 'کٹائی کے وقت واجب، اگر پیداوار 653 کلو (5 وسق) یا زیادہ ہو',
    livestockTitle: '8. مویشی (انعام - شرعی حساب)',
    livestockSub: 'سال بھر چرنے والے بکرے/بکریاں، گائے/بھینس اور اونٹ',
    debtsTitle: '9. فوری واجب الادا قرض اور بل',
    debtsSub: 'فوری طور پر واجب الادا قرضے، بل، کرایہ اور ملازمین کی تنخواہیں',
    weightGramsPlaceholder: 'وزن گرام میں (مثلاً 50)',
    weightTolasPlaceholder: 'وزن تولہ میں (مثلاً 5)',
    amountPlaceholder: '0',
    unitGrams: 'گرام',
    unitTolas: 'تولہ',
    unitValue: 'براہ راست رقم',
    purityLabel: 'قیراط:',
    rainIrrigation: 'بارانی / قدرتی (10٪)',
    paidIrrigation: 'ٹیوب ویل (5٪)',
    mixedIrrigation: 'مخلوط (7.5٪)',
    harvestPlaceholder: 'فصل کی کل مالیت',
    goatsLabel: 'بکریاں / بھیڑ',
    cattleLabel: 'گائے / بھینس',
    camelsLabel: 'اونٹ',
    debtsPlaceholder: 'فوری واجب الادا قرض اور اخراجات',
    summaryTitle: 'زکوٰۃ المال کا حتمی خلاصہ',
    resetBtn: 'دوبارہ شروع',
    grossWealth: 'کل قابل زکوٰۃ مال:',
    lessLiabilities: 'منہا فوری قرض و واجبات:',
    netWealth: 'خالص قابل زکوٰۃ مال:',
    activeNisabLabel: 'موجودہ نصاب کی حد',
    nisabReached: '✓ نصاب مکمل — زکوٰۃ فرض ہے (2.5٪)',
    belowNisab: 'نصاب سے کم — زکوٰۃ فرض نہیں (صدقہ مستحب ہے)',
    enterAssetsHint: 'اپنے اثاثے درج کر کے نصاب کی صورتحال چیک کریں۔',
    zakatDueTitle: 'واجب الادا زکوٰۃ المال (2.5٪)',
    monthlyOpt: 'یا ماہانہ اقساط میں ادا کریں:',
    saveHistoryBtn: 'محفوظ کریں',
    shareBtn: 'شیئر / کاپی',
    sharePdfBtn: 'پی ڈی ایف رپورٹ شیئر کریں',
    copyTextBtn: 'تحریر کاپی کریں',
    generatingPdf: 'پی ڈی ایف تیار ہو رہی ہے...',
    reportTitle: 'زکوٰۃ المال کا حتمی خلاصہ',
    savedCalculations: 'محفوظ شدہ ریکارڈ',
    clearAll: 'سب حذف کریں',
    noHistoryTitle: 'کوئی محفوظ شدہ ریکارڈ نہیں',
    noHistorySub: 'جب آپ کیلکولیٹر میں زکوٰۃ کا حساب کریں تو "محفوظ کریں" دبائیں تاکہ سال بہ سال ریکارڈ قائم رہے۔',
    goToCalc: 'کیلکولیٹر پر جائیں',
    paidBadge: 'ادا شدہ',
    markPaidBtn: 'ادا شدہ نشان لگائیں',
    loadBtn: 'لوڈ کریں',
    rulesModalTitle: 'آسان شرعی احکام',
    rulesWhatIsZakat: 'زکوٰۃ المال کیا ہے؟',
    rulesWhatIsZakatDesc: 'زکوٰۃ اسلام کا تیسرا بنیادی رکن ہے۔ یہ ایک قمری سال (حول) مکمل ہونے پر نصاب سے زائد فاضل مال پر سالانہ 2.5٪ (چالیسواں حصہ) ادا کرنا فرض ہے۔',
    rulesWhoMustPay: '1. زکوٰۃ کس پر فرض ہے؟',
    rulesWhoMustPayDesc: 'ہر عاقل، بالغ، آزاد مسلمان جس کی ملکیت میں ضرورتِ اصلیہ سے زائد نصاب کے برابر یا اس سے زیادہ مال پورا ایک قمری سال موجود رہے۔',
    rulesNisab: '2. نصاب کیا ہے؟',
    rulesNisabDesc: 'نصاب وہ کم از کم حد ہے جس پر زکوٰۃ واجب ہوتی ہے: چاندی کا نصاب 612.36 گرام (52.5 تولہ) اور سونے کا نصاب 87.48 گرام (7.5 تولہ) ہے۔',
    rulesExempt: '3. کون سے اثاثے مستثنیٰ ہیں؟ (زکوٰۃ نہیں ہے)',
    rulesExemptDesc: 'ذاتی رہائشی مکان، ذاتی سواری، روزمرہ کے ملبوسات، گھریلو فرنیچر اور سامان، اور پیشہ ورانہ اوزار و مشینری۔',
    rulesRecipients: '4. زکوٰۃ کے مستحقین کون ہیں؟ (سورہ التوبہ 9:60)',
    rulesRecipientsDesc: 'فقراء، مساکین، عاملینِ زکوٰۃ، تالیفِ قلب، غلاموں کی آزادی، قرض دار، فی سبیل اللہ، اور مسافر۔',
    closeBtn: 'بند کریں',
  },
};

export function getZakatUIStrings(lang: ContentLang): ZakatUIStrings {
  return STRINGS[lang] || STRINGS.en;
}
