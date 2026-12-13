// 2026-12-13 trial744: メモ・申し送りの中の URL が押せる / 端末のカレンダーに出す(入れ先・色分けの行・済みの印)
//   実行: node chk/chk_1213t744.mjs [port]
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
const ADM = { id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true };
const setRec = (page, rec) => page.evaluate((r) => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(r)), rec);
const open = async (page, o) => { await page.evaluate((o) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ pid: null, ...o, t: Date.now() })), o); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const vis = async (page, id) => (await page.getByTestId(id).count()) > 0 && await page.getByTestId(id).first().isVisible();
const U1 = 'https://example.com/j/123?pwd=abc', U2 = 'https://example.com/doc.pdf', U3 = 'https://example.com/memo';
const NOTE = `入室はこちら ${U1}。5 分前に\n資料（${U2}）`;
const seed = (page) => page.evaluate(([NOTE, U3]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  d.scheduleEvents = [{ id: 'ev_l1', date: iso, start: '10:00', end: '11:00', title: 'オンライン研修', color: '#10b981', note: NOTE }, { id: 'ev_l2', date: iso, title: 'メモに URL の無い予定', color: '#10b981', note: '持ち物: 上ばき' },
    { id: 'mm_l1', kind: 'memo', date: iso, title: `見本の申し送り ${U3} を見てください`, color: '#f59e0b' }];
  d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.removeItem('tsumugiCalAdded'); return iso; }, [NOTE, U3]);
const links = (page, tid) => page.evaluate((tid) => { const el = document.querySelector(`[data-testid="${tid}"]`); if (!el) return null; return { text: el.innerText, a: [...el.querySelectorAll('a[data-testid="tsu-link"]')].map(x => ({ href: x.getAttribute('href'), t: x.textContent, target: x.getAttribute('target'), rel: x.getAttribute('rel') })) }; }, tid);
// にせのサーバー(/api/calendar)
const mock = async (page, st) => { st.calls = []; await page.route('**/api/calendar', async (route) => {
  const q = JSON.parse(route.request().postData() || '{}'); st.calls.push(q); const isAdm = !!q.member_id; const url = `https://feed.invalid/cal/store_demo/${st.key}.ics`;
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ pastDays: 31, aheadDays: 92, maskDays: 14, on: !!st.on, ...(st.on ? { url, at: '2026-12-12T09:00:00.000Z', ...(isAdm ? { adminUrl: `https://feed.invalid/cal/store_demo/ADM${st.key}/aZGVtb19hZG0.ics` } : {}) } : {}), admin: isAdm }) }); }); };
const KEY = 'KEY1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

// ===== F メモ・申し送りの中の URL が押せる(PC) =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await ctx.route('https://example.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>ok</title>ok' }));
  await setRec(page, ADM); await seed(page); await open(page, { view: 'schedule' }); await setRec(page, ADM);
  const a = await links(page, 'sch-note-ev_l1');
  ok(!!a && a.a.length === 2 && a.a[0].href === U1 && a.a[1].href === U2, `F その日の一覧: メモの中の URL 2 つが押せる文字になる・うしろの「。」「）」は入らない (${a ? a.a.map(x => x.href).join(' | ') : '無い'})`);
  ok(!!a && a.text === NOTE, 'F メモの文字は そのまま(URL のほかは変わらない・改行も)');
  ok(!!a && a.a.every(x => x.target === '_blank' && /noopener/.test(x.rel || '')), 'F 新しい画面で開く(target=_blank・noopener)');
  const b2 = await links(page, 'sch-note-ev_l2'); ok(!!b2 && b2.a.length === 0 && b2.text === '持ち物: 上ばき', 'F URL の無いメモは 今までどおりの文字だけ');
  const m = await links(page, 'memo-text-mm_l1'); ok(!!m && m.a.length === 1 && m.a[0].href === U3 && m.text.includes('を見てください'), 'F 申し送りの中の URL も押せる');
  const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), page.locator('[data-testid="sch-note-ev_l1"] a[data-testid="tsu-link"]').first().click()]);
  ok(!!pop && pop.url().startsWith(U1.split('?')[0]), `F 押すと その URL が別の画面で開く (${pop ? pop.url().slice(0, 40) : '開かない'})`); if (pop) await pop.close();
  ok((await page.getByTestId('sch-note-ev_l1').count()) === 1 && !(await vis(page, 'sch-evd-note')), 'F 押しても つむぎの画面はそのまま(ほかの小窓は開かない)');
  // 月の表の札 → 予定の小窓
  await page.locator('div', { hasText: /^オンライン研修$/ }).first().click().catch(() => {}); await w(page, 500);
  if (!(await vis(page, 'sch-evd-note'))) { await page.getByText('オンライン研修', { exact: false }).first().click().catch(() => {}); await w(page, 500); }
  const d = await links(page, 'sch-evd-note');
  ok(!!d && d.a.length === 2 && d.a[0].href === U1 && d.text === NOTE, `F 予定の小窓のメモも押せる (${d ? d.a.length : '小窓が開かない'})`);
  await shot(page, 'link_detail.png');
  await page.keyboard.press('Escape'); await w(page, 300);
  // 予定の入力: メモの欄の薄い字
  await open(page, { view: 'schedule' }); await page.getByTestId('sch-event-add').click(); await w(page, 500);
  ok(/URL/.test((await page.getByTestId('sch-note').getAttribute('placeholder')) || ''), `F 予定の入力のメモの欄に「URL など」(${await page.getByTestId('sch-note').getAttribute('placeholder')})`);
  // ホーム: 今日の予定 → 小窓
  await open(page, { view: 'dashboard' });
  if (await vis(page, 'home-today-event-ev_l1')) { await page.getByTestId('home-today-event-ev_l1').click(); await w(page, 500);
    const h = await links(page, 'notice-detail-body'); ok(!!h && h.a.length === 2 && h.a[0].href === U1, `F ホームの今日の予定の小窓でも押せる (${h ? h.a.length : '無い'})`); }
  else ok(false, 'F ホームに今日の予定(ev_l1)が出ていない');
  await ctx.close(); }

