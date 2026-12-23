// 2026-10-18 データ保護(段階3.5): ポータルの計算部品(ブラウザ・サーバー共通)
import { describe, it, expect } from 'vitest';
import { portalSliceState, portalAppendDocUpdate, portalMarkDocUpdatesRead, portalMergePatientFromFamily, portalMergePatientDocsFromCM, portalMergeFaceSheetFromCM, PORTAL_SETTINGS_KEYS, mergeEmergencyContacts, portalPlanSigns } from './portalLogic.js';

const cloud = () => ({
  patients: [
    { id: 1, name: '見本 太郎', emergencyContacts: [{ name: '見本 花子', relation: '妻', phone: '000' }], docUpdates: [] },
    { id: 2, name: '見本 次郎', docUpdates: [] },
    { id: 3, name: '見本 三郎' },
  ],
  systemSettings: { facilityInfo: { name: 'テスト店' }, cmOffices: [{ name: 'A事業所' }], careManagers: [{ office: 'A事業所', name: '担当 甲', kana: 'タントウ コウ', phone: '03-0000-0000', email: 'x@example.com', _emailTs: 1, businessCard: [{ id: 1, data: 'data:image/jpeg;base64,AAAA', name: 'card.jpg' }] }], policies: { family: { version: '2' } }, adminAuth: { hash: 'SECRET' }, members: [{ name: '職員' }] },
  familyAnnouncements: [{ id: 'a1', text: '全体' }],
  familyPersonalAnnouncements: [{ id: 'p1', patientId: 1, text: '1だけ' }, { id: 'p2', patientId: 2, text: '2だけ' }],
  familyPhotos: [{ id: 'f1', patientId: 2 }, { id: 'f2', patientId: 3 }],
  ticketRecords: [{ id: 'tr_1' }],
  _lastSync: { device: 'x', at: 1 }, __clock: 5,
});

describe('portalSliceState: その利用者の分だけ', () => {
  it('許可した利用者・その人宛てのお知らせ・写真だけ。設定は決めた項目だけ(管理者パスワード等は渡さない)', () => {
    const s = portalSliceState(cloud(), ['2']);
    expect(s.patients.map(p => p.id)).toEqual([2]);
    expect(s.familyPersonalAnnouncements.map(a => a.id)).toEqual(['p2']);
    expect(s.familyPhotos.map(f => f.id)).toEqual(['f1']);
    expect(s.familyAnnouncements.length).toBe(1);
    expect(Object.keys(s.systemSettings).sort()).toEqual(PORTAL_SETTINGS_KEYS.filter(k => k !== 'x').sort());
    expect(s.systemSettings.adminAuth).toBeUndefined(); expect(s.systemSettings.members).toBeUndefined();
    expect(s.systemSettings.careManagers[0]._emailTs).toBeUndefined();
    // ★ 1130b/trial665: 名刺の写真とメールは渡さない。選ぶのに使う 事業所・名前・ふりがな・電話は残す
    expect(s.systemSettings.careManagers[0].businessCard).toBeUndefined(); expect(s.systemSettings.careManagers[0].email).toBeUndefined();
    expect(JSON.stringify(s)).not.toContain('data:image');
    expect(s.systemSettings.careManagers[0]).toEqual({ office: 'A事業所', name: '担当 甲', kana: 'タントウ コウ', phone: '03-0000-0000' });
    expect(s.ticketRecords).toBeUndefined();
  });
  it('体力測定は その利用者の分・モニタリングは ケアマネだけ 確定した分だけ(2026-12-21)', () => {
    const c = { ...cloud(), fitnessRecords: [{ id: 'f1', patientId: 1, date: '2026-12-01' }, { id: 'f2', patientId: 2, date: '2026-12-02' }],
      monitoringRecords: [{ id: 'm1', patientId: 2, confirmed: true, period: '2026年11月' }, { id: 'm2', patientId: 2, confirmed: false }, { id: 'm3', patientId: 1, confirmed: true }] };
    const fam = portalSliceState(c, ['2']);
    expect(fam.fitnessRecords.map(r => r.id)).toEqual(['f2']); expect(fam.monitoringRecords).toEqual([]);
    const cm = portalSliceState(c, ['2'], { cm: true });
    expect(cm.fitnessRecords.map(r => r.id)).toEqual(['f2']); expect(cm.monitoringRecords.map(r => r.id)).toEqual(['m1']);   // 下書き(m2)・ほかの方(m3)は渡さない
    expect(portalSliceState(cloud(), ['2'], { cm: true }).monitoringRecords).toEqual([]);                                   // 店舗データに無くても落ちない
  });
  it('複数の利用者(切替先)をまとめて', () => {
    const s = portalSliceState(cloud(), ['1', '3']);
    expect(s.patients.map(p => p.id)).toEqual([1, 3]);
    expect(s.familyPhotos.map(f => f.id)).toEqual(['f2']);
  });
  it('空や不正な入力では何も返さない', () => {
    expect(portalSliceState(null, ['1'])).toBe(null);
    expect(portalSliceState(cloud(), []).patients).toEqual([]);
  });
});

