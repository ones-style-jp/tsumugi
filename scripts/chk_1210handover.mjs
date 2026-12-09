// 2026-12-10 試験版 trial715(本部「交代で PIN はあり」「上部の最終更新の所に ログイン中：〇〇」「PIN は自分で決められる方がよい」)
//   A PIN を自分で決める小窓(#pinchange): 今の PIN → 新しい PIN → もう一度。使えない番号・1 回目と違う・今の PIN が違う・ほかの方の番号
//   B 上の帯: いま入っている方の名前(スマホは名字)。店舗の ID で入っているときだけ「交代」→ 押すと担当者を選ぶ画面に戻る
//   C サイドバーのスタッフ切替: PIN のある方へは その方の PIN を聞く(違えば切り替わらない)。PIN の無い方へは今までどおり
//   実行: node chk/chk_1210handover.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const mk = async (vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.addInitScript(() => { try { const j = JSON.parse(sessionStorage.getItem('e2eFlags') || 'null'); if (j) window.__tsumugiE2E = { ...(window.__tsumugiE2E || {}), ...j }; } catch {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); }); return { ctx, page }; };
const keys = async (page, digits) => { for (const d of digits) { await page.getByTestId(`pin-change-k-${d}`).click(); await page.waitForTimeout(60); } await page.waitForTimeout(350); };
const stepOf = (page) => page.getByTestId('pin-change').getAttribute('data-step');
const errOf = async (page) => (await page.getByTestId('pin-change-err').count()) ? (await page.getByTestId('pin-change-err').innerText()).trim() : '';

// ---------- A PIN を自分で決める小窓 ----------
{ const { ctx, page } = await mk({ width: 420, height: 860 });
  await page.goto(`http://localhost:${PORT}/#pinchange`, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  r.a1_starts_with_old = (await stepOf(page)) === 'old' && /今の PIN/.test(await page.getByTestId('pin-change-lead').innerText()) && /見本 花子 さんの PIN を決める/.test(await page.getByTestId('pin-change').innerText());
  await keys(page, '5555'); r.a2_then_new = (await stepOf(page)) === 'new';
  await keys(page, '0000'); r.a3_weak_0000 = (await stepOf(page)) === 'new' && /同じ数字を 4 つ/.test(await errOf(page));
  await keys(page, '1234'); r.a4_weak_1234 = (await stepOf(page)) === 'new' && /順番に並んだ/.test(await errOf(page));
  await keys(page, '0412'); r.a5_weak_birthday = (await stepOf(page)) === 'new' && /誕生日に見える/.test(await errOf(page));
  await keys(page, '1985'); r.a6_weak_year = (await stepOf(page)) === 'new' && /西暦に見える/.test(await errOf(page));
  await keys(page, '5555'); r.a7_weak_before_same_as_old = /同じ数字を 4 つ/.test(await errOf(page));
  await keys(page, '8306'); r.a8_again = (await stepOf(page)) === 'again' && /もう一度/.test(await page.getByTestId('pin-change-lead').innerText());
  await keys(page, '8307'); r.a9_mismatch_back_to_new = (await stepOf(page)) === 'new' && /1 回目と違う/.test(await errOf(page)) && !(await page.evaluate(() => window.__tsumugiE2E && window.__tsumugiE2E.pinSubmit));
  await keys(page, '8306'); await keys(page, '8306'); await page.waitForTimeout(300);
  r.a10_wrong_old_back_to_old = (await stepOf(page)) === 'old' && /今の PIN が違います/.test(await errOf(page)) && !(await page.evaluate(() => window.__tsumugiE2E.pinChanged));
  await keys(page, '7391'); await keys(page, '7391'); r.a11_same_as_old = (await stepOf(page)) === 'new' && /今の PIN と同じ/.test(await errOf(page));
  await keys(page, '4827'); await keys(page, '4827'); await page.waitForTimeout(300); r.a12_taken = (await stepOf(page)) === 'new' && /この番号は使えません/.test(await errOf(page)) && !(await page.evaluate(() => window.__tsumugiE2E.pinChanged));
  await keys(page, '8306'); await keys(page, '8306'); await page.waitForTimeout(300);
  r.a13_done = (await stepOf(page)) === 'done' && (await page.getByTestId('pin-change-done').count()) === 1 && (await page.evaluate(() => window.__tsumugiE2E.pinChanged)) === '8306' && JSON.stringify(await page.evaluate(() => window.__tsumugiE2E.pinSubmit)) === JSON.stringify(['7391', '8306']);
  await page.getByTestId('pin-change-close').click(); await page.waitForTimeout(200); r.a14_close = (await page.evaluate(() => window.__tsumugiE2E.pinChangeClosed)) === true;
  // 本人のログイン: 今の PIN は聞かない
  await page.evaluate(() => sessionStorage.setItem('e2eFlags', JSON.stringify({ noOld: true }))); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  r.a15_no_old_starts_new = (await stepOf(page)) === 'new'; await keys(page, '6174'); await keys(page, '6174'); await page.waitForTimeout(300);
  r.a16_no_old_done = (await stepOf(page)) === 'done' && (await page.evaluate(() => window.__tsumugiE2E.pinChanged)) === '6174';
  // キーは 44px 以上
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(400);
  r.a17_keys_big = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="pin-change-k-"]')].every(k => { const q = k.getBoundingClientRect(); return q.height >= 44 && q.width >= 44; }));
  await ctx.close(); }