// ===== G スマホ: メモの URL =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await setRec(page, ADM); await seed(page); await open(page, { view: 'schedule' });
  const a = await links(page, 'sch-note-ev_l1');
  ok(!!a && a.a.length === 2, `G スマホ: その日の一覧のメモの URL が押せる (${a ? a.a.length : '無い'})`);
  const m = await page.evaluate(() => { const over = [...document.querySelectorAll('[data-testid="sch-note-ev_l1"], [data-testid="sch-note-ev_l1"] *')].filter(e => { const x = e.getBoundingClientRect(); return x.width > 0 && (x.right > window.innerWidth + 1 || x.left < -1); }).length; return { over, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; });
  ok(m.over === 0 && m.sw <= m.iw + 1, `G スマホ: 長い URL でも横にはみ出さない (${m.over}・${m.sw}/${m.iw})`);
  await shot(page, 'link_phone.png'); await ctx.close(); }

// ===== H 端末のカレンダーに出す: 入れ先・「済み」の印・次はこれ =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); const st = { on: true, key: KEY }; await mock(page, st); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.scheduleColorLabels = []; d.scheduleEvents = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.removeItem('tsumugiCalAdded'); });
  await setRec(page, ADM); await open(page, { view: 'schedule' }); await setRec(page, ADM);
  await page.evaluate(() => document.addEventListener('click', (e) => { const a = e.target && e.target.closest && e.target.closest('a[data-testid$="-add"]'); if (a) e.preventDefault(); }, true)); // 検査では 行き先へは飛ばない(印が付くかだけ見る)
  ok((await page.getByTestId('sch-calfeed-open').innerText()).trim() === '端末に出す', 'H カレンダーの上のボタンは「端末に出す」');
  await page.getByTestId('sch-calfeed-open').click(); await w(page, 600);
  ok((await page.getByTestId('sch-calfeed-box').innerText()).includes('端末のカレンダーに出す'), 'H 小窓の題は「端末のカレンダーに出す」');
  const tg = await page.evaluate(() => ['apple', 'google'].map(k => document.querySelector(`[data-testid="calfeed-target-${k}"]`).innerText.trim()));
  ok(tg[0] === 'iPhone・iPad・Mac' && tg[1] === 'Google・Android', `H 入れ先は「iPhone・iPad・Mac」「Google・Android」(${tg.join(' / ')})`);
  await page.getByTestId('calfeed-target-google').click(); await w(page, 200);
  const state = () => page.evaluate(() => ({ rows: [...document.querySelectorAll('[data-testid="calfeed-parts"] > [data-testid^="calfeed-part-"]')].map(r => ({ id: r.getAttribute('data-testid').replace('calfeed-part-', ''), done: r.getAttribute('data-done'), next: r.getAttribute('data-next'), t: r.querySelector('a').innerText.trim() })), n: document.querySelector('[data-testid="calfeed-done-n"]').innerText.trim(), tgt: document.querySelector('[data-testid="calfeed-parts"]').getAttribute('data-target') }));
  let s0 = await state();
  ok(s0.rows.length === 7 && s0.rows[6].id === 'task' && s0.n === '0', `H ラベル 6 つ + タスクの 7 行(ラベルに無い色の予定が無ければ「ほかの予定」は出ない) (${s0.rows.length})`);
  ok(s0.rows[0].next === '1' && s0.rows.slice(1).every(r => r.next === '0') && s0.rows.every(r => r.done === '0' && r.t === '入れる'), 'H はじめは いちばん上が「次はこれ」・どれも「入れる」');
  await page.getByTestId(`calfeed-part-${s0.rows[0].id}-add`).click(); await w(page, 300);
  let s1 = await state();
  ok(s1.rows[0].done === '1' && s1.rows[0].t === '済み' && s1.rows[1].next === '1' && s1.rows[0].next === '0' && s1.n === '1', `H 押すと「済み」になり、次の行が「次はこれ」(済み ${s1.n} 個)`);
  ok(await vis(page, 'calfeed-unmark'), 'H 「済み」の印を消す が出る');
  await page.getByTestId('calfeed-target-apple').click(); await w(page, 200);
  let s2 = await state(); ok(s2.tgt === 'apple' && s2.n === '0' && s2.rows[0].next === '1', 'H 入れ先を替えると 印は別(iPhone・iPad・Mac はまだ 0 個)');
  const saved = await page.evaluate(() => localStorage.getItem('tsumugiCalAdded') || '');
  ok(saved.length > 2 && !/feed\.invalid|KEY1|https?:/.test(saved), 'H 端末に控えるのは印だけ(URL そのものは控えない)');
  await page.getByTestId('sch-calfeed-close').click(); await w(page, 300); await page.getByTestId('sch-calfeed-open').click(); await w(page, 600);
  await page.getByTestId('calfeed-target-google').click(); await w(page, 200);
  let s3 = await state(); ok(s3.n === '1' && s3.rows[0].done === '1', 'H 閉じて開き直しても 印は残る(この端末)');
  await page.getByTestId('calfeed-unmark').click(); await w(page, 300);
  let s4 = await state(); ok(s4.n === '0' && s4.rows[0].next === '1' && !(await vis(page, 'calfeed-unmark')), 'H 「済み」の印を消す → 0 個に戻る');
  await page.getByTestId('calfeed-part-task-copy').click(); await w(page, 400);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  ok(clip.endsWith('/aZGVtb19hZG0.task.ics') && (await page.getByTestId('calfeed-msg').innerText()).includes('コピーしました'), 'H 行の「コピー」で その行の URL がコピーされる');
  const hint = await page.getByTestId('calfeed-card').innerText();
  ok(!/スマホのカレンダー/.test(hint), 'H カードの中に「スマホのカレンダー」の言い方は残っていない');
  await page.getByTestId('calfeed-stop').click(); await w(page, 300);
  ok((await page.getByTestId('calfeed-ask').innerText()).includes('端末のカレンダーに出すのをやめます'), 'H 確かめの小窓も「端末のカレンダーに出すのをやめます」');
  await page.getByTestId('calfeed-ask-cancel').click(); await w(page, 200);
  ok(st.calls.every(c => c.action === 'status'), 'H ここまでで サーバーへは「見る」だけ(作り直し・やめるは送っていない)');
  await shot(page, 'calfeed744_pc.png'); await ctx.close(); }

