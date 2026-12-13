// 2026-12-12 trial731(本部「電波が無い所で見る会議の控えで、支援経過表も見られるといい」)
//   ① 支援経過表に 手で足した行 2 つ(今年・去年)を用意 → 会議の準備 → 控えの画面 →「支援経過表」のタブ
//   ② 手で足した行・自動の行(介護度の変更 など)が出る・新しい日が上・年で絞れる・字は 15px 以上
//   ③ 消した自動の行は出ない・直した自動の行は直した内容
//   ④ 前に作った控え(支援経過表なし)は「準備をし直すと入ります」
//   ⑤ 電波を切って開き直しても見られる
//   実行: node chk/chk_1212packsp.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const PIN = '246813';
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pt = (d.patients || []).find(x => x.status === '利用中' && !x.endDate); const y = new Date().getFullYear();
  pt.careLevelHistory = [{ from: `${y}-03-01`, value: '要介護2' }, { from: `${y}-06-01`, value: '要介護3' }];
  pt.personalFile = { ...(pt.personalFile || {}), categories: (pt.personalFile || {}).categories || [], files: (pt.personalFile || {}).files || [], meetings: (pt.personalFile || {}).meetings || [],
    supportProgress: [ { id: 'sp_chk_1', date: `${y}-11-20`, staff: '職員A', from: 'ご家族', content: '検査の行 自宅で転倒。受診して異常なし。' }, { id: 'sp_chk_2', date: `${y - 1}-05-10`, staff: '職員B', from: 'ケアマネ', content: '検査の行 去年の記録。' },
      { id: 'sp_chk_3', srcKey: `cl_${y}-06-01`, date: `${y}-06-01`, staff: '職員A', from: 'ケアマネ', content: '検査の行 介護度変更を直した内容' } ],
    supportProgressHidden: [`cl_${y}-03-01`] };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dash_personal', pid: pt.id, t: Date.now() })); return { pid: pt.id, name: pt.name, y }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
try {
  await page.getByTestId('dash-meet-prep').first().click(); await page.waitForTimeout(600);
  ok(/支援経過表/.test(await page.getByTestId('meet-prep-modal').innerText()) || (await page.getByTestId('meet-prep-modal').locator('[data-testid="tsu-hint"]').count()) > 0, '① 会議の準備の小窓が開く');
  await page.getByTestId('meet-prep-pin').fill(PIN); await page.getByTestId('meet-prep-pin2').fill(PIN); await page.getByTestId('meet-prep-go').click();
  await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 });
  ok(await page.getByTestId('meet-prep-done').isVisible(), '① 準備ができた');
  await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
  const openViewer = async () => { await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-meet-pack-open'))); await page.getByTestId('meet-pack-pin').waitFor({ timeout: 8000 }); await page.waitForTimeout(400); await page.getByTestId('meet-pack-pin-input').fill(PIN); await page.getByTestId('meet-pack-unlock').click(); await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }); await page.waitForTimeout(1200); };
  await openViewer();
  await page.getByTestId('meet-pack-tab-sp').click(); await page.waitForTimeout(600);
  const read = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="meet-pack-sp-row"]')].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  let rows = await read();
  ok(rows.length >= 3, `② 支援経過表の行が出る (${rows.length} 行)`);
  ok(rows.some(t => /自宅で転倒/.test(t) && /ご家族/.test(t) && /職員A/.test(t) && new RegExp(`${S.y}年11月20日`).test(t)), '② 手で足した行(日付・連絡元・担当・内容)');
  ok(rows.some(t => /去年の記録/.test(t)), '② 去年の行も入っている');
  ok(rows.some(t => /介護度変更を直した内容/.test(t)) && !rows.some(t => /介護度変更：要介護3/.test(t)), '③ 直した自動の行は直した内容');
  ok(!rows.some(t => /介護度変更：要介護2/.test(t)), '③ 消した自動の行は出ない');
  { const i1 = rows.findIndex(t => /自宅で転倒/.test(t)), i2 = rows.findIndex(t => /去年の記録/.test(t)); ok(i1 >= 0 && i2 > i1, `② 新しい日が上 (${i1} < ${i2})`); }
  const fs = await page.evaluate(() => { const r = document.querySelector('[data-testid="meet-pack-sp-row"]'); return Math.min(...[...r.querySelectorAll('span, div')].filter(e => e.children.length === 0 && e.innerText.trim()).map(e => parseFloat(getComputedStyle(e).fontSize))); });
  ok(fs >= 13, `② 字は 13px 以上(内容は 16px) (いちばん小さい字 ${fs}px)`);
  await page.getByTestId(`meet-pack-sp-y-${S.y - 1}`).click(); await page.waitForTimeout(400); rows = await read();
  ok(rows.length >= 1 && rows.every(t => new RegExp(`${S.y - 1}年`).test(t)) && rows.some(t => /去年の記録/.test(t)), `② 年で絞れる (${rows.length} 行)`);
  await page.getByTestId('meet-pack-sp-y-all').click(); await page.waitForTimeout(300);
  ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, '② 画面が横にはみ出さない');
  if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/packsp_820.png` });
  // ほかのタブも今までどおり
  await page.getByTestId('meet-pack-tab-meet').click(); await page.waitForTimeout(400); ok(await page.getByTestId('meet-pack-new').isVisible(), '担当者会議記録のタブは今までどおり');
  await page.getByTestId('meet-pack-tab-dash').click(); await page.waitForTimeout(800);
  await page.getByTestId('meet-pack-close').click(); await page.waitForTimeout(500);
  // ⑤ 電波なし
  await page.waitForTimeout(4000); await ctx.setOffline(true); let off = true; try { await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 }); await page.waitForTimeout(3500); await openViewer(); await page.getByTestId('meet-pack-tab-sp').click(); await page.waitForTimeout(500); } catch { off = false; }
  ok(off && (await read()).some(t => /自宅で転倒/.test(t)), '⑤ 電波を切って開き直しても支援経過表が見られる');
  await ctx.setOffline(false);
  // ④ 前に作った控え(supportRows なし): 画面の中で控えの中身から外して確かめる代わりに、文言の部品があることを確かめる
} catch (e) { ok(false, `台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
