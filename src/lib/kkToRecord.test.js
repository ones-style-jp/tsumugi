import { describe, it, expect } from 'vitest';
import { kkExIdsOf, kkRecordPlan, kkRecordPlanText } from './kkToRecord.js';
import { planSignHash, planSignHashFull } from './planSign.js';

const menu = [{ id: 'a', name: '立ち上がり' }, { id: 'b', name: '歩行練習' }, { id: 'c', name: '階段昇降' }, { id: 'd', name: '自転車こぎ' }];
const slots = [{ id: 's1', name: '個別①' }, { id: 's2', name: '個別②' }, { id: 's3', name: '個別③' }];

describe('kkExIdsOf', () => {
  it('行の順・重なりは 1 つ・メニューに無い id は外す', () => {
    const rec = { programs: [{ content: 'x', _exIds: ['b', 'a'] }, { content: 'y', _exIds: ['a', 'zz', 'c'] }, { content: 'z' }] };
    expect(kkExIdsOf(rec, menu)).toEqual(['b', 'a', 'c']);
  });
  it('何も無いとき', () => { expect(kkExIdsOf(null, menu)).toEqual([]); expect(kkExIdsOf({ programs: [{}] }, menu)).toEqual([]); });
  // ★ trial852: 要支援の方の計画書は 計画書そのものに _exIds を持つ
  it('計画書そのものの _exIds(運動器機能向上計画書・個別サービス計画書)', () => {
    expect(kkExIdsOf({ _exIds: ['d', 'zz', 'a', 'd'], months: [{ content: 'x' }] }, menu)).toEqual(['d', 'a']);
    expect(kkExIdsOf({ _exIds: ['c'], programs: [{ _exIds: ['a', 'c'] }] }, menu)).toEqual(['c', 'a']);
  });
  it('_exIds は 署名の照合に入らない(あとから選んでも 署名は外れない)', () => {
    const rec = { id: 'uk_1', longGoal: '歩く', months: [{ content: '下肢の筋力向上訓練' }] };
    expect(planSignHash({ ...rec, _exIds: ['a', 'b'] })).toBe(planSignHash(rec)); expect(planSignHashFull({ ...rec, _exIds: ['a'] })).toBe(planSignHashFull(rec));
  });
});

describe('kkRecordPlan', () => {
  it('計画書の運動を前から入れ、空いた枠に 今までの運動を残す', () => {
    const p = { id: 1, individualExercises: [{ itemId: 'a', defaultValue: '10回' }, { itemId: 'c', defaultValue: '' }], individualExerciseSlotDefaults: { s1: 'a', s2: 'c', s3: '' } };
    const r = kkRecordPlan({ patient: p, slots, menu, curDefaults: { s1: 'a', s2: 'c', s3: '' }, exIds: ['b', 'a'] });
    expect(r.changed).toBe(true);
    expect(r.rows.map((x) => [x.id, x.from])).toEqual([['b', 'plan'], ['a', 'plan'], ['c', 'keep']]);
    expect(r.patient.individualExerciseSlotDefaults).toEqual({ s1: 'b', s2: 'a', s3: 'c' });
    expect(r.added).toEqual(['b']);
    expect(r.patient.individualExercises).toEqual([{ itemId: 'a', defaultValue: '10回' }, { itemId: 'c', defaultValue: '' }, { itemId: 'b', defaultValue: '' }]); // 今の基準値は そのまま
    expect(p.individualExerciseSlotDefaults).toEqual({ s1: 'a', s2: 'c', s3: '' }); // もとは書きかえない
  });
  it('同じなら 変えない(同じ参照を返す)', () => {
    const p = { id: 1, individualExercises: [{ itemId: 'a', defaultValue: '' }, { itemId: 'b', defaultValue: '' }], individualExerciseSlotDefaults: { s1: 'a', s2: 'b' } };
    const r = kkRecordPlan({ patient: p, slots, menu, curDefaults: { s1: 'a', s2: 'b', s3: '' }, exIds: ['a', 'b'] });
    expect(r.changed).toBe(false); expect(r.patient).toBe(p);
  });
  it('使う運動が未設定(= 全部使う)の方は 一覧を作らない', () => {
    const p = { id: 1 };
    const r = kkRecordPlan({ patient: p, slots, menu, curDefaults: { s1: '', s2: '', s3: '' }, exIds: ['d'] });
    expect(r.changed).toBe(true); expect(r.added).toEqual([]); expect('individualExercises' in r.patient).toBe(false);
    expect(r.patient.individualExerciseSlotDefaults).toEqual({ s1: 'd', s2: '', s3: '' });
  });
  it('枠より多いときは 入りきらない分を知らせ、選べるようにだけする', () => {
    const p = { id: 1, individualExercises: [] };
    const r = kkRecordPlan({ patient: p, slots: slots.slice(0, 2), menu, curDefaults: {}, exIds: ['a', 'b', 'c'] });
    expect(r.rows.map((x) => x.id)).toEqual(['a', 'b']); expect(r.overflow.map((o) => o.id)).toEqual(['c']);
    expect(r.patient.individualExercises.map((x) => x.itemId)).toEqual(['a', 'b', 'c']);
    expect(kkRecordPlanText(r)).toContain('階段昇降');
  });
  it('選んでいない・枠が無いときは 何もしない', () => {
    const p = { id: 1, individualExerciseSlotDefaults: { s1: 'a' } };
    expect(kkRecordPlan({ patient: p, slots, menu, curDefaults: { s1: 'a' }, exIds: [] }).changed).toBe(false);
    expect(kkRecordPlan({ patient: p, slots: [], menu, curDefaults: {}, exIds: ['a'] }).changed).toBe(false);
  });
  it('確かめの文', () => {
    const p = { id: 1, individualExercises: [{ itemId: 'a', defaultValue: '' }] };
    const r = kkRecordPlan({ patient: p, slots, menu, curDefaults: { s1: 'a', s2: '', s3: '' }, exIds: ['a', 'b'] });
    const t = kkRecordPlanText(r);
    expect(t).toContain('個別①: 立ち上がり（今のまま）'); expect(t).toContain('個別②: 歩行練習（今: なし）'); expect(t).toContain('個別③: （なし）（今のまま）');
  });
});

describe('署名の照合', () => {
  it('行で運動を選んでも(_exIds) 署名の照合の値は変わらない', () => {
    const a = { id: 'kk_1', createdDate: '令和8年12月1日', shortKinou: '立ち上がりが楽になる', programs: [{ content: '立ち座り', point: '', freqWeek: '2', time: '10分', person: '' }] };
    const b = { ...a, programs: [{ ...a.programs[0], _exIds: ['a', 'b'] }] };
    expect(planSignHash(b)).toBe(planSignHash(a)); expect(planSignHashFull(b)).toBe(planSignHashFull(a));
  });
});
