// 2026-12-16 職員向け「新しい機能のご案内」の写真(安定版の見本・架空のデータ)
//   node --import ./shot_fictional.mjs staff_shots_1216.mjs --base http://localhost:4173 --out <dir> [--only a,b]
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
const want = (n) => !ONLY || ONLY.split(',').includes(n);
const run = async (n, fn) => { if (!want(n)) return; try { await fn(); } catch (e) { console.log('ERR', n, String(e.message || e).slice(0, 200)); } };

await run('home', async () => { const { ctx, page } = await mk({ width: 1366, height: 900 }); await go(page, 'dashboard'); await save(page, 'home');
  await page.getByTestId('memo-open-m1').first().click(); await page.waitForTimeout(500); await save(page, 'memo_detail', page.getByTestId('memo-detail'));
  await page.getByTestId('memo-detail-close').click(); await page.waitForTimeout(300);
  await page.getByTestId('home-today-event-ev_meet').click(); await page.waitForTimeout(600); await save(page, 'meet_event'); await ctx.close(); });
await run('back', async () => { const { ctx, page } = await mk({ width: 1366, height: 900 }); await go(page, 'dashboard');
  await page.evaluate(() => { const x = [...document.querySelectorAll('div,button')].filter(e => e.children.length <= 2 && e.innerText && e.innerText.trim() === '日誌').pop(); if (x) x.click(); }); await page.waitForTimeout(1500);
  await save(page, 'back_chip', null, { x: 0, y: 0, width: 1366, height: 130 }); await ctx.close(); });
await run('cal', async () => { const { ctx, page } = await mk({ width: 1366, height: 900 }); await go(page, 'schedule');
  if (await page.getByTestId('sch-view-month').count()) { await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(500); }
  await save(page, 'cal_month');
  await page.getByTestId('sch-view-list').click(); await page.waitForTimeout(600); await save(page, 'cal_list');
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(500); await page.locator('[data-testid="sch-modal"] input').first().fill('見本の予定'); await page.waitForTimeout(200);
  await page.getByTestId('sch-modal-close').click(); await page.waitForTimeout(500); await save(page, 'unsaved_guard', page.locator('[data-testid="tsu-guard-ask"]').first()); await ctx.close(); });
await run('record', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 900 });
  await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === pid); const dow = new Date().getDay(); p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.scheduleChangeHistory = []; p.pauseHistory = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, pid);
  await go(page, 'record'); const row = page.locator(`tr[data-rv-pid="${pid}"]`).first(); await row.locator('select').first().selectOption('欠席'); await page.waitForTimeout(600);
  const fp = page.getByTestId('rv-abs-from'); if (await fp.count()) { await save(page, 'record_absent_from'); } else console.log('no rv-abs-from'); await ctx.close(); });
await run('phone', async () => { const { ctx, page } = await mk({ width: 390, height: 844 }, { mobile: true, dsf: 2 }); await go(page, 'dashboard'); await save(page, 'phone_home');
  await go(page, 'record'); await save(page, 'phone_record'); await ctx.close(); });
await run('keikaku', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 1000 }); await go(page, 'tsusho_keikaku', pid);
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(900);
  await save(page, 'keikaku_top');
  const bt = page.getByTestId('tk-svc-from-goals'); await bt.scrollIntoViewIfNeeded(); await bt.click(); await page.waitForTimeout(600);
  await bt.evaluate(e => { const r = e.getBoundingClientRect(); window.scrollBy(0, r.top - 90); }); await page.waitForTimeout(400); await save(page, 'keikaku_svc'); await page.evaluate(() => window.scrollBy(0, 560)); await page.waitForTimeout(300); await save(page, 'keikaku_svc2');
  const mic = page.getByTestId('kk-mic').first(); if (await mic.count()) { await mic.scrollIntoViewIfNeeded(); const mb = await mic.boundingBox(); await save(page, 'keikaku_mic', null, { x: Math.max(0, mb.x - 520), y: Math.max(0, mb.y - 30), width: 600, height: 150 }); }
  await ctx.close(); });
await run('pf', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 900 }); await go(page, 'master', pid);
  await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click(); await page.getByTestId('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
  const pfm = page.getByTestId('personal-file-modal');
  await pfm.locator('button:visible').evaluateAll(es => { const x = es.find(e => e.innerText.trim() === '計画書'); if (x) x.click(); }); await page.waitForTimeout(800); await save(page, 'pf_plan3');
  await ctx.close(); });
await run('ticket', async () => { const { ctx, page } = await mk({ width: 1366, height: 900 }); await go(page, 'ticket');
  await page.getByTestId('tk-batch').click(); await page.waitForTimeout(900); await save(page, 'ticket_batch'); await ctx.close(); });
await run('transport', async () => { const { ctx, page } = await mk({ width: 1366, height: 900 }); await go(page, 'transport'); await save(page, 'transport'); await ctx.close(); });
await b.close();
