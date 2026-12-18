// 2026-12-17 職員向け「新しい機能のご案内(12月17日)」の写真(試験版 trial771 の見本・架空のデータ)
//   node --import ./shot_fictional.mjs staff_shots_1217.mjs --base http://localhost:4173 --out <dir> [--only a,b]
import { chromium } from 'playwright';
import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4173'); const OUT = arg('--out', '.'); const ONLY = arg('--only', '');
const b = await chromium.launch({ args: ['--lang=ja-JP'] });
const NG = /扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川|高橋|田中/;
const guard = async (page, tag) => { const t = await page.locator('body').innerText(); const m = t.match(NG); if (m) { console.log('NG 実在の名前', tag, m[0]); return false; } return true; };
const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const T0 = iso(new Date()); const T1 = iso(new Date(Date.now() + 86400000));
const seedAll = (page, opt) => page.evaluate(({ T0, T1, opt }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const nm = '（見本）つむぎデイサービス', ph = '03-0000-0000'; d.facilityName = nm; d.facilityPhone = ph; d.contactBookConfig = { ...(d.contactBookConfig || {}), facilityName: nm, facilityPhone: ph };
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), name: nm, phone: ph, fax: '03-0000-0001', address: '東京都新宿区西新宿2-8-1', closedDays: [] }; d.holidays = [];
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true, tsusho_keikaku: true };
  const p = d.patients.find(x => x.status === '利用中' && !x.endDate && /要介護/.test(x.careLevel || '')) || d.patients.find(x => x.status === '利用中');
  const st = ((d.diarySettings && d.diarySettings.staff) || []).filter(x => x && x.name); const who = st[0] ? st[0].name : '職員A';
  const ck = [{ id: 'c1', text: '書類をそろえる' }, { id: 'c2', text: 'ケアマネへ FAX' }];
  d.scheduleEvents = [
    { id: 'ev_meet', title: '担当者会議', date: T0, start: '10:00', end: '11:00', patientId: p.id, color: '#6366f1', meetPlace: '自宅', meetReason: '短期目標の更新', _savedAt: Date.now() },
    { id: 'ev_plain', title: '車の点検', date: T0, start: '14:00', end: '15:00', patientId: '', color: '#059669', _savedAt: Date.now() },
    { id: 'tk1', kind: 'task', title: '月の書類の確認', date: T0, assignee: who, checklist: ck, done: { [`${T0}#c1`]: { by: who, at: Date.now() } }, color: '#059669', _savedAt: Date.now() },
    { id: 'm1', kind: 'memo', title: '朝から少し咳があるとご家族から連絡あり。運動は様子を見て軽めにしてください。体温は 2 回測ってください。', date: T0, patientId: p.id, by: who, from: 'ご家族', _savedAt: Date.now() },
    { id: 'm2', kind: 'memo', title: '午後から雨の予報です。送りの前に傘の確認をお願いします。', date: T0, patientId: '', by: who, _savedAt: Date.now() },
    { id: 'm3', kind: 'memo', title: 'あすは車 1 台が点検のため、送迎表を確認してください。', date: T1, patientId: '', by: who, _savedAt: Date.now() },
  ];
  p.careLevel = '要介護2';
  d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id), { id: 'tk_staff', patientId: p.id, planType: 'kaigo', createdAt: 2, createdDate: '令和8年12月1日', longGoal: '近所のスーパーへ一人で買い物に行ける', shortGoal: '段差や階段を手すりにつかまって上り下りできる', honninKibou: 'お風呂に一人で入れるようになりたい', flow: [], services: [{ from: '令和8年12月1日', to: '令和9年5月31日', content: '', jisshi: '', tassei: '', effect: '' }] }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', opt && opt.side ? '1' : '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  return p.id; }, { T0, T1, opt });
const PHONE = { isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
const mk = async (vp, opt) => { const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: (opt && opt.dsf) || 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(opt && opt.mobile ? PHONE : {}) });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const pid = await seedAll(page, opt); return { ctx, page, pid }; };
const go = async (page, view, pid, extra) => { await page.evaluate(({ view, pid, extra }) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: pid || null, date: null, ampm: 'AM', t: Date.now(), ...(extra || {}) })), { view, pid, extra }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2800); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const save = async (page, name, loc, clip) => { if (!(await guard(page, name))) return; const o = { path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 84 }; if (loc) await loc.screenshot(o); else await page.screenshot(clip ? { ...o, clip } : o); console.log('shot', name); };
const FIX = arg('--fixtures', './fixtures');
const want = (n) => !ONLY || ONLY.split(',').includes(n);
const run = async (n, fn) => { if (!want(n)) return; try { await fn(); } catch (e) { console.log('ERR', n, String(e.message || e).slice(0, 200)); } };


