import { describe, it, expect } from 'vitest';
import { tkMonths, tkBatchPick, tkPadPlan, tkPerPage, tkCame, tkSafeName, tkPeriodLabel, tkZipNames, TK_BATCH_MAX_MONTHS } from './ticketBatch.js';

const row = (patientId, status) => ({ patientId, status });
const rows = (patientId, status, n) => Array.from({ length: n }, () => row(patientId, status));
const P = [{ id: 1, name: '見本 太郎', kana: 'ミホン タロウ' }, { id: 2, name: '検査 花子', kana: 'ケンサ ハナコ' }, { id: 3, name: '見本 三郎', kana: 'ミホン サブロウ' }, { id: 4, name: '検査 四郎', kana: 'ケンサ シロウ' }];

describe('サービス提供記録を全員ぶん まとめて出す決まり', () => {
  it('月の並び: 同じ月は 1 つ・年をまたぐ・逆でも入れかえる・長すぎるときは 終わりの 12 か月', () => {
    expect(tkMonths('2026-12', '2026-12').map(x => x.key)).toEqual(['2026-12']);
    expect(tkMonths('2026-11', '2027-02').map(x => x.key)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(tkMonths('2027-02', '2026-11').map(x => x.key)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    const long = tkMonths('2024-01', '2026-12');
    expect(long.length).toBe(TK_BATCH_MAX_MONTHS);
    expect(long[long.length - 1].key).toBe('2026-12');
    expect(long[0].key).toBe('2026-01');
    expect(tkMonths('', '')).toEqual([]);
    expect(tkMonths('', '2026-12').map(x => x.key)).toEqual(['2026-12']);
    expect(tkMonths('2026-13', 'abc')).toEqual([]);
  });
  it('1 枚に入る日数は 画面の紙と同じ(運動 10 項目まで 7 日・超えたら 5 日)', () => {
    expect([tkPerPage(0), tkPerPage(10), tkPerPage(11), tkPerPage(undefined)]).toEqual([7, 7, 5, 7]);
  });
  it('来た日に数えるのは 出席・振替・臨時だけ(予定・欠席・休止・休業は数えない)', () => {
    expect(['出席', '振替', '臨時', '予定', '欠席', '休止', '休業', ''].map(tkCame)).toEqual([true, true, true, false, false, false, false, false]);
  });
  it('全員: 休止だけ・欠席だけの方も入る。事業所の休みの行しか無い方・行が無い方は入らない。ふりがな順', () => {
    const months = [{ perPage: 7, rows: [...rows(1, '出席', 9), ...rows(2, '休止', 8), ...rows(3, '休業', 2), row(1, '欠席')] }];
    const all = tkBatchPick(P, months, { all: true });
    expect(all.map(x => x.id)).toEqual([2, 1]); // ケンサ → ミホン
    expect(all.find(x => x.id === 1)).toMatchObject({ came: true, days: 9, pages: 2 }); // 10 行 ÷ 7 日 = 2 枚
    expect(all.find(x => x.id === 2)).toMatchObject({ came: false, days: 0, pages: 2 }); // 8 行 = 2 枚
    const came = tkBatchPick(P, months, { all: false });
    expect(came.map(x => x.id)).toEqual([1]);
    expect(tkBatchPick(P, months).map(x => x.id)).toEqual([2, 1]); // 何も言わなければ 全員
  });
  it('先の日の「予定」しか無い方は 来た方には入らない(全員には入る)', () => {
    const months = [{ perPage: 7, rows: rows(4, '予定', 4) }];
    expect(tkBatchPick(P, months, { all: false })).toEqual([]);
    expect(tkBatchPick(P, months, { all: true }).map(x => x.id)).toEqual([4]);
  });
  it('期間: 枚数は 行のある月ごとに切り上げて足す(行の無い月は 0 枚)', () => {
    const months = [{ perPage: 7, rows: rows(1, '出席', 8) }, { perPage: 5, rows: [...rows(1, '出席', 5), ...rows(2, '出席', 1)] }, { perPage: 7, rows: [] }];
    const r = tkBatchPick(P, months, { all: true });
    expect(r.find(x => x.id === 1).pages).toBe(2 + 1);
    expect(r.find(x => x.id === 2).pages).toBe(1);
  });
  it('利用者の番号が 数字でも文字でも 同じ方として数える', () => {
    const months = [{ perPage: 7, rows: [row('1', '出席'), row(1, '出席')] }];
    expect(tkBatchPick(P, months).map(x => [x.id, x.days])).toEqual([[1, 2]]);
  });
  it('白紙: 奇数枚の方のあとに 1 枚(いちばん後ろの方には足さない)。足さない設定なら 0', () => {
    expect(tkPadPlan([3, 2, 1, 4, 3], true)).toEqual({ after: [true, false, true, false, false], blanks: 2, total: 15 });
    expect(tkPadPlan([3, 2, 1, 4, 3], false)).toEqual({ after: [false, false, false, false, false], blanks: 0, total: 13 });
    expect(tkPadPlan([], true)).toEqual({ after: [], blanks: 0, total: 0 });
    // 白紙を足すと、どの方も 奇数ページ目(紙の表)から始まる
    const c = [3, 2, 1, 4, 3]; const p = tkPadPlan(c, true); let at = 1; const starts = [];
    c.forEach((n, i) => { starts.push(at); at += n + (p.after[i] ? 1 : 0); });
    expect(starts.every(n => n % 2 === 1)).toBe(true);
  });
  it('ファイルの名前: 使えない字を外す・期間の書き方・ZIP の中は番号つきで重ならない', () => {
    expect(tkSafeName('見本/太郎:1')).toBe('見本_太郎_1');
    expect(tkSafeName('')).toBe('名前なし');
    expect(tkPeriodLabel(tkMonths('2026-12', '2026-12'))).toBe('2026年12月');
    expect(tkPeriodLabel(tkMonths('2026-11', '2027-01'))).toBe('2026年11月〜2027年1月');
    const z = tkZipNames([{ name: '見本 太郎' }, { name: '見本 太郎' }], '2026年12月');
    expect(z).toEqual(['01_見本 太郎_サービス提供記録_2026年12月.pdf', '02_見本 太郎_サービス提供記録_2026年12月.pdf']);
    expect(new Set(z).size).toBe(2);
  });
});
