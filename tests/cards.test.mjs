// البطاقات المطوية: تظهر مطوية، والتفاصيل تنفتح مكانها بالضغط (node --test tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('// card:start'), b = html.indexOf('// card:end');
assert.ok(a >= 0 && b > a, 'card markers missing');
const src = html.slice(a, b);

// بيئة صغيرة بدل الصفحة: نفس الأسماء اللي تستخدمها card()
const make = () => Function(`
 const M=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
 const T={hol:'إجازة رسمية',cul:'ثقافة وترفيه',mine:'مناسباتي'},E={fed:'اتحادي',shj:'الشارقة'};
 const ST={c:['مؤكد','c'],x:['متوقع · رؤية الهلال','x'],m:['موعد تقريبي',''],e:['متوقع · لم يُعلن الموعد','x']};
 const DAY=864e5,today=new Date(2026,11,26),diff=d=>Math.round((d-today)/DAY);
 const dN=n=>n+' يوماً',esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const rng=x=>x.l||'نص التاريخ',rngS=rng,hij=()=>'هجري',gcal=()=>'#g',wa=()=>'#w',offu=()=>'https://u.ae/',book=()=>'';
 const favs=new Set(['fav1']);
 ${src}
 return {card,opn};`)();
const ev = (o) => ({ t: 'مهرجان', id: 'e1', ty: 'cul', em: 'shj', st: 'c', S: new Date(2027, 0, 23), Ee: new Date(2027, 0, 23), p: 'وصف', ...o });

test('a card starts collapsed: title, date box and one summary line show; details are hidden', () => {
  const { card } = make();
  const h = card(ev());
  assert.match(h, /<h3><button type="button" aria-expanded="false" aria-controls="(eb\d+)">مهرجان<\/button><\/h3>/);
  const id = h.match(/aria-controls="(eb\d+)"/)[1];
  assert.match(h, new RegExp(`<div class="evx" id="${id}" hidden>`));
  assert.match(h, /<div class="sum"><span>نص التاريخ · بعد 28 يوماً<\/span>/);
  // الوصف والأزرار داخل الجزء المطوي
  const body = h.slice(h.indexOf('class="evx"'));
  for (const s of ['<p>وصف</p>', '+ للتقويم', 'مشاركة واتساب', 'المصدر الرسمي', 'الشارقة']) assert.ok(body.includes(s), s);
});

test('the star stays outside the tap area and reachable while collapsed', () => {
  const { card } = make();
  const h = card(ev({ id: 'fav1' }));
  const head = h.slice(h.indexOf('class="evh"'), h.indexOf('class="star"'));
  assert.ok(!head.includes('class="star"'));
  assert.ok(h.indexOf('class="star"') < h.indexOf('class="evx"'), 'star comes before the hidden part');
  assert.match(h, /class="star" data-id="fav1" aria-pressed="true"/);
});

test('«متوقع» shows in the summary only when the date text does not already say it', () => {
  const { card } = make();
  const sum = (h) => h.slice(h.indexOf('class="sum"'), h.indexOf('class="star"'));
  assert.match(sum(card(ev({ st: 'x' }))), /<span class="tag x">متوقع<\/span>/);
  assert.doesNotMatch(sum(card(ev({ st: 'c' }))), /class="tag/);
  assert.doesNotMatch(sum(card(ev({ st: 'e', l: 'متوقع يناير–فبراير، يُعلن الموعد' }))), /class="tag/);
  assert.doesNotMatch(sum(card(ev({ ty: 'mine', st: 'x' }))), /class="tag/);
});

test('each card gets its own panel id, and an opened card stays open on re-render', () => {
  const { card, opn } = make();
  const ids = [card(ev()), card(ev())].map((h) => h.match(/aria-controls="(eb\d+)"/)[1]);
  assert.notEqual(ids[0], ids[1]);
  opn.add('e1');
  const h = card(ev());
  assert.match(h, /class="ev cul open"/);
  assert.match(h, /aria-expanded="true"/);
  assert.doesNotMatch(h, /class="evx" id="eb\d+" hidden/);
});

test('countdown words in the summary: today, past, tomorrow', () => {
  const { card } = make();
  assert.match(card(ev({ S: new Date(2026, 11, 20), Ee: new Date(2027, 0, 5) })), /· يجري الآن</);
  assert.match(card(ev({ S: new Date(2026, 11, 1), Ee: new Date(2026, 11, 2) })), /· انتهى</);
  assert.match(card(ev({ S: new Date(2026, 11, 27), Ee: new Date(2026, 11, 27) })), /· غداً</);
});

test('summary line: a range drops the weekday names, a single day keeps it', () => {
  const line = (k) => { const i = html.indexOf(k); assert.ok(i >= 0, k); return html.slice(i, html.indexOf('\n', i)); };
  const f = Function(`const W=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
   const rng=x=>x.l||x.r;${line('const WRE=')}${line('const rngS=')}return rngS;`)();
  const a = new Date(2027, 0, 21), b = new Date(2027, 5, 13);
  assert.equal(f({ S: a, Ee: b, r: 'الخميس 21 يناير ← الأحد 13 يونيو' }), '21 يناير ← 13 يونيو');
  assert.equal(f({ S: a, Ee: a, r: 'الخميس 21 يناير' }), 'الخميس 21 يناير');
  assert.equal(f({ S: a, Ee: b, l: 'متوقع يناير–فبراير' }), 'متوقع يناير–فبراير');
});
