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
