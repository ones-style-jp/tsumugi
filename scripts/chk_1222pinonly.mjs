// 2026-12-22 trial798(本部の 3 点)
//   A 最初の画面(どなたですか): PIN を登録した方は 名前の一覧に出さない(PIN で入る)。まだの方だけ名前が出る
//   B PIN の注意書きが 出ても消えても、数字の表が動かない(最初の画面・名前のあとの小窓・PIN を決める小窓。iPad の横 / 縦・スマホ)
//   C 職員の 分析(個人)に「支援経過表」のタブ(見るだけ・年で絞る・個人ファイルへ)
//   実行: node chk/chk_1222pinonly.mjs --port 4175 [--out <スクショの置き場>/]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const OUT = (() => { const i = process.argv.indexOf('--out'); return i >= 0 ? process.argv[i + 1] : ''; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const open = async (hash, vw, vh, e2e, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  if (e2e) await page.addInitScript((v) => { window.__tsumugiE2E = v; }, e2e);
  await page.goto(`http://localhost:${PORT}/${hash}`, { waitUntil: 'networkidle' }); if (hash) await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const e2eOf = (page) => page.evaluate(() => window.__tsumugiE2E || {});
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: OUT + name }); };
const box = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { y: Math.round(r.top * 10) / 10, h: Math.round(r.height * 10) / 10 }; }, sel);
const same = (a, b2) => !!a && !!b2 && a.y === b2.y && a.h === b2.h;
const SIZES = [['iPad 横', 1180, 820, false], ['iPad 縦', 820, 1180, false], ['スマホ', 390, 844, true], ['PC', 1366, 900, false]];

// ===== A 最初の画面: PIN を登録した方は 名前の一覧に出さない =====
{ const { ctx, page } = await open('#picker', 1180, 820);
  R(await page.getByTestId('picker-member-m1').count() === 0, 'A PIN を登録した方(見本 花子)は 名前の一覧に出ない');
  R(await page.getByTestId('picker-member-m2').count() === 1, 'A まだの方(見本 次郎)は 名前の一覧に出る');
  const note = page.getByTestId('picker-pin-note'); const nt = await note.innerText();
  R(await note.getAttribute('data-done') === '1' && await note.getAttribute('data-left') === '1' && /まだ登録していない方/.test(nt) && /1 名/.test(nt), 'A 一覧の上に 説明(登録した方 1 名)', nt.replace(/\n/g, ' ').slice(0, 70));
  R(await page.getByTestId('quick-pin').count() === 1, 'A 上に「PIN で入る」');
  await shot(page, 'a_picker.png');
  for (const d of ['1', '2', '3', '4']) await page.getByTestId(`quick-pin-${d}`).click(); await page.waitForTimeout(400);
  R((await e2eOf(page)).picked === 'm1', 'A PIN を入れると その方として入る', (await e2eOf(page)).picked);
  await ctx.close(); }
{ const { ctx, page } = await open('#picker', 1180, 820);
  await page.getByTestId('picker-member-m2').click(); await page.waitForTimeout(300);
  R((await e2eOf(page)).picked === 'm2' && await page.getByTestId('pin-prompt').count() === 0, 'A まだの方は 名前を押して入れる(今までどおり)'); await ctx.close(); }
{ const { ctx, page } = await open('#picker', 1180, 820, { multiRole: 'admin' });
  R(await page.getByTestId('picker-member-m1').count() === 0 && await page.getByTestId('picker-member-m3').count() === 0, 'A 同じ方の 別の役職の行も 出ない');
  R(await page.getByTestId('picker-pin-note').getAttribute('data-done') === '1', 'A 同じ方は 1 名と数える');
  for (const d of ['1', '2', '3', '4']) await page.getByTestId(`quick-pin-${d}`).click(); await page.waitForTimeout(400);
  R((await e2eOf(page)).picked === 'm3', 'A 管理者の役職がある方は PIN で 管理者の行で入る(今までどおり)', (await e2eOf(page)).picked); await ctx.close(); }
{ const { ctx, page } = await open('#picker', 1180, 820, { pinRequired: true });
  R(await page.getByTestId('picker-member-m1').count() === 0 && await page.getByTestId('picker-member-m2').count() === 1, 'A PIN 必須の店舗でも 同じ(まだの方だけ名前が出る)'); await ctx.close(); }
{ const { ctx, page } = await open('#picker', 1180, 820, { pinLoading: true });
  R(await page.locator('[data-testid^="picker-member-"]').count() === 0 && /読み込んでいます/.test(await page.locator('body').innerText()), 'A PIN の登録の読み込みが済むまで 名前を出さない');
  await page.waitForTimeout(5300);
  R(await page.getByTestId('picker-member-m2').count() === 1, 'A 読み込みが 5 秒たっても済まないときは 名前を出す(入れなくならない)'); await ctx.close(); }

