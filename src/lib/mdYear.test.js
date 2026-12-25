import { describe, it, expect } from 'vitest';
import { mdNearYear, mdNearIso, recYearOf, recOnDay, recYearGuess, recYmd, recYmKey, recDayNum, addMonthsClamp, famTokkiOvOf, jstDayOf, tokkiFuriRefersTo, shiftFuriFromCells } from './mdYear.js';

describe('年の無い月日に 基準の日にいちばん近い年を当てる', () => {
  it('12 月の欠席 → 1 月へ振替(次の年)', () => { expect(mdNearIso('1月5日', '2026-12-28')).toBe('2027-01-05'); expect(mdNearYear(1, 5, '2026-12-28')).toBe(2027); });
  it('1 月の振替 → 元は 12 月(前の年)', () => { expect(mdNearIso('12月28日', '2027-01-05')).toBe('2026-12-28'); });
  it('同じ年の前後', () => { expect(mdNearIso('12月20日', '2026-12-28')).toBe('2026-12-20'); expect(mdNearIso('6月3日', '2026-05-28')).toBe('2026-06-03'); expect(mdNearIso('5月28日', '2026-06-03')).toBe('2026-05-28'); });
  it('月間表の印の形(12/28)', () => { expect(mdNearIso('振(12/28)', '2027-01-05')).toBe('2026-12-28'); });
  it('同じ日', () => { expect(mdNearIso('12月28日', '2026-12-28')).toBe('2026-12-28'); });
  it('読めないとき', () => { expect(mdNearIso('未定', '2026-12-28')).toBe(''); expect(mdNearYear(1, 5, '')).toBe(new Date().getFullYear()); });
});

describe('記録の年', () => {
  it('year があれば それ(文字でも数に)', () => { expect(recYearOf({ year: 2026, date: '12月28日' })).toBe(2026); expect(recYearOf({ year: '2027', date: '1月5日' })).toBe(2027); });
  it('year が無い記録は 番号から(月日が合うときだけ)', () => {
    expect(recYearOf({ id: 'tr_12_2026_12_28', date: '12月28日' })).toBe(2026);
    expect(recYearOf({ id: 'tr_p_a_b_2027_1_5', date: '1月5日' })).toBe(2027);
    expect(recYearOf({ id: 'tr_12_2026_12_28', date: '12月27日' })).toBe(null);
    expect(recYearOf({ id: 1797838097155, date: '12月28日' })).toBe(2026); // ★ 2026-12-25: 作った時刻の番号からも年を読む(前は null = どの年にも合う)
    expect(recYearOf(null)).toBe(null);
  });
  it('その年のその日の記録か', () => {
    expect(recOnDay({ date: '1月5日', year: 2026 }, '1月5日', 2027)).toBe(false);
    expect(recOnDay({ date: '1月5日', year: 2027 }, '1月5日', 2027)).toBe(true);
    expect(recOnDay({ date: '1月5日', year: '2027' }, '1月5日', 2027)).toBe(true);
    expect(recOnDay({ date: '1月5日' }, '1月5日', 2027)).toBe(true);               // 年の分からない古い記録は どの年にも
    expect(recOnDay({ date: '1月5日', id: 'tr_3_2026_1_5' }, '1月5日', 2027)).toBe(false); // 番号から 2026 年と分かる
    expect(recOnDay({ date: '1月5日', year: 2026 }, '1月5日', null)).toBe(true);
    expect(recOnDay({ date: '1月6日', year: 2027 }, '1月5日', 2027)).toBe(false);
  });
});

describe('年まで書いてある文字', () => {
  it('2026/12/28 を 月/日 と読み違えない', () => { expect(mdNearIso('2026/12/28', '2027-01-05')).toBe('2026-12-28'); expect(mdNearIso('2027-01-05', '2026-12-28')).toBe('2027-01-05'); });
});

