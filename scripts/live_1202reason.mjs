// ★ 2026-12-02 trial674: 交代の理由(必須・一覧から選ぶ+くわしい内容)も確かめる(live_1201handover の写し)
// ★ 2026-12-01 1201b: 管理者の交代の申請を、テスト店舗(store_test)で確かめる。本部へのメール(/api/report)は止める(実際には送らない)。
//   ⓪ 検査用の職員を 1 人足す(候補がいないお店のため・終わりに消す)  ① 書き込みを止めて申請 → 「保存できませんでした」・メールなし・クラウドに無い
//   ② 通信を戻して申請 → 「申請中」・別の端末にも出る  ③ 取り下げて片付け・検査用の職員を消す
//   使い方: cd $S/buildenv2 && LIVE_URL=https://tsumugi.ones-style.co.jp node chk/live_1201handover.mjs   (CLEAN_ONLY=1 = 残りを片付けるだけ)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-ho-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-ho-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };
const TAG = new Date().toTimeString().slice(0, 5).replace(':', '');
const MARK = /^検査用[\s　]*.*\(消してよい\)$/; const LAST = '検査用'; const FIRST = `${TAG}(消してよい)`;
const mem = (page) => page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); return { ms: (d.storeMembers || []).map(m => ({ id: String(m.id), name: m.name || '' })), tomb: Object.keys(((d.deletedIds || {}).storeMembers) || {}) }; } catch { return { ms: [], tomb: [] }; } });
const poll = async (fn, ms, step = 3000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const tests = (m) => m.ms.filter(x => MARK.test(x.name));
// サイドバーの「スタッフ切替」を開く(閉じていたらサイドバーを出してから)
const openPicker = async (page) => {
  const btn = () => page.locator('button:visible', { hasText: 'スタッフ切替' }).first();
  if (!(await btn().count())) {
    await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '1'));
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(8000);
    await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  }
  if (!(await btn().count())) throw new Error('staff switch button not found');
  if (!(await page.locator('button:visible', { hasText: 'スタッフを追加' }).count())) { await btn().evaluate(el => el.click()); await page.waitForTimeout(600); }
};
// 画面で足す: スタッフ切替 → スタッフを追加 → 姓・名・役職 → 追加
const addViaUI = async (page) => {
  await openPicker(page);
  await page.locator('button:visible', { hasText: 'スタッフを追加' }).first().evaluate(el => el.click()); await page.waitForTimeout(600);
  await page.locator('input[placeholder="例: 山田"]:visible').type(LAST);
  await page.locator('input[placeholder="例: 太郎"]:visible').type(FIRST);
  const modal = page.locator('div.fixed:visible', { hasText: 'スタッフを追加' }).last();
  await modal.locator('select').first().selectOption({ label: '介護職員' }).catch(async () => { await modal.locator('select').first().selectOption({ index: 1 }); });
  await modal.locator('button:visible', { hasText: /^追加$/ }).first().click(); await page.waitForTimeout(1500);
};
// 画面で消す: スタッフ切替 → 検査用の行の「編集」 → 削除(確認は自動で OK)。管理者の関所が出たら止める
const delViaUI = async (page) => {
  let n = 0;
  for (let i = 0; i < 6; i++) {
    await openPicker(page);
    const row = page.locator('div.flex.items-stretch:visible', { hasText: /検査用.*\(消してよい\)/ }).first();
    if (!(await row.count())) break;
    await row.locator('button', { hasText: /^編集$/ }).evaluate(el => el.click()); await page.waitForTimeout(600);
    await page.locator('button:visible', { hasText: /^削除$/ }).first().click(); await page.waitForTimeout(1200);
    if (await page.locator('[data-testid="admin-gate"]').count()) throw new Error('admin gate shown (not admin)');
    n++; await page.waitForTimeout(2500);
  }
  return n;
};

