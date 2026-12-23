// 2026-12-19 trial784(本部「ぱっと見、役職が見づらい」「姓と名が分かれているのも見づらい → 入れるときは分けて、確定したら半角の空白で 1 つに」「左右の空白がもったいない」「応援の方の PIN は おすすめで」)
//   ① 名前: ふだんは「姓 名」の 1 つの文字・押すと 姓 / 名 の欄・直して離れると 1 つに戻る・足した行は 姓 の欄から
//   ② 応援用の PIN: 応援 +「いつまで」+ 保存 → 自動で出る・期間中は同じ番号(開き直しても)・「いつまで」を変えて保存 → 期限だけ変わる・出し直す → 番号が変わる
//      ・所属に戻して保存 → 止まる・管理者でない方には番号を出さない・ご自身のログインがある方は 前のまま「ログイン・PIN」
//   ③ 役職の見出しは緑の帯・広い画面では名簿が広がる
//   実行: node scripts/chk_1219ouen.mjs [port]   ※ サーバー側(期限切れを通さない)は テスト店舗の台本 live_1219ouen.mjs で見る。ここは見本(サーバーの代わりに画面の中の控え)
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {}; const errs = [];
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('pageerror', e => errs.push(e.message.slice(0, 200))); page.on('dialog', d => d.accept().catch(() => {}));
const w = (ms) => page.waitForTimeout(ms);
await page.addInitScript(() => { const get = () => JSON.parse(sessionStorage.getItem('fakeOuen') || '{}'); const put = (o) => sessionStorage.setItem('fakeOuen', JSON.stringify(o)); const log = (x) => sessionStorage.setItem('fakeOuenCalls', JSON.stringify(JSON.parse(sessionStorage.getItem('fakeOuenCalls') || '[]').concat([x])));
  window.__tsumugiE2E = { adminGateTest: sessionStorage.getItem('gateTest') === '1',
    ouenCtx: { list: async () => get(), issue: async (id, name, until, renew) => { const o = get(); const n = Number(sessionStorage.getItem('fakeOuenN') || '4821'); if (!o[id] || renew) { o[id] = { pin: String(n), until }; sessionStorage.setItem('fakeOuenN', String(n + 137)); } else o[id].until = until; put(o); log(['issue', id, until, !!renew]); return { ok: true }; },
      revoke: async (id) => { const o = get(); delete o[id]; put(o); log(['revoke', id]); return { ok: true }; }, own: (st) => /自前/.test(String(st && st.name)), reload: () => {} } }; });
const data = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return { staff: d.diarySettings.staff || [] }; });
const fake = () => page.evaluate(() => ({ pins: JSON.parse(sessionStorage.getItem('fakeOuen') || '{}'), calls: JSON.parse(sessionStorage.getItem('fakeOuenCalls') || '[]') }));
const goSettings = async () => { await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(2000); await page.getByTestId('settings-vtab-staff').click(); await w(1200); };
const save = async () => { const sv = page.locator('button:visible', { hasText: /^保存$/ }); await sv.first().click(); await w(1800); };
const jst = (add) => new Date(Date.now() + 9 * 3600e3 + add * 86400e3).toISOString().slice(0, 10); const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const D3 = jst(3), D6 = jst(6);
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(800);
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.diarySettings = d.diarySettings || {};
  d.diarySettings.staff = [ { id: 'stA', role: '管理者', name: '検 管理' }, { id: 'stB', role: '介護職員', name: '検 介護' }, { id: 'stO', role: '介護職員', name: '検 自前', _ouen: true, _to: '2099-01-01' } ];
  d.storeMembers = [ { id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true, _savedAt: 1 }, { id: 'm2', name: '検 介護', roleLabel: '介護職員', _savedAt: 1 } ];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugiAdminVerified', '1'); });
await goSettings();

