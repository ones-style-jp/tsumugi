import { describe, it, expect } from 'vitest';
import { meetPackExpiresAt, meetPackSettings, buildMeetPackData, meetPackEncrypt, meetPackDecrypt, meetPackPinOk, meetPackFailState, meetPackFailNote, meetPackStorePin, meetPackPinClean } from './meetPack.js';

// 見本(架空)
const ad = () => ({
  patients: [{ id: 23, name: '見本 一郎', personalFile: { meetings: [{ id: 'm1', date: '2026-11-01' }] } }, { id: 24, name: '見本 二郎' }],
  ticketRecords: [{ id: 'a', patientId: 23, _savedAt: 5, tokki: '前' }, { id: 'b', patientId: 24, _savedAt: 5 }],
  fitnessRecords: [{ id: 'f', patientId: 23 }, { id: 'g', patientId: 24 }],
  monitoringRecords: [{ id: 'mo', patientId: 23 }],
  transportPlans: { '2026-12-08_AM': { cars: {} }, '2026-10-01_AM': { cars: {} }, '2027-03-01_AM': { cars: {} } },
  monthlyShifts: { '2026-12': { 23: { '8_AM': '出' }, 24: { '8_AM': '出' } } },
  systemSettings: { facilityInfo: { name: '見本の事業所' }, adminAuth: { passwordHash: 'x' }, careManagers: [{ id: 'c', name: '見本 ケアマネ', businessCard: [{ data: 'big' }] }] },
  diarySettings: { staff: [{ id: 's', name: '職員A', role: '管理者', pinHash: 'y' }] },
  storeMembers: [{ id: 'm', name: '職員A', isAdmin: true, pinHash: 'z' }],
});
const NOW = new Date(2026, 11, 7, 10, 0, 0).getTime();

describe('会議の控え(trial699)', () => {
  it('期限は会議の日の翌日の終わり', () => {
    const t = new Date(meetPackExpiresAt('2026-12-09', NOW)); expect([t.getFullYear(), t.getMonth() + 1, t.getDate(), t.getHours()]).toEqual([2026, 12, 10, 23]);
    expect(meetPackExpiresAt('', NOW)).toBe(NOW + 2 * 86400000);
    // trial707: 残す期間
    const dd = (k) => { const t2 = new Date(meetPackExpiresAt('2026-12-09', NOW, k)); return [t2.getMonth() + 1, t2.getDate(), t2.getHours(), t2.getMinutes()]; };
    expect(dd(0)).toEqual([12, 9, 23, 59]); expect(dd(1)).toEqual([12, 10, 23, 59]); expect(dd(3)).toEqual([12, 12, 23, 59]); expect(dd(7)).toEqual([12, 16, 23, 59]);
    expect(dd(99)).toEqual([12, 10, 23, 59]); expect(dd('x')).toEqual([12, 10, 23, 59]);
    expect(meetPackExpiresAt('', NOW, 0)).toBe(NOW + 86400000);
  });
  it('持ち出さない: パスワードの控え・名刺の画像・職員の暗証の控え', () => {
    const s = meetPackSettings(ad().systemSettings); expect(s.adminAuth).toBeUndefined(); expect(s.careManagers[0].businessCard).toBeUndefined(); expect(s.facilityInfo.name).toBe('見本の事業所');
    const d = buildMeetPackData(ad(), 23, [], NOW); expect(JSON.stringify(d)).not.toMatch(/pinHash|passwordHash/);
  });
  it('その方の分だけ・次回の予定に要る送迎表だけ・提供記録はサーバーの新しい方', () => {
    const d = buildMeetPackData(ad(), 23, [{ rec: { id: 'a', patientId: 23, _savedAt: 9, tokki: '新' } }, { rec: { id: 'c', patientId: 23, _savedAt: 3 } }, { rec: { id: 'x', patientId: 24 } }, { rec: { id: 'd', patientId: 23 }, deleted: true }], NOW);
    expect(d.patients.map(p => p.id)).toEqual([23]);
    expect(d.ticketRecords.map(r => r.id).sort()).toEqual(['a', 'c']); expect(d.ticketRecords.find(r => r.id === 'a').tokki).toBe('新');
    expect(d.fitnessRecords.length).toBe(1); expect(Object.keys(d.transportPlans)).toEqual(['2026-12-08_AM']);
    expect(d.monthlyShifts['2026-12'][24]).toBeUndefined(); expect(d.monthlyShifts['2026-12'][23]).toBeTruthy();
    expect(d.patients[0].personalFile.meetings.length).toBe(1);
  });
  it('暗号: 番号が合えば戻る・ちがえば null・短い番号は断る', async () => {
    const blob = await meetPackEncrypt({ a: 1, name: '見本 一郎' }, '246813', 1000);
    expect(JSON.stringify(blob)).not.toContain('見本');
    expect(await meetPackDecrypt(blob, '246813')).toEqual({ a: 1, name: '見本 一郎' });
    expect(await meetPackDecrypt(blob, '246814')).toBeNull();
    expect(meetPackPinOk('12345')).toBe(false); expect(meetPackPinOk('123456')).toBe(true); expect(meetPackPinOk('12a456')).toBe(false);
    await expect(meetPackEncrypt({}, '123', 1000)).rejects.toThrow();
  });
  it('まちがいの数: 5 回で 5 分待つ・合えば戻る', () => {
    const m = new Map(); const ls = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
    for (let i = 0; i < 5; i++) meetPackFailNote(ls, false, NOW);
    expect(meetPackFailState(ls, NOW + 1000).locked).toBe(true); expect(meetPackFailState(ls, NOW + 6 * 60000).locked).toBe(false);
    meetPackFailNote(ls, true, NOW); expect(meetPackFailState(ls, NOW).n).toBe(0);
  });
});

describe('店舗で 1 つの会議用の番号(trial708)', () => {
  it('形が合う番号だけ返す', () => {
    expect(meetPackStorePin({ meetPackPin: '135792' })).toBe('135792');
    expect(meetPackStorePin({ meetPackPin: ' 135792 ' })).toBe('135792');
    expect(meetPackStorePin({ meetPackPin: 135792 })).toBe('135792');
    expect(meetPackStorePin({ meetPackPin: '12345' })).toBe('');   // 5 けた
    expect(meetPackStorePin({ meetPackPin: '12a456' })).toBe('');
    expect(meetPackStorePin({ meetPackPin: '' })).toBe('');
    expect(meetPackStorePin({})).toBe(''); expect(meetPackStorePin(null)).toBe('');
  });
  it('全角の数字・空白・ハイフンを直す', () => { expect(meetPackPinClean('１３５ 7-92')).toBe('135792'); expect(meetPackPinClean(null)).toBe(''); });
  it('控えの中身(設定)には番号を入れない', () => { const s = meetPackSettings({ meetPackPin: '135792', facilityInfo: { name: '見本の事業所' } }); expect(s.meetPackPin).toBeUndefined(); expect(s.facilityInfo.name).toBe('見本の事業所'); });
  it('店舗の番号で作った控えは、その番号で開く', async () => {
    const pin = meetPackStorePin({ meetPackPin: '246813' });
    const blob = await meetPackEncrypt({ meta: { pid: 1 }, data: { patients: [] } }, pin, 1000);
    expect((await meetPackDecrypt(blob, '246813')).meta.pid).toBe(1);
    expect(await meetPackDecrypt(blob, '246814')).toBeNull();
  });
});
