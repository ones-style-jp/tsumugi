// 2026-11-30 trial670 管理者だけに見せる予定: api/_push_plan.js の planStore・openTaskCounts が adminOnly:true の予定・タスクを通知に入れないこと(ブラウザなし・名前は架空)
//   ①開始前 ②開始の時刻 ③前日のまとめ(件数にも入らない・管理者だけの予定しか無い日は送らない) ④朝のタスク(数・題名) ⑤期限切れの数 ⑥ふつうの予定・タスクはこれまでどおり
//   ⑦adminOnly が true 以外(''・false・なし)はふつうの予定として送る
//   実行: node scripts/chk_1130pushadmin.mjs (repo 直下)
import { planStore, openTaskCounts } from '../api/_push_plan.js';
const JST = 9 * 3600 * 1000;
const at = (d, h, m) => Date.parse(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`) - JST;
const today = '2026-12-01', tmr = '2026-12-02', yst = '2026-11-30';
const events = [
  { id: 'e1', date: today, start: '10:00', title: '見学', color: '#10b981' },
  { id: 'a1', date: today, start: '10:00', title: '面談の準備', color: '#0ea5e9', adminOnly: true },
  { id: 'a2', date: tmr, start: '11:00', title: '管理者ミーティング', color: '#8b5cf6', adminOnly: true },
  { id: 'e2', date: tmr, start: '14:00', title: '避難訓練', color: '#f59e0b', adminOnly: '' },
  { id: 'a3', date: yst, repeat: 'daily', start: '10:00', title: '毎日の確認', color: '#0ea5e9', adminOnly: true },
  { id: 't1', kind: 'task', date: today, start: '10:00', title: '請求の確認', color: '#047857' },
  { id: 'ta', kind: 'task', date: today, start: '10:00', title: '評価の下書き', color: '#047857', adminOnly: true },
  { id: 'tb', kind: 'task', date: yst, start: '', title: '先月の締め', color: '#047857', adminOnly: true },
  { id: 't2', kind: 'task', date: yst, start: '', title: '掲示の貼り替え', color: '#047857', adminOnly: false },
];
const base = { storeId: 's', events, colorLabels: [], cfg: {}, closedDays: [], holidays: [], names: {} };
// ★ 2026-12-09 trial712: 「管理者だけ」の予定・タスクは、別の通知(adminOnly の印・鍵 <店舗>|adm|…)になった。送るのは管理者が入れた端末だけ(chk_1209admpush.mjs)。
//   ここでは今までどおり「みんなに送る通知には入らない」ことを見る(plan = みんなの分・planAll = 全部)
const planAll = (ms, cfg, ev) => planStore({ ...base, ...(ev ? { events: ev } : {}), cfg: { ...(cfg || {}) } }, ms, {});
const plan = (ms, cfg, ev) => planAll(ms, cfg, ev).filter(x => !x.adminOnly && !String(x.key).includes('|adm|'));
const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };
const txt = (L) => JSON.stringify(L.map(x => [x.key, x.title, x.body, x.full && x.full.body]));
const hid = (L) => /a1|a2|a3|\|ta\||\|tb\||面談|管理者ミーティング|毎日の確認|評価の下書き|先月の締め/.test(txt(L));
// ① 開始前(9:45)
const p1 = plan(at(today, 9, 45), { atStart: false, dayBefore: false, taskMorning: false }).filter(x => !x.skip);
ok('1 開始前: ふつうの予定とタスクだけ', p1.length === 2 && p1.some(x => x.key.includes('|e1|')) && p1.some(x => x.key.includes('|t1|')) && !hid(p1), p1.map(x => x.key));
// ② 開始の時刻(10:02)
const p2 = plan(at(today, 10, 2), { before: false, dayBefore: false, taskMorning: false }).filter(x => !x.skip);
ok('2 開始の時刻: ふつうの予定とタスクだけ', p2.length === 2 && !hid(p2), p2.map(x => x.key));
// ③ 前日のまとめ(17:05)
const p3 = plan(at(today, 17, 5), { before: false, atStart: false, taskMorning: false }).filter(x => !x.skip);
ok('3 前日のまとめ: 1 件(避難訓練)だけ', p3.length === 1 && /あすの予定 1件/.test(p3[0].title) && !hid(p3), p3.map(x => [x.title, x.body]));
const onlyAdmin = events.filter(e => e.id !== 'e2');
const p3b = plan(at(today, 17, 5), { before: false, atStart: false, taskMorning: false }, onlyAdmin);
ok('3b 管理者だけの予定しか無いあす: 送らない', p3b.filter(x => !x.skip).length === 0, p3b.map(x => x.kind));
// ④⑤ 朝のタスク(9:05)
const p4 = plan(at(today, 9, 5), { before: false, atStart: false, dayBefore: false }).filter(x => !x.skip);
ok('4 朝のタスク: 今日 1 件・期限切れ 1 件', p4.length === 1 && p4[0].title === '今日のタスク 1件・期限切れ 1件' && !hid(p4), p4.map(x => [x.title, x.full && x.full.body]));
const c = openTaskCounts(events, today, { closedDays: [], holidays: [] });
ok('5 数え方: 管理者だけのタスクは数えない', c.nToday === 1 && c.nOver === 1 && c.todayTasks.length === 1 && c.todayTasks[0].id === 't1', { nToday: c.nToday, nOver: c.nOver });
const onlyAdminTasks = events.filter(e => e.kind !== 'task' || e.adminOnly === true);
const p4b = plan(at(today, 9, 5), { before: false, atStart: false, dayBefore: false }, onlyAdminTasks);
ok('5b 管理者だけのタスクしか無い朝: 送らない', p4b.filter(x => !x.skip).length === 0, p4b.map(x => x.kind));
// ⑥⑦ 印を外すとこれまでどおり
const plain = events.map(e => { const { adminOnly, ...r } = e; void adminOnly; return r; });
const p6 = plan(at(today, 9, 45), { atStart: false, dayBefore: false, taskMorning: false }, plain).filter(x => !x.skip);
ok('6 印が無ければ全部送る(開始前 5 通)', p6.length === 5, p6.map(x => x.key));
const p7 = plan(at(today, 17, 5), { before: false, atStart: false, taskMorning: false }, plain).filter(x => !x.skip);
ok('7 印が無ければ前日のまとめは 3 件', p7.length === 1 && /あすの予定 3件/.test(p7[0].title), p7.map(x => x.title));
// ⑧ trial712 → trial713: 管理者あての通知(別の通知)は見出しが「管理者の…」。中身つきの文(full)には題名が入る(本部 12/9)・伏せた文(title/body)には入らない
const p8 = [at(today, 9, 5), at(today, 9, 45), at(today, 10, 2), at(today, 17, 5)].flatMap(ms => planAll(ms, {}).filter(x => x.adminOnly));
const T8 = /面談の準備|管理者ミーティング|毎日の確認|評価の下書き|先月の締め/;
ok('8 管理者あての通知: 見出しは「管理者の…」・中身つきの文に題名・伏せた文には入らない', p8.length >= 6 && p8.every(x => /^管理者の/.test(x.title) && !!x.full && /^管理者の/.test(x.full.title)) && !T8.test(JSON.stringify(p8.map(x => [x.title, x.body]))) && ['面談の準備', '管理者ミーティング', '評価の下書き'].every(w => JSON.stringify(p8.map(x => x.full.body)).includes(w)), p8.map(x => [x.title, x.body, x.full && x.full.body]));
const p9 = [at(today, 9, 5), at(today, 9, 45), at(today, 10, 2), at(today, 17, 5)].flatMap(ms => planAll(ms, { detail: false }).filter(x => x.adminOnly));
ok('9 店舗の設定で中身を出さないとき: 管理者あての通知にも題名は入らない', p9.length >= 6 && p9.every(x => !x.full) && !T8.test(JSON.stringify(p9)), p9.map(x => [x.title, x.body]));
const ng = R.filter(x => !x[1]); console.log(ng.length ? 'NG ' + ng.map(x => x[0]).join(' / ') : 'ALL OK ' + R.length); process.exit(ng.length ? 1 : 0);
