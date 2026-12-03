// 2026-12-03 安定版 1203c〜1203e の写真: タスクの入力画面(休みの日・担当・前の日・チェック項目)・予定の確認(もとは・チェック)・ホームのタスク・提供記録の「脈だけ再検」
//   使い方: node --import ./scripts/shot_fictional.mjs scripts/manual_shots_1203.mjs --base http://localhost:4173 --out public/manual/img
import { chromium, devices } from 'playwright';
import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4175'); const OUT = arg('--out', 'public/manual/img');
const b = await chromium.launch();
const guard = async (page) => { const t = await page.locator('body').innerText(); if (/扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川/.test(t)) { console.log('NG: 実在の名前'); process.exit(1); } };
const facility = (d) => { const nm = '（見本）つむぎデイサービス', ph = '03-0000-0000'; d.facilityName = nm; d.facilityPhone = ph; d.contactBookConfig = { ...(d.contactBookConfig || {}), facilityName: nm, facilityPhone: ph }; d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), name: nm, phone: ph, fax: '03-0000-0001', address: '東京都新宿区西新宿2-8-1' }; };
const boot = async (ctx) => { const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const pid = await page.evaluate((src) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); (new Function('d', src))(d); const p = d.patients.find(x => x.status === '利用中' && !x.endDate); p.personalFile = { ...(p.personalFile || {}), meetings: [] }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return p.id; }, `(${facility.toString()})(d)`);
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 82 }); console.log('shot', name); };
  return { page, pid, shot }; };
const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const go = async (page, view, extra) => { await page.evaluate(({ view, extra }) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, t: Date.now(), ...(extra || {}) })); }, { view, extra }); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(3000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 300 }).catch(() => {}); await guard(page); };
// 見本のタスク(日曜が休み)。T = 今日から 2〜28 日先の日曜(その前の土曜にずれる)
const t0 = new Date(); let T = null; for (let k = 2; k <= 28; k++) { const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + k); if (d.getDay() === 0 && d.getDate() <= 28) { T = d; break; } }
const Sat = iso(new Date(T.getFullYear(), T.getMonth(), T.getDate() - 1)); const B = iso(new Date(T.getFullYear(), T.getMonth() - 1, T.getDate())); const today = iso(t0);
const seedTasks = (page) => page.evaluate(({ B, Sat, today }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [0] }; d.holidays = [];
  const st = ((d.diarySettings && d.diarySettings.staff) || []).filter(x => x && x.name); const who = st[0] ? st[0].name : '';
  d.scheduleEvents = (d.scheduleEvents || []).filter(e => !String(e.id).startsWith('man1203_'));
  const ck = [{ id: 'c1', text: '書類をそろえる' }, { id: 'c2', text: 'ケアマネへ FAX' }, { id: 'c3', text: '控えをファイルへ' }];
  d.scheduleEvents.push({ id: 'man1203_a', kind: 'task', title: '月の書類の確認', date: B, repeat: 'monthly', repeatEvery: 1, closedShift: 'before', assignee: who, remindPrev: true, checklist: ck, done: { [`${Sat}#c1`]: { by: who, at: Date.now() }, [B]: { by: who, at: Date.now() } }, color: '#059669', _savedAt: Date.now() });
  d.scheduleEvents.push({ id: 'man1203_b', kind: 'task', title: '送迎表の確認', date: today, assignee: who, checklist: ck.slice(0, 2), done: { [`${today}#c1`]: { by: who, at: Date.now() } }, color: '#059669', _savedAt: Date.now() });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return who; }, { B, Sat, today });
