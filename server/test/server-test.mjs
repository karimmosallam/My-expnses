// Node tests for the notification server: node test/server-test.mjs  (no packages needed)
import nodeCrypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname), '../src');
const W = await import(pathToFileURL(path.join(dir, 'webpush.js')).href);
const I = await import(pathToFileURL(path.join(dir, 'index.js')).href);
let fails = 0, n = 0;
const ok = (name, c) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + name); if (!c) fails++; };

// ---------- encryption: decrypt it the way a phone would, with Node's own crypto ----------
const ua = nodeCrypto.createECDH('prime256v1'); ua.generateKeys();
const auth = nodeCrypto.randomBytes(16);
const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: W.b64u(ua.getPublicKey()), auth: W.b64u(auth) } };
const msg = JSON.stringify({ title: 'Hi', body: 'Test ✓ مصاريفي' });
const body = await W.encrypt(sub, msg);
function decrypt(buf) {
  const salt = buf.subarray(0, 16), rs = buf.readUInt32BE(16), idlen = buf[20], asPub = buf.subarray(21, 21 + idlen), ct = buf.subarray(21 + idlen);
  const secret = ua.computeSecret(asPub);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub]);
  const ikm = Buffer.from(nodeCrypto.hkdfSync('sha256', secret, auth, keyInfo, 32));
  const cek = Buffer.from(nodeCrypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(nodeCrypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = nodeCrypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  return { rs, idlen, text: plain.subarray(0, plain.length - 1).toString(), pad: plain[plain.length - 1] };
}
const dec = decrypt(Buffer.from(body));
ok('payload decrypts with an independent implementation', dec.text === msg);
ok('record size 4096, key id 65 bytes, last-record delimiter 2', dec.rs === 4096 && dec.idlen === 65 && dec.pad === 2);
ok('two encryptions differ (random salt and key)', W.b64u(await W.encrypt(sub, msg)) !== W.b64u(body));
let bad = false; try { await W.encrypt({ keys: { p256dh: 'AAAA', auth: W.b64u(auth) } }, 'x'); } catch (e) { bad = true; }
ok('bad subscription keys are refused', bad);

// ---------- VAPID ----------
const v = await W.makeVapid();
const pubRaw = W.unb64u(v.publicKey);
ok('VAPID public key is 65 raw bytes', pubRaw.length === 65 && pubRaw[0] === 4);
const h = await W.vapidHeader('https://web.push.apple.com/abc/def', v, 'https://karimmosallam.github.io/My-expnses/', 1700000000000);
const m = h.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
ok('header has t= and k=', !!m && m[4] === v.publicKey);
const claims = JSON.parse(Buffer.from(W.unb64u(m[2])).toString());
ok('aud is the push service origin, exp within a day, sub is https', claims.aud === 'https://web.push.apple.com' && claims.exp - 1700000000 <= 86400 && /^https:\/\//.test(claims.sub));
const pubKey = nodeCrypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: v.privateJwk.x, y: v.privateJwk.y }, format: 'jwk' });
ok('JWT signature verifies (ES256)', nodeCrypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pubKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(W.unb64u(m[3]))));

// ---------- Cairo time, due dates ----------
const c1 = I.cairoNow(Date.UTC(2026, 11, 17, 19, 30)); // winter: UTC+2
ok('Cairo winter time', c1.date === '2026-12-17' && c1.mins === 21 * 60 + 30 && c1.weekday === 4);
const c2 = I.cairoNow(Date.UTC(2026, 6, 10, 7, 0)); // summer: UTC+3
ok('Cairo summer time', c2.date === '2026-07-10' && c2.mins === 10 * 60);
const c3 = I.cairoNow(Date.UTC(2026, 11, 31, 22, 30));
ok('after midnight in Cairo is the next day', c3.date === '2027-01-01' && c3.mins === 30);
ok('next due date across the year end', I.nextDue('2026-12-17', 1) === '2027-01-01' && I.nextDue('2027-02-03', 31) === '2027-02-28');

