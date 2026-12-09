// 2026-10-26 試験版 trial411: ①本部: 確認コードで入れると hq_trust が端末に残り、次のログインは hq_trust を送ってコードなしで入れる ②事業所: 「○○さんとして続ける」は出ない(2026-10-31 に廃止・控えは消える) ③同じ名前で役職が複数 → PIN のあとに役職を選ぶ(2026-12-09 trial714 で やめた: 聞かずに入る)
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4173'; })();
const b = await chromium.launch(); const r = {};
const ctx = async () => { const c = await b.newContext({ viewport: { width: 420, height: 860 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await c.newPage(); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 160))); await page.addInitScript(() => { window.__tsumugiE2E = { loginMock: true, multiRole: true }; }); return page; };
// ① 本部の信頼の印
{ const page = await ctx(); const calls = [];
  await page.route('**/api/staff-auth', async (route) => { const body = JSON.parse(route.request().postData() || '{}'); calls.push(body);
    if (body.action === 'login' && body.hq_trust === 'TRUST1') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ staff: { id: 'hq1', username: 'hq', role: 'super_admin', display_name: '管理局' }, token: 'tok2' }) });
    if (body.action === 'login' && !body.code) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ need_code: true, hint: 'hq***@example.com', sent: true, sent_at: new Date().toISOString() }) });
    if (body.action === 'login' && body.code === '123456') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ staff: { id: 'hq1', username: 'hq', role: 'super_admin', display_name: '管理局' }, token: 'tok', hq_trust: 'TRUST1', hq_trust_exp: Date.now() + 30 * 60 * 1000 }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
  await page.goto(`http://localhost:${PORT}/#stafflogin`, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  await page.locator('input').nth(0).fill('hq'); await page.locator('input[type=password]').first().fill('Testpass1234'); await page.locator('button[type=submit]').click(); await page.waitForTimeout(600);
  await page.getByTestId('hq-code').locator('input').fill('123456'); await page.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  r.trustSaved = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('tsumugiHqTrust') || 'null').t === 'TRUST1'; } catch { return false; } });
  r.firstNoTrust = calls.filter(c => c.action === 'login').every(c => c.hq_trust === undefined);
  // 2回目: 印を送ってコードなし
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500); calls.length = 0;
  await page.locator('input').nth(0).fill('hq'); await page.locator('input[type=password]').first().fill('Testpass1234'); await page.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  { const _lg = calls.filter(c => c.action === 'login'); r.secondTrustSent = _lg.length === 1 && _lg[0].hq_trust === 'TRUST1'; } // ★ 2026-11-24: ログイン画面は passkey_login_options / device_id も呼ぶ(trial496/529)ので login だけ数える
  const sess = await page.evaluate(() => window.__tsumugiE2E && window.__tsumugiE2E.staffSession); r.secondNoCode = !!(sess && sess.token === 'tok2') && (await page.getByTestId('hq-code').count()) === 0;
  await page.context().close(); }
// ② 事業所の「続ける」 ★ 2026-10-31(trial487): 10/26 の「○○さんとして続ける／別の人」はやめた。控え(tsumugiRelogin)が端末に残っていても箱は出ず、開いたときに消える
{ const page = await ctx(); await page.goto(`http://localhost:${PORT}/#stafflogin`, { waitUntil: 'networkidle' });
  const ticket = { at: Date.now() - 3 * 60 * 1000, session: { staffId: 's1', username: 'store1', role: 'staff', storeId: 'st1', storeName: 'テスト店', displayName: 'テスト店', token: 'tokS', kind: 'store', memberId: null, hasPin: false }, recorder: { id: 'm1', name: '見本 花子', roleLabel: '介護職員' } };
  await page.evaluate((t) => localStorage.setItem('tsumugiRelogin', JSON.stringify(t)), ticket); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  const body = await page.evaluate(() => document.body.innerText);
  r.noBox = (await page.getByTestId('relogin-box').count()) === 0 && !/として続ける|さっきログアウト/.test(body) && (await page.locator('button[type=submit]').count()) === 1;
  r.ticketCleared = await page.evaluate(() => localStorage.getItem('tsumugiRelogin') === null);
  await page.context().close(); }
