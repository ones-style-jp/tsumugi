import { describe, it, expect } from 'vitest';
import { staffRoleStarted, staffRoleMove } from './staffRoleMove.js';

// 架空の職員(検査用)
const mk = (o = {}) => ({ id: 'ds1', name: '検査 職員A', role: '管理者', ...o });

describe('staffRoleStarted(もう始まっている役職の変更)', () => {
  it('履歴が無ければ 空', () => { expect(staffRoleStarted(mk(), '2026-12-23')).toEqual([]); });
  it('12/2 から 管理者(その前は 介護職員)', () => {
    const st = mk({ _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }] });
    expect(staffRoleStarted(st, '2026-12-23')).toEqual([{ from: '2026-12-02', role: '管理者', role2: '', prevRole: '介護職員', prevRole2: '' }]);
  });
  it('先の日からの変更(予定)は 入れない', () => {
    const st = mk({ role: '生活相談員', _roles: [{ until: '2026-12-31', role: '介護職員', role2: '' }] });
    expect(staffRoleStarted(st, '2026-12-23')).toEqual([]);
  });
});

describe('staffRoleMove(役職の変更の日付を直す)', () => {
  const st = mk({ _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }] });
  it('12/2 → 12/1 に直す: 12/1 は 管理者・11/30 は 介護職員', () => {
    const r = staffRoleMove(st, '2026-12-02', '2026-12-01', '2026-12-23');
    expect(r.st._roles).toEqual([{ until: '2026-11-30', role: '介護職員', role2: '' }]);
    expect(r.st.role).toBe('管理者');
  });
  it('後ろにも直せる(今日まで)', () => {
    const r = staffRoleMove(st, '2026-12-02', '2026-12-10', '2026-12-23');
    expect(r.st._roles).toEqual([{ until: '2026-12-09', role: '介護職員', role2: '' }]);
  });
  it('同じ日・先の日・無い変更は 直さない', () => {
    expect(staffRoleMove(st, '2026-12-02', '2026-12-02', '2026-12-23').err).toBe('same');
    expect(staffRoleMove(st, '2026-12-02', '2026-12-24', '2026-12-23').err).toBe('future');
    expect(staffRoleMove(st, '2026-12-05', '2026-12-01', '2026-12-23').err).toBe('none');
    expect(staffRoleMove(mk(), '2026-12-02', '2026-12-01', '2026-12-23').err).toBe('none');
  });
  it('前の変更より前・次の変更より後には 動かせない', () => {
    const s3 = mk({ role: '生活相談員', _roles: [{ until: '2026-10-31', role: '介護職員', role2: '' }, { until: '2026-12-01', role: '管理者', role2: '' }] });
    expect(staffRoleMove(s3, '2026-12-02', '2026-11-01', '2026-12-23')).toEqual({ err: 'prev', at: '2026-11-01' });
    expect(staffRoleMove(s3, '2026-11-01', '2026-12-02', '2026-12-23')).toEqual({ err: 'next', at: '2026-12-02' });
    // あいだの日なら 直せる(ほかの区切りは そのまま)
    const r = staffRoleMove(s3, '2026-12-02', '2026-11-20', '2026-12-23');
    expect(r.st._roles).toEqual([{ until: '2026-10-31', role: '介護職員', role2: '' }, { until: '2026-11-19', role: '管理者', role2: '' }]);
    expect(r.st.role).toBe('生活相談員');
  });
  it('在籍の始まりの日(かそれより前)にすると、はじめから その役職', () => {
    const s = mk({ _from: '2026-12-01', _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }] });
    const r = staffRoleMove(s, '2026-12-02', '2026-12-01', '2026-12-23');
    expect(r.st._roles).toBeUndefined(); expect(r.st.role).toBe('管理者'); expect(r.st._from).toBe('2026-12-01');
  });
  it('副の役職の変更も 同じように直せる・ほかの項目は変えない', () => {
    const s = mk({ role2: '生活相談員', quals: ['看護師'], _roles: [{ until: '2026-12-18', role: '管理者', role2: '' }] });
    const r = staffRoleMove(s, '2026-12-19', '2026-12-01', '2026-12-23');
    expect(r.st._roles).toEqual([{ until: '2026-11-30', role: '管理者', role2: '' }]);
    expect(r.st.role2).toBe('生活相談員'); expect(r.st.quals).toEqual(['看護師']); expect(r.st.id).toBe('ds1');
  });
  it('元の行は書きかえない', () => {
    const before = JSON.stringify(st); staffRoleMove(st, '2026-12-02', '2026-12-01', '2026-12-23'); expect(JSON.stringify(st)).toBe(before);
  });
});
