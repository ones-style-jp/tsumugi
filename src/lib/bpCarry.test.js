import { describe, it, expect } from 'vitest';
import { tsuBpCarry, tsuBpCarryClear, tsuBpCarryLabel, tsuBpTicketCells, tsuBpCarried, tsuBpCbTiers } from './bpCarry.js';

// 見本(架空)の記録: 午後の開始時に 1 回目 101/62 脈93 を控えて、欄を空にしたところ
const base = () => ({ id: 'r1', bpUpSt_PM: '', bpDnSt_PM: '', plSt_PM: '', bpRe: [{ phase: 'St', ampm: 'PM', n: 1, up: '101', dn: '62', pl: '93', time: '13:46', at: 'a1' }] });

describe('再測定で片方だけ測り直す(1203e)', () => {
  it('脈だけ入れたら、血圧は前の回の値・印は「脈だけ再検」', () => {
    const r = tsuBpCarry({ ...base(), plSt_PM: '81' });
    expect([r.bpUpSt_PM, r.bpDnSt_PM, r.plSt_PM]).toEqual(['101', '62', '81']);
    expect(r.bpRe[0].carry).toBe('bp'); expect(tsuBpCarryLabel(r.bpRe[0])).toBe('脈だけ再検');
  });
  it('血圧だけ入れたら、脈は前の回の値・印は「血圧だけ再検」', () => {
    const r = tsuBpCarry({ ...base(), bpUpSt_PM: '120', bpDnSt_PM: '70' });
    expect(r.plSt_PM).toBe('93'); expect(tsuBpCarryLabel(r.bpRe[0])).toBe('血圧だけ再検');
  });
  it('両方空(測り直しの途中)・両方ある(両方測り直した)ときは何もしない', () => {
    const b = base(); expect(tsuBpCarry(b)).toBe(b);
    const both = { ...base(), bpUpSt_PM: '120', bpDnSt_PM: '70', plSt_PM: '80' }; expect(tsuBpCarry(both)).toBe(both);
  });
  it('あとで空だった方を自分で入れたら印を外す', () => {
    const r = tsuBpCarry({ ...base(), plSt_PM: '81' });
    const r2 = tsuBpCarryClear({ ...r, bpUpSt_PM: '118' }, 'bpUpSt_PM');
    expect(r2.bpRe[0].carry).toBeUndefined(); expect(tsuBpCarryLabel(r2.bpRe[0])).toBe('');
  });
  it('2 回目まで測り直したときは最後の控えの値を使う', () => {
    const b = base(); b.bpRe.push({ phase: 'St', ampm: 'PM', n: 2, up: '110', dn: '66', pl: '88', time: '13:55', at: 'a2' });
    const r = tsuBpCarry({ ...b, plSt_PM: '79' });
    expect([r.bpUpSt_PM, r.bpDnSt_PM]).toEqual(['110', '66']); expect(r.bpRe[1].carry).toBe('bp'); expect(r.bpRe[0].carry).toBeUndefined();
  });
  it('控えの無い記録はそのまま', () => { const r = { id: 'x', plSt_AM: '80' }; expect(tsuBpCarry(r)).toBe(r); });
});

