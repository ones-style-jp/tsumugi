// 2026-12-16 trial764(本部):
//   A 「担当者会議を記録」は担当者会議の予定のときだけ(カレンダーの日の一覧・予定の小窓・ホームの予定の小窓)。ふつうの予定・タスクには出さない
//   B 申し送りを押すと小窓(全文・複製 / 削除 / 編集 / 閉じる)。カレンダーの一覧はボタンなしの行・ます目の札を押すと小窓(1 件=その小窓・何件か=一覧の小窓)
//   C 通所介護計画書の ①〜⑤: 目標の言葉の種類を広げた(浴槽・トイレ…)・「定型文から」の上に「目標に合う候補」
//   実行: node chk/chk_1216t764.mjs --port 4175
import { chromium } from 'playwright';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const T0 = plus(0), T1 = plus(1);
const LONG = '見本の申し送りの 1 行目\n2 行目の見本の文\n3 行目の見本の文（全文が小窓に出る）';
const b = await chromium.launch();
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const seed = (page) => page.evaluate(([T0, T1, LONG]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中');
  d.scheduleEvents = [
    { id: 'ev_meet', title: '担当者会議', date: T0, start: '10:00', end: '11:00', patientId: p.id, color: '#6366f1' },
    { id: 'ev_plain', title: '見本の通院の付き添い', date: T0, start: '13:00', end: '14:00', patientId: p.id, color: '#6366f1' },
    { id: 'ev_task', kind: 'task', title: '見本の書類の確認', date: T0, start: '', patientId: p.id },
    { id: 'm1', kind: 'memo', title: LONG, date: T0, patientId: p.id, by: '職員A' },
    { id: 'm2', kind: 'memo', title: '見本の全体の申し送り', date: T0, patientId: '' },
    { id: 'm3', kind: 'memo', title: '見本のあすの申し送り', date: T1, patientId: '' },
  ];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; }, [T0, T1, LONG]);
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const vis = async (page, tid) => (await page.getByTestId(tid).filter({ visible: true }).count());
// A・B(PC)
{ const { ctx, page } = await mk(1366, 1000); await seed(page); await go(page, 'schedule');
  R(await vis(page, 'sch-to-meeting-ev_meet') === 1, 'A 日の一覧: 担当者会議の予定には「担当者会議を記録」');
  R(await vis(page, 'sch-to-meeting-ev_plain') === 0 && await vis(page, 'sch-to-meeting-ev_task') === 0, 'A 日の一覧: ふつうの予定・タスクには出さない');
  await page.locator('[title^="見本の通院の付き添い"]').first().click(); await page.waitForTimeout(400);
  R(await vis(page, 'sch-evd-to-meeting') === 0, 'A ふつうの予定の小窓には出さない');
  await page.locator('button:visible', { hasText: /^閉じる$/ }).last().click(); await page.waitForTimeout(300);
  await page.locator('[title^="担当者会議"]').first().click(); await page.waitForTimeout(400);
  R(await vis(page, 'sch-evd-to-meeting') === 1, 'A 担当者会議の予定の小窓には出す');
  await page.locator('button:visible', { hasText: /^閉じる$/ }).last().click(); await page.waitForTimeout(300);
  // B 日の申し送り → 小窓
  R(await vis(page, 'memo-edit-m1') === 1, 'B 日の申し送りの行のボタンは今までどおり');
  await page.getByTestId('memo-open-m1').click(); await page.waitForTimeout(400);
  const txt = await page.getByTestId('memo-detail-text').innerText().catch(() => '');
  R(txt.trim() === LONG, 'B 押すと小窓に全文', txt.slice(0, 30));
  R(await vis(page, 'memo-detail-copy') === 1 && await vis(page, 'memo-detail-del') === 1 && await vis(page, 'memo-detail-edit') === 1, 'B 小窓に 複製 / 削除 / 編集');
  await page.getByTestId('memo-detail-edit').click(); await page.waitForTimeout(400);
  R((await page.getByTestId('memo-text').inputValue().catch(() => '')) === LONG && await vis(page, 'memo-detail') === 0, 'B 編集を押すと直す画面(小窓は閉じる)');
  await page.getByTestId('memo-close').click(); await page.waitForTimeout(400);
  // ます目の札
  await page.getByTestId(`sch-memo-chip-${T1}`).click(); await page.waitForTimeout(400);
  R(await vis(page, 'memo-detail') === 1 && /あすの申し送り/.test(await page.getByTestId('memo-detail-text').innerText()), 'B ます目の札(1 件)→ その小窓');
  await page.getByTestId('memo-detail-close').click(); await page.waitForTimeout(300);
  R(await vis(page, 'memo-detail') === 0, 'B 閉じる');
  await page.getByTestId(`sch-memo-chip-${T0}`).click(); await page.waitForTimeout(400);
  R(await vis(page, 'memo-day-pop') === 1 && await page.getByTestId('memo-day-pop').locator('[data-testid^="memo-row-"]').count() === 2, 'B ます目の札(2 件)→ 一覧の小窓');
  await page.getByTestId('memo-day-pop').getByTestId('memo-open-m2').click(); await page.waitForTimeout(400);
  R(await vis(page, 'memo-detail') === 1, 'B 一覧の小窓の行を押すと全文の小窓');
  await page.getByTestId('memo-detail-close').click(); await page.getByTestId('memo-day-pop-close').click(); await page.waitForTimeout(300);
  // 削除は小窓から
  await page.getByTestId('memo-open-m2').first().click(); await page.waitForTimeout(300); await page.getByTestId('memo-detail-del').click(); await page.waitForTimeout(700);
  const left = await page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []).filter(e => e.kind === 'memo').map(e => e.id));
  R(!left.includes('m2') && left.includes('m1') && await vis(page, 'memo-detail') === 0, 'B 小窓の削除で消える(ほかは残る)', left);
  // 一覧
  await page.getByTestId('sch-view-list').click(); await page.waitForTimeout(500);
  const LD = page.getByTestId(`sch-list-day-${T0}`); const row = LD.getByTestId('memo-row-m1');
  R(await row.count() === 1 && await row.locator('[data-testid^="memo-edit-"]').count() === 0, 'B 一覧の申し送りはボタンなしの行(予定・タスクと同じ)');
  await LD.getByTestId('memo-open-m1').click(); await page.waitForTimeout(400);
  R(await vis(page, 'memo-detail') === 1, 'B 一覧の申し送りを押すと小窓'); await page.getByTestId('memo-detail-close').click();
  // ホーム
  await go(page, 'dashboard');
  await page.getByTestId('home-today-event-ev_plain').click(); await page.waitForTimeout(400);
  R(await vis(page, 'notice-to-meeting') === 0, 'A ホーム: ふつうの予定の小窓には出さない');
  await page.locator('button:visible', { hasText: /^閉じる$/ }).last().click(); await page.waitForTimeout(300);
  await page.getByTestId('home-today-event-ev_meet').click(); await page.waitForTimeout(400);
  R(await vis(page, 'notice-to-meeting') === 1, 'A ホーム: 担当者会議の予定の小窓には出す');
  await page.locator('button:visible', { hasText: /^閉じる$/ }).last().click(); await page.waitForTimeout(300);
  await page.getByTestId('memo-open-m1').click(); await page.waitForTimeout(400);
  R(await vis(page, 'memo-detail') === 1, 'B ホームの申し送りを押しても小窓');
  await ctx.close(); }