describe('書き込みの計算(冪等)', () => {
  it('appendDocUpdate: 1回目は追加・同じ id の2回目は null(書かない)', () => {
    const e = { id: 'du_x', at: 't', by: 'family', items: ['連絡先'] };
    const n1 = portalAppendDocUpdate(cloud(), '1', e);
    expect(n1.patients[0].docUpdates.map(u => u.id)).toEqual(['du_x']);
    expect(portalAppendDocUpdate(n1, '1', e)).toBe(null);
    expect(portalAppendDocUpdate(cloud(), '99', e)).toBe(null); // 対象なし
  });
  it('markDocUpdatesRead: 未読があるときだけ更新', () => {
    const c = cloud(); c.patients[0].docUpdates = [{ id: 'a', readCm: false }, { id: 'b', readCm: true }];
    const n = portalMarkDocUpdatesRead(c, '1', 'readCm');
    expect(n.patients[0].docUpdates.every(u => u.readCm)).toBe(true);
    expect(portalMarkDocUpdatesRead(n, '1', 'readCm')).toBe(null);
  });
  it('mergePatientFromFamily: 連絡先は重複を足さない・空の値で上書きしない・他の利用者は触らない', () => {
    const n = portalMergePatientFromFamily(cloud(), '1', { emergencyContacts: [{ name: '見本 花子', relation: '妻', phone: '999' }, { name: '見本 一郎', relation: '長男', phone: '111' }], name: '', familyPhone: '03' }, null);
    const p = n.patients.find(x => x.id === 1);
    expect(p.emergencyContacts.length).toBe(2);
    expect(p.name).toBe('見本 太郎'); expect(p.familyPhone).toBe('03');
    expect(n.patients.find(x => x.id === 2)).toEqual(cloud().patients[1]);
  });
  it('mergePatientDocsFromCM: 変更が無ければ null、介護度が変われば履歴と通知が付く', () => {
    expect(portalMergePatientDocsFromCM(cloud(), '1', {}, 'ケアマネ', '2026-10-18T00:00:00Z', 'du_1')).toBe(null);
    const n = portalMergePatientDocsFromCM(cloud(), '1', { master: { careLevel: '要介護2', careLevelFrom: '2026-10-01' } }, 'ケアマネ', '2026-10-18T00:00:00Z', 'du_1');
    const p = n.patients[0];
    expect(p.careLevel).toBe('要介護2'); expect(p.careLevelHistory.length).toBeGreaterThan(0);
    expect(p.docUpdates[0]).toMatchObject({ id: 'du_1', by: 'caremanager', readOffice: false });
  });
  it('mergeFaceSheetFromCM: フェイスシートの版が増え、同じ id は二重に付かない', () => {
    const n = portalMergeFaceSheetFromCM(cloud(), '1', { kiou: '高血圧' }, { updatedBy: '担当 甲', source: 'caremanager' }, '2026-10-18T00:00:00Z', 'du_2');
    const p = n.patients[0];
    expect(p.kiou).toBe('高血圧'); expect(p.personalFile.faceSheetHistory.length).toBe(1); expect(p.docUpdates[0].id).toBe('du_2');
    expect(portalMergeFaceSheetFromCM(n, '1', { kiou: '高血圧' }, {}, '2026-10-18T00:00:00Z', 'du_2')).toBe(null);
  });
});

