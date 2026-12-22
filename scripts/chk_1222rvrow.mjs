// 2026-12-22 trial799(本部「提供記録入力で 1 つのマスを押したとき、別の利用者が横一列で色付きになったり ずれたりする」)
//   A 行の黄色(data-rv-cur)は、テンキーが次の方へ進んでも 入力中のマスの行に付いてくる(前の方の行に残らない)。テンキーを閉じると どの行にも残らない
//   B 行に合わせると薄い黄色になる飾りは マウスのある端末だけ(iPad・スマホは 指が触れた行に残らない)
//   実行: node chk/chk_1222rvrow.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const mk = async (vw, vh, mobile) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(mobile ? { hasTouch: true, isMobile: true } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  await page.evaluate(() => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, date: null, ampm: 'AM', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); return { ctx, page }; };
// いまの様子: 黄色の行・入力中のマスの行(名前のマスの左の青い線)・テンキーが開いているか
const st = (page) => page.evaluate(() => { const rows = [...document.querySelectorAll('#record-table tr[data-rv-pid]')];
  const cur = rows.filter(r => r.hasAttribute('data-rv-cur')).map(r => r.getAttribute('data-rv-pid'));
  const act = rows.filter(r => [...r.children].some(td => /^3px/.test(td.style.borderLeft || '') || td.style.borderLeftWidth === '3px')).map(r => r.getAttribute('data-rv-pid'));
  return { cur, act, n: rows.length }; });
// 入力できる行(欠席・休止でない)の 体温のマス
const cells = (page) => page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].map(r => { const i = r.querySelector('input[inputmode="numeric"]:not([disabled])'); return i ? r.getAttribute('data-rv-pid') : null; }).filter(Boolean));

// ===== A 行の黄色が 入力中の行に付いてくる =====
{ const { ctx, page } = await mk(1366, 900, false); const ids = await cells(page);
  R(ids.length >= 3, 'A 入力できる行が 3 つ以上ある(見本)', ids.length);
  const tap = async (pid) => { await page.locator(`#record-table tr[data-rv-pid="${pid}"] input[inputmode="numeric"]:not([disabled])`).first().click(); await page.waitForTimeout(350); };
  await tap(ids[0]); let s = await st(page);
  R(s.cur.join() === String(ids[0]) && s.act.join() === String(ids[0]), 'A マスを押すと その行が黄色・入力中の行', s);
  // Enter 2 回 = 右のマスへ。行の終わりまで行くと 次の方の行へ進む
  let moved = false, bad = null, steps = 0;
  for (let i = 0; i < 80 && !moved; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(60); await page.keyboard.press('Enter'); await page.waitForTimeout(140); steps++;
    s = await st(page); if (!s.act.length) break; if (s.cur.join() !== s.act.join()) { bad = { i, ...s }; break; } if (s.act[0] !== String(ids[0])) moved = true; }
  R(moved && !bad, 'A テンキーが 次の方の行へ進むと 黄色も その行に付いてくる(前の方の行に残らない)', bad || { steps, cur: s.cur, act: s.act });
  // そのまま閉じる → どの行にも残らない
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); s = await st(page);
  if (s.act.length) { await page.mouse.click(700, 60); await page.waitForTimeout(500); s = await st(page); }
  R(s.cur.length === 0 && s.act.length === 0, 'A テンキーを閉じると どの行にも 色が残らない', s);
  // 別の行を押す → その行だけ
  await tap(ids[2]); s = await st(page);
  R(s.cur.join() === String(ids[2]) && s.act.join() === String(ids[2]), 'A 別の方のマスを押すと その行だけが黄色', s);
  await tap(ids[1]); s = await st(page);
  R(s.cur.join() === String(ids[1]) && s.act.join() === String(ids[1]), 'A 続けて別の方を押しても 1 行だけ', s);
  await ctx.close(); }

// ===== B 行に合わせたときの薄い黄色は マウスのある端末だけ =====
const hov = async (page, pid) => { const td = page.locator(`#record-table tr[data-rv-pid="${pid}"] > td`).first(); await td.hover({ position: { x: 20, y: 6 } }); await page.waitForTimeout(250);
  return page.evaluate((pid) => { const tr = document.querySelector(`#record-table tr[data-rv-pid="${pid}"]`); return { tr: getComputedStyle(tr).backgroundColor, td: getComputedStyle(tr.children[0]).backgroundColor, hover: tr.matches(':hover'), media: matchMedia('(hover: hover) and (pointer: fine)').matches }; }, pid); };
{ const { ctx, page } = await mk(1366, 900, false); const ids = await cells(page); const h = await hov(page, ids[1]);
  R(h.media && h.hover && h.td === 'rgb(254, 252, 232)', 'B パソコン(マウス): 行に合わせると 薄い黄色(今までどおり)', h); await ctx.close(); }
{ const { ctx, page } = await mk(1180, 820, true); const ids = await cells(page); const h = await hov(page, ids[1]);
  R(!h.media && h.td === 'rgb(255, 255, 255)' && (h.tr === 'rgba(0, 0, 0, 0)' || h.tr === 'rgb(255, 255, 255)'), 'B iPad(指): 触れた行に 薄い黄色が残らない', h); await ctx.close(); }
await b.close(); console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
