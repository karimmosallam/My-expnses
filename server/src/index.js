// Masarefy notification server. One person, one store. The phone tells it only:
// the notification settings, the next card due date, how many fixed payments fall on which dates,
// and the last day something was logged. No transactions, amounts, names or account digits.
import { makeVapid, sendPush, b64u } from './webpush.js';

const TZ = 'Africa/Cairo';
const STALE_MS = 30 * 86400000; // after 30 days with no word from the phone, a new phone may take over
const MAX_SUBS = 5;
// encrypted backups: the phone encrypts before sending, the server only keeps the sealed bytes
const MAX_VAULTS = 2, KEEP_VERSIONS = 7, CHUNK = 100000, MAX_BACKUP = 6000000;
const HEX64 = /^[0-9a-f]{64}$/, B64U = /^[A-Za-z0-9_-]{22,100}$/, B64 = /^[A-Za-z0-9+/=]+$/;
const TIME = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const DEFAULT_PREFS = {
  card: { on: true, time: '10:00' },
  fixed: { on: true, time: '10:00' },
  eod: { on: true, time: '21:30' },
  week: { on: true, day: 5, time: '11:00' }
};

const TEXT = {
  en: {
    card: ['Card payment due tomorrow', 'Your credit card payment is due tomorrow. Tap to see the amount.'],
    fixed: n => ['Fixed payments today', n === 1 ? '1 fixed payment is due today. Tap to see it.' : n + ' fixed payments are due today. Tap to see them.'],
    eod: ['Nothing logged today', 'Anything to add from today? Tap to add it.'],
    week: ['Your week', 'See what you spent this week.'],
    test: ['Notifications are on', 'This is a test from Masarefy.']
  },
  ar: {
    card: ['سداد الكارت بكرة', 'ميعاد سداد الكارت بكرة. دوس تشوف المبلغ.'],
    fixed: n => ['مصاريف ثابتة النهارده', n === 1 ? 'فيه مصروف ثابت النهارده. دوس تشوفه.' : 'فيه ' + n + ' مصاريف ثابتة النهارده. دوس تشوفها.'],
    eod: ['مفيش حاجة اتسجلت النهارده', 'فيه حاجة تسجلها من النهارده؟ دوس تضيفها.'],
    week: ['أسبوعك', 'شوف صرفت كام الأسبوع ده.'],
    test: ['الإشعارات شغالة', 'ده إشعار تجربة من مصاريفي.']
  }
};

