// 2026-12-07 trial701(電波の無い所で撮った写真を、電波が戻ったら送る): 会議の控えの画面の「写真・書類」
//   ① 会議の準備 → 控えの画面を開く → 写真・書類のタブ → 入れる所(基本情報)と題名を選んで写真を入れる → 向きの確認 → 一覧に 1 件
//   ② 端末の控え(tsumugiPhotoQ)は暗号(題名も中)・番号のメモリが付く
//   ③ もう 1 枚 → 消す → 1 件に戻る ④ 閉じて開き直しても残る(サムネイルも出る)・10 回まちがいで写真も消える
//   実行: node scripts/chk_1207photoq.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const PIN = '246813';
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pt = (d.patients || []).find(x => x.status === '利用中' && !x.endDate); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dash_personal', pid: pt.id, t: Date.now() })); return { pid: pt.id, name: pt.name }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
// ①
await page.getByTestId('dash-meet-prep').first().click(); await page.waitForTimeout(600);
r.prep_open = await page.getByTestId('meet-prep-modal').isVisible();
await page.getByTestId('meet-prep-pin').fill('12345'); await page.getByTestId('meet-prep-pin2').fill('12345'); await page.getByTestId('meet-prep-go').click(); await page.waitForTimeout(400);
r.prep_short_refused = /けた以上/.test(await page.getByTestId('meet-prep-msg').innerText().catch(() => ''));
await page.getByTestId('meet-prep-pin').fill(PIN); await page.getByTestId('meet-prep-pin2').fill('246810'); await page.getByTestId('meet-prep-go').click(); await page.waitForTimeout(400);
r.prep_mismatch_refused = /合いません/.test(await page.getByTestId('meet-prep-msg').innerText().catch(() => ''));
await page.getByTestId('meet-prep-pin2').fill(PIN); await page.getByTestId('meet-prep-go').click();
await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 }).catch(() => {});
r.prep_done = await page.getByTestId('meet-prep-done').isVisible().catch(() => false);
r.prep_count = /1件/.test(await page.getByTestId('meet-prep-count').innerText().catch(() => ''));
r.not_plain_in_idb = await page.evaluate(async (nm) => { const db = await new Promise(res => { const q = indexedDB.open('tsumugiMeetPack', 1); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); if (!db) return false; const all = await new Promise(res => { const g = db.transaction('packs').objectStore('packs').getAll(); g.onsuccess = () => res(g.result); }); return all.length === 1 && !JSON.stringify(all).includes(nm); }, S.name);
await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);

const openViewer = async () => { await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-meet-pack-open'))); await page.getByTestId('meet-pack-pin').waitFor({ timeout: 8000 }); await page.waitForTimeout(500); };
const unlock = async (p) => { await page.getByTestId('meet-pack-pin-input').fill(p); await page.getByTestId('meet-pack-unlock').click(); };
// 小さな見本の写真(PNG・単色)
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#7fb069'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#fff'; g.fillRect(20, 20, 120, 60); return c.toDataURL('image/png').split(',')[1]; });
const file = (name) => ({ name, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
const idb = () => page.evaluate(async () => { const db = await new Promise(res => { const q = indexedDB.open('tsumugiPhotoQ', 1); q.onupgradeneeded = () => { try { q.result.createObjectStore('photos', { keyPath: 'id' }); } catch {} }; q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); if (!db) return []; return await new Promise(res => { const g = db.transaction('photos').objectStore('photos').getAll(); g.onsuccess = () => res(g.result.map(x => ({ enc: x.enc, pid: x.pid, store: x.storeId, json: JSON.stringify(x).slice(0, 4000) }))); g.onerror = () => res([]); }); });
await openViewer(); await unlock(PIN); await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }); await page.waitForTimeout(1500);
// ①
await page.getByTestId('meet-pack-tab-photo').click(); await page.waitForTimeout(500);
r.photo_tab = await page.getByTestId('meet-pack-photo').isVisible();
await page.getByTestId('meet-pack-pcat-cat_1').click(); await page.getByTestId('meet-pack-ptitle').fill('見本 保険証');
await page.getByTestId('meet-pack-pfile').setInputFiles(file('image.png')); await page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }); await page.waitForTimeout(2500);
r.one_row = (await page.getByTestId('meet-pack-prow').count()) === 1;
const rowTxt = await page.getByTestId('meet-pack-prow').first().innerText().catch(() => '');
r.row_title_cat = rowTxt.includes('見本 保険証') && rowTxt.includes('基本情報');
r.tab_count = /写真・書類（1）/.test(await page.getByTestId('meet-pack-tab-photo').innerText());
// ②
{ const a = await idb(); r.idb_one_enc = a.length === 1 && a[0].enc === true && String(a[0].pid) === String(S.pid) && a[0].store === 'demo'; r.idb_no_plain_title = a.length === 1 && !a[0].json.includes('保険証') && !a[0].json.includes('image.png'); }
// ③
await page.getByTestId('meet-pack-pfile').setInputFiles(file('photo2.png')); await page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }); await page.waitForTimeout(2500);
r.two_rows = (await page.getByTestId('meet-pack-prow').count()) === 2;
const delBtn = page.locator('[data-testid^="meet-pack-pdel-"]').last(); await delBtn.click(); await page.waitForTimeout(1200);
r.deleted_back_to_one = (await page.getByTestId('meet-pack-prow').count()) === 1 && (await idb()).length === 1;
// ④
await page.getByTestId('meet-pack-close').click(); await page.waitForTimeout(500);
await openViewer(); await unlock(PIN); await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }); await page.waitForTimeout(1000);
await page.getByTestId('meet-pack-tab-photo').click(); await page.waitForTimeout(1500);
r.kept_after_reopen = (await page.getByTestId('meet-pack-prow').count()) === 1;
r.thumb_shown = await page.getByTestId('meet-pack-prow').first().locator('img').evaluate(el => el.complete && el.naturalWidth > 0).catch(() => false);
await page.getByTestId('meet-pack-close').click(); await page.waitForTimeout(500);
// 10 回まちがい → 控えも写真も消える
await openViewer();
await page.evaluate(() => localStorage.setItem('tsuMeetPackFail', JSON.stringify({ n: 9, at: 0 }))); await unlock('999999'); await page.waitForTimeout(2500); // 9 回まちがえた所から(待ち時間は過ぎた扱い)
r.ten_wrong_clears_photos = (await idb()).length === 0 && /消しました/.test(await page.getByTestId('meet-pack-msg').innerText().catch(() => ''));
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
