import { describe, it, expect } from 'vitest';
import { staffRolePeriods, staffRolePeriodSet, staffRoleTwins, staffRoleSame, staffRoleCopy, staffQualNeed, staffQualNeedRows } from './staffRoleMove.js';

// 架空の職員(検査用)
const mk = (o = {}) => ({ id: 'ds1', name: '検査 職員A', role: '管理者', ...o });
const T = '2026-12-23';

describe('staffRolePeriods(役職の期間)', () => {
  it('履歴が無ければ 1 つ(はじめから・終わりなし)', () => {
    expect(staffRolePeriods(mk(), 'role')).toEqual([{ from: '', to: '', val: '管理者' }]);
    expect(staffRolePeriods(mk(), 'role2')).toEqual([{ from: '', to: '', val: '' }]);
  });
  it('主と副は べつべつの期間(副だけ変わった区切りで 主は割れない)', () => {
    const st = mk({ role2: '生活相談員', _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }, { until: '2026-12-18', role: '管理者', role2: '' }] });
    expect(staffRolePeriods(st, 'role')).toEqual([{ from: '', to: '2026-12-01', val: '介護職員' }, { from: '2026-12-02', to: '', val: '管理者' }]);
    expect(staffRolePeriods(st, 'role2')).toEqual([{ from: '', to: '2026-12-18', val: '' }, { from: '2026-12-19', to: '', val: '生活相談員' }]);
  });
});

describe('staffRolePeriodSet(主の役職の いつから)', () => {
  const st = mk({ _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }] });
  it('12/2 → 12/1 に直す: 12/1 は 管理者・11/30 は 介護職員', () => {
    const r = staffRolePeriodSet(st, 'role', 1, '2026-12-01', '', T);
    expect(r.st._roles).toEqual([{ until: '2026-11-30', role: '介護職員', role2: '' }]); expect(r.st.role).toBe('管理者');
  });
  it('後ろにも直せる(今日まで)・同じ日 / 先の日 / 無い期間は 直さない', () => {
    expect(staffRolePeriodSet(st, 'role', 1, '2026-12-10', '', T).st._roles).toEqual([{ until: '2026-12-09', role: '介護職員', role2: '' }]);
    expect(staffRolePeriodSet(st, 'role', 1, '2026-12-02', '', T).err).toBe('same');
    expect(staffRolePeriodSet(st, 'role', 1, '2026-12-24', '', T).err).toBe('future');
    expect(staffRolePeriodSet(st, 'role', 5, '2026-12-01', '', T).err).toBe('none');
  });
  it('主の役職の いつまで と、最初の期間の いつから は直せない', () => {
    expect(staffRolePeriodSet(st, 'role', 1, '2026-12-02', '2026-12-20', T).err).toBe('fixed');
    expect(staffRolePeriodSet(st, 'role', 0, '2026-11-01', '2026-12-01', T).err).toBe('fixed');
  });
  it('前の期間より前・自分の終わりより後には 動かせない / あいだの日なら直せる', () => {
    const s3 = mk({ role: '生活相談員', _roles: [{ until: '2026-10-31', role: '介護職員', role2: '' }, { until: '2026-12-01', role: '管理者', role2: '' }] });
    expect(staffRolePeriodSet(s3, 'role', 2, '2026-11-01', '', T)).toEqual({ err: 'prev', at: '2026-11-01' });
    expect(staffRolePeriodSet(s3, 'role', 1, '2026-12-02', '2026-12-01', T).err).toBe('order');
    const r = staffRolePeriodSet(s3, 'role', 2, '2026-11-20', '', T);
    expect(r.st._roles).toEqual([{ until: '2026-10-31', role: '介護職員', role2: '' }, { until: '2026-11-19', role: '管理者', role2: '' }]); expect(r.st.role).toBe('生活相談員');
  });
  it('在籍の始まりの日(かそれより前)・空にすると、はじめから その役職', () => {
    const s = mk({ _from: '2026-12-01', _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }] });
    const r = staffRolePeriodSet(s, 'role', 1, '2026-12-01', '', T);
    expect(r.st._roles).toBeUndefined(); expect(r.st.role).toBe('管理者'); expect(r.st._from).toBe('2026-12-01');
    const r2 = staffRolePeriodSet(st, 'role', 1, '', '', T); expect(r2.st._roles).toBeUndefined(); expect(r2.st.role).toBe('管理者');
  });
  it('主の日付を動かしても 副の役職の期間は そのまま', () => {
    const s = mk({ role2: '生活相談員', _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }, { until: '2026-12-18', role: '管理者', role2: '' }] });
    const r = staffRolePeriodSet(s, 'role', 1, '2026-11-25', '', T);
    expect(staffRolePeriods(r.st, 'role')).toEqual([{ from: '', to: '2026-11-24', val: '介護職員' }, { from: '2026-11-25', to: '', val: '管理者' }]);
    expect(staffRolePeriods(r.st, 'role2')).toEqual(staffRolePeriods(s, 'role2'));
  });
});

