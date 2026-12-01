// 2026-12-01 trial673 本部の要望「基本のお迎え時間のところで徒歩を選べるように。時間は 8:59／13:24・待ち合わせ場所は事業所に自動で・あとから編集も」の検査(見本ビルド)
//   T 利用者マスタ サービス提供内容「基本のお迎え時間」の「徒歩で来る」
//     1 チェック → 基本利用日の時間が開始の 1 分前(午前/1日 8:59・午後 13:24)・待ち合わせ場所「事業所」・乗車にかかる時間「徒歩」
//     2 外す → 入れる前の時間・場所・分に戻る
//     3 もう一度チェック → 時間と場所を直して保存 → 直した内容で入る(徒歩のまま)
//     4 「乗車にかかる時間」で徒歩を選んでも同じ・分を選ぶと車の方に戻る
//     5 前から徒歩の方: チェックが付いている・外すと 自動の値(開始の 1 分前・「徒歩」の字・事業所)だけ空に、手で直した時間は残る
//     6 開始時間が未入力の店舗: 時間は入れない(場所と徒歩の印だけ)
//     7 スマホでもチェックが見えて押せる・横にはみ出さない
//   W 送迎表の徒歩の欄: 標準が開始の 1 分前(8:59)・1 人ずつ入れた時間はそのまま・保存の中身は変えない
//   使い方: node chk/chk_1201walkmaster.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4175'; const BASE = `http://localhost:${PORT}`;
const b = await chromium.launch(); const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };
const PC = { viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const isoL = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// 送迎表は日曜を出さない → 日曜に回したときは次の月曜で見る
const now = new Date(); if (now.getDay() === 0) now.setDate(now.getDate() + 1); const today = isoL(now);

const boot = async (opt, view, noStart) => { const ctx = await b.newContext(opt); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); R.push(['pageerror', false]); });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await page.evaluate(([view, today, noStart]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.holidays = [];
    d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [], serviceTimeAM: noStart ? '' : '9:00～12:05', serviceTimePM: noStart ? '' : '13:25～16:30' };
    const all = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate); const ps = all.slice(0, 5); all.slice(5).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
    d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'c1', name: '1号車', type: '', cap: '6' }]; d.transportPlans = {}; d.diaryLogs = {}; d.monthlyShifts = {}; d.records = (d.records || []).filter(r => r.date !== today);
    ps.forEach((p, i) => { p.pauseHistory = []; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.status = '利用中'; p.address = `架空市見本町${i + 1}-2-3`; p.pickupType = 'fixed'; p.dropTimeOn = false; p.dropMinutes = ''; });
    const [A, B, C, W, X] = ps;
    // A 車の方(曜日で午前・午後・1日)  B 何も入っていない方  C 前から徒歩の方(「徒歩」の字・自動の値・手で直した時間)  W・X きょうの送迎表の徒歩の方
    A.scheduleAmPm = ['', 'AM', 'AM', 'PM', '', '1日', '']; A.pickupTimes = ['', '8:40', '8:40', '13:05', '', '8:45', '']; A.pickupPlace = '自宅前'; A.pickupMinutes = '3';
    B.scheduleAmPm = ['', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; B.pickupTimes = ['', '', '', '', '', '', '']; B.pickupPlace = ''; B.pickupMinutes = '';
    C.scheduleAmPm = ['', 'AM', 'AM', 'AM', '', '', '']; C.pickupTimes = ['', '徒歩', '8:59', '9:10', '', '', '']; C.pickupPlace = '事業所'; C.pickupMinutes = 'walk';
    [W, X].forEach(p => { p.scheduleAmPm = ['', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.pickupTimes = ['', '', '', '', '', '', '']; p.pickupPlace = ''; p.pickupMinutes = 'walk'; });
    d.transportPlans[`${today}_AM`] = { cars: { c1: [] }, walkers: [{ pid: W.id, t: '徒歩' }, { pid: X.id, t: '9:10' }], others: [], un: [], memo: '', driver: {}, _savedAt: Date.now() - 60000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view.v, pid: view.p != null ? ps[view.p].id : null, date: today, ampm: 'AM', t: Date.now() }));
    return { A: A.id, B: B.id, C: C.id, W: W.id, X: X.id }; }, [view, today, !!noStart]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); return { page, ids, ctx }; };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const pat = async (page, id) => (await data(page)).patients.find(p => p.id === id);
const openTab = async (page) => { await page.evaluate(() => { const m = [...document.querySelectorAll('div.fixed.inset-0[aria-hidden="true"]')].find(e => /bg-black\/50/.test(e.className)); if (m) m.click(); }); await page.waitForTimeout(500);
  await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(600); await page.getByTestId('pm-walk-on').first().scrollIntoViewIfNeeded(); };
