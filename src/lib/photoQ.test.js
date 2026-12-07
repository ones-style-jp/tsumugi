import { describe, it, expect } from 'vitest';
import { photoQMake, photoQOpen, photoQExpired, photoQApply, PHOTO_Q_ENC_KEEP_MS } from './photoQ.js';

const NOW = new Date(2026, 11, 7, 10, 0, 0).getTime();
const rec = { id: 'pf_1', categoryId: 'cat_1', name: 'image.jpg', title: '写真', type: 'image', mimeType: 'image/jpeg', fileDate: '2026-12-07' };
const bytes = () => { const u = new Uint8Array(70000); for (let i = 0; i < u.length; i++) u[i] = (i * 7) % 256; return u.buffer; };

describe('送れなかった写真の控え(trial701)', () => {
  it('会議の番号で暗号にする: 番号が合えば元どおり・ちがえば読めない・題名も暗号の中', async () => {
    const it1 = await photoQMake({ storeId: 's1', pid: 23, rec, bytes: bytes(), mime: 'image/jpeg', pin: '123456', now: NOW });
    expect(it1.enc).toBe(true); expect(it1.bytes).toBeUndefined(); expect(JSON.stringify(it1)).not.toMatch(/image\.jpg|写真/);
    const o = await photoQOpen(it1, '123456'); expect(o.rec.name).toBe('image.jpg'); expect(o.bytes.length).toBe(70000); expect(o.bytes[9]).toBe(63);
    expect(await photoQOpen(it1, '654321')).toBeNull();
  });
  it('ログイン中に送れなかった写真はそのまま(番号なし)', async () => {
    const it2 = await photoQMake({ storeId: 's1', pid: 23, rec, bytes: bytes(), mime: 'image/jpeg', now: NOW });
    expect(it2.enc).toBe(false); const o = await photoQOpen(it2); expect(o.bytes.length).toBe(70000); expect(o.rec.id).toBe('pf_1');
  });
  it('期限: 暗号の写真は 7 日・番号なしは 30 日', () => {
    expect(photoQExpired({ enc: true, at: NOW }, NOW + PHOTO_Q_ENC_KEEP_MS - 1)).toBe(false);
    expect(photoQExpired({ enc: true, at: NOW }, NOW + PHOTO_Q_ENC_KEEP_MS + 1)).toBe(true);
    expect(photoQExpired({ enc: false, at: NOW }, NOW + 8 * 86400000)).toBe(false);
  });
  it('送れた写真を個人ファイルに足す: 同じ番号は二重にしない・いない利用者は残す', () => {
    const ad = { patients: [{ id: 23, name: '見本 一郎', personalFile: { files: [{ id: 'old' }], meetings: [] } }, { id: 24 }] };
    const r = photoQApply(ad, [{ pid: 23, rec }, { pid: 24, rec: { ...rec, id: 'pf_2' } }, { pid: 99, rec: { ...rec, id: 'pf_3' } }]);
    expect(r.n).toBe(2); expect(r.data.patients[0].personalFile.files.map(f => f.id)).toEqual(['old', 'pf_1']); expect(r.data.patients[1].personalFile.files.map(f => f.id)).toEqual(['pf_2']);
    expect(r.missing.map(x => x.pid)).toEqual([99]);
    const r2 = photoQApply(r.data, [{ pid: 23, rec }]); expect(r2.n).toBe(0);
  });
  it('trial702: 介護保険証(slot)は基本情報の欄へ・内容(介護度・期間)も入れる。二重にしない', () => {
    const ad = { patients: [{ id: 23, careLevel: '要介護1', careLevelFrom: '2025-12-01', docInsurance: [{ id: 'x' }], personalFile: { files: [] } }] };
    const r1 = { ...rec, id: 'pf_9', slot: 'docInsurance', title: '介護保険証（12月7日）', storagePath: 'pf/23/a.jpg', ins: { careLevel: '要介護2', careLevelFrom: '2026-12-01', careLevelTo: '2029-11-30' } };
    const r = photoQApply(ad, [{ pid: 23, rec: r1 }], { today: '2026-12-07', by: '職員A', byName: '職員A', now: NOW });
    const p = r.data.patients[0];
    expect(r.n).toBe(1); expect(p.docInsurance.map(f => f.id)).toEqual(['x', 'pf_9']); expect(p.docInsurance[1].storagePath).toBe('pf/23/a.jpg');
    expect(p.personalFile.files).toEqual([]); expect(p.careLevel).toBe('要介護2'); expect(p.careLevelHistory.slice(-1)[0].value).toBe('要介護2');
    expect(p.docUpdates.slice(-1)[0]).toMatchObject({ by: 'office', readCm: false }); expect(r.ins.length).toBe(1);
    const r2 = photoQApply(r.data, [{ pid: 23, rec: r1 }], { today: '2026-12-07', now: NOW }); expect(r2.n).toBe(0);
  });
});

