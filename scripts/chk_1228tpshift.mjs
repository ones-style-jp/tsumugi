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
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate).slice(0, 7);
  ps.forEach((p, i) => { p.scheduleAmPm = ['', i < 4 ? 'AM' : 'PM', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
  (d.patients || []).forEach(p => { if (!ps.includes(p)) p.scheduleAmPm = ['', '', '', '', '', '', '']; });
  d.holidays = []; d.transportPlans = {};
  d.transportPlans[`${iso}_AM`] = { cars: { car1: [{ pid: ps[0].id, t: '8:30', mark: false }, { pid: ps[1].id, t: '8:40', mark: false }, { pid: ps[2].id, t: '8:45', mark: false }], car2: [{ pid: ps[3].id, t: '8:50', mark: false }] }, walkers: [], others: [], un: [], memo: '', driver: { car1: '', car2: '' }, _savedAt: Date.now() };
  d.transportPlans[`${iso}_PM`] = { cars: { car1: [{ pid: ps[4].id, t: '13:05', mark: false }, { pid: ps[5].id, t: '13:10', mark: false }], car2: [{ pid: ps[6].id, t: '13:15', mark: false }] }, walkers: [], others: [], un: [], memo: '', driver: { car1: '', car2: '' }, _savedAt: Date.now() };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, t: Date.now(), ampm: 'AM' }));
  return { iso, ids: ps.map(p => p.id) };
});
const open = async () => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const info = await seed(); await open(); const [A, B, C, D, E, F, G] = info.ids; const iso = info.iso;
const nameOf = (pid, sl) => page.locator(`[data-tprow][data-tpiso="${iso}"][data-tpslot="${sl || 'AM'}"][data-tppid="${pid}"] [data-tpdrag]`).first();
const zone = (z, sl) => page.locator(`[data-tpdrop="${z}"][data-tpiso="${iso}"][data-tpslot="${sl || 'AM'}"]`).first();
const list = (z, sl) => zone(z, sl).locator('[data-tprow]').evaluateAll(els => els.map(e => Number(e.getAttribute('data-tppid'))));
const timeOf = (pid) => page.locator(`[data-tprow][data-tpiso="${iso}"][data-tpslot="AM"][data-tppid="${pid}"] input[data-testid="tp-time-${pid}"]`).first().inputValue();
const center = async (loc) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); const bx = await loc.boundingBox(); return { x: bx.x + Math.min(bx.width / 2, 30), y: bx.y + bx.height / 2 }; };
const hold = async (loc, ms) => { const c = await center(loc); await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await page.waitForTimeout(450); };
const bar = page.locator('[data-testid="tp-sel-bar"]'); const nSel = async () => (await bar.count()) ? (await page.locator('[data-testid="tp-sel-n"]').innerText()).replace(/\s+/g, '') : '';
const popOpen = async () => (await page.locator('body > div', { hasText: /乗車時間|乗る場所|場所・乗車時間/ }).count()) > 0 && (await page.getByText(/月間スケジュールへ移動/).count()) > 0;
const closePop = async () => { await page.keyboard.press('Escape').catch(() => {}); await page.locator('button:visible', { hasText: /^(閉じる|キャンセル|×|✕)$/ }).last().click({ timeout: 600 }).catch(() => {}); await page.waitForTimeout(300); };

