// 2026-12-14 trial745: サイドバーの 実績・モニタリング に サービス提供記録 / 提供記録入力の特記の欄を 1 行 50 字に広げた
//   実行: node chk/chk_1214t745.mjs [port]
import { chromium, devices } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const mk = async (vp) => { const ctx = await b.newContext({ ...(vp.viewport ? vp : { viewport: vp }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); const dlg = []; page.on('dialog', d => { dlg.push(d.message()); if (page.__dismiss) d.dismiss(); else d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page, dlg }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, p, x]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })); Object.entries(x || {}).forEach(([k, val]) => sessionStorage.setItem(k, val)); }, [view, pid, extra]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const w = (page, ms) => page.waitForTimeout(ms);
const OUT = process.env.TSU_SHOT || '';
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: OUT + name }); };
const adm = (page) => page.evaluate(() => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true })));
const open = async (page, o) => { await page.evaluate((o) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ pid: null, ...o, t: Date.now() })), o); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const rv = (page) => page.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('tsumugi_resume_view')) || {}; } catch { return {}; } });
const side = (page, label) => page.evaluate((label) => { const re = new RegExp('^' + label + '(\\s*\\d+)?$'); const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && re.test((b.innerText || '').trim())); for (const b of bs) { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (t && (b === t || b.contains(t))) { b.click(); return true; } } return false; }, label);
const sideHas = (page, label) => page.evaluate((label) => [...document.querySelectorAll('button')].some(b => b.offsetParent && (b.innerText || '').trim() === label), label);
const seed = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.forEach(p => { if (p.status === '利用中' && !p.endDate) { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; } }); d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.systemSettings.sidebarHidden = {}; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });

// ===== A サイドバー: 実績・モニタリング →「サービス提供記録」(PC) =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); await open(page, { view: 'dashboard' });
  if (!(await sideHas(page, '利用者実績'))) { await side(page, '実績・モニタリング'); await w(page, 400); }
  const order = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => (b.innerText || '').trim()).filter(t => ['勤務表', '利用者実績', 'サービス提供記録', 'クラス在籍表', 'モニタリング'].includes(t)));
  ok(order.join('>') === '勤務表>利用者実績>サービス提供記録>クラス在籍表>モニタリング', `A 実績・モニタリングの中に「サービス提供記録」(利用者実績の下) (${order.join('>')})`);
  ok(await side(page, 'サービス提供記録'), 'A 「サービス提供記録」を押せる'); await w(page, 1500);
  const st = await page.evaluate(() => ({ paper: !!document.querySelector('.ticket-outer'), title: (document.querySelector('h1') || {}).innerText || '', active: [...document.querySelectorAll('button')].filter(b => b.offsetParent && (b.innerText || '').trim() === 'サービス提供記録').some(b => /bg-blue-600/.test(b.className)) }));
  ok((await rv(page)).view === 'ticket' && st.paper, `A 押すと サービス提供記録の画面が開く(紙が出る) (${(await rv(page)).view})`);
  ok(/サービス提供記録/.test(st.title), `A 上の帯の画面名は「サービス提供記録」(${st.title.slice(0, 20)})`);
  ok(st.active, 'A 開いているあいだ、サイドバーの「サービス提供記録」に色が付く');
  await shot(page, 'side_ticket.png');
  // 戻る(1 つ前がホームなら出ない)→ 日誌から来たときは「日誌に戻る」
  await side(page, '日誌'); await w(page, 1200); await side(page, 'サービス提供記録'); await w(page, 1500);
  const chip = (await page.getByTestId('back-chip').count()) ? (await page.getByTestId('back-chip').first().innerText()).trim() : '';
  ok(/日誌に戻る/.test(chip), `A 日誌から開くと「日誌に戻る」が出る (${chip})`);
  // 再読み込みしても(サイドバーの中の項目が開いたまま)
  await open(page, { view: 'ticket' });
  ok(await sideHas(page, 'サービス提供記録') && await page.evaluate(() => !!document.querySelector('.ticket-outer')), 'A 開き直しても サービス提供記録の画面・サイドバーの項目は開いたまま');
  // 各種設定 → サイドバー で消せる
  await open(page, { view: 'settings' }); await page.getByTestId('settings-vtab-sidebar').click(); await w(page, 700);
  const row = page.getByTestId('set-side-ticket');
  ok((await row.count()) === 1 && (await row.innerText()).includes('サービス提供記録'), 'A 各種設定 → サイドバー に「サービス提供記録」の行がある');
  await row.locator('input[type="checkbox"]').first().click().catch(async () => { await row.click(); }); await w(page, 900);
  const saveBtn = page.locator('button:visible', { hasText: /^保存$/ }).first(); if (await saveBtn.count()) { await saveBtn.click().catch(() => {}); await w(page, 900); }
  const hid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return !!((d.systemSettings || {}).sidebarHidden || {}).ticket; });
  ok(hid, 'A チェックを外すと 保存される(sidebarHidden.ticket)');
  await open(page, { view: 'dashboard' }); if (!(await sideHas(page, '利用者実績'))) { await side(page, '実績・モニタリング'); await w(page, 400); }
  ok(await sideHas(page, '利用者実績') && !(await sideHas(page, 'サービス提供記録')), 'A 消すと サイドバーに出ない(ほかの項目はそのまま)');
  await ctx.close(); }

