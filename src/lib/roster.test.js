import { describe, it, expect } from 'vitest';
import { rosterSlotNow, rosterHelpOn, rosterMemberShown, rosterIsOuen, rosterOrphans, rosterAdopt, rosterSyncMembers, rosterMergeDraft } from './roster.js';

const T = '2026-12-19';
const at = (h, m) => new Date(2026, 11, 19, h, m);

describe('従業員名簿の決まり(trial780)', () => {
  it('いまの時間帯: 午後の開始から午後', () => {
    const fi = { serviceTimeAM: '9:00〜12:10', serviceTimePM: '13:25〜16:35' };
    expect(rosterSlotNow(fi, at(13, 24))).toBe('AM');
    expect(rosterSlotNow(fi, at(13, 25))).toBe('PM');
    expect(rosterSlotNow({ serviceTimeAM: '9:00〜12:10' }, at(12, 11))).toBe('PM');
    expect(rosterSlotNow({}, at(11, 59))).toBe('AM');
    expect(rosterSlotNow({}, at(12, 0))).toBe('PM');
  });

  it('この日だけの方: その日だけ・午前だけの方は午後に出さない', () => {
    const staff = [
      { id: 's1', name: '応援 一郎', role: '介護職員', ampm: 'AM', _tempHelp: true, _helpDate: T },
      { id: 's2', name: '応援 二郎', role: '機能訓練指導員', ampm: 'PM', _tempHelp: true, _helpDate: T },
      { id: 's3', name: '応援 三郎', role: '介護職員', ampm: 'both', _tempHelp: true, _helpDate: T },
      { id: 's4', name: '応援 四郎', role: '介護職員', ampm: 'both', _tempHelp: true, _helpDate: '2026-12-18' },
      { id: 's5', name: '応援 五郎', role: '介護職員', ampm: 'both', _tempHelp: true },
      { id: 'ds1', name: '見本 職員', role: '介護職員' },
    ];
    expect(rosterHelpOn(staff, T, 'AM').map(s => s.id)).toEqual(['s1', 's3']);
    expect(rosterHelpOn(staff, T, 'PM').map(s => s.id)).toEqual(['s2', 's3']);
    // 最初の画面(strict=false): 午前だけの方は午後に消える。午後だけの方は朝から出る
    expect(rosterHelpOn(staff, T, 'AM', false).map(s => s.id)).toEqual(['s1', 's2', 's3']);
    expect(rosterHelpOn(staff, T, 'PM', false).map(s => s.id)).toEqual(['s2', 's3']);
    expect(rosterHelpOn(staff, '2026-12-20', 'AM', false)).toEqual([]);
  });

  it('最初の画面に出すか: 行が無い方は出す・在籍の終わった方は出さない・管理者は必ず', () => {
    const staff = [
      { id: 'a', name: '見本 花子', role: '介護職員', _to: '2026-12-18' },
      { id: 'b', name: '見本 次郎', role: '介護職員', _from: '2026-12-01' },
      { id: 'c', name: '見本 三郎', role: '介護職員', _from: '2026-12-25' },
      { id: 'h', name: '見本 四郎', role: '介護職員', _tempHelp: true, _helpDate: T },
    ];
    expect(rosterMemberShown({ id: 1, name: '見本　花子' }, staff, T)).toBe(false);
    expect(rosterMemberShown({ id: 1, name: '見本 花子', isAdmin: true }, staff, T)).toBe(true);
    expect(rosterMemberShown({ id: 2, name: '見本 次郎' }, staff, T)).toBe(true);
    expect(rosterMemberShown({ id: 3, name: '見本 三郎' }, staff, T)).toBe(false); // いつから が先
    expect(rosterMemberShown({ id: 4, name: '見本 四郎' }, staff, T)).toBe(true);  // この日だけの行しか無い = 行が無い方
    expect(rosterMemberShown({ id: 5, name: '見本 五郎' }, staff, T)).toBe(true);
    // 最後の勤務日の当日は出る
    expect(rosterMemberShown({ id: 1, name: '見本 花子' }, staff, '2026-12-18')).toBe(true);
  });

  it('応援の印', () => {
    const staff = [{ id: 'a', name: '代表 太郎', role: '介護職員', _ouen: true }, { id: 'b', name: '見本 次郎', role: '介護職員' }];
    expect(rosterIsOuen(staff, '代表　太郎', T)).toBe(true);
    expect(rosterIsOuen(staff, '見本 次郎', T)).toBe(false);
    expect(rosterIsOuen(staff, 'いない 方', T)).toBe(false);
  });

  it('最初の画面にだけいる方を名簿に入れる', () => {
    const staff = [{ id: 'ds1', name: '見本 次郎', role: '介護職員' }, { id: 's9', name: '見本 花子', role: '看護師', _tempHelp: true, _helpDate: '2026-12-10' }];
    const members = [
      { id: 'm1', name: '見本 次郎', roleLabel: '介護職員' },
      { id: 'm2', name: '見本 花子', roleLabel: '看護師' },
      { id: 'm3', name: '見本 五郎', roleLabel: '送迎', lastName: '見本', firstName: '五郎' },
      { id: 'm4', name: '見本 五郎', roleLabel: '介護職員' },
      { id: 'hq_viewer', name: '管理局', roleLabel: '管理者' },
    ];
    expect(rosterOrphans(staff, members).map(m => m.id)).toEqual(['m2', 'm3']);
    const r = rosterAdopt(staff, members, T, ['管理者', '生活相談員', '機能訓練指導員', '看護師', '介護職員'], 1000);
    expect(r.added.map(m => m.id)).toEqual(['m2', 'm3']);
    const hana = r.staff.find(s => !s._tempHelp && s.name === '見本 花子');
    expect(hana).toMatchObject({ role: '看護師', _from: T, _syncedFromMemberId: 'm2' }); // この日だけの行がある方は いつから=今日
    const goro = r.staff.find(s => s.name === '見本 五郎');
    expect(goro).toMatchObject({ id: 'ds_sync_m3', role: '介護職員', lastName: '見本', firstName: '五郎' }); // 一覧に無い役職は介護職員
    expect(rosterOrphans(r.staff, members)).toEqual([]);
    expect(staff.length).toBe(2); // 元の並びは書きかえない
  });

  it('保存のとき: 名前の直し・完全に消した方・在籍の終わった方', () => {
    const prev = [
      { id: 'ds1', name: '見本 次郎', role: '介護職員' },
      { id: 'ds2', name: '見本 花子', role: '看護師' },
      { id: 'ds3', name: '見本 三郎', role: '介護職員' },
      { id: 'ds4', name: '管理 者子', role: '管理者' },
      { id: 'ds6', name: '見本 六郎', role: '介護職員' },
    ];
    const cur = [
      { id: 'ds1', name: '見本 治郎', role: '介護職員' },                     // 名前を直した
      { id: 'ds2', name: '見本 花子', role: '看護師', _to: '2026-12-01' },     // 在籍が終わった
      // ds3・ds4 は この画面で完全に消した。ds6 は 行が無くなっただけ(古い下書き)
    ];
    const members = [
      { id: 'm1', name: '見本 次郎', roleLabel: '介護職員' },
      { id: 'm2', name: '見本 花子', roleLabel: '看護師' },
      { id: 'm3', name: '見本 三郎', roleLabel: '介護職員' },
      { id: 'm4', name: '管理 者子', roleLabel: '管理者', isAdmin: true },
      { id: 'm5', name: '前から いる', roleLabel: '介護職員' },
      { id: 'm6', name: '見本 六郎', roleLabel: '介護職員' },
    ];
    const r = rosterSyncMembers(prev, cur, members, new Set(['見本　三郎', '管理 者子']), 5000);
    expect(r.removed).toEqual(['m3']);                                   // 管理者は消さない・行が無くなっただけの方も消さない
    expect(r.members.map(m => m.id)).toEqual(['m1', 'm2', 'm4', 'm5', 'm6']);
    expect(r.members[0]).toMatchObject({ id: 'm1', name: '見本 治郎', lastName: '見本', firstName: '治郎', _savedAt: 5000 });
    expect(r.members[1]).toEqual(members[1]);
  });

  it('保存のとき: 同じ名前の行がほかに残っていれば 名前を書きかえない・消さない', () => {
    const prev = [{ id: 'a', name: '見本 次郎', role: '介護職員' }, { id: 'b', name: '見本 次郎', role: '看護師' }];
    const cur = [{ id: 'a', name: '見本 治郎', role: '介護職員' }, { id: 'b', name: '見本 次郎', role: '看護師' }];
    const r = rosterSyncMembers(prev, cur, [{ id: 'm1', name: '見本 次郎', roleLabel: '看護師' }], new Set(['見本 次郎']), 1);
    expect(r.members).toEqual([{ id: 'm1', name: '見本 次郎', roleLabel: '看護師' }]); expect(r.removed).toEqual([]);
  });

  it('保存のとき: 下書きと いまの店舗データを合わせる(ほかの端末が足した行を落とさない)', () => {
    const base = new Set(['a', 'b']);
    const draft = [{ id: 'a', name: '見本 次郎' }, { id: 'n1', name: '見本 新人' }];            // b を消して n1 を足した
    const latest = [{ id: 'a', name: '見本 次郎' }, { id: 'b', name: '見本 花子' }, { id: 's9', name: '応援 一郎', _tempHelp: true, _helpDate: T }, { id: 'ds_sync_m7', name: '見本 七郎' }];
    expect(rosterMergeDraft(draft, latest, base, true).map(r => r.id)).toEqual(['a', 'n1', 's9', 'ds_sync_m7']); // b は戻らない・ほかの端末の 2 行は残る
    expect(rosterMergeDraft(draft, latest, base, false)).toBe(latest);                                           // さわっていない → いまの店舗データ
    expect(rosterMergeDraft(draft, [], base, false)).toBe(draft);
    expect(rosterMergeDraft(draft, latest, null, true)).toBe(draft);
  });
});

