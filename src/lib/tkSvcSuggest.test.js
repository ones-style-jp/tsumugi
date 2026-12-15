import { describe, it, expect } from 'vitest';
import { tkSvcFromGoals, TK_SVC_RULES, TK_SVC_COMMON, tkSvcMatched } from './tkSvcSuggest.js';
const W = (s) => Array.from(s).reduce((n, c) => n + (/[ -~]/.test(c) ? 0.5 : 1), 0);
describe('tkSvcFromGoals(trial763)', () => {
  it('① 体調 ② 集団体操 は共通・5 つ', () => { const r = tkSvcFromGoals('杖で近所を歩ける'); expect(r.slice(0, 2)).toEqual(TK_SVC_COMMON); expect(r).toHaveLength(5); });
  it('買い物 → 下肢と上肢の両方', () => { const r = tkSvcFromGoals('近所のスーパーへ買い物に行ける'); expect(r.some((x) => /下肢/.test(x))).toBe(true); expect(r.some((x) => /上肢/.test(x))).toBe(true); });
  it('上の棚の物を取る → 上肢', () => { expect(tkSvcFromGoals('上の棚の物を取れる')[2]).toMatch(/上肢/); });
  it('歩行の安定 → 体幹', () => { const r = tkSvcFromGoals('歩行が安定し、転ばずに過ごせる'); expect(r).toContain(TK_SVC_RULES.find((x) => x.id === 'trunk').line); expect(tkSvcMatched('歩行が安定し、転ばずに過ごせる')).toEqual(expect.arrayContaining(['lower', 'trunk'])); });
  it('要支援は 4 つ', () => { expect(tkSvcFromGoals('', 4)).toHaveLength(4); });
  it('目標が空でも 5 つ・重ならない', () => { const r = tkSvcFromGoals(''); expect(new Set(r).size).toBe(5); });
  it('自宅・家族の文は入らない', () => { expect(tkSvcFromGoals('自宅で家族と過ごす').some((x) => /自宅|家族/.test(x))).toBe(false); });
  it('どの文も印刷の枠(31 字 × 2 行)に入る', () => { [...TK_SVC_COMMON, ...TK_SVC_RULES.map((r) => r.line)].forEach((l) => expect(W(l)).toBeLessThanOrEqual(62)); });
});
