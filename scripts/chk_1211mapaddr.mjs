// 2026-12-11(本部の依頼・送迎表のナビ): 事業所の住所に建物名・階(「◯◯ガーデン1階」)が付いていると Google マップが
//   「該当する場所がありません」になる店舗があった。地図(ナビ・地図のリンク・経路の計算)に渡す住所は番地までにする。
//   画面に出す住所(建物名・部屋番号つき)は変えない。
//   実行: node scripts/chk_1211mapaddr.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const now = new Date(); const mon = new Date(now); mon.setDate(now.getDate() + (now.getDay() === 0 ? -6 : 1 - now.getDay())); mon.setHours(0, 0, 0, 0); const key = `${iso(mon)}_AM`;
async function start(prep, vp) {
  const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  const posts = [];
  await page.route('**/api/route-plan', async (route) => { const rq = route.request(); if (rq.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) }); let bd = {}; try { bd = JSON.parse(rq.postData() || '{}'); } catch { /* 読めない */ } posts.push(bd); const n = (bd.stops || []).length; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order: (bd.stops || []).map((_, i) => i), legSeconds: Array.from({ length: n + 1 }, () => 300), originCoord: null, stopCoords: [] }) }); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  const ids = await page.evaluate(([key, prep]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [], address: '東京都葛飾区見本1-2-3', addressBuilding: '見本ガーデン1階' };
    const ps = (d.patients || []).filter(p => p.status === '利用中').slice(0, 3);
    ps[0].address = '見本4-5-6 見本ハイツ201'; ps[0].addressBuilding = '見本ハイツ'; ps[0].addressRoom = '201';
    ps[1].address = '東京都葛飾区見本７－８－９－３０１'; ps[1].addressBuilding = ''; ps[1].addressRoom = '';
    ps[2].address = '葛飾区見本二丁目10番11号'; ps[2].addressBuilding = '見本コーポ'; ps[2].addressRoom = '';
    d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'car1', name: '1号車', type: '' }]; d.transportPlans = {};
    const dow = new Date(key.slice(0, 10) + 'T00:00:00').getDay(); ps.forEach((p) => { p.schedule = undefined; p.scheduleHistory = undefined; p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.pickupMinutes = 2; p.pickupType = 'fixed'; p.pickupTimes = ['', '', '', '', '', '', '']; p.pickupTimes[dow] = '8:30'; });
    d.transportPlans[key] = { cars: { car1: ps.map((p, i) => ({ pid: p.id, t: `8:${30 + i * 5}`, mark: false })) }, walkers: [], others: [], un: [], memo: '', driver: { car1: '' }, _savedAt: Date.now() };
    (new Function('d', prep || ''))(d); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now())); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: key.slice(0, 10), ampm: 'AM', t: Date.now() })); return ps.map(p => p.id); }, [key, prep]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  return { page, ids, posts }; }
const q = (u) => { const p = new URL(u).searchParams; return { origin: p.get('origin'), destination: p.get('destination'), waypoints: p.get('waypoints'), query: p.get('query') }; };
const WANT = '東京都葛飾区見本4-5-6|東京都葛飾区見本7-8-9|東京都葛飾区見本二丁目10番11号';
// ① PC: 車の見出しのナビ
{ const { page, posts } = await start('');
  await page.getByTestId(`tp-navi-${iso(mon)}-AM-car1`).click(); await page.waitForTimeout(400);
  const u = (await page.evaluate(() => window.__opened))[0] || ''; const g = u ? q(u) : {};
  r.navi_opened = /google\.com\/maps\/dir/.test(u);
  r.navi_origin_no_building = g.origin === '東京都葛飾区見本1-2-3' && g.destination === '東京都葛飾区見本1-2-3';
  r.navi_stops_no_building = g.waypoints === WANT;
  // 経路の計算に渡す住所(画面を開いただけで出る目安の問い合わせ・あれば)
  r.route_origin_no_building = posts.every(p => p.origin === '東京都葛飾区見本1-2-3' && (!p.destination || !/ガーデン|階/.test(p.destination)));
  r.route_stops_no_building = posts.every(p => (p.stops || []).every(s => !/ハイツ|コーポ|ガーデン|301|201/.test(s)));
  console.log('route posts', posts.length, JSON.stringify(posts.slice(0, 2)));
  await page.context().close(); }
// ② 事業所の住所の欄そのものに建物名・階が入っている場合(建物名の欄は空)
{ const { page } = await start("d.systemSettings.facilityInfo.address = '東京都葛飾区見本１－２－３　見本ガーデン１階'; d.systemSettings.facilityInfo.addressBuilding = '';");
  await page.getByTestId(`tp-navi-${iso(mon)}-AM-car1`).click(); await page.waitForTimeout(400);
  const u = (await page.evaluate(() => window.__opened))[0] || ''; const g = u ? q(u) : {};
  r.navi_origin_cut_inline = g.origin === '東京都葛飾区見本1-2-3' && g.destination === '東京都葛飾区見本1-2-3';
  await page.context().close(); }
// ③ スマホ: その日の一覧の住所のリンク(地図)は番地まで・画面の文字は建物名つきのまま
{ const { page, ids } = await start('', { width: 390, height: 844 });
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="google.com/maps/search"]')].map(a => ({ href: a.href, text: a.textContent })));
  console.log('phone links', links.length, JSON.stringify(links.slice(0, 3).map(l => ({ q: decodeURIComponent(l.href.split('query=')[1] || ''), text: l.text }))));
  const qs = links.map(l => q(l.href).query);
  r.phone_links_found = links.length >= 3;
  r.phone_links_no_building = qs.length > 0 && qs.every(x => !/ハイツ|コーポ|301|201/.test(x || ''));
  r.phone_links_full = qs.includes('東京都葛飾区見本4-5-6') && qs.includes('東京都葛飾区見本7-8-9') && qs.includes('東京都葛飾区見本二丁目10番11号');
  r.phone_text_keeps_building = links.some(l => /見本ハイツ/.test(l.text));
  // 車ごとのナビ(スマホ)
  const nv = page.getByTestId(`tp-navi-day-${iso(mon)}-AM-car1`);
  if (await nv.count()) { await nv.first().click(); await page.waitForTimeout(400); const u = (await page.evaluate(() => window.__opened))[0] || ''; const g = u ? q(u) : {}; r.phone_navi = g.origin === '東京都葛飾区見本1-2-3' && g.waypoints === WANT; }
  else r.phone_navi = false;
  void ids; await page.context().close(); }
console.log(r, Object.values(r).every(Boolean) ? 'PASS' : 'FAIL'); await b.close(); process.exit(Object.values(r).every(Boolean) ? 0 : 1);
