import { describe, it, expect } from 'vitest';
import { planSignHash, strokesToPath, planSignPathSafe, planSignSvg, planSignBox, planSignOf, planSignValid, planSignFor, planSignNew, planSignDateJp, planSignWho, signPalmDown, signPalmRest } from './planSign.js';

const plan = () => ({ id: 'tk_1_100', patientId: 1, createdDate: '令和8年12月21日', longGoal: '自宅で入浴を続ける', items: [{ t: '歩行訓練', n: 10 }, { t: '', n: '' }], setsumeiDate: '', setsumeisha: '', draft: false, _savedAt: 5 });

describe('計画書の中身の印', () => {
  it('同じ中身なら同じ・鍵の並び順は見ない', () => { const a = plan(); const b = { longGoal: a.longGoal, items: [{ n: 10, t: '歩行訓練' }, { n: '', t: '' }], createdDate: a.createdDate, patientId: 1, id: a.id }; expect(planSignHash(a)).toBe(planSignHash(b)); });
  it('保存の時刻・一時保存の印・説明者・同意日・空の項目は見ない', () => { const a = plan(); const b = { ...plan(), _savedAt: 999, draft: true, setsumeiDate: '令和8年12月21日', setsumeisha: '職員A', newEmpty: '', emptyArr: [], _x: { y: 1 } }; expect(planSignHash(a)).toBe(planSignHash(b)); });
  it('中身が変わると変わる', () => { const b = plan(); b.longGoal = '自宅で入浴を続ける。'; expect(planSignHash(b)).not.toBe(planSignHash(plan())); const c = plan(); c.items[0].n = 11; expect(planSignHash(c)).not.toBe(planSignHash(plan())); });
  it('空でも落ちない', () => { expect(planSignHash(null)).toBe(''); expect(typeof planSignHash({})).toBe('string'); });
});

describe('線の道すじ', () => {
  it('画面の大きさから 400×130 に直す・近い点は間引く', () => {
    const d = strokesToPath([[[0, 0], [1, 0], [400, 130], [800, 260]], [[100, 100]]], 800, 260);
    expect(d).toBe('M0 0L200 65 400 130M50 50L50 50');
  });
  it('道すじは 数字と M L だけ', () => { expect(planSignPathSafe('M1 2L3 4"><script>')).toBe('M1 2L3 4'); expect(planSignSvg({ path: '' })).toBe(''); expect(planSignSvg({ path: 'M1 2L3 4"/><b>' })).toContain('d="M1 2L3 4"'); expect(planSignSvg({ path: 'M1 2L3 4' })).not.toContain('<b>'); });
  it('空の線', () => { expect(strokesToPath([], 400, 130)).toBe(''); expect(strokesToPath(null)).toBe(''); });
});

describe('署名の記録', () => {
  const rec = plan(); const h = planSignHash(rec);
  const s1 = planSignNew({ planId: rec.id, kind: 'tsusho', patientId: 1, signer: 'self', staffName: '職員A', date: '2026-12-21', path: 'M1 2L3 4', hash: h, now: 1000 });
  const s2 = planSignNew({ planId: rec.id, kind: 'tsusho', patientId: 1, signer: 'proxy', signerName: '見本 花子', relation: '長女', staffName: '職員A', date: '2026-12-22', path: 'M5 6L7 8', hash: h, now: 2000 });
  it('形', () => { expect(s1.id).toBe('ps_tk_1_100_1000'); expect(s1.signer).toBe('self'); expect(s1.relation).toBe(''); expect(s2.relation).toBe('長女'); expect(s2._savedAt).toBe(2000); });
  it('いちばん新しい署名', () => { expect(planSignOf([s1, s2, { ...s2, planId: 'other', at: 9999 }], rec.id).id).toBe(s2.id); expect(planSignOf([], rec.id)).toBe(null); expect(planSignOf(null, rec.id)).toBe(null); });
  it('今の中身の署名だけを出す', () => { expect(planSignValid(s1, rec)).toBe(true); expect(planSignFor([s1], rec).id).toBe(s1.id); const ch = { ...rec, longGoal: '別の目標' }; expect(planSignValid(s1, ch)).toBe(false); expect(planSignFor([s1], ch)).toBe(null); expect(planSignFor([s1], null)).toBe(null); });
  it('日付と 書いた方', () => { expect(planSignDateJp('2026-12-21')).toBe('令和8年12月21日'); expect(planSignDateJp('2019-05-01')).toBe('令和元年5月1日'); expect(planSignDateJp('')).toBe(''); expect(planSignWho(s1)).toBe('ご本人'); expect(planSignWho(s2)).toBe('代筆 見本 花子（長女）'); expect(planSignWho(null)).toBe(''); });
  it('紙には 書いた範囲に合わせて大きく出す(余白つき・点だけのときは引きのばさない)', () => {
    expect(planSignBox('M100 40L200 90L300 50')).toEqual([94, 34, 212, 62]);
    expect(planSignBox('M200 60L201 61')).toEqual([155.5, 45.5, 90, 30]);
    expect(planSignBox('')).toEqual([0, 0, 400, 130]);
    const svg = planSignSvg({ path: 'M100 40L200 90L300 50' }); expect(svg).toContain('viewBox="94 34 212 62"'); expect(svg).toContain('data-plan-sign="1"'); expect(svg).toContain('stroke-width="2.2"');
  });
});

