import { describe, it, expect } from 'vitest';
import { EX_KINDS, exKindGuess, exKindOf, exKindIsSet, exKindGroups, exKindLine, exKindSentence, exKindLabel, exKindPlanOptions, exKindRows } from './exKind.js';

describe('exKindGuess(名前からの当たり)', () => {
  it('つむぎの はじめの運動メニュー(半角カナ・丸数字つき)', () => {
    expect(exKindGuess('①ﾊﾞｲｸ')).toBe('endurance');
    expect(exKindGuess('②ﾚｯｸﾞP')).toBe('leg');
    expect(exKindGuess('③ﾁｪｽﾄ')).toBe('arm');
    expect(exKindGuess('④ﾋｯﾌﾟ')).toBe('leg');
    expect(exKindGuess('⑤ﾚｯｸﾞE')).toBe('leg');
    expect(exKindGuess('⑥滑車')).toBe('rom');
    expect(exKindGuess('平行棒')).toBe('gait');
    expect(exKindGuess('踏み台')).toBe('balance');
    expect(exKindGuess('ステッパー')).toBe('endurance');
    expect(exKindGuess('屋外歩行')).toBe('gait');
    expect(exKindGuess('温浴')).toBe('relax');
  });
  it('個別運動の名前', () => {
    expect(exKindGuess('ボール挟み')).toBe('leg');
    expect(exKindGuess('膝伸ばし（枕）')).toBe('leg');
    expect(exKindGuess('立ち上がり練習')).toBe('leg');
    expect(exKindGuess('つま先上げ')).toBe('leg');
    expect(exKindGuess('タオルギャザー')).toBe('leg');
    expect(exKindGuess('レッグエクステンション')).toBe('leg');
    expect(exKindGuess('階段昇降')).toBe('gait');
    expect(exKindGuess('セラバンド')).toBe('arm');
    expect(exKindGuess('片足立ち')).toBe('balance');
  });
  it('分からない名前は 空', () => { expect(exKindGuess('その他')).toBe(''); expect(exKindGuess('')).toBe(''); expect(exKindGuess(null)).toBe(''); });
});

describe('exKindOf', () => {
  const it1 = { id: 'u2', name: '②ﾚｯｸﾞP' };
  it('お店が決めた種類が先', () => { expect(exKindOf(it1, { u2: 'trunk' })).toBe('trunk'); expect(exKindIsSet(it1, { u2: 'trunk' })).toBe(true); });
  it('決めていなければ 名前から', () => { expect(exKindOf(it1, {})).toBe('leg'); expect(exKindOf(it1, null)).toBe('leg'); expect(exKindIsSet(it1, {})).toBe(false); });
  it('「種類なし」にした運動は 当たりも付けない', () => { expect(exKindOf(it1, { u2: 'none' })).toBe(''); expect(exKindIsSet(it1, { u2: 'none' })).toBe(true); });
  it('知らない key は 名前から', () => { expect(exKindOf(it1, { u2: 'zzz' })).toBe('leg'); });
});

describe('まとめ', () => {
  const items = [{ id: 'u1', name: '①ﾊﾞｲｸ' }, { id: 'u2', name: '②ﾚｯｸﾞP' }, { id: 'u5', name: '⑤ﾚｯｸﾞE' }, { id: 'on', name: '温浴' }, { id: 'x', name: 'その他' }];
  it('種類ごと(決まった順)・温め・ほぐしは 訓練に数えない', () => {
    const g = exKindGroups(items, {}, { training: true });
    expect(g.groups.map((x) => x.key)).toEqual(['leg', 'endurance']); expect(g.groups[0].names).toEqual(['②ﾚｯｸﾞP', '⑤ﾚｯｸﾞE']); expect(g.rest).toEqual(['温浴', 'その他']);
    expect(exKindLine(items, {})).toBe('下肢の筋力（②ﾚｯｸﾞP、⑤ﾚｯｸﾞE）／持久力（①ﾊﾞｲｸ）');
  });
  it('計画書の文の候補', () => { expect(exKindSentence(['leg'])).toBe('下肢の筋力向上訓練を行う'); expect(exKindSentence(['leg', 'gait'])).toBe('下肢の筋力向上訓練と歩行訓練を行う'); expect(exKindSentence([])).toBe(''); });
  it('種類は 12・名前が重ならない', () => { expect(EX_KINDS.length).toBe(12); expect(new Set(EX_KINDS.map((k) => k.label)).size).toBe(12); expect(exKindLabel('leg')).toBe('下肢筋力'); });
});

