// 2026-12-23(本部「タブレットで体調(気分)を入力すると、入力したあと また体調の画面になっている。後ろの表も反応しているのでは」)
//   体調の画面のボタンは 指を離した瞬間に確定して 画面を閉じる → そのあとに来るタップ(click)が 後ろの表に当たっていた
//   ① 体調を選ぶ・「決定」「戻る」「✕」のあと、後ろの画面に タップが届かない  ② 体調は入る・画面は閉じたまま  ③ そのあとの ふつうのタップは効く
//   実行: node chk/chk_1223kibunghost.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, name, extra) => { if (c) { ok++; console.log('  ok  ', name); } else { ng++; console.log('  NG  ', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const w = (ms) => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch();
for (const [tag, vp] of [['iPad 横', { width: 1024, height: 768 }], ['iPad 縦', { width: 820, height: 1180 }]]) {
  const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(700);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.systemSettings.kibunDisabled = false; d.holidays = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
    const dt = new Date(); while (dt.getDay() === 0 || dt.getDay() === 6) dt.setDate(dt.getDate() + 1); const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, date: iso, ampm: 'AM', t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await w(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  // 後ろの画面に届いたタップ(click)を数える(体調の画面の外に届いたものだけ)
  await page.evaluate(() => { window.__clk = []; document.body.addEventListener('click', (e) => { const el = e.target; const inModal = !!(el.closest && el.closest('[data-testid="kibun-modal"]')); window.__clk.push({ inModal, tag: el.tagName, tid: (el.closest && el.closest('[data-testid]') || {}).dataset ? (el.closest('[data-testid]').dataset.testid || '') : '', x: Math.round(e.clientX), y: Math.round(e.clientY) }); }); });
  const leaked = async () => (await page.evaluate(() => window.__clk.filter(c => !c.inModal)));
  const reset = () => page.evaluate(() => { window.__clk = []; });
  const tap = async (loc) => { const bb = await loc.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const modal = () => page.getByTestId('kibun-modal');
  const cells = page.locator('[data-testid^="rv-kibun-open-arrival-"]:not([disabled])'); const n = await cells.count();
  R(n >= 2, `${tag} 体調の欄がある(見本データ)`, n);
  const cell = cells.first(); const cid = await cell.getAttribute('data-testid');
  await cell.scrollIntoViewIfNeeded(); await tap(cell); await w(600);
  R(await modal().count() === 1 && await page.getByText('体調を選んでください').count() === 1, `${tag} 体調の欄を押すと 体調の画面が開く`);
  await reset();
  const mood = page.getByTestId('kibun-grid').locator('button').nth(1); await tap(mood); await w(700);
  R(await page.getByTestId('kibun-note').count() === 1, `${tag} 体調を選ぶと 特記の内容の画面へ`);
  R(await page.evaluate(() => document.activeElement && document.activeElement.tagName) !== 'TEXTAREA', `${tag} 体調を選んだ直後に 文字の欄が勝手に開かない(キーボードが出ない)`);
  await reset();
  // 「決定」をいろいろな位置で(後ろの表の どのマスに当たっても 反応しない)
  await tap(page.getByTestId('kibun-ok')); await w(900);
  const lk = await leaked();
  R(lk.length === 0, `${tag}「決定」のあと 後ろの画面に タップが届かない`, lk);
  R(await modal().count() === 0, `${tag}「決定」のあと 体調の画面は 閉じたまま(もう一度 開かない)`);
  R(await page.locator('[data-testid="keypad"], [data-testid="tsu-keypad"]').count() === 0, `${tag} テンキーなど ほかの小窓も 開かない`);
  const saved = await page.evaluate((cid) => { const el = document.querySelector(`[data-testid="${cid}"]`); return el ? el.innerText.trim() : ''; }, cid);
  R(saved.length > 0 && !/未入力|—|^$/.test(saved), `${tag} 選んだ体調は 欄に入っている`, saved);
  // そのあとの ふつうのタップは効く(同じ欄を もう一度押すと 開く)
  await w(600); await reset(); await tap(page.locator(`[data-testid="${cid}"]`)); await w(600);
  R(await modal().count() === 1, `${tag} そのあとに 欄を押すと ふつうに開く(タップを止めすぎない)`);
  // 「✕」で閉じたときも 後ろに届かない
  await reset(); await tap(page.getByTestId('kibun-close')); await w(900);
  const lk2 = await leaked(); R(lk2.length === 0 && await modal().count() === 0, `${tag}「✕」のあとも 後ろの画面に タップが届かない`, lk2);
  // 体調を選ぶ →「戻る」→ もう一度選ぶ → 決定(後ろに届かない)
  await w(600); await tap(cells.nth(1)); await w(600); await reset();
  await tap(page.getByTestId('kibun-grid').locator('button').nth(2)); await w(600); await tap(page.getByTestId('kibun-back')); await w(600);
  R(await page.getByText('体調を選んでください').count() === 1, `${tag}「戻る」で 体調を選ぶ画面に戻る`);
  await tap(page.getByTestId('kibun-grid').locator('button').nth(0)); await w(600); await tap(page.getByTestId('kibun-ok')); await w(900);
  const lk3 = await leaked(); R(lk3.length === 0 && await modal().count() === 0, `${tag} 続けて入れても 後ろの画面に タップが届かない・画面は閉じたまま`, lk3);
  await ctx.close(); }
await b.close();
console.log(`\n結果: ok ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
