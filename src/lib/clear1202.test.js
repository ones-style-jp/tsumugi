import { describe, it, expect } from 'vitest';
import { portalMergePatientFromFamily, PATIENT_FIELDLEVEL_KEYS, patientTakeNewerCloud } from './portalLogic.js';

// 見本(架空)
const cloud = () => ({ patients: [{ id: 1, name: '見本 一郎', phone: '03-0000-0000', kiou: '見本の既往歴', familyPhone: '090-0000-0000', familyName: '見本 花子',
  personalFile: { faceSheet: { chronicDiseases: '見本医院', medicalInstitution: '見本病院' } } }] });

describe('ご家族の画面で消した項目(1202b)', () => {
  it('_clearKeys の項目は空で書き、時刻を刻む', () => {
    const d = portalMergePatientFromFamily(cloud(), 1, { phone: '', kiou: '', _clearKeys: ['phone', 'kiou'], faceSheetPatch: { chronicDiseases: '', medicalInstitution: '見本病院', _clearKeys: ['chronicDiseases'] } });
    const p = d.patients[0];
    expect(p.phone).toBe(''); expect(p.kiou).toBe('');
    expect(p._fieldTs.phone).toBeGreaterThan(0);
    expect(p.personalFile.faceSheet.chronicDiseases).toBe('');
    expect(p._clearKeys).toBeUndefined();
  });
  it('_clearKeys が無い(古い画面)空は今までどおり書かない', () => {
    const p = portalMergePatientFromFamily(cloud(), 1, { phone: '', kiou: '' }).patients[0];
    expect(p.phone).toBe('03-0000-0000'); expect(p.kiou).toBe('見本の既往歴');
  });
  it('名前など空にしてはいけない項目は _clearKeys にあっても書かない', () => {
    const p = portalMergePatientFromFamily(cloud(), 1, { name: '', _clearKeys: ['name'] }).patients[0];
    expect(p.name).toBe('見本 一郎');
  });
});

describe('送迎の項目は項目別(1202b)', () => {
  it('一覧に入っている', () => {
    ['pickupPlace', 'pickupMinutes', 'dropMinutes', 'pickupCallTo', 'pickupCallName', 'pickupCallPhone', 'dropTimes'].forEach(k => expect(PATIENT_FIELDLEVEL_KEYS).toContain(k));
  });
  it('取り込み: クラウドで空にした(時刻が新しい)待ち合わせ場所は、手元の古い値を残さない', () => {
    const lp = { id: 1, pickupPlace: '事業所', pickupMinutes: 'walk', _savedAt: 10, _fieldTs: { pickupPlace: 5, pickupMinutes: 5 } };
    const cp = { id: 1, pickupPlace: '', pickupMinutes: '', _savedAt: 9, _fieldTs: { pickupPlace: 8, pickupMinutes: 8 } };
    const out = patientTakeNewerCloud(lp, cp);
    expect(out.pickupPlace).toBe(''); expect(out.pickupMinutes).toBe('');
  });
});
