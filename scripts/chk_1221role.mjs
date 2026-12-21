// 2026-12-21 trial788(本部「サイドバーの上の名前の『さん』は不要」「管理者と 副の役職(生活相談員)を持っているが、ここでは切り替えられない」)
//   ① サイドバーの上の名前は「さん」なし(店舗の ID・本人のログインとも)
//   ② 本人のログインでも、従業員名簿で副の役職を入れてある方は「役職切替」から ご自身の役職だけ切り替えられる(ほかの方は出ない)。開き直しても残る
//   ③ 副の役職が無い方は 今までどおり名前だけ
//   ④ 店舗の ID のスタッフ切替: 副の役職で入っているときは、いちばん上に 主の役職へ戻る行(管理者へは今までどおり確かめる)
//   実行: node chk/chk_1221role.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const sess = (kind, mid, name) => ({ staffId: 'p1', username: 'kensa', role: 'manager', storeId: 'demo', storeName: 'テスト店', displayName: name, token: '', kind, memberId: kind === 'person' ? mid : null, hasPin: false });
const REC_A = { id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true };
const REC_B = { id: 'm2', name: '検 介護', roleLabel: '介護職員', isAdmin: false };
const open = async (rec, ss, vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('dialog', d => d.accept().catch(() => {}));
  page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(600);
  await page.evaluate(([rec, ss]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings = d.diarySettings || {};
    d.diarySettings.staff = [ { id: 'stA', role: '管理者', role2: '生活相談員', name: '検 管理' }, { id: 'stB', role: '介護職員', name: '検 介護' }, { id: 'stC', role: '看護師', name: '検 看護' } ];
    d.storeMembers = [ { id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true, _savedAt: 1 }, { id: 'm2', name: '検 介護', roleLabel: '介護職員', _savedAt: 1 }, { id: 'm3', name: '検 看護', roleLabel: '看護師', _savedAt: 1 } ];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(rec)); if (rec.isAdmin) sessionStorage.setItem('tsumugiAdminVerified', '1');
    if (ss) sessionStorage.setItem('tsumugiStaffSession', JSON.stringify(ss)); else sessionStorage.removeItem('tsumugiStaffSession'); localStorage.setItem('tsumugiSidebarOpen', '1'); }, [rec, ss]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page }; };
const rec = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('tsumugiActiveRecorder') || 'null'));
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// ④ ① 店舗の ID(見本・ログインなし)
{ const { ctx, page } = await open(REC_A, null); const w = (ms) => page.waitForTimeout(ms);
  const sw = page.locator('button', { hasText: 'スタッフ切替' }).first();
  const chip = flat(await sw.innerText());
  r.store_chip_no_san = /検 管理\s*\(管理者\)/.test(chip) && !/さん/.test(chip);
  await sw.click(); await w(500);
  r.store_sub_row_on_top = (await page.getByTestId('side-myrole-生活相談員').count()) === 1 && (await page.getByTestId('side-myrole-管理者').count()) === 0;
  await page.getByTestId('side-myrole-生活相談員').locator('button').first().click(); await w(600);
  const a = await rec(page);
  r.store_to_sub_no_pin = !!a && a.roleLabel === '生活相談員' && a.isAdmin === false && a.subOf === '管理者' && a.id === 'm1';
  const chip2 = flat(await page.locator('button', { hasText: 'スタッフ切替' }).first().innerText());
  r.store_chip_shows_sub = /検 管理\s*\(生活相談員\)/.test(chip2) && !/さん/.test(chip2);
  await page.locator('button', { hasText: 'スタッフ切替' }).first().click(); await w(500);
  r.store_back_row_on_top = (await page.getByTestId('side-myrole-管理者').count()) === 1 && (await page.getByTestId('side-myrole-生活相談員').count()) === 0;
  r.store_back_row_text = /検 管理\s*\(管理者\)/.test(flat(await page.getByTestId('side-myrole-管理者').innerText()));
  await page.getByTestId('side-myrole-管理者').locator('button').first().click(); await w(700);
  const a2 = await rec(page); const body = await page.evaluate(() => document.body.innerText);
  r.store_back_to_admin_asks = !!a2 && a2.roleLabel === '生活相談員' && /パスワード/.test(body); // 管理者へ戻るときは今までどおり確かめる(そのまま切り替わらない)
  await ctx.close(); }

