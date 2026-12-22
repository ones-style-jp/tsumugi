// 2026-12-23 trial803 計画書の見直しの時期の 朝の通知: api/_push_plan.js の planDueWanted / planDueItem を直接確かめる(ブラウザなし)
//   実行(リポジトリの中で): node scripts/chk_1223pushplan.mjs
import { planDueWanted, planDueItem, planStore, PUSH_DEFAULTS } from '../api/_push_plan.js';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const at = (y, mo, d, h, mi) => Date.UTC(y, mo - 1, d, h - 9, mi); // 日本の時刻 → ms
const S = 'store_x';
R(PUSH_DEFAULTS.planDue === false, '既定は 入れない(店舗が 設定で入れたときだけ)');
R(planDueWanted({ storeId: S, cfg: null }, at(2026, 12, 28, 9, 5), {}) === false, '設定が無い店舗は 読まない');
R(planDueWanted({ storeId: S, cfg: { planDue: true } }, at(2026, 12, 28, 8, 59), {}) === false, '朝のお知らせの時刻(既定 9:00)より前は 読まない');
R(planDueWanted({ storeId: S, cfg: { planDue: true } }, at(2026, 12, 28, 9, 0), {}) === true, '9:00 を過ぎたら 読む');
R(planDueWanted({ storeId: S, cfg: { planDue: true, taskMorningAt: '08:00' } }, at(2026, 12, 28, 8, 1), {}) === true, '時刻は タスクの朝のお知らせの設定に合わせる');
R(planDueWanted({ storeId: S, cfg: { planDue: true } }, at(2026, 12, 28, 9, 30), { [`${S}|pd|2026-12-28`]: 1 }) === false, 'その日に 1 回 決めたら もう読まない');
R(planDueWanted({ storeId: S, cfg: { planDue: true, on: false } }, at(2026, 12, 28, 9, 30), {}) === false, '通知ぜんたいを切っている店舗は 読まない');
R(planDueWanted({ storeId: S, cfg: { planDue: true } }, at(2026, 12, 28, 20, 30), {}) === false, '夜は 読まない');
const mon = at(2026, 12, 28, 9, 1), tue = at(2026, 12, 29, 9, 1);
let it = planDueItem({ storeId: S, notice: { over: 2, m1: 3, unsigned: 1, fresh: 0 } }, mon);
R(it.kind === 'planDue' && it.title === '計画書の見直し 期限切れ 2名・1か月以内 3名' && /署名がまだ 1名/.test(it.body) && it.key === `${S}|pd|2026-12-28` && it.path === '/?tsugo=keikaku_yotei' && !it.skip, '月曜: 人数だけの文(名前は出ない)・押すと 作成予定', it);
it = planDueItem({ storeId: S, notice: { over: 2, m1: 3, unsigned: 1, fresh: 0 } }, tue);
R(it.skip === true && it.key === `${S}|pd|2026-12-29`, '火曜で 新しく入った方がいない → 送らない(控えだけ)');
it = planDueItem({ storeId: S, notice: { over: 0, m1: 1, unsigned: 0, fresh: 1 } }, tue);
R(!it.skip && it.title === '計画書の見直し 1か月以内 1名' && it.body === '押すと計画書の作成予定を開きます', '火曜でも 新しく入った方がいれば 送る', it);
it = planDueItem({ storeId: S, notice: { over: 0, m1: 0, unsigned: 2, fresh: 0 } }, mon);
R(!it.skip && it.title === '計画書の署名がまだ 2名', '署名がまだ だけのとき', it);
R(planDueItem({ storeId: S, notice: { over: 0, m1: 0, unsigned: 0, fresh: 0 } }, mon).skip === true, '0 名なら 送らない');
R(planDueItem({ storeId: S, notice: null }, mon).skip === true, '読めなかった日は 送らない(控えだけ = 何度も読まない)');
// 前からの通知は 変わらない(planStore は planDue を見ない)
const a = planStore({ storeId: S, events: [], colorLabels: [], cfg: { planDue: true }, closedDays: [0], holidays: [] }, mon, {});
R(Array.isArray(a) && !a.some(x => x.kind === 'planDue'), '予定・タスクの通知の決め方(planStore)は 変えていない');
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
