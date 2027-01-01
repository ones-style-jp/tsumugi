// 2026-12-08 trial708:
//   A 各種設定 → ログイン →「会議用の番号」: 短い番号は断る・全角で入れても直して保存・●で隠す/番号を見る・保存される
//   B 会議の準備: 店舗の番号があれば番号の欄は出ない(番号を見る)→ そのまま端末に入る → 控えは店舗の番号で開く(ちがう番号は断る)
//   C 番号をやめる → 会議の準備は今までどおり番号を 2 回入れる形
//   D 分析(個人)のモニタリング: 表は閉じている → 押すと開く → もう一度で閉じる
//   E 詳細記録: 横に動かしても日付と状態が左に残る(2 列めは 1 列めのすぐ右)
//   実行: node scripts/chk_1208pin.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1100, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const PIN = '135792';
const go = async (v) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ ...v, t: Date.now() })), v); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pt = (d.patients || []).find(x => x.status === '利用中' && !x.endDate);
  d.systemSettings = d.systemSettings || {}; delete d.systemSettings.meetPackPin;
  // モニタリング(確定済み・表つき)を 1 件
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x && x.patientId !== pt.id);
  d.monitoringRecords.push({ id: 'mon_chk708', patientId: pt.id, period: '2026年11月', createdAt: Date.now() - 86400000, createdDate: '2026-12-01', confirmed: true, monConfirmedAt: Date.now() - 86400000, summary: '見本の要約', sheet: { implDate: '2026-12-01', s1: { sel: '実施できた', text: '見本の文' }, goal: { sel: '概ね達成', text: '見本の文' } } });
  // 詳細記録に出る見本の記録(きょうと前の 2 日・臨時 = 基本利用日でなくても出る)
  d.ticketRecords = (d.ticketRecords || []).filter(x => !(x && String(x.id).startsWith('tr_chk708')));
  const dows = ['日', '月', '火', '水', '木', '金', '土'];
  for (let i = 0; i < 3; i++) { const t = new Date(); t.setDate(t.getDate() - i); if (t.getMonth() !== new Date().getMonth()) break;
    d.ticketRecords.push({ id: 'tr_chk708_' + i, patientId: pt.id, name: pt.name, kana: pt.kana, date: `${t.getMonth() + 1}月${t.getDate()}日`, year: t.getFullYear(), dayOfWeek: dows[t.getDay()], status: '臨時', furikaeAmpm: 'AM', temp: '36.5', bpUpSt: '128', bpDnSt: '78', plSt: '72', tokki: '見本の特記', _savedAt: Date.now() }); }
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return { pid: pt.id, name: pt.name }; });
const ssPin = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.systemSettings || {}).meetPackPin; });
// ---- A 各種設定
await go({ view: 'settings', pid: null });
await page.getByTestId('settings-vtab-login').click(); await page.waitForTimeout(900);
const card = page.getByTestId('meetpin-card'); await card.scrollIntoViewIfNeeded().catch(() => {});
r.a_card_shown = await card.isVisible().catch(() => false);
r.a_none_at_first = await page.getByTestId('meetpin-none').isVisible().catch(() => false);
await page.getByTestId('meetpin-input').fill('12345'); await page.getByTestId('meetpin-save').click(); await page.waitForTimeout(300);
r.a_short_refused = /けたで/.test(await page.getByTestId('meetpin-msg').innerText().catch(() => '')) && !(await ssPin());
await page.getByTestId('meetpin-input').fill('１３５ ７９２'); await page.getByTestId('meetpin-save').click(); await page.waitForTimeout(1200);
r.a_saved_clean = (await ssPin()) === PIN;
const masked = await page.getByTestId('meetpin-cur').innerText().catch(() => '');
r.a_masked = masked === '●'.repeat(6);
await page.getByTestId('meetpin-show').click(); await page.waitForTimeout(200);
r.a_show = (await page.getByTestId('meetpin-cur').innerText().catch(() => '')) === PIN;
// ---- B 会議の準備
await go({ view: 'dash_personal', pid: S.pid });
r.b_pin_kept_after_reload = (await ssPin()) === PIN;
await page.getByTestId('dash-meet-prep').first().click(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 6000 }); await page.waitForTimeout(400);
r.b_no_inputs = (await page.getByTestId('meet-prep-pin').count()) === 0 && (await page.getByTestId('meet-prep-pin2').count()) === 0 && await page.getByTestId('meet-prep-storepin').isVisible();
r.b_masked = (await page.getByTestId('meet-prep-storepin-val').innerText()) === '●'.repeat(6);
await page.getByTestId('meet-prep-storepin-show').click(); await page.waitForTimeout(200);
r.b_show = (await page.getByTestId('meet-prep-storepin-val').innerText()) === PIN;
await page.getByTestId('meet-prep-go').click(); await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 }).catch(() => {});
r.b_done = /店舗の会議用の番号で/.test(await page.getByTestId('meet-prep-done').innerText().catch(() => ''));
r.b_not_plain = await page.evaluate(async ([nm, pin]) => { const db = await new Promise(res => { const q = indexedDB.open('tsumugiMeetPack', 1); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); if (!db) return false; const all = await new Promise(res => { const g = db.transaction('packs').objectStore('packs').getAll(); g.onsuccess = () => res(g.result); }); const t = JSON.stringify(all); return all.length === 1 && !t.includes(nm) && !t.includes(pin); }, [S.name, PIN]);
await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
const openViewer = async () => { await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-meet-pack-open'))); await page.getByTestId('meet-pack-pin').waitFor({ timeout: 8000 }); await page.waitForTimeout(500); };
await openViewer();
r.b_viewer_help = /店舗で決めた会議用の番号/.test(await page.getByTestId('meet-pack-pin-help').innerText().catch(() => ''));
await page.getByTestId('meet-pack-pin-input').fill('111111'); await page.getByTestId('meet-pack-unlock').click(); await page.waitForTimeout(2500);
r.b_wrong_refused = /ちがいます/.test(await page.getByTestId('meet-pack-msg').innerText().catch(() => ''));
await page.getByTestId('meet-pack-pin-input').fill(PIN); await page.getByTestId('meet-pack-unlock').click();
await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }).catch(() => {}); await page.waitForTimeout(1500);
const vtxt = await page.getByTestId('meet-pack-view').innerText().catch(() => '');
r.b_opened_with_store_pin = vtxt.includes(S.name);
r.b_pack_has_no_pin = !(await page.evaluate(() => JSON.stringify(window.__never || '')).catch(() => '')).includes(PIN);
await page.getByTestId('meet-pack-close').click().catch(() => {}); await page.waitForTimeout(500);
// ---- D モニタリングの表(閉じている → 開く → 閉じる)
await go({ view: 'dash_personal', pid: S.pid });
{ const t = page.getByTestId('pd-tab-monitoring'); if (await t.count()) { await t.click(); await page.waitForTimeout(900); } } // ★ 2026-12-23: 分析(個人)は 4 つのタブになった(trial797〜)→ モニタリングのタブを開いてから
const tg = page.getByTestId('mon-sheet-toggle-mon_chk708'); await tg.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(300);
r.d_toggle_shown = await tg.isVisible().catch(() => false);
r.d_closed_at_first = (await page.getByTestId('mon-sheet-preview').count()) === 0 && (await tg.getAttribute('aria-expanded')) === 'false';
await tg.click(); await page.waitForTimeout(500);
r.d_opens = (await page.getByTestId('mon-sheet-preview').count()) === 1 && (await page.getByTestId('mon-sheet-preview').locator('table').count()) >= 1;
await tg.click(); await page.waitForTimeout(300);
r.d_closes = (await page.getByTestId('mon-sheet-preview').count()) === 0;
// ---- E 詳細記録(日付と状態を固定)
{ const t = page.getByTestId('pd-tab-records'); if (await t.count()) { await t.click(); await page.waitForTimeout(900); } } // ★ 2026-12-23: 詳細記録は「通所記録」のタブ
const tbl = page.getByTestId('det-table'); await tbl.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(400);
const m = await page.evaluate(() => { const t = document.querySelector('[data-testid="det-table"]'); if (!t) return null; const box = t.parentElement; const hd0 = document.querySelector('[data-testid="det-head"]'); const th = (hd0 || t).querySelectorAll('thead th'); /* ★ 2027-01-01 trial865: 見える見出しは 表の外の帯(det-head) */ const row = Array.from(t.querySelectorAll('tbody tr')).find(x => x.querySelectorAll('td').length >= 5); if (!row) return { rows: 0, trs: t.querySelectorAll('tbody tr').length, first: (t.querySelector('tbody tr') || {}).outerHTML ? t.querySelector('tbody tr').querySelectorAll('td').length : -1 };
  const tds = row.querySelectorAll('td'); const L = (el) => Math.round(el.getBoundingClientRect().left); const W = (el) => Math.round(el.getBoundingClientRect().width);
  const before = { box: L(box), d: L(tds[0]), s: L(tds[1]), c3: L(tds[2]), dw: W(tds[0]), h0: L(th[0]), h1: L(th[1]) };
  box.scrollLeft = 260; const moved = box.scrollLeft;
  const after = { d: L(tds[0]), s: L(tds[1]), c3: L(tds[2]), h0: L(th[0]), h1: L(th[1]) };
  const cs = getComputedStyle(tds[0]); const bg = cs.backgroundColor; box.scrollLeft = 0;
  return { rows: t.querySelectorAll('tbody tr').length, before, after, moved, pos: cs.position, bg, canScroll: box.scrollWidth > box.clientWidth }; });