describe('tsuBpTicketCells(提供票: 開始=1回目・再検=2回目から測り直した方だけ・短く)', () => {
  it('終了は「終了」を付ける', () => {
    const r = { bpUpEn_AM: '120', bpDnEn_AM: '70', plEn_AM: '66', bpTEn_AM: '15:10', bpRe: [{ phase: 'En', ampm: 'AM', n: 1, up: '120', dn: '70', pl: '98', time: '15:00', carry: 'bp' }] };
    expect(tsuBpTicketCells(r).lines).toEqual(['終了②15:10 脈66']);
  });
  it('再測定なしは今の値', () => {
    const c = tsuBpTicketCells({ bpUpSt: '130', bpDnSt: '80', plSt: '70' });
    expect([c.upSt, c.dnSt, c.plSt, c.lines.length]).toEqual(['130', '80', '70', 0]);
  });
  it('脈だけ測り直し(印 carry=bp)→ 開始は 1 回目・再検は「2回目 脈」', () => {
    const r = { bpUpSt_AM: '150', bpDnSt_AM: '90', plSt_AM: '72', bpTSt_AM: '9:40', bpUpSt: '150', bpDnSt: '90', plSt: '72', bpRe: [{ phase: 'St', ampm: 'AM', n: 1, up: '150', dn: '90', pl: '110', time: '9:20', carry: 'bp' }] };
    const c = tsuBpTicketCells(r);
    expect([c.upSt, c.dnSt, c.plSt, c.tSt]).toEqual(['150', '90', '110', '9:20']);
    expect(c.lines).toEqual(['②9:40 脈72']);
  });
  it('血圧だけ測り直し(印 carry=pl)→「2回目 血圧」', () => {
    const r = { bpUpSt_AM: '138', bpDnSt_AM: '82', plSt_AM: '70', bpRe: [{ phase: 'St', ampm: 'AM', n: 1, up: '170', dn: '95', pl: '70', time: '9:10', carry: 'pl' }] };
    expect(tsuBpTicketCells(r).lines).toEqual(['② 138/82']);
  });
  it('印が無いときは前の回と比べる・両方なら両方・3 回目まで', () => {
    const r = { bpUpSt_AM: '128', bpDnSt_AM: '78', plSt_AM: '68', bpTSt_AM: '10:00', bpRe: [
      { phase: 'St', ampm: 'AM', n: 1, up: '170', dn: '95', pl: '90', time: '9:10' },
      { phase: 'St', ampm: 'AM', n: 2, up: '150', dn: '88', pl: '90', time: '9:30' }] };
    const c = tsuBpTicketCells(r);
    expect([c.upSt, c.plSt]).toEqual(['170', '90']);
    expect(c.lines).toEqual(['②9:30 150/88', '③10:00 128/78 脈68']);
  });
  it('再を押して まだ入れていない回は出さない', () => {
    const r = { bpUpSt_AM: '', bpDnSt_AM: '', plSt_AM: '', bpRe: [{ phase: 'St', ampm: 'AM', n: 1, up: '160', dn: '90', pl: '80', time: '9:00' }] };
    const c = tsuBpTicketCells(r);
    expect([c.upSt, c.lines.length]).toEqual(['160', 0]);
  });
});
describe('tsuBpCarried(1211b: 自動で入った値の欄はテンキーを空から始める)', () => {
  const b = () => ({ id: 'r', bpUpSt_PM: '', bpDnSt_PM: '', plSt_PM: '', bpRe: [{ phase: 'St', ampm: 'PM', n: 1, up: '150', dn: '90', pl: '88', at: 'x' }] });
  it('血圧を先に入れると脈は前の回のまま → 脈の欄だけ「自動」', () => {
    const r = tsuBpCarry({ ...b(), bpUpSt_PM: '128', bpDnSt_PM: '76' });
    expect(r.plSt_PM).toBe('88'); expect(tsuBpCarried(r, 'plSt_PM')).toBe(true); expect(tsuBpCarried(r, 'bpSt_combo_PM')).toBe(false); expect(tsuBpCarried(r, 'plEn_PM')).toBe(false); expect(tsuBpCarried(r, 'plSt_AM')).toBe(false);
  });
  it('脈を先に入れると血圧は前の回のまま → 血圧の欄(まとめ・上・下)が「自動」', () => {
    const r = tsuBpCarry({ ...b(), plSt_PM: '72' });
    expect(tsuBpCarried(r, 'bpSt_combo_PM')).toBe(true); expect(tsuBpCarried(r, 'bpUpSt_PM')).toBe(true); expect(tsuBpCarried(r, 'bpDnSt_PM')).toBe(true); expect(tsuBpCarried(r, 'plSt_PM')).toBe(false);
  });
  it('自分で入れ直したら「自動」ではなくなる・控えの無い記録や関係ない欄は false', () => {
    const r = tsuBpCarry({ ...b(), bpUpSt_PM: '128', bpDnSt_PM: '76' });
    const r2 = tsuBpCarryClear({ ...r, plSt_PM: '72' }, 'plSt_PM'); expect(tsuBpCarried(r2, 'plSt_PM')).toBe(false);
    expect(tsuBpCarried({ id: 'x', plSt_PM: '80' }, 'plSt_PM')).toBe(false); expect(tsuBpCarried(r, 'temp_PM')).toBe(false); expect(tsuBpCarried(null, 'plSt_PM')).toBe(false);
  });
});

