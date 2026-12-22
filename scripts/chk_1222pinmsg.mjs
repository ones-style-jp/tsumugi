// 2026-12-22 安定版 1221f: PIN の注意書きが 出ても消えても、数字の表が動かない(最初の画面・PIN の確かめの小窓・PIN を決める小窓。iPad の横 / 縦・スマホ・PC)
//   実行: node chk/chk_1222pinmsg.mjs --port 4173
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
for (const [nm, vw, vh, ph] of SIZES) {
  { const { ctx, page } = await open('#picker', vw, vh, null, ph);
    const k0 = await box(page, '[data-testid="quick-pin-keys"]'); const d0 = await box(page, '[data-testid="quick-pin-dots"]'); const c0 = await box(page, '[data-testid="quick-pin"]');
    for (const d of ['5', '5', '5', '5']) await page.getByTestId(`quick-pin-${d}`).click(); await page.waitForTimeout(350);
    const msg = page.getByTestId('quick-pin-msg');
    const k1 = await box(page, '[data-testid="quick-pin-keys"]'); const d1 = await box(page, '[data-testid="quick-pin-dots"]'); const c1 = await box(page, '[data-testid="quick-pin"]');
    R(await msg.getAttribute('data-err') === '1' && /PIN が違います/.test(await msg.innerText()) && same(k0, k1) && same(d0, d1) && same(c0, c1), `${nm} 最初の画面: 間違えて注意書きが出ても 数字の表・丸は動かない`, { k0, k1 });
    await page.getByTestId('quick-pin-7').click(); await page.waitForTimeout(200);
    const k2 = await box(page, '[data-testid="quick-pin-keys"]'); const d2 = await box(page, '[data-testid="quick-pin-dots"]');
    R(await msg.getAttribute('data-err') === '0' && same(k0, k2) && same(d0, d2), `${nm} 最初の画面: 次の数字を押して 注意書きが消えても 動かない`, { k2 });
    await ctx.close(); }
  { const { ctx, page } = await open('#pinprompt', vw, vh, null, ph);
    const grid = '[data-testid="pin-prompt"] div[style*="grid"]'; const card = '[data-testid="pin-prompt"] > div';
    const g0 = await box(page, grid); const c0 = await box(page, card);
    R(/本人確認のため/.test(await page.getByTestId('pin-prompt-msg').innerText()), `${nm} 小窓: 初めは 説明の文`);
    for (const d of ['5', '5', '5', '5']) await page.keyboard.press(`Digit${d}`); await page.waitForTimeout(350);
    const g1 = await box(page, grid); const c1 = await box(page, card); const msg = page.getByTestId('pin-prompt-msg');
    R(await msg.getAttribute('data-err') === '1' && /PIN が違います/.test(await msg.innerText()) && same(g0, g1) && same(c0, c1), `${nm} 小窓: 間違えても 数字の表・小窓は動かない`, { g0, g1 });
    await page.keyboard.press('Digit1'); await page.waitForTimeout(150); const g2 = await box(page, grid);
    R(same(g0, g2), `${nm} 小窓: 次の数字を押しても 動かない`);
    await page.keyboard.press('Backspace'); for (const d of ['1', '2', '3', '4']) await page.keyboard.press(`Digit${d}`); await page.waitForTimeout(350);
    R((await e2eOf(page)).pinOk === true, `${nm} 小窓: 正しい PIN で入れる`);
    await ctx.close(); }
  { const { ctx, page } = await open('#pinchange', vw, vh, null, ph);
    const grid = '[data-testid="pin-change"] div[style*="grid"]';
    const g0 = await box(page, grid);
    for (const d of ['7', '3', '9', '1']) await page.getByTestId(`pin-change-k-${d}`).click(); await page.waitForTimeout(200);
    const gA = await box(page, grid);
    for (const d of ['1', '1', '1', '1']) await page.getByTestId(`pin-change-k-${d}`).click(); await page.waitForTimeout(250);
    const g1 = await box(page, grid); const errN = await page.getByTestId('pin-change-err').count();
    R(errN === 1 && same(g0, gA) && same(g0, g1), `${nm} PIN を決める: 注意書きが出ても 数字の表は動かない`, { g0, gA, g1 });
    for (const d of ['5', '8', '2', '6']) await page.getByTestId(`pin-change-k-${d}`).click(); await page.waitForTimeout(250);
    const g2 = await box(page, grid);
    R(await page.getByTestId('pin-change-err').count() === 0 && same(g0, g2), `${nm} PIN を決める: 注意書きが消えても 動かない`, { g2 });
    await ctx.close(); }
}
await b.close(); console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