export function cairoNow(ms = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(new Date(ms)).map(p => [p.type, p.value]));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { date: parts.year + '-' + parts.month + '-' + parts.day, mins: +parts.hour * 60 + +parts.minute, weekday: wd };
}
export function addDays(date, n) {
  const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
const toMins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
function dim(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
// the next due date on or after `from`, for a due day of the month
export function nextDue(from, day) {
  let [y, m] = from.split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = y + '-' + String(m).padStart(2, '0') + '-' + String(Math.min(day, dim(y, m))).padStart(2, '0');
    if (d >= from) return d;
    m++; if (m > 12) { m = 1; y++; }
  }
  return null;
}

// clean what the phone sends: keep only known keys with sane values
export function cleanPrefs(p) {
  const out = JSON.parse(JSON.stringify(DEFAULT_PREFS));
  if (!p || typeof p !== 'object') return out;
  for (const k of Object.keys(out)) {
    const v = p[k]; if (!v || typeof v !== 'object') continue;
    if (typeof v.on === 'boolean') out[k].on = v.on;
    if (typeof v.time === 'string' && TIME.test(v.time)) out[k].time = v.time;
    if (k === 'week' && Number.isInteger(v.day) && v.day >= 0 && v.day <= 6) out[k].day = v.day;
  }
  return out;
}
export function cleanSync(b) {
  const s = { prefs: cleanPrefs(b.prefs), lang: b.lang === 'ar' ? 'ar' : 'en', cardDue: null, cardDueDay: null, fixedDates: {}, loggedDate: null };
  if (typeof b.cardDue === 'string' && DATE.test(b.cardDue)) s.cardDue = b.cardDue;
  if (Number.isInteger(b.cardDueDay) && b.cardDueDay >= 1 && b.cardDueDay <= 31) s.cardDueDay = b.cardDueDay;
  if (b.fixedDates && typeof b.fixedDates === 'object') {
    for (const [d, n] of Object.entries(b.fixedDates).slice(0, 62)) if (DATE.test(d) && Number.isInteger(n) && n > 0 && n < 100) s.fixedDates[d] = n;
  }
  if (typeof b.loggedDate === 'string' && DATE.test(b.loggedDate)) s.loggedDate = b.loggedDate;
  return s;
}

// which notifications are due now; `sent` holds kind|date keys already sent
export function dueNow(st, now, sent) {
  const out = [], p = st.prefs, t = TEXT[st.lang] || TEXT.en;
  const ready = k => p[k].on && now.mins >= toMins(p[k].time) && now.mins - toMins(p[k].time) < 180 && !sent[k + '|' + now.date];
  if (ready('card')) {
    const tomorrow = addDays(now.date, 1);
    // the phone's due date, or the next one from the due day once that date has passed with no word from the phone
    let due = st.cardDue;
    if ((!due || due < now.date) && st.cardDueDay) due = nextDue(now.date, st.cardDueDay);
    if (due === tomorrow) out.push({ kind: 'card', title: t.card[0], body: t.card[1], url: '#pay' });
  }
  if (ready('fixed')) {
    const n = st.fixedDates[now.date] || 0;
    if (n > 0) { const [a, b] = t.fixed(n); out.push({ kind: 'fixed', title: a, body: b, url: '#pay' }); }
  }
  if (ready('eod') && st.loggedDate !== now.date) out.push({ kind: 'eod', title: t.eod[0], body: t.eod[1], url: '#add' });
  if (ready('week') && now.weekday === p.week.day) out.push({ kind: 'week', title: t.week[0], body: t.week[1], url: '#week' });
  return out;
}

async function sha(s) { return b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
function cors(env, res) {
  res.headers.set('Access-Control-Allow-Origin', env.APP_ORIGIN || 'https://karimmosallam.github.io');
  res.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.headers.set('Access-Control-Allow-Headers', 'Content-Type');
  res.headers.set('Access-Control-Max-Age', '86400');
  res.headers.set('Vary', 'Origin');
  return res;
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

export class Store {
  constructor(state, env) {
    this.state = state; this.storage = state.storage; this.env = env; this.fetchFn = (...a) => fetch(...a);
    // make the push keys once, before any request is handled, so two first calls can't make two pairs
    if (state.blockConcurrencyWhile) state.blockConcurrencyWhile(() => this.vapid());
  }
  async vapid() {
    let v = await this.storage.get('vapid');
    if (!v) { v = await makeVapid(); await this.storage.put('vapid', v); }
    return v;
  }
  subject() { return (this.env.APP_ORIGIN || 'https://karimmosallam.github.io') + '/My-expnses/'; }
  async authed(token) {
    const owner = await this.storage.get('owner');
    return !!(owner && typeof token === 'string' && token.length >= 20 && owner.hash === await sha(token));
  }
  async touch() { const o = await this.storage.get('owner'); if (o) { o.seen = Date.now(); await this.storage.put('owner', o); } }
  async push(data, only) {
    const v = await this.vapid(); let subs = (await this.storage.get('subs')) || []; let ok = 0;
    const keep = [];
    for (const s of subs) {
      if (only && s.endpoint !== only) { keep.push(s); continue; }
      let code = 0;
      try { code = await sendPush(s, data, v, this.subject(), this.fetchFn); } catch (e) { code = 0; }
      if (code === 404 || code === 410) continue; // gone
      if (code >= 200 && code < 300) ok++;
      keep.push(s);
    }
    if (keep.length !== subs.length) {
      // read again: a phone may have registered while the pushes were going out
      const gone = new Set(subs.filter(s => !keep.includes(s)).map(s => s.endpoint));
      await this.storage.put('subs', ((await this.storage.get('subs')) || []).filter(s => !gone.has(s.endpoint)));
    }
    return ok;
  }
  async fetch(req) {
    const url = new URL(req.url), path = url.pathname;
    if (path === '/cron') return json({ sent: await this.cron(Date.now()) });
    if (req.method === 'GET' && path === '/vapid') return json({ publicKey: (await this.vapid()).publicKey });
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    const raw = await req.text();
    if (raw.length > (path === '/backup/put' ? MAX_BACKUP + 2000 : 8000)) return json({ error: 'too big' }, 413);
    let b; try { b = JSON.parse(raw || '{}'); } catch (e) { return json({ error: 'bad json' }, 400); }
    if (path === '/backup/get') return this.backupGet(b);
    if (path === '/register' || path === '/claim') {
      const sub = b.subscription;
      if (path === '/register' && (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || sub.endpoint.length > 1000 || !sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string')) return json({ error: 'bad subscription' }, 400);
      const owner = await this.storage.get('owner');
      let token = null;
      if (await this.authed(b.token)) token = b.token;
      else if (!owner || Date.now() - (owner.seen || 0) > STALE_MS) {
        token = b64u(crypto.getRandomValues(new Uint8Array(32)));
        await this.storage.put('owner', { hash: await sha(token), seen: Date.now() });
        await this.storage.put('subs', []);
        await this.storage.delete('state'); await this.storage.delete('sent');
      } else return json({ error: 'this server already belongs to another phone' }, 403);
      if (path === '/claim') { await this.touch(); return json({ token }); }
      let subs = ((await this.storage.get('subs')) || []).filter(s => s.endpoint !== sub.endpoint);
      subs.push({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, added: Date.now() });
      await this.storage.put('subs', subs.slice(-MAX_SUBS));
      await this.touch();
      return json({ token });
    }
    if (!(await this.authed(b.token))) return json({ error: 'not allowed' }, 401);
    await this.touch();
    if (path === '/sync') { await this.storage.put('state', cleanSync(b)); return json({ ok: true }); }
    if (path === '/test') {
      const st = (await this.storage.get('state')) || cleanSync({ lang: b.lang });
      const t = TEXT[b.lang === 'ar' ? 'ar' : st.lang] || TEXT.en;
      return json({ sent: await this.push({ title: t.test[0], body: t.test[1], tag: 'test', url: '#' }, typeof b.endpoint === 'string' ? b.endpoint : null) });
    }
    if (path === '/backup/put') return this.backupPut(b);
    if (path === '/backup/delete') return this.backupDelete(b);
    if (path === '/unregister') {
      const subs = ((await this.storage.get('subs')) || []).filter(s => s.endpoint !== b.endpoint);
      await this.storage.put('subs', subs);
      return json({ ok: true });
    }
    return json({ error: 'not found' }, 404);
  }
  // ---- encrypted backup ----
  // a vault is found by an id and opened by a key that the phone works out from the backup password;
  // the server keeps only a hash of that key and the sealed data, in chunks
  async vaultMeta(b) {
    if (typeof b.id !== 'string' || !HEX64.test(b.id) || typeof b.auth !== 'string' || !B64U.test(b.auth)) return { err: json({ error: 'bad vault' }, 400) };
    const meta = await this.storage.get('bk:' + b.id), h = await sha(b.auth);
    if (meta && meta.auth !== h) return { err: json({ error: 'not allowed' }, 403) };
    return { meta, h };
  }
  async backupPut(b) {
    const { meta: m0, h, err } = await this.vaultMeta(b); if (err) return err;
    if (typeof b.data !== 'string' || !b.data || b.data.length > MAX_BACKUP || !B64.test(b.data)) return json({ error: 'bad data' }, 400);
    if (typeof b.date !== 'string' || !DATE.test(b.date)) return json({ error: 'bad date' }, 400);
    let meta = m0;
    // the phone says which copy it last saw; if another phone backed up since, it is told instead of overwriting
    if ('base' in b) {
      const top = meta && meta.versions.length ? meta.versions[meta.versions.length - 1] : null;
      if ((top ? top.v : null) !== b.base) return json({ error: 'changed', v: top ? top.v : null, date: top ? top.date : null }, 409);
    }
    if (!meta) {
      let ids = (await this.storage.get('bkids')) || [];
      if (ids.length >= MAX_VAULTS) {
        // a backup nobody has written to for 30 days makes room
        for (const id of ids.slice()) {
          const m = await this.storage.get('bk:' + id);
          const last = m && m.versions.length ? m.versions[m.versions.length - 1].at : 0;
          if (Date.now() - last > STALE_MS) { await this.dropVault(id, m); ids = ids.filter(x => x !== id); }
          if (ids.length < MAX_VAULTS) break;
        }
      }
      if (ids.length >= MAX_VAULTS) return json({ error: 'no room for another backup' }, 409);
      if (!ids.includes(b.id)) ids.push(b.id);
      await this.storage.put('bkids', ids);
      meta = { auth: h, versions: [], next: 1 };
    }
    // one version a day: a second backup on the same day replaces that day's
    const drop = [];
    let ver = meta.versions.length && meta.versions[meta.versions.length - 1].date === b.date ? meta.versions.pop() : null;
    if (ver) drop.push(ver);
    ver = { v: meta.next++, k: hexOf(crypto.getRandomValues(new Uint8Array(6))), date: b.date, at: Date.now(), n: Math.ceil(b.data.length / CHUNK), size: b.data.length };
    for (let i = 0; i < ver.n; i++) await this.storage.put(ckey(b.id, ver, i), b.data.slice(i * CHUNK, (i + 1) * CHUNK));
    meta.versions.push(ver);
    while (meta.versions.length > KEEP_VERSIONS) drop.push(meta.versions.shift());
    await this.storage.put('bk:' + b.id, meta);
    for (const d of drop) for (let i = 0; i < d.n; i++) await this.storage.delete(ckey(b.id, d, i));
    return json({ ok: true, v: ver.v, date: ver.date, versions: meta.versions.length });
  }
  async dropVault(id, meta) {
    if (meta) for (const d of meta.versions) for (let i = 0; i < d.n; i++) await this.storage.delete(ckey(id, d, i));
    await this.storage.delete('bk:' + id);
  }
  async backupDelete(b) {
    const { meta, err } = await this.vaultMeta(b); if (err) return err;
    await this.dropVault(b.id, meta);
    await this.storage.put('bkids', ((await this.storage.get('bkids')) || []).filter(x => x !== b.id));
    return json({ ok: true });
  }
  async backupGet(b) {
    const { meta, err } = await this.vaultMeta(b); if (err) return err;
    if (!meta || !meta.versions.length) return json({ error: 'no backup' }, 404);
    const ver = Number.isInteger(b.v) ? meta.versions.find(x => x.v === b.v) : meta.versions[meta.versions.length - 1];
    if (!ver) return json({ error: 'no such version' }, 404);
    const versions = meta.versions.map(x => ({ v: x.v, date: x.date }));
    if (b.head === true) return json({ date: ver.date, at: ver.at, v: ver.v, versions });
    let data = '';
    for (let i = 0; i < ver.n; i++) { const c = await this.storage.get(ckey(b.id, ver, i)); if (typeof c !== 'string') return json({ error: 'backup is incomplete' }, 500); data += c; }
    return json({ date: ver.date, at: ver.at, v: ver.v, data, versions });
  }
  async cron(ms) {
    const st = await this.storage.get('state'); const subs = (await this.storage.get('subs')) || [];
    if (!st || !subs.length) return 0;
    const now = cairoNow(ms), sent = (await this.storage.get('sent')) || {};
    let n = 0;
    for (const d of dueNow(st, now, sent)) {
      // mark it sent only when a push went through; a failed one is tried again on the next runs (up to 3 hours)
      const ok = await this.push({ title: d.title, body: d.body, tag: d.kind, url: d.url });
      if (ok > 0) sent[d.kind + '|' + now.date] = 1;
      n += ok;
    }
    // keep the last 60 days of marks
    const cut = addDays(now.date, -60);
    for (const k of Object.keys(sent)) if (k.split('|')[1] < cut) delete sent[k];
    await this.storage.put('sent', sent);
    return n;
  }
}

const hexOf = u => Array.from(u, x => x.toString(16).padStart(2, '0')).join('');
// each copy's chunks carry a random part, so two backups at the same moment never write into each other's chunks
const ckey = (id, ver, i) => 'bkc:' + id + ':' + ver.v + (ver.k ? ':' + ver.k : '') + ':' + i;
// change STORE_NAME in wrangler.jsonc to start a fresh store (new keys, no owner), e.g. if the phone lost its token
function stub(env) { return env.STORE.get(env.STORE.idFromName(env.STORE_NAME || 'main')); }
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return cors(env, new Response(null, { status: 204 }));
    if (url.pathname === '/' && req.method === 'GET') return cors(env, new Response('Masarefy server is running (notifications and encrypted backup).', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
    if (!['/vapid', '/register', '/claim', '/sync', '/test', '/unregister', '/backup/put', '/backup/get', '/backup/delete'].includes(url.pathname)) return cors(env, json({ error: 'not found' }, 404));
    // refuse a body that says it is too big before reading it
    const len = Number(req.headers.get('content-length') || 0);
    if (len > (url.pathname === '/backup/put' ? MAX_BACKUP + 4000 : 16000)) return cors(env, json({ error: 'too big' }, 413));
    const res = await stub(env).fetch(new Request('https://store' + url.pathname, { method: req.method, headers: { 'Content-Type': 'application/json' }, body: req.method === 'POST' ? await req.text() : undefined }));
    return cors(env, new Response(res.body, res));
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(stub(env).fetch(new Request('https://store/cron', { method: 'POST' })));
  }
};
