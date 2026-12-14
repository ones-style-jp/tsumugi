// 2026-12-14 trial751 / 1214b: 本人ログインの PIN の鍵が 再読み込みで外れない・しばらく使っていなかった窓を読み込み直すと PIN の画面から
//   使い方: node chk/chk_1214lock.mjs --port 4175   (見本の画面に 本人ログインの形を置いて確かめる。サーバーには行かない)
import { chromium } from 'playwright';
const pi = process.argv.indexOf('--port'); const PORT = pi > 0 ? process.argv[pi + 1] : '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
const SESS = { kind: 'person', hasPin: true, memberId: 'demo_adm', displayName: '見本 管理者', token: 'x.e30.x', storeId: 'demo', role: 'staff', username: 'kensa' };
const REC = { id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true };
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
const setup = async (extra) => { await page.evaluate(({ SESS, REC, extra }) => { sessionStorage.clear(); sessionStorage.setItem('tsumugiStaffSession', JSON.stringify(SESS)); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(REC)); for (const [k, v] of Object.entries(extra || {})) sessionStorage.setItem(k, v); }, { SESS, REC, extra }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3500); };
const pinShown = () => page.getByTestId('pin-prompt').count().then(n => n > 0);
// ① ふだん(鍵なし・さっきまで使っていた)→ PIN の画面は出ない
await setup({ tsumugiIdleAt: String(Date.now() - 60 * 1000) });
R(!(await pinShown()), '使っていた窓を読み込み直しても PIN の画面は出ない');
// ② 鍵がかかった窓を読み込み直す → PIN の画面のまま
await setup({ tsumugiPersonLocked: '1', tsumugiIdleAt: String(Date.now()) });
R(await pinShown(), '鍵がかかった窓は 読み込み直しても PIN の画面');
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000);
R(await pinShown(), 'もう 1 回読み込み直しても PIN の画面');
// ③ しばらく(2 時間)さわっていない窓を読み込み直す → すぐ PIN の画面
await setup({ tsumugiIdleAt: String(Date.now() - 2 * 3600 * 1000) });
await page.waitForTimeout(1500);
R(await pinShown(), '2 時間さわっていない窓を読み込み直すと PIN の画面');
R(await page.evaluate(() => sessionStorage.getItem('tsumugiPersonLocked')) === '1', '鍵の控えが残る');
// ④ キーボードで数字が入る(上の段・日本語入力中)
await page.keyboard.press('Digit1'); await page.keyboard.press('Digit2');
const filled = await page.getByTestId('pin-prompt').evaluate(el => [...el.querySelectorAll('*')].filter(x => { const bg = getComputedStyle(x).backgroundColor; return bg === 'rgb(61, 80, 33)' && x.getBoundingClientRect().width < 40; }).length);
R(filled === 2, 'PIN の画面でキーボードの数字が入る(2 つ点く)', { filled });
await b.close();
console.log(ng ? `${ng} FAIL / ${ok + ng}` : `ALL PASS ${ok}`); process.exit(ng ? 1 : 0);
