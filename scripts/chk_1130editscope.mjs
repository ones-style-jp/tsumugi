// 2026-11-30 trial667: 何日分かある申し送り・予定・タスクを直すとき「この日の分だけ／日を選ぶ／すべて」を聞く
//   使い方: node chk/chk_1130editscope.mjs [port] [vw] [vh]   (port は位置で渡す。既定 4175。見本データ VITE_E2E_DEMO=1 のビルド)
//   見本の画面の時計を 2026-12-09(水)にして見る(月の表の中に 3 日分が収まるように。見本だけ・テスト店舗では時計を変えない)
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const VW = Number(process.argv[3] || 1280), VH = Number(process.argv[4] || 860);
const D = (n) => `2026-12-${String(9 + n).padStart(2, '0')}`; // D(0)=12/9(水)
const R = {}; const ok = (k, v, note) => { R[k] = !!v; if (!v) console.log('NG', k, note === undefined ? '' : JSON.stringify(note)); };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: VW, height: VH }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: VW < 700, isMobile: VW < 700 });
await ctx.clock.install({ time: new Date('2026-12-09T10:00:00+09:00') });
const page = await ctx.newPage(); let dialogs = 0; page.on('dialog', d => { dialogs++; console.log('DIALOG', d.message().slice(0, 60)); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); R.no_pageerror = false; }); R.no_pageerror = true;
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(900); }
await page.evaluate(({ d0, d2, d4, d5 }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = Date.now(); const at = new Date().toISOString();
  d.scheduleEvents = [
    { id: 'memo_s1', kind: 'memo', color: '#f97316', date: d0, endDate: d2, title: '検査 申し送り 3日', patientId: '', by: '', at, _savedAt: now },
    { id: 'memo_s2', kind: 'memo', color: '#f97316', date: d4, title: '検査 申し送り 3日', patientId: '', by: '', at, copyOf: 'memo_s1', fromDate: d0, _savedAt: now },       // 複製(同じ中身)
    { id: 'memo_s3', kind: 'memo', color: '#f97316', date: d5, title: '検査 申し送り 3日（別に直した）', patientId: '', by: '', at, copyOf: 'memo_s1', fromDate: d0, _savedAt: now }, // 複製を 1 つだけ直したもの
    { id: 'memo_s4', kind: 'memo', color: '#f97316', date: d0, title: '検査 申し送り 1日', patientId: '', by: '', at, _savedAt: now },
    { id: 'ev_s1', date: d0, endDate: d2, title: '検査 予定 3日', start: '', end: '', note: '', color: '#3b82f6', _savedAt: now },
    { id: 'ev_s2', date: '2026-11-25', repeat: 'weekly', repeatEvery: 1, title: '検査 毎週の予定', start: '10:00', end: '11:00', note: '', color: '#3b82f6', _savedAt: now },
    { id: 'ev_s3', kind: 'task', date: '2026-12-02', repeat: 'weekly', repeatEvery: 1, title: '検査 毎週タスク', start: '', end: '', color: '#059669', done: { '2026-12-02': { by: '職員A', at: now }, '2026-12-09': { by: '職員B', at: now } }, _savedAt: now },
    { id: 'ev_s4', date: d0, title: '検査 予定 1日', start: '', end: '', note: '', color: '#3b82f6', _savedAt: now },
  ]; d.deletedIds = {}; d.holidays = []; if (d.systemSettings && d.systemSettings.facilityInfo) d.systemSettings.facilityInfo.closedDays = [0];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() })); }, { d0: D(0), d2: D(2), d4: D(4), d5: D(5) });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
const evs = () => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []));
const one = async (id) => (await evs()).find(e => e.id === id);
const memoN = async () => (await evs()).filter(e => e.kind === 'memo').length;
const evN = async () => (await evs()).filter(e => e.kind !== 'memo').length;
const day = async (iso) => { await page.getByTestId(`sch-memo-chip-${iso}`).first().click(); await page.waitForTimeout(400); /* ★ trial764: 札を押すと小窓 → 閉じる(日は選ばれている) */ await page.getByTestId('memo-detail-close').click({ timeout: 800 }).catch(() => {}); await page.getByTestId('memo-day-pop-close').click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(200); };
const scope = () => page.getByTestId('edit-scope');
const wait = (ms = 700) => page.waitForTimeout(ms);

