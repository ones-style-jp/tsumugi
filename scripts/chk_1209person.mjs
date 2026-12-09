// 2026-12-09 試験版 trial714(本部「個人のメールアドレスで入ったときは、スタッフ切替は要らないので なしに」)
//   本人のログイン(kind=person)のときは、サイドバーに名前だけ出して「スタッフ切替」を出さない。店舗の ID で入ったとき・ログインなし(見本)は今までどおり
//   実行: node chk/chk_1209person.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const REC = { id: 'm_p', name: '検査 職員A', roleLabel: '介護職員', isAdmin: false };
const sess = (kind, role) => ({ staffId: 'p1', username: 'kensa', role: role || 'staff', storeId: 'demo', storeName: 'テスト店', displayName: '検査 職員A', token: '', kind, memberId: kind === 'person' ? 'm_p' : null, hasPin: false });
const open = async (ss) => { const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('dialog', d => d.accept());
  page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(600);
  await page.evaluate(([rec, ss]) => { sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(rec)); if (ss) sessionStorage.setItem('tsumugiStaffSession', JSON.stringify(ss)); else sessionStorage.removeItem('tsumugiStaffSession'); localStorage.setItem('tsumugiSidebarOpen', '1'); }, [REC, ss]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const fixed = await page.getByTestId('side-recorder-fixed').count(); const fixedTxt = fixed ? await page.getByTestId('side-recorder-fixed').first().innerText() : '';
  const sw = await page.locator('button', { hasText: /スタッフ切替/ }).count(); const home = await page.locator('#tsuSideNav').count();
  await ctx.close(); return { fixed, fixedTxt, sw, home }; };
{ const x = await open(null); r.a_no_login_as_before = x.home === 1 && x.fixed === 0 && x.sw >= 1; }
{ const x = await open(sess('store')); r.b_store_login_as_before = x.home === 1 && x.fixed === 0 && x.sw >= 1; }
{ const x = await open(sess('person')); r.c_person_no_switch = x.home === 1 && x.fixed === 1 && x.sw === 0; r.c_person_name_shown = /検査 職員A/.test(x.fixedTxt) && /介護職員/.test(x.fixedTxt); }
{ const x = await open(sess('person', 'manager')); r.d_person_manager_no_switch = x.fixed === 1 && x.sw === 0; }
r.z_no_pageerror = errs.length === 0;
const bad = Object.keys(r).filter(k => r[k] !== true);
Object.keys(r).forEach(k => console.log((r[k] === true ? 'OK  ' : 'NG  ') + k));
console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad.length ? 1 : 0);