// ---------- what is sent and when ----------
const base = { prefs: I.cleanPrefs({}), lang: 'en', cardDue: '2027-01-01', cardDueDay: 1, fixedDates: { '2026-12-23': 2 }, loggedDate: '2026-12-31' };
const at = (date, hm, wd) => ({ date, mins: +hm.slice(0, 2) * 60 + +hm.slice(3), weekday: wd });
let d = I.dueNow(base, at('2026-12-31', '10:00', 4), {});
ok('card reminder the day before the due date, at its time', d.some(x => x.kind === 'card'));
ok('no card reminder before its time', !I.dueNow(base, at('2026-12-31', '09:45', 4), {}).some(x => x.kind === 'card'));
ok('no card reminder twice', !I.dueNow(base, at('2026-12-31', '10:15', 4), { 'card|2026-12-31': 1 }).some(x => x.kind === 'card'));
ok('card reminder rolls to the next month when the phone was quiet', I.dueNow(Object.assign({}, base, { cardDue: '2027-01-01' }), at('2027-01-31', '10:00', 0), {}).some(x => x.kind === 'card'));
ok('no card reminder when nothing is owed', !I.dueNow(Object.assign({}, base, { cardDue: null, cardDueDay: null }), at('2026-12-31', '10:00', 4), {}).some(x => x.kind === 'card'));
d = I.dueNow(base, at('2026-12-23', '10:00', 3), {});
ok('fixed payments on their date, with the count only', d.some(x => x.kind === 'fixed' && /2 fixed/.test(x.body)));
ok('no fixed reminder on other days', !I.dueNow(base, at('2026-12-24', '10:00', 4), {}).some(x => x.kind === 'fixed'));
ok('end of day nudge when nothing was logged', I.dueNow(base, at('2026-12-30', '21:30', 3), {}).some(x => x.kind === 'eod'));
ok('no end of day nudge when something was logged', !I.dueNow(base, at('2026-12-31', '21:30', 4), {}).some(x => x.kind === 'eod'));
ok('weekly summary on its day only', I.dueNow(base, at('2026-12-25', '11:00', 5), {}).some(x => x.kind === 'week') && !I.dueNow(base, at('2026-12-24', '11:00', 4), {}).some(x => x.kind === 'week'));
const off = Object.assign({}, base, { prefs: I.cleanPrefs({ eod: { on: false }, week: { on: true, day: 1, time: '08:30' } }) });
ok('a switched off notification is not sent', !I.dueNow(off, at('2026-12-30', '21:30', 3), {}).some(x => x.kind === 'eod'));
ok('own time and day are kept', off.prefs.week.day === 1 && off.prefs.week.time === '08:30' && I.dueNow(off, at('2026-12-28', '08:30', 1), {}).some(x => x.kind === 'week'));
ok('a missed run is caught up within 3 hours, not later', I.dueNow(base, at('2026-12-30', '23:45', 3), {}).some(x => x.kind === 'eod') && !I.dueNow(base, at('2026-12-31', '13:15', 4), {}).some(x => x.kind === 'card'));
const ar = I.dueNow(Object.assign({}, base, { lang: 'ar' }), at('2026-12-30', '21:30', 3), {});
ok('Arabic texts', /اتسجلت/.test(ar[0].title));
const cs = I.cleanSync({ prefs: { card: { on: 'yes', time: '25:00' } }, cardDue: 'x', fixedDates: { '2026-12-01': 3, bad: 2, '2026-12-02': -1 }, loggedDate: '2026-12-01', extra: 'name', accounts: [1] });
ok('only known, sane values are kept from the phone', cs.prefs.card.on === true && cs.prefs.card.time === '10:00' && cs.cardDue === null && JSON.stringify(cs.fixedDates) === '{"2026-12-01":3}' && !('extra' in cs) && !('accounts' in cs));