// ── 申し送り ──
// ① 1 日だけの申し送りは聞かない
await day(D(0));
await page.getByTestId('memo-edit-memo_s4').click(); await wait(300);
await page.getByTestId('memo-text').fill('検査 申し送り 1日（直した）'); await page.getByTestId('memo-save').click(); await wait();
ok('memo_single_no_ask', (await scope().count()) === 0 && (await one('memo_s4')).title === '検査 申し送り 1日（直した）' && (await memoN()) === 4);
// ② 3 日＋複製 1 つ → 小窓(4日分)。やめる → 何も変わらず、書く画面は開いたまま
await page.getByTestId('memo-edit-memo_s1').click(); await wait(300);
await page.getByTestId('memo-text').fill('検査 申し送り 今日だけ直した'); await page.getByTestId('memo-save').click(); await wait(400);
ok('memo_ask', (await scope().count()) === 1);
{ const t = (await scope().count()) ? await scope().innerText() : ''; ok('memo_ask_4days', /4日分/.test(t) && /12\/9（水）の分だけ直す/.test(t) && /すべての日を直す（4日分）/.test(t), t); }
await page.getByTestId('edit-scope-cancel').click(); await wait(300);
ok('memo_cancel_keeps', (await scope().count()) === 0 && (await page.getByTestId('memo-editor').count()) === 1 && (await one('memo_s1')).title === '検査 申し送り 3日' && (await memoN()) === 4);
// ③ この日の分だけ → 元は 12/10〜12/11 に縮む(番号は同じ・文は元のまま)。12/9 は新しい 1 件
await page.getByTestId('memo-save').click(); await wait(400); await page.getByTestId('edit-scope-day').click(); await wait();
{ const L = await evs(); const s1 = L.find(e => e.id === 'memo_s1'); const nw = L.find(e => e.kind === 'memo' && e.title === '検査 申し送り 今日だけ直した');
  ok('memo_day_base', !!s1 && s1.title === '検査 申し送り 3日' && s1.date === D(1) && s1.endDate === D(2) && !s1.skipDates, s1);
  ok('memo_day_new', !!nw && nw.id !== 'memo_s1' && nw.date === D(0) && !nw.endDate && nw.copyOf === 'memo_s1', nw);
  ok('memo_day_count', L.filter(e => e.kind === 'memo').length === 5 && (await page.getByTestId('memo-editor').count()) === 0);
  ok('memo_day_others', L.find(e => e.id === 'memo_s2').title === '検査 申し送り 3日' && L.find(e => e.id === 'memo_s3').title === '検査 申し送り 3日（別に直した）'); }
// ④ 日を選ぶ: 12/10 から開く → 3日分(12/10・12/11・12/13)。開いた日に初めからチェック。12/13 も選ぶ → 12/10 は新しい 1 件・複製(12/13)はそのまま書きかえ・12/11 は元のまま
await day(D(1));
await page.getByTestId('memo-edit-memo_s1').click(); await wait(300);
await page.getByTestId('memo-text').fill('検査 申し送り 選んで直した'); await page.getByTestId('memo-save').click(); await wait(400);
{ const t = (await scope().count()) ? await scope().innerText() : ''; ok('memo_pick_3days', /3日分/.test(t), t); }
await page.getByTestId('edit-scope-pick').click(); await wait(300);
ok('memo_pick_default', (await page.getByTestId(`edit-scope-pick-${D(1)}`).isChecked()) && !(await page.getByTestId(`edit-scope-pick-${D(2)}`).isChecked()) && !(await page.getByTestId(`edit-scope-pick-${D(4)}`).isChecked()) && (await page.getByTestId(`edit-scope-pick-${D(5)}`).count()) === 0);
await page.getByTestId(`edit-scope-pick-${D(4)}`).check(); await wait(200);
ok('memo_pick_label', /選んだ2日分を直す/.test(await page.getByTestId('edit-scope-pick-go').innerText()));
await page.getByTestId('edit-scope-pick-go').click(); await wait();
{ const L = await evs(); const s1 = L.find(e => e.id === 'memo_s1'); const s2 = L.find(e => e.id === 'memo_s2'); const nw = L.find(e => e.kind === 'memo' && e.title === '検査 申し送り 選んで直した' && e.id !== 'memo_s2');
  ok('memo_pick_base', !!s1 && s1.title === '検査 申し送り 3日' && s1.date === D(2) && !s1.endDate, s1);
  ok('memo_pick_copy_inplace', !!s2 && s2.title === '検査 申し送り 選んで直した' && s2.date === D(4) && s2.copyOf === 'memo_s1', s2);
  ok('memo_pick_new', !!nw && nw.date === D(1) && nw.copyOf === 'memo_s1', nw);
  ok('memo_pick_count', L.filter(e => e.kind === 'memo').length === 6); }