// ===== B PIN の注意書きで 数字の表が動かない =====
for (const [nm, vw, vh, ph] of SIZES) {
  // 最初の画面の「PIN で入る」
  { const { ctx, page } = await open('#picker', vw, vh, null, ph);
    const k0 = await box(page, '[data-testid="quick-pin-keys"]'); const d0 = await box(page, '[data-testid="quick-pin-dots"]'); const c0 = await box(page, '[data-testid="quick-pin"]'); const m0 = await box(page, '[data-testid="picker-member-m2"]');
    for (const d of ['5', '5', '5', '5']) await page.getByTestId(`quick-pin-${d}`).click(); await page.waitForTimeout(350);
    const msg = page.getByTestId('quick-pin-msg');
    R(await msg.getAttribute('data-err') === '1' && /PIN が違います/.test(await msg.innerText()), `B ${nm} 最初の画面: 間違えると 注意書きが出る`);
    const k1 = await box(page, '[data-testid="quick-pin-keys"]'); const d1 = await box(page, '[data-testid="quick-pin-dots"]'); const c1 = await box(page, '[data-testid="quick-pin"]'); const m1 = await box(page, '[data-testid="picker-member-m2"]');
    R(same(k0, k1) && same(d0, d1) && same(c0, c1) && same(m0, m1), `B ${nm} 最初の画面: 注意書きが出ても 数字の表・丸・下の名前は動かない`, { k0, k1, d0, d1 });
    if (nm === 'iPad 横') await shot(page, 'b_quick_err.png');
    await page.getByTestId('quick-pin-7').click(); await page.waitForTimeout(200);
    const k2 = await box(page, '[data-testid="quick-pin-keys"]'); const d2 = await box(page, '[data-testid="quick-pin-dots"]'); const m2 = await box(page, '[data-testid="picker-member-m2"]');
    R(await msg.getAttribute('data-err') === '0' && same(k0, k2) && same(d0, d2) && same(m0, m2), `B ${nm} 最初の画面: 次の数字を押して 注意書きが消えても 動かない`, { k2, d2 });
    await page.getByTestId('quick-pin-del').click();
    for (const d of ['9', '9', '9', '8']) await page.getByTestId(`quick-pin-${d}`).click(); await page.waitForTimeout(350);
    const k3 = await box(page, '[data-testid="quick-pin-keys"]'); const d3 = await box(page, '[data-testid="quick-pin-dots"]'); const m3 = await box(page, '[data-testid="picker-member-m2"]');
    R(/停止しました/.test(await msg.innerText()) && same(k0, k3) && same(d0, d3) && same(m0, m3), `B ${nm} 最初の画面: 長い注意書き(2 行)でも 動かない`, { k3, d3 });
    await ctx.close(); }
  // 名前のあと・スタッフ切替・ロックの PIN の小窓
  { const { ctx, page } = await open('#pinprompt', vw, vh, null, ph);
    const grid = '[data-testid="pin-prompt"] div[style*="grid"]'; const card = '[data-testid="pin-prompt"] > div';
    const g0 = await box(page, grid); const c0 = await box(page, card);
    R(/本人確認のため/.test(await page.getByTestId('pin-prompt-msg').innerText()), `B ${nm} 小窓: 初めは 説明の文`);
    for (const d of ['5', '5', '5', '5']) await page.keyboard.press(`Digit${d}`); await page.waitForTimeout(350);
    const g1 = await box(page, grid); const c1 = await box(page, card); const msg = page.getByTestId('pin-prompt-msg');
    R(await msg.getAttribute('data-err') === '1' && /PIN が違います/.test(await msg.innerText()) && same(g0, g1) && same(c0, c1), `B ${nm} 小窓: 間違えても 数字の表・小窓は動かない`, { g0, g1 });
    if (nm === 'iPad 横') await shot(page, 'b_prompt_err.png');
    await page.keyboard.press('Digit1'); await page.waitForTimeout(150); const g2 = await box(page, grid);
    R(same(g0, g2), `B ${nm} 小窓: 次の数字を押しても 動かない`);
    for (const d of ['9', '9', '9']) await page.keyboard.press(`Digit${d}`); await page.waitForTimeout(350); // 1999 → 違います
    for (const d of ['9', '9', '9', '8']) await page.keyboard.press(`Digit${d}`); await page.waitForTimeout(350);
    const g3 = await box(page, grid); const c3 = await box(page, card);
    R(/停止しました/.test(await msg.innerText()) && same(g0, g3) && same(c0, c3), `B ${nm} 小窓: 長い注意書き(2 行)でも 動かない`, { g3 });
    for (const d of ['1', '2', '3', '4']) await page.keyboard.press(`Digit${d}`); await page.waitForTimeout(350);
    R((await e2eOf(page)).pinOk === true, `B ${nm} 小窓: 正しい PIN で入れる`);
    await ctx.close(); }
  // PIN を決める小窓
  { const { ctx, page } = await open('#pinchange', vw, vh, null, ph);
    const grid = '[data-testid="pin-change"] div[style*="grid"]';
    const g0 = await box(page, grid);
    for (const d of ['7', '3', '9', '1']) await page.getByTestId(`pin-change-k-${d}`).click(); await page.waitForTimeout(200); // 今の PIN
    const gA = await box(page, grid);
    for (const d of ['1', '1', '1', '1']) await page.getByTestId(`pin-change-k-${d}`).click(); await page.waitForTimeout(250); // 使えない番号
    const g1 = await box(page, grid); const errN = await page.getByTestId('pin-change-err').count();
    R(errN === 1 && same(g0, gA) && same(g0, g1), `B ${nm} PIN を決める: 注意書きが出ても 数字の表は動かない`, { g0, g1 });
    for (const d of ['5', '8', '2', '6']) await page.getByTestId(`pin-change-k-${d}`).click(); await page.waitForTimeout(250);
    const g2 = await box(page, grid);
    R(await page.getByTestId('pin-change-err').count() === 0 && same(g0, g2), `B ${nm} PIN を決める: 注意書きが消えても 動かない`, { g2 });
    await ctx.close(); }
}