import { rosterNameKey, rosterPinIndex, rosterPinIdOf, rosterSetSameName, rosterSameNameRoles } from './roster.js';
describe('trial781 同じ名前 = 同じ方', () => {
  it('名前の鍵: 空白と 髙 / 高 を同じに見る', () => {
    expect(rosterNameKey('髙橋　太郎')).toBe(rosterNameKey('高橋 太郎'));
    expect(rosterNameKey('山﨑花子')).toBe(rosterNameKey('山崎 花子'));
    expect(rosterNameKey('検 介護')).not.toBe(rosterNameKey('検 看護'));
  });
  it('PIN: 結び先の番号が一覧に出ていなくても 同じ名前なら その方の PIN', () => {
    const members = [{ id: 'm1', name: '検 管理' }, { id: 'm9', name: '検 管理' }, { id: 'm2', name: '検 介護' }];
    const idx = rosterPinIndex([{ member_id: 'm9', has_pin: true, is_active: true, name: '検 管理' }, { member_id: 'm2', has_pin: false, is_active: true }, { member_id: 'gone', has_pin: true, is_active: true, name: '検　前の方' }, { member_id: 'm3', has_pin: true, is_active: false, name: '検 退職' }], members, []);
    expect(rosterPinIdOf(idx, { id: 'm9', name: '検 管理' })).toBe('m9');
    expect(rosterPinIdOf(idx, { id: 'm1', name: '検 管理' })).toBe('m9');       // 役職ちがいの行
    expect(rosterPinIdOf(idx, { id: 'ds_x', name: '検 前の方' })).toBe('gone'); // 作り直した行(登録したときの名前で)
    expect(rosterPinIdOf(idx, { id: 'm2', name: '検 介護' })).toBe('');         // PIN なし
    expect(rosterPinIdOf(idx, { id: 'm3', name: '検 退職' })).toBe('');         // 止めたログイン
  });
  it('在籍: いま出ている同じ名前の行にも入る・前の行とこの日だけの行は触らない', () => {
    const staff = [
      { id: 'a', name: '検 管理', role: '管理者' },
      { id: 'b', name: '検　管理', role: '生活相談員', _from: '2026-10-01' },
      { id: 'c', name: '検 管理', role: '介護職員', _from: '2026-01-01', _to: '2026-06-30' },
      { id: 'h', name: '検 管理', role: '介護職員', _tempHelp: true, _helpDate: '2026-12-19' },
      { id: 'd', name: '検 介護', role: '介護職員' },
    ];
    const r = rosterSetSameName(staff, 0, '_from', '2026-04-01', '2026-12-19');
    expect(r[0]._from).toBe('2026-04-01'); expect(r[1]._from).toBe('2026-04-01');
    expect(r[2]._from).toBe('2026-01-01'); expect(r[3]._from).toBeUndefined(); expect(r[4]._from).toBeUndefined();
    const r2 = rosterSetSameName(staff, 1, '_to', '2026-12-31', '2026-12-19');
    expect(r2[0]._to).toBe('2026-12-31'); expect(r2[2]._to).toBe('2026-06-30');
    // 一緒に外した 2 行は、復帰(いつまでを空に)でも一緒に戻る。前から終わっていた行(別の日)は戻さない
    const out2 = rosterSetSameName(staff, 0, '_to', '2026-12-18', '2026-12-19');
    expect(out2[0]._to).toBe('2026-12-18'); expect(out2[1]._to).toBe('2026-12-18');
    const back = rosterSetSameName(out2, 1, '_to', '', '2026-12-19');
    expect(back[0]._to).toBe(''); expect(back[1]._to).toBe(''); expect(back[2]._to).toBe('2026-06-30');
    expect(rosterSameNameRoles(staff, 0, '2026-12-19')).toEqual(['生活相談員']);
    expect(rosterSameNameRoles(staff, 4, '2026-12-19')).toEqual([]);
  });
});