// ★ 2026-11-16 1116d: ご家族の登録で入った緊急連絡先・代表家族が、取り込み前の店舗の端末の保存で消えないように
describe('1116d 緊急連絡先の付き合わせ(mergeEmergencyContacts)と、ご家族の登録の項目時刻', () => {
  const T0 = 1700000000000;
  it('ご家族の登録(2人目)で増えた連絡先には _famAt が付き、_fieldTs.emergencyContacts が刻まれる。代表が空なら代表の項目にも刻む', () => {
    const c = cloud(); c.patients[0]._savedAt = T0; c.patients[0]._fieldTs = { phone: T0 };
    const n = portalMergePatientFromFamily(c, '1', { emergencyContacts: [{ name: '見本 一子', relation: '長女', phoneMobile: '090' }], docUpdates: [] });
    const p = n.patients[0];
    expect(p.emergencyContacts.map(x => x.name)).toEqual(['見本 花子', '見本 一子']);
    expect(p.emergencyContacts[1]._famAt).toBeGreaterThan(T0);
    expect(p._fieldTs.emergencyContacts).toBeGreaterThan(T0); expect(p._fieldTs.phone).toBe(T0); expect(p._savedAt).toBe(T0);
    // 1人目(代表)の登録: familyName 等に時刻が付く・緊急連絡先は変わらないので刻まない
    const n2 = portalMergePatientFromFamily(cloud(), '2', { familyName: '見本 二子', familyRelation: '長女', familyPhoneMobile: '080', docUpdates: [] });
    const p2 = n2.patients.find(x => x.id === 2);
    expect(p2.familyName).toBe('見本 二子'); expect(p2._fieldTs.familyName).toBeGreaterThan(0); expect(p2._fieldTs.familyRelation).toBeGreaterThan(0); expect(p2._fieldTs.emergencyContacts).toBeUndefined();
    // 同じ内容をもう一度送っても刻まない
    const n3 = portalMergePatientFromFamily(n, '1', { emergencyContacts: [{ name: '見本 一子', relation: '長女', phoneMobile: '090' }], docUpdates: [] });
    expect(n3.patients[0]._fieldTs.emergencyContacts).toBe(p._fieldTs.emergencyContacts);
  });
  it('店舗の端末(取り込み前・時刻なし)が土台でも、クラウド側の _famAt の連絡先は残る。墓石にあれば戻さない。ケアマネ由来は足さない', () => {
    const local = { emergencyContacts: [{ name: '見本 花子', relation: '妻' }], _savedAt: T0 + 10 };
    const cloudP = { emergencyContacts: [{ name: '見本 花子', relation: '妻' }, { name: '見本 一子', relation: '長女', phoneMobile: '090', _famAt: T0 + 5 }, { name: '担当 甲', relation: 'ケアマネ', _famAt: T0 + 5 }], _fieldTs: { emergencyContacts: T0 + 5 } };
    const m = mergeEmergencyContacts(local, cloudP, true);
    expect(m.emergencyContacts.map(x => x.name)).toEqual(['見本 花子', '見本 一子']);
    // 端末側で消してある(墓石)なら戻らない
    const local2 = { ...local, _deletedEC: ['見本 一子|長女||090'], _fieldTs: { emergencyContacts: T0 + 20 } };
    const m2 = mergeEmergencyContacts(local2, cloudP, true);
    expect(m2.emergencyContacts.map(x => x.name)).toEqual(['見本 花子']); expect(m2._deletedEC).toEqual(['見本 一子|長女||090']);
    // 端末側の方が新しい時刻で、名前の空白だけ違う同じ方が居れば二重にしない
    const local3 = { emergencyContacts: [{ name: '見本　一子', relation: '長女' }], _fieldTs: { emergencyContacts: T0 + 20 } };
    expect(mergeEmergencyContacts(local3, cloudP, true).emergencyContacts.length).toBe(1);
    // 時刻がクラウドの方が新しければクラウドの一覧が土台(端末だけの手入力の連絡先は _famAt が無いので足されない=従来どおり新しい一覧が勝つ)
    const local4 = { emergencyContacts: [{ name: '見本 三郎', relation: '次男' }], _fieldTs: { emergencyContacts: T0 + 1 } };
    expect(mergeEmergencyContacts(local4, cloudP, true).emergencyContacts.map(x => x.name)).toEqual(['見本 花子', '見本 一子']);
    // どちらにも一覧が無ければ undefined(触らない)
    expect(mergeEmergencyContacts({}, {}, true).emergencyContacts).toBeUndefined();
  });
});