const box = async (page, locs, pad = 16, extra = {}) => { const bs = []; for (const l of locs) { const bb = await l.boundingBox().catch(() => null); if (bb) bs.push(bb); } if (!bs.length) return null;
  const vp = page.viewportSize(); const x0 = Math.max(0, Math.min(...bs.map(b => b.x)) - pad - (extra.l || 0)), y0 = Math.max(0, Math.min(...bs.map(b => b.y)) - pad - (extra.t || 0));
  const x1 = Math.min(vp.width, Math.max(...bs.map(b => b.x + b.width)) + pad + (extra.r || 0)), y1 = Math.min(vp.height, Math.max(...bs.map(b => b.y + b.height)) + pad + (extra.b || 0)); return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }; };
const AI = { isPlan: 'yes', docTitle: '通所介護計画書', readable: 'good', planType: 'kaigo', careLevel: '要介護2', createdDate: '2026-06-15', prevDate: '', firstDate: '2025-06-01', author: '見本 相談', authorJob: '生活相談員', cpOffice: '', cpAuthor: '', ninteiFrom: '', ninteiTo: '',
  honninKibou: '歩いて近所のスーパーへ買い物に行きたい', kazokuKibou: '転ばずに家の中で過ごしてほしい', keii: '', shakaiSanka: '', kyotakuKankyo: '', kenkoJotai: '', iryoRisk: '',
  longGoal: '転ばずに自宅の中を安全に歩ける', longSetDate: '2026-06-15', longDueDate: '2026-11-30', longAchieve: '一部',
  shortGoal: '椅子から手を使わずに立ち上がれる', shortSetDate: '2026-06-15', shortDueDate: '2026-11-30', shortAchieve: '達成',
  services: [{ content: '下肢の筋力運動を行う', from: '2026-06-15', to: '2026-11-30', jisshi: '実施', tassei: '達成', effect: '立ち上がりが安定した' }, { content: '集団体操に参加する', from: '2026-06-15', to: '2026-11-30', jisshi: '実施', tassei: '一部', effect: '' }],
  tokki: '', soukatsu: '', saihyokaDate: '', setsumeiDate: '', setsumeisha: '', unsure: ['作成者の職種'] };
const mockAi = (page) => page.route('**/api/ai-draft', async (route) => { if (route.request().method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  await new Promise(r => setTimeout(r, 300)); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(AI) }], stop_reason: 'end_turn', model: 'claude-sonnet-5-5', usage: { input_tokens: 100, output_tokens: 50 } }) }); });

await run('import', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 900 }); await mockAi(page); await go(page, 'tsusho_keikaku', pid);
  await save(page, 'import_btn', null, await box(page, [page.getByTestId('tk-import-open')], 0, { l: 700, r: 60, t: 60, b: 260 }));
  await page.getByTestId('tk-import-open').click(); await page.getByTestId('tk-import').waitFor({ timeout: 5000 });
  await page.getByTestId('tk-import-input').setInputFiles(path.join(FIX, '見本_通所介護計画書.xlsx')); await page.waitForTimeout(400);
  await save(page, 'import_pick', page.locator('[data-testid="tk-import"] > div').first());
  await page.getByTestId('tk-import-run').click(); await page.getByTestId('tk-import-rows').waitFor({ timeout: 15000 }); await page.waitForTimeout(400);
  await save(page, 'import_result', page.locator('[data-testid="tk-import"] > div').first());
  await page.getByTestId('tk-import-save').click(); await page.waitForTimeout(5500);
  await save(page, 'import_banner', null, await box(page, [page.getByTestId('tk-ai-banner')], 12));
  await page.getByTestId('kk-close').click(); await page.waitForTimeout(900);
  await save(page, 'import_list', null, await box(page, [page.getByTestId('tk-imported-tag').first()], 0, { l: 500, r: 700, t: 220, b: 120 })); await ctx.close(); });
