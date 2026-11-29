// 2026-11-29 1129a/trial660: 2台のつもり(テスト店舗)— 前もって入れた担当ケアマネの変更(時計はいじらない)
//   ① A が検査用の利用者(検守り HHMM)を登録(担当ケアマネなし) ② B: 同じ方の利用者マスタを開いてオフライン・編集中(担当なしの控え)
//   ③ A:「担当を変更」で名簿の 1 件目を「あすから」→ 予定として保存(今の担当は空のまま・履歴 1 行)
//   ④ A: 変更履歴でその行の開始日を「きょう」に直す → 読み込みのあと自動で切り替わる(FAX は名簿の値)・クラウドにも入る
//   ⑤ B(担当なしの控え)が利用者マスタを保存してつなぐ → クラウドの担当は消えない・履歴は増えない
//   片付け: node scripts/live_cleanup_kenmamori.mjs (検守り の利用者を一括削除)
//   事業所・担当者の名前は画面に出さない(一致したかだけを出す)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-cm-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-cm-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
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
// 形だけを出す(名前は出さない): 担当が入っているか・履歴の 開始日|終了日
const shape = (p, CM) => p ? { cmIsTarget: p.cmOffice === CM.office && p.cmName === CM.name, cmEmpty: !p.cmOffice && !p.cmName, hist: (p.cmHistory || []).map(h => `${h.office === CM.office ? 'X' : '?'}|${h.from || ''}|${h.to || ''}`) } : null;

