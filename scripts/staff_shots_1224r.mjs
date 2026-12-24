// 2026-12-16 職員向け「新しい機能のご案内」の写真(安定版の見本・架空のデータ)
//   node --import ./shot_fictional.mjs staff_shots_1224r.mjs --base http://localhost:4173 --out <dir> [--only a,b]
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

// ★ 2026-12-24: 12/16 の冊子の改訂(本部「計画書の写真を 新しい画面に」「担当者会議の『会議の準備』も入れて」)。安定版(4173)で撮る
//   --only keikaku,meet
await run('keikaku', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 1000 }, { side: true }); await go(page, 'keikaku_yotei');
  await save(page, 'r_kk_yotei');
  await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go(page, 'tsusho_keikaku', pid); await save(page, 'r_kk_flow');
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200); await save(page, 'r_kk_top');
  const bt = page.getByTestId('tk-svc-from-goals'); await bt.scrollIntoViewIfNeeded(); await bt.click(); await page.waitForTimeout(600);
  const toTop = async (loc, off) => { await loc.evaluate((e, off) => { let n = e.parentElement; while (n && !(n.scrollHeight > n.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement; const r = e.getBoundingClientRect(); if (n) n.scrollTop += r.top - off; else window.scrollBy(0, r.top - off); }, off); await page.waitForTimeout(400); };
  await toTop(bt, 230); await save(page, 'r_kk_svc');
  const ev = page.getByTestId('tk-eval-toggle'); await toTop(ev, 230); await save(page, 'r_kk_eval1'); await ev.click(); await page.waitForTimeout(500); await toTop(ev, 230); await save(page, 'r_kk_eval2');
  await ctx.close(); });

await run('meet', async () => { const { ctx, page, pid } = await mk({ width: 1366, height: 900 });
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = { ...(d.systemSettings || {}), meetPackPin: '246813' }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  // 各種設定 → ログイン → 会議用の番号
  await go(page, 'settings'); await page.getByTestId('settings-vtab-login').click().catch(() => {}); await page.waitForTimeout(700);
  const card = page.getByTestId('meetpin-card'); if (await card.count()) { await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await save(page, 'r_meet_pin', card); } else console.log('no meetpin-card');
  // 分析(個人)の「会議の準備」
  await go(page, 'dash_personal', pid); await page.getByTestId('dash-meet-prep').first().scrollIntoViewIfNeeded(); await save(page, 'r_meet_dash');
  await page.getByTestId('dash-meet-prep').first().click(); await page.waitForTimeout(700); await save(page, 'r_meet_prep', page.getByTestId('meet-prep-modal'));
  await page.getByTestId('meet-prep-go').click(); await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 }).catch(() => console.log('no done')); await page.waitForTimeout(500); await save(page, 'r_meet_done', page.getByTestId('meet-prep-modal'));
  await page.getByTestId('meet-prep-close').click().catch(() => {}); await page.waitForTimeout(300);
  // 控えの画面(番号 → 中身)
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-meet-pack-open'))); await page.getByTestId('meet-pack-pin').waitFor({ timeout: 8000 }); await page.waitForTimeout(500); await save(page, 'r_meet_open');
  await page.getByTestId('meet-pack-pin-input').fill('246813'); await page.getByTestId('meet-pack-unlock').click(); await page.getByTestId('meet-pack-view').waitFor({ timeout: 20000 }); await page.waitForTimeout(1500); await save(page, 'r_meet_view');
  const tabs = await page.locator('[data-testid^="meet-pack-tab-"]').evaluateAll(es => es.map(e => e.getAttribute('data-testid') + '=' + (e.innerText || '').trim())); console.log('tabs', tabs.join(' / '));
  const tm = page.getByTestId('meet-pack-tab-meet'); if (await tm.count()) { await tm.click(); await page.waitForTimeout(700); await save(page, 'r_meet_view_meet'); }
  await ctx.close(); });
await b.close();
