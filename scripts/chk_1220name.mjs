// 2026-12-20 trial785(本部「役職の帯の字が大きすぎて 1 画面に入る人数が少ない → 左の項目の名前と同じくらいに」
//   「従業員名簿でも ふりがなを。すべての名前は 漢字とふりがなで枠を分けて、完了したら半角の空白で」「スマホの送迎表: 送りのナビで 車と運転手が 2 行になる → 送りの座席の画面で」)
//   ① 従業員名簿: 帯の字 = 左の項目と同じ・行が低くなった・名前を押すと 姓 名 / セイ メイ の 4 つ・ひらがなで打っても カタカナ・離れると ふりがな(小さく)+「姓 名」
//      ・保存して開き直しても残る・同じ名前の行にも同じ ふりがな
//   ② その他の関係者: ふりがな(セイ / メイ)の欄・一覧に出る・ひらがなで探せる
//   ③ スマホの送迎表: 車の見出しに「送りのナビ」が無い・見出しが 1 行・「送りの座席」を開くと「送りのナビ」がある
//   実行: node scripts/chk_1220name.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {}; const errs = [];
const b = await chromium.launch();
const w = (page, ms) => page.waitForTimeout(ms);
{ // ① 従業員名簿
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message.slice(0, 200))); page.on('dialog', d => d.accept().catch(() => {}));
  await page.addInitScript(() => { window.__tsumugiE2E = { adminGateTest: false }; });
  const staff = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')).diarySettings.staff || []);
  const goSettings = async () => { await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2000); await page.getByTestId('settings-vtab-staff').click(); await w(page, 1200); };
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(page, 800);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings = d.diarySettings || {};
    d.diarySettings.staff = [ { id: 'stA', role: '管理者', name: '検 管理' }, { id: 'stB', role: '介護職員', name: '検 介護' }, { id: 'stB2', role: '看護師', name: '検 介護' }, { id: 'stC', role: '介護職員', name: '検 三郎', kana: 'ケン サブロウ' } ];
    d.storeMembers = [ { id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true, _savedAt: 1 } ];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugiAdminVerified', '1'); });
  await goSettings();
  r.head_same_as_side = await page.evaluate(() => { const h = document.querySelector('[data-testid="staff-head-管理者"] span'); const s = document.querySelector('[data-testid="settings-vtab-staff"]'); return getComputedStyle(h).fontSize === getComputedStyle(s).fontSize; });
  r.head_low = await page.getByTestId('staff-head-管理者').evaluate(e => e.getBoundingClientRect().height <= 36);
  r.row_low = await page.getByTestId('staff-row-stA').evaluate(e => e.parentElement.getBoundingClientRect().height <= 96);
  r.old_kana_shown = (await page.getByTestId('staff-kana-stC').innerText()).trim() === 'ケン サブロウ';
  r.no_kana_no_line = (await page.getByTestId('staff-kana-stB').count()) === 0 && (await page.getByTestId('staff-name-stB').innerText()).trim() === '検 介護';
  await page.getByTestId('staff-name-stB').click(); await w(page, 300);
  const row = page.getByTestId('staff-row-stB');
  r.four_boxes = (await row.locator('input[placeholder="姓"]').count()) === 1 && (await row.locator('input[placeholder="名"]').count()) === 1 && (await page.getByTestId('staff-kana-sei-stB').count()) === 1 && (await page.getByTestId('staff-kana-mei-stB').count()) === 1;
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await w(page, 200); // 姓 → 名 → セイ
  r.tab_to_sei = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-testid') === 'staff-kana-sei-stB');
  await page.keyboard.type('けん'); await w(page, 150);
  r.hira_to_kata = (await page.getByTestId('staff-kana-sei-stB').inputValue()) === 'ケン';
  await page.keyboard.press('Tab'); await w(page, 150);
  r.still_open_on_mei = (await page.getByTestId('staff-kana-mei-stB').count()) === 1 && await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-testid') === 'staff-kana-mei-stB');
  await page.keyboard.type('かいご'); await page.keyboard.press('Tab'); await w(page, 400);
  r.collapsed_with_kana = (await page.getByTestId('staff-name-stB').count()) === 1 && (await page.getByTestId('staff-kana-stB').innerText()).trim() === 'ケン カイゴ' && /検 介護$/.test((await page.getByTestId('staff-name-stB').innerText()).trim());
  r.same_name_row_too = (await page.getByTestId('staff-kana-stB2').innerText().catch(() => '')).trim() === 'ケン カイゴ';
  r.name_not_wrapped = await page.getByTestId('staff-name-stB').evaluate(e => e.getBoundingClientRect().height <= 46);
  await page.locator('button:visible', { hasText: /^保存$/ }).first().click(); await w(page, 1800);
  { const s = await staff(); const B = s.find(x => x.id === 'stB'), B2 = s.find(x => x.id === 'stB2'), C = s.find(x => x.id === 'stC');
    r.saved = !!B && B.kana === 'ケン カイゴ' && B.kanaLast === 'ケン' && B.kanaFirst === 'カイゴ' && B.name === '検 介護' && !!B2 && B2.kana === 'ケン カイゴ' && C.kana === 'ケン サブロウ'; }
  await goSettings();
  r.after_reopen = (await page.getByTestId('staff-kana-stB').innerText()).trim() === 'ケン カイゴ';
  // ふりがなを消せる
  await page.getByTestId('staff-name-stC').click(); await w(page, 300);
  r.old_kana_split = (await page.getByTestId('staff-kana-sei-stC').inputValue()) === 'ケン' && (await page.getByTestId('staff-kana-mei-stC').inputValue()) === 'サブロウ';
  await page.getByTestId('staff-kana-sei-stC').fill(''); await page.getByTestId('staff-kana-mei-stC').fill(''); await page.getByTestId('staff-kana-mei-stC').blur(); await w(page, 400);
  r.kana_cleared = (await page.getByTestId('staff-kana-stC').count()) === 0 && (await page.getByTestId('staff-name-stC').innerText()).trim() === '検 三郎';
  r.no_overflow_pc = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  await ctx.close(); }
{ // ② その他の関係者
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message.slice(0, 200))); page.on('dialog', d => d.accept().catch(() => {}));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(page, 800);
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中'); d.patients.forEach(x => { delete x.relatedParties; }); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await page.evaluate(() => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'cmmaster', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await page.getByTestId('rel-list-open').click(); await page.getByTestId('rel-list').waitFor({ timeout: 5000 }); await w(page, 300);
  await page.getByTestId('rel-list-new').click(); await page.getByTestId('rel-edit').waitFor({ timeout: 5000 });
  r.rel_kana_boxes = (await page.getByTestId('rel-edit-kana-sei').count()) === 1 && (await page.getByTestId('rel-edit-kana-mei').count()) === 1;
  await page.getByTestId('rel-edit-name-sei').fill('検査'); await page.getByTestId('rel-edit-name-mei').fill('花子');
  await page.getByTestId('rel-edit-kana-sei').fill('けんさ'); await page.getByTestId('rel-edit-kana-mei').fill('はなこ'); await page.getByTestId('rel-edit-kana-mei').blur(); await w(page, 300);
  r.rel_kana_kata = (await page.getByTestId('rel-edit-kana-sei').inputValue()) === 'ケンサ' && (await page.getByTestId('rel-edit-kana-mei').inputValue()) === 'ハナコ';
  await page.getByTestId('rel-edit-office').fill('見本ヘルパー'); await page.getByTestId('rel-edit-kind-helper').click();
  await page.getByTestId('rel-new-patient').click(); await w(page, 300); await page.locator(`[data-testid="rel-new-patient-opt"][data-value="${pid}"]`).click(); await w(page, 300);
  await page.getByTestId('rel-edit-save').click(); await w(page, 1500);
  r.rel_saved = await page.evaluate((pid) => { const p = JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(x => String(x.id) === String(pid)); const rp = (p.relatedParties || [])[0]; return !!rp && rp.name === '検査 花子' && rp.kana === 'ケンサ ハナコ'; }, pid);
  r.rel_list_kana = (await page.getByTestId('rel-list-kana').first().innerText().catch(() => '')).trim() === 'ケンサ ハナコ';
  await page.getByTestId('rel-list-q').fill('けんさ'); await w(page, 300); r.rel_search_hira = (await page.getByTestId('rel-list-row').count()) === 1;
  await page.getByTestId('rel-list-q').fill('やまだ'); await w(page, 300); r.rel_search_miss = (await page.getByTestId('rel-list-row').count()) === 0;
  await page.getByTestId('rel-list-q').fill(''); await w(page, 300);
  await page.getByTestId('rel-list-edit').first().click(); await w(page, 400);
  r.rel_edit_keeps_kana = (await page.getByTestId('rel-edit-kana-sei').inputValue()) === 'ケンサ' && (await page.getByTestId('rel-edit-kana-mei').inputValue()) === 'ハナコ';
  await ctx.close(); }
{ // ③ スマホの送迎表
  const today = new Date(); if (today.getDay() === 0) today.setDate(today.getDate() + 1); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message.slice(0, 200))); page.on('dialog', d => d.accept().catch(() => {}));
  await page.addInitScript(() => { try { localStorage.setItem('tsumugiTpDriveAck', String(Date.now())); } catch {} });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(page, 800);
  await page.evaluate((iso) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings.cars = [{ id: 'c1', name: 'シエンタ', type: '', cap: '6' }];
    const act = d.patients.filter(p => p.status === '利用中' && p.address).slice(0, 3); const dow = new Date(iso + 'T00:00:00').getDay(); act.forEach((p) => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; });
    d.transportPlans = { [`${iso}_AM`]: { cars: { c1: act.map((p, i) => ({ pid: p.id, t: `8:${30 + i * 5}` })) }, driver: { c1: '検査 太郎' }, walkers: [], others: [], un: [], dropMode: 'custom', drop: { cars: { c1: act.map((p, i) => ({ pid: p.id, seat: i })) }, walkers: [], others: [], depart: { c1: '12:10' } }, _savedAt: Date.now() } };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); }, iso);
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 2000);
  await page.getByTestId('tp-drive-ok').click({ timeout: 800 }).catch(() => {}); await w(page, 300);
  await page.getByTestId('tp-phone-ap-AM').click({ timeout: 800 }).catch(() => {}); await w(page, 400);
  r.phone_list = (await page.getByTestId('tp-day-list').count()) === 1 && (await page.getByTestId(`tp-dl-seat-${iso}-AM-c1`).count()) === 1 && (await page.getByTestId(`tp-navi-day-${iso}-AM-c1`).count()) === 1;
  r.phone_no_drop_navi = (await page.locator('[data-testid^="tp-navi-drop-day-"]').count()) === 0;
  const head = page.getByTestId(`tp-dl-carhead-${iso}-AM-c1`);
  await page.screenshot({ path: '/private/tmp/claude-502/s/579779620813/scratchpad/shots785_tp_phone.png' });
  r.phone_head_one_line = await head.evaluate(e => e.getBoundingClientRect().height <= 44);
  r.phone_driver_not_cut = await page.getByTestId(`tp-dl-drv-${iso}-AM-c1`).evaluate(e => e.scrollWidth <= e.clientWidth + 1 && /検査 太郎/.test(e.textContent));
  // 長い車の名前・長い運転者でも 1 行のまま・ボタンは切れない
  await page.evaluate((iso) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings.cars[0].name = 'ハイエース 見本 1 号車'; d.transportPlans[`${iso}_AM`].driver.c1 = '検査 運転太郎左衛門'; d.transportPlans[`${iso}_AM`]._savedAt = Date.now(); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); }, iso);
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 2000); await page.getByTestId('tp-drive-ok').click({ timeout: 800 }).catch(() => {}); await page.getByTestId('tp-phone-ap-AM').click({ timeout: 800 }).catch(() => {}); await w(page, 400);
  r.phone_long_one_line = await head.evaluate(e => { const hb = e.getBoundingClientRect(); const bs = [...e.querySelectorAll('button')].map(x => x.getBoundingClientRect()); return hb.height <= 44 && bs.length === 2 && bs.every(x => x.right <= hb.right + 1 && x.width >= 50); });
  await page.screenshot({ path: '/private/tmp/claude-502/s/579779620813/scratchpad/shots785_tp_phone_long.png' });
  await page.getByTestId(`tp-dl-seat-${iso}-AM-c1`).click(); await w(page, 800);
  r.seat_has_drop_navi = (await page.getByTestId('tp-sv-navi').count()) === 1 && await page.getByTestId('tp-sv-navi').isVisible();
  r.no_overflow_phone = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  await ctx.close(); }
await b.close();
r.no_page_errors = errs.length === 0; if (errs.length) console.log('PAGEERR', errs.slice(0, 3));
const ng = Object.entries(r).filter(([, v]) => v !== true);
console.log(JSON.stringify(r, null, 1)); console.log(ng.length ? `NG ${ng.length}: ${ng.map(x => x[0]).join(', ')}` : `ALL PASS (${Object.keys(r).length})`);
process.exit(ng.length ? 1 : 0);
