import { describe, it, expect } from 'vitest';
import { tkSvcFromGoals, TK_SVC_RULES, TK_SVC_COMMON, tkSvcMatched, tkSvcCandidates, TK_SVC_ALL_LINES } from './tkSvcSuggest.js';
const W = (s) => Array.from(s).reduce((n, c) => n + (/[ -~]/.test(c) ? 0.5 : 1), 0);
const line = (id) => TK_SVC_RULES.find((x) => x.id === id).lines[0];
describe('tkSvcFromGoals(trial763)', () => {
  it('① 体調 ② 集団体操 は共通・5 つ', () => { const r = tkSvcFromGoals('杖で近所を歩ける'); expect(r.slice(0, 2)).toEqual(TK_SVC_COMMON); expect(r).toHaveLength(5); });
  it('買い物 → 下肢と上肢の両方', () => { const r = tkSvcFromGoals('近所のスーパーへ買い物に行ける'); expect(r.some((x) => /下肢/.test(x))).toBe(true); expect(r.some((x) => /上肢/.test(x))).toBe(true); });
  it('上の棚の物を取る → 上肢', () => { expect(tkSvcFromGoals('上の棚の物を取れる')[2]).toMatch(/上肢/); });
  it('歩行の安定 → 体幹', () => { const r = tkSvcFromGoals('歩行が安定し、転ばずに過ごせる'); expect(r).toContain(line('trunk')); expect(tkSvcMatched('歩行が安定し、転ばずに過ごせる')).toEqual(expect.arrayContaining(['lower', 'trunk'])); });
  it('要支援は 4 つ', () => { expect(tkSvcFromGoals('', 4)).toHaveLength(4); });
  it('目標が空でも 5 つ・重ならない', () => { const r = tkSvcFromGoals(''); expect(new Set(r).size).toBe(5); });
  it('自宅・家族の文は入らない', () => { expect(TK_SVC_ALL_LINES.some((x) => /自宅|家族/.test(x))).toBe(false); });
  it('どの文も印刷の枠(31 字 × 2 行)に入る', () => { TK_SVC_ALL_LINES.forEach((l) => expect(W(l), l).toBeLessThanOrEqual(62)); });
});
describe('目標の言葉の広がり(trial764)', () => {
  const cases = [
    ['自宅の浴槽を一人でまたげる', 'bath'], ['玄関の段差を上り下りできる', 'stairs'], ['バスに乗って通院できる', 'stairs'],
    ['畑の草取りを続けられる', 'floor'], ['仏壇の前に正座して手を合わせられる', 'floor'], ['トイレに自分で行ける', 'toilet'],
    ['ベッドから車いすへ安全に乗り移れる', 'transfer'], ['箸を使って食事ができる', 'hand'], ['膝の痛みが和らぎ、靴下を自分ではける', 'flex'],
    ['背中が丸くならず、よい姿勢で過ごせる', 'posture'], ['疲れずに長く歩ける', 'endur'], ['むせずに食べられる', 'oral'],
    ['物忘れが進まないようにする', 'cog'], ['老人会の集まりに参加できる', 'social'], ['300m 先の公園まで歩ける', 'walk'],
  ];
  cases.forEach(([t, id]) => it(`${t} → ${id}`, () => { expect(tkSvcMatched(t)).toContain(id); expect(tkSvcFromGoals(t)).toContain(line(id)); }));
  it('先に出てきた言葉が先(③ に入る)', () => { expect(tkSvcFromGoals('トイレに一人で行き、近所を散歩できる')[2]).toBe(line('toilet')); });
  it('床屋 は床の運動にしない・指導 は手指にしない', () => { expect(tkSvcMatched('床屋に歩いて行ける')).not.toContain('floor'); expect(tkSvcMatched('職員の指導のもとで')).not.toContain('hand'); });
  it('候補は合う種類の文を全部・重ならない', () => { const c = tkSvcCandidates('買い物に行ける'); expect(c).toEqual(expect.arrayContaining([...TK_SVC_RULES.find((x) => x.id === 'lower').lines, ...TK_SVC_RULES.find((x) => x.id === 'upper').lines])); expect(new Set(c).size).toBe(c.length); });
  it('16 種類・どれも文が 1 つ以上', () => { expect(TK_SVC_RULES).toHaveLength(16); TK_SVC_RULES.forEach((r) => expect(r.lines.length).toBeGreaterThan(0)); });
});