describe('staffRolePeriodSet(副の役職の いつから・いつまで)', () => {
  it('履歴の無い副の役職に いつからを付ける(その前は 副の役職なし)', () => {
    const s = mk({ role2: '生活相談員', quals: ['看護師'] });
    const r = staffRolePeriodSet(s, 'role2', 0, '2026-12-19', '', T);
    expect(r.st._roles).toEqual([{ until: '2026-12-18', role: '管理者', role2: '' }]); expect(r.st.role2).toBe('生活相談員');
    expect(r.st.quals).toEqual(['看護師']); expect(r.st.id).toBe('ds1');
  });
  it('副の いつからを前に直す(主の区切りと重なっても 主は動かない)', () => {
    const s = mk({ role2: '生活相談員', _roles: [{ until: '2026-12-01', role: '介護職員', role2: '' }, { until: '2026-12-18', role: '管理者', role2: '' }] });
    const r = staffRolePeriodSet(s, 'role2', 1, '2026-11-20', '', T);
    expect(staffRolePeriods(r.st, 'role2')).toEqual([{ from: '', to: '2026-11-19', val: '' }, { from: '2026-11-20', to: '', val: '生活相談員' }]);
    expect(staffRolePeriods(r.st, 'role')).toEqual(staffRolePeriods(s, 'role'));
    expect(r.st._roles).toEqual([{ until: '2026-11-19', role: '介護職員', role2: '' }, { until: '2026-12-01', role: '介護職員', role2: '生活相談員' }]);
  });
  it('副の いつからを空に = はじめから', () => {
    const s = mk({ role2: '生活相談員', _roles: [{ until: '2026-12-18', role: '管理者', role2: '' }] });
    const r = staffRolePeriodSet(s, 'role2', 1, '', '', T); expect(r.st._roles).toBeUndefined(); expect(r.st.role2).toBe('生活相談員');
  });
  it('副の いつまでを付ける(次の日から 副の役職なし)・先の日でもよい・消すと 続く', () => {
    const s = mk({ role2: '生活相談員', _roles: [{ until: '2026-12-18', role: '管理者', role2: '' }] });
    const r = staffRolePeriodSet(s, 'role2', 1, '2026-12-19', '2026-12-31', T);
    expect(staffRolePeriods(r.st, 'role2')).toEqual([{ from: '', to: '2026-12-18', val: '' }, { from: '2026-12-19', to: '2026-12-31', val: '生活相談員' }, { from: '2027-01-01', to: '', val: '' }]);
    expect(r.st.role2).toBe(''); expect(r.st.role).toBe('管理者');
    const r2 = staffRolePeriodSet(r.st, 'role2', 1, '2026-12-19', '', T); expect(staffRolePeriods(r2.st, 'role2')).toEqual(staffRolePeriods(s, 'role2'));
  });
  it('いつから と いつまでを いっしょに直す・いつまでが いつからより前は 不可', () => {
    const s = mk({ role2: '生活相談員', _roles: [{ until: '2026-12-18', role: '管理者', role2: '' }] });
    const r = staffRolePeriodSet(s, 'role2', 1, '2026-12-01', '2026-12-20', T);
    expect(staffRolePeriods(r.st, 'role2')).toEqual([{ from: '', to: '2026-11-30', val: '' }, { from: '2026-12-01', to: '2026-12-20', val: '生活相談員' }, { from: '2026-12-21', to: '', val: '' }]);
    expect(staffRolePeriodSet(s, 'role2', 1, '2026-12-10', '2026-12-05', T).err).toBe('order');
  });
  it('次の副の役職が続いているとき: いつまでは 次の終わりより前・空にはできない', () => {
    const s = mk({ role2: '看護師', _roles: [{ until: '2026-11-30', role: '管理者', role2: '生活相談員' }] });
    expect(staffRolePeriodSet(s, 'role2', 0, '', '', T).err).toBe('needTo');
    const r = staffRolePeriodSet(s, 'role2', 0, '', '2026-11-15', T);
    expect(staffRolePeriods(r.st, 'role2')).toEqual([{ from: '', to: '2026-11-15', val: '生活相談員' }, { from: '2026-11-16', to: '', val: '看護師' }]);
  });
  it('元の行は書きかえない', () => {
    const s = mk({ role2: '生活相談員', _roles: [{ until: '2026-12-18', role: '管理者', role2: '' }] });
    const before = JSON.stringify(s); staffRolePeriodSet(s, 'role2', 1, '2026-12-01', '2026-12-31', T); expect(JSON.stringify(s)).toBe(before);
  });
});

