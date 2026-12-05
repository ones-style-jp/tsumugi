// 2026-12-05 trial696: テスト店舗で、提供記録のほかの入力(店舗データ)も電波が無いあいだに入れて消えないかを確かめる
//   ① 電波を切る → 利用者マスタの待ち合わせ場所を変えて保存 → カレンダーに予定を足す(読み込み直さずに画面を切り替える)
//   ② 電波を戻す → 別の端末に両方届く
//   ③ もう一度切って予定をもう 1 件 → 電波が無いまま読み込み直す → 端末に残っている → 電波を戻す → 別の端末に届く
//   片付け: 待ち合わせ場所を元に戻し、足した予定を消す
//   LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node scripts/live_695areas.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-areas-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-areas-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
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
const place = async (page) => String((((await data(page)).patients || []).find(p => p.id === PID) || {}).pickupPlace || '');
const hasEv = async (page, t) => ((await data(page)).scheduleEvents || []).some(e => e && e.title === t && !e._deleted);
const nav = async (page, name) => { const bt = page.locator('button:visible', { hasText: new RegExp('^' + name) }).first();
  // 利用者マスタの名簿の引き出し(幅のせまい画面で左から出る)が開いていたら、幕を押して閉じてから
  await page.evaluate(() => { const m = [...document.querySelectorAll('div.fixed.inset-0[aria-hidden="true"]')].find(e => /bg-black\/50/.test(e.className)); if (m) m.click(); }); await page.waitForTimeout(600);
  try { await bt.click({ timeout: 6000 }); } catch { const bx = await bt.boundingBox(); const info = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e) return 'none'; let f = e; while (f && f !== document.body && getComputedStyle(f).position !== 'fixed') f = f.parentElement; return (e.outerHTML || '').slice(0, 200) + ' || FIXED: ' + ((f && f.className) || '').toString().slice(0, 160) + ' || ' + ((f && f.innerText) || '').replace(/\n+/g, ' / ').slice(0, 400); }, [bx.x + bx.width / 2, bx.y + bx.height / 2]); console.log('nav 左のメニューが畳まれている(台本の画面幅の都合)→ 直接押す', info.slice(0, 80)); await bt.evaluate(e => e.click()); }
  await page.waitForTimeout(3000); };