describe('trial799 署名の画面: 手のひらの見分け', () => {
  it('何も書いていないときの 指・ペン・マウスは 新しい 1 画', () => { expect(signPalmDown({ type: 'touch', w: 40, h: 44 })).toBe('start'); expect(signPalmDown({ type: 'pen', w: 1, h: 1 })).toBe('start'); expect(signPalmDown({ type: 'mouse' })).toBe('start'); expect(signPalmDown({})).toBe('start'); });
  it('ペンで書き始めたあとの 指・手のひらは 線にしない(ペンは書ける)', () => { expect(signPalmDown({ type: 'touch', w: 40, h: 40, penSeen: true })).toBe('ignore'); expect(signPalmDown({ type: 'pen', penSeen: true })).toBe('start'); });
  it('広い触れ(手のひら)は 線にしない', () => { expect(signPalmDown({ type: 'touch', w: 120, h: 60 })).toBe('ignore'); expect(signPalmDown({ type: 'touch', w: 50, h: 95 })).toBe('ignore'); expect(signPalmDown({ type: 'touch', w: 60, h: 60 })).toBe('start'); });
  it('書いているあいだの 2 つ目の触れは 線にしない', () => { expect(signPalmDown({ type: 'touch', w: 40, h: 40, active: { type: 'touch', moved: 60, age: 400 } })).toBe('ignore'); expect(signPalmDown({ type: 'touch', active: { type: 'pen', moved: 0, age: 500 } })).toBe('ignore'); expect(signPalmDown({ type: 'pen', active: { type: 'pen', moved: 30, age: 100 } })).toBe('ignore'); });
  it('ペンは いつでも勝つ(先の 指・手のひらの線は捨てる)', () => { expect(signPalmDown({ type: 'pen', active: { type: 'touch', moved: 40, age: 300 } })).toBe('replace'); });
  it('先に置いた手のひら(動かない触れ)があっても あとの指で書ける', () => { expect(signPalmDown({ type: 'touch', w: 40, h: 40, active: { type: 'touch', moved: 2, age: 600 } })).toBe('replace'); expect(signPalmDown({ type: 'touch', w: 40, h: 40, active: { type: 'touch', moved: 2, age: 50 } })).toBe('ignore'); });
  it('動かないまま長く触れた 指・手のひらは 点にしない(短い点・ペンの点は残す)', () => { expect(signPalmRest({ type: 'touch', moved: 1, age: 1500 })).toBe(true); expect(signPalmRest({ type: 'touch', moved: 1, age: 200 })).toBe(false); expect(signPalmRest({ type: 'touch', moved: 30, age: 1500 })).toBe(false); expect(signPalmRest({ type: 'pen', moved: 0, age: 3000 })).toBe(false); expect(signPalmRest({})).toBe(false); });
});

