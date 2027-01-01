// 2026-12-22 trial802: 計画書・加算の「次に作る時期」(App.jsx から移した計算)と 段階
import { describe, it, expect } from 'vitest';
import { parseJpDate, parseJpMonth, kpCareGroup, tkPlanTypeOf, isPatientResigned, isPatientListable, computePlanDues, planDueStage, planDueStageCounts, PLAN_STAGES } from './planDues.js';
import { TSU_ESIGN } from './releaseFlags.js';

const D = (y, m, d) => new Date(y, m - 1, d);
const P = (id, o) => ({ id, name: `見本 ${id}`, kana: `ミホン${id}`, status: '利用中', careLevel: '要介護1', startDate: '2026-01-01', ...(o || {}) });
const base = D(2026, 12, 22);

describe('日付の読み', () => {
  it('和暦・西暦', () => {
    expect(parseJpDate('令和8年7月16日').getTime()).toBe(D(2026, 7, 16).getTime());
    expect(parseJpDate('2026-07-16').getTime()).toBe(D(2026, 7, 16).getTime());
    expect(parseJpDate('昭和20年1月2日').getFullYear()).toBe(1945);
    expect(parseJpDate('')).toBe(null);
    expect(parseJpMonth('令和9年3月').getTime()).toBe(D(2027, 3, 1).getTime());
  });
});

describe('退所の見分け(並びの番号を 日付と取り違えない)', () => {
  it('filter(isPatientListable) の形でも 退所済みは外れる', () => {
    const ps = [P(1), P(2, { endDate: '2026-01-31' }), P(3, { endDate: '2020-01-31' }), P(4, { status: '退所' })];
    expect(ps.filter(isPatientListable).map(p => p.id)).toEqual([1]);
    expect(ps.filter(isPatientResigned).map(p => p.id)).toEqual([2, 3]);
  });
  it('今日を渡せる(サーバー用)', () => {
    expect(isPatientResigned(P(1, { endDate: '2026-12-31' }), D(2026, 12, 22))).toBe(false);
    expect(isPatientResigned(P(1, { endDate: '2026-12-31' }), D(2027, 1, 5))).toBe(true);
  });
});

describe('computePlanDues(前と同じ決まり)', () => {
  it('通所介護計画書: 未作成 / 目標の達成予定 / 6 か月 / 一時保存中 / 介護度が変わった', () => {
    const appData = { patients: [P(1), P(2), P(3), P(4), P(5, { careLevel: '要支援2' })], systemSettings: {},
      tsushoKeikakuRecords: [
        { id: 'a', patientId: 2, createdDate: '令和8年10月1日', shortDueDate: '令和9年1月', longDueDate: '令和9年4月' },
        { id: 'b', patientId: 3, createdDate: '令和8年5月10日' },
        { id: 'c', patientId: 4, createdDate: '令和8年10月1日', shortDueDate: '令和9年3月' }, { id: 'c2', patientId: 4, createdDate: '令和8年12月20日', draft: true },
        { id: 'e', patientId: 5, createdDate: '令和8年11月1日', planType: 'kaigo', shortDueDate: '令和9年6月' },
      ] };
    const dues = computePlanDues(appData, base, { includeFuture: true });
    const by = Object.fromEntries(dues.map(d => [d.patient.id, d]));
    expect(by[1].note).toBe('未作成'); expect(by[1].daysLeft).toBe(0);
    expect(by[2].note).toBe('短期目標の達成予定'); expect(by[2].ym).toBe('2027-01'); expect(by[2].daysLeft).toBe(10);
    expect(by[3].note).toBe('達成予定日が未入力（作成から6ヶ月）'); expect(by[3].overdue).toBe(true); expect(by[3].ym).toBe('2026-11');
    expect(by[4].note).toBe('一時保存中(続きから作成)');
    expect(by[5].note).toBe('介護度が変わりました(作り直し)');
    // 先の分は includeFuture のときだけ
    const near = computePlanDues({ ...appData, tsushoKeikakuRecords: [{ id: 'z', patientId: 1, createdDate: '令和8年12月1日', shortDueDate: '令和9年5月' }], patients: [P(1)] }, base);
    expect(near.length).toBe(0);
  });
  it('個別機能訓練(3 か月)・加算は 設定のある店舗だけ・要支援は 個別機能訓練を出さない', () => {
    const appData = { patients: [P(1), P(2, { careLevel: '要支援1' })], systemSettings: { addons: { kasan_kinou2: true, kasan_kagaku: true, kasan_adl: true } },
      tsushoKeikakuRecords: [], kinouKeikakuRecords: [{ id: 'k', patientId: 1, createdDate: '令和8年10月15日' }], adlRecords: [{ id: 'x', patientId: 1, evalDate: '令和8年9月1日' }] };
    const dues = computePlanDues(appData, base, { includeFuture: true });
    const of = (pid, kind) => dues.find(d => d.patient.id === pid && d.kind === kind);
    expect(of(1, 'kinou').ym).toBe('2027-01'); expect(of(1, 'kinou').note).toBe('前回作成から3ヶ月');
    expect(of(1, 'kagaku').overdue).toBe(true); // 9/1 + 3 か月 = 12/1
    expect(of(1, 'adl').ym).toBe('2027-03');
    expect(of(2, 'kinou')).toBeUndefined(); expect(of(2, 'adl')).toBeUndefined(); expect(of(2, 'kagaku').note).toBe('ADL評価が未実施');
  });
  it('退所・利用終了・まだ始まっていない方(呼ぶ側の見分け)は 出さない', () => {
    const appData = { patients: [P(1, { endDate: '2026-11-30' }), P(2, { status: '退所' }), P(3), P(4)], systemSettings: {}, tsushoKeikakuRecords: [] };
    expect(computePlanDues(appData, base).map(d => d.patient.id)).toEqual([3, 4]);
    expect(computePlanDues(appData, base, { notStarted: (p) => p.id === 4 }).map(d => d.patient.id)).toEqual([3]);
  });
});

