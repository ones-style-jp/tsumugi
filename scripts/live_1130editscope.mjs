// 2026-11-30 trial667: 2台のつもり(テスト店舗)— 何日分かある申し送り・繰り返しの予定を直すとき「この日の分だけ／日を選ぶ／すべて」を選ぶ(時計はいじらない)
//   ① A が 3 日続く申し送りを書く ② A が今日の分だけ直す → 元は あす〜あさって(番号は同じ)・今日は新しい 1 件(端末・クラウド)
//   ③ B が元の申し送りを「すべて」で直す → 件数はそのまま・A に届く ④ A が「日を選んで」あさってだけ直す → 3 件(端末・クラウド・B)
//   ⑤ C(カレンダー)が毎週の予定を作る → 今日の回だけ直す → 元は今日を消した日に・今日は繰り返しなしの 1 件(端末・クラウド) ⑥ 片付け
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-scope-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-scope-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };

const TAG = new Date().toTimeString().slice(0, 8).replace(/:/g, ''); const CLEAN = !!process.env.CLEAN_ONLY; const MARK = CLEAN ? '検査用 ' : `検査用 ${TAG}`; // CLEAN_ONLY=1 = 前の回の残りを片付けるだけ
const jst = () => new Date(Date.now() + 9 * 3600 * 1000); const iso = (d) => d.toISOString().slice(0, 10);
const TODAY = iso(jst()); const PLUS1 = iso(new Date(jst().getTime() + 86400000)); const PLUS2 = iso(new Date(jst().getTime() + 2 * 86400000));
const slog = (page, n = 40) => page.evaluate((n) => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').slice(-n).map(x => `${x.t} ${x.ev}`); } catch { return []; } }, n);
const rows = (page) => page.evaluate((mark) => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').scheduleEvents || []).filter(e => e && String(e.title || '').includes(mark)).map(e => ({ id: e.id, k: e.kind || 'event', t: e.title, d: e.date, e: e.endDate || '', rp: e.repeat || '', sk: (e.skipDates || []).join(','), co: e.copyOf || '', nt: e.notify })); } catch { return []; } }, MARK);
const memos = async (page) => (await rows(page)).filter(x => x.k === 'memo'); const evts = async (page) => (await rows(page)).filter(x => x.k !== 'memo');
const poll = async (fn, ms, step = 2000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const show = (L) => JSON.stringify(L.map(x => [x.t.replace(MARK, 'M'), x.d, x.e, x.rp, x.sk, x.co ? 'copy' : '']));
const fresh = async (tag) => { const X = await open(tag, 'dashboard'); await X.page.waitForTimeout(4000); const L = await rows(X.page); await X.ctx.close(); return L; };
const upOpen = async (page, id) => { if (!(await page.getByTestId(`memo-edit-${id}`).count())) { await page.getByTestId('home-memos-upcoming').click().catch(() => {}); await page.waitForTimeout(500); } return (await page.getByTestId(`memo-edit-${id}`).count()) > 0; };
const by = (L, re) => L.find(x => re.test(x.t));
let ok = false; let A = null, B = null, C = null;
try {
  A = await open('A', 'dashboard');
  if (CLEAN) throw new Error('clean only');
  // ① A: 3 日続く申し送り
  await A.page.getByTestId('home-memo-add').click(); await A.page.waitForTimeout(500);
  await A.page.getByTestId('memo-text').fill(`${MARK} 連続`); await A.page.getByTestId('memo-end').fill(PLUS2); await A.page.getByTestId('memo-save').click();
  let L = await poll(async () => { const x = await memos(A.page); return x.length ? x : null; }, 10000, 500);
  r.a1_saved = !!L && L.length === 1 && L[0].e === PLUS2; console.log('① A saved', show(L || []));
  const id1 = L[0].id; await A.page.waitForTimeout(9000);
  // ② A: 今日の分だけ直す
  await A.page.getByTestId(`memo-edit-${id1}`).first().click(); await A.page.waitForTimeout(500);
  await A.page.getByTestId('memo-text').fill(`${MARK} 連続 今日だけ`); await A.page.getByTestId('memo-save').click(); await A.page.waitForTimeout(600);
  r.a2_ask = (await A.page.getByTestId('edit-scope').count()) === 1 && /3日分/.test(await A.page.getByTestId('edit-scope').innerText());
  await A.page.getByTestId('edit-scope-day').click(); await A.page.waitForTimeout(1500);
  const chk2 = (X) => { const o = X.find(x => x.id === id1); const n = by(X, /今日だけ$/); return X.length === 2 && !!o && / 連続$/.test(o.t) && o.d === PLUS1 && o.e === PLUS2 && !o.sk && !!n && n.id !== id1 && n.d === TODAY && !n.e && n.co === id1; };
  L = await memos(A.page); r.a2_split = chk2(L); console.log('② A after day-only', show(L));
  await A.page.waitForTimeout(12000); L = await memos(A.page); r.a2_split_later = chk2(L);
  { const F = (await fresh('F1')).filter(x => x.k === 'memo'); r.a2_cloud = chk2(F); console.log('② cloud', show(F)); }
  // ③ B: 元の申し送り(あす〜あさって)を「すべて」で直す
  B = await open('B', 'dashboard'); await B.page.waitForTimeout(3000);
  r.b3_sees = await upOpen(B.page, id1);
  if (r.b3_sees) { await B.page.getByTestId(`memo-edit-${id1}`).first().click(); await B.page.waitForTimeout(500); await B.page.getByTestId('memo-text').fill(`${MARK} 連続 Bがすべて`); await B.page.getByTestId('memo-save').click(); await B.page.waitForTimeout(600);
    r.b3_ask = (await B.page.getByTestId('edit-scope').count()) === 1 && /2日分/.test(await B.page.getByTestId('edit-scope').innerText());
    await B.page.getByTestId('edit-scope-all').click(); await B.page.waitForTimeout(9000); }
  const chk3 = (X) => { const o = X.find(x => x.id === id1); return X.length === 2 && !!o && /Bがすべて$/.test(o.t) && o.d === PLUS1 && o.e === PLUS2 && !!by(X, /今日だけ$/); };
  L = await memos(B.page); r.b3_all = chk3(L); console.log('③ B after all', show(L));
  const La = await poll(async () => { const x = await memos(A.page); return chk3(x) ? x : null; }, 40000, 3000);
  L = await memos(A.page); r.b3_a_sees = !!La; console.log('③ A sees', show(L));
  // ④ A: 日を選んで あさってだけ直す
  await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(6000);
  r.a4_sees = await upOpen(A.page, id1);
  if (r.a4_sees) { await A.page.getByTestId(`memo-edit-${id1}`).first().click(); await A.page.waitForTimeout(500); await A.page.getByTestId('memo-text').fill(`${MARK} 連続 Aが選んだ`); await A.page.getByTestId('memo-save').click(); await A.page.waitForTimeout(600);
    await A.page.getByTestId('edit-scope-pick').click(); await A.page.waitForTimeout(400);
    await A.page.getByTestId(`edit-scope-pick-${PLUS1}`).setChecked(false); await A.page.getByTestId(`edit-scope-pick-${PLUS2}`).setChecked(true); await A.page.waitForTimeout(200);
    r.a4_label = /選んだ1日分を直す/.test(await A.page.getByTestId('edit-scope-pick-go').innerText());
    await A.page.getByTestId('edit-scope-pick-go').click(); await A.page.waitForTimeout(1500); }
  const chk4 = (X) => { const o = X.find(x => x.id === id1); const n = by(X, /Aが選んだ$/); return X.length === 3 && !!o && /Bがすべて$/.test(o.t) && o.d === PLUS1 && !o.e && !!n && n.d === PLUS2 && n.co === id1 && !!by(X, /今日だけ$/); };
  L = await memos(A.page); r.a4_pick = chk4(L); console.log('④ A after pick', show(L));
  await A.page.waitForTimeout(12000);
  { const F = (await fresh('F2')).filter(x => x.k === 'memo'); r.a4_cloud = chk4(F); console.log('④ cloud', show(F)); }
  const Lb = await poll(async () => { const x = await memos(B.page); return chk4(x) ? x : null; }, 40000, 3000);
  L = await memos(B.page); r.a4_b_sees = !!Lb; console.log('④ B sees', show(L));
  // ⑤ C: カレンダーで毎週の予定 → 今日の回だけ直す
  C = await open('C', 'schedule'); await C.page.waitForTimeout(2000);
  await C.page.getByTestId('sch-add').click(); await C.page.waitForTimeout(600);
  await C.page.getByTestId('sch-modal').locator('input').first().fill(`${MARK} 毎週`); await C.page.getByTestId('sch-repeat').selectOption('weekly'); await C.page.waitForTimeout(200);
  await C.page.getByTestId('sch-modal-save').click(); await C.page.waitForTimeout(1500);
  L = await evts(C.page); r.c5_saved = L.length === 1 && L[0].rp === 'weekly' && L[0].d === TODAY; console.log('⑤ C saved', show(L));
  const ev1 = L[0] && L[0].id; await C.page.waitForTimeout(9000);
  await C.page.locator(`[title="${MARK} 毎週"]`).first().click(); await C.page.waitForTimeout(500); await C.page.locator('button:visible', { hasText: /^編集$/ }).last().click(); await C.page.waitForTimeout(500);
  await C.page.getByTestId('sch-modal').locator('input').first().fill(`${MARK} 毎週 この回だけ`); await C.page.getByTestId('sch-modal-save').click(); await C.page.waitForTimeout(600);
  r.c5_ask = (await C.page.getByTestId('edit-scope').count()) === 1 && /繰り返し（毎週/.test(await C.page.getByTestId('edit-scope').innerText()) && (await C.page.getByTestId('edit-scope-from').count()) === 0;
  await C.page.getByTestId('edit-scope-day').click(); await C.page.waitForTimeout(1500);
  const chk5 = (X) => { const o = X.find(x => x.id === ev1); const n = by(X, /この回だけ$/); return X.length === 2 && !!o && / 毎週$/.test(o.t) && o.rp === 'weekly' && o.sk === TODAY && !!n && n.d === TODAY && !n.rp && n.co === ev1; };
  L = await evts(C.page); r.c5_one = chk5(L); console.log('⑤ C after this-only', show(L));
  await C.page.waitForTimeout(12000);
  { const F = (await fresh('F3')).filter(x => x.k !== 'memo'); r.c5_cloud = chk5(F); console.log('⑤ cloud', show(F)); }
  console.log('A log:', (await slog(A.page, 30)).join(' | '));
  ok = true;
} catch (e) { console.log('ERR', String(e && e.message || e).slice(0, 300)); }
// ⑥ 片付け: 検査用の申し送り・予定を消す(画面の削除)
try { if (A) { await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(6000);
  for (let i = 0; i < 8; i++) { const L = await memos(A.page); if (!L.length) break; const m = L[0]; const bt = A.page.getByTestId(`memo-rdel-${m.id}`); if (!(await bt.count())) { await A.page.getByTestId('home-memos-upcoming').click().catch(() => {}); await A.page.waitForTimeout(500); } if (await bt.count()) { await bt.first().click(); await A.page.waitForTimeout(600); const all = A.page.getByTestId('del-scope-all'); if (await all.count()) { await all.first().click(); } await A.page.waitForTimeout(5000); } else break; }
  await A.page.waitForTimeout(4000); } } catch (e) { console.log('CLEANUP(memo) ERR', String(e && e.message || e).slice(0, 200)); }
try { if (!C) C = await open('C2', 'schedule'); else { await C.page.reload({ waitUntil: 'networkidle' }); await C.page.waitForTimeout(6000); }
  for (let i = 0; i < 6; i++) { const L = await evts(C.page); if (!L.length) break; let chip = C.page.locator(`[title^="${MARK}"]`).first(); if (!(await chip.count())) { await C.page.getByTestId('sch-next-month').click().catch(() => {}); await C.page.waitForTimeout(800); chip = C.page.locator(`[title^="${MARK}"]`).first(); } if (!(await chip.count())) break; await chip.click(); await C.page.waitForTimeout(500); await C.page.locator('button:visible', { hasText: /^削除$/ }).last().click(); await C.page.waitForTimeout(600); const all = C.page.getByTestId('del-scope-all'); if (await all.count()) { await all.first().click(); } await C.page.waitForTimeout(5000); }
  await C.page.waitForTimeout(6000); const F = await fresh('F4'); r.cleanup = F.length === 0; console.log('⑥ cleanup left', F.length, show(F)); } catch (e) { console.log('CLEANUP(event) ERR', String(e && e.message || e).slice(0, 200)); }
console.log(JSON.stringify(r, null, 1));
const bad = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
console.log(CLEAN ? (r.cleanup ? 'CLEAN OK' : 'CLEAN NG') : (ok && !bad.length ? 'ALL OK' : 'NG: ' + bad.join(', ')));
await b.close();