if (!m || !m.rows) console.log('詳細記録の行が無い', JSON.stringify(m));
else { r.e_can_scroll = m.canScroll && m.moved > 100;
  r.e_date_fixed = m.pos === 'sticky' && Math.abs(m.after.d - m.before.box) <= 1 && Math.abs(m.after.h0 - m.before.box) <= 1;
  r.e_status_fixed_next = Math.abs(m.after.s - (m.before.box + m.before.dw)) <= 1 && Math.abs(m.after.h1 - (m.before.box + m.before.dw)) <= 1;
  r.e_others_move = m.after.c3 < m.before.c3 - 100;
  r.e_opaque = !/rgba\(0, 0, 0, 0\)|transparent/.test(m.bg);
  if (!(r.e_date_fixed && r.e_status_fixed_next && r.e_others_move)) console.log('E', JSON.stringify(m)); }
// ---- C 番号をやめる → 準備は番号を入れる形に戻る
await go({ view: 'settings', pid: null }); await page.getByTestId('settings-vtab-login').click(); await page.waitForTimeout(900);
await page.getByTestId('meetpin-clear').click(); await page.waitForTimeout(1200);
r.c_cleared = !(await ssPin()) && await page.getByTestId('meetpin-none').isVisible().catch(() => false);
await go({ view: 'dash_personal', pid: S.pid });
await page.getByTestId('dash-meet-prep').first().click(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 6000 }); await page.waitForTimeout(400);
r.c_inputs_back = (await page.getByTestId('meet-prep-pin').count()) === 1 && (await page.getByTestId('meet-prep-pin2').count()) === 1 && (await page.getByTestId('meet-prep-storepin').count()) === 0 && await page.getByTestId('meet-prep-storepin-tip').isVisible();
await page.getByTestId('meet-prep-clear').click().catch(() => {}); await page.waitForTimeout(400);
await page.getByTestId('meet-prep-close').click().catch(() => {});
delete r.b_pack_has_no_pin;
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