// 画面の今の中身: 時間のます(曜日ごとに「時:分」)・待ち合わせ場所・乗車にかかる時間の字・チェック・注意書き
const scr = (page) => page.evaluate(() => { const w = document.querySelector('[data-testid="pm-walk"]'); const g = w.nextElementSibling; const inp = [...g.querySelectorAll('input')].map(i => i.value); const times = []; for (let i = 0; i < inp.length; i += 2) times.push(inp[i] || inp[i + 1] ? `${inp[i]}:${inp[i + 1]}` : '');
  const box = w.parentElement; return { times, place: box.querySelector('[data-testid="pickup-place-sel"]').value, min: box.querySelector('[data-testid="pm-pick-min"]').innerText.trim().slice(0, 4), on: w.querySelector('[data-testid="pm-walk-on"]').checked, note: !!w.querySelector('[data-testid="pm-walk-note"]') }; });
const save = async (page) => { await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1800); };
const eq = (a, b2) => JSON.stringify(a) === JSON.stringify(b2);

// ===== T1〜T3 車の方(午前・午後・1日) =====
{ const { page, ids, ctx } = await boot(PC, { v: 'master', p: 0 }); await openTab(page);
  let s = await scr(page); ok('T0 はじめ: チェックなし・時間と場所は入っていたまま', !s.on && !s.note && eq(s.times, ['8:40', '8:40', '13:05', '8:45']) && s.place === '自宅前' && /3分/.test(s.min), s);
  await page.getByTestId('pm-walk-on').first().check(); await page.waitForTimeout(400); s = await scr(page);
  ok('T1 チェック → 午前と 1 日は 8:59・午後は 13:24', s.on && eq(s.times, ['8:59', '8:59', '13:24', '8:59']), s.times);
  ok('T1 待ち合わせ場所が「事業所」・乗車にかかる時間が「徒歩」・「事業所に着く時間です」と出る', s.place === '事業所' && /徒歩/.test(s.min) && s.note, s);
  await page.getByTestId('pm-walk-on').first().uncheck(); await page.waitForTimeout(400); s = await scr(page);
  ok('T2 外す → 入れる前の時間・場所・分に戻る', !s.on && !s.note && eq(s.times, ['8:40', '8:40', '13:05', '8:45']) && s.place === '自宅前' && /3分/.test(s.min), s);
  await page.getByTestId('pm-walk-on').first().check(); await page.waitForTimeout(300);
  const cells = page.locator('[data-testid="pm-walk"] + div input'); await cells.nth(2).fill('9'); await cells.nth(3).fill('15'); await page.waitForTimeout(200);
  await page.locator('[data-testid="pm-walk"]').locator('xpath=..').locator('[data-testid="pickup-place-sel"]').selectOption('玄関前'); await page.waitForTimeout(300);
  s = await scr(page); ok('T3 チェックのあと、時間と場所を直せる', s.on && eq(s.times, ['8:59', '9:15', '13:24', '8:59']) && s.place === '玄関前', s);
  await save(page); const p = await pat(page, ids.A);
  ok('T3 保存 → 徒歩の印・直した時間・直した場所で入る', p.pickupMinutes === 'walk' && eq(p.pickupTimes, ['', '8:59', '9:15', '13:24', '', '8:59', '']) && p.pickupPlace === '玄関前', { m: p.pickupMinutes, t: p.pickupTimes, pl: p.pickupPlace });
  s = await scr(page); ok('T3 保存のあとも画面はそのまま(徒歩のチェック)', s.on && eq(s.times, ['8:59', '9:15', '13:24', '8:59']) && s.place === '玄関前', s);
  await ctx.close(); }

// ===== T4 「乗車にかかる時間」の徒歩でも同じ =====
{ const { page, ids, ctx } = await boot(PC, { v: 'master', p: 1 }); await openTab(page);
  const bt = page.locator('[data-testid="pm-pick-min"]:visible').first(); await bt.scrollIntoViewIfNeeded(); await bt.click(); await page.waitForTimeout(350);
  await page.locator('[data-testid="pm-pick-min-opt"][data-value="walk"]').click(); await page.waitForTimeout(400);
  let s = await scr(page); ok('T4 「乗車にかかる時間」で徒歩 → チェックが付き、時間 8:59・場所「事業所」', s.on && s.note && s.times.length === 6 && s.times.every(t => t === '8:59') && s.place === '事業所', s);
  await bt.click(); await page.waitForTimeout(350); await page.locator('[data-testid="pm-pick-min-opt"][data-value="3"]').click(); await page.waitForTimeout(400);
  s = await scr(page); ok('T4 分を選ぶ → チェックが外れ、時間と場所は入れる前(空)に・分は 3 分', !s.on && s.times.every(t => t === '') && s.place === '' && /3分/.test(s.min), s);
  await save(page); const p = await pat(page, ids.B); ok('T4 保存 → 車の方(3 分)で入る', p.pickupMinutes === '3' && (p.pickupTimes || []).every(t => !t) && !p.pickupPlace, { m: p.pickupMinutes, t: p.pickupTimes, pl: p.pickupPlace });
  await ctx.close(); }

