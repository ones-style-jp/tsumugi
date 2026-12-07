import { describe, it, expect } from 'vitest';
import { tsuInsurancePatch } from './insPatch.js';

const pt = { id: 1, careLevel: '要介護1', careLevelFrom: '2025-12-01', careLevelTo: '2026-11-30', costBurden: '90%', costBurdenFrom: '2026-08-01', costBurdenTo: '2027-07-31' };
describe('保険証・負担割合証の内容を入れる決まり(trial702)', () => {
  it('同じ内容なら何も変えない(履歴もお知らせも無し)', () => {
    const o = tsuInsurancePatch(pt, { careLevel: '要介護1', careLevelFrom: '2025-12-01', careLevelTo: '2026-11-30' }, { today: '2026-12-07' });
    expect(o.np.careLevelHistory).toBeUndefined(); expect(o.cmItems).toEqual([]); expect(o.reservedMsg).toBe('');
  });
  it('認定の更新(きょうより前の開始日): 値と期間が入り、履歴とケアマネへのお知らせ', () => {
    const o = tsuInsurancePatch(pt, { careLevel: '要介護2', careLevelFrom: '2026-12-01', careLevelTo: '2029-11-30' }, { today: '2026-12-07', by: '職員A' });
    expect(o.np.careLevel).toBe('要介護2'); expect(o.np.careLevelFrom).toBe('2026-12-01');
    const h = o.np.careLevelHistory; expect(h[h.length - 1]).toMatchObject({ value: '要介護2', from: '2026-12-01', to: '2029-11-30', by: '職員A' });
    expect(o.cmItems[0]).toBe('介護保険証を更新（要介護度: 要介護1 → 要介護2）');
  });
  it('開始日が先なら変更予定: いまの値は変えず履歴だけ', () => {
    const o = tsuInsurancePatch(pt, { costBurden: '80%', costBurdenFrom: '2027-08-01', costBurdenTo: '2028-07-31' }, { today: '2026-12-07' });
    expect('costBurden' in o.np).toBe(false); expect(o.np.costBurdenHistory.slice(-1)[0]).toMatchObject({ value: '80%', from: '2027-08-01' });
    expect(o.reservedMsg).toBe('8月1日から「80%」');
  });
});
