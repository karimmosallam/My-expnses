/* مصاريفي - core logic (parsers, model, reports). No DOM here, so it runs in Node tests too. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- Categories ----------
  const CATEGORIES = [
    { id: 'food', name: 'أكل وطلبات', type: 'variable', icon: '🍽️' },
    { id: 'cafe', name: 'كافيهات وقهوة', type: 'variable', icon: '☕' },
    { id: 'grocery', name: 'سوبرماركت وبيت', type: 'variable', icon: '🛒' },
    { id: 'car', name: 'العربية', type: 'variable', icon: '🚗' },
    { id: 'transport', name: 'مواصلات', type: 'variable', icon: '🚕' },
    { id: 'bills', name: 'فواتير وخدمات', type: 'fixed', icon: '💡' },
    { id: 'housing', name: 'سكن', type: 'fixed', icon: '🏠' },
    { id: 'subs', name: 'اشتراكات', type: 'fixed', icon: '🔁' },
    { id: 'inst', name: 'أقساط', type: 'fixed', icon: '💳' },
    { id: 'health', name: 'صحة', type: 'variable', icon: '💊' },
    { id: 'personal', name: 'لبس وعناية شخصية', type: 'variable', icon: '👕' },
    { id: 'edu', name: 'تعليم وتطوير', type: 'variable', icon: '📚' },
    { id: 'fun', name: 'خروجات وترفيه', type: 'variable', icon: '🎬' },
    { id: 'gifts', name: 'هدايا ومساعدات', type: 'variable', icon: '🎁' },
    { id: 'fees', name: 'رسوم بنكية', type: 'variable', icon: '🏦' },
    { id: 'charity', name: 'تبرعات وصدقات', type: 'variable', icon: '🤲' },
    { id: 'misc', name: 'متنوعات', type: 'variable', icon: '📦' }
  ];
  const CAR_SUBS = ['بنزين', 'صيانة وغيار', 'ترخيص وتأمين', 'كارتة وركنة', 'غسيل ومخالفات'];

  // word -> [category, car sub]
  const KEYWORDS = {
    'قهوة': ['cafe'], 'قهوه': ['cafe'], 'كافيه': ['cafe'], 'كافية': ['cafe'], 'كوفي': ['cafe'], 'نسكافيه': ['cafe'],
    'شاي': ['cafe'], 'مشروب': ['cafe'], 'مشروبات': ['cafe'], 'عصير': ['cafe'], 'ستاربكس': ['cafe'], 'كابتشينو': ['cafe'], 'لاتيه': ['cafe'],
    'اكل': ['food'], 'أكل': ['food'], 'غدا': ['food'], 'غداء': ['food'], 'عشا': ['food'], 'عشاء': ['food'], 'فطار': ['food'], 'فطور': ['food'],
    'مطعم': ['food'], 'طلبات': ['food'], 'طلبية': ['food'], 'طلبيه': ['food'], 'دليفري': ['food'], 'بيتزا': ['food'], 'شاورما': ['food'],
    'كشري': ['food'], 'فول': ['food'], 'برجر': ['food'], 'سندوتش': ['food'], 'سندويتش': ['food'], 'كريب': ['food'], 'حلويات': ['food'],
    'سوبرماركت': ['grocery'], 'ماركت': ['grocery'], 'بقالة': ['grocery'], 'بقاله': ['grocery'], 'خضار': ['grocery'], 'فاكهة': ['grocery'],
    'فاكهه': ['grocery'], 'منظفات': ['grocery'], 'كارفور': ['grocery'], 'لحمة': ['grocery'], 'لحمه': ['grocery'], 'فراخ': ['grocery'],
    'عيش': ['grocery'], 'لبن': ['grocery'], 'بيض': ['grocery'], 'مياه': ['grocery'],
    'بنزين': ['car', 'بنزين'], 'بنزينة': ['car', 'بنزين'], 'سولار': ['car', 'بنزين'], 'وقود': ['car', 'بنزين'],
    'زيت': ['car', 'صيانة وغيار'], 'صيانة': ['car', 'صيانة وغيار'], 'صيانه': ['car', 'صيانة وغيار'], 'فرامل': ['car', 'صيانة وغيار'],
    'كاوتش': ['car', 'صيانة وغيار'], 'كاوتشات': ['car', 'صيانة وغيار'], 'تصليح': ['car', 'صيانة وغيار'], 'ميكانيكي': ['car', 'صيانة وغيار'],
    'بطارية': ['car', 'صيانة وغيار'], 'غيار': ['car', 'صيانة وغيار'], 'عفشة': ['car', 'صيانة وغيار'],
    'ترخيص': ['car', 'ترخيص وتأمين'], 'تأمين': ['car', 'ترخيص وتأمين'], 'تامين': ['car', 'ترخيص وتأمين'],
    'كارتة': ['car', 'كارتة وركنة'], 'كارته': ['car', 'كارتة وركنة'], 'ركنة': ['car', 'كارتة وركنة'], 'ركنه': ['car', 'كارتة وركنة'],
    'جراج': ['car', 'كارتة وركنة'], 'جراش': ['car', 'كارتة وركنة'], 'باركينج': ['car', 'كارتة وركنة'], 'منادي': ['car', 'كارتة وركنة'],
    'غسيل': ['car', 'غسيل ومخالفات'], 'مخالفة': ['car', 'غسيل ومخالفات'], 'مخالفات': ['car', 'غسيل ومخالفات'], 'غرامة': ['car', 'غسيل ومخالفات'],
    'تاكسي': ['transport'], 'اوبر': ['transport'], 'أوبر': ['transport'], 'uber': ['transport'], 'careem': ['transport'], 'ديدي': ['transport'],
    'مترو': ['transport'], 'ميكروباص': ['transport'], 'توكتوك': ['transport'], 'اتوبيس': ['transport'], 'أتوبيس': ['transport'],
    'مواصلات': ['transport'], 'مواصلة': ['transport'], 'قطر': ['transport'], 'قطار': ['transport'], 'سكوتر': ['transport'],
    'كهربا': ['bills'], 'كهرباء': ['bills'], 'غاز': ['bills'], 'نت': ['bills'], 'انترنت': ['bills'], 'إنترنت': ['bills'],
    'شحن': ['bills'], 'رصيد': ['bills'], 'باقة': ['bills'], 'باقه': ['bills'], 'فاتورة': ['bills'], 'فاتوره': ['bills'], 'موبايل': ['bills'],
    'ايجار': ['housing'], 'إيجار': ['housing'], 'سباك': ['housing'], 'كهربائي': ['housing'],
    'اشتراك': ['subs'], 'كلود': ['subs'], 'claude': ['subs'], 'نتفلكس': ['subs'], 'netflix': ['subs'], 'سبوتيفاي': ['subs'], 'شاهد': ['subs'],
    'جيم': ['subs'],
    'قسط': ['inst'],
    'دكتور': ['health'], 'دكتورة': ['health'], 'صيدلية': ['health'], 'صيدليه': ['health'], 'دوا': ['health'], 'دواء': ['health'],
    'علاج': ['health'], 'تحليل': ['health'], 'تحاليل': ['health'], 'مكملات': ['health'], 'اشعة': ['health'], 'أشعة': ['health'], 'سنان': ['health'],
    'هدوم': ['personal'], 'لبس': ['personal'], 'جزمة': ['personal'], 'حلاق': ['personal'], 'حلاقة': ['personal'], 'برفان': ['personal'],
    'كورس': ['edu'], 'كتاب': ['edu'], 'كتب': ['edu'], 'امتحان': ['edu'], 'كورسات': ['edu'],
    'سينما': ['fun'], 'خروجة': ['fun'], 'خروجه': ['fun'], 'فسحة': ['fun'], 'فسحه': ['fun'], 'سفر': ['fun'], 'رحلة': ['fun'], 'رحله': ['fun'],
    'هدية': ['gifts'], 'هديه': ['gifts'], 'هدايا': ['gifts'], 'عيدية': ['gifts'], 'عيديه': ['gifts'], 'مساعدة': ['gifts'], 'سلفة': ['gifts'],
    'عمولة': ['fees'], 'عموله': ['fees'], 'رسوم': ['fees'],
    'صدقة': ['charity'], 'صدقه': ['charity'], 'زكاة': ['charity'], 'زكاه': ['charity'], 'تبرع': ['charity'],
    'متنوعات': ['misc'],
    // English words (for the English interface)
    'coffee': ['cafe'], 'tea': ['cafe'], 'latte': ['cafe'], 'cafe': ['cafe'], 'lunch': ['food'], 'dinner': ['food'], 'breakfast': ['food'],
    'food': ['food'], 'pizza': ['food'], 'burger': ['food'], 'groceries': ['grocery'], 'grocery': ['grocery'], 'supermarket': ['grocery'],
    'petrol': ['car', 'بنزين'], 'gas': ['car', 'بنزين'], 'fuel': ['car', 'بنزين'], 'parking': ['car', 'كارتة وركنة'],
    'taxi': ['transport'], 'metro': ['transport'], 'bus': ['transport'], 'electricity': ['bills'], 'internet': ['bills'], 'bill': ['bills'],
    'rent': ['housing'], 'subscription': ['subs'], 'gym': ['subs'], 'pharmacy': ['health'], 'doctor': ['health'], 'medicine': ['health'],
    'clothes': ['personal'], 'haircut': ['personal'], 'course': ['edu'], 'book': ['edu'], 'cinema': ['fun'], 'trip': ['fun'],
    'gift': ['gifts'], 'fees': ['fees'], 'charity': ['charity']
  };

  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let LANG = 'ar';
  function setLang(l) { LANG = l === 'en' ? 'en' : 'ar'; }
  function getLang() { return LANG; }
  function monthName(m) { return (LANG === 'en' ? MONTHS_EN : MONTHS)[m - 1]; } // m 1-12

  // ---------- helpers ----------
  function normDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
      .replace(/٫/g, '.').replace(/٬/g, ',')
      .replace(/[‎‏‪-‮⁦-⁩ ]/g, ' ');
  }
  function toNum(s) {
    if (s == null) return NaN;
    const n = parseFloat(String(s).replace(/,/g, ''));
    return isFinite(n) ? n : NaN;
  }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dateTimeKey(d) { return dateKey(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function ymOf(s) { return String(s).slice(0, 7); }
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); } // m 1-12
  function addMonths(ym, n) {
    let [y, m] = ym.split('-').map(Number);
    m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; }
    return y + '-' + pad(m);
  }
  function monthLabel(ym) { const [y, m] = ym.split('-').map(Number); return monthName(m) + ' ' + y; }
  function validDate(y, m, d) { return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function hashText(s) {
    const t = normDigits(s).replace(/\s+/g, ' ').trim();
    let h1 = 0x811c9dc5, h2 = 5381;
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = ((h2 << 5) + h2 + c) >>> 0; }
    return h1.toString(36) + h2.toString(36) + t.length.toString(36);
  }
  function normArabic(w) {
    return String(w || '').toLowerCase().replace(/[ً-ْـ]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').trim();
  }
  function normMerchant(m) {
    return normDigits(m || '').toUpperCase().replace(/[0-9]+/g, ' ').replace(/[^A-Z؀-ۿ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // ---------- Arabic number words (for keyboard dictation) ----------
  const NUM_WORDS = {
    'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاتة': 3, 'تلاته': 3, 'ثلاثة': 3, 'تلات': 3, 'اربعة': 4, 'اربعه': 4, 'اربع': 4,
    'خمسة': 5, 'خمسه': 5, 'خمس': 5, 'ستة': 6, 'سته': 6, 'ست': 6, 'سبعة': 7, 'سبعه': 7, 'سبع': 7, 'تمانية': 8, 'تمانيه': 8, 'ثمانية': 8, 'تمن': 8,
    'تسعة': 9, 'تسعه': 9, 'تسع': 9, 'عشرة': 10, 'عشره': 10, 'عشر': 10, 'حداشر': 11, 'اتناشر': 12, 'تلتاشر': 13, 'اربعتاشر': 14,
    'خمستاشر': 15, 'ستاشر': 16, 'سبعتاشر': 17, 'تمنتاشر': 18, 'تسعتاشر': 19, 'عشرين': 20, 'تلاتين': 30, 'ثلاثين': 30, 'اربعين': 40,
    'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'ثمانين': 80, 'تسعين': 90, 'مية': 100, 'ميه': 100, 'مائة': 100, 'مئة': 100, 'ميت': 100,
    'ميتين': 200, 'مائتين': 200, 'متين': 200, 'تلتمية': 300, 'تلتميه': 300, 'ثلاثمائة': 300, 'ربعمية': 400, 'ربعميه': 400, 'اربعمائة': 400,
    'خمسمية': 500, 'خمسميه': 500, 'خمسمائة': 500, 'ستمية': 600, 'ستميه': 600, 'ستمائة': 600, 'سبعمية': 700, 'سبعميه': 700, 'سبعمائة': 700,
    'تمنمية': 800, 'تمنميه': 800, 'ثمانمائة': 800, 'تسعمية': 900, 'تسعميه': 900, 'تسعمائة': 900, 'نص': 0.5
  };
  const THOUSAND = { 'الف': 1, 'الاف': 1, 'الفين': 2, 'الفات': 1 };
  function numWordValue(tok) {
    let t = normArabic(tok);
    if (t in NUM_WORDS || t in THOUSAND) return t;
    if (t.length > 2 && t[0] === 'و' && (t.slice(1) in NUM_WORDS || t.slice(1) in THOUSAND)) return t.slice(1);
    return null;
  }
  // returns {value, rest} or null
  function parseNumberWords(tokens) {
    let total = 0, cur = 0, found = false; const rest = [];
    for (const tok of tokens) {
      const w = numWordValue(tok);
      if (w == null) { rest.push(tok); continue; }
      found = true;
      if (w in THOUSAND) {
        if (w === 'الفين') { total += cur + 2000; cur = 0; }
        else { total += (cur || 1) * 1000; cur = 0; }
      } else if (w === 'نص') {
        if (cur >= 100) cur += 50; else if (cur) cur += 0.5; else if (total) total += 500;
      } else cur += NUM_WORDS[w];
    }
    if (!found) return null;
    return { value: total + cur, rest };
  }

  // ---------- SMS parser ----------
  const AMT = '([0-9][0-9,]*(?:\\.[0-9]+)?)';
  function firstMatch(text, regs) { for (const r of regs) { const m = text.match(r); if (m) return m; } return null; }
  function digitsAfter(text, wordRe) {
    const m = text.match(wordRe);
    if (!m) return null;
    const seg = text.slice(m.index + m[0].length, m.index + m[0].length + 45);
    // digits right after the word, or after رقم / المنتهي بـ / ending / a mask like *** xxx #
    const d = seg.match(/^[\u0600-\u06FFa-z]*\s*[*xX•#]*\s*([0-9]{3,8})(?![0-9]|[.,][0-9])(?!\s*(?:جم|جنيه|EGP\b|LE\b))/i) ||
      seg.match(/(?:رقم|المنتهي[ةه]?\s*ب\S*|ending(?:\s*(?:with|in))?|no\.?)\s*[*xX•#]*\s*([0-9]{3,8})(?![0-9]|[.,][0-9])/i) ||
      seg.match(/[*xX•#]+\s*([0-9]{3,8})(?![0-9]|[.,][0-9])/);
    return d ? d[1].slice(-4) : null;
  }
  function detectBank(t) {
    if (/19666|\bCIB\b|التجاري الدولي/i.test(t)) return 'CIB';
    if (/19623|\bNBE\b|البنك الأهلي|البنك الاهلي/i.test(t)) return 'NBE';
    if (/19888|bnkmsr|banque misr|بنك مصر/i.test(t)) return 'BM';
    return null;
  }
  function parseDateFrom(t, now) {
    now = now || new Date();
    let y, mo, d, m;
    if ((m = t.match(/\b(20[0-9]{2})[-/.]([0-9]{1,2})[-/.]([0-9]{1,2})\b/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = t.match(/\b([0-9]{1,2})[-/.]([0-9]{1,2})[-/.](20[0-9]{2})\b/))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if ((m = t.match(/\b([0-9]{1,2})[/.-]([0-9]{1,2})[/.-]([0-9]{2})(?![0-9])/))) { d = +m[1]; mo = +m[2]; y = 2000 + +m[3]; }
    else if ((m = t.match(/(?:يوم|بتاريخ|في|تاريخ|on)\s*([0-9]{1,2})[-/]([0-9]{1,2})(?![-/0-9])/i))) {
      // no year: read as day-month; if that is far in the past but month-day is recent, use month-day
      const a = +m[1], b = +m[2];
      const pick = (dd, mmo) => {
        if (mmo < 1 || mmo > 12 || dd < 1 || dd > 31) return null;
        let yy = now.getFullYear();
        if (new Date(yy, mmo - 1, dd).getTime() - now.getTime() > 2 * 86400000) yy -= 1;
        if (!validDate(yy, mmo, dd)) return null;
        return { y: yy, mo: mmo, d: dd, age: (now.getTime() - new Date(yy, mmo - 1, dd).getTime()) / 86400000 };
      };
      const dm = pick(a, b), md = pick(b, a);
      // take whichever reading is the most recent date (not in the future)
      let c = dm || md;
      if (dm && md && md.age < dm.age) c = md;
      if (c) { d = c.d; mo = c.mo; y = c.y; }
    }
    if (!y || !validDate(y, mo, d)) return null;
    let hh = 12, mm = 0;
    const tm = t.match(/(?:^|[^0-9])([0-9]{1,2}):([0-9]{2})(?![0-9])/);
    if (tm && +tm[1] < 24 && +tm[2] < 60) { hh = +tm[1]; mm = +tm[2]; }
    // no time in the message and the date is today: use the time it was added, so it shows on top of today
    else if (y === now.getFullYear() && mo === now.getMonth() + 1 && d === now.getDate()) { hh = now.getHours(); mm = now.getMinutes(); }
    return y + '-' + pad(mo) + '-' + pad(d) + 'T' + pad(hh) + ':' + pad(mm);
  }
  function cleanName(s) {
    if (!s) return '';
    return s.replace(/\s+/g, ' ').replace(/[.,،:]+$/, '').trim();
  }

  function parseSMS(raw, now) {
    now = now || new Date();
    const t = normDigits(raw).replace(/\s+/g, ' ').trim();
    const r = { raw: String(raw || ''), text: t, hash: hashText(raw), kind: 'unknown', amount: null, currency: 'EGP', bank: detectBank(t),
      accountDigits: null, cardDigits: null, fee: null, instapay: false, ref: null, date: null, counterparty: '', merchant: '', balance: null, isCredit: false, ok: false };
    if (!t) return r;

    // statement (English or Arabic)
    if (/statement/i.test(t) || /كشف حساب/.test(t)) {
      const total = firstMatch(t, [new RegExp('total\\s*(?:amount)?\\s*(?:due)?\\s*(?:is|of)?\\s*:?\\s*(?:EGP|LE)?\\s*' + AMT, 'i'), new RegExp('(?:إجمالي|اجمالي|الإجمالي|الاجمالي)\\s*(?:المستحق|المبلغ)?\\s*:?\\s*(?:EGP|جم|جنيه)?\\s*' + AMT)]);
      const min = firstMatch(t, [new RegExp('minimum\\s*(?:amount)?\\s*(?:due)?\\s*(?:is|of)?\\s*:?\\s*(?:EGP|LE)?\\s*' + AMT, 'i'), new RegExp('(?:الحد الأدنى|الحد الادنى)\\s*(?:للسداد|المطلوب)?\\s*:?\\s*(?:EGP|جم|جنيه)?\\s*' + AMT)]);
      const due = firstMatch(t, [/due\s*(?:before|on|date|by)?\s*:?\s*([0-9]{1,2})[/.-]([0-9]{1,2})[/.-]([0-9]{2,4})/i, /(?:قبل|تاريخ الاستحقاق|موعد السداد|ميعاد السداد)\s*:?\s*([0-9]{1,2})[/.-]([0-9]{1,2})[/.-]([0-9]{2,4})/]);
      if (total) {
        r.kind = 'statement'; r.ok = true; r.isCredit = true;
        r.amount = toNum(total[1]);
        r.statement = { total: toNum(total[1]), min: min ? toNum(min[1]) : null, due: null };
        if (due) { let yy = +due[3]; if (yy < 100) yy += 2000; if (validDate(yy, +due[2], +due[1])) r.statement.due = yy + '-' + pad(+due[2]) + '-' + pad(+due[1]); }
        r.cardDigits = digitsAfter(t, /card|بطاق|كارت/i);
        r.date = dateTimeKey(now);
        return r;
      }
    }

    // fee written in the message (taken out first so it is never mistaken for the amount or the balance)
    const feeM = t.match(new RegExp('(?:(?:رسوم|عمولة|عموله|مصاريف)|(?:^|[^A-Za-z])(?:fees?|commission)\\b)\\s*(?:التحويل|السحب|اللحظي)?\\s*(?:بقيمة|بمبلغ|قدرها|هي|is|of)?\\s*:?\\s*(?:EGP|LE|جم|جنيه)?\\s*' + AMT + '(?:\\s*(?:EGP|LE|جم|جنيه)(?![A-Za-z؀-ۿ]))?', 'i'));
    if (feeM && toNum(feeM[1]) > 0) r.fee = toNum(feeM[1]);
    const tA = feeM ? t.replace(feeM[0], ' ') : t;
    r.instapay = /(انستاباي|إنستاباي|instapay|لحظي)/i.test(t);

    // amount + currency
    const foreign = tA.match(/(?:\b(?:USD|EUR|GBP|SAR|AED)|[$€])\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i) || tA.match(/([0-9][0-9,]*(?:\.[0-9]+)?)\s*(USD|EUR|GBP|SAR|AED|دولار|يورو)/i);
    const am = firstMatch(tA, [
      new RegExp('(?:بمبلغ|مبلغ|بقيمة|قيمة)\\s*:?\\s*(?:EGP|LE|جم|جنيه)?\\s*' + AMT),
      new RegExp('\\b(?:EGP|LE)\\s*' + AMT, 'i'),
      new RegExp(AMT + '\\s*(?:جم|جنيه|ج\\.م|EGP|LE)', 'i'),
      new RegExp('(?:amount|of)\\s*(?:EGP|LE)?\\s*' + AMT, 'i')
    ]);
    if (am) r.amount = toNum(am[1]);
    else if (foreign) { r.currency = 'FX'; r.amount = toNum(/[0-9]/.test(foreign[1]) ? foreign[1] : foreign[2]); }
    if (foreign && am && foreign.index < am.index) { r.currency = 'FX'; }

    r.accountDigits = digitsAfter(t, /حساب|account|acct|a\/c/i);
    r.cardDigits = digitsAfter(t, /بطاق|كارت|card/i);
    r.isCredit = /ائتمان|\bcredit\s*card\b/i.test(t);
    const ref = t.match(/(?:مرجعي|المرجع|مرجع|ref(?:erence)?(?:\s*no)?\.?)\s*[:#]?\s*([A-Za-z0-9]{4,})/i);
    if (ref) r.ref = ref[1];
    r.date = parseDateFrom(t, now);
    r.noTime = !!r.date && !/(?:^|[^0-9])([0-9]{1,2}):([0-9]{2})(?![0-9])/.test(t);
    const bal = tA.match(new RegExp('(?:الرصيد المتاح|الرصيد الحالي|الرصيد|available balance|avail\\.? bal\\.?|balance)\\s*(?:هو|is)?\\s*:?\\s*(?:EGP|LE|جم)?\\s*' + AMT, 'i'));
    if (bal) r.balance = toNum(bal[1]);

    const stop = '(?:[.،,](?=\\s|$)|\\s+(?:بالرقم المرجعي|الرقم المرجعي|رقم مرجعي|برقم مرجعي|مرجعي|رقم المرجع|يوم|بتاريخ|في|الساعة|الساعه|للمزيد|إلى|الى|الي|ref|reference|on|via)(?=\\s|[.:#]|$)|$)';
    // money sent to you: "... to your account ... from <name>" (an InstaPay message with no word like deposit); the side
    // that "your account" sits on decides: "from your account ... to <name>" stays money going out
    const toYou = /(?:(?:إلى|الى|الي)\s*حسابك|لحسابك|(?:إلى|الى|الي|ل)\s*حساب\s*(?:حضرتك|سيادتك)|to your (?:account|acc|a\/c))/i.test(t)
      && !/(?:^|\s)(?:من|from)\s*(?:ال)?حساب(?:ك|\s*(?:رقم|المنتهي|[*xX#]*\s*[0-9]))|from (?:your |the )?(?:account|acc|a\/c)|خصم|debited/i.test(t);
    const isIn = toYou || /(تم إضافة|تم اضافة|إضافة|اضافة|إيداع|ايداع|تم استلام|استلام|وارد|credited|received|deposit)/i.test(t);
    const isRefund = /(استرداد|مرتجع|refund|reversal|إلغاء عملية|الغاء عملية)/i.test(t);
    const isWithdraw = /(سحب نقدي|سحب|withdraw|\bATM\b|ماكينة|ماكينه|الصراف)/i.test(t) && !/تحويل/.test(t);
    const isTransfer = /(تحويل|transfer|انستاباي|instapay)/i.test(t);
    const isPurchase = /(خصم|شراء|purchase|debited|مشتريات|عملية|transaction|spent|used for|charged|\bpaid\b|\bPOS\b)/i.test(t);

    if (isRefund) {
      r.kind = 'refund';
      const mm = tA.match(new RegExp('(?:من|عند|from|\\bat\\b)\\s+(.+?)' + '(?:\\s+(?:في|بتاريخ|يوم|on|رقم|إلى|الى|الي|على|لبطاقتك|لحسابك|to)|$)', 'i'));
      if (mm && !/^(حساب|بطاق|كارت)/.test(mm[1])) r.merchant = cleanName(mm[1]);
    } else if (isWithdraw) {
      r.kind = 'withdrawal';
    } else if (isIn) {
      r.kind = 'transfer_in';
      const mm = tA.match(new RegExp('(?:^|\\s)(?:من|from)\\s+(?!(?:ال)?حساب|بطاق)(.+?)' + stop, 'i'));
      if (mm) r.counterparty = cleanName(mm[1]);
    } else if (isTransfer) {
      r.kind = 'transfer_out';
      const mm = tA.match(new RegExp('(?:إلى|الى|to)\\s+(.+?)' + stop, 'i'));
      if (mm) r.counterparty = cleanName(mm[1]);
    } else if (isPurchase || r.amount != null) {
      r.kind = isPurchase ? 'purchase' : 'unknown';
      const mm = tA.match(/(?:عند|لدى|\bat\b)\s+(.+?)\s+(?:في|بتاريخ|يوم|\bon\b)\s/i) || tA.match(/(?:عند|لدى|\bat\b)\s+([A-Za-z0-9 .&*'\-]+?)(?=\s+(?:on|in|using|with|via)\b|[.,]|$)/i);
      if (mm) r.merchant = cleanName(mm[1]);
    }
    if (/apple pay/i.test(t)) r.via = 'Apple Pay';
    // a refused or failed transfer moved no money
    if (/(تم رفض|رفض|فشل|failed|declined|unsuccessful)/i.test(t)) r.failed = true;
    r.ok = r.amount != null && isFinite(r.amount) && r.amount > 0 && r.kind !== 'unknown' && !r.failed;
    return r;
  }

  function startsWithName(name, prefix) {
    if (!name || !prefix) return false;
    const n = normArabic(name);
    // prefix may hold several first-name spellings: "Ahmed, أحمد"
    return String(prefix).split(/[,،|]/).some(p => {
      p = normArabic(p);
      if (!p || !n.startsWith(p)) return false;
      const next = n.charAt(p.length); // stars, dots, spaces end the name; letters/digits mean a longer name
      return !next || !/[a-z0-9؀-ۿ]/.test(next);
    });
  }

  // ---------- Quick text ----------
  const STOP = new Set(['ب', 'في', 'من', 'على', 'علي', 'جنيه', 'جنية', 'ج', 'جم', 'egp', 'le', 'و', 'دفعت', 'صرفت', 'اشتريت', 'ل', 'لل', 'بال', 'كاش', 'نقدي', 'فلوس', 'الكارت', 'بالكارت', 'كريدت', 'بالفيزا', 'فيزا', 'cash', 'card', 'credit', 'paid', 'spent', 'for', 'at', 'on', 'the', 'a', 'with', 'by', 'via']);
  const FILLER = new Set(['مع', 'عند', 'عشان', 'علشان', 'صحابي', 'اصحابي', 'الجديدة', 'الجديد', 'النهارده', 'امبارح', 'حاجة', 'حاجات', 'تاني', 'كمان', 'بتاع', 'بتاعت', 'ده', 'دي', 'اللي', 'انا', 'ماما', 'بابا', 'البيت', 'الشغل']);
  const KW_NORM = {};
  for (const k of Object.keys(KEYWORDS)) KW_NORM[normArabic(k)] = { cat: KEYWORDS[k][0], sub: KEYWORDS[k][1] || null };
  function stripPrefix(w) {
    const n = normArabic(w);
    const out = [n];
    for (const p of ['ال', 'بال', 'لل', 'وال', 'و', 'ب', 'ل', 'فال']) if (n.startsWith(p) && n.length - p.length >= 2) out.push(n.slice(p.length));
    return out;
  }
  function lookupWord(w, words) {
    for (const v of stripPrefix(w)) if (KW_NORM[v]) return KW_NORM[v];
    for (const v of stripPrefix(w)) if (words && words[v]) return words[v];
    return null;
  }
  function accountHint(t) {
    if (/بالكارت|بالفيزا|كريدت|الائتمان|\bcredit\b|\bcard\b/i.test(t)) return 'card';
    if (/التجاري|cib/i.test(t)) return 'CIB';
    if (/الأهلي|الاهلي|nbe/i.test(t)) return 'NBE';
    if (/بنك مصر|banque misr|(^|\s)bm(\s|$)/i.test(t)) return 'BM';
    if (/كاش|نقدي|\bcash\b/i.test(t)) return 'cash';
    return null;
  }

  function parseQuick(text, words) {
    const t = normDigits(text).replace(/\s+/g, ' ').trim();
    const res = { type: 'unknown', amount: null, label: '', cat: null, sub: null, hint: accountHint(t), raw: text };
    if (!t) return res;
    let tokens = t.split(' ');
    // numeric amount
    let amount = null; const rest = [];
    for (const tok of tokens) {
      const m = tok.match(/^([0-9][0-9,]*(?:\.[0-9]+)?)([^0-9.,]*)$/);
      if (amount == null && m) { amount = toNum(m[1]); if (m[2]) rest.push(m[2]); }
      else {
        const m2 = tok.match(/^([^0-9]+?)([0-9][0-9,]*(?:\.[0-9]+)?)$/);
        if (amount == null && m2 && !/^[a-z]/i.test(m2[1])) { amount = toNum(m2[2]); rest.push(m2[1]); } else rest.push(tok);
      }
    }
    tokens = rest;
    if (amount == null) {
      const w = parseNumberWords(tokens);
      if (w && w.value > 0) { amount = w.value; tokens = w.rest; }
    }
    res.amount = amount;
    const first = normArabic(tokens[0] || '');
    const joined = tokens.join(' ');
    if (/^(سحبت|سحب|سحبنا|withdrew|withdraw)$/.test(first)) res.type = 'withdraw';
    else if (/(^|\s)(مرتب|المرتب|راتب|الراتب|مرتبي|salary)(\s|$)/.test(joined)) res.type = 'salary';
    else if (/^(قبضت|جالي|جاتلي|وصلني|استلمت|دخلي|دخل|received|got)$/.test(first)) res.type = 'income';
    else if (/(^|\s)(مرتجع|رجعت|استرجعت|استرجاع|ريفاند|refund)(\s|$)/.test(joined)) res.type = 'refund';
    else res.type = 'expense';
    // label: drop command words, stop words and bank words
    const drop = /^(سحبت|سحب|سحبنا|قبضت|جالي|جاتلي|وصلني|استلمت|مرتجع|رجعت|استرجعت|استرجاع|ريفاند|من|التجاري|الأهلي|الاهلي|بنك|مصر|cib|nbe|withdrew|withdraw|received|got|refund|from|salary)$/i;
    const labelToks = tokens.filter(x => !drop.test(normArabic(x)) && !STOP.has(normArabic(x)));
    res.label = labelToks.join(' ').trim();
    if (res.type === 'expense' || res.type === 'refund') {
      const key = normArabic(res.label);
      if (words && key && words[key]) { res.cat = words[key].cat; res.sub = words[key].sub || null; }
      else {
        for (const tok of labelToks) {
          const f = lookupWord(tok, words);
          if (f) { res.cat = f.cat; res.sub = f.sub || null; break; }
        }
      }
    }
    if (!(amount > 0)) res.type = res.type === 'withdraw' ? 'withdraw' : res.type;
    return res;
  }
  // words to remember after the user picks a category
  function learnWords(label, cat, sub) {
    const out = {};
    const key = normArabic(label);
    if (!key) return out;
    out[key] = { cat, sub: sub || null };
    const toks = key.split(' ');
    if (toks.length > 1) for (const tok of toks) {
      if (tok.length < 3 || STOP.has(tok) || FILLER.has(tok) || numWordValue(tok)) continue;
      if (stripPrefix(tok).some(v => KW_NORM[v])) continue; // never override a built-in keyword
      out[tok] = { cat, sub: sub || null };
    }
    return out;
  }

  // ---------- default state ----------
  function defaultState(now) {
    now = now || new Date();
    return {
      app: 'masarefy', version: 1,
      createdAt: dateTimeKey(now),
      trackingStart: dateKey(now),
      settings: { namePrefix: '', pinHash: null, pinSalt: null, lastBackup: null, quickAccount: 'cash', withdrawAccount: 'bank1', setupDone: false,
        feeRate: 0.1, feeMin: 0.5, feeMax: 20, fxRate: 3, lang: 'ar', theme: 'auto', accent: 'violet', hiddenQuick: [], goal: null, faceId: null, lockAfter: 1, cardDaysLater: false, partialOk: null, monthStartSeen: null },
      // generic accounts; personal names, banks, card limit and debt come from the setup file or first-run setup
      accounts: [
        { id: 'bank1', name: 'الحساب البنكي الأول', short: 'Bank 1', bank: null, type: 'bank', digits: [], cardDigits: [], opening: 0 },
        { id: 'bank2', name: 'الحساب البنكي التاني', short: 'Bank 2', bank: null, type: 'bank', digits: [], cardDigits: [], opening: 0 },
        { id: 'bank3', name: 'الحساب البنكي التالت', short: 'Bank 3', bank: null, type: 'bank', digits: [], cardDigits: [], opening: 0 },
        { id: 'bank4', name: 'الحساب البنكي الرابع', short: 'Bank 4', bank: null, type: 'bank', digits: [], cardDigits: [], opening: 0 },
        { id: 'card', name: 'الكارت الائتماني', short: 'Credit card', bank: null, type: 'card', digits: [], cardDigits: [], opening: 0,
          limit: null, dueDate: null, minDue: 0, statementTotal: null, statementDate: null, lastStatementNote: '', statementDay: null, dueDay: null },
        { id: 'cash', name: 'محفظة الكاش', short: 'Cash', bank: null, type: 'cash', digits: [], cardDigits: [], opening: 0 }
      ],
      categories: CATEGORIES.map(c => Object.assign({}, c)),
      txs: [],
      // firstMonth = month of instalment #1; count = total instalments
      instalments: [],
      fixed: [],
      merchants: {},
      words: {},
      smsLog: {}
    };
  }

  function catById(state, id) { return (state.categories || CATEGORIES).find(c => c.id === id) || { id, name: id || 'بدون بند', type: 'variable', icon: '•' }; }
  function account(state, id) { return state.accounts.find(a => a.id === id); }

  // ---------- account matching ----------
  function digitsMatch(list, d) {
    if (!d) return false;
    return (list || []).some(x => { x = String(x).replace(/\D/g, ''); return x && (x.endsWith(d) || d.endsWith(x)) && Math.min(x.length, d.length) >= 3; });
  }
  function matchAccount(state, p) {
    const accs = state.accounts;
    // the same digits on more than one account (two accounts in one bank can show the same number): do not guess, ask
    const byDigits = (field, dg) => { const m = accs.filter(a => digitsMatch(a[field], dg)); return m.length === 1 ? { id: m[0].id, sure: true } : m.length > 1 ? { id: null, sure: false, guessed: false, multi: true, options: m.map(a => a.id) } : null; };
    const rc = p.cardDigits ? byDigits('cardDigits', p.cardDigits) : null;
    if (rc && rc.sure) return rc;
    const ra = p.accountDigits ? byDigits('digits', p.accountDigits) : null;
    if (ra && (ra.sure || !rc)) return ra;
    if (rc) return rc;
    let cands = accs.filter(a => a.type !== 'cash');
    if (p.bank) { const b = cands.filter(a => a.bank === p.bank); if (b.length) cands = b; }
    if (p.isCredit || p.kind === 'statement') { const c = cands.filter(a => a.type === 'card'); if (c.length) cands = c; }
    else { const b = cands.filter(a => a.type === 'bank'); if (b.length) cands = b; }
    if (cands.length === 1) return { id: cands[0].id, sure: false, guessed: true };
    return { id: cands[0] ? cands[0].id : null, sure: false, guessed: false, options: cands.map(a => a.id) };
  }

  // A bank message for money sent to the credit card: the account it left (never the card), the amount, the date.
  // Only reads; nothing is saved here.
  function payCardFromSMS(state, raw, now) {
    const p = parseSMS(raw, now);
    const out = { hash: p.hash, ref: p.ref, date: p.date, amount: p.amount, fee: p.fee || 0, fx: p.currency === 'FX', accountId: null, fromCard: false, dup: null };
    const d = findDuplicate(state, p); if (d) out.dup = d.reason;
    const banks = state.accounts.filter(a => a.type === 'bank');
    const card = state.accounts.filter(a => a.type === 'card');
    const one = list => list.length === 1 ? list[0].id : null;
    // the account number first, then a debit card number; the credit card's own number names where the money went
    const onCard = !!(p.isCredit || (p.cardDigits && card.some(a => digitsMatch(a.cardDigits, p.cardDigits) || digitsMatch(a.digits, p.cardDigits))));
    let id = p.accountDigits ? one(banks.filter(a => digitsMatch(a.digits, p.accountDigits))) : null;
    if (!id && p.cardDigits && !onCard) id = one(banks.filter(a => digitsMatch(a.cardDigits, p.cardDigits)));
    if (!id && !p.accountDigits && !onCard && p.bank) id = one(banks.filter(a => a.bank === p.bank));
    out.accountId = id;
    // a message about the card itself (payment received on the card, a purchase, a statement): it does not say which account paid
    const cardMsg = p.kind === 'statement' || (onCard && !p.accountDigits) || (p.kind === 'purchase' && !id);
    if (!id && cardMsg) out.fromCard = true;
    if (p.kind === 'transfer_in' && !cardMsg) out.accountId = null;
    if (p.kind === 'statement') { out.amount = null; out.fromCard = true; }
    return out;
  }

  function findMerchant(state, name) {
    const key = normMerchant(name);
    if (!key) return null;
    const mem = state.merchants || {};
    if (mem[key]) return mem[key];
    let best = null, bestLen = 0;
    for (const k of Object.keys(mem)) {
      if ((key.includes(k) || k.includes(key)) && k.length > bestLen && Math.min(k.length, key.length) >= 4) { best = mem[k]; bestLen = k.length; }
    }
    return best;
  }

  // ---------- bank fees ----------
  // Fees are separate expense transactions on the "fees" category, linked to the main one by feeOf.
  function feeCfg(st) {
    st = st || {};
    const n = (v, d) => (v != null && v !== '' && isFinite(+v) ? +v : d);
    return { rate: n(st.feeRate, 0.1), min: n(st.feeMin, 0.5), max: n(st.feeMax, 20), fx: n(st.fxRate, 3) };
  }
  function instapayFee(amount, st) {
    const a = +amount; if (!(a > 0)) return 0;
    const c = feeCfg(st);
    return round2(Math.min(c.max, Math.max(c.min, a * c.rate / 100)));
  }
  function fxFee(amount, st) { const a = +amount; return a > 0 ? round2(a * feeCfg(st).fx / 100) : 0; }
  function isFxMerchant(name) { return /(apple|spotify|google|claude|anthropic)/i.test(String(name || '')); }
  // the SMS balance is lower than the app's by a small amount: probably a fee
  function detectFeeGap(appBal, msgBal, max) {
    const d = appBal - msgBal;
    return d >= 0.01 - 1e-9 && d <= (max || 20) + 1e-9 ? round2(d) : null;
  }
  function makeFeeTx(parent, amount, accountId) {
    const a = round2(amount); if (!(a > 0) || !parent) return null;
    return { id: uid(), type: 'expense', amount: a, accountId, cat: 'fees', sub: null, merchant: '', note: '', date: parent.date, source: 'fee', feeOf: parent.id };
  }
  // The automatic fee for an entry that is not saved yet. feePick is the chip the user pressed ('insta' or 'fx').
  // A fixed expense only takes the fee saved with it, never an extra 3%.
  function draftFee(state, d) {
    const exp = d.type === 'expense';
    if (!(d.amount > 0) || !(exp || d.type === 'transfer' || d.type === 'lend') || d.incoming || d.source === 'fee' || d.feeOf) return 0;
    const st = state.settings, from = account(state, d.accountId), to = exp ? null : account(state, d.toAccountId);
    if (to && (to.type === 'cash' || to.type === 'card')) return 0;
    if (d.feePick === 'insta') return instapayFee(d.amount, st);
    if (exp && d.feePick === 'fx') return fxFee(d.amount, st);
    if (exp && d.fixedId) return round2(+((state.fixed || []).find(f => f.id === d.fixedId) || {}).fee || 0);
    if (d.instapay) return from && from.type === 'cash' ? 0 : instapayFee(d.amount, st);
    if (exp && from && from.type === 'card' && (d.fxLate || isFxMerchant(d.merchant))) return fxFee(d.amount, st);
    return 0;
  }
  // Editing a saved transaction: a fee equal to the automatic one follows the amount, any other fee (or no fee) is kept as it is.
  function editFeeMode(state, t, fee) {
    const byHand = { feeTouched: true };
    if (!(fee > 0) || (t.fee > 0 && !t.fixedId)) return byHand;
    const modes = t.fixedId ? [{}, { feePick: 'fx' }, { feePick: 'insta' }] : [{}, { fxLate: true }, { instapay: true }, { feePick: 'fx' }];
    return modes.find(m => draftFee(state, Object.assign({}, t, m)) === round2(fee)) || byHand;
  }
  // keepRepays: editing a work expense or loan keeps the money that came back for it
  function removeTxAndFees(txs, id, keepRepays) { return txs.filter(t => t.id !== id && t.feeOf !== id && (keepRepays || t.ofId !== id)); }

  // ---------- money that comes back: work expenses (lendKind 'work') and loans to people (lendKind 'person') ----------
  // A 'lend' leaves the account but is not spending; a 'repay' (ofId = the lend) brings money back into an account.
  function repaidOf(state, id) { let s = 0; for (const t of state.txs) if (t.type === 'repay' && t.ofId === id) s += round2(t.amount); return round2(s); }
  function lendLeft(state, id) { const l = state.txs.find(t => t.id === id && t.type === 'lend'); return l ? round2(Math.max(0, round2(l.amount) - repaidOf(state, id))) : 0; }
  function lendKindOf(t) { return t && t.lendKind === 'person' ? 'person' : 'work'; }
  function openLends(state, kind) {
    const out = [];
    for (const t of state.txs) if (t.type === 'lend' && (!kind || lendKindOf(t) === kind)) {
      const repaid = repaidOf(state, t.id), left = round2(round2(t.amount) - repaid);
      if (left > 0.005) out.push({ tx: t, repaid, left });
    }
    return out.sort((a, b) => a.tx.date.localeCompare(b.tx.date));
  }
  function lendTotals(state) {
    const r = { work: 0, person: 0 };
    for (const o of openLends(state)) r[lendKindOf(o.tx)] = round2(r[lendKindOf(o.tx)] + o.left);
    return r;
  }
  // checks a repayment before it is saved; editingId = the repayment being edited (its old amount does not count)
  function repayCheck(state, lendId, amount, editingId) {
    const l = state.txs.find(t => t.id === lendId && t.type === 'lend');
    if (!l) return { ok: false, reason: 'missing' };
    const a = round2(amount); if (!(a > 0)) return { ok: false, reason: 'amount' };
    const old = editingId ? state.txs.find(t => t.id === editingId && t.type === 'repay' && t.ofId === lendId) : null;
    const left = round2(round2(l.amount) - repaidOf(state, lendId) + (old ? round2(old.amount) : 0));
    if (a > left + 0.005) return { ok: false, reason: 'more', left };
    return { ok: true, left: round2(left - a), closes: left - a <= 0.005 };
  }

  // ---------- balances ----------
  function txEffects(tx) {
    // returns [[accountId, delta], ...]
    const amt = round2(tx.amount), fee = round2(tx.fee || 0);
    switch (tx.type) {
      case 'expense': return [[tx.accountId, -(amt + fee)]];
      case 'income': return [[tx.accountId, amt]];
      case 'refund': return [[tx.accountId, amt]];
      case 'transfer': return [[tx.accountId, -amt], [tx.toAccountId, amt]];
      case 'adjust': return [[tx.accountId, amt]];
      case 'lend': return [[tx.accountId, -amt]];
      case 'repay': return [[tx.accountId, amt]];
      default: return [];
    }
  }
  function balances(state, upToDate) {
    // upToDate: 'YYYY-MM-DDTHH:mm' or 'YYYY-MM-DD' (inclusive)
    const lim = upToDate ? (upToDate.length === 10 ? upToDate + 'T23:59' : upToDate) : null;
    const b = {};
    for (const a of state.accounts) b[a.id] = round2(a.opening || 0);
    for (const tx of state.txs) {
      if (lim && tx.date > lim) continue;
      for (const [id, d] of txEffects(tx)) if (id in b) b[id] = round2(b[id] + d);
    }
    for (const p of state.instalments || []) {
      if (!p.addsDebt || !p.purchaseDate) continue;
      if (lim && p.purchaseDate > lim) continue;
      if (p.accountId in b) b[p.accountId] = round2(b[p.accountId] - round2(p.monthly * p.count));
    }
    return b;
  }

  // ---------- instalments ----------
  function instalmentDates(p) {
    const out = [];
    for (let k = 0; k < p.count; k++) {
      const ym = addMonths(p.firstMonth, k);
      const [y, m] = ym.split('-').map(Number);
      const d = Math.min(p.day || 1, daysInMonth(y, m));
      out.push(ym + '-' + pad(d));
    }
    return out;
  }
  function instalmentStatus(p, today) {
    const ds = instalmentDates(p);
    const paid = ds.filter(d => d <= today).length;
    const left = p.count - paid;
    return { paid, left, next: ds.find(d => d > today) || null, last: ds[ds.length - 1], lastYm: ymOf(ds[ds.length - 1]), remainingAmount: round2(left * p.monthly) };
  }
  // instalment entries that count as spending in month ym (only after tracking start, and only up to today)
  function instalmentEntries(state, ym, today) {
    const out = [];
    for (const p of state.instalments || []) {
      instalmentDates(p).forEach((d, i) => {
        if (ymOf(d) !== ym) return;
        if (d < state.trackingStart) return;
        if (today && d > today) return;
        out.push({ date: d + 'T00:00', amount: round2(p.monthly), cat: 'inst', sub: null, merchant: p.merchant, fixed: true, accountId: p.accountId, kind: 'instalment', planId: p.id, n: i + 1 });
      });
    }
    return out;
  }
  function instalmentsDueInMonth(state, ym) {
    let sum = 0;
    for (const p of state.instalments || []) for (const d of instalmentDates(p)) if (ymOf(d) === ym) sum += p.monthly;
    return round2(sum);
  }

  // ---------- reports ----------
  function isFixedTx(state, tx) { return !!tx.fixedId || catById(state, tx.cat).type === 'fixed'; }
  function spendEntries(state, ym, today) {
    const out = [];
    for (const tx of state.txs) {
      if (ymOf(tx.date) !== ym) continue;
      if (tx.type === 'expense') out.push({ date: tx.date, amount: round2(tx.amount + (tx.fee || 0)), cat: tx.cat || 'misc', sub: tx.sub || null, merchant: tx.merchant || tx.note || '', fixed: isFixedTx(state, tx), accountId: tx.accountId, kind: 'expense', txId: tx.id });
      else if (tx.type === 'refund') out.push({ date: tx.date, amount: -round2(tx.amount), cat: tx.cat || 'misc', sub: tx.sub || null, merchant: tx.merchant || tx.note || '', fixed: isFixedTx(state, tx), accountId: tx.accountId, kind: 'refund', txId: tx.id });
    }
    return out.concat(instalmentEntries(state, ym, today));
  }
  function groupSum(entries, keyFn) {
    const m = {};
    for (const e of entries) { const k = keyFn(e); if (k == null) continue; m[k] = round2((m[k] || 0) + e.amount); }
    return m;
  }
  function monthReport(state, ym, today) {
    const entries = spendEntries(state, ym, today);
    const total = round2(entries.reduce((s, e) => s + e.amount, 0));
    const byCatMap = groupSum(entries, e => e.cat);
    const prevYm = addMonths(ym, -1);
    const prevEntries = spendEntries(state, prevYm, today);
    const prevMap = groupSum(prevEntries, e => e.cat);
    const prevTotal = round2(prevEntries.reduce((s, e) => s + e.amount, 0));
    const cats = Array.from(new Set(Object.keys(byCatMap).concat(Object.keys(prevMap))));
    const byCat = cats.map(id => ({ id, cat: catById(state, id), amount: byCatMap[id] || 0, prev: prevMap[id] || 0,
      pct: total > 0 ? Math.round(((byCatMap[id] || 0) / total) * 1000) / 10 : 0 }))
      .sort((a, b) => b.amount - a.amount);
    const fixedTotal = round2(entries.filter(e => e.fixed).reduce((s, e) => s + e.amount, 0));
    const merchants = groupSum(entries.filter(e => e.kind !== 'instalment' && e.merchant), e => normMerchant(e.merchant) || e.merchant);
    const merchantNames = {};
    for (const e of entries) if (e.merchant) merchantNames[normMerchant(e.merchant) || e.merchant] = e.merchant;
    const topMerchants = Object.keys(merchants).map(k => ({ name: merchantNames[k], amount: merchants[k] })).filter(x => x.amount > 0)
      .sort((a, b) => b.amount - a.amount).slice(0, 8);
    const carEntries = entries.filter(e => e.cat === 'car');
    const carBySubMap = groupSum(carEntries, e => e.sub || 'أخرى');
    const carBySub = Object.keys(carBySubMap).map(k => ({ sub: k, amount: carBySubMap[k] })).sort((a, b) => b.amount - a.amount);
    const carTotal = round2(carEntries.reduce((s, e) => s + e.amount, 0));
    let salary = 0, otherIncome = 0;
    for (const tx of state.txs) if (ymOf(tx.date) === ym && tx.type === 'income') { if (tx.incomeKind === 'salary') salary += tx.amount; else otherIncome += tx.amount; }
    // per account
    const [y, m] = ym.split('-').map(Number);
    const endDate = ym + '-' + pad(daysInMonth(y, m));
    const startPrev = addMonths(ym, -1); const [py, pm] = startPrev.split('-').map(Number);
    const beginBal = balances(state, startPrev + '-' + pad(daysInMonth(py, pm)));
    const endBal = balances(state, endDate);
    const accounts = state.accounts.map(a => {
      let inn = 0, out = 0;
      for (const tx of state.txs) {
        if (ymOf(tx.date) !== ym) continue;
        for (const [id, d] of txEffects(tx)) if (id === a.id) { if (d > 0) inn += d; else out -= d; }
      }
      for (const p of state.instalments || []) if (p.addsDebt && p.purchaseDate && ymOf(p.purchaseDate) === ym && p.accountId === a.id) out += p.monthly * p.count;
      return { id: a.id, name: a.name, type: a.type, in: round2(inn), out: round2(out), begin: beginBal[a.id], end: endBal[a.id] };
    });
    const instThisMonth = round2(entries.filter(e => e.kind === 'instalment').reduce((s, e) => s + e.amount, 0));
    const instDueMonth = instalmentsDueInMonth(state, ym);
    let instRemaining = 0;
    for (const p of state.instalments || []) for (const d of instalmentDates(p)) if (ymOf(d) > ym) instRemaining += p.monthly;
    return { ym, total, prevTotal, byCat, fixedTotal, variableTotal: round2(total - fixedTotal), topMerchants, carBySub, carTotal,
      salary: round2(salary), otherIncome: round2(otherIncome), accounts, instThisMonth, instDueMonth, instRemaining: round2(instRemaining), entries };
  }

  // ---------- fixed expenses ----------
  function fixedStatus(state, ym, today) {
    return (state.fixed || []).map(f => {
      const paidTx = state.txs.filter(tx => tx.fixedId === f.id && ymOf(tx.date) === ym && tx.type === 'expense');
      const paid = round2(paidTx.reduce((s, t) => s + t.amount + (t.fee || 0), 0));
      let dueDate = null, dueSoon = false, overdue = false;
      if (f.day) {
        const [y, m] = ym.split('-').map(Number);
        dueDate = ym + '-' + pad(Math.min(f.day, daysInMonth(y, m)));
        if (today && !paidTx.length) {
          const diff = (new Date(dueDate + 'T00:00') - new Date(today + 'T00:00')) / 86400000;
          dueSoon = diff >= 0 && diff <= 3; overdue = diff < 0;
        }
      }
      return { item: f, paid, done: paidTx.length > 0, dueDate, dueSoon, overdue };
    });
  }
  // fixed expenses whose words appear in the transaction, with their status in its month
  function fixedByWords(state, tx) {
    if (tx.type !== 'expense') return [];
    const text = normArabic((tx.merchant || '') + ' ' + (tx.note || '') + ' ' + (tx.label || ''));
    return fixedStatus(state, ymOf(tx.date)).filter(s => (s.item.keywords || []).some(k => { k = normArabic(k); return k && (k.length > 2 ? text.includes(k) : text.split(/\s+/).includes(k)); }));
  }
  function suggestFixed(state, tx) {
    const s = fixedByWords(state, tx).find(x => !x.done && x.item.cat === tx.cat);
    return s ? s.item.id : null;
  }
  // the transaction looks like a fixed expense that was already paid this month: { item, tx } or null
  function paidFixed(state, tx) {
    const hits = fixedByWords(state, tx).filter(s => !tx.cat || s.item.cat === tx.cat);
    if (!hits.length || hits.some(s => !s.done)) return null;
    const item = hits[0].item, ym = ymOf(tx.date);
    const paid = state.txs.filter(t => t.fixedId === item.id && t.type === 'expense' && ymOf(t.date) === ym).sort((a, b) => b.date.localeCompare(a.date));
    return { item, tx: paid[0] };
  }

  // ---------- duplicates ----------
  function findDuplicate(state, p) {
    if (state.smsLog && state.smsLog[p.hash]) return { reason: 'same' };
    if (p.ref) { const t = state.txs.find(x => x.ref && x.ref === p.ref); if (t) return { reason: 'ref', tx: t }; }
    return null;
  }
  // an incoming transfer that was already recorded as an internal transfer (from the other side)
  function findInternalPair(state, toAccountId, amount, date) {
    const t0 = new Date(date).getTime();
    return state.txs.find(x => x.type === 'transfer' && x.toAccountId === toAccountId && Math.abs(x.amount - amount) < 0.01 && !x.pairedIn &&
      Math.abs(new Date(x.date).getTime() - t0) <= 3 * 86400000) || null;
  }
  // an income already recorded on the destination that is really this internal transfer
  // money back for a work expense or loan already recorded by hand (same account, same amount, within 3 days)
  function findRepayFor(state, accountId, amount, date) {
    const t0 = new Date(date).getTime();
    return state.txs.find(x => x.type === 'repay' && (!accountId || x.accountId === accountId) && Math.abs(x.amount - amount) < 0.01 &&
      Math.abs(new Date(x.date).getTime() - t0) <= 3 * 86400000) || null;
  }
  function findIncomeForInternal(state, toAccountId, amount, date) {
    const t0 = new Date(date).getTime();
    return state.txs.find(x => x.type === 'income' && x.incomeKind !== 'salary' && x.accountId === toAccountId && Math.abs(x.amount - amount) < 0.01 &&
      Math.abs(new Date(x.date).getTime() - t0) <= 3 * 86400000) || null;
  }

  // ---------- card ----------
  function cardInfo(state, id, today) {
    const a = account(state, id || 'card') || state.accounts.find(x => x.type === 'card');
    if (!a) return null;
    const bal = balances(state)[a.id];
    const debt = round2(Math.max(0, -bal));
    const available = round2((a.limit || 0) - debt);
    let daysToDue = null;
    if (a.dueDate && today) daysToDue = Math.round((new Date(a.dueDate + 'T00:00') - new Date(today + 'T00:00')) / 86400000);
    let paidSinceStatement = 0;
    if (a.statementDate) for (const tx of state.txs) if (tx.type === 'transfer' && tx.toAccountId === a.id && tx.date.slice(0, 10) >= a.statementDate) paidSinceStatement += tx.amount;
    const statementPaid = a.statementTotal != null && paidSinceStatement >= a.statementTotal - 0.01;
    const minPaid = a.minDue != null && a.minDue > 0 && paidSinceStatement >= a.minDue - 0.01;
    return { account: a, debt, available, limit: a.limit, dueDate: a.dueDate, daysToDue, minDue: a.minDue, statementTotal: a.statementTotal,
      paidSinceStatement: round2(paidSinceStatement), statementPaid, minPaid };
  }

  // move a passed due date forward one month at a time (when no new statement came)
  function rollDueDate(a, today) {
    if (!a || !a.dueDate || !today) return false;
    let changed = false, guard = 0;
    while (guard++ < 24 && (new Date(today + 'T00:00') - new Date(a.dueDate + 'T00:00')) / 86400000 > 10) {
      const [y, m, d] = a.dueDate.split('-').map(Number);
      const ym = addMonths(y + '-' + pad(m), 1); const [ny, nm] = ym.split('-').map(Number);
      a.dueDate = ym + '-' + pad(Math.min(d, daysInMonth(ny, nm)));
      a.statementTotal = null; a.minDue = null; a.statementDate = null; a.lastStatementNote = '__paste__';
      changed = true;
    }
    return changed;
  }

  // ---------- card statement cycle ----------
  function dayIn(ym, d) { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad(Math.min(d, daysInMonth(y, m))); }
  function addDays(d, n) { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return dateKey(x); }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 86400000); }
  function dayOf(tx) { return String(tx.date).slice(0, 10); }
  // card purchases minus refunds on the card, for days after "from" up to and including "to"
  function cardSpendBetween(state, accId, from, to) {
    let sum = 0;
    for (const tx of state.txs) {
      if (tx.accountId !== accId) continue;
      const d = dayOf(tx);
      if (d <= from || d > to) continue;
      if (tx.type === 'expense') sum += round2(tx.amount) + round2(tx.fee || 0);
      else if (tx.type === 'lend') sum += round2(tx.amount); // paid by card for work or for someone: still on the statement
      else if (tx.type === 'refund' || tx.type === 'repay') sum -= round2(tx.amount);
    }
    return round2(sum);
  }
  function cardInstBetween(state, accId, from, to) {
    let sum = 0;
    for (const p of state.instalments || []) {
      if (p.accountId !== accId) continue;
      for (const d of instalmentDates(p)) if (d > from && d <= to) sum += p.monthly;
    }
    return round2(sum);
  }
  function cardPaidBetween(state, accId, from, to) {
    let sum = 0;
    for (const tx of state.txs) if (tx.type === 'transfer' && tx.toAccountId === accId) { const d = dayOf(tx); if (d > from && d <= to) sum += round2(tx.amount); }
    return round2(sum);
  }
  // What was paid toward the statement that closes after C0 (its period is (C0, next close]).
  // A payment counts for the statement whose due day is the first one on or after the payment day, so payments
  // after the due day of the statement before it count. But a late payment, made in the 10 days after that due day,
  // first covers what was still unpaid on the statement before it, so one payment never counts twice.
  function paidToward(state, accId, sd, dd, C0, today) {
    const dueOf = c => dayIn(dd > sd ? ymOf(c) : addMonths(ymOf(c), 1), dd);
    const Cm1 = dayIn(addMonths(ymOf(C0), -1), sd), prevDue = dueOf(C0);
    const prevAmount = round2(cardSpendBetween(state, accId, Cm1, C0) + cardInstBetween(state, accId, Cm1, C0));
    const unpaidPrev = Math.max(0, round2(prevAmount - cardPaidBetween(state, accId, dueOf(Cm1), prevDue)));
    const lateEnd = addDays(prevDue, 10), late = cardPaidBetween(state, accId, prevDue, today < lateEnd ? today : lateEnd);
    return Math.max(0, round2(cardPaidBetween(state, accId, prevDue, today) - Math.min(unpaidPrev, late)));
  }
  // The card knows its statement (cut-off) day and due day.
  // dueAmount: the statement SMS total if one came for this cycle, else instalments + card purchases in the cycle
  // (opening debt is never used: it already holds all the future instalments).
  function cardCycle(state, today, id) {
    const a = account(state, id || 'card') || state.accounts.find(x => x.type === 'card');
    if (!a) return null;
    const sd = parseInt(a.statementDay, 10), dd = parseInt(a.dueDay, 10);
    if (!(sd >= 1 && sd <= 31) || !(dd >= 1 && dd <= 31)) return { account: a, needSetup: true };
    const ymT = ymOf(today);
    let C1 = dayIn(ymT, sd); if (C1 > today) C1 = dayIn(addMonths(ymT, -1), sd);
    const ymC1 = ymOf(C1);
    const C0 = dayIn(addMonths(ymC1, -1), sd), C2 = dayIn(addMonths(ymC1, 1), sd);
    const dueAfter = c => { const ym = ymOf(c); return dayIn(dd > sd ? ym : addMonths(ym, 1), dd); };
    const D1 = dueAfter(C1);
    const hasSms = a.statementTotal != null && a.statementDate && a.statementDate >= C1 && a.statementDate < C2;
    let closedAmount, source;
    if (hasSms) {
      let paid = 0;
      for (const tx of state.txs) if (tx.type === 'transfer' && tx.toAccountId === a.id && dayOf(tx) > C1 && dayOf(tx) <= today) paid += round2(tx.amount);
      closedAmount = Math.max(0, round2(a.statementTotal - paid)); source = 'sms';
    } else {
      const raw = cardSpendBetween(state, a.id, C0, C1) + cardInstBetween(state, a.id, C0, C1) - paidToward(state, a.id, sd, dd, C0, today);
      closedAmount = Math.max(0, round2(raw)); source = 'calc';
    }
    const base = { account: a, needSetup: false, closeDate: C1, prevClose: C0, nextClose: C2 };
    const overdue = D1 < today && closedAmount > 0.005 && daysBetween(D1, today) <= 10;
    if (D1 >= today || overdue) {
      return Object.assign(base, { closed: true, overdue, dueDate: D1, daysToDue: daysBetween(today, D1), dueAmount: closedAmount, source, estimated: false,
        unbilled: Math.max(0, cardSpendBetween(state, a.id, C1, today)), partial: source === 'calc' && addDays(C0, 1) < state.trackingStart, period: C0 + '_' + C1, paid: closedAmount <= 0.005 });
    }
    // the closed statement was paid (or long past): the next one has not closed yet, so its amount is an estimate
    const D2 = dueAfter(C2);
    const est = Math.max(0, round2(cardSpendBetween(state, a.id, C1, today) + cardInstBetween(state, a.id, C1, C2) - paidToward(state, a.id, sd, dd, C1, today)));
    return Object.assign(base, { closed: false, overdue: false, dueDate: D2, daysToDue: daysBetween(today, D2), dueAmount: est, source: 'calc', estimated: true,
      unbilled: 0, partial: addDays(C1, 1) < state.trackingStart, period: C1 + '_' + C2, paid: false });
  }
  // the two parts of the amount cardCycle works out (same period and same rules): card purchases minus refunds, and instalments
  function cardCycleParts(state, today, id) {
    const cyc = cardCycle(state, today, id);
    if (!cyc || cyc.needSetup) return null;
    const a = cyc.account, from = cyc.closed ? cyc.prevClose : cyc.closeDate, to = cyc.closed ? cyc.closeDate : cyc.nextClose;
    const purchases = cardSpendBetween(state, a.id, from, cyc.closed ? to : today);
    const instalments = cardInstBetween(state, a.id, from, to);
    return { from, to, purchases, instalments, total: round2(purchases + instalments) };
  }
  // the lock asks again only when the app was away longer than the minutes chosen in Settings (0 = every time)
  function lockDue(lastSeen, now, minutes) {
    const m = Number(minutes);
    if (!lastSeen || !(m > 0)) return true;
    const gap = now - lastSeen;
    return gap < 0 || gap >= m * 60000; // a clock set back also asks
  }
  // instalments as one line: total per month and how many months are left
  function instSummary(state, today) {
    let monthly = 0, monthsLeft = 0, remaining = 0, n = 0;
    for (const p of state.instalments || []) {
      const s = instalmentStatus(p, today);
      if (s.left > 0) { monthly += p.monthly; remaining += s.remainingAmount; monthsLeft = Math.max(monthsLeft, s.left); n++; }
    }
    return { monthly: round2(monthly), monthsLeft, remaining: round2(remaining), count: n };
  }
  // what is still to pay this month: fixed items not paid yet + the card due that falls in this month
  function stillToPay(state, ym, today) {
    const items = fixedStatus(state, ym, today).filter(s => !s.done);
    const fixed = round2(items.reduce((s, x) => s + x.item.amount + (x.item.fee || 0), 0));
    let card = 0, cyc = cardCycle(state, today);
    if (cyc && !cyc.needSetup) { if (cyc.closed && (ymOf(cyc.dueDate) === ym || cyc.overdue)) card = cyc.dueAmount; }
    else if (cyc && cyc.account) {
      const info = cardInfo(state, cyc.account.id, today);
      if (info && info.dueDate && ymOf(info.dueDate) === ym && info.statementTotal != null) card = round2(Math.max(0, info.statementTotal - info.paidSinceStatement));
    }
    return { fixed, card, total: round2(fixed + card), items, cycle: cyc };
  }

  // ---------- start of the month (the day salary arrives) ----------
  // a month counts as full when tracking began before it, or on its 1st
  function fullMonth(state, ym) {
    const t0 = ymOf(state.trackingStart);
    return ym > t0 || (ym === t0 && String(state.trackingStart).slice(8, 10) === '01');
  }
  // The card statement whose due date falls in month ym: the statement SMS total if one came for it, else purchases + instalments in it.
  // Payments count for it as paidToward says.
  function statementDueIn(state, ym, today) {
    const a = state.accounts.find(x => x.type === 'card');
    if (!a) return null;
    const sd = parseInt(a.statementDay, 10), dd = parseInt(a.dueDay, 10);
    if (!(sd >= 1 && sd <= 31) || !(dd >= 1 && dd <= 31)) return { account: a, needSetup: true };
    const closeYm = dd > sd ? ym : addMonths(ym, -1);
    const C1 = dayIn(closeYm, sd), C0 = dayIn(addMonths(closeYm, -1), sd), C2 = dayIn(addMonths(closeYm, 1), sd);
    const sms = a.statementTotal != null && a.statementDate && a.statementDate >= C1 && a.statementDate < C2;
    const closed = C1 <= today;
    const amount = sms ? round2(a.statementTotal) : Math.max(0, round2(cardSpendBetween(state, a.id, C0, closed ? C1 : today) + cardInstBetween(state, a.id, C0, C1)));
    // the same rule as cardCycle; the bank's statement total already takes off what was paid before it closed
    const paidSince = sms ? cardPaidBetween(state, a.id, C1, today) : paidToward(state, a.id, sd, dd, C0, today);
    return { account: a, needSetup: false, closeDate: C1, dueDate: dayIn(ym, dd), amount, fromSms: sms, estimated: !sms && !closed, partial: !sms && addDays(C0, 1) < state.trackingStart,
      paid: amount > 0.005 && paidSince >= amount - 0.005, left: Math.max(0, round2(amount - paidSince)) };
  }
  // per category for two months, without instalments and fixed-type categories; a refund never makes a month negative
  function catPairs(state, ym, prevYm, today, sameDay) {
    const cur = groupSum(spendEntries(state, ym, today).filter(e => !e.fixed), e => e.cat);
    let prevE = spendEntries(state, prevYm, today).filter(e => !e.fixed);
    if (sameDay) { const day = +today.slice(8, 10); prevE = prevE.filter(e => +e.date.slice(8, 10) <= day); }
    const prev = groupSum(prevE, e => e.cat);
    return Array.from(new Set(Object.keys(cur).concat(Object.keys(prev)))).map(id => ({ id, cat: catById(state, id), now: round2(Math.max(0, cur[id] || 0)), was: round2(Math.max(0, prev[id] || 0)) }))
      .filter(x => x.id !== 'inst' && x.cat.type !== 'fixed');
  }
  // The category that changed most in percent vs last month (only when last month was fully tracked).
  // For the month still running, last month is cut at the same day so the two are fair.
  function biggestChange(state, ym, today) {
    const prevYm = addMonths(ym, -1);
    if (!fullMonth(state, prevYm)) return null;
    const running = !!today && ymOf(today) === ym;
    let best = null;
    for (const x of catPairs(state, ym, prevYm, today, running)) {
      if (x.was < 100) continue; // nothing big enough to compare with
      const pct = Math.round((x.now - x.was) / x.was * 100);
      if (Math.abs(pct) < 10) continue;
      if (!best || Math.abs(pct) > Math.abs(best.pct) || (Math.abs(pct) === Math.abs(best.pct) && Math.abs(x.now - x.was) > Math.abs(best.now - best.was)))
        best = { id: x.id, cat: x.cat, pct, now: x.now, was: x.was, sameDay: running };
    }
    return best;
  }
  // The short summary shown for a week after the salary arrives. A salary on the 25th or later is for next month.
  function monthStart(state, today) {
    const all = state.txs.filter(t => t.type === 'income' && t.incomeKind === 'salary' && dayOf(t) <= today).sort((a, b) => a.date.localeCompare(b.date));
    // a salary on the 25th or later is next month's, unless it is much smaller than the salary before it (a bonus)
    const forMonth = t => {
      const d = dayOf(t);
      if (+d.slice(8, 10) < 25) return ymOf(d);
      const before = all.filter(x => x.date < t.date && x.amount > 0);
      const last = before.length ? before[before.length - 1].amount : 0;
      return !last || t.amount >= last * 0.5 ? addMonths(ymOf(d), 1) : ymOf(d);
    };
    const recent = all.filter(t => daysBetween(dayOf(t), today) <= 6).reverse();
    if (!recent.length) return null;
    const ym = forMonth(recent[0]);
    const sal = all.filter(t => forMonth(t) === ym);
    const salary = round2(sal.reduce((s, t) => s + t.amount, 0));
    const salaryDate = dayOf(sal[0]);
    const prevYm = addMonths(ym, -1);
    const prev = monthReport(state, prevYm, today);
    let up = null;
    if (fullMonth(state, prevYm) && fullMonth(state, addMonths(prevYm, -1))) {
      for (const x of catPairs(state, prevYm, addMonths(prevYm, -1), today, false)) {
        const diff = round2(x.now - x.was);
        if (diff >= 100 && (!up || diff > up.diff)) up = { id: x.id, cat: x.cat, diff, now: x.now, was: x.was };
      }
    }
    const st = statementDueIn(state, ym, today);
    const card = st && !st.needSetup ? st : null;
    const cardIds = state.accounts.filter(a => a.type === 'card').map(a => a.id);
    // fixed expenses paid from a bank or cash this month; the ones on the card come in next month's card
    const fixedAcc = f => {
      if (f.accountId) return f.accountId;
      const paid = state.txs.filter(t => t.fixedId === f.id && t.type === 'expense').sort((a, b) => b.date.localeCompare(a.date));
      return paid.length ? paid[0].accountId : null;
    };
    const fixed = round2((state.fixed || []).filter(f => !cardIds.includes(fixedAcc(f))).reduce((s, f) => s + (f.amount || 0) + (f.fee || 0), 0));
    return { ym, key: ym + ':' + sal[0].id, salary, salaryDate, spentLast: prev.total, prevYm, lastRunning: ymOf(today) === prevYm, partialLast: !fullMonth(state, prevYm), up,
      hasCard: cardIds.length > 0, card, cardUnknown: cardIds.length > 0 && !card, fixed, free: round2(salary - (card ? card.amount : 0) - fixed) };
  }
  // all the money: banks, cash, grand total, and what is left after the card debt
  function totalMoney(state, date) {
    const bal = balances(state, date);
    let banks = 0, cash = 0, debt = 0, spend = 0;
    const spendIds = [];
    for (const a of state.accounts) {
      const b = bal[a.id] || 0;
      if (isSpendAcc(a)) { spend += b; spendIds.push(a.id); }
      if (a.type === 'bank') banks += b;
      else if (a.type === 'cash') cash += b;
      else if (a.type === 'card') debt += Math.max(0, -b);
    }
    banks = round2(banks); cash = round2(cash); debt = round2(debt);
    const total = round2(banks + cash);
    return { banks, cash, total, debt, afterCard: round2(total - debt), spend: round2(spend), spendIds };
  }
  // money he spends from: cash always counts; a bank account counts when its "I spend from it" switch is on
  // (never set yet = only CIB, the salary and spending account). The credit card never counts.
  function isSpendAcc(a) {
    if (!a) return false;
    if (a.type === 'cash') return true;
    if (a.type !== 'bank') return false;
    return a.spend != null ? !!a.spend : a.bank === 'CIB';
  }

  // ---------- calendar ----------
  function calendarDays(state, ym, today) {
    const [y, m] = ym.split('-').map(Number);
    const n = daysInMonth(y, m);
    const entries = spendEntries(state, ym, today);
    const days = [];
    for (let d = 1; d <= n; d++) days.push({ date: ym + '-' + pad(d), day: d, spent: 0, marks: [] });
    for (const e of entries) { const i = +e.date.slice(8, 10) - 1; if (days[i]) days[i].spent = round2(days[i].spent + e.amount); }
    for (const s of fixedStatus(state, ym, today)) if (s.dueDate) {
      const i = +s.dueDate.slice(8, 10) - 1;
      days[i].marks.push({ kind: 'fixed', name: s.item.name, amount: round2(s.item.amount + (s.item.fee || 0)), done: s.done });
    }
    const instByDay = {};
    for (const p of state.instalments || []) for (const d of instalmentDates(p)) if (ymOf(d) === ym) {
      const k = +d.slice(8, 10);
      (instByDay[k] = instByDay[k] || { kind: 'inst', name: '', amount: 0, count: 0, done: d <= today });
      instByDay[k].amount = round2(instByDay[k].amount + p.monthly); instByDay[k].count++;
    }
    for (const k of Object.keys(instByDay)) days[+k - 1].marks.push(instByDay[k]);
    const card = state.accounts.find(a => a.type === 'card');
    if (card) {
      const cyc = cardCycle(state, today, card.id);
      const dd = parseInt(card.dueDay, 10), sd = parseInt(card.statementDay, 10);
      if (dd >= 1) {
        const dueD = dayIn(ym, dd);
        const amt = cyc && !cyc.needSetup && cyc.dueDate === dueD ? cyc.dueAmount : null;
        days[+dueD.slice(8, 10) - 1].marks.push({ kind: 'card', name: card.name, amount: amt, done: false });
      }
      if (sd >= 1) days[+dayIn(ym, sd).slice(8, 10) - 1].marks.push({ kind: 'stmt', name: card.name, amount: null, done: false });
    }
    return { ym, days, firstWeekday: new Date(y, m - 1, 1).getDay() }; // 0 = Sunday
  }

  // ---------- quick buttons (from the user's own history) ----------
  function quickButtons(state, today, max) {
    max = max || 6;
    const cutoff = dateKey(new Date(new Date(today + 'T00:00').getTime() - 180 * 86400000));
    const hidden = new Set((state.settings && state.settings.hiddenQuick) || []);
    const groups = {};
    for (const tx of state.txs) {
      if (tx.type !== 'expense' || !tx.cat || tx.source === 'system' || tx.source === 'fee' || tx.feeOf || tx.fee > 0) continue;
      if (dayOf(tx) < cutoff || dayOf(tx) > today) continue;
      if (!account(state, tx.accountId)) continue;
      const label = String(tx.merchant || tx.note || '').trim();
      if (label === 'باقي الكاش') continue;
      const lk = normArabic(normDigits(label)).replace(/[0-9]+/g, '').replace(/\s+/g, ' ').trim() || ('cat:' + tx.cat);
      const key = lk + '|' + tx.cat + '|' + tx.accountId;
      (groups[key] = groups[key] || []).push(tx);
    }
    const out = [];
    for (const key of Object.keys(groups)) {
      const txs = groups[key];
      if (txs.length < 2 || hidden.has(key)) continue;
      txs.sort((a, b) => b.date.localeCompare(a.date));
      const cnt = {}; for (const t of txs) cnt[round2(t.amount)] = (cnt[round2(t.amount)] || 0) + 1;
      let best = null, bestN = 1;
      for (const t of txs) { const c = cnt[round2(t.amount)]; if (c > bestN) { best = round2(t.amount); bestN = c; } }
      if (best == null) { const s = txs.map(t => round2(t.amount)).sort((a, b) => a - b); best = s[Math.floor(s.length / 2)]; }
      const last = txs[0];
      out.push({ key, label: String(last.merchant || last.note || '').trim(), cat: last.cat, sub: last.sub || null, accountId: last.accountId, amount: best,
        merchant: last.merchant || '', note: last.note || '', count: txs.length, last: last.date });
    }
    out.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
    return out.slice(0, max);
  }

  // ---------- search ----------
  function searchTxs(state, q, limit, extra) {
    const text = normArabic(normDigits(q || '')).replace(/\s+/g, ' ').trim();
    if (!text) return [];
    const tokens = text.split(' ');
    const out = [];
    for (const tx of state.txs) {
      const hay = normArabic(normDigits([tx.merchant, tx.note, tx.sub, tx.cat ? catById(state, tx.cat).name : '', (account(state, tx.accountId) || {}).name, typeName(tx), tx.type === 'repay' ? lendName(state, tx.ofId) : '', extra ? extra(tx) : ''].join(' ')));
      const amt = String(round2(Math.abs(tx.amount)));
      const ok = tokens.every(tk => hay.includes(tk) || (/^[0-9][0-9.]*$/.test(tk) && amt.startsWith(tk)));
      if (ok) out.push(tx);
    }
    out.sort((a, b) => b.date.localeCompare(a.date));
    return out.slice(0, limit || 200);
  }

  // ---------- trends, alerts, goal ----------
  function categoryTrend(state, endYm, n, today) {
    n = n || 6;
    const months = []; for (let i = n - 1; i >= 0; i--) months.push(addMonths(endYm, -i));
    const per = months.map(ym => groupSum(spendEntries(state, ym, today), e => e.cat));
    const ids = Array.from(new Set([].concat(...per.map(o => Object.keys(o)))));
    const cats = ids.map(id => { const values = per.map(o => o[id] || 0); return { id, cat: catById(state, id), values, total: round2(values.reduce((s, v) => s + v, 0)) }; })
      .sort((a, b) => b.total - a.total);
    const totals = months.map((_, i) => round2(per[i] ? Object.values(per[i]).reduce((s, v) => s + v, 0) : 0));
    return { months, cats, totals };
  }
  // a variable category far above its usual (average of up to 3 full months before this one, after tracking began)
  function categoryAlerts(state, ym, today) {
    const first = ymOf(state.trackingStart);
    const prev = [1, 2, 3].map(i => addMonths(ym, -i)).filter(m => m > first);
    if (prev.length < 2) return [];
    const cur = groupSum(spendEntries(state, ym, today), e => e.cat);
    const hist = prev.map(m => groupSum(spendEntries(state, m, today), e => e.cat));
    const out = [];
    for (const id of Object.keys(cur)) {
      const c = catById(state, id);
      if (c.type !== 'variable' || id === 'inst') continue;
      const usual = round2(hist.reduce((s, o) => s + (o[id] || 0), 0) / prev.length);
      if (usual >= 100 && cur[id] > usual * 1.5 && cur[id] - usual >= 200) out.push({ id, cat: c, current: cur[id], usual, ratio: Math.round(cur[id] / usual * 10) / 10 });
    }
    return out.sort((a, b) => (b.current - b.usual) - (a.current - a.usual));
  }
  // savings goal: progress from the chosen accounts' own balance only (the card is never counted)
  function goalProgress(state, today) {
    const g = state.settings && state.settings.goal;
    if (!g || !(g.amount > 0)) return null;
    const ids = (g.accounts || []).filter(id => { const a = account(state, id); return a && a.type !== 'card'; });
    const bal = balances(state);
    const saved = round2(ids.reduce((s, id) => s + (bal[id] || 0), 0));
    const remaining = Math.max(0, round2(g.amount - saved));
    const pct = Math.max(0, Math.min(100, Math.round(saved / g.amount * 100)));
    let monthsLeft = null, perMonth = null, daysLeft = null;
    if (g.date) {
      daysLeft = daysBetween(today, g.date);
      monthsLeft = daysLeft > 0 ? Math.max(1, Math.ceil(daysLeft / 30.4)) : 0;
      perMonth = monthsLeft > 0 ? round2(remaining / monthsLeft) : remaining;
    }
    return { goal: g, accounts: ids, saved, remaining, pct, reached: saved >= g.amount, daysLeft, monthsLeft, perMonth };
  }

  // ---------- CSV ----------
  function csvCell(v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  const TYPE_NAMES = { expense: 'مصروف', income: 'دخل', transfer: 'تحويل بين حساباتي', refund: 'مرتجع', adjust: 'تصحيح رصيد', lend: 'مصروف شغل أو سلفة', repay: 'فلوس رجعتلي' };
  function lendName(state, id) { const l = state.txs.find(t => t.id === id); return l ? (l.merchant || l.note || '') : ''; }
  function typeName(t) { return t.type === 'lend' ? (lendKindOf(t) === 'person' ? 'سلفة' : 'مصروف شغل هيرجع') : (TYPE_NAMES[t.type] || t.type); }
  function monthCSV(state, ym, today) {
    const rows = [['التاريخ', 'النوع', 'المبلغ', 'مصاريف تحويل عملة', 'الحساب', 'إلى حساب', 'البند', 'بند العربية', 'المتجر أو الشخص', 'ملاحظة', 'ثابت']];
    if (LANG === 'en') rows[0] = ['Date', 'Type', 'Amount', 'FX fee', 'Account', 'To account', 'Category', 'Car sub-category', 'Merchant or person', 'Note', 'Fixed'];
    const accName = id => (account(state, id) || {}).name || '';
    const txs = state.txs.filter(t => ymOf(t.date) === ym).sort((a, b) => a.date.localeCompare(b.date));
    for (const t of txs) rows.push([t.date.replace('T', ' '), typeName(t), t.amount, t.fee || '', accName(t.accountId), accName(t.toAccountId),
      t.cat ? catById(state, t.cat).name : (t.type === 'income' ? (t.incomeKind === 'salary' ? 'مرتب' : 'فلوس واصلة') : ''), t.sub || '', t.type === 'repay' ? lendName(state, t.ofId) : (t.merchant || ''), t.note || '', t.type === 'expense' && isFixedTx(state, t) ? 'نعم' : '']);
    for (const e of instalmentEntries(state, ym, today)) rows.push([e.date.slice(0, 10), 'قسط', e.amount, '', accName(e.accountId), '', catById(state, 'inst').name, '', e.merchant, 'قسط ' + e.n, 'نعم']);
    return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  }

  // ---------- import validation ----------
  function validateBackup(obj) {
    if (!obj || obj.app !== 'masarefy' || !Array.isArray(obj.accounts) || !Array.isArray(obj.txs)) return false;
    return true;
  }
  // ---------- personal setup file (kept out of the app code) ----------
  const BANKS = ['CIB', 'NBE', 'BM'];
  function validateSetup(obj) {
    return !!(obj && obj.app === 'masarefy-setup' && (Array.isArray(obj.accounts) || Array.isArray(obj.instalments) || Array.isArray(obj.fixed) || obj.merchants || obj.namePrefix));
  }
  // Merges the setup file into the state. Safe to run more than once: same file, same result.
  // Opening balance, card debt, limit and due date are only filled before the first setup is saved
  // (or when empty), so a later import never overwrites what the app already tracks.
  function applySetup(state, obj) {
    const out = { accounts: 0, instalments: 0, fixed: 0, merchants: 0, namePrefix: false };
    if (!validateSetup(obj)) return null;
    const early = !state.settings.setupDone;
    if (typeof obj.namePrefix === 'string' && obj.namePrefix.trim()) { state.settings.namePrefix = obj.namePrefix.trim(); out.namePrefix = true; }
    for (const x of obj.accounts || []) {
      if (!x || !x.id) continue;
      let a = account(state, x.id);
      if (!a) {
        const type = ['bank', 'card', 'cash'].includes(x.type) ? x.type : 'bank';
        a = { id: String(x.id), name: '', short: '', bank: null, type, digits: [], cardDigits: [], opening: 0 };
        if (type === 'card') Object.assign(a, { limit: null, dueDate: null, minDue: 0, statementTotal: null, statementDate: null, lastStatementNote: '', statementDay: null, dueDay: null });
        const cashAt = state.accounts.findIndex(y => y.type === 'cash');
        state.accounts.splice(cashAt < 0 ? state.accounts.length : cashAt, 0, a);
      }
      if (x.name) a.name = String(x.name);
      if (x.short) a.short = String(x.short);
      if (x.bank !== undefined) a.bank = BANKS.includes(x.bank) ? x.bank : null;
      const used = state.txs.some(t => t.accountId === a.id || t.toAccountId === a.id);
      if (x.opening != null && isFinite(+x.opening) && early && !used) a.opening = round2(+x.opening);
      if (a.type === 'card') {
        if (x.debt != null && isFinite(+x.debt) && early && !used) a.opening = -round2(Math.abs(+x.debt));
        if (x.limit != null && isFinite(+x.limit) && (early || a.limit == null)) a.limit = round2(+x.limit);
        if (x.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(x.dueDate) && (early || !a.dueDate)) a.dueDate = x.dueDate;
        const sdN = parseInt(x.statementDay, 10), ddN = parseInt(x.dueDay, 10);
        if (sdN >= 1 && sdN <= 31 && (early || a.statementDay == null)) a.statementDay = sdN;
        if (ddN >= 1 && ddN <= 31 && (early || a.dueDay == null)) a.dueDay = ddN;
        else if (a.dueDay == null && a.dueDate) a.dueDay = +a.dueDate.slice(8, 10);
        if (x.statementNote && (early || !a.lastStatementNote)) a.lastStatementNote = String(x.statementNote);
      }
      out.accounts++;
    }
    const cardId = (state.accounts.find(a => a.type === 'card') || {}).id || null;
    state.instalments = state.instalments || [];
    for (const x of obj.instalments || []) {
      if (!x || !x.merchant || !(+x.monthly > 0) || !/^\d{4}-\d{2}$/.test(x.firstMonth || '')) continue;
      const p = { id: x.id ? String(x.id) : 'setup_' + hashText(x.merchant + '|' + x.monthly + '|' + x.firstMonth), merchant: String(x.merchant), monthly: round2(+x.monthly),
        count: Math.max(1, parseInt(x.count, 10) || 6), firstMonth: x.firstMonth, day: Math.min(31, Math.max(1, parseInt(x.day, 10) || 31)),
        accountId: x.accountId && account(state, x.accountId) ? x.accountId : cardId, addsDebt: !!x.addsDebt, purchaseDate: x.purchaseDate || null };
      const same = state.instalments.findIndex(q => q.id === p.id || (q.merchant === p.merchant && q.monthly === p.monthly && q.firstMonth === p.firstMonth && q.count === p.count));
      if (same >= 0) state.instalments[same] = Object.assign({}, state.instalments[same], p, { id: state.instalments[same].id }); else state.instalments.push(p);
      out.instalments++;
    }
    state.fixed = state.fixed || [];
    for (const x of obj.fixed || []) {
      if (!x || !x.name) continue;
      const f = { id: x.id ? String(x.id) : 'fx_' + hashText(x.name), name: String(x.name), amount: round2(+x.amount || 0), cat: catById(state, x.cat).id || 'misc',
        accountId: x.accountId && account(state, x.accountId) ? x.accountId : null, keywords: Array.isArray(x.keywords) ? x.keywords.map(String) : [] };
      if (+x.fee > 0) f.fee = round2(+x.fee);
      const i = state.fixed.findIndex(q => q.id === f.id || q.name === f.name);
      if (i >= 0) { const old = state.fixed[i]; state.fixed[i] = Object.assign({}, old, f, { id: old.id, day: old.day != null ? old.day : (x.day != null ? x.day : null) }); }
      else state.fixed.push(Object.assign(f, { day: x.day != null ? x.day : null }));
      out.fixed++;
    }
    state.merchants = state.merchants || {};
    for (const k of Object.keys(obj.merchants || {})) {
      const v = obj.merchants[k]; const key = normMerchant(k);
      if (!key || !v || !v.cat) continue;
      state.merchants[key] = { cat: v.cat, sub: v.sub || null }; out.merchants++;
    }
    return out;
  }
  function migrate(s) {
    const d = defaultState();
    for (const k of Object.keys(d)) if (s[k] == null) s[k] = d[k];
    s.settings = Object.assign({}, d.settings, s.settings);
    for (const a of s.accounts) {
      a.digits = a.digits || []; a.cardDigits = a.cardDigits || [];
      if (a.type === 'card') {
        if (a.statementDay === undefined) a.statementDay = null;
        // the due day comes from the saved due date the first time
        if (a.dueDay === undefined) a.dueDay = a.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? +a.dueDate.slice(8, 10) : null;
        if (a.lastStatementNote === 'لما توصلك رسالة الكشف الجديد الصقها') a.lastStatementNote = '__paste__';
      }
    }
    if (!Array.isArray(s.settings.hiddenQuick)) s.settings.hiddenQuick = [];
    if (!['ar', 'en'].includes(s.settings.lang)) s.settings.lang = 'ar';
    if (!['auto', 'light', 'dark'].includes(s.settings.theme)) s.settings.theme = 'auto';
    return s;
  }

  // ----- notifications -----
  // what the notification server may know. Only dates and counts: no amounts, names, merchants or account digits.
  const NOTIFY_DEFAULTS = { server: '', token: null, on: false, logged: null,
    card: { on: true, time: '10:00' }, fixed: { on: true, time: '10:00' }, eod: { on: true, time: '21:30' }, week: { on: true, day: 5, time: '11:00' } };
  function notifySettings(st) {
    const n = (st && st.notify) || {}, out = Object.assign({}, NOTIFY_DEFAULTS, n);
    for (const k of ['card', 'fixed', 'eod', 'week']) out[k] = Object.assign({}, NOTIFY_DEFAULTS[k], n[k] || {});
    return out;
  }
  function notifyPayload(state, today, lang) {
    const n = notifySettings(state.settings), prefs = {};
    for (const k of ['card', 'fixed', 'eod', 'week']) prefs[k] = k === 'week' ? { on: !!n[k].on, day: Number(n[k].day), time: n[k].time } : { on: !!n[k].on, time: n[k].time };
    let cardDue = null, cardDueDay = null;
    const cyc = cardCycle(state, today);
    if (cyc && !cyc.needSetup) {
      cardDueDay = parseInt(cyc.account.dueDay, 10);
      // a statement already paid: remind for the one after it
      cardDue = cyc.closed && cyc.paid ? dayIn(addMonths(ymOf(cyc.dueDate), 1), cardDueDay) : cyc.dueDate;
    }
    const fixedDates = {}, ym = ymOf(today);
    for (const m of [ym, addMonths(ym, 1)]) for (const f of fixedStatus(state, m, today)) {
      if (!f.done && f.dueDate && f.dueDate >= today) fixedDates[f.dueDate] = (fixedDates[f.dueDate] || 0) + 1;
    }
    return { prefs, lang: lang === 'ar' ? 'ar' : 'en', cardDue, cardDueDay, fixedDates, loggedDate: n.logged || null };
  }
  // the last 7 days (today included) against the 7 before; instalments left out, they all post on one day
  function weekSummary(state, today) {
    const from = addDays(today, -6), prevFrom = addDays(today, -13);
    let total = 0, prev = 0, count = 0; const byCat = {};
    for (const tx of state.txs) {
      if (tx.type !== 'expense' && tx.type !== 'refund') continue;
      const d = tx.date.slice(0, 10), amt = tx.type === 'expense' ? round2(tx.amount + (tx.fee || 0)) : -round2(tx.amount);
      if (d >= from && d <= today) { total += amt; if (tx.type === 'expense') count++; const c = tx.cat || 'misc'; byCat[c] = (byCat[c] || 0) + amt; }
      else if (d >= prevFrom && d < from) prev += amt;
    }
    const top = Object.keys(byCat).map(id => ({ id, cat: catById(state, id), amount: round2(byCat[id]) })).filter(x => x.amount > 0.005).sort((a, b) => b.amount - a.amount).slice(0, 3);
    return { from, to: today, total: round2(total), prev: round2(prev), diff: round2(total - prev), count, top };
  }

  const APP_VERSION = '2026-12-19g';

  return { APP_VERSION, NOTIFY_DEFAULTS, notifySettings, notifyPayload, weekSummary, CATEGORIES, CAR_SUBS, KEYWORDS, MONTHS, MONTHS_EN, setLang, getLang, monthName, dayIn, daysBetween,
    cardCycle, cardCycleParts, lockDue, statementDueIn, biggestChange, monthStart, totalMoney, isSpendAcc, instSummary, stillToPay, calendarDays, quickButtons, searchTxs, categoryTrend, categoryAlerts, goalProgress, spendEntries, normDigits, toNum, round2, pad, dateKey, dateTimeKey, ymOf, addMonths, monthLabel, daysInMonth,
    uid, hashText, normArabic, normMerchant, parseNumberWords, parseSMS, parseDateFrom, startsWithName, parseQuick, learnWords, defaultState,
    catById, account, matchAccount, payCardFromSMS, feeCfg, instapayFee, fxFee, isFxMerchant, detectFeeGap, makeFeeTx, draftFee, editFeeMode, removeTxAndFees, repaidOf, lendLeft, lendKindOf, openLends, lendTotals, repayCheck, typeName, findMerchant, txEffects, balances, instalmentDates, instalmentStatus, instalmentEntries, instalmentsDueInMonth,
    monthReport, fixedStatus, suggestFixed, paidFixed, findDuplicate, findInternalPair, findIncomeForInternal, findRepayFor, cardInfo, rollDueDate, monthCSV, validateBackup, migrate, validateSetup, applySetup, TYPE_NAMES };
});