describe('年の無い古い記録の年(今日から 2 か月先までで いちばん新しい年)', () => {
  it('1 月に見る 12 月の記録は 前の年', () => { expect(recYearGuess({ date: '12月28日' }, '2027-01-05')).toBe(2026); expect(recYmKey({ date: '12月28日' }, '2027-01-05')).toBe('2026-12'); });
  it('半年より前の記録も 前の年(いちばん近い年にしない)', () => { expect(recYearGuess({ date: '6月30日' }, '2027-01-05')).toBe(2026); });
  it('少し先の予定は 今の年', () => { expect(recYearGuess({ date: '1月20日' }, '2027-01-05')).toBe(2027); expect(recYearGuess({ date: '12月30日' }, '2026-12-21')).toBe(2026); });
  it('year や 番号で分かるときは それ', () => { expect(recYearGuess({ date: '12月28日', year: 2025 }, '2027-01-05')).toBe(2025); expect(recYearGuess({ date: '1月5日', id: 'tr_3_2026_1_5' }, '2027-01-05')).toBe(2026); });
  it('番号が 作った時刻の記録は その時刻に近い年', () => { const id = new Date(2026, 0, 3, 10).getTime(); expect(recYearGuess({ date: '12月29日', id }, '2027-06-01')).toBe(2025); expect(recYearGuess({ date: '1月3日', id }, '2027-06-01')).toBe(2026); });
  it('並べ替えは 年 → 月 → 日', () => {
    const rs = [{ date: '1月5日', year: 2027 }, { date: '12月28日', year: 2026 }, { date: '11月30日', year: 2026 }];
    expect(rs.slice().sort((a, b) => recDayNum(a) - recDayNum(b)).map(r => r.date)).toEqual(['11月30日', '12月28日', '1月5日']);
    expect(recYmd({ date: '未定' })).toBe(null); expect(recDayNum({ date: '' })).toBe(0); expect(recYmKey(null)).toBe('');
  });
});

describe('N か月後(月の終わりで 次の月に飛ばない)', () => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  it('8/31 の 6 か月後は 2/28', () => { expect(iso(addMonthsClamp(new Date(2026, 7, 31), 6))).toBe('2027-02-28'); });
  it('11/30 の 3 か月後は 2/28・うるう年は 2/29', () => { expect(iso(addMonthsClamp(new Date(2026, 10, 30), 3))).toBe('2027-02-28'); expect(iso(addMonthsClamp(new Date(2027, 10, 30), 3))).toBe('2028-02-29'); });
  it('ふつうの日は そのまま・年をまたぐ・前へ', () => { expect(iso(addMonthsClamp(new Date(2026, 9, 15), 3))).toBe('2027-01-15'); expect(iso(addMonthsClamp(new Date(2026, 11, 31), -1))).toBe('2026-11-30'); expect(iso(addMonthsClamp(new Date(2027, 0, 10), -1))).toBe('2026-12-10'); });
  it('元の日付を書きかえない', () => { const d = new Date(2026, 7, 31); addMonthsClamp(d, 6); expect(iso(d)).toBe('2026-08-31'); });
});

describe('ご家族向けの特記の 表示/非表示(鍵に年が無い)', () => {
  const at26 = new Date(2026, 11, 28, 15).getTime();
  it('その年の印は効く', () => { expect(famTokkiOvOf({ '12月28日': { visible: false, at: at26 } }, '12月28日', null, 2026).visible).toBe(false); });
  it('次の年の同じ日には効かない', () => { expect(famTokkiOvOf({ '12月28日': { visible: false, at: at26 } }, '12月28日', null, 2027)).toEqual({}); });
  it('1 月に 12 月の記録へ付けた印は 前の年の記録に効く', () => { const at = new Date(2027, 0, 4, 9).getTime(); const o = { '12月28日': { visible: false, at } }; expect(famTokkiOvOf(o, '12月28日', null, 2026).visible).toBe(false); expect(famTokkiOvOf(o, '12月28日', null, 2027)).toEqual({}); });
  it('時刻の無い古い印は 2026 年までの記録に', () => { const o = { '8月3日': { visible: false } }; expect(famTokkiOvOf(o, '8月3日', null, 2026).visible).toBe(false); expect(famTokkiOvOf(o, '8月3日', null, 2027)).toEqual({}); });
  it('年が分からないときは 前と同じ(日付の印 → 番号の印)', () => { const o = { '8月3日': { visible: false }, tr_1_2026_8_4: { visible: false, at: 1 } }; expect(famTokkiOvOf(o, '8月3日', 'x', null).visible).toBe(false); expect(famTokkiOvOf(o, '8月4日', 'tr_1_2026_8_4', 2026).visible).toBe(false); expect(famTokkiOvOf(null, '8月3日', 'x', 2026)).toEqual({}); });
  it('日付の印が別の年のものなら 番号の印を見る', () => { const o = { '1月5日': { visible: false, at: new Date(2026, 0, 5).getTime() }, tr_1_2027_1_5: { visible: true, at: 5 } }; expect(famTokkiOvOf(o, '1月5日', 'tr_1_2027_1_5', 2027).visible).toBe(true); });
});

