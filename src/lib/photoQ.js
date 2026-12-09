// ★ 2026-12-07 trial701(本部「電波の無い所で介護保険証などの写真を撮って、電波が戻ったら送れないか」): 送れなかった写真・書類の控え
//   会議の控えの画面で撮った写真 = 会議の番号で暗号にして端末へ(enc)。ログインした状態で送れなかった写真 = そのまま端末へ(店舗のデータに base64 で入れない)
//   電波が戻ってログインしたら置き場(pf/<利用者>/)へ送り、個人ファイルに足して、端末からは消す
import { meetPackEncrypt, meetPackDecrypt } from './meetPack.js';
import { tsuInsurancePatch } from './insPatch.js';

export const PHOTO_Q_DB = 'tsumugiPhotoQ';
export const PHOTO_Q_ENC_KEEP_MS = 7 * 86400000;   // 番号で暗号にした写真は 7 日で消す(送れないまま端末に残さない)
export const PHOTO_Q_PLAIN_KEEP_MS = 30 * 86400000; // ログイン中に送れなかった写真は 30 日

function _b64(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function _unb64(s) { const b = atob(String(s || '')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

// 1 件 = { id, storeId, pid, at, enc, rec(個人ファイルに足す 1 行・中身なし), mime, bytes(enc でないとき ArrayBuffer) | sealed(enc のとき) }
export async function photoQMake({ storeId, pid, rec, bytes, mime, pin, now = Date.now() }) {
  const id = `pq_${now}_${Math.random().toString(36).slice(2, 8)}`;
  const base = { id, storeId: String(storeId), pid, at: now, mime: mime || 'application/octet-stream' };
  if (pin) return { ...base, enc: true, rec: { id: rec.id, categoryId: rec.categoryId }, sealed: await meetPackEncrypt({ rec, b64: _b64(bytes) }, pin) };
  return { ...base, enc: false, rec, bytes };
}
// 中身を取り出す(番号がちがうと null)
export async function photoQOpen(item, pin) {
  if (!item) return null;
  if (!item.enc) return item.bytes ? { rec: item.rec, bytes: new Uint8Array(item.bytes), mime: item.mime } : null;
  const o = await meetPackDecrypt(item.sealed, pin); if (!o || !o.rec || !o.b64) return null;
  return { rec: o.rec, bytes: _unb64(o.b64), mime: item.mime };
}
// 期限の過ぎたもの
export function photoQExpired(item, now = Date.now()) { const age = now - (Number(item && item.at) || 0); return !item || age > (item.enc ? PHOTO_Q_ENC_KEEP_MS : PHOTO_Q_PLAIN_KEEP_MS); }
// 送れた写真を個人ファイルに足す(同じ番号はもう入っていれば足さない)。利用者がいない分は missing
// ★ trial702: rec.slot('docInsurance' | 'docBurden' | 'medicationImages' | 'docOther')のときは、基本情報の「介護保険証」などの欄へ。
//   rec.ins = { careLevel, careLevelFrom, careLevelTo } / { costBurden, costBurdenFrom, costBurdenTo } があれば、個人ファイルの保存と同じ決まりで利用者へ入れる
//   opt = { today, by, byName, now }。返り値 ins = 入れた内容の文(お知らせ用)
export const PHOTO_Q_SLOTS = ['docInsurance', 'docBurden', 'medicationImages', 'docOther'];
const _slotItem = (r, now) => { const d = new Date(now); return { id: r.id, name: r.name || 'photo.jpg', type: r.mimeType || (r.type === 'pdf' ? 'application/pdf' : 'image/jpeg'), uploadedAt: `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`, ...(r.storagePath ? { storagePath: r.storagePath } : {}), ...(r.title ? { title: r.title } : {}) }; };
export function photoQApply(appData, sent, opt = {}) {
  const now = opt.now || Date.now();
  const by = new Map(); (sent || []).forEach(x => { const k = String(x.pid); if (!by.has(k)) by.set(k, []); by.get(k).push(x.rec); });
  let n = 0; const seen = new Set(); const ins = [];
  const patients = (appData.patients || []).map(p => { const add = by.get(String(p.id)); if (!add) return p; seen.add(String(p.id));
    const pf = p.personalFile || { categories: [], files: [], meetings: [] }; const files = [...(pf.files || [])]; const ids = new Set(files.map(f => f && f.id));
    let np = { ...p };
    add.forEach(r => {
      const slot = PHOTO_Q_SLOTS.includes(r && r.slot) ? r.slot : '';
      if (slot) {
        const cur = Array.isArray(np[slot]) ? np[slot] : []; if (cur.some(f => f && String(f.id) === String(r.id))) return;
        np = { ...np, [slot]: [...cur, _slotItem(r, now)] }; n++;
        if (r.ins && typeof r.ins === 'object') {
          const patch = {}; Object.keys(r.ins).forEach(k => { if (/^(careLevel|costBurden)(From|To)?$/.test(k) && r.ins[k] != null && r.ins[k] !== '') patch[k] = String(r.ins[k]); });
          if (Object.keys(patch).length) { const o = tsuInsurancePatch(np, patch, { today: opt.today, by: opt.by }); np = { ...np, ...o.np };
            if (o.cmItems.length) { const at = new Date(now).toISOString(); np.docUpdates = [...(Array.isArray(np.docUpdates) ? np.docUpdates : []), { id: `du_${at}_${Math.round(Math.random() * 1e6)}`, at, by: 'office', byName: opt.byName || '', items: [...new Set(o.cmItems)], readOffice: true, readCm: false }].slice(-50); ins.push(o.reservedMsg ? `${o.reservedMsg}（変更予定）` : o.cmItems.join('・')); } }
        }
        return;
      }
      if (!ids.has(r.id)) { files.push(r); ids.add(r.id); n++; }
    });
    return { ...np, personalFile: { ...pf, files } }; });
  const missing = (sent || []).filter(x => !seen.has(String(x.pid)));
  return { data: { ...appData, patients }, n, missing, ins };
}

// ---- 端末の置き場所(IndexedDB) ----
function _db() {
  return new Promise((res) => {
    try { if (typeof indexedDB === 'undefined') { res(null); return; }
      const r = indexedDB.open(PHOTO_Q_DB, 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore('photos', { keyPath: 'id' }); } catch {} };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch { res(null); }
  });
}
const _tx = async (mode, fn) => { const db = await _db(); if (!db) return null; return new Promise((res) => { try { const t = db.transaction('photos', mode); const st = t.objectStore('photos'); const out = fn(st); t.oncomplete = () => res(out && out.result !== undefined ? out.result : true); t.onerror = () => res(null); t.onabort = () => res(null); } catch { res(null); } }); };
const _changed = () => { try { window.dispatchEvent(new CustomEvent('tsumugi-photoq-changed')); } catch {} };
export async function photoQPut(item) { const r = await _tx('readwrite', st => st.put(item)); _changed(); return r; }
export async function photoQList(storeId) { const r = await _tx('readonly', st => st.getAll()); const a = Array.isArray(r) ? r : []; return storeId == null ? a : a.filter(x => x && String(x.storeId) === String(storeId)); }
export async function photoQDel(id) { const r = await _tx('readwrite', st => st.delete(id)); _changed(); return r; }
export async function photoQClearEnc() { const all = await photoQList(); for (const x of all) { if (x && x.enc) await _tx('readwrite', st => st.delete(x.id)); } _changed(); }
export async function photoQPurge(now = Date.now()) { const all = await photoQList(); let n = 0; for (const x of all) { if (photoQExpired(x, now)) { await _tx('readwrite', st => st.delete(x && x.id)); n++; } } if (n) _changed(); return n; }