const openTab = async (page) => { await page.evaluate(() => { const m = [...document.querySelectorAll('div.fixed.inset-0[aria-hidden="true"]')].find(e => /bg-black\/50/.test(e.className)); if (m) m.click(); }); await page.waitForTimeout(500); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(900); await page.getByTestId('pickup-place-sel').first().scrollIntoViewIfNeeded(); };
const masterSave = async (page) => { await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(7000); };
const addEv = async (page, title) => { await page.getByTestId('sch-add').click(); await page.waitForTimeout(600); await page.getByTestId('sch-kind-event').click().catch(() => {}); await page.waitForTimeout(200); await page.locator('[data-testid="sch-modal"] input').first().type(title); await page.waitForTimeout(200); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(6000); };
const say = async (page) => (await page.locator('body').innerText()).split('\n').filter(l => /未送信|送れて|保存でき|通信|電波|見るだけ/.test(l) && l.length < 90).slice(0, 4).join(' / ');
const TG = String(Date.now() % 100000); const T1 = `検査 電波なし1 ${TG}`, T2 = `検査 電波なし2 ${TG}`;
let ORIG = null, C = null;
try {
  await resume(A.page, 'master', PID); await openTab(A.page); ORIG = await place(A.page); const V1 = ORIG === '玄関前' ? '自宅前' : '玄関前'; console.log('orig place set?', !!ORIG);
  C = await open('C', 'home'); C.page.on('pageerror', e => errs.push('C ' + e.message.slice(0, 160)));
  // ① 電波を切って 2 か所に入れる
  await A.ctx.setOffline(true); await A.page.waitForTimeout(1500);
  await A.page.getByTestId('pickup-place-sel').first().selectOption(V1); await A.page.waitForTimeout(300); await masterSave(A.page);
  r.a1_place_saved_on_device = (await place(A.page)) === V1; console.log('① 画面の文', await say(A.page));
  await nav(A.page, 'カレンダー'); await addEv(A.page, T1); r.a2_event_saved_on_device = await hasEv(A.page, T1); console.log('① 画面の文(カレンダー)', await say(A.page));
  console.log('A log offline', (await slog(A.page, 10)).join(' | ').slice(0, 900));
  r.a3_not_in_cloud_yet = (await place(C.page)) !== V1 && !(await hasEv(C.page, T1));
  // ② 電波を戻す → 別の端末に届く
  await A.page.waitForTimeout(20000); await A.ctx.setOffline(false); const t0 = Date.now();
  const got = await poll(async () => (await place(C.page)) === V1 && (await hasEv(C.page, T1)), 150000, 3000); console.log('arrived at C after sec', Math.round((Date.now() - t0) / 1000));
  r.b1_place_arrived = (await place(C.page)) === V1; r.b2_event_arrived = await hasEv(C.page, T1);
  console.log('A log back', (await slog(A.page, 10)).join(' | ').slice(0, 900));
  // ③ もう一度切って予定をもう 1 件 → 電波が無いまま読み込み直す
  await A.ctx.setOffline(true); await A.page.waitForTimeout(1500); await addEv(A.page, T2); r.c1_event2_saved_on_device = await hasEv(A.page, T2);
  let reopened = true; try { await A.page.reload({ waitUntil: 'domcontentloaded', timeout: 25000 }); } catch { reopened = false; } await A.page.waitForTimeout(9000);
  const txt = reopened ? (await A.page.locator('body').innerText().catch(() => '')) : ''; console.log('③ 電波なしで開き直せた?', reopened && /つむぎ|カレンダー/.test(txt), '/', await say(A.page).catch(() => ''));
  r.c2_event2_still_on_device = await hasEv(A.page, T2).catch(() => false);
  await A.page.waitForTimeout(15000); await A.ctx.setOffline(false); const t1 = Date.now();
  // 電波が無いと開き直せない端末(画面そのものが出ない)では、電波が戻って開き直したあとに端末に残っているかで見る
  if (!(reopened && /つむぎ|カレンダー/.test(txt))) { await A.page.reload({ waitUntil: 'networkidle' }).catch(() => {}); await A.page.waitForTimeout(2500); r.c2_event2_still_on_device = await hasEv(A.page, T2).catch(() => false); await A.page.waitForTimeout(3500); }
  await poll(async () => await hasEv(C.page, T2), 180000, 3000); r.c3_event2_arrived = await hasEv(C.page, T2); console.log('event2 at C after sec', Math.round((Date.now() - t1) / 1000));
  r.c4_event1_place_not_lost = (await place(C.page)) === V1 && (await hasEv(C.page, T1));
  console.log('A log end', (await slog(A.page, 14)).join(' | ').slice(0, 1200));
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 600)); r.no_error = false; }
// 片付け
try { await A.ctx.setOffline(false); await A.page.waitForTimeout(3000);
  if (ORIG !== null && (await place(A.page).catch(() => ORIG)) !== ORIG) { await resume(A.page, 'master', PID); await openTab(A.page); await A.page.getByTestId('pickup-place-sel').first().selectOption(ORIG); await A.page.waitForTimeout(300); await masterSave(A.page); await A.page.waitForTimeout(6000); console.log('place restored', (await place(A.page)) === ORIG); }
  for (const t of [T1, T2]) { if (!(await hasEv(A.page, t).catch(() => false))) continue; await resume(A.page, 'schedule', null); await A.page.locator(`text=${t}`).first().click(); await A.page.waitForTimeout(600); await A.page.locator('button:visible', { hasText: /^削除$/ }).last().click(); await A.page.waitForTimeout(8000); }
  if (ORIG !== null) { await resume(A.page, 'master', PID); await openTab(A.page); const sel = A.page.getByTestId('pickup-place-sel').first(); const opts = await sel.evaluate(s => [...s.options].map(o => o.value)); if (opts.includes(ORIG)) await sel.selectOption(ORIG); else { await sel.selectOption('その他'); await A.page.getByTestId('pickup-place-other').first().type(ORIG); } await A.page.waitForTimeout(300); await masterSave(A.page); }
  await A.page.waitForTimeout(6000); const D2 = await open('D', 'home'); await D2.page.waitForTimeout(8000);
  r.z_cleanup = (await place(D2.page)) === (ORIG || '') && !(await hasEv(D2.page, T1)) && !(await hasEv(D2.page, T2)); await D2.ctx.close();
} catch (e) { console.log('CLEANUP ERROR', String(e && e.stack || e).slice(0, 400)); r.z_cleanup = false; }
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close(); console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
