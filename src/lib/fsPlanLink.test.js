import { describe, it, expect } from 'vitest';
import { fsNeedsSplit, fsNeedsJoin, planToFaceSheetPatch, planToFaceSheet, fsPlanSyncOf, fsPlanNews, fsPlanSnap, fsTextMark } from './fsPlanLink.js';

describe('フェイスシートの主訴・意向を 本人 / 家族 に分ける', () => {
  it('見出しが無ければ 全部 本人', () => { expect(fsNeedsSplit('歩いて買い物に行きたい')).toEqual({ honnin: '歩いて買い物に行きたい', kazoku: '' }); });
  it('「本人：」「家族：」で分ける(続きの行も)', () => {
    expect(fsNeedsSplit('本人：歩きたい\n旅行にも行きたい\n家族：転ばないでほしい')).toEqual({ honnin: '歩きたい\n旅行にも行きたい', kazoku: '転ばないでほしい' });
    expect(fsNeedsSplit('家族:転ばないでほしい')).toEqual({ honnin: '', kazoku: '転ばないでほしい' });
  });
  it('つなぐ → 分ける で 元に戻る', () => { const s = fsNeedsJoin('歩きたい', '転ばないでほしい'); expect(s).toBe('本人：歩きたい\n家族：転ばないでほしい'); expect(fsNeedsSplit(s)).toEqual({ honnin: '歩きたい', kazoku: '転ばないでほしい' }); expect(fsNeedsJoin('歩きたい', '')).toBe('歩きたい'); });
});

describe('計画書 → フェイスシート', () => {
  const M = { at: '2026-12-23T01:00:00.000Z', planId: 'tk_1', planDate: '令和8年12月23日' };
  it('職員が直した欄だけ 上書きする(日付と 前の内容を残す)', () => {
    const r = planToFaceSheetPatch({ lifeHistory: '前の経緯', needs: '前の意向' }, { keii: '新しい経緯', honninKibou: '前の意向' }, { keii: true }, M);
    expect(r.patch).toEqual({ lifeHistory: '新しい経緯' }); expect(r.keys).toEqual(['lifeHistory']);
    expect(r.sync.lifeHistory.at).toBe(M.at); expect(r.sync.lifeHistory.prev).toBe('前の経緯'); expect(r.sync.lifeHistory.planDate).toBe('令和8年12月23日');
  });
  it('直していない欄(前回から写しただけ)は あとから直したフェイスシートを 上書きしない', () => {
    expect(planToFaceSheetPatch({ lifeHistory: 'フェイスシートで直した経緯', needs: '直した意向' }, { keii: '前回の計画書の経緯', honninKibou: '前回の希望' }, {}, M)).toBe(null);
  });
  it('フェイスシートが空なら 直していなくても入れる', () => {
    const r = planToFaceSheetPatch({}, { keii: '経緯', honninKibou: '歩きたい', kazokuKibou: '転ばないで' }, {}, M);
    expect(r.patch).toEqual({ lifeHistory: '経緯', needs: '本人：歩きたい\n家族：転ばないで' });
  });
  it('計画書が空の欄は フェイスシートを消さない', () => {
    expect(planToFaceSheetPatch({ lifeHistory: '経緯', needs: '意向' }, { keii: '', honninKibou: '', kazokuKibou: '' }, { keii: true, honninKibou: true }, M)).toBe(null);
    const r = planToFaceSheetPatch({ needs: '本人：歩きたい\n家族：転ばないで' }, { honninKibou: '買い物に行きたい', kazokuKibou: '' }, { honninKibou: true }, M);
    expect(r.patch.needs).toBe('本人：買い物に行きたい\n家族：転ばないで');
  });
  it('経緯: 「現在の状況」の部分を変えていなければ「通所の経緯」だけを直す / 全体を書き直したら 1 つにまとめる', () => {
    const fs = { lifeHistory: '退院した', currentSituation: '週 2 回 通っている' };
    expect(planToFaceSheetPatch(fs, { keii: '退院した\n週 2 回 通っている' }, { keii: true }, M)).toBe(null);
    expect(planToFaceSheetPatch(fs, { keii: '骨折で入院し 退院した\n週 2 回 通っている' }, { keii: true }, M).patch).toEqual({ lifeHistory: '骨折で入院し 退院した' });
    const r = planToFaceSheetPatch(fs, { keii: '骨折のあと 週 3 回 通っている' }, { keii: true }, M);
    expect(r.patch).toEqual({ lifeHistory: '骨折のあと 週 3 回 通っている', currentSituation: '' }); expect(r.sync.lifeHistory.prevCs).toBe('週 2 回 通っている');
  });
  it('計画書の文が フェイスシートの頭の一部(枠に入らず切れた形)なら 書かない', () => {
    expect(planToFaceSheetPatch({ lifeHistory: '長い経緯の文の続きがある' }, { keii: '長い経緯の文' }, { keii: true }, M)).toBe(null);
    expect(planToFaceSheetPatch({ needs: '歩きたい。旅行も' }, { honninKibou: '歩きたい' }, { honninKibou: true }, M)).toBe(null);
  });
  it('利用者の並びに当てる(ほかの方・ほかの欄は そのまま)・印は あとから直すと消える', () => {
    const P = [{ id: 1, personalFile: { faceSheet: { lifeHistory: '前', hobby: '将棋' } } }, { id: 2, personalFile: { faceSheet: { lifeHistory: '別の方' } } }];
    const out = planToFaceSheet(P, 1, { keii: '直した経緯' }, { keii: true }, M);
    expect(out.keys).toEqual(['lifeHistory']); expect(out.patients[1]).toBe(P[1]);
    const fs = out.patients[0].personalFile.faceSheet; expect(fs.lifeHistory).toBe('直した経緯'); expect(fs.hobby).toBe('将棋'); expect(fs.updatedAt).toBe(M.at);
    expect(fsPlanSyncOf(fs, 'lifeHistory').prev).toBe('前'); expect(fsPlanSyncOf(fs, 'needs')).toBe(null);
    expect(fsPlanSyncOf({ ...fs, lifeHistory: 'フェイスシートで また直した' }, 'lifeHistory')).toBe(null);
    expect(planToFaceSheet(P, 1, { keii: '前' }, { keii: true }, M)).toBe(null);
    expect(fsTextMark(' 直した経緯 ')).toBe(fsTextMark('直した経緯'));
  });
});

