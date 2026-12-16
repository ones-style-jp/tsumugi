// 2026-12-17(本部): 個人ファイルのファイルを「上へ」「下へ」で並べ替える・日付の順に戻す
//   A はじめは書類の日付の新しい順・いちばん上の「上へ」/いちばん下の「下へ」は押せない
//   B 「下へ」で入れ替わる(保存に pfOrd)・「日付の順に戻す」が出る
//   C 再読み込みしても並びはそのまま
//   D 並べたあとに足したファイルはいちばん上
//   E 日付の順に戻す → 日付の新しい順・pfOrd が外れる
//   F 小分けのある入れ所(計画書)は小分けの中だけで並ぶ・ほかへ移すと移した先のいちばん上
//   G スマホの幅でもボタンが見えて押せる
//   実行: node chk/chk_1217pforder.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TAB = 'サービス提供票';
const b = await chromium.launch();
const errs = [];
const setup = async (viewport) => {
  const ctx = await b.newContext({ viewport, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const pid = await page.evaluate((PNG) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中');
    const pf = p.personalFile || (p.personalFile = {});
    const mk = (id, title, date, cat, extra = {}) => ({ id, categoryId: cat, name: id + '.png', title, fileDate: date, type: 'image', mimeType: 'image/png', data: PNG, uploadedAt: date + 'T09:00:00.000Z', ...extra });
    pf.files = (pf.files || []).filter(f => f.categoryId !== 'cat_teikyohyo' && f.categoryId !== 'cat_5').concat([
      mk('pf_k_a', '見本 書類A', '2026-12-03', 'cat_teikyohyo'), mk('pf_k_b', '見本 書類B', '2026-12-01', 'cat_teikyohyo'), mk('pf_k_c', '見本 書類C', '2026-11-10', 'cat_teikyohyo'),
      mk('pf_k_t1', '見本 計画1', '2026-12-02', 'cat_5', { sub: 'tsusho' }), mk('pf_k_t2', '見本 計画2', '2026-11-02', 'cat_5', { sub: 'tsusho' }), mk('pf_k_k1', '見本 機能1', '2026-10-02', 'cat_5', { sub: 'kinou' })]);
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; }, PNG);
  const filesOf = () => page.evaluate((pid) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(x => x.id === pid).personalFile.files || []), pid);
  const openTab = async (label) => {
    await page.evaluate((pid) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, date: null, ampm: 'AM', t: Date.now() })), pid);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
    if (!(await page.getByTestId('personal-file-modal').isVisible().catch(() => false))) await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click();
    await page.getByTestId('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
    const hit = await page.getByTestId('personal-file-modal').locator('button:visible').evaluateAll((es, l) => { const x = es.find(e => e.innerText.trim() === l); if (x) { x.click(); return true; } return false; }, label); await page.waitForTimeout(800);
    return hit;
  };
  const titles = (scope) => page.evaluate((scope) => { const root = scope ? document.querySelector(`[data-testid="${scope}"]`) : document; return [...(root || document).querySelectorAll('[data-testid="pf-file-list"] input[placeholder="タイトル"]')].map(e => e.value); }, scope || null);
  const btn = (title, tid, act) => page.evaluate(([title, tid, act]) => { const inp = [...document.querySelectorAll('input[placeholder="タイトル"]')].find(e => e.value === title); const row = inp && inp.closest('div.items-start'); const el = row && row.querySelector(`[data-testid="${tid}"]`);
    if (!el) return 'none'; if (act === 'disabled') return el.disabled; if (act === 'box') { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height, vis: r.width > 0 && r.right <= innerWidth + 1 }; } el.click(); return 'clicked'; }, [title, tid, act]);
  return { page, ctx, pid, filesOf, openTab, titles, btn };
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
{
  const { page, ctx, pid, filesOf, openTab, titles, btn } = await setup({ width: 1366, height: 1000 });
  R(await openTab(TAB), 'タブを開けた');
  let t = await titles(); R(eq(t, ['見本 書類A', '見本 書類B', '見本 書類C']), 'A はじめは日付の新しい順', t);
  R((await btn('見本 書類A', 'pf-up', 'disabled')) === true && (await btn('見本 書類C', 'pf-down', 'disabled')) === true && (await btn('見本 書類B', 'pf-up', 'disabled')) === false, 'A いちばん上の上へ・いちばん下の下へは押せない');
  R((await page.getByTestId('pf-order-reset').count()) === 0, 'A まだ並べていなければ「日付の順に戻す」は出ない');
  await btn('見本 書類A', 'pf-down'); await page.waitForTimeout(500); await btn('見本 書類A', 'pf-down'); await page.waitForTimeout(1200);
  t = await titles(); R(eq(t, ['見本 書類B', '見本 書類C', '見本 書類A']), 'B 下へ 2 回で A がいちばん下(12 月の書類の間に 11 月)', t);
  const ord = Object.fromEntries((await filesOf()).filter(f => f.categoryId === 'cat_teikyohyo').map(f => [f.id, f.pfOrd]));
  R(ord.pf_k_b === 1 && ord.pf_k_c === 2 && ord.pf_k_a === 3, 'B 保存に並びの番号', ord);
  R((await page.getByTestId('pf-order-reset').count()) === 1, 'B 「日付の順に戻す」が出る');
  const heads = await page.evaluate(() => [...document.querySelectorAll('[data-testid="pf-file-list"] .border-b span.text-sm')].map(e => e.innerText));
  R(eq(heads, ['2026年12月', '2026年11月', '2026年12月']), 'B 月の見出しは並びのとおり', heads);
  await openTab(TAB);
  t = await titles(); R(eq(t, ['見本 書類B', '見本 書類C', '見本 書類A']), 'C 再読み込みしても並びはそのまま', t);
  await page.evaluate(([pid, PNG]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === pid);
    p.personalFile.files.push({ id: 'pf_k_new', categoryId: 'cat_teikyohyo', name: 'n.png', title: '見本 書類D', fileDate: '2026-09-01', type: 'image', mimeType: 'image/png', data: PNG, uploadedAt: '2026-12-17T09:00:00.000Z' });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [pid, PNG]);
  await openTab(TAB);
  t = await titles(); R(eq(t, ['見本 書類D', '見本 書類B', '見本 書類C', '見本 書類A']), 'D 並べたあとに足したファイルはいちばん上', t);
  await btn('見本 書類D', 'pf-down'); await page.waitForTimeout(800);
  t = await titles(); R(eq(t, ['見本 書類B', '見本 書類D', '見本 書類C', '見本 書類A']), 'D 足したファイルも動かせる', t);
  await page.getByTestId('pf-order-reset').click(); await page.waitForTimeout(1200);
  t = await titles(); R(eq(t, ['見本 書類A', '見本 書類B', '見本 書類C', '見本 書類D']), 'E 日付の順に戻す', t);
  R((await filesOf()).filter(f => f.categoryId === 'cat_teikyohyo').every(f => !('pfOrd' in f)), 'E 並びの番号が外れる');
  // F 計画書(小分け)
  R(await openTab('計画書'), 'F 計画書のタブ');
  let tt = await titles('pf-sub-tsusho'), tk = await titles('pf-sub-kinou');
  R(eq(tt, ['見本 計画1', '見本 計画2']) && eq(tk, ['見本 機能1']), 'F 小分けごとに日付の順', { tt, tk });
  R((await btn('見本 機能1', 'pf-up')) === 'none', 'F 1 件だけの小分けには上へ・下へを出さない');
  await btn('見本 計画1', 'pf-down'); await page.waitForTimeout(800);
  tt = await titles('pf-sub-tsusho'); R(eq(tt, ['見本 計画2', '見本 計画1']), 'F 小分けの中で入れ替わる', tt);
  let fs = await filesOf(); R(fs.find(f => f.id === 'pf_k_k1').pfOrd === undefined, 'F ほかの小分けには番号を付けない');
  await page.evaluate(() => { const inp = [...document.querySelectorAll('input[placeholder="タイトル"]')].find(e => e.value === '見本 計画2'); const row = inp.closest('div.items-start'); const el = row.querySelector('[data-testid="pf-sub-move"][data-to="kinou"]'); el.click(); });
  await page.waitForTimeout(1200);
  tk = await titles('pf-sub-kinou'); fs = await filesOf();
  R(eq(tk, ['見本 計画2', '見本 機能1']) && !('pfOrd' in fs.find(f => f.id === 'pf_k_t2')), '移した先ではいちばん上・番号は外れる', tk);
  await ctx.close();
}
// G スマホ
{
  const { page, ctx, pid, titles, btn } = await setup({ width: 390, height: 844 });
  // スマホは利用者マスタの画面の作りが違うので、個人ファイルを開く合図(tsumugiReopenPF)で開く
  await page.evaluate((pid) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, date: null, ampm: 'AM', t: Date.now() })); sessionStorage.setItem('tsumugiReopenPF', JSON.stringify({ patientId: pid, tab: 'cat_teikyohyo' })); }, pid);
  await page.reload({ waitUntil: 'networkidle' }); await page.getByTestId('personal-file-modal').waitFor({ timeout: 10000 }); await page.waitForTimeout(1000);
  await page.screenshot({ path: '/private/tmp/claude-502/s/579779620813/scratchpad/pforder_phone.png' });
  const up = await btn('見本 書類B', 'pf-up', 'box'), dn = await btn('見本 書類B', 'pf-down', 'box');
  R(up.vis && dn.vis, 'G スマホでも上へ・下へが画面の中に見える', { up, dn });
  await btn('見本 書類B', 'pf-up'); await new Promise(r => setTimeout(r, 900));
  const t = await titles(); R(eq(t, ['見本 書類B', '見本 書類A', '見本 書類C']), 'G スマホで上へ', t);
  await ctx.close();
}
R(errs.length === 0, '画面のエラーなし', errs.slice(0, 2));
console.log(ng ? `FAIL ${ng} / ${ok + ng}` : `ALL OK ${ok}/${ok + ng}`);
await b.close();
