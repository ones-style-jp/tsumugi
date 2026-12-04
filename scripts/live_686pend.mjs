// 2026-12-04 trial686(扇橋店 12/3 午前の iPad の入力がクラウドに届かず消えた): テスト店舗・試験版で、送れなかった提供記録が消えないこと
//   ① 提供記録の書き込みを止めて(upsert_ticket_records を通さない)特記を保存 → 30 秒あとに上のオレンジ「未送信 N件」
//   ② 端末の保存場所をいっぱいにして、もう 1 回直して保存(localStorage に控えが書けない = pend-persist-fail)→ 開き直しても IndexedDB から戻る
//   ③ 書き込みを通すと、自動で送り直されて印が消え、新しい端末 C にも 2 回目の文が届く ④ 片付け: 特記を消す
//   LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node scripts/live_686pend.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-pend-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-pend-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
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

const RPC = /rpc\/upsert_ticket_records/;
const fillLs = (page) => page.evaluate(() => { try { localStorage.removeItem('tsumugiRecSnap_v1'); } catch {} let i = 0; for (const sz of [200000, 20000, 2000, 200, 20]) { const s = 'x'.repeat(sz); for (let k = 0; k < 2000; k++) { try { localStorage.setItem('__live_junk_' + (i++), s); } catch { break; } } } return i; });
const clearLs = (page) => page.evaluate(() => { Object.keys(localStorage).filter(k => k.startsWith('__live_junk_')).forEach(k => localStorage.removeItem(k)); });
const tokkiOf = (page, s) => page.evaluate(({ pid, s }) => { const d = new Date(s + 'T00:00:00'); const jp = `${d.getMonth() + 1}月${d.getDate()}日`; const x = (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').ticketRecords || []).find(r => r.patientId === pid && r.date === jp && Number(r.year) === d.getFullYear() && !r._deleted); return x ? String(x.tokki || '') : null; }, { pid: PID, s });
const banner = (page) => page.getByTestId('pend-rows-banner').count();
const errs = [];
const A = await open('A', 'home'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver); r.v_686 = /trial(68[6-9]|69\d)/.test(String(ver));
const p0 = await pat(A.page); const dowAp = (s) => (p0 && p0.sched || [])[new Date(s + 'T00:00:00').getDay()] || '';
let D = null; for (let i = 1; i < 15 && !D; i++) { const s = iso(addD(i)); if (dowAp(s)) D = s; }
const AP = dowAp(D); console.log('pid', PID, 'day', D, AP);
let routed = false, filled = false;
try {
  await resume(A.page, 'record', PID, AP, D); await setDate(A.page, D);
  await A.ctx.route(RPC, (rt) => rt.abort()); routed = true;
  let tb = await tokkiBox(A.page); await tb.fill(MARK + '1'); await A.page.waitForTimeout(400); await saveRec(A.page);
  const lg1 = await slog(A.page, 200); r.a1_upsert_failed = lg1.some(x => /rows-upsert-fail/.test(x));
  r.a1_banner = !!(await poll(async () => (await banner(A.page)) > 0, 60000, 3000)); console.log('① banner', r.a1_banner, (await A.page.getByTestId('pend-rows-banner').innerText().catch(() => '')).replace(/\n/g, ' '));
  // ② いっぱいにして、もう 1 回
  const nJunk = await fillLs(A.page); filled = true; console.log('junk keys', nJunk);
  await A.page.evaluate(() => localStorage.removeItem('tsumugiPendingTicketRows_v1'));
  tb = await tokkiBox(A.page); await tb.fill(MARK + '2'); await A.page.waitForTimeout(400); await saveRec(A.page);
  await A.page.waitForTimeout(1500);
  r.a2_idb_has_rows = (await A.page.evaluate(() => new Promise((res) => { try { const q = indexedDB.open('tsumugiPendRows', 1); q.onsuccess = () => { try { const g = q.result.transaction('kv', 'readonly').objectStore('kv').get('rows'); g.onsuccess = () => res(Array.isArray(g.result) ? g.result.length : 0); g.onerror = () => res(-1); } catch { res(-2); } }; q.onerror = () => res(-3); } catch { res(-4); } }))) > 0;
  // 端末の保存場所(localStorage)の控えが失われた場合を作る → IndexedDB から戻るか
  await A.page.evaluate(() => localStorage.removeItem('tsumugiPendingTicketRows_v1'));
  await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(8000);
  const lg3 = await slog(A.page, 200); console.log('A log after reload:\n  ' + lg3.filter(x => /pend|rows-upsert|restored/.test(x)).slice(-8).join('\n  '));
  r.a2_restored_idb = lg3.some(x => /pending-rows-restored-idb/.test(x));
  r.a2_banner_after_reload = !!(await poll(async () => (await banner(A.page)) > 0, 60000, 3000));
  // ③ 通す
  await clearLs(A.page); filled = false; await A.ctx.unroute(RPC); routed = false;
  if (await banner(A.page)) await A.page.getByTestId('pend-rows-banner').click().catch(() => {});
  r.a3_banner_gone = !!(await poll(async () => (await banner(A.page)) === 0, 60000, 3000));
  const C = await open('C', 'home'); const c = await poll(async () => { const x = await tokkiOf(C.page, D); return x && x.includes(MARK + '2') ? x : null; }, 60000);
  r.c_got_second = !!c; console.log('③ C', JSON.stringify(c)); await C.ctx.close();
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 600)); r.no_error = false; }
finally {
  try { if (filled) await clearLs(A.page); if (routed) await A.ctx.unroute(RPC); await A.page.waitForTimeout(8000); await clearMarks(A.page, [D], AP); } catch (e) { console.log('CLEANUP ERROR', String(e && e.message || e).slice(0, 200)); }
  const rc = await recOf(A.page, D).catch(() => null); r.y_cleanup = !(rc && rc.mark); console.log('cleanup', JSON.stringify(rc));
}
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close(); console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
