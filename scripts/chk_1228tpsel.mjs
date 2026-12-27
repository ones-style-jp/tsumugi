// 2026-12-28 trial838(本部「送迎表で 利用者を長押ししたら、複数の方をまとめて選べると、車が変わったときの移動が楽」)
//   1 名前を 長く押して その場で離す → 「まとめて選ぶ」が始まる(小窓は開かない)
//   2 選んでいる間は 名前を押すと 選ぶ / 外す(小窓は開かない)・行に色と枠
//   3 下の帯の行き先(車)を押す → 選んだ方が 並びのまま その車へ・時間はそのまま・帯が消える
//   4 選んだ方の 1 人をつかんで ほかの車へ動かす → 全員動く
//   5 ふつうに押す(短く)と 今までどおり 小窓が開く(選ぶ状態にならない)
//   6 別の時間帯の方は 一緒に選べない・「選択をやめる」/ Esc でやめる・徒歩へもまとめて
//   実行: node chk/chk_1228tpsel.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = () => page.evaluate(() => {
  const p2 = (n) => String(n).padStart(2, '0'); const t = new Date(); const dw = t.getDay(); const mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((dw + 6) % 7) + (dw === 0 ? 7 : 0));
  const iso = `${mon.getFullYear()}-${p2(mon.getMonth() + 1)}-${p2(mon.getDate())}`;
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate).slice(0, 5);
  ps.forEach((p, i) => { p.scheduleAmPm = ['', i < 4 ? 'AM' : 'PM', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
  (d.patients || []).forEach(p => { if (!ps.includes(p)) p.scheduleAmPm = ['', '', '', '', '', '', '']; });
  d.holidays = []; d.transportPlans = {};
  d.transportPlans[`${iso}_AM`] = { cars: { car1: [{ pid: ps[0].id, t: '8:30', mark: false }, { pid: ps[1].id, t: '8:40', mark: false }, { pid: ps[2].id, t: '8:45', mark: false }], car2: [{ pid: ps[3].id, t: '8:50', mark: false }] }, walkers: [], others: [], un: [], memo: '', driver: { car1: '', car2: '' }, _savedAt: Date.now() };
  d.transportPlans[`${iso}_PM`] = { cars: { car1: [{ pid: ps[4].id, t: '13:05', mark: false }], car2: [] }, walkers: [], others: [], un: [], memo: '', driver: { car1: '', car2: '' }, _savedAt: Date.now() };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, t: Date.now(), ampm: 'AM' }));
  return { iso, ids: ps.map(p => p.id) };
});
const open = async () => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const info = await seed(); await open(); const [A, B, C, D, E] = info.ids; const iso = info.iso;
const nameOf = (pid, sl) => page.locator(`[data-tprow][data-tpiso="${iso}"][data-tpslot="${sl || 'AM'}"][data-tppid="${pid}"] [data-tpdrag]`).first();
const zone = (z, sl) => page.locator(`[data-tpdrop="${z}"][data-tpiso="${iso}"][data-tpslot="${sl || 'AM'}"]`).first();
const list = (z, sl) => zone(z, sl).locator('[data-tprow]').evaluateAll(els => els.map(e => Number(e.getAttribute('data-tppid'))));
const timeOf = (pid) => page.locator(`[data-tprow][data-tpiso="${iso}"][data-tpslot="AM"][data-tppid="${pid}"] input[data-testid="tp-time-${pid}"]`).first().inputValue();
const center = async (loc) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); const bx = await loc.boundingBox(); return { x: bx.x + Math.min(bx.width / 2, 30), y: bx.y + bx.height / 2 }; };
const hold = async (loc, ms) => { const c = await center(loc); await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await page.waitForTimeout(450); };
const bar = page.locator('[data-testid="tp-sel-bar"]'); const nSel = async () => (await bar.count()) ? (await page.locator('[data-testid="tp-sel-n"]').innerText()).replace(/\s+/g, '') : '';
const popOpen = async () => (await page.locator('body > div', { hasText: /乗車時間|乗る場所|場所・乗車時間/ }).count()) > 0 && (await page.getByText(/月間スケジュールへ移動/).count()) > 0;
const closePop = async () => { await page.keyboard.press('Escape').catch(() => {}); await page.locator('button:visible', { hasText: /^(閉じる|キャンセル|×|✕)$/ }).last().click({ timeout: 600 }).catch(() => {}); await page.waitForTimeout(300); };