import { histDedup, appendValueHist, histKeyOf } from './portalLogic.js';
describe('histDedup / appendValueHist(介護度・負担割合の変更履歴・1128a)', () => {
  const A = { value: '要介護1', from: '2025-10-22', to: '2026-11-01', note: '' };
  const B = { value: '要介護1', from: '2026-11-01', to: '2027-10-31', note: '認定更新', by: '職員A' };
  it('同じ「値 + 開始日」の行は 1 件にまとめる(終了日・メモは入っている方、記入者は先の方)。変わらなければ同じ一覧を返す', () => {
    const l = [A, B]; expect(histDedup(l)).toBe(l);
    const r = histDedup([{ ...A, to: null }, B, { ...A, note: '認定更新' }, { ...B, by: '職員B', to: null }]);
    expect(r).toEqual([{ ...A, note: '認定更新' }, B]);
    expect(histDedup([A, null, 'x'])).toEqual([A]);
    expect(histKeyOf({ value: 'x', from: null, to: '2026-01-01' })).not.toBe(histKeyOf({ value: 'x', from: null, to: '2026-02-01' }));
  });
  it('前にある同じ期間を入れ直しても、2 つ目は足さない(今回の件: 前の期間に戻ったあと、新しい期間を入れ直した)', () => {
    // 戻ったときに足された行(前の期間の「認定更新」)がいちばん後ろにある
    const hist = [A, B, { value: '要介護1', from: '2025-10-22', to: '2026-10-31', note: '認定更新' }];
    const r = appendValueHist(hist, '要介護1', '要介護1', '2026-11-01', '2027-10-31', '2025-10-22', { today: '2026-11-27', by: '職員C' });
    expect(r.filter(h => h.from === '2026-11-01').length).toBe(1);
    expect(r.filter(h => h.from === '2025-10-22').length).toBe(1); // 前からの重なりもまとまる
    expect(r.length).toBe(2);
  });
  it('新しい期間は 1 件足す(値が同じなら「認定更新」・記入者つき)。終了日だけの直しはその行に入れる', () => {
    const r = appendValueHist([{ value: '要介護1', from: '2025-10-22', to: null }], '要介護1', '要介護1', '2026-11-01', '2027-10-31', '2025-10-22', { today: '2026-11-27', by: '職員C' });
    expect(r).toEqual([{ value: '要介護1', from: '2025-10-22', to: '2026-11-01' }, { value: '要介護1', from: '2026-11-01', to: '2027-10-31', note: '認定更新', by: '職員C' }]);
    const r2 = appendValueHist(r, '要介護1', '要介護1', '2026-11-01', '2027-11-30', '2026-11-01', {});
    expect(r2.length).toBe(2); expect(r2[1].to).toBe('2027-11-30');
    expect(appendValueHist([], '', '要介護2', '', '', undefined, { today: '2026-11-27' })).toEqual([{ value: '要介護2', from: '2026-11-27', to: null, note: '' }]);
    expect(appendValueHist([A], '要介護1', '', '2026-11-01', '', '2025-10-22', {})).toEqual([A]);
  });
  it('ケアマネの保存: 直した項目に時刻を刻み、同じ内容をもう一度送っても履歴は増えない', () => {
    const cloud = { patients: [{ id: 1, careLevel: '要介護1', careLevelFrom: '2025-10-22', careLevelTo: '2026-10-31', _fieldTs: { careLevelFrom: 5 } }] };
    const n = portalMergePatientDocsFromCM(cloud, '1', { master: { careLevel: '要介護1', careLevelFrom: '2026-11-01', careLevelTo: '2027-10-31' } }, 'ケアマネ', '2026-11-27T00:00:00Z', 'du_a');
    const p = n.patients[0];
    expect(p.careLevelFrom).toBe('2026-11-01'); expect(p.careLevelHistory.length).toBe(2);
    expect(p._fieldTs.careLevelFrom).toBeGreaterThan(5); expect(p._fieldTs.careLevelTo).toBeGreaterThan(0); expect(p._fieldTs.careLevelHistory).toBeGreaterThan(0);
    expect(p._fieldTs.careLevel).toBeUndefined(); // 変わっていない項目には刻まない
    // 事業所の端末が前の期間に戻したあと、ケアマネがもう一度同じ期間を送る → 履歴は 2 件のまま
    const back = { patients: [{ ...p, careLevelFrom: '2025-10-22', careLevelTo: '2026-10-31' }] };
    const n2 = portalMergePatientDocsFromCM(back, '1', { master: { careLevel: '要介護1', careLevelFrom: '2026-11-01', careLevelTo: '2027-10-31' } }, 'ケアマネ', '2026-11-28T00:00:00Z', 'du_b');
    expect(n2.patients[0].careLevelHistory.length).toBe(2);
  });
});