describe('フェイスシート → 計画書(更新の知らせ)', () => {
  const auto = { keii: '新しい経緯', honninKibou: '歩きたい', kenkoJotai: '病名：高血圧' };
  it('前回のとき(控え)から変わった欄だけ', () => {
    const rec = { keii: '前の経緯', honninKibou: '計画書で書いた希望', kenkoJotai: '病名：高血圧' };
    expect(fsPlanNews(auto, rec, { keii: '前の経緯', honninKibou: '歩きたい', kenkoJotai: '病名：高血圧' })).toEqual({ keii: '新しい経緯' });
  });
  it('控えが無い計画書は フェイスシートの方が あとから直されているときだけ', () => {
    const rec = { keii: '前の経緯', honninKibou: '歩きたい' };
    expect(fsPlanNews(auto, rec, null, { fsNewer: false })).toEqual({});
    expect(fsPlanNews(auto, rec, null, { fsNewer: true })).toEqual({ keii: '新しい経緯', kenkoJotai: '病名：高血圧' });
  });
  it('同じ文・フェイスシートが空・計画書が頭の一部 は 知らせない / 一時保存に残っていた知らせは続ける', () => {
    expect(fsPlanNews({ keii: '', honninKibou: '歩きたい。旅行も' }, { keii: '計画書の経緯', honninKibou: '歩きたい' }, { keii: 'x', honninKibou: 'y' })).toEqual({});
    expect(fsPlanNews(auto, { keii: '前の経緯' }, fsPlanSnap(auto), { keep: ['keii'] })).toEqual({ keii: '新しい経緯' });
    expect(fsPlanSnap({ keii: ' あ ' }).keii).toBe('あ'); expect(Object.keys(fsPlanSnap({})).length).toBe(7);
  });
});