// ⑤ すべて: 12/13 の複製から開く → 同じ中身は 2日分(12/10 と 12/13) → すべて → 2 件とも書きかわる・件数は同じ
await day(D(4));
await page.getByTestId('memo-edit-memo_s2').click(); await wait(300);
await page.getByTestId('memo-text').fill('検査 申し送り すべて直した'); await page.getByTestId('memo-save').click(); await wait(400);
{ const t = (await scope().count()) ? await scope().innerText() : ''; ok('memo_all_2days', /2日分/.test(t), t); }
await page.getByTestId('edit-scope-all').click(); await wait();
{ const L = await evs(); ok('memo_all', L.filter(e => e.kind === 'memo' && e.title === '検査 申し送り すべて直した').map(e => e.date).sort().join() === [D(1), D(4)].join() && L.filter(e => e.kind === 'memo').length === 6 && L.find(e => e.id === 'memo_s1').title === '検査 申し送り 3日', L.filter(e => e.kind === 'memo').map(e => [e.id, e.date, e.title])); }
// ⑥ 出す日を変えたときは聞かない(その 1 件を丸ごと直す)
await page.getByTestId('memo-edit-memo_s2').click(); await wait(300);
await page.getByTestId('memo-text').fill('検査 申し送り 日も変えた'); await page.getByTestId('memo-end').fill(D(5)); await page.getByTestId('memo-save').click(); await wait();
{ const s2 = await one('memo_s2'); ok('memo_period_no_ask', (await scope().count()) === 0 && s2.title === '検査 申し送り 日も変えた' && s2.endDate === D(5) && (await memoN()) === 6, s2); }

// ── 予定 ──
const chips = (title) => page.locator(`[title="${title}"]`);
const openEdit = async (title, n) => { await chips(title).nth(n).click(); await wait(400); await page.locator('button:visible', { hasText: /^編集$/ }).last().click(); await wait(400); };
const setTitle = async (t) => { await page.getByTestId('sch-modal').locator('input').first().fill(t); await wait(100); };
// ⑦ 1 日だけの予定は聞かない
await openEdit('検査 予定 1日', 0); await setTitle('検査 予定 1日（直した）'); await page.getByTestId('sch-modal-save').click(); await wait();
ok('ev_single_no_ask', (await scope().count()) === 0 && (await one('ev_s4')).title === '検査 予定 1日（直した）');
// ⑧ 3 日続く予定の 2 日目 → この日の分だけ → 元は 12/10 を抜く・12/10 は新しい 1 件(お知らせは配信しない)
ok('ev_chips_3', (await chips('検査 予定 3日').count()) === 3);
await openEdit('検査 予定 3日', 1); await setTitle('検査 予定 中日だけ直した'); await page.getByTestId('sch-modal-save').click(); await wait(400);
{ const t = (await scope().count()) ? await scope().innerText() : ''; ok('ev_ask', /予定を直します/.test(t) && /3日分/.test(t) && /12\/10（木）の分だけ直す/.test(t), t); }
await page.getByTestId('edit-scope-day').click(); await wait();
{ const L = await evs(); const s1 = L.find(e => e.id === 'ev_s1'); const nw = L.find(e => e.title === '検査 予定 中日だけ直した');
  ok('ev_day_base', !!s1 && s1.title === '検査 予定 3日' && s1.date === D(0) && s1.endDate === D(2) && (s1.skipDates || []).join() === D(1), s1);
  ok('ev_day_new', !!nw && nw.id !== 'ev_s1' && nw.date === D(1) && !nw.endDate && nw.copyOf === 'ev_s1' && nw.notify === false && !nw.kind, nw);
  ok('ev_day_modal_closed', (await page.getByTestId('sch-modal').count()) === 0 && (await chips('検査 予定 3日').count()) === 2 && (await chips('検査 予定 中日だけ直した').count()) === 1); }
// ⑨ 残りの 2 日(12/9・12/11) → すべて → 行は増えず、番号も同じ
{ const n0 = await evN(); await openEdit('検査 予定 3日', 0); await setTitle('検査 予定 すべて直した'); await page.getByTestId('sch-modal-save').click(); await wait(400);
  const t = (await scope().count()) ? await scope().innerText() : ''; ok('ev_all_2days', /すべての日を直す（2日分）/.test(t), t);
  await page.getByTestId('edit-scope-all').click(); await wait();
  const s1 = await one('ev_s1'); ok('ev_all', !!s1 && s1.title === '検査 予定 すべて直した' && (s1.skipDates || []).join() === D(1) && (await evN()) === n0, s1); }