// ---- ここから本体 ----
const ho = (page) => page.evaluate(() => { try { const h = (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').systemSettings || {}).adminAuth; const x = h && h.handover; return x && typeof x === 'object' ? { st: x.status, by: x.by, mail: x.mail || '', rk: x.reqReason || '', rt: x.reqReasonText || '' } : null; } catch { return 'err'; } });
const slog = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').filter(x => x.ev === 'handover-save').map(x => `${x.t} ${JSON.stringify(x.d)}`); } catch { return []; } });
const toLogin = async (page) => { await page.getByTestId('settings-vtab-login').click(); await page.waitForTimeout(1200); };
let lastReport = '';
const fresh = async (tag) => { const X = await open(tag, 'settings'); await X.page.waitForTimeout(3000); const h = await ho(X.page); await X.ctx.close(); return h; };
const BY = '検査 太郎';
const toSettings = async (page) => { await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(7000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
let added = false;
let A = null; let reports = 0; let blocked = false; let blockedHits = 0;
try {
  A = await open('A', 'settings');
  await A.ctx.route('**/api/report', route => { reports++; try { lastReport = route.request().postData() || ''; } catch {} route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"to":"(検査・送っていない)"}' }); });
  const _blk = async route => { if (blocked && route.request().method() !== 'GET') { blockedHits++; await new Promise(z => setTimeout(z, 4000)); return route.abort(); } return route.continue(); }; // 4 秒おいてから切る(「保存しています…」の表示を見るため)
  await A.ctx.route('**/rest/v1/app_state*', _blk); await A.ctx.route('**/api/state-cas*', _blk);
  r.a0_version = await A.page.evaluate(() => fetch('/update-notes.json', { cache: 'no-store' }).then(x => x.json()).then(j => j.version).catch(() => ''));
  // 候補の職員がいないお店なので、検査用の職員を画面で 1 人足す(終わりに消す)
  const pre = await mem(A.page); console.log('members:', pre.ms.length, 'leftover test members:', tests(pre).length);
  if (process.env.CLEAN_ONLY) { if (tests(pre).length) { console.log('deleted', await delViaUI(A.page)); await A.page.waitForTimeout(15000); } }
  else if (!tests(pre).length) { await addViaUI(A.page); const x = await poll(async () => tests(await mem(A.page))[0], 15000, 1500); r.a05_test_staff_added = !!x; added = !!x; await A.page.waitForTimeout(12000); } else added = true;
  await toSettings(A.page); await toLogin(A.page);
  let h0 = await ho(A.page); console.log('start handover:', JSON.stringify(h0));
  if (h0 && h0.by === BY) { await A.page.getByTestId('handover-withdraw').click().catch(() => {}); await A.page.waitForTimeout(20000); h0 = await ho(A.page); console.log('leftover withdrawn ->', JSON.stringify(h0)); }
  if (process.env.CLEAN_ONLY) throw new Error('clean only');
  if (h0) throw new Error('別の申請が入っているので、検査を止めます');
  const nOpen = await A.page.getByTestId('handover-open').count(); r.a1_open_button = nOpen === 1;
  if (!nOpen) { console.log('body:', (await A.page.locator('[data-testid="handover-box"]').innerText().catch(() => '')).slice(0, 120)); throw new Error('申請のボタンが無い(候補の職員がいない)'); }
  await A.page.getByTestId('handover-open').click(); await A.page.waitForTimeout(600);
  const opts = await A.page.locator('[data-testid="handover-new"] option').evaluateAll(els => els.map(e => e.value).filter(Boolean));
  r.a1_candidates = opts.length; if (!opts.length) throw new Error('候補なし');
  const optT = await A.page.locator('[data-testid="handover-new"] option').evaluateAll(els => els.filter(e => /検査用/.test(e.textContent || '')).map(e => e.value));
  r.a2_test_candidate = optT.length === 1; if (!optT.length) throw new Error('検査用の候補なし');
  await A.page.getByTestId('handover-new').selectOption(optT[0]); await A.page.getByTestId('handover-by').fill(BY);
  // ⓪ 理由なし → 止まる / 「その他」でくわしい内容なし → 止まる(どちらもメールなし)
  await A.page.getByTestId('handover-submit').click(); await A.page.waitForTimeout(500);
  r.r1_reason_required = /交代の理由を選んでください/.test(await A.page.getByTestId('handover-err').innerText().catch(() => ''));
  await A.page.getByTestId('handover-reason').selectOption('その他'); await A.page.getByTestId('handover-submit').click(); await A.page.waitForTimeout(500);
  r.r2_other_needs_text = /くわしい内容を入れてください/.test(await A.page.getByTestId('handover-err').innerText().catch(() => ''));
  r.r3_no_mail_yet = reports === 0;
  await A.page.getByTestId('handover-reason').selectOption('管理者の退職'); await A.page.getByTestId('handover-reason-text').fill('検査のため');
  // ① 書き込みを止めて申請 → 「保存できませんでした」・メールなし・クラウドに無い
  blocked = true; const t1 = Date.now();
  await A.page.getByTestId('handover-submit').click(); await A.page.waitForTimeout(700);
  r.b1_busy_label = /保存しています/.test(await A.page.getByTestId('handover-submit').innerText()) && (await A.page.getByTestId('handover-busy-note').count()) === 1;
  let errTxt = ''; for (let i = 0; i < 70; i++) { if (await A.page.getByTestId('handover-err').count()) { errTxt = await A.page.getByTestId('handover-err').innerText(); break; } await A.page.waitForTimeout(2000); }
  console.log('① fail path:', Math.round((Date.now() - t1) / 1000) + 's', 'blockedHits', blockedHits, errTxt.slice(0, 40));
  r.b2_error_shown = /保存できませんでした/.test(errTxt);
  r.b3_modal_stays = (await A.page.getByTestId('handover-modal').count()) === 1 && (await A.page.getByTestId('handover-by').inputValue()) === BY;
  r.b4_no_mail = reports === 0;
  r.b5_local_none = (await ho(A.page)) === null;
  r.b6_not_pending_text = !/管理者の交代を本部に申請中/.test(await A.page.locator('body').innerText());
  blocked = false;
  r.b7_cloud_none = (await fresh('B1')) === null;
  // ② 通信を戻して もう一度 → 保存 → メール(検査では止めている) → 「申請中」
  const t2 = Date.now(); await A.page.getByTestId('handover-submit').click();
  let pend = false; for (let i = 0; i < 80; i++) { if (/管理者の交代を本部に申請中/.test(await A.page.locator('body').innerText())) { pend = true; break; } await A.page.waitForTimeout(2000); }
  console.log('② ok path:', Math.round((Date.now() - t2) / 1000) + 's');
  r.c1_pending_shown = pend; r.c2_mail_once = reports === 1;
  await A.page.waitForTimeout(15000);
  const hA = await ho(A.page); r.c3_local_pending = !!(hA && hA.st === 'pending' && hA.by === BY);
  const hB = await fresh('B2'); console.log('② cloud:', JSON.stringify(hB)); r.c4_cloud_pending = !!(hB && hB.st === 'pending' && hB.by === BY); r.c7_cloud_reason = !!(hB && hB.rk === '管理者の退職' && hB.rt === '検査のため'); r.c8_mail_reason = /理由: 管理者の退職（検査のため）/.test(lastReport); r.c9_pending_reason_shown = /理由: 管理者の退職（検査のため）/.test(await A.page.locator('body').innerText()); r.c5_cloud_mail_status = !!(hB && hB.mail === 'sent');
  console.log('synclog A:', JSON.stringify(await slog(A.page)));
  const sl = await slog(A.page); r.c6_synclog = sl.some(x => /"ok":false/.test(x)) && sl.some(x => /"ok":true/.test(x));
  // ③ 取り下げ(片付け) → クラウドからも消える
  await A.page.getByTestId('handover-withdraw').click();
  let gone = false; for (let i = 0; i < 60; i++) { if ((await A.page.getByTestId('handover-open').count()) === 1) { gone = true; break; } await A.page.waitForTimeout(2000); }
  r.d1_withdrawn = gone; await A.page.waitForTimeout(3000);
  r.d2_cloud_cleared = (await fresh('B3')) === null;
} catch (e) { console.log('STOP:', String(e && e.message || e).slice(0, 200)); }
finally {
  try { if (A) { blocked = false; const h = await ho(A.page); if (h && h.by === BY) { await A.page.getByTestId('handover-withdraw').click().catch(() => {}); await A.page.waitForTimeout(25000); console.log('cleanup ->', JSON.stringify(await ho(A.page))); } } } catch {}
  // 検査用の職員を消す(名簿から外す) → 新しい端末にもいないこと
  try { if (A && (added || process.env.CLEAN_ONLY)) { const m0 = tests(await mem(A.page)).length; if (m0) { const nd = await delViaUI(A.page); await A.page.waitForTimeout(15000); const Q = await open('Q', 'settings'); const left = tests(await mem(Q.page)).length; await Q.ctx.close(); console.log('test staff deleted on screen:', nd, 'left on a new device:', left); r.e1_test_staff_removed = left === 0; } } } catch (e) { console.log('cleanup staff STOP:', String(e && e.message || e).slice(0, 160)); r.e1_test_staff_removed = false; }
  await b.close();
}
console.log('reports(止めたメール):', reports);
console.log(JSON.stringify(r, null, 1));
const bad = Object.entries(r).filter(([k, v]) => v === false).map(([k]) => k); console.log(bad.length ? 'NG: ' + bad.join(', ') : 'ALL OK'); process.exit(bad.length ? 1 : 0);
