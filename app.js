/* مصاريفي - UI */
(function () {
  'use strict';
  const C = window.Core;
  const KEY = 'masarefy_v1';
  const COLORS = ['#0f766e', '#e67e22', '#2e86c1', '#8e44ad', '#c0392b', '#16a085', '#d4ac0d', '#7f8c8d', '#e84393', '#27ae60', '#34495e'];
  let S;
  let view = 'home';
  let month = C.ymOf(today());
  let txAccountFilter = 'all';
  let pendingQuick = null; // quick entry waiting for a category or account
  let draft = null;        // entry sheet state
  let toastTimer = null;
  let lastView = null;
  const openSecs = new Set(); // collapsible sections the user opened (kept across re-renders)

  // ---------- basics ----------
  function today() { return C.dateKey(new Date()); }
  function nowKey() { return C.dateTimeKey(new Date()); }
  function load() {
    try { const raw = localStorage.getItem(KEY); S = raw ? C.migrate(JSON.parse(raw)) : C.defaultState(); }
    catch (e) { S = C.defaultState(); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('مقدرتش أحفظ البيانات. اعمل نسخة احتياطية حالًا.'); }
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
  function cur(n, cls) { return money(n, cls) + ' <span class="small muted">ج</span>'; }
  function acc(id) { return C.account(S, id); }
  function accName(id) { const a = acc(id); return a ? a.name : ''; }
  function cat(id) { return C.catById(S, id); }
  function dayLabel(d) {
    const [y, m, dd] = d.slice(0, 10).split('-').map(Number);
    const t = today();
    if (d.slice(0, 10) === t) return 'النهارده';
    const yest = C.dateKey(new Date(Date.now() - 86400000));
    if (d.slice(0, 10) === yest) return 'امبارح';
    return dd + ' ' + C.MONTHS[m - 1] + (y !== new Date().getFullYear() ? ' ' + y : '');
  }
  function dateLabel(d) { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-').map(Number); return dd + ' ' + C.MONTHS[m - 1] + ' ' + y; }
  function catUsage() {
    const n = {};
    for (const t of S.txs) if (t.cat) n[t.cat] = (n[t.cat] || 0) + 1;
    return S.categories.slice().sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0));
  }
  function bankAccounts() { return S.accounts.filter(a => a.type === 'bank'); }

  // ---------- toast ----------
  function toast(msg, actionLabel, onAction, ms, ok) {
    const el = $('#toast');
    el.innerHTML = (ok ? '<span class="tick" aria-hidden="true">✓</span>' : '') + '<span>' + esc(msg) + '</span>' + (actionLabel ? '<button type="button" id="toastBtn">' + esc(actionLabel) + '</button>' : '');
    el.classList.toggle('ok', !!ok);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    el.hidden = false;
    if (actionLabel) $('#toastBtn').onclick = () => { el.hidden = true; onAction && onAction(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms || (actionLabel ? 6000 : 3000));
  }
  function done(msg, actionLabel, onAction) { toast(msg, actionLabel, onAction, null, true); }

  // ---------- confirm dialog ----------
  function ask(msg, okLabel, cancelLabel) {
    return new Promise(resolve => {
      const wrap = $('#askWrap');
      $('#askBox').innerHTML = '<p>' + esc(msg) + '</p><div class="btns"><button class="btn-main" id="askOk">' + esc(okLabel || 'تمام') +
        '</button><button id="askNo">' + esc(cancelLabel || 'لا') + '</button></div>';
      wrap.hidden = false;
      const done = v => { wrap.hidden = true; $('#askBox').innerHTML = ''; resolve(v); };
      $('#askOk').onclick = () => done(true);
      $('#askNo').onclick = () => done(false);
    });
  }
  function inDays(n) {
    if (n === 0) return 'النهارده';
    if (n === 1) return 'بكرة';
    if (n === 2) return 'بعد يومين';
    return 'بعد ' + n + (n <= 10 ? ' أيام' : ' يوم');
  }
  function daysAgo(n) { return n === 1 ? 'من يوم' : n === 2 ? 'من يومين' : 'من ' + n + (n <= 10 ? ' أيام' : ' يوم'); }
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
    if (!S.settings.setupDone) out.push({ cls: 'info', text: 'كمّل الإعداد: الأرصدة الافتتاحية وآخر أرقام الحسابات.', btn: 'الإعداد', action: 'openSetup' });
    const card = C.cardInfo(S, 'card', t);
    if (card && card.dueDate && card.daysToDue != null && !card.statementPaid) {
      const need = card.statementTotal != null ? ' المطلوب ' + fmt(card.minDue || 0) + ' حد أدنى من ' + fmt(card.statementTotal) + '.' : '';
      if (card.daysToDue >= 0 && card.daysToDue <= 5) out.push({ cls: card.daysToDue <= 1 ? 'red' : '', text: (card.daysToDue === 0 ? 'النهارده آخر يوم لسداد الكارت.' : 'سداد الكارت ' + inDays(card.daysToDue) + '، يوم ' + dateLabel(card.dueDate) + '.') + need, btn: 'سجّل سداد', action: 'payCard' });
      else if (card.daysToDue < 0 && card.daysToDue > -10 && card.statementTotal != null) out.push({ cls: 'red', text: 'ميعاد سداد الكارت كان يوم ' + dateLabel(card.dueDate) + '. لو دفعت سجّل السداد.', btn: 'سجّل سداد', action: 'payCard' });
    }
    for (const f of C.fixedStatus(S, C.ymOf(t), t)) {
      if (f.dueSoon) out.push({ cls: '', text: f.item.name + ' ميعاده يوم ' + dateLabel(f.dueDate) + '، حوالي ' + fmt(f.item.amount + (f.item.fee || 0)) + ' ج.', btn: 'سجّله', action: 'payFixed', id: f.item.id });
      else if (f.overdue && f.item.day > 1) out.push({ cls: '', text: f.item.name + ' لسه متسجلش الشهر ده.', btn: 'سجّله', action: 'payFixed', id: f.item.id });
    }
    if (!isStandalone() && /iPhone|iPad|iPod/.test(navigator.userAgent) && !S.settings.homeTipDone)
      out.unshift({ cls: 'red', text: 'ضيف التطبيق للشاشة الرئيسية الأول، وسجّل منه هو بس. البيانات اللي في سفاري مش بتنتقل للتطبيق.', btn: 'فهمت', action: 'homeTipDone' });
    const lb = S.settings.lastBackup;
    const ref = lb || S.createdAt;
    const days = (Date.now() - new Date(ref).getTime()) / 86400000;
    if (S.txs.length && days >= 7) out.push({ cls: '', text: lb ? 'آخر نسخة احتياطية ' + daysAgo(Math.floor(days)) + '.' : 'لسه معملتش نسخة احتياطية.', btn: 'اعمل نسخة', action: 'backup' });
    return out;
  }
  function bannersHTML() {
    return reminders().map(r => '<div class="banner ' + r.cls + '"><span>' + esc(r.text) + '</span><button data-action="' + r.action + '"' + (r.id ? ' data-id="' + esc(r.id) + '"' : '') + '>' + esc(r.btn) + '</button></div>').join('');
  }

  // ---------- render ----------
  function render() {
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === view));
    const titles = { home: 'مصاريفي', txs: 'الحركات', report: 'تقرير الشهر', card: 'الكارت والأقساط', settings: 'الإعدادات' };
    $('#title').textContent = titles[view];
    const v = $('#view');
    if (view !== lastView) { v.classList.remove('fade'); void v.offsetWidth; v.classList.add('fade'); lastView = view; }
    if (view === 'home') v.innerHTML = homeHTML();
    else if (view === 'txs') v.innerHTML = txsHTML();
    else if (view === 'report') v.innerHTML = reportHTML();
    else if (view === 'card') v.innerHTML = cardHTML();
    else v.innerHTML = settingsHTML();
  }

  function monthNav() {
    const next = C.addMonths(month, 1);
    const canNext = next <= C.ymOf(today());
    return '<div class="monthnav"><button class="btn-ghost" data-action="monthPrev">الشهر اللي فات</button><b>' + C.monthLabel(month) +
      '</b><button class="btn-ghost" data-action="monthNext"' + (canNext ? '' : ' disabled style="opacity:.3"') + '>الشهر اللي بعده</button></div>';
  }

  // ----- home -----
  function homeHTML() {
    const t = today(), ym = C.ymOf(t);
    const rep = C.monthReport(S, ym, t);
    const bal = C.balances(S);
    const cash = bal.cash || 0;
    const upcoming = C.round2(C.instalmentsDueInMonth(S, ym) - rep.instThisMonth);
    let h = bannersHTML();
    h += '<div class="card hero" data-action="heroReport"><div class="muted">صرفت من أول ' + C.MONTHS[+ym.slice(5) - 1] + ' لحد النهارده</div>' +
      '<div class="hero-n">' + money(rep.total) + ' <span class="hero-c">ج</span></div>' +
      (upcoming > 0 ? '<div class="muted small">وفي أقساط جاية الشهر ده ' + money(upcoming) + '، بتتحسب يوم خصمها</div>' : '') + '</div>';
    h += '<button class="btn-add" data-action="openAdd">➕ سجّل مصروف</button>';
    h += sec('home-money', '<h2>الكاش والحسابات</h2><span class="muted small">الكاش ' + money(cash) + '</span>',
      '<div class="row"><div><div class="muted">الكاش الباقي معاك</div><div class="big" style="font-size:26px">' + cur(cash) + '</div></div>' +
      '<div style="display:flex;flex-direction:column;gap:6px"><button data-action="withdraw">سحبت فلوس</button>' + (cash > 0 ? '<button class="btn-ghost" data-action="zeroCash">صفّر الباقي</button>' : '') + '</div></div>' +
      '<div class="list" style="margin-top:8px">' + S.accounts.filter(a => a.type !== 'card').map(a =>
      '<div class="item" data-action="showAccount" data-id="' + a.id + '"><div class="ic">' + (a.type === 'cash' ? '💵' : '🏦') + '</div><div class="tx"><b>' + esc(a.name) + '</b>' +
      (a.digits.length ? '<span class="ltr">…' + esc(a.digits.join(' / ')) + '</span>' : '') + '</div><div class="am">' + cur(bal[a.id]) + '</div></div>').join('') + '</div>');
    return h;
  }
  // a collapsible card; closed until the user opens it, and remembered while the app is open
  function sec(id, summaryHTML, body) {
    return '<details class="card sec" data-sec="' + id + '"' + (openSecs.has(id) ? ' open' : '') + '><summary>' + summaryHTML + '</summary>' + body + '</details>';
  }
  function openAdd() {
    pendingQuick = null;
    const qa = S.settings.quickAccount || 'cash';
    openSheet('<h2>سجّل مصروف</h2><form id="quickForm" class="quick" autocomplete="off"><input id="quick" type="text" enterkeyhint="done" placeholder="قهوة 50 أو سحبت 500" aria-label="اكتب المصروف"><button class="btn-main" type="submit">سجّل</button></form>' +
      '<div class="row small" style="margin-top:6px"><span class="muted">اكتب أو دوس على المايك في الكيبورد</span><select id="quickAcc" style="width:auto;padding:6px 30px 6px 10px;font-size:16px">' +
      S.accounts.map(a => '<option value="' + a.id + '"' + (a.id === qa ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></div>' +
      '<div id="quickArea"></div>' +
      '<div class="add-opts"><button data-action="openPaste">📩 الصق رسالة البنك</button><button data-action="withdraw">💵 سحبت فلوس</button><button data-action="manual">✍️ إدخال يدوي</button></div>');
  }
  // after a quick entry is saved from the add sheet, close it
  function closeQuickSheet() { if (sheetOpen() && $('#quickForm')) closeSheet(); }

  function quickAreaHTML() {
    const p = pendingQuick;
    if (!p) return '';
    if (p.type === 'withdraw' || p.type === 'salary' || p.type === 'income') {
      const q = p.type === 'withdraw' ? 'سحبت ' + fmt(p.amount) + ' من أنهي حساب؟' : (p.type === 'salary' ? 'المرتب ' + fmt(p.amount) + ' نزل في أنهي حساب؟' : 'الفلوس ' + fmt(p.amount) + ' دخلت أنهي حساب؟');
      const list = p.type === 'withdraw' ? bankAccounts() : S.accounts.filter(a => a.type !== 'card');
      return '<div class="warn">' + esc(q) + '<div class="chips">' + list.map(a => '<button class="chip" data-action="quickAcc" data-id="' + a.id + '">' + esc(a.name) + '</button>').join('') +
        '</div><div class="btns"><button class="btn-ghost" data-action="quickCancel">إلغاء</button></div></div>';
    }
    if (!(p.amount > 0)) return '<div class="warn">مش لاقي المبلغ. اكتب الكلمة والرقم، زي قهوة 50.</div>';
    const cats = catUsage();
    const shown = p.showAll ? cats : cats.slice(0, 8);
    return '<div class="warn">' + esc(p.label || 'المصروف') + ' بـ ' + fmt(p.amount) + '، اختار البند:<div class="chips">' +
      shown.map(c => '<button class="chip" data-action="quickCat" data-id="' + c.id + '">' + c.icon + ' ' + esc(c.name) + '</button>').join('') +
      (p.showAll ? '' : '<button class="chip" data-action="quickMore">بنود تانية…</button>') + '</div>' +
      (p.cat === 'car' ? '' : '') + '<div class="btns"><button class="btn-ghost" data-action="quickCancel">إلغاء</button></div></div>';
  }

  // ----- transactions -----
  function txsHTML() {
    const t = today();
    let rows = S.txs.filter(x => C.ymOf(x.date) === month).map(x => ({ tx: x, date: x.date }));
    const inst = C.instalmentEntries(S, month, t).map(e => ({ inst: e, date: e.date }));
    rows = rows.concat(inst);
    if (txAccountFilter !== 'all') rows = rows.filter(r => r.tx ? (r.tx.accountId === txAccountFilter || r.tx.toAccountId === txAccountFilter) : r.inst.accountId === txAccountFilter);
    rows.sort((a, b) => b.date.localeCompare(a.date));
    let h = monthNav();
    h += '<select id="accFilter"><option value="all">كل الحسابات</option>' + S.accounts.map(a => '<option value="' + a.id + '"' + (a.id === txAccountFilter ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>';
    if (!rows.length) return h + '<div class="card empty">مفيش حركات في الشهر ده.</div>';
    let lastDay = '';
    h += '<div class="card list">';
    for (const r of rows) {
      const d = r.date.slice(0, 10);
      if (d !== lastDay) { h += '<div class="daylabel">' + dayLabel(r.date) + '</div>'; lastDay = d; }
      h += r.tx ? txRow(r.tx) : instRow(r.inst);
    }
    return h + '</div>';
  }
  function txTitle(x) {
    if (x.type === 'transfer') return x.toAccountId === 'cash' ? 'سحب كاش' : (acc(x.toAccountId) && acc(x.toAccountId).type === 'card' ? 'سداد الكارت' : 'تحويل بين حساباتي');
    if (x.type === 'income') return x.incomeKind === 'salary' ? 'المرتب' : (x.merchant || 'فلوس واصلة');
    if (x.type === 'adjust') return 'تصحيح رصيد';
    return x.merchant || x.note || cat(x.cat).name;
  }
  function txRow(x) {
    let icon = '💸', sign = '', cls = 'out', sub = accName(x.accountId);
    if (x.type === 'expense') { icon = cat(x.cat).icon; sign = '−'; sub = cat(x.cat).name + (x.sub ? '، ' + x.sub : '') + ' · ' + accName(x.accountId); }
    else if (x.type === 'refund') { icon = '↩️'; sign = '+'; cls = 'in'; sub = 'مرتجع · ' + cat(x.cat).name + ' · ' + accName(x.accountId); }
    else if (x.type === 'income') { icon = '💰'; sign = '+'; cls = 'in'; }
    else if (x.type === 'transfer') { icon = '🔄'; cls = 'tr'; sub = accName(x.accountId) + ' ← ' + accName(x.toAccountId); }
    else if (x.type === 'adjust') { icon = '⚖️'; cls = 'tr'; sign = x.amount < 0 ? '−' : '+'; }
    const amt = x.type === 'adjust' ? Math.abs(x.amount) : x.amount + (x.type === 'expense' ? (x.fee || 0) : 0);
    return '<div class="item" data-action="editTx" data-id="' + x.id + '"><div class="ic">' + icon + '</div><div class="tx"><b>' + esc(txTitle(x)) + (x.fixedId ? ' <span class="small muted">ثابت</span>' : '') + '</b><span>' + esc(sub) + ' · <bdi class="n">' + x.date.slice(11, 16) + '</bdi></span></div>' +
      '<div class="am ' + cls + '">' + money(amt, '', sign) + '</div></div>';
  }
  function instRow(e) {
    return '<div class="item" data-action="tab" data-tab="card"><div class="ic">💳</div><div class="tx"><b><bdi>' + esc(e.merchant) + '</bdi></b><span>قسط ' + e.n + ' · ' + esc(accName(e.accountId)) + '</span></div><div class="am out">−' + money(e.amount) + '</div></div>';
  }

  // ----- report -----
  function reportHTML() {
    const t = today();
    const r = C.monthReport(S, month, t);
    const card = C.cardInfo(S, 'card', t);
    let h = monthNav();
    h += '<div class="card"><h2>إجمالي المصروف</h2><div class="big">' + cur(r.total) + '</div>' +
      '<div class="kv" style="margin-top:6px"><span>المرتب اللي نزل</span><b>' + cur(r.salary) + '</b>' + (r.otherIncome ? '<span>فلوس تانية واصلة</span><b>' + cur(r.otherIncome) + '</b>' : '') +
      '<span>الشهر اللي فات</span><b>' + cur(r.prevTotal) + '</b></div></div>';
    const pos = r.byCat.filter(x => x.amount > 0);
    if (pos.length) {
      let acc0 = 0; const stops = [];
      const tot = pos.reduce((s, x) => s + x.amount, 0);
      pos.forEach((x, i) => { const a = acc0 / tot * 100; acc0 += x.amount; const b = acc0 / tot * 100; stops.push(COLORS[i % COLORS.length] + ' ' + a.toFixed(2) + '% ' + b.toFixed(2) + '%'); });
      h += '<div class="card"><h2>أكبر البنود</h2><div class="pie" style="background:conic-gradient(' + stops.join(',') + ')"></div><div class="list">' +
        pos.map((x, i) => '<div class="item"><span class="dot" style="background:' + COLORS[i % COLORS.length] + '"></span><div class="tx"><b>' + x.cat.icon + ' ' + esc(x.cat.name) + '</b><span>' + x.pct + '%</span></div><div class="am">' + cur(x.amount) + '</div></div>').join('') + '</div></div>';
    } else h += '<div class="card empty">مفيش مصاريف في الشهر ده.</div>';
    const ft = r.total > 0 ? Math.round(r.fixedTotal / r.total * 100) : 0;
    h += '<div class="card"><h2>الثابت والمتغير</h2><div class="row"><span>ثابت</span><b>' + cur(r.fixedTotal) + '</b></div><div class="bar"><i style="width:' + ft + '%"></i></div>' +
      '<div class="row" style="margin-top:8px"><span>متغير</span><b>' + cur(r.variableTotal) + '</b></div><div class="bar amber"><i style="width:' + (r.total > 0 ? 100 - ft : 0) + '%"></i></div></div>';
    const cmp = r.byCat.filter(x => x.amount || x.prev);
    h += '<div class="card"><h2>مقارنة بالشهر اللي فات</h2>' + (cmp.length ? '<table><tr><th>البند</th><th class="num">الشهر ده</th><th class="num">الفرق</th></tr>' + cmp.map(x => {
      const d = Math.round((x.amount - x.prev) * 100) / 100;
      return '<tr><td>' + esc(x.cat.name) + '</td><td class="num">' + money(x.amount) + '</td><td class="num ' + (d > 0 ? 'out' : d < 0 ? 'in' : '') + '">' + money(Math.abs(d), '', d > 0 ? '+' : d < 0 ? '−' : '') + '</td></tr>';
    }).join('') + '</table>' : '<div class="empty">مفيش بيانات للمقارنة.</div>') + '</div>';
    h += '<div class="card"><h2>أكبر المتاجر</h2>' + (r.topMerchants.length ? '<div class="list">' + r.topMerchants.map(m => '<div class="item"><div class="tx"><b><bdi>' + esc(m.name) + '</bdi></b></div><div class="am">' + cur(m.amount) + '</div></div>').join('') + '</div>' : '<div class="empty">لسه مفيش متاجر.</div>') + '</div>';
    h += '<div class="card"><h2>الأقساط والكارت</h2><div class="kv"><span>أقساط اتحسبت الشهر ده</span><b>' + cur(r.instThisMonth) + '</b><span>أقساط الشهر كله</span><b>' + cur(r.instDueMonth) +
      '</b><span>الأقساط الباقية بعد الشهر ده</span><b>' + cur(r.instRemaining) + '</b>' + (card ? '<span>مديونية الكارت دلوقتي</span><b>' + cur(card.debt) + '</b><span>ميعاد السداد الجاي</span><b>' + esc(card.dueDate ? dateLabel(card.dueDate) : 'مش محدد') + '</b>' : '') + '</div></div>';
    h += '<div class="card"><h2>العربية</h2><div class="row"><span>إجمالي العربية</span><b>' + cur(r.carTotal) + '</b></div>' + (r.carBySub.length ? '<div class="list">' + r.carBySub.map(c => '<div class="item"><div class="tx"><b>' + esc(c.sub) + '</b></div><div class="am">' + cur(c.amount) + '</div></div>').join('') + '</div>' : '<div class="muted small">مفيش مصاريف عربية الشهر ده.</div>') + '</div>';
    h += '<div class="card"><h2>كل حساب</h2><table><tr><th>الحساب</th><th class="num">دخل</th><th class="num">خرج</th><th class="num">الرصيد آخر الشهر</th></tr>' +
      r.accounts.map(a => '<tr><td>' + esc(a.name) + '</td><td class="num in">' + money(a.in) + '</td><td class="num out">' + money(a.out) + '</td><td class="num">' + (a.type === 'card' ? 'مديونية ' + money(Math.max(0, -a.end)) : money(a.end)) + '</td></tr>').join('') + '</table></div>';
    h += '<button class="btn-block" data-action="exportCSV">⬇️ تصدير الشهر لملف إكسل</button>';
    return h;
  }

  // ----- card & instalments -----
  function cardHTML() {
    const t = today();
    const c = C.cardInfo(S, 'card', t);
    if (!c) return '<div class="card empty">مفيش كارت.</div>';
    const pct = c.limit ? Math.min(100, Math.round(c.debt / c.limit * 100)) : 0;
    let h = '<div class="card"><h2>' + esc(c.account.name) + '</h2><div class="grid2"><div class="stat"><span class="muted">المديونية</span><b>' + cur(c.debt) + '</b></div>' +
      '<div class="stat"><span class="muted">المتاح</span><b>' + (c.limit ? cur(c.available) : '—') + '</b></div><div class="stat"><span class="muted">الحد الائتماني</span><b>' + (c.limit ? cur(c.limit) : 'مش محدد') + '</b></div>' +
      '<div class="stat"><span class="muted">ميعاد السداد</span><b>' + esc(c.dueDate ? dateLabel(c.dueDate) : 'مش محدد') + '</b></div></div><div class="bar amber" style="margin-top:10px"><i style="width:' + pct + '%"></i></div>' +
      '<div class="kv" style="margin-top:10px">' + (c.statementTotal != null ? '<span>آخر كشف</span><b>' + cur(c.statementTotal) + '</b><span>الحد الأدنى</span><b>' + cur(c.minDue || 0) + '</b><span>دفعت من بعد الكشف</span><b>' + cur(c.paidSinceStatement) + '</b>' : '<span>آخر كشف</span><b class="small">' + esc(c.account.lastStatementNote || 'لما توصلك رسالة الكشف الصقها') + '</b>') + '</div>' +
      '<div class="btns"><button class="btn-main" data-action="payCard">سجّل سداد الكارت</button><button data-action="newInst">شراء جديد بالتقسيط</button></div>' +
      '<p class="muted small">الشراء بالكارت بيتحسب مصروف يوم الشراء، والكشف مش مصروف، والسداد تحويل بين حساباتك.</p></div>';
    const plans = (S.instalments || []).map(p => ({ p, s: C.instalmentStatus(p, t) }));
    const active = plans.filter(x => x.s.left > 0), done = plans.filter(x => x.s.left === 0);
    const monthly = active.reduce((s, x) => s + x.p.monthly, 0);
    h += '<div class="card"><h2>الأقساط</h2><div class="row"><span>القسط الشهري حاليًا</span><b>' + cur(C.round2(monthly)) + '</b></div><div class="row"><span>الباقي كله</span><b>' + cur(C.round2(active.reduce((s, x) => s + x.s.remainingAmount, 0))) + '</b></div><div class="list" style="margin-top:6px">' +
      active.map(x => instPlanRow(x.p, x.s)).join('') + '</div>' + (done.length ? '<details><summary class="muted">أقساط خلصت (' + done.length + ')</summary><div class="list">' + done.map(x => instPlanRow(x.p, x.s)).join('') + '</div></details>' : '') + '</div>';
    const ym = C.ymOf(t);
    let rows = '';
    for (let i = 0; i < 6; i++) { const m = C.addMonths(ym, i); rows += '<tr><td>' + C.monthLabel(m) + '</td><td class="num">' + money(C.instalmentsDueInMonth(S, m)) + '</td></tr>'; }
    h += '<div class="card"><h2>حِمل الأقساط الجاي</h2><table><tr><th>الشهر</th><th class="num">الأقساط</th></tr>' + rows + '</table></div>';
    return h;
  }
  function instPlanRow(p, s) {
    const pct = Math.round(s.paid / p.count * 100);
    return '<div class="item" data-action="editInst" data-id="' + p.id + '"><div class="tx"><b><bdi>' + esc(p.merchant) + '</bdi></b><span>دفعت ' + s.paid + ' من ' + p.count + '، ' +
      (s.left ? 'باقي ' + s.left + '، آخر قسط ' + C.monthLabel(s.lastYm) : 'خلص') + '</span><div class="bar"><i style="width:' + pct + '%"></i></div></div><div class="am">' + money(p.monthly) + '</div></div>';
  }

  // ----- settings -----
  function settingsHTML() {
    const edit = '<span class="pill">✏️ تعديل</span>';
    let h = sec('accounts', '<h2>الحسابات</h2>', '<p class="muted small">اكتب آخر ٤ أرقام من كل حساب وكارت، علشان التطبيق يعرف الرسالة جاية من أنهي حساب.</p><div class="list">' +
      S.accounts.map(a => '<div class="item" data-action="editAccount" data-id="' + a.id + '"><div class="ic">' + (a.type === 'cash' ? '💵' : a.type === 'card' ? '💳' : '🏦') + '</div><div class="tx"><b>' + esc(a.name) + '</b><span class="ltr">' +
        esc([a.digits.join(', '), a.cardDigits.length ? 'كارت ' + a.cardDigits.join(', ') : ''].filter(Boolean).join(' · ') || '—') + '</span></div>' + edit + '</div>').join('') + '</div>' +
      '<button class="btn-block" data-action="openSetup">الأرصدة الافتتاحية</button>');
    h += sec('general', '<h2>عام</h2>', '<label class="f">اسمك الأول في التحويلات، بالعربي والإنجليزي وبينهم فاصلة (أي تحويل لاسم بيبدأ بيه يتقترح إنه داخلي)</label><input id="setName" placeholder="مثال: كريم, KARIM" value="' + esc(S.settings.namePrefix) + '">' +
      '<label class="f">الحساب الافتراضي للكتابة السريعة</label><select id="setQuick">' + S.accounts.map(a => '<option value="' + a.id + '"' + (a.id === S.settings.quickAccount ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>' +
      '<label class="f">بداية المتابعة (الأقساط بتتحسب من اليوم ده)</label><input id="setStart" type="date" value="' + esc(S.trackingStart) + '">' +
      '<button class="btn-main btn-block" data-action="saveGeneral">حفظ</button>');
    h += sec('fixed', '<h2>المصاريف الثابتة</h2>', '<p class="muted small">دوس على أي مصروف علشان تعدّل مبلغه أو يومه.</p><div class="list">' + S.fixed.map(f => '<div class="item" data-action="editFixed" data-id="' + f.id + '"><div class="ic">' + cat(f.cat).icon + '</div><div class="tx"><b>' + esc(f.name) + '</b><span>حوالي ' + fmt(f.amount) + (f.day ? '، يوم ' + f.day : '، من غير يوم تذكير') + '</span></div>' + edit + '</div>').join('') +
      '</div><button class="btn-block" data-action="editFixed" data-id="">➕ مصروف ثابت جديد</button>');
    h += sec('cats', '<h2>البنود</h2>', '<div class="list">' + S.categories.map(c => '<div class="item" data-action="editCat" data-id="' + c.id + '"><div class="ic">' + c.icon + '</div><div class="tx"><b>' + esc(c.name) + '</b><span>' + (c.type === 'fixed' ? 'ثابت' : 'متغير') + '</span></div>' + edit + '</div>').join('') +
      '</div><button class="btn-block" data-action="editCat" data-id="">➕ بند جديد</button>');
    const words = Object.keys(S.words);
    h += '<details class="card sec" data-sec="memory"' + (openSecs.has('memory') ? ' open' : '') + '><summary><h2>اللي التطبيق اتعلمه</h2></summary><details><summary>الكلمات اللي اتعلمها التطبيق (' + words.length + ')</summary>' + (words.length ? '<div class="list">' + words.map(w => '<div class="item"><div class="tx"><b>' + esc(w) + '</b><span>' + esc(cat(S.words[w].cat).name + (S.words[w].sub ? '، ' + S.words[w].sub : '')) + '</span></div><button class="btn-ghost" data-action="delWord" data-id="' + esc(w) + '">مسح</button></div>').join('') + '</div>' : '<div class="muted small">لسه مفيش.</div>') + '</details>';
    const ms = Object.keys(S.merchants);
    h += '<details><summary>ذاكرة المتاجر (' + ms.length + ')</summary><div class="list">' + ms.map(m => '<div class="item"><div class="tx"><b class="ltr">' + esc(m) + '</b><span>' + esc(cat(S.merchants[m].cat).name + (S.merchants[m].sub ? '، ' + S.merchants[m].sub : '')) + '</span></div><button class="btn-ghost" data-action="delMerchant" data-id="' + esc(m) + '">مسح</button></div>').join('') + '</div></details></details>';
    h += sec('backup', '<h2>النسخة الاحتياطية</h2>', '<p class="muted small">مسح بيانات سفاري ممكن يمسح التطبيق، فاعمل نسخة كل أسبوع واحفظها في الملفات. آخر نسخة: ' + esc(S.settings.lastBackup ? dateLabel(S.settings.lastBackup) : 'مفيش') + '</p>' +
      '<div class="btns"><button class="btn-main" data-action="backup">اعمل نسخة</button><button data-action="restore">رجّع نسخة</button></div><input type="file" id="restoreFile" accept="application/json,.json" hidden>' +
      '<button class="btn-block" data-action="importSetup">📥 فتح ملف بياناتك (الأقساط والثابت)</button><input type="file" id="setupFile" accept="application/json,.json" hidden>' +
      '<button class="btn-block" data-action="exportCSV">⬇️ تصدير الشهر الحالي لإكسل</button>');
    h += sec('lock', '<h2>القفل</h2>', '<p class="muted small">' + (S.settings.pinHash ? 'القفل شغال.' : 'القفل مش شغال.') + ' القفل بيمنع حد يفتح التطبيق من موبايلك، بس البيانات نفسها مش متشفرة.</p><div class="btns"><button data-action="setPin">' + (S.settings.pinHash ? 'غيّر الرقم السري' : 'شغّل القفل') + '</button>' + (S.settings.pinHash ? '<button class="btn-red" data-action="removePin">شيل القفل</button>' : '') + '</div>');
    h += sec('danger', '<h2>مسح البيانات</h2>', '<button class="btn-red btn-block" data-action="resetAll">مسح كل البيانات</button>');
    h += '<p class="muted small" style="text-align:center">مصاريفي · رقم الإصدار <bdi dir="ltr">' + esc(C.APP_VERSION) + '</bdi> · كل البيانات على موبايلك بس</p>';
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
    return tx;
  }
  function removeTx(id) { S.txs = S.txs.filter(t => t.id !== id); }
  function saveQuickExpense(p) {
    const tx = { type: p.type === 'refund' ? 'refund' : 'expense', amount: p.amount, accountId: p.accountId, cat: p.cat, sub: p.cat === 'car' ? (p.sub || null) : null,
      merchant: '', note: p.label || '', date: nowKey(), source: 'quick' };
    if (tx.type === 'expense') { tx.label = p.label; const f = C.suggestFixed(S, tx); if (f) tx.fixedId = f; delete tx.label; }
    addTx(tx);
    const wordsBefore = JSON.stringify(S.words);
    if (p.label && p.learn) Object.assign(S.words, C.learnWords(p.label, p.cat, tx.sub));
    save(); pendingQuick = null;
    const msg = (tx.type === 'refund' ? 'مرتجع ' : '') + (p.label || cat(p.cat).name) + ' ' + fmt(p.amount) + ' على ' + cat(p.cat).name + (tx.sub ? '، ' + tx.sub : '') + ' من ' + accName(tx.accountId);
    closeQuickSheet(); render();
    done(msg, 'تراجع', () => { removeTx(tx.id); S.words = JSON.parse(wordsBefore); save(); render(); });
  }
  function saveQuickIncome(p, accId) {
    const tx = addTx({ type: 'income', incomeKind: p.type === 'salary' ? 'salary' : 'other', amount: p.amount, accountId: accId, merchant: p.type === 'salary' ? '' : (p.label || ''), note: p.label || '', date: nowKey(), source: 'quick' });
    save(); pendingQuick = null; closeQuickSheet(); render();
    done((p.type === 'salary' ? 'المرتب ' : 'فلوس واصلة ') + fmt(p.amount) + ' في ' + accName(accId), 'تراجع', () => { removeTx(tx.id); save(); render(); });
  }
  function doWithdraw(from, amount) {
    const tx = addTx({ type: 'transfer', amount, accountId: from, toAccountId: 'cash', note: 'سحب كاش', date: nowKey(), source: 'quick' });
    if (acc(from) && acc(from).type === 'bank') S.settings.withdrawAccount = from;
    save(); pendingQuick = null; closeQuickSheet(); render();
    done('سحبت ' + fmt(amount) + ' من ' + accName(from) + '. الكاش دلوقتي ' + fmt(C.balances(S).cash), 'تراجع', () => { removeTx(tx.id); save(); render(); });
  }

  // ---------- paste SMS ----------
  function openPaste() {
    openSheet('<h2>الصق رسالة البنك</h2><p class="muted small">انسخ الرسالة من الرسائل، ودوس جوه الخانة واختار لصق.</p>' +
      '<textarea id="smsText" placeholder="الصق الرسالة هنا"></textarea>' +
      '<div class="btns"><button class="btn-main" data-action="parseSMS">افهم الرسالة</button><button data-action="clipPaste">الصق من الحافظة</button></div>' +
      '<button class="btn-ghost btn-block" data-action="closeSheet">إلغاء</button>');
  }
  async function clipPaste() {
    try {
      const t = await navigator.clipboard.readText();
      if (t) { $('#smsText').value = t; parseSMSFlow(); return; }
    } catch (e) { /* not allowed */ }
    toast('دوس جوه الخانة واختار لصق');
    $('#smsText').focus();
  }
  function parseSMSFlow() {
    const text = ($('#smsText') || {}).value || '';
    if (!text.trim()) { toast('الخانة فاضية'); return; }
    const p = C.parseSMS(text, new Date());
    const dup = C.findDuplicate(S, p);
    if (p.kind === 'statement') return openStatement(p, dup);
    const m = C.matchAccount(S, p);
    const d = {
      type: 'expense', amount: p.amount, fee: 0, accountId: m.id, toAccountId: null, cat: null, sub: null, merchant: p.merchant || p.counterparty || '', note: '',
      date: p.date || nowKey(), incomeKind: 'other', fixedId: null, ref: p.ref, smsHash: p.hash, source: 'sms', warnings: [], parsed: p, accountSure: m.sure,
      rememberDigits: !m.sure && (p.accountDigits || p.cardDigits) ? true : false
    };
    if (dup) d.blocked = true;
    if (dup) d.warnings.push({ cls: 'red', text: dup.reason === 'same' ? 'الرسالة دي اتسجلت قبل كده.' : 'في حركة متسجلة بنفس الرقم المرجعي (' + txTitle(dup.tx) + ' ' + fmt(dup.tx.amount) + ').' });
    if (p.currency === 'FX') { d.warnings.push({ text: 'المبلغ بعملة أجنبية. اكتب المبلغ بالجنيه، ومصاريف تحويل العملة في خانتها.' }); d.note = 'مبلغ أجنبي ' + fmt(p.amount); d.amount = null; }
    switch (p.kind) {
      case 'purchase':
        d.type = 'expense';
        if (p.isCredit || (m.id && acc(m.id) && acc(m.id).type === 'card')) { if (!p.cardDigits || !m.sure) d.accountId = m.sure ? m.id : 'card'; }
        break;
      case 'transfer_out':
        if (C.startsWithName(p.counterparty, S.settings.namePrefix)) {
          d.type = 'transfer'; d.toAccountId = null;
          d.warnings.push({ text: 'الاسم بيبدأ بـ ' + S.settings.namePrefix + '، فشكله تحويل بين حساباتك. اختار الحساب اللي الفلوس راحت له، أو غيّر النوع لمصروف.' });
        } else { d.type = 'expense'; if (!p.counterparty) d.warnings.push({ text: 'الرسالة مفيهاش اسم المستلم، اختار البند.' }); }
        break;
      case 'transfer_in': {
        d.type = 'income'; d.incomeKind = 'other';
        const pair = m.id ? C.findInternalPair(S, m.id, p.amount, d.date) : null;
        if (pair) { d.pairWith = pair.id; d.blocked = true; d.warnings.push({ cls: 'red', text: 'الفلوس دي متسجلة قبل كده كتحويل من ' + accName(pair.accountId) + ' لنفس الحساب، فمش لازم تتسجل تاني.' }); }
        else if (C.startsWithName(p.counterparty, S.settings.namePrefix)) { d.type = 'transfer'; d.toAccountId = m.id; d.accountId = null; d.incoming = true; d.warnings.push({ text: 'المرسل اسمه بيبدأ بـ ' + S.settings.namePrefix + '، فشكله تحويل من حساب تاني ليك. اختار الحساب اللي اتحولت منه.' }); }
        break;
      }
      case 'withdrawal': d.type = 'transfer'; d.toAccountId = 'cash'; d.note = 'سحب كاش'; break;
      case 'refund': d.type = 'refund'; break;
      default:
        d.warnings.push({ text: 'مفهمتش الرسالة كلها، كمّل البيانات بإيدك.' + (p.amount ? ' المبلغ اللي لقيته مكتوب.' : '') });
        d.note = '';
    }
    if ((p.kind === 'transfer_in' || p.kind === 'refund') && !p.cardDigits && !p.isCredit && (d.accountId || d.toAccountId) && acc(d.accountId || d.toAccountId) && acc(d.accountId || d.toAccountId).type === 'card') { if (d.toAccountId) d.toAccountId = null; else d.accountId = null; d.accountSure = false; }
    if ((d.type === 'expense' || d.type === 'refund') && d.merchant) { const mm = C.findMerchant(S, d.merchant); if (mm) { d.cat = mm.cat; d.sub = mm.sub || null; } }
    if (!m.sure && m.options && m.options.length > 1 && !(d.incoming)) d.warnings.push({ text: 'مش عارف الرسالة من أنهي حساب، اختار الحساب تحت.' + ((p.accountDigits || p.cardDigits) ? ' هفتكر الأرقام للمرة الجاية.' : '') });
    if (p.balance != null && p.currency !== 'FX') d.balanceCheck = p.balance;
    if (d.type === 'expense') { d.label = ''; d.fixedId = C.suggestFixed(S, d) || null; }
    openEntry(d);
  }
  function openStatement(p, dup) {
    const st = p.statement;
    const m = C.matchAccount(S, p);
    const cardAcc = m.id && acc(m.id) && acc(m.id).type === 'card' ? m.id : 'card';
    draft = { statement: st, smsHash: p.hash, cardAcc, cardDigits: p.cardDigits };
    openSheet('<h2>كشف حساب الكارت</h2>' + (dup ? '<div class="warn red">الرسالة دي اتسجلت قبل كده.</div>' : '') +
      '<p class="muted small">الكشف مش مصروف جديد، لأن مشترياته اتسجلت قبل كده. هيحدّث شاشة الكارت بس.</p>' +
      '<div class="kv"><span>الإجمالي</span><b>' + cur(st.total) + '</b><span>الحد الأدنى</span><b>' + cur(st.min || 0) + '</b><span>ميعاد السداد</span><b>' + esc(st.due ? dateLabel(st.due) : 'مش موجود') + '</b></div>' +
      '<div class="btns"><button class="btn-main" data-action="applyStatement">حدّث الكارت</button><button data-action="closeSheet">إلغاء</button></div>');
  }
  function applyStatement() {
    const d = draft; const a = acc(d.cardAcc);
    a.statementTotal = d.statement.total; a.minDue = d.statement.min; if (d.statement.due) a.dueDate = d.statement.due; a.statementDate = today();
    if (d.cardDigits && !a.cardDigits.includes(d.cardDigits)) a.cardDigits.push(d.cardDigits);
    S.smsLog[d.smsHash] = nowKey();
    save(); closeSheet(); render(); toast(d.statement.due ? 'اتحدّث الكارت، والسداد يوم ' + dateLabel(d.statement.due) : 'اتحدّث الكارت');
  }

  // ---------- entry sheet ----------
  function newDraft(over) {
    return Object.assign({ type: 'expense', amount: null, fee: 0, accountId: S.settings.quickAccount || 'cash', toAccountId: null, cat: null, sub: null, merchant: '', note: '',
      date: nowKey(), incomeKind: 'other', fixedId: null, source: 'manual', warnings: [] }, over || {});
  }
  function accOptions(sel, filter, allowEmpty) {
    return (allowEmpty ? '<option value="">اختار الحساب</option>' : '') + S.accounts.filter(filter || (() => true)).map(a => '<option value="' + a.id + '"' + (a.id === sel ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('');
  }
  function openEntry(d) {
    draft = d;
    const editing = !!d.editingId;
    const T = d.type;
    const types = [['expense', 'مصروف'], ['income', 'دخل'], ['transfer', 'بين حساباتي'], ['refund', 'مرتجع']];
    let h = '<h2>' + (editing ? 'تعديل الحركة' : (d.source === 'sms' ? 'راجع الحركة قبل الحفظ' : 'إدخال يدوي')) + '</h2>';
    h += (d.warnings || []).map((w, i) => '<div class="warn ' + (w.cls || '') + '">' + esc(w.text) + (w.btn ? '<div class="btns"><button data-action="' + w.action + '">' + esc(w.btn) + '</button></div>' : '') + '</div>').join('');
    if (T === 'adjust') {
      h += '<div class="kv"><span>تصحيح رصيد</span><b>' + cur(d.amount) + '</b><span>الحساب</span><b>' + esc(accName(d.accountId)) + '</b></div>';
      h += '<div class="btns"><button class="btn-red" data-action="deleteTx">مسح</button><button data-action="closeSheet">إغلاق</button></div>';
      openSheet(h); return;
    }
    h += '<div class="seg" id="typeSeg">' + types.map(t => '<button type="button" data-action="setType" data-id="' + t[0] + '" class="' + (t[0] === T ? 'on' : '') + '">' + t[1] + '</button>').join('') + '</div>';
    h += '<label class="f">المبلغ بالجنيه</label><input id="fAmount" type="text" inputmode="decimal" value="' + (d.amount != null ? esc(d.amount) : '') + '" placeholder="0">';
    if (T === 'transfer') {
      h += '<label class="f">من حساب</label><select id="fAcc">' + accOptions(d.accountId, a => a.type !== 'card', true) + '</select>';
      h += '<label class="f">إلى حساب</label><select id="fTo">' + accOptions(d.toAccountId, null, true) + '</select>';
      h += '<p class="muted small">التحويل بين حساباتك مش مصروف. سداد الكارت والسحب للكاش تحويل بين حساباتك.</p>';
    } else {
      h += '<label class="f">' + (T === 'income' ? 'الحساب اللي دخلت فيه' : T === 'refund' ? 'الحساب اللي الفلوس رجعت له' : 'الحساب اللي اتدفع منه') + '</label><select id="fAcc">' + accOptions(d.accountId, T === 'income' ? (a => a.type !== 'card') : null, !d.accountId) + '</select>';
    }
    if (d.source === 'sms' && d.rememberDigits) h += '<label class="check"><input type="checkbox" id="fRemember" checked><span>افتكر آخر أرقام الرسالة (<bdi class="n">' + esc(d.parsed.cardDigits || d.parsed.accountDigits) + '</bdi>) للحساب ده</span></label>';
    if (T === 'income') {
      h += '<label class="f">نوع الدخل</label><div class="seg"><button type="button" data-action="setIncome" data-id="salary" class="' + (d.incomeKind === 'salary' ? 'on' : '') + '">مرتب</button><button type="button" data-action="setIncome" data-id="other" class="' + (d.incomeKind !== 'salary' ? 'on' : '') + '">فلوس واصلة</button></div>';
      h += '<label class="f">من مين</label><input id="fMerchant" value="' + esc(d.merchant) + '">';
    }
    if (T === 'expense' || T === 'refund') {
      h += '<label class="f">البند</label><div class="chips" id="catChips">' + catUsage().map(c => '<button type="button" class="chip' + (c.id === d.cat ? ' on' : '') + '" data-action="setCat" data-id="' + c.id + '">' + c.icon + ' ' + esc(c.name) + '</button>').join('') + '</div>';
      if (d.cat === 'car') h += '<label class="f">بند العربية</label><div class="chips">' + C.CAR_SUBS.map(s => '<button type="button" class="chip' + (s === d.sub ? ' on' : '') + '" data-action="setSub" data-id="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>';
      h += '<label class="f">المتجر أو الشخص</label><input id="fMerchant" value="' + esc(d.merchant) + '" style="unicode-bidi:plaintext">';
    }
    if (T === 'expense') {
      h += '<details' + (d.fee ? ' open' : '') + '><summary class="muted small">مصاريف تحويل عملة (للشراء الأجنبي)</summary><input id="fFee" type="text" inputmode="decimal" value="' + (d.fee ? esc(d.fee) : '') + '" placeholder="0"></details>';
      h += '<label class="f">مصروف ثابت؟</label><select id="fFixed"><option value="">لا</option>' + S.fixed.map(f => '<option value="' + f.id + '"' + (f.id === d.fixedId ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select>';
    }
    h += '<label class="f">التاريخ والوقت</label><input id="fDate" type="datetime-local" value="' + esc(d.date) + '">';
    h += '<label class="f">ملاحظة</label><input id="fNote" value="' + esc(d.note || '') + '">';
    if (d.source === 'sms' && d.parsed) h += '<details><summary class="muted small">نص الرسالة</summary><p class="small muted" style="unicode-bidi:plaintext;white-space:pre-wrap">' + esc(d.parsed.raw) + '</p></details>';
    if (d.blocked) h += '<div class="btns"><button class="btn-main" data-action="' + (d.pairWith ? 'skipPaired' : 'skipDup') + '">متسجلهاش</button><button data-action="saveEntry">سجّلها برضه</button></div>';
    else h += '<div class="btns"><button class="btn-main" data-action="saveEntry">حفظ</button><button data-action="closeSheet">إلغاء</button></div>';
    if (editing) {
      h += '<div class="btns"><button class="btn-red" data-action="deleteTx">مسح الحركة</button>' +
        (T === 'expense' && acc(d.accountId) && acc(d.accountId).type === 'card' ? '<button data-action="toInstalment">حوّلها تقسيط</button>' : '') + '</div>';
    }
    openSheet(h);
  }
  function readEntry() {
    const d = draft; if (!d) return;
    const v = id => { const el = $('#' + id); return el ? el.value : undefined; };
    const amt = v('fAmount'); if (amt !== undefined) d.amount = amt.trim() === '' ? null : C.toNum(C.normDigits(amt));
    const fee = v('fFee'); if (fee !== undefined) d.fee = fee.trim() === '' ? 0 : C.toNum(C.normDigits(fee)) || 0;
    const a = v('fAcc'); if (a !== undefined) d.accountId = a || null;
    const to = v('fTo'); if (to !== undefined) d.toAccountId = to || null;
    const mer = v('fMerchant'); if (mer !== undefined) d.merchant = mer.trim();
    const fx = v('fFixed'); if (fx !== undefined) d.fixedId = fx || null;
    const dt = v('fDate'); if (dt) d.date = dt.slice(0, 16);
    const n = v('fNote'); if (n !== undefined) d.note = n.trim();
    const r = $('#fRemember'); if (r) d.rememberDigits = r.checked;
  }
  function setType(t) {
    readEntry();
    const d = draft;
    if (t === 'transfer' && d.type !== 'transfer') {
      if (d.incoming || (d.parsed && d.parsed.kind === 'transfer_in')) { d.toAccountId = d.accountId; d.accountId = null; d.incoming = true; }
      else d.toAccountId = d.toAccountId || null;
    } else if (t !== 'transfer' && d.type === 'transfer' && d.incoming) { d.accountId = d.toAccountId; d.toAccountId = null; d.incoming = false; }
    d.type = t; openEntry(d);
  }
  async function saveEntry() {
    readEntry();
    const d = draft;
    if (!(d.amount > 0)) { toast('اكتب المبلغ'); return; }
    if ((d.type === 'expense' || d.type === 'refund') && !d.cat) { toast('اختار البند'); return; }
    if (!d.accountId) { toast('اختار الحساب'); return; }
    if (d.type === 'transfer') {
      if (!d.toAccountId) { toast('اختار الحساب اللي الفلوس راحت له'); return; }
      if (d.toAccountId === d.accountId) { toast('الحسابين لازم يكونوا مختلفين'); return; }
    }
    if (d.type === 'income' && acc(d.accountId).type === 'card') { toast('الدخل مينفعش يدخل على الكارت. استخدم مرتجع أو تحويل.'); return; }
    if (!d.date || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.date)) d.date = nowKey();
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
      if (inc && await ask('في ' + fmt(inc.amount) + ' متسجلة دخل في ' + accName(inc.accountId) + ' يوم ' + dateLabel(inc.date) + '. دي نفس التحويل؟ لو أيوه هشيلها علشان متتحسبش مرتين.', 'أيوه، شيلها', 'لا')) {
        removeTx(inc.id); d.pairedIn = true;
        if (inc.smsHash) d.otherSmsHash = inc.smsHash;
      }
    }
    const tx = {
      id: d.editingId || C.uid(), type: d.type, amount: d.amount, accountId: d.accountId, date: d.date, note: d.note || '', source: d.source || 'manual'
    };
    if (d.type === 'expense' || d.type === 'refund') { tx.cat = d.cat; tx.sub = d.cat === 'car' ? (d.sub || null) : null; tx.merchant = d.merchant || ''; }
    if (d.type === 'expense') { tx.fee = d.fee || 0; tx.fixedId = d.fixedId || null; }
    if (d.type === 'income') { tx.incomeKind = d.incomeKind === 'salary' ? 'salary' : 'other'; tx.merchant = d.merchant || ''; }
    if (d.type === 'transfer') { tx.toAccountId = d.toAccountId; if (d.pairedIn) tx.pairedIn = true; }
    if (d.ref) tx.ref = d.ref;
    if (d.smsHash) tx.smsHash = d.smsHash;
    if (d.editingId) {
      const old = S.txs.find(t => t.id === d.editingId);
      ['ref', 'smsHash', 'pairedIn', 'source'].forEach(k => { if (old && old[k] != null && tx[k] == null) tx[k] = old[k]; });
      removeTx(d.editingId);
    }
    addTx(tx);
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
    done(d.editingId ? 'اتعدلت' : 'اتسجلت');
    // the SMS "available balance" is checked only for a bank account, at the SMS time, and only if nothing later was recorded there
    const chkId = tx.type === 'transfer' && d.incoming ? tx.toAccountId : tx.accountId;
    const chkAcc = acc(chkId);
    if (bc != null && !d.editingId && chkAcc && chkAcc.type === 'bank') {
      const later = S.txs.some(t => t.id !== tx.id && t.date > tx.date && C.txEffects(t).some(e => e[0] === chkId));
      const mine = C.balances(S, tx.date)[chkId];
      if (!later && Math.abs(mine - bc) > 0.01) {
        const ok = await ask('الرصيد المتاح في الرسالة ' + fmt(bc) + '، والتطبيق حاسب ' + fmt(mine) + '. أصحح رصيد ' + chkAcc.name + ' في التطبيق؟ التصحيح مش بيتحسب مصروف.', 'صحّح', 'سيبه');
        if (ok) { addTx({ type: 'adjust', amount: C.round2(bc - mine), accountId: chkId, date: tx.date, note: 'تصحيح من رصيد الرسالة', source: 'system' }); save(); render(); toast('اتصحح الرصيد'); }
      }
    }
  }
  function editTx(id) {
    const t = S.txs.find(x => x.id === id); if (!t) return;
    openEntry(newDraft(Object.assign({}, t, { editingId: t.id, warnings: [], incoming: false, source: t.source })));
  }
  async function deleteTx() {
    const d = draft;
    if (!(await ask('أمسح الحركة دي؟', 'امسح', 'لا'))) return;
    const t = S.txs.find(x => x.id === d.editingId);
    if (t && t.smsHash) delete S.smsLog[t.smsHash];
    if (t && t.otherSmsHash) delete S.smsLog[t.otherSmsHash];
    removeTx(d.editingId); save(); closeSheet(); render(); toast('اتمسحت');
  }
  function skipPaired() {
    const d = draft;
    if (d.smsHash) S.smsLog[d.smsHash] = nowKey();
    const p = S.txs.find(t => t.id === d.pairWith); if (p) p.pairedIn = true;
    save(); closeSheet(); render(); toast('تمام، مش هتتسجل تاني');
  }

  // ---------- instalments ----------
  function openInst(p, fromTx) {
    const isNew = !p;
    const t = today();
    p = p || { id: '', merchant: fromTx ? (fromTx.merchant || fromTx.note || '') : '', monthly: fromTx ? C.round2(fromTx.amount / 6) : '', count: 6, firstMonth: C.addMonths(C.ymOf(t), 1), day: 31, accountId: 'card', addsDebt: true, purchaseDate: fromTx ? fromTx.date : nowKey() };
    draft = { inst: p, fromTx: fromTx ? fromTx.id : null, isNew };
    let h = '<h2>' + (fromTx ? 'تحويل الشراء لتقسيط' : isNew ? 'شراء جديد بالتقسيط' : 'تعديل القسط') + '</h2>';
    if (fromTx) h += '<p class="muted small">هشيل الشراء الأصلي (' + fmt(fromTx.amount) + ') وأحط الأقساط مكانه، كل قسط في شهره.</p>';
    h += '<label class="f">المتجر</label><input id="iMerchant" value="' + esc(p.merchant) + '" style="unicode-bidi:plaintext">' +
      '<div class="grid2"><div><label class="f">القسط الشهري</label><input id="iMonthly" inputmode="decimal" value="' + esc(p.monthly) + '"></div><div><label class="f">عدد الشهور</label><input id="iCount" inputmode="numeric" value="' + esc(p.count) + '"></div></div>' +
      '<div class="grid2"><div><label class="f">شهر أول قسط</label><input id="iFirst" type="month" value="' + esc(p.firstMonth) + '"></div><div><label class="f">يوم الخصم</label><input id="iDay" inputmode="numeric" value="' + esc(p.day) + '"></div></div>';
    if (isNew || p.addsDebt) h += '<label class="check"><input type="checkbox" id="iDebt"' + (p.addsDebt ? ' checked' : '') + '><span>الشراء زوّد مديونية الكارت بإجمالي الأقساط</span></label>';
    h += '<div class="btns"><button class="btn-main" data-action="saveInst">حفظ</button><button data-action="closeSheet">إلغاء</button></div>';
    if (!isNew) h += '<button class="btn-red btn-block" data-action="deleteInst">مسح القسط</button>';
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
    if (!p.merchant || !(p.monthly > 0) || !(p.count > 0) || !/^\d{4}-\d{2}$/.test(p.firstMonth)) { toast('كمّل البيانات'); return; }
    if (p.addsDebt && !p.purchaseDate) p.purchaseDate = nowKey();
    if (!p.id) { p.id = 'inst' + C.uid(); S.instalments.push(p); } else S.instalments = S.instalments.map(x => x.id === p.id ? p : x);
    if (d.fromTx) removeTx(d.fromTx);
    save(); closeSheet(); render(); toast('اتحفظ القسط');
  }
  async function deleteInst() {
    const d = draft;
    if (!(await ask('أمسح القسط ده؟', 'امسح', 'لا'))) return;
    S.instalments = S.instalments.filter(x => x.id !== d.inst.id); save(); closeSheet(); render();
  }

  // ---------- setup & accounts ----------
  function openSetup() {
    const card = S.accounts.find(a => a.type === 'card');
    let h = '<h2>الأرصدة الافتتاحية</h2>' +
      '<div class="banner"><div>لو معاك ملف بياناتك، افتحه وهو يملا الحسابات والأقساط والمصاريف الثابتة.</div><button data-action="importSetup">📥 افتح الملف</button></div><input type="file" id="setupFile" accept="application/json,.json" hidden>' +
      '<p class="muted small">اكتب رصيد كل حساب النهارده. التطبيق بيبدأ من هنا، ومفيش استيراد لحركات قديمة.</p>' +
      '<label class="f">أول اسمك بالعربي والإنجليزي وبينهم فاصلة (أي تحويل لاسم بيبدأ بيه يتقترح إنه بين حساباتك)</label><input id="sName" placeholder="مثال: كريم, KARIM" value="' + esc(S.settings.namePrefix || '') + '">';
    for (const a of S.accounts) {
      if (a.type === 'card') continue;
      h += '<label class="f">' + esc(a.name) + '</label><input data-open="' + a.id + '" inputmode="decimal" value="' + esc(a.opening || '') + '" placeholder="0">';
    }
    if (card) h += '<hr><b>' + esc(card.name) + '</b><div class="grid2"><div><label class="f">المستخدم من الكارت</label><input id="sDebt" inputmode="decimal" placeholder="0" value="' + esc(card.opening ? -card.opening : '') + '"></div><div><label class="f">الحد الائتماني</label><input id="sLimit" inputmode="decimal" value="' + esc(card.limit == null ? '' : card.limit) + '"></div></div>' +
      '<label class="f">ميعاد السداد الجاي</label><input id="sDue" type="date" value="' + esc(card.dueDate || '') + '">';
    h += 
      '<label class="f">بداية المتابعة</label><input id="sStart" type="date" value="' + esc(S.trackingStart) + '">' +
      (S.fixed.length ? '<hr><b>أيام التذكير بالمصاريف الثابتة</b><p class="muted small">اكتب يوم كل مصروف في الشهر، أو سيبه فاضي من غير تذكير.</p>' : '') +
      S.fixed.map(f => '<label class="f">' + esc(f.name) + '</label><input data-fday="' + f.id + '" inputmode="numeric" placeholder="يوم من 1 لـ 31" value="' + esc(f.day || '') + '">').join('') +
      '<p class="muted small">آخر أرقام الحسابات والكروت بتتكتب من الإعدادات، أو التطبيق يسألك عنها أول ما تلزق رسالة.</p>' +
      '<div class="btns"><button class="btn-main" data-action="saveSetup">حفظ</button><button data-action="closeSheet">بعدين</button></div>';
    openSheet(h);
  }
  function saveSetup() {
    $$('[data-open]').forEach(el => { const a = acc(el.dataset.open); a.opening = C.round2(C.toNum(C.normDigits(el.value)) || 0); });
    const card = S.accounts.find(a => a.type === 'card');
    if (card && $('#sDebt')) {
      const debt = C.toNum(C.normDigits($('#sDebt').value)); card.opening = isFinite(debt) ? -C.round2(Math.abs(debt)) : 0;
      const lim = C.toNum(C.normDigits($('#sLimit').value)); if (isFinite(lim)) card.limit = C.round2(lim);
      if ($('#sDue').value) card.dueDate = $('#sDue').value;
    }
    if ($('#sName')) S.settings.namePrefix = $('#sName').value.trim();
    if ($('#sStart').value) S.trackingStart = $('#sStart').value;
    $$('[data-fday]').forEach(el => { const f = S.fixed.find(x => x.id === el.dataset.fday); const n = parseInt(C.normDigits(el.value), 10); if (f) f.day = n >= 1 && n <= 31 ? n : null; });
    S.settings.setupDone = true; save(); closeSheet(); render(); toast('اتحفظ');
  }
  function editAccount(id) {
    const a = acc(id); draft = { acc: id };
    let h = '<h2>' + esc(a.name) + '</h2><label class="f">الاسم</label><input id="aName" value="' + esc(a.name) + '">';
    if (a.type !== 'cash') h += '<label class="f">البنك (علشان التطبيق يعرف رسايله من الخط الساخن)</label><select id="aBank">' +
      [['', 'مش محدد'], ['CIB', 'البنك التجاري الدولي'], ['NBE', 'البنك الأهلي'], ['BM', 'بنك مصر']].map(b => '<option value="' + b[0] + '"' + ((a.bank || '') === b[0] ? ' selected' : '') + '>' + b[1] + '</option>').join('') + '</select>';
    if (a.type === 'bank') h += '<label class="f">آخر ٤ أرقام من الحساب (لو أكتر من رقم افصل بفاصلة)</label><input id="aDigits" inputmode="numeric" class="ltr" value="' + esc(a.digits.join(', ')) + '">' +
      '<label class="f">آخر ٤ أرقام من كارت الخصم المربوط بالحساب</label><input id="aCard" inputmode="numeric" class="ltr" value="' + esc(a.cardDigits.join(', ')) + '">';
    if (a.type === 'card') h += '<label class="f">آخر ٤ أرقام من الكارت</label><input id="aCard" inputmode="numeric" class="ltr" value="' + esc(a.cardDigits.join(', ')) + '">' +
      '<label class="f">الحد الائتماني</label><input id="aLimit" inputmode="decimal" value="' + esc(a.limit) + '"><label class="f">ميعاد السداد الجاي</label><input id="aDue" type="date" value="' + esc(a.dueDate || '') + '">';
    if (a.type !== 'card') h += '<label class="f">الرصيد الافتتاحي</label><input id="aOpen" inputmode="decimal" value="' + esc(a.opening) + '">';
    else h += '<label class="f">المستخدم من الكارت يوم البداية</label><input id="aOpen" inputmode="decimal" value="' + esc(-a.opening) + '">';
    h += '<div class="btns"><button class="btn-main" data-action="saveAccount">حفظ</button><button data-action="closeSheet">إلغاء</button></div>';
    if (a.type !== 'cash') h += '<button class="btn-block" data-action="adjustBalance">صحّح الرصيد الحالي</button>';
    openSheet(h);
  }
  function splitDigits(s) { return C.normDigits(s || '').split(/[,،\s]+/).map(x => x.replace(/\D/g, '')).filter(x => x.length >= 3).map(x => x.slice(-4)); }
  function saveAccount() {
    const a = acc(draft.acc);
    const name = $('#aName').value.trim(); if (name) a.name = name;
    if ($('#aBank')) a.bank = $('#aBank').value || null;
    if ($('#aDigits')) a.digits = splitDigits($('#aDigits').value);
    if ($('#aCard')) a.cardDigits = splitDigits($('#aCard').value);
    if ($('#aLimit')) { const l = C.toNum(C.normDigits($('#aLimit').value)); if (isFinite(l)) a.limit = l; }
    if ($('#aDue')) a.dueDate = $('#aDue').value || null;
    const o = C.toNum(C.normDigits($('#aOpen').value)); if (isFinite(o)) a.opening = a.type === 'card' ? -C.round2(o) : C.round2(o);
    save(); closeSheet(); render(); toast('اتحفظ');
  }
  function adjustBalance() {
    const a = acc(draft.acc);
    const curBal = C.balances(S)[a.id];
    draft = { adjAcc: a.id };
    openSheet('<h2>صحّح رصيد ' + esc(a.name) + '</h2><p class="muted small">التطبيق حاسب ' + (a.type === 'card' ? 'المديونية ' + fmt(-curBal) : 'الرصيد ' + fmt(curBal)) + '. اكتب الرقم الصح من البنك، والفرق بيتسجل تصحيح مش مصروف.</p>' +
      '<input id="adjVal" inputmode="decimal" placeholder="' + (a.type === 'card' ? 'المديونية الحالية' : 'الرصيد الحالي') + '"><div class="btns"><button class="btn-main" data-action="saveAdjust">حفظ</button><button data-action="closeSheet">إلغاء</button></div>');
  }
  function saveAdjust() {
    const a = acc(draft.adjAcc);
    let v = C.toNum(C.normDigits($('#adjVal').value)); if (!isFinite(v)) { toast('اكتب الرقم'); return; }
    if (a.type === 'card') v = -v;
    const diff = C.round2(v - C.balances(S)[a.id]);
    if (Math.abs(diff) > 0.001) addTx({ type: 'adjust', amount: diff, accountId: a.id, date: nowKey(), note: 'تصحيح رصيد', source: 'manual' });
    save(); closeSheet(); render(); toast('اتصحح');
  }

  // ---------- fixed & categories ----------
  function editFixed(id) {
    const f = S.fixed.find(x => x.id === id) || { id: '', name: '', amount: '', cat: 'bills', day: null, accountId: null, keywords: [] };
    draft = { fixed: f };
    openSheet('<h2>' + (f.id ? 'تعديل مصروف ثابت' : 'مصروف ثابت جديد') + '</h2><label class="f">الاسم</label><input id="xName" value="' + esc(f.name) + '">' +
      '<div class="grid2"><div><label class="f">المبلغ التقريبي</label><input id="xAmount" inputmode="decimal" value="' + esc(f.amount) + '"></div><div><label class="f">يوم التذكير في الشهر</label><input id="xDay" inputmode="numeric" value="' + esc(f.day || '') + '" placeholder="من غير"></div></div>' +
      '<label class="f">مصاريف تحويل عملة لو بيتدفع بالدولار</label><input id="xFee" inputmode="decimal" value="' + esc(f.fee || '') + '" placeholder="0">' +
      '<label class="f">البند</label><select id="xCat">' + S.categories.map(c => '<option value="' + c.id + '"' + (c.id === f.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
      '<label class="f">كلمات تربط الرسالة بيه (افصل بفاصلة)</label><input id="xKw" value="' + esc((f.keywords || []).join('، ')) + '">' +
      '<div class="btns"><button class="btn-main" data-action="saveFixed">حفظ</button><button data-action="closeSheet">إلغاء</button></div>' + (f.id ? '<button class="btn-red btn-block" data-action="deleteFixed">مسح</button>' : ''));
  }
  function saveFixed() {
    const f = Object.assign({}, draft.fixed);
    f.name = $('#xName').value.trim(); f.amount = C.toNum(C.normDigits($('#xAmount').value)) || 0; f.fee = C.toNum(C.normDigits($('#xFee').value)) || 0;
    const day = parseInt(C.normDigits($('#xDay').value), 10); f.day = day >= 1 && day <= 31 ? day : null;
    f.cat = $('#xCat').value; f.keywords = $('#xKw').value.split(/[,،]+/).map(x => x.trim()).filter(Boolean);
    if (!f.name) { toast('اكتب الاسم'); return; }
    if (!f.id) { f.id = 'fx_' + C.uid(); S.fixed.push(f); } else S.fixed = S.fixed.map(x => x.id === f.id ? f : x);
    save(); closeSheet(); render();
  }
  async function deleteFixed() {
    if (!(await ask('أمسح المصروف الثابت ده؟ الحركات اللي اتسجلت هتفضل.', 'امسح', 'لا'))) return;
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
    openSheet('<h2>' + (c.id ? 'تعديل البند' : 'بند جديد') + '</h2><label class="f">الاسم</label><input id="cName" value="' + esc(c.name) + '"><label class="f">علامة</label><input id="cIcon" value="' + esc(c.icon) + '">' +
      '<label class="f">النوع</label><select id="cType"><option value="variable"' + (c.type === 'variable' ? ' selected' : '') + '>متغير</option><option value="fixed"' + (c.type === 'fixed' ? ' selected' : '') + '>ثابت</option></select>' +
      '<div class="btns"><button class="btn-main" data-action="saveCat">حفظ</button><button data-action="closeSheet">إلغاء</button></div>');
  }
  function saveCat() {
    const c = Object.assign({}, draft.cat);
    c.name = $('#cName').value.trim(); c.icon = $('#cIcon').value.trim() || '🏷️'; c.type = $('#cType').value;
    if (!c.name) { toast('اكتب الاسم'); return; }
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
    openSheet('<h2>انسخ الملف</h2><p class="muted small">مقدرتش أفتح قائمة المشاركة. انسخ النص ده واحفظه في ملاحظة أو في الملفات باسم <bdi>' + esc(filename) + '</bdi>.</p>' +
      '<textarea id="copyText" readonly style="min-height:160px;direction:ltr">' + esc(content) + '</textarea><div class="btns"><button class="btn-main" data-action="copyNow">انسخ</button><button data-action="closeSheet">إغلاق</button></div>');
  }
  async function backup() {
    const data = JSON.stringify(Object.assign({}, S, { exportedAt: nowKey() }), null, 1);
    const ok = await shareOrDownload('masarefy-backup-' + today() + '.json', data, 'application/json');
    if (ok) { S.settings.lastBackup = nowKey(); save(); render(); toast('اتعملت النسخة. احفظها في الملفات.'); }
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
      if (!C.validateBackup(obj)) { toast('الملف ده مش نسخة من التطبيق'); return; }
      if (!(await ask('أرجّع النسخة دي؟ البيانات الحالية هتتمسح وتتبدل بيها (' + obj.txs.length + ' حركة).', 'رجّعها', 'لا'))) return;
      delete obj.exportedAt; S = C.migrate(obj); save(); render(); toast('رجعت النسخة');
    } catch (err) { toast('مقدرتش أقرا الملف'); }
  }
  async function onSetupFile(e) {
    const file = e.target.files[0]; if (!file) return;
    let obj;
    try { obj = JSON.parse(await readText(file)); } catch (err) { toast('مقدرتش أقرا الملف'); return; }
    if (C.validateBackup(obj)) { toast('ده ملف نسخة احتياطية، رجّعه من زرار رجّع نسخة'); return; }
    if (!C.validateSetup(obj)) { toast('الملف ده مش ملف بيانات التطبيق'); return; }
    const parts = [];
    if ((obj.accounts || []).length) parts.push(obj.accounts.length + ' حساب');
    if ((obj.instalments || []).length) parts.push(obj.instalments.length + ' قسط');
    if ((obj.fixed || []).length) parts.push(obj.fixed.length + ' مصروف ثابت');
    if (!(await ask('أضيف من الملف ' + (parts.join(' و') || 'البيانات') + '؟ لو فتحته قبل كده، مفيش حاجة هتتكرر.', 'ضيفها', 'لا'))) return;
    const setupOpen = sheetOpen() && !!$('#sName');
    const r = C.applySetup(S, obj);
    if (!r) { toast('الملف ده مش ملف بيانات التطبيق'); return; }
    save();
    if (setupOpen) openSetup(); else render();
    toast('اتضافت بياناتك: ' + r.instalments + ' قسط و' + r.fixed + ' مصروف ثابت');
  }
  function exportCSV() {
    const ym = view === 'report' ? month : C.ymOf(today());
    shareOrDownload('masarefy-' + ym + '.csv', C.monthCSV(S, ym, today()), 'text/csv');
  }

  // ---------- PIN ----------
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
    openSheet('<h2>الرقم السري</h2><label class="f">رقم من ٤ أرقام أو أكتر</label><input id="pin1" type="password" inputmode="numeric" autocomplete="off"><label class="f">اكتبه تاني</label><input id="pin2" type="password" inputmode="numeric" autocomplete="off">' +
      '<p class="muted small">لو نسيته، مفيش طريقة ترجعه غير إنك تمسح بيانات التطبيق وترجّع نسخة احتياطية.</p><div class="btns"><button class="btn-main" data-action="savePin">حفظ</button><button data-action="closeSheet">إلغاء</button></div>');
  }
  async function savePin() {
    const a = C.normDigits($('#pin1').value), b = C.normDigits($('#pin2').value);
    if (!/^\d{4,}$/.test(a)) { toast('الرقم لازم ٤ أرقام أو أكتر'); return; }
    if (a !== b) { toast('الرقمين مش زي بعض'); return; }
    S.settings.pinSalt = C.uid(); S.settings.pinHash = await hashPin(a, S.settings.pinSalt);
    save(); closeSheet(); render(); toast('القفل اشتغل');
  }
  async function removePin() {
    if (!(await ask('أشيل القفل؟', 'شيله', 'لا'))) return;
    S.settings.pinHash = null; S.settings.pinSalt = null; save(); render();
  }
  function showLock() {
    const el = $('#lock');
    el.innerHTML = '<div style="font-size:40px">🔒</div><b>مصاريفي</b><input id="pinIn" type="password" inputmode="numeric" autocomplete="off" aria-label="الرقم السري"><button class="btn-main" id="pinGo">افتح</button><div class="muted small" id="pinMsg"></div>';
    el.hidden = false;
    const go = async () => {
      const h = await hashPin(C.normDigits($('#pinIn').value), S.settings.pinSalt);
      if (h === S.settings.pinHash) { el.hidden = true; el.innerHTML = ''; }
      else { $('#pinMsg').textContent = 'الرقم غلط'; $('#pinIn').value = ''; }
    };
    $('#pinGo').onclick = go;
    $('#pinIn').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    setTimeout(() => $('#pinIn') && $('#pinIn').focus(), 100);
  }

  // ---------- events ----------
  const actions = {
    homeTipDone: () => { S.settings.homeTipDone = true; save(); render(); },
    skipDup: () => { closeSheet(); toast('تمام، متسجلتش'); },
    copyNow: async () => {
      const ta = $('#copyText'); let ok = false;
      try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) { ta.removeAttribute('readonly'); ta.select(); try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
      if (ok && /backup/.test(draft.copyName || '')) { S.settings.lastBackup = nowKey(); save(); }
      toast(ok ? 'اتنسخ' : 'علّم على النص وانسخه بإيدك');
    },
    tab: el => { view = el.dataset.tab; if (view === 'txs' || view === 'report') month = month || C.ymOf(today()); pendingQuick = null; render(); window.scrollTo(0, 0); },
    closeSheet: () => closeSheet(),
    heroReport: () => { month = C.ymOf(today()); view = 'report'; pendingQuick = null; render(); window.scrollTo(0, 0); },
    openAdd: () => { openAdd(); const q = $('#quick'); if (q) { try { q.focus({ preventScroll: true }); } catch (e) { q.focus(); } } },
    openPaste, clipPaste: () => clipPaste(), parseSMS: () => parseSMSFlow(), applyStatement,
    manual: () => openEntry(newDraft()),
    withdraw: () => { pendingQuick = { type: 'withdraw', amount: null }; openWithdrawSheet(); },
    zeroCash: async () => {
      const cash = C.balances(S).cash;
      if (!(cash > 0)) return;
      if (!(await ask('أسجل ' + fmt(cash) + ' الباقيين على بند متنوعات وأصفّر الكاش؟', 'صفّر', 'لا'))) return;
      const tx = addTx({ type: 'expense', amount: cash, accountId: 'cash', cat: 'misc', note: 'باقي الكاش', merchant: '', date: nowKey(), source: 'quick' });
      save(); render(); toast('الكاش بقى صفر', 'تراجع', () => { removeTx(tx.id); save(); render(); });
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
    showAccount: el => { txAccountFilter = el.dataset.id; month = C.ymOf(today()); view = 'txs'; render(); window.scrollTo(0, 0); },
    editTx: el => editTx(el.dataset.id),
    setType: el => setType(el.dataset.id),
    setIncome: el => { readEntry(); draft.incomeKind = el.dataset.id; openEntry(draft); },
    setCat: el => {
      readEntry(); draft.cat = el.dataset.id; if (draft.cat !== 'car') draft.sub = null;
      if (draft.type === 'expense' && !draft.editingId) { const f = C.suggestFixed(S, draft); if (f) draft.fixedId = f; }
      const y = $('#sheet').scrollTop; openEntry(draft); $('#sheet').scrollTop = y;
    },
    setSub: el => { readEntry(); draft.sub = el.dataset.id; const y = $('#sheet').scrollTop; openEntry(draft); $('#sheet').scrollTop = y; },
    saveEntry: () => saveEntry(), deleteTx: () => deleteTx(), skipPaired,
    toInstalment: () => { readEntry(); const t = S.txs.find(x => x.id === draft.editingId); if (t) openInst(null, t); },
    payCard: () => openEntry(newDraft({ type: 'transfer', accountId: S.settings.withdrawAccount || 'bank1', toAccountId: 'card', note: 'سداد الكارت' })),
    newInst: () => openInst(null), editInst: el => openInst(S.instalments.find(x => x.id === el.dataset.id)), saveInst, deleteInst: () => deleteInst(),
    monthPrev: () => { month = C.addMonths(month, -1); render(); },
    monthNext: () => { const n = C.addMonths(month, 1); if (n <= C.ymOf(today())) { month = n; render(); } },
    openSetup, saveSetup, editAccount: el => editAccount(el.dataset.id), saveAccount, adjustBalance, saveAdjust,
    saveGeneral: () => {
      S.settings.namePrefix = $('#setName').value.trim();
      S.settings.quickAccount = $('#setQuick').value;
      if ($('#setStart').value) S.trackingStart = $('#setStart').value;
      save(); render(); toast('اتحفظ');
    },
    editFixed: el => editFixed(el.dataset.id), saveFixed, deleteFixed: () => deleteFixed(), payFixed: el => payFixed(el.dataset.id),
    editCat: el => editCat(el.dataset.id), saveCat,
    delWord: el => { delete S.words[el.dataset.id]; save(); render(); },
    delMerchant: el => { delete S.merchants[el.dataset.id]; save(); render(); },
    backup: () => backup(), restore, exportCSV, importSetup: () => { const f = $('#setupFile'); if (f) { f.value = ''; f.click(); } },
    setPin, savePin: () => savePin(), removePin: () => removePin(),
    resetAll: async () => {
      if (!(await ask('أمسح كل البيانات؟ مفيش رجوع غير من نسخة احتياطية.', 'امسح كله', 'لا'))) return;
      if (!(await ask('متأكد؟ كل الحركات والإعدادات هتتمسح.', 'أيوه، امسح', 'لا'))) return;
      S = C.defaultState(); save(); view = 'home'; render();
    }
  };
  function openWithdrawSheet() {
    draft = {};
    openSheet('<h2>سحبت فلوس</h2><label class="f">المبلغ</label><input id="wAmount" inputmode="decimal" placeholder="500"><label class="f">من حساب</label><select id="wFrom">' +
      accOptions(S.settings.withdrawAccount || 'bank1', a => a.type === 'bank') + '</select><div class="btns"><button class="btn-main" data-action="saveWithdraw">سجّل</button><button data-action="closeSheet">إلغاء</button></div>');
  }
  actions.saveWithdraw = () => {
    const v = C.toNum(C.normDigits($('#wAmount').value));
    if (!(v > 0)) { toast('اكتب المبلغ'); return; }
    const from = $('#wFrom').value; closeSheet(); doWithdraw(from, v);
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action],[data-tab]');
    if (!el) return;
    const a = el.dataset.action || (el.dataset.tab ? 'tab' : null);
    if (a && actions[a]) { e.preventDefault(); actions[a](el); }
  });
  document.addEventListener('submit', e => { if (e.target.id === 'quickForm') onQuickSubmit(e); });
  document.addEventListener('change', e => {
    if (e.target.id === 'accFilter') { txAccountFilter = e.target.value; render(); }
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
  if (C.rollDueDate(acc('card'), today())) save();
  render();
  if (S.settings.pinHash) showLock();
  else if (!S.settings.setupDone && !S.txs.length) openSetup();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    let reloading = false;
    const offerUpdate = w => toast('في نسخة جديدة من التطبيق', 'حدّث', () => w.postMessage('skipWaiting'), 15000);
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
  // refresh "today" when coming back to the app
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (S.settings.pinHash && hiddenAt && Date.now() - hiddenAt > 60000 && $('#lock').hidden) showLock();
    if (C.rollDueDate(acc('card'), today())) save();
    if (!sheetOpen()) render();
  });
  window.__app = { get state() { return S; }, actions, render, C };
})();