// ---------- the store, with a fake storage and a fake push service ----------
function fakeStorage() { const m = new Map(); return { m, get: async k => m.has(k) ? JSON.parse(m.get(k)) : undefined, put: async (k, v) => { m.set(k, JSON.stringify(v)); }, delete: async k => m.delete(k) }; }
const st = fakeStorage(); const S = new I.Store({ storage: st }, { APP_ORIGIN: 'https://karimmosallam.github.io' });
const calls = []; let status = 201;
S.fetchFn = async (url, init) => { calls.push({ url, init }); return { status }; };
const call = async (p, body, method = 'POST') => { const r = await S.fetch(new Request('https://store' + p, { method, body: method === 'POST' ? JSON.stringify(body) : undefined })); return { code: r.status, j: await r.json() }; };
let r = await call('/vapid', null, 'GET');
ok('the server makes its own keys on first use', r.code === 200 && W.unb64u(r.j.publicKey).length === 65);
ok('and keeps the same keys after', (await call('/vapid', null, 'GET')).j.publicKey === r.j.publicKey);
r = await call('/register', { subscription: sub });
const token = r.j.token;
ok('first phone gets a token', r.code === 200 && typeof token === 'string' && token.length > 30);
ok('the token is not stored as is', !JSON.stringify([...st.m.values()]).includes(token));
const sub2 = { endpoint: 'https://fcm.googleapis.com/x', keys: sub.keys };
ok('another phone without the token is refused', (await call('/register', { subscription: sub2 })).code === 403);
ok('the same phone with its token can add a device', (await call('/register', { subscription: sub2, token })).j.token === token);
ok('sync needs the token', (await call('/sync', { token: 'x'.repeat(40) })).code === 401);
ok('sync works with the token', (await call('/sync', Object.assign({ token }, base))).code === 200);
r = await call('/test', { token, endpoint: sub.endpoint });
ok('test sends one push to this phone only', r.j.sent === 1 && calls.length === 1 && calls[0].url === sub.endpoint);
ok('push request headers', calls[0].init.headers['Content-Encoding'] === 'aes128gcm' && /^vapid t=/.test(calls[0].init.headers.Authorization) && calls[0].init.headers.TTL);
ok('the push decrypts on the phone', JSON.parse(decrypt(Buffer.from(calls[0].init.body)).text).title === 'Notifications are on');
calls.length = 0;
ok('cron sends what is due (card, Dec 31 10:00 Cairo)', (await S.cron(Date.UTC(2026, 11, 31, 8, 0))) === 2 && calls.length === 2);
calls.length = 0;
ok('cron does not send it again', (await S.cron(Date.UTC(2026, 11, 31, 8, 15))) === 0 && calls.length === 0);
status = 503; calls.length = 0;
await S.cron(Date.UTC(2026, 11, 30, 19, 30)); // end of day nudge, push service down
ok('a failed push is not marked sent', !(await st.get('sent'))['eod|2026-12-30']);
status = 201; calls.length = 0;
ok('so the next run tries again', (await S.cron(Date.UTC(2026, 11, 30, 19, 45))) === 2 && calls.length === 2);
status = 410;
await S.cron(Date.UTC(2026, 11, 29, 19, 30)); // end of day nudge, both phones gone
ok('gone subscriptions are removed', ((await st.get('subs')) || []).length === 0);
status = 201;
const o = await st.get('owner'); o.seen = Date.now() - 31 * 86400000; await st.put('owner', o);
ok('after 30 quiet days a new phone may take over', (await call('/register', { subscription: sub2 })).code === 200);
ok('the old schedule is cleared on takeover', !(await st.get('state')) && !(await st.get('sent')));
ok('then the old token stops working', (await call('/sync', Object.assign({ token }, base))).code === 401);
ok('oversized body refused', (await call('/sync', { token, x: 'a'.repeat(9000) })).code === 413);

