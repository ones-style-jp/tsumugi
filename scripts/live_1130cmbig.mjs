// 2026-11-30(店舗データを軽くする 段 1・書く側を全店へ広げる前の予行): 大きい名刺 1 枚(扇橋店の形 = 店舗データの中に 600KB 前後)を、新しい端末が自動で写真置き場へ移すこと
//   A(安定版・写真を置く通信だけ止める)= 名刺が店舗データの中へ入る → B(試験版・新しい端末)が受け取って自動で移す → C(安定版・新しい端末)= クラウドは置き場所だけ・絵が出る
//   画面に出すのは検査用の行だけ。 node scripts/live_1130cmbig.mjs   (LIVE_URL=試験版 / LIVE_STABLE_URL=安定版)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const STABLE = (process.env.LIVE_STABLE_URL || 'https://tsumugi.ones-style.co.jp').replace(/\/$/, '');
const b = await chromium.launch(); const r = {}; const info = {};
const open = async (tag, view, base = BASE) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(base + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-card-' + Math.random().toString(36).slice(2, 6)); });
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
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-card-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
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
const resume = async (page, view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const poll = async (fn, ms, step = 3000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const rowBtn = async (page, name, title) => { const idx = await page.evaluate(({ name, title }) => { const bs = [...document.querySelectorAll(`button[title="${title}"]`)].filter(b => b.offsetParent); return bs.findIndex(b => { const row = b.parentElement; return row && (row.innerText || '').split('\n')[0].trim() === name; }); }, { name, title }); if (idx < 0) return false; await page.locator(`button[title="${title}"]:visible`).nth(idx).click(); await page.waitForTimeout(700); return true; };
const addOffice = async (page, name) => { await page.locator('button:visible', { hasText: /事業所を追加/ }).first().click(); await page.waitForTimeout(500); await page.getByTestId('cm-office-name-new').fill(name); await page.waitForTimeout(200); await page.locator('button:visible', { hasText: /^追加$/ }).last().click(); await page.waitForTimeout(2500); };
const CLEAN_ONLY = process.argv.includes('--cleanup-only'); const BASIC = process.argv.includes('--basic'); // --basic = ①② だけ(置く・届く・絵が出る)。安定版にも読む側と書く側(テスト店舗)が入ったあとの本番の確かめ用
 const MANY = Number(((process.argv.find(a => a.startsWith('--many=')) || '').split('=')[1]) || 0);
const TAG = new Date().toTimeString().slice(0, 5).replace(':', '');
const MARK = /^検査用.*\(消してよい\)$/; const X = `検査用め${TAG}(消してよい)`; const P1 = `検査 いち${TAG}`, P2 = `検査 に${TAG}`;
const offs = (page) => page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); return ((d.systemSettings || {}).cmOffices || []).map(o => ({ name: o.name })); } catch { return []; } });
// 検査用の事業所の担当者だけ(名前・電話・名刺の形)。お店の担当者は数だけ
const cms = (page) => page.evaluate((src) => { try { const re = new RegExp(src); const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}');
  return ((d.systemSettings || {}).careManagers || []).filter(c => re.test(c.office || '')).map(c => ({ name: c.name, ph: c.phoneDirect || c.phone || '', cards: (c.businessCard || []).map(x => ({ sp: x.storagePath || '', inline: typeof x.data === 'string' && x.data.startsWith('data:'), len: (x.data || '').length })) })); } catch { return []; } }, MARK.source);
const cm = async (page, name) => (await cms(page)).find(c => c.name === name) || null;
const sizes = (page) => page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const l = (d.systemSettings || {}).careManagers || []; let inl = 0, st = 0; l.forEach(c => (c.businessCard || []).forEach(x => { if (typeof x.data === 'string' && x.data.startsWith('data:')) inl++; else if (x.storagePath) st++; })); return { persons: l.length, inlineCards: inl, storedCards: st, kb: Math.round(JSON.stringify(l).length / 1024) }; } catch { return null; } });
const stored = (c) => !!c && c.cards.length === 1 && c.cards[0].sp.startsWith('misc/cm/') && !c.cards[0].inline && c.cards[0].len === 0;
const inlined = (c) => !!c && c.cards.length === 1 && c.cards[0].inline && !c.cards[0].sp;
const png = await (async () => { const ctx = await b.newContext(); const p = await ctx.newPage(); const u = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 728; c.height = 440; const x = c.getContext('2d'); x.fillStyle = '#fff7ed'; x.fillRect(0, 0, 728, 440); x.fillStyle = '#9a3412'; x.font = '40px sans-serif'; x.fillText('検査用の名刺', 60, 220); return c.toDataURL('image/png'); }); await ctx.close(); return Buffer.from(u.split(',')[1], 'base64'); })();
// 担当者の行に印を付ける(並びが変わるので、使うたびに付け直す)
const mark = (page, name) => page.evaluate((name) => { document.querySelectorAll('[data-live-row]').forEach(e => e.removeAttribute('data-live-row')); const el = [...document.querySelectorAll('div.font-bold.text-sm.text-slate-800')].find(e => e.offsetParent && (e.textContent || '').trim() === name); const row = el && el.closest('div.shadow-sm'); if (!row) return false; row.setAttribute('data-live-row', '1'); return true; }, name);
const addPerson = async (page, office, sei, mei) => { await page.locator('button:visible', { hasText: /担当者を追加/ }).first().click(); await page.waitForTimeout(700);
  await page.getByTestId('cm-new-office').click(); await page.waitForTimeout(400); await page.getByTestId('cm-new-office-q').fill(office); await page.waitForTimeout(500);
  await page.locator(`[data-testid="cm-new-office-opt"][data-value="${office}"]`).first().click(); await page.waitForTimeout(400);
  await page.getByPlaceholder('姓 例: 鈴木').last().fill(sei); await page.getByPlaceholder('名 例: 一郎').last().fill(mei); await page.waitForTimeout(300);
  await page.locator('button:visible', { hasText: /^追加$/ }).last().click(); await page.waitForTimeout(2500); };