describe('運動器機能向上計画書の 実施内容の候補', () => {
  const items = [{ id: 'u1', name: '①ﾊﾞｲｸ' }, { id: 'u2', name: '②ﾚｯｸﾞP' }, { id: 'u5', name: '⑤ﾚｯｸﾞE' }, { id: 'on', name: '温浴' }, { id: 'x', name: 'その他' }];
  it('この方の運動から: まとめた文 + 種類ごとの言葉(運動の名前は出さない)', () => {
    const o = exKindPlanOptions(items, {});
    expect(o.top).toEqual(['下肢の筋力向上訓練と持久力をつける訓練を行う', '下肢の筋力向上訓練', '持久力をつける訓練', '温め・ほぐし']);
    expect(o.top.join('')).not.toMatch(/ﾚｯｸﾞ|ﾊﾞｲｸ|温浴/);
  });
  it('種類が 1 つなら まとめた文は出さない・運動が無ければ 空', () => {
    expect(exKindPlanOptions([{ id: 'u2', name: 'レッグプレス' }], {}).top).toEqual(['下肢の筋力向上訓練']);
    expect(exKindPlanOptions([], {}).top).toEqual([]); expect(exKindPlanOptions(null, null).top).toEqual([]);
  });
  it('種類が 4 つ以上なら まとめた文は出さない(長くなるので 1 つずつ選ぶ)', () => {
    const o = exKindPlanOptions([{ id: 'a', name: 'レッグプレス' }, { id: 'b', name: 'チェストプレス' }, { id: 'c', name: '片足立ち' }, { id: 'd', name: 'エアロバイク' }], {});
    expect(o.top).toEqual(['下肢の筋力向上訓練', '上肢の筋力向上訓練', 'バランス訓練', '持久力をつける訓練']);
  });
  it('お店が決めた種類が先・ぜんぶの候補は 12', () => {
    expect(exKindPlanOptions([{ id: 'u2', name: 'レッグプレス' }], { u2: 'trunk' }).top).toEqual(['体幹の筋力訓練']);
    expect(exKindPlanOptions([], {}).all.length).toBe(12); expect(exKindPlanOptions([], {}).all[0]).toBe('下肢の筋力向上訓練');
  });
});

// ★ trial852: 要支援の計画書の「個別の運動の実施内容」の行を 種類の言葉で
describe('exKindRows', () => {
  const items = [{ id: 'u1', name: '①バイク', value: '10分' }, { id: 'u2', name: '②レッグプレス', value: '3分' }, { id: 'u3', name: '⑤レッグエクステンション', value: '3分' }, { id: 'hp', name: 'ホットパック', value: '10分' }, { id: 'x1', name: 'なぞの運動', value: '5回' }];
  it('同じ種類は 1 行・量は 1 つのときだけ・温め・ほぐしは入れない・種類なしは 名前のまま', () => {
    const r = exKindRows(items, {});
    expect(r.map(x => x.content)).toEqual(['下肢の筋力向上訓練', '持久力をつける訓練', 'なぞの運動']);
    expect(r[0].amount).toBe(''); expect(r[0].names).toEqual(['②レッグプレス', '⑤レッグエクステンション']);
    expect(r[1].amount).toBe('10分'); expect(r[2]).toEqual({ key: '', content: 'なぞの運動', amount: '5回', names: ['なぞの運動'] });
  });
  it('お店が決めた種類が先・種類なしと決めた運動は 名前のまま・空は []', () => {
    const r = exKindRows([{ id: 'u1', name: '①バイク', value: '10分' }, { id: 'u2', name: '②レッグプレス', value: '3分' }], { u1: 'leg', u2: 'none' });
    expect(r.map(x => [x.content, x.amount])).toEqual([['下肢の筋力向上訓練', '10分'], ['②レッグプレス', '3分']]);
    expect(exKindRows(null, {})).toEqual([]); expect(exKindRows([{ id: 'a', name: ' ' }], {})).toEqual([]);
  });
});
