// 2026-12-04 trial692 / 1204e(本部「iPad で Wi-Fi が切れているあいだに付けた運動の○が、LTE でつながっても PC に出ない。血圧は出た」)
//   テスト店舗で、電波が無いあいだに何回かに分けて付けた運動の○が、つながったあと全部ほかの端末に届くこと
//   ① つながっているあいだに 1 つ目の○ → 届く ② 提供記録の書き込みを止めて(upsert_ticket_records を通さない)2〜4 つ目の○を 1 つずつ(自動保存を待ちながら)
//   ③ 書き込みを通す → 自動で送り直し → 新しい端末 C に 4 つとも○(直す前は 1 つ目と 4 つ目だけ) ④ 片付け: 4 つとも消す
//   LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node scripts/live_692exmerge.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-exm-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-exm-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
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
const errs = [];
const A = await open('A', 'home'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver);
const p0 = await pat(A.page); const dowAp = (s) => (p0 && p0.sched || [])[new Date(s + 'T00:00:00').getDay()] || '';
let D = null; for (let i = 1; i < 15 && !D; i++) { const s = iso(addD(i)); if (dowAp(s)) D = s; }
const AP = dowAp(D); console.log('pid', PID, 'day', D, AP);
const exOf = (page, s) => page.evaluate(({ pid, s }) => { const d = new Date(s + 'T00:00:00'); const jp = `${d.getMonth() + 1}月${d.getDate()}日`; const x = (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').ticketRecords || []).find(r => r.patientId === pid && r.date === jp && Number(r.year) === d.getFullYear() && !r._deleted); return x ? { ex: x.exercises || {}, ts: (x._fieldTs && x._fieldTs.exercises) || 0 } : null; }, { pid: PID, s });
// 運動の列(先頭から 4 つ・テンキーで入れる欄)
const cols = await A.page.evaluate(() => ((JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').systemSettings || {}).exerciseItems || []).filter(it => it.type !== 'individual' && it.type !== 'toggle' && !it.hidden).slice(0, 4).map(it => ({ id: it.id, name: it.name })));
const cellIdx = (page, name) => page.evaluate(({ pid, name }) => { const tr = document.querySelector(`tr[data-rv-pid="${pid}"]`); const tbl = tr && tr.closest('table'); if (!tbl) return -1; const ths = [...tbl.querySelectorAll('thead tr')].pop().children; return [...ths].findIndex(th => (th.textContent || '').trim() === name); }, { pid: PID, name });
const key = (page, k) => page.evaluate((k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), k);
const setCell = async (page, name, k) => { const i = await cellIdx(page, name); if (i < 0) throw new Error('列が見つからない ' + name); await page.locator(`tr[data-rv-pid="${PID}"] > td:nth-child(${i + 1}) input`).first().click(); await page.waitForTimeout(500); await key(page, k); await page.waitForTimeout(400); await key(page, 'Escape'); await page.waitForTimeout(300); };
const marks = (x) => cols.map(c => (x && x.ex && typeof x.ex[c.id] === 'string') ? x.ex[c.id] : '').join('|');
let routed = false;
try {
  await resume(A.page, 'record', PID, AP, D); await setDate(A.page, D);
  r.cols4 = cols.length === 4; console.log('cols', cols.map(c => c.name).join(' '));
  const before = await exOf(A.page, D); console.log('before', marks(before)); r.a0_clean = !/○/.test(marks(before));
  // ① つながっているあいだに 1 つ目
  await setCell(A.page, cols[0].name, '○'); await A.page.waitForTimeout(7000);
  // ② 止めて 2〜4 つ目を 1 つずつ(自動保存 1.2 秒を待つ)
  await A.ctx.route(RPC, (rt) => rt.abort()); routed = true;
  for (const c of cols.slice(1)) { await setCell(A.page, c.name, '○'); await A.page.waitForTimeout(4500); }
  const lg1 = await slog(A.page, 200); r.a2_upsert_failed = lg1.filter(x => /rows-upsert-fail/.test(x)).length >= 2; console.log('fail logs', lg1.filter(x => /rows-upsert-fail/.test(x)).length);
  const aLocal = await exOf(A.page, D); r.a2_local_all4 = marks(aLocal) === '○|○|○|○'; console.log('② A', marks(aLocal));
  // ③ 通す
  await A.ctx.unroute(RPC); routed = false; await A.page.waitForTimeout(20000);
  const lg2 = await slog(A.page, 60); console.log('A log:\n  ' + lg2.filter(x => /rows-upsert/.test(x)).slice(-5).join('\n  '));
  const C = await open('C', 'home');
  await poll(async () => { const x = await exOf(C.page, D); return x && x.ex[cols[3].id] === '○'; }, 60000);
  const c = await exOf(C.page, D); console.log('③ C', marks(c), JSON.stringify(c && c.ex).slice(0, 200));
  r.c_all4 = marks(c) === '○|○|○|○'; await C.ctx.close();
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 600)); r.no_error = false; }
finally {
  try {
    if (routed) await A.ctx.unroute(RPC);
    await resume(A.page, 'record', PID, AP, D); await setDate(A.page, D);
    for (const c of cols) { await setCell(A.page, c.name, 'Delete'); await A.page.waitForTimeout(400); }
    await A.page.waitForTimeout(8000);
    const C2 = await open('C2', 'home'); const z = await poll(async () => { const x = await exOf(C2.page, D); return (!x || !/○/.test(marks(x))) ? (x || { ex: {} }) : null; }, 40000);
    r.y_cleanup = !!z; console.log('cleanup C2', z ? marks(z) : 'NG ' + marks(await exOf(C2.page, D))); await C2.ctx.close();
  } catch (e) { console.log('CLEANUP ERROR', String(e && e.message || e).slice(0, 200)); r.y_cleanup = false; }
}
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close(); console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
