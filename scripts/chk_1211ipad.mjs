// 2026-12-11 iPad の大きさ(縦 820x1180・横 1180x820・小さい iPad 768x1024)での直しの確かめ
//   K テンキー: 運動のマス(下に 1 段多い)でも、下の段(+分・+回・+kg)が画面の外に出ない
//   C (試験版だけ) テンキーが、押したマスに被らない
//   H 送迎表: 未割当の名前を長押しして、動かさずに離しても 徒歩 に入らない / 車へ動かせば入る
//   L 表示: 未割当の「◯名」が 1 行・介護度内訳の凡例が 1 文字ずつ折り返さない・LIFE 提出の確認事項の列・BMI の印が重ならない・月間スケジュールの日付が欠けない
//   実行: node chk/chk_1211ipad.mjs [port]   (4175 = 試験版の組み立て・4173 = 安定版の組み立て)
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); if (i >= 0 && /^\d+$/.test(process.argv[i + 1] || '')) return process.argv[i + 1]; return process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173'; })(); // ★ 12/23: --port 4175 の書き方でも読む(読めずに いつも 4173 を見ていた)
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SIZES = { P: { width: 820, height: 1180 }, L: { width: 1180, height: 820 }, S: { width: 768, height: 1024 } };
const b = await chromium.launch();
const boot = async (vp) => { const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, isMobile: false, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }); } catch {} });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
  await pickStaff();
  const go = async (view, pid = null, side = '0') => { await page.evaluate(({ view, pid, side }) => { localStorage.setItem('tsumugiSidebarOpen', side); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid, side });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2400); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
  return { ctx, page, go }; };
const ver = await (await fetch(`http://localhost:${PORT}/version.json`)).json().catch(() => ({}));
const TRIAL = /trial/.test(JSON.stringify(ver));
console.log('build', JSON.stringify(ver).slice(0, 80), 'trial=' + TRIAL);
const w = (page, ms = 500) => page.waitForTimeout(ms);
const padInfo = (page) => page.evaluate(() => { const p = document.querySelector('[data-testid="digital-keypad"]'); if (!p) return null; const r = p.getBoundingClientRect(); const off = [...p.querySelectorAll('button')].filter(x => { const q = x.getBoundingClientRect(); return q.bottom > innerHeight + 1 || q.right > innerWidth + 1 || q.top < -1 || q.left < -1; }).map(x => x.innerText.trim()); const a = document.querySelector('#record-table .ring-amber-300'); let ov = null; if (a) { const q = a.getBoundingClientRect(); ov = !(q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom); } return { h: Math.round(r.height), bottom: Math.round(r.bottom), vh: innerHeight, off, ov }; });
const closePad = async (page) => { await page.keyboard.press('Escape'); await w(page, 250); if (await page.locator('[data-testid="digital-keypad"]').count()) { await page.evaluate(() => { const pad = document.querySelector('[data-testid="digital-keypad"]'); const p = pad.getBoundingClientRect(); const x = [...pad.querySelectorAll('button')].find(q => { const r = q.getBoundingClientRect(); return r.y < p.y + 50 && r.x > p.right - 60; }); if (x) x.click(); }); await w(page, 250); } };