describe('段階', () => {
  const d = (daysLeft, note) => ({ daysLeft, note: note || '目標の達成予定', overdue: daysLeft < 0 });
  it('日数で 4 つ・未作成などは 別', () => {
    expect(planDueStage(d(-1))).toBe('over'); expect(planDueStage(d(0))).toBe('m1'); expect(planDueStage(d(30))).toBe('m1');
    expect(planDueStage(d(31))).toBe('m2'); expect(planDueStage(d(60))).toBe('m2'); expect(planDueStage(d(61))).toBe('m3'); expect(planDueStage(d(90))).toBe('m3'); expect(planDueStage(d(91))).toBe('later');
    expect(planDueStage(d(0, '未作成'))).toBe('new'); expect(planDueStage(d(0, 'ADL評価が未実施'))).toBe('new');
    expect(planDueStage(d(0, '一時保存中(続きから作成)'))).toBe('draft'); expect(planDueStage(d(0, '介護度が変わりました(作り直し)'))).toBe('redo');
    expect(PLAN_STAGES.map(x => x[0])).toEqual(['over', 'm1', 'm2', 'm3']);
  });
  it('人数は 1 名 1 回・いちばん急ぐ段階で数える', () => {
    const p1 = { id: 1 }, p2 = { id: 2 }, p3 = { id: 3 };
    const c = planDueStageCounts([{ patient: p1, ...d(45) }, { patient: p1, ...d(-3) }, { patient: p2, ...d(20) }, { patient: p2, ...d(70) }, { patient: p3, ...d(0, '未作成') }]);
    expect(c.over).toBe(1); expect(c.m1).toBe(1); expect(c.m2).toBe(0); expect(c.m3).toBe(0); expect(c.new).toBe(1);
  });
  it('kpCareGroup / tkPlanTypeOf', () => {
    expect(kpCareGroup({ careLevel: '要介護3' })).toBe('kaigo'); expect(kpCareGroup({ careLevel: '事業対象者' })).toBe('shien'); expect(kpCareGroup({})).toBe('none');
    expect(tkPlanTypeOf({ planType: 'shien' }, { careLevel: '要介護1' })).toBe('shien'); expect(tkPlanTypeOf({}, { careLevel: '要支援1' })).toBe('shien');
  });
});

