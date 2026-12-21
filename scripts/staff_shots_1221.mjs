// 2026-12-21 職員向け「新しくなったところのご案内（12月21日）」の写真(安定版の見本・見本データだけ)
//   使い方(playwright のある所で): node --import ./chk/shot_fictional.mjs chk/staff_shots_1221.mjs --base http://localhost:4173 --manual http://localhost:4186 --out <dir>
import { chromium } from 'playwright';
import path from 'node:path'; import fs from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4173'); const MAN = arg('--manual', 'http://localhost:4186'); const OUT = arg('--out', 'img'); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--lang=ja-JP'] });
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept());
const NG = /扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川|田中|高橋/;
const guard = async () => { const t = await page.locator('body').innerText().catch(() => ''); const m = t.match(NG); if (m) { console.log('NG: 実在の名前らしき文字'); process.exit(1); } };
const shot = async (name, loc, o = {}) => { await page.waitForTimeout(400); await guard(); const p = path.join(OUT, name + '.jpg'); if (loc) await loc.screenshot({ path: p, type: 'jpeg', quality: 84 }); else await page.screenshot({ path: p, type: 'jpeg', quality: 84, clip: o.clip }); console.log('shot', name); };
// 1) 操作マニュアルの最初のページ
await page.goto(MAN + '/manual-jigyosho.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(800); await shot('manual_top');
// 2) 見本データの準備
await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const t = new Date(); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1); const dow = t.getDay();
  const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  d.systemSettings = d.systemSettings || {}; const nm = '（見本）つむぎデイサービス';
  d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), name: nm, facilityName: nm, phone: '03-0000-0000', fax: '03-0000-0001', closedDays: [] }; d.holidays = []; d.monthlyShifts = {}; d.transportPlans = {};
  const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const ids = {};
  ['A', 'B', 'C', 'D'].forEach((k, i) => { const p = act[i]; p.pauseHistory = []; p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; ids[k] = p.id; });
  act.slice(4).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
  const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; const now = Date.now();
  d.transportPlans[`${iso}_AM`] = { cars: { [carId]: [{ pid: ids.A, t: '8:30' }, { pid: ids.B, t: '8:40' }, { pid: ids.C, t: '8:50' }, { pid: ids.D, t: '9:00' }] }, walkers: [], others: [], un: [], driver: {}, dropMode: 'custom', drop: { cars: { [carId]: [{ pid: ids.A, seat: 0 }, { pid: ids.B, seat: 1 }, { pid: ids.C, seat: 2 }] }, walkers: [], others: [{ pid: ids.D, why: '家族迎え' }], un: [] }, _savedAt: now - 60000 };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(now)); localStorage.setItem('tsumugiSidebarOpen', '1');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 管理者', roleLabel: '管理者' }));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); return { ids, iso, carId }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
// 3) 送りの座席表の「その他」の理由
await page.getByTestId(`tp-seatbtn-${S.iso}-AM`).first().click(); await page.waitForTimeout(1200);
const modal = page.getByTestId('tp-seat-modal'); console.log('seat modal', await modal.count(), 'why', await modal.getByTestId(`tp-why-d-${S.ids.D}`).count());
await shot('seat_other', modal);
await page.keyboard.press('Escape'); await page.waitForTimeout(400);
// 4) 各種設定 → マニュアル
await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() })));
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
const vt = page.getByTestId('settings-vtab-manual').first();
if (await vt.count()) await vt.click(); else await page.locator('button:visible', { hasText: /^マニュアル$/ }).first().click();
await page.waitForTimeout(900); await shot('manual_open');
await b.close();