for (const sz of ['P', 'L', 'S']) {
  const { ctx, page, go } = await boot(SIZES[sz]);
  // ---------- K / C テンキー
  try {
    // ★ 2026-12-12: 土曜・日曜・休業日は見本の出席者が少なく、テンキーを開く行が無かった(検査の側の都合)→ 見本の 20 人を毎日 午前の利用にしてから開く
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 20).forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; }); d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
    await go('record'); await w(page, 600);
    const rows = page.locator('#record-table tr[data-rv-pid]'); let tapped = 0, offN = 0, ovN = 0, tall = 0; const offNames = new Set();
    for (const ri of sz === 'L' ? [0, 5, 8, 12] : [0, 9, 12, 16]) for (const col of [3, 4, 5, 6, 7, 8, 9]) {
      const cell = rows.nth(ri).locator('td').nth(col).locator('input:not([disabled])').first(); if (!(await cell.count())) continue;
      const bb = await cell.boundingBox(); if (!bb || bb.x + bb.width > SIZES[sz].width || bb.y + bb.height > SIZES[sz].height || bb.y < 0) continue;
      await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await w(page, 550);
      const r = await padInfo(page); if (r) { tapped++; if (r.off.length) { offN++; r.off.forEach(x => offNames.add(x)); } if (r.ov) ovN++; if (r.h > 430) tall++; }
      await closePad(page);
    }
    ok(tapped >= 6 && tall >= 1, `K ${sz} テンキーを ${tapped} 回開いた(運動の高いテンキーは ${tall} 回)`);
    ok(offN === 0, `K ${sz} テンキーのボタンが画面の外に出ない (外に出た回数 ${offN} ${[...offNames].join(' ')})`);
    if (TRIAL) ok(ovN === 0, `C ${sz} テンキーが押したマスに被らない (被った回数 ${ovN})`);
  } catch (e) { ok(false, `K ${sz} 例外 ` + String(e).slice(0, 200)); }

  // ---------- H 送迎表の長押し
  if (sz !== 'S') try { const cdp = await ctx.newCDPSession(page);
    const ts = (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    const tm = (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    const te = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const cnt = () => page.evaluate(() => { const g = [...document.querySelectorAll('[data-tpdrop]')]; const un = g.find(e => e.getAttribute('data-tpdrop') === 'un'); const m = un && /未割当\s*(\d+)名/.exec(un.innerText || ''); const car = g.find(e => e.getAttribute('data-tpdrop') === 'car1'); return { un: m ? Number(m[1]) : -1, walk: g.filter(e => e.getAttribute('data-tpdrop') === 'walk').length, car1: car ? (car.innerText || '').replace(/\s+/g, ' ').slice(0, 60) : '', carTop: car ? Math.round(car.getBoundingClientRect().top + 30) : 0 }; });
    await go('transport'); await w(page, 500);
    const c0 = await cnt(); const nm = page.locator('[data-tpdrop="un"] >> text=/^(見本|例示|架空|試作|模擬|仮名|参考|練習|雛形)/').first(); const bx = await nm.boundingBox(); const x = bx.x + 14, y = bx.y + 9;
    await ts(x, y); await w(page, 1000); const c1 = await cnt(); await te(); await w(page, 800); const c2 = await cnt();
    ok(c1.walk >= 1, `H ${sz} 長押しで 徒歩 の置き場が出る`);
    ok(c0.un > 0 && c2.un === c0.un, `H ${sz} 動かさずに離す → 未割当のまま (${c0.un} → ${c2.un})`);
    await go('transport'); await w(page, 500); const d0 = await cnt();
    const nm2 = page.locator('[data-tpdrop="un"] >> text=/^(見本|例示|架空|試作|模擬|仮名|参考|練習|雛形)/').first(); const b2 = await nm2.boundingBox(); const x2 = b2.x + 14, y2 = b2.y + 9;
    await ts(x2, y2); await w(page, 1000); const dG = await cnt(); /* 12/28(trial839): つかんだ名前は その場のまま・まわりが動く → 車の位置は つかんだあとで見る */ for (let i = 1; i <= 8; i++) { await tm(x2 + 4 * i, y2 - (y2 - dG.carTop) * i / 8); await w(page, 60); } await w(page, 400); await te(); await w(page, 800); const d1 = await cnt();
    ok(d1.un === d0.un - 1 && !/なし/.test(d1.car1), `H ${sz} 車へ動かす → 車に入る (未割当 ${d0.un} → ${d1.un})`);
    // ---------- L11 未割当の見出し
    const un = await page.evaluate(() => { const e = document.querySelector('[data-testid="tp-un-count"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { h: Math.round(r.height), t: e.innerText }; });
    ok(un && un.h <= 18 && /未割当 \d+名/.test(un.t), `L ${sz} 未割当の「◯名」が 1 行 (${JSON.stringify(un)})`);
  } catch (e) { ok(false, `H ${sz} 例外 ` + String(e).slice(0, 200)); }

  // ---------- L8 介護度内訳の凡例
  try { await go('dash_operation'); await w(page, 800);
    const r = await page.evaluate(() => { const lg = document.querySelector('[data-testid="cl-legend"]'); if (!lg) return null; lg.scrollIntoView({ block: 'center' }); const sp = [...lg.querySelectorAll('span')].filter(s => /要介護|要支援|事業対象者/.test(s.innerText || '') && !s.children.length); const hs = sp.map(s => Math.round(s.getBoundingClientRect().height)); const lr = lg.getBoundingClientRect(); return { n: sp.length, maxH: Math.max(0, ...hs), right: Math.round(lr.right), vw: innerWidth, w: Math.round(lr.width) }; });
    ok(r && r.n >= 3 && r.maxH <= 20, `L ${sz} 介護度内訳の凡例が 1 行ずつ (${JSON.stringify(r)})`);
    ok(r && r.right <= r.vw, `L ${sz} 凡例が画面の中に入る`);
  } catch (e) { ok(false, `L8 ${sz} 例外 ` + String(e).slice(0, 200)); }

  // ---------- L6 LIFE 提出の確認事項
  try { await go('life_submit'); await w(page, 600); await page.locator('summary:visible', { hasText: /利用者情報CSV/ }).first().click(); await w(page, 700);
    const r = await page.evaluate(() => { const ths = [...document.querySelectorAll('th')].filter(t => t.innerText.trim() === '確認事項' && t.getBoundingClientRect().width > 0); const t = ths[ths.length - 1]; if (!t) return null; const tb = t.closest('table'); const rowsH = [...tb.querySelectorAll('tbody tr')].map(x => Math.round(x.getBoundingClientRect().height)); return { w: Math.round(t.getBoundingClientRect().width), maxRow: Math.max(0, ...rowsH), rows: rowsH.length }; });
    ok(r && r.w >= 190 && r.maxRow <= 140, `L ${sz} LIFE 提出の「確認事項」の列に幅がある (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `L6 ${sz} 例外 ` + String(e).slice(0, 200)); }

  // ---------- L5 BMI の印
  try { await go('fitness', 1); await w(page, 800);
    const r = await page.evaluate(() => { const bs = [...document.querySelectorAll('[data-testid="bmi-badge"]')].filter(e => e.getBoundingClientRect().width > 0).map(e => { const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right), Math.round(q.top)]; }); let ov = 0; for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (Math.abs(bs[i][2] - bs[j][2]) < 12 && bs[i][0] < bs[j][1] - 1 && bs[j][0] < bs[i][1] - 1) ov++; const main = document.querySelector('#appMainArea') || document.body; return { n: bs.length, ov, maxRight: Math.max(0, ...bs.map(x => x[1])), vw: innerWidth }; });
    ok(r && r.n >= 2 && r.ov === 0 && r.maxRight <= r.vw, `L ${sz} 体力測定の BMI の印が重ならず画面の中 (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `L5 ${sz} 例外 ` + String(e).slice(0, 200)); }

  // ---------- L7 月間スケジュールの帯
  for (const side of sz === 'L' ? ['0', '1'] : ['0']) try { await go('master', 2, side); await w(page, 600); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await w(page, 800);
    const r = await page.evaluate(() => { const st = document.querySelector('.tsu-mstrip'); if (!st) return null; st.scrollIntoView({ block: 'center' }); const cs = [...st.children]; const ws = cs.map(c => Math.round(c.getBoundingClientRect().width)); let clip = 0; cs.forEach(c => { const d = c.firstElementChild; const el = d && (d.firstElementChild || d); [...c.querySelectorAll('*')].forEach(e => { if (!e.children.length && /^\d{1,2}$/.test((e.innerText || '').trim()) && e.scrollWidth > e.clientWidth + 1) clip++; }); }); return { n: cs.length, minW: Math.min(...ws), clip, sw: st.scrollWidth, cw: st.clientWidth }; });
    ok(r && r.n >= 28 && r.minW >= 22 && r.clip === 0, `L ${sz}${side === '1' ? '+サイドバー' : ''} 月間スケジュールの日付が欠けない (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `L7 ${sz} 例外 ` + String(e).slice(0, 200)); }
  await ctx.close();
}
await b.close();
console.log(`\n${n - fails}/${n} PASS` + (fails ? `  FAIL ${fails}` : ''));
process.exit(fails ? 1 : 0);