await run('goal', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 1000 }); await go(page, 'tsusho_keikaku', pid);
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(900);
  const bt = page.getByTestId('kk-lines-pick').first(); await bt.scrollIntoViewIfNeeded(); await bt.evaluate(e => { const r = e.getBoundingClientRect(); window.scrollBy(0, r.top - 200); }); await page.waitForTimeout(300);
  await save(page, 'goal_btn', null, await box(page, [bt], 10, { r: 900, t: 60, b: 120 }));
  await bt.click(); await page.waitForTimeout(500); const opts = page.getByTestId('kk-lines-pick-opt'); if (await opts.count() > 1) { await opts.nth(0).click(); await opts.nth(2).click(); await page.waitForTimeout(300); }
  await save(page, 'goal_pop', page.getByTestId('kk-lines-pick-pop')); await ctx.close(); });
await run('win', async () => { const { ctx, page, pid } = await mk({ width: 1920, height: 1080 }, { dsf: 1 }); await page.evaluate(() => localStorage.setItem('tsuForceWin', '1')); await go(page, 'tsusho_keikaku', pid);
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1200);
  const bt = page.getByTestId('kk-lines-pick').first(); await bt.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); await save(page, 'win_plan'); await ctx.close(); });
await run('pf', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 900 });
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await page.evaluate(({ pid, PNG }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === pid); const pf = p.personalFile || (p.personalFile = {});
    const f = (id, title, date, cat, extra = {}) => ({ id, categoryId: cat, name: id + '.png', title, fileDate: date, type: 'image', mimeType: 'image/png', data: PNG, uploadedAt: date + 'T09:00:00.000Z', ...extra });
    pf.files = (pf.files || []).filter(x => x.categoryId !== 'cat_teikyohyo' && x.categoryId !== 'cat_5').concat([f('pf_a', 'サービス提供票 12月分', '2026-12-01', 'cat_teikyohyo'), f('pf_b', 'サービス提供票 11月分', '2026-11-01', 'cat_teikyohyo'), f('pf_c', 'サービス提供票 10月分', '2026-10-01', 'cat_teikyohyo'), f('pf_t', '通所介護計画書(前の様式)', '2026-06-15', 'cat_5', { sub: 'tsusho' })]);
    d.tsushoKeikakuRecords.push({ id: 'tk_staff_old', patientId: pid, planType: 'kaigo', createdAt: 1, createdDate: '令和8年6月15日', longGoal: '転ばずに自宅の中を安全に歩ける', shortGoal: '椅子から手を使わずに立ち上がれる', services: [], flow: [] });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, { pid, PNG });
  const openTab = async (label) => { await go(page, 'master', pid); if (!(await page.getByTestId('personal-file-modal').isVisible().catch(() => false))) await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click();
    await page.getByTestId('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
    await page.getByTestId('personal-file-modal').locator('button:visible').evaluateAll((es, l) => { const x = es.find(e => e.innerText.trim() === l); if (x) x.click(); }, label); await page.waitForTimeout(900); };
  await openTab('計画書'); await save(page, 'pf_plan', page.getByTestId('personal-file-modal'));
  await openTab('サービス提供票'); await save(page, 'pf_order', page.getByTestId('personal-file-modal')); await ctx.close(); });
await run('tel', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 900 });
  await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === pid); p.phone = '03-0000-1234'; p.phoneMobile = '090-0000-5678'; p.email = 'mihon@example.com';
    p.emergencyContacts = [{ name: '見本 花子', relation: '長女', phone: '03-0000-4321', phoneMobile: '080-0000-8765', email: 'kazoku@example.com' }]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, pid);
  await go(page, 'master', pid); const tels = page.locator('a[href^="tel:"]:visible, a[href^="mailto:"]:visible');
  const n = await tels.count(); const ls = []; for (let i = 0; i < n; i++) ls.push(tels.nth(i));
  const f = page.getByTestId('pm-fam-tel').first(); if (await f.count()) { await f.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await save(page, 'tel_family', null, await box(page, [f, page.getByTestId('pm-fam-mail').first()], 10, { l: 360, r: 360, t: 80, b: 40 })); }
  await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('a[href^="tel:"]').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await save(page, 'tel_self', null, await box(page, [page.locator('a[href^="tel:"]').first(), page.locator('a[href^="mailto:"]').first()], 10, { l: 300, r: 300, t: 60, b: 20 })); await ctx.close(); });