let PID = null; let ok = false;
try {
  const A = await open('A', 'master');
  // 名簿(事業所と担当者)から、事業所が名簿にある担当者を 1 人選ぶ
  const d0 = await data(A.page); const offs = (d0.systemSettings?.cmOffices || []).filter(o => o && o.name && !o._deleted); const cms = (d0.systemSettings?.careManagers || []).filter(c => c && c.office && c.name && !c._deleted);
  const CM = cms.find(c => offs.some(o => o.name === c.office)); console.log('masters: offices', offs.length, 'careManagers', cms.length, 'usable', !!CM);
  if (!CM) throw new Error('テスト店舗の名簿に、事業所つきの担当者がいません');
  const FAX = (offs.find(o => o.name === CM.office) || {}).fax || '';
  // ① A: 検査用の利用者を登録(担当ケアマネは空)
  await A.page.locator('button:visible', { hasText: /新規/ }).first().click(); await A.page.waitForTimeout(800);
  await A.page.locator('input[placeholder="例: 田中"]:visible').type(LAST); await A.page.locator('input[placeholder="例: 太郎"]:visible').type(FIRST);
  await A.page.locator('button:visible', { hasText: /追加のみ/ }).first().click(); await A.page.waitForTimeout(5000);
  const np = await poll(async () => ((await data(A.page)).patients || []).find(p => (p.name || '').includes(LAST) && (p.name || '').includes(FIRST)), 15000, 1500);
  r.a_added = !!np; PID = np ? np.id : null; console.log('① A added', r.a_added, 'id', PID);
  if (!np) throw new Error('patient not added');
  r.a_no_cm_at_first = !np.cmOffice && !np.cmName;
  await A.page.waitForTimeout(12000);
  // ② B(別の端末): 同じ方の利用者マスタを開き、オフラインにして留意点を書く(=担当なしの控えを持ったまま編集中)
  const B = await open('B', 'master');
  r.b_got_patient = !!(await poll(() => pat(B.page, PID), 25000)); console.log('② B got patient', r.b_got_patient);
  await openMaster(B.page, PID); await B.ctx.setOffline(true); await typeRyui(B.page, 'B端末の申し送り');
  // ③ A:「担当を変更」→ 名簿の担当者・あすから → 予定として保存
  await openMaster(A.page, PID);
  await A.page.locator('button:visible', { hasText: /^担当を変更$/ }).first().click(); await A.page.waitForTimeout(600);
  const m = A.page.locator('div.fixed', { hasText: 'ケアマネジャーの変更' }).last();
  r.a_default_from_today = (await m.locator('input[type="date"]').inputValue()) === TODAY; // 小窓の初めの値は日本時間の今日
  if (await A.page.getByTestId('cm-change-office').count()) { await A.page.getByTestId('cm-change-office').click(); await A.page.waitForTimeout(400); await A.page.locator('[data-testid="cm-change-office-opt"]').evaluateAll((els, o) => { const el = els.find(x => x.getAttribute('data-value') === o); if (el) el.click(); }, CM.office); await A.page.waitForTimeout(400); await m.locator('select').first().selectOption(CM.name); }
  else { await m.locator('select').nth(0).selectOption(CM.office); await A.page.waitForTimeout(300); await m.locator('select').nth(1).selectOption(CM.name); }
  await setDate(m.locator('input[type="date"]'), TOMORROW); await A.page.waitForTimeout(400);
  const lbl = (await m.locator('button').last().innerText()).trim(); r.a_label_plan = lbl === '予定として保存';
  await m.locator('button').last().click(); await A.page.waitForTimeout(12000);
  const a1 = shape(await pat(A.page, PID), CM); r.a_plan_only = !!a1 && a1.cmEmpty && JSON.stringify(a1.hist) === JSON.stringify([`X|${TOMORROW}|`]); console.log('③ A plan saved', JSON.stringify(a1));
  // ④ A: 変更履歴 → その行の開始日を「きょう」に → 保存 → 読み込みのあと自動で切り替わる
  await tab(A.page, '変更履歴');
  await A.page.getByTestId('hist-edit-cm-0').click(); await A.page.waitForTimeout(600);
  await setDate(A.page.getByTestId('hist-from'), TODAY); await A.page.waitForTimeout(300);
  await A.page.locator('div.fixed button:visible', { hasText: /^保存$/ }).last().click();
  const a2p = await poll(async () => { const p = await pat(A.page, PID); return p && p.cmOffice === CM.office ? p : null; }, 100000, 4000);
  const a2 = shape(a2p || await pat(A.page, PID), CM); r.a_due_applied = !!a2p && a2.cmIsTarget && JSON.stringify(a2.hist) === JSON.stringify([`X|${TODAY}|`]); console.log('④ A after history edit', JSON.stringify(a2));
  r.a_fax_from_master = !!a2p && String(a2p.cmFax || '') === String(FAX || '');
  r.a_field_ts = !!a2p && !!(a2p._fieldTs && a2p._fieldTs.cmOffice > 0);
  const lg = await slog(A.page, 80); r.a_due_logged = lg.some(x => / due-apply/.test(x)); if (!r.a_due_applied) console.log('A log:', lg.slice(-25).join(' | '));
  await A.page.waitForTimeout(14000);
  const c2 = shape(await fresh('C', PID), CM); r.c_cloud_due = !!c2 && c2.cmIsTarget && c2.hist.length === 1; console.log('④ C(cloud)', JSON.stringify(c2));
  // ⑤ B(担当なしの控えのまま・オフライン)が利用者マスタを保存 → つなぐ → クラウドの担当は消えない・履歴は増えない
  await masterSave(B.page); await B.ctx.setOffline(false); await B.page.waitForTimeout(35000);
  const d2 = shape(await fresh('D', PID), CM); r.d_not_reverted = !!d2 && d2.cmIsTarget && d2.hist.length === 1; console.log('⑤ D(cloud after B)', JSON.stringify(d2));
  const b2p = await pat(B.page, PID); const b2 = shape(b2p, CM); r.b_caught_up = !!b2 && b2.cmIsTarget; r.b_kept_own_edit = !!b2p && String(b2p.ryuiten || b2p.cautions || JSON.stringify(b2p)).includes('B端末の申し送り'); console.log('⑤ B after sync', JSON.stringify(b2));
  if (!r.d_not_reverted || !r.b_caught_up) console.log('B log:', (await slog(B.page, 30)).join(' | '));
  await B.ctx.close(); await A.ctx.close();
  ok = Object.values(r).every(Boolean);
} catch (e) { console.log('ERROR', String(e && e.message || e).split('\n').slice(0, 3).join(' / ').slice(0, 300)); }
console.log(JSON.stringify(r));
console.log(ok ? 'ALL PASS' : 'FAIL', '/ 検査用の利用者', `${LAST} ${FIRST}`, '(片付け: live_cleanup_kenmamori.mjs)');
await b.close(); process.exit(ok ? 0 : 1);
