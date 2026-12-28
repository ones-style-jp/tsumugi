// 2026-12-28 trial849 本部「日付を設定しないタスクも欲しい。期日は決まっていないけど、やらないといけないこと」
//   期日を決めないタスク(kind:'task' + noDate:true・date は作った日)。
//   A 入力画面の切り替え / B 保存の形 / C カレンダーのます目には出ない・日の欄と一覧に「期日なし」/ D 済みと戻す / E ホーム(期限切れと書かない)
//   F 期日なし → 期日あり・期日あり → 期日なし / G 複製は 日付つき / H 朝の通知とカレンダーの購読(サーバーの決まり) / I スマホの今日の予定
//   実行: node chk/chk_1228nodate.mjs [port]   (見本データ VITE_E2E_DEMO=1 のビルド)
import { chromium } from 'playwright';
import { openTaskCounts } from '../api/_push_plan.js';
import { calItems } from '../api/_ics.js';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) fails++; console.log(`${c ? 'OK ' : 'NG '} ${m}${!c && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const b = await chromium.launch();
const mk = async (vw, vh) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: vw < 700, isMobile: vw < 700 });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addD = (iso, k) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + k); return isoOf(d); };
const today = isoOf(new Date()); const old = addD(today, -10); const tomorrow = addD(today, 1); const later = addD(today, 3);
const seed = (page) => page.evaluate(([today, old, later]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = Date.now();
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = [];
  d.scheduleEvents = (d.scheduleEvents || []).filter(e => !String(e.id).startsWith('ev_nd') && !/検査 (期日|きめない)/.test(String(e.title || '')));
  d.scheduleEvents.push({ id: 'ev_nd_old', kind: 'task', noDate: true, date: old, title: '検査 きめない 前に作った分', start: '', end: '', color: '#047857', _savedAt: now },
    { id: 'ev_nd_dated', kind: 'task', date: later, title: '検査 期日あり 先の日', start: '10:00', end: '', color: '#047857', _savedAt: now },
    { id: 'ev_nd_over', kind: 'task', date: old, title: '検査 期日あり 過ぎた日', start: '', end: '', color: '#047857', _savedAt: now });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); }, [today, old, later]);
const go = async (page, view, day) => { await page.evaluate(([view, day]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, t: Date.now() })); if (day) sessionStorage.setItem('tsumugiSchDay', day); }, [view, day || '']); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const evs = async (page) => (await data(page)).scheduleEvents || [];
const TITLE = '検査 きめないタスク';

// ===== H: サーバーの決まり(ブラウザなし) =====
{ const ctx = { closedDays: [], holidays: [] };
  const T = [{ id: 'a', kind: 'task', noDate: true, date: old, title: 'x' }, { id: 'b', kind: 'task', date: old, title: 'y' }, { id: 'c', kind: 'task', date: today, title: 'z' }, { id: 'd', kind: 'task', noDate: true, date: today, title: 'w', done: { [today]: { by: 'k', at: 1 } } }];
  const c = openTaskCounts(T, today, ctx);
  ok(c.nToday === 1 && c.nOver === 1 && c.nNoDate === 1, 'H 朝の通知: 期日なしは 期限切れに数えない(今日 1・期限切れ 1・期日なし 1・済みは数えない)', c);
  const c2 = openTaskCounts([T[0]], today, ctx);
  ok(c2.nToday + c2.nOver === 0 && c2.nNoDate === 1, 'H 期日なしだけの日は 今日と期限切れが 0(朝の通知は出さない)', c2);
  const items = calItems({ events: T, closedDays: [], holidays: [], colorLabels: [] }, Date.now(), {});
  ok(items.some(it => it.e.id === 'b') && !items.some(it => it.e.id === 'a' || it.e.id === 'd'), 'H カレンダーの購読: 期日なしのタスクは出さない(期日ありは出る)', items.map(it => it.e.id)); }

// ===== iPad / PC =====
{ const { ctx, page } = await mk(1180, 820); await seed(page); await go(page, 'schedule', today);
  if (await page.getByTestId('sch-view-month').count()) { await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(300); }
  // A: 入力画面
  await page.getByTestId('sch-task-add').click(); await page.waitForTimeout(500);
  const sw = page.getByTestId('sch-nodate');
  ok((await sw.count()) === 1 && (await sw.getAttribute('aria-checked')) === 'false' && (await page.getByTestId('sch-start-date').count()) === 1 && (await page.getByTestId('sch-repeat').count()) === 1, 'A タスクの入力に「期日を決めない」の切り替え(はじめは切・日付と繰り返しの欄あり)');
  await sw.click(); await page.waitForTimeout(300);
  ok((await sw.getAttribute('aria-checked')) === 'true' && (await page.getByTestId('sch-start-date').count()) === 0 && (await page.getByTestId('sch-start-time').count()) === 0 && (await page.getByTestId('sch-repeat').count()) === 0 && (await page.getByTestId('sch-remindprev').count()) === 0, 'A 入にすると 日付・時刻・繰り返し・前の日の知らせの欄が消える');
  ok((await page.getByTestId('sch-assignee').count()) === 1 && (await page.getByTestId('sch-ck-new').count()) === 1 && (await page.getByTestId('sch-note').count()) === 1, 'A 担当・チェック項目・メモは そのまま使える');
  await sw.click(); await page.waitForTimeout(200);
  ok((await page.getByTestId('sch-start-date').count()) === 1 && (await page.getByTestId('sch-repeat').count()) === 1, 'A 切に戻すと 日付と繰り返しの欄が戻る');
  await sw.click(); await page.waitForTimeout(200);
  await page.locator('[data-testid="sch-modal"] input[aria-label="やること"]').fill(TITLE);
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(900);
  // B: 保存の形
  let L = await evs(page); let N = L.find(e => e.title === TITLE);
  ok(N && N.kind === 'task' && N.noDate === true && N.date === today && !N.start && !N.repeat && N.remindPrev === undefined, 'B 保存: タスク + 期日なしの印・日付は作った日・時刻と繰り返しなし', N);
  const nid = N && N.id;
  // 予定(タスクでない)の入力には出ない
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(500);
  ok((await page.getByTestId('sch-nodate').count()) === 0, 'A 予定の入力には この切り替えは出ない');
  await page.getByTestId('sch-modal-close').click(); await page.waitForTimeout(400);
  // C: ます目には出ない・日の欄に出る
  const grid = await page.getByTestId('sch-month-grid').innerText();
  ok(!grid.includes('期日なし') && !grid.includes('前に作った分') && grid.includes('先の日'), 'C カレンダーのます目には 期日なしのタスクを出さない(期日ありは出る)');
  const box = page.getByTestId('sch-nodate-box');
  ok((await box.count()) === 1 && (await box.innerText()).includes(TITLE) && (await box.innerText()).includes('前に作った分') && (await box.innerText()).includes('期日なし') && (await box.innerText()).includes('（2件）'), 'C 日の欄の下に「期日を決めていないタスク（2件）」');
  await go(page, 'schedule', later);
  ok((await page.getByTestId('sch-nodate-box').count()) === 1 && (await page.getByTestId('sch-nodate-box').innerText()).includes(TITLE), 'C ほかの日を開いても 出る');
  // 一覧
  await page.getByTestId('sch-view-list').click(); await page.waitForTimeout(500);
  const ln = page.getByTestId('sch-list-nodate');
  ok((await ln.count()) === 1 && (await ln.innerText()).includes(TITLE) && (await ln.innerText()).includes('期日なし') && (await ln.innerText()).includes('2件'), 'C 一覧に「期日を決めていないタスク 2件」');
  const ov = page.getByTestId('sch-list-over');
  ok((await ov.count()) === 1 && (await ov.innerText()).includes('過ぎた日') && !(await ov.innerText()).includes('前に作った分'), 'C 一覧の「日が過ぎたもの」には 入らない(期日ありの過ぎた分だけ)');
  // D: 済みと戻す(一覧 → 日の欄)
  await page.getByTestId(`sch-list-check-${nid}`).click(); await page.waitForTimeout(700);
  L = await evs(page); N = L.find(e => e.id === nid);
  ok(N.done && N.done[today] && !N.done[today].off, 'D 一覧で済みにできる(済みの印は 作った日の鍵)', N.done);
  ok(!(await page.getByTestId('sch-list-nodate').innerText()).includes(TITLE), 'D 済みにすると 一覧から外れる');
  await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(400);
  const bx2 = page.getByTestId('sch-nodate-box');
  ok((await bx2.innerText()).includes(TITLE) && (await bx2.innerText()).includes('（1件）') && (await page.getByTestId(`sch-task-done-${nid}`).count()) === 1, 'D 日の欄には 済みの印つきで残る(戻せる)・件数は 済んでいない分');
  await page.getByTestId(`sch-task-check-${nid}`).click(); await page.waitForTimeout(700);
  L = await evs(page); N = L.find(e => e.id === nid);
  ok(N.done[today].off === true && (await page.getByTestId('sch-nodate-box').innerText()).includes('（2件）'), 'D 戻すと 済んでいないに戻る');
  // E: ホーム
  await go(page, 'dashboard');
  const h1 = page.getByTestId(`home-task-task_${nid}_${today}`), h2 = page.getByTestId(`home-task-task_ev_nd_old_${old}`), h3 = page.getByTestId(`home-task-task_ev_nd_over_${old}`);
  ok((await h1.count()) === 1 && (await h1.innerText()).includes('期日なし'), 'E ホームの本日の業務に「期日なし」で出る(今日作った分)');
  ok((await h2.count()) === 1 && (await h2.innerText()).includes('期日なし') && !(await h2.innerText()).includes('期限切れ'), 'E 前に作った分も「期日なし」(期限切れと書かない)');
  ok((await h3.count()) === 1 && (await h3.innerText()).includes('期限切れ'), 'E 期日ありの過ぎた分は 今までどおり「期限切れ」');
  { const bl = await h3.evaluate(el => getComputedStyle(el).borderLeftWidth + ' ' + getComputedStyle(el).borderLeftColor); ok(bl === '4px rgb(5, 150, 105)' || /^4px /.test(bl), `E ホームのタスクの左の線に色が付く (${bl})`); }
  await page.getByTestId(`home-task-check-task_ev_nd_old_${old}`).click(); await page.waitForTimeout(800);
  L = await evs(page); let O = L.find(e => e.id === 'ev_nd_old');
  ok(O.done && O.done[old] && !O.done[old].off && (await page.getByTestId(`home-task-task_ev_nd_old_${old}`).count()) === 0, 'E ホームで済みにできる・済むと消える');
  // F: 期日なし → 期日あり
  await go(page, 'schedule', today);
  if (await page.getByTestId('sch-view-month').count()) { await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(300); }
  await page.getByTestId(`sch-edit-${nid}`).click(); await page.waitForTimeout(500);
  ok((await page.getByTestId('sch-nodate').getAttribute('aria-checked')) === 'true' && (await page.getByTestId('sch-start-date').count()) === 0, 'F 編集を開くと 切り替えは入のまま');
  await page.getByTestId('sch-nodate').click(); await page.waitForTimeout(300);
  await page.getByTestId('sch-start-date').fill(tomorrow); await page.waitForTimeout(200);
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(900);
  L = await evs(page); N = L.find(e => e.id === nid);
  ok(N && N.noDate === undefined && N.date === tomorrow && N.kind === 'task', 'F 切にして日付を選ぶと ふつうのタスクになる(印が外れる)', N);
  ok((await page.getByTestId('sch-month-grid').innerText()).includes(TITLE), 'F 期日を決めたら カレンダーのます目に出る');
  // F: 期日あり(先の日)→ 期日なし = 今日 / 過ぎた日 → そのまま
  await go(page, 'schedule', later);
  await page.getByTestId('sch-edit-ev_nd_dated').click(); await page.waitForTimeout(500);
  await page.getByTestId('sch-nodate').click(); await page.waitForTimeout(300);
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(900);
  L = await evs(page); let D2 = L.find(e => e.id === 'ev_nd_dated');
  ok(D2 && D2.noDate === true && D2.date === today && !D2.start, 'F 先の日のタスクを 期日なしにすると 今日からホームに出る(日付は今日・時刻なし)', D2);
  await go(page, 'schedule', old);
  await page.getByTestId('sch-edit-ev_nd_over').click(); await page.waitForTimeout(500);
  await page.getByTestId('sch-nodate').click(); await page.waitForTimeout(300);
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(900);
  L = await evs(page); let D3 = L.find(e => e.id === 'ev_nd_over');
  ok(D3 && D3.noDate === true && D3.date === old, 'F 過ぎた日のタスクを 期日なしにしても 日付は変えない(済みの印を保つ)', D3);
  // G: 複製は 日付つき
  await page.getByTestId('sch-copy-ev_nd_over').click(); await page.waitForTimeout(400);
  await page.getByTestId('sch-copy-date').fill(old); await page.waitForTimeout(200);
  await page.getByTestId('sch-copy-date-go').click(); await page.waitForTimeout(800);
  L = await evs(page); const C = L.find(e => e.copyOf === 'ev_nd_over');
  ok(C && C.date === old && C.noDate === undefined && C.kind === 'task', 'G 期日なしのタスクの複製は 選んだ日のタスク(作った日と同じ日でも作れる)', C);
  await ctx.close(); }

// ===== スマホ =====
{ const { ctx, page } = await mk(390, 844); await seed(page); await go(page, 'schedule', today);
  await page.getByTestId('sch-task-add').click(); await page.waitForTimeout(600);
  const sw = page.getByTestId('sch-nodate'); await sw.scrollIntoViewIfNeeded();
  const bx = await sw.boundingBox(); ok(bx && bx.x >= 0 && bx.x + bx.width <= 390, `I スマホ: 切り替えが画面の幅に収まる (${bx && Math.round(bx.x)}〜${bx && Math.round(bx.x + bx.width)})`);
  await sw.click(); await page.waitForTimeout(300);
  ok((await page.getByTestId('sch-start-date').count()) === 0, 'I スマホ: 入にすると 日付の欄が消える');
  await page.getByTestId('sch-modal-close').click(); await page.waitForTimeout(400);
  await go(page, 'dashboard');
  const swipe = (x1, y1, x2, y2) => page.evaluate(([x1, y1, x2, y2]) => { const el = document.elementFromPoint(x1, y1) || document.body; const mk2 = (type, x, y) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y }); return new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true }); }; el.dispatchEvent(mk2('touchstart', x1, y1)); el.dispatchEvent(mk2('touchmove', (x1 + x2) / 2, (y1 + y2) / 2)); el.dispatchEvent(mk2('touchmove', x2, y2)); el.dispatchEvent(mk2('touchend', x2, y2)); }, [x1, y1, x2, y2]);
  const hdr = await page.locator('header.tsu-app-header').boundingBox();
  await swipe(200, Math.round(hdr.y + 20), 205, Math.round(hdr.y + 140)); await page.waitForTimeout(700);
  const row = page.getByTestId('tsu-today-task-ev_nd_old');
  ok((await page.getByTestId('tsu-today-sheet').count()) === 1 && (await row.count()) === 1 && (await row.innerText()).includes('期日なし') && !(await row.innerText()).includes('期限切れ'), 'I スマホ「今日の予定」: 期日なしのタスクが「期日なし」で出る');
  const row2 = page.getByTestId('tsu-today-task-ev_nd_over');
  ok((await row2.count()) === 1 && (await row2.innerText()).includes('期限切れ'), 'I 期日ありの過ぎた分は 今までどおり「期限切れ」');
  await ctx.close(); }
await b.close(); console.log(fails ? `NG ${fails} / ${n}` : `ALL OK ${n}`); process.exit(fails ? 1 : 0);
