// 2026-12-20 trial786(本部)
//   ① 従業員名簿: 名前を押して 何も入れずに ほかを押しても「保存していない入力」の印が出ない(4 つの欄を Tab で通っても)・変えたら出る
//   ② 左の項目: 下の見出しが開くのは 今 選んでいる項目だけ(ほかを押すと 前の項目は閉じる)
//   ③ 名簿の名前の字 = 左の項目と同じ大きさ
//   ④ サービス提供責任者の欄は外した(trial787)・前の値は残す・サービス提供記録の紙にも出ない
//   ⑤ ふりがな: 追加の緊急連絡先(利用者マスタ / フェイスシート)・主治医。フェイスシートを保存しても 緊急連絡先の ふりがなが落ちない・代表の ふりがなは変えなければそのまま
//   ⑥ 各種設定の中身は 広い画面で 真ん中寄せ
//   実行: node scripts/chk_1220set.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {}; const errs = []; const b = await chromium.launch();
const mk = async (vw) => { const ctx = await b.newContext({ viewport: { width: vw, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message.slice(0, 200))); page.on('dialog', d => d.accept().catch(() => {})); await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800); return { ctx, page }; };
const seedStaff = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings = d.diarySettings || {};
  d.diarySettings.staff = [ { id: 'stA', role: '管理者', name: '検 管理' }, { id: 'stB', role: '介護職員', name: '検 介護', kana: 'ケン カイゴ' }, { id: 'stC', role: '看護師', name: '検　看護' } ];
  d.storeMembers = [ { id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true, _savedAt: 1 } ];
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), serviceResponsible: '名簿外 太郎', serviceResponsibleLast: '名簿外', serviceResponsibleFirst: '太郎' };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.removeItem('tsumugiSettingsOpenTabs');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugiAdminVerified', '1'); });
const goSettings = async (page, tab) => { await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); if (tab) { await page.getByTestId('settings-vtab-' + tab).click(); await page.waitForTimeout(1000); } };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
{ const { ctx, page } = await mk(1366); await seedStaff(page); await goSettings(page, 'staff');
  const dirty = async () => (await page.getByTestId('settings-dirty-staff').count()) + (await page.getByTestId('settings-unsaved-hint').count());
  // ① 押して離れるだけ
  await page.getByTestId('staff-name-stA').click(); await page.waitForTimeout(300);
  await page.locator('h3', { hasText: '従業員名簿' }).first().click(); await page.waitForTimeout(500);
  r.a1_click_leave_not_dirty = (await dirty()) === 0 && (await page.getByTestId('staff-name-stA').count()) === 1;
  await page.getByTestId('staff-name-stB').click(); await page.waitForTimeout(300); for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(150); } await page.waitForTimeout(400);
  r.a2_tab_through_not_dirty = (await dirty()) === 0 && (await page.getByTestId('staff-kana-stB').innerText()).trim() === 'ケン カイゴ';
  await page.getByTestId('staff-name-stC').click(); await page.waitForTimeout(300); await page.locator('h3', { hasText: '従業員名簿' }).first().click(); await page.waitForTimeout(500);
  r.a3_fullwidth_space_name_not_dirty = (await dirty()) === 0; // 全角の空白が入った前からの名前も、さわらなければ そのまま
  // ③ 字の大きさ
  r.c1_name_same_as_side = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="staff-name-stA"] span span:last-child')).fontSize === getComputedStyle(document.querySelector('[data-testid="settings-vtab-staff"]')).fontSize);
  // ② 左の項目
  const exp = () => page.evaluate(() => [...document.querySelectorAll('[data-testid^="settings-vtab-"][aria-expanded]')].map(e => [e.getAttribute('data-testid').replace('settings-vtab-', ''), e.getAttribute('aria-expanded')]));
  const ids = (await exp()).map(x => x[0]); const X = ids[0], Y = ids[1];
  await page.getByTestId('settings-vtab-' + X).click(); await page.waitForTimeout(600);
  r.b1_open_on_click = (await exp()).filter(x => x[1] === 'true').map(x => x[0]).join() === X;
  await page.getByTestId('settings-vtab-' + Y).click(); await page.waitForTimeout(600);
  r.b2_other_closes = (await exp()).filter(x => x[1] === 'true').map(x => x[0]).join() === Y;
  await page.getByTestId('settings-vtab-staff').click(); await page.waitForTimeout(600);
  r.b3_all_closed_on_plain_item = (await exp()).filter(x => x[1] === 'true').length === 0;
  await page.getByTestId('settings-vtab-' + Y).click(); await page.waitForTimeout(500); await page.getByTestId('settings-vtab-' + Y).click(); await page.waitForTimeout(500);
  r.b4_same_item_toggles = (await exp()).filter(x => x[1] === 'true').length === 0;
  // ④ サービス提供責任者の欄は外した(trial787・本部 12/20)。前に入った値は消さない・サービス提供記録の紙にも出さない
  await page.getByTestId('settings-vtab-facility').click(); await page.waitForTimeout(1000);
  r.d1_no_sr_field = (await page.getByTestId('fi-sr-pick').count()) === 0 && !/提供責任者/.test(await page.getByTestId('settings-body').innerText());
  r.d2_old_value_kept = (await data(page)).systemSettings.facilityInfo.serviceResponsible === '名簿外 太郎';
  // ① 変えたら 印が出る
  await page.getByTestId('settings-vtab-staff').click(); await page.waitForTimeout(1000);
  await page.getByTestId('staff-name-stA').click(); await page.waitForTimeout(300); await page.getByTestId('staff-row-stA').locator('input[placeholder="名"]').fill('管理二'); await page.locator('h3', { hasText: '従業員名簿' }).first().click(); await page.waitForTimeout(500);
  r.a4_changed_is_dirty = (await dirty()) >= 1 && (await page.getByTestId('staff-name-stA').innerText()).trim() === '検 管理二';
  r.e0_no_overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  await ctx.close(); }
{ // ⑥ 広い画面で 真ん中寄せ(1366 では すき間なし)
  for (const [vw, key] of [[1920, 'f1_centered_1920'], [2560, 'f2_centered_2560']]) { const { ctx, page } = await mk(vw); await seedStaff(page); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '1')); await goSettings(page, 'facility');
    r[key] = await page.evaluate(() => { const c = document.querySelector('[data-testid="settings-content"]').getBoundingClientRect(), bd = document.querySelector('[data-testid="settings-body"]').getBoundingClientRect(); const L = bd.left - c.left, R = c.right - bd.right; return Math.abs(L - R) <= 24 && L > 100; }); await ctx.close(); } }
{ // ⑤ ふりがな
  const { ctx, page } = await mk(1366);
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中');
    Object.assign(p, { familyName: '検査 太郎', familyLastName: '検査', familyFirstName: '太郎', familyKana: 'ケンサ タロウ', familyKanaLast: 'ケンサ', familyKanaFirst: 'タロウ', familyRelation: '長男', familyPhone: '0312345678', familyPhoneMobile: '', familyEmail: '', emergencyContacts: [{ name: '検査 次郎', relation: '次男', phone: '0311112222', phoneMobile: '', email: '' }], _deletedEC: [] });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  const pt = async () => (await data(page)).patients.find(x => String(x.id) === String(pid));
  const openMaster = async () => { await page.evaluate((pid) => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, t: Date.now() })); }, pid); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
  const openFs = async () => { const btns = page.locator('button:visible', { hasText: 'フェイスシートで編集' }); await btns.first().scrollIntoViewIfNeeded(); await btns.first().click(); await page.getByTestId('fs-rel-add').waitFor({ timeout: 10000 }); await page.waitForTimeout(600); };
  const saveFs = async () => { await page.getByTestId('fs-save').click(); await page.waitForTimeout(1800); };
  await openMaster();
  r.e1_master_has_kana_boxes = (await page.getByTestId('pm-ec-kana-0-sei').count()) === 1 && (await page.getByTestId('pm-ec-kana-0-mei').count()) === 1;
  if (r.e1_master_has_kana_boxes && await page.getByTestId('pm-ec-kana-0-sei').isVisible()) { await page.getByTestId('pm-ec-kana-0-sei').fill('けんさ'); await page.getByTestId('pm-ec-kana-0-mei').fill('じろう'); await page.getByTestId('pm-ec-kana-0-mei').blur(); await page.waitForTimeout(300);
    r.e2_master_kata = (await page.getByTestId('pm-ec-kana-0-sei').inputValue()) === 'ケンサ' && (await page.getByTestId('pm-ec-kana-0-mei').inputValue()) === 'ジロウ'; }
  await openMaster(); await openFs();
  r.e3_fs_primary_kana_shown = (await page.getByTestId('fs-contact-kana-0-sei').inputValue()) === 'ケンサ' && (await page.getByTestId('fs-contact-kana-0-mei').inputValue()) === 'タロウ';
  await page.getByTestId('fs-contact-kana-1-sei').fill('けんさ'); await page.getByTestId('fs-contact-kana-1-mei').fill('じろう'); await page.getByTestId('fs-contact-kana-1-mei').blur(); await page.waitForTimeout(300);
  await page.getByTestId('fs-med-doctor-kana-sei').scrollIntoViewIfNeeded(); await page.getByTestId('fs-med-doctor-kana-sei').fill('やまだ'); await page.getByTestId('fs-med-doctor-kana-mei').fill('いちろう'); await page.getByTestId('fs-med-doctor-kana-mei').blur(); await page.waitForTimeout(300);
  await saveFs();
  { const p = await pt(); const ec = (p.emergencyContacts || []).find(c => c.name === '検査 次郎'); const fs = (p.personalFile || {}).faceSheet || {};
    r.e4_ec_kana_saved = !!ec && ec.kana === 'ケンサ ジロウ'; r.e5_primary_kana_kept = p.familyKana === 'ケンサ タロウ' && p.familyKanaLast === 'ケンサ' && p.familyKanaFirst === 'タロウ' && p.familyName === '検査 太郎'; r.e6_doctor_kana_saved = fs.doctorKana === 'ヤマダ イチロウ'; }
  await openMaster();
  r.e7_master_shows_saved = (await page.getByTestId('pm-ec-kana-0-sei').inputValue().catch(() => '')) === 'ケンサ' && (await page.getByTestId('pm-ec-kana-0-mei').inputValue().catch(() => '')) === 'ジロウ';
  await openFs();
  r.e8_fs_reopen = (await page.getByTestId('fs-contact-kana-1-sei').inputValue()) === 'ケンサ' && (await page.getByTestId('fs-med-doctor-kana-mei').inputValue()) === 'イチロウ';
  await page.getByTestId('fs-contact-kana-0-mei').fill('たろ'); await page.getByTestId('fs-contact-kana-0-mei').blur(); await page.waitForTimeout(300); await saveFs();
  { const p = await pt(); const ec = (p.emergencyContacts || []).find(c => c.name === '検査 次郎'); r.e9_primary_kana_edit = p.familyKana === 'ケンサ タロ' && p.familyKanaFirst === 'タロ' && !!ec && ec.kana === 'ケンサ ジロウ' && (p.emergencyContacts || []).length === 1; }
  await ctx.close(); }
{ // ④ サービス提供記録の紙に「提供責任者」が出ない(実施時間は出る)
  const { ctx, page } = await mk(1366); await seedStaff(page);
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中'); return p && p.id; });
  const now = new Date(); const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await page.evaluate(([pid, ym]) => { sessionStorage.setItem('tsumugiOpenTicket', JSON.stringify({ patientId: pid, month: ym })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'ticket', pid, t: Date.now() })); }, [pid, ym]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
  const txt = await page.locator('#print-content-ticket').first().innerText().catch(() => '');
  r.d3_ticket_no_sr = txt.length > 50 && !/提供責任者/.test(txt) && /実施時間/.test(txt) && !/名簿外/.test(txt);
  await ctx.close(); }
await b.close();
r.no_page_errors = errs.length === 0; if (errs.length) console.log('PAGEERR', errs.slice(0, 3));
const ng = Object.entries(r).filter(([, v]) => v !== true);
console.log(JSON.stringify(r, null, 1)); console.log(ng.length ? `NG ${ng.length}: ${ng.map(x => x[0]).join(', ')}` : `ALL PASS (${Object.keys(r).length})`);
process.exit(ng.length ? 1 : 0);
