// 2026-11-30 1130d / trial669: 連絡帳 → 連絡事項の編集 → 表示期間の「期間選択」(テスト店舗・2 台のつもり)
//   ① A: 全員への連絡事項を「期間選択」で来月 3 日〜20 日にして保存 → 端末の中に入る
//   ② 新しい端末(B): 同じ期間が届いている・開くと「期間選択」のまま日付の欄が出る
//   ③ A: 開き直しても「期間選択」・期間は同じ → 「削除」で片付け → 新しい端末でも空
//   もともと全員への連絡事項が入っているときは何もしないで終わる(お店の文は出さない・書き換えない)
//   LIVE_URL で向き先を変える(安定版 = https://tsumugi.ones-style.co.jp)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view, base = BASE) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(base + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-renp-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-renp-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };
const slog = (page, n = 80) => page.evaluate((n) => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').slice(-n).map(x => `${x.t} ${x.ev}${x.d ? ' ' + JSON.stringify(x.d).slice(0, 70) : ''}`); } catch { return []; } }, n);
const poll = async (fn, ms, step = 3000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const TAG = new Date().toTimeString().slice(0, 5).replace(':', ''); const MARK = '検査のお知らせ ' + TAG;
const ren = (page) => page.evaluate(() => { try { const a = (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').contactBookConfig || {}).renrakuAll || null; if (!a) return { has: false, from: '', until: '', mark: false }; const t = String(a.html || '').replace(/<[^>]*>/g, '').trim(); return { has: !!t, from: a.from || '', until: a.until || '', mark: /^検査のお知らせ \d{4}$/.test(t) }; } catch { return null; } });
const ver = (page) => page.evaluate(() => fetch('/version.json', { cache: 'no-store' }).then(x => x.json()).then(j => j.version).catch(() => ''));
const openEd = async (page) => { await page.locator('[data-testid="cb-input-hub"]').click(); await page.waitForTimeout(500); await page.locator('[data-testid="cb-hub-renraku"]').click(); await page.waitForTimeout(900); return (await page.getByText('連絡事項の編集', { exact: true }).count()) > 0; };
const T = (page, k) => page.locator(`[data-testid="renraku-period-${k}"]`);
const dark = async (page, k) => /bg-slate-800/.test(await T(page, k).getAttribute('class') || '');
const pk = (page) => page.locator('[data-testid="renraku-period-picker-all"]');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const jp = (d) => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`;
const now = new Date(Date.now() + 9 * 3600 * 1000 + new Date().getTimezoneOffset() * 60000); const d1 = new Date(now.getFullYear(), now.getMonth() + 1, 3), d2 = new Date(now.getFullYear(), now.getMonth() + 1, 20);
let A = null, made = false;
const wipe = async (page) => { if (!(await openEd(page))) return false; const del = page.locator('button:visible', { hasText: /^削除$/ }).first(); if (await del.count()) { await del.click(); await page.waitForTimeout(400); } await page.locator('button', { hasText: /^保存$/ }).last().click(); await page.waitForTimeout(2500); const z = await ren(page); return !!z && !z.has; };
try {
  A = await open('A', 'print'); console.log('version:', await ver(A.page), BASE.replace(/^https:\/\//, ''));
  const prev = await ren(A.page); console.log('before:', JSON.stringify(prev));
  if (process.argv.includes('--cleanup-only')) { const ok = prev && prev.mark ? await wipe(A.page) : true; console.log(ok ? 'CLEANUP OK' : 'CLEANUP INCOMPLETE'); await b.close(); process.exit(ok ? 0 : 1); }
  if (!prev || prev.has) { console.log('SKIP: 全員への連絡事項がもう入っています(書き換えません)'); await b.close(); process.exit(2); }
  r.a1_editor_opens = await openEd(A.page);
  await T(A.page, 'week-all').click(); await A.page.waitForTimeout(200); r.a2_week_no_picker = (await pk(A.page).count()) === 0;
  await T(A.page, 'custom-all').click(); await A.page.waitForTimeout(300);
  r.a3_custom_shows_picker = (await pk(A.page).count()) === 1 && await dark(A.page, 'custom-all') && !(await dark(A.page, 'week-all'));
  await pk(A.page).locator('div[style*="cursor"]').first().click(); await A.page.waitForTimeout(300);
  await pk(A.page).locator('button', { hasText: '›' }).click(); await A.page.waitForTimeout(200);
  const cell = (n) => pk(A.page).locator('div').filter({ hasText: new RegExp('^' + n + '$') }).last();
  await cell(3).click(); await A.page.waitForTimeout(150); await cell(20).click(); await A.page.waitForTimeout(400);
  const txt = (await pk(A.page).innerText()).replace(/\s+/g, ''); r.a4_range_picked = txt.includes(jp(d1)) && txt.includes(jp(d2));
  const ed = A.page.locator('.renraku-editor').first(); await ed.click(); await A.page.keyboard.type(MARK); await A.page.waitForTimeout(200);
  made = true; await A.page.locator('button', { hasText: /^保存$/ }).last().click(); await A.page.waitForTimeout(2500);
  const s1 = await ren(A.page); console.log('① A saved:', JSON.stringify(s1), 'want', iso(d1), iso(d2));
  r.a5_saved_local = !!s1 && s1.mark && s1.from === iso(d1) && s1.until === iso(d2);
  await A.page.waitForTimeout(12000); console.log('A log:', (await slog(A.page, 6)).join(' | ').slice(0, 400));
  // ② 新しい端末
  const B = await open('B', 'print'); const s2 = await poll(async () => { const z = await ren(B.page); return z && z.mark && z.from === iso(d1) && z.until === iso(d2) ? z : null; }, 60000);
  console.log('② B got:', JSON.stringify(s2 || await ren(B.page))); r.b1_cloud_has_range = !!s2;
  r.b2_editor_opens = await openEd(B.page); const txtB = (await pk(B.page).count()) ? (await pk(B.page).innerText()).replace(/\s+/g, '') : '';
  r.b3_reopen_custom_with_range = txtB.includes(jp(d1)) && txtB.includes(jp(d2)) && await dark(B.page, 'custom-all') && !(await dark(B.page, 'week-all'));
  await B.page.keyboard.press('Escape').catch(() => {}); await B.ctx.close();
  // ③ A を読み込み直して開く
  await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(7000); await A.page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  if (!(await A.page.locator('[data-testid="cb-input-hub"]').count())) { await A.ctx.close(); A = await open('A2', 'print'); }
  const s3 = await ren(A.page); r.c1_after_reload_kept = !!s3 && s3.mark && s3.from === iso(d1) && s3.until === iso(d2);
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 500)); r.no_error = false; }
finally { if (made && A) { try { await A.page.keyboard.press('Escape').catch(() => {}); const zz = await ren(A.page); r.y_cleanup_local = zz && zz.mark ? await wipe(A.page) : !!(zz && !zz.has); await A.page.waitForTimeout(12000); const C = await open('C', 'print'); const z = await poll(async () => { const q = await ren(C.page); return q && !q.has ? q : null; }, 40000); r.y_cleanup_cloud = !!z; console.log('cleanup cloud:', JSON.stringify(z || await ren(C.page))); await C.ctx.close(); } catch (e) { console.log('CLEANUP ERROR', String(e && e.message || e).slice(0, 300)); r.y_cleanup_local = false; } } }
const ng = Object.keys(r).filter(k => !r[k]); console.log(JSON.stringify(r, null, 1)); console.log(ng.length ? 'NG ' + ng.join(',') : 'ALL OK ' + Object.keys(r).length); await b.close(); process.exit(ng.length ? 1 : 0);
