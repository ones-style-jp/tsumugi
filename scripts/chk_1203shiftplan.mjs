// 2026-12-03 trial680: 通知サーバー(api/_push_plan.js)の「休みの日に当たったら 前/後/そのまま」と「毎月(最初の営業日)」
//   定休日 = 日曜。2027-02-07(日)が「毎月 7 日」の回 → 前=02-06(土)・後=02-08(月)・そのまま=02-07
//   休業日 2027-03-08(月)・03-07(日) が続く → 後=03-09(火)。予定(タスクでない)はずらさない。毎月(最初の営業日) 2027-08-01(日) → 08-02
//   実行: node scripts/chk_1203shiftplan.mjs
import { occursOn, openTaskCounts, planStore } from '../api/_push_plan.js';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const ctx = () => ({ closedDays: [0], holidays: [{ date: '2027-03-08', ampm: '1日' }] });
const T = (closedShift, extra) => ({ id: 't', kind: 'task', date: '2027-01-07', repeat: 'monthly', title: '月の業務', ...(closedShift ? { closedShift } : {}), ...(extra || {}) });
ok(occursOn(T('before'), '2027-02-06', ctx()) && !occursOn(T('before'), '2027-02-07', ctx()), '前の営業日: 2/7(日) → 2/6(土)');
ok(occursOn(T('after'), '2027-02-08', ctx()) && !occursOn(T('after'), '2027-02-07', ctx()), '後の営業日: 2/7(日) → 2/8(月)');
ok(occursOn(T(''), '2027-02-07', ctx()) && !occursOn(T(''), '2027-02-06', ctx()), 'そのまま: 2/7(日)');
ok(occursOn(T('after'), '2027-03-09', ctx()) && !occursOn(T('after'), '2027-03-08', ctx()), '休みが続く: 3/7(日)・3/8(休業) → 3/9(火)');
ok(occursOn(T('before'), '2027-03-06', ctx()), '前の営業日: 3/7(日) → 3/6(土)');
ok(occursOn(T('before'), '2027-04-07', ctx()), '営業日の回はそのまま(4/7 水)');
ok(occursOn({ ...T('before'), kind: undefined }, '2027-02-07', ctx()), '予定(タスクでない)はずらさない');
ok(!occursOn(T('before', { skipDates: ['2027-02-06'] }), '2027-02-06', ctx()), '「この日だけ消す」はずらした先の日で効く');
const F = { id: 'f', kind: 'task', date: '2027-07-01', repeat: 'monthly_firstbiz', title: '月初め' };
ok(occursOn(F, '2027-08-02', ctx()) && !occursOn(F, '2027-08-01', ctx()), '毎月(最初の営業日): 8/1(日) → 8/2(月)');
const c = openTaskCounts([T('before')], '2027-02-06', ctx());
ok(c.nToday === 1, `通知の数: 前にずらした回は 2/6 の「今日のタスク」 (${c.nToday})`);
const c2 = openTaskCounts([{ ...T('before'), date: '2027-02-07' }], '2027-02-06', ctx());
ok(c2.nToday === 1, `最初の回が開始日より前にずれても数える (${c2.nToday})`);
// ★ trial682: 毎月(第◯営業日)・前の日にも知らせる
const NB = { id: 'nb', kind: 'task', date: '2027-01-06', repeat: 'monthly_nbiz', nthBiz: 3, title: '3営業日目' };
ok(occursOn(NB, '2027-02-03', ctx()) && !occursOn(NB, '2027-02-02', ctx()), '毎月(第3営業日): 2027-02 は 1(月)2(火)3(水) → 2/3');
ok(occursOn(NB, '2027-08-04', ctx()) && !occursOn(NB, '2027-08-03', ctx()), '毎月(第3営業日): 8/1 は日曜(休み)なので 2・3・4 → 8/4');
const J = (y, m, d, hh, mm) => Date.UTC(y, m - 1, d, hh - 9, mm);
const RP = { id: 'rp', kind: 'task', date: '2027-02-10', title: '前の日も', remindPrev: true };
const it = planStore({ storeId: 's', events: [RP], cfg: {}, closedDays: [0], holidays: [] }, J(2027, 2, 9, 9, 5), {});
ok(it.some(x => x.kind === 'taskPrev' && /あすのタスク 1件/.test(x.title)), `前の日にも知らせる: 2/9 9:05 に「あすのタスク 1件」 (${it.map(x => x.kind + ':' + (x.title || '')).join(' / ')})`);
const it2 = planStore({ storeId: 's', events: [{ ...RP, remindPrev: false }], cfg: {}, closedDays: [0], holidays: [] }, J(2027, 2, 9, 9, 5), {});
ok(!it2.some(x => x.kind === 'taskPrev'), '前の日にも知らせない設定なら出さない');
console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