import { patientTakeNewerCloud, PATIENT_FIELDLEVEL_KEYS } from './portalLogic.js';
describe('patientTakeNewerCloud(取り込みで手元を残すとき・クラウドの方が新しい項目だけクラウドの値・1128a)', () => {
  const lp = { id: 7, name: '見本 一郎', _savedAt: 200, ryui: '手元で書いた', careLevel: '要介護1', careLevelFrom: '2025-10-22', careLevelTo: '2026-10-21',
    careLevelHistory: [{ value: '要介護1', from: '2025-10-22' }], scheduleAmPm: ['AM', '', '', '', '', '', ''], _fieldTs: { ryui: 200, careLevelFrom: 50, careLevelTo: 50, careLevelHistory: 50, scheduleAmPm: 90 } };
  const cp = { id: 7, name: '見本 一郎', _savedAt: 100, ryui: '', careLevel: '要介護1', careLevelFrom: '2026-11-01', careLevelTo: '2027-10-31',
    careLevelHistory: [{ value: '要介護1', from: '2025-10-22' }, { value: '要介護1', from: '2026-11-01' }, { value: '要介護1', from: '2026-11-01', note: '認定更新' }], scheduleAmPm: ['PM', '', '', '', '', '', ''],
    _fieldTs: { ryui: 10, careLevelFrom: 100, careLevelTo: 100, careLevelHistory: 100, scheduleAmPm: 90 } };
  it('クラウドの方が新しい項目だけクラウドの値になり、手元で直した項目は残る', () => {
    const o = patientTakeNewerCloud(lp, cp);
    expect(o).not.toBe(lp);
    expect([o.careLevelFrom, o.careLevelTo]).toEqual(['2026-11-01', '2027-10-31']);
    expect(o.careLevelHistory.map(h => `${h.value}|${h.from}`)).toEqual(['要介護1|2025-10-22', '要介護1|2026-11-01']); // 同じ行は 1 件に
    expect(o.ryui).toBe('手元で書いた'); expect(o.scheduleAmPm[0]).toBe('AM'); // 時刻が同じ・手元が新しい → 手元
    expect(o._savedAt).toBe(200);
    expect(o._fieldTs).toMatchObject({ ryui: 200, careLevelFrom: 100, careLevelTo: 100, careLevelHistory: 100, scheduleAmPm: 90 });
    expect(lp.careLevelFrom).toBe('2025-10-22'); // 元は変えない
  });
  it('変えるものが無ければ同じものを返す・時刻の無いこれまでのデータは手元のまま', () => {
    expect(patientTakeNewerCloud(lp, { ...cp, _fieldTs: { careLevelFrom: 50 } })).toBe(lp);
    expect(patientTakeNewerCloud(lp, { ...cp, _fieldTs: undefined })).toBe(lp);
    expect(patientTakeNewerCloud(lp, null)).toBe(lp);
  });
  it('クラウドで空にした項目は空になる・緊急連絡先は触らない(別の決まり)', () => {
    const l2 = { id: 1, phone: '000', emergencyContacts: [{ id: 'a' }], _fieldTs: { phone: 1, emergencyContacts: 1 } };
    const o = patientTakeNewerCloud(l2, { id: 1, emergencyContacts: [], _fieldTs: { phone: 5, emergencyContacts: 5 } });
    expect('phone' in o).toBe(false); expect(o.emergencyContacts).toEqual([{ id: 'a' }]); expect(o._fieldTs.emergencyContacts).toBe(1);
  });
  it('一覧に保険証の項目と文字の項目が入っている', () => {
    ['careLevel', 'careLevelFrom', 'careLevelTo', 'costBurden', 'costBurdenFrom', 'costBurdenTo', 'scheduleAmPm', 'cmOffice', 'familyPhone', 'phone', 'ryui'].forEach(k => expect(PATIENT_FIELDLEVEL_KEYS).toContain(k));
  });
});

