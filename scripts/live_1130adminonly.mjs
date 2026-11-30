// ★ 2026-11-30 trial670: 「管理者だけ」に見せる予定・タスクをテスト店舗(store_test)で確かめる(時計はいじらない)。
//   管理者の端末 A で作る → 保存の中身(adminOnly:true / notify:false) → 読み直し → 新しい端末(クラウド)
//   → 端末 B を管理者でない人にして カレンダー・ホームに出ないこと・足しても管理者だけの行が減らないこと → 片付け。
//   テスト店舗の名簿は管理者 1 人だけなので、B は入ったあとで「今の記録者」を管理者でない検査用の人に置き換える(名簿は書き換えない)。
//   使い方: cd $S/buildenv2 && node chk/live_1130adminonly.mjs   (CLEAN_ONLY=1 = 前の回の残りを片付けるだけ)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-adm-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-adm-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };

const TAG = new Date().toTimeString().slice(0, 8).replace(/:/g, ''); const CLEAN = !!process.env.CLEAN_ONLY; const MARK = CLEAN ? '検査用 ' : `検査用 ${TAG}`;
const NONADMIN = { id: 'live_na_1130', name: '検査 職員', roleLabel: '介護職員' };
const rows = (page) => page.evaluate((mark) => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').scheduleEvents || []).filter(e => e && e.kind !== 'memo' && String(e.title || '').includes(mark)).map(e => ({ id: e.id, k: e.kind || 'event', t: e.title, d: e.date, ao: e.adminOnly === true, has: 'adminOnly' in e, nt: e.notify })); } catch { return []; } }, MARK);
const show = (L) => JSON.stringify(L.map(x => [x.t.replace(MARK, 'M'), x.k, x.ao ? '管理者だけ' : '全員', x.nt === false ? 'notify:false' : (x.nt === true ? 'notify:true' : '')]));
const chips = (page) => page.evaluate(() => [...document.querySelectorAll('[data-evid]')].map(x => [x.getAttribute('data-evid'), x.getAttribute('data-adminonly') || '']));
const titleBox = (page) => page.locator('[data-testid="sch-modal"] input[placeholder*="タイトル"], [data-testid="sch-modal"] input[placeholder*="やること"]').first();
const slog = (page, n = 30) => page.evaluate((n) => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').slice(-n).map(x => `${x.t} ${x.ev}`); } catch { return []; } }, n);
const fresh = async (tag) => { const X = await open(tag, 'dashboard'); await X.page.waitForTimeout(4000); const L = await rows(X.page); await X.ctx.close(); return L; };
const by = (L, re) => L.find(x => re.test(x.t));
const asRole = async (page, rec, view) => { await page.evaluate(({ rec, view }) => { sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(rec)); sessionStorage.removeItem('tsumugiAdminVerified'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, t: Date.now() })); }, { rec, view });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(7000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return page.evaluate(() => { let rec = null; try { rec = JSON.parse(sessionStorage.getItem('tsumugiActiveRecorder') || 'null'); } catch {} return { name: rec && rec.name, verified: sessionStorage.getItem('tsumugiAdminVerified'), who: /どなたですか/.test(document.body.innerText), head: document.body.innerText.slice(0, 70).replace(/\n+/g, ' / ') }; }); };
let ok = false; let A = null, B = null;
try {
  A = await open('A', 'schedule'); await A.page.waitForTimeout(2000);
  if (CLEAN) throw new Error('clean only');
  r.a0_trial670 = /trial6[7-9]\d|trial[7-9]\d\d|upd-2026-(1130[f-z]|12\d\d[a-z])$/.test(await A.page.evaluate(() => fetch('/update-notes.json', { cache: 'no-store' }).then(x => x.json()).then(j => j.version).catch(() => '')));
  // ① A(管理者): 管理者だけの予定・タスクと、全員の予定を作る
  await A.page.getByTestId('sch-event-add').click(); await A.page.waitForTimeout(600);
  r.a1_scope_card = (await A.page.getByTestId('sch-scope-card').count()) === 1 && (await A.page.getByTestId('sch-scope-all').getAttribute('aria-pressed')) === 'true';
  await titleBox(A.page).fill(`${MARK} 管理者の予定`); await A.page.getByTestId('sch-scope-admin').click(); await A.page.waitForTimeout(200);
  r.a1_notify_row_hidden = (await A.page.getByTestId('sch-notify').count()) === 0;
  await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(1500);
  await A.page.getByTestId('sch-task-add').click(); await A.page.waitForTimeout(600);
  await titleBox(A.page).fill(`${MARK} 管理者のタスク`); await A.page.getByTestId('sch-scope-admin').click(); await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(1500);
  await A.page.getByTestId('sch-event-add').click(); await A.page.waitForTimeout(600);
  await titleBox(A.page).fill(`${MARK} 全員の予定`); await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(1500);
  let L = await rows(A.page); console.log('① A saved', show(L));
  const chk1 = (X) => { const e = by(X, /管理者の予定$/), t = by(X, /管理者のタスク$/), n = by(X, /全員の予定$/); return X.length === 3 && !!e && e.ao && e.nt === false && e.k === 'event' && !!t && t.ao && t.k === 'task' && t.nt === false && !!n && !n.has; };
  r.a1_saved = chk1(L);
  const idE = (by(L, /管理者の予定$/) || {}).id, idT = (by(L, /管理者のタスク$/) || {}).id, idN = (by(L, /全員の予定$/) || {}).id;
  { const c = await chips(A.page); r.a1_marks = c.some(x => x[0] === idE && x[1] === '1') && c.some(x => x[0] === idN && x[1] === ''); r.a1_tag = (await A.page.getByTestId('ev-adminonly').count()) >= 1; }
  await A.page.waitForTimeout(12000);
  await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(7000);
  L = await rows(A.page); r.a2_reload = chk1(L); console.log('② A after reload', show(L));
  { const F = await fresh('F1'); r.a2_cloud = chk1(F); console.log('② cloud', show(F)); }
  // ③ B: まず管理者で入る → 見える
  B = await open('B', 'schedule'); await B.page.waitForTimeout(3000);
  { const c = await chips(B.page); r.b3_admin_sees = c.some(x => x[0] === idE && x[1] === '1'); }
  // ④ B を管理者でない人に → カレンダーに出ない
  const st = await asRole(B.page, NONADMIN, 'schedule'); console.log('④ B role', JSON.stringify(st));
  r.b4_nonadmin_mode = st.name === NONADMIN.name && st.verified !== '1' && !st.who;
  if (!r.b4_nonadmin_mode) throw new Error('管理者でない人に切り替えられなかった');
  { const c = await chips(B.page); const t = await B.page.locator('body').innerText(); const Lb = await rows(B.page);
    r.b4_data_kept = chk1(Lb);
    r.b4_month_hidden = c.some(x => x[0] === idN) && !c.some(x => x[0] === idE || x[0] === idT) && c.every(x => x[1] !== '1');
    r.b4_text_hidden = !t.includes(`${MARK} 管理者の予定`) && !t.includes(`${MARK} 管理者のタスク`) && t.includes(`${MARK} 全員の予定`) && (await B.page.getByTestId('ev-adminonly').count()) === 0; console.log('④ B chips with mark', c.filter(x => [idE, idT, idN].includes(x[0])).length); }
  await B.page.locator('button:visible', { hasText: /^週$/ }).first().click(); await B.page.waitForTimeout(800);
  { const c = await chips(B.page); r.b4_week_hidden = c.some(x => x[0] === idN) && !c.some(x => x[0] === idE || x[0] === idT); }
  await B.page.locator('button:visible', { hasText: /^月$/ }).first().click(); await B.page.waitForTimeout(600);
  // ⑤ B(管理者でない): 入力画面に「見せる範囲」が無い・足しても管理者だけの行は減らない
  await B.page.getByTestId('sch-event-add').click(); await B.page.waitForTimeout(600);
  r.b5_no_scope_card = (await B.page.getByTestId('sch-scope-card').count()) === 0;
  await titleBox(B.page).fill(`${MARK} 職員が足した予定`); await B.page.getByTestId('sch-modal-save').click(); await B.page.waitForTimeout(1500);
  const chk5 = (X) => { const e = X.find(x => x.id === idE), t = X.find(x => x.id === idT), n = X.find(x => x.id === idN), s = by(X, /職員が足した予定$/); return X.length === 4 && !!e && e.ao && e.nt === false && !!t && t.ao && !!n && !n.has && !!s && !s.has; };
  L = await rows(B.page); r.b5_local = chk5(L); console.log('⑤ B after add', show(L));
  await B.page.waitForTimeout(12000);
  { const F = await fresh('F2'); r.b5_cloud = chk5(F); console.log('⑤ cloud', show(F)); }
  // ⑥ B のホーム(管理者でない)
  { const st2 = await asRole(B.page, NONADMIN, 'dashboard'); const t = await B.page.locator('body').innerText();
    r.b6_home_hidden = !st2.who && !t.includes(`${MARK} 管理者の予定`) && !t.includes(`${MARK} 管理者のタスク`) && !/管理者だけ/.test(t) && t.includes(`${MARK} 全員の予定`); L = await rows(B.page); r.b6_data_kept = chk5(L); }
  // ⑦ A(管理者)は職員が足した予定も管理者だけの行も見える
  { const got = await (async () => { const t0 = Date.now(); for (;;) { const X = await rows(A.page); if (chk5(X)) return X; if (Date.now() - t0 > 45000) return null; await A.page.waitForTimeout(3000); } })();
    r.a7_sees_all = !!got; await A.page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dashboard', pid: null, t: Date.now() }))); await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(7000);
    const t = await A.page.locator('body').innerText(); r.a7_home_shows = t.includes(`${MARK} 管理者の予定`) && t.includes(`${MARK} 管理者のタスク`) && /管理者だけ/.test(t); }
  console.log('A log:', (await slog(A.page, 20)).join(' | ')); console.log('B log:', (await slog(B.page, 20)).join(' | '));
  ok = true;
} catch (e) { console.log('ERR', String(e && e.message || e).slice(0, 300)); }
// ⑧ 片付け: 管理者の端末で検査用の予定・タスクを消す
try { if (B) { await B.ctx.close().catch(() => {}); }
  if (A) { await A.page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() }))); await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(7000);
    for (let i = 0; i < 12; i++) { const L = await rows(A.page); if (!L.length) break; const m = L[0]; let chip = A.page.locator(`[data-evid="${m.id}"]`).first(); if (!(await chip.count())) chip = A.page.locator(`[title^="${m.t}"]`).first();
      if (!(await chip.count())) { console.log('cleanup: 札が見つからない', m.t.replace(MARK, 'M'), m.d); break; }
      await chip.click(); await A.page.waitForTimeout(600); await A.page.locator('button:visible', { hasText: /^削除$/ }).last().click(); await A.page.waitForTimeout(700);
      const all = A.page.getByTestId('del-scope-all'); if (await all.count()) await all.first().click(); await A.page.waitForTimeout(4000); }
    await A.page.waitForTimeout(9000); const F = await fresh('F9'); r.cleanup = F.length === 0; console.log('⑧ cleanup left', F.length, show(F)); } } catch (e) { console.log('CLEANUP ERR', String(e && e.message || e).slice(0, 200)); }
console.log(JSON.stringify(r, null, 1));
const bad = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
console.log(CLEAN ? (r.cleanup ? 'CLEAN OK' : 'CLEAN NG') : (ok && !bad.length ? `ALL OK ${Object.keys(r).length}` : 'NG: ' + bad.join(', ')));
await b.close();