// ---------- B・C 上の帯と切替 ----------
const boot = async (page) => { await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '1')); };
const reload = async (page) => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const recNow = (page) => page.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('tsumugiActiveRecorder') || 'null'); } catch { return null; } });
{ const { ctx, page } = await mk(); await boot(page);
  // 見本の名簿から 3 人(管理者でない方)
  const ms = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const seen = new Set(); const out = [];
    [...(d.storeMembers || []).map(m => ({ id: m.id, name: m.name, roleLabel: m.roleLabel || '' })), ...((d.diarySettings || {}).staff || []).filter(x => !x._tempHelp).map(x => ({ id: x.id, name: x.name, roleLabel: x.role || '' }))].forEach(m => { const k = String(m.name || '').replace(/\s+/g, ''); if (!m.name || seen.has(k) || m.roleLabel === '管理者') return; seen.add(k); out.push(m); }); return out.slice(0, 3); });
  console.log('見本の職員', ms.length);
  if (ms.length < 3) { r.b0_demo_has_3_staff = false; }
  else { const [A, B, C] = ms;
    await page.evaluate((A) => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ ...A, isAdmin: false })), A); await reload(page);
    // B-1 ふだんの見本(交代の印なし): 名前は出る・交代は出ない
    const chip = page.getByTestId('hdr-recorder');
    r.b1_chip_name = (await chip.count()) === 1 && (await chip.innerText()).replace(/\s+/g, '') === ('ログイン中：' + A.name).replace(/\s+/g, '');
    r.b2_no_handover_without_store_login = (await page.getByTestId('hdr-handover').count()) === 0;
    // 本人のログイン: 名前は出る・交代は出ない
    await page.evaluate(([A]) => { sessionStorage.setItem('e2eFlags', JSON.stringify({ handoverTest: true })); sessionStorage.setItem('tsumugiStaffSession', JSON.stringify({ staffId: 'p1', username: 'kensa', role: 'staff', storeId: 'demo', storeName: 'テスト店', displayName: A.name, token: '', kind: 'person', memberId: A.id, hasPin: true })); }, [A]); await reload(page);
    r.b3_person_no_handover = (await page.getByTestId('hdr-recorder').count()) === 1 && (await page.getByTestId('hdr-handover').count()) === 0;
    // 店舗の ID で入っている(交代あり)・B に PIN
    await page.evaluate(([A, B]) => { sessionStorage.setItem('e2eFlags', JSON.stringify({ handoverTest: true, pinMembers: [B.id] })); sessionStorage.setItem('tsumugiStaffSession', JSON.stringify({ staffId: 's1', username: 'store1', role: 'staff', storeId: 'demo', storeName: 'テスト店', displayName: 'テスト店', token: '', kind: 'store', memberId: null, hasPin: false })); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ ...A, isAdmin: false })); }, [A, B]); await reload(page);
    const hb = page.getByTestId('hdr-handover');
    r.b4_handover_shown = (await hb.count()) === 1 && /交代/.test(await hb.innerText()) && (await hb.evaluate(e => e.getBoundingClientRect().height)) >= 44;
    r.b5_last_sync_still_there = (await page.getByTestId('hdr-last-sync').count()) <= 1; // 最終更新の表示はそのまま(保存がまだ無い見本では出ない)
    // C サイドバーの切替: B(PIN あり)→ PIN を聞く
    const openDd = async () => { await page.locator('button', { hasText: /スタッフ切替/ }).first().click(); await page.waitForTimeout(300); };
    const rowOf = (m) => page.locator('button', { hasText: new RegExp(m.name.replace(/\s+/g, '\\s*') + '.*切替 →') }).first();
    await openDd(); await rowOf(B).click(); await page.waitForTimeout(400);
    r.c1_pin_asked = (await page.getByTestId('pin-prompt').count()) === 1 && (await page.getByTestId('pin-prompt').innerText()).includes(B.name) && (await recNow(page)).id === A.id;
    const pk = async (digits) => { for (const d of digits) { await page.getByTestId('pin-prompt').locator('button', { hasText: new RegExp('^' + d + '$') }).click(); await page.waitForTimeout(60); } await page.waitForTimeout(500); };
    await pk('0000'); r.c2_wrong_pin_no_switch = (await page.getByTestId('pin-prompt').count()) === 1 && /PIN が違います/.test(await page.getByTestId('pin-prompt').innerText()) && (await recNow(page)).id === A.id;
    await pk('1234'); r.c3_right_pin_switches = (await page.getByTestId('pin-prompt').count()) === 0 && (await recNow(page)).id === B.id && (await page.getByTestId('hdr-recorder').innerText()).replace(/\s+/g, '').includes(B.name.replace(/\s+/g, ''));
    // やめる → 切り替わらない
    await openDd(); await rowOf(A).click(); await page.waitForTimeout(300);
    r.c4_no_pin_member_as_before = (await page.getByTestId('pin-prompt').count()) === 0 && (await recNow(page)).id === A.id; // A は PIN なし(PIN 必須でない店舗)→ 今までどおり すぐ切り替わる
    await openDd(); await rowOf(B).click(); await page.waitForTimeout(300); await page.getByTestId('pin-prompt').locator('button', { hasText: /^戻る$/ }).click(); await page.waitForTimeout(300);
    r.c5_cancel_keeps = (await page.getByTestId('pin-prompt').count()) === 0 && (await recNow(page)).id === A.id;
    // B 交代 → 担当者を選ぶ画面に戻る・管理者の印も消える
    await page.evaluate(() => sessionStorage.setItem('tsumugiAdminVerified', '1'));
    await page.getByTestId('hdr-handover').click(); await page.waitForTimeout(1500);
    r.b6_handover_clears = (await recNow(page)) === null && (await page.evaluate(() => sessionStorage.getItem('tsumugiAdminVerified'))) === null;
    r.b7_handover_goes_to_picker = (await page.getByTestId('hdr-recorder').count()) === 0;
    console.log('交代のあとの画面', (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 60))));
    void C; }
  await ctx.close(); }