// ---------- encrypted backup ----------
{
  const st2 = fakeStorage(); const B = new I.Store({ storage: st2 }, {}); B.fetchFn = async () => ({ status: 201 });
  const c2 = async (p, body) => { const r = await B.fetch(new Request('https://store' + p, { method: 'POST', body: JSON.stringify(body) })); return { code: r.status, j: await r.json() }; };
  const own = (await c2('/claim', {})).j.token;
  ok('claim gives the first phone a token without push', typeof own === 'string' && own.length > 30);
  ok('a second claim without the token is refused', (await c2('/claim', {})).code === 403);
  ok('claim with the token gives it back', (await c2('/claim', { token: own })).j.token === own);
  const id = 'a'.repeat(64), auth = 'k'.repeat(43), big = 'QUJD'.repeat(60000); // 240k chars, 3 chunks
  ok('backup needs the owner token', (await c2('/backup/put', { id, auth, data: big, date: '2026-12-18' })).code === 401);
  let r = await c2('/backup/put', { token: own, id, auth, data: big, date: '2026-12-18' });
  ok('backup saved in chunks', r.code === 200 && [...st2.m.keys()].filter(k => k.startsWith('bkc:')).length === 3);
  ok('the vault key is not stored as is', ![...st2.m.values()].some(v => v.includes(auth)));
  r = await c2('/backup/get', { id, auth });
  ok('restore with id and key, no token needed', r.code === 200 && r.j.data === big && r.j.date === '2026-12-18');
  ok('wrong key is refused', (await c2('/backup/get', { id, auth: 'x'.repeat(43) })).code === 403);
  ok('unknown vault: nothing found', (await c2('/backup/get', { id: 'b'.repeat(64), auth })).code === 404);
  await c2('/backup/put', { token: own, id, auth, data: 'QUJD', date: '2026-12-18' });
  r = await c2('/backup/get', { id, auth });
  ok('same day replaces that day and its old chunks go', r.j.data === 'QUJD' && r.j.versions.length === 1 && [...st2.m.keys()].filter(k => k.startsWith('bkc:')).length === 1);
  for (let d = 19; d <= 28; d++) await c2('/backup/put', { token: own, id, auth, data: 'RA' + d + '==', date: '2026-12-' + d });
  r = await c2('/backup/get', { id, auth });
  ok('keeps the last 7 days', r.j.versions.length === 7 && r.j.date === '2026-12-28' && [...st2.m.keys()].filter(k => k.startsWith('bkc:')).length === 7);
  const old = r.j.versions[0];
  ok('an older day can be restored', (await c2('/backup/get', { id, auth, v: old.v })).j.date === old.date);
  ok('the same id with another key cannot overwrite', (await c2('/backup/put', { token: own, id, auth: 'z'.repeat(43), data: 'QQ==', date: '2026-12-29' })).code === 403);
  await c2('/backup/put', { token: own, id: 'c'.repeat(64), auth, data: 'QQ==', date: '2026-12-29' });
  ok('room for two vaults only', (await c2('/backup/put', { token: own, id: 'd'.repeat(64), auth, data: 'QQ==', date: '2026-12-29' })).code === 409);
  ok('delete needs the key', (await c2('/backup/delete', { token: own, id: 'c'.repeat(64), auth: 'q'.repeat(43) })).code === 403);
  await c2('/backup/delete', { token: own, id: 'c'.repeat(64), auth });
  ok('after a delete there is room again and nothing is left of it', (await c2('/backup/put', { token: own, id: 'd'.repeat(64), auth, data: 'QQ==', date: '2026-12-29' })).code === 200 && ![...st2.m.keys()].some(k => k.includes('c'.repeat(64))));
  ok('bad data refused', (await c2('/backup/put', { token: own, id, auth, data: '<script>', date: '2026-12-29' })).code === 400);
  const huge = await B.fetch(new Request('https://store/backup/put', { method: 'POST', body: JSON.stringify({ token: own, id, auth, data: 'A'.repeat(6100000), date: '2026-12-29' }) }));
  ok('too big refused', huge.status === 413);
  // the phone says which copy it last saw
  const id3 = 'e'.repeat(64);
  await c2('/backup/delete', { token: own, id: 'd'.repeat(64), auth });
  let p3 = await c2('/backup/put', { token: own, id: id3, auth, data: 'QQ==', date: '2026-12-20', base: null });
  ok('a first copy with base null is saved and gives its number', p3.code === 200 && Number.isInteger(p3.j.v));
  const v1 = p3.j.v;
  ok('a phone that saw nothing cannot overwrite an existing copy', (await c2('/backup/put', { token: own, id: id3, auth, data: 'Qg==', date: '2026-12-21', base: null })).code === 409);
  p3 = await c2('/backup/put', { token: own, id: id3, auth, data: 'Qg==', date: '2026-12-21', base: v1 });
  ok('the phone that saw the newest copy can add one', p3.code === 200);
  const stale = await c2('/backup/put', { token: own, id: id3, auth, data: 'Qw==', date: '2026-12-22', base: v1 });
  ok('another phone backed up since: told, with the date, not overwritten', stale.code === 409 && stale.j.error === 'changed' && stale.j.date === '2026-12-21');
  const hd = await c2('/backup/get', { id: id3, auth, head: true });
  ok('head gives the dates without the data', hd.code === 200 && !hd.j.data && hd.j.versions.length === 2 && hd.j.v === p3.j.v);
  ok('chunks carry a random part', [...st2.m.keys()].some(k => new RegExp('^bkc:' + id3 + ':\\d+:[0-9a-f]{12}:0$').test(k)));
  // a vault nobody wrote to for 30 days makes room for a new one
  const full = await c2('/backup/put', { token: own, id: 'f'.repeat(64), auth, data: 'QQ==', date: '2026-12-22' });
  ok('two vaults: no room for a third', full.code === 409 && full.j.error !== 'changed');
  const m = JSON.parse(st2.m.get('bk:' + id3)); m.versions.forEach(x => { x.at -= 31 * 86400000; }); st2.m.set('bk:' + id3, JSON.stringify(m));
  const room = await c2('/backup/put', { token: own, id: 'f'.repeat(64), auth, data: 'QQ==', date: '2026-12-22' });
  ok('an old unused vault is removed to make room', room.code === 200 && !st2.m.has('bk:' + id3) && ![...st2.m.keys()].some(k => k.includes(id3)));
  ok('the vault list has no repeats', new Set(JSON.parse(st2.m.get('bkids'))).size === JSON.parse(st2.m.get('bkids')).length);
}