// ===== I Android: 入れ先のはじめは Google・Android / スマホの見え方 =====
{ const { ctx, page } = await mk(devices['Pixel 5']); const st = { on: true, key: KEY }; await mock(page, st);
  await setRec(page, ADM); await open(page, { view: 'settings' }); await setRec(page, ADM); await w(page, 400);
  await page.locator('[data-testid="settings-tabs"] button', { hasText: 'システム' }).first().click(); await w(page, 900);
  await page.getByTestId('calfeed-card').scrollIntoViewIfNeeded();
  ok((await page.getByTestId('calfeed-target-google').getAttribute('aria-pressed')) === 'true', 'I Android では 入れ先のはじめが Google・Android');
  const m = await page.evaluate(() => { const c = document.querySelector('[data-testid="calfeed-card"]'); const over = [...c.querySelectorAll('*')].filter(e => { const x = e.getBoundingClientRect(); return x.width > 0 && (x.right > window.innerWidth + 1 || x.left < -1); }).length; const hs = [...c.querySelectorAll('[data-testid^="calfeed-target-"], [data-testid^="calfeed-part-"] a, [data-testid^="calfeed-part-"] button, [data-testid="calfeed-more-toggle"]')].map(e => Math.round(e.getBoundingClientRect().height)); return { over, min: Math.min(...hs), sw: document.documentElement.scrollWidth, iw: window.innerWidth }; });
  ok(m.over === 0 && m.sw <= m.iw + 1 && m.min >= 44, `I スマホ: はみ出さない・押す所は 44px 以上 (はみ出し ${m.over}・最小 ${m.min})`);
  await page.getByTestId('calfeed-parts').scrollIntoViewIfNeeded(); await shot(page, 'calfeed744_phone.png'); await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
