import { describe, it, expect } from 'vitest';
import { diaryStaffAddOnSelect } from './staffSync.js';
const T = '2026-12-19';
describe('スタッフ切替で選んだ方を日誌の担当職員へ', () => {
  const m = { id: 'mem1', name: '検査 職員Z' };
  it('初めての方は前と同じ ds_sync_<番号> で足す', () => {
    const out = diaryStaffAddOnSelect([], m, '介護職員', T);
    expect(out).toEqual([{ id: 'ds_sync_mem1', _syncedFromMemberId: 'mem1', role: '介護職員', name: '検査 職員Z', ampm: 'both' }]);
  });
  it('今日在籍している行があれば何もしない(全角の空白の違いも同じ方)', () => {
    expect(diaryStaffAddOnSelect([{ id: 'a', name: '検査　職員Z', role: '介護職員' }], m, '介護職員', T)).toBe(null);
    expect(diaryStaffAddOnSelect([{ id: 'a', name: '検査職員Z', _to: T }], m, '介護職員', T)).toBe(null);
  });
  it('いつまでの過ぎた行だけなら、いつから=今日の行を足す(前の行はそのまま)', () => {
    const old = { id: 'old', name: '検査 職員Z', role: '介護職員', _to: '2026-11-30' };
    const out = diaryStaffAddOnSelect([old], m, '介護職員', T, 123);
    expect(out.length).toBe(2); expect(out[0]).toBe(old);
    expect(out[1]).toEqual({ id: 'ds123', _syncedFromMemberId: 'mem1', role: '介護職員', name: '検査 職員Z', ampm: 'both', _from: T });
  });
  it('この日だけ(ヘルプ)の行は在籍に数えない・名前なしは何もしない', () => {
    // 12/19 本部の SQL: この日だけ(ヘルプ)の行しか無い方 → 在籍の行を いつから=今日 で足す(ヘルプの日の日誌に二重に出ない)
    const out = diaryStaffAddOnSelect([{ id: 'h', name: '検査 職員Z', _tempHelp: true }], m, '介護職員', T, 77);
    expect(out.length).toBe(2); expect(out[1]).toEqual({ id: 'ds77', _syncedFromMemberId: 'mem1', role: '介護職員', name: '検査 職員Z', ampm: 'both', _from: T });
    expect(diaryStaffAddOnSelect([], { id: 'x', name: ' ' }, '介護職員', T)).toBe(null);
  });
});