// ===== T5 前から徒歩の方 =====
{ const { page, ids, ctx } = await boot(PC, { v: 'master', p: 2 }); await openTab(page);
  let s = await scr(page); ok('T5 前から徒歩の方: チェックが付いている', s.on && s.note && s.place === '事業所', s);
  await page.getByTestId('pm-walk-on').first().uncheck(); await page.waitForTimeout(400); s = await scr(page);
  ok('T5 外す → 「徒歩」の字と 8:59 は空に・手で直した 9:10 は残る・場所「事業所」は空に', !s.on && eq(s.times, ['', '', '9:10']) && s.place === '', s);
  await save(page); const p = await pat(page, ids.C); ok('T5 保存 → 徒歩の印が外れる', p.pickupMinutes === '' && eq(p.pickupTimes, ['', '', '', '9:10', '', '', '']) && !p.pickupPlace, { m: p.pickupMinutes, t: p.pickupTimes, pl: p.pickupPlace });
  await ctx.close(); }

// ===== T6 開始時間が未入力の店舗 =====
{ const { page, ctx } = await boot(PC, { v: 'master', p: 0 }, true); await openTab(page);
  await page.getByTestId('pm-walk-on').first().check(); await page.waitForTimeout(400); const s = await scr(page);
  ok('T6 開始時間が未入力: 時間は入れない(元のまま)・場所「事業所」と徒歩の印は入る', s.on && eq(s.times, ['8:40', '8:40', '13:05', '8:45']) && s.place === '事業所' && /徒歩/.test(s.min), s);
  await ctx.close(); }

// ===== T7 スマホ =====
{ const { page, ctx } = await boot(PHONE, { v: 'master', p: 1 }); await openTab(page);
  const g = await page.evaluate(() => { const w = document.querySelector('[data-testid="pm-walk"]'); const l = w.querySelector('label').getBoundingClientRect(); const r = w.getBoundingClientRect(); return { vis: l.width > 0 && l.left >= 0 && l.right <= window.innerWidth + 0.5, inBox: r.right <= window.innerWidth + 0.5, sx: document.documentElement.scrollWidth <= window.innerWidth + 1 }; });
  ok('T7 スマホ: チェックが見える・横にはみ出さない', g.vis && g.inBox && g.sx, g);
  await page.getByTestId('pm-walk-on').first().check(); await page.waitForTimeout(400); const s = await scr(page);
  ok('T7 スマホ: 押すと徒歩になる(8:59・事業所)', s.on && s.times.every(t => t === '8:59') && s.place === '事業所', s);
  await ctx.close(); }

// ===== W 送迎表の徒歩の欄 =====
{ const { page, ids, ctx } = await boot({ ...PC, viewport: { width: 1366, height: 1300 } }, { v: 'transport' });
  const col = page.locator(`[data-tpdrop="walk"][data-tpiso="${today}"][data-tpslot="AM"]`).first(); // 週の表はほかの日も並ぶ → きょうの午前の欄で見る
  const w = col.getByTestId(`tp-walk-time-${ids.W}`).first(), x = col.getByTestId(`tp-walk-time-${ids.X}`).first();
  if (await w.count()) { await w.scrollIntoViewIfNeeded();
    const head = await col.evaluate((c) => { const e = [...c.querySelectorAll('div')].find(d => d.children.length === 0 && /^徒歩（時間＝到着/.test(d.textContent || '')); return e ? e.textContent : null; });
    ok('W1 徒歩の欄の見出しに「標準 8:59」', !!head && /標準 8:59/.test(head), head);
    ok('W2 標準のままの方は 8:59 と出る', (await w.inputValue()) === '8:59', await w.inputValue());
    ok('W3 1 人ずつ入れた時間(9:10)はそのまま', (await x.inputValue()) === '9:10', await x.inputValue());
    const pl = (await data(page)).transportPlans[`${today}_AM`]; ok('W4 開いただけでは保存の中身を変えない(「徒歩」のまま)', eq(pl.walkers.map(m => m.t), ['徒歩', '9:10']), pl.walkers);
    // 標準と同じ時間を打っても、1 人ずつの時間にはしない(保存しない)
    await w.fill('8:59'); await w.blur(); await page.waitForTimeout(500); const pl2 = (await data(page)).transportPlans[`${today}_AM`]; ok('W5 標準と同じ 8:59 を打っても「徒歩」のまま', pl2.walkers[0].t === '徒歩', pl2.walkers[0]);
    await w.fill('9:05'); await w.blur(); await page.waitForTimeout(600); const pl3 = (await data(page)).transportPlans[`${today}_AM`]; ok('W6 ちがう時間(9:05)を打つと、その方だけの時間になる', pl3.walkers[0].t === '9:05', pl3.walkers[0]);
    await w.fill(''); await w.blur(); await page.waitForTimeout(600); const pl4 = (await data(page)).transportPlans[`${today}_AM`]; ok('W7 空にすると標準(8:59)に戻る', pl4.walkers[0].t === '徒歩' && (await w.inputValue()) === '8:59', [pl4.walkers[0], await w.inputValue()]);
  } else ok('W 送迎表の徒歩の欄が開けた', false);
  await ctx.close(); }

await b.close();
const ng = R.filter(r => !r[1]); console.log(`\n${R.length - ng.length}/${R.length} PASS` + (ng.length ? '  NG: ' + ng.map(r => r[0]).join(' / ') : '  ALL PASS')); process.exit(ng.length ? 1 : 0);