// ★ trial804: 評価の欄は 中身の印に入れない(署名のあとに 評価を入れても 署名は そのまま)
import { planSignHashFull } from './planSign.js';
describe('planSignHash: 評価の欄', () => {
  const rec = { id: 'r1', patientId: 1, createdDate: '令和8年10月1日', shortGoal: '歩く', longGoal: '買い物', services: [{ content: '歩行訓練', from: '10月1日', to: '3月31日' }, { content: '体操' }] };
  it('目標の達成度・総括・再評価日・①〜⑤の 実施 / 達成 / 効果 を入れても 署名は通る', () => {
    const sign = { planId: 'r1', hash: planSignHash(rec) };
    const ev = { ...rec, shortAchieve: '一部', longAchieve: '未達', soukatsu: '歩く距離が伸びた', saihyokaDate: '令和9年3月20日', evaluator: '職員A',
      services: [{ content: '歩行訓練', from: '10月1日', to: '3月31日', jisshi: '実施', tassei: '達成', effect: '良い' }, { content: '体操', jisshi: '一部' }] };
    expect(planSignValid(sign, ev)).toBe(true);
    expect(planSignHash(ev)).toBe(planSignHash(rec));
    expect(planSignHashFull(ev)).not.toBe(planSignHashFull(rec));
  });
  it('目標や サービス提供内容を変えたら 署名は外れる', () => {
    const sign = { planId: 'r1', hash: planSignHash(rec) };
    expect(planSignValid(sign, { ...rec, shortGoal: '歩く(杖なし)' })).toBe(false);
    expect(planSignValid(sign, { ...rec, services: [{ content: '歩行訓練(屋外)', from: '10月1日', to: '3月31日' }, { content: '体操' }] })).toBe(false);
  });
  it('前の決まり(評価も入れた印)で付けた署名は そのまま通る・評価が空のときは 2 つの印は同じ', () => {
    expect(planSignHash(rec)).toBe(planSignHashFull(rec));
    const old = { ...rec, shortAchieve: '達成', soukatsu: '良好' };
    const sign = { planId: 'r1', hash: planSignHashFull(old) }; // 評価を入れたあとに もらった 前の署名
    expect(planSignValid(sign, old)).toBe(true);
    expect(planSignValid(sign, { ...old, longGoal: '旅行' })).toBe(false);
  });
  it('個別機能訓練計画書の 実施後の変化・課題 も 評価の欄', () => {
    const k = { id: 'k1', patientId: 1, shortKinou: '立つ' };
    expect(planSignHash({ ...k, henka: '立ち上がりが楽に', kadai: '膝の痛み' })).toBe(planSignHash(k));
  });
  // ★ trial867: 運動器機能向上計画書の 月ごとの「月末の評価」
  it('運動器機能向上計画書の 月ごとの 達成度・評価の文 を入れても 署名は通る・短期目標や実施内容を変えたら外れる', () => {
    const u = { id: 'uk_1', patientId: 1, longGoal: '階段を上る', months: [{ month: '1月', shortGoal: '立つ', content: '下肢の筋力向上訓練', times: ['10', '', ''], form: '個別', achieve: '', evalText: '' }, { month: '2月', shortGoal: '歩く', content: '歩行訓練', form: '集団' }] };
    const sign = { planId: 'uk_1', hash: planSignHash(u) };
    const ev = { ...u, months: [{ ...u.months[0], achieve: '達成', evalText: '立ち上がりが安定' }, { ...u.months[1], achieve: '一部' }] };
    expect(planSignValid(sign, ev)).toBe(true);
    expect(planSignHash(ev)).toBe(planSignHash(u));
    expect(planSignValid(sign, { ...u, months: [{ ...u.months[0], shortGoal: '座る' }, u.months[1]] })).toBe(false);
    expect(planSignValid(sign, { ...u, months: [{ ...u.months[0], content: '上肢の筋力向上訓練' }, u.months[1]] })).toBe(false);
    // 評価が入ったあとに もらった 前の署名(評価も入れた印)も そのまま通る
    const old = { planId: 'uk_1', hash: planSignHashFull(ev) };
    expect(planSignValid(old, ev)).toBe(true);
    expect(planSignValid(old, { ...ev, longGoal: '散歩' })).toBe(false);
  });
});