await run('navi', async () => { const { ctx, page } = await mk({ width: 1366, height: 900 }); await page.addInitScript(() => { try { localStorage.setItem('tsumugiTpDriveAck', String(Date.now())); } catch {} });
  const day = new Date(); day.setDate(day.getDate() + 1); if (day.getDay() === 0) day.setDate(day.getDate() + 1); const D = iso(day);
  await page.evaluate((D) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings.cars = [{ id: 'c1', name: '1号車', type: '', cap: '6' }];
    const act = d.patients.filter(p => p.status === '利用中').slice(0, 4); const dow = new Date(D + 'T00:00:00').getDay(); act.forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.scheduleChangeHistory = []; p.pauseHistory = []; });
    const [A, B, C, E] = act.map(p => p.id);
    d.transportPlans = { [`${D}_AM`]: { cars: { c1: [A, B, C, E].map((pid, i) => ({ pid, t: `8:${30 + i * 5}` })) }, walkers: [], others: [], un: [], dropMode: 'custom', drop: { cars: { c1: [{ pid: A, seat: 2 }, { pid: B, seat: 3 }, { pid: C, seat: 0 }, { pid: E, seat: 1 }] }, walkers: [], others: [], depart: {}, departAuto: {} }, _savedAt: Date.now() } };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, D);
  await page.evaluate((D) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: D, ampm: 'AM', t: Date.now() })), D); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await page.getByTestId(`tp-seatbtn-${D}-AM`).first().click(); await page.waitForTimeout(900);
  const nv = page.getByTestId('tp-seat-navi-c1'); await nv.scrollIntoViewIfNeeded(); await save(page, 'navi_seat', null, await box(page, [nv], 10, { l: 560, r: 420, t: 40, b: 360 })); await ctx.close(); });
await run('diary', async () => { const { ctx, page } = await mk({ width: 1366, height: 900 });
  const D = T0; await page.evaluate((D) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.transportEnabled = true; d.diarySettings.cars = [{ id: 'c1', name: '1号車', type: '', cap: '8' }];
    const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 3); const [A, B, C] = ps; ps.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; if (p.startDate && p.startDate > '2026-10-01') p.startDate = '2026-10-01'; });
    d.transportPlans = { [`${D}_AM`]: { cars: { c1: [{ pid: B.id, t: '8:40' }, { pid: C.id, t: '8:50' }] }, walkers: [], others: [{ pid: A.id, t: '', why: 'ご家族の車' }], un: [], dropMode: 'custom',
      drop: { cars: { c1: [{ pid: A.id }, { pid: C.id }] }, walkers: [], others: [{ pid: B.id, why: '長女様が職場から直接お迎えに来られて、そのまま通院先へ向かう' }], depart: {}, departAuto: {} }, _savedAt: Date.now() - 60000 } };
    d.diaryLogs = d.diaryLogs || {}; delete d.diaryLogs[`${D}_AM`]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, D);
  await go(page, 'diary'); const a = page.getByTestId('diary-other-why-pick').first(), c = page.getByTestId('diary-other-why-drop').first(); await a.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const tb = await a.locator('xpath=ancestor::table[1]').boundingBox(); const r = await box(page, [a, c], 0, { t: 130, b: 60 }); if (tb && r) { r.x = tb.x; r.width = Math.min(tb.width, 1366 - tb.x); }
  await save(page, 'diary_other', null, r); await ctx.close(); });
await run('abs', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 900 }); const t = new Date(); const absDay = iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1));
  await page.evaluate(({ pid, absDay }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === pid); p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; if (p.startDate > '2025-01-01') p.startDate = '2025-01-01';
    const dd = new Date(absDay + 'T00:00:00'); const md = `${dd.getMonth() + 1}月${dd.getDate()}日`; d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === pid && r.date === md));
    d.ticketRecords.push({ id: `t_ao_${absDay}`, patientId: pid, name: p.name, kana: p.kana || '', date: md, year: dd.getFullYear(), status: '欠席', tokki: 'その他（お孫さんの運動会）', exercises: {} });
    d.faxDataStore = { ...(d.faxDataStore || {}) }; delete d.faxDataStore[`${absDay}_${pid}`]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, { pid, absDay });
  await page.evaluate(({ pid, absDay }) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'absence_fax', pid, t: Date.now(), ampm: 'AM' })); sessionStorage.setItem('tsumugiOpenFax', JSON.stringify({ type: 'absence', patientId: pid, date: absDay })); }, { pid, absDay });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
  const lb = page.locator('span', { hasText: /^理由：$/ }).first(); await lb.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await save(page, 'abs_reason', null, await box(page, [lb], 8, { r: 640, t: 110, b: 160 })); await ctx.close(); });
await b.close();