// ===== C 分析(個人)に 支援経過表のタブ =====
const mk = async (vw, vh, phone) => { const { ctx, page } = await open('', vw, vh, null, phone); return { ctx, page }; };
const nav = async (page, view, pid) => { await page.evaluate(([v, pid]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })); }, [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const seed = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中'); const pf = p.personalFile = p.personalFile || {};
  pf.supportProgress = [...(pf.supportProgress || []), { id: 'sp_chk_1', date: '2025-11-05', staff: '職員A', from: 'ご家族', content: '検査の行（去年）' }, { id: 'sp_chk_2', date: '2026-12-10', staff: '職員A', from: 'ケアマネジャー', content: '検査の行（今年・新しい）' }, { id: 'sp_chk_3', date: '2026-06-01', staff: '職員A', from: '', content: '検査の行（今年・古い）' }];
  p._savedAt = Date.now(); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
{ const { ctx, page } = await mk(1366, 1000, false); const pid = await seed(page);
  await nav(page, 'dash_personal', pid); await page.waitForTimeout(800);
  const tabs = await page.locator('[data-testid^="pd-tab-"]:visible').allInnerTexts();
  R(tabs.join('|') === '通所記録|モニタリング|計画書|支援経過表', 'C 分析(個人): タブは 4 つ(支援経過表が増えた)', tabs);
  await page.getByTestId('pd-tab-support').click(); await page.waitForTimeout(700);
  R(await page.getByTestId('pd-pane-support').filter({ visible: true }).count() === 1 && await page.locator('#print-content-analysis:visible').count() === 0, 'C 支援経過表のタブ: 支援経過表だけが出る');
  const rows = await page.getByTestId('pd-support-row').allInnerTexts(); const mine = rows.filter(t => /検査の行/.test(t)).map(t => t.replace(/\n/g, ' '));
  R(mine.length === 3 && /今年・新しい/.test(mine[0]) && /去年/.test(mine[2]), 'C 行は 新しい日が上', mine.map(t => t.slice(0, 40)));
  R(/2026年12月10日/.test(mine[0]) && /ケアマネジャー/.test(mine[0]) && /担当: 職員A/.test(mine[0]), 'C 行に 日付・連絡元・担当・内容');
  R(await page.locator('.tsu-period-tabs:visible').count() === 0, 'C 支援経過表のタブでは 期間の選ぶ欄を出さない');
  await shot(page, 'c_support.png');
  await page.getByTestId('pd-support-y-2025').click(); await page.waitForTimeout(300);
  const r25 = await page.getByTestId('pd-support-row').allInnerTexts();
  R(r25.length >= 1 && r25.every(t => /2025年/.test(t)) && await page.getByTestId('pd-support-count').innerText() === `${r25.length} 件`, 'C 年で絞れる(2025 年)', r25.length);
  await page.getByTestId('pd-support-y-all').click(); await page.waitForTimeout(300);
  R((await page.getByTestId('pd-support-row').count()) === rows.length, 'C 「すべて」で戻る');
  // ダウンロードの書類は 今までどおり(タブを開いたままでも 通所記録の中身が出る) — 分析の入れ物が残っている
  R(await page.locator('#print-content-analysis').count() === 1, 'C ダウンロード用の入れ物は残っている');
  await page.getByTestId('pd-support-edit').click(); await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText(); const tas = await page.evaluate(() => [...document.querySelectorAll('textarea')].map(x => x.value));
  R(/個人ファイル/.test(body) && /支援経過表/.test(body) && tas.some(v => /検査の行（今年・新しい）/.test(v)) && /分析（個人）に戻る/.test(body), 'C 「書く・直す」で 個人ファイルの支援経過表が開く(「分析（個人）に戻る」も出る)');
  await page.locator('button:visible', { hasText: '分析（個人）に戻る' }).last().click(); // 個人ファイルの見出しの中のボタン(上の帯のものは 個人ファイルの下に隠れている) await page.waitForTimeout(2000);
  R(await page.getByTestId('pd-tabs').filter({ visible: true }).count() === 1, 'C 「分析（個人）に戻る」で 分析(個人)に戻る');
  await ctx.close(); }
{ const { ctx, page } = await mk(390, 844, true); const pid = await seed(page);
  await nav(page, 'dash_personal', pid); await page.waitForTimeout(800);
  const g = await page.evaluate(() => { const t = document.querySelector('[data-testid="pd-tabs"]'); const bs = [...t.querySelectorAll('button')].map(x => x.getBoundingClientRect()); return { sw: t.scrollWidth, cw: t.clientWidth, right: Math.round(Math.max(...bs.map(r => r.right))), vw: window.innerWidth, minH: Math.round(Math.min(...bs.map(r => r.height))), tops: [...new Set(bs.map(r => Math.round(r.top)))].length }; });
  R(g.sw <= g.cw + 1 && g.right <= g.vw && g.tops === 1 && g.minH >= 44, 'C スマホ: 4 つのタブが 1 行に入る(押せる高さ 44px)', g);
  await page.getByTestId('pd-tab-support').click(); await page.waitForTimeout(700);
  const g2 = await page.evaluate(() => ({ sx: document.documentElement.scrollWidth, vw: window.innerWidth }));
  R(await page.getByTestId('pd-support').filter({ visible: true }).count() === 1 && g2.sx <= g2.vw, 'C スマホ: 支援経過表のタブ(横にはみ出さない)', g2); await shot(page, 'c_phone.png');
  await ctx.close(); }
{ const { ctx, page } = await mk(1366, 1000, false);
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = (d.patients || []).filter(x => x.status === '利用中'); return ps[ps.length - 1].id; });
  await nav(page, 'dash_personal', pid); await page.waitForTimeout(800); await page.getByTestId('pd-tab-support').click(); await page.waitForTimeout(600);
  R(await page.getByTestId('pd-support').count() === 1 && (await page.getByTestId('pd-support-row').count() > 0 || await page.getByTestId('pd-support-none').count() === 1), 'C 手で足した行が無い方でも 出る(自動の行 か「まだありません」)');
  await ctx.close(); }