// 2026-11-29 trial663: 同期の穴(基本利用日と変更履歴の組・個人ファイルの中・利用状態・ポータルの時刻)
import { schedHistTs, pickChangedKeys } from './portalLogic.js';
describe('trial663 基本利用日と変更履歴は組で新しい方(schedHistTs・patientTakeNewerCloud)', () => {
  it('組の時刻は 2 つの項目時刻の大きい方', () => {
    expect(schedHistTs({ scheduleAmPm: 5, scheduleChangeHistory: 9 })).toBe(9);
    expect(schedHistTs({ scheduleAmPm: 5 })).toBe(5); expect(schedHistTs(undefined)).toBe(0);
  });
  const hist = [{ date: '2027-01-04', dayIndex: 1, oldVal: 'AM', newVal: '', label: '月曜日 AM→無' }];
  it('クラウドの組が新しければ 曜日も履歴もクラウドの値(履歴だけ・曜日だけにならない)', () => {
    const lp = { id: 1, _savedAt: 300, ryui: 'x', scheduleAmPm: ['', 'AM', '', '', '', '', ''], _fieldTs: { ryui: 300, scheduleAmPm: 50 } };
    const cp = { id: 1, _savedAt: 200, scheduleAmPm: ['', '', '', '', '', '', ''], scheduleChangeHistory: hist, _fieldTs: { scheduleAmPm: 200, scheduleChangeHistory: 200 } };
    const o = patientTakeNewerCloud(lp, cp);
    expect(o.scheduleAmPm[1]).toBe(''); expect(o.scheduleChangeHistory).toEqual(hist); expect(o.ryui).toBe('x');
    expect(o._fieldTs).toMatchObject({ scheduleAmPm: 200, scheduleChangeHistory: 200, ryui: 300 });
  });
  it('履歴だけ新しいクラウド(履歴の行を消した)でも組で採る・手元の組が新しければ手元のまま', () => {
    const lp = { id: 1, _savedAt: 300, scheduleAmPm: ['', 'AM', '', '', '', '', ''], scheduleChangeHistory: hist, _fieldTs: { scheduleAmPm: 100, scheduleChangeHistory: 100 } };
    const cp = { id: 1, _savedAt: 200, scheduleAmPm: ['', 'PM', '', '', '', '', ''], _fieldTs: { scheduleAmPm: 90, scheduleChangeHistory: 150 } };
    const o = patientTakeNewerCloud(lp, cp);
    expect(o.scheduleAmPm[1]).toBe('PM'); expect('scheduleChangeHistory' in o).toBe(false);
    expect(o._fieldTs).toMatchObject({ scheduleAmPm: 100, scheduleChangeHistory: 150 });
    // 手元の組が新しい → そのまま
    const cp2 = { ...cp, _fieldTs: { scheduleAmPm: 99, scheduleChangeHistory: 99 } };
    expect(patientTakeNewerCloud(lp, cp2)).toBe(lp);
  });
  it('個人ファイルの中の項目(pf:)と利用状態も、クラウドの方が新しいものだけクラウドの値・アセスメントは触らない', () => {
    const lp = { id: 1, _savedAt: 300, status: '利用中', statusUpdatedAt: 10, personalFile: { faceSheet: { a: 1 }, meetings: [{ id: 'm1' }], assessment: { text: '手元' } }, _fieldTs: { 'pf:faceSheet': 10, 'pf:meetings': 80 } };
    const cp = { id: 1, _savedAt: 200, status: '休止', statusUpdatedAt: 20, pauseHistory: [{ from: '2026-12-01' }], personalFile: { faceSheet: { a: 2 }, meetings: [], assessment: { text: 'クラウド' } }, _fieldTs: { 'pf:faceSheet': 50, 'pf:meetings': 40, 'pf:assessment': 999 } };
    const o = patientTakeNewerCloud(lp, cp);
    expect(o.personalFile.faceSheet).toEqual({ a: 2 }); expect(o.personalFile.meetings).toEqual([{ id: 'm1' }]); expect(o.personalFile.assessment.text).toBe('手元');
    expect(o._fieldTs['pf:faceSheet']).toBe(50); expect(o._fieldTs['pf:meetings']).toBe(80);
    expect([o.status, o.statusUpdatedAt]).toEqual(['休止', 20]); expect(o.pauseHistory).toEqual([{ from: '2026-12-01' }]);
    expect(lp.personalFile.faceSheet).toEqual({ a: 1 }); // 元は変えない
  });
});
describe('trial663 ポータルの保存の項目時刻', () => {
  it('pickChangedKeys: 変わった項目だけ', () => {
    expect(pickChangedKeys({ cmOffice: 'A', cmName: '担当 乙', cmPhone: '' }, { cmOffice: 'A', cmName: '担当 甲' }, ['cmOffice', 'cmName', 'cmPhone', 'cmFax'])).toEqual({ cmName: '担当 乙' });
    expect(pickChangedKeys(null, null, ['cmOffice'])).toEqual({});
  });
  it('担当ケアマネの項目は値が変わったものだけ時刻を刻む(同じ値を送っても刻まない)', () => {
    const c = { patients: [{ id: 1, name: '見本 太郎', cmOffice: 'A事業所', cmName: '担当 甲', _fieldTs: { cmOffice: 5, cmName: 5 } }] };
    const n = portalMergePatientFromFamily(c, '1', { cmOffice: 'A事業所', cmName: '担当 甲', docUpdates: [] });
    expect(n.patients[0]._fieldTs).toEqual({ cmOffice: 5, cmName: 5 });
    const n2 = portalMergePatientFromFamily(c, '1', { cmOffice: 'A事業所', cmName: '担当 乙', docUpdates: [] });
    expect(n2.patients[0].cmName).toBe('担当 乙'); expect(n2.patients[0]._fieldTs.cmOffice).toBe(5); expect(n2.patients[0]._fieldTs.cmName).toBeGreaterThan(5);
  });
  it('関係者が増えたら項目時刻を刻む・同じ人は増えない(刻まない)', () => {
    const c = { patients: [{ id: 1, name: '見本 太郎', relatedParties: [{ name: '担当 丙', office: 'B事業所' }] }] };
    const n = portalMergePatientFromFamily(c, '1', { relatedParties: [{ name: '担当 丙', office: 'B事業所' }, { name: '担当 丁', office: 'B事業所' }] });
    expect(n.patients[0].relatedParties.length).toBe(2); expect(n.patients[0]._fieldTs.relatedParties).toBeGreaterThan(0);
    const n2 = portalMergePatientFromFamily(c, '1', { relatedParties: [{ name: '担当 丙', office: 'B事業所' }] });
    expect(n2.patients[0].relatedParties.length).toBe(1); expect(n2.patients[0]._fieldTs).toBe(undefined);
    expect(PATIENT_FIELDLEVEL_KEYS).toContain('relatedParties');
  });
  it('ケアマネのフェイスシートの保存は pf:faceSheet と pf:faceSheetHistory に時刻を刻む(既往歴は変わったときだけ)', () => {
    const c = { patients: [{ id: 1, name: '見本 太郎', kiou: '高血圧', docUpdates: [], _fieldTs: { kiou: 3, phone: 4 } }] };
    const n = portalMergeFaceSheetFromCM(c, '1', { kiou: '高血圧', memo: 'x' }, { updatedBy: '担当 甲', source: 'caremanager' }, '2026-11-29T00:00:00Z', 'du_663');
    const ft = n.patients[0]._fieldTs;
    expect(ft['pf:faceSheet']).toBeGreaterThan(0); expect(ft['pf:faceSheetHistory']).toBe(ft['pf:faceSheet']); expect(ft.kiou).toBe(3); expect(ft.phone).toBe(4);
    const n2 = portalMergeFaceSheetFromCM(c, '1', { kiou: '糖尿病' }, {}, '2026-11-29T00:00:00Z', 'du_664');
    expect(n2.patients[0]._fieldTs.kiou).toBeGreaterThan(3);
  });
});