const addCard = async (page, name, n = 1) => { if (!(await mark(page, name))) return false; await page.locator('[data-live-row] input[type="file"]').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: n > 1 ? `kensa${i + 1}.png` : 'kensa.png', mimeType: 'image/png', buffer: png })));
  for (let i = 0; i < 8; i++) { if (await page.getByTestId('tsu-rotate').count()) { await page.locator('[data-testid="tsu-rotate"] button', { hasText: /登録|保存/ }).last().click(); break; } await page.waitForTimeout(500); }
  await page.waitForTimeout(6000 + n * 300); return true; };
const editPhone = async (page, name, tel) => { if (!(await mark(page, name))) return false; await page.locator('[data-live-row] button[title="編集"]').click(); await page.waitForTimeout(800);
  const t = page.locator('input[inputmode="tel"]:visible').first(); await t.fill(tel); await t.press('Tab'); await page.waitForTimeout(200); await page.locator('button:visible', { hasText: /^更新$/ }).last().click(); await page.waitForTimeout(3000); return true; };
const cardImg = async (page, name, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = (await mark(page, name)) ? await page.locator('[data-live-row] img').first().evaluate(e => ({ ok: e.complete && e.naturalWidth > 0, http: /^https?:/.test(e.src), data: e.src.startsWith('data:') })).catch(() => null) : null; if ((v && v.ok) || Date.now() - t0 > ms) return v; await page.waitForTimeout(1500); } };
const pushes = async (page, n = 4) => (await slog(page, 80)).filter(x => /push|blocked|resend|cm-card/.test(x)).slice(-n).join('\n  ');
// 片付け: 検査用の事業所の担当者 → 事業所の順に消す(確認の窓は自動で「OK」)
const cleanup = async (page) => { await resume(page, 'cmmaster'); const ps = (await cms(page)).map(c => c.name); const os = (await offs(page)).filter(o => MARK.test(o.name)).map(o => o.name); console.log('cleanup: persons', ps.length, 'offices', os.length);
  for (const nm of ps) { const hit = (await mark(page, nm)) ? await page.locator('[data-live-row] button[title="削除"]').click().then(() => true).catch(() => false) : false; console.log('cleanup person:', hit ? 'deleted' : 'row not found', nm); await page.waitForTimeout(2500); }
  for (const nm of os) { const hit = await rowBtn(page, nm, '削除'); console.log('cleanup office:', hit ? 'deleted' : 'row not found', nm.slice(0, 8)); await page.waitForTimeout(2500); }
  await page.waitForTimeout(8000); return (await cms(page)).length === 0 && (await offs(page)).filter(o => MARK.test(o.name)).length === 0; };
const cloudLeft = async (tag) => { const C = await open(tag, 'home', STABLE); const n = (await cms(C.page)).length + (await offs(C.page)).filter(o => MARK.test(o.name)).length; await C.ctx.close(); return n; };

