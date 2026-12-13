// 2026-12-12 trial735: 画面で作った予定・タスクの形のまま、カレンダーを外に出す文(api/_ics.js)に通す
//   実行: node chk/chk_1212calshape.mjs [port]
import { chromium, devices } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const mk = async (vp) => { const ctx = await b.newContext({ ...(vp.viewport ? vp : { viewport: vp }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); const dlg = []; page.on('dialog', d => { dlg.push(d.message()); if (page.__dismiss) d.dismiss(); else d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page, dlg }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, p, x]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })); Object.entries(x || {}).forEach(([k, val]) => sessionStorage.setItem(k, val)); }, [view, pid, extra]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));

// ===== 画面で本当に作った予定・タスクの形のまま、外に出す文(api/_ics.js)に通す =====
import { buildIcs } from '../api/_ics.js';
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.scheduleEvents = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  await go(page, 'schedule');
  // 予定(時刻つき)
  await page.getByTestId('sch-add').click(); await page.waitForTimeout(500);
  await page.locator('[data-testid="sch-modal"] input[placeholder="タイトルまたは予定を説明"]').fill('検査の行事');
  await page.getByTestId('sch-start-time').fill('14:00'); await page.getByTestId('sch-end-time').fill('15:30');
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  // 予定(終日)
  await page.getByTestId('sch-add').click(); await page.waitForTimeout(500);
  await page.locator('[data-testid="sch-modal"] input[placeholder="タイトルまたは予定を説明"]').fill('検査の終日');
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  // タスク
  await page.getByTestId('sch-add').click(); await page.waitForTimeout(500);
  await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(300);
  await page.locator('[data-testid="sch-modal"] input[placeholder^="やること"]').fill('検査のタスク');
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  const d = await data(page); const ev = d.scheduleEvents || [];
  ok(ev.length === 3, `S 画面で 予定 2 件とタスク 1 件を作れた (${ev.length})`);
  const names = {}; (d.patients || []).forEach(p => { names[String(p.id)] = p.name; });
  const ics = buildIcs({ events: ev, colorLabels: (d.systemSettings || {}).scheduleColorLabels || [], closedDays: [0], holidays: [], names, storeName: '見本デイ' }, Date.now());
  const v = ics.split('BEGIN:VEVENT').slice(1).map(x => x.split('END:VEVENT')[0].replace(/\r\n /g, ''));
  const t = new Date(); const ymd = `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}`;
  const a = v.find(x => x.includes('検査の行事')), b2 = v.find(x => x.includes('検査の終日')), c = v.find(x => x.includes('検査のタスク'));
  ok(v.length === 3, `S 3 件とも外に出す文に入る (${v.length})`);
  ok(!!a && a.includes(`DTSTART:${ymd}T050000Z`) && a.includes(`DTEND:${ymd}T063000Z`), 'S 時刻つきの予定: 14:00〜15:30 が UTC の 05:00〜06:30 になる');
  ok(!!b2 && b2.includes(`DTSTART;VALUE=DATE:${ymd}`), 'S 時刻なしの予定: 終日で出る');
  ok(!!c && /SUMMARY:タスク：検査のタスク/.test(c) && c.includes(`DTSTART;VALUE=DATE:${ymd}`), 'S タスク: 「タスク：…」で終日に出る');
  await ctx.close(); }
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