// スマホ幅: 名字だけ・画面からはみ出さない・題名も見える
{ const { ctx, page } = await mk({ width: 390, height: 844 }); await boot(page);
  await page.evaluate(() => { sessionStorage.setItem('e2eFlags', JSON.stringify({ handoverTest: true })); sessionStorage.setItem('tsumugiStaffSession', JSON.stringify({ staffId: 's1', username: 'store1', role: 'staff', storeId: 'demo', storeName: 'テスト店', displayName: 'テスト店', token: '', kind: 'store', memberId: null, hasPin: false })); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm_x', name: '検査 職員A', roleLabel: '介護職員', isAdmin: false })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, t: Date.now(), ampm: 'AM' })); });
  await reload(page);
  // 提供記録(上の見出しを出さない画面): 上のタブの帯に名字と交代
  const v = await page.evaluate(() => { const hb = document.querySelector('[data-testid="tsu-pair-handover"]'); const nm = document.querySelector('[data-testid="tsu-pair-who"]'); const strip = document.querySelector('[data-testid="tsu-pair"]'); if (!hb || !nm || !strip) return null; const q = hb.getBoundingClientRect(); const tabs = [...strip.querySelectorAll('[role="tab"]')].map(t => t.getBoundingClientRect()); const menu = document.querySelector('[data-testid="tsu-pair-menu"]').getBoundingClientRect();
    const on = strip.querySelector('[role="tab"].on').getBoundingClientRect(); const af = getComputedStyle(strip, '::after'); const ul = parseFloat(af.left) + parseFloat(af.width) / 2;
    return { right: Math.round(q.right), left: Math.round(q.left), h: Math.round(q.height), w: Math.round(q.width), iw: window.innerWidth, txt: nm.textContent, pill: /交代/.test(hb.textContent), tabW: tabs.map(t => Math.round(t.width)), menuL: Math.round(menu.left), ulOff: Math.round(Math.abs(ul - (on.left + on.width / 2))), sw: document.documentElement.scrollWidth }; });
  console.log('スマホ幅 提供記録', JSON.stringify(v));
  r.d1_phone_pair_surname = !!v && v.txt === '検査' && v.pill; r.d2_phone_pair_fits = !!v && v.right <= v.menuL + 1 && v.left >= 0 && v.sw <= v.iw + 1 && v.tabW.every(w => w >= 90);
  r.d3_phone_pair_tap = !!v && v.h >= 39 && v.w >= 88; // 帯の高さ(40px・下の線 1px)いっぱい = 隣の見出しと同じ r.d4_phone_pair_underline = !!v && v.ulOff <= 2; // 下線は選んでいる見出しの真ん中
  await page.getByTestId('tsu-pair-handover').click(); await page.waitForTimeout(1500);
  r.d5_phone_pair_handover = (await recNow(page)) === null;
  // ホーム(上の見出しがある画面): 名字だけ・はみ出さない・題名も見える
  await page.evaluate(() => { sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm_x', name: '検査 職員A', roleLabel: '介護職員', isAdmin: false })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dashboard', pid: null, t: Date.now(), ampm: 'AM' })); });
  await reload(page);
  const h = await page.evaluate(() => { const hb = document.querySelector('[data-testid="hdr-handover"]'); const chip = document.querySelector('[data-testid="hdr-recorder"]'); const h1 = document.querySelector('header.tsu-app-header h1'); if (!hb || !chip || !h1) return null; const q = hb.getBoundingClientRect(), t = h1.getBoundingClientRect(); const vis = [...chip.children].filter(c => getComputedStyle(c).display !== 'none').map(c => c.textContent).join('');
    return { right: Math.round(q.right), left: Math.round(q.left), h: Math.round(q.height), iw: window.innerWidth, txt: vis, titleW: Math.round(t.width), sw: document.documentElement.scrollWidth }; });
  console.log('スマホ幅 ホーム', JSON.stringify(h));
  r.d6_phone_home_surname = !!h && h.txt === '検査'; r.d7_phone_home_fits = !!h && h.right <= h.iw && h.left >= 0 && h.sw <= h.iw + 1; r.d8_phone_home_tap_44 = !!h && h.h >= 44; r.d9_phone_home_title_visible = !!h && h.titleW >= 60;
  await ctx.close(); }
r.z_no_pageerror = errs.length === 0;
const bad = Object.keys(r).filter(k => r[k] !== true);
Object.keys(r).forEach(k => console.log((r[k] === true ? 'OK  ' : 'NG  ') + k));
console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad.length ? 1 : 0);