// 2026-12-23 trial803: 署名の状態と 朝の通知の数
import { planSignStateOf, planUnsignedIds, planDueNotice, planLatestOf } from './planDues.js';
import { planSignHash } from './planSign.js';
describe('署名の状態・朝の通知の数', () => {
  const tk = (id, pid, o) => ({ id, patientId: pid, createdDate: '令和8年7月1日', createdAt: 1, shortDueDate: '', longDueDate: '', ...(o || {}) });
  it('署名の状態: 画面の署名 / 中身が変わった / 紙の同意日 / どちらも無い / 一時保存', () => {
    const r = tk('a', 1); const sign = { id: 's1', planId: 'a', hash: planSignHash(r) };
    expect(planSignStateOf({ planSigns: [sign] }, 'tsusho', r).st).toBe('signed');
    expect(planSignStateOf({ planSigns: [{ ...sign, hash: 'x' }] }, 'tsusho', r).st).toBe('stale');
    expect(planSignStateOf({}, 'tsusho', { ...r, setsumeiDate: '令和8年7月2日' }).st).toBe('paper');
    expect(planSignStateOf({}, 'undouki', { ...r, consentDate: '2026-07-02' }).st).toBe('paper');
    expect(planSignStateOf({}, 'tsusho', r).st).toBe('none');
    expect(planSignStateOf({}, 'tsusho', { ...r, draft: true }).st).toBe('draft');
  });
  it('いちばん新しい計画書(一時保存は見ない)で 署名がまだの方を数える', () => {
    const app = { patients: [P(1), P(2), P(3)], tsushoKeikakuRecords: [tk('a', 1), tk('b', 1, { createdDate: '令和8年10月1日', setsumeiDate: '令和8年10月2日' }), tk('c', 2), tk('d', 2, { createdDate: '令和8年11月1日', draft: true })] };
    expect(planLatestOf(app, 'tsusho', 1).id).toBe('b'); expect(planLatestOf(app, 'tsusho', 2).id).toBe('c'); expect(planLatestOf(app, 'tsusho', 3)).toBe(null);
    const ids = planUnsignedIds(app, computePlanDues(app, base, { includeFuture: true }));
    expect([...ids]).toEqual(['2']);
  });
  it('朝の通知: 期限切れ・1 か月以内・署名がまだ の人数。未作成の方は数えない', () => {
    const app = { patients: [P(1), P(2), P(3), P(4)], tsushoKeikakuRecords: [
      tk('a', 1, { createdDate: '令和8年5月1日' }),                       // 11/1 が期限 → 期限切れ
      tk('b', 2, { createdDate: '令和8年7月10日', setsumeiDate: '令和8年7月11日' }), // 1/10 が期限 → 1 か月以内・紙で同意
      tk('c', 3, { createdDate: '令和8年12月1日' }),                      // 先
    ] };
    expect(planDueNotice(app, base)).toEqual({ over: 1, m1: 1, unsigned: TSU_ESIGN ? 2 : 0, fresh: 0 }); // 画面での署名を出さない版は「署名がまだ」を数えない
  });
  it('fresh: きょう 新しく 1 か月以内・期限切れに入った方', () => {
    const app = { patients: [P(1), P(2)], tsushoKeikakuRecords: [tk('a', 1, { createdDate: '令和8年7月21日', setsumeiDate: '令和8年7月21日' }), tk('b', 2, { createdDate: '令和8年6月22日', setsumeiDate: '令和8年6月22日' })] };
    // 1: 期限 1/21 = 12/22 に あと 30 日(きのうは 31 日 = 2 か月以内)→ 新しく入った。2: 期限 12/22 = きょうは あと 0 日(きのうも 1 か月以内)→ 変わらない
    expect(planDueNotice(app, base)).toEqual({ over: 0, m1: 2, unsigned: 0, fresh: 1 });
    expect(planDueNotice(app, D(2026, 12, 23))).toEqual({ over: 1, m1: 1, unsigned: 0, fresh: 1 }); // 2 が 期限切れに入った
    expect(planDueNotice(app, D(2026, 12, 24)).fresh).toBe(0);
  });
});

