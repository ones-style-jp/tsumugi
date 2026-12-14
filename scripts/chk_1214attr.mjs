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
  // trial751/752: 年齢統計 = 総合平均 / 男性平均 / 女性平均(横に 3 つ)・グラフは 1 つ(5 歳きざみ・男女を積み上げ)・多いのは
  const age = await page.locator('[data-print-id="age-stats"]').evaluate(el => {
    const heads = [...el.querySelectorAll('[data-print-id="age-stat-box"]')].map(bx => ({ h: bx.innerText.split('\n')[0].replace(/\s*\d+名$/, ''), n: Number((bx.innerText.match(/(\d+)名/) || [])[1] || 0), top: Math.round(bx.getBoundingClientRect().top) }));
    const bins = [...el.querySelectorAll('[data-age-bin]')].map(x => ({ l: x.getAttribute('data-age-bin'), n: +x.getAttribute('data-age-n'), m: +x.getAttribute('data-age-m'), f: +x.getAttribute('data-age-f') }));
    return { heads, hists: el.querySelectorAll('[data-testid="age-hist"]').length, bins, top: (el.querySelector('[data-testid="age-top"]') || {}).innerText || '' }; });
  const hh = age.heads;
  R(hh.length === 3 && /総合平均/.test(hh[0].h) && /男性平均/.test(hh[1].h) && /女性平均/.test(hh[2].h), `${name} 見出しが 総合平均 / 男性平均 / 女性平均`, hh.map(x => x.h));
  R(new Set(hh.map(x => x.top)).size === 1, `${name} 平均の 3 つは横に並ぶ`);
  R(age.hists === 1, `${name} グラフは 1 つ`, { n: age.hists });
  const sum = (k) => age.bins.reduce((a, x) => a + x[k], 0);
  R(age.bins.length > 0 && age.bins.length <= 12 && sum('n') === hh[0].n && sum('m') === hh[1].n && sum('f') === hh[2].n && age.bins.every(x => x.m + x.f <= x.n), `${name} 5 歳きざみの人数(合計 / 男性 / 女性)が平均の枠の人数と合う`, [age.bins.length, sum('n'), sum('m'), sum('f')]);
  R(/^多いのは .+歳/.test(age.top) && /男性 /.test(age.top) && /女性 /.test(age.top), `${name} 「多いのは 〇〜〇歳」と男女それぞれ`);
  // trial753: グラフの下に 男 / 女 の人数の行(棒の真下にそろう)・一番多い年代の枠は細い
  const rows = await page.locator('[data-print-id="age-stats"]').evaluate(el => {
    const bars = [...el.querySelectorAll('[data-age-bin]')].map(x => { const r = x.getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
    const rd = (k) => { const R = el.querySelector(`[data-testid="age-row-${k}"]`); if (!R) return null; return [...R.querySelectorAll('[data-age-cnt]')].map(x => { const r = x.getBoundingClientRect(); return { n: +x.getAttribute('data-age-cnt'), c: Math.round(r.left + r.width / 2), t: x.innerText.trim() }; }); };
    const ol = [...el.querySelectorAll('[data-age-bin] > div')].filter(d => getComputedStyle(d).outlineStyle !== 'none').map(d => getComputedStyle(d).outlineWidth);
    return { bars, m: rd('m'), f: rd('f'), ol }; });
  const rowOk = (r, k) => r && r.length === age.bins.length && r.every((x, i) => x.n === age.bins[i][k] && String(x.n) === x.t && Math.abs(x.c - rows.bars[i]) <= 2);
  R(rowOk(rows.m, 'm') && rowOk(rows.f, 'f'), `${name} グラフの下に 男 / 女 の人数(棒の真下)`, { m: rows.m && rows.m.map(x => x.t).join(','), f: rows.f && rows.f.map(x => x.t).join(',') });
  R(rows.ol.length >= 1 && rows.ol.every(w => parseFloat(w) <= 1), `${name} 一番多い年代の枠は細い(1px)`, rows.ol);
  // 3 つの列の高さが大きくずれない(年齢統計だけ縦に長くならない)
  const hs = await g.evaluate(el => [...el.children].map(c => Math.round(c.getBoundingClientRect().height)));
  if (want === 3) R(hs[2] <= Math.max(hs[0], hs[1]) + 10, `${name} 年齢統計の列がほかの列より長くない`, hs);
  await ctx.close();
}
await b.close();
console.log(ng ? `${ng} FAIL / ${ok + ng}` : `ALL PASS ${ok}`); process.exit(ng ? 1 : 0);