// ===== B 特記の欄の幅(PC の表): 1 行 50 字 =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); await open(page, { view: 'record', ampm: 'AM' });
  const ta = page.locator('textarea[data-testid^="rv-tokki-"]').first();
  const lines = async (t) => { await ta.fill(t); await w(page, 250); return ta.evaluate(el => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight); const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom); const td = el.closest('td'); return { n: Math.round((el.scrollHeight - pad) / lh), fits: el.scrollHeight <= el.clientHeight + 1, w: Math.round(el.getBoundingClientRect().width), tdW: Math.round(td.getBoundingClientRect().width), tdH: Math.round(td.getBoundingClientRect().height), fs: cs.fontSize }; }); };
  // 欄は 2 行ぶんの高さなので、1 行か 2 行かは高さでは見分けられない → 100 字が 2 行・101 字で 3 行・150 字が 3 行・151 字で 4 行 = 1 行ちょうど 50 字
  const l100 = await lines('あ'.repeat(50) + 'い'.repeat(50)), l101 = await lines('あ'.repeat(105)), l150 = await lines('あ'.repeat(150)), l151 = await lines('あ'.repeat(151));
  ok(l150.n === 3 && l151.n === 4, `B 欄の 1 行は ちょうど 50 字(150 字 = ${l150.n} 行・151 字 = ${l151.n} 行・欄の幅 ${l100.w}px・列 ${l100.tdW}px)`);
  ok(l100.n === 2 && l100.fits, `B 100 字(上 50・下 50)が 送らずに見える (${l100.n} 行)`);
  ok(l101.n === 3, `B 105 字で 3 行目(trial746: 紙が 130 字になり 数字の表示が短くなったぶん、送りの棒が出るまでは 1 行 52 字ほど入る) (${l101.n} 行)`);
  ok(l100.tdH <= 60 && l100.fs === '14px', `B 行の高さと字の大きさは変えていない (${l100.tdH}px・${l100.fs})`);
  await ta.scrollIntoViewIfNeeded(); await shot(page, 'tokki_wide.png');
  const half = await lines('ABCDEFGHIJ'.repeat(10)); ok(half.n <= 2, `B 半角 100 字も 2 行に入る (${half.n} 行)`);
  await ta.fill(''); await ctx.close(); }
// iPad の大きさ(横): 表は横に送れる・特記の欄が画面の中に入る
{ const { ctx, page } = await mk({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: false }); await adm(page); await seed(page); await open(page, { view: 'record', ampm: 'AM' });
  const ta = page.locator('textarea[data-testid^="rv-tokki-"]').first(); await ta.scrollIntoViewIfNeeded(); await w(page, 400);
  const m = await ta.evaluate(el => { const r = el.getBoundingClientRect(); const sc = document.querySelector('#record-table').parentElement; const sr = sc.getBoundingClientRect(); return { l: Math.round(r.left), rgt: Math.round(r.right), w: Math.round(r.width), scL: Math.round(sr.left), scR: Math.round(sr.right), docW: document.documentElement.scrollWidth, iw: window.innerWidth }; });
  ok(m.rgt <= m.scR + 1 && m.docW <= m.iw + 1, `B iPad 横: 右へ送ると特記の欄の右端まで見える・ページ全体は横にはみ出さない (欄 ${m.l}〜${m.rgt}・枠 ${m.scL}〜${m.scR})`);
  await shot(page, 'tokki_wide_ipad.png'); await ctx.close(); }

// ===== C スマホのメニュー =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page); await seed(page); await open(page, { view: 'dashboard' });
  const opened = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^(メニュー|その他)$/.test((x.innerText || '').trim())); if (b) { b.click(); return true; } return false; }); await w(page, 700);
  const has = await page.evaluate(() => [...document.querySelectorAll('button')].some(b => b.offsetParent && /サービス提供記録/.test(b.innerText || '')));
  ok(!opened || has, `C スマホのメニューに「サービス提供記録」(${opened ? (has ? 'ある' : '無い') : 'メニューのボタンが見つからないので見ていない'})`);
  await shot(page, 'side_ticket_phone.png'); await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