describe('サーバーで日本の今日', () => {
  it('UTC の 12/31 15:00 は 日本の 1/1', () => { expect(jstDayOf('2026-12-31T15:00:00.000Z')).toBe('2027-01-01'); expect(jstDayOf('2026-12-31T14:59:59.000Z')).toBe('2026-12-31'); });
  it('数でも', () => { expect(jstDayOf(Date.UTC(2026, 11, 31, 20))).toBe('2027-01-01'); });
});

describe('2026-12-25 来年の 1 月を 前の年の 1 月と取り違えない', () => {
  const ts = (y, m, d) => new Date(y, m - 1, d, 10).getTime();
  it('年の無い古い記録: 番号(作った時刻)から年', () => {
    expect(recYearOf({ id: ts(2026, 1, 6), date: '1月5日' })).toBe(2026);
    expect(recYearOf({ id: String(ts(2027, 1, 6)), date: '1月5日' })).toBe(2027);
    expect(recYearOf({ id: ts(2027, 1, 2), date: '12月28日' })).toBe(2026); // 年明けに 前の年の暮れの分を入れた
    expect(recOnDay({ id: ts(2026, 1, 6), date: '1月5日' }, '1月5日', 2027)).toBe(false);
    expect(recOnDay({ id: 'abc', date: '1月5日' }, '1月5日', 2027)).toBe(true); // 番号からも分からない古い記録は 前どおり
  });
  it('振替の特記はその年のその日だけ', () => {
    const r27 = { id: 'tr_1_2027_1_5', date: '1月5日', year: 2027, tokki: '12月28日AM分振替' };
    expect(tokkiFuriRefersTo(r27, '2026-12-28')).toBe(true);
    expect(tokkiFuriRefersTo(r27, '2027-12-28')).toBe(false);
    const r26 = { id: 'tr_1_2026_1_9', date: '1月9日', year: 2026, tokki: '1月5日PM分振替' };
    expect(tokkiFuriRefersTo(r26, '2027-01-05')).toBe(false);
    expect(tokkiFuriRefersTo(r26, '2026-01-05')).toBe(true);
    expect(tokkiFuriRefersTo({ year: 2026, date: '11月9日', tokki: '11月5日分振替' }, '2026-01-05')).toBe(false); // 「11月5日」の中の「1月5日」
    expect(tokkiFuriRefersTo({ date: '1月9日', tokki: '1月5日分振替' }, '2027-01-05')).toBe(true); // 年の分からない古い記録は 月日だけ
  });
  it('月間の印「振(M/D)」も年を見る・振替先の月は印のマスの月', () => {
    const ms = { '2026-01': { 7: { '9_AM': '振(1/5)' } }, '2027-01': { 7: { '12_PM': '振(12/28)' } } };
    expect(shiftFuriFromCells(ms, 7, '2027-01-05')).toEqual([]);
    expect(shiftFuriFromCells(ms, 7, '2026-01-05')).toEqual(['2026-01-09']);
    expect(shiftFuriFromCells(ms, 7, '2026-12-28')).toEqual(['2027-01-12']);
  });
});
