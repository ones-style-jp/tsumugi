// 2026-11-30: 2台のつもり(テスト店舗)— 申し送りを保存 → 「編集」で直して保存 しても件数が増えないこと(時計はいじらない)
//   ① A がホームで申し送りを書く ② A が編集して保存 → 1 件のまま(端末・クラウド) ③ B(別の端末)が同じ申し送りを編集 → 1 件のまま
//   ④ A が期間つきの申し送りを書いてすぐ編集(送信の途中) → 1 件のまま ⑤ 片付け(検査用の申し送りを消す)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-memo-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-memo-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };

const TAG = new Date().toTimeString().slice(0, 8).replace(/:/g, ''); const MARK = `検査用の申し送り ${TAG}`;
const jst = () => new Date(Date.now() + 9 * 3600 * 1000); const iso = (d) => d.toISOString().slice(0, 10);
const TODAY = iso(jst()); const PLUS2 = iso(new Date(jst().getTime() + 2 * 86400000));
const slog = (page, n = 40) => page.evaluate((n) => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').slice(-n).map(x => `${x.t} ${x.ev}`); } catch { return []; } }, n);
const memos = (page) => page.evaluate((mark) => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').scheduleEvents || []).filter(e => e && e.kind === 'memo' && String(e.title || '').includes(mark)).map(e => ({ id: e.id, t: e.title, d: e.date, e: e.endDate || '' })); } catch { return []; } }, MARK);
const poll = async (fn, ms, step = 2000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const show = (L) => JSON.stringify(L.map(x => [x.t.replace(MARK, 'M'), x.d, x.e]));
const fresh = async (tag) => { const X = await open(tag, 'dashboard'); await X.page.waitForTimeout(4000); const L = await memos(X.page); await X.ctx.close(); return L; };
let ok = false; let A = null, B = null;
try {
  A = await open('A', 'dashboard');
  // ① A: ホームで書く
  await A.page.getByTestId('home-memo-add').click(); await A.page.waitForTimeout(500);
  await A.page.getByTestId('memo-text').fill(`${MARK} 1`); await A.page.getByTestId('memo-save').click();
  let L = await poll(async () => { const x = await memos(A.page); return x.length ? x : null; }, 10000, 500);
  r.a1_saved = !!L && L.length === 1; console.log('① A saved', show(L || []));
  await A.page.waitForTimeout(9000);
  // ② A: 編集して保存
  const id1 = L[0].id;
  r.a2_editbtn = (await A.page.getByTestId(`memo-edit-${id1}`).count()) === 1;
  await A.page.getByTestId(`memo-edit-${id1}`).click(); await A.page.waitForTimeout(500);
  r.a2_title_edit = /申し送りを編集/.test(await A.page.getByTestId('memo-editor').innerText());
  r.a2_text_kept = (await A.page.getByTestId('memo-text').inputValue()) === `${MARK} 1`;
  await A.page.getByTestId('memo-text').fill(`${MARK} 1 直した`); await A.page.getByTestId('memo-save').click(); await A.page.waitForTimeout(9000);
  L = await memos(A.page); r.a2_one = L.length === 1 && / 直した$/.test(L[0].t) && L[0].id === id1; console.log('② A after edit', show(L));
  await A.page.waitForTimeout(12000); L = await memos(A.page); r.a2_one_later = L.length === 1; console.log('② A 12s later', show(L));
  { const F = await fresh('F1'); r.a2_cloud_one = F.length === 1 && / 直した$/.test(F[0].t); console.log('② cloud', show(F)); }
  // ③ B: 別の端末で同じ申し送りを編集
  B = await open('B', 'dashboard'); await B.page.waitForTimeout(3000);
  r.b3_sees = (await B.page.getByTestId(`memo-edit-${id1}`).count()) === 1;
  if (r.b3_sees) { await B.page.getByTestId(`memo-edit-${id1}`).click(); await B.page.waitForTimeout(500); await B.page.getByTestId('memo-text').fill(`${MARK} 1 Bが直した`); await B.page.getByTestId('memo-save').click(); await B.page.waitForTimeout(9000); }
  L = await memos(B.page); r.b3_one = L.length === 1 && /Bが直した$/.test(L[0].t); console.log('③ B after edit', show(L));
  const La = await poll(async () => { const x = await memos(A.page); return (x.length && x.every(m => /Bが直した$/.test(m.t))) ? x : null; }, 40000, 3000);
  L = await memos(A.page); r.b3_a_one = !!La && L.length === 1; console.log('③ A sees', show(L));
  // ③' A が、B の変更が届いた後にもう一度編集
  await A.page.getByTestId(`memo-edit-${id1}`).click(); await A.page.waitForTimeout(500); await A.page.getByTestId('memo-text').fill(`${MARK} 1 Aがもう一度`); await A.page.getByTestId('memo-save').click(); await A.page.waitForTimeout(9000);
  L = await memos(A.page); r.a3_one = L.length === 1 && /Aがもう一度$/.test(L[0].t); console.log("③' A again", show(L));
  // ④ A: 期間つきを書いてすぐ編集(送信の途中)
  await A.page.getByTestId('home-memo-add').click(); await A.page.waitForTimeout(500);
  await A.page.getByTestId('memo-text').fill(`${MARK} 2`); await A.page.getByTestId('memo-end').fill(PLUS2); await A.page.getByTestId('memo-save').click();
  const L2 = await poll(async () => { const x = (await memos(A.page)).filter(m => / 2$/.test(m.t)); return x.length ? x : null; }, 10000, 200);
  const id2 = L2 && L2[0].id; r.a4_saved = !!id2;
  if (id2) { await A.page.getByTestId(`memo-edit-${id2}`).click(); await A.page.waitForTimeout(400); await A.page.getByTestId('memo-text').fill(`${MARK} 2 すぐ直した`); await A.page.getByTestId('memo-save').click(); await A.page.waitForTimeout(500); if (await A.page.getByTestId('edit-scope-all').count()) await A.page.getByTestId('edit-scope-all').click(); /* trial667〜: 何日分かあると聞かれる */ }
  await A.page.waitForTimeout(15000);
  L = await memos(A.page); r.a4_two = L.length === 2 && L.filter(m => /すぐ直した$/.test(m.t) && m.e === PLUS2).length === 1; console.log('④ A after quick edit', show(L));
  await A.page.waitForTimeout(10000);
  { const F = await fresh('F2'); r.a4_cloud_two = F.length === 2; console.log('④ cloud', show(F)); }
  L = await memos(B.page); r.b4_two = L.length === 2; console.log('④ B sees', show(L));
  console.log('A log:', (await slog(A.page, 30)).join(' | '));
  ok = true;
} catch (e) { console.log('ERR', String(e && e.message || e).slice(0, 300)); }
// ⑤ 片付け: 検査用の申し送りを消す(画面の削除)
try { if (A) { for (let i = 0; i < 6; i++) { const L = await memos(A.page); if (!L.length) break; const m = L[0]; const bt = A.page.getByTestId(`memo-rdel-${m.id}`); if (!(await bt.count())) { await A.page.getByTestId('home-memos-upcoming').click().catch(() => {}); await A.page.waitForTimeout(500); } if (await bt.count()) { await bt.first().click(); await A.page.waitForTimeout(600); const all = A.page.locator('button:visible', { hasText: /^すべて消す/ }); if (await all.count()) { await all.first().click(); } await A.page.waitForTimeout(5000); } else break; }
  await A.page.waitForTimeout(6000); const F = await fresh('F3'); r.cleanup = F.length === 0; console.log('⑤ cleanup left', F.length); } } catch (e) { console.log('CLEANUP ERR', String(e && e.message || e).slice(0, 200)); }
console.log(JSON.stringify(r, null, 1));
const bad = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
console.log(ok && !bad.length ? 'ALL OK' : 'NG: ' + bad.join(', '));
await b.close();
