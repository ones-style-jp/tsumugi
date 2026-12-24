import { describe, it, expect } from 'vitest';
import { asmtPlanLines, asmtPlanMerge, asmtPlanApply } from './asmtToPlan.js';

describe('asmtPlanLines(アセスメントの答え → 計画書の行)', () => {
  it('選んだ答えと一言を 1 行に。何も無い項目は 行を作らない', () => {
    const L = asmtPlanLines({ health: { v: '注意が必要', note: '血圧が高め' }, shakai: { v: '少ない' }, kankyo: { note: '玄関に段差' }, kazoku: { v: '日中独居' }, adl: { v: '見守り' } });
    expect(L.kenkoJotai).toEqual(['健康状態：注意が必要（血圧が高め）']);
    expect(L.shakaiSanka).toEqual(['社会との関わり：少ない']);
    expect(L.kyotakuKankyo).toEqual(['居住環境：玄関に段差', '家族等の状況：日中独居']);
    expect(L.iryoRisk).toEqual([]);
  });
  it('口腔は「問題なし」だけなら入れない。一言があれば入れる。留意事項は 一言だけ', () => {
    expect(asmtPlanLines({ koukuu: { v: '問題なし' } }).iryoRisk).toEqual([]);
    expect(asmtPlanLines({ koukuu: { v: '問題なし', note: '義歯あり' }, sonota: { note: '左の耳が遠い' } }).iryoRisk).toEqual(['口腔：問題なし（義歯あり）', '留意事項：左の耳が遠い']);
    expect(asmtPlanLines(null)).toEqual({ kenkoJotai: [], shakaiSanka: [], kyotakuKankyo: [], iryoRisk: [] });
  });
});

describe('asmtPlanMerge(欄の文に重ねる)', () => {
  const fit2 = (s) => s.split('\n').length <= 2;
  it('空の欄にも 入りきる行だけ入れる', () => {
    expect(asmtPlanMerge('', ['居住環境：一部に課題', '家族等の状況：独居', 'x：y'], fit2)).toEqual({ v: '居住環境：一部に課題\n家族等の状況：独居', put: 2, full: 1 });
    expect(asmtPlanMerge(null, ['居住環境：一部に課題'])).toEqual({ v: '居住環境：一部に課題', put: 1, full: 0 });
  });
  it('入っている文の下に足す。入りきらない行は 入れない', () => {
    expect(asmtPlanMerge('病名：高血圧', ['健康状態：安定'], fit2)).toEqual({ v: '病名：高血圧\n健康状態：安定', put: 1, full: 0 });
    expect(asmtPlanMerge('病名：高血圧\n服薬：降圧剤', ['健康状態：安定'], fit2)).toEqual({ v: '病名：高血圧\n服薬：降圧剤', put: 0, full: 1 });
  });
  it('同じ見出しの行は 置きかえる。同じ文なら 何もしない', () => {
    expect(asmtPlanMerge('病名：高血圧\n健康状態：安定', ['健康状態：注意が必要（めまい）'], fit2)).toEqual({ v: '病名：高血圧\n健康状態：注意が必要（めまい）', put: 1, full: 0 });
    expect(asmtPlanMerge('健康状態：安定\n', ['健康状態：安定'], fit2)).toEqual({ v: '健康状態：安定', put: 0, full: 0 });
  });
});

describe('asmtPlanApply(計画書に重ねる)', () => {
  it('変わった欄だけ patch に入る・入りきらなかった欄は full に', () => {
    const boxOk = (s, box) => s.split('\n').length <= box.l;
    const r = asmtPlanApply({ kenkoJotai: '病名：高血圧', shakaiSanka: '', iryoRisk: 'a\nb' }, { health: { v: '安定' }, shakai: { v: '活発', note: '老人会' }, sonota: { note: '転倒に注意' } }, { kenkoJotai: { l: 4 }, shakaiSanka: { l: 3 }, kyotakuKankyo: { l: 3 }, iryoRisk: { l: 2 } }, boxOk);
    expect(r.patch).toEqual({ kenkoJotai: '病名：高血圧\n健康状態：安定', shakaiSanka: '社会との関わり：活発（老人会）' });
    expect(r.put).toEqual(['健康状態', '社会参加の状況']);
    expect(r.full).toEqual(['医学的リスク・留意事項']);
  });
});