const big = await (async () => { const ctx = await b.newContext(); const p = await ctx.newPage(); const u = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1000; const x = c.getContext('2d'); for (let yy = 0; yy < 1000; yy += 4) for (let xx = 0; xx < 1600; xx += 4) { x.fillStyle = `rgb(${Math.random() * 256 | 0},${Math.random() * 256 | 0},${Math.random() * 256 | 0})`; x.fillRect(xx, yy, 4, 4); } x.fillStyle = '#fff'; x.fillRect(200, 400, 1200, 200); x.fillStyle = '#9a3412'; x.font = '90px sans-serif'; x.fillText('検査用の大きい名刺', 260, 530); return c.toDataURL('image/png'); }); await ctx.close(); return Buffer.from(u.split(',')[1], 'base64'); })();
console.log('big png KB', Math.round(big.length / 1024));
const A = await open('A', 'cmmaster', STABLE); let made = false; let B = null;
try {
  if ((await cms(A.page)).length || (await offs(A.page)).some(o => MARK.test(o.name))) { console.log('leftover test rows → cleanup first'); await cleanup(A.page); await resume(A.page, 'cmmaster'); }
  info.before = await sizes(A.page); console.log('store before:', JSON.stringify(info.before));
  await addOffice(A.page, X); made = true; await addPerson(A.page, X, '検査', 'いち' + TAG); r.g1_person_added = !!(await cm(A.page, P1));
  await A.page.waitForTimeout(8000);
  // A は写真を置く通信だけ止める → 名刺は店舗データの中へ入る(扇橋店の今の形)
  await A.ctx.route(/\/storage\/v1\/object\//, (rt) => { const m = rt.request().method(); return (m === 'POST' || m === 'PUT') ? rt.abort() : rt.continue(); });
  if (await mark(A.page, P1)) { await A.page.locator('[data-live-row] input[type="file"]').setInputFiles([{ name: 'kensa-big.png', mimeType: 'image/png', buffer: big }]);
    for (let i = 0; i < 10; i++) { if (await A.page.getByTestId('tsu-rotate').count()) { await A.page.locator('[data-testid="tsu-rotate"] button', { hasText: /登録|保存/ }).last().click(); break; } await A.page.waitForTimeout(500); } }
  const a1 = await poll(async () => { const c = await cm(A.page, P1); return inlined(c) ? c : null; }, 60000, 2000);
  info.inlineKb = a1 ? Math.round(a1.cards[0].len / 1024) : null; r.g2_big_card_inline = !!a1 && a1.cards[0].len > 300000; console.log('A big card inline KB', info.inlineKb);
  await A.page.waitForTimeout(30000); console.log('A log:\n  ' + await pushes(A.page, 5));
  await A.ctx.setOffline(true); // A はこのあと使わない
  // B(試験版・新しい端末): 受け取る → 自動で写真置き場へ
  const t0 = Date.now(); B = await open('B', 'cmmaster'); info.bFirst = await sizes(B.page); console.log('B first:', JSON.stringify(info.bFirst));
  const mv = await poll(async () => { const c = await cm(B.page, P1); return stored(c) ? ((await slog(B.page, 200)).filter(x => /cm-card-move/.test(x)).pop() || null) : null; }, 240000, 3000);
  info.moveSec = Math.round((Date.now() - t0) / 1000); r.g3_moved_to_storage = !!mv; r.g4_log_counts = /"n":1,"left":0,"dropped":0/.test(mv || ''); console.log('B move:', mv, 'sec from open', info.moveSec);
  await B.page.waitForTimeout(15000); console.log('B log:\n  ' + (await slog(B.page, 200)).filter(x => /cm-card|push-ok|push-time|blocked|resend/.test(x)).slice(-8).join('\n  '));
  info.bAfter = await sizes(B.page); console.log('B after:', JSON.stringify(info.bAfter));
  await resume(B.page, 'cmmaster'); const bi = await cardImg(B.page, P1); r.g5_shown_after_reload = !!bi && bi.ok && bi.http; console.log('B img', JSON.stringify(bi));
  // C(安定版・新しい端末): クラウドは置き場所だけ・絵が出る
  const C = await open('C', 'cmmaster', STABLE); const c1 = await poll(async () => (await cm(C.page, P1)) || null, 40000);
  r.g6_cloud_path_only = stored(c1); console.log('C', JSON.stringify(c1)); const ci = await cardImg(C.page, P1); r.g7_stable_shows_card = !!ci && ci.ok && ci.http; info.cloudAfter = await sizes(C.page); console.log('cloud after:', JSON.stringify(info.cloudAfter));
  r.g8_no_inline_left = !!info.cloudAfter && info.cloudAfter.inlineCards === 0; await C.ctx.close();
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 700)); r.no_error = false; }
finally { if (made) { try { const P = B || A; if (!B) { await A.ctx.unroute(/\/storage\/v1\/object\//).catch(() => {}); await A.ctx.setOffline(false); } r.y_cleanup_local = await cleanup(P.page); await P.page.waitForTimeout(12000); const n = await cloudLeft('C2'); r.y_cleanup_cloud = n === 0; console.log('cleanup left in cloud:', n); } catch (e) { console.log('CLEANUP ERROR', String(e && e.message || e).slice(0, 300)); r.y_cleanup_local = false; } } }
console.log('INFO', JSON.stringify(info));
const bad = Object.entries(r).filter(([, v]) => v !== true); console.log(JSON.stringify(r, null, 1)); console.log(bad.length ? 'NG ' + bad.map(x => x[0]).join(',') : 'ALL OK ' + Object.keys(r).length);
await b.close(); process.exit(bad.length ? 1 : 0);