// ---------- the worker front ----------
const names = []; const env = { APP_ORIGIN: 'https://karimmosallam.github.io', STORE_NAME: 'main-1', STORE: { idFromName: n => (names.push(n), 'id'), get: () => S } };
let wr = await I.default.fetch(new Request('https://w/', { method: 'GET' }), env);
ok('front page says it is running', wr.status === 200 && /running/.test(await wr.text()));
wr = await I.default.fetch(new Request('https://w/sync', { method: 'OPTIONS' }), env);
ok('CORS only for the app address', wr.status === 204 && wr.headers.get('Access-Control-Allow-Origin') === 'https://karimmosallam.github.io');
wr = await I.default.fetch(new Request('https://w/cron', { method: 'POST' }), env);
ok('cron cannot be called from outside', wr.status === 404);
wr = await I.default.fetch(new Request('https://w/backup/put', { method: 'POST', headers: { Origin: 'https://karimmosallam.github.io', 'Content-Length': '9000000' }, body: 'x' }), env);
ok('a body that says it is too big is refused before reading', wr.status === 413);
await I.default.fetch(new Request('https://w/vapid', { method: 'GET' }), env);
ok('the store name comes from the settings', names.every(n => n === 'main-1') && names.length > 0);
console.log(fails ? fails + ' FAILED of ' + n : 'ALL OK ' + n); process.exit(fails ? 1 : 0);
