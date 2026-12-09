// 2026-12-07 trial698(担当者会議を電波なしで 段 A): 画面の控え(sw-push.js)
//   ① 開くと Service Worker が置かれ、画面(/)と /assets/ の控えができる(通知を使わない端末でも)
//   ② 電波を切って開き直しても、つむぎの画面が出る
//   ③ 電波を戻して開き直すと、サーバーから取り直す(控えではない)・更新の確かめ(/index.html?_v=・version.json)は控えを使わない
//   ④ 控えには 404 や中身の違うファイルを入れない(/assets/ は index.html が使うものだけ)
//   実行: node scripts/chk_1207offshell.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
const U = `http://localhost:${PORT}/`;
await page.goto(U, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
// ① 登録と控え(起動 4 秒後に登録 → 控えを作る)
let st = null;
for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); st = await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration('/'); const ks = await caches.keys(); let keys = []; if (ks.includes('tsu-shell-v1')) { const c = await caches.open('tsu-shell-v1'); keys = (await c.keys()).map(k => new URL(k.url).pathname); } const html = await (await fetch('/', { cache: 'no-store' })).text(); const refs = [...html.matchAll(/["'](\/assets\/[^"'?#]+)/g)].map(m => m[1]); return { sw: !!(reg && reg.active), script: reg && reg.active ? reg.active.scriptURL : '', keys, refs }; }); if (st.sw && st.keys.includes('/') && st.refs.every(a => st.keys.includes(a))) break; }
r.sw_registered = !!st.sw && /sw-push\.js$/.test(st.script);
r.shell_cached = st.keys.includes('/') && st.refs.length > 0 && st.refs.every(a => st.keys.includes(a));
r.only_used_assets = st.keys.filter(k => k.startsWith('/assets/')).every(k => st.refs.includes(k) || /\.(otf|woff2?|png|svg)$/.test(k));
if (!r.shell_cached) console.log('① keys', st.keys.slice(0, 10), 'refs', st.refs);
// ④ 中身の違う /assets/ は控えない(存在しない名前は 404 か HTML が返る)
await page.evaluate(async () => { try { await fetch('/assets/no-such-file-chk.js'); } catch {} }); await page.waitForTimeout(800);
r.no_bad_asset = !(await page.evaluate(async () => { const c = await caches.open('tsu-shell-v1'); return !!(await c.match('/assets/no-such-file-chk.js')); }));
// ② 電波を切って開き直す
await ctx.setOffline(true);
let okOff = true; try { await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 }); } catch (e) { okOff = false; console.log('② reload error', String(e).slice(0, 160)); }
await page.waitForTimeout(4000);
const txtOff = okOff ? await page.locator('body').innerText().catch(() => '') : '';
r.offline_reload_shows_app = okOff && /つむぎ|Tsumugi|ホーム/.test(txtOff);
// 更新の確かめは控えを使わない(電波が無いと失敗する)
r.update_check_not_cached = await page.evaluate(async () => { try { await fetch('/index.html?_v=chk', { cache: 'no-store' }); return false; } catch { return true; } });
r.version_not_cached = await page.evaluate(async () => { try { await fetch('/version.json?t=1', { cache: 'no-store' }); return false; } catch { return true; } });
// ③ 電波を戻して開き直す → サーバーから(Service Worker の控えではない)
await ctx.setOffline(false);
const resp = await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
r.online_from_network = !!resp && resp.ok() && (await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return !!n && n.responseStart > 0; }));
const txtOn = await page.locator('body').innerText().catch(() => '');
r.online_shows_app = /つむぎ|Tsumugi|ホーム/.test(txtOn);
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