// ③ 見出しの帯
r.head_band = await page.getByTestId('staff-head-管理者').evaluate(e => { const c = getComputedStyle(e); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' && parseFloat(getComputedStyle(e.querySelector('span')).fontSize) >= 13; }); // trial785: 帯の字は 左の項目と同じ 14px

// ① 名前
r.name_one_text = (await page.getByTestId('staff-name-stA').innerText()).trim() === '検 管理' && (await page.getByTestId('staff-row-stA').locator('input[placeholder="姓"]').count()) === 0;
await page.getByTestId('staff-name-stB').click(); await w(300);
{ const row = page.getByTestId('staff-row-stB'); r.name_click_opens = (await row.locator('input[placeholder="姓"]').inputValue()) === '検' && (await row.locator('input[placeholder="名"]').inputValue()) === '介護' && await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('placeholder') === '姓');
  await page.keyboard.press('Tab'); await w(200); r.name_stays_open_between = (await row.locator('input[placeholder="名"]').count()) === 1 && await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('placeholder') === '名');
  await row.locator('input[placeholder="名"]').fill('介護二'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await w(400); // trial785: 名 → セイ → メイ → 外
  r.name_collapses = (await page.getByTestId('staff-name-stB').count()) === 1 && (await page.getByTestId('staff-name-stB').innerText()).trim() === '検 介護二'; }
// 足した行は 姓 の欄から(キーボードだけで 姓 → 名)
await page.getByTestId('staff-add-看護師').click(); await w(500);
const nrow = page.locator('[data-testid="staff-group-看護師"] [data-testid^="staff-row-"]').last(); const nid = (await nrow.getAttribute('data-testid')).replace('staff-row-', '');
r.new_row_focus_sei = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('placeholder') === '姓');
await page.keyboard.type('検'); await page.keyboard.press('Tab'); await w(200); await page.keyboard.type('応援'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await w(400); // trial785: 名 → セイ → メイ → 外
r.new_row_one_text = (await page.getByTestId('staff-name-' + nid).count()) === 1 && (await page.getByTestId('staff-name-' + nid).innerText()).trim() === '検 応援';

// ② 応援用の PIN
await page.getByTestId('staff-kind-' + nid).selectOption('ouen'); await w(400);
r.ouen_needs_to = /「いつまで」を入れて保存すると/.test(await page.getByTestId('staff-ouenpin-' + nid).innerText());
{ const to = page.getByTestId('staff-to-' + nid); await to.fill(D3); await to.blur(); await w(400); }
r.ouen_after_save_note = /保存すると、自動で出ます/.test(await page.getByTestId('staff-ouenpin-' + nid).innerText()) && (await fake()).calls.length === 0;
await save(); await w(800);
let f = await fake(); const pin1 = (f.pins[nid] || {}).pin || '';
r.ouen_auto_issued = /^\d{4}$/.test(pin1) && f.pins[nid].until === D3 && f.calls.filter(c => c[0] === 'issue').length === 1;
r.ouen_shown = (await page.getByTestId('staff-ouenpin-num-' + nid).innerText()).trim() === pin1 && (await page.getByTestId('staff-ouenpin-until-' + nid).innerText()).includes(md(D3) + ' まで');
r.ouen_saved_name = (await data()).staff.some(s => s.id === nid && s.name === '検 応援' && s._ouen && s._to === D3);
r.ouen_no_acct_button = (await page.getByTestId('staff-acct-' + nid).count()) === 0;
// 開き直しても同じ番号
await goSettings();
r.ouen_same_after_reopen = (await page.getByTestId('staff-ouenpin-num-' + nid).innerText()).trim() === pin1 && (await fake()).calls.filter(c => c[0] === 'issue').length === 1;
// 「いつまで」を変えて保存 → 期限だけ
{ const to = page.getByTestId('staff-to-' + nid); await to.fill(D6); await to.blur(); await w(400); }
r.ouen_change_note = (await page.getByTestId('staff-ouenpin-' + nid).innerText()).includes(`保存すると ${md(D6)} までに変わります`);
await save(); await w(800); f = await fake();
r.ouen_extend_keeps_pin = f.pins[nid] && f.pins[nid].pin === pin1 && f.pins[nid].until === D6 && (await page.getByTestId('staff-ouenpin-until-' + nid).innerText()).includes(md(D6) + ' まで');
// 出し直す
await page.getByTestId('staff-ouenpin-renew-' + nid).click(); await w(900); f = await fake();
r.ouen_renew_new_pin = f.pins[nid] && f.pins[nid].pin !== pin1 && (await page.getByTestId('staff-ouenpin-num-' + nid).innerText()).trim() === f.pins[nid].pin;
// ご自身のログインがある応援の方は 前のまま
r.own_login_keeps_button = (await page.getByTestId('staff-ouenpin-stO').count()) === 0 && (await fake()).pins.stO === undefined;
// 管理者でない方には 番号を出さない
await page.evaluate(() => { sessionStorage.setItem('gateTest', '1'); sessionStorage.removeItem('tsumugiAdminVerified'); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm2', name: '検 介護二', roleLabel: '介護職員' })); });
await goSettings();
r.nonadmin_locked = (await page.getByTestId('staff-ouenpin-' + nid).getAttribute('data-state')) === 'locked' && (await page.getByTestId('staff-ouenpin-num-' + nid).count()) === 0 && !(await page.locator('[data-testid="settings-content"]').innerText()).includes((await fake()).pins[nid].pin);
await page.evaluate(() => { sessionStorage.removeItem('gateTest'); sessionStorage.setItem('tsumugiAdminVerified', '1'); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true })); });
await goSettings();
// 所属に戻して保存 → 止まる
await page.getByTestId('staff-kind-' + nid).selectOption(''); await w(400); await save(); await w(800); f = await fake();
r.ouen_revoked_when_shozoku = f.pins[nid] === undefined && f.calls.some(c => c[0] === 'revoke' && c[1] === nid) && (await page.getByTestId('staff-ouenpin-' + nid).count()) === 0;
// ③ 広い画面では名簿が広がる
await page.setViewportSize({ width: 1920, height: 1080 }); await w(600);
r.wide_roster = await page.getByTestId('staff-row-stA').evaluate(e => { const w = e.getBoundingClientRect().width; return w >= 700 && w <= 900; }); // ★ 2026-12-23(本部「横いっぱいに広がって 資格の欄が無駄に長い」): 広い画面でも ほかの設定と同じ幅(前は 1000px 以上に広げていた)
r.wide_no_overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0;
r.no_pageerror = errs.length === 0;
console.log(r, errs.length ? errs : ''); const bad = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'ALL PASS'); await b.close(); process.exit(bad.length ? 1 : 0);
