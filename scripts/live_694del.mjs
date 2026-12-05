// 2026-12-05 trial694 / 1205a(通信が無いときの総点検): テスト店舗で、通信が無いあいだの「取り消し」(提供記録の削除)が消えないこと
//   ① 月間スケジュールで先の日を欠席にする → ほかの端末 C に届く ② 通信を切って「取り消し」→ この端末からは消える・削除を端末に控える
//   ③ 通信を戻すが削除の通信だけ止めて読み込み直す → 取り消した記録が戻らない・上に「未送信」 ④ 通す → 自動で削除が届き、新しい端末にも記録が無い
//   ⑤ 同じ日に記録を作り直す(運動の○)→ 新しい端末で、前の欠席と理由が戻っていない ⑥ 片付け
//   LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node scripts/live_694del.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-del-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-del-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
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

const DEL = /rpc\/delete_ticket_record/;
const clickCell = async (page) => { await gotoMonth(page, D); await page.locator(`[data-testid="ms-cell-${Number(D.slice(8))}-${AP}"]`).first().click(); await page.waitForTimeout(800); };
let routed = false, off = false, made = false;
try {
  await openMonthly(A.page); await gotoMonth(A.page, D);
  const r0 = await recFull(A.page, D); console.log('before', JSON.stringify(r0), 'cell', await cellOf(A.page, D, AP)); r.s0_clean = !r0 || (r0.status !== '欠席' && !/○/.test(marks(r0)));
  // ① 欠席にする
  await clickCell(A.page); await A.page.locator('button:visible', { hasText: /^欠席$/ }).last().click(); await A.page.waitForTimeout(800);
  const modal = A.page.locator('div.fixed', { hasText: '保存して反映' }).last();
  await modal.evaluate(m => { const b = [...m.querySelectorAll('button')].find(x => (x.textContent || '').trim() && !/キャンセル|保存して反映/.test(x.textContent)); if (b) b.click(); }); await A.page.waitForTimeout(400);
  await modal.locator('button', { hasText: /^保存して反映$/ }).click(); made = true; await A.page.waitForTimeout(7000);
  const r1 = await poll(async () => { const x = await recFull(A.page, D); return x && x.status === '欠席' ? x : null; }, 30000); r.s1_absent = !!r1; console.log('① A', JSON.stringify(r1));
  const REASON = r1 ? r1.tokki : '';
  const C = await open('C', 'home'); const c1 = await poll(async () => { const x = await recFull(C.page, D); return x && x.status === '欠席' ? x : null; }, 60000); r.s1_c_got = !!c1; console.log('① C', JSON.stringify(c1)); await C.ctx.close();
  // ② 通信を切って取り消し
  await A.ctx.setOffline(true); off = true; await A.page.waitForTimeout(500);
  await clickCell(A.page); await A.page.locator('button:visible', { hasText: /^取り消し$/ }).last().click(); await A.page.waitForTimeout(3000);
  console.log('② toast', await toast(A.page));
  const r2 = await poll(async () => { const x = await recFull(A.page, D); return x ? null : 'gone'; }, 30000); r.s2_local_gone = r2 === 'gone';
  const nDel = await idbGet(A.page, 'dels'); r.s2_del_kept = nDel > 0; console.log('② dels in idb', nDel, 'ls', await A.page.evaluate(() => (localStorage.getItem('tsumugiPendingTicketDels_v1') || '').length));
  await A.page.waitForTimeout(4000);
  // ③ 通信は戻すが、削除の通信だけ止めて読み込み直す
  await A.ctx.route(DEL, (rt) => rt.abort()); routed = true; await A.ctx.setOffline(false); off = false;
  await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(20000);
  const lg3 = await slog(A.page, 300); console.log('A log after reload:\n  ' + lg3.filter(x => /pend|rows-delete|restored|boot-merge|table-initial/.test(x)).slice(-12).join('\n  '));
  const r3 = await recFull(A.page, D); r.s3_not_revived = !r3; console.log('③ A after reload', JSON.stringify(r3));
  r.s3_banner = !!(await poll(async () => (await A.page.getByTestId('pend-rows-banner').count()) > 0, 60000, 3000)); console.log('③ banner', (await A.page.getByTestId('pend-rows-banner').innerText().catch(() => '')).replace(/\n/g, ' '));
  // ④ 通す
  await A.ctx.unroute(DEL); routed = false;
  if (await A.page.getByTestId('pend-rows-banner').count()) await A.page.getByTestId('pend-rows-banner').click().catch(() => {});
  r.s4_delete_ok = !!(await poll(async () => (await slog(A.page, 300)).some(x => /rows-delete-ok/.test(x)), 60000, 3000));
  r.s4_banner_gone = !!(await poll(async () => (await A.page.getByTestId('pend-rows-banner').count()) === 0, 30000, 3000));
  const C2 = await open('C2', 'home'); await C2.page.waitForTimeout(12000); const c2 = await recFull(C2.page, D); r.s4_c_gone = !c2; console.log('④ C2', JSON.stringify(c2));
  await openMonthly(C2.page); r.s4_c_cell = !/欠/.test(await cellOf(C2.page, D, AP)); console.log('④ C2 cell', await cellOf(C2.page, D, AP)); await C2.ctx.close();
  // ⑤ 同じ日に作り直す
  await resume(A.page, 'record', PID, AP, D); await setDate(A.page, D);
  await setCell(A.page, cols[0].name, '○'); await A.page.waitForTimeout(9000);
  const C3 = await open('C3', 'home'); const c3 = await poll(async () => { const x = await recFull(C3.page, D); return x && x.ex[cols[0].id] === '○' ? x : null; }, 60000);
  console.log('⑤ C3', JSON.stringify(c3)); r.s5_recreated = !!c3; r.s5_no_old_absence = !!c3 && c3.status !== '欠席' && !(REASON && c3.tokki.includes(REASON)); await C3.ctx.close();
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 600)); r.no_error = false; }
finally {
  try {
    if (routed) await A.ctx.unroute(DEL); if (off) await A.ctx.setOffline(false);
    await A.page.waitForTimeout(3000);
    // 欠席が残っていたら取り消す
    await openMonthly(A.page); await gotoMonth(A.page, D);
    const rz = await recFull(A.page, D);
    if (rz && rz.status === '欠席') { await clickCell(A.page); await A.page.locator('button:visible', { hasText: /^取り消し$/ }).last().click().catch(() => {}); await A.page.waitForTimeout(8000); }
    const rz2 = await recFull(A.page, D);
    if (rz2 && /○/.test(marks(rz2))) { await resume(A.page, 'record', PID, AP, D); await setDate(A.page, D); for (const c of cols) { if (rz2.ex[c.id]) { await setCell(A.page, c.name, 'Delete'); await A.page.waitForTimeout(400); } } await A.page.waitForTimeout(9000); }
    const C9 = await open('C9', 'home'); await C9.page.waitForTimeout(10000); const z = await recFull(C9.page, D); r.y_cleanup = !z || (z.status !== '欠席' && !/○/.test(marks(z))); console.log('cleanup C9', JSON.stringify(z)); await C9.ctx.close();
  } catch (e) { console.log('CLEANUP ERROR', String(e && e.message || e).slice(0, 200)); r.y_cleanup = false; }
}
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close(); console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
