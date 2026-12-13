// 2026-12-13 trial740: 表示の残り(送迎表 1 週間の 午前 / 午後 の札・体力測定の周期の「ごと」・緊急連絡の「◯名」・席から外す × の押せる範囲)
//   実行: node chk/chk_1213lay4.mjs [port]
import { chromium, devices } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const mk = async (vp) => { const ctx = await b.newContext({ ...(vp.viewport ? vp : { viewport: vp }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); const dlg = []; page.on('dialog', d => { dlg.push(d.message()); if (page.__dismiss) d.dismiss(); else d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page, dlg }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, p, x]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })); Object.entries(x || {}).forEach(([k, val]) => sessionStorage.setItem(k, val)); }, [view, pid, extra]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const w = (page, ms) => page.waitForTimeout(ms);
const lines = (page, sel, text) => page.evaluate(([sel, text]) => { const t = [...document.querySelectorAll(sel)].find(x => x.offsetParent && (text instanceof Object ? new RegExp(text.re).test(x.innerText.trim()) : x.innerText.trim() === text)); if (!t) return null; const r = document.createRange(); r.selectNodeContents(t); return new Set([...r.getClientRects()].map(q => Math.round(q.top))).size; }, [sel, text]);

// ===== A 送迎表 1 週間(スマホ): 横へ送っても 午前 / 午後 の札が左に残る =====
{ const { ctx, page } = await mk(devices['iPhone 13']);
  await page.evaluate(() => { localStorage.setItem('tsumugiTpDriveAck', String(Date.now())); });
  await go(page, 'transport'); await w(page, 1200);
  const wk = page.locator('button:visible', { hasText: /^1週間$/ }).first();
  if (await wk.count()) { await wk.click(); await w(page, 1000); }
  const g = page.getByTestId('tp-edit-grid');
  ok((await g.count()) > 0, 'A 用意: 1 週間の表が出ている');
  if (await g.count()) {
    const r = await page.evaluate(async () => { const g = document.querySelector('[data-testid="tp-edit-grid"]'); const l = document.querySelector('[data-testid="tp-week-lbl-AM"]'); const l2 = document.querySelector('[data-testid="tp-week-lbl-PM"]'); const gl = g.getBoundingClientRect().left; const b = l.getBoundingClientRect().left - gl; g.scrollLeft = 400; await new Promise(r => setTimeout(r, 300)); return { can: g.scrollWidth - g.clientWidth, sl: g.scrollLeft, before: Math.round(b), am: Math.round(l.getBoundingClientRect().left - gl), pm: Math.round(l2.getBoundingClientRect().left - gl) }; });
    ok(r.can > 100 && r.sl > 100 && Math.abs(r.am) <= 2 && Math.abs(r.pm) <= 2, `A 横へ ${r.sl}px 送っても、午前 / 午後 の札は左端のまま (${JSON.stringify(r)})`); }
  await ctx.close(); }

// ===== B 各種設定 → 体力測定(スマホ): 「ごと」が次の行に落ちない =====
{ const { ctx, page } = await mk(devices['iPhone 13']);
  await page.evaluate(() => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', roleLabel: '管理者', isAdmin: true })));
  await go(page, 'settings'); await w(page, 1000);
  await page.locator('[data-testid="settings-tabs"] button', { hasText: '体力測定' }).first().click().catch(() => {}); await w(page, 800);
  const r = await page.evaluate(() => { const sp = [...document.querySelectorAll('span')].filter(x => x.offsetParent && x.innerText.trim() === 'ごと'); return sp.map(x => { const row = x.parentElement; const a = x.getBoundingClientRect(), s = row.querySelector('select').getBoundingClientRect(); return { same: Math.abs((a.top + a.height / 2) - (s.top + s.height / 2)) <= 8, right: Math.round(a.right), vw: window.innerWidth }; }); });
  ok(r.length >= 1 && r.every(x => x.same && x.right <= x.vw), `B 「ごと」が選ぶ欄と同じ行・画面の中 (${JSON.stringify(r)})`);
  await ctx.close(); }

// ===== C 災害時 → 緊急連絡(iPad 縦): 「◯名」が分かれない =====
{ const { ctx, page } = await mk({ width: 820, height: 1180 });
  await page.evaluate(() => sessionStorage.setItem('tsumugiDisasterTab', 'notice'));
  await go(page, 'emergency', null, { tsumugiDisasterTab: 'notice' }); await w(page, 1000);
  const r = await page.evaluate(() => [...document.querySelectorAll('input[name="emg-scope"]')].map(i => { const sp = i.parentElement.querySelector('span.ml-auto'); if (!sp) return -1; const q = document.createRange(); q.selectNodeContents(sp); return new Set([...q.getClientRects()].map(c => Math.round(c.top))).size; }));
  ok(r.length >= 2 && r.every(x => x === 1), `C 送る相手の「◯名」が 1 行 (${JSON.stringify(r)})`);
  await ctx.close(); }

// ===== D 指で押す端末: 席から外す × の押せる範囲を外へ広げる(見た目と位置はそのまま) =====
{ const { ctx, page } = await mk(devices['iPad (gen 7)']);
  await go(page, 'dashboard'); await w(page, 600);
  const r = await page.evaluate(() => { const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:100px;top:100px;width:80px;height:40px;'; const x = document.createElement('button'); x.className = 'tsu-tap-abs absolute top-0 right-0 w-6 h-6'; h.appendChild(x); document.body.appendChild(h); const cs = getComputedStyle(x), af = getComputedStyle(x, '::after'); const q = x.getBoundingClientRect(); return { pos: cs.position, w: Math.round(q.width), right: Math.round(q.right), af: af.position, top: af.top, coarse: matchMedia('(pointer: coarse)').matches }; });
  ok(r.coarse && r.pos === 'absolute' && r.w === 24 && r.right === 180 && r.af === 'absolute' && r.top === '-6px', `D × は 元の位置・大きさのまま、押せる範囲だけ 6px 広い (${JSON.stringify(r)})`);
  await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
