// فحص بيانات التقويم: يشتغل في CI مع كل دفعة (node --test tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const slice = (start, end, keep = 1) => {
  const s = html.indexOf(start);
  assert.ok(s >= 0, `missing ${start}`);
  const e = html.indexOf(end, s);
  return html.slice(s + start.length - 1, e + keep);
};
const B = Function(`return ${slice('const B=[', '\n];', 2)}`)();
const HM = Function(`return ${slice('const HM=[', ']\n')}`)();
const MIG = Function(`return ${slice('const MIG={', '};')}`)();

const TY = ['hol', 'sch', 'nat', 'rel', 'shop', 'cul', 'spt', 'exh'];
const EM = ['fed', 'dxb', 'auh', 'ain', 'dhf', 'shj', 'rak'];
const ST = ['c', 'x', 'm', 'e'];
const DAY = 864e5;
const d = (s) => new Date(s + 'T00:00:00Z');
const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && d(s).toISOString().slice(0, 10) === s;
const plus = (s, n) => new Date(d(s).getTime() + n * DAY).toISOString().slice(0, 10);
const find = (t) => {
  const x = B.find((e) => e.t === t);
  assert.ok(x, `event not found: ${t}`);
  return x;
};
const hmStart = (m, y) => {
  const r = HM.find(([, mm, yy]) => mm === m && yy === y);
  assert.ok(r, `HM row missing for ${m}/${y}`);
  return r[0];
};

test('every event has valid fields', () => {
  for (const x of B) {
    assert.ok(x.t && typeof x.t === 'string', 'title');
    assert.ok(isDate(x.s), `bad start: ${x.t}`);
    if (x.e) {
      assert.ok(isDate(x.e), `bad end: ${x.t}`);
      assert.ok(x.e >= x.s, `end before start: ${x.t}`);
    }
    assert.ok(TY.includes(x.ty), `type: ${x.t}`);
    assert.ok(EM.includes(x.em), `emirate: ${x.t}`);
    assert.ok(ST.includes(x.st), `status: ${x.t}`);
    if (x.st === 'm' || x.st === 'e') assert.ok(x.l, `approximate date needs l: ${x.t}`);
    for (const k of ['u', 'o', 'pl']) if (x[k]) assert.match(x[k], /^https:\/\//, `${k} must be https: ${x.t}`);
  }
});

test('every event has a unique, fixed id', () => {
  const ids = B.map((x) => x.id);
  assert.ok(ids.every(Boolean), 'an event has no id (favourites depend on it)');
  assert.equal(new Set(ids).size, ids.length, 'duplicate id');
});

test('favourite migration points at existing ids', () => {
  const ids = new Set(B.map((x) => x.id));
  for (const [from, to] of Object.entries(MIG)) assert.ok(ids.has(to), `MIG ${from} -> ${to} has no event`);
});

test('Hijri month table: consecutive rows, 29 or 30 days each', () => {
  for (let i = 1; i < HM.length; i++) {
    const [g0, m0, y0] = HM[i - 1];
    const [g1, m1, y1] = HM[i];
    const len = (d(g1) - d(g0)) / DAY;
    assert.ok(len === 29 || len === 30, `${g0} -> ${g1} is ${len} days`);
    assert.equal(m1, m0 === 12 ? 1 : m0 + 1, `month order at ${g1}`);
    assert.equal(y1, m0 === 12 ? y0 + 1 : y0, `year order at ${g1}`);
  }
});

test('Hijri holidays match the month table and stay "expected"', () => {
  const ram = hmStart(9, 1448), shw = hmStart(10, 1448), dhj = hmStart(12, 1448);
  const muh = hmStart(1, 1449), rab = hmStart(3, 1449), raj = hmStart(7, 1448);
  const fitr = find('عيد الفطر');
  // الإجازة تبدأ يوم 30 رمضان إذا اكتمل الشهر، وإلا يوم العيد، وتستمر حتى 3 شوال
  assert.equal(fitr.s, (d(shw) - d(ram)) / DAY === 30 ? plus(shw, -1) : shw);
  assert.equal(fitr.e, plus(shw, 2));
  assert.equal(find('بداية شهر رمضان').s, ram);
  assert.equal(find('يوم عرفة').s, plus(dhj, 8));
  assert.equal(find('عيد الأضحى').s, plus(dhj, 9));
  assert.equal(find('عيد الأضحى').e, plus(dhj, 11));
  assert.equal(find('العشر الأوائل من ذي الحجة').s, dhj);
  assert.equal(find('العشر الأوائل من ذي الحجة').e, plus(dhj, 9));
  assert.equal(find('رأس السنة الهجرية 1449').s, muh);
  assert.equal(find('المولد النبوي الشريف').s, plus(rab, 11));
  assert.equal(find('ليلة القدر (ليلة 27 رمضان)').s, plus(ram, 25));
  assert.equal(find('يوم زايد للعمل الإنساني').s, plus(ram, 18));
  assert.equal(find('الإسراء والمعراج 1448').s, plus(raj, 26));
  assert.equal(find('الإسراء والمعراج 1449').s, plus(hmStart(7, 1449), 26));
  for (const t of ['عيد الفطر', 'يوم عرفة', 'عيد الأضحى', 'رأس السنة الهجرية 1449', 'المولد النبوي الشريف', 'بداية شهر رمضان']) {
    assert.equal(find(t).st, 'x', `${t} must stay «متوقع» until announced`);
  }
});

test('Year and Day of Resilience (عام العزم، يوم العزم) as announced on 23 Dec 2026', () => {
  const year = find('عام العزم'), day = find('يوم العزم');
  assert.equal(year.s, '2027-01-01');
  assert.equal(year.e, '2027-12-31');
  assert.equal(day.s, '2027-02-28');
  assert.equal(day.e, undefined);
  for (const x of [year, day]) {
    assert.equal(x.ty, 'nat', `${x.t} is a national occasion, not a holiday`);
    assert.equal(x.em, 'fed');
    assert.equal(x.st, 'c');
    assert.match(x.o, /^https:\/\/www\.wam\.ae\//, `${x.t} cites WAM`);
  }
});

test('date range shows the year on both ends when it crosses a year', () => {
  const W = Function(`return ${slice('const W=[', '];', 1)}`)();
  const M = Function(`return ${slice('const M=[', '];', 1)}`)();
  const src = slice('const dTxt=', '\nconst rng=', 0).replace(/^=/, 'const dTxt=');
  const span = Function('W', 'M', 'YR', `${src};return span`)(W, M, 2027);
  const L = (s) => new Date(s + 'T00:00:00');
  assert.equal(span(L('2026-10-23'), L('2027-02-15')), 'الجمعة 23 أكتوبر 2026 ← الاثنين 15 فبراير 2027');
  assert.equal(span(L('2027-03-09'), L('2027-03-12')), 'الثلاثاء 9 مارس ← الجمعة 12 مارس');
  assert.equal(span(L('2027-12-31'), L('2027-12-31')), 'الجمعة 31 ديسمبر');
  assert.equal(span(L('2028-01-05'), L('2028-01-08')), 'الأربعاء 5 يناير 2028 ← السبت 8 يناير 2028');
});

test('Hijri date sits on its own line under the Gregorian date in event cards', () => {
  assert.ok(html.includes('<div class="meta hj">'), 'hijri line');
  assert.ok(!html.includes("' · '+esc(hij(x.S))"), 'old inline hijri gone');
});