// ② 本人のログイン・副の役職あり
{ const { ctx, page } = await open(REC_A, sess('person', 'm1', '検 管理')); const w = (ms) => page.waitForTimeout(ms);
  const fx = page.getByTestId('side-recorder-fixed'); const tg = page.getByTestId('side-myrole-toggle');
  r.person_chip_no_san = (await fx.count()) === 1 && /検 管理\s*\(管理者\)/.test(flat(await fx.innerText())) && !/さん/.test(flat(await fx.innerText()));
  r.person_has_role_switch = (await tg.count()) === 1 && /役職切替/.test(await tg.innerText()) && (await page.locator('button', { hasText: 'スタッフ切替' }).count()) === 0;
  const bb = await tg.boundingBox(); r.person_toggle_tap_44 = !!bb && bb.height >= 44;
  await tg.click(); await w(400);
  const box = flat(await page.evaluate(() => { const el = document.querySelector('[data-testid="side-myrole-toggle"]'); return el && el.parentElement ? el.parentElement.innerText : ''; }));
  r.person_list_own_roles_only = /管理者/.test(box) && /生活相談員/.test(box) && !/検 介護|検 看護|従業員名簿を開く/.test(box);
  r.person_current_marked = /現在/.test(await page.getByTestId('side-myrole-管理者').innerText()) && /切替/.test(await page.getByTestId('side-myrole-生活相談員').innerText());
  await page.getByTestId('side-myrole-生活相談員').click(); await w(600);
  const a = await rec(page);
  r.person_to_sub = !!a && a.roleLabel === '生活相談員' && a.isAdmin === false && a.subOf === '管理者' && a.id === 'm1' && a.name === '検 管理';
  r.person_admin_flag_off = (await page.evaluate(() => sessionStorage.getItem('tsumugiAdminVerified'))) === null;
  r.person_chip_shows_sub = /検 管理\s*\(生活相談員\)/.test(flat(await fx.innerText())) && (await page.getByTestId('side-myrole-生活相談員').count()) === 0; // 一覧は閉じる
  r.person_header_name = /検 管理/.test(await page.getByTestId('hdr-recorder').first().innerText());
  await page.reload({ waitUntil: 'networkidle' }); await w(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  r.person_sub_kept_after_reload = /検 管理\s*\(生活相談員\)/.test(flat(await page.getByTestId('side-recorder-fixed').innerText()));
  await page.getByTestId('side-myrole-toggle').click(); await w(400);
  r.person_current_is_sub = /現在/.test(await page.getByTestId('side-myrole-生活相談員').innerText());
  await page.getByTestId('side-myrole-管理者').click(); await w(600);
  const a2 = await rec(page);
  r.person_back_to_admin = !!a2 && a2.roleLabel === '管理者' && a2.isAdmin === true && a2.id === 'm1' && !a2.subOf;
  r.person_chip_back = /検 管理\s*\(管理者\)/.test(flat(await page.getByTestId('side-recorder-fixed').innerText()));
  await ctx.close(); }

// ③ 本人のログイン・副の役職なし
{ const { ctx, page } = await open(REC_B, sess('person', 'm2', '検 介護'));
  const fx = page.getByTestId('side-recorder-fixed'); const t = flat(await fx.innerText());
  r.person_single_role_fixed = (await fx.count()) === 1 && /検 介護\s*\(介護職員\)/.test(t) && !/さん/.test(t) && (await page.getByTestId('side-myrole-toggle').count()) === 0 && (await page.locator('button', { hasText: 'スタッフ切替' }).count()) === 0;
  await ctx.close(); }

// スマホの幅でも押せる(サイドバーを開いて)
{ const { ctx, page } = await open(REC_A, sess('person', 'm1', '検 管理'), { width: 1024, height: 768 }); const tg = page.getByTestId('side-myrole-toggle');
  r.ipad_toggle_visible = (await tg.count()) === 1 && await tg.isVisible();
  if (r.ipad_toggle_visible) { await tg.click(); await page.waitForTimeout(400); await page.getByTestId('side-myrole-生活相談員').click(); await page.waitForTimeout(500); const a = await rec(page); r.ipad_to_sub = !!a && a.roleLabel === '生活相談員'; }
  await ctx.close(); }

r.z_no_pageerror = errs.length === 0;
const bad = Object.keys(r).filter(k => r[k] !== true);
Object.keys(r).forEach(k => console.log((r[k] === true ? 'OK  ' : 'NG  ') + k));
console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad.length ? 1 : 0);
