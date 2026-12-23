// 2026-12-19 マニュアル 2章・5章・21章 従業員名簿(trial780)の写真(見本の画面・名前は架空)
//   使い方(buildenv2 で): node --import ./chk/shot_fictional.mjs chk/manual_shots_1219roster.mjs --base http://localhost:4175 --out <R>/public/manual/img
//   ※ 最初の画面(どなたですか？)と「ログイン・PIN」の小窓の中身は 見本では出ないので、テスト店舗の台本(live_1219roster.mjs)で撮る
import { chromium } from 'playwright';
import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4175'); const OUT = arg('--out', 'public/manual/img');
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept());
// ★ trial784: 応援用の PIN は 見本ではサーバーが無いので、画面の中の控えで代わりをする(番号は見本)
await page.addInitScript(() => { const get = () => JSON.parse(sessionStorage.getItem('fakeOuen') || '{}'); const put = (o) => sessionStorage.setItem('fakeOuen', JSON.stringify(o));
  window.__tsumugiE2E = { ouenCtx: { list: async () => get(), issue: async (id, name, until, renew) => { const o = get(); if (!o[id] || renew) o[id] = { pin: '4821', until }; else o[id].until = until; put(o); return { ok: true }; }, revoke: async (id) => { const o = get(); delete o[id]; put(o); return { ok: true }; }, own: () => false, reload: () => {} } }; });
const guard = async () => { const t = await page.locator('body').innerText(); if (/扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川|志田/.test(t)) { console.log('NG: 実在の名前'); process.exit(1); } };
const shot = async (name, clip) => { await guard(); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 82, ...(clip ? { clip } : {}) }); console.log('shot', name); };
const mark = (items) => page.evaluate((items) => { document.querySelectorAll('.tsu-shotmark').forEach(e => e.remove());
  items.forEach(({ sel, n, pos }) => { const el = document.querySelector(sel); if (!el) return; const r = el.getBoundingClientRect();
    const box = document.createElement('div'); box.className = 'tsu-shotmark'; Object.assign(box.style, { position: 'fixed', left: (r.left - 4) + 'px', top: (r.top - 4) + 'px', width: (r.width + 8) + 'px', height: (r.height + 8) + 'px', border: '3px solid #f97316', borderRadius: '8px', zIndex: 2147483646, pointerEvents: 'none' }); document.body.appendChild(box);
    const c = document.createElement('div'); c.className = 'tsu-shotmark'; c.textContent = n; const L = pos === 'right' ? r.right + 6 : r.left - 34; Object.assign(c.style, { position: 'fixed', left: Math.max(2, L) + 'px', top: (r.top + r.height / 2 - 14) + 'px', width: '28px', height: '28px', borderRadius: '14px', background: '#f97316', color: '#fff', fontWeight: 'bold', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2147483647, pointerEvents: 'none' }); document.body.appendChild(c); }); }, items);
const unmark = () => page.evaluate(() => document.querySelectorAll('.tsu-shotmark').forEach(e => e.remove()));
const d0 = new Date(); const T = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;
const d6 = new Date(d0.getTime() + 6 * 86400e3); const T6 = `${d6.getFullYear()}-${String(d6.getMonth() + 1).padStart(2, '0')}-${String(d6.getDate()).padStart(2, '0')}`;
await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate(([T, T6]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings = d.diarySettings || {};
  d.diarySettings.staff = [
    { id: 'stA', role: '管理者', name: '見本 花子', lastName: '見本', firstName: '花子' },
    { id: 'stB', role: '生活相談員', name: '例示 太郎', role2: '介護職員' },
    { id: 'stK', role: '機能訓練指導員', name: '架空 次郎' },
    { id: 'stE', role: '介護職員', name: '見本 良子' },
    { id: 'stD', role: '介護職員', name: '例示 代表', _ouen: true, _from: T, _to: T6 },
    { id: 'stP', role: '看護師', name: '架空 和子', _to: '2026-11-30' },
    { id: 'sH2', role: '介護職員', name: '見本 応援', ampm: 'both', _tempHelp: true, _helpDate: T }];
  d.storeMembers = [{ id: 'm1', name: '見本 花子', roleLabel: '管理者', isAdmin: true, _savedAt: 1 }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '見本 花子', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugiAdminVerified', '1');
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() })); }, [T, T6]);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
await page.getByTestId('settings-vtab-staff').click(); await page.waitForTimeout(900);
// ① 従業員名簿 ② ログイン・PIN
await mark([{ sel: '[data-testid="settings-vtab-staff"]', n: '①', pos: 'right' }, { sel: '[data-testid="staff-acct-stB"]', n: '②', pos: 'right' }]);
await shot('roster_01'); await unmark();
// ★ trial784: 応援の方の行(応援用の PIN と期限)
{ const row = page.getByTestId('staff-row-stD'); await row.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); const bx = await row.boundingBox();
  await mark([{ sel: '[data-testid="staff-kind-stD"]', n: '①', pos: 'left' }, { sel: '[data-testid="staff-to-stD"]', n: '②', pos: 'left' }, { sel: '[data-testid="staff-ouenpin-stD"]', n: '③', pos: 'right' }]);
  await shot('roster_05', { x: Math.max(0, bx.x - 44), y: Math.max(0, bx.y - 60), width: Math.min(1280 - Math.max(0, bx.x - 44), bx.width + 60), height: bx.height + 76 }); await unmark(); await page.evaluate(() => document.querySelector('[data-testid="settings-content"]').scrollTo(0, 0)); await page.waitForTimeout(300); }
// 外す小窓
await page.getByTestId('staff-retire-stE').click(); await page.waitForTimeout(500);
const box = await page.locator('[data-testid="staff-retire-ask"] [role="dialog"]').boundingBox();
await shot('roster_02', box ? { x: Math.max(0, box.x - 24), y: Math.max(0, box.y - 24), width: box.width + 48, height: box.height + 48 } : undefined);
await page.getByTestId('staff-retire-ask-cancel').click(); await page.waitForTimeout(300);
// スタッフ切替(応援・この日だけ・従業員名簿を開く)
await page.locator('button', { hasText: 'スタッフ切替' }).first().click(); await page.waitForTimeout(600);
await page.evaluate(() => { const el = document.querySelector('[data-testid="side-open-roster"]'); const sc = el && el.parentElement; if (sc) { sc.style.maxHeight = 'none'; } }); await page.waitForTimeout(300);
const bb = await page.evaluate(() => { const el = document.querySelector('[data-testid="side-open-roster"]'); const r = el.getBoundingClientRect(); return { bottom: r.bottom, right: r.right }; });
await mark([{ sel: '[data-testid="side-open-roster"]', n: '①', pos: 'right' }]);
await shot('roster_03', { x: 0, y: 40, width: Math.min(1280, bb.right + 50), height: Math.min(820, bb.bottom - 40 + 16) });
await b.close();
