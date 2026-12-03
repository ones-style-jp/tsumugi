import { describe, it, expect } from 'vitest';
import { tsuBpCarry, tsuBpCarryClear, tsuBpCarryLabel } from './bpCarry.js';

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
