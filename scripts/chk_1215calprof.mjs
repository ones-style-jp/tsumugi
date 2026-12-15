// 2026-12-15 trial755: 端末のカレンダーに出す → iPhone・iPad・Mac は「まとめて入れる」(構成プロファイル .mobileconfig)
//   実行: node chk/chk_1215calprof.mjs [port]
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

for (const [vp, name] of [[{ width: 1366, height: 900 }, 'PC'], [devices['iPhone 13'], 'iPhone']]) {
  const { ctx, page } = await mk(vp); const st = { on: true, key: KEY }; await mock(page, st);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.scheduleColorLabels = []; d.scheduleEvents = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.removeItem('tsumugiCalAdded'); localStorage.removeItem('tsumugiCalTarget'); });
  if (name === 'PC') { await setRec(page, ADM); await open(page, { view: 'schedule' }); await setRec(page, ADM); }
  else { await setRec(page, ADM); await open(page, { view: 'settings' }); await setRec(page, ADM); await w(page, 400); } // スマホは 各種設定 → システム から
  await page.evaluate(() => document.addEventListener('click', (e) => { const a = e.target && e.target.closest && e.target.closest('a[data-testid$="-add"]'); if (a) e.preventDefault(); }, true)); // 行き先へは飛ばない
  if (name === 'PC') { await page.getByTestId('sch-calfeed-open').click(); await w(page, 700); }
  else { await page.locator('[data-testid="settings-tabs"] button', { hasText: 'システム' }).first().click(); await w(page, 900); await page.getByTestId('calfeed-card').scrollIntoViewIfNeeded(); }
  await page.getByTestId('calfeed-target-apple').click(); await w(page, 200);
  ok(await vis(page, 'calfeed-profile-add'), `${name} iPhone・iPad・Mac に「まとめて入れる」`);
  const href = await page.getByTestId('calfeed-profile-add').getAttribute('href');
  ok(href === `https://feed.invalid/cal/store_demo/ADM${KEY}/aZGVtb19hZG0.mobileconfig`, `${name} 管理者は管理者用のプロファイル`);
  const rowsN = await page.locator('[data-testid="calfeed-parts"] > [data-testid^="calfeed-part-"]').count();
  ok(new RegExp(`（${rowsN} 個）`).test(await page.getByTestId('calfeed-profile-add').innerText()), `${name} 個数が下の色分けの行と同じ(${rowsN})`);
  await page.getByTestId('calfeed-profile-add').click(); await w(page, 300);
  const done = await page.evaluate(() => [...document.querySelectorAll('[data-testid="calfeed-parts"] > [data-testid^="calfeed-part-"]')].map(r => r.getAttribute('data-done')));
  ok(done.length > 0 && done.every(x => x === '1'), `${name} 押すと 全部の行に「済み」`);
  const bb = await page.getByTestId('calfeed-profile-add').boundingBox(); const vw = page.viewportSize().width;
  ok(!!bb && bb.height >= 44 && bb.x + bb.width <= vw, `${name} ボタンは 44px 以上・画面に収まる`);
  await page.getByTestId('calfeed-target-google').click(); await w(page, 200);
  ok((await page.getByTestId('calfeed-profile').count()) === 0, `${name} Google・Android には出さない`);
  if (process.env.TSU_SHOT) { await page.getByTestId('calfeed-target-apple').click(); await w(page, 200); await page.getByTestId('calfeed-profile').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.TSU_SHOT + name + '.png' }); }
  await ctx.close();
}
await b.close();
console.log(fails ? `${fails} FAIL / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
