// فحص قائمة «+ للتقويم»: ملف ics وروابط Google وOutlook (node --test tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const s = html.indexOf('// cal:start');
const e = html.indexOf('// cal:end');
assert.ok(s >= 0 && e > s, 'cal:start / cal:end markers missing');
const APP = 'https://talalalshamsi.github.io/UAE-calendar/';
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const pd = (v) => { const [a, b, c] = v.split('-').map(Number); return new Date(a, b - 1, c); };
const C = Function('iso', 'add', 'APP', html.slice(s, e) + '\nreturn {cdesc,gcal,outl,ie,fold,uid,ics,icsName};')(iso, add, APP);

const ev = (o) => ({ id: 'x1', p: '', ...o, S: pd(o.s), Ee: pd(o.e || o.s) });
const NOW = new Date('2026-12-26T19:00:00.123Z');
const lines = (t) => t.split('\r\n');
const unfold = (t) => t.replace(/\r\n /g, '');
const prop = (t, k) => unfold(t).split('\r\n').find((l) => l.startsWith(k));
const bytes = (l) => Buffer.byteLength(l, 'utf8');
const B = Function(`return ${(() => { const a = html.indexOf('const B=['); const b = html.indexOf('\n];', a); return html.slice(a + 8, b + 2); })()}`)();

test('one-day event: DTEND is the next day (all-day end is exclusive)', () => {
  const t = C.ics(ev({ t: 'يوم العزم', s: '2027-02-28' }), NOW);
  assert.equal(prop(t, 'DTSTART'), 'DTSTART;VALUE=DATE:20270228');
  assert.equal(prop(t, 'DTEND'), 'DTEND;VALUE=DATE:20270301');
});

test('multi-day and cross-year ranges end the day after the last day', () => {
  const fitr = C.ics(ev({ t: 'عيد الفطر', s: '2027-03-09', e: '2027-03-12' }), NOW);
  assert.equal(prop(fitr, 'DTSTART'), 'DTSTART;VALUE=DATE:20270309');
  assert.equal(prop(fitr, 'DTEND'), 'DTEND;VALUE=DATE:20270313');
  const ny = C.ics(ev({ t: 'x', s: '2027-12-30', e: '2027-12-31' }), NOW);
  assert.equal(prop(ny, 'DTEND'), 'DTEND;VALUE=DATE:20280101');
});

test('file shape: CRLF, one VEVENT, required fields, DTSTAMP in UTC', () => {
  const t = C.ics(ev({ t: 'اليوم الوطني', s: '2027-12-02', e: '2027-12-03' }), NOW);
  assert.ok(t.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(t), 'bare LF found');
  const L = lines(unfold(t));
  assert.equal(L[0], 'BEGIN:VCALENDAR');
  assert.equal(L.at(-2), 'END:VCALENDAR');
  assert.ok(L.includes('VERSION:2.0'));
  assert.ok(L.includes('PRODID:-//INCIRA//UAE Calendar//AR'));
  assert.equal(L.filter((l) => l === 'BEGIN:VEVENT').length, 1);
  assert.match(prop(t, 'DTSTAMP'), /^DTSTAMP:20261226T190000Z$/);
  assert.equal(prop(t, 'URL'), 'URL:' + APP);
});

test('UID is stable for the same event and differs between events', () => {
  const a = ev({ id: 'nat-2027-12-02', t: 'a', s: '2027-12-02' });
  const u1 = prop(C.ics(a, NOW), 'UID');
  const u2 = prop(C.ics(a, new Date('2027-01-05T08:00:00Z')), 'UID');
  assert.equal(u1, u2);
  assert.equal(u1, 'UID:nat-2027-12-02@talalalshamsi.github.io');
  assert.notEqual(u1, prop(C.ics({ ...a, id: 'm1735200000000' }, NOW), 'UID'));
  assert.equal(C.uid({ id: 'a b/c;d' }), 'a_b_c_d@talalalshamsi.github.io');
});

