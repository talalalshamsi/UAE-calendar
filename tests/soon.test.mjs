// فحص «القريب»: عدّاد أقرب إجازة رسمية ونافذة الـ 30 يوم وطيّ المناسبات الطويلة الجارية
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const between = (a, b) => {
  const s = html.indexOf(a), e = html.indexOf(b, s);
  assert.ok(s >= 0 && e > s, `missing block ${a}`);
  return html.slice(s + a.length, e);
};
const cdown = Function(`${between('// cdown:start', '// cdown:end').replace(/^[^\n]*\n/, '')};return cdown`)();
const soon = Function(`${between('// soon:start', '// soon:end').replace(/^[^\n]*\n[^\n]*\n/, '')};return soon`)();

// نفس طريقة التطبيق: التواريخ بالتوقيت المحلي عند منتصف الليل
const pd = (s) => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const ev = (t, s, e, ty = 'cul') => ({ t, ty, st: 'c', S: pd(s), Ee: pd(e || s) });
const titles = (a) => a.map((x) => x.t);

// البيانات الحقيقية من التطبيق
const raw = between('const B=', '\n];') + '\n]';
const B = Function(`return ${raw}`)().map((x) => ({ ...x, S: pd(x.s), Ee: pd(x.e || x.s) }));
const hols = B.filter((x) => x.ty === 'hol').sort((a, b) => a.S - b.S);

test('countdown: days left to the next official holiday', () => {
  const hs = [ev('أ', '2027-01-01', '2027-01-01', 'hol'), ev('ب', '2027-03-09', '2027-03-12', 'hol')];
  assert.deepEqual([cdown(hs, pd('2026-12-27')).x.t, cdown(hs, pd('2026-12-27')).n], ['أ', 5]);
  assert.equal(cdown(hs, pd('2026-12-31')).n, 1);
  assert.equal(cdown(hs, pd('2027-01-01')).n, 0, 'holiday day itself = 0 (shown as now)');
  assert.deepEqual([cdown(hs, pd('2027-01-02')).x.t, cdown(hs, pd('2027-01-02')).n], ['ب', 66]);
  const mid = cdown(hs, pd('2027-03-11'));
  assert.equal(mid.x.t, 'ب'); assert.ok(mid.n < 0, 'still on a running holiday');
  assert.equal(cdown(hs, pd('2027-03-13')), null, 'nothing left');
});

test('countdown on the real data', () => {
  assert.equal(cdown(hols, pd('2026-12-27')).x.t, 'رأس السنة الميلادية');
  assert.equal(cdown(hols, pd('2026-12-27')).n, 5);
  const f = cdown(hols, pd('2027-03-01'));
  assert.equal(f.x.t, 'عيد الفطر'); assert.equal(f.n, 8);
});

test('30-day window: day 30 is in, day 31 is out, ended is out, ends today is in', () => {
  const t = pd('2027-01-01');
  const A = [ev('d30', '2027-01-31'), ev('d31', '2027-02-01'), ev('ended', '2026-12-20', '2026-12-31'),
    ev('endsToday', '2026-12-28', '2027-01-01'), ev('today', '2027-01-01')];
  const { on, up } = soon(A, t, 30);
  assert.deepEqual(titles(up), ['endsToday', 'today', 'd30']);
  assert.deepEqual(on, []);
});

test('long running events (14+ days) fold under «تجري الآن»; short ones stay in the list', () => {
  const t = pd('2027-01-10');
  const A = [ev('long14', '2026-12-28', '2027-01-10'), ev('short13', '2026-12-29', '2027-01-10'),
    ev('season', '2026-10-14', '2027-05-31'), ev('longLater', '2027-01-20', '2027-03-01'), ev('x', '2027-01-12')];
  const { on, up } = soon(A, t, 30);
  assert.deepEqual(titles(on), ['long14', 'season'], 'sorted by end date');
  assert.deepEqual(titles(up), ['short13', 'x', 'longLater'], 'a long event that has not started yet is still news');
});

test('no event shows twice and the list is sorted by start', () => {
  for (const day of ['2026-12-27', '2027-03-08', '2027-06-01', '2027-12-20']) {
    const { on, up } = soon(B, pd(day), 30);
    const ids = [...on, ...up].map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, `duplicate on ${day}`);
    for (let i = 1; i < up.length; i++) assert.ok(up[i - 1].S <= up[i].S, `order on ${day}`);
  }
});

test('real data on 27 Dec 2026: festivals folded, New Year first', () => {
  const { on, up } = soon(B, pd('2026-12-27'), 30);
  for (const t of ['مهرجان دبي للتسوق (الدورة 32)', 'القرية العالمية (الموسم 31)', 'مهرجان الشيخ زايد'])
    assert.ok(titles(on).includes(t), `${t} folded`);
  assert.ok(!titles(up).some((t) => titles(on).includes(t)));
  assert.equal(up[0].s, '2027-01-01');
  assert.ok(titles(up).includes('رأس السنة الميلادية'));
});

test('page wiring: block under the long weekends, old pills removed, cache bumped', () => {
  assert.ok(html.indexOf('id="soon"') > html.indexOf('id="next"'), 'under the countdown');
  // طلال 27 ديسمبر: «خانه الاجازات الطويله خلها فوق» — الإجازات الطويلة فوق القريب
  assert.ok(html.indexOf('id="lw"') < html.indexOf('id="soon"'), 'long weekends above القريب');
  assert.ok(!html.includes('id="nowbar"'), 'old pills gone');
  assert.match(html, /const SOON=30/);
  assert.ok(html.includes('soon(all(),today,SOON).on.map(x=>x.id)'), 'plain list skips the folded events');
  assert.ok(html.includes('المناسبات الجارية كلها فوق في «تجري الآن»'), 'empty list says where the folded events are');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  // v21 أو أحدث (كل تغيير بعده يرفع الرقم)
  assert.ok(+sw.match(/uaecal-v(\d+)/)[1] >= 21, 'cache v21 or later');
});