import { rosterPeople, rosterRoleEntry } from './roster.js';
describe('trial782 最初の画面・スタッフ切替は 1 人 1 つ', () => {
  it('同じ名前の候補を 1 つに: 主 = 管理者の行・ほかは roles', () => {
    const p = rosterPeople([
      { id: 'm2', name: '検 管理', roleLabel: '生活相談員' },
      { id: 'm1', name: '検　管理', roleLabel: '管理者', role2: '生活相談員', isAdmin: true },
      { id: 'm3', name: '検 介護', roleLabel: '介護職員', role2: '看護師' },
      { id: 'm4', name: '検 看護', roleLabel: '看護師' },
      { id: 'm5', name: '検 看護', roleLabel: '看護師' }, // 同じ役職の重なり
    ]);
    expect(p.map(x => x.id)).toEqual(['m1', 'm3', 'm4']);
    expect(p[0].roleLabel).toBe('管理者'); expect(p[0].roles).toEqual(['管理者', '生活相談員']); expect(p[0].isAdmin).toBe(true);
    expect(p[1].roles).toEqual(['介護職員', '看護師']); expect(p[1].role2).toBe('看護師');
    expect(p[2].roles).toBeUndefined(); expect(p[2].role2).toBeUndefined();
  });
  it('管理者の行が無ければ 先頭の候補が主', () => {
    const p = rosterPeople([{ id: 'a', name: '検 兼務', roleLabel: '看護師' }, { id: 'b', name: '検 兼務', roleLabel: '機能訓練指導員' }]);
    expect(p).toHaveLength(1); expect(p[0].id).toBe('a'); expect(p[0].roles).toEqual(['看護師', '機能訓練指導員']);
  });
  it('副の役職で入る 1 件: 番号は同じ・管理者の権限は付かない', () => {
    const p = rosterPeople([{ id: 'm1', name: '検 管理', roleLabel: '管理者', role2: '生活相談員', isAdmin: true }])[0];
    const e = rosterRoleEntry(p, '生活相談員');
    expect(e.id).toBe('m1'); expect(e.roleLabel).toBe('生活相談員'); expect(e.isAdmin).toBe(false); expect(e.subOf).toBe('管理者'); expect(e.role2).toBeUndefined();
    expect(rosterRoleEntry(p, '管理者')).toBe(p);
    const d = rosterPeople([{ id: 'x', name: '検 代行', roleLabel: '生活相談員', role2: '管理者' }])[0];
    expect(d.isAdmin).toBe(false); expect(rosterRoleEntry(d, '管理者').isAdmin).toBe(true);
  });
});