// ★ 2026-12-11 1211a: 連絡帳の「再測定」の行は、測り直した方だけ
import { tsuBpRecheckRow } from './bpCarry.js';
describe('tsuBpRecheckRow(連絡帳の再測定の行)', () => {
  const first = { phase: 'St', ampm: 'AM', n: 1, up: '150', dn: '90', pl: '88', at: 1 };
  it('脈だけ測り直した → 脈だけ(1 回目の血圧は出さない)', () => {
    expect(tsuBpRecheckRow([{ ...first, carry: 'bp' }], { up: '150', dn: '90', pl: '72' })).toEqual({ up: '', dn: '', pl: '72' });
  });
  it('血圧だけ測り直した → 血圧だけ(1 回目の脈は出さない)', () => {
    expect(tsuBpRecheckRow([{ ...first, carry: 'pl' }], { up: '128', dn: '76', pl: '88' })).toEqual({ up: '128', dn: '76', pl: '' });
  });
  it('両方測り直した → 両方(値が 1 回目と同じでも出す)', () => {
    expect(tsuBpRecheckRow([first], { up: '128', dn: '76', pl: '72' })).toEqual({ up: '128', dn: '76', pl: '72' });
    expect(tsuBpRecheckRow([first], { up: '150', dn: '90', pl: '72' })).toEqual({ up: '150', dn: '90', pl: '72' });
  });
  it('2 回目は脈だけ・3 回目は血圧だけ → それぞれいちばん新しい測り直しの値', () => {
    const log = [{ ...first, carry: 'bp' }, { phase: 'St', ampm: 'AM', n: 2, up: '150', dn: '90', pl: '72', at: 2, carry: 'pl' }];
    expect(tsuBpRecheckRow(log, { up: '128', dn: '76', pl: '72' })).toEqual({ up: '128', dn: '76', pl: '72' });
  });
  it('2 回目も 3 回目も脈だけ → 血圧は空のまま・脈は 3 回目', () => {
    const log = [{ ...first, carry: 'bp' }, { phase: 'St', ampm: 'AM', n: 2, up: '150', dn: '90', pl: '72', at: 2, carry: 'bp' }];
    expect(tsuBpRecheckRow(log, { up: '150', dn: '90', pl: '66' })).toEqual({ up: '', dn: '', pl: '66' });
  });
  it('再検を押して、まだ何も入れていない → 空(1 回目だけのとき)', () => {
    expect(tsuBpRecheckRow([first], { up: '', dn: '', pl: '' })).toEqual({ up: '', dn: '', pl: '' });
    expect(tsuBpRecheckRow([], { up: '', dn: '', pl: '' })).toEqual({ up: '', dn: '', pl: '' });
  });
});

import { tsuBpShown } from './bpCarry.js';
describe('tsuBpShown(提供記録入力の欄に出す値・1211b)', () => {
  const b = () => ({ id: 'r', bpUpSt_PM: '', bpDnSt_PM: '', plSt_PM: '', bpRe: [{ at: 1, phase: 'St', ampm: 'PM', n: 1, up: '150', dn: '90', pl: '88' }] });
  it('脈だけ測り直したら、血圧の欄は空・脈は入れた値(保存の値は前の回のまま)', () => {
    const r = tsuBpCarry({ ...b(), plSt_PM: '72' });
    expect(r.bpUpSt_PM).toBe('150'); expect(tsuBpShown(r, 'bpUpSt_PM')).toBe(''); expect(tsuBpShown(r, 'bpDnSt_PM')).toBe(''); expect(tsuBpShown(r, 'plSt_PM')).toBe('72');
  });
  it('血圧だけ測り直したら、脈の欄は空', () => {
    const r = tsuBpCarry({ ...b(), bpUpSt_PM: '128', bpDnSt_PM: '76' });
    expect(r.plSt_PM).toBe('88'); expect(tsuBpShown(r, 'plSt_PM')).toBe(''); expect(tsuBpShown(r, 'bpUpSt_PM')).toBe('128');
  });
  it('空だった方を自分で入れたら、その値が出る', () => {
    const r = tsuBpCarry({ ...b(), plSt_PM: '72' }); const r2 = tsuBpCarryClear({ ...r, bpUpSt_PM: '128', bpDnSt_PM: '76' }, 'bpUpSt_PM');
    expect(tsuBpShown(r2, 'bpUpSt_PM')).toBe('128'); expect(tsuBpShown(r2, 'plSt_PM')).toBe('72');
  });
  it('再測定の無い記録・別の時間帯はそのまま', () => {
    expect(tsuBpShown({ bpUpSt_AM: '120' }, 'bpUpSt_AM')).toBe('120'); expect(tsuBpShown(null, 'plSt_AM')).toBe('');
    const r = tsuBpCarry({ ...b(), plSt_PM: '72', bpUpEn_PM: '118' }); expect(tsuBpShown(r, 'bpUpEn_PM')).toBe('118');
  });
});

