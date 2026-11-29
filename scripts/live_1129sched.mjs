// 2026-11-29 1129b/trial663: 2台のつもり(テスト店舗)— 基本利用日を先の日付から変える予定と、開いたままの別の端末の保存(時計はいじらない)
//   ① A が検査用の利用者(検守り HHMM)を登録し、1 つめの変更を今日から入れる(履歴 1 行) ② B: 同じ方の利用者マスタを開いてオフライン・編集中(履歴 1 行の控え)
//   ③ A: 基本利用曜日を AM に・適用開始日は来月 15 日 → 曜日と変更履歴(2 行)がクラウドに入る・履歴に「予定」の札
//   ④ B(古い控え)が利用者マスタを保存してつなぐ → クラウドの曜日も変更履歴も消えない(2 つで 1 組 schedHistTs)・B の留意点は入る
//   ⑤ A がもう一度保存 → 全部残る
//   片付け: node scripts/live_cleanup_kenmamori.mjs (検守り の利用者を一括削除)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-sched-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-sched-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };
const TAG = new Date().toTimeString().slice(0, 5).replace(':', ''); const LAST = '検守り', FIRST = TAG;
const jst = () => new Date(Date.now() + 9 * 3600 * 1000); const iso = (d) => d.toISOString().slice(0, 10);
const TODAY = iso(jst()); const TOMORROW = iso(new Date(jst().getTime() + 86400000));
const slog = (page, n = 60) => page.evaluate((n) => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').slice(-n).map(x => `${x.t} ${x.ev}`); } catch { return []; } }, n);
const data = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); } catch { return {}; } });
const pat = async (page, id) => ((await data(page)).patients || []).find(p => String(p.id) === String(id)) || null;
const poll = async (fn, ms, step = 3000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const openMaster = async (page, pid) => { await page.evaluate((pid) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, t: Date.now() })), pid); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(8000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const tab = async (page, name) => { await page.locator('button:visible', { hasText: new RegExp('^' + name + '$') }).first().click(); await page.waitForTimeout(700); };
const typeRyui = async (page, text) => { await tab(page, 'サービス提供内容'); const ta = page.locator('div', { has: page.locator('> label', { hasText: '留意点（スタッフへの申し送り）' }) }).last().locator('textarea'); await ta.scrollIntoViewIfNeeded(); await ta.click(); await ta.type(text); await page.waitForTimeout(400); };
const masterSave = async (page) => { await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(2500); };
const fresh = async (tag, pid) => { const X = await open(tag, 'home'); const p = await poll(() => pat(X.page, pid), 20000); await X.ctx.close(); return p; };
const setDate = (loc, v) => loc.evaluate((el, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
// 形だけを出す: 基本利用日・変更履歴(日付|曜日|前→後)・組の時刻があるか
const shape = (p) => p ? { sched: (p.scheduleAmPm || []).map(v => v || '-').join(''), hist: (p.scheduleChangeHistory || []).map(h => `${h.date}|${h.dayIndex}|${h.oldVal || ''}>${h.newVal || ''}`).sort(), ts: !!(p._fieldTs && p._fieldTs.scheduleAmPm > 0), memo: JSON.stringify(p).includes('B端末の申し送り') } : null;
const nx = (() => { const d = jst(); const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; return m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 }; })(); const NEXT15 = `${nx.y}-${String(nx.m).padStart(2, '0')}-15`;

let PID = null; let ok = false;
try {
  const A = await open('A', 'master');
  // ① A: 検査用の利用者を登録(基本利用日は空)
  await A.page.locator('button:visible', { hasText: /新規/ }).first().click(); await A.page.waitForTimeout(800);
  await A.page.locator('input[placeholder="例: 田中"]:visible').type(LAST); await A.page.locator('input[placeholder="例: 太郎"]:visible').type(FIRST);
  await A.page.locator('button:visible', { hasText: /追加のみ/ }).first().click(); await A.page.waitForTimeout(5000);
  const np = await poll(async () => ((await data(A.page)).patients || []).find(p => (p.name || '').includes(LAST) && (p.name || '').includes(FIRST)), 15000, 1500);
  r.a_added = !!np; PID = np ? np.id : null; console.log('① A added', r.a_added, 'id', PID);
  if (!np) throw new Error('patient not added');
  const s0 = shape(np); r.a_no_sched_at_first = !/[AP]/.test(s0.sched) && s0.hist.length === 0;
  await A.page.waitForTimeout(12000);
  // ①b A: 2 つめの押せる曜日を PM に・今日から(変更履歴が 1 行ある方にする。履歴が空の方だと、古い端末の空の履歴はクラウドの内容で補われるので、直す前の版でも消えない)
  await openMaster(A.page, PID); await tab(A.page, 'サービス提供内容');
  const sel0 = A.page.locator('.tsu-sched7 select:not([disabled])').nth(1); await sel0.scrollIntoViewIfNeeded(); await sel0.selectOption('PM'); await A.page.waitForTimeout(700);
  const m0 = A.page.locator('div.fixed', { hasText: '基本利用日の変更' }).last(); await m0.locator('button', { hasText: /今日から/ }).click(); await A.page.waitForTimeout(300);
  await m0.locator('button', { hasText: /^適用する$/ }).click(); await A.page.waitForTimeout(12000);
  const a0 = shape(await pat(A.page, PID)); r.a_first_change = !!a0 && /P/.test(a0.sched) && a0.hist.length === 1 && a0.hist[0].startsWith(TODAY + '|'); console.log('①b A first change (today)', JSON.stringify(a0));
  // ② B(別の端末): 同じ方の利用者マスタを開き、オフラインにして留意点を書く(=先の変更が入る前の控えを持ったまま編集中)
  const B = await open('B', 'master');
  r.b_got_patient = !!(await poll(() => pat(B.page, PID), 25000)); console.log('② B got patient', r.b_got_patient);
  await openMaster(B.page, PID); await B.ctx.setOffline(true); await typeRyui(B.page, 'B端末の申し送り');
  // ③ A: 基本利用曜日の はじめの押せる曜日を AM に → 適用開始日は来月の 15 日(先の日付) → 適用する
  await openMaster(A.page, PID); await tab(A.page, 'サービス提供内容');
  const sel = A.page.locator('.tsu-sched7 select:not([disabled])').first(); await sel.scrollIntoViewIfNeeded(); await sel.selectOption('AM'); await A.page.waitForTimeout(700);
  const m = A.page.locator('div.fixed', { hasText: '基本利用日の変更' }).last();
  await m.locator('button', { hasText: /^›$/ }).click(); await A.page.waitForTimeout(300);
  await m.getByTestId('sched-modal-cal').locator('button', { hasText: /^15$/ }).click(); await A.page.waitForTimeout(300);
  r.a_modal_date = (await m.innerText()).includes(NEXT15);
  await m.locator('button', { hasText: /^適用する$/ }).click(); await A.page.waitForTimeout(12000);
  const a1 = shape(await pat(A.page, PID)); r.a_saved = !!a1 && /A/.test(a1.sched) && /P/.test(a1.sched) && a1.hist.length === 2 && a1.hist.some(h => h.startsWith(NEXT15 + '|') && h.endsWith('>AM')) && a1.ts; console.log('③ A after change', JSON.stringify(a1));
  // 画面: 変更履歴に「予定」の札
  await openMaster(A.page, PID); await tab(A.page, 'サービス提供内容'); r.a_future_badge = (await A.page.getByTestId('sched-hist-future').count()) === 1;
  const c1 = shape(await fresh('C', PID)); r.c_cloud_has_change = !!c1 && c1.sched === a1.sched && JSON.stringify(c1.hist) === JSON.stringify(a1.hist); console.log('③ C(cloud)', JSON.stringify(c1));
  // ④ B(先の変更が入る前の控えのまま・オフライン)が利用者マスタを保存 → つなぐ → クラウドの基本利用日と変更履歴は消えない(2 つで 1 組)・B の留意点も入る
  await masterSave(B.page); await B.ctx.setOffline(false); await B.page.waitForTimeout(35000);
  const d1 = shape(await fresh('D', PID)); r.d_sched_kept = !!d1 && d1.sched === a1.sched; r.d_hist_kept = !!d1 && JSON.stringify(d1.hist) === JSON.stringify(a1.hist); r.d_b_edit_in_cloud = !!d1 && d1.memo; console.log('④ D(cloud after B)', JSON.stringify(d1));
  const b1 = shape(await pat(B.page, PID)); r.b_caught_up = !!b1 && b1.sched === a1.sched && JSON.stringify(b1.hist) === JSON.stringify(a1.hist); r.b_kept_own_edit = !!b1 && b1.memo; console.log('④ B after sync', JSON.stringify(b1));
  if (!r.d_sched_kept || !r.d_hist_kept || !r.b_caught_up) console.log('B log:', (await slog(B.page, 30)).join(' | '));
  // ⑤ A: 開いたままの利用者マスタで留意点を足して保存 → 基本利用日・変更履歴・B の留意点が残る
  await A.page.waitForTimeout(8000); await openMaster(A.page, PID); await typeRyui(A.page, ' A端末の追記'); await masterSave(A.page); await A.page.waitForTimeout(14000);
  const e1 = shape(await fresh('E', PID)); r.e_all_kept = !!e1 && e1.sched === a1.sched && JSON.stringify(e1.hist) === JSON.stringify(a1.hist) && e1.memo; console.log('⑤ E(cloud after A)', JSON.stringify(e1));
  await B.ctx.close(); await A.ctx.close();
  ok = Object.values(r).every(Boolean);
} catch (e) { console.log('ERROR', String(e && e.message || e).split('\n').slice(0, 3).join(' / ').slice(0, 300)); }
console.log(JSON.stringify(r));
console.log(ok ? 'ALL PASS' : 'FAIL', '/ 検査用の利用者', `${LAST} ${FIRST}`, '(片付け: live_cleanup_kenmamori.mjs)');
await b.close(); process.exit(ok ? 0 : 1);
