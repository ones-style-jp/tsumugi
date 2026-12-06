import { describe, it, expect } from 'vitest';
import { handoverDecide, adminPwResetApply } from './handover.js';
import { pushEmptyGuard } from './logic.js';

// 見本(架空)
const cloud = () => ({
  patients: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `見本 ${i + 1}` })),
  storeMembers: [
    { id: 'a', name: '職員A', roleLabel: '管理者', isAdmin: true, _savedAt: 1 },
    { id: 'b', name: '職員B', roleLabel: '介護職員', _savedAt: 1 },
  ],
  diarySettings: { staff: [{ name: '職員A', role: '管理者' }, { name: '職員B', role: '介護職員' }] },
  systemSettings: {
    adminAuth: { passwordHash: 'x', handover: { status: 'pending', newMemberId: 'b', newMemberName: '職員B', oldMemberIds: ['a'], oldMemberNames: ['職員A'], oldNewRole: '生活相談員', by: '職員B', requestedAt: 5 } },
    adminDelegate: { to: 'c' },
    _fieldTs: { adminAuth: 10 },
  },
});
const roleChange = (st, field, v) => (st[field] === v ? null : { ...st, [field]: v, _roles: [{ until: '2026-12-01', role: st[field] }] });

describe('管理者の交代の承認(1202a)', () => {
  it('原因: クラウドから読んだデータ(店舗の印なし)は、ふつうの保存の入口の関所で止まる', () => {
    expect(pushEmptyGuard('store_x', cloud(), cloud()).reason).toBe('not-loaded');
  });
  it('承認: 管理者が入れ替わり、パスワードと一時譲渡が消え、項目時刻が刻まれる', () => {
    const out = handoverDecide(cloud(), { approve: true, now: 100, today: '2026-12-02', ts: 200, roleChange });
    expect(out.ho.status).toBe('approved');
    const d = out.data;
    expect(d.systemSettings.adminAuth.handover.status).toBe('approved');
    expect(d.systemSettings.adminAuth.passwordHash).toBeUndefined();
    expect(d.systemSettings.adminDelegate).toBeNull();
    expect(d.systemSettings._fieldTs.adminAuth).toBe(200);
    expect(d.storeMembers.find(m => m.id === 'b')).toMatchObject({ roleLabel: '管理者', isAdmin: true, _savedAt: 200 });
    expect(d.storeMembers.find(m => m.id === 'a')).toMatchObject({ roleLabel: '生活相談員', isAdmin: false, _savedAt: 200 });
    expect(d.diarySettings.staff.map(s => s.role)).toEqual(['生活相談員', '管理者']);
    expect(d.diarySettings._fieldTs.staff).toBe(200);
    expect(d.patients.length).toBe(12); // 利用者には触れない
  });
  it('承認しない: 理由が入り、管理者はそのまま', () => {
    const out = handoverDecide(cloud(), { approve: false, reason: '確認が必要', now: 100, ts: 200 });
    expect(out.data.systemSettings.adminAuth.handover).toMatchObject({ status: 'rejected', reason: '確認が必要' });
    expect(out.data.systemSettings.adminAuth.passwordHash).toBe('x');
    expect(out.data.storeMembers[0].roleLabel).toBe('管理者');
  });
  it('申請中でない(取り下げ・処理済み)なら null', () => {
    const c = cloud(); c.systemSettings.adminAuth.handover = null;
    expect(handoverDecide(c, { approve: true })).toBeNull();
    const c2 = cloud(); c2.systemSettings.adminAuth.handover.status = 'approved';
    expect(handoverDecide(c2, { approve: true })).toBeNull();
  });
  it('名簿にいない新しい管理者は足す', () => {
    const c = cloud(); c.systemSettings.adminAuth.handover.newMemberId = 'zz'; c.systemSettings.adminAuth.handover.newMemberName = '職員C';
    const out = handoverDecide(c, { approve: true, now: 100, ts: 200, roleChange });
    expect(out.data.storeMembers.find(m => m.name === '職員C')).toMatchObject({ roleLabel: '管理者', isAdmin: true });
  });
  it('trial697: 日誌の担当職員にいない新しい管理者は、今日から「管理者」で足す(前の管理者は申請の役職に)', () => {
    const c = cloud(); c.systemSettings.adminAuth.handover.newMemberId = 'zz'; c.systemSettings.adminAuth.handover.newMemberName = '職員C';
    const out = handoverDecide(c, { approve: true, now: 100, today: '2026-12-07', ts: 200, roleChange });
    const st = out.data.diarySettings.staff;
    expect(st.find(x => x.name === '職員C')).toMatchObject({ role: '管理者', _from: '2026-12-07' });
    expect(st.find(x => x.name === '職員A').role).toBe('生活相談員');
    expect(st.length).toBe(3);
    expect(out.data.diarySettings._fieldTs.staff).toBe(200);
  });
  it('trial697: 日誌にもういる方は足さない(役職だけ変える)・やめた方(_to が過去)は足し直す', () => {
    const out = handoverDecide(cloud(), { approve: true, now: 100, today: '2026-12-07', ts: 200, roleChange });
    expect(out.data.diarySettings.staff.length).toBe(2);
    const c = cloud(); c.diarySettings.staff[1]._to = '2026-11-30';
    const out2 = handoverDecide(c, { approve: true, now: 100, today: '2026-12-07', ts: 200, roleChange });
    expect(out2.data.diarySettings.staff.filter(x => x.name === '職員B').length).toBe(2);
    expect(out2.data.diarySettings.staff.find(x => x.name === '職員B' && x._to).role).toBe('介護職員'); // もういない行の役職は変えない
  });
  it('パスワードのリセット: ハッシュが消え、項目時刻が刻まれる', () => {
    const d = adminPwResetApply(cloud(), 300);
    expect(d.systemSettings.adminAuth.passwordHash).toBeUndefined();
    expect(d.systemSettings.adminAuth.handover.status).toBe('pending');
    expect(d.systemSettings._fieldTs.adminAuth).toBe(300);
  });
});
