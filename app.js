/* مصاريفي - UI */
(function () {
  'use strict';
  const C = window.Core;
  const ICONS = window.ICONS || {};
  const KEY = 'masarefy_v1';
  let S;
  let view = 'home';
  let month = C.ymOf(today());
  let txAccountFilter = 'all';
  let txCatFilter = null;  // category id when opened from a report row or an alert
  let txQuery = '';
  let txMode = 'list';     // list | cal
  let calSel = null;       // selected calendar day
  let trendCat = 'all';
  let pendingQuick = null; // quick entry waiting for a category or account
  let draft = null;        // entry sheet state
  let toastTimer = null;
  let lastView = null, lastMonth = null, yearSel = null, lastYear = null;
  // pages one step in from a tab, and where Back (or a swipe from the edge) takes you
  const BACK = { card: 'home', pay: 'home', owed: 'home', year: 'report' };
  let navKind = null;
  // amounts hidden (eye on Home): kept on this phone only, outside the app data
  const HIDE_KEY = 'masarefy_hide';
  try { if (localStorage.getItem(HIDE_KEY) === '1') document.documentElement.classList.add('hide-n'); } catch (e) { /* private mode */ }
  const openSecs = new Set(); // collapsible sections the user opened (kept across re-renders)

  // ---------- language ----------
  let LANG = 'ar';
  function LANG_EN_SEARCH(tx) { if (L('a','b') !== 'b') return ''; const TN = { expense: 'expense', income: 'income', transfer: 'transfer', refund: 'refund', adjust: 'adjustment', lend: tx.lendKind === 'person' ? 'loan' : 'work expense reimbursed', repay: 'paid back reimbursed' }; return (tx.cat ? catName(cat(tx.cat)) : '') + ' ' + (TN[tx.type] || '') + ' ' + accName(tx.accountId); }
function SEP() { return L('، ', ', '); }
function L(ar, en) { return LANG === 'en' ? en : ar; }
  function cu() { return L('ج', 'EGP'); }
  function applyLang() {
    LANG = S && S.settings && S.settings.lang === 'en' ? 'en' : 'ar';
    C.setLang(LANG);
    const h = document.documentElement;
    h.lang = LANG; h.dir = LANG === 'en' ? 'ltr' : 'rtl';
    document.title = L('مصاريفي', 'Masarefy');
  }
  const CAT_EN = { food: 'Food & delivery', cafe: 'Cafes & coffee', grocery: 'Groceries & home', car: 'Car', transport: 'Transport', bills: 'Bills & utilities', housing: 'Housing',
    subs: 'Subscriptions', inst: 'Instalments', health: 'Health', personal: 'Clothing & personal care', edu: 'Education', fun: 'Outings & fun', gifts: 'Gifts & help',
    fees: 'Bank fees', charity: 'Charity', misc: 'Miscellaneous' };
  const SUB_EN = { 'بنزين': 'Fuel', 'صيانة وغيار': 'Maintenance & parts', 'ترخيص وتأمين': 'Licence & insurance', 'كارتة وركنة': 'Tolls & parking', 'غسيل ومخالفات': 'Washing & fines', 'أخرى': 'Other' };
  const ACC_EN = { 'الحساب البنكي الأول': 'Bank account 1', 'الحساب البنكي التاني': 'Bank account 2', 'الحساب البنكي التالت': 'Bank account 3', 'الحساب البنكي الرابع': 'Bank account 4',
    'الكارت الائتماني': 'Credit card', 'محفظة الكاش': 'Cash wallet' };
  // default names are translated; names the user typed stay as they are
  function catName(c) {
    if (LANG === 'en') { const d = C.CATEGORIES.find(x => x.id === c.id); if (d && d.name === c.name && CAT_EN[c.id]) return CAT_EN[c.id]; }
    return c.name;
  }
  function subName(s) { return LANG === 'en' && SUB_EN[s] ? SUB_EN[s] : s; }
  // In English, an account of a known bank shows the bank's short name (NBE 1 and NBE 2 when there are two), unless the user typed an English name
  const BANK_EN = { CIB: 'CIB', NBE: 'NBE', BM: 'Banque Misr' };
  function bankEn(a) {
    const base = BANK_EN[a.bank];
    if (a.type === 'card') return base + ' credit card';
    const same = S.accounts.filter(x => x.bank === a.bank && x.type === a.type);
    return same.length > 1 ? base + ' ' + (same.indexOf(a) + 1) : base;
  }
  function accLabel(a) {
    if (LANG !== 'en') return a.name;
    if (a.bank && BANK_EN[a.bank] && (ACC_EN[a.name] || /[\u0600-\u06FF]/.test(a.name || ''))) return bankEn(a);
    return ACC_EN[a.name] || a.name;
  }

  // ---------- basics ----------
  function today() { return C.dateKey(new Date()); }
  function nowKey() { return C.dateTimeKey(new Date()); }
  function load() {
    try { const raw = localStorage.getItem(KEY); S = raw ? C.migrate(JSON.parse(raw)) : C.defaultState(); }
    catch (e) { S = C.defaultState(); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast(L('مقدرتش أحفظ البيانات. اعمل نسخة احتياطية حالًا.', 'Could not save the data. Make a backup now.')); }
    notifySync();
  }
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function fmt(n) {
    n = Number(n) || 0;
    const whole = Math.abs(n % 1) < 0.005;
    return n.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  }
  function money(n, cls, sign) { return '<bdi dir="ltr" class="n' + (cls ? ' ' + cls : '') + '">' + (sign || '') + fmt(n) + '</bdi>'; }
  function cur(n, cls) { return money(n, cls) + ' <span class="small muted">' + cu() + '</span>'; }
  function acc(id) { return C.account(S, id); }
  function accName(id) { const a = acc(id); return a ? accLabel(a) : ''; }
  function cat(id) { return C.catById(S, id); }
  function dayLabel(d) {
    const [y, m, dd] = d.slice(0, 10).split('-').map(Number);
    const t = today();
    if (d.slice(0, 10) === t) return L('النهارده', 'Today');
    const yest = C.dateKey(new Date(Date.now() - 86400000));
    if (d.slice(0, 10) === yest) return L('امبارح', 'Yesterday');
    return dd + ' ' + C.monthName(m) + (y !== new Date().getFullYear() ? ' ' + y : '');
  }
  function dateLabel(d) { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-').map(Number); return dd + ' ' + C.monthName(m) + ' ' + y; }
  function catUsage() {
    const n = {};
    for (const t of S.txs) if (t.cat) n[t.cat] = (n[t.cat] || 0) + 1;
    return S.categories.slice().sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0));
  }
  function bankAccounts() { return S.accounts.filter(a => a.type === 'bank'); }
  function cardAcc() { return S.accounts.find(a => a.type === 'card'); }

  // ---------- icons, colours, theme ----------
  function ic(name, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>'; }
  function tint(hex, a) { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  const CAT_COL = { food: '#f97316', cafe: '#b45309', grocery: '#16a34a', car: '#2563eb', transport: '#0891b2', bills: '#ca8a04', housing: '#7c3aed', subs: '#db2777', inst: '#475569',
    health: '#dc2626', personal: '#c026d3', edu: '#0d9488', fun: '#9333ea', gifts: '#e11d48', fees: '#64748b', charity: '#059669', misc: '#78716c' };
  const CAT_EXTRA = ['#0ea5e9', '#84cc16', '#f43f5e', '#14b8a6', '#a855f7', '#f59e0b'];
  function catColor(id) {
    if (CAT_COL[id]) return CAT_COL[id];
    let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return CAT_EXTRA[h % CAT_EXTRA.length];
  }
  function isDark() {
    const t = S.settings.theme;
    return t === 'dark' || (t !== 'light' && !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
  }
  // category icon in a soft coloured circle; custom categories keep their emoji
  function catIc(c, cls) {
    const col = catColor(c.id);
    return '<div class="' + (cls || 'ic') + '" style="--c:' + col + ';--tint:' + tint(col, isDark() ? 0.22 : 0.14) + '">' + (ICONS[c.id] ? ic(c.id) : esc(c.icon || '•')) + '</div>';
  }
  // bank colours: CIB light teal, NBE dark green with gold, Banque Misr dark grey with gold
  const BANK_STYLE = { CIB: { bg: '#8fd8cd', fg: '#073f39', mk: '#073f39' }, NBE: { bg: '#0d4f2e', fg: '#ffffff', mk: '#e3b950' }, BM: { bg: '#3b3e44', fg: '#ffffff', mk: '#e3b950' } };
  const BANK_MARK = { CIB: 'CIB', NBE: 'NBE', BM: 'BM' };
  // the bank's logo on a small white chip; the name in the bank's colour shows if the picture can't load
  const BANK_LOGO = { CIB: 'icons/logos/cib.png', NBE: 'icons/logos/nbe.png', BM: 'icons/logos/bm.png' };
  function logoImg(bank) { return '<img class="blogo" src="' + BANK_LOGO[bank] + '" alt="' + BANK_MARK[bank] + '" data-fallback="1">'; }
  function acctBadge(a) {
    const bs = a.bank && Object.prototype.hasOwnProperty.call(BANK_STYLE, a.bank) && BANK_STYLE[a.bank];
    if (bs) return '<div class="bank has-logo" style="--bc:' + bs.bg + ';color:' + bs.mk + '">' + logoImg(a.bank) + '</div>';
    return '<div class="bank" style="--bc:#64748b">' + ic(a.type === 'cash' ? 'cash' : a.type === 'card' ? 'card' : 'bank') + '</div>';
  }  // an account as a small bank card: bank mark, balance, name and the last 4 digits saved on the phone
  function acctCard(a, amountHTML, action) {
    const bs = a.bank && Object.prototype.hasOwnProperty.call(BANK_STYLE, a.bank) && BANK_STYLE[a.bank];
    const cls = bs ? 'acard' : a.type === 'cash' ? 'acard ac-cash' : 'acard ac-plain';
    const style = bs ? ' style="--abg:' + bs.bg + ';--afg:' + bs.fg + ';--amk:' + bs.mk + '"' : '';
    const d = (a.type === 'card' ? (a.cardDigits[0] || a.digits[0]) : a.digits[0]) || ''; // a debit card can be shared by two accounts, so a bank tile shows only its own account digits
    const mark = bs ? '<span class="ac-logo">' + logoImg(a.bank) + '</span>' : ic(a.type === 'cash' ? 'cash' : a.type === 'card' ? 'card' : 'bank', 'sm');
    return '<div class="' + cls + '"' + style + ' data-action="' + action + '" data-id="' + a.id + '"><div class="ac-top"><span class="ac-mark">' + mark + '</span>' +
      (a.type === 'cash' ? '' : '<span class="ac-chip"></span>') + '</div><div class="ac-bal">' + amountHTML + '</div>' +
      '<div class="ac-bottom"><span class="ac-name">' + esc(accLabel(a)) + '</span>' + (d ? '<span class="ac-num">•••• ' + esc(String(d).slice(-4)) + '</span>' : '') + '</div></div>';
  }

  // palette per main colour: [bg, card, text, muted, line, accent, accent2, gradient, hero text, shadow colour, text on the accent]
  // The first one is the navy and gold look. Its key stays 'violet' (the old default) so saved settings and backups do not change.
  const ACCENTS = {
    violet: { name: ['كحلي ودهبي', 'Navy & gold'], sw: '#1e2246', heroDark: true,
      l: ['#f6f6fa', '#ffffff', '#141626', '#63677e', '#e8e9f1', '#1e2246', '#e9ecfb', 'linear-gradient(150deg,#434aa0 0%,#1e2246 55%,#121430 100%)', '#ffffff', '30,34,70', '#ffffff'],
      d: ['#0f1126', '#1a1d3d', '#f1f0fa', '#9a9ec2', '#2a2e58', '#e3b950', '#3a3640', 'linear-gradient(150deg,#3a3390 0%,#22265c 55%,#161936 100%)', '#ffffff', '0,0,0', '#1a1406'] },
    teal: { name: ['تركوازي', 'Teal'], sw: '#0f8a7e',
      l: ['#f1f6f6', '#ffffff', '#12262b', '#6a7d83', '#e4ecec', '#0f8a7e', '#dff3f0', 'linear-gradient(135deg,#d5f5ee 0%,#b6e8e0 55%,#c9f0e6 100%)', '#0b4a44', '15,100,92'],
      d: ['#0b1415', '#142226', '#e6f1f1', '#8fa6aa', '#223437', '#1fa79a', '#17403d', 'linear-gradient(135deg,#124a47 0%,#0f3a45 100%)', '#d8fbf5', '0,0,0', '#04201c'] },
    orange: { name: ['برتقالي', 'Orange'], sw: '#e8590c',
      l: ['#fbf5f0', '#ffffff', '#2a1a12', '#8a7366', '#f1e5db', '#e8590c', '#ffe7d6', 'linear-gradient(135deg,#ffe3cc 0%,#ffd0b8 55%,#ffe9c9 100%)', '#7a2f06', '200,90,20', '#ffffff'],
      d: ['#17100c', '#241a14', '#f6ebe3', '#b09a8c', '#38291f', '#e8722a', '#4a2a16', 'linear-gradient(135deg,#7a3412 0%,#5c2412 100%)', '#ffe9db', '0,0,0', '#1a0d05'] },
    rose: { name: ['وردي', 'Rose'], sw: '#db2777',
      l: ['#fbf2f6', '#ffffff', '#2a1420', '#84687a', '#f3e1ea', '#d6246f', '#fde4ef', 'linear-gradient(135deg,#ffe0ec 0%,#ffd1e3 55%,#ffe4d6 100%)', '#7a1445', '200,40,110'],
      d: ['#170c11', '#25141d', '#f8eaf1', '#b895a8', '#3a2230', '#e0558a', '#4a1d36', 'linear-gradient(135deg,#7a1f4b 0%,#5a1a3e 100%)', '#ffe6f0', '0,0,0', '#22060f'] },
    blue: { name: ['أزرق', 'Blue'], sw: '#2563eb',
      l: ['#f1f5fb', '#ffffff', '#0f1d33', '#64748b', '#e1e9f5', '#2563eb', '#dde9ff', 'linear-gradient(135deg,#d6e6ff 0%,#c3dcff 55%,#d9efff 100%)', '#0e2f6e', '37,99,235'],
      d: ['#0a1019', '#121b2a', '#e8eefa', '#8fa2bd', '#1f2d44', '#3b82f6', '#1b3159', 'linear-gradient(135deg,#1d4ab0 0%,#183a7a 100%)', '#e6f0ff', '0,0,0', '#04122b'] }
  };
  function applyTheme() {
    const dark = isDark();
    const ac = ACCENTS[S.settings.accent] || ACCENTS.violet;
    const p = dark ? ac.d : ac.l;
    const r = document.documentElement;
    r.dataset.theme = dark ? 'dark' : 'light';
    r.dataset.accent = ACCENTS[S.settings.accent] ? S.settings.accent : 'violet';
    const vars = ['--bg', '--card', '--text', '--muted', '--line', '--accent', '--accent2', '--grad', '--hero-text'];
    vars.forEach((v, i) => r.style.setProperty(v, p[i]));
    r.style.setProperty('--on-accent', p[10] || '#ffffff');
    // the hero card is dark (navy, or any colour in dark mode) or light (the pastel colours in light mode)
    const heroDark = dark || !!ac.heroDark;
    r.style.setProperty('--hero-chip', heroDark ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.55)');
    r.style.setProperty('--hero-line', heroDark ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.1)');
    r.style.setProperty('--shadow-hero', dark ? '0 16px 40px rgba(0,0,0,.5)' : '0 14px 32px rgba(' + p[9] + ',' + (heroDark ? '.28' : '.14') + ')');
    r.style.setProperty('--acc-shadow', tint(p[5], 0.35));
    // in dark mode the other colours get their own surfaces instead of the navy ones
    const own = dark && !ac.heroDark;
    [['--surface-2', p[4]], ['--glass', tint(p[1], 0.82)], ['--toast-bg', p[4]]].forEach(([k, v]) => own ? r.style.setProperty(k, v) : r.style.removeProperty(k));
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', p[0]);
  }
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (S && S.settings.theme === 'auto') { applyTheme(); render(); } };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }
  function renderTabs() {
    const tabs = { home: ['home', L('الرئيسية', 'Home')], txs: ['list', L('الحركات', 'Activity')], report: ['chart', L('التقرير', 'Report')], settings: ['sliders', L('الإعدادات', 'Settings')] };
    $$('#tabs button[data-tab]').forEach(b => { const t = tabs[b.dataset.tab]; if (t) b.innerHTML = ic(t[0]) + '<span>' + esc(t[1]) + '</span>' + HAP; });
    const fab = $('#fab'); if (fab) { fab.innerHTML = ic('plus') + HAP; fab.setAttribute('aria-label', L('سجّل مصروف', 'Add expense')); }
  }

  // ---------- toast ----------
  // extra = { label, fn }: a second button next to the first one
  function toast(msg, actionLabel, onAction, ms, ok, extra) {
    const el = $('#toast');
    el.innerHTML = (ok ? '<span class="tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>' : '') + '<span' + (/\d/.test(msg) ? ' class="has-num"' : '') + '>' + esc(msg) + '</span>' + (extra ? '<button type="button" id="toastBtn2">' + esc(extra.label) + '</button>' : '') + (actionLabel ? '<button type="button" id="toastBtn">' + esc(actionLabel) + '</button>' : '');
    el.classList.toggle('ok', !!ok);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    el.hidden = false;
    if (actionLabel) $('#toastBtn').onclick = () => { el.hidden = true; onAction && onAction(); };
    if (extra) $('#toastBtn2').onclick = () => { el.hidden = true; clearTimeout(toastTimer); extra.fn(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms || (extra ? 8000 : actionLabel ? 6000 : 3000));
  }
  function done(msg, actionLabel, onAction, extra) { toast(msg, actionLabel, onAction, null, true, extra); }
  // a money entry was saved: a big green check pops in the middle for a moment, then the toast stays with Undo
  let burstTimer = null;
  function savedBurst() {
    if (reduceMotion()) return;
    let b = $('#burst');
    if (!b) { b = document.createElement('div'); b.id = 'burst'; b.className = 'burst'; b.setAttribute('aria-hidden', 'true'); document.body.appendChild(b); }
    b.innerHTML = '<span><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>';
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(burstTimer); burstTimer = setTimeout(() => { b.classList.remove('show'); b.innerHTML = ''; }, 900);
  }
  function saved(msg, actionLabel, onAction, extra) { haptic(); savedBurst(); done(msg, actionLabel, onAction, extra); }

  // ---------- haptic tick ----------
  // iPhone Safari gives its system tick when a switch is toggled. A tap that lands on this hidden switch's label
  // (laid over Save, the tabs and the confirm button) toggles it, so the tick comes from the user's own tap.
  // haptic() is the fallback for gestures (swipe, long press): older iOS ticks on it, newer iOS ignores it. Nothing else happens either way.
  const HAP = '<label class="hap" aria-hidden="true"><input type="checkbox" switch class="hsw" tabindex="-1"></label>';
  let hapEl = null, lastSwitchTap = 0;
  function haptic() {
    if (Date.now() - lastSwitchTap < 300) return; // the switch under the finger already ticked
    try {
      if (!hapEl) { hapEl = document.createElement('label'); hapEl.className = 'hap-p'; hapEl.setAttribute('aria-hidden', 'true'); hapEl.innerHTML = '<input type="checkbox" switch class="hsw" tabindex="-1">'; document.body.appendChild(hapEl); }
      hapEl.click();
    } catch (e) { /* no tick on this phone */ }
  }
  // the switch's own click must not reach the button a second time
  document.addEventListener('click', e => {
    const t = e.target;
    if (t && t.closest && t.closest('.hap')) lastSwitchTap = Date.now();
    if (t && t.classList && t.classList.contains('hsw')) e.stopPropagation();
  }, true);

  // ---------- confirm dialog ----------
  function ask(msg, okLabel, cancelLabel) {
    return new Promise(resolve => {
      const wrap = $('#askWrap');
      $('#askBox').innerHTML = '<p>' + esc(msg) + '</p><div class="btns"><button class="btn-main" id="askOk">' + esc(okLabel || L('تمام', 'OK')) + HAP +
        '</button><button id="askNo">' + esc(cancelLabel || L('لا', 'No')) + '</button></div>';
      wrap.hidden = false;
      const done = v => { wrap.hidden = true; setTimeout(() => { if (wrap.hidden) $('#askBox').innerHTML = ''; }, 0); resolve(v); };
      $('#askOk').onclick = () => done(true);
      $('#askNo').onclick = () => done(false);
    });
  }
  // three answers: resolves 0, 1 or 2 (the third button)
  function ask3(msg, a, b, c) {
    return new Promise(resolve => {
      const wrap = $('#askWrap');
      $('#askBox').innerHTML = '<p>' + esc(msg) + '</p><div class="btns"><button class="btn-main" id="askA">' + esc(a) + '</button><button id="askB">' + esc(b) + '</button><button id="askC">' + esc(c) + '</button></div>';
      wrap.hidden = false;
      const done = v => { wrap.hidden = true; $('#askBox').innerHTML = ''; resolve(v); };
      $('#askA').onclick = () => done(0);
      $('#askB').onclick = () => done(1);
      $('#askC').onclick = () => done(2);
    });
  }
  function inDays(n) {
    if (LANG === 'en') return n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';
    if (n === 0) return 'النهارده';
    if (n === 1) return 'بكرة';
    if (n === 2) return 'بعد يومين';
    return 'بعد ' + n + (n <= 10 ? ' أيام' : ' يوم');
  }
  function daysAgo(n) {
    if (LANG === 'en') return n + (n === 1 ? ' day ago' : ' days ago');
    return n === 1 ? 'من يوم' : n === 2 ? 'من يومين' : 'من ' + n + (n <= 10 ? ' أيام' : ' يوم');
  }
  function isStandalone() { return window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); }

  // ---------- sheet ----------
  // the sheet slides up on open and down on close; it stays in the DOM until the close animation ends
  let sheetTimer = null;
  function reduceMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function sheetOpen() { return $('#sheetWrap').classList.contains('open'); }
  function openSheet(html) {
    const w = $('#sheetWrap'), sh = $('#sheet');
    clearTimeout(sheetTimer);
    sh.innerHTML = '<div class="grab" aria-hidden="true"></div>' + html; sh.scrollTop = 0;
    if (!w.classList.contains('open')) { sh.style.transform = ''; sh.style.transition = ''; w.hidden = false; void w.offsetHeight; w.classList.add('open'); }
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    const w = $('#sheetWrap');
    draft = null; pendingQuick = null; document.body.style.overflow = '';
    w.classList.remove('open');
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(() => { if (!w.classList.contains('open')) { w.hidden = true; $('#sheet').innerHTML = ''; $('#sheet').style.transform = ''; } }, reduceMotion() ? 0 : 320);
  }
  // swipe the sheet down to close it (only when it is scrolled to the top, or from the grab bar)
  (function swipeToClose() {
    const sh = $('#sheet');
    let y0 = null, dy = 0, t0 = 0, dragging = false;
    sh.addEventListener('touchstart', e => {
      y0 = null;
      if (!sheetOpen() || e.touches.length !== 1) return;
      const onGrab = !!e.target.closest('.grab');
      if (!onGrab && (sh.scrollTop > 0 || e.target.closest('textarea, select'))) return;
      y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); dragging = false;
    }, { passive: true });
    sh.addEventListener('touchmove', e => {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (!dragging) {
        if (dy < -4) { y0 = null; return; }
        if (dy <= 0) return;
        if (e.cancelable) e.preventDefault(); // at the top, a pull down has nothing to scroll: keep iOS from rubber-banding
        if (dy < 10) return;
        dragging = true; sh.style.transition = 'none';
      }
      e.preventDefault();
      sh.style.transform = 'translateY(' + Math.max(0, dy) + 'px)';
    }, { passive: false });
    const end = () => {
      if (y0 == null) return;
      y0 = null;
      if (!dragging) return;
      dragging = false;
      sh.style.transition = '';
      const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.6;
      sh.style.transform = '';
      if (dy > 110 || fast) closeSheet();
    };
    sh.addEventListener('touchend', end);
    sh.addEventListener('touchcancel', end);
  })();

  // ---------- reminders ----------
  function reminders() {
    const out = [];
    const t = today();
    if (!S.settings.setupDone) out.push({ cls: 'info', text: L('كمّل الإعداد: الأرصدة الافتتاحية وآخر أرقام الحسابات.', 'Finish setup: opening balances and the last digits of your accounts.'), btn: L('الإعداد', 'Setup'), action: 'openSetup' });
    const cyc = C.cardCycle(S, t);
    if (cyc && cyc.needSetup) {
      if (S.settings.setupDone && !S.settings.cardDaysLater) out.push({ cls: 'info', text: L('حدّد يوم قفل كشف الكارت ويوم السداد علشان التطبيق يحسب المستحق.', 'Set the card statement day and due day so the app can work out the amount due.'), btn: L('حدّد', 'Set'), action: 'editAccount', id: cyc.account.id, btn2: L('لسه معرفش', 'Don\'t know yet'), action2: 'cardDaysLater' });
      const card = C.cardInfo(S, 'card', t);
      if (card && card.dueDate && card.daysToDue != null && !card.statementPaid && card.daysToDue >= 0 && card.daysToDue <= 5)
        out.push({ cls: card.daysToDue <= 1 ? 'red' : '', text: (card.daysToDue === 0 ? L('النهارده آخر يوم لسداد الكارت.', 'Today is the last day to pay the card.') : L('سداد الكارت ', 'Card payment due ') + inDays(card.daysToDue) + L('، يوم ', ', on ') + dateLabel(card.dueDate) + '.'), btn: L('دفعت', 'I paid'), action: 'payCard' });
    } else if (cyc) {
      if (cyc.closed && cyc.dueAmount > 0.005) {
        const amt = L(' المبلغ ', ' Amount ') + fmt(cyc.dueAmount) + ' ' + cu() + '.';
        if (cyc.overdue) out.push({ cls: 'red', text: L('ميعاد سداد الكارت كان يوم ', 'The card payment was due on ') + dateLabel(cyc.dueDate) + '.' + amt + L(' لو دفعت سجّل السداد.', ' If you paid, record it.'), btn: L('دفعت', 'I paid'), action: 'payCard' });
        else if (cyc.daysToDue >= 0 && cyc.daysToDue <= 5)
          out.push({ cls: cyc.daysToDue <= 1 ? 'red' : '', text: (cyc.daysToDue === 0 ? L('النهارده ميعاد سداد الكارت.', 'The card payment is due today.') : L('سداد الكارت ', 'Card payment due ') + inDays(cyc.daysToDue) + L('، يوم ', ', on ') + dateLabel(cyc.dueDate) + '.') + amt, btn: L('دفعت', 'I paid'), action: 'payCard' });
      }
    }
    for (const f of C.fixedStatus(S, C.ymOf(t), t)) {
      if (f.dueSoon) out.push({ cls: '', text: f.item.name + L(' ميعاده يوم ', ' is due on ') + dateLabel(f.dueDate) + L('، حوالي ', ', about ') + fmt(f.item.amount + (f.item.fee || 0)) + ' ' + cu() + '.', btn: L('سجّله', 'Record'), action: 'payFixed', id: f.item.id });
      else if (f.overdue && f.item.day > 1) out.push({ cls: '', text: f.item.name + L(' لسه متسجلش الشهر ده.', ' is not recorded yet this month.'), btn: L('سجّله', 'Record'), action: 'payFixed', id: f.item.id });
    }
    C.categoryAlerts(S, C.ymOf(t), t).slice(0, 2).forEach(a => out.push({ cls: '', text: catName(a.cat) + L(': صرفت ', ': you spent ') + fmt(a.current) + L('، والمعتاد حوالي ', ', usually about ') + fmt(a.usual) + '.', btn: L('شوف', 'View'), action: 'catTxs', id: a.id }));
    if (!isStandalone() && /iPhone|iPad|iPod/.test(navigator.userAgent) && !S.settings.homeTipDone)
      out.unshift({ cls: 'red', text: L('ضيف التطبيق للشاشة الرئيسية الأول، وسجّل منه هو بس. البيانات اللي في سفاري مش بتنتقل للتطبيق.', 'Add the app to your Home Screen first and record from it only. Data in Safari does not move to the app.'), btn: L('فهمت', 'Got it'), action: 'homeTipDone' });
    const lb = S.settings.lastBackup;
    const ref = lb || S.createdAt;
    const days = (Date.now() - new Date(ref).getTime()) / 86400000;
    const cb = cloudBanner(); if (cb) out.push(cb);
    if (S.txs.length && days >= 7) out.push({ cls: '', text: lb ? L('آخر نسخة احتياطية ', 'Last backup ') + daysAgo(Math.floor(days)) + '.' : L('لسه معملتش نسخة احتياطية.', 'No backup yet.'), btn: L('اعمل نسخة', 'Back up'), action: 'backup' });
    return out;
  }
  function bannersHTML() {
    return reminders().map(r => '<div class="banner ' + r.cls + '"><span>' + esc(r.text) + '</span>' + (r.btn2 ? '<span class="bb">' : '') + '<button data-action="' + r.action + '"' + (r.id ? ' data-id="' + esc(r.id) + '"' : '') + '>' + esc(r.btn) + '</button>' + (r.btn2 ? '<button data-action="' + r.action2 + '">' + esc(r.btn2) + '</button></span>' : '') + '</div>').join('');
  }

  // ---------- render ----------
  function render() {
    $$('#tabs button[data-tab]').forEach(b => { const on = b.dataset.tab === view || ((view === 'pay' || view === 'owed' || view === 'card') && b.dataset.tab === 'home') || (view === 'year' && b.dataset.tab === 'report'); b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const titles = { home: L('مصاريفي', 'Masarefy'), txs: L('الحركات', 'Activity'), report: L('تقرير الشهر', 'Monthly report'), card: L('الكارت', 'Credit card'), year: L('ملخص السنة', 'Year summary'), settings: L('الإعدادات', 'Settings'), pay: L('مدفوعات الشهر', 'This month\'s payments'), owed: L('فلوس هترجعلي', 'Money coming back') };
    $('#title').textContent = titles[view];
    const v = $('#view');
    const lastViewBefore = lastView;
    const changed = view !== lastView || (view === 'report' && month !== lastMonth) || (view === 'year' && yearSel !== lastYear); lastView = view; lastMonth = month; lastYear = yearSel;
    if (view === 'home') v.innerHTML = homeHTML();
    else if (view === 'txs') v.innerHTML = txsHTML();
    else if (view === 'report') v.innerHTML = reportHTML();
    else if (view === 'card') v.innerHTML = cardHTML();
    else if (view === 'year') v.innerHTML = yearHTML();
    else if (view === 'pay') v.innerHTML = payHTML();
    else if (view === 'owed') v.innerHTML = owedHTML();
    else v.innerHTML = settingsHTML();
    // a new page fades in and its charts grow, only when the page (or the report's month) changes, not on every refresh
    // inside a page slide the slide is the motion; a tab change still lets the cards rise
    // a slide is the motion when going in or back; a tab change gets a short fade and a quick rise of the first cards
    const sliding = navKind === 'nav' && (!!BACK[view] && !BACK[lastViewBefore] || BACK[lastViewBefore] === view);
    v.classList.remove('vin', 'slide-push', 'slide-pop');
    if (changed && !reduceMotion() && !sliding) { void v.offsetWidth; v.classList.add('vin'); }
    if (changed && !sliding) stagger(v);
    if (view === 'home') { afterHome(v); celebrateSoon(); }
    else if (view === 'card') afterCard(v);
    else if (view === 'report' || view === 'year') { runCounts(v); loadPdfFonts(); }
  }
  // cards come in one after another when a page opens
  function stagger(v) {
    if (reduceMotion()) return;
    Array.prototype.slice.call(v.children, 0, 6).forEach((el, i) => { el.classList.add('rise'); el.style.setProperty('--i', i); });
  }
  // the entrance animation holds a transform, so drop it at the end: then the press shrink works on that card
  document.addEventListener('animationend', e => { if (e.animationName === 'rise' && e.target.classList) { e.target.classList.remove('rise'); e.target.style.removeProperty('--i'); } });

  // numbers count up from what was shown before (from 0 the first time); the HTML already holds the final number
  const shownNums = {};
  function countN(n, key, sign) { return '<bdi dir="ltr" class="n" data-count="' + (Number(n) || 0) + '" data-ck="' + key + '" data-sign="' + (sign || '') + '">' + (sign || '') + fmt(n) + '</bdi>'; }
  let countDur = null;
  function runCounts(root) {
    const raf = window.requestAnimationFrame;
    if (countDur == null) countDur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-count')) || 800;
    const dur = countDur;
    $$('[data-count]', root).forEach(el => {
      const to = Number(el.dataset.count) || 0, k = el.dataset.ck, sign = el.dataset.sign || '';
      const from = Object.prototype.hasOwnProperty.call(shownNums, k) ? shownNums[k] : 0;
      shownNums[k] = to;
      if (from === to || !raf || reduceMotion() || dur < 20 || document.documentElement.classList.contains('hide-n')) return;
      const whole = Math.abs(to % 1) < 0.005;
      let t0 = null;
      const step = now => {
        if (!el.isConnected) return;
        if (t0 === null) t0 = now;
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3), x = from + (to - from) * e;
        el.textContent = sign + (p < 1 ? fmt((whole ? Math.round(x) : Math.round(x * 100) / 100) || 0) : fmt(to));
        if (p < 1) raf(step);
      };
      el.textContent = sign + fmt(whole ? Math.round(from) : from);
      raf(step);
    });
  }
  function afterHome(v) {
    runCounts(v);
    const bar = $('.mbar', v);
    if (bar && window.requestAnimationFrame && !reduceMotion() && !shownNums.__bar) { shownNums.__bar = 1; bar.classList.add('start'); requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.remove('start'))); }
    const w = $('#wallet', v), dots = $$('.dots i', v);
    if (w && dots.length) {
      const box = $('.dots', v); if (box && w.clientWidth && w.scrollWidth <= w.clientWidth + 2) box.hidden = true;
      const mark = () => {
        const cards = $$('.wcard', w); let best = 0, bestD = Infinity;
        const edge = LANG === 'en' ? w.getBoundingClientRect().left : w.getBoundingClientRect().right;
        cards.forEach((c, i) => { const r = c.getBoundingClientRect(); const d = Math.abs((LANG === 'en' ? r.left : r.right) - edge); if (d < bestD) { bestD = d; best = i; } });
        dots.forEach((d, i) => d.classList.toggle('on', i === best));
      };
      let ticking = false;
      w.addEventListener('scroll', () => { if (ticking) return; ticking = true; (window.requestAnimationFrame || setTimeout)(() => { ticking = false; mark(); }); }, { passive: true });
    }
  }

  function monthNav() {
    const next = C.addMonths(month, 1);
    const canNext = next <= C.ymOf(today());
    return '<div class="monthnav"><button class="btn-ghost" data-action="monthPrev">' + L('الشهر اللي فات', 'Previous month') + '</button><b>' + C.monthLabel(month) +
      '</b><button class="btn-ghost" data-action="monthNext"' + (canNext ? '' : ' disabled style="opacity:.3"') + '>' + L('الشهر اللي بعده', 'Next month') + '</button></div>';
  }
  // a collapsible card; closed until the user opens it, and remembered while the app is open
  function sec(id, summaryHTML, body) {
    return '<details class="card sec" data-sec="' + id + '"' + (openSecs.has(id) ? ' open' : '') + '><summary>' + summaryHTML + '</summary>' + body + '</details>';
  }

  function glyph(name, col) { return '<div class="ic" style="--c:' + col + ';--tint:' + tint(col, isDark() ? 0.22 : 0.14) + '">' + ic(name) + '</div>'; }
  function short(n) { n = Math.round(Number(n) || 0); return n >= 1000 ? (Math.round(n / 100) / 10) + 'k' : String(n); }

  // ----- home -----
  // the Wallet look: hero card with the month bar, two tiles, account cards that swipe, latest activity; the round + in the tab bar adds
  // newest first by date; on the same date and time, the one added last comes first
  // the order entries were added; a fee sits just under the entry it belongs to
  function txOrder() {
    const m = new Map(); S.txs.forEach((t, i) => m.set(t.id, i));
    const at = t => !t || !m.has(t.id) ? -1 : (t.feeOf && m.has(t.feeOf) ? m.get(t.feeOf) - 0.5 : m.get(t.id));
    return at;
  }
  function newestFirst(list, key) {
    const at = txOrder(), get = key || (x => x);
    return list.sort((a, b) => b.date.localeCompare(a.date) || at(get(b)) - at(get(a)));
  }
  // an edited entry goes back to where it was in the list, with its fee right after it
  function keepPlace(at, txs) {
    if (at < 0) return;
    txs = txs.filter(Boolean);
    S.txs = S.txs.filter(t => !txs.includes(t));
    S.txs.splice(Math.min(at, S.txs.length), 0, ...txs);
  }
  function eyeBtn() {
    const hidden = document.documentElement.classList.contains('hide-n');
    return '<button type="button" class="eye" data-action="toggleHide" aria-pressed="' + hidden + '" aria-label="' + (hidden ? L('اظهر المبالغ', 'Show amounts') : L('اخفي المبالغ', 'Hide amounts')) + '">' + ic(hidden ? 'eyeoff' : 'eye', 'sm') + '</button>';
  }
  // one line when a category's spending this week is clearly away from its usual week (the 8 weeks before)
  function dayPlus(d, n) { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return C.dateKey(x); }
  function weekInsight(t) {
    const start = S.trackingStart || t, by = {};
    const add = (k, w, v) => { by[k] = by[k] || new Array(9).fill(0); by[k][w] += v; };
    const lo = [], hi = [];
    for (let w = 0; w < 9; w++) { hi.push(dayPlus(t, -7 * w)); lo.push(dayPlus(t, -7 * w - 6)); }
    const weekOf = d => { if (d < lo[8] || d > hi[0]) return -1; for (let w = 0; w < 9; w++) if (d >= lo[w]) return w; return -1; };
    for (const x of S.txs) {
      if ((x.type !== 'expense' && x.type !== 'refund') || !x.cat || !x.date || x.fixedId) continue;
      const c0 = cat(x.cat); if (!c0 || c0.type !== 'variable') continue; // bills, subscriptions and fixed items come once a month, so a week says nothing
      const w = weekOf(x.date.slice(0, 10)); if (w < 0) continue;
      add(x.cat, w, x.type === 'refund' ? -x.amount : x.amount + (x.fee || 0));
    }
    // only whole weeks after tracking began count as "usual"
    let full = 0; for (let w = 1; w < 9; w++) if (lo[w] >= start) full++;
    if (full < 3) return null;
    const banner = {}; try { C.categoryAlerts(S, C.ymOf(t), t).forEach(a => { banner[a.id] = 1; }); } catch (e) { /* no banner list */ }
    let best = null;
    for (const k of Object.keys(by)) {
      if (banner[k]) continue; // the month banner already speaks about this one
      const weeks = by[k].slice(1, 1 + full), cur = Math.max(0, by[k][0]), usual = weeks.reduce((a, b) => a + b, 0) / full;
      if (usual < 100) continue;
      const diff = cur - usual, pct = Math.round(diff / usual * 100);
      if (Math.abs(pct) < 30 || Math.abs(diff) < 200) continue;
      // "less" only for something bought most weeks and bought this week too, so an empty or quiet week is not praised
      if (diff < 0 && (cur <= 0 || weeks.filter(v => v > 0).length < Math.min(4, full))) continue;
      if (!best || Math.abs(diff) > Math.abs(best.diff)) best = { cat: k, cur, usual: Math.round(usual), diff, pct };
    }
    return best;
  }
  function insightHTML(t) {
    const b = weekInsight(t); if (!b) return '';
    const name = catName(cat(b.cat)), more = b.pct > 0;
    const txt = more ? esc(L('آخر 7 أيام صرفت على ' + name + ' أكتر بـ ' + b.pct + '% من متوسط أسبوعك (حوالي ', 'In the last 7 days you spent ' + b.pct + '% more on ' + name + ' than your usual week (about ')) + money(b.usual) + ' ' + esc(cu() + L(').', ' a week).'))
      : esc(L('آخر 7 أيام صرفت على ' + name + ' أقل بـ ' + Math.abs(b.pct) + '% من متوسط أسبوعك. برافو.', 'In the last 7 days you spent ' + Math.abs(b.pct) + '% less on ' + name + ' than your usual week. Nice.'));
    return '<button type="button" class="insight ' + (more ? 'up' : 'down') + '" data-action="catTxs" data-id="' + esc(b.cat) + '">' + ic(more ? 'alert' : 'check', 'sm') + '<span>' + txt + '</span></button>';
  }

  // ---------- a small celebration, once each ----------
  // spending less than the month before (seen once the month is over) and reaching the savings goal; kept on this phone only
  const FX_KEY = 'masarefy_fx';
  let fxTimer = null, fxMemo = null;
  function celebrateSoon() { clearTimeout(fxTimer); fxTimer = setTimeout(celebrateCheck, 700); }
  function celebrateCheck() {
    if (view !== 'home' || sheetOpen()) return;
    const tb = $('#toast'); if (tb && !tb.hidden && $('#toastBtn')) { celebrateSoon(); return; } // never push away an Undo
    let raw = null; try { raw = localStorage.getItem(FX_KEY); } catch (e) { return; }
    const first = raw == null;
    let seen = {}; try { seen = JSON.parse(raw || '{}') || {}; } catch (e) { seen = {}; }
    const t = today(), last = C.addMonths(C.ymOf(t), -1), before = C.addMonths(last, -1);
    const found = [];
    const g = S.settings.goal && S.settings.goal.amount > 0 ? C.goalProgress(S, t) : null;
    if (g && g.reached && !seen['goal:' + g.goal.amount]) found.push(['goal:' + g.goal.amount, L('وصلت لهدف الادخار 🎉', 'You reached your savings goal 🎉')]);
    // the month just ended: from day 3, so the last SMS and payments of the month are in
    const memo = last + ':' + S.txs.length;
    if (!seen['less:' + last] && +t.slice(8, 10) >= 3 && C.ymOf(S.trackingStart || t) <= before && fxMemo !== memo) {
      fxMemo = memo;
      const a = C.monthReport(S, last, t).total, b = C.monthReport(S, before, t).total;
      if (b > 0 && a > 0 && a < b) found.push(['less:' + last, L('صرفت في ' + C.monthLabel(last) + ' أقل من الشهر اللي قبله بـ ' + fmt(C.round2(b - a)) + ' ' + cu() + ' 🎉', 'You spent ' + fmt(C.round2(b - a)) + ' ' + cu() + ' less in ' + C.monthLabel(last) + ' than the month before 🎉')]);
    }
    if (!found.length && !first) return;
    // on the first run (a new phone, a restore) what is already true is only marked, not celebrated
    if (first) { found.forEach(f => { seen[f[0]] = 1; }); try { localStorage.setItem(FX_KEY, JSON.stringify(seen)); } catch (e) { /* ok */ } return; }
    const f = found[0];
    seen[f[0]] = 1; try { localStorage.setItem(FX_KEY, JSON.stringify(seen)); } catch (e) { /* ok */ }
    confetti(); haptic(); done(f[1]);
  }
  function confetti() {
    if (reduceMotion() || !document.createElement('canvas').getContext) return;
    const c = document.createElement('canvas'), ctx = c.getContext('2d'); if (!ctx) return;
    const W = window.innerWidth || 390, H = window.innerHeight || 800, dpr = Math.min(2, window.devicePixelRatio || 1);
    c.className = 'confetti'; c.width = W * dpr; c.height = H * dpr; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c); ctx.scale(dpr, dpr);
    const cols = ['#e3b950', '#434aa0', '#138a5a', '#db2777', '#f97316', '#2563eb'];
    const P = Array.from({ length: 90 }, () => ({ x: W / 2 + (Math.random() - .5) * 80, y: H * .35, vx: (Math.random() - .5) * 9, vy: -6 - Math.random() * 8, r: 4 + Math.random() * 4, a: Math.random() * 6, va: (Math.random() - .5) * .4, c: cols[Math.floor(Math.random() * cols.length)] }));
    const t0 = performance.now(), raf = window.requestAnimationFrame;
    if (!raf) { c.remove(); return; }
    const step = now => {
      const dt = now - t0; ctx.clearRect(0, 0, W, H);
      for (const p of P) { p.vy += .28; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.globalAlpha = Math.max(0, 1 - dt / 1800); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
      if (dt < 1800) raf(step); else { c.width = c.height = 0; c.remove(); }
    };
    raf(step);
  }

  function homeHTML() {
    const t = today(), ym = C.ymOf(t);
    const rep = C.monthReport(S, ym, t);
    const bal = C.balances(S);
    const cash = bal.cash || 0;
    const still = C.stillToPay(S, ym, t);
    const dd = +t.slice(8, 10), dim = new Date(+t.slice(0, 4), +t.slice(5, 7), 0).getDate();
    let h = bannersHTML();
    h += monthStartHTML(t);
    h += '<div class="card hero" data-action="heroReport"><div class="hero-top"><span>' + L('صرفت الشهر ده', 'Spent this month') + '</span><span class="hero-right"><span class="muted small">' + L('يوم ' + dd + ' من ' + dim, 'Day ' + dd + ' of ' + dim) + '</span>' + eyeBtn() + '</span></div>' +
      '<div class="hero-n">' + countN(rep.total, 'spent') + ' <span class="hero-c">' + cu() + '</span></div>' +
      '<div class="mbar" role="img" aria-label="' + L('يوم ' + dd + ' من ' + dim, 'Day ' + dd + ' of ' + dim) + '"><i style="--p:' + (Math.round(dd / dim * 1000) / 1000) + '"></i></div>' +
      '<button class="hero-pay" data-action="openPay">' + ic('calendar', 'sm') + ' ' + L('لسه هتدفع الشهر ده', 'Still to pay this month') + ' ' + money(still.total) + ' ' + cu() + '</button>' +
      (still.total > 0 ? '<div class="hero-sub">' + L('ثابت ', 'Fixed ') + money(still.fixed) + (still.card > 0 ? ' · ' + L('الكارت ', 'Card ') + money(still.card) : '') + '</div>' : '') + '</div>';
    h += insightHTML(t);
    h += tilesHTML();
    const owed = C.lendTotals(S);
    if (owed.work > 0 || owed.person > 0) h += '<button class="btn-block owed-line" data-action="openOwed">' + [owed.work > 0 ? L('مع الشركة ', 'With the company ') + money(owed.work) : '', owed.person > 0 ? L('عند الناس ', 'Owed by people ') + money(owed.person) : ''].filter(Boolean).join(' · ') + '</button>';
    h += walletHTML(bal, cash);
    // the last 5 entries added, newest first, whatever date they carry
    const at = txOrder();
    const last = S.txs.filter(x => x.type !== 'adjust').sort((a, b) => at(b) - at(a)).slice(0, 5);
    h += '<div class="sec-head"><h2>' + L('آخر الحركات', 'Latest activity') + '</h2><button class="btn-ghost" data-action="tab" data-tab="txs">' + L('كل الحركات', 'All') + '</button></div>' +
      '<div class="card">' + (last.length ? '<div class="list">' + last.map(txRow).join('') + '</div>' : '<div class="empty">' + L('لسه مفيش حركات. دوس + علشان تسجّل أول مصروف.', 'No activity yet. Tap + to add your first expense.') + '</div>') + '</div>';
    return h;
  }
  // money to spend (cash + spending accounts) and total money; a tap lists the accounts behind each
  function tilesHTML() {
    const m = C.totalMoney(S);
    const banks = S.accounts.filter(a => a.type === 'bank' && m.spendIds.includes(a.id));
    const sub = [L('الكاش', 'Cash')].concat(banks.map(a => '<bdi>' + esc(accLabel(a)) + '</bdi>')).join(L(' + ', ' + '));
    const after = m.debt > 0 ? L('بعد الكارت ', 'After card ') + money(m.afterCard) : L('البنوك ', 'Banks ') + money(m.banks) + ' · ' + L('الكاش ', 'Cash ') + money(m.cash);
    return '<div class="tiles">' +
      '<div class="tile spendc" data-action="openSpend"><div class="tile-top"><span class="tile-ic green">' + ic('wallet', 'sm') + '</span><span>' + L('معاك تصرف منه', 'Money to spend') + '</span></div>' +
        '<div class="tile-n green spend-n">' + countN(m.spend, 'spend') + ' <span class="hero-c">' + cu() + '</span></div><div class="tile-sub">' + sub + '</div></div>' +
      '<div class="tile tm" data-action="openMoney"><div class="tile-top"><span class="tile-ic">' + ic('bank', 'sm') + '</span><span>' + L('كل فلوسك', 'Total money') + '</span></div>' +
        '<div class="tile-n">' + countN(m.total, 'total') + ' <span class="hero-c">' + cu() + '</span></div><div class="tile-sub">' + after + '</div></div></div>';
  }
  // every account as a card that swipes; the credit card opens the card page (it has no tab now)
  function walletHTML(bal, cash) {
    const m = C.totalMoney(S);
    const card = cardAcc();
    let h = '<div class="sec-head"><h2>' + L('الحسابات', 'Accounts') + '</h2>' + (card ? '<button class="btn-ghost" data-action="tab" data-tab="card">' + ic('card', 'sm') + ' ' + L('الكارت والأقساط', 'Card & instalments') + '</button>' : '<span class="muted">' + L('البنوك ', 'Banks ') + money(m.banks) + '</span>') + '</div>';
    const list = S.accounts.filter(a => a.type !== 'card').concat(card ? [card] : []);
    h += '<div class="wallet" id="wallet">' + list.map(a => wcardHTML(a, bal, m)).join('') + '</div>';
    if (list.length > 1) h += '<div class="dots" aria-hidden="true">' + list.map((a, i) => '<i' + (i ? '' : ' class="on"') + '></i>').join('') + '</div>';
    h += '<div class="cash-btns"><button data-action="withdraw">' + ic('cash', 'sm') + ' ' + L('سحبت فلوس', 'I withdrew cash') + '</button>' + (cash > 0 ? '<button class="btn-ghost" data-action="zeroCash">' + L('صفّر الكاش', 'Zero the cash') + '</button>' : '') + '</div>';
    return h;
  }
  function wcardHTML(a, bal, m) {
    const bs = a.bank && Object.prototype.hasOwnProperty.call(BANK_STYLE, a.bank) && BANK_STYLE[a.bank];
    const isCard = a.type === 'card';
    const cls = isCard ? 'wcard wc-card' : a.type === 'cash' ? 'wcard wc-cash' : 'wcard';
    const style = bs && !isCard ? ' style="--abg:' + bs.bg + ';--afg:' + bs.fg + '"' : '';
    const mark = bs ? '<span class="ac-logo">' + logoImg(a.bank) + '</span>' : '<span class="wc-ph">' + ic(a.type === 'cash' ? 'wallet' : isCard ? 'card' : 'bank') + '</span>';
    const d = (isCard ? (a.cardDigits[0] || a.digits[0]) : a.digits[0]) || '';
    const amount = isCard ? Math.max(0, -(bal[a.id] || 0)) : (bal[a.id] || 0);
    const meta = isCard ? L('مديونية', 'Owed') : a.type === 'cash' ? L('كاش', 'Cash') : m.spendIds.includes(a.id) ? L('بصرف منه', 'Spending') : L('حساب', 'Account');
    const action = isCard ? ' data-action="tab" data-tab="card"' : ' data-action="showAccount" data-id="' + a.id + '"';
    return '<div class="' + cls + '"' + style + action + '><div class="wc-top"><span class="wc-name">' + esc(accLabel(a)) + '</span><span class="wc-mark">' + mark + '</span></div>' +
      '<div class="wc-bal">' + countN(amount, 'acc-' + a.id, isCard && amount > 0 ? '−' : '') + ' <span class="hero-c">' + cu() + '</span></div>' +
      '<div class="wc-meta"><span>' + meta + '</span>' + (d ? '<span class="ac-num">•••• ' + esc(String(d).slice(-4)) + '</span>' : '') + '</div></div>';
  }
  function openSpend() {
    const bal = C.balances(S), m = C.totalMoney(S);
    openSheet('<h2>' + L('معاك تصرف منه', 'Money to spend') + ' ' + money(m.spend) + ' ' + cu() + '</h2><div class="acards">' + S.accounts.filter(a => m.spendIds.includes(a.id)).map(a =>
      acctCard(a, money(bal[a.id]) + ' <span class="ac-c">' + cu() + '</span>', 'moneyAcc')).join('') +
      '</div><p class="muted small">' + L('الكاش بيتحسب دايمًا. علشان تضيف حساب أو تشيله، افتح الحساب من الإعدادات وغيّر «أصرف منه».', 'Cash always counts. To add or remove an account, open it in Settings and change "I spend from it".') + '</p>' +
      '<div class="btns"><button data-action="closeSheet">' + L('تمام', 'OK') + '</button></div>');
  }
  function openMoney() {
    const bal = C.balances(S);
    openSheet('<h2>' + L('رصيد كل حساب', 'Each account\'s balance') + '</h2><div class="acards">' + S.accounts.map(a =>
      acctCard(a, (a.type === 'card' ? '<span class="ac-c ac-lbl">' + L('مديونية', 'Debt') + '</span>' + money(Math.max(0, -bal[a.id])) : money(bal[a.id])) + ' <span class="ac-c">' + cu() + '</span>', 'moneyAcc')).join('') +
      '</div><div class="btns"><button data-action="closeSheet">' + L('تمام', 'OK') + '</button></div>');
  }
  // start of the month: shown from the day this month's salary arrives, for a week, until "OK"
  function monthStartHTML(t) {
    const ms = C.monthStart(S, t);
    if (!ms || S.settings.monthStartSeen === ms.key) return '';
    const lastName = C.monthName(+ms.prevYm.slice(5));
    let h = '<div class="card ms-card"><h2>' + ic('calendar', 'sm') + ' ' + L('أول الشهر: المرتب نزل', 'Start of the month: salary is in') + '</h2><div class="kv">' +
      '<span>' + L('صرفت في ', 'Spent in ') + esc(lastName) + (ms.partialLast ? L(' (من يوم ما بدأت)', ' (since you started)') : ms.lastRunning ? L(' (لحد النهارده)', ' (so far)') : '') + '</span><b>' + cur(ms.spentLast) + '</b>';
    if (ms.up) h += '<span>' + L('أكتر بند زاد', 'Rose the most') + '</span><b>' + esc(catName(ms.up.cat)) + ' +' + money(ms.up.diff) + '</b>';
    const rough = ms.card && (ms.card.estimated || ms.card.partial);
    if (ms.hasCard) h += '<span>' + L('الكارت المطلوب سداده', 'Card to pay') + (rough ? L(' (تقريبي)', ' (rough)') : '') + '</span><b>' + (ms.card ? cur(ms.card.amount) + (ms.card.paid ? ' ✓' : '') : L('حدّد أيام الكارت', 'set the card days')) + '</b>';
    h += 
      '<span>' + L('الثابت من البنك والكاش', 'Fixed from bank and cash') + '</span><b>' + cur(ms.fixed) + '</b>' +
      '<span><b>' + L('فاضل من المرتب', 'Free from salary') + (rough || ms.cardUnknown ? L(' (تقريبي)', ' (rough)') : '') + '</b></span><b class="' + (ms.free < 0 ? 'out' : '') + '" style="font-size:18px">' + cur(ms.free) + '</b></div>' +
      '<p class="muted small" style="margin:8px 0 0">' + L('فاضل من المرتب = المرتب ناقص الكارت ناقص الثابت. الثابت اللي على الكارت داخل في كارت الشهر الجاي.', 'Free from salary = salary minus the card minus fixed expenses. Fixed expenses on the card are in next month\'s card.') +
        (ms.cardUnknown ? ' ' + L('الكارت مش محسوب لأن أيام الكارت مش متحددة.', 'The card is not counted because the card days are not set.') : '') +
        (rough ? ' ' + (ms.card.partial ? L('الكارت فيه مشتريات من قبل ما تبدأ المتابعة، فالرقم ممكن يكون أقل. الصق رسالة الكشف علشان يبقى مظبوط.', 'The card has purchases from before tracking began, so the number may be lower. Paste the statement SMS to make it exact.') : L('الكشف لسه مقفلش، فرقم الكارت لحد النهارده.', 'The statement has not closed yet, so the card number is up to today.')) : '') + '</p>' +
      '<div class="btns"><button data-action="monthStartDone" data-id="' + esc(ms.key) + '">' + L('تمام', 'OK') + '</button></div></div>';
    return h;
  }
  function openAdd() {
    pendingQuick = null;
    const qa = S.settings.quickAccount || 'cash';
    const qb = C.quickButtons(S, today(), 6);
    const qbHTML = qb.length ? '<div class="qb-row">' + qb.map(b => {
      const c = cat(b.cat), col = catColor(c.id);
      return '<button type="button" class="qb" data-qb="' + esc(b.key) + '" style="--c:' + col + ';--tint:' + tint(col, isDark() ? 0.22 : 0.14) + '"><span class="cdot">' + (ICONS[c.id] ? ic(c.id, 'sm') : esc(c.icon)) + '</span><span>' +
        esc(b.label || catName(c)) + ' <bdi class="n">' + fmt(b.amount) + '</bdi></span></button>';
    }).join('') + '</div><div class="qb-hint">' + L('ضغطة تسجّل بتاريخ النهارده. ضغطة طويلة تغيّر المبلغ أو تخفي الزرار.', 'Tap to log it with today\'s date. Long press to change the amount or hide the button.') + '</div>' : '';
    openSheet('<h2>' + L('سجّل مصروف', 'Add expense') + '</h2>' + qbHTML +
      '<form id="quickForm" class="quick" autocomplete="off"><input id="quick" type="text" enterkeyhint="done" placeholder="' + L('قهوة 50 أو سحبت 500', 'coffee 50 or withdrew 500') + '" aria-label="' + L('اكتب المصروف', 'Type the expense') + '"><button class="btn-main" type="submit">' + L('سجّل', 'Add') + '</button></form>' +
      '<div class="row small" style="margin-top:6px"><span class="muted">' + L('اكتب أو دوس على المايك في الكيبورد', 'Type, or use the keyboard microphone') + '</span><select id="quickAcc" style="width:auto;padding:6px 30px 6px 10px;font-size:16px">' +
      S.accounts.map(a => '<option value="' + a.id + '"' + (a.id === qa ? ' selected' : '') + '>' + esc(accLabel(a)) + '</option>').join('') + '</select></div>' +
      '<div id="quickArea"></div>' +
      '<div class="add-opts"><button data-action="openPaste">' + ic('transfer') + ' ' + L('الصق رسالة البنك', 'Paste a bank message') + '</button><button data-action="withdraw">' + ic('cash') + ' ' + L('سحبت فلوس', 'I withdrew cash') + '</button><button data-action="manual">' + ic('pencil') + ' ' + L('إدخال يدوي', 'Manual entry') + '</button><button data-action="newLend">' + ic('refund') + ' ' + L('مصروف شغل هيرجع أو سلفة', 'Work expense to be reimbursed, or a loan') + '</button></div>');
  }
  // after a quick entry is saved from the add sheet, close it
  function closeQuickSheet() { if (sheetOpen() && $('#quickForm')) closeSheet(); }

  function quickAreaHTML() {
    const p = pendingQuick;
    if (!p) return '';
    if (p.type === 'withdraw' || p.type === 'salary' || p.type === 'income') {
      const q = p.type === 'withdraw' ? L('سحبت ' + fmt(p.amount) + ' من أنهي حساب؟', 'Withdrew ' + fmt(p.amount) + ' from which account?') :
        (p.type === 'salary' ? L('المرتب ' + fmt(p.amount) + ' نزل في أنهي حساب؟', 'Salary ' + fmt(p.amount) + ' arrived in which account?') : L('الفلوس ' + fmt(p.amount) + ' دخلت أنهي حساب؟', fmt(p.amount) + ' arrived in which account?'));
      const list = p.type === 'withdraw' ? bankAccounts() : S.accounts.filter(a => a.type !== 'card');
      return '<div class="warn">' + esc(q) + '<div class="chips">' + list.map(a => '<button class="chip" data-action="quickAcc" data-id="' + a.id + '">' + esc(accLabel(a)) + '</button>').join('') +
        '</div><div class="btns"><button class="btn-ghost" data-action="quickCancel">' + L('إلغاء', 'Cancel') + '</button></div></div>';
    }
    if (!(p.amount > 0)) return '<div class="warn">' + L('مش لاقي المبلغ. اكتب الكلمة والرقم، زي قهوة 50.', 'No amount found. Type the word and the number, like coffee 50.') + '</div>';
    const cats = catUsage();
    const shown = p.showAll ? cats : cats.slice(0, 8);
    return '<div class="warn red">' + esc(p.label || L('المصروف', 'Expense')) + L(' بـ ', ' for ') + fmt(p.amount) + L('، اختار البند:', ', pick the category:') + '<div class="chips">' +
      shown.map(c => catChipHTML(c, 'quickCat', false)).join('') +
      (p.showAll ? '' : '<button class="chip" data-action="quickMore">' + L('بنود تانية…', 'More…') + '</button>') + '</div>' +
      '<div class="btns"><button class="btn-ghost" data-action="quickCancel">' + L('إلغاء', 'Cancel') + '</button></div></div>';
  }

  // ----- transactions -----
  function txsHTML() {
    let h = '<div class="searchbox">' + ic('search') + '<input id="txSearch" type="search" enterkeyhint="search" autocomplete="off" placeholder="' + L('ابحث بالمتجر أو الملاحظة أو المبلغ', 'Search by merchant, note or amount') + '" value="' + esc(txQuery) + '"></div>';
    h += '<div class="seg" style="margin:8px 0"><button data-action="txMode" data-id="list" class="' + (txMode === 'list' ? 'on' : '') + '">' + ic('list', 'sm') + ' ' + L('قايمة', 'List') + '</button>' +
      '<button data-action="txMode" data-id="cal" class="' + (txMode === 'cal' ? 'on' : '') + '">' + ic('calendar', 'sm') + ' ' + L('تقويم', 'Calendar') + '</button></div>';
    return h + '<div id="txBody">' + txBodyHTML() + '</div>';
  }
  function refreshTxBody() { const el = $('#txBody'); if (el) el.innerHTML = txBodyHTML(); }
  function groupedRows(rows) {
    let h = '<div class="card list">', lastDay = '';
    for (const r of rows) {
      const d = r.date.slice(0, 10);
      if (d !== lastDay) { h += '<div class="daylabel">' + dayLabel(r.date) + '</div>'; lastDay = d; }
      h += r.tx ? txRow(r.tx) : instRow(r.inst);
    }
    return h + '</div>';
  }
  function txBodyHTML() {
    const t = today();
    if (txQuery.trim()) {
      const res = C.searchTxs(S, txQuery, 200, tx => LANG_EN_SEARCH(tx));
      if (!res.length) return '<div class="card empty">' + L('مفيش نتايج للبحث ده.', 'No results.') + '</div>';
      return '<div class="muted small" style="margin:6px 2px">' + L('نتايج البحث: ', 'Results: ') + res.length + '</div>' + groupedRows(res.map(x => ({ tx: x, date: x.date })));
    }
    if (txMode === 'cal') return calHTML();
    let rows = S.txs.filter(x => C.ymOf(x.date) === month).map(x => ({ tx: x, date: x.date }));
    rows = rows.concat(C.instalmentEntries(S, month, t).map(e => ({ inst: e, date: e.date })));
    if (txAccountFilter !== 'all') rows = rows.filter(r => r.tx ? (r.tx.accountId === txAccountFilter || r.tx.toAccountId === txAccountFilter) : r.inst.accountId === txAccountFilter);
    let sum = null;
    if (txCatFilter) {
      rows = rows.filter(r => r.tx ? ((r.tx.type === 'expense' || r.tx.type === 'refund') && r.tx.cat === txCatFilter) : txCatFilter === 'inst');
      sum = C.round2(rows.reduce((s, r) => s + (r.tx ? (r.tx.type === 'refund' ? -r.tx.amount : r.tx.amount + (r.tx.fee || 0)) : r.inst.amount), 0));
    }
    newestFirst(rows, r => r.tx);
    let h = monthNav();
    h += '<select id="accFilter"><option value="all">' + L('كل الحسابات', 'All accounts') + '</option>' + S.accounts.map(a => '<option value="' + a.id + '"' + (a.id === txAccountFilter ? ' selected' : '') + '>' + esc(accLabel(a)) + '</option>').join('') + '</select>';
    if (txCatFilter) h += '<div class="row" style="margin-top:8px"><span class="filterchip">' + esc(catName(cat(txCatFilter))) + ' <button class="btn-ghost" style="padding:0;min-height:0" data-action="clearCat" aria-label="' + L('شيل الفلتر', 'Clear filter') + '">' + ic('close', 'sm') + '</button></span><b>' + cur(sum) + '</b></div>';
    if (!rows.length) return h + '<div class="card empty">' + L('مفيش حركات في الشهر ده.', 'No transactions this month.') + '</div>';
    return h + groupedRows(rows);
  }
  function txTitle(x) {
    if (x.type === 'transfer') return x.toAccountId === 'cash' ? L('سحب كاش', 'Cash withdrawal') : (acc(x.toAccountId) && acc(x.toAccountId).type === 'card' ? L('سداد الكارت', 'Card payment') : L('تحويل بين حساباتي', 'Transfer between my accounts'));
    if (x.type === 'income') return x.incomeKind === 'salary' ? L('المرتب', 'Salary') : (x.merchant || L('فلوس واصلة', 'Money received'));
    if (x.type === 'adjust') return L('تصحيح رصيد', 'Balance correction');
    if (x.type === 'lend') return lendTitle(x);
    if (x.type === 'repay') { const l = S.txs.find(t => t.id === x.ofId); return (l && C.lendKindOf(l) === 'person' ? L('رجعتلي من ', 'Paid back: ') : L('اترد من الشغل: ', 'Reimbursed: ')) + (l ? lendTitle(l, true) : ''); }
    return x.merchant || x.note || catName(cat(x.cat));
  }
  // short=true: without the "Loan to" / "Work" words
  function lendTitle(x, short) {
    if (C.lendKindOf(x) === 'person') return (short ? '' : L('سلفة لـ ', 'Loan to ')) + (x.merchant || x.note || L('حد', 'someone'));
    return x.merchant || x.note || L('مصروف شغل', 'Work expense');
  }
  function txRow(x) {
    let icon, sign = '', cls = 'out', sub = accName(x.accountId);
    if (x.type === 'expense') { icon = catIc(cat(x.cat)); sign = '−'; sub = catName(cat(x.cat)) + (x.sub ? SEP() + subName(x.sub) : '') + ' · ' + accName(x.accountId); }
    else if (x.type === 'refund') { icon = glyph('refund', '#16a34a'); sign = '+'; cls = 'in'; sub = L('مرتجع · ', 'Refund · ') + catName(cat(x.cat)) + ' · ' + accName(x.accountId); }
    else if (x.type === 'income') { icon = glyph('income', '#16a34a'); sign = '+'; cls = 'in'; }
    else if (x.type === 'transfer') { icon = glyph('transfer', '#64748b'); cls = 'tr'; sub = accName(x.accountId) + (LANG === 'en' ? ' → ' : ' ← ') + accName(x.toAccountId); }
    else if (x.type === 'lend') { icon = glyph('transfer', '#f59e0b'); sign = '−'; cls = 'tr'; const left = C.lendLeft(S, x.id); sub = (C.lendKindOf(x) === 'person' ? L('سلفة', 'Loan') : L('شغل هيرجع', 'Work, to be reimbursed')) + ' · ' + (left > 0 ? L('باقي ', 'left ') + fmt(left) : L('رجعت كلها', 'all back')) + ' · ' + accName(x.accountId); }
    else if (x.type === 'repay') { icon = glyph('refund', '#16a34a'); sign = '+'; cls = 'in'; }
    else { icon = glyph('sliders', '#64748b'); cls = 'tr'; sign = x.amount < 0 ? '−' : '+'; }
    const amt = x.type === 'adjust' ? Math.abs(x.amount) : x.amount + (x.type === 'expense' ? (x.fee || 0) : 0);
    return '<div class="item" data-action="editTx" data-id="' + x.id + '">' + icon + '<div class="tx"><b>' + esc(txTitle(x)) + (x.fixedId ? ' <span class="small muted">' + L('ثابت', 'fixed') + '</span>' : '') + '</b><span>' + esc(sub) + ' · <bdi class="n tm">' + x.date.slice(11, 16) + '</bdi></span></div>' +
      '<div class="am ' + cls + '">' + money(amt, '', sign) + '</div></div>';
  }
  function instRow(e) {
    return '<div class="item" data-action="tab" data-tab="card">' + catIc(cat('inst')) + '<div class="tx"><b><bdi>' + esc(e.merchant) + '</bdi></b><span>' + L('قسط ', 'Instalment ') + e.n + ' · ' + esc(accName(e.accountId)) + '</span></div><div class="am out">−' + money(e.amount) + '</div></div>';
  }

  // ----- money coming back: work expenses and loans -----
  function owedHTML() {
    let h = '<button class="back" data-action="tab" data-tab="home">' + (LANG === 'en' ? '‹ ' : '› ') + L('الرئيسية', 'Home') + '</button>';
    const parts = [['work', L('الفلوس اللي مع الشركة', 'Money with the company'), L('اترد', 'Reimbursed'), L('مفيش فلوس مع الشركة دلوقتي.', 'No money with the company right now.'), L('مصروف شغل جديد', 'New work expense')],
      ['person', L('فلوس ليا عند الناس', 'Money people owe me'), L('رجعتلي', 'Paid back'), L('مفيش حد عليه فلوس ليك دلوقتي.', 'Nobody owes you money right now.'), L('سلفة جديدة', 'New loan')]];
    for (const [kind, title, btn, empty, add] of parts) {
      const list = C.openLends(S, kind);
      const total = C.round2(list.reduce((a, o) => a + o.left, 0));
      h += '<div class="card"><div class="row"><h2 style="margin:0">' + title + '</h2><b>' + cur(total) + '</b></div>' +
        (list.length ? '<div class="list">' + list.map(o => '<div class="item" data-action="editTx" data-id="' + o.tx.id + '">' + glyph('transfer', '#f59e0b') + '<div class="tx"><b><bdi>' + esc(lendTitle(o.tx)) + '</bdi></b><span>' + esc(dateLabel(o.tx.date)) + ' · ' + esc(accName(o.tx.accountId)) +
          (o.repaid > 0 ? ' · ' + L('من ', 'of ') + fmt(o.tx.amount) : '') + (o.tx.note && o.tx.merchant ? ' · ' + esc(o.tx.note) : '') + '</span></div><div class="am">' + money(o.left) + '</div><button class="pill" data-action="repayLend" data-id="' + o.tx.id + '">' + btn + '</button></div>').join('') + '</div>'
          : '<div class="empty">' + empty + '</div>') +
        '<button class="btn-block" data-action="newLend" data-kind="' + kind + '">' + ic('plus', 'sm') + ' ' + add + '</button></div>';
    }
    return h;
  }

  // ----- calendar (inside the transactions screen) -----
  function calHTML() {
    const t = today();
    const cal = C.calendarDays(S, month, t);
    const wd = LANG === 'en' ? ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'] : ['سبت', 'أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'];
    const sel = calSel && C.ymOf(calSel) === month ? calSel : (C.ymOf(t) === month ? t : null);
    let h = monthNav() + '<div class="card"><div class="cal">' + wd.map(w => '<div class="wd">' + w + '</div>').join('');
    for (let i = 0; i < (cal.firstWeekday + 1) % 7; i++) h += '<button class="day empty-d" tabindex="-1" aria-hidden="true"></button>';
    for (const d of cal.days) {
      const kinds = Array.from(new Set(d.marks.map(m => m.kind)));
      h += '<button class="day' + (d.date === t ? ' today' : '') + (d.date === sel ? ' sel' : '') + '" data-action="calDay" data-id="' + d.date + '"><span class="dn">' + d.day + '</span>' +
        '<span class="sp">' + (d.spent > 0 ? short(d.spent) : '') + '</span><span class="mk">' + kinds.map(k => '<i class="mk-' + k + '"></i>').join('') + '</span></button>';
    }
    h += '</div><div class="legend"><span><i class="mk-inst"></i>' + L('أقساط', 'Instalments') + '</span><span><i class="mk-fixed"></i>' + L('ثابت', 'Fixed') + '</span><span><i class="mk-card"></i>' + L('سداد الكارت', 'Card due') + '</span><span><i class="mk-stmt"></i>' + L('قفل الكشف', 'Statement day') + '</span></div></div>';
    if (sel) {
      const day = cal.days.find(x => x.date === sel);
      const txs = newestFirst(S.txs.filter(x => x.date.slice(0, 10) === sel));
      const insts = C.instalmentEntries(S, month, t).filter(e => e.date.slice(0, 10) === sel);
      const mkText = m => m.kind === 'fixed' ? m.name + ' · ' + fmt(m.amount) + (m.done ? ' ✓' : '') : m.kind === 'inst' ? L('أقساط ', 'Instalments ') + fmt(m.amount) + (m.count > 1 ? ' (' + m.count + ')' : '') :
        m.kind === 'card' ? L('ميعاد سداد الكارت', 'Card payment due') + (m.amount != null ? ' · ' + fmt(m.amount) : '') : L('قفل كشف الكارت', 'Card statement closes');
      h += '<div class="card"><div class="row"><h2 style="margin:0">' + dayLabel(sel + 'T00:00') + '</h2><b>' + cur(day ? day.spent : 0) + '</b></div>' +
        (day && day.marks.length ? '<div class="small muted" style="margin-top:6px">' + day.marks.map(m => '<div>• ' + esc(mkText(m)) + '</div>').join('') + '</div>' : '') +
        ((txs.length || insts.length) ? '<div class="list">' + txs.map(txRow).join('') + insts.map(instRow).join('') + '</div>' : '<div class="empty">' + L('مفيش حركات في اليوم ده.', 'No transactions on this day.') + '</div>') + '</div>';
    }
    return h;
  }

  // ----- monthly payments (one list) -----
  function payHTML() {
    const t = today(), ym = C.ymOf(t);
    const still = C.stillToPay(S, ym, t);
    const fx = C.fixedStatus(S, ym, t).slice().sort((a, b) => (a.item.day || 99) - (b.item.day || 99));
    const cyc = still.cycle;
    let h = '<button class="back" data-action="tab" data-tab="home">' + (LANG === 'en' ? '‹ ' : '› ') + L('الرئيسية', 'Home') + '</button>';
    h += '<div class="card hero"><div class="muted">' + L('لسه هتدفع الشهر ده', 'Still to pay this month') + '</div><div class="hero-n">' + money(still.total) + ' <span class="hero-c">' + cu() + '</span></div>' +
      '<div class="muted small">' + C.monthLabel(ym) + '</div></div>';
    h += '<div class="card"><h2>' + L('المصاريف الثابتة', 'Fixed expenses') + '</h2><div class="list">' + (fx.length ? fx.map(s => {
      const f = s.item, late = s.overdue && !s.done;
      return '<div class="item">' + (s.done ? glyph('check', '#16a34a') : catIc(cat(f.cat))) + '<div class="tx"><b>' + esc(f.name) + '</b><span>' +
        (s.done ? L('اتدفع ', 'Paid ') + fmt(s.paid) : (late ? L('متأخر · ', 'Late · ') : '') + (f.day ? L('يوم ', 'Day ') + f.day + ' · ' : '') + L('حوالي ', 'about ') + fmt(f.amount + (f.fee || 0))) + '</span></div>' +
        (s.done ? '' : '<button class="pill" data-action="payFixed" data-id="' + f.id + '">' + L('سجّله', 'Record') + '</button>') +
        '<button class="pill" data-action="editFixed" data-id="' + f.id + '">' + ic('pencil', 'sm') + ' ' + L('تعديل', 'Edit') + '</button></div>';
    }).join('') : '<div class="empty">' + L('مفيش مصاريف ثابتة لسه.', 'No fixed expenses yet.') + '</div>') + '</div>' +
      '<button class="btn-block" data-action="editFixed" data-id="">' + ic('plus', 'sm') + ' ' + L('مصروف ثابت جديد', 'New fixed expense') + '</button></div>';
    const is = C.instSummary(S, t), due = C.instalmentsDueInMonth(S, ym);
    h += '<div class="card"><h2>' + L('الأقساط والكارت', 'Instalments & card') + '</h2><div class="list">' +
      '<div class="item" data-action="tab" data-tab="card">' + catIc(cat('inst')) + '<div class="tx"><b>' + L('أقساط الشهر', 'This month\'s instalments') + '</b><span>' + L('بتتحسب على الكارت يوم خصمها', 'Billed to the card on their day') + '</span></div><div class="am">' + cur(due) + '</div></div>' +
      (cyc && !cyc.needSetup ? '<div class="item" data-action="tab" data-tab="card">' + glyph('card', '#ef4444') + '<div class="tx"><b>' + L('سداد الكارت', 'Card payment') + '</b><span>' +
        (cyc.closed ? (cyc.paid ? L('اتدفع', 'Paid') : dateLabel(cyc.dueDate) + ' · ' + inDays(cyc.daysToDue)) : L('الكشف الجاي ', 'Next statement ') + dateLabel(cyc.dueDate)) + '</span></div><div class="am">' + cur(cyc.dueAmount) + '</div></div>' : '') + '</div>' +
      (is.count ? '<div class="muted small" style="margin-top:6px">' + L('باقي ', 'Remaining ') + is.monthsLeft + L(' شهور على الأقساط', ' months of instalments') + '</div>' : '') + '</div>';
    return h;
  }

  // ----- report -----
  // one line: the category that rose or fell most in percent
  function bigChangeHTML(b) {
    if (!b) return '';
    const up = b.pct > 0;
    return '<div class="item" data-action="catTxs" data-id="' + esc(b.id) + '" style="margin-top:8px">' + catIc(b.cat) + '<div class="tx"><b>' + L('أكبر تغيير: ', 'Biggest change: ') + esc(catName(b.cat)) + ' ' +
      (up ? L('زاد ', 'up ') : L('قلّ ', 'down ')) + Math.abs(b.pct) + '%</b><span>' + money(b.was) + L(' ← ', ' → ') + money(b.now) + (b.sameDay ? L(' · لحد نفس اليوم من الشهر اللي فات', ' · up to the same day last month') : '') + '</span></div></div>';
  }
  function reportHTML() {
    const t = today();
    const r = C.monthReport(S, month, t);
    const card = C.cardInfo(S, 'card', t);
    let h = monthNav();
    h += '<div class="card hero" style="padding:16px"><div class="muted">' + L('إجمالي المصروف', 'Total spent') + '</div><div class="hero-n">' + countN(r.total, 'rtot') + ' <span class="hero-c">' + cu() + '</span></div></div>';
    h += '<div class="rep-btns"><button data-action="goYear">' + ic('chart', 'sm') + ' ' + L('ملخص السنة', 'Year summary') + '</button><button data-action="monthPDF">' + ic('share', 'sm') + ' ' + L('شارك كـ PDF', 'Share as PDF') + '</button></div>';
    h += '<div class="card"><div class="kv"><span>' + L('المرتب اللي نزل', 'Salary received') + '</span><b>' + cur(r.salary) + '</b>' + (r.otherIncome ? '<span>' + L('فلوس تانية واصلة', 'Other money received') + '</span><b>' + cur(r.otherIncome) + '</b>' : '') +
      '<span>' + L('الشهر اللي فات', 'Last month') + '</span><b>' + cur(r.prevTotal) + '</b></div>' + bigChangeHTML(C.biggestChange(S, month, t)) + '</div>';
    if (month === C.ymOf(t)) {
      const al = C.categoryAlerts(S, month, t);
      if (al.length) h += '<div class="card"><h2>' + ic('alert', 'sm') + ' ' + L('أعلى من المعتاد', 'Higher than usual') + '</h2><div class="list">' + al.map(a => '<div class="item" data-action="catTxs" data-id="' + a.id + '">' + catIc(a.cat) + '<div class="tx"><b>' + esc(catName(a.cat)) + '</b><span>' + L('المعتاد حوالي ', 'Usually about ') + fmt(a.usual) + '</span></div><div class="am out">' + cur(a.current) + '</div></div>').join('') + '</div></div>';
    }
    const pos = r.byCat.filter(x => x.amount > 0);
    if (pos.length) {
      let acc0 = 0; const stops = [];
      const tot = pos.reduce((s, x) => s + x.amount, 0);
      pos.forEach(x => { const a = acc0 / tot * 100; acc0 += x.amount; const b = acc0 / tot * 100; stops.push(catColor(x.id) + ' ' + a.toFixed(2) + '% ' + b.toFixed(2) + '%'); });
      h += '<div class="card"><h2>' + L('أكبر البنود', 'Biggest categories') + '</h2><div class="pie" data-segs="' + esc(JSON.stringify(pieSegs(pos, tot))) + '" style="background:conic-gradient(' + stops.join(',') + ')"><div class="pie-lab" aria-live="polite"></div></div><div class="list">' +
        pos.map(x => '<div class="item" data-action="catTxs" data-id="' + x.id + '">' + catIc(x.cat) + '<div class="tx"><b>' + esc(catName(x.cat)) + '</b><span>' + x.pct + '%</span></div><div class="am">' + cur(x.amount) + '</div></div>').join('') + '</div></div>';
    } else h += '<div class="card empty">' + L('مفيش مصاريف في الشهر ده.', 'No spending this month.') + '</div>';
    h += trendHTML();
    const ft = r.total > 0 ? Math.round(r.fixedTotal / r.total * 100) : 0;
    h += '<div class="card"><h2>' + L('الثابت والمتغير', 'Fixed vs variable') + '</h2><div class="row"><span>' + L('ثابت', 'Fixed') + '</span><b>' + countN(r.fixedTotal, 'rfix') + ' <span class="small muted">' + cu() + '</span></b></div><div class="bar"><i style="width:' + ft + '%"></i></div>' +
      '<div class="row" style="margin-top:8px"><span>' + L('متغير', 'Variable') + '</span><b>' + countN(r.variableTotal, 'rvar') + ' <span class="small muted">' + cu() + '</span></b></div><div class="bar amber"><i style="width:' + (r.total > 0 ? 100 - ft : 0) + '%"></i></div></div>';
    const cmp = r.byCat.filter(x => x.amount || x.prev);
    h += '<div class="card"><h2>' + L('مقارنة بالشهر اللي فات', 'Compared with last month') + '</h2>' + (cmp.length ? '<table><tr><th>' + L('البند', 'Category') + '</th><th class="num">' + L('الشهر ده', 'This month') + '</th><th class="num">' + L('الفرق', 'Change') + '</th></tr>' + cmp.map(x => {
      const d = Math.round((x.amount - x.prev) * 100) / 100;
      return '<tr data-action="catTxs" data-id="' + x.id + '"><td>' + esc(catName(x.cat)) + '</td><td class="num">' + money(x.amount) + '</td><td class="num ' + (d > 0 ? 'out' : d < 0 ? 'in' : '') + '">' + money(Math.abs(d), '', d > 0 ? '+' : d < 0 ? '−' : '') + '</td></tr>';
    }).join('') + '</table>' : '<div class="empty">' + L('مفيش بيانات للمقارنة.', 'Nothing to compare.') + '</div>') + '</div>';
    h += '<div class="card"><h2>' + L('أكبر المتاجر', 'Top merchants') + '</h2>' + (r.topMerchants.length ? '<div class="list">' + r.topMerchants.map(m => '<div class="item"><div class="tx"><b><bdi>' + esc(m.name) + '</bdi></b></div><div class="am">' + cur(m.amount) + '</div></div>').join('') + '</div>' : '<div class="empty">' + L('لسه مفيش متاجر.', 'No merchants yet.') + '</div>') + '</div>';
    h += '<div class="card"><h2>' + L('الأقساط والكارت', 'Instalments & card') + '</h2><div class="kv"><span>' + L('أقساط اتحسبت الشهر ده', 'Instalments counted this month') + '</span><b>' + cur(r.instThisMonth) + '</b><span>' + L('أقساط الشهر كله', 'All instalments this month') + '</span><b>' + cur(r.instDueMonth) +
      '</b><span>' + L('الأقساط الباقية بعد الشهر ده', 'Instalments left after this month') + '</span><b>' + cur(r.instRemaining) + '</b>' + (card ? '<span>' + L('مديونية الكارت دلوقتي', 'Card debt now') + '</span><b>' + cur(card.debt) + '</b>' : '') + '</div></div>';
    h += goalCardHTML();
    h += '<div class="card"><h2>' + L('العربية', 'Car') + '</h2><div class="row"><span>' + L('إجمالي العربية', 'Car total') + '</span><b>' + cur(r.carTotal) + '</b></div>' + (r.carBySub.length ? '<div class="list">' + r.carBySub.map(c => '<div class="item"><div class="tx"><b>' + esc(subName(c.sub)) + '</b></div><div class="am">' + cur(c.amount) + '</div></div>').join('') + '</div>' : '<div class="muted small">' + L('مفيش مصاريف عربية الشهر ده.', 'No car spending this month.') + '</div>') + '</div>';
    h += '<div class="card"><h2>' + L('كل حساب', 'Each account') + '</h2><table><tr><th>' + L('الحساب', 'Account') + '</th><th class="num">' + L('دخل', 'In') + '</th><th class="num">' + L('خرج', 'Out') + '</th><th class="num">' + L('الرصيد آخر الشهر', 'End balance') + '</th></tr>' +
      r.accounts.map(a => '<tr><td>' + esc(accLabel(acc(a.id) || a)) + '</td><td class="num in">' + money(a.in) + '</td><td class="num out">' + money(a.out) + '</td><td class="num">' + (a.type === 'card' ? L('مديونية ', 'debt ') + money(Math.max(0, -a.end)) : money(a.end)) + '</td></tr>').join('') + '</table></div>';
    h += '<button class="btn-block" data-action="exportCSV">' + L('⬇️ تصدير الشهر لملف إكسل', '⬇️ Export the month to a spreadsheet') + '</button>';
    return h;
  }
  function trendHTML() {
    const tr = C.categoryTrend(S, month, 6, today());
    if (!tr.cats.length) return '';
    const top = tr.cats.slice(0, 6);
    if (trendCat !== 'all' && !tr.cats.some(c => c.id === trendCat)) trendCat = 'all';
    const sel = trendCat === 'all' ? null : tr.cats.find(c => c.id === trendCat);
    const max = Math.max(1, ...(sel ? sel.values : tr.totals));
    const bars = tr.months.map((ym, i) => {
      const val = sel ? sel.values[i] : tr.totals[i];
      let segs = '';
      if (sel) segs = '<i style="height:' + Math.round(val / max * 100) + 'px;background:' + catColor(sel.id) + '"></i>';
      else segs = tr.cats.filter(c => c.values[i] > 0).map(c => '<i style="height:' + Math.max(1, Math.round(c.values[i] / max * 100)) + 'px;background:' + catColor(c.id) + '"></i>').join('');
      const m = C.monthName(+ym.slice(5)); const lbl = LANG === 'en' ? m.slice(0, 3) : m;
      return '<div class="tb" data-tip="' + esc(C.monthLabel(ym) + ': ' + fmt(val) + ' ' + cu()) + '"><div class="tv">' + (val > 0 ? short(val) : '') + '</div><div class="stack">' + segs + '</div><div class="tl">' + esc(lbl) + '</div></div>';
    }).join('');
    return '<div class="card"><h2>' + L('آخر 6 شهور', 'Last 6 months') + '</h2><div class="chiprow"><button class="chip' + (trendCat === 'all' ? ' on' : '') + '" data-action="trendCat" data-id="all">' + L('الكل', 'All') + '</button>' +
      top.map(c => '<button class="chip' + (trendCat === c.id ? ' on' : '') + '" data-action="trendCat" data-id="' + esc(c.id) + '">' + esc(catName(c.cat)) + '</button>').join('') + '</div><div class="tbars">' + bars + '</div></div>';
  }
  function goalCardHTML() {
    const g = C.goalProgress(S, today());
    if (!g) return '';
    let h = '<div class="card"><h2>' + ic('flag', 'sm') + ' ' + L('هدف الادخار', 'Savings goal') + '</h2><div class="row"><b>' + cur(g.saved) + '</b><span class="muted">' + L('من ', 'of ') + cur(g.goal.amount) + '</span></div><div class="prog"><i style="width:' + g.pct + '%"></i></div>' +
      '<div class="muted small">' + (g.reached ? L('وصلت للهدف 🎉', 'Goal reached 🎉') : g.pct + '% · ' + L('باقي ', 'Remaining ') + fmt(g.remaining) + ' ' + cu()) + '</div>';
    if (!g.reached && g.goal.date) h += '<div class="muted small">' + (g.daysLeft > 0 ? L('لحد ', 'By ') + dateLabel(g.goal.date) + L('، محتاج تحوّش حوالي ', ', you need about ') + fmt(g.perMonth) + ' ' + cu() + L(' في الشهر', ' a month') : L('الميعاد عدّى (', 'The date has passed (') + dateLabel(g.goal.date) + ')') + '</div>';
    if (!g.accounts.length) h += '<div class="muted small">' + L('اختار الحسابات اللي بتحسب في الهدف من الإعدادات.', 'Choose the accounts that count in Settings.') + '</div>';
    return h + '</div>';
  }

  // ----- card & instalments -----
  // ----- the card page: the card itself, this month's two parts, what to pay, instalments, the card's activity -----
  // the bank and the last 4 digits come from the account saved on the phone
  const CARD_BRAND = { BM: ['بنك مصر', 'Banque Misr'], NBE: ['البنك الأهلي', 'NBE'], CIB: ['CIB', ''] };
  function cardFace(c) {
    const a = c.account, br = CARD_BRAND[a.bank];
    const d4 = String((a.cardDigits && a.cardDigits[0]) || (a.digits && a.digits[0]) || '').slice(-4);
    const nm = String(a.name || ''), visa = /visa/i.test(nm), tier = (nm.match(/platinum|signature|infinite|titanium|classic|gold|world/i) || [''])[0];
    const pct = c.limit ? Math.min(100, Math.round(c.debt / c.limit * 100)) : 0;
    const brand = br ? '<div class="bmc-brand">' + (BANK_LOGO[a.bank] ? '<img src="' + BANK_LOGO[a.bank] + '" alt="">' : '') + '<span><b>' + br[0] + '</b>' + (br[1] ? '<i>' + br[1] + '</i>' : '') + '</span></div>'
      : '<div class="bmc-brand"><span><b>' + esc(accLabel(a)) + '</b></span></div>';
    const kind = visa ? '<div class="bmc-visa"><b>VISA</b>' + (tier ? '<span>' + esc(tier.charAt(0).toUpperCase() + tier.slice(1).toLowerCase()) + '</span>' : '') + '</div>' : (br ? '<div class="bmc-visa"><span>' + esc(accLabel(a)) + '</span></div>' : '');
    return '<div class="bmc"><div class="bmc-top">' + brand + '<div><div class="bmc-kind">' + L('ائتمان', 'Credit') + '</div>' + (d4 ? '<div class="bmc-dig"><bdi dir="ltr">•••• ' + esc(d4) + '</bdi></div>' : '') + '</div></div>' +
      '<div class="bmc-band"><svg viewBox="0 0 340 70" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="#fff" stroke="#fff" opacity=".07"><rect x="8" y="14" width="10" height="46" rx="2"/><circle cx="56" cy="22" r="7" fill="none" stroke-width="4"/><rect x="54" y="28" width="4" height="32"/><rect x="47" y="32" width="18" height="4"/><path d="M80 60 Q92 8 104 60Z"/><rect x="116" y="40" width="24" height="20" rx="3"/><rect x="126" y="18" width="4" height="22"/><path d="M152 60 L164 16 L176 60Z"/><ellipse cx="200" cy="38" rx="13" ry="8" fill="none" stroke-width="4"/><circle cx="200" cy="38" r="3"/><rect x="224" y="10" width="6" height="50"/><rect x="234" y="20" width="6" height="40"/><rect x="260" y="14" width="10" height="46" rx="2"/><circle cx="308" cy="22" r="7" fill="none" stroke-width="4"/><rect x="306" y="28" width="4" height="32"/><rect x="299" y="32" width="18" height="4"/></g></svg></div>' +
      '<div class="bmc-mid"><div><div class="lab">' + L('إجمالي مديونية الكارت', 'Total card debt') + '</div><div class="amt">' + cu() + ' ' + countN(c.debt, 'cdebt') + '</div></div>' + kind + '</div>' +
      (c.limit ? '<div class="bmc-use"><div class="bmc-bar"><i data-p="' + pct + '" class="' + (pct >= 70 ? 'hi' : '') + '" style="width:' + pct + '%"></i></div>' +
        '<div class="row2"><span>' + L('مستخدم ' + pct + '% من ' + money(c.limit), pct + '% of ' + money(c.limit) + ' used') + '</span><span>' + (c.available < 0 ? L('فوق الحد بـ ', 'Over the limit by ') + countN(-c.available, 'cavail') : L('المتاح ', 'Available ') + countN(c.available, 'cavail')) + '</span></div></div>'
        : '<div class="bmc-use"><button class="bmc-set" data-action="editAccount" data-id="' + a.id + '">' + L('اكتب الحد الائتماني', 'Set the credit limit') + '</button></div>') + '</div>';
  }
  function cardHTML() {
    const t = today();
    const c = C.cardInfo(S, 'card', t);
    if (!c) return '<div class="card empty">' + L('مفيش كارت.', 'No card.') + '</div>';
    const a = c.account, cyc = C.cardCycle(S, t), parts = C.cardCycleParts(S, t);
    let h = '<div class="ttl"><button class="back" data-action="tab" data-tab="home">' + ic('chevron', 'sm') + ' ' + L('الرئيسية', 'Home') + '</button><button class="set" data-action="editAccount" data-id="' + a.id + '" aria-label="' + L('إعدادات الكارت', 'Card settings') + '">' + ic('sliders', 'sm') + '</button></div>';
    h += cardFace(c);
    if (!cyc || cyc.needSetup || !parts) {
      h += '<div class="banner info"><span>' + L('حدّد يوم قفل كشف الكارت ويوم السداد علشان أحسب المستحق وأقسّم المشتريات على الكشوف.', 'Set the card statement day and due day so I can work out what is due and split purchases between statements.') + '</span><button data-action="editAccount" data-id="' + a.id + '">' + L('حدّد', 'Set') + '</button></div>';
      h += '<div class="btns"><button class="btn-main" data-action="payCard">' + ic('check', 'sm') + ' ' + L('دفعت الكارت', 'I paid the card') + '</button></div>';
    } else {
      const end = parts.to, monthEnd = Number(end.slice(8, 10)) === C.daysInMonth(Number(end.slice(0, 4)), Number(end.slice(5, 7)));
      const when = cyc.closed ? L('الكشف اللي قفل', 'Closed statement') : monthEnd ? L('الشهر ده', 'This month') : L('الكشف الحالي', 'This statement');
      const pur = Math.max(0, parts.purchases), ins = parts.instalments;
      h += '<div class="tiles"><div class="tile"><div class="tile-top"><span class="tile-ic pc">' + ic('card', 'sm') + '</span><span>' + L('المشتريات', 'Purchases') + '</span></div><div class="tile-n">' + countN(pur, 'cpur') + ' <span class="hero-c">' + cu() + '</span></div><div class="tile-sub">' + when + '</div></div>' +
        '<div class="tile"><div class="tile-top"><span class="tile-ic ic2">' + ic('inst', 'sm') + '</span><span>' + L('الأقساط', 'Instalments') + '</span></div><div class="tile-n">' + countN(ins, 'cins') + ' <span class="hero-c">' + cu() + '</span></div><div class="tile-sub">' + when + '</div></div></div>';
      const lab = cyc.closed ? (cyc.paid ? L('الكشف اتدفع', 'Statement paid') : L('مطلوب تدفعه', 'Due now')) : monthEnd ? L('المستحق الشهر ده', 'Due this month') : L('المستحق في الكشف الجاي', 'Due on the next statement');
      const smsTotal = cyc.source === 'sms' ? C.round2(a.statementTotal) : null;
      const paidPart = cyc.dueAmount > 0.005 ? C.round2((smsTotal != null ? smsTotal : parts.total) - cyc.dueAmount) : 0;
      const sub = cyc.paid ? L('اتدفع ✓', 'Paid ✓') : (cyc.overdue ? L('كان ميعاده ', 'Was due ') + dateLabel(cyc.dueDate) + L(' (عدّى)', ' (overdue)') : L('ادفع قبل ', 'Pay by ') + dateLabel(cyc.dueDate) + (cyc.closed ? ' · ' + inDays(cyc.daysToDue) : '')) +
        (paidPart > 0.005 && !cyc.paid ? SEP() + L('دفعت ', 'paid ') + money(paidPart) : '') + (smsTotal != null ? SEP() + L('الكشف ', 'statement ') + money(smsTotal) + L(' من الرسالة', ' from the SMS') : '') +
        (smsTotal != null && c.minDue > 0 && !c.minPaid && !cyc.paid ? SEP() + L('الحد الأدنى ', 'minimum ') + money(c.minDue) : '');
      h += '<section class="card"><div class="due-card"><div><div class="lab">' + lab + '</div><div class="n">' + countN(cyc.dueAmount, 'cdue') + ' <span class="hero-c">' + cu() + '</span></div><div class="when">' + sub + '</div></div>' +
        '<button class="btn-main" data-action="payCard">' + ic('check', 'sm') + ' ' + L('دفعت الكارت', 'I paid the card') + '</button></div>';
      if (pur + ins > 0.005) {
        const pp = Math.round(pur / (pur + ins) * 100);
        h += '<div class="due-split">' + (pur > 0.005 ? '<i class="sp-pc" data-tip="' + esc(L('مشتريات ', 'Purchases ') + fmt(pur) + ' ' + cu()) + '" style="flex:' + pur + '"></i>' : '') + (ins > 0.005 ? '<i class="sp-ic" data-tip="' + esc(L('أقساط ', 'Instalments ') + fmt(ins) + ' ' + cu()) + '" style="flex:' + ins + '"></i>' : '') + '</div>' +
          '<div class="due-key"><span class="k-pc">' + L('المشتريات ', 'Purchases ') + pp + '%</span><span class="k-ic">' + L('الأقساط ', 'Instalments ') + (100 - pp) + '%</span></div>';
      }
      if (cyc.closed && cyc.unbilled > 0.005) h += '<div class="due-next">' + L('الكشف الجاي لحد دلوقتي ', 'Next statement so far ') + money(cyc.unbilled) + ' ' + cu() + '</div>';
      if (a.lastStatementNote === '__paste__' && smsTotal == null && cyc.closed && !cyc.paid) h += '<div class="due-next">' + L('لما توصلك رسالة الكشف الجديد الصقها علشان الرقم يبقى زي البنك.', 'When the new statement SMS arrives, paste it so the number matches the bank.') + '</div>';
      h += '</section>';
      if (cyc.partial && S.settings.partialOk !== cyc.period) h += '<div class="warn">' + L('الفترة دي فيها مشتريات من قبل ما تبدأ المتابعة، فالرقم ممكن يطلع أقل من الحقيقي. الصق رسالة الكشف علشان يبقى مظبوط.', 'This period includes purchases from before tracking began, so the number may be lower than the real one. Paste the statement SMS to make it exact.') +
        '<div class="btns" style="margin-top:8px"><button data-action="partialOk" data-id="' + esc(cyc.period) + '">' + L('الرقم صح', 'The number is correct') + '</button></div></div>';
    }
    const plans = (S.instalments || []).map(p => ({ p, s: C.instalmentStatus(p, t) }));
    const active = plans.filter(x => x.s.left > 0).sort((x, y) => x.s.left - y.s.left), done = plans.filter(x => x.s.left === 0);
    h += '<div class="sec-head"><h2>' + L('الأقساط', 'Instalments') + '</h2><button class="btn-ghost" data-action="newInst">' + ic('plus', 'sm') + ' ' + L('جديد', 'New') + '</button></div>';
    h += active.length ? '<div class="card list">' + active.map(x => instPlanRow(x.p, x.s)).join('') + '</div>' : '<div class="card empty">' + L('مفيش أقساط.', 'No instalments.') + '</div>';
    if (done.length) h += '<details class="card sec" data-sec="plansDone"' + (openSecs.has('plansDone') ? ' open' : '') + '><summary><h2>' + L('أقساط خلصت (', 'Finished (') + done.length + ')</h2></summary><div class="list">' + done.map(x => instPlanRow(x.p, x.s)).join('') + '</div></details>';
    const ym = C.ymOf(t);
    const rows = newestFirst(S.txs.filter(x => C.ymOf(x.date) === ym && (x.accountId === a.id || x.toAccountId === a.id)).map(x => ({ tx: x, date: x.date })), r => r.tx);
    h += '<div class="sec-head"><h2>' + L('حركة الكارت', 'Card activity') + '</h2><span class="muted">' + L('الشهر ده', 'This month') + '</span></div>';
    h += rows.length ? groupedRows(rows) : '<div class="card empty">' + L('مفيش حركة على الكارت الشهر ده.', 'No card activity this month.') + '</div>';
    return h;
  }
  // the usage bar on the card fills from empty the first time the page opens
  function afterCard(v) {
    runCounts(v);
    const bar = $('.bmc-bar i', v);
    if (bar && window.requestAnimationFrame && !reduceMotion() && !shownNums.__cbar) { shownNums.__cbar = 1; const w = bar.style.width; bar.style.width = '0'; requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = w; })); }
  }
  function instPlanRow(p, s) {
    return '<div class="item" data-action="editInst" data-id="' + p.id + '">' + catIc(cat('inst')) + '<div class="tx"><b><bdi>' + esc(p.merchant) + '</bdi></b><span>' +
      (s.left ? L('باقي ' + s.left + SEP() + 'آخر قسط ', s.left + ' left' + SEP() + 'ends ') + C.monthLabel(s.lastYm) : L('خلص', 'done') + SEP() + L('دفعت ', 'paid ') + s.paid + L(' من ', ' of ') + p.count) + '</span></div><div class="am">' + money(p.monthly) + '</div></div>';
  }

  function catChipHTML(c, action, on) {
    const col = catColor(c.id);
    return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-action="' + action + '" data-id="' + esc(c.id) + '" style="--c:' + col + ';--tint:' + tint(col, isDark() ? 0.22 : 0.14) + '"><span class="cdot">' +
      (ICONS[c.id] ? ic(c.id, 'sm') : esc(c.icon || '•')) + '</span>' + esc(catName(c)) + '</button>';
  }

  // ----- settings -----
  function settingsHTML() {
    const edit = '<span class="pill">' + ic('pencil', 'sm') + ' ' + L('تعديل', 'Edit') + '</span>';
    const st = S.settings;
    let h = sec('accounts', '<h2>' + L('الحسابات', 'Accounts') + '</h2>', '<p class="muted small">' + L('اكتب آخر ٤ أرقام من كل حساب وكارت، علشان التطبيق يعرف الرسالة جاية من أنهي حساب.', 'Enter the last 4 digits of each account and card so the app knows which account a message came from.') + '</p><div class="list">' +
      S.accounts.map(a => '<div class="item" data-action="editAccount" data-id="' + a.id + '">' + acctBadge(a) + '<div class="tx"><b>' + esc(accLabel(a)) + '</b><span class="ltr">' +
        esc([a.digits.join(', '), a.cardDigits.length ? L('كارت ', 'card ') + a.cardDigits.join(', ') : ''].filter(Boolean).join(' · ') || '—') + '</span></div>' + edit + '</div>').join('') + '</div>' +
      '<button class="btn-block" data-action="openSetup">' + L('الأرصدة الافتتاحية', 'Opening balances') + '</button>');
    h += sec('look', '<h2>' + L('المظهر واللغة', 'Appearance & language') + '</h2>', '<label class="f">' + L('الشكل', 'Mode') + '</label><div class="seg">' +
      [['auto', L('تلقائي', 'Auto')], ['light', L('فاتح', 'Light')], ['dark', L('غامق', 'Dark')]].map(x => '<button data-action="setTheme" data-id="' + x[0] + '" class="' + (st.theme === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
      '<label class="f">' + L('اللون الرئيسي', 'Main colour') + '</label><div class="swatches">' + Object.keys(ACCENTS).map(k => '<button class="sw' + (st.accent === k ? ' on' : '') + '" style="--sw:' + ACCENTS[k].sw + '" data-action="setAccent" data-id="' + k + '" aria-label="' + ACCENTS[k].name[LANG === 'en' ? 1 : 0] + '"></button>').join('') + '</div>' +
      '<label class="f">' + L('اللغة', 'Language') + '</label><div class="seg"><button data-action="setLang" data-id="ar" class="' + (LANG === 'ar' ? 'on' : '') + '">عربي</button><button data-action="setLang" data-id="en" class="' + (LANG === 'en' ? 'on' : '') + '">English</button></div>');
    h += sec('general', '<h2>' + L('عام', 'General') + '</h2>', '<label class="f">' + L('اسمك الأول في التحويلات، بالعربي والإنجليزي وبينهم فاصلة (أي تحويل لاسم بيبدأ بيه يتقترح إنه داخلي)', 'Your first name in transfers, in Arabic and English separated by a comma (a transfer to a name starting with it is suggested as internal)') + '</label><input id="setName" placeholder="' + L('مثال: أحمد, AHMED', 'e.g. Ahmed, أحمد') + '" value="' + esc(st.namePrefix) + '">' +
      '<label class="f">' + L('الحساب الافتراضي للكتابة السريعة', 'Default account for quick entry') + '</label><select id="setQuick">' + S.accounts.map(a => '<option value="' + a.id + '"' + (a.id === st.quickAccount ? ' selected' : '') + '>' + esc(accLabel(a)) + '</option>').join('') + '</select>' +
      '<label class="f">' + L('بداية المتابعة (الأقساط بتتحسب من اليوم ده)', 'Tracking start (instalments count from this day)') + '</label><input id="setStart" type="date" value="' + esc(S.trackingStart) + '">' +
      '<label class="f">' + L('رسوم InstaPay: النسبة % والحد الأدنى والحد الأقصى (بالجنيه)', 'InstaPay fee: rate %, minimum and maximum (EGP)') + '</label><div class="grid2"><div><input id="setFeeRate" inputmode="decimal" value="' + esc(C.feeCfg(st).rate) + '"></div><div><input id="setFeeMin" inputmode="decimal" value="' + esc(C.feeCfg(st).min) + '"></div></div><input id="setFeeMax" inputmode="decimal" value="' + esc(C.feeCfg(st).max) + '">' +
      '<label class="f">' + L('رسوم الشراء بعملة أجنبية على الكارت %', 'Foreign-currency fee on the card %') + '</label><input id="setFxRate" inputmode="decimal" value="' + esc(C.feeCfg(st).fx) + '">' +
      '<button class="btn-main btn-block" data-action="saveGeneral">' + L('حفظ', 'Save') + '</button>');
    const g = st.goal || {};
    h += sec('goal', '<h2>' + L('هدف الادخار', 'Savings goal') + '</h2>', '<p class="muted small">' + L('اختار الحسابات اللي بتتحسب في الهدف. التقدم بيتحسب من رصيدها بس، ومن غير مديونية الكارت.', 'Choose the accounts that count toward the goal. Progress uses only their balance, never the card debt.') + '</p>' +
      '<label class="f">' + L('المبلغ المطلوب', 'Target amount') + '</label><input id="gAmount" inputmode="decimal" value="' + esc(g.amount || '') + '" placeholder="0">' +
      '<label class="f">' + L('التاريخ المطلوب', 'Target date') + '</label><input id="gDate" type="date" value="' + esc(g.date || '') + '">' +
      '<label class="f">' + L('الحسابات اللي بتتحسب', 'Accounts that count') + '</label>' + S.accounts.filter(a => a.type !== 'card').map(a => '<label class="check"><input type="checkbox" data-gacc="' + a.id + '"' + ((g.accounts || []).includes(a.id) ? ' checked' : '') + '><span>' + esc(accLabel(a)) + '</span></label>').join('') +
      '<div class="btns"><button class="btn-main" data-action="saveGoal">' + L('حفظ', 'Save') + '</button>' + (st.goal ? '<button class="btn-red" data-action="clearGoal">' + L('مسح الهدف', 'Remove goal') + '</button>' : '') + '</div>');
    h += sec('fixed', '<h2>' + L('المصاريف الثابتة', 'Fixed expenses') + '</h2>', '<p class="muted small">' + L('كل المصاريف الثابتة في قايمة واحدة هي مدفوعات الشهر، منها بتسجّل وبتعدّل.', 'All fixed expenses live in one list, this month\'s payments. Record and edit them there.') + '</p><button class="btn-main btn-block" data-action="openPay">' + ic('calendar', 'sm') + ' ' + L('افتح مدفوعات الشهر', 'Open this month\'s payments') + '</button>');
    h += sec('cats', '<h2>' + L('البنود', 'Categories') + '</h2>', '<div class="list">' + S.categories.map(c => '<div class="item" data-action="editCat" data-id="' + c.id + '">' + catIc(c) + '<div class="tx"><b>' + esc(catName(c)) + '</b><span>' + (c.type === 'fixed' ? L('ثابت', 'Fixed') : L('متغير', 'Variable')) + '</span></div>' + edit + '</div>').join('') +
      '</div><button class="btn-block" data-action="editCat" data-id="">' + ic('plus', 'sm') + ' ' + L('بند جديد', 'New category') + '</button>');
    const words = Object.keys(S.words);
    h += '<details class="card sec" data-sec="memory"' + (openSecs.has('memory') ? ' open' : '') + '><summary><h2>' + L('اللي التطبيق اتعلمه', 'What the app learned') + '</h2></summary><details><summary>' + L('الكلمات اللي اتعلمها التطبيق (', 'Words learned (') + words.length + ')</summary>' + (words.length ? '<div class="list">' + words.map(w => '<div class="item"><div class="tx"><b>' + esc(w) + '</b><span>' + esc(catName(cat(S.words[w].cat)) + (S.words[w].sub ? SEP() + subName(S.words[w].sub) : '')) + '</span></div><button class="btn-ghost" data-action="delWord" data-id="' + esc(w) + '">' + L('مسح', 'Delete') + '</button></div>').join('') + '</div>' : '<div class="muted small">' + L('لسه مفيش.', 'Nothing yet.') + '</div>') + '</details>';
    const ms = Object.keys(S.merchants);
    h += '<details><summary>' + L('ذاكرة المتاجر (', 'Merchant memory (') + ms.length + ')</summary><div class="list">' + ms.map(m => '<div class="item"><div class="tx"><b class="ltr">' + esc(m) + '</b><span>' + esc(catName(cat(S.merchants[m].cat)) + (S.merchants[m].sub ? SEP() + subName(S.merchants[m].sub) : '')) + '</span></div><button class="btn-ghost" data-action="delMerchant" data-id="' + esc(m) + '">' + L('مسح', 'Delete') + '</button></div>').join('') + '</div></details>';
    h += '<details><summary>' + L('الأزرار السريعة المخفية (', 'Hidden quick buttons (') + (st.hiddenQuick || []).length + ')</summary>' + ((st.hiddenQuick || []).length ? '<button class="btn-block" data-action="unhideQuick">' + L('رجّعها كلها', 'Show them all again') + '</button>' : '<div class="muted small">' + L('مفيش.', 'None.') + '</div>') + '</details></details>';
    h += sec('notify', '<h2>' + L('الإشعارات', 'Notifications') + '</h2>', notifyHTML());
    if (!ncfg().server) setTimeout(() => nAutoServer(), 0);
    h += sec('backup', '<h2>' + L('النسخة الاحتياطية', 'Backup') + '</h2>', '<p class="muted small">' + L('مسح بيانات سفاري ممكن يمسح التطبيق، فاعمل نسخة كل أسبوع واحفظها في الملفات. آخر نسخة: ', 'Clearing Safari data can erase the app, so back up every week and save it in Files. Last backup: ') + esc(st.lastBackup ? dateLabel(st.lastBackup) : L('مفيش', 'none')) + '</p>' +
      '<div class="btns"><button class="btn-main" data-action="backup">' + L('اعمل نسخة', 'Back up') + '</button><button data-action="restore">' + L('رجّع نسخة', 'Restore') + '</button></div><input type="file" id="restoreFile" accept="application/json,.json" hidden>' +
      '<button class="btn-block" data-action="importSetup">' + L('📥 فتح ملف بياناتك (الأقساط والثابت)', '📥 Open your data file (instalments and fixed)') + '</button><input type="file" id="setupFile" accept="application/json,.json" hidden>' +
      '<button class="btn-block" data-action="exportXLSX">' + L('⬇️ كل الحركات في ملف Excel', '⬇️ All entries to an Excel file') + '</button>' +
      '<button class="btn-block" data-action="exportCSV">' + L('⬇️ تصدير الشهر الحالي لإكسل', '⬇️ Export this month to a spreadsheet') + '</button>' + cloudHTML());
    const fidOk = !!(window.PublicKeyCredential && navigator.credentials);
    h += sec('lock', '<h2>' + L('القفل', 'Lock') + '</h2>', '<p class="muted small">' + (st.pinHash ? L('القفل شغال.', 'The lock is on.') : L('القفل مش شغال.', 'The lock is off.')) + L(' القفل بيمنع حد يفتح التطبيق من موبايلك، بس البيانات نفسها مش متشفرة.', ' It stops others opening the app on your phone, but the data itself is not encrypted.') + '</p><div class="btns"><button data-action="setPin">' + (st.pinHash ? L('غيّر الرقم السري', 'Change PIN') : L('شغّل القفل', 'Turn on the lock')) + '</button>' + (st.pinHash ? '<button class="btn-red" data-action="removePin">' + L('شيل القفل', 'Remove the lock') + '</button>' : '') + '</div>' +
      (st.pinHash ? '<label class="f">' + L('اقفل التطبيق لو سبته أكتر من', 'Lock the app when away for more than') + '</label><div class="seg">' +
        [[0, L('على طول', 'Always')], [1, L('دقيقة', '1 min')], [5, L('5 دقايق', '5 min')], [15, L('15 دقيقة', '15 min')]].map(x => '<button data-action="setLockAfter" data-id="' + x[0] + '" class="' + (Number(st.lockAfter == null ? 1 : st.lockAfter) === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' : '') +
      (st.pinHash ? '<hr><div class="row"><span>' + ic('faceid', 'sm') + ' Face ID</span><b>' + (st.faceId ? L('شغّال', 'On') : L('مش شغّال', 'Off')) + '</b></div><p class="muted small">' + L('Face ID بيفتح التطبيق بدل الرقم، والرقم السري بيفضل شغال دايماً كاحتياطي.', 'Face ID opens the app instead of the PIN. The PIN always keeps working as a backup.') + '</p>' +
        (st.faceId ? '<button class="btn-red btn-block" data-action="removeFace">' + L('شيل Face ID', 'Remove Face ID') + '</button>' : (fidOk ? '<button class="btn-block" data-action="addFace">' + L('شغّل Face ID', 'Turn on Face ID') + '</button>' : '<p class="muted small">' + L('المتصفح ده مبيدعمش Face ID.', 'This browser does not support Face ID.') + '</p>')) : '<p class="muted small">' + L('شغّل القفل بالرقم السري الأول علشان تقدر تضيف Face ID.', 'Turn on the PIN lock first to add Face ID.') + '</p>'));
    h += sec('danger', '<h2>' + L('مسح البيانات', 'Erase data') + '</h2>', '<button class="btn-red btn-block" data-action="resetAll">' + L('مسح كل البيانات', 'Erase all data') + '</button>');
    h += '<p class="muted small" style="text-align:center">' + L('مصاريفي · رقم الإصدار ', 'Masarefy · version ') + '<bdi dir="ltr">' + esc(C.APP_VERSION) + '</bdi>' + L(' · كل البيانات على موبايلك بس', ' · all data stays on your phone') + '</p>';
    return h;
  }

  // ---------- quick text ----------
  function quickAccount() { const sel = $('#quickAcc'); return sel ? sel.value : (S.settings.quickAccount || 'cash'); }
  function resolveHint(hint) {
    if (!hint) return null;
    if (hint === 'cash') return 'cash';
    if (hint === 'card') return 'card';
    const list = S.accounts.filter(a => a.bank === hint && a.type === 'bank');
    return list.length === 1 ? list[0].id : null;
  }
  function onQuickSubmit(e) {
    e.preventDefault();
    const input = $('#quick');
    const text = input.value.trim();
    if (!text) return;
    const p = C.parseQuick(text, S.words);
    if (!(p.amount > 0)) { pendingQuick = { type: 'expense', amount: null }; refreshQuick(); return; }
    const hinted = resolveHint(p.hint);
    if (p.type === 'withdraw') {
      const from = hinted && acc(hinted) && acc(hinted).type === 'bank' ? hinted : null;
      if (from) { doWithdraw(from, p.amount); input.value = ''; return; }
      pendingQuick = p; refreshQuick(); return;
    }
    if (p.type === 'salary' || p.type === 'income') {
      if (hinted && hinted !== 'card') { saveQuickIncome(p, hinted); input.value = ''; return; }
      pendingQuick = p; refreshQuick(); return;
    }
    p.accountId = hinted || quickAccount();
    if (p.cat) { saveQuickExpense(p); input.value = ''; return; }
    pendingQuick = p; refreshQuick();
  }
  function refreshQuick() {
    const el = $('#quickArea'); if (!el) return;
    el.innerHTML = quickAreaHTML();
    // in the add sheet the keyboard would hide the chips: close it and show them
    if (pendingQuick) { const q = $('#quick'); if (q) q.blur(); setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 250); }
  }
  function addTx(tx) {
    tx.id = tx.id || C.uid();
    tx.amount = C.round2(tx.amount);
    if (tx.fee) tx.fee = C.round2(tx.fee);
    S.txs.push(tx);
    if (tx.type !== 'adjust') S.settings.notify = Object.assign({}, S.settings.notify, { logged: today() });
    return tx;
  }
  function removeTx(id, keepRepays) { S.txs = C.removeTxAndFees(S.txs, id, keepRepays); }
  function paidFixedText(fp) {
    const paid = fmt(fp.tx.amount + (fp.tx.fee || 0));
    return L('شكلها نفس المصروف الثابت "' + fp.item.name + '" اللي اتسجل يوم ' + dateLabel(fp.tx.date) + ' بمبلغ ' + paid + '. لو سجلتها هتتحسب مرتين.',
      'This looks like the fixed expense "' + fp.item.name + '", already recorded on ' + dateLabel(fp.tx.date) + ' for ' + paid + '. Recording it would count it twice.');
  }
  // quick entries: ask first when the matching fixed expense was already paid this month
  async function skipPaidFixed(tx) {
    const fp = tx.fixedId ? null : C.paidFixed(S, tx);
    return !!fp && await ask(paidFixedText(fp), L('متسجلهاش', 'Do not record'), L('سجّلها برضه', 'Record anyway'));
  }
  // adds a quick expense with its automatic fee: inside a fixed expense, or as a separate bank fee
  function addQuickTx(tx, name) {
    const fee = C.draftFee(S, Object.assign({}, tx, { merchant: name }));
    if (tx.fixedId && fee > 0) tx.fee = fee;
    addTx(tx);
    if (!tx.fixedId && fee > 0) addTx(C.makeFeeTx(tx, fee, tx.accountId));
    return fee > 0 ? L(' + رسوم ', ' + fee ') + fmt(fee) : '';
  }
  async function saveQuickExpense(p) {
    const tx = { type: p.type === 'refund' ? 'refund' : 'expense', amount: p.amount, accountId: p.accountId, cat: p.cat, sub: p.cat === 'car' ? (p.sub || null) : null,
      merchant: '', note: p.label || '', date: nowKey(), source: 'quick' };
    if (tx.type === 'expense') {
      tx.label = p.label; const f = C.suggestFixed(S, tx); if (f) tx.fixedId = f;
      const skip = await skipPaidFixed(tx); delete tx.label;
      if (skip) { pendingQuick = null; closeQuickSheet(); render(); toast(L('تمام، متسجلتش', 'OK, not recorded')); return; }
    }
    const feeMsg = addQuickTx(tx, p.label);
    const wordsBefore = JSON.stringify(S.words);
    if (p.label && p.learn) Object.assign(S.words, C.learnWords(p.label, p.cat, tx.sub));
    save(); pendingQuick = null;
    const msg = (tx.type === 'refund' ? L('مرتجع ', 'Refund ') : '') + (p.label || catName(cat(p.cat))) + ' ' + fmt(p.amount) + feeMsg + L(' على ', ' on ') + catName(cat(p.cat)) + (tx.sub ? SEP() + subName(tx.sub) : '') + L(' من ', ' from ') + accName(tx.accountId);
    closeQuickSheet(); render();
    saved(msg, L('تراجع', 'Undo'), () => { removeTx(tx.id); S.words = JSON.parse(wordsBefore); save(); render(); }, { label: L('ضيف المتجر', 'Add merchant'), fn: () => openQuickMerchant(tx.id) });
  }
  // the merchant of a quick expense, added after saving (same transaction)
  function openQuickMerchant(id) {
    if (!S.txs.some(t => t.id === id)) return;
    openSheet('<h2>' + L('ضيف المتجر', 'Add merchant') + '</h2><label class="f">' + L('اسم المتجر', 'Merchant') + '</label><input id="fQMerchant" style="unicode-bidi:plaintext">' +
      '<div class="btns"><button class="btn-main" data-action="saveQMerchant" data-id="' + esc(id) + '">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>');
    const f = $('#fQMerchant'); if (f) f.focus();
  }
  function saveQMerchant(id) {
    const tx = S.txs.find(t => t.id === id);
    const name = (($('#fQMerchant') || {}).value || '').trim();
    if (!tx) { closeSheet(); toast(L('الحركة مبقتش موجودة', 'The transaction no longer exists')); return; }
    if (!name) { toast(L('اكتب اسم المتجر', 'Enter the merchant')); return; }
    tx.merchant = name;
    let feeMsg = '';
    if (tx.type === 'expense' && !tx.fixedId && !(tx.fee > 0) && !S.txs.some(t => t.feeOf === tx.id)) {
      const f = C.draftFee(S, tx); if (f > 0) { addTx(C.makeFeeTx(tx, f, tx.accountId)); feeMsg = L(' + رسوم ', ' + fee ') + fmt(f); }
    }
    const key = C.normMerchant(name);
    if (tx.cat && key && key.length >= 3) S.merchants[key] = { cat: tx.cat, sub: tx.sub || null };
    save(); closeSheet(); render(); done(L('اتضاف المتجر', 'Merchant added') + feeMsg);
  }
  function saveQuickIncome(p, accId) {
    const tx = addTx({ type: 'income', incomeKind: p.type === 'salary' ? 'salary' : 'other', amount: p.amount, accountId: accId, merchant: p.type === 'salary' ? '' : (p.label || ''), note: p.label || '', date: nowKey(), source: 'quick' });
    save(); pendingQuick = null; closeQuickSheet(); render();
    saved((p.type === 'salary' ? L('المرتب ', 'Salary ') : L('فلوس واصلة ', 'Money received ')) + fmt(p.amount) + L(' في ', ' in ') + accName(accId), L('تراجع', 'Undo'), () => { removeTx(tx.id); save(); render(); });
  }
  function doWithdraw(from, amount, fee) {
    const tx = addTx({ type: 'transfer', amount, accountId: from, toAccountId: 'cash', note: L('سحب كاش', 'Cash withdrawal'), date: nowKey(), source: 'quick' });
    if (fee > 0) addTx(C.makeFeeTx(tx, fee, from));
    if (acc(from) && acc(from).type === 'bank') S.settings.withdrawAccount = from;
    save(); pendingQuick = null; closeQuickSheet(); render();
    saved(L('سحبت ', 'Withdrew ') + fmt(amount) + L(' من ', ' from ') + accName(from) + L('. الكاش دلوقتي ', '. Cash is now ') + fmt(C.balances(S).cash), L('تراجع', 'Undo'), () => { removeTx(tx.id); save(); render(); });
  }

  // ---------- quick buttons (worked out from the user's own history) ----------
  function quickBtn(key) { return C.quickButtons(S, today(), 50).find(b => b.key === key) || null; }
  async function logQuickButton(b, amount) {
    if (!(amount > 0) || !acc(b.accountId)) { toast(L('اكتب المبلغ', 'Enter the amount')); return; }
    const tx = { type: 'expense', amount, accountId: b.accountId, cat: b.cat, sub: b.cat === 'car' ? (b.sub || null) : null, merchant: b.merchant, note: b.note, date: nowKey(), source: 'quick' };
    const f = C.suggestFixed(S, tx); if (f) tx.fixedId = f;
    if (await skipPaidFixed(tx)) { closeSheet(); toast(L('تمام، متسجلتش', 'OK, not recorded')); return; }
    const feeMsg = addQuickTx(tx, b.merchant || b.note); save(); closeSheet(); render();
    saved((b.label || catName(cat(b.cat))) + ' ' + fmt(amount) + feeMsg + L(' على ', ' on ') + catName(cat(b.cat)) + L(' من ', ' from ') + accName(tx.accountId), L('تراجع', 'Undo'), () => { removeTx(tx.id); save(); render(); });
  }
  function openQuickAmount(key) {
    const b = quickBtn(key); if (!b) return;
    openSheet('<h2>' + esc(b.label || catName(cat(b.cat))) + '</h2><p class="muted small">' + esc(catName(cat(b.cat))) + ' · ' + esc(accName(b.accountId)) + '</p>' +
      '<label class="f">' + L('المبلغ', 'Amount') + '</label><input id="qbAmount" inputmode="decimal" value="' + esc(b.amount) + '">' +
      '<div class="btns"><button class="btn-main" data-action="qbLog">' + L('سجّل', 'Log it') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>' +
      '<button class="btn-red btn-block" data-action="qbHide">' + L('اخفي الزرار ده', 'Hide this button') + '</button>');
    draft = { qbKey: key };
  }

  // ---------- paste SMS ----------
  function openPaste() {
    openSheet('<h2>' + L('الصق رسالة البنك', 'Paste a bank message') + '</h2><p class="muted small">' + L('انسخ الرسالة من الرسائل، ودوس جوه الخانة واختار لصق.', 'Copy the message from Messages, tap inside the box and choose Paste.') + '</p>' +
      '<textarea id="smsText" placeholder="' + L('الصق الرسالة هنا', 'Paste the message here') + '"></textarea>' +
      '<div class="btns"><button class="btn-main" data-action="parseSMS">' + L('افهم الرسالة', 'Read the message') + '</button><button data-action="clipPaste">' + L('الصق من الحافظة', 'Paste from clipboard') + '</button></div>' +
      '<button class="btn-ghost btn-block" data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button>');
  }
  async function clipPaste() {
    try {
      const t = await navigator.clipboard.readText();
      if (t) { $('#smsText').value = t; parseSMSFlow(); return; }
    } catch (e) { /* not allowed */ }
    toast(L('دوس جوه الخانة واختار لصق', 'Tap inside the box and choose Paste'));
    $('#smsText').focus();
  }
  function parseSMSFlow() {
    const text = ($('#smsText') || {}).value || '';
    if (!text.trim()) { toast(L('الخانة فاضية', 'The box is empty')); return; }
    const p = C.parseSMS(text, new Date());
    const dup = C.findDuplicate(S, p);
    if (p.kind === 'statement') return openStatement(p, dup);
    const m = C.matchAccount(S, p);
    const d = {
      type: 'expense', amount: p.amount, fee: 0, accountId: m.id, toAccountId: null, cat: null, sub: null, merchant: p.merchant || p.counterparty || '', note: '',
      date: p.date || nowKey(), incomeKind: 'other', fixedId: null, ref: p.ref, smsHash: p.hash, source: 'sms', warnings: [], parsed: p, accountSure: m.sure,
      rememberDigits: !m.sure && !m.multi && (p.accountDigits || p.cardDigits) ? true : false
    };
    if (dup) d.blocked = true;
    if (dup) d.warnings.push({ cls: 'red', text: dup.reason === 'same' ? L('الرسالة دي اتسجلت قبل كده.', 'This message was already recorded.') : L('في حركة متسجلة بنفس الرقم المرجعي (', 'A transaction with the same reference exists (') + txTitle(dup.tx) + ' ' + fmt(dup.tx.amount) + ').' });
    if (p.currency === 'FX') { d.warnings.push({ text: L('المبلغ بعملة أجنبية. اكتب المبلغ بالجنيه، ومصاريف تحويل العملة في خانتها.', 'The amount is in a foreign currency. Enter the amount in EGP, and the FX fee in its own box.') }); d.note = L('مبلغ أجنبي ', 'Foreign amount ') + fmt(p.amount); d.amount = null; }
    switch (p.kind) {
      case 'purchase':
        d.type = 'expense';
        if (!m.multi && (p.isCredit || (m.id && acc(m.id) && acc(m.id).type === 'card'))) { if (!p.cardDigits || !m.sure) d.accountId = m.sure ? m.id : 'card'; }
        break;
      case 'transfer_out':
        if (C.startsWithName(p.counterparty, S.settings.namePrefix)) {
          d.type = 'transfer'; d.toAccountId = null;
          d.warnings.push({ text: L('الاسم بيبدأ بـ ', 'The name starts with ') + S.settings.namePrefix + L('، فشكله تحويل بين حساباتك. اختار الحساب اللي الفلوس راحت له، أو غيّر النوع لمصروف.', ', so it looks like a transfer between your accounts. Pick the account it went to, or change the type to expense.') });
        } else { d.type = 'expense'; if (!p.counterparty) d.noRecipient = true; if (!p.counterparty) d.warnings.push({ text: L('الرسالة مفيهاش اسم المستلم، اختار البند.', 'The message has no recipient name, pick the category.') }); }
        break;
      case 'transfer_in': {
        d.type = 'income'; d.incomeKind = 'other';
        let pair = m.id ? C.findInternalPair(S, m.id, p.amount, d.date) : null;
        if (!pair && m.multi) for (const o of m.options) { pair = C.findInternalPair(S, o, p.amount, d.date); if (pair) { d.accountId = o; break; } }
        let rp = null;
        if (!pair) for (const o of (m.id ? [m.id] : m.multi ? m.options : [null])) { rp = C.findRepayFor(S, o, p.amount, d.date); if (rp) break; }
        if (rp) d.repayDup = true;
        if (rp) d.warnings.push({ cls: 'red', text: L('في ' + fmt(rp.amount) + ' متسجلة قبل كده كفلوس رجعت (' + txTitle(rp) + '). لو هي نفسها متسجلهاش تاني.', fmt(rp.amount) + ' is already recorded as money back (' + txTitle(rp) + '). If it is the same, do not record it again.') });
        if (pair) { d.pairWith = pair.id; d.blocked = true; d.warnings.push({ cls: 'red', text: L('الفلوس دي متسجلة قبل كده كتحويل من ', 'This money was already recorded as a transfer from ') + accName(pair.accountId) + L(' لنفس الحساب، فمش لازم تتسجل تاني.', ' to the same account, so no need to record it again.') }); }
        else if (C.startsWithName(p.counterparty, S.settings.namePrefix)) { d.type = 'transfer'; d.toAccountId = m.id; d.accountId = null; d.incoming = true; d.warnings.push({ text: L('المرسل اسمه بيبدأ بـ ', 'The sender\'s name starts with ') + S.settings.namePrefix + L('، فشكله تحويل من حساب تاني ليك. اختار الحساب اللي اتحولت منه.', ', so it looks like a transfer from another of your accounts. Pick the account it came from.') }); }
        break;
      }
      case 'withdrawal': d.type = 'transfer'; d.toAccountId = 'cash'; d.note = L('سحب كاش', 'Cash withdrawal'); break;
      case 'refund': d.type = 'refund'; break;
      default:
        d.warnings.push({ text: L('مفهمتش الرسالة كلها، كمّل البيانات بإيدك.', 'I could not read the whole message, fill in the rest by hand.') + (p.amount ? L(' المبلغ اللي لقيته مكتوب.', ' The amount I found is filled in.') : '') });
        d.note = '';
    }
    if ((p.kind === 'transfer_in' || p.kind === 'refund') && !p.cardDigits && !p.isCredit && (d.accountId || d.toAccountId) && acc(d.accountId || d.toAccountId) && acc(d.accountId || d.toAccountId).type === 'card') { if (d.toAccountId) d.toAccountId = null; else d.accountId = null; d.accountSure = false; }
    if ((d.type === 'expense' || d.type === 'refund') && d.merchant) { const mm = C.findMerchant(S, d.merchant); if (mm) { d.cat = mm.cat; d.sub = mm.sub || null; } }
    if (m.multi) d.warnings.push({ text: L('من أنهي حساب؟ الرقم اللي في الرسالة متسجل على أكتر من حساب.', 'From which account? The number in the message is on more than one account.'), accs: m.options });
    else if (!m.sure && m.options && m.options.length > 1 && !(d.incoming)) d.warnings.push({ text: L('مش عارف الرسالة من أنهي حساب، اختار الحساب تحت.', 'I cannot tell which account the message is from, pick the account below.') + ((p.accountDigits || p.cardDigits) ? L(' هفتكر الأرقام للمرة الجاية.', ' I will remember the digits for next time.') : '') });
    if (p.balance != null && p.currency !== 'FX') d.balanceCheck = p.balance;
    if (d.type === 'expense') { d.label = ''; d.fixedId = C.suggestFixed(S, d) || null; }
    // bank fees: the fee written in the SMS wins; otherwise openEntry works out the automatic one
    d.msgAcc = m.id;
    d.instapay = !!p.instapay && p.kind === 'transfer_out';
    d.fxLate = p.kind === 'purchase' && p.currency === 'FX';
    if (p.fee && (d.type === 'expense' || d.type === 'transfer') && !d.incoming) { d.fee = p.fee; d.feeTouched = true; }
    openEntry(d);
  }
  function openStatement(p, dup) {
    const st = p.statement;
    const m = C.matchAccount(S, p);
    const cardAccId = m.id && acc(m.id) && acc(m.id).type === 'card' ? m.id : 'card';
    draft = { statement: st, smsHash: p.hash, cardAcc: cardAccId, cardDigits: p.cardDigits };
    openSheet('<h2>' + L('كشف حساب الكارت', 'Card statement') + '</h2>' + (dup ? '<div class="warn red">' + L('الرسالة دي اتسجلت قبل كده.', 'This message was already recorded.') + '</div>' : '') +
      '<p class="muted small">' + L('الكشف مش مصروف جديد، لأن مشترياته اتسجلت قبل كده. هيحدّث شاشة الكارت بس.', 'The statement is not a new expense, its purchases were already recorded. It only updates the card screen.') + '</p>' +
      '<div class="kv"><span>' + L('الإجمالي', 'Total') + '</span><b>' + cur(st.total) + '</b><span>' + L('الحد الأدنى', 'Minimum') + '</span><b>' + cur(st.min || 0) + '</b><span>' + L('ميعاد السداد', 'Due date') + '</span><b>' + esc(st.due ? dateLabel(st.due) : L('مش موجود', 'not found')) + '</b></div>' +
      '<div class="btns"><button class="btn-main" data-action="applyStatement">' + L('حدّث الكارت', 'Update the card') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>');
  }
  function applyStatement() {
    const d = draft; const a = acc(d.cardAcc);
    a.statementTotal = d.statement.total; a.minDue = d.statement.min; if (d.statement.due) { a.dueDate = d.statement.due; if (!a.dueDay) a.dueDay = +d.statement.due.slice(8, 10); } a.statementDate = today();
    if (d.cardDigits && !a.cardDigits.includes(d.cardDigits)) a.cardDigits.push(d.cardDigits);
    S.smsLog[d.smsHash] = nowKey();
    const due = d.statement.due;
    save(); closeSheet(); render(); toast(due ? L('اتحدّث الكارت، والسداد يوم ', 'Card updated, payment due ') + dateLabel(due) : L('اتحدّث الكارت', 'Card updated'));
  }

  // ---------- entry sheet ----------
  function newDraft(over) {
    return Object.assign({ type: 'expense', amount: null, fee: 0, accountId: S.settings.quickAccount || 'cash', toAccountId: null, cat: null, sub: null, merchant: '', note: '',
      date: nowKey(), incomeKind: 'other', fixedId: null, source: 'manual', warnings: [] }, over || {});
  }
  function accOptions(sel, filter, allowEmpty) {
    return (allowEmpty ? '<option value="">' + L('اختار الحساب', 'Choose the account') + '</option>' : '') + S.accounts.filter(filter || (() => true)).map(a => '<option value="' + a.id + '"' + (a.id === sel ? ' selected' : '') + '>' + esc(accLabel(a)) + '</option>').join('');
  }
  // the automatic fee follows the amount, account, merchant and fixed expense until the user changes the fee
  function refreshFee(d) { if (!d.feeTouched) d.fee = C.draftFee(S, d); }
  function feeText(d) { return d.fee > 0 ? String(d.fee) : ''; }
  function feeHint(d) {
    if (d.fxLate && !d.feeTouched && !d.fixedId && !(d.amount > 0)) return L('الشراء بعملة أجنبية: هتتضاف رسوم ', 'Foreign purchase: a fee of ') + C.feeCfg(S.settings).fx + L('% لما تكتب المبلغ بالجنيه.', '% is added when you enter the EGP amount.');
    if (!(d.fee > 0)) return '';
    return d.type === 'expense' && (d.fixedId || d.legacyFee) ? L('الرسوم بتتخصم من نفس الحساب وبتتحسب مع المصروف نفسه.', 'The fee is taken from the same account and counted with the expense itself.')
      : L('الرسوم بتتخصم من نفس الحساب وبتتسجل في بند رسوم بنكية.', 'The fee is taken from the same account and recorded under Bank fees.');
  }
  // while typing: update the fee box without redrawing the sheet
  function syncFee() {
    readEntry();
    const el = $('#fFee'); if (!el) return;
    if (!draft.feeTouched) { el.defaultValue = feeText(draft); el.value = feeText(draft); }
    $('#feeHint').textContent = feeHint(draft);
  }
  function instaOn(d) { return d.feePick ? d.feePick === 'insta' : !!d.instapay && !(d.type === 'expense' && d.fixedId); }
  // bank fees: a separate expense on the "Bank fees" category (on a fixed expense, or an old inline fee, it stays inside the expense)
  function feeBlock(d) {
    const T = d.type;
    if (T !== 'expense' && T !== 'transfer' && T !== 'lend') return '';
    if (d.incoming || d.source === 'fee' || d.feeOf) return ''; // money coming in, or a fee itself: no fee box
    const toA = acc(d.toAccountId);
    if (T === 'transfer' && toA && toA.type === 'card') return '';
    const atm = T === 'transfer' && toA && toA.type === 'cash';
    const cfg = C.feeCfg(S.settings);
    let h = '<label class="f">' + (atm ? L('رسوم السحب (اختياري)', 'Withdrawal fee (optional)') : L('رسوم بنكية (اختياري)', 'Bank fees (optional)')) + '</label><div class="chips">';
    if (atm) h += [5, 7].map(n => '<button type="button" class="chip' + (+d.fee === n ? ' on' : '') + '" data-action="setFee" data-id="' + n + '">' + n + '</button>').join('');
    else {
      h += '<button type="button" class="chip' + (instaOn(d) ? ' on' : '') + '" data-action="toggleInsta">InstaPay</button>';
      if (T === 'expense') h += '<button type="button" class="chip" data-action="fxFee">' + L('عملة أجنبية ', 'Foreign currency ') + cfg.fx + '%</button>';
    }
    h += '</div><input id="fFee" type="text" inputmode="decimal" value="' + esc(feeText(d)) + '" placeholder="0">';
    return h + '<p class="muted small" id="feeHint">' + esc(feeHint(d)) + '</p>';
  }
  function openEntry(d) {
    draft = d;
    if (d.type === 'repay') return openRepay(d);
    refreshFee(d);
    const editing = !!d.editingId;
    const fp = !editing && d.type === 'expense' && !d.fixedId ? C.paidFixed(S, d) : null;
    d.fixedWarned = fp ? fp.item.id : null;
    const T = d.type;
    const types = [['expense', L('مصروف', 'Expense')], ['income', L('دخل', 'Income')], ['transfer', L('بين حساباتي', 'Between mine')], ['refund', L('مرتجع', 'Refund')]];
    let h = '<h2>' + (editing ? L('تعديل الحركة', 'Edit transaction') : (d.source === 'sms' ? L('راجع الحركة قبل الحفظ', 'Check the transaction before saving') : L('إدخال يدوي', 'Manual entry'))) + '</h2>';
    if (d.catWarn) h += '<div class="warn red" id="catWarn"><b>' + L('اختار البند الأول.', 'Pick a category first.') + '</b> ' + L('مينفعش تتسجل من غير بند.', 'It cannot be saved without one.') + '</div>';
    h += (d.warnings || []).map(w => '<div class="warn ' + (w.cls || '') + '">' + esc(w.text) + (w.btn ? '<div class="btns"><button data-action="' + w.action + '">' + esc(w.btn) + '</button></div>' : '') +
      (w.accs ? '<div class="chips">' + w.accs.map(id => '<button type="button" class="chip' + (id === (d.incoming ? d.toAccountId : d.accountId) ? ' on' : '') + '" data-action="pickMsgAcc" data-id="' + esc(id) + '">' + esc(accName(id)) + '</button>').join('') + '</div>' : '') + '</div>').join('');
    if (fp) h += '<div class="warn red">' + esc(paidFixedText(fp)) + '</div>';
    if (T === 'adjust') {
      h += '<div class="kv"><span>' + L('تصحيح رصيد', 'Balance correction') + '</span><b>' + cur(d.amount) + '</b><span>' + L('الحساب', 'Account') + '</span><b>' + esc(accName(d.accountId)) + '</b></div>';
      h += '<div class="btns"><button class="btn-red" data-action="deleteTx">' + L('مسح', 'Delete') + '</button><button data-action="closeSheet">' + L('إغلاق', 'Close') + '</button></div>';
      openSheet(h); return;
    }
    const hasRepays = editing && T === 'lend' && C.repaidOf(S, d.editingId) > 0;
    const lk = C.lendKindOf(d);
    if (!hasRepays) h += '<div class="seg" id="typeSeg">' + types.map(t => '<button type="button" data-action="setType" data-id="' + t[0] + '" class="' + (t[0] === T ? 'on' : '') + '">' + t[1] + '</button>').join('') + '</div>';
    const moneyIn = d.incoming || T === 'income' || T === 'refund' || (d.parsed && (d.parsed.kind === 'transfer_in' || d.parsed.kind === 'refund'));
    if (!moneyIn) h += '<div class="seg" id="lendSeg" style="margin-top:6px">' + [['work', L('مصروف شغل هيرجع', 'Work, to be reimbursed')], ['person', L('سلفة لحد', 'Loan to someone')]].map(k =>
      '<button type="button" data-action="setType" data-id="lend" data-kind="' + k[0] + '" class="' + (T === 'lend' && lk === k[0] ? 'on' : '') + '">' + k[1] + '</button>').join('') + '</div>';
    // a bank message with no recipient: once the category is picked, ask what it was (can be left empty)
    const askWhat = T === 'expense' && d.noRecipient && !!d.cat && !editing;
    if (T === 'expense' || T === 'refund') {
      h += '<label class="f">' + L('البند', 'Category') + '</label><div class="chips" id="catChips">' + catUsage().map(c => catChipHTML(c, 'setCat', c.id === d.cat)).join('') + '</div>';
      if (d.cat === 'car') h += '<label class="f">' + L('بند العربية', 'Car type') + '</label><div class="chips">' + C.CAR_SUBS.map(s => '<button type="button" class="chip' + (s === d.sub ? ' on' : '') + '" data-action="setSub" data-id="' + esc(s) + '">' + esc(subName(s)) + '</button>').join('') + '</div>';
      if (askWhat) h += '<div class="warn"><label class="f" for="fMerchant" style="margin-top:0">' + L('ده إيه؟', 'What is this?') + '</label><input id="fMerchant" value="' + esc(d.merchant) + '" placeholder="' + esc(L('اسم المتجر أو ملاحظة، وممكن تسيبها فاضية', 'Merchant or a note, you can leave it empty')) + '" style="unicode-bidi:plaintext"></div>';
    }
    // only items that can take the whole amount, and never on a message that looks already recorded
    const openL = moneyIn && !editing && T === 'income' && !d.blocked && !d.repayDup ? C.openLends(S).filter(o => !(d.amount > 0) || o.left >= d.amount - 0.005) : [];
    if (openL.length) h += '<div class="warn"><b>' + L('دي فلوس راجعة من مصروف شغل أو سلفة؟', 'Is this money back for a work expense or a loan?') + '</b><div class="chips">' +
      openL.map(o => '<button type="button" class="chip" data-action="smsAsRepay" data-id="' + esc(o.tx.id) + '">' + esc(lendTitle(o.tx)) + ' · ' + esc(fmt(o.left)) + '</button>').join('') + '</div></div>';
    if (T === 'lend') {
      h += '<p class="muted small">' + (lk === 'person' ? L('السلفة بتطلع من الحساب بس مش بتتحسب مصروف. لما ترجعلك سجّلها من "فلوس ليا عند الناس".', 'A loan leaves the account but is not counted as spending. When it comes back, record it from "Money people owe me".')
        : L('مصروف الشغل بيطلع من الحساب بس مش بيتحسب مصروف ولا بيظهر في التقرير. لما الشركة ترجّعه سجّله من "الفلوس اللي مع الشركة".', 'A work expense leaves the account but is not counted as spending or shown in reports. When the company pays it back, record it from "Money with the company".')) + '</p>';
      if (editing) {
        const repaid = C.repaidOf(S, d.editingId), left = C.lendLeft(S, d.editingId);
        h += '<div class="kv"><span>' + L('رجع', 'Back') + '</span><b>' + cur(repaid) + '</b><span>' + L('الباقي', 'Left') + '</span><b>' + cur(left) + '</b></div>';
        if (left > 0) h += '<div class="btns"><button data-action="repayLend" data-id="' + esc(d.editingId) + '">' + (lk === 'person' ? L('رجعتلي فلوس', 'Paid back') : L('اترد', 'Reimbursed')) + '</button></div>';
      }
    }
    h += '<label class="f">' + L('المبلغ بالجنيه', 'Amount in EGP') + '</label><input id="fAmount" class="kp-in" type="text" inputmode="' + (d.kpKeyboard ? 'decimal' : 'none') + '" autocomplete="off" value="' + (d.amount != null ? esc(d.amount) : '') + '" placeholder="0">' + keypadHTML();
    if (T === 'transfer') {
      h += '<label class="f">' + L('من حساب', 'From account') + '</label><select id="fAcc">' + accOptions(d.accountId, a => a.type !== 'card', true) + '</select>';
      h += '<label class="f">' + L('إلى حساب', 'To account') + '</label><select id="fTo">' + accOptions(d.toAccountId, null, true) + '</select>';
      h += '<p class="muted small">' + L('التحويل بين حساباتك مش مصروف. سداد الكارت والسحب للكاش تحويل بين حساباتك.', 'A transfer between your accounts is not an expense. Paying the card and withdrawing cash are transfers.') + '</p>';
    } else {
      h += '<label class="f">' + (T === 'income' ? L('الحساب اللي دخلت فيه', 'Account it arrived in') : T === 'refund' ? L('الحساب اللي الفلوس رجعت له', 'Account the money returned to') : T === 'lend' ? L('الحساب اللي طلعت منه', 'Account it came out of') : L('الحساب اللي اتدفع منه', 'Account it was paid from')) + '</label><select id="fAcc">' + accOptions(d.accountId, T === 'income' ? (a => a.type !== 'card') : null, !d.accountId) + '</select>';
    }
    if (d.source === 'sms' && d.rememberDigits) h += '<label class="check"><input type="checkbox" id="fRemember" checked><span>' + L('افتكر آخر أرقام الرسالة (', 'Remember the digits from the message (') + '<bdi class="n">' + esc(d.parsed.cardDigits || d.parsed.accountDigits) + '</bdi>' + L(') للحساب ده', ') for this account') + '</span></label>';
    if (T === 'income') {
      h += '<label class="f">' + L('نوع الدخل', 'Income type') + '</label><div class="seg"><button type="button" data-action="setIncome" data-id="salary" class="' + (d.incomeKind === 'salary' ? 'on' : '') + '">' + L('مرتب', 'Salary') + '</button><button type="button" data-action="setIncome" data-id="other" class="' + (d.incomeKind !== 'salary' ? 'on' : '') + '">' + L('فلوس واصلة', 'Money received') + '</button></div>';
      h += '<label class="f">' + L('من مين', 'From whom') + '</label><input id="fMerchant" value="' + esc(d.merchant) + '">';
    }
    if ((T === 'expense' || T === 'refund') && !askWhat) h += '<label class="f">' + L('المتجر أو الشخص', 'Merchant or person') + '</label><input id="fMerchant" value="' + esc(d.merchant) + '" style="unicode-bidi:plaintext">';
    if (T === 'lend') h += '<label class="f">' + (lk === 'person' ? L('اسم الشخص', 'Person\'s name') : L('اتصرف على إيه؟ (اختياري)', 'What was it for? (optional)')) + '</label><input id="fMerchant" value="' + esc(d.merchant) + '" style="unicode-bidi:plaintext">';
    h += feeBlock(d);
    if (T === 'expense') {
      h += '<label class="f">' + L('مصروف ثابت؟', 'Fixed expense?') + '</label><select id="fFixed"><option value="">' + L('لا', 'No') + '</option>' + S.fixed.map(f => '<option value="' + f.id + '"' + (f.id === d.fixedId ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select>';
    }
    h += '<label class="f">' + L('التاريخ والوقت', 'Date and time') + '</label><input id="fDate" type="datetime-local" value="' + esc(d.date) + '">';
    h += '<label class="f">' + L('ملاحظة', 'Note') + '</label><input id="fNote" value="' + esc(d.note || '') + '">';
    if (d.source === 'sms' && d.parsed) h += '<details><summary class="muted small">' + L('نص الرسالة', 'Message text') + '</summary><p class="small muted" style="unicode-bidi:plaintext;white-space:pre-wrap">' + esc(d.parsed.raw) + '</p></details>';
    if (d.blocked || fp) h += '<div class="btns"><button class="btn-main" data-action="' + (d.pairWith ? 'skipPaired' : 'skipDup') + '">' + L('متسجلهاش', 'Do not record') + '</button><button data-action="saveEntry">' + L('سجّلها برضه', 'Record anyway') + '</button></div>';
    else h += '<div class="btns"><button class="btn-main" data-action="saveEntry">' + L('حفظ', 'Save') + HAP + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>';
    if (editing) {
      h += '<div class="btns"><button class="btn-red" data-action="deleteTx">' + L('مسح الحركة', 'Delete transaction') + '</button>' +
        (T === 'expense' && acc(d.accountId) && acc(d.accountId).type === 'card' ? '<button data-action="toInstalment">' + L('حوّلها تقسيط', 'Turn into instalments') + '</button>' : '') + '</div>';
    }
    openSheet(h);
  }
  // money coming back for a work expense or a loan: new (d.ofId) or editing a saved one
  function openRepay(d) {
    const l = S.txs.find(t => t.id === d.ofId);
    if (!l) { closeSheet(); toast(L('البند ده مبقاش موجود', 'This item no longer exists')); return; }
    const person = C.lendKindOf(l) === 'person';
    const old = d.editingId ? S.txs.find(t => t.id === d.editingId) : null;
    const left = C.round2(C.lendLeft(S, l.id) + (old ? old.amount : 0));
    let h = '<h2>' + (person ? L('رجعتلي فلوس', 'Paid back') : L('الشركة رجّعت', 'Reimbursed')) + '</h2>' +
      '<div class="kv"><span>' + esc(person ? L('السلفة', 'Loan') : L('البند', 'Item')) + '</span><b>' + esc(lendTitle(l)) + '</b><span>' + L('الباقي', 'Left') + '</span><b>' + cur(left) + '</b></div>' +
      '<label class="f">' + L('المبلغ اللي رجع (ممكن جزء)', 'Amount back (can be part)') + '</label><input id="fAmount" type="text" inputmode="decimal" value="' + (d.amount != null ? esc(d.amount) : '') + '" placeholder="0">' +
      '<label class="f">' + L('الحساب اللي الفلوس دخلت فيه', 'Account it went into') + '</label><select id="fAcc">' + accOptions(d.accountId, a => a.type !== 'card', !d.accountId) + '</select>' +
      '<label class="f">' + L('التاريخ والوقت', 'Date and time') + '</label><input id="fDate" type="datetime-local" value="' + esc(d.date) + '">' +
      '<label class="f">' + L('ملاحظة', 'Note') + '</label><input id="fNote" value="' + esc(d.note || '') + '">' +
      '<div class="btns"><button class="btn-main" data-action="saveRepay">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>';
    if (d.editingId) h += '<div class="btns"><button class="btn-red" data-action="deleteTx">' + L('مسح', 'Delete') + '</button></div>';
    openSheet(h);
  }
  function newRepay(lendId) {
    const l = S.txs.find(t => t.id === lendId && t.type === 'lend'); if (!l) return;
    const back = acc(l.accountId) && acc(l.accountId).type !== 'card' ? l.accountId : (S.accounts.find(a => a.type === 'bank') || {}).id || null;
    openEntry(newDraft({ type: 'repay', ofId: l.id, amount: C.lendLeft(S, l.id), accountId: back }));
  }
  function saveRepay() {
    readEntry();
    const d = draft;
    if (!(d.amount > 0)) { toast(L('اكتب المبلغ', 'Enter the amount')); return; }
    if (!d.accountId || !acc(d.accountId) || acc(d.accountId).type === 'card') { toast(L('اختار الحساب', 'Choose the account')); return; }
    const chk = C.repayCheck(S, d.ofId, d.amount, d.editingId);
    if (!chk.ok) { toast(chk.reason === 'more' ? L('المبلغ أكتر من الباقي (', 'The amount is more than what is left (') + fmt(chk.left) + ')' : L('اكتب المبلغ', 'Enter the amount')); return; }
    if (!d.date || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.date)) d.date = nowKey();
    const tx = { id: d.editingId || C.uid(), type: 'repay', ofId: d.ofId, amount: d.amount, accountId: d.accountId, date: d.date, note: d.note || '', source: d.source || 'manual' };
    if (d.ref) tx.ref = d.ref;
    if (d.smsHash) tx.smsHash = d.smsHash;
    const place = d.editingId ? S.txs.findIndex(t => t.id === d.editingId) : -1;
    if (d.editingId) { const old = S.txs.find(t => t.id === d.editingId); ['ref', 'smsHash'].forEach(k => { if (old && old[k] != null && tx[k] == null) tx[k] = old[k]; }); removeTx(d.editingId); }
    addTx(tx);
    keepPlace(place, [tx]);
    if (d.smsHash) S.smsLog[d.smsHash] = nowKey();
    save(); closeSheet(); render();
    saved((d.editingId ? L('اتعدلت', 'Updated') : L('رجع ', 'Back ') + fmt(tx.amount)) + (chk.closes ? L('، والبند اتقفل', ', item closed') : L('، والباقي ', ', left ') + fmt(chk.left)));
  }
  // ---------- number keypad for the amount ----------
  // big keys, and simple sums like 50+30 or 200-15; the field keeps what you typed, and the sum is what gets saved
  function keypadHTML() {
    const names = { back: L('امسح رقم', 'Delete'), '+': L('زائد', 'Plus'), '-': L('ناقص', 'Minus'), '=': L('يساوي', 'Equals') };
    const k = (v, lab, cls) => '<button type="button" class="kp-k' + (cls ? ' ' + cls : '') + '" data-k="' + v + '"' + (names[v] ? ' aria-label="' + esc(names[v]) + '"' : '') + '>' + (lab || v) + '</button>';
    return '<div class="kp-res" id="kpRes" aria-live="polite"></div><div class="kp" dir="ltr">' +
      k('7') + k('8') + k('9') + k('back', '⌫', 'kp-op') + k('4') + k('5') + k('6') + k('+', '+', 'kp-op') +
      k('1') + k('2') + k('3') + k('-', '−', 'kp-op') + k('.', '.') + k('0') + k('kb', L('كيبورد', 'Keyboard'), 'kp-op kp-sm') + k('=', '=', 'kp-op kp-eq') + '</div>';
  }
  // "50+30-5" -> "75"; anything else comes back as it was
  function evalAmount(str) {
    const t = C.normDigits(String(str == null ? '' : str)).replace(/[−–]/g, '-').replace(/,/g, '').replace(/\s+/g, '');
    const N = '(?:\\d+\\.?\\d*|\\.\\d+)';
    if (/[*\/×÷]/.test(t)) return 'x';
    if (!/[+-]/.test(t.replace(/^-/, ''))) return String(str == null ? '' : str);
    // a sum that doesn't read cleanly must not save its first number: it reads as no amount, so Save asks for one
    if (!new RegExp('^-?' + N + '([+-]' + N + ')*[+-]?$').test(t)) return 'x';
    const parts = t.replace(/[+-]$/, '').match(new RegExp('[+-]?' + N, 'g')) || [];
    const sum = Math.round(parts.reduce((a, x) => a + Number(x), 0) * 100) / 100;
    return String(sum);
  }
  function kpShow() {
    const el = $('#fAmount'), r = $('#kpRes'); if (!el || !r) return;
    const ev = evalAmount(el.value);
    r.textContent = ev === 'x' ? L('المبلغ مش واضح', 'The amount is not clear') : ev !== el.value && el.value ? '= ' + fmt(Number(ev) || 0) : '';
  }
  function kpPress(k) {
    const el = $('#fAmount'); if (!el) return;
    let v = el.value || '';
    if (k === 'kb') { el.blur(); el.setAttribute('inputmode', 'decimal'); if (draft) draft.kpKeyboard = true; el.focus(); return; }
    if (k === 'back') v = v.slice(0, -1);
    else if (k === '=') { v = evalAmount(v.replace(/\.$/, '')); if (v === 'x') return; }
    else if (k === '+' || k === '-') { if (!v) return; v = v.replace(/\.$/, '').replace(/[+\-−]$/, '') + k; }
    else if (k === '.') { const last = v.split(/[+\-−]/).pop(); if (last.indexOf('.') >= 0) return; v += last ? '.' : '0.'; }
    else { const last = v.split(/[+\-−]/).pop(); if (/\.\d\d$/.test(last)) return; v = (last === '0' ? v.slice(0, -1) : v) + k; }
    if (v.length > 40) return;
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    kpShow();
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-k]'); if (b && $('#fAmount')) { e.preventDefault(); kpPress(b.dataset.k); } });

  function readEntry() {
    const d = draft; if (!d) return;
    const v = id => { const el = $('#' + id); return el ? el.value : undefined; };
    const amt = v('fAmount'); if (amt !== undefined) { const ev = evalAmount(amt); d.amount = ev.trim() === '' ? null : C.toNum(C.normDigits(ev)); }
    const fee = $('#fFee');
    if (fee) {
      if (fee.value.trim() !== fee.defaultValue) d.feeTouched = true; // typed or cleared by hand: no automatic fee
      if (d.feeTouched) d.fee = C.toNum(C.normDigits(fee.value)) || 0;
    }
    const a = v('fAcc'); if (a !== undefined) d.accountId = a || null;
    const to = v('fTo'); if (to !== undefined) d.toAccountId = to || null;
    const mer = v('fMerchant'); if (mer !== undefined) d.merchant = mer.trim();
    const fx = v('fFixed'); if (fx !== undefined) d.fixedId = fx || null;
    const dt = v('fDate'); if (dt) d.date = dt.slice(0, 16);
    const n = v('fNote'); if (n !== undefined) d.note = n.trim();
    const r = $('#fRemember'); if (r) d.rememberDigits = r.checked;
    refreshFee(d);
  }
  function setType(t, kind) {
    readEntry();
    const d = draft;
    if (t === 'lend') d.lendKind = kind === 'person' ? 'person' : 'work';
    if (t === 'transfer' && d.type !== 'transfer') {
      if (d.incoming || (d.parsed && d.parsed.kind === 'transfer_in')) { d.toAccountId = d.accountId; d.accountId = null; d.incoming = true; }
      else d.toAccountId = d.toAccountId || null;
    } else if (t !== 'transfer' && d.type === 'transfer' && d.incoming) { d.accountId = d.toAccountId; d.toAccountId = null; d.incoming = false; }
    d.type = t; d.catWarn = false; openEntry(d);
  }
  async function saveEntry() {
    readEntry();
    const d = draft;
    if ((d.type === 'expense' || d.type === 'refund') && !d.cat) { d.catWarn = true; openEntry(d); $('#sheet').scrollTop = 0; return; }
    if (d.amount < 0) { toast(L('المجموع أقل من صفر', 'The total is below zero')); return; }
    if (!(d.amount > 0)) { toast(L('اكتب المبلغ', 'Enter the amount')); return; }
    if (!d.accountId) { toast(L('اختار الحساب', 'Choose the account')); return; }
    if (d.type === 'lend' && C.lendKindOf(d) === 'person' && !d.merchant) { toast(L('اكتب اسم الشخص', 'Enter the person\'s name')); return; }
    if (d.editingId) {
      const back = C.repaidOf(S, d.editingId);
      if (back > 0 && d.type !== 'lend') { toast(L('رجع فلوس من البند ده، امسح الرجوع الأول لو عايز تغيّر النوع', 'Money already came back for this item. Delete that first to change the type')); return; }
      if (back > 0 && d.amount < back - 0.005) { toast(L('المبلغ أقل من اللي رجع (', 'The amount is less than what came back (') + fmt(back) + ')'); return; }
    }
    if (d.type === 'transfer') {
      if (!d.toAccountId) { toast(L('اختار الحساب اللي الفلوس راحت له', 'Choose the account the money went to')); return; }
      if (d.toAccountId === d.accountId) { toast(L('الحسابين لازم يكونوا مختلفين', 'The two accounts must be different')); return; }
    }
    if (d.type === 'income' && acc(d.accountId).type === 'card') { toast(L('الدخل مينفعش يدخل على الكارت. استخدم مرتجع أو تحويل.', 'Income cannot go onto the card. Use a refund or a transfer.')); return; }
    if (!d.date || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.date)) d.date = nowKey();
    // looks like a fixed expense already paid this month: show the warning once before saving
    const fp = d.type === 'expense' && !d.editingId && !d.fixedId ? C.paidFixed(S, d) : null;
    if (fp && d.fixedWarned !== fp.item.id) { openEntry(d); $('#sheet').scrollTop = 0; return; }
    // remember digits
    if (d.rememberDigits && d.parsed) {
      const target = acc(d.type === 'transfer' && d.incoming ? d.toAccountId : d.accountId);
      const dg = d.parsed.cardDigits || d.parsed.accountDigits;
      if (target && dg) {
        for (const o of S.accounts) { o.digits = o.digits.filter(x => x !== dg); o.cardDigits = o.cardDigits.filter(x => x !== dg); }
        (d.parsed.cardDigits ? target.cardDigits : target.digits).push(dg);
      }
    }
    // internal transfer recorded from the sending side: an income on the other side may already be there
    if (d.type === 'transfer' && !d.editingId) {
      const inc = C.findIncomeForInternal(S, d.toAccountId, d.amount, d.date);
      if (inc && await ask(L('في ' + fmt(inc.amount) + ' متسجلة دخل في ' + accName(inc.accountId) + ' يوم ' + dateLabel(inc.date) + '. دي نفس التحويل؟ لو أيوه هشيلها علشان متتحسبش مرتين.',
        fmt(inc.amount) + ' is recorded as income in ' + accName(inc.accountId) + ' on ' + dateLabel(inc.date) + '. Is it the same transfer? If yes I will remove it so it is not counted twice.'), L('أيوه، شيلها', 'Yes, remove it'), L('لا', 'No'))) {
        removeTx(inc.id); d.pairedIn = true;
        if (inc.smsHash) d.otherSmsHash = inc.smsHash;
      }
    }
    const tx = {
      id: d.editingId || C.uid(), type: d.type, amount: d.amount, accountId: d.accountId, date: d.date, note: d.note || '', source: d.source || 'manual'
    };
    if (d.type === 'expense' || d.type === 'refund') { tx.cat = d.cat; tx.sub = d.cat === 'car' ? (d.sub || null) : null; tx.merchant = d.merchant || ''; }
    if (d.type === 'lend') { tx.lendKind = C.lendKindOf(d); tx.merchant = d.merchant || ''; }
    // fee: a separate "Bank fees" expense, except old inline fees and fixed expenses (kept inside the expense)
    const toAcc = acc(d.toAccountId);
    const noFeeHere = d.incoming || d.source === 'fee' || d.feeOf;
    const feeAmt = !noFeeHere && (d.type === 'expense' || d.type === 'lend' || (d.type === 'transfer' && !(toAcc && toAcc.type === 'card'))) ? C.round2(d.fee || 0) : 0;
    const inlineFee = d.type === 'expense' && !!(d.fixedId || d.legacyFee);

    if (d.type === 'expense') { tx.fee = inlineFee ? feeAmt : 0; tx.fixedId = d.fixedId || null; }
    if (d.type === 'income') { tx.incomeKind = d.incomeKind === 'salary' ? 'salary' : 'other'; tx.merchant = d.merchant || ''; }
    if (d.type === 'transfer') { tx.toAccountId = d.toAccountId; if (d.pairedIn) tx.pairedIn = true; }
    if (d.ref) tx.ref = d.ref;
    if (d.smsHash) tx.smsHash = d.smsHash;
    const place = d.editingId ? S.txs.findIndex(t => t.id === d.editingId) : -1;
    if (d.editingId) {
      const old = S.txs.find(t => t.id === d.editingId);
      ['ref', 'smsHash', 'pairedIn', 'source', 'feeOf'].forEach(k => { if (old && old[k] != null && tx[k] == null) tx[k] = old[k]; });
      removeTx(d.editingId, true); // money that came back for a work expense or loan stays
    }
    addTx(tx);
    const feeTx = !inlineFee && feeAmt > 0 ? addTx(C.makeFeeTx(tx, feeAmt, tx.accountId)) : null;
    keepPlace(place, [tx, feeTx]);
    if (d.pairWithMark) { const p = S.txs.find(t => t.id === d.pairWithMark); if (p) p.pairedIn = true; }
    if (d.smsHash) S.smsLog[d.smsHash] = nowKey();
    if (d.quickLabel && tx.cat) Object.assign(S.words, C.learnWords(d.quickLabel, tx.cat, tx.sub));
    if ((tx.type === 'expense' || tx.type === 'refund') && tx.merchant && tx.cat) {
      const key = C.normMerchant(tx.merchant);
      if (key && key.length >= 3 && !(d.parsed && d.parsed.kind === 'transfer_out' && !d.parsed.counterparty)) S.merchants[key] = { cat: tx.cat, sub: tx.sub || null };
    }
    save();
    const bc = d.balanceCheck;
    closeSheet(); render();
    saved((d.editingId ? L('اتعدلت', 'Updated') : L('اتسجلت', 'Saved')) + (feeAmt > 0 ? L(' + رسوم ', ' + fee ') + fmt(feeAmt) : ''));
    // the SMS "available balance" is checked only for a bank account, at the SMS time, and only if nothing later was recorded there
    const chkId = tx.type === 'transfer' && d.incoming ? tx.toAccountId : tx.accountId;
    const chkAcc = acc(chkId);
    if (bc != null && !d.editingId && chkAcc && chkAcc.type === 'bank') {
      // a message with no time could be from any hour of its day, so anything else that day counts as later
      const noTime = d.parsed && d.parsed.noTime;
      const later = S.txs.some(t => t.id !== tx.id && (noTime ? t.date.slice(0, 10) >= tx.date.slice(0, 10) : t.date > tx.date) && C.txEffects(t).some(e => e[0] === chkId));
      const mine = C.balances(S, tx.date)[chkId];
      // a small gap right after a withdrawal or InstaPay transfer, on the account the message is about, with the message lower: probably a fee
      const pk = d.parsed ? d.parsed.kind : '';
      const feeCtx = (pk === 'withdrawal' || (pk === 'transfer_out' && d.parsed.instapay)) && chkId === tx.accountId && (d.accountSure ? tx.accountId === d.msgAcc : !!d.rememberDigits);
      const gap = !later && feeCtx ? C.detectFeeGap(mine, bc, 20) : null;
      if (gap) {
        const pick = await ask3(L('الرصيد في الرسالة أقل من التطبيق بـ ' + fmt(gap) + '. غالباً دي رسوم.', 'The balance in the message is ' + fmt(gap) + ' lower than the app. This is probably a fee.'), L('سجّلها رسوم', 'Record as fee'), L('صحّح الرصيد بس', 'Just correct balance'), L('سيبه', 'Leave it'));
        if (pick === 2) { /* leave it: change nothing */ }
        else if (pick === 0) { addTx(C.makeFeeTx(tx, gap, chkId)); save(); render(); toast(L('اتسجلت رسوم ', 'Fee recorded ') + fmt(gap)); }
        else { addTx({ type: 'adjust', amount: C.round2(bc - mine), accountId: chkId, date: tx.date, note: L('تصحيح من رصيد الرسالة', 'Correction from the message balance'), source: 'system' }); save(); render(); toast(L('اتصحح الرصيد', 'Balance corrected')); }
      } else if (!later && Math.abs(mine - bc) > 0.01) {
        const ok = await ask(L('الرصيد المتاح في الرسالة ' + fmt(bc) + '، والتطبيق حاسب ' + fmt(mine) + '. أصحح رصيد ' + chkAcc.name + ' في التطبيق؟ التصحيح مش بيتحسب مصروف.',
          'The available balance in the message is ' + fmt(bc) + ' but the app has ' + fmt(mine) + '. Correct the balance of ' + accLabel(chkAcc) + ' in the app? A correction is not counted as an expense.'), L('صحّح', 'Correct'), L('سيبه', 'Leave it'));
        if (ok) { addTx({ type: 'adjust', amount: C.round2(bc - mine), accountId: chkId, date: tx.date, note: L('تصحيح من رصيد الرسالة', 'Correction from the message balance'), source: 'system' }); save(); render(); toast(L('اتصحح الرصيد', 'Balance corrected')); }
      }
    }
  }
  function editTx(id) {
    const t = S.txs.find(x => x.id === id); if (!t) return;
    const over = { editingId: t.id, warnings: [], incoming: false, source: t.source, fee: 0 };
    const linked = S.txs.filter(x => x.feeOf === t.id);
    if (t.type === 'expense' && t.fee > 0) { over.legacyFee = true; over.fee = t.fee; } // an old inline fee stays inline
    else if (linked.length) over.fee = C.round2(linked.reduce((s, x) => s + x.amount, 0));
    openEntry(newDraft(Object.assign({}, t, over, C.editFeeMode(S, t, over.fee))));
  }
  async function deleteTx() {
    const d = draft;
    const back = d.type === 'lend' ? C.repaidOf(S, d.editingId) : 0;
    if (!(await ask(back > 0 ? L('أمسح الحركة دي؟ هيتمسح معاها الفلوس اللي رجعت منها (' + fmt(back) + ').', 'Delete this transaction? The money that came back for it (' + fmt(back) + ') is deleted too.') : L('أمسح الحركة دي؟', 'Delete this transaction?'), L('امسح', 'Delete'), L('لا', 'No')))) return;
    const t = S.txs.find(x => x.id === d.editingId);
    if (t && t.smsHash) delete S.smsLog[t.smsHash];
    if (t && t.otherSmsHash) delete S.smsLog[t.otherSmsHash];
    removeTx(d.editingId); save(); closeSheet(); render(); toast(L('اتمسحت', 'Deleted'));
  }
  function skipPaired() {
    const d = draft;
    if (d.smsHash) S.smsLog[d.smsHash] = nowKey();
    const p = S.txs.find(t => t.id === d.pairWith); if (p) p.pairedIn = true;
    save(); closeSheet(); render(); toast(L('تمام، مش هتتسجل تاني', 'OK, it will not be recorded'));
  }

  // ---------- paying the card ----------
  function openPayCard() {
    const t = today();
    const cardA = cardAcc(); if (!cardA) return;
    const cyc = C.cardCycle(S, t);
    let amount = cyc && !cyc.needSetup ? cyc.dueAmount : null;
    if (cyc && cyc.needSetup) { const info = C.cardInfo(S, cardA.id, t); if (info && info.statementTotal != null) amount = Math.max(0, C.round2(info.statementTotal - info.paidSinceStatement)); }
    const banks = bankAccounts();
    const from = banks.find(b => b.id === S.settings.withdrawAccount) ? S.settings.withdrawAccount : (banks[0] ? banks[0].id : '');
    draft = { payCard: true };
    openSheet('<h2>' + L('سداد الكارت', 'Pay the card') + '</h2>' +
      (cyc && !cyc.needSetup && cyc.closed ? '<p class="muted small">' + L('المستحق ', 'Due ') + money(cyc.dueAmount) + ' ' + cu() + L('، ميعاد السداد ', ', payment date ') + dateLabel(cyc.dueDate) + '</p>' : '') +
      '<label class="f">' + L('رسالة البنك اللي حوّلت منه', 'The message from the bank you paid from') + '</label>' +
      '<textarea id="pcSms" placeholder="' + L('الصق الرسالة هنا، وأنا هعرف الحساب والمبلغ', 'Paste it here and I will fill in the account and the amount') + '"></textarea>' +
      '<div class="btns"><button data-action="pcClip">' + L('الصق من الحافظة', 'Paste from clipboard') + '</button><button data-action="pcRead">' + L('افهم الرسالة', 'Read the message') + '</button></div>' +
      '<div id="pcInfo"></div>' +
      '<label class="f">' + L('المبلغ', 'Amount') + '</label><input id="pcAmount" inputmode="decimal" value="' + (amount > 0 ? esc(amount) : '') + '" placeholder="0">' +
      '<label class="f">' + L('من حساب', 'From account') + '</label><select id="pcFrom">' + banks.map(b => '<option value="' + b.id + '"' + (b.id === from ? ' selected' : '') + '>' + esc(accLabel(b)) + '</option>').join('') + '</select>' +
      '<p class="muted small">' + L('ده تحويل من حسابك للكارت، مش مصروف جديد. المشتريات اتحسبت يوم ما اشتريتها.', 'This is a transfer from your account to the card, not a new expense. The purchases were counted the day you made them.') + '</p>' +
      '<div class="btns"><button class="btn-main" data-action="confirmPayCard">' + ic('check', 'sm') + ' ' + L('تأكيد السداد', 'Confirm payment') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>');
  }
  // the bank's message for the money sent to the card: which account it left, how much, when
  function pcRead() {
    const text = ($('#pcSms') || {}).value || '';
    const box = $('#pcInfo'); if (!box) return;
    if (!text.trim()) { toast(L('الخانة فاضية', 'The box is empty')); return; }
    const r = C.payCardFromSMS(S, text, new Date());
    const d = draft; d.pcSms = null; d.pcReadText = text; d.pcDup = !!r.dup;
    const warn = (msg, red) => { box.innerHTML = '<div class="warn' + (red ? ' red' : '') + '">' + msg + '</div>'; };
    if (r.dup) return warn(r.dup === 'same' ? L('الرسالة دي اتسجلت قبل كده.', 'This message was already recorded.') : L('في حركة متسجلة بنفس الرقم المرجعي.', 'A transaction with the same reference is already recorded.'), true);
    const kind = C.parseSMS(text, new Date()).kind;
    if (!r.fromCard && (kind === 'withdrawal' || kind === 'refund' || kind === 'transfer_in')) return warn(L('الرسالة دي مش سداد كارت (سحب أو مرتجع أو فلوس داخلة). سجّلها من زرار +، أو اكتب المبلغ بإيدك لو هي فعلًا سداد.', 'This message does not look like a card payment (a withdrawal, a refund or money coming in). Record it with +, or type the amount below if it really is a payment.'), true);
    if (r.fromCard) return warn(L('دي رسالة الكارت نفسه. الصق رسالة البنك اللي الفلوس خرجت منه، أو اختار الحساب تحت.', 'This message is from the card itself. Paste the message from the bank the money left, or choose the account below.'));
    if (!(r.amount > 0)) return warn(L('مش لاقي المبلغ في الرسالة. اكتبه بإيدك.', 'I could not find the amount in the message. Type it below.'));
    if (r.fx) return warn(L('المبلغ في الرسالة بعملة أجنبية. اكتب المبلغ بالجنيه بإيدك.', 'The amount in the message is in a foreign currency. Type the amount in EGP below.'));
    $('#pcAmount').value = r.amount;
    if (r.accountId) $('#pcFrom').value = r.accountId;
    d.pcSms = { hash: r.hash, ref: r.ref, date: r.date, fee: r.fee, accountId: r.accountId };
    box.innerHTML = '<div class="banner info"><span>' + (r.accountId ? L('من ', 'From ') + esc(accName(r.accountId)) + ' · ' : '') + fmt(r.amount) + ' ' + cu() + (r.date ? ' · ' + dateLabel(r.date) : '') +
      (r.fee > 0 ? '<br>' + L('ورسوم ', 'Plus a fee of ') + fmt(r.fee) + L('، هتتسجل رسوم بنكية', ', recorded as bank fees') : '') + '</span></div>' +
      (r.accountId ? '' : '<div class="warn">' + L('مش عارف الفلوس خرجت من أنهي حساب، اختاره تحت.', 'I cannot tell which account the money left, choose it below.') + '</div>');
  }
  async function pcClip() {
    try { const t = await navigator.clipboard.readText(); if (t) { if (!$('#pcSms')) return; $('#pcSms').value = t; pcRead(); return; } } catch (e) { /* not allowed */ }
    if (!$('#pcSms')) return;
    toast(L('دوس جوه الخانة واختار لصق', 'Tap inside the box and choose Paste'));
    $('#pcSms').focus();
  }
  function confirmPayCard() {
    // a message in the box that was not read yet (or was changed after reading) is read first, so it is never saved twice
    const smsText = (($('#pcSms') || {}).value || '').trim();
    if (smsText && draft.pcReadText !== ($('#pcSms').value || '')) { pcRead(); toast(L('قريت الرسالة، راجع وأكّد', 'I read the message. Check it and confirm')); return; }
    if (smsText && draft.pcDup) { toast(L('الرسالة دي اتسجلت قبل كده.', 'This message was already recorded.')); return; }
    const amount = C.toNum(C.normDigits($('#pcAmount').value)), from = $('#pcFrom').value, cardA = cardAcc();
    if (!(amount > 0)) { toast(L('اكتب المبلغ', 'Enter the amount')); return; }
    if (!from || !cardA) { toast(L('اختار الحساب', 'Choose the account')); return; }
    const m = draft && draft.pcSms;
    if (m && C.findDuplicate(S, { hash: m.hash, ref: m.ref })) { toast(L('الرسالة دي اتسجلت قبل كده.', 'This message was already recorded.')); return; }
    const tx = { type: 'transfer', amount, accountId: from, toAccountId: cardA.id, note: L('سداد الكارت', 'Card payment'), date: (m && m.date) || nowKey(), source: m ? 'sms' : 'quick' };
    if (m && m.ref) tx.ref = m.ref;
    if (m) tx.smsHash = m.hash;
    addTx(tx);
    // a fee written in the message left the same account (only when the message is from that account)
    const feeTx = m && m.fee > 0 && (!m.accountId || m.accountId === from) ? addTx(C.makeFeeTx(tx, m.fee, from)) : null;
    if (m) S.smsLog[m.hash] = nowKey();
    S.settings.withdrawAccount = from;
    save(); closeSheet(); render();
    saved(L('اتسجل سداد الكارت ', 'Card payment recorded ') + fmt(amount) + L(' من ', ' from ') + accName(from) + (feeTx ? L(' ورسوم ', ' and a fee of ') + fmt(feeTx.amount) : ''), L('تراجع', 'Undo'), () => { removeTx(tx.id); if (m) delete S.smsLog[m.hash]; save(); render(); });
  }

  // ---------- instalments ----------
  function openInst(p, fromTx) {
    const isNew = !p;
    const t = today();
    p = p || { id: '', merchant: fromTx ? (fromTx.merchant || fromTx.note || '') : '', monthly: fromTx ? C.round2(fromTx.amount / 6) : '', count: 6, firstMonth: C.addMonths(C.ymOf(t), 1), day: 31, accountId: 'card', addsDebt: true, purchaseDate: fromTx ? fromTx.date : nowKey() };
    draft = { inst: p, fromTx: fromTx ? fromTx.id : null, isNew };
    let h = '<h2>' + (fromTx ? L('تحويل الشراء لتقسيط', 'Turn the purchase into instalments') : isNew ? L('شراء جديد بالتقسيط', 'New instalment purchase') : L('تعديل القسط', 'Edit instalment')) + '</h2>';
    if (fromTx) h += '<p class="muted small">' + L('هشيل الشراء الأصلي (', 'I will remove the original purchase (') + fmt(fromTx.amount) + L(') وأحط الأقساط مكانه، كل قسط في شهره.', ') and put the instalments in its place, each in its own month.') + '</p>';
    h += '<label class="f">' + L('المتجر', 'Merchant') + '</label><input id="iMerchant" value="' + esc(p.merchant) + '" style="unicode-bidi:plaintext">' +
      '<div class="grid2"><div><label class="f">' + L('القسط الشهري', 'Monthly instalment') + '</label><input id="iMonthly" inputmode="decimal" value="' + esc(p.monthly) + '"></div><div><label class="f">' + L('عدد الشهور', 'Months') + '</label><input id="iCount" inputmode="numeric" value="' + esc(p.count) + '"></div></div>' +
      '<div class="grid2"><div><label class="f">' + L('شهر أول قسط', 'First instalment month') + '</label><input id="iFirst" type="month" value="' + esc(p.firstMonth) + '"></div><div><label class="f">' + L('يوم الخصم', 'Billing day') + '</label><input id="iDay" inputmode="numeric" value="' + esc(p.day) + '"></div></div>';
    if (isNew || p.addsDebt) h += '<label class="check"><input type="checkbox" id="iDebt"' + (p.addsDebt ? ' checked' : '') + '><span>' + L('الشراء زوّد مديونية الكارت بإجمالي الأقساط', 'The purchase added the total of the instalments to the card debt') + '</span></label>';
    h += '<div class="btns"><button class="btn-main" data-action="saveInst">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>';
    if (!isNew) h += '<button class="btn-red btn-block" data-action="deleteInst">' + L('مسح القسط', 'Delete instalment') + '</button>';
    openSheet(h);
  }
  function saveInst() {
    const d = draft, p = Object.assign({}, d.inst);
    p.merchant = $('#iMerchant').value.trim();
    p.monthly = C.toNum(C.normDigits($('#iMonthly').value));
    p.count = parseInt(C.normDigits($('#iCount').value), 10);
    p.firstMonth = $('#iFirst').value;
    p.day = Math.min(31, Math.max(1, parseInt(C.normDigits($('#iDay').value), 10) || 1));
    const dbt = $('#iDebt'); if (dbt) p.addsDebt = dbt.checked;
    if (!p.merchant || !(p.monthly > 0) || !(p.count > 0) || !/^\d{4}-\d{2}$/.test(p.firstMonth)) { toast(L('كمّل البيانات', 'Fill in the details')); return; }
    if (p.addsDebt && !p.purchaseDate) p.purchaseDate = nowKey();
    if (!p.id) { p.id = 'inst' + C.uid(); S.instalments.push(p); } else S.instalments = S.instalments.map(x => x.id === p.id ? p : x);
    if (d.fromTx) removeTx(d.fromTx);
    save(); closeSheet(); render(); toast(L('اتحفظ القسط', 'Instalment saved'));
  }
  async function deleteInst() {
    const d = draft;
    if (!(await ask(L('أمسح القسط ده؟', 'Delete this instalment?'), L('امسح', 'Delete'), L('لا', 'No')))) return;
    S.instalments = S.instalments.filter(x => x.id !== d.inst.id); save(); closeSheet(); render();
  }

  // ---------- setup & accounts ----------
  function openSetup() {
    const card = cardAcc();
    let h = '<h2>' + L('الأرصدة الافتتاحية', 'Opening balances') + '</h2>' +
      '<div class="banner"><div>' + L('لو معاك ملف بياناتك، افتحه وهو يملا الحسابات والأقساط والمصاريف الثابتة.', 'If you have your data file, open it and it fills in the accounts, instalments and fixed expenses.') + '</div><button data-action="importSetup">' + L('📥 افتح الملف', '📥 Open the file') + '</button></div><input type="file" id="setupFile" accept="application/json,.json" hidden>' +
      '<div class="banner"><div>' + L('عندك نسخة متشفرة على السيرفر؟', 'Have an encrypted backup on the server?') + '</div><button data-action="cloudRestore">' + L('رجّعها', 'Restore it') + '</button></div>' +
      '<p class="muted small">' + L('اكتب رصيد كل حساب النهارده. التطبيق بيبدأ من هنا، ومفيش استيراد لحركات قديمة.', 'Enter each account\'s balance today. The app starts from here, with no import of old transactions.') + '</p>' +
      '<label class="f">' + L('أول اسمك بالعربي والإنجليزي وبينهم فاصلة (أي تحويل لاسم بيبدأ بيه يتقترح إنه بين حساباتك)', 'Your first name in Arabic and English separated by a comma (a transfer to a name starting with it is suggested as between your accounts)') + '</label><input id="sName" placeholder="' + L('مثال: أحمد, AHMED', 'e.g. Ahmed, أحمد') + '" value="' + esc(S.settings.namePrefix || '') + '">';
    for (const a of S.accounts) {
      if (a.type === 'card') continue;
      h += '<label class="f">' + esc(accLabel(a)) + '</label><input data-open="' + a.id + '" inputmode="decimal" value="' + esc(a.opening || '') + '" placeholder="0">';
    }
    if (card) h += '<hr><b>' + esc(accLabel(card)) + '</b>' +
      '<div class="warn">' + L('المستخدم من الكارت لازم يكون المديونية الحالية كلها، وفيها مشتريات اتعملت قبل كده والأقساط الجاية. متسجلش المشتريات القديمة دي تاني في التطبيق علشان متتحسبش مرتين.', 'The amount used on the card must be the whole current debt. It already includes past purchases and the future instalments. Do not record those old purchases again in the app, or they would be counted twice.') + '</div>' +
      '<div class="grid2"><div><label class="f">' + L('المستخدم من الكارت', 'Used on the card') + '</label><input id="sDebt" inputmode="decimal" placeholder="0" value="' + esc(card.opening ? -card.opening : '') + '"></div><div><label class="f">' + L('الحد الائتماني', 'Credit limit') + '</label><input id="sLimit" inputmode="decimal" value="' + esc(card.limit == null ? '' : card.limit) + '"></div></div>' +
      '<div class="grid2"><div><label class="f">' + L('يوم قفل الكشف في الشهر (31 = آخر يوم في الشهر)', 'Statement (cut-off) day of the month (31 = last day of the month)') + '</label><input id="sStmt" inputmode="numeric" placeholder="1-31" value="' + esc(card.statementDay || (card.dueDay ? '' : 31)) + '"></div><div><label class="f">' + L('يوم السداد في الشهر', 'Payment due day of the month') + '</label><input id="sDueDay" inputmode="numeric" placeholder="1-31" value="' + esc(card.dueDay || '') + '"></div></div>';
    h +=
      '<label class="f">' + L('بداية المتابعة', 'Tracking start') + '</label><input id="sStart" type="date" value="' + esc(S.trackingStart) + '">' +
      (S.fixed.length ? '<hr><b>' + L('أيام التذكير بالمصاريف الثابتة', 'Reminder days for fixed expenses') + '</b><p class="muted small">' + L('اكتب يوم كل مصروف في الشهر، أو سيبه فاضي من غير تذكير.', 'Enter the day of the month for each one, or leave it empty for no reminder.') + '</p>' : '') +
      S.fixed.map(f => '<label class="f">' + esc(f.name) + '</label><input data-fday="' + f.id + '" inputmode="numeric" placeholder="' + L('يوم من 1 لـ 31', 'day 1 to 31') + '" value="' + esc(f.day || '') + '">').join('') +
      '<p class="muted small">' + L('آخر أرقام الحسابات والكروت بتتكتب من الإعدادات، أو التطبيق يسألك عنها أول ما تلزق رسالة.', 'The last digits of accounts and cards are entered in Settings, or the app asks when you paste a message.') + '</p>' +
      '<div class="btns"><button class="btn-main" data-action="saveSetup">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('بعدين', 'Later') + '</button></div>';
    openSheet(h);
  }
  function dayOrNull(v) { const n = parseInt(C.normDigits(v || ''), 10); return n >= 1 && n <= 31 ? n : null; }
  function fillCardDueDate(card) {
    if (card && card.statementDay && card.dueDay) { const cyc = C.cardCycle(S, today(), card.id); if (cyc && !cyc.needSetup && !card.dueDate) card.dueDate = cyc.dueDate; }
  }
  function saveSetup() {
    $$('[data-open]').forEach(el => { const a = acc(el.dataset.open); a.opening = C.round2(C.toNum(C.normDigits(el.value)) || 0); });
    const card = cardAcc();
    if (card && $('#sDebt')) {
      const debt = C.toNum(C.normDigits($('#sDebt').value)); card.opening = isFinite(debt) ? -C.round2(Math.abs(debt)) : 0;
      const lim = C.toNum(C.normDigits($('#sLimit').value)); if (isFinite(lim)) card.limit = C.round2(lim);
      card.statementDay = dayOrNull($('#sStmt').value); card.dueDay = dayOrNull($('#sDueDay').value); if (card.statementDay && card.dueDay) S.settings.cardDaysLater = false;
      fillCardDueDate(card);
    }
    if ($('#sName')) S.settings.namePrefix = $('#sName').value.trim();
    if ($('#sStart').value) S.trackingStart = $('#sStart').value;
    $$('[data-fday]').forEach(el => { const f = S.fixed.find(x => x.id === el.dataset.fday); const n = parseInt(C.normDigits(el.value), 10); if (f) f.day = n >= 1 && n <= 31 ? n : null; });
    S.settings.setupDone = true; save(); closeSheet(); render(); toast(L('اتحفظ', 'Saved'));
  }
  function editAccount(id) {
    const a = acc(id); draft = { acc: id };
    let h = '<h2>' + esc(accLabel(a)) + '</h2><label class="f">' + L('الاسم', 'Name') + '</label><input id="aName" value="' + esc(accLabel(a)) + '">';
    if (a.type !== 'cash') h += '<label class="f">' + L('البنك (علشان التطبيق يعرف رسايله من الخط الساخن)', 'Bank (so the app can recognise its messages)') + '</label><select id="aBank">' +
      [['', L('مش محدد', 'not set')], ['CIB', L('البنك التجاري الدولي', 'CIB')], ['NBE', L('البنك الأهلي', 'National Bank of Egypt')], ['BM', L('بنك مصر', 'Banque Misr')]].map(b => '<option value="' + b[0] + '"' + ((a.bank || '') === b[0] ? ' selected' : '') + '>' + b[1] + '</option>').join('') + '</select>';
    if (a.type === 'bank') h += '<label class="f">' + L('آخر ٤ أرقام من الحساب (لو أكتر من رقم افصل بفاصلة)', 'Last 4 digits of the account (comma-separate more than one)') + '</label><input id="aDigits" inputmode="numeric" class="ltr" value="' + esc(a.digits.join(', ')) + '">' +
      '<label class="f">' + L('آخر ٤ أرقام من كارت الخصم المربوط بالحساب', 'Last 4 digits of the debit card linked to the account') + '</label><input id="aCard" inputmode="numeric" class="ltr" value="' + esc(a.cardDigits.join(', ')) + '">';
    if (a.type === 'bank') h += '<label class="check"><input type="checkbox" id="aSpend"' + (C.isSpendAcc(a) ? ' checked' : '') + '><span>' + L('أصرف منه (يتحسب في «معاك تصرف منه» في الرئيسية)', 'I spend from it (counts in "Money to spend" on Home)') + '</span></label>';
    if (a.type === 'card') h += '<label class="f">' + L('آخر ٤ أرقام من الكارت', 'Last 4 digits of the card') + '</label><input id="aCard" inputmode="numeric" class="ltr" value="' + esc(a.cardDigits.join(', ')) + '">' +
      '<label class="f">' + L('الحد الائتماني', 'Credit limit') + '</label><input id="aLimit" inputmode="decimal" value="' + esc(a.limit) + '">' +
      '<div class="grid2"><div><label class="f">' + L('يوم قفل الكشف (31 = آخر يوم في الشهر)', 'Statement (cut-off) day (31 = last day of the month)') + '</label><input id="aStmt" inputmode="numeric" placeholder="1-31" value="' + esc(a.statementDay || 31) + '"></div><div><label class="f">' + L('يوم السداد', 'Payment due day') + '</label><input id="aDueDay" inputmode="numeric" placeholder="1-31" value="' + esc(a.dueDay || '') + '"></div></div>';
    if (a.type !== 'card') h += '<label class="f">' + L('الرصيد الافتتاحي (يوم ما بدأت تستخدم التطبيق)', 'Opening balance (the day you started using the app)') + '</label><input id="aOpen" inputmode="decimal" value="' + esc(a.opening) + '">' +
      (S.settings.setupDone ? '<p class="muted small">' + L('ده رصيد البداية بس. علشان تظبط رصيد النهارده استخدم «صحّح الرصيد الحالي» تحت.', 'This is only the starting balance. To fix today\'s balance use "Correct the current balance" below.') + '</p>' : '');
    else h += '<label class="f">' + L('المستخدم من الكارت يوم البداية', 'Used on the card at the start') + '</label><input id="aOpen" inputmode="decimal" value="' + esc(-a.opening) + '"><p class="muted small">' + L('الرقم ده فيه كل المشتريات القديمة والأقساط الجاية، فمتسجلهمش تاني.', 'This number already includes all past purchases and future instalments, so do not record them again.') + '</p>';
    h += '<div class="btns"><button class="btn-main" data-action="saveAccount">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>';
    h += '<button class="btn-block" data-action="adjustBalance">' + L('صحّح الرصيد الحالي', 'Correct the current balance') + '</button>';
    openSheet(h);
  }
  function splitDigits(s) { return C.normDigits(s || '').split(/[,،\s]+/).map(x => x.replace(/\D/g, '')).filter(x => x.length >= 3).map(x => x.slice(-4)); }
  function saveAccount() {
    const a = acc(draft.acc);
    let days = null;
    if ($('#aStmt')) {
      // both card days or neither: say which one is missing instead of saving half
      const sv = $('#aStmt').value.trim(), dv = $('#aDueDay').value.trim();
      const sd = dayOrNull(sv), dd = dayOrNull(dv);
      const miss = [];
      if (!sd && (sv || dv)) miss.push(L('يوم قفل الكشف', 'the statement day'));
      if (!dd && (sv || dv)) miss.push(L('يوم السداد', 'the due day'));
      if (miss.length) { toast(L('اكتب ', 'Enter ') + miss.join(L(' و', ' and ')) + L(' (رقم من 1 لـ 31)، أو امسح الخانتين لو لسه معرفش.', ' (a number from 1 to 31), or clear both if you don\'t know yet.'), null, null, 6000); return; }
      days = { sd, dd };
    }
    const name = $('#aName').value.trim(); if (name && name !== accLabel(a)) a.name = name;
    if ($('#aBank')) a.bank = $('#aBank').value || null;
    if ($('#aDigits')) a.digits = splitDigits($('#aDigits').value);
    if ($('#aCard')) a.cardDigits = splitDigits($('#aCard').value);
    // a box nobody touched leaves the default (CIB counts) so the bank choice still decides
    if ($('#aSpend')) { const ck = $('#aSpend').checked; if (a.spend != null || ck !== $('#aSpend').defaultChecked) a.spend = ck; }
    if ($('#aLimit')) { const l = C.toNum(C.normDigits($('#aLimit').value)); if (isFinite(l)) a.limit = l; }
    if (days) { a.statementDay = days.sd; a.dueDay = days.dd; fillCardDueDate(a); if (days.sd && days.dd) S.settings.cardDaysLater = false; }
    const o = C.toNum(C.normDigits($('#aOpen').value)); if (isFinite(o)) a.opening = a.type === 'card' ? -C.round2(o) : C.round2(o);
    save(); closeSheet(); render(); toast(L('اتحفظ', 'Saved'));
  }
  function adjustBalance() {
    const a = acc(draft.acc);
    const curBal = C.balances(S)[a.id];
    draft = { adjAcc: a.id };
    openSheet('<h2>' + L('صحّح رصيد ', 'Correct the balance of ') + esc(accLabel(a)) + '</h2><p class="muted small">' + L('التطبيق حاسب ', 'The app shows ') + (a.type === 'card' ? L('المديونية ', 'debt ') + fmt(-curBal) : L('الرصيد ', 'balance ') + fmt(curBal)) + (a.type === 'cash' ? L('. عدّ الكاش اللي معاك واكتبه. لو أقل، هسألك الفرق ده اتصرف ولا لأ.', '. Count the cash you have and enter it. If it is less, I will ask whether the difference was spent.') : L('. اكتب الرقم الصح من البنك، والفرق بيتسجل تصحيح مش مصروف.', '. Enter the right number from the bank; the difference is recorded as a correction, not an expense.')) + '</p>' +
      '<input id="adjVal" inputmode="decimal" placeholder="' + (a.type === 'card' ? L('المديونية الحالية', 'Current debt') : L('الرصيد الحالي', 'Current balance')) + '"><div class="btns"><button class="btn-main" data-action="saveAdjust">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>');
  }
  async function saveAdjust() {
    const a = acc(draft.adjAcc);
    let v = C.toNum(C.normDigits($('#adjVal').value)); if (!isFinite(v)) { toast(L('اكتب الرقم', 'Enter the number')); return; }
    if (a.type === 'card') v = -v;
    const diff = C.round2(v - C.balances(S)[a.id]);
    // cash that is missing is almost always spending that was not logged: ask, like "Zero the cash" does
    if (a.type === 'cash' && diff < -0.001) {
      const pick = await ask3(L('ناقص ' + fmt(-diff) + ' من الكاش. أسجلهم مصروف على بند متنوعات؟', fmt(-diff) + ' is missing from the cash. Record it as spending under Miscellaneous?'),
        L('سجلهم مصروف', 'Record as spending'), L('تصحيح بس', 'Just correct'), L('إلغاء', 'Cancel'));
      if (pick === 2) return;
      if (pick === 0) {
        addTx({ type: 'expense', amount: -diff, accountId: a.id, cat: 'misc', note: L('كاش مش متسجل', 'Unrecorded cash'), merchant: '', date: nowKey(), source: 'manual' });
        save(); closeSheet(); render(); toast(L('اتسجل على متنوعات', 'Recorded under Miscellaneous'));
        return;
      }
    }
    if (Math.abs(diff) > 0.001) addTx({ type: 'adjust', amount: diff, accountId: a.id, date: nowKey(), note: L('تصحيح رصيد', 'Balance correction'), source: 'manual' });
    save(); closeSheet(); render(); toast(L('اتصحح', 'Corrected'));
  }

  // ---------- fixed & categories ----------
  function editFixed(id) {
    const f = S.fixed.find(x => x.id === id) || { id: '', name: '', amount: '', cat: 'bills', day: null, accountId: null, keywords: [] };
    draft = { fixed: f };
    openSheet('<h2>' + (f.id ? L('تعديل مصروف ثابت', 'Edit fixed expense') : L('مصروف ثابت جديد', 'New fixed expense')) + '</h2><label class="f">' + L('الاسم', 'Name') + '</label><input id="xName" value="' + esc(f.name) + '">' +
      '<div class="grid2"><div><label class="f">' + L('المبلغ التقريبي', 'Approximate amount') + '</label><input id="xAmount" inputmode="decimal" value="' + esc(f.amount) + '"></div><div><label class="f">' + L('يوم التذكير في الشهر', 'Reminder day of the month') + '</label><input id="xDay" inputmode="numeric" value="' + esc(f.day || '') + '" placeholder="' + L('من غير', 'none') + '"></div></div>' +
      '<label class="f">' + L('مصاريف تحويل عملة لو بيتدفع بالدولار', 'Currency conversion fee if paid in dollars') + '</label><input id="xFee" inputmode="decimal" value="' + esc(f.fee || '') + '" placeholder="0">' +
      '<label class="f">' + L('البند', 'Category') + '</label><select id="xCat">' + S.categories.map(c => '<option value="' + c.id + '"' + (c.id === f.cat ? ' selected' : '') + '>' + esc(catName(c)) + '</option>').join('') + '</select>' +
      '<label class="f">' + L('كلمات تربط الرسالة بيه (افصل بفاصلة)', 'Words that link a message to it (comma-separated)') + '</label><input id="xKw" value="' + esc((f.keywords || []).join(', ')) + '">' +
      '<div class="btns"><button class="btn-main" data-action="saveFixed">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>' + (f.id ? '<button class="btn-red btn-block" data-action="deleteFixed">' + L('مسح', 'Delete') + '</button>' : ''));
  }
  function saveFixed() {
    const f = Object.assign({}, draft.fixed);
    f.name = $('#xName').value.trim(); f.amount = C.toNum(C.normDigits($('#xAmount').value)) || 0; f.fee = C.toNum(C.normDigits($('#xFee').value)) || 0;
    const day = parseInt(C.normDigits($('#xDay').value), 10); f.day = day >= 1 && day <= 31 ? day : null;
    f.cat = $('#xCat').value; f.keywords = $('#xKw').value.split(/[,،]+/).map(x => x.trim()).filter(Boolean);
    if (!f.name) { toast(L('اكتب الاسم', 'Enter the name')); return; }
    if (!f.id) { f.id = 'fx_' + C.uid(); S.fixed.push(f); } else S.fixed = S.fixed.map(x => x.id === f.id ? f : x);
    save(); closeSheet(); render();
  }
  async function deleteFixed() {
    if (!(await ask(L('أمسح المصروف الثابت ده؟ الحركات اللي اتسجلت هتفضل.', 'Delete this fixed expense? Transactions already recorded stay.'), L('امسح', 'Delete'), L('لا', 'No')))) return;
    const id = draft.fixed.id; S.fixed = S.fixed.filter(x => x.id !== id);
    S.txs.forEach(t => { if (t.fixedId === id) t.fixedId = null; });
    save(); closeSheet(); render();
  }
  function payFixed(id) {
    const f = S.fixed.find(x => x.id === id); if (!f) return;
    openEntry(newDraft({ amount: f.amount, fee: f.fee || 0, cat: f.cat, fixedId: f.id, note: f.name, accountId: f.accountId || S.settings.quickAccount || 'cash' }));
  }
  function editCat(id) {
    const c = S.categories.find(x => x.id === id) || { id: '', name: '', type: 'variable', icon: '🏷️' };
    draft = { cat: c };
    openSheet('<h2>' + (c.id ? L('تعديل البند', 'Edit category') : L('بند جديد', 'New category')) + '</h2><label class="f">' + L('الاسم', 'Name') + '</label><input id="cName" value="' + esc(catName(c)) + '"><label class="f">' + L('علامة', 'Symbol') + '</label><input id="cIcon" value="' + esc(c.icon) + '">' +
      '<label class="f">' + L('النوع', 'Type') + '</label><select id="cType"><option value="variable"' + (c.type === 'variable' ? ' selected' : '') + '>' + L('متغير', 'Variable') + '</option><option value="fixed"' + (c.type === 'fixed' ? ' selected' : '') + '>' + L('ثابت', 'Fixed') + '</option></select>' +
      '<div class="btns"><button class="btn-main" data-action="saveCat">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>');
  }
  function saveCat() {
    const c = Object.assign({}, draft.cat);
    const nm = $('#cName').value.trim(); if (nm && nm !== catName(c)) c.name = nm; else if (!c.name) c.name = nm;
    c.icon = $('#cIcon').value.trim() || '🏷️'; c.type = $('#cType').value;
    if (!c.name) { toast(L('اكتب الاسم', 'Enter the name')); return; }
    if (!c.id) { c.id = 'c_' + C.uid(); S.categories.push(c); } else S.categories = S.categories.map(x => x.id === c.id ? c : x);
    save(); closeSheet(); render();
  }

  // ---------- backup / export ----------
  async function shareOrDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    try {
      const file = new File([blob], filename, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); return true; }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    if (isStandalone()) { showCopySheet(filename, content); return false; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    return true;
  }
  function showCopySheet(filename, content) {
    draft = { copyName: filename };
    openSheet('<h2>' + L('انسخ الملف', 'Copy the file') + '</h2><p class="muted small">' + L('مقدرتش أفتح قائمة المشاركة. انسخ النص ده واحفظه في ملاحظة أو في الملفات باسم ', 'I could not open the share sheet. Copy this text and save it in a note or in Files as ') + '<bdi>' + esc(filename) + '</bdi>.</p>' +
      '<textarea id="copyText" readonly style="min-height:160px;direction:ltr">' + esc(content) + '</textarea><div class="btns"><button class="btn-main" data-action="copyNow">' + L('انسخ', 'Copy') + '</button><button data-action="closeSheet">' + L('إغلاق', 'Close') + '</button></div>');
  }
  async function backup() {
    const data = JSON.stringify(Object.assign({}, S, { exportedAt: nowKey() }), null, 1);
    const ok = await shareOrDownload('masarefy-backup-' + today() + '.json', data, 'application/json');
    if (ok) { S.settings.lastBackup = nowKey(); save(); render(); toast(L('اتعملت النسخة. احفظها في الملفات.', 'Backup made. Save it in Files.')); }
  }
  function readText(file) {
    if (file.text) return file.text();
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); });
  }
  function restore() { const f = $('#restoreFile'); f.value = ''; f.click(); }
  async function onRestoreFile(e) {
    const file = e.target.files[0]; if (!file) return;
    try {
      const obj = JSON.parse(await readText(file));
      if (!C.validateBackup(obj)) { toast(L('الملف ده مش نسخة من التطبيق', 'This file is not a backup of the app')); return; }
      if (!(await ask(L('أرجّع النسخة دي؟ البيانات الحالية هتتمسح وتتبدل بيها (' + obj.txs.length + ' حركة).', 'Restore this backup? Current data will be erased and replaced by it (' + obj.txs.length + ' transactions).'), L('رجّعها', 'Restore'), L('لا', 'No')))) return;
      delete obj.exportedAt; const keepN = S.settings.notify; S = C.migrate(obj); S.settings.notify = keepN; save(); notifySync(true); applyLang(); applyTheme(); renderTabs(); render(); toast(L('رجعت النسخة', 'Backup restored'));
    } catch (err) { toast(L('مقدرتش أقرا الملف', 'Could not read the file')); }
  }
  async function onSetupFile(e) {
    const file = e.target.files[0]; if (!file) return;
    let obj;
    try { obj = JSON.parse(await readText(file)); } catch (err) { toast(L('مقدرتش أقرا الملف', 'Could not read the file')); return; }
    if (C.validateBackup(obj)) { toast(L('ده ملف نسخة احتياطية، رجّعه من زرار رجّع نسخة', 'This is a backup file, restore it with the Restore button')); return; }
    if (!C.validateSetup(obj)) { toast(L('الملف ده مش ملف بيانات التطبيق', 'This is not an app data file')); return; }
    const parts = [];
    if ((obj.accounts || []).length) parts.push(obj.accounts.length + L(' حساب', ' accounts'));
    if ((obj.instalments || []).length) parts.push(obj.instalments.length + L(' قسط', ' instalments'));
    if ((obj.fixed || []).length) parts.push(obj.fixed.length + L(' مصروف ثابت', ' fixed expenses'));
    if (!(await ask(L('أضيف من الملف ' + (parts.join(' و') || 'البيانات') + '؟ لو فتحته قبل كده، مفيش حاجة هتتكرر.', 'Add ' + (parts.join(', ') || 'the data') + ' from the file? If you opened it before, nothing will be duplicated.'), L('ضيفها', 'Add'), L('لا', 'No')))) return;
    const setupOpen = sheetOpen() && !!$('#sName');
    const r = C.applySetup(S, obj);
    if (!r) { toast(L('الملف ده مش ملف بيانات التطبيق', 'This is not an app data file')); return; }
    save();
    if (setupOpen) openSetup(); else render();
    toast(L('اتضافت بياناتك: ' + r.instalments + ' قسط و' + r.fixed + ' مصروف ثابت', 'Your data was added: ' + r.instalments + ' instalments and ' + r.fixed + ' fixed expenses'));
  }

  // the pie's slices, for a tap: name, amount and where each one starts and ends (0-100 from the top, clockwise)
  function pieSegs(pos, tot) { let a = 0; return pos.map(x => { const from = a / tot * 100; a += x.amount; return { n: catName(x.cat), a: x.amount, p: x.pct, f: from, t: a / tot * 100 }; }); }
  function pieTap(pie, e) {
    let segs; try { segs = JSON.parse(pie.dataset.segs || '[]'); } catch (err) { return; }
    const r = pie.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    let deg = Math.atan2(x, -y) * 180 / Math.PI; if (deg < 0) deg += 360;
    const at = deg / 3.6, s0 = segs.find(s => at >= s.f && at < s.t) || segs[segs.length - 1];
    const lab = $('.pie-lab', pie); if (!s0 || !lab) return;
    lab.innerHTML = '<b>' + esc(s0.n) + '</b><span><bdi dir="ltr">' + fmt(s0.a) + '</bdi> ' + cu() + '</span><span class="muted small2">' + s0.p + '%</span>';
    // a long amount gets smaller until it fits inside the hole
    const amt = lab.children[1]; let px = 14; while (amt && px > 10 && amt.scrollWidth > amt.clientWidth + 1) { px--; amt.style.fontSize = px + 'px'; }
    haptic();
  }
  document.addEventListener('click', e => {
    const pie = e.target.closest && e.target.closest('#view .pie'); if (pie) { pieTap(pie, e); return; }
    const tip = e.target.closest && e.target.closest('#view [data-tip]');
    if (tip && !tip.closest('[data-action]')) { $$('#view .tip-on').forEach(x => x.classList.remove('tip-on')); tip.classList.add('tip-on'); toast(tip.dataset.tip); setTimeout(() => tip.classList.remove('tip-on'), 2500); }
  });

  // ---------- year summary ----------
  function firstYear() {
    let ym = C.ymOf(S.trackingStart || today());
    for (const t of S.txs) if (t.date && t.date.slice(0, 7) < ym) ym = t.date.slice(0, 7);
    return Math.min(Number(ym.slice(0, 4)), Number(today().slice(0, 4)));
  }
  // totals for one year, from the same monthly report the Report page uses
  function yearData(y) {
    const t = today(), curYm = C.ymOf(t), startYm = C.ymOf(S.trackingStart || t);
    const months = [], cats = {};
    let total = 0, counted = 0, salary = 0, other = 0, avgN = 0, avgSum = 0;
    for (let m = 1; m <= 12; m++) {
      const ym = y + '-' + String(m).padStart(2, '0');
      if (ym > curYm) { months.push({ ym, total: null }); continue; }
      const r = C.monthReport(S, ym, t);
      months.push({ ym, total: r.total });
      total += r.total; salary += r.salary; other += r.otherIncome;
      if (ym >= startYm || r.total) { counted++; if (ym !== curYm) { avgN++; avgSum += r.total; } }
      for (const c of r.byCat) if (c.amount) { const k = c.id; cats[k] = cats[k] || { id: k, cat: c.cat, amount: 0 }; cats[k].amount += c.amount; }
    }
    const r2 = n => Math.round(n * 100) / 100;
    total = r2(total);
    const top = Object.values(cats).map(c => ({ ...c, amount: r2(c.amount) })).filter(c => c.amount > 0).sort((a, b) => b.amount - a.amount);
    const done = months.filter(x => x.total != null && x.total > 0);
    const big = done.length ? done.reduce((a, b) => b.total > a.total ? b : a) : null;
    // the monthly average uses whole months only; this month joins only when it is the only one so far
    const avg = avgN ? r2(avgSum / avgN) : counted ? r2(total / counted) : 0;
    return { y, months, total, avg, counted: avgN || counted, top, big, salary: r2(salary), other: r2(other) };
  }
  function yearHTML() {
    const curY = Number(today().slice(0, 4));
    if (!yearSel) yearSel = curY;
    const d = yearData(yearSel);
    let h = '<div class="ttl"><button class="back" data-action="tab" data-tab="report">' + ic('chevron', 'sm') + ' ' + L('التقرير', 'Report') + '</button></div>';
    h += '<div class="monthnav"><button class="btn-ghost" data-action="yearPrev"' + (yearSel > firstYear() ? '' : ' disabled style="opacity:.3"') + '>' + L('السنة اللي فاتت', 'Previous year') + '</button><b>' + yearSel +
      '</b><button class="btn-ghost" data-action="yearNext"' + (yearSel < curY ? '' : ' disabled style="opacity:.3"') + '>' + L('السنة اللي بعدها', 'Next year') + '</button></div>';
    h += '<div class="card hero" style="padding:16px"><div class="muted">' + L('إجمالي المصروف في ', 'Total spent in ') + yearSel + '</div><div class="hero-n">' + countN(d.total, 'ytot') + ' <span class="hero-c">' + cu() + '</span></div>' +
      '<div class="muted small">' + L('متوسط الشهر ', 'Monthly average ') + countN(d.avg, 'yavg') + ' ' + cu() + ' · ' + d.counted + L(' شهر', d.counted === 1 ? ' month' : ' months') + '</div></div>';
    const incomeCard = '<div class="card"><h2>' + L('الفلوس اللي دخلت', 'Money received') + '</h2><div class="kv"><span>' + L('المرتب', 'Salary') + '</span><b>' + cur(d.salary) + '</b><span>' + L('فلوس تانية', 'Other money') + '</span><b>' + cur(d.other) + '</b></div></div>';
    if (!d.total) return h + '<div class="card empty">' + L('مفيش مصاريف في السنة دي.', 'No spending in this year.') + '</div>' + (d.salary || d.other ? incomeCard : '');
    const max = Math.max(1, ...d.months.map(x => x.total || 0));
    const bars = d.months.map(x => {
      const m = C.monthName(+x.ym.slice(5)), lbl = LANG === 'en' ? m.slice(0, 1) : m.slice(0, 3);
      const isBig = d.big && x.ym === d.big.ym, val = x.total || 0;
      const seg = val > 0 ? '<i style="height:' + Math.max(2, Math.round(val / max * 100)) + 'px;background:' + (isBig ? 'var(--gold, #e3b950)' : 'var(--accent)') + '"></i>' : '';
      return '<div class="tb' + (x.total == null ? ' future' : '') + '"' + (x.total != null ? ' data-action="yearMonth" data-id="' + x.ym + '"' : '') + '><div class="tv">' + (val > 0 ? short(val) : '') + '</div><div class="stack">' + seg + '</div><div class="tl">' + esc(lbl) + '</div></div>';
    }).join('');
    h += '<div class="card"><h2>' + L('كل شهر', 'Each month') + '</h2><div class="tbars ybars">' + bars + '</div><p class="muted small">' + L('دوس على شهر تفتح تقريره.', 'Tap a month to open its report.') + '</p></div>';
    if (d.big) h += '<div class="card"><div class="row"><span>' + L('أكتر شهر صرفت فيه', 'Biggest month') + '</span><b>' + esc(C.monthLabel(d.big.ym)) + '</b></div><div class="row"><span class="muted">' + L('المبلغ', 'Amount') + '</span><b>' + cur(d.big.total) + '</b></div></div>';
    const topMax = d.top.length ? d.top[0].amount : 1;
    h += '<div class="card"><h2>' + L('أكبر البنود في السنة', 'Top categories this year') + '</h2><div class="list">' + d.top.slice(0, 6).map(c =>
      '<div class="item">' + catIc(c.cat) + '<div class="tx"><b>' + esc(catName(c.cat)) + '</b><span>' + Math.round(c.amount / d.total * 1000) / 10 + '%</span><div class="bar"><i style="width:' + Math.round(c.amount / topMax * 100) + '%;background:' + catColor(c.id) + '"></i></div></div><div class="am">' + cur(c.amount) + '</div></div>').join('') + '</div></div>';
    return h + incomeCard;
  }

  // ---------- files: month report PDF and all entries in Excel ----------
  // 'ok' shared, 'cancel' closed by the user, 'tap' needs one more tap (Safari wants a fresh tap), 'saved' downloaded, 'no' can't share here
  async function shareFile(filename, bytes, mime, again) {
    const blob = new Blob([bytes], { type: mime });
    let file = null;
    try { file = new File([blob], filename, { type: mime }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return 'ok'; }
      catch (e) {
        if (e && e.name === 'AbortError') return 'cancel';
        if (!again) { pendingFile = { filename, bytes, mime }; openSheet('<h2>' + L('الملف جاهز', 'Your file is ready') + '</h2><p class="muted small"><bdi>' + esc(filename) + '</bdi></p><div class="btns"><button class="btn-main" data-action="sharePending">' + ic('share', 'sm') + ' ' + L('شارك الملف', 'Share the file') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>'); return 'tap'; }
        return 'no';
      }
    }
    if (isStandalone()) return 'no';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 60000);
    return 'saved';
  }
  let pendingFile = null;
  function shareResult(res, okMsg) {
    if (res === 'ok' || res === 'saved') done(okMsg);
    else if (res === 'no') toast(L('الموبايل مش راضي يشارك الملف من هنا. افتح التطبيق من سفاري وجرب تاني.', 'Your phone would not share the file from here. Open the app in Safari and try again.'));
  }
  async function sharePending() {
    const f = pendingFile; if (!f) { closeSheet(); return; }
    pendingFile = null; closeSheet();
    shareResult(await shareFile(f.filename, f.bytes, f.mime, true), L('الملف اتشارك', 'File shared'));
  }
  // the PDF uses the app font, so it is loaded when the Report opens and the Share tap has nothing to wait for
  let pdfFonts = false;
  function loadPdfFonts() {
    if (pdfFonts || !document.fonts || !document.fonts.load) return; pdfFonts = true;
    try { ['400', '500', '600', '700', '800'].forEach(w => document.fonts.load(w + ' 20px Inter').catch(() => {})); } catch (e) { /* the system font is fine */ }
  }
  function pdfData(ym) {
    const t = today(), r = C.monthReport(S, ym, t), card = S.accounts.find(a => a.type === 'card');
    const ci = card ? C.cardInfo(S, card.id, t) : null;
    const isCard = id => { const a = acc(id); return !!(a && a.type === 'card'); };
    const purchases = Math.round(r.entries.filter(e => e.kind !== 'instalment' && isCard(e.accountId)).reduce((s, e) => s + e.amount, 0) * 100) / 100;
    const inst = Math.round(r.entries.filter(e => e.kind === 'instalment' && isCard(e.accountId)).reduce((s, e) => s + e.amount, 0) * 100) / 100;
    return {
      rtl: LANG !== 'en', title: L('تقرير الشهر', 'Monthly report'), sub: C.monthLabel(ym), cu: cu(), fmt, made: dateLabel(t),
      total: r.total, prevTotal: r.prevTotal, salary: r.salary, otherIncome: r.otherIncome, fixed: r.fixedTotal, variable: r.variableTotal,
      cats: r.byCat.filter(x => x.amount > 0).map(x => ({ name: catName(x.cat), amount: x.amount, pct: x.pct, color: catColor(x.id) })),
      card: card ? { purchases: Math.max(0, purchases), instalments: inst, debt: ci ? ci.debt : 0 } : null,
      cmp: r.byCat.filter(x => x.amount || x.prev).map(x => ({ name: catName(x.cat), cur: x.amount, prev: x.prev })),
      labels: { total: L('إجمالي المصروف', 'Total spent'), last: L('الشهر اللي فات', 'Last month'), salary: L('المرتب', 'Salary'), other: L('فلوس تانية', 'Other money'),
        fixed: L('ثابت', 'Fixed'), variable: L('متغير', 'Variable'), cats: L('المصروف حسب البند', 'Spending by category'), none: L('مفيش مصاريف في الشهر ده.', 'No spending this month.'),
        fv: L('الثابت والمتغير', 'Fixed vs variable'), card: L('الكارت', 'Credit card'), cardBuy: L('صرف الكارت الشهر ده (بعد المرتجع)', 'Card spending (after refunds)'), cardInst: L('أقساط الكارت', 'Card instalments'), cardDebt: L('مديونية الكارت دلوقتي', 'Card debt now'),
        cmp: L('مقارنة بالشهر اللي فات', 'Compared with last month'), cat: L('البند', 'Category'), thisM: L('الشهر ده', 'This month'), lastM: L('اللي فات', 'Last month'), diff: L('الفرق', 'Change') }
    };
  }
  let pdfBusy = false;
  async function monthPDF() {
    if (pdfBusy || !window.Reports) return;
    pdfBusy = true;
    try {
      const bytes = window.Reports.monthPDF(pdfData(month), (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
      shareResult(await shareFile('masarefy-report-' + month + '.pdf', bytes, 'application/pdf'), L('ملف التقرير جاهز', 'The report PDF is ready'));
    } catch (e) { toast(L('مقدرتش أعمل الملف', 'Could not make the PDF')); }
    finally { pdfBusy = false; }
  }
  const TYPE_EN = { expense: 'Expense', income: 'Income', transfer: 'Transfer between my accounts', refund: 'Refund', adjust: 'Balance fix', repay: 'Money paid back' };
  function typeLabel(t) {
    if (LANG !== 'en') return C.typeName(t);
    if (t.type === 'lend') return C.lendKindOf(t) === 'person' ? 'Loan' : 'Work expense, to be paid back';
    if (t.type === 'income') return t.incomeKind === 'salary' ? 'Salary' : 'Money received';
    return TYPE_EN[t.type] || t.type;
  }
  // every entry, plus the instalments that counted, and one row per month with the totals
  function xlsxSheets() {
    const t = today(), curYm = C.ymOf(t);
    let ym = C.ymOf(S.trackingStart || t);
    for (const x of S.txs) if (x.date && x.date.slice(0, 7) < ym) ym = x.date.slice(0, 7);
    const head = [L('التاريخ', 'Date'), L('النوع', 'Type'), L('المبلغ', 'Amount'), L('رسوم', 'Fee'), L('الحساب', 'Account'), L('إلى حساب', 'To account'), L('البند', 'Category'), L('بند العربية', 'Car sub-category'), L('المتجر أو الشخص', 'Merchant or person'), L('ملاحظة', 'Note'), L('ثابت', 'Fixed')];
    const rows = [], yes = L('نعم', 'Yes'), fixedIds = new Set();
    for (let m = ym; m <= curYm; m = C.addMonths(m, 1)) for (const e of C.monthReport(S, m, t).entries) if (e.fixed && e.txId) fixedIds.add(e.txId);
    for (const x of S.txs) {
      const c = x.cat ? cat(x.cat) : null;
      rows.push({ k: x.date, r: [{ date: x.date }, typeLabel(x), { money: x.amount }, x.fee ? { money: x.fee } : '', accName(x.accountId), accName(x.toAccountId), c ? catName(c) : '', x.sub ? subName(x.sub) : '',
        x.type === 'repay' ? (((S.txs.find(l => l.id === x.ofId) || {}).merchant) || '') : (x.merchant || ''), x.note || '', x.type === 'expense' && fixedIds.has(x.id) ? yes : ''] });
    }
    const monthRows = [[L('الشهر', 'Month'), L('المصروف', 'Spent'), L('ثابت', 'Fixed'), L('متغير', 'Variable'), L('المرتب', 'Salary'), L('فلوس تانية', 'Other money'), L('أقساط', 'Instalments')]];
    for (let m = ym; m <= curYm; m = C.addMonths(m, 1)) {
      for (const e of C.instalmentEntries(S, m, t)) rows.push({ k: e.date, r: [{ date: e.date.slice(0, 10) }, L('قسط', 'Instalment'), { money: e.amount }, '', accName(e.accountId), '', catName(cat('inst')), '', e.merchant || '', L('قسط ', 'Instalment ') + e.n, yes] });
      const r = C.monthReport(S, m, t);
      monthRows.push([{ month: m }, { money: r.total }, { money: r.fixedTotal }, { money: r.variableTotal }, { money: r.salary }, { money: r.otherIncome }, { money: r.instThisMonth }]);
    }
    rows.sort((a, b) => String(a.k).localeCompare(String(b.k)));
    return [
      { name: L('الحركات', 'Entries'), widths: [17, 22, 12, 8, 20, 20, 18, 16, 26, 26, 7], rows: [head].concat(rows.map(x => x.r)) },
      { name: L('الشهور', 'Months'), widths: [18, 13, 13, 13, 13, 13, 13], rows: monthRows }
    ];
  }
  async function exportXLSX() {
    if (!window.Reports) return;
    let bytes;
    try { bytes = window.Reports.xlsx(xlsxSheets(), LANG !== 'en'); } catch (e) { toast(L('مقدرتش أعمل الملف', 'Could not make the file')); return; }
    shareResult(await shareFile('masarefy-all-' + today() + '.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), L('ملف Excel جاهز', 'The Excel file is ready'));
  }
  function exportCSV() {
    const ym = view === 'report' ? month : C.ymOf(today());
    shareOrDownload('masarefy-' + ym + '.csv', C.monthCSV(S, ym, today()), 'text/csv');
  }

  // ---------- PIN and Face ID ----------
  async function hashPin(pin, salt) {
    const s = salt + ':' + pin;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return 'h' + C.hashText(s);
  }
  function setPin() {
    draft = {};
    openSheet('<h2>' + L('الرقم السري', 'PIN') + '</h2><label class="f">' + L('رقم من ٤ أرقام أو أكتر', '4 digits or more') + '</label><input id="pin1" type="password" inputmode="numeric" autocomplete="off"><label class="f">' + L('اكتبه تاني', 'Enter it again') + '</label><input id="pin2" type="password" inputmode="numeric" autocomplete="off">' +
      '<p class="muted small">' + L('لو نسيته، مفيش طريقة ترجعه غير إنك تمسح بيانات التطبيق وترجّع نسخة احتياطية.', 'If you forget it, the only way back is to erase the app data and restore a backup.') + '</p><div class="btns"><button class="btn-main" data-action="savePin">' + L('حفظ', 'Save') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>');
  }
  async function savePin() {
    const a = C.normDigits($('#pin1').value), b = C.normDigits($('#pin2').value);
    if (!/^\d{4,}$/.test(a)) { toast(L('الرقم لازم ٤ أرقام أو أكتر', 'The PIN needs 4 digits or more')); return; }
    if (a !== b) { toast(L('الرقمين مش زي بعض', 'The two PINs do not match')); return; }
    S.settings.pinSalt = C.uid(); S.settings.pinHash = await hashPin(a, S.settings.pinSalt);
    save(); closeSheet(); render(); toast(L('القفل اشتغل', 'Lock is on'));
  }
  async function removePin() {
    if (!(await ask(L('أشيل القفل؟ ده هيشيل Face ID كمان.', 'Remove the lock? This removes Face ID too.'), L('شيله', 'Remove'), L('لا', 'No')))) return;
    S.settings.pinHash = null; S.settings.pinSalt = null; S.settings.faceId = null; save(); render();
  }
  // Face ID through WebAuthn: a passkey stored on the device, no server. It only unlocks the screen; the PIN always works as backup.
  function b64u(buf) { let s = ''; new Uint8Array(buf).forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  async function addFace() {
    try {
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Masarefy', id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'masarefy', displayName: 'Masarefy' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, hints: ['client-device'], attestation: 'none', timeout: 60000 } });
      if (!cred) throw new Error('none');
      S.settings.faceId = { credId: b64u(cred.rawId) }; save(); render(); toast(L('Face ID اشتغل. الرقم السري لسه شغال كاحتياطي.', 'Face ID is on. The PIN still works as a backup.'));
    } catch (e) { toast(L('مقدرتش أشغّل Face ID. الرقم السري لسه شغال.', 'Could not turn on Face ID. The PIN still works.')); }
  }
  async function faceVerify() {
    if (!S.settings.faceId || !navigator.credentials) return false;
    try {
      const a = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: unb64u(S.settings.faceId.credId) }], userVerification: 'required', timeout: 60000 } });
      return !!a;
    } catch (e) { return false; }
  }
  function showLock() {
    const el = $('#lock');
    const face = !!S.settings.faceId;
    el.innerHTML = ic('lock') + '<b>' + L('مصاريفي', 'Masarefy') + '</b><input id="pinIn" type="password" inputmode="numeric" autocomplete="off" aria-label="' + L('الرقم السري', 'PIN') + '"><button class="btn-main" id="pinGo">' + L('افتح', 'Unlock') + '</button>' +
      '<div class="muted small" id="pinMsg">' + (face ? L('Face ID بيشتغل لوحده. لو موقفش، اضغط في أي حتة.', 'Face ID starts by itself. If it does not, tap anywhere.') : '') + '</div>';
    el.hidden = false;
    const unlock = () => { el.hidden = true; el.innerHTML = ''; el.onclick = null; el._tryFace = null; if (pendingRoute) { const r = pendingRoute; pendingRoute = null; openRoute(r); } };
    const go = async () => {
      const h = await hashPin(C.normDigits($('#pinIn').value), S.settings.pinSalt);
      if (h === S.settings.pinHash) unlock();
      else { $('#pinMsg').textContent = L('الرقم غلط', 'Wrong PIN'); $('#pinIn').value = ''; }
    };
    $('#pinGo').onclick = go;
    $('#pinIn').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    if (face) {
      let busy = false;
      const tryFace = async silent => {
        if (busy || el.hidden) return;
        busy = true;
        const ok = await faceVerify();
        busy = false;
        if (ok) unlock();
        else if (!silent && $('#pinMsg')) $('#pinMsg').textContent = L('Face ID مشتغلش. اضغط تاني، أو اكتب الرقم السري.', 'Face ID did not work. Tap again, or type your PIN.');
      };
      // any tap on the lock screen (not on the PIN box or its button) tries Face ID again
      el.onclick = e => { if (e.target.closest('input, button')) return; tryFace(false); };
      el._tryFace = tryFace;
      setTimeout(() => tryFace(true), 300);
    } else setTimeout(() => $('#pinIn') && $('#pinIn').focus(), 100);
  }

  // ---------- notifications ----------
  // a small server (Cloudflare) sends the push. It only knows dates and counts, never amounts or names.
  // If the server is down or not set, the app works the same; nothing here blocks the screen.
  const WEEKDAYS = () => [[6, L('السبت', 'Saturday')], [0, L('الأحد', 'Sunday')], [1, L('الاتنين', 'Monday')], [2, L('التلات', 'Tuesday')], [3, L('الأربع', 'Wednesday')], [4, L('الخميس', 'Thursday')], [5, L('الجمعة', 'Friday')]];
  function ncfg() { return C.notifySettings(S.settings); }
  function setN(patch) { S.settings.notify = Object.assign({}, S.settings.notify, patch); }
  function pushOk() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function cleanServer(v) {
    v = String(v || '').trim().replace(/\s+/g, '');
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    try { const u = new URL(v); if (u.protocol !== 'https:') return null; return u.origin; } catch (e) { return null; }
  }
  function nFetch(path, body, ms, noKeep) {
    const n = ncfg(), ctl = window.AbortController ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), ms || 10000) : null;
    // text/plain keeps it a simple request, the server reads the body as JSON
    const txt = body ? JSON.stringify(body) : '';
    // keepalive lets a small sync finish when the app closes; browsers refuse it for big bodies like a backup
    const opt = body ? { method: 'POST', body: txt, keepalive: !noKeep && txt.length < 60000 } : {};
    if (ctl) opt.signal = ctl.signal;
    return fetch(n.server + path, opt).then(r => r.json().catch(() => ({})).then(j => { j._status = r.status; return j; })).finally(() => clearTimeout(timer));
  }
  let syncTimer = null, lastSync = '';
  function notifySync(now) {
    const n = ncfg();
    if (!n.on || !n.server || !n.token) return;
    clearTimeout(syncTimer);
    const run = () => {
      if (navigator.onLine === false) return;
      const body = Object.assign({ token: n.token }, C.notifyPayload(S, today(), LANG));
      const key = JSON.stringify(body);
      if (key === lastSync) return;
      nFetch('/sync', body).then(j => { if (j._status === 200) lastSync = key; else if (j._status === 401) { setN({ on: false }); save(); if (view === 'settings' && !sheetOpen()) render(); } }).catch(() => {});
    };
    // right away when asked (the app may be closing), otherwise a short wait so many saves send once
    if (now) run(); else syncTimer = setTimeout(run, 2500);
  }
  function b64ToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4);
    const raw = atob(s), out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function sameKey(sub, key) {
    try { const a = new Uint8Array(sub.options.applicationServerKey); return a.length === key.length && a.every((x, i) => x === key[i]); } catch (e) { return false; }
  }
  function notifyHTML() {
    const n = ncfg();
    const rows = [['card', L('تذكير سداد الكارت (اليوم اللي قبل ميعاد السداد)', 'Card payment reminder (the day before it is due)')],
      ['fixed', L('المصاريف الثابتة في يومها', 'Fixed payments on their day')],
      ['eod', L('آخر اليوم لو مسجلتش حاجة', 'End of day, if nothing was logged')],
      ['week', L('ملخص الأسبوع', 'Weekly summary')]];
    let h = '<p class="muted small">' + L('الإشعارات بتيجي من سيرفر صغير مجاني بتاعك. السيرفر بيعرف تواريخ وعدد بس، مش مبالغ ولا أسماء ولا أرقام حسابات.', 'Notifications come from your own small free server. It only knows dates and counts, never amounts, names or account numbers.') + '</p>';
    if (!pushOk() || !standalone()) h += '<p class="small"><b>' + L('على الآيفون: ', 'On iPhone: ') + '</b>' + L('افتح التطبيق من أيقونته على الشاشة الرئيسية (مشاركة ثم إضافة إلى الشاشة الرئيسية)، ومحتاج iOS 16.4 أو أحدث.', 'open the app from its Home Screen icon (Share, then Add to Home Screen). It needs iOS 16.4 or later.') + '</p>';
    const box = '<label class="f">' + L('عنوان السيرفر', 'Server address') + '</label><input id="nServer" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://masarefy-push.….workers.dev" value="' + esc(n.server) + '">' +
      '<div class="btns"><button data-action="nPaste">' + L('الصق', 'Paste') + '</button><button data-action="nSaveServer">' + L('احفظ واتأكد', 'Save and check') + '</button></div>';
    h += n.server ? '<details><summary>' + L('عنوان السيرفر', 'Server address') + '</summary>' + box + '</details>' : box;
    h += '<div class="row"><span>' + L('الحالة', 'Status') + '</span><b>' + (n.on ? L('شغالة', 'On') : L('مقفولة', 'Off')) + '</b></div>';
    h += n.on ? '<div class="btns"><button class="btn-main" data-action="nTest">' + L('ابعت تجربة', 'Send a test') + '</button><button class="btn-red" data-action="nOff">' + L('اقفل الإشعارات', 'Turn off') + '</button></div>'
      : '<button class="btn-main btn-block" data-action="nOn">' + ic('bell', 'sm') + ' ' + L('شغّل الإشعارات', 'Turn on notifications') + '</button>';
    h += '<hr>' + rows.map(r => {
      const k = r[0], v = n[k];
      return '<label class="check"><input type="checkbox" id="nOn_' + k + '"' + (v.on ? ' checked' : '') + '><span>' + r[1] + '</span></label>' +
        '<div class="grid2">' + (k === 'week' ? '<div><select id="nDay_week">' + WEEKDAYS().map(d => '<option value="' + d[0] + '"' + (Number(v.day) === d[0] ? ' selected' : '') + '>' + d[1] + '</option>').join('') + '</select></div>' : '') +
        '<div><input type="time" step="900" id="nTime_' + k + '" value="' + esc(v.time) + '" aria-label="' + esc(r[1]) + '"></div></div>';
    }).join('') +
      '<p class="muted small">' + L('المواعيد بتوقيت القاهرة، وممكن الإشعار يتأخر لحد ربع ساعة.', 'Times are Cairo time. A notification can arrive up to 15 minutes late.') + '</p>' +
      '<div class="btns"><button class="btn-main" data-action="nSaveTimes">' + L('حفظ المواعيد', 'Save times') + '</button><button data-action="openWeek">' + L('شوف أسبوعك', 'See your week') + '</button></div>';
    return h;
  }
  function readServerBox() {
    const box = $('#nServer'); if (!box) return ncfg().server;
    const v = cleanServer(box.value);
    if (v === null) { toast(L('العنوان لازم يبدأ بـ https', 'The address must start with https')); return null; }
    if (v !== ncfg().server) { setN({ server: v }); save(); }
    return v;
  }
  // the server's address is published next to the app (server.json) when the server is deployed
  let autoTried = false;
  async function nAutoServer(force) {
    if (ncfg().server || (autoTried && !force)) return ncfg().server;
    autoTried = true;
    try {
      const r = await fetch('server.json', { cache: 'no-store' }); if (!r.ok) return '';
      const j = await r.json(), v = cleanServer(j && j.url);
      if (v && /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(v) && !ncfg().server) { setN({ server: v }); save(); if (view === 'settings' && !sheetOpen()) render(); }
    } catch (e) { /* offline or not deployed yet */ }
    return ncfg().server;
  }
  async function nOn() {
    if (!pushOk()) { toast(L('افتح التطبيق من أيقونته على الشاشة الرئيسية الأول (iOS 16.4 أو أحدث)', 'Open the app from its Home Screen icon first (iOS 16.4 or later)'), null, null, 6000); return; }
    let server = readServerBox(); if (server === null) return;
    // ask for permission first, while the tap still counts (iPhone needs that)
    let perm = Notification.permission;
    if (perm !== 'granted') { try { perm = await Notification.requestPermission(); } catch (e) { perm = 'denied'; } }
    if (perm !== 'granted') { toast(L('الإشعارات مقفولة. افتحها من إعدادات الآيفون، الإشعارات، مصاريفي.', 'Notifications are blocked. Allow them in iPhone Settings, Notifications, Masarefy.'), null, null, 7000); return; }
    if (!server) server = await nAutoServer(true);
    if (!server) { toast(L('السيرفر لسه مش جاهز. جرب كمان شوية.', 'The server is not ready yet. Try again a bit later.'), null, null, 6000); return; }
    try {
      const v = await nFetch('/vapid');
      if (!v.publicKey) throw new Error('no key');
      const key = b64ToBytes(v.publicKey), reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub, key)) { await sub.unsubscribe().catch(() => {}); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const r = await nFetch('/register', { subscription: sub.toJSON(), token: ncfg().token });
      if (r._status === 403) { toast(L('السيرفر ده مربوط بموبايل تاني. لو ده موبايلك ومسحت التطبيق، اطلب سيرفر جديد.', 'This server is linked to another phone. If this is your phone and the app was removed, ask for a fresh server.'), null, null, 8000); return; }
      if (!r.token) throw new Error('no token');
      setN({ on: true, token: r.token }); save(); notifySync(true); render();
      done(L('الإشعارات اشتغلت', 'Notifications are on'), L('ابعت تجربة', 'Send a test'), () => actions.nTest());
    } catch (e) { toast(L('مقدرتش أوصل للسيرفر. اتأكد من العنوان والنت.', 'Could not reach the server. Check the address and the connection.'), null, null, 6000); }
  }
  async function currentSub() { try { const reg = await navigator.serviceWorker.ready; return await reg.pushManager.getSubscription(); } catch (e) { return null; } }
  function openWeek() {
    const w = C.weekSummary(S, today()), up = w.diff > 0.005, same = Math.abs(w.diff) < 0.005;
    openSheet('<h2>' + L('أسبوعك', 'Your week') + '</h2><p class="muted small">' + esc(dateLabel(w.from)) + ' – ' + esc(dateLabel(w.to)) + '</p>' +
      '<div class="row"><span>' + L('صرفت', 'Spent') + '</span><b>' + money(w.total) + '</b></div>' +
      '<div class="row"><span>' + L('الأسبوع اللي قبله', 'The week before') + '</span><b>' + money(w.prev) + '</b></div>' +
      '<div class="row"><span>' + L('الفرق', 'Difference') + '</span><b class="' + (same ? '' : up ? 'out' : 'in') + '">' + (same ? L('نفس الصرف', 'Same') : money(Math.abs(w.diff), '', up ? '+' : '−')) + '</b></div>' +
      '<div class="row"><span>' + L('عدد المصاريف', 'Expenses logged') + '</span><b>' + w.count + '</b></div>' +
      (w.top.length ? '<label class="f">' + L('أكتر بنود صرفت عليها', 'Top categories') + '</label><div class="list">' + w.top.map(t => '<div class="item">' + catIc(t.cat) + '<div class="tx"><b>' + esc(catName(t.cat)) + '</b></div>' + money(t.amount) + '</div>').join('') + '</div>' : '<p class="muted small">' + L('مفيش مصاريف الأسبوع ده.', 'No spending this week.') + '</p>') +
      '<p class="muted small">' + L('الأقساط مش محسوبة هنا، لأنها بتتسجل كلها في آخر الشهر.', 'Instalments are not counted here, since they all post at the end of the month.') + '</p>' +
      '<button class="btn-block" data-action="closeSheet">' + L('تمام', 'Done') + '</button>');
  }
  // a tap on a notification opens the app at #pay, #add or #week
  let pendingRoute = null;
  function openRoute(hash) {
    const h = String(hash || '').replace(/^.*#/, '#');
    if (!$('#lock').hidden) { pendingRoute = h; return; } // opens after the lock
    if (h === '#pay') { closeSheet(); goView('pay'); }
    else if (h === '#add') actions.openAdd();
    else if (h === '#week') openWeek();
    else return;
    if (location.hash) try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }

  // ---------- cloud backup ----------
  // The data is sealed on the phone with a key made from the backup password. The server only keeps sealed bytes.
  // The password is never sent and never saved; only the keys made from it stay on this phone (outside the data, so file backups don't carry them).
  const CLOUD_KEY = 'masarefy_cloud', CLOUD_DEL = 'masarefy_cloud_del', KDF_ROUNDS = 600000, KDF_SALT = 'masarefy-cloud-backup-v1';
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { if (v && !(Array.isArray(v) && !v.length)) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) {} };
  function cloudGet() { const c = lsGet(CLOUD_KEY, null); return c && c.id ? c : null; }
  function cloudSet(v) { lsSet(CLOUD_KEY, v); }
  function cloudPatch(id, patch) { const c = cloudGet(); if (c && c.id === id) cloudSet(Object.assign(c, patch)); }
  const utf8 = s => new TextEncoder().encode(s);
  const toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = s => { const r = atob(s), u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u; };
  const b64url = u => toB64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const hex = u => Array.from(u, x => x.toString(16).padStart(2, '0')).join('');
  async function cloudKeys(password) {
    const base = await crypto.subtle.importKey('raw', utf8(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    // one slow step (the same cost for the phone and for anyone guessing), then three fast, separate keys from it
    const seed = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8(KDF_SALT), iterations: KDF_ROUNDS }, base, 256);
    const hk = await crypto.subtle.importKey('raw', seed, 'HKDF', false, ['deriveBits']);
    const part = async info => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8(info) }, hk, 256));
    return { id: hex(await part('masarefy id')), auth: b64url(await part('masarefy auth')), key: toB64(await part('masarefy enc')) };
  }
  async function streamBytes(bytes, Stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer()); }
  async function seal(text, keyB64) {
    let data = utf8(text), flags = 0;
    if (window.CompressionStream) { try { data = await streamBytes(data, CompressionStream); flags = 1; } catch (e) { data = utf8(text); } }
    const iv = crypto.getRandomValues(new Uint8Array(12)), head = new Uint8Array([1, flags]);
    const key = await crypto.subtle.importKey('raw', fromB64(keyB64), 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head }, key, data));
    const out = new Uint8Array(14 + ct.length); out.set(head); out.set(iv, 2); out.set(ct, 14);
    return toB64(out);
  }
  async function unseal(b64, keyB64) {
    const all = fromB64(b64);
    if (all[0] !== 1) throw new Error('format');
    const key = await crypto.subtle.importKey('raw', fromB64(keyB64), 'AES-GCM', false, ['decrypt']);
    let data = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(2, 14), additionalData: all.slice(0, 2) }, key, all.slice(14)));
    if (all[1] & 1) {
      if (!window.DecompressionStream) throw new Error('old');
      data = await streamBytes(data, DecompressionStream);
    }
    return new TextDecoder().decode(data);
  }
  const bFetch = (p, body) => nFetch(p, body, 60000, true);
  // The server keeps backups only for the phone that owns it (the same owner key the notifications use).
  async function ownerToken() {
    const n = ncfg(); if (!n.server) return null;
    const r = await nFetch('/claim', { token: n.token }, 15000);
    if (r._status === 200 && r.token) { if (r.token !== n.token) { setN({ token: r.token }); save(); } return r.token; }
    if (r._status === 403) throw new Error('owned');
    return null;
  }
  // old backups to remove: kept until the server says they are gone, so a slot is never left stuck
  async function cloudDeletePending() {
    const list = lsGet(CLOUD_DEL, []); if (!list.length || !ncfg().server) return;
    let token; try { token = await ownerToken(); } catch (e) { return; }
    if (!token) return;
    for (const v of list.slice()) {
      try {
        const r = await bFetch('/backup/delete', { token, id: v.id, auth: v.auth });
        if (r._status === 200 || r._status === 404 || r._status === 403) lsSet(CLOUD_DEL, lsGet(CLOUD_DEL, []).filter(x => x.id !== v.id));
      } catch (e) { return; }
    }
  }
  function cloudForget(c) { if (!c) return; const list = lsGet(CLOUD_DEL, []).filter(x => x.id !== c.id); list.push({ id: c.id, auth: c.auth }); lsSet(CLOUD_DEL, list.slice(-5)); }
  const cloudErr = e => ({
    owned: L('السيرفر ده مربوط بموبايل تاني', 'This server is linked to another phone'),
    full: L('مفيش مكان على السيرفر لنسخة جديدة. استنى يوم وجرب تاني.', 'No room on the server for a new backup. Try again tomorrow.'),
    server: L('السيرفر لسه مش جاهز. جرب كمان شوية.', 'The server is not ready yet. Try again a bit later.'),
  }[e] || L('مقدرتش أعمل النسخة دلوقتي. هحاول تاني لما تفتح التطبيق.', 'Could not back up now. I will try again when you open the app.'));
  let cloudBusy = false, cloudTimer = null;
  // opts.silent: the daily run, which shows nothing and never asks; opts.base: replace this server copy
  async function cloudBackup(opts) {
    opts = opts || {};
    const c = cloudGet(); if (!c) return 'off';
    if (cloudBusy) { if (!opts.silent) toast(L('النسخة شغالة دلوقتي، استنى ثواني.', 'A backup is running, wait a few seconds.')); return 'busy'; }
    cloudBusy = true;
    let res = 'fail';
    try {
      if (!(await nAutoServer(!opts.silent))) throw new Error('server');
      // a sudden big drop in entries is held back, so a broken phone can't push out the good copies
      const n = S.txs.length;
      if (!opts.drop && c.count >= 10 && n < c.count / 2) {
        if (opts.silent) { cloudPatch(c.id, { warn: 'drop' }); res = 'drop'; return res; }
        if (!(await ask(L('الحركات قلت من ' + c.count + ' لـ ' + n + '. أعمل نسخة بالبيانات دي برضه؟ النسخ القديمة بتفضل ٧ أيام.', 'Entries went down from ' + c.count + ' to ' + n + '. Back up this data anyway? Older copies stay for 7 days.'), L('اعمل نسخة', 'Back up'), L('لا', 'No')))) { res = 'no'; return res; }
      }
      const token = await ownerToken(); if (!token) throw new Error('token');
      const data = await seal(JSON.stringify(Object.assign({}, S, { exportedAt: nowKey() })), c.key);
      const base = 'base' in opts ? opts.base : (c.v == null ? null : c.v);
      const r = await bFetch('/backup/put', { token, id: c.id, auth: c.auth, data, date: today(), base });
      if (r._status === 409 && r.error === 'changed') {
        // another phone backed up to the same place since this one did
        cloudPatch(c.id, { warn: 'other' });
        if (opts.silent) { res = 'other'; return res; }
        cloudBusy = false;
        if (await ask(L('في موبايل تاني عمل نسخة هنا يوم ' + dateLabel(r.date) + '. أبدلها بالبيانات اللي على الموبايل ده؟', 'Another phone backed up here on ' + dateLabel(r.date) + '. Replace it with the data on this phone?'), L('أيوه، ابدلها', 'Yes, replace it'), L('لا', 'No'))) return cloudBackup({ base: r.v, drop: true });
        res = 'no'; return res;
      }
      if (r._status === 409) throw new Error('full');
      if (r._status === 403 && r.error !== 'not allowed') throw new Error('owned');
      if (r._status !== 200) throw new Error('put');
      const now = nowKey();
      cloudPatch(c.id, { last: today(), lastAt: now, v: r.v, count: n, warn: null });
      S.settings.lastBackup = now; save();
      res = 'ok';
      if (!opts.silent) { done(L('اتعملت نسخة على السيرفر', 'Backed up to the server')); if (view === 'settings' && !sheetOpen()) render(); }
      return res;
    } catch (e) {
      if (!opts.silent) toast(cloudErr(e.message), null, null, 6000);
      res = e.message;
      return res;
    } finally { cloudBusy = false; if (opts.silent && res !== 'ok' && res !== 'off' && view === 'home' && !sheetOpen()) render(); }
  }
  // once a day, quietly, when the app is opened; nothing waits on it and a failure only means it tries next time
  function cloudDaily() {
    if (navigator.onLine === false) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(() => {
      const c = cloudGet();
      if (c && c.last !== today() && c.warn !== 'other' && c.warn !== 'drop') cloudBackup({ silent: true }).then(cloudDeletePending);
      else cloudDeletePending();
    }, 1500);
  }
  function cloudBanner() {
    const c = cloudGet(); if (!c) return null;
    if (c.warn === 'other') return { cls: 'red', text: L('في موبايل تاني بيعمل نسخة في نفس المكان، فوقفت النسخة اليومية من هنا.', 'Another phone backs up to the same place, so the daily backup from here is paused.'), btn: L('شوف', 'Review'), action: 'cloudNow' };
    if (c.warn === 'drop') return { cls: 'red', text: L('الحركات قلت فجأة، فوقفت النسخة اليومية علشان متمسحش النسخ الكويسة.', 'Your entries dropped suddenly, so the daily backup is paused to keep the good copies.'), btn: L('شوف', 'Review'), action: 'cloudNow' };
    const ref = c.lastAt || c.since;
    if (ref && (Date.now() - new Date(ref).getTime()) / 86400000 >= 3) return { cls: '', text: L('آخر نسخة متشفرة اتعملت ', 'The last encrypted backup was ') + daysAgo(Math.floor((Date.now() - new Date(ref).getTime()) / 86400000)) + '.', btn: L('اعمل نسخة', 'Back up'), action: 'cloudNow' };
    return null;
  }
  function cloudHTML() {
    const c = cloudGet();
    const h = '<hr><div class="row"><span>' + ic('lock', 'sm') + ' ' + L('نسخة متشفرة على السيرفر', 'Encrypted backup on the server') + '</span><b>' + (c ? L('شغالة', 'On') : L('مقفولة', 'Off')) + '</b></div>';
    if (!c) return h + '<p class="muted small">' + L('نسخة كل يوم لوحدها، بتتشفر على موبايلك بكلمة سر النسخة قبل ما تتبعت. لو الموبايل ضاع، ترجّعها على موبايل جديد بنفس الكلمة.', 'A copy every day by itself, encrypted on your phone with a backup password before it is sent. If you lose the phone, restore it on a new one with the same password.') + '</p>' +
      '<div class="btns"><button class="btn-main" data-action="cloudOn">' + L('شغّل النسخة المتشفرة', 'Turn on encrypted backup') + '</button><button data-action="cloudRestore">' + L('رجّع من السيرفر', 'Restore from server') + '</button></div>';
    return h + '<p class="muted small">' + L('آخر نسخة على السيرفر: ', 'Last backup on the server: ') + esc(c.lastAt ? dateLabel(c.lastAt) : L('لسه', 'not yet')) + L('. السيرفر بيحتفظ بآخر ٧ أيام.', '. The server keeps the last 7 days.') + '</p>' +
      '<div class="btns"><button class="btn-main" data-action="cloudNow">' + L('اعمل نسخة دلوقتي', 'Back up now') + '</button><button data-action="cloudRestore">' + L('رجّع من السيرفر', 'Restore from server') + '</button></div>' +
      '<div class="btns"><button data-action="cloudOn">' + L('غيّر كلمة السر', 'Change password') + '</button><button class="btn-red" data-action="cloudOff">' + L('اقفل النسخة المتشفرة', 'Turn off') + '</button></div>';
  }
  function cloudPwSheet(restoring) {
    const pw = ac => '<input type="password" autocomplete="' + ac + '" autocapitalize="off" autocorrect="off" spellcheck="false"';
    openSheet('<h2>' + (restoring ? L('رجّع النسخة من السيرفر', 'Restore from the server') : L('كلمة سر النسخة', 'Backup password')) + '</h2>' +
      '<p class="muted small">' + (restoring ? L('اكتب كلمة سر النسخة اللي عملتها قبل كده.', 'Type the backup password you set before.')
        : L('اختار كلمة طويلة، ١٢ حرف على الأقل، ومختلفة عن الرقم السري. لو نسيتها النسخة مش هتتفتح، ومحدش يقدر يرجّعها. احفظها في تطبيق Passwords على الآيفون.', 'Choose a long password, at least 12 characters, not your PIN. If you forget it, the backup cannot be opened and nobody can reset it. Save it in the iPhone Passwords app.')) + '</p>' +
      // a fixed name so the iPhone saves the password under a clear label
      '<input type="text" autocomplete="username" value="Masarefy backup" hidden readonly>' +
      pw(restoring ? 'current-password' : 'new-password') + ' id="cloudPw" aria-label="' + L('كلمة السر', 'Password') + '">' +
      (restoring ? '' : '<label class="f">' + L('اكتبها تاني', 'Type it again') + '</label>' + pw('new-password') + ' id="cloudPw2">') +
      '<p class="muted small" id="cloudMsg" aria-live="polite"></p><div id="cloudPick"></div><button class="btn-main btn-block" data-action="' + (restoring ? 'cloudRestoreGo' : 'cloudSave') + '">' + (restoring ? L('رجّع', 'Restore') : L('احفظ واعمل نسخة', 'Save and back up')) + '</button>' +
      '<button class="btn-ghost btn-block" data-action="cloudCancel">' + L('إلغاء', 'Cancel') + '</button>');
  }
  const cloudMsg = t => { const m = $('#cloudMsg'); if (m) m.textContent = t; };
  let cloudWorking = false, cloudFound = null;
  async function cloudSave() {
    if (cloudWorking) return;
    const pw = ($('#cloudPw') || {}).value || '', pw2 = ($('#cloudPw2') || {}).value || '';
    if (pw.trim().length < 12) return cloudMsg(L('لازم ١٢ حرف على الأقل.', 'It needs at least 12 characters.'));
    if (pw !== pw2) return cloudMsg(L('الكلمتين مش زي بعض.', 'The two do not match.'));
    if (/^\d+$/.test(pw)) return cloudMsg(L('استخدم كلمة فيها حروف، مش أرقام بس.', 'Use letters too, not only numbers.'));
    if (cloudBusy) return cloudMsg(L('النسخة شغالة دلوقتي، استنى ثواني.', 'A backup is running, wait a few seconds.'));
    cloudWorking = true;
    try {
      if (!(await nAutoServer(true))) return cloudMsg(cloudErr('server'));
      cloudMsg(L('بجهز المفتاح…', 'Making the key…'));
      const old = cloudGet(), k = await cloudKeys(pw);
      if (old && old.id === k.id) { closeSheet(); return cloudBackup(); }
      // is there already a backup with this password? then don't write over it by mistake
      const r = await bFetch('/backup/get', { id: k.id, auth: k.auth, head: true });
      if (r._status !== 200 && r._status !== 404) return cloudMsg(L('مقدرتش أوصل للسيرفر. جرب تاني.', 'Could not reach the server. Try again.'));
      let base = null;
      if (r._status === 200) {
        const pick = await ask3(L('في نسخة بالكلمة دي من يوم ' + dateLabel(r.date) + '. ترجّعها على الموبايل ده، ولا تبدلها ببياناته؟', 'A backup with this password exists from ' + dateLabel(r.date) + '. Restore it to this phone, or replace it with this phone\'s data?'), L('رجّعها', 'Restore it'), L('ابدلها', 'Replace it'), L('إلغاء', 'Cancel'));
        if (pick === 2) return cloudMsg('');
        if (pick === 0) { cloudWorking = false; return cloudRestoreWith(k); }
        base = r.v;
      }
      cloudSet({ id: k.id, auth: k.auth, key: k.key, last: null, lastAt: null, since: nowKey(), v: base, count: 0 });
      cloudMsg(L('ببعت النسخة…', 'Sending the backup…'));
      const res = await cloudBackup({ silent: true, base, drop: true });
      if (res !== 'ok') { cloudSet(old); return cloudMsg(cloudErr(res === 'fail' || res === 'put' || res === 'token' ? '' : res)); }
      // a new password means a new place on the server, so the old one is removed (tried again later if it fails)
      if (old) { cloudForget(old); cloudDeletePending(); }
      closeSheet(); render(); done(L('النسخة المتشفرة شغالة، وأول نسخة اتعملت', 'Encrypted backup is on, and the first copy is made'));
    } catch (e) { cloudMsg(L('حصلت مشكلة. جرب تاني.', 'Something went wrong. Try again.')); }
    finally { cloudWorking = false; }
  }
  async function cloudRestoreGo() {
    if (cloudWorking) return;
    const pw = ($('#cloudPw') || {}).value || '';
    if (!pw) return cloudMsg(L('اكتب كلمة السر.', 'Type the password.'));
    cloudWorking = true;
    try {
      if (!(await nAutoServer(true))) return cloudMsg(cloudErr('server'));
      cloudMsg(L('بدوّر على النسخة…', 'Looking for the backup…'));
      const k = await cloudKeys(pw);
      cloudWorking = false;
      return cloudRestoreWith(k);
    } catch (e) { cloudMsg(L('حصلت مشكلة. جرب تاني.', 'Something went wrong. Try again.')); }
    finally { cloudWorking = false; }
  }
  // v: a chosen older copy; without it, the newest
  async function cloudRestoreWith(k, v) {
    if (cloudWorking) return;
    cloudWorking = true;
    let obj, r;
    try {
      cloudMsg(L('بجيب النسخة…', 'Getting the backup…'));
      r = await bFetch('/backup/get', v == null ? { id: k.id, auth: k.auth } : { id: k.id, auth: k.auth, v });
      if (r._status === 404) return cloudMsg(L('مفيش نسخة بالكلمة دي. اتأكد منها.', 'No backup with this password. Check it.'));
      if (r._status !== 200 || !r.data) throw new Error('get');
      obj = JSON.parse(await unseal(r.data, k.key));
    } catch (e) { return cloudMsg(e.message === 'old' ? L('النسخة محتاجة iOS أحدث.', 'This backup needs a newer iOS.') : L('مقدرتش أفتح النسخة. اتأكد من كلمة السر والنت.', 'Could not open the backup. Check the password and the connection.')); }
    finally { cloudWorking = false; }
    if (!C.validateBackup(obj)) return cloudMsg(L('النسخة دي مش من التطبيق.', 'This is not a backup of the app.'));
    cloudFound = k;
    // the date shown comes from inside the sealed copy, not from the server
    const when = dateLabel(obj.exportedAt || r.date);
    const older = (r.versions || []).filter(x => x.v !== r.v).reverse();
    const pick = $('#cloudPick');
    if (pick) pick.innerHTML = older.length ? '<p class="muted small">' + L('نسخ أقدم:', 'Older copies:') + '</p><div class="btns">' + older.map(x => '<button data-action="cloudRestoreV" data-id="' + x.v + '">' + esc(dateLabel(x.date)) + '</button>').join('') + '</div>' : '';
    cloudMsg('');
    if (!(await ask(L('أرجّع نسخة يوم ' + when + '؟ البيانات اللي على الموبايل ده هتتمسح وتتبدل بيها (' + obj.txs.length + ' حركة).', 'Restore the backup from ' + when + '? The data on this phone will be erased and replaced by it (' + obj.txs.length + ' transactions).'), L('رجّعها', 'Restore'), older.length ? L('لا، هختار أقدم', 'No, pick an older one') : L('لا', 'No')))) return;
    delete obj.exportedAt;
    // this phone keeps its own notifications link; a new phone takes the old one's settings, switched off until Allow
    const here = S.settings.notify, keepN = here && here.token ? here : Object.assign({}, (obj.settings || {}).notify, { on: false });
    const prev = cloudGet();
    S = C.migrate(obj); S.settings.notify = keepN; S.settings.setupDone = true;
    save();
    if (prev && prev.id !== k.id) cloudForget(prev);
    // the newest server copy is the base, so this phone's next backup simply follows it
    const newest = (r.versions || []).length ? r.versions[r.versions.length - 1].v : r.v;
    cloudSet({ id: k.id, auth: k.auth, key: k.key, last: today(), lastAt: r.date, since: nowKey(), v: newest, count: S.txs.length });
    cloudFound = null;
    closeSheet(); applyLang(); applyTheme(); renderTabs(); view = 'home'; render(); notifySync(true);
    done(L('رجعت النسخة', 'Backup restored'));
  }

  // ---------- events ----------
  function goView(v) { go(() => { view = v; pendingQuick = null; render(); window.scrollTo(0, 0); }); }
  // a page change: one step in slides in from the side like iPhone, back slides out, a tab change crossfades. The tab bar stays still.
  let vtCount = 0;
  // Page changes draw at once. A tab change only fades in; a page one step in slides in from the side, and Back slides
  // the other way. This is a plain CSS slide on the new page: the earlier whole-page snapshot (View Transitions)
  // made every change take a second or two on the iPhone.
  function go(update) {
    const dpt = x => BACK[x] ? 1 : 0, from = view;
    navKind = 'nav';
    try { update(); } finally { navKind = null; }
    const v = $('#view'); if (!v || reduceMotion()) return;
    // Back to the page it came from slides back; any other tab change just fades
    const kind = dpt(view) > dpt(from) ? 'push' : BACK[from] === view ? 'pop' : null;
    if (kind) { void v.offsetWidth; v.classList.add('slide-' + kind); }
  }
  document.addEventListener('animationend', e => { if (e.target && e.target.id === 'view' && /^slide-/.test(e.animationName)) e.target.classList.remove('slide-push', 'slide-pop'); });
  function goBack() { const b = BACK[view]; if (!b) return; go(() => { view = b; pendingQuick = null; render(); window.scrollTo(0, 0); }); }
  const actions = {
    homeTipDone: () => { S.settings.homeTipDone = true; save(); render(); },
    skipDup: () => { closeSheet(); toast(L('تمام، متسجلتش', 'OK, not recorded')); },
    copyNow: async () => {
      const ta = $('#copyText'); let ok = false;
      try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) { ta.removeAttribute('readonly'); ta.select(); try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
      if (ok && /backup/.test(draft.copyName || '')) { S.settings.lastBackup = nowKey(); save(); }
      toast(ok ? L('اتنسخ', 'Copied') : L('علّم على النص وانسخه بإيدك', 'Select the text and copy it by hand'));
    },
    tab: el => go(() => { txCatFilter = null; txQuery = ''; view = el.dataset.tab; if (view === 'txs' || view === 'report') month = month || C.ymOf(today()); pendingQuick = null; render(); window.scrollTo(0, 0); }),
    closeSheet: () => closeSheet(),
    heroReport: () => { month = C.ymOf(today()); goView('report'); },
    openPay: () => goView('pay'),
    openWeek: () => openWeek(),
    cloudOn: () => cloudPwSheet(false), cloudRestore: () => cloudPwSheet(true), cloudSave: () => cloudSave(), cloudRestoreGo: () => cloudRestoreGo(),
    cloudNow: () => cloudBackup(),
    cloudRestoreV: el => { if (cloudFound) cloudRestoreWith(cloudFound, Number(el.dataset.id)); },
    // from the first-time setup screen, Cancel goes back to it
    cloudCancel: () => { closeSheet(); if (!S.settings.setupDone && !S.txs.length) setTimeout(openSetup, 350); },
    cloudOff: async () => {
      const c = cloudGet(); if (!c) return;
      const del = await ask(L('أقفل النسخة المتشفرة. أمسح كمان النسخ اللي على السيرفر؟', 'Turn off the encrypted backup. Also delete the copies on the server?'), L('امسحها', 'Delete them'), L('سيبها', 'Keep them'));
      if (del) cloudForget(c);
      cloudSet(null); render();
      if (del) cloudDeletePending().then(() => toast(lsGet(CLOUD_DEL, []).some(x => x.id === c.id) ? L('النسخة اتقفلت، والنسخ اللي على السيرفر هتتمسح أول ما النت يرجع', 'Backup is off. The server copies will be deleted when you are online') : L('النسخة اتقفلت والنسخ اللي على السيرفر اتمسحت', 'Backup is off and the server copies are deleted')));
      else toast(L('النسخة المتشفرة اتقفلت', 'Encrypted backup is off'));
    },
    nOn: () => nOn(),
    nPaste: async () => {
      try { const t = await navigator.clipboard.readText(); if (t && $('#nServer')) { $('#nServer').value = t.trim(); actions.nSaveServer(); return; } } catch (e) { /* not allowed */ }
      toast(L('دوس جوه الخانة واختار لصق', 'Tap inside the box and choose Paste')); $('#nServer') && $('#nServer').focus();
    },
    nSaveServer: async () => {
      const v = readServerBox(); if (!v) { if (v === '') toast(L('الخانة فاضية', 'The box is empty')); return; }
      try { const j = await nFetch('/vapid', null, 8000); if (!j.publicKey) throw new Error(); done(L('السيرفر شغال', 'The server is working')); }
      catch (e) { toast(L('مقدرتش أوصل للسيرفر. اتأكد من العنوان والنت.', 'Could not reach the server. Check the address and the connection.'), null, null, 6000); }
    },
    nSaveTimes: () => {
      const n = ncfg(), patch = {};
      for (const k of ['card', 'fixed', 'eod', 'week']) {
        const t = ($('#nTime_' + k) || {}).value || n[k].time;
        patch[k] = Object.assign({}, n[k], { on: !!($('#nOn_' + k) || {}).checked, time: /^\d{2}:\d{2}$/.test(t) ? t : n[k].time });
        if (k === 'week' && $('#nDay_week')) patch.week.day = Number($('#nDay_week').value);
      }
      setN(patch); save(); notifySync(true); done(L('اتحفظ', 'Saved'));
    },
    nTest: async () => {
      const sub = await currentSub();
      try { const j = await nFetch('/test', { token: ncfg().token, endpoint: sub ? sub.endpoint : null, lang: LANG }); if (j.sent > 0) done(L('اتبعت. استنى الإشعار', 'Sent. Wait for the notification')); else throw new Error(); }
      catch (e) { toast(L('مقدرتش أبعت التجربة. جرب تقفل الإشعارات وتشغلها تاني.', 'Could not send the test. Try turning notifications off and on again.'), null, null, 6000); }
    },
    nOff: async () => {
      const sub = await currentSub();
      nFetch('/unregister', { token: ncfg().token, endpoint: sub ? sub.endpoint : null }).catch(() => {});
      if (sub) sub.unsubscribe().catch(() => {});
      setN({ on: false }); save(); render(); toast(L('الإشعارات اتقفلت', 'Notifications are off'));
    },
    openAdd: () => { openAdd(); const q = $('#quick'); if (q && !$('.qb-row')) { try { q.focus({ preventScroll: true }); } catch (e) { q.focus(); } } },
    openPaste, clipPaste: () => clipPaste(), parseSMS: () => parseSMSFlow(), applyStatement,
    manual: () => openEntry(newDraft()),
    withdraw: () => { pendingQuick = { type: 'withdraw', amount: null }; openWithdrawSheet(); },
    zeroCash: async () => {
      const cash = C.balances(S).cash;
      if (!(cash > 0)) return;
      if (!(await ask(L('أسجل ' + fmt(cash) + ' الباقيين على بند متنوعات وأصفّر الكاش؟', 'Record the remaining ' + fmt(cash) + ' under Miscellaneous and zero the cash?'), L('صفّر', 'Zero it'), L('لا', 'No')))) return;
      const tx = addTx({ type: 'expense', amount: cash, accountId: 'cash', cat: 'misc', note: L('باقي الكاش', 'Leftover cash'), merchant: '', date: nowKey(), source: 'quick' });
      save(); render(); toast(L('الكاش بقى صفر', 'Cash is now zero'), L('تراجع', 'Undo'), () => { removeTx(tx.id); save(); render(); });
    },
    quickAcc: el => {
      const p = pendingQuick; if (!p) return;
      if (p.type === 'withdraw') doWithdraw(el.dataset.id, p.amount); else saveQuickIncome(p, el.dataset.id);
      const q = $('#quick'); if (q) q.value = '';
    },
    quickCat: el => {
      const p = pendingQuick; if (!p) return;
      p.cat = el.dataset.id; p.learn = true;
      if (p.cat === 'car' && !p.sub) { pendingQuick = null; openEntry(newDraft({ amount: p.amount, cat: 'car', note: p.label, accountId: p.accountId, source: 'quick', quickLabel: p.label })); return; }
      saveQuickExpense(p); const q = $('#quick'); if (q) q.value = '';
    },
    quickMore: () => { if (pendingQuick) { pendingQuick.showAll = true; refreshQuick(); } },
    quickCancel: () => { pendingQuick = null; refreshQuick(); },
    qbLog: () => { const b = draft && quickBtn(draft.qbKey); if (b) logQuickButton(b, C.toNum(C.normDigits($('#qbAmount').value))); },
    qbHide: () => {
      const key = draft && draft.qbKey; if (!key) return;
      S.settings.hiddenQuick = (S.settings.hiddenQuick || []).concat([key]); save(); closeSheet();
      toast(L('اتخفى الزرار. ترجّعه من الإعدادات.', 'Button hidden. Bring it back from Settings.'), L('تراجع', 'Undo'), () => { S.settings.hiddenQuick = S.settings.hiddenQuick.filter(k => k !== key); save(); });
    },
    unhideQuick: () => { S.settings.hiddenQuick = []; save(); render(); toast(L('رجعت الأزرار', 'Buttons restored')); },
    openOwed: () => goView('owed'),
    newLend: el => openEntry(newDraft({ type: 'lend', lendKind: el.dataset.kind === 'person' ? 'person' : 'work' })),
    repayLend: el => newRepay(el.dataset.id),
    saveRepay: () => saveRepay(),
    smsAsRepay: el => {
      readEntry(); const d = draft;
      const l = S.txs.find(t => t.id === el.dataset.id && t.type === 'lend'); if (!l) return;
      const left = C.lendLeft(S, l.id);
      openEntry(Object.assign(d, { type: 'repay', ofId: l.id, amount: d.amount > 0 ? d.amount : left, accountId: d.accountId && acc(d.accountId) && acc(d.accountId).type !== 'card' ? d.accountId : null }));
    },
    saveQMerchant: el => saveQMerchant(el.dataset.id),
    pickMsgAcc: el => {
      readEntry(); const d = draft, id = el.dataset.id;
      if (d.incoming) d.toAccountId = id; else d.accountId = id;
      d.msgAcc = id; d.accountSure = true;
      const y = $('#sheet').scrollTop; openEntry(d); $('#sheet').scrollTop = y;
    },
    showAccount: el => { txAccountFilter = el.dataset.id; txCatFilter = null; txQuery = ''; txMode = 'list'; month = C.ymOf(today()); goView('txs'); },
    editTx: el => editTx(el.dataset.id),
    setType: el => setType(el.dataset.id, el.dataset.kind),
    setIncome: el => { readEntry(); draft.incomeKind = el.dataset.id; openEntry(draft); },
    setCat: el => {
      readEntry(); draft.cat = el.dataset.id; draft.catWarn = false; if (draft.cat !== 'car') draft.sub = null;
      if (draft.type === 'expense' && !draft.editingId) { const f = C.suggestFixed(S, draft); if (f) draft.fixedId = f; }
      const y = $('#sheet').scrollTop; openEntry(draft); $('#sheet').scrollTop = y;
      if (draft.noRecipient && !draft.editingId && draft.type === 'expense') { const w = $('#fMerchant'); if (w && !w.value) w.focus(); }
    },
    setSub: el => { readEntry(); draft.sub = el.dataset.id; const y = $('#sheet').scrollTop; openEntry(draft); $('#sheet').scrollTop = y; },
    saveEntry: () => saveEntry(), deleteTx: () => deleteTx(), skipPaired,
    toggleInsta: () => {
      readEntry(); const d = draft;
      if (instaOn(d)) { d.feePick = null; d.instapay = false; }
      else { d.feePick = 'insta'; if (!(d.fee > 0)) d.feeTouched = false; }
      openEntry(d);
    },
    setFee: el => { readEntry(); const n = +el.dataset.id; draft.fee = draft.fee === n ? 0 : n; draft.feeTouched = true; openEntry(draft); },
    fxFee: () => { readEntry(); const d = draft; d.feePick = 'fx'; d.feeTouched = false; if (!(d.amount > 0)) toast(L('اكتب المبلغ الأول', 'Enter the amount first')); openEntry(d); },
    wFeeSet: el => { const i = $('#wFee'); if (i) i.value = i.value === el.dataset.id ? '' : el.dataset.id; },
    toInstalment: () => { readEntry(); const t = S.txs.find(x => x.id === draft.editingId); if (t) openInst(null, t); },
    payCard: () => openPayCard(), confirmPayCard, pcRead: () => pcRead(), pcClip: () => pcClip(),
    newInst: () => openInst(null), editInst: el => openInst(S.instalments.find(x => x.id === el.dataset.id)), saveInst, deleteInst: () => deleteInst(),
    monthPrev: () => { month = C.addMonths(month, -1); calSel = null; render(); },
    monthNext: () => { const n = C.addMonths(month, 1); if (n <= C.ymOf(today())) { month = n; calSel = null; render(); } },
    txMode: el => { txMode = el.dataset.id; txQuery = ''; render(); },
    calDay: el => { calSel = el.dataset.id; render(); },
    catTxs: el => { txCatFilter = el.dataset.id; txQuery = ''; txMode = 'list'; if (view !== 'report') month = C.ymOf(today()); goView('txs'); },
    clearCat: () => { txCatFilter = null; render(); },
    trendCat: el => { trendCat = el.dataset.id; render(); },
    goYear: () => { yearSel = Number(month.slice(0, 4)); goView('year'); },
    yearPrev: () => { const y = yearSel - 1; if (y >= firstYear()) { yearSel = y; render(); } },
    yearNext: () => { const y = yearSel + 1; if (y <= Number(today().slice(0, 4))) { yearSel = y; render(); } },
    yearMonth: el => { month = el.dataset.id; goView('report'); },
    monthPDF: () => monthPDF(),
    exportXLSX: () => exportXLSX(),
    sharePending: () => sharePending(),
    rowDup: el => dupTx(el.dataset.id),
    rowDel: el => { const id = el.dataset.id; closeSheet(); quickDelete(id); },
    goBack: () => goBack(),
    toggleHide: () => { const on = !document.documentElement.classList.contains('hide-n'); document.documentElement.classList.toggle('hide-n', on); try { localStorage.setItem(HIDE_KEY, on ? '1' : '0'); } catch (e) { /* ok */ } haptic(); render(); },
    openSetup, saveSetup, editAccount: el => editAccount(el.dataset.id), saveAccount, adjustBalance, saveAdjust,
    saveGeneral: () => {
      S.settings.namePrefix = $('#setName').value.trim();
      S.settings.quickAccount = $('#setQuick').value;
      if ($('#setStart').value) S.trackingStart = $('#setStart').value;
      const num = (id, def) => { const raw = $(id).value.trim(); const n = C.toNum(C.normDigits(raw)); return raw !== '' && isFinite(n) && n >= 0 ? n : def; };
      const cfg = C.feeCfg(S.settings);
      S.settings.feeRate = num('#setFeeRate', cfg.rate); S.settings.feeMin = num('#setFeeMin', cfg.min); S.settings.feeMax = Math.max(num('#setFeeMax', cfg.max), S.settings.feeMin);
      S.settings.fxRate = num('#setFxRate', cfg.fx);
      save(); render(); toast(L('اتحفظ', 'Saved'));
    },
    cardDaysLater: () => { S.settings.cardDaysLater = true; save(); render(); toast(L('تمام، لما تعرفهم حدّدهم من الكارت في الإعدادات.', 'OK. When you know them, set them on the card in Settings.')); },
    openMoney: () => openMoney(),
    openSpend: () => openSpend(),
    moneyAcc: el => { const id = el.dataset.id; closeSheet(); actions.showAccount({ dataset: { id } }); },
    monthStartDone: el => { S.settings.monthStartSeen = el.dataset.id; save(); render(); },
    partialOk: el => { S.settings.partialOk = el.dataset.id; save(); render(); },
    setLockAfter: el => { S.settings.lockAfter = Number(el.dataset.id); save(); render(); },
    setTheme: el => { S.settings.theme = el.dataset.id; save(); applyTheme(); render(); },
    setAccent: el => { S.settings.accent = el.dataset.id; save(); applyTheme(); render(); },
    setLang: el => { S.settings.lang = el.dataset.id === 'en' ? 'en' : 'ar'; save(); applyLang(); renderTabs(); render(); },
    saveGoal: () => {
      const amount = C.toNum(C.normDigits($('#gAmount').value));
      if (!(amount > 0)) { toast(L('اكتب المبلغ المطلوب', 'Enter the target amount')); return; }
      const accounts = $$('[data-gacc]').filter(x => x.checked).map(x => x.dataset.gacc);
      S.settings.goal = { amount: C.round2(amount), date: $('#gDate').value || null, accounts };
      save(); render(); toast(accounts.length ? L('اتحفظ الهدف', 'Goal saved') : L('اتحفظ الهدف. اختار حساب واحد على الأقل علشان يتحسب التقدم.', 'Goal saved. Choose at least one account so progress can be counted.'));
    },
    clearGoal: async () => { if (await ask(L('أمسح هدف الادخار؟', 'Remove the savings goal?'), L('امسح', 'Remove'), L('لا', 'No'))) { S.settings.goal = null; save(); render(); } },
    editFixed: el => editFixed(el.dataset.id), saveFixed, deleteFixed: () => deleteFixed(), payFixed: el => payFixed(el.dataset.id),
    editCat: el => editCat(el.dataset.id), saveCat,
    delWord: el => { delete S.words[el.dataset.id]; save(); render(); },
    delMerchant: el => { delete S.merchants[el.dataset.id]; save(); render(); },
    backup: () => backup(), restore, exportCSV, importSetup: () => { const f = $('#setupFile'); if (f) { f.value = ''; f.click(); } },
    setPin, savePin: () => savePin(), removePin: () => removePin(),
    addFace: () => addFace(), removeFace: () => { S.settings.faceId = null; save(); render(); toast(L('اتشال Face ID', 'Face ID removed')); },
    resetAll: async () => {
      if (!(await ask(L('أمسح كل البيانات؟ مفيش رجوع غير من نسخة احتياطية.', 'Erase all data? There is no way back except a backup.'), L('امسح كله', 'Erase all'), L('لا', 'No')))) return;
      if (!(await ask(L('متأكد؟ كل الحركات والإعدادات هتتمسح.', 'Are you sure? All transactions and settings will be erased.'), L('أيوه، امسح', 'Yes, erase'), L('لا', 'No')))) return;
      const keepN = S.settings.notify; S = C.defaultState(); S.settings.notify = keepN; save(); notifySync(true); applyLang(); applyTheme(); renderTabs(); view = 'home'; render();
    }
  };
  function openWithdrawSheet() {
    draft = {};
    openSheet('<h2>' + L('سحبت فلوس', 'I withdrew cash') + '</h2><label class="f">' + L('المبلغ', 'Amount') + '</label><input id="wAmount" inputmode="decimal" placeholder="500"><label class="f">' + L('من حساب', 'From account') + '</label><select id="wFrom">' +
      accOptions(S.settings.withdrawAccount || 'bank1', a => a.type === 'bank') + '</select>' +
      '<label class="f">' + L('رسوم السحب (اختياري)', 'Withdrawal fee (optional)') + '</label><div class="chips">' + [5, 7].map(n => '<button type="button" class="chip" data-action="wFeeSet" data-id="' + n + '">' + n + '</button>').join('') + '</div><input id="wFee" type="text" inputmode="decimal" placeholder="0">' +
      '<div class="btns"><button class="btn-main" data-action="saveWithdraw">' + L('سجّل', 'Record') + '</button><button data-action="closeSheet">' + L('إلغاء', 'Cancel') + '</button></div>');
  }
  actions.saveWithdraw = () => {
    const v = C.toNum(C.normDigits($('#wAmount').value));
    if (!(v > 0)) { toast(L('اكتب المبلغ', 'Enter the amount')); return; }
    const from = $('#wFrom').value, wf = $('#wFee') ? C.toNum(C.normDigits($('#wFee').value)) : 0; closeSheet(); doWithdraw(from, v, wf > 0 ? wf : 0);
  };

  // long press on a quick button: change the amount or hide it
  let lpTimer = null, lpFired = false, lpX = 0, lpY = 0;
  let lastTouch = 0;
  function lpStart(e) {
    if (e.touches) lastTouch = Date.now(); else if (Date.now() - lastTouch < 800) return;
    lpFired = false; clearTimeout(lpTimer);
    const el = e.target.closest && e.target.closest('[data-qb]'); if (!el) return;
    const pt = e.touches ? e.touches[0] : e; lpX = pt.clientX; lpY = pt.clientY;
    lpTimer = setTimeout(() => { lpFired = true; openQuickAmount(el.dataset.qb); }, 500);
  }
  function lpMove(e) { if (!lpTimer) return; const pt = e.touches ? e.touches[0] : e; if (Math.abs(pt.clientX - lpX) > 10 || Math.abs(pt.clientY - lpY) > 10) { clearTimeout(lpTimer); lpTimer = null; } }
  function lpEnd() { clearTimeout(lpTimer); lpTimer = null; if (lpFired) setTimeout(() => { lpFired = false; }, 400); }
  document.addEventListener('touchstart', lpStart, { passive: true });
  document.addEventListener('touchmove', lpMove, { passive: true });
  document.addEventListener('touchend', lpEnd); document.addEventListener('touchcancel', lpEnd);
  document.addEventListener('mousedown', lpStart); document.addEventListener('mousemove', lpMove); document.addEventListener('mouseup', lpEnd);
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('[data-qb]')) e.preventDefault(); });

  // ---------- row gestures and edge swipe ----------
  // delete at once with Undo (the swipe and the long-press menu); Undo puts back exactly what was there
  async function quickDelete(id) {
    const t = S.txs.find(x => x.id === id); if (!t) { render(); return; }
    const back = t.type === 'lend' ? C.repaidOf(S, id) : 0;
    if (back > 0 && !(await ask(L('أمسح الحركة دي؟ هيتمسح معاها الفلوس اللي رجعت منها (' + fmt(back) + ').', 'Delete this transaction? The money that came back for it (' + fmt(back) + ') is deleted too.'), L('امسح', 'Delete'), L('لا', 'No')))) { render(); return; }
    const before = S.txs.slice(), logs = {};
    [t.smsHash, t.otherSmsHash].forEach(h => { if (h && S.smsLog && h in S.smsLog) { logs[h] = S.smsLog[h]; delete S.smsLog[h]; } });
    removeTx(id);
    const gone = before.map((x, i) => ({ x, i })).filter(o => !S.txs.some(a => a.id === o.x.id));
    save(); render(); haptic();
    // Undo puts back only what this delete took, so anything added since stays
    toast(L('اتمسحت', 'Deleted'), L('تراجع', 'Undo'), () => { gone.forEach(o => { if (!S.txs.some(a => a.id === o.x.id)) S.txs.splice(Math.min(o.i, S.txs.length), 0, o.x); }); S.smsLog = S.smsLog || {}; Object.assign(S.smsLog, logs); save(); render(); });
  }
  const DUP_TYPES = ['expense', 'income', 'transfer', 'refund'];
  // Duplicate opens the Add screen filled like this entry, dated now; nothing is saved until Save
  function dupTx(id) {
    const t = S.txs.find(x => x.id === id); if (!t || DUP_TYPES.indexOf(t.type) < 0) return;
    const c = Object.assign({}, t);
    // a new entry: no SMS or bank reference, and no fixed link, so the "already paid this month" check still runs
    ['id', 'smsHash', 'otherSmsHash', 'pairedIn', 'feeOf', 'createdAt', 'addedAt', 'ref', 'fixedId', 'fee'].forEach(k => delete c[k]);
    openEntry(newDraft(Object.assign(c, { editingId: null, date: nowKey(), source: 'manual', warnings: [] })));
  }
  function rowMenu(id) {
    const t = S.txs.find(x => x.id === id); if (!t) return;
    draft = { rowMenu: id };
    openSheet('<h2><bdi>' + esc(txTitle(t)) + '</bdi></h2><p class="muted small">' + esc(dateLabel(t.date)) + '</p><div class="rowmenu">' +
      (DUP_TYPES.indexOf(t.type) >= 0 ? '<button data-action="rowDup" data-id="' + esc(id) + '">' + ic('plus', 'sm') + ' ' + L('كرر الحركة', 'Duplicate') + '</button>' : '') +
      '<button data-action="editTx" data-id="' + esc(id) + '">' + ic('pencil', 'sm') + ' ' + L('عدّل', 'Edit') + '</button>' +
      '<button class="btn-red" data-action="rowDel" data-id="' + esc(id) + '">' + ic('trash', 'sm') + ' ' + L('امسح', 'Delete') + '</button></div>');
  }
  // the click that follows a swipe or a long press is not a tap: a swipe only hides it on the page, a long press everywhere
  let swallowClick = 0, swallowAll = false;
  document.addEventListener('click', e => {
    if (Date.now() >= swallowClick) return;
    if (!swallowAll && !(e.target.closest && e.target.closest('#view'))) return;
    e.stopPropagation(); e.preventDefault();
  }, true);
  (function gestures() {
    const EDGE = 24, SWIPE_DEL = 110, SWIPE_EDIT = 90;
    let g = null, rowLp = null, lpHeld = false;
    const clear = () => { clearTimeout(rowLp); rowLp = null; };
    document.addEventListener('touchstart', e => {
      g = null; clear(); swallowClick = 0;
      if (!e.touches || e.touches.length !== 1 || sheetOpen() || !$('#askWrap').hidden) return;
      const t = e.touches[0], rtl = document.documentElement.dir === 'rtl', w = window.innerWidth || 400;
      const fromEdge = rtl ? (w - t.clientX) < EDGE : t.clientX < EDGE;
      if (fromEdge && BACK[view]) { g = { kind: 'edge', x0: t.clientX, y0: t.clientY, d: 0, lock: null, rtl }; return; }
      const row = e.target.closest && e.target.closest('#view .item[data-action="editTx"]');
      if (!row) {
        const inMonth = (view === 'report' || (view === 'txs' && txMode === 'list' && !txQuery.trim())) && e.target.closest && e.target.closest('#view') && !e.target.closest('.chiprow, .wallet, input, select, textarea, .pie');
        if (inMonth) g = { kind: 'month', x0: t.clientX, y0: t.clientY, dx: 0, lock: null, rtl };
        return;
      }
      g = { kind: 'row', row, id: row.dataset.id, x0: t.clientX, y0: t.clientY, dx: 0, lock: null, bg: null };
      rowLp = setTimeout(() => { rowLp = null; if (!g || g.lock) return; g = null; lpHeld = true; haptic(); rowMenu(row.dataset.id); }, 500);
    }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (!g || !e.touches) return;
      const t = e.touches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0;
      if (!g.lock) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { g.lock = 'x'; clear(); if (g.row) g.row.style.transition = 'none'; }
        else if (Math.abs(dy) > 10) { clear(); g = null; return; }
        else return;
      }
      if (g.kind === 'month') { g.dx = dx; const v = $('#view'); v.style.transition = 'none'; v.style.transform = 'translateX(' + (dx * 0.25) + 'px)'; return; }
      if (g.kind === 'edge') {
        g.d = Math.max(0, g.rtl ? -dx : dx);
        const v = $('#view'); v.style.transition = 'none'; v.style.transform = 'translateX(' + (g.rtl ? -g.d : g.d) + 'px)';
        return;
      }
      g.dx = dx;
      if (!g.bg) {
        const bg = document.createElement('div'); bg.className = 'swipe-bg'; bg.setAttribute('aria-hidden', 'true');
        bg.innerHTML = '<span class="sw-edit">' + ic('pencil', 'sm') + ' ' + L('عدّل', 'Edit') + '</span><span class="sw-del">' + L('امسح', 'Delete') + ' ' + ic('trash', 'sm') + '</span>';
        bg.style.top = g.row.offsetTop + 'px'; bg.style.height = g.row.offsetHeight + 'px';
        g.row.parentNode.insertBefore(bg, g.row); g.row.classList.add('swiping'); g.bg = bg;
      }
      g.bg.classList.toggle('to-del', dx < 0); g.bg.classList.toggle('to-edit', dx > 0);
      g.bg.classList.toggle('armed', dx < -Math.max(SWIPE_DEL, g.row.offsetWidth * 0.4) || dx > SWIPE_EDIT);
      g.row.style.transform = 'translateX(' + dx + 'px)';
    }, { passive: true });
    function end(e) {
      clear();
      if (e && e.type === 'touchcancel' && g && g.lock) { g.d = 0; g.dx = 0; } // a cancelled touch only puts things back
      if (lpHeld) { lpHeld = false; swallowClick = Date.now() + 400; swallowAll = true; } // the lift after a long press must not tap the menu
      const x = g; g = null;
      if (!x || !x.lock) return;
      swallowClick = Date.now() + 400; swallowAll = false;
      if (x.kind === 'month') {
        const v = $('#view'); v.style.transition = 'transform var(--dur) var(--ease-out)'; v.style.transform = ''; setTimeout(() => { v.style.transition = ''; }, 300);
        if (Math.abs(x.dx) > 70) {
          const older = x.rtl ? x.dx < 0 : x.dx > 0; // a swipe to the right shows the month before (mirrored in Arabic)
          const m0 = month;
          if (older) actions.monthPrev(); else { const n = C.addMonths(month, 1); if (n <= C.ymOf(today())) actions.monthNext(); }
          if (month !== m0) haptic();
        }
        return;
      }
      if (x.kind === 'edge') {
        const v = $('#view');
        if (x.d > 80) {
          v.style.transition = 'transform var(--dur) var(--ease-out)'; v.style.transform = 'translateX(' + (x.rtl ? '-' : '') + '100%)';
          setTimeout(() => { v.style.transition = ''; v.style.transform = ''; haptic(); const b = BACK[view]; if (b) { view = b; pendingQuick = null; render(); window.scrollTo(0, 0); } }, reduceMotion() ? 0 : 260);
        } else { v.style.transition = 'transform var(--dur) var(--ease-out)'; v.style.transform = ''; setTimeout(() => { v.style.transition = ''; }, 300); }
        return;
      }
      const row = x.row, bg = x.bg;
      const reset = () => { row.style.transition = 'transform var(--dur) var(--ease-out)'; row.style.transform = ''; setTimeout(() => { row.style.transition = ''; row.classList.remove('swiping'); if (bg) bg.remove(); }, 280); };
      if (x.dx < -Math.max(SWIPE_DEL, row.offsetWidth * 0.4)) { quickDelete(x.id); if (bg && bg.isConnected) bg.remove(); }
      else if (x.dx > SWIPE_EDIT) { reset(); haptic(); editTx(x.id); }
      else reset();
    }
    document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
  })();

  // a bank logo that fails to load turns back into the bank's short name in its colour
  document.addEventListener('error', e => {
    const im = e.target;
    if (!im || im.tagName !== 'IMG' || !im.dataset.fallback) return;
    const p = im.parentNode; if (p) p.classList.add('no-logo');
    im.replaceWith(document.createTextNode(im.alt));
  }, true);
  document.addEventListener('click', e => {
    const qb = e.target.closest('[data-qb]');
    if (qb) {
      e.preventDefault();
      if (lpFired) { lpFired = false; return; }
      const b = quickBtn(qb.dataset.qb); if (b) logQuickButton(b, b.amount);
      return;
    }
    const el = e.target.closest('[data-action],[data-tab]');
    if (!el) return;
    const a = el.dataset.action || (el.dataset.tab ? 'tab' : null);
    // a tap on the tick switch keeps its default, so the switch still toggles and the phone ticks
    if (a && actions[a]) { if (!(e.target.closest && e.target.closest('.hap'))) e.preventDefault(); actions[a](el); }
  });
  document.addEventListener('submit', e => { if (e.target.id === 'quickForm') onQuickSubmit(e); });
  document.addEventListener('input', e => {
    if (e.target.id === 'txSearch') { txQuery = e.target.value; refreshTxBody(); }
    if (['fAmount', 'fMerchant', 'fFee'].includes(e.target.id)) syncFee();
    if (e.target.id === 'fAmount') kpShow();
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'aBank' && $('#aSpend') && draft && draft.acc) { const a0 = acc(draft.acc); if (a0 && a0.spend == null && $('#aSpend').checked === $('#aSpend').defaultChecked) { $('#aSpend').checked = e.target.value === 'CIB'; $('#aSpend').defaultChecked = $('#aSpend').checked; } }
    if (e.target.id === 'accFilter') { txAccountFilter = e.target.value; render(); }
    if (e.target.id === 'fAcc') syncFee();
    if (e.target.id === 'fFixed') { readEntry(); const y = $('#sheet').scrollTop; openEntry(draft); $('#sheet').scrollTop = y; }
    if (e.target.id === 'fTo' && draft && draft.type === 'transfer') { // cash <-> bank changes the fee box (ATM buttons or InstaPay)
      const was = acc(draft.toAccountId), now = acc(e.target.value || null);
      readEntry();
      if (((was && was.type) === 'cash') !== ((now && now.type) === 'cash') || ((was && was.type) === 'card') !== ((now && now.type) === 'card')) { draft.fee = 0; draft.instapay = false; draft.feePick = null; draft.feeTouched = false; openEntry(draft); }
    }
    if (e.target.id === 'restoreFile') onRestoreFile(e);
    if (e.target.id === 'setupFile') onSetupFile(e);
  });
  // remember which collapsible sections are open ("toggle" does not bubble, so listen in the capture phase)
  document.addEventListener('toggle', e => {
    const d = e.target;
    if (d && d.dataset && d.dataset.sec) { if (d.open) openSecs.add(d.dataset.sec); else openSecs.delete(d.dataset.sec); }
  }, true);
  // iOS Safari shows :active (the press effect) only when a touch listener exists
  document.addEventListener('touchstart', () => {}, { passive: true });

  // ---------- start ----------
  load();
  applyLang(); applyTheme(); renderTabs();
  if (C.rollDueDate(acc('card'), today())) save();
  render();
  const SEEN_KEY = 'masarefy_seen';
  const lastSeen = () => { try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch (e) { return 0; } };
  const markSeen = () => { try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch (e) {} };
  if (S.settings.pinHash && C.lockDue(lastSeen(), Date.now(), S.settings.lockAfter)) showLock();
  else if (!S.settings.setupDone && !S.txs.length) openSetup();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    let reloading = false;
    const offerUpdate = w => toast(L('في نسخة جديدة من التطبيق', 'A new version of the app is ready'), L('حدّث', 'Update'), () => w.postMessage('skipWaiting'), 15000);
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w); });
      });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    }).catch(() => {});
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'open') openRoute(e.data.url); });
  window.addEventListener('hashchange', () => openRoute(location.hash));
  if (location.hash && !(!S.settings.setupDone && !S.txs.length)) openRoute(location.hash);
  notifySync(true); cloudDaily();
  // refresh "today" when coming back to the app
  let hiddenAt = 0;
  window.addEventListener('pagehide', () => { if ($('#lock').hidden) markSeen(); notifySync(true); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); if ($('#lock').hidden) markSeen(); notifySync(true); return; }
    if (S.settings.pinHash && hiddenAt && C.lockDue(hiddenAt, Date.now(), S.settings.lockAfter) && $('#lock').hidden) showLock();
    else if (!$('#lock').hidden && $('#lock')._tryFace) $('#lock')._tryFace(true); // back to the app with the lock still up: try Face ID again
    if (C.rollDueDate(acc('card'), today())) save();
    if (!sheetOpen()) render();
    notifySync(true); cloudDaily();
  });
  window.__app = { get state() { return S; }, actions, render, C };
})();