// 1) タスクの入力画面(縦に長いので高い画面で)
{ const ctx = await b.newContext({ viewport: { width: 1180, height: 1500 }, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const { page, shot } = await boot(ctx);
  const who = await seedTasks(page); await go(page, 'schedule');
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(500); await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(400);
  await page.locator('[data-testid="sch-modal"] input').first().fill('月の書類の確認');
  await page.getByTestId('sch-repeat').selectOption('monthly'); await page.waitForTimeout(300);
  if (who) { await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(300); await page.locator(`[data-testid="sch-assignee-opt"][data-value="${who}"]`).first().click(); await page.waitForTimeout(200); }
  await page.getByTestId('sch-remindprev').click(); await page.waitForTimeout(150);
  for (const tx of ['書類をそろえる', 'ケアマネへ FAX', '控えをファイルへ']) { await page.getByTestId('sch-ck-new').fill(tx); await page.getByTestId('sch-ck-add').click(); await page.waitForTimeout(120); }
  const m = page.getByTestId('sch-modal'); await m.screenshot({ path: path.join(OUT, 'dec_task_form.jpg'), type: 'jpeg', quality: 82 }); console.log('shot dec_task_form');
  await ctx.close(); }
// 2) 予定の確認(休みでずらした回・チェック項目)と 3) ホームのタスク
{ const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const { page, shot } = await boot(ctx);
  await seedTasks(page); await go(page, 'schedule');
  if (await page.getByTestId('sch-view-month').count()) { await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(300); }
  const cell = page.locator(`[data-ds="${Sat}"]`).first();
  if (await cell.count()) { await cell.locator('text=月の書類の確認').first().click(); await page.waitForTimeout(600); const pop = page.getByTestId('sch-evd-checks').locator('xpath=ancestor::div[contains(@style,"border-radius: 18px")]').first(); if (await pop.count()) await pop.screenshot({ path: path.join(OUT, 'dec_task_detail.jpg'), type: 'jpeg', quality: 82 }); else await shot('dec_task_detail'); console.log('shot dec_task_detail'); }
  else console.log('no Sat cell');
  await go(page, 'dashboard'); const hero = page.getByTestId('home-hero'); if (await hero.count()) { await hero.screenshot({ path: path.join(OUT, 'dec_home_task.jpg'), type: 'jpeg', quality: 82 }); console.log('shot dec_home_task'); } else await shot('dec_home_task');
  await ctx.close(); }
// 4) 提供記録の「脈だけ再検」(午後の 1 人)
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const { page } = await boot(ctx);
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const p = d.patients.find(x => x.status === '利用中' && !x.endDate); const dow = t.getDay();
    p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'PM'; p.scheduleChangeHistory = []; p.pauseHistory = []; d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const md = `${t.getMonth() + 1}月${t.getDate()}日`; d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === p.id && r.date === md));
    d.ticketRecords.push({ id: 'man1203_bp', patientId: p.id, name: p.name, kana: p.kana || '', date: md, year: t.getFullYear(), status: '出席', temp_PM: '36.4', bpUpSt_PM: '', bpDnSt_PM: '', plSt_PM: '81', exercises: {}, tokki: '', bpRe: [{ phase: 'St', ampm: 'PM', n: 1, up: '101', dn: '62', pl: '93', time: '13:46', at: 'm#1' }], _savedAt: Date.now() });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return p.id; });
  await go(page, 'record', { ampm: 'PM' });
  const row = page.locator(`tr[data-rv-pid="${pid}"]`).first(); if (await row.count()) { await page.evaluate((pid) => { document.querySelectorAll('#record-table tbody tr').forEach(tr => { if (tr.getAttribute('data-rv-pid') !== String(pid)) tr.style.display = 'none'; }); }, pid); await page.waitForTimeout(300); const bb = await row.boundingBox(); const head = await page.locator('#record-table thead').first().boundingBox().catch(() => null); const y0 = head ? Math.min(head.y, bb.y) : bb.y; await page.screenshot({ path: path.join(OUT, 'dec_bp_recheck.jpg'), type: 'jpeg', quality: 82, clip: { x: bb.x, y: y0, width: Math.min(760, bb.width), height: bb.y + bb.height - y0 } }); console.log('shot dec_bp_recheck'); } else console.log('no row');
  await ctx.close(); }
await b.close();
