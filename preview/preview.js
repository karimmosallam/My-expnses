/* Wallet home preview. Made-up numbers only. Nothing is saved except the Light/Dark choice. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SPRITE = 'icons/sprite.svg#i-';
  var THEME_KEY = 'masarefy_preview_theme';
  var root = document.documentElement;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fmt = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var icon = function (name, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="' + SPRITE + name + '"/></svg>'; };

  /* ---------- made-up data ---------- */
  var ACCOUNTS = [
    { id: 'cib', name: 'CIB', cls: 'cib', logo: '../icons/logos/cib.png', bal: 14300, meta: 'Main account' },
    { id: 'nbe1', name: 'NBE 1', cls: 'nbe', logo: '../icons/logos/nbe.png', bal: 20000, meta: 'Account' },
    { id: 'nbe2', name: 'NBE 2', cls: 'nbe', logo: '../icons/logos/nbe.png', bal: 2950, meta: 'Account' },
    { id: 'bm', name: 'Banque Misr', cls: 'bm', logo: '../icons/logos/bm.png', bal: 1000, meta: 'Account' },
    { id: 'cash', name: 'Cash wallet', cls: 'cash', ic: 'wallet', bal: 1200, meta: 'Cash' },
    { id: 'card', name: 'Credit card', cls: 'card', ic: 'credit-card', bal: 11550, meta: 'Owed', debt: true }
  ];
  var CATS = [
    { id: 'groceries', name: 'Groceries', ic: 'shopping-cart', tint: 'blue' },
    { id: 'car', name: 'Car', ic: 'fuel', tint: 'amber' },
    { id: 'cafe', name: 'Cafe', ic: 'coffee', tint: 'pink' },
    { id: 'food', name: 'Food', ic: 'utensils', tint: 'amber' },
    { id: 'mobile', name: 'Mobile', ic: 'smartphone', tint: 'teal' }
  ];
  var catById = function (id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return CATS[0]; };
  var ACTIVITY = [
    { t: 'Supermarket', cat: 'groceries', acc: 'CIB', when: 'Today', amt: 640 },
    { t: 'Fuel', cat: 'car', acc: 'NBE 2', when: 'Today', amt: 500 },
    { t: 'Coffee', cat: 'cafe', acc: 'Cash', when: 'Yesterday', amt: 85 },
    { t: 'Mobile top-up', cat: 'mobile', acc: 'CIB', when: 'Dec 15', amt: 220 }
  ];
  var state = { spent: 12480, spend: 15500 };

  /* ---------- theme switch ---------- */
  function paintTheme() {
    var t = root.dataset.theme;
    $$('[data-theme-pick]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.themePick === t)); });
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim() || '#f6f6fa');
  }
  $$('[data-theme-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      root.dataset.theme = b.dataset.themePick;
      try { localStorage.setItem(THEME_KEY, b.dataset.themePick); } catch (e) { /* private mode */ }
      paintTheme();
    });
  });
  paintTheme();

  /* ---------- count-up numbers ---------- */
  function countTo(el, to, from) {
    from = from == null ? 0 : from;
    var dur = reduced ? 0 : parseFloat(getComputedStyle(root).getPropertyValue('--dur-count')) || 900;
    if (el._raf) cancelAnimationFrame(el._raf);
    if (!dur) { el.textContent = fmt(to); return; }
    var t0 = null;
    var step = function (now) {
      if (t0 === null) t0 = now;
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) el._raf = requestAnimationFrame(step); else el._raf = 0;
    };
    el._raf = requestAnimationFrame(step);
  }

  /* ---------- build the account cards ---------- */
  function accHTML(a) {
    var logo = a.logo
      ? '<img class="acc-logo" src="' + esc(a.logo) + '" alt="" decoding="async">'
      : '<span class="acc-logo-ph">' + icon(a.ic) + '</span>';
    return '<article class="acc ' + a.cls + ' press" aria-label="' + esc(a.name) + '">' +
      '<div class="acc-top"><span class="acc-name">' + esc(a.name) + '</span>' + logo + '</div>' +
      '<div class="acc-bal">' + (a.debt ? '−' : '') + '<span class="num" data-count="' + a.bal + '">0</span><span class="cur">EGP</span></div>' +
      '<div class="acc-meta"><span>' + esc(a.meta) + '</span><span aria-hidden="true">••••</span></div></article>';
  }
  var wallet = $('#wallet');
  wallet.innerHTML = ACCOUNTS.map(accHTML).join('');
  // a logo that fails to load shows nothing broken: the name is already on the card
  wallet.addEventListener('error', function (e) { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

  var dots = $('#dots');
  dots.innerHTML = ACCOUNTS.map(function () { return '<i></i>'; }).join('');
  var dotEls = $$('i', dots);
  var cards = $$('.acc', wallet);
  function markDot() {
    var best = 0, bestD = Infinity, left = wallet.getBoundingClientRect().left;
    cards.forEach(function (c, i) { var d = Math.abs(c.getBoundingClientRect().left - left); if (d < bestD) { bestD = d; best = i; } });
    dotEls.forEach(function (d, i) { d.classList.toggle('on', i === best); });
  }
  var ticking = false;
  wallet.addEventListener('scroll', function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; markDot(); });
  }, { passive: true });
  markDot();

  /* ---------- activity list ---------- */
  function rowHTML(r, isNew) {
    var c = catById(r.cat);
    return '<div class="row' + (isNew ? ' new' : '') + '">' +
      '<span class="row-ic ' + c.tint + '">' + icon(c.ic) + '</span>' +
      '<div class="row-mid"><div class="row-t">' + esc(r.t) + '</div><div class="row-s">' + esc(c.name + ' · ' + r.acc + ' · ' + r.when) + '</div></div>' +
      '<span class="row-amt">−' + fmt(r.amt) + '</span></div>';
  }
  var list = $('#list');
  list.innerHTML = ACTIVITY.map(function (r) { return rowHTML(r); }).join('');
  $$('.row', list).forEach(function (row, i) { row.classList.add('rise'); row.style.setProperty('--i', 7 + i); });

  // once a card has come in, drop the entrance animation so the press shrink can work on it
  document.addEventListener('animationend', function (e) {
    if (e.animationName === 'rise') e.target.classList.remove('rise');
  });

  /* ---------- first paint: count up, fill the bar ---------- */
  function start() {
    $$('[data-count]').forEach(function (el) { countTo(el, +el.dataset.count); });
    var bar = $('#bar');
    requestAnimationFrame(function () { requestAnimationFrame(function () { bar.classList.add('go'); }); });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start, start); else start();

  /* ---------- press shrink (works on iPhone too) ---------- */
  var pressed = null;
  function clearPress() { if (pressed) { pressed.classList.remove('down'); pressed = null; } }
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest && e.target.closest('.press');
    if (!el || el.disabled) return;
    clearPress(); pressed = el; el.classList.add('down');
  }, { passive: true });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { document.addEventListener(t, clearPress, { passive: true }); });
  // a swipe should not keep a card shrunk
  wallet.addEventListener('scroll', clearPress, { passive: true });
  document.addEventListener('touchstart', function () {}, { passive: true }); // lets iOS fire :active and pointer events quickly

  /* ---------- the + sheet ---------- */
  var wrap = $('#sheetWrap'), sheet = $('.sheet', wrap), fab = $('#fab');
  var amtEl = $('#amt'), saveBtn = $('#save');
  var draft = { amt: '', cat: 'groceries', acc: 'CIB' };
  var lastFocus = null, closeTimer = 0, saveTimer = 0;
  var app = $('#app');
  var ms = function (v, d) { return reduced ? 0 : (parseFloat(getComputedStyle(root).getPropertyValue(v)) || d); };

  $('#cats').innerHTML = CATS.map(function (c) {
    return '<button class="chip press" role="radio" data-cat="' + c.id + '">' + icon(c.ic, 'sm') + esc(c.name) + '</button>';
  }).join('');
  $('#accs').innerHTML = ['CIB', 'Cash', 'NBE 2', 'Credit card'].map(function (a) {
    return '<button class="chip press" role="radio" data-acc="' + esc(a) + '">' + esc(a) + '</button>';
  }).join('');
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'];
  $('#keys').innerHTML = KEYS.map(function (k) {
    return '<button class="key press" data-key="' + k + '" aria-label="' + (k === 'del' ? 'Delete' : k) + '">' + (k === 'del' ? icon('x') : k) + '</button>';
  }).join('');

  function paintSheet() {
    var n = +draft.amt || 0;
    amtEl.textContent = fmt(n);
    saveBtn.disabled = n <= 0;
    $$('[data-cat]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.cat === draft.cat)); });
    $$('[data-acc]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.acc === draft.acc)); });
  }
  function openSheet() {
    clearTimeout(closeTimer); clearTimeout(saveTimer);
    draft = { amt: '', cat: 'groceries', acc: 'CIB' };
    saveBtn.classList.remove('ok');
    paintSheet();
    lastFocus = document.activeElement;
    wrap.hidden = false;
    app.inert = true; document.body.style.overflow = 'hidden';
    document.body.classList.add('sheet-open');
    requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add('open'); }); });
    setTimeout(function () { var k = $('[data-key="1"]'); if (k) k.focus({ preventScroll: true }); }, 50);
  }
  function closeSheet() {
    if (!wrap.classList.contains('open')) return;
    clearTimeout(closeTimer);
    wrap.classList.remove('open');
    app.inert = false; document.body.style.overflow = '';
    document.body.classList.remove('sheet-open');
    closeTimer = setTimeout(function () { wrap.hidden = true; }, ms('--dur-slow', 560));
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  fab.addEventListener('click', function () { if (!wrap.classList.contains('open')) openSheet(); else closeSheet(); });
  $$('[data-close]', wrap).forEach(function (b) { b.addEventListener('click', closeSheet); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !wrap.hidden) closeSheet(); });

  sheet.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || saveBtn.classList.contains('ok')) return;
    if (b.dataset.key) {
      var k = b.dataset.key;
      if (k === 'del') draft.amt = draft.amt.slice(0, -1);
      else if ((draft.amt + k).length <= 6 && !(draft.amt === '' && (k === '0' || k === '00'))) draft.amt += k;
      amtEl.parentNode.classList.remove('bump'); void amtEl.parentNode.offsetWidth; amtEl.parentNode.classList.add('bump');
      paintSheet();
    } else if (b.dataset.cat) { draft.cat = b.dataset.cat; paintSheet(); }
    else if (b.dataset.acc) { draft.acc = b.dataset.acc; paintSheet(); }
  });

  saveBtn.addEventListener('click', function () {
    var n = +draft.amt || 0;
    if (n <= 0 || saveBtn.classList.contains('ok')) return;
    saveBtn.classList.add('ok');
    var c = catById(draft.cat), acc = draft.acc;
    var hold = parseFloat(getComputedStyle(root).getPropertyValue('--dur-hold')) || 900;
    saveTimer = setTimeout(function () {
      closeSheet();
      list.insertAdjacentHTML('afterbegin', rowHTML({ t: c.name, cat: c.id, acc: acc, when: 'Just now', amt: n }, true));
      var fresh = list.firstElementChild;
      requestAnimationFrame(function () { requestAnimationFrame(function () { fresh.classList.add('settled'); }); });
      var spentEl = $('#spent'), spendEl = $('#spend');
      var oldSpent = state.spent, oldSpend = state.spend;
      state.spent += n;
      if (acc === 'CIB' || acc === 'Cash') state.spend = Math.max(0, state.spend - n);
      countTo(spentEl, state.spent, oldSpent);
      if (state.spend !== oldSpend) countTo(spendEl, state.spend, oldSpend);
    }, hold);
  });
})();