// ★ 2026-11-30 1130b/trial665: ポータルへ渡す担当者の名簿から名刺の写真とメールを外した。
//   ポータルは「メールなし・名刺なし」の名簿を持つことになるが、登録のときの書き込みは サーバーが自分の店舗データに足すだけなので、
//   店舗に入っている名刺とメールは変わらない(端末の名簿で置き換えない)ことを確かめる。
describe('ポータルの名簿に名刺とメールが無くても、店舗の名刺とメールは変わらない', () => {
  it('すでにメールのある担当者: 登録で送られたメールで上書きしない・名刺は残る', () => {
    const sliced = portalSliceState(cloud(), ['1']).systemSettings.careManagers; // ポータルが持つ名簿(メール・名刺なし)
    const fromPortal = sliced.map(c => ({ ...c, email: 'other@example.com', _emailTs: 99 }));
    const n = portalMergePatientFromFamily(cloud(), '1', {}, { careManagers: fromPortal, cmOffices: [{ name: 'A事業所' }] });
    const cm = n.systemSettings.careManagers;
    expect(cm.length).toBe(1);
    expect(cm[0].email).toBe('x@example.com');
    expect(cm[0].businessCard.length).toBe(1); expect(cm[0].businessCard[0].data).toContain('data:image');
  });
  it('メールが空の担当者: 登録のメールが入る・名刺は残る。新しい担当者は足される', () => {
    const c0 = cloud(); c0.systemSettings.careManagers[0].email = ''; delete c0.systemSettings.careManagers[0]._emailTs;
    const sliced = portalSliceState(c0, ['1']).systemSettings.careManagers;
    const fromPortal = [...sliced.map(c => ({ ...c, email: 'kou@example.com', _emailTs: 99 })), { office: 'A事業所', name: '担当 乙', email: 'otsu@example.com', _emailTs: 99 }];
    const n = portalMergePatientFromFamily(c0, '1', {}, { careManagers: fromPortal });
    const cm = n.systemSettings.careManagers;
    expect(cm.map(c => c.name)).toEqual(['担当 甲', '担当 乙']);
    expect(cm[0].email).toBe('kou@example.com'); expect(cm[0].businessCard.length).toBe(1);
    expect(cm[1].email).toBe('otsu@example.com');
  });
});

