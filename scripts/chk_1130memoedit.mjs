// 2026-11-30 1130c: 申し送りを直しても件数が増えない／予定・タスクを直す画面に「申し送り」への切り替えを出さない／新しく書くときは題名を引き継ぐ
//   使い方: node chk/chk_1130memoedit.mjs [port] [vw] [vh]   (port は位置で渡す。既定 4175)
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const VW = Number(process.argv[3] || 1280), VH = Number(process.argv[4] || 860);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const R = {}; const ok = (k, v) => { R[k] = !!v; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: VW, height: VH }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: VW < 700, isMobile: VW < 700 });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); R.no_pageerror = false; }); R.no_pageerror = true;
const go = async (view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(900); }
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.scheduleEvents = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); });
const all = () => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []).map(e => ({ id: e.id, k: e.kind || '', t: e.title, d: e.date, e: e.endDate || '' })));
const memos = async () => (await all()).filter(x => x.k === 'memo');
// 1) ホーム: 書く → 直す(文・いつまで・日付) → 1 件のまま・番号も同じ
await go('dashboard');
await page.getByTestId('home-memo-add').click(); await page.waitForTimeout(300);
await page.getByTestId('memo-text').fill('検査の申し送り'); await page.getByTestId('memo-save').click(); await page.waitForTimeout(700);
let L = await memos(); ok('home_saved', L.length === 1); const id0 = L[0] && L[0].id;
await page.getByTestId(`memo-edit-${id0}`).click(); await page.waitForTimeout(300);
ok('home_edit_title', await page.getByText('申し送りを編集', { exact: true }).count() === 1);
await page.getByTestId('memo-text').fill('検査の申し送り（直した）'); await page.getByTestId('memo-end').fill(plus(2)); await page.getByTestId('memo-save').click(); await page.waitForTimeout(700);
L = await memos(); ok('home_edit_one', L.length === 1 && L[0].id === id0 && L[0].t === '検査の申し送り（直した）' && L[0].e === plus(2));
await page.getByTestId(`memo-edit-${id0}`).first().click(); await page.waitForTimeout(300);
await page.getByTestId('memo-date').fill(plus(1)); await page.getByTestId('memo-save').click(); await page.waitForTimeout(700);
L = await memos(); ok('home_date_one', L.length === 1 && L[0].id === id0 && L[0].d === plus(1));
// 2) カレンダー: 新しく書く画面で題名を書いてから「申し送り」→ 題名が引き継がれる
await go('schedule');
await page.locator('button:visible', { hasText: /^(予定を追加|＋ 追加)$/ }).first().click(); await page.waitForTimeout(400);
ok('new_has_memo_switch', await page.getByTestId('sch-kind-memo').count() === 1);
await page.getByTestId('sch-modal').locator('input').first().fill('書きかけの題名'); await page.waitForTimeout(100);
await page.getByTestId('sch-kind-memo').click(); await page.waitForTimeout(400);
ok('new_title_carried', (await page.getByTestId('memo-text').inputValue()) === '書きかけの題名');
await page.getByTestId('memo-save').click(); await page.waitForTimeout(700);
L = await memos(); ok('new_memo_two', L.length === 2);
// 3) カレンダー: 予定を作る → 直す画面に「申し送り」は出ない(予定・タスクは出る)。保存しても申し送りは増えない
await page.locator('button:visible', { hasText: /^(予定を追加|＋ 追加)$/ }).first().click(); await page.waitForTimeout(400);
await page.getByTestId('sch-modal').locator('input').first().fill('検査の予定'); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(700);
let A = await all(); const ev = A.find(x => x.t === '検査の予定'); ok('event_saved', !!ev && ev.k === '');
await page.getByText('検査の予定', { exact: false }).first().click(); await page.waitForTimeout(400);
await page.locator('button:visible', { hasText: /^編集$/ }).last().click(); await page.waitForTimeout(400); // 小窓(あとに描かれる方)の「編集」
ok('edit_modal_open', await page.getByTestId('sch-modal').count() === 1);
ok('edit_no_memo_switch', await page.getByTestId('sch-kind-memo').count() === 0);
ok('edit_has_task_switch', await page.getByTestId('sch-kind-task').count() === 1 && await page.getByTestId('sch-kind-event').count() === 1);
await page.getByTestId('sch-modal').locator('input').first().fill('検査の予定（直した）'); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(700);
A = await all(); ok('edit_event_one', A.filter(x => x.k === '').length === 1 && A.find(x => x.id === ev.id)?.t === '検査の予定（直した）' && A.filter(x => x.k === 'memo').length === 2);
await page.screenshot({ path: `${process.env.S || '.'}/chk_1130memoedit_${PORT}_${VW}.png` });
const bad = Object.entries(R).filter(([, v]) => !v).map(([k]) => k);
console.log(JSON.stringify(R)); console.log(bad.length ? `NG ${bad.join(',')}` : 'ALL OK');
await b.close(); process.exit(bad.length ? 1 : 0);
