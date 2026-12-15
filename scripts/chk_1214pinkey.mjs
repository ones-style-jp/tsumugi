// 2026-12-14 1214c / trial750(本部「キーボードの上の段の 1〜0 を押しても PIN が反応しない」):
//   「どなたですか」の PIN(quick-pin)と 名前を押したあとの PIN の小窓(TsuPinPrompt)を、上の段・テンキー・かな入力(ぬ ふ あ う …)・全角・日本語入力中(Process)で押す
//   実行: node chk/chk_1214pinkey.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4173'; })();
const b = await chromium.launch(); let n = 0, fails = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
const open = async (hash) => { const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP' }); const page = await ctx.newPage(); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 160)));
  await page.goto(`http://localhost:${PORT}/${hash}`, { waitUntil: 'networkidle' }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const kd = (page, o) => page.evaluate((o) => { const t = document.activeElement || document.body; t.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...o })); }, o);
const e2e = (page) => page.evaluate(() => window.__tsumugiE2E || {});
const KANA = { 1: 'ぬ', 2: 'ふ', 3: 'あ', 4: 'う' };
// --- 名前を押したあとの PIN の小窓 ---
{ const { ctx, page } = await open('#pinprompt');
  ok(await page.getByTestId('pin-prompt').count() === 1, 'PIN の小窓が出る');
  for (const d of ['1', '2', '3', '4']) await page.keyboard.press(`Digit${d}`);
  await page.waitForTimeout(400); ok((await e2e(page)).pinOk === true, '上の段の 1〜4(半角)で入る'); await ctx.close(); }
{ const { ctx, page } = await open('#pinprompt');
  for (const d of ['1', '2', '3', '4']) await kd(page, { key: KANA[d], code: `Digit${d}` });
  await page.waitForTimeout(400); ok((await e2e(page)).pinOk === true, 'かな入力(ぬ ふ あ う)でも 上の段の場所で入る'); await ctx.close(); }
{ const { ctx, page } = await open('#pinprompt');
  await kd(page, { key: 'Process', code: 'Digit1', isComposing: true }); await kd(page, { key: '２', code: '' }); await page.keyboard.press('Numpad3'); await kd(page, { key: '4', code: 'Digit4' });
  await page.waitForTimeout(400); ok((await e2e(page)).pinOk === true, '日本語入力中(Process)・全角の「２」・テンキーをまぜても入る'); await ctx.close(); }
{ const { ctx, page } = await open('#pinprompt');
  await page.keyboard.press('Shift+Digit1'); await page.keyboard.press('Control+Digit1'); await page.waitForTimeout(200);
  const dots = await page.evaluate(() => [...document.querySelectorAll('[data-testid="pin-prompt"] div')].filter(d => d.style && d.style.borderRadius === '8px' && d.style.width === '16px' && d.style.background && !/226, 232, 240|e2e8f0/.test(d.style.background)).length);
  ok(dots === 0, `Shift・Ctrl を押しながらの数字は入れない (${dots})`);
  for (const d of ['9', '9']) await page.keyboard.press(`Digit${d}`); await page.keyboard.press('Backspace'); await page.waitForTimeout(150);
  const dots2 = await page.evaluate(() => [...document.querySelectorAll('[data-testid="pin-prompt"] div')].filter(d => d.style && d.style.width === '16px' && d.style.borderRadius === '8px' && !/226, 232, 240|e2e8f0/.test(d.style.background)).length);
  ok(dots2 === 1, `Backspace で 1 つ消える (${dots2})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); ok((await e2e(page)).pinCancel === true, 'Esc でやめる'); await ctx.close(); }
// --- 「どなたですか」の PIN ---
{ const { ctx, page } = await open('#picker');
  ok(await page.getByTestId('quick-pin').count() === 1, '「どなたですか」に PIN の段がある');
  for (const d of ['1', '2', '3', '4']) await kd(page, { key: KANA[d], code: `Digit${d}` });
  await page.waitForTimeout(600); ok((await e2e(page)).picked === 'm1', `「どなたですか」も かな入力の上の段で入る (${(await e2e(page)).picked})`); await ctx.close(); }
{ const { ctx, page } = await open('#picker');
  await kd(page, { key: 'Process', code: 'Digit1', isComposing: true }); await kd(page, { key: '２' }); await page.keyboard.press('Numpad3'); await page.keyboard.press('Digit4');
  await page.waitForTimeout(600); ok((await e2e(page)).picked === 'm1', '「どなたですか」も 日本語入力中・全角・テンキーで入る'); await ctx.close(); }
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