import { tsuBpReRows } from './bpCarry.js';
describe('tsuBpReRows(再検の小窓の行)', () => {
  it('控えが無いとき: 今の欄の 1 行だけ', () => {
    const r = tsuBpReRows([], { up: '150', dn: '90', pl: '88', time: '10:15' });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ n: 1, up: '150', dn: '90', pl: '88', time: '10:15', kind: 'both', cur: true, empty: false });
  });
  it('脈だけ測り直した: 今の行は脈だけ(血圧は出さない)', () => {
    const r = tsuBpReRows([{ n: 1, up: '150', dn: '90', pl: '88', time: '10:15', carry: 'bp', at: 'a1' }], { up: '150', dn: '90', pl: '72', time: '10:30' });
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ n: 1, up: '150', dn: '90', pl: '88', kind: 'both', at: 'a1', cur: false });
    expect(r[1]).toMatchObject({ n: 2, up: '', dn: '', pl: '72', kind: 'pl', cur: true, empty: false });
  });
  it('血圧だけ測り直した: 今の行は血圧だけ', () => {
    const r = tsuBpReRows([{ n: 1, up: '150', dn: '90', pl: '88', time: '10:15', carry: 'pl', at: 'a1' }], { up: '128', dn: '76', pl: '88' });
    expect(r[1]).toMatchObject({ up: '128', dn: '76', pl: '', kind: 'bp', cur: true });
  });
  it('2 回測り直した: 途中の行も測り直した方だけ', () => {
    const r = tsuBpReRows([
      { n: 1, up: '150', dn: '90', pl: '88', time: '10:15', carry: 'bp', at: 'a1' },
      { n: 2, up: '150', dn: '90', pl: '72', time: '10:30', at: 'a2' },
    ], { up: '130', dn: '80', pl: '66', time: '10:45' });
    expect(r.map(x => x.kind)).toEqual(['both', 'pl', 'both']);
    expect(r[1]).toMatchObject({ n: 2, up: '', dn: '', pl: '72', at: 'a2' });
    expect(r[2]).toMatchObject({ n: 3, up: '130', dn: '80', pl: '66', cur: true });
  });
  it('再検を押したあと まだ入れていない: 今の行は empty', () => {
    const r = tsuBpReRows([{ n: 1, up: '150', dn: '90', pl: '88', at: 'a1' }], { up: '', dn: '', pl: '' });
    expect(r[1]).toMatchObject({ n: 2, cur: true, empty: true });
  });
});

describe('tsuBpCbTiers(連絡帳の 2 段)', () => {
  it('控えが無ければ null(1 段のまま)', () => {
    expect(tsuBpCbTiers([], { up: '150', dn: '90', pl: '88' })).toBe(null);
    expect(tsuBpCbTiers(null, null)).toBe(null);
  });
  it('両方測り直した: 上 = 1 回目・下 = 測り直した値・印は両方', () => {
    const t = tsuBpCbTiers([{ n: 1, up: '152', dn: '92', pl: '88' }], { up: '138', dn: '84', pl: '80' });
    expect(t.first).toEqual({ up: '152', dn: '92', pl: '88' });
    expect(t.re).toEqual({ up: '138', dn: '84', pl: '80' });
    expect([t.reBp, t.rePl, t.n]).toEqual([true, true, 1]);
  });
  it('脈だけ測り直した: 下の段は脈だけ・印も脈だけ', () => {
    const t = tsuBpCbTiers([{ n: 1, up: '152', dn: '92', pl: '88', carry: 'bp' }], { up: '152', dn: '92', pl: '72' });
    expect(t.re).toEqual({ up: '', dn: '', pl: '72' });
    expect([t.reBp, t.rePl]).toEqual([false, true]);
  });
  it('血圧だけ測り直した: 下の段は血圧だけ', () => {
    const t = tsuBpCbTiers([{ n: 1, up: '152', dn: '92', pl: '88', carry: 'pl' }], { up: '128', dn: '76', pl: '88' });
    expect(t.re).toEqual({ up: '128', dn: '76', pl: '' });
    expect([t.reBp, t.rePl]).toEqual([true, false]);
  });
  it('2 回測り直した(順がばらばらでも): 上は 1 回目・下はいちばん新しい値', () => {
    const t = tsuBpCbTiers([
      { n: 2, up: '148', dn: '90', pl: '84' },
      { n: 1, up: '152', dn: '92', pl: '88' },
    ], { up: '136', dn: '82', pl: '78' });
    expect(t.first).toEqual({ up: '152', dn: '92', pl: '88' });
    expect(t.re).toEqual({ up: '136', dn: '82', pl: '78' });
    expect(t.n).toBe(2);
  });
  it('1 回目は脈だけ・2 回目は血圧だけ測り直した: 下の段に両方(それぞれいちばん新しい値)', () => {
    const t = tsuBpCbTiers([
      { n: 1, up: '152', dn: '92', pl: '88', carry: 'bp' },
      { n: 2, up: '152', dn: '92', pl: '72', carry: 'pl' },
    ], { up: '130', dn: '80', pl: '72' });
    expect(t.re).toEqual({ up: '130', dn: '80', pl: '72' });
    expect([t.reBp, t.rePl]).toEqual([true, true]);
  });
  it('再検を押して まだ入れていない: 下の段は空・印は両方', () => {
    const t = tsuBpCbTiers([{ n: 1, up: '152', dn: '92', pl: '88' }], { up: '', dn: '', pl: '' });
    expect(t.re).toEqual({ up: '', dn: '', pl: '' });
    expect([t.reBp, t.rePl]).toEqual([true, true]);
  });
});