// 2026-12-28(本部「午後の方を長押しすると 画面がずれる」): つかむと 上の段(午前)に「徒歩・その他・未割当」の枠が出て 午後が押し下げられていた
//   1 午後の名前を つかんだとき、名前の位置が動かない  2 動かさずに離したあとも 動かない  3 長く押して離す(まとめて選ぶ)でも 動かない
//   4 つかんで 別の車へ動かして離したとき、離した先の車の枠の位置が 動かない  5 午前の名前でも 動かない
//   実行: node chk/chk_1228tpshift.mjs 4175   (--expect-shift = 直す前の版で ずれることを確かめる)
const EXPECT_SHIFT = process.argv.includes('--expect-shift');
const topOf = async (loc) => (await loc.boundingBox()).y;
const zonesShown = () => page.locator(`[data-tpdrop="walk"][data-tpiso="${iso}"][data-tpslot="AM"]`).count();
await nameOf(E, 'PM').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
{ const loc = nameOf(E, 'PM'); const y0 = await topOf(loc); const c = await center(loc); const z0 = await zonesShown();
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(320);
  const z1 = await zonesShown(); const y1 = await topOf(loc);
  await page.mouse.up(); await page.waitForTimeout(450); const y2 = await topOf(loc);
  if (EXPECT_SHIFT) { R(z0 === 0 && z1 === 1 && Math.abs(y1 - y0) > 20, '(直す前の版) つかむと 午前に枠が出て、午後の名前が ずれる', { y0, y1, y2 }); console.log(`\nOK ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0); }
  R(z0 === 0 && z1 === 1, '0 つかんでいる間だけ 午前に「徒歩」の枠が出る(ずれの元)', { z0, z1 });
  R(Math.abs(y1 - y0) <= 1.5, '1 午後の名前を つかんだとき、名前の位置が動かない', { y0, y1 });
  R(Math.abs(y2 - y0) <= 1.5 && (await zonesShown()) === 0, '2 動かさずに離したあとも 動かない', { y0, y2 }); }
await page.keyboard.press('Escape'); await page.locator('button:visible', { hasText: /^(閉じる|キャンセル|×|✕)$/ }).last().click({ timeout: 500 }).catch(() => {}); await page.waitForTimeout(300);
{ const loc = nameOf(F, 'PM'); await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); const y0 = await topOf(loc); const c = await center(loc);
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(750); const y1 = await topOf(loc); await page.mouse.up(); await page.waitForTimeout(450); const y2 = await topOf(loc);
  const sel = await page.locator('[data-testid="tp-sel-bar"]').count();
  R(Math.abs(y1 - y0) <= 1.5 && Math.abs(y2 - y0) <= 1.5, '3 長く押して離す(まとめて選ぶ)でも 動かない', { y0, y1, y2, sel });
  if (sel) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  else { await page.keyboard.press('Escape'); await page.locator('button:visible', { hasText: /^(閉じる|キャンセル|×|✕)$/ }).last().click({ timeout: 500 }).catch(() => {}); await page.waitForTimeout(300); } } // まとめて選ぶ が無い版(安定版)は 名前の小窓が出る → 閉じる
{ const from = nameOf(E, 'PM'); await from.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); const c = await center(from); const dst = zone('car2', 'PM'); const gRow = nameOf(G, 'PM'); await page.evaluate(() => { const sc = document.scrollingElement; const all = [...document.querySelectorAll('*')].filter(n => { const cs = getComputedStyle(n); return /(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 2; }); [sc, ...all].forEach(n => { try { n.scrollTop = n.scrollTop + 160; } catch {} }); }); await page.waitForTimeout(300); const gb = await gRow.boundingBox(); Object.assign(c, await center(from));
  const to = { x: gb.x + 20, y: gb.y + gb.height + 16 };
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(320);
  for (let i = 1; i <= 10; i++) { await page.mouse.move(c.x + (to.x - c.x) * i / 10, c.y + (to.y - c.y) * i / 10); await page.waitForTimeout(40); }
  await page.waitForTimeout(150); const z0 = await topOf(dst); await page.mouse.up(); await page.waitForTimeout(700); const z1 = await topOf(dst);
  R((await list('car2', 'PM')).join() === [G, E].join() && (await list('car1', 'PM')).join() === [F].join(), '4 つかんで 別の車へ動かせる(今までどおり)', { car1: await list('car1', 'PM'), car2: await list('car2', 'PM') });
  R(Math.abs(z1 - z0) <= 1.5, '4 離したとき、離した先の車の枠の位置が 動かない', { z0, z1 }); }
{ const loc = nameOf(D); await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); const y0 = await topOf(loc); const c = await center(loc);
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(320); const y1 = await topOf(loc); await page.mouse.up(); await page.waitForTimeout(450); const y2 = await topOf(loc);
  R(Math.abs(y1 - y0) <= 1.5 && Math.abs(y2 - y0) <= 1.5, '5 午前の名前でも 動かない', { y0, y1, y2 }); }
// 6・7 未割当の名前を つかんだとき: 上に「徒歩・その他」の枠が出る。名前は その場に留めるが、その時間帯の車が 上の帯の下に隠れるところまでは 動かさない
await page.evaluate(([iso, D, G, E, F]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const am = d.transportPlans[`${iso}_AM`], pm = d.transportPlans[`${iso}_PM`];
  am.cars.car2 = []; am.un = [{ pid: D, t: '', mark: false }]; am.walkers = []; am.others = []; am._savedAt = Date.now();
  pm.cars.car1 = [{ pid: F, t: '13:10', mark: false }]; pm.cars.car2 = [{ pid: E, t: '13:05', mark: false }]; pm.un = [{ pid: G, t: '', mark: false }]; pm.walkers = []; pm.others = []; pm._savedAt = Date.now();
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, t: Date.now(), ampm: 'AM' })); }, [iso, D, G, E, F]);
await open();
const bandBottom = () => page.evaluate(() => { const st = document.querySelector('[data-tpstick]'); return st ? st.getBoundingClientRect().bottom : 0; });
const scrollAll = (dy) => page.evaluate((dy) => { const all = [...document.querySelectorAll('*')].filter(n => { const cs = getComputedStyle(n); return /(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 2; }); [document.scrollingElement, ...all].forEach(n => { try { n.scrollTop = dy; } catch {} }); }, dy);
{ await scrollAll(0); await page.waitForTimeout(300); const loc = zone('un').locator('[data-tpdrag]').first(); const y0 = await topOf(loc); const c0 = await topOf(zone('car1')); const bb = await bandBottom(); const bx = await loc.boundingBox();
  await page.mouse.move(bx.x + 20, bx.y + bx.height / 2); await page.mouse.down(); await page.waitForTimeout(320); const y1 = await topOf(loc); const c1 = await topOf(zone('car1')); const w1 = await zonesShown();
  await page.mouse.up(); await page.waitForTimeout(450); const y2 = await topOf(loc); const c2 = await topOf(zone('car1'));
  R(w1 === 1 && c1 >= Math.min(c0, bb) - 1.5, '6 いちばん上の 未割当の名前を つかんでも、車は 上の帯の下に隠れない', { y0, y1, c0, c1, bb });
  R(Math.abs(y2 - y0) <= 1.5 && Math.abs(c2 - c0) <= 1.5, '6 離すと 元の位置に戻る', { y0, y2, c0, c2 }); }
await page.keyboard.press('Escape'); await page.locator('button:visible', { hasText: /^(閉じる|キャンセル|×|✕)$/ }).last().click({ timeout: 500 }).catch(() => {}); await page.waitForTimeout(300);
{ const loc = zone('un', 'PM').locator('[data-tpdrag]').first(); await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); const y0 = await topOf(loc); const c0 = await topOf(zone('car1', 'PM')); const bb = await bandBottom(); const bx = await loc.boundingBox();
  await page.mouse.move(bx.x + 20, bx.y + bx.height / 2); await page.mouse.down(); await page.waitForTimeout(320); const y1 = await topOf(loc); const c1 = await topOf(zone('car1', 'PM')); const wPm = await page.locator(`[data-tpdrop="walk"][data-tpiso="${iso}"][data-tpslot="PM"]`).count();
  await page.mouse.up(); await page.waitForTimeout(450); const y2 = await topOf(loc);
  const room = c0 - bb; // 午後の車と 上の帯の間に 余裕があれば 名前は動かない
  R(wPm === 1 && c1 >= Math.min(c0, bb) - 1.5 && (room < 230 || Math.abs(y1 - y0) <= 1.5), '7 午後の 未割当の名前を つかんでも 名前は動かない(午後の車も 見えたまま)', { y0, y1, c0, c1, bb, room });
  R(Math.abs(y2 - y0) <= 1.5, '7 離したあとも 動かない', { y0, y2 }); }
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