describe('staffRoleTwins(同じ方の 同じ役職の行)', () => {
  const A = { id: 'a', name: '検査 前任', role: '生活相談員', _roles: [{ until: '2026-11-30', role: '管理者', role2: '' }] };   // 名簿に出ている行(日付を直した)
  const B = { id: 'b', name: '検査　前任', role: '生活相談員', _roles: [{ until: '2026-12-01', role: '管理者', role2: '' }] };  // 名簿に出ていない行(承認の日のまま)
  it('同じ名前で 今日の役職が同じ行は ふたご(名前の空白の違いは 同じ)', () => {
    expect(staffRoleTwins([A, B], 0, T)).toEqual([1]); expect(staffRoleTwins([A, B], 1, T)).toEqual([0]);
    expect(staffRoleSame(A, B)).toBe(false);
  });
  it('「過去の職員」に移った行も、在籍の最後の日の役職が同じなら ふたご', () => {
    const Bp = { ...B, _to: '2026-12-18' }; expect(staffRoleTwins([A, Bp], 0, T)).toEqual([1]);
  });
  it('役職ごとに 2 行ある兼務の方(主の役職がちがう)・ほかの方・1 日だけの手伝いは ふたごではない', () => {
    const me = { id: 'm', name: '検査 兼任', role: '管理者', role2: '生活相談員' };
    const old = { id: 'o', name: '検査 兼任', role: '生活相談員', _to: '2026-12-18' };
    const other = { id: 'x', name: '検査 別人', role: '管理者' };
    const help = { id: 'h', name: '検査 兼任', role: '管理者', _tempHelp: true };
    expect(staffRoleTwins([me, old, other, help], 0, T)).toEqual([]);
  });
  it('staffRoleCopy: 役職の履歴だけ写す(在籍・id は そのまま)', () => {
    const Bp = { ...B, _to: '2026-12-18', quals: ['看護師'] }; const r = staffRoleCopy(A, Bp);
    expect(r.id).toBe('b'); expect(r._to).toBe('2026-12-18'); expect(r.quals).toEqual(['看護師']); expect(staffRoleSame(A, r)).toBe(true);
    const r2 = staffRoleCopy({ role: '管理者' }, Bp); expect(r2._roles).toBeUndefined(); expect(r2.role).toBe('管理者');
  });
});

describe('資格が要る役職(生活相談員・機能訓練指導員・看護師)', () => {
  const q = (o) => ({ id: 'n1', name: '検査 職員B', role: '生活相談員', ...o });
  it('staffQualNeed: 資格が無ければ その役職を返す・あれば 空・要らない役職は 空', () => {
    expect(staffQualNeed(q(), T)).toEqual(['生活相談員']);
    expect(staffQualNeed(q({ quals: ['社会福祉士', ''] }), T)).toEqual([]);
    expect(staffQualNeed(q({ quals: ['', ''] }), T)).toEqual(['生活相談員']);
    expect(staffQualNeed(q({ role: '介護職員' }), T)).toEqual([]);
    expect(staffQualNeed(q({ role: '管理者', role2: '機能訓練指導員' }), T)).toEqual(['機能訓練指導員']);
  });
  it('足した行は 保存を止める・前から資格が空の行は 止めない', () => {
    expect(staffQualNeedRows([q()], [], T).map(x => x.id)).toEqual(['n1']);
    expect(staffQualNeedRows([q()], [q()], T)).toEqual([]);
    expect(staffQualNeedRows([q({ quals: ['社会福祉士'] })], [], T)).toEqual([]);
  });
  it('資格が要る役職に 変えた / 副で付けた・資格を消した ときは 止める', () => {
    expect(staffQualNeedRows([q()], [q({ role: '介護職員' })], T).length).toBe(1);
    expect(staffQualNeedRows([q({ role: '管理者', role2: '看護師' })], [q({ role: '管理者' })], T)[0].roles).toEqual(['看護師']);
    expect(staffQualNeedRows([q()], [q({ quals: ['社会福祉士'] })], T).length).toBe(1);
  });
  it('同じ名前の行に資格があれば よい・応援 / 在籍の終わった方 / 名前の無い行は 見ない', () => {
    expect(staffQualNeedRows([q(), { id: 'n2', name: '検査　職員B', role: '管理者', quals: ['介護福祉士'] }], [], T)).toEqual([]);
    expect(staffQualNeedRows([q({ _ouen: true })], [], T)).toEqual([]);
    expect(staffQualNeedRows([q({ _to: '2026-12-01' })], [], T)).toEqual([]);
    expect(staffQualNeedRows([q({ name: '' })], [], T)).toEqual([]);
  });
});