R((await list('car1')).join() === [A, B, C].join() && (await list('car2')).join() === [D].join(), '0 初めの並び(1号車 3 名・2号車 1 名)', { car1: await list('car1'), car2: await list('car2') });
// 5 ふつうに押す(短く)→ 今までどおり(選ぶ状態にならない)
await nameOf(A).click(); await page.waitForTimeout(500);
const pop5 = await page.getByText(/月間スケジュールへ移動/).count();
R((await bar.count()) === 0 && pop5 > 0, '5 短く押すと 今までどおり 小窓が開く(選ぶ状態にならない)', { bar: await bar.count(), pop: pop5 });
await closePop();
// 1 長く押して離す
const popBefore = await page.getByText(/月間スケジュールへ移動/).count();
await hold(nameOf(A), 750);
R((await bar.count()) === 1 && /^1名を選択中/.test(await nSel()) && (await page.getByText(/月間スケジュールへ移動/).count()) === popBefore, '1 長く押して その場で離す → 「1名を選択中」(小窓は開かない)', await nSel());
// 2 選んでいる間は 押すと 選ぶ / 外す
await nameOf(B).click(); await page.waitForTimeout(350);
const st = await page.locator(`[data-tpdrop="car1"] [data-tprow][data-tpiso="${iso}"][data-tpslot="AM"][data-tppid="${B}"]`).first().evaluate(el => { const cs = getComputedStyle(el); return { o: cs.outlineStyle, w: cs.outlineWidth, bg: cs.backgroundColor }; });
R(/^2名を選択中/.test(await nSel()) && (await page.getByText(/月間スケジュールへ移動/).count()) === popBefore && st.o === 'solid' && st.w === '2px' && st.bg === 'rgb(255, 237, 213)', '2 名前を押すと 選ぶ(小窓は開かない)・行に色と枠', { n: await nSel(), st });
await nameOf(C).click(); await page.waitForTimeout(300); const n3 = await nSel(); await nameOf(C).click(); await page.waitForTimeout(300);
R(/^3名/.test(n3) && /^2名を選択中/.test(await nSel()), '2 もう一度押すと 外れる(3 名 → 2 名)', { n3, now: await nSel() });
// 6 別の時間帯の方は 一緒に選べない
await nameOf(E, 'PM').click(); await page.waitForTimeout(400);
R(/^2名を選択中/.test(await nSel()), '6 別の時間帯の方を押しても 選択は変わらない(知らせだけ)', await nSel());
// 3 行き先を押す
await page.locator('[data-testid="tp-sel-to-car2"]').click(); await page.waitForTimeout(700);
R((await list('car1')).join() === [C].join() && (await list('car2')).join() === [D, A, B].join() && (await bar.count()) === 0, '3 「2号車」を押す → 選んだ 2 名が 並びのまま 2号車へ・帯が消える', { car1: await list('car1'), car2: await list('car2') });
R((await timeOf(A)) === '8:30' && (await timeOf(B)) === '8:40', '3 時間は そのまま', [await timeOf(A), await timeOf(B)]);
// 4 選んだ方の 1 人をつかんで動かす → 全員
await hold(nameOf(A), 750); await nameOf(B).click(); await page.waitForTimeout(300);
{ const from = await center(nameOf(A)); const toBox = await nameOf(C).boundingBox(); const to = { x: toBox.x + 20, y: toBox.y + toBox.height + 18 };
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.waitForTimeout(350);
  for (let i = 1; i <= 12; i++) { await page.mouse.move(from.x + (to.x - from.x) * i / 12, from.y + (to.y - from.y) * i / 12); await page.waitForTimeout(40); }
  const ghost = await page.locator('body > div', { hasText: '青い線の位置に入ります' }).last().innerText().catch(() => '');
  await page.waitForTimeout(150); await page.mouse.up(); await page.waitForTimeout(700);
  R(/ほか1名/.test(ghost), '4 つかんでいる札に「ほか1名」', ghost.slice(0, 40));
  R((await list('car1')).join() === [C, A, B].join() && (await list('car2')).join() === [D].join() && (await bar.count()) === 0, '4 選んだ方の 1 人をつかんで 1号車へ → 2 名とも動く・選択は終わる', { car1: await list('car1'), car2: await list('car2') }); }
// 6 徒歩へまとめて / やめる / Esc
await hold(nameOf(A), 750); await nameOf(C).click(); await page.waitForTimeout(300);
await page.locator('[data-testid="tp-sel-to-walk"]').click(); await page.waitForTimeout(700);
R((await list('car1')).join() === [B].join() && (await list('walk')).join() === [C, A].join(), '6 「徒歩」へ まとめて(表の並びのまま)', { car1: await list('car1'), walk: await list('walk') });
await hold(nameOf(B), 750); const on1 = await bar.count(); await page.locator('[data-testid="tp-sel-cancel"]').click(); await page.waitForTimeout(300); const off1 = await bar.count();
await hold(nameOf(B), 750); const on2 = await bar.count(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
R(on1 === 1 && off1 === 0 && on2 === 1 && (await bar.count()) === 0 && (await list('car1')).join() === [B].join(), '6 「選択をやめる」/ Esc で やめる(動かさない)', { on1, off1, on2, off2: await bar.count() });
// 保存されている(再読み込みしても 同じ)
await page.waitForTimeout(1500); await page.evaluate((iso) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, t: Date.now(), ampm: 'AM' })), iso); await open();
R((await list('car1')).join() === [B].join() && (await list('car2')).join() === [D].join() && (await list('walk')).join() === [C, A].join(), '7 再読み込みしても 同じ並び(保存されている)', { car1: await list('car1'), car2: await list('car2'), walk: await list('walk') });
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
