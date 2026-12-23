// 2026-12-23(本部「ほかでも 小窓で後ろが反応するところがないか 調べて直して」): 全体の守り(lib/ghostTap.js)
//   検査用の小窓を画面に重ねて出し、タップ(click)より前の合図で閉じる → そのあとの click が 後ろの欄(体調の欄)に届かない
//   A 指を離した瞬間(pointerup)に閉じる  B touchend で閉じる  C 指を置いた瞬間(pointerdown)に閉じる(幕)
//   D 同じ作りの小窓に描き直したときは 届く(止めない)  E click で閉じる ふつうの小窓・そのあとのタップは 今までどおり
//   実行: node chk/chk_1223ghostguard.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, name, extra) => { if (c) { ok++; console.log('  ok  ', name); } else { ng++; console.log('  NG  ', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const w = (ms) => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch();
for (const [tag, vp, touch] of [['iPad(タッチ)', { width: 1024, height: 768 }, true], ['PC(マウス)', { width: 1366, height: 900 }, false]]) {
  const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: touch }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(700);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.systemSettings.kibunDisabled = false; d.holidays = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
    const dt = new Date(); while (dt.getDay() === 0 || dt.getDay() === 6) dt.setDate(dt.getDate() + 1); const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, date: iso, ampm: 'AM', t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await w(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const cell = page.locator('[data-testid^="rv-kibun-open-arrival-"]:not([disabled])').first(); await cell.scrollIntoViewIfNeeded(); const bb = await cell.boundingBox(); const X = bb.x + bb.width / 2, Y = bb.y + bb.height / 2;
  const tap = async () => { if (touch) await page.touchscreen.tap(X, Y); else await page.mouse.click(X, Y); await w(600); };
  const modal = () => page.getByTestId('kibun-modal').count(); const closeModal = async () => { if (await modal()) { await page.getByTestId('kibun-close').click(); await w(300); } };
  const blocked = () => page.evaluate(() => window.__tsuGhostN || 0);
  // 検査用の小窓: 体調の欄の真上にボタンを置く。how = 閉じる合図
  const pop = (how, again) => page.evaluate(([x, y, how, again]) => { const mk = () => { const L = document.createElement('div'); L.className = 'chk-ghost-pop'; L.setAttribute('data-testid', 'chk-ghost-pop'); L.style.cssText = 'position:fixed;inset:0;z-index:20000;background:rgba(0,0,0,.3)';
      const bt = document.createElement('button'); bt.textContent = '閉'; bt.setAttribute('data-testid', 'chk-ghost-btn'); bt.style.cssText = `position:fixed;left:${x - 40}px;top:${y - 25}px;width:80px;height:50px;background:#fff`; L.appendChild(bt); document.body.appendChild(L); return { L, bt }; };
    const { L, bt } = mk(); window.__chkAgain = 0;
    const close = () => { L.remove(); if (again) { const n = mk(); n.bt.addEventListener('click', () => { window.__chkAgain++; n.L.remove(); }); } };
    if (how === 'backdrop') { bt.remove(); L.addEventListener('pointerdown', close); } else bt.addEventListener(how, close); }, [X, Y, how, !!again]);
  const gone = async () => (await page.getByTestId('chk-ghost-pop').count()) === 0;

  let n0 = await blocked();
  if (touch) {
    await pop('pointerup'); await tap();
    R(await gone() && await modal() === 0, `${tag} A 指を離した瞬間に閉じる小窓: 後ろの体調の欄は 開かない`, await modal()); await closeModal();
    await pop('touchend'); await tap();
    R(await gone() && await modal() === 0, `${tag} B touchend で閉じる小窓: 後ろの体調の欄は 開かない`, await modal()); await closeModal();
    await pop('backdrop'); await tap();
    R(await gone() && await modal() === 0, `${tag} C 指を置いた瞬間に閉じる幕: 後ろの体調の欄は 開かない`, await modal()); await closeModal();
    R(await blocked() >= n0 + 1, `${tag} 守りが働いた回数が増えている`, [n0, await blocked()]);
    await pop('pointerup', true); await tap();
    R(await page.evaluate(() => window.__chkAgain) === 1 && await modal() === 0, `${tag} D 同じ作りの小窓に描き直したとき: そのボタンには届く(止めない)`, await page.evaluate(() => window.__chkAgain));
    await page.evaluate(() => document.querySelectorAll('.chk-ghost-pop').forEach(e => e.remove()));
  } else {
    await pop('pointerup'); await tap();
    R(await gone() && await modal() === 0, `${tag} A 離した瞬間に閉じる小窓(マウス): 後ろの体調の欄は 開かない`, await modal()); await closeModal();
  }
  // E click で閉じる ふつうの小窓 → そのあとのタップは 今までどおり
  await pop('click'); await tap();
  R(await gone() && await modal() === 0, `${tag} E click で閉じる小窓は ふつうに閉じる(後ろは 開かない)`);
  await w(300); await tap();
  R(await modal() === 1, `${tag} E そのあと 体調の欄を押すと ふつうに開く`); await closeModal();
  // ふつうの画面のタップ・アプリの小窓(テンキー)の開け閉めは そのまま
  n0 = await blocked(); await tap(); R(await modal() === 1, `${tag} 続けて押しても 開く`); await closeModal(); await tap(); await closeModal();
  R(await blocked() === n0, `${tag} ふつうの操作では 守りは働かない`, [n0, await blocked()]);
  await ctx.close(); }
await b.close();
console.log(`\n結果: ok ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