test('text escaping: backslash, semicolon, comma and new line', () => {
  assert.equal(C.ie('a, b; c\\d\nسطر،ثاني\r'), 'a\\, b\\; c\\\\d\\nسطر،ثاني');
  const t = C.ics(ev({ t: 'عرس خالد, القاعة; الكبرى', s: '2027-01-10', p: 'الساعة 8\nالمكان: العين' }), NOW);
  assert.equal(prop(t, 'SUMMARY'), 'SUMMARY:عرس خالد\\, القاعة\\; الكبرى');
  assert.equal(prop(t, 'DESCRIPTION'), 'DESCRIPTION:الساعة 8\\nالمكان: العين — تقويم الإمارات\\n' + APP);
});

test('long Arabic lines fold at 75 bytes without splitting a letter', () => {
  const title = 'مهرجان الشيخ زايد في الوثبة بأبوظبي مع عروض تراثية وألعاب نارية كل ليلة طوال الموسم';
  const t = C.ics(ev({ t: title, s: '2026-11-01', e: '2027-03-14', p: 'نص طويل '.repeat(30) }), NOW);
  for (const l of lines(t)) assert.ok(bytes(l) <= 75, `line over 75 bytes: ${bytes(l)}`);
  assert.ok(lines(t).some((l) => l.startsWith(' ')), 'expected folded lines');
  assert.ok(!t.includes('\uFFFD'));
  assert.equal(prop(t, 'SUMMARY'), 'SUMMARY:' + title);
  assert.equal(C.fold('a'.repeat(75)), 'a'.repeat(75));
  assert.equal(C.fold('a'.repeat(76)), 'a'.repeat(75) + '\r\n a');
});

test('every event in the data makes a valid file', () => {
  for (const x of B) {
    const t = C.ics(ev({ ...x }), NOW);
    for (const l of lines(t)) assert.ok(bytes(l) <= 75, `${x.t}: line over 75 bytes`);
    const st = prop(t, 'DTSTART').slice(-8), en = prop(t, 'DTEND').slice(-8);
    assert.ok(en > st, `${x.t}: DTEND not after DTSTART`);
    assert.equal(prop(t, 'SUMMARY'), 'SUMMARY:' + C.ie(x.t));
  }
});

test('Google link is unchanged from the old button', () => {
  const x = ev({ t: 'عيد الأضحى', s: '2027-05-17', e: '2027-05-19', p: 'إجازة' });
  const old = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(x.t) + '&dates=20270517/20270520&details=' + encodeURIComponent('إجازة — تقويم الإمارات\n' + APP);
  assert.equal(C.gcal(x), old);
});

test('Outlook link: all-day, exclusive end, Arabic subject', () => {
  const u = new URL(C.outl(ev({ t: 'عيد الفطر', s: '2027-03-09', e: '2027-03-12' })));
  assert.equal(u.origin, 'https://outlook.live.com');
  assert.equal(u.pathname, '/calendar/0/deeplink/compose');
  assert.equal(u.searchParams.get('path'), '/calendar/action/compose');
  assert.equal(u.searchParams.get('rru'), 'addevent');
  assert.equal(u.searchParams.get('allday'), 'true');
  assert.equal(u.searchParams.get('startdt'), '2027-03-09');
  assert.equal(u.searchParams.get('enddt'), '2027-03-13');
  assert.equal(u.searchParams.get('subject'), 'عيد الفطر');
});

test('file name is safe and ends in .ics', () => {
  assert.equal(C.icsName({ t: 'عرس/خالد: "القاعة"' }), 'عرس خالد القاعة.ics');
  assert.equal(C.icsName({ t: '' }), 'event.ics');
});

test('card button opens the shared menu with three choices', () => {
  assert.ok(!html.includes('<a href="${gcal(x)}"'), 'old direct Google link still in card');
  assert.match(html, /<button type="button" data-cal="\$\{esc\(x\.id\)\}" aria-haspopup="menu" aria-expanded="false" aria-controls="calm">\+ للتقويم<\/button>/);
  const m = html.slice(html.indexOf('<div class="calm" id="calm"'), html.indexOf('</div>', html.indexOf('<div class="calm" id="calm"')));
  assert.match(m, /role="menu"/);
  assert.match(m, / hidden>/);
  assert.deepEqual([...m.matchAll(/data-c="(\w+)"/g)].map((r) => r[1]), ['ics', 'g', 'o']);
  assert.equal([...m.matchAll(/role="menuitem"/g)].length, 3);
});
