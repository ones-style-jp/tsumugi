// 2026-11-30 カレンダー(ユーザー「退所された方は表示しなくていい」「来月分も表示されていたら、そっちに予定があった場合はそれも表示してほしい」)
//   ① 要注意(認定有効期間の終了)・誕生日: 利用終了日を過ぎた方(状態が利用中・休止のままでも)と、状態が退所の方は出さない。利用終了日がまだ先の方・利用中の方は出す
//   ② 月の表の前の月・次の月のマスにも、予定・タスク・申し送り・誕生日・要注意が出る(今月のマスと同じ)
//   実行: node scripts/chk_1130cal.mjs [--port 4175]   ※見本データだけ
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] || '4175'); })();
const r = {};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const add = (s, n) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const T = new Date(); const TODAY = iso(T); const Y = T.getFullYear(), M = T.getMonth() + 1;
const lastDay = new Date(Y, M, 0); const firstDow = new Date(Y, M - 1, 1).getDay();
// 今月の表に出ている「ほかの月」のマス: 次の月の 1 日(月末が土曜でなければ)／前の月の末日(1 日が日曜でなければ)
const OTHER = lastDay.getDay() !== 6 ? add(iso(lastDay), 1) : (firstDow !== 0 ? add(`${Y}-${String(M).padStart(2, '0')}-01`, -1) : '');
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const names = await page.evaluate(([TODAY, YEST, FUT, OTHER]) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate && (x.name || '').trim()).slice(0, 6); const [a, bb, c, dd, e, f] = ps;
  (d.patients || []).forEach(x => { if (x.careLevelTo === TODAY || x.careLevelTo === OTHER) x.careLevelTo = ''; if (String(x.birthDate || '').slice(5) === TODAY.slice(5)) x.birthDate = '1940-01-02'; });
  const bd = `1940-${TODAY.slice(5)}`;
  a.careLevelTo = TODAY; a.birthDate = bd;                                         // 利用中 → 出る
  bb.careLevelTo = TODAY; bb.birthDate = bd; bb.endDate = YEST;                    // 利用終了日を過ぎた(状態は利用中のまま) → 出ない
  c.careLevelTo = TODAY; c.birthDate = bd; c.status = '退所';                      // 状態が退所 → 出ない
  dd.careLevelTo = TODAY; dd.birthDate = bd; dd.status = '休止'; dd.endDate = YEST; dd.pauseHistory = [{ reason: '入院', fromDate: YEST, toDate: '' }]; // 休止のまま利用終了 → 出ない
  e.careLevelTo = TODAY; e.birthDate = bd; e.endDate = FUT;                        // 利用終了日がまだ先 → 出る
  if (OTHER) { f.careLevelTo = OTHER; f.birthDate = `1940-${OTHER.slice(5)}`; }    // ほかの月のマス
  d.scheduleEvents = (d.scheduleEvents || []).filter(x => !/^chk_1130/.test(String(x.id)));
  if (OTHER) { d.scheduleEvents.push({ id: 'chk_1130_ev', date: OTHER, start: '10:00', end: '11:00', title: '見本の次の月の予定', note: '', color: '#3b82f6', _savedAt: Date.now() });
    d.scheduleEvents.push({ id: 'chk_1130_task', kind: 'task', date: OTHER, title: '見本の次の月のタスク', color: '#059669', _savedAt: Date.now() });
    d.scheduleEvents.push({ id: 'chk_1130_memo', kind: 'memo', date: OTHER, title: '見本の次の月の申し送り', note: '', _savedAt: Date.now() }); }
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() }));
  return ps.map(x => x.name);
}, [TODAY, add(TODAY, -1), add(TODAY, 20), OTHER]);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 400 }).catch(() => {});
const popNames = async (ds, mark) => { const cell = page.locator(`[data-testid="sch-month-grid"] [data-ds="${ds}"]`); const bdg = cell.locator('span', { hasText: new RegExp(`^${mark}$`) });
  if (!(await bdg.count())) return null; await bdg.first().click(); await page.waitForTimeout(350);
  const txt = await page.evaluate(() => { const el = [...document.querySelectorAll('div')].filter(x => /閉じる/.test(x.innerText || '') && /(要注意|お誕生日|誕生日)/.test(x.innerText || '')).sort((p, q) => p.innerText.length - q.innerText.length)[0]; return el ? el.innerText : ''; });
  await page.locator('button:visible', { hasText: /^閉じる$/ }).last().click().catch(() => {}); await page.waitForTimeout(250); return txt; };
const has = (txt, i) => !!txt && txt.includes(names[i]);
// ① 要注意・誕生日
const ex = await popNames(TODAY, '注'), bd = await popNames(TODAY, '誕');
r.exp_active_shown = has(ex, 0); r.exp_past_end_hidden = !!ex && !has(ex, 1); r.exp_left_hidden = !!ex && !has(ex, 2); r.exp_paused_end_hidden = !!ex && !has(ex, 3); r.exp_future_end_shown = has(ex, 4);
r.bd_active_shown = has(bd, 0); r.bd_past_end_hidden = !!bd && !has(bd, 1); r.bd_left_hidden = !!bd && !has(bd, 2); r.bd_paused_end_hidden = !!bd && !has(bd, 3); r.bd_future_end_shown = has(bd, 4);
// ② ほかの月のマス
if (OTHER) { const cell = page.locator(`[data-testid="sch-month-grid"] [data-ds="${OTHER}"]`); r.other_cell = (await cell.count()) === 1; const t = r.other_cell ? (await cell.innerText()).replace(/\n/g, ' ') : '';
  r.other_event = /見本の次の月の予定/.test(t); r.other_task = /見本の次の月のタスク/.test(t); r.other_memo = /申し送り 1/.test(t);
  const ex2 = await popNames(OTHER, '注'), bd2 = await popNames(OTHER, '誕'); r.other_exp = has(ex2, 5); r.other_bd = has(bd2, 5);
  await cell.click({ position: { x: 5, y: 5 } }); await page.waitForTimeout(400); const body = await page.locator('body').innerText(); r.other_day_list = /見本の次の月の申し送り/.test(body) && /見本の次の月の予定/.test(body);
  console.log('② ほかの月のマス', OTHER, JSON.stringify(t.slice(0, 120))); } else console.log('② 今月の表にほかの月のマスが無い(とばす)');
// ③ 右上の入口(試験版 trial664〜「＋ 追加」。安定版は「予定を追加」のまま=とばす)
if (await page.getByTestId('sch-add').count()) { r.add_label = ((await page.getByTestId('sch-add').innerText()).trim() === '＋ 追加');
  await page.getByTestId('sch-add').click(); await page.waitForTimeout(400);
  r.add_three_kinds = (await page.getByTestId('sch-kind-event').count()) === 1 && (await page.getByTestId('sch-kind-task').count()) === 1 && (await page.getByTestId('sch-kind-memo').count()) === 1;
  await page.getByTestId('sch-modal-close').click().catch(() => {}); } else console.log('③ 「＋ 追加」は無い(安定版)');
await b.close();
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); process.exit(Object.values(r).every(Boolean) ? 0 : 1);