// ★ trial784: 応援用の PIN(出す・期限を合わせる・止める)
import { rosterOuenPinPlan, rosterOuenPinOf } from './roster.js';
describe('rosterOuenPinPlan', () => {
  const T = '2026-12-19';
  const row = (o) => ({ id: 'a', name: '見本 応援', role: '介護職員', _ouen: true, _from: '2026-12-01', _to: '2026-12-25', ...o });
  it('応援・いつまで が今日以降・PIN なし → 出す', () => {
    expect(rosterOuenPinPlan([row()], {}, T)).toEqual({ issue: [{ id: 'a', name: '見本 応援', until: '2026-12-25' }], extend: [], revoke: [] });
  });
  it('いつまで が空・過ぎている・所属の行・名前なし・この日だけ は 出さない', () => {
    const st = [row({ _to: '' }), row({ id: 'b', name: '見本 二郎', _to: '2026-12-18' }), row({ id: 'c', name: '見本 三郎', _ouen: false }), row({ id: 'd', name: '' }), row({ id: 'e', name: '見本 五郎', _tempHelp: true })];
    expect(rosterOuenPinPlan(st, {}, T).issue).toEqual([]);
  });
  it('ご自身のログインがある方には出さない', () => {
    expect(rosterOuenPinPlan([row()], {}, T, () => true).issue).toEqual([]);
  });
  it('同じ名前の行が 2 つあっても 1 つだけ', () => {
    const st = [row(), row({ id: 'b', role: '看護職員' })];
    expect(rosterOuenPinPlan(st, {}, T).issue.map(x => x.id)).toEqual(['a']);
    expect(rosterOuenPinPlan(st, { b: { pin: '4821', until: '2026-12-25' } }, T).issue).toEqual([]);
  });
  it('期限が 行の いつまで と違う → 期限を合わせる(番号はそのまま)', () => {
    const r = rosterOuenPinPlan([row({ _to: '2026-12-28' })], { a: { pin: '4821', until: '2026-12-25' } }, T);
    expect(r).toEqual({ issue: [], extend: [{ id: 'a', name: '見本 応援', until: '2026-12-28' }], revoke: [] });
  });
  it('同じなら 何もしない・いつまで が空なら そのまま', () => {
    expect(rosterOuenPinPlan([row()], { a: { pin: '4821', until: '2026-12-25' } }, T)).toEqual({ issue: [], extend: [], revoke: [] });
    expect(rosterOuenPinPlan([row({ _to: '' })], { a: { pin: '4821', until: '2026-12-25' } }, T)).toEqual({ issue: [], extend: [], revoke: [] });
  });
  it('行が無い・所属に変えた・いつまで を過ぎた → 止める', () => {
    const p = { a: { pin: '4821', until: '2026-12-25' } };
    expect(rosterOuenPinPlan([], p, T).revoke).toEqual(['a']);
    expect(rosterOuenPinPlan([row({ _ouen: false })], p, T).revoke).toEqual(['a']);
    expect(rosterOuenPinPlan([row({ _to: '2026-12-18' })], p, T).revoke).toEqual(['a']);
  });
  it('rosterOuenPinOf: 自分の行・同じ名前の行の PIN', () => {
    const st = [row(), row({ id: 'b', role: '看護職員' }), row({ id: 'c', name: '見本 別人' })];
    const p = { a: { pin: '4821', until: '2026-12-25' } };
    expect(rosterOuenPinOf(st, p, st[0])).toEqual({ id: 'a', pin: '4821', until: '2026-12-25' });
    expect(rosterOuenPinOf(st, p, st[1])).toEqual({ id: 'a', pin: '4821', until: '2026-12-25' });
    expect(rosterOuenPinOf(st, p, st[2])).toBe(null);
  });
});

