// 2026-12-07 trial701(電波の無い所で撮った写真を、電波が戻ったら送る): テスト店舗で
//   ① 会議の準備 → ② 電波を切って開き直し、会議の控えの画面で写真を入れる(暗号で端末へ)
//   ③ 電波を戻してログイン → 番号を聞かれる → 入れると置き場へ送られ、個人ファイル(基本情報)に入る・端末の控えは空
//   ④ ログインしたまま電波を切って個人ファイルに写真を足す → 店舗のデータには入らず「まだ送っていない 1 件」→ 電波を戻すと自動で入る
//   ⑤ 別の端末にも 2 件とも届く。片付け: 2 件を削除(ゴミ箱へ)・端末の控えを消す
//   LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node scripts/live_701photo.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-photo-' + Math.random().toString(36).slice(2, 6)); });
  await page.locator('input[autocomplete^="username"]').first().fill('test'); await page.locator('input[autocomplete="current-password"]').first().fill('testoooo');
  await page.locator('button[type=submit]:visible, button:visible:has-text("ログイン")').first().click(); await page.waitForTimeout(7000);
  // 「どなたですか」→ 試験 管理者 → 管理者パスワード(出たら) を、画面が落ち着くまで繰り返す
  // 「どなたですか」→ 試験 管理者 → 管理者パスワード(出たら test1234) を、画面が落ち着くまで繰り返す
  const settle = async () => { for (let i = 0; i < 6; i++) {
    const body = await page.locator('body').innerText();
    if (/管理者パスワードを入力/.test(body)) {
      const inp = page.locator('input[type=password]:visible, input[type=text]:visible, input:not([type]):visible').last();
      await inp.fill('test1234'); await page.waitForTimeout(200); await inp.press('Enter'); await page.waitForTimeout(1500);
      await page.locator('button:visible', { hasText: /^(入る|確認|OK|ログイン|決定)$/ }).first().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(4000);
      console.log(tag, 'after pw:', (await page.locator('body').innerText()).slice(0, 100).replace(/\n+/g, ' / ')); continue;
    }
    if (/どなたですか/.test(body)) { const el = page.locator('button:visible', { hasText: /試験 管理者/ }).first(); if (await el.count()) { await el.evaluate(b => b.click()); await page.waitForTimeout(3000); continue; } }
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-photo-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };
const WAIT = process.argv.includes('--wait'), CLEAN_ONLY = process.argv.includes('--cleanup-only');
const PID = Number(process.env.LIVE_PID || 23); const MARK = '未送信の検査(消してよい)';
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addD = (n) => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + n); };
const jpOf = (s) => { const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}月${d.getDate()}日`; };
const T = iso(new Date());
const slog = (page, n = 80) => page.evaluate((n) => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').slice(-n).map(x => `${x.t} ${x.ev}${x.d ? ' ' + JSON.stringify(x.d).slice(0, 70) : ''}`); } catch { return []; } }, n);
const pat = (page) => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const p = (d.patients || []).find(x => x.id === pid); return p ? { st: p.status, hist: (p.pauseHistory || []).map(h => [h.fromDate, h.toDate || '']), sched: p.scheduleAmPm, su: p.statusUpdatedAt || 0 } : null; }, PID);
const recOf = (page, s) => page.evaluate(({ pid, jp, y }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const x = (d.ticketRecords || []).find(r => r.patientId === pid && r.date === jp && Number(r.year) === y && !r._deleted); return x ? { status: x.status || '', mark: /検査/.test(x.tokki || ''), ts: (x._fieldTs && x._fieldTs.status) || 0, saved: x._savedAt || 0, temp: !!(x.temp_AM || x.temp_PM || x.temp) } : null; }, { pid: PID, jp: jpOf(s), y: Number(s.slice(0, 4)) });
const resume = async (page, view, pid, ampm, date) => { await page.evaluate(({ view, pid, ampm, date }) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, ampm: ampm || 'AM', t: Date.now(), ...(date ? { date } : {}) })), { view, pid, ampm, date }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const setDate = async (page, s) => { const inp = page.locator('input[type="date"]:visible').first(); await inp.fill(s); await page.waitForTimeout(2500); };
const rowStatus = (page) => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const p = (d.patients || []).find(x => x.id === pid); const name = p ? p.name : '\u0000';
  const els = [...document.querySelectorAll('body *')].filter(e => e.innerText && e.innerText.includes(name) && /出席|欠席|休止|振替|休業/.test(e.innerText)); if (!els.length) return '';
  els.sort((a, b) => a.innerText.length - b.innerText.length); const t = els[0].innerText.replace(/\s+/g, ' '); const m = t.match(/出席|欠席|休止|振替|休業/); return m ? m[0] : ''; }, PID);
const tokkiBox = async (page) => { let tr = page.locator(`tr:has([data-testid="rv-tokki-pick-${PID}"])`).first(); if (!(await tr.count())) { const nm = await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); return ((d.patients || []).find(x => x.id === pid) || {}).name || ''; }, PID); tr = page.locator('tr', { hasText: nm }).first(); } return tr.locator('textarea').last(); };
const saveRec = async (page) => { await page.locator('button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(6000); };
const openMonthly = async (page) => { await resume(page, 'master', PID); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1000); };
const gotoMonth = async (page, s) => { const [y, m] = s.split('-').map(Number);
  for (let i = 0; i < 3; i++) { const el = page.locator('span.tabular-nums', { hasText: /\d+年\d+月/ }).first(); const lbl = await el.textContent().catch(() => ''); if (lbl && lbl.includes(`${y}年${m}月`)) break;
    const mm = (lbl || '').match(/(\d+)年(\d+)月/); const fwd = mm && (Number(mm[1]) * 12 + Number(mm[2])) < (y * 12 + m);
    await el.locator(fwd ? 'xpath=following-sibling::button[1]' : 'xpath=preceding-sibling::button[1]').click().catch(() => {}); await page.waitForTimeout(600); } };
const cellOf = async (page, s, ap) => { await gotoMonth(page, s); return (await page.locator(`[data-testid="ms-cell-${Number(s.slice(8))}-${ap}"]`).first().textContent().catch(() => '')).trim(); };
const poll = async (fn, ms, step = 3000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const clearMarks = async (page, days, ap) => { for (const s of days) { const rc = await recOf(page, s); if (!rc || !rc.mark) continue; await resume(page, 'record', PID, ap, s); await setDate(page, s); const tb = await tokkiBox(page); if (await tb.count() && await tb.isEnabled().catch(() => false)) { await tb.fill(''); await page.waitForTimeout(400); await saveRec(page); } const r2 = await recOf(page, s); console.log('cleanup: mark', s, '→', JSON.stringify(r2 && { status: r2.status, mark: r2.mark })); } };


const errs = [];
const A = await open('A', 'home'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver);
const p0 = await pat(A.page); const dowAp = (s) => (p0 && p0.sched || [])[new Date(s + 'T00:00:00').getDay()] || '';
const SKIP = Number(process.env.LIVE_SKIP || 0); let D = null, _sk = SKIP; for (let i = 1; i < 29 && !D; i++) { const s = iso(addD(i)); if (dowAp(s)) { if (_sk-- > 0) continue; D = s; } }
const AP = dowAp(D); console.log('pid', PID, 'day', D, AP);
const recFull = (page, s) => page.evaluate(({ pid, s }) => { const d = new Date(s + 'T00:00:00'); const jp = `${d.getMonth() + 1}月${d.getDate()}日`; const x = (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').ticketRecords || []).find(r => r.patientId === pid && r.date === jp && Number(r.year) === d.getFullYear() && !r._deleted); return x ? { id: String(x.id), status: x.status || '', tokki: String(x.tokki || ''), ex: x.exercises || {} } : null; }, { pid: PID, s });
const cols = await A.page.evaluate(() => ((JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').systemSettings || {}).exerciseItems || []).filter(it => it.type !== 'individual' && it.type !== 'toggle' && !it.hidden).slice(0, 4).map(it => ({ id: it.id, name: it.name })));
const cellIdx = (page, name) => page.evaluate(({ pid, name }) => { const tr = document.querySelector(`tr[data-rv-pid="${pid}"]`); const tbl = tr && tr.closest('table'); if (!tbl) return -1; const ths = [...tbl.querySelectorAll('thead tr')].pop().children; return [...ths].findIndex(th => (th.textContent || '').trim() === name); }, { pid: PID, name });
const key = (page, k) => page.evaluate((k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), k);
const setCell = async (page, name, k) => { const i = await cellIdx(page, name); if (i < 0) throw new Error('列が見つからない ' + name); await page.locator(`tr[data-rv-pid="${PID}"] > td:nth-child(${i + 1}) input`).first().click(); await page.waitForTimeout(500); await key(page, k); await page.waitForTimeout(400); await key(page, 'Escape'); await page.waitForTimeout(300); };
const marks = (x) => cols.map(c => (x && x.ex && typeof x.ex[c.id] === 'string') ? x.ex[c.id] : '').join('|');
const idbGet = (page, k) => page.evaluate((k) => new Promise((res) => { try { const q = indexedDB.open('tsumugiPendRows', 1); q.onupgradeneeded = () => { try { q.result.createObjectStore('kv'); } catch {} }; q.onsuccess = () => { try { const g = q.result.transaction('kv', 'readonly').objectStore('kv').get(k); g.onsuccess = () => res(Array.isArray(g.result) ? g.result.length : 0); g.onerror = () => res(-1); } catch { res(-2); } }; q.onerror = () => res(-3); } catch { res(-4); } }), k);
const toast = async (page) => (await page.locator('body').innerText()).split('\n').filter(l => /保存|取り消し|通信|同期|削除/.test(l) && l.length < 120).slice(-3).join(' / ');

const data = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); } catch { return {}; } });
const pfFiles = async (page) => { const d = await data(page); const p = (d.patients || []).find(x => x.id === PID); return (((p || {}).personalFile || {}).files || []); };
const idbN = (page) => page.evaluate(async () => { const db = await new Promise(res => { const q = indexedDB.open('tsumugiPhotoQ', 1); q.onupgradeneeded = () => { try { q.result.createObjectStore('photos', { keyPath: 'id' }); } catch {} }; q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); if (!db) return -1; return await new Promise(res => { const g = db.transaction('photos').objectStore('photos').getAll(); g.onsuccess = () => res(g.result.length); g.onerror = () => res(-1); }); });
const PIN = String(100000 + Math.floor(Math.random() * 899999)); const TG = String(Date.now() % 100000);
const T1 = `検査 写真 控え ${TG}`, N1 = `kensa_pack_${TG}.png`, T2 = `kensa_login_${TG}`, N2 = `${T2}.png`;
const png = await A.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 260; const g = c.getContext('2d'); g.fillStyle = '#7fb069'; g.fillRect(0, 0, 400, 260); g.fillStyle = '#fff'; g.fillRect(30, 30, 160, 80); return c.toDataURL('image/png').split(',')[1]; });
const file = (name) => ({ name, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
const openPF = async (page) => { await page.evaluate((pid) => { try { sessionStorage.setItem('tsumugiReopenPF', JSON.stringify({ patientId: pid, tab: 'cat_1' })); } catch {} }, PID); await resume(page, 'master', PID); await page.waitForTimeout(3500);
  if (!(await page.getByTestId('pf-files').count())) { await page.locator('button:visible', { hasText: /個人ファイル/ }).first().click().catch(() => {}); await page.waitForTimeout(1500); await page.locator('button:visible', { hasText: /^基本情報$/ }).first().click().catch(() => {}); await page.waitForTimeout(1200); } };
let made = [];
try {
  // ①
  await resume(A.page, 'dash_personal', PID); await A.page.waitForTimeout(3000);
  await A.page.getByTestId('dash-meet-prep').first().click(); await A.page.waitForTimeout(800);
  await A.page.getByTestId('meet-prep-pin').fill(PIN); await A.page.getByTestId('meet-prep-pin2').fill(PIN); await A.page.getByTestId('meet-prep-go').click();
  await A.page.getByTestId('meet-prep-done').waitFor({ timeout: 60000 }); r.a_prepared = true;
  await A.page.getByTestId('meet-prep-close').click(); await A.page.waitForTimeout(4000);
  // ② 電波なしで写真
  await A.page.evaluate(() => { const s = sessionStorage.getItem('tsumugiStaffSession'); localStorage.setItem('__chkSess', s || ''); sessionStorage.setItem('__chkSess', s || ''); sessionStorage.removeItem('tsumugiStaffSession'); });
  await A.ctx.setOffline(true); await A.page.waitForTimeout(800);
  await A.page.reload({ waitUntil: 'domcontentloaded', timeout: 25000 }).catch(e => console.log('reload err', String(e).slice(0, 100))); await A.page.waitForTimeout(5000);
  await A.page.getByTestId('meet-pack-open').click(); await A.page.getByTestId('meet-pack-pin-input').fill(PIN); await A.page.getByTestId('meet-pack-unlock').click();
  await A.page.getByTestId('meet-pack-view').waitFor({ timeout: 20000 }); await A.page.waitForTimeout(1500);
  await A.page.getByTestId('meet-pack-tab-photo').click(); await A.page.waitForTimeout(500);
  await A.page.getByTestId('meet-pack-pcat-cat_1').click(); await A.page.getByTestId('meet-pack-ptitle').fill(T1);
  await A.page.getByTestId('meet-pack-pfile').setInputFiles(file(N1)); await A.page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }); await A.page.waitForTimeout(3000);
  r.b_offline_photo_kept = (await A.page.getByTestId('meet-pack-prow').count()) === 1 && (await idbN(A.page)) === 1; console.log('② 控え', await idbN(A.page));
  await A.page.getByTestId('meet-pack-close').click(); await A.page.waitForTimeout(800);
  // ③ 電波を戻してログイン(開き直すので番号のメモリは無い → 番号を聞かれる)
  await A.ctx.setOffline(false);
  await A.page.evaluate(() => { const s = sessionStorage.getItem('__chkSess') || localStorage.getItem('__chkSess'); if (s) sessionStorage.setItem('tsumugiStaffSession', s); localStorage.removeItem('__chkSess'); });
  await A.page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  const pp = A.page.getByTestId('photoq-pin'); await pp.waitFor({ timeout: 90000 }).catch(() => {}); r.c_pin_prompt = await pp.isVisible().catch(() => false);
  await A.page.getByTestId('photoq-pin-input').fill('000000'); await A.page.getByTestId('photoq-pin-send').click(); await A.page.waitForTimeout(4000);
  r.c_wrong_pin_msg = /ちがいます/.test(await A.page.getByTestId('photoq-pin-msg').innerText().catch(() => ''));
  await A.page.getByTestId('photoq-pin-input').fill(PIN); await A.page.getByTestId('photoq-pin-send').click(); const t0 = Date.now();
  await poll(async () => (await pfFiles(A.page)).some(f => f && f.title === T1 && f.storagePath && !f.data), 120000, 3000);
  const f1 = (await pfFiles(A.page)).find(f => f && f.title === T1); if (f1) made.push(f1.name);
  r.c_sent_to_pf = !!(f1 && f1.storagePath && !f1.data && f1.categoryId === 'cat_1'); console.log('③ 送るまで秒', Math.round((Date.now() - t0) / 1000));
  r.c_queue_empty = (await idbN(A.page)) === 0; r.c_prompt_gone = !(await pp.isVisible().catch(() => false));
  // ④ ログインしたまま電波を切って、個人ファイルに写真を足す
  await openPF(A.page); r.d_pf_open = (await A.page.getByTestId('pf-files').count()) > 0;
  await A.ctx.setOffline(true); await A.page.waitForTimeout(1000);
  await A.page.getByTestId('pf-files').locator('input[type=file]').first().setInputFiles(file(N2)); await A.page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }); await A.page.waitForTimeout(6000);
  r.d_pending_line = await A.page.getByTestId('pf-photoq-pending').isVisible().catch(() => false);
  r.d_not_in_store_data = !(await pfFiles(A.page)).some(f => f && f.title === T2); r.d_queued = (await idbN(A.page)) === 1;
  await A.ctx.setOffline(false); const t1 = Date.now();
  await poll(async () => (await pfFiles(A.page)).some(f => f && f.title === T2 && f.storagePath && !f.data), 120000, 3000);
  const f2 = (await pfFiles(A.page)).find(f => f && f.title === T2); if (f2) made.push(f2.name);
  r.d_sent_after_online = !!(f2 && f2.storagePath && !f2.data); console.log('④ 送るまで秒', Math.round((Date.now() - t1) / 1000));
  await A.page.waitForTimeout(1500); r.d_pending_gone = !(await A.page.getByTestId('pf-photoq-pending').isVisible().catch(() => false)) && (await idbN(A.page)) === 0;
  // ⑤ 別の端末
  const C = await open('C', 'home'); C.page.on('pageerror', e => errs.push('C ' + e.message.slice(0, 160)));
  await poll(async () => { const fs = await pfFiles(C.page); return fs.some(f => f && f.title === T1) && fs.some(f => f && f.title === T2); }, 120000, 5000);
  { const fs = await pfFiles(C.page); r.e_other_device = fs.some(f => f && f.title === T1) && fs.some(f => f && f.title === T2); }
  console.log('A log', (await slog(A.page, 12)).filter(x => /photo|pend|save/.test(x)).join(' | ').slice(0, 700)); await C.ctx.close();
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 600)); r.no_error = false; }
// 片付け
try { await A.ctx.setOffline(false); await A.page.evaluate(() => { const s = sessionStorage.getItem('__chkSess') || localStorage.getItem('__chkSess'); if (s && !sessionStorage.getItem('tsumugiStaffSession')) sessionStorage.setItem('tsumugiStaffSession', s); localStorage.removeItem('__chkSess'); }).catch(() => {});
  await A.page.evaluate(() => Promise.all(['tsumugiMeetPack', 'tsumugiPhotoQ'].map(n => new Promise(res => { try { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => res(true); } catch { res(false); } }))));
  const left = (await pfFiles(A.page)).filter(f => f && (f.title === T1 || f.title === T2));
  if (left.length) { await openPF(A.page);
    for (const f of left) { const row = A.page.getByTestId('pf-files').locator('div.flex.items-start', { hasText: f.name }).first(); await row.scrollIntoViewIfNeeded().catch(() => {}); await row.locator('button', { hasText: /^削除$/ }).click().catch(e => console.log('del err', String(e).slice(0, 80))); await A.page.waitForTimeout(2500); } await A.page.waitForTimeout(6000); }
  const D2 = await open('D', 'home'); await D2.page.waitForTimeout(6000); r.z_cleanup = !(await pfFiles(D2.page)).some(f => f && (f.title === T1 || f.title === T2)); console.log('片付け', r.z_cleanup); await D2.ctx.close();
} catch (e) { console.log('CLEANUP ERROR', String(e && e.stack || e).slice(0, 400)); r.z_cleanup = false; }
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close(); console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
