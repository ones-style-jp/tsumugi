// 2026-12-05 trial695: テスト店舗で、招待コードの「サーバーに登録できたか」の確かめ
//   ① つながっているとき: コード発行 → 注意の小窓は出ない・サーバーの一覧に載る
//   ② 電波が無いとき: コード発行 →「登録できませんでした」の小窓 → 電波が戻ると自動で登録し直し「登録できました」→ サーバーの一覧に載る
//   片付け: 作った招待は「削除」で消す(消せなかった数は正直に出す)。コードそのものは画面に出さない
//   LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node scripts/live_695invite.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-inv-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-inv-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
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

const dlg = []; A.page.on('dialog', d => { try { dlg.push(String(d.message()).replace(/\s+/g, ' ').replace(/\d{4}-?\d{4}/g, 'CODE').slice(0, 70)); } catch {} });
const invs = (page) => page.evaluate((pid) => ((JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').familyInvites) || []).filter(i => i.patientId === pid).map(i => ({ code: i.code, cloud: !!i._cloud, used: !!i.usedBy })), PID);
const openModal = async () => { await resume(A.page, 'master', PID); await A.page.waitForTimeout(1500); await A.page.locator('button:visible', { hasText: /アカウント管理/ }).first().click(); await A.page.waitForTimeout(3000); };
const issue = async () => { const b0 = (await invs(A.page)).map(i => i.code); await A.page.locator('button:visible', { hasText: /^コード発行$/ }).first().click(); await A.page.waitForTimeout(2000); const n = (await invs(A.page)).find(i => !b0.includes(i.code)); return n ? n.code : null; };
const cloudOf = async (code) => ((await invs(A.page)).find(i => i.code === code) || {}).cloud === true;
const made = [];
try {
  await openModal(); const n0 = (await invs(A.page)).length; console.log('invites before', n0);
  // ① つながっているとき
  const d0 = dlg.length; const c1 = await issue(); r.i1_issued_online = !!c1; if (c1) made.push(c1);
  const ok1 = c1 && await poll(() => cloudOf(c1), 40000, 3000); r.i2_online_on_server = !!ok1; r.i3_online_no_warning = !dlg.slice(d0).some(m => /登録できませんでした|重なった/.test(m)); console.log('dialogs ①', JSON.stringify(dlg.slice(d0)));
  // ② 電波が無いとき
  await A.ctx.setOffline(true); await A.page.waitForTimeout(800); const d1 = dlg.length; const c2 = await issue(); r.i4_issued_offline = !!c2; if (c2) made.push(c2);
  const warned = await poll(async () => dlg.slice(d1).some(m => /登録できませんでした/.test(m)), 40000, 1500); r.i5_offline_warned = !!warned; console.log('dialogs ②', JSON.stringify(dlg.slice(d1)));
  r.i6_offline_kept_in_list = !!c2 && (await invs(A.page)).some(i => i.code === c2) && !(await cloudOf(c2));
  await A.page.waitForTimeout(8000); await A.ctx.setOffline(false); const t0 = Date.now(); const d2 = dlg.length;
  const told = await poll(async () => dlg.slice(d2).some(m => /登録できました/.test(m)), 70000, 1500); r.i7_back_registered_notice = !!told; console.log('registered notice after sec', Math.round((Date.now() - t0) / 1000), JSON.stringify(dlg.slice(d2)));
  const ok2 = c2 && await poll(() => cloudOf(c2), 40000, 3000); r.i8_back_on_server = !!ok2;
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 600)); r.no_error = false; }
// 片付け: 作った招待を消す
try { await A.ctx.setOffline(false); let left = 0;
  for (const code of made) { const hit = await A.page.evaluate((code) => { const el = [...document.querySelectorAll('div')].find(e => e.children.length === 0 && (e.textContent || '').trim() === code); if (!el) return false; let p = el; for (let i = 0; i < 8 && p; i++) { p = p.parentElement; const bt = p && [...p.querySelectorAll('button')].find(x => (x.textContent || '').trim() === '削除'); if (bt) { bt.click(); return true; } } return false; }, code);
    await A.page.waitForTimeout(5000); const still = (await invs(A.page)).some(i => i.code === code); if (!hit || still) left++; }
  r.z_cleanup_all_deleted = left === 0; console.log('made', made.length, 'left', left, 'dialogs tail', JSON.stringify(dlg.slice(-4)));
  // 開き直した端末にも残っていない
  const C = await open('C', 'home'); await C.page.waitForTimeout(8000); const lc = await invs(C.page); r.z_fresh_device_clean = !lc.some(i => made.includes(i.code)); await C.ctx.close();
} catch (e) { console.log('CLEANUP ERROR', String(e && e.stack || e).slice(0, 400)); r.z_cleanup_all_deleted = false; }
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close(); console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