// ★ trial804: 評価(目標の達成度)がまだか
import { planEvalNeed, planEvalOf, planEvalIds } from './planDues.js';
describe('planEvalNeed(評価がまだ)', () => {
  const base = new Date(2026, 11, 23); // 2026-12-23
  const rec = (o) => ({ id: 'r1', patientId: 1, createdDate: '令和8年7月1日', ...o });
  it('通所介護計画書: 短期目標の達成予定の 30 日前から(達成度が空のとき)', () => {
    expect(planEvalNeed('tsusho', rec({ shortDueDate: '令和9年3月', longDueDate: '令和9年6月' }), base)).toBe(null); // まだ先
    const r = planEvalNeed('tsusho', rec({ shortDueDate: '令和9年1月', longDueDate: '令和9年6月' }), base); // 1/1 = あと 9 日
    expect(r.need.map(x => x.key)).toEqual(['shortAchieve']); expect(r.daysLeft).toBe(9);
    expect(planEvalNeed('tsusho', rec({ shortDueDate: '令和9年1月', longDueDate: '令和9年6月', shortAchieve: '一部' }), base)).toBe(null); // 入れたら 消える
  });
  it('通所介護計画書: 過ぎたあとも 入れるまで・短期と長期の両方', () => {
    const r = planEvalNeed('tsusho', rec({ shortDueDate: '令和8年10月', longDueDate: '令和9年1月' }), base);
    expect(r.need.map(x => x.label)).toEqual(['短期目標', '長期目標']); expect(r.daysLeft).toBeLessThan(0);
    const r2 = planEvalNeed('tsusho', rec({ shortDueDate: '令和8年10月', longDueDate: '令和9年1月', shortAchieve: '達成' }), base);
    expect(r2.need.map(x => x.key)).toEqual(['longAchieve']);
  });
  it('通所介護計画書: 達成予定日が無いときは 作成から 6 か月(どちらかの達成度があれば 済み)', () => {
    expect(planEvalNeed('tsusho', rec({ createdDate: '令和8年7月1日' }), base).need[0].label).toBe('目標'); // 1/1 まで 9 日
    expect(planEvalNeed('tsusho', rec({ createdDate: '令和8年7月1日', longAchieve: '達成' }), base)).toBe(null);
    expect(planEvalNeed('tsusho', rec({ createdDate: '令和8年11月1日' }), base)).toBe(null);
  });
  it('個別機能訓練計画書: 作成から 3 か月の 30 日前から(短期目標)・一時保存と ほかの書類は 見ない', () => {
    expect(planEvalNeed('kinou', rec({ createdDate: '令和8年10月10日' }), base).need[0].key).toBe('shortAchieve'); // 1/10 まで 18 日
    expect(planEvalNeed('kinou', rec({ createdDate: '令和8年12月1日' }), base)).toBe(null);
    expect(planEvalNeed('kinou', rec({ createdDate: '令和8年10月10日', shortAchieve: '達成' }), base)).toBe(null);
    expect(planEvalNeed('tsusho', rec({ shortDueDate: '令和9年1月', draft: true }), base)).toBe(null);
    expect(planEvalNeed('undouki', rec({ createdDate: '令和8年1月1日' }), base)).toBe(null);
  });
  it('planEvalOf / planEvalIds: いちばん新しい計画書だけを見る', () => {
    const p = { id: 1, name: '見本 一郎', status: '利用中' };
    const app = { patients: [p], tsushoKeikakuRecords: [
      { id: 'old', patientId: 1, createdDate: '令和8年1月1日', shortDueDate: '令和8年4月' },
      { id: 'new', patientId: 1, createdDate: '令和8年10月1日', shortDueDate: '令和9年1月', longDueDate: '令和9年4月' } ] };
    expect(planEvalOf(app, 'tsusho', 1, base).need.length).toBe(1);
    expect([...planEvalIds(app, [{ patient: p, kind: 'tsusho' }], base)]).toEqual(['1']);
    app.tsushoKeikakuRecords[1].shortAchieve = '達成';
    expect(planEvalOf(app, 'tsusho', 1, base)).toBe(null);
    expect(planEvalIds(app, [{ patient: p, kind: 'tsusho' }, { patient: p, kind: 'adl' }], base).size).toBe(0);
  });
});