describe('ケアマネの画面の「計画書」(署名済みの計画書の一覧)', () => {
  const sg = (o) => ({ id: 'ps_' + o.planId + '_' + o.at, kind: 'tsusho', patientId: 1, date: '2026-12-21', signer: 'self', path: 'M1 1L2 2', hash: 'h', ...o });
  const cloud = { tsushoKeikakuRecords: [{ id: 'tk_1_1', patientId: 1 }, { id: 'tk_2_1', patientId: 2 }], kinouKeikakuRecords: [{ id: 'kk_1_1', patientId: 1 }], undoukiRecords: [],
    planSigns: [sg({ planId: 'tk_1_1', at: 100, snap: 150, title: '通所介護計画書', planDate: '令和8年12月1日' }), sg({ planId: 'kk_1_1', at: 200, kind: 'kinou' }), sg({ planId: 'tk_2_1', at: 300, patientId: 2, snap: 310 }), sg({ planId: 'tk_gone', at: 400, snap: 410 })] };
  it('紙を控えてある署名だけ・その利用者の分だけ・消した計画書の分は出さない・署名の線は渡さない', () => {
    const r = portalPlanSigns(cloud, ['1']);
    expect(r.map(x => x.planId)).toEqual(['tk_1_1']); expect(r[0].path).toBeUndefined(); expect(r[0].hash).toBeUndefined(); expect(r[0].title).toBe('通所介護計画書'); expect(r[0].planDate).toBe('令和8年12月1日');
    expect(portalPlanSigns(cloud, ['2']).map(x => x.planId)).toEqual(['tk_2_1']); expect(portalPlanSigns(cloud, [])).toEqual([]); expect(portalPlanSigns(null, ['1'])).toEqual([]);
  });
  it('計画書ごとに いちばん新しい署名 1 つ(いちばん新しい署名の紙がまだなら その計画書は出さない)', () => {
    const c2 = { ...cloud, planSigns: [sg({ planId: 'tk_1_1', at: 100, snap: 150 }), sg({ planId: 'tk_1_1', at: 500, snap: 510, date: '2026-12-25' })] };
    const r = portalPlanSigns(c2, [1]); expect(r.length).toBe(1); expect(r[0].at).toBe(500);
    const c3 = { ...cloud, planSigns: [sg({ planId: 'tk_1_1', at: 100, snap: 150 }), sg({ planId: 'tk_1_1', at: 500 })] };
    expect(portalPlanSigns(c3, [1])).toEqual([]);
  });
  it('ポータルが受け取った後の形(計画書の並びなし)でも そのまま出る・切り出しは ケアマネだけ', () => {
    const cm = portalSliceState({ ...cloud, patients: [{ id: 1 }] }, ['1'], { cm: true }); expect(cm.planSigns.map(x => x.planId)).toEqual(['tk_1_1']);
    expect(portalPlanSigns(cm, ['1']).map(x => x.planId)).toEqual(['tk_1_1']);
    expect(portalSliceState({ ...cloud, patients: [{ id: 1 }] }, ['1'], {}).planSigns).toEqual([]);
    expect(cm.tsushoKeikakuRecords).toBeUndefined();
  });
});

describe('trial801 最終更新の職員の名前は ご家族・ケアマネの画面へ渡さない', () => {
  it('渡すのは 端末と時刻だけ', () => {
    const cloud = { patients: [{ id: 1 }], _lastSync: { device: 'iPad（Safari）', at: 10, staff: '職員A' }, _lastSyncBy: { staff: '職員A', at: 10 } };
    const out = portalSliceState(cloud, ['1'], { cm: true });
    expect(out._lastSync).toEqual({ device: 'iPad（Safari）', at: 10 });
    expect(out._lastSyncBy).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain('職員A');
    expect(portalSliceState({ patients: [] }, ['1'], {})._lastSync).toBe(null);
  });
});