// ③ 役職が 2 つある方 ★ 2026-12-09 trial714(本部「PIN のあとに役職を選ぶのは手間」): 聞かずに入る。管理者の行があれば その行・無ければ PIN に結ばれた行
const pinKeys = async (page, last) => { for (const d of ['1', '2', '3', '4']) { const k = last ? page.locator('button', { hasText: new RegExp('^' + d + '$') }).last() : page.getByTestId('quick-pin').locator('button', { hasText: new RegExp('^' + d + '$') }); await k.click(); await page.waitForTimeout(80); } await page.waitForTimeout(500); };
{ const page = await ctx(); await page.goto(`http://localhost:${PORT}/#picker`, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  await pinKeys(page, false);
  r.noRoleChoice = (await page.getByTestId('role-choice').count()) === 0 && !/どの役職で入りますか/.test(await page.evaluate(() => document.body.innerText));
  r.pickedPinRow = (await page.evaluate(() => window.__tsumugiE2E.picked)) === 'm1';
  // 名前を押して PIN → 役職は聞かずに入る。★ 2026-12-10 trial715: 一覧のいちばん上の「見本 花子」は生活相談員の行(m3・PIN は介護職員の行 m1 に結ばれている)。
  //   その行を押しても ご本人の PIN を聞き、合えば押した行(m3)で入る(前は PIN を聞かずに入れた)
  await page.evaluate(() => { window.__tsumugiE2E.picked = null; }); await page.locator('button', { hasText: /見本 花子/ }).first().click(); await page.waitForTimeout(300);
  r.pinAskedOnOtherRoleRow = (await page.getByTestId('pin-prompt').count()) === 1 && (await page.evaluate(() => window.__tsumugiE2E.picked)) === null;
  await pinKeys(page, true); await page.locator('button', { hasText: /^(決定|確定|入る)$/ }).last().click().catch(() => {}); await page.waitForTimeout(400);
  r.noRoleChoiceAfterName = (await page.getByTestId('role-choice').count()) === 0 && (await page.getByTestId('pin-prompt').count()) === 0 && (await page.evaluate(() => window.__tsumugiE2E.picked)) === 'm3';
  await page.context().close(); }
// ③-2 同じ名前の行に管理者がある → 管理者の行で入る(管理者として確かめた印も付く)
{ const page = await ctx(); await page.evaluate(() => { window.__tsumugiE2E = { ...(window.__tsumugiE2E || {}), multiRole: 'admin' }; }); await page.addInitScript(() => { window.__tsumugiE2E = { ...(window.__tsumugiE2E || {}), multiRole: 'admin' }; });
  await page.goto(`http://localhost:${PORT}/#picker`, { waitUntil: 'networkidle' }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  await pinKeys(page, false);
  r.adminRowPicked = (await page.evaluate(() => window.__tsumugiE2E.picked)) === 'm3' && (await page.getByTestId('role-choice').count()) === 0;
  r.adminVerified = (await page.evaluate(() => sessionStorage.getItem('tsumugiAdminVerified'))) === '1';
  await page.context().close(); }
// ③-3 役職が 1 つだけの方は今までどおり
{ const page = await ctx(); await page.addInitScript(() => { window.__tsumugiE2E = { ...(window.__tsumugiE2E || {}), multiRole: false }; });
  await page.goto(`http://localhost:${PORT}/#picker`, { waitUntil: 'networkidle' }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  await pinKeys(page, false);
  r.singleRole = (await page.evaluate(() => window.__tsumugiE2E.picked)) === 'm1';
  await page.context().close(); }
console.log(r, Object.values(r).every(Boolean) ? 'PASS' : 'FAIL'); await b.close();