// ⑩ 毎週の予定 12/9 の回 → この回だけ → 元は 12/9 を消した日に・12/9 は繰り返しなしの 1 件
await openEdit('検査 毎週の予定', 1); await setTitle('検査 毎週の予定 この回だけ'); await page.getByTestId('sch-modal-save').click(); await wait(400);
{ const t = (await scope().count()) ? await scope().innerText() : ''; ok('rep_ask', /繰り返し（毎週/.test(t) && /12\/9（水）の回だけ直す/.test(t) && /12\/9（水）から先をすべて直す/.test(t) && /すべての回を直す/.test(t) && (await page.getByTestId('edit-scope-pick').count()) === 0, t); }
await page.getByTestId('edit-scope-day').click(); await wait();
{ const L = await evs(); const s2 = L.find(e => e.id === 'ev_s2'); const nw = L.find(e => e.title === '検査 毎週の予定 この回だけ');
  ok('rep_one_base', !!s2 && s2.title === '検査 毎週の予定' && s2.repeat === 'weekly' && (s2.skipDates || []).join() === D(0), s2);
  ok('rep_one_new', !!nw && nw.date === D(0) && !nw.repeat && nw.start === '10:00' && nw.copyOf === 'ev_s2', nw);
  ok('rep_one_chips', (await chips('検査 毎週の予定 この回だけ').count()) === 1); }
// ⑪ 毎週の予定 12/16 の回 → この日から先 → 元は 12/15 まで・12/16 から新しい繰り返し
{ const n = await chips('検査 毎週の予定').count(); // 12/2・12/16・12/23・12/30
  await openEdit('検査 毎週の予定', 1); await setTitle('検査 毎週の予定 これから先'); await page.getByTestId('sch-modal-save').click(); await wait(400);
  await page.getByTestId('edit-scope-from').click(); await wait();
  const L = await evs(); const s2 = L.find(e => e.id === 'ev_s2'); const nw = L.find(e => e.title === '検査 毎週の予定 これから先');
  ok('rep_from_base', !!s2 && s2.title === '検査 毎週の予定' && s2.repeatUntil === '2026-12-15' && (s2.skipDates || []).join() === D(0), s2);
  ok('rep_from_tail', !!nw && nw.date === '2026-12-16' && nw.repeat === 'weekly' && !nw.skipDates && nw.copyOf === 'ev_s2', nw);
  ok('rep_from_chips', (await chips('検査 毎週の予定').count()) === 1 && (await chips('検査 毎週の予定 これから先').count()) === n - 1, [n, await chips('検査 毎週の予定').count(), await chips('検査 毎週の予定 これから先').count()]); }
// ⑫ 毎週のタスク 12/9 の回 → すべての回 → 行は増えず、済みもそのまま。最初の回(12/2)では「から先」を出さない
await openEdit('検査 毎週タスク', 0); await setTitle('検査 毎週タスク（直した）'); await page.getByTestId('sch-modal-save').click(); await wait(400);
ok('task_first_no_from', (await scope().count()) === 1 && (await page.getByTestId('edit-scope-from').count()) === 0 && /タスクを直します/.test(await scope().innerText()));
{ const n0 = await evN(); await page.getByTestId('edit-scope-all').click(); await wait();
  const s3 = await one('ev_s3'); ok('task_all', !!s3 && s3.title === '検査 毎週タスク（直した）' && s3.repeat === 'weekly' && Object.keys(s3.done || {}).length === 2 && (await evN()) === n0, s3); }
// ⑬ 毎週のタスク 12/9 の回 → この回だけ → 済みはその回の分だけ新しい 1 件へ
await openEdit('検査 毎週タスク（直した）', 1); await setTitle('検査 毎週タスク 12/9 だけ'); await page.getByTestId('sch-modal-save').click(); await wait(400);
await page.getByTestId('edit-scope-day').click(); await wait();
{ const L = await evs(); const s3 = L.find(e => e.id === 'ev_s3'); const nw = L.find(e => e.title === '検査 毎週タスク 12/9 だけ');
  ok('task_one', !!s3 && (s3.skipDates || []).join() === D(0) && !!nw && nw.kind === 'task' && nw.date === D(0) && !nw.repeat && Object.keys(nw.done || {}).join() === D(0), [s3 && s3.skipDates, nw]); }
// ⑭ 繰り返しの決まりを変えたときは聞かない
await openEdit('検査 毎週タスク（直した）', 0); await setTitle('検査 毎週タスク 決まりも変えた'); await page.getByTestId('sch-repeat').selectOption('none').catch(async () => { await page.getByTestId('sch-repeat').locator('select').selectOption('none').catch(() => {}); }); await wait(200);
await page.getByTestId('sch-modal-save').click(); await wait();
{ const s3 = await one('ev_s3'); ok('rep_struct_no_ask', (await scope().count()) === 0 && !!s3 && s3.title === '検査 毎週タスク 決まりも変えた', s3 && [s3.title, s3.repeat]); }
ok('no_native_dialog', dialogs === 0, dialogs);
await page.screenshot({ path: `${process.env.S || '.'}/chk_1130editscope_${PORT}_${VW}.png` });
const bad = Object.entries(R).filter(([, v]) => !v).map(([k]) => k);
console.log(JSON.stringify(R)); console.log(bad.length ? `NG ${bad.join(',')}` : 'ALL OK');
await b.close(); process.exit(bad.length ? 1 : 0);