// ★ trial813: 短期目標の終わりの月に置く・終わりの日の読み方
import { parseGoalEnd } from './planDues.js';
describe('parseGoalEnd / 通所介護計画書は 短期目標の終わりの月', () => {
  const D2 = (y, m, d) => new Date(y, m - 1, d).getTime();
  it('日まであれば その日・月までなら 1 日・期間は 終わりの方', () => {
    expect(parseGoalEnd('令和9年3月31日').getTime()).toBe(D2(2027, 3, 31));
    expect(parseGoalEnd('令和9年3月').getTime()).toBe(D2(2027, 3, 1));
    expect(parseGoalEnd('令和8年10月〜令和9年3月').getTime()).toBe(D2(2027, 3, 1));
    expect(parseGoalEnd('令和8年10月1日～令和9年3月31日').getTime()).toBe(D2(2027, 3, 31));
    expect(parseGoalEnd('2027-03-31').getTime()).toBe(D2(2027, 3, 31));
    expect(parseGoalEnd('2027年3月').getTime()).toBe(D2(2027, 3, 1));
    expect(parseGoalEnd('')).toBe(null); expect(parseGoalEnd('3か月')).toBe(null);
  });
  it('短期が先でも後でも 短期の月・短期が無ければ 長期・どちらも無ければ 6 か月', () => {
    const base = new Date(2026, 11, 23); const P1 = (id) => ({ id, name: 'p' + id, kana: 'p' + id, status: '利用中', careLevel: '要介護2' });
    const mk = (o) => computePlanDues({ patients: [P1(1)], systemSettings: {}, tsushoKeikakuRecords: [{ id: 'a', patientId: 1, createdDate: '令和8年10月1日', ...o }] }, base, { includeFuture: true })[0];
    expect(mk({ shortDueDate: '令和9年3月31日', longDueDate: '令和9年1月' }).ym).toBe('2027-03'); // 前は 長期の 1 月
    expect(mk({ shortDueDate: '令和9年3月31日', longDueDate: '令和9年1月' }).note).toBe('短期目標の達成予定');
    expect(mk({ shortDueDate: '令和9年3月31日' }).daysLeft).toBe(98); // 3/31 まで(前は 3/1)
    expect(mk({ longDueDate: '令和9年6月' }).note).toBe('長期目標の達成予定');
    expect(mk({}).ym).toBe('2027-04');
  });
});

// ★ trial867: 運動器機能向上計画書の 月ごとの「月末の評価」
describe('planEvalNeed(運動器機能向上計画書)', () => {
  const uk = (o) => ({ id: 'uk1', patientId: 1, createdDate: '令和8年10月1日', periodFrom: '2026-10-01', periodTo: '2026-12-31',
    months: [{ month: '10月', shortGoal: '立つ', content: '下肢' }, { month: '11月', shortGoal: '歩く', content: '歩行' }, { month: '12月', shortGoal: '上る', content: '段差' }], ...(o || {}) });
  it('月の終わりが来るまでは 出ない・来たら その月が出る', () => {
    expect(planEvalNeed('undouki', uk(), new Date(2026, 9, 30))).toBe(null);
    const a = planEvalNeed('undouki', uk(), new Date(2026, 9, 31)); expect(a.need.map(n => n.label)).toEqual(['1か月目']); expect(a.need[0].i).toBe(0);
    const b = planEvalNeed('undouki', uk(), new Date(2026, 11, 5)); expect(b.need.map(n => n.label)).toEqual(['1か月目', '2か月目']);
    const c = planEvalNeed('undouki', uk(), new Date(2027, 0, 1)); expect(c.need.map(n => n.key)).toEqual(['m0', 'm1', 'm2']);
  });
  it('達成度を入れた月は 消える・目標も実施内容も空の月は 数えない・一時保存は 出ない', () => {
    const r = uk(); r.months[0].achieve = '達成'; r.months[1] = { month: '11月', shortGoal: '', content: '' };
    expect(planEvalNeed('undouki', r, new Date(2026, 11, 5))).toBe(null);
    expect(planEvalNeed('undouki', uk({ draft: true }), new Date(2027, 0, 1))).toBe(null);
  });
  it('期間の終わりが 月の途中なら その日・年をまたぐ月も', () => {
    const r = uk({ createdDate: '令和8年11月16日', periodFrom: '2026-11-16', periodTo: '2027-02-15', months: [{ month: '11月', shortGoal: 'a' }, { month: '12月', shortGoal: 'b' }, { month: '1月', shortGoal: 'c' }] });
    expect(planEvalNeed('undouki', r, new Date(2026, 10, 29))).toBe(null);
    expect(planEvalNeed('undouki', r, new Date(2026, 10, 30)).need.map(n => n.label)).toEqual(['1か月目']);
    expect(planEvalNeed('undouki', r, new Date(2027, 0, 30)).need.map(n => n.label)).toEqual(['1か月目', '2か月目']);
    expect(planEvalNeed('undouki', r, new Date(2027, 0, 31)).need.map(n => n.label)).toEqual(['1か月目', '2か月目', '3か月目']);
  });
  it('planEvalOf: いちばん新しい 運動器機能向上計画書を見る', () => {
    const appData = { undoukiRecords: [uk()] };
    expect(planEvalOf(appData, 'undouki', 1, new Date(2026, 10, 2)).need.length).toBe(1);
    expect(planEvalOf(appData, 'undouki', 2, new Date(2026, 10, 2))).toBe(null);
  });
});