import { rosterDiaryAdd, rosterDiaryRowShown } from './roster.js';
describe('trial797 日誌の「担当者を追加」= 応援として名簿へ', () => {
  const base = [{ id: 'ds1', name: '見本 次郎', role: '介護職員', _from: '2026-01-01' }, { id: 'ds2', name: '見本 三郎', role: '看護師', _from: '2026-01-01', _to: '2026-12-10' }];
  it('ふつうは 応援の行(その日から その日まで)・この日だけの印は付けない', () => {
    const r = rosterDiaryAdd(base, { name: ' 応援 一郎 ', role: '介護職員', ampm: 'AM' }, T, '', 111);
    expect(r).toEqual({ id: 's111', name: '応援 一郎', role: '介護職員', ampm: 'AM', _ouen: true, _from: T, _to: T, _viaDiary: true });
  });
  it('いつまで を入れると その日まで。前の日・形の違う日付は その日だけ', () => {
    expect(rosterDiaryAdd(base, { name: '応援 一郎', role: '介護職員' }, T, '2026-12-25', 1)._to).toBe('2026-12-25');
    expect(rosterDiaryAdd(base, { name: '応援 一郎', role: '介護職員' }, T, '2026-12-18', 1)._to).toBe(T);
    expect(rosterDiaryAdd(base, { name: '応援 一郎', role: '介護職員' }, T, '12/25', 1)._to).toBe(T);
    expect(rosterDiaryAdd(base, { name: '応援 一郎', role: '介護職員' }, T, '2026-12-25', 1).ampm).toBe('both');
  });
  it('役職が管理者の方は 今までどおり この日だけ(名簿・最初の画面に出さない)', () => {
    const r = rosterDiaryAdd(base, { name: '応援 一郎', role: '管理者', ampm: 'both' }, T, '2026-12-25', 5);
    expect(r).toEqual({ id: 's5', name: '応援 一郎', role: '管理者', ampm: 'both', _tempHelp: true, _helpDate: T });
  });
  it('その日 名簿に在籍している方と同じ名前(空白・髙 / 高 のちがいも)は この日だけ。在籍が終わった方と同じ名前は 応援の行', () => {
    expect(rosterDiaryAdd(base, { name: '見本　次郎', role: '看護師' }, T, '', 1)._tempHelp).toBe(true);
    expect(rosterDiaryAdd([{ id: 'a', name: '髙橋 見本', role: '介護職員' }], { name: '高橋見本', role: '看護師' }, T, '', 1)._tempHelp).toBe(true);
    const r = rosterDiaryAdd(base, { name: '見本 三郎', role: '看護師' }, T, '', 1);
    expect(r._ouen).toBe(true); expect(r._tempHelp).toBeUndefined();
    // この日だけの行(前に日誌で足した方)と同じ名前でも 応援の行
    expect(rosterDiaryAdd([{ id: 'h', name: '応援 一郎', role: '介護職員', _tempHelp: true, _helpDate: T }], { name: '応援 一郎', role: '介護職員' }, T, '', 1)._ouen).toBe(true);
  });
  it('名前が空・日付が無いときは 足さない', () => {
    expect(rosterDiaryAdd(base, { name: '  ', role: '介護職員' }, T, '', 1)).toBe(null);
    expect(rosterDiaryAdd(base, { name: '応援 一郎', role: '介護職員' }, '', '', 1)).toBe(null);
  });
  it('足した行は 応援用の PIN の対象(いつまで が今日以降)・過ぎた日の行は対象でない', () => {
    const r = rosterDiaryAdd(base, { name: '応援 一郎', role: '介護職員' }, T, '2026-12-25', 7);
    expect(rosterOuenPinPlan([...base, r], {}, T, () => false).issue).toEqual([{ id: 's7', name: '応援 一郎', until: '2026-12-25' }]);
    const old = rosterDiaryAdd(base, { name: '応援 二郎', role: '介護職員' }, '2026-12-10', '', 8);
    expect(rosterOuenPinPlan([...base, old], {}, T, () => false).issue).toEqual([]);
    expect(rosterIsOuen([...base, r], '応援 一郎', T)).toBe(true);
  });
  it('最初の画面: 午前だけの方は 午後になったら出さない。午後だけの方は 朝から出す。名簿で足した方は いつも出す', () => {
    const am = { _viaDiary: true, ampm: 'AM' }, pm = { _viaDiary: true, ampm: 'PM' };
    expect(rosterDiaryRowShown(am, 'AM')).toBe(true); expect(rosterDiaryRowShown(am, 'PM')).toBe(false);
    expect(rosterDiaryRowShown(pm, 'AM')).toBe(true); expect(rosterDiaryRowShown(pm, 'PM')).toBe(true);
    expect(rosterDiaryRowShown({ ampm: 'AM' }, 'PM')).toBe(true); expect(rosterDiaryRowShown({ _viaDiary: true, ampm: 'both' }, 'PM')).toBe(true);
  });
});