// ===== D 古いパスキーが選ばれて 顔・指紋が 2 回になったとき、入ったあとに 1 回だけ理由を出す =====
{ const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; }); page.on('dialog', d => d.accept());
  const cdp = await ctx.newCDPSession(page); await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const b64u = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const STAFF = { id: 'st1', username: 'kensa', role: 'staff', store_id: 's1', stores: { name: 'テスト店', short_name: 'テスト' }, display_name: '見本 花子', kind: 'person', member_id: 'm1', has_pin: true };
  const calls = []; let credId = '';
  await page.route('**/api/staff-auth', async (route) => { const body = JSON.parse(route.request().postData() || '{}'); calls.push(body); const ok2 = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (body.action === 'passkey_login_options') return ok2({ options: { challenge: b64u('challenge-auth-' + calls.length), rpId: 'localhost', timeout: 60000, userVerification: 'required', allowCredentials: [] } });
    if (body.action === 'passkey_login_verify') { const n = calls.filter(c => c.action === 'passkey_login_verify').length;
      if (n === 1) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'このパスキーは古いものです（登録済み: 1件）', pk_stale: 'old-cred-id', pk_allow: [credId], pk_sid: 'st1', pk_uid: b64u('staff:st1') }) });
      return ok2({ staff: STAFF, token: 'tok2' }); }
    return route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }); });
  await page.goto(`http://localhost:${PORT}/#stafflogin`, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  credId = await page.evaluate(async () => { const c = await navigator.credentials.create({ publicKey: { challenge: new Uint8Array(16), rp: { name: 'つむぎ', id: 'localhost' }, user: { id: new TextEncoder().encode('staff:st1'), name: 'kensa', displayName: '見本 花子' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' } } }); return c.id; });
  await page.evaluate(() => { localStorage.setItem('tsumugiStaffPasskeyDev', '1'); sessionStorage.removeItem('tsumugiPkStaleNote'); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(900);
  // (Chromium の仮想の認証器は 欄の自動入力を自動で選ぶことがある。まだ入っていなければ ボタンを押す)
  if (!(await page.evaluate(() => window.__tsumugiE2E && window.__tsumugiE2E.staffSession))) { await page.getByTestId('staff-passkey-login').click({ timeout: 3000 }).catch(() => {}); }
  await page.waitForTimeout(3500);
  const vs = calls.filter(c => c.action === 'passkey_login_verify');
  R(vs.length === 2 && vs[1].expect_sid === 'st1', 'D 古いパスキー → 登録済みだけで もう 1 回 確かめる(今までどおり)', { n: vs.length, sid: vs[1] && vs[1].expect_sid });
  R(!!(await page.evaluate(() => window.__tsumugiE2E && window.__tsumugiE2E.staffSession)), 'D 2 回目で入れる');
  R(await page.evaluate(() => sessionStorage.getItem('tsumugiPkStaleNote')) === '1', 'D 「2 回になった」印が付く');
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const note = page.getByTestId('pk-stale-note');
  R(await note.count() === 1 && /古いパスキー/.test(await note.innerText()) && /パスワード/.test(await note.innerText()), 'D 入ったあとに 理由と直し方が出る');
  if (OUT) await page.screenshot({ path: OUT + 'd_pkstale.png' });
  await page.getByTestId('pk-stale-note-close').click(); await page.waitForTimeout(300);
  R(await note.count() === 0 && await page.evaluate(() => sessionStorage.getItem('tsumugiPkStaleNote')) === null, 'D 閉じると 消える');
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  R(await page.getByTestId('pk-stale-note').count() === 0, 'D 読み込み直しても もう出ない(1 回だけ)');
  await ctx.close(); }
{ const { ctx, page } = await open('', 1180, 820);
  R(await page.getByTestId('pk-stale-note').count() === 0, 'D ふだん(1 回で入れたとき)は 出ない'); await ctx.close(); }

await b.close();
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
