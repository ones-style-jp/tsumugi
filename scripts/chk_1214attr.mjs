// trial750: 分析(稼働) 利用者属性 = 男女比 / 介護度内訳 / 年齢統計 の 3 列(PC)・2 列(iPad 縦)・数字が名前のすぐ横
// 使い方: node chk/chk_1214attr.mjs --port 4175
import { chromium } from 'playwright';
const pi = process.argv.indexOf('--port'); const PORT = pi > 0 ? process.argv[pi + 1] : '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
for (const [w, h, name, want] of [[1440, 900, 'PC', 3], [820, 1180, 'iPad', 2]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(600);
  await page.evaluate(() => { sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ pid: null, view: 'dash_operation', t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000);
  const g = page.getByTestId('attr-grid'); R(await g.count() === 1, `${name} 利用者属性の枠がある`);
  const info = await g.evaluate(el => {
    const kids = [...el.children].map(c => c.getBoundingClientRect());
    const rows = new Set(kids.map(r => Math.round(r.top))).size;
    const bars = [...el.querySelectorAll('[data-testid="attr-sex-bar"]')].map(x => { const r = x.getBoundingClientRect(); const row = x.parentElement; const nums = [...row.children].filter(c => c !== x && /\d/.test(c.textContent || '')).map(c => c.getBoundingClientRect().left - r.right).filter(v => v >= 0); return { w: Math.round(r.width), gap: Math.round(Math.min(...nums)) }; });
    const age = !!el.querySelector('[data-print-id="age-stats"]');
    return { cols: getComputedStyle(el).gridTemplateColumns.split(' ').length, n: kids.length, rows, bars, age };
  });
  R(info.cols === want, `${name} ${want} 列で並ぶ`, { cols: info.cols });
  R(info.n === 3 && info.age, `${name} 3 つめに年齢統計`, { n: info.n });
  R(info.bars.length > 0 && info.bars.every(x => x.w <= 172), `${name} 男女比の棒が長すぎない(170px まで)`, { max: Math.max(...info.bars.map(x => x.w)) });
  R(info.bars.every(x => x.gap >= 0 && x.gap <= 12), `${name} 人数が棒のすぐ右`, { max: Math.max(...info.bars.map(x => x.gap)) });
  const leg = await page.evaluate(() => { const L = document.querySelector('[data-testid="cl-legend"]'); if (!L) return null; let mx = 0; for (const row of L.querySelectorAll(':scope > div[style*="padding-left"]')) { const sp = [...row.children].filter(c => c.tagName === 'SPAN'); if (sp.length < 3) continue; const a = sp[1].getBoundingClientRect(), z = sp[2].getBoundingClientRect(); if (a.width && z.width) mx = Math.max(mx, z.left - a.right); } return Math.round(mx); });
  R(leg !== null && leg <= 40, `${name} 介護度内訳の名前のすぐ横に人数`, { span: leg });
  // trial751: 年齢統計 = 総合平均 / 男性平均 / 女性平均・5 歳きざみの棒(人数の合計が枠の人数と同じ)・多いのは
  const age = await page.locator('[data-print-id="age-stats"]').evaluate(el => [...el.querySelectorAll('[data-print-id="age-stat-box"]')].map(bx => {
    const head = bx.innerText.split('\n')[0]; const n = Number((bx.innerText.match(/(\d+)名/) || [])[1] || 0);
    const bins = [...bx.querySelectorAll('[data-age-bin]')].map(x => ({ l: x.getAttribute('data-age-bin'), n: Number(x.getAttribute('data-age-n')) }));
    const top = (bx.querySelector('[data-testid="age-top"]') || {}).innerText || ''; return { head, n, sum: bins.reduce((s, x) => s + x.n, 0), k: bins.length, five: bins.every(x => /^(\d+)〜(\d+)歳$/.test(x.l) ? (Number(RegExp.$2) - Number(RegExp.$1) === 4) : /歳以下$/.test(x.l)), top }; }));
  R(age.length === 3 && /総合平均/.test(age[0].head) && /男性平均/.test(age[1].head) && /女性平均/.test(age[2].head), `${name} 見出しが 総合平均 / 男性平均 / 女性平均`, age.map(x => x.head.slice(0, 5)));
  R(age.every(x => x.k > 0 && x.k <= 12 && x.five && x.sum === x.n), `${name} 5 歳きざみの棒の人数の合計 = 枠の人数`, age.map(x => [x.k, x.sum, x.n]));
  R(age.every(x => /^多いのは .+歳/.test(x.top)), `${name} 「多いのは 〇〜〇歳」`);
  R(new Set(age.map(x => x.k)).size === 1, `${name} 3 つの枠で同じ目盛り`);
  await ctx.close();
}
await b.close();
console.log(ng ? `${ng} FAIL / ${ok + ng}` : `ALL PASS ${ok}`); process.exit(ng ? 1 : 0);