// B スマホ: 下から出る・ボタン 44px
{ const { ctx, page } = await mk(390, 844, true); await seed(page); await go(page, 'dashboard');
  await page.getByTestId('memo-open-m1').click(); await page.waitForTimeout(400);
  const g = await page.evaluate(() => { const d = document.querySelector('[data-testid="memo-detail"] > div'); const r = d.getBoundingClientRect(); const bs = [...document.querySelectorAll('[data-testid="memo-detail"] button')].map(x => Math.round(x.getBoundingClientRect().height)); return { bottom: Math.round(r.bottom), vh: innerHeight, minB: Math.min(...bs) }; });
  R(Math.abs(g.bottom - g.vh) <= 2 && g.minB >= 44, 'B スマホ: 下から出る・ボタン 44px 以上', g);
  await ctx.close(); }
// C 計画書
{ const { ctx, page } = await mk(1366, 1000); let dlg = ''; page.on('dialog', d => { dlg = d.message(); });
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中'); p.careLevel = '要介護2';
    d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id), { id: 'tk_chk764', patientId: p.id, planType: 'kaigo', createdAt: 2, createdDate: '令和8年12月1日', longGoal: '自宅の浴槽をまたいで入浴できる', shortGoal: 'トイレに自分で行ける', honninKibou: '', flow: [], services: [{ from: '令和8年12月1日', to: '令和9年5月31日', content: '', jisshi: '', tassei: '', effect: '' }] }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await go(page, 'tsusho_keikaku', pid);
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click({ timeout: 3000 }).catch(async () => { await (await _kkNew(page, true)).click(); }); await page.waitForTimeout(900);
  const og = await page.evaluate(() => { const g = document.querySelector('[data-tk-edit] optgroup[label="目標に合う候補"]'); return g ? [...g.querySelectorAll('option')].map(o => o.value) : null; });
  R(!!og && og.some(x => /浴槽をまたぐ/.test(x)) && og.some(x => /トイレの動作/.test(x)), 'C 「定型文から」の上に 目標に合う候補(浴槽・トイレ)', og);
  const rest = await page.evaluate(() => { const g = document.querySelector('[data-tk-edit] optgroup[label="そのほかの定型文"]'); return g ? g.querySelectorAll('option').length : 0; });
  R(rest >= 20, 'C そのほかの定型文も選べる(候補の文を全部)', rest);
  await page.getByTestId('tk-svc-from-goals').click(); await page.waitForTimeout(400);
  const v = await page.evaluate(() => [...document.querySelectorAll('label.tsu-kk-lbl')].filter(l => l.textContent.trim() === '目的とケアの提供方針・内容').map(l => { const ta = l.parentElement.parentElement.querySelector('textarea'); return ta ? ta.value : ''; }));
  R(/浴槽/.test(v[2] || '') && /トイレ/.test(v[3] || ''), 'C 目標から案: ③ 浴槽をまたぐ ④ トイレの動作', v.slice(2));
  await ctx.close(); }
await b.close();
console.log(`\n${ok} PASS / ${ng} FAIL`); process.exit(ng ? 1 : 0);
