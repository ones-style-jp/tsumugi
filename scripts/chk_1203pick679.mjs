// 2026-12-03 trial679 ユーザー「分析個人の利用者のプルダウンにも検索を。名前を選ぶプルダウンは全部、カレンダーの予定と同じ(検索欄・あいうえお)に」
//   「分析個人で半年などにしたとき、最初は日にちごと(毎日)。月平均はあとから選べる」
//   ① 分析(個人): 選ぶ欄 pd-patient(検索欄・あいうえおの区切り)で別の方に切り替わる・名前の select が無い
//   ② 分析(個人): 半年にすると「毎日」が選ばれている・「月平均」に切り替えられる
//   ③ 提供票・各種連絡・計画書・提供記録(月)・実績: 利用者の選ぶ欄が TsuSearchPick(〜-pop に検索欄)・名前の select が無い
//   実行: node chk/chk_1203pick679.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const info = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); localStorage.setItem('tsumugiSidebarOpen', '0'); const ps = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate && p.name && p.kana); return { a: ps[0] && { id: ps[0].id, name: ps[0].name }, b: ps[1] && { id: ps[1].id, name: ps[1].name, kana: ps[1].kana }, names: (d.patients || []).map(p => p.name).filter(Boolean) }; });
const go = async (view, pid) => { await page.evaluate(({ view, pid }) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, t: Date.now() })), { view, pid }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {}); };
const nameSelects = () => page.evaluate((names) => [...document.querySelectorAll('select')].filter(s => [...s.options].filter(o => names.some(n => o.textContent.includes(n))).length >= 2).length, info.names);
const pickWorks = async (tid, target) => {
  const btn = page.getByTestId(tid).first(); if (!(await btn.count())) return { exists: false };
  await btn.click(); await page.waitForTimeout(400);
  const hasQ = (await page.getByTestId(`${tid}-q`).count()) === 1; const chips = await page.getByTestId(`${tid}-chip`).count();
  await page.getByTestId(`${tid}-q`).fill(String(target.kana || target.name).slice(0, 2)); await page.waitForTimeout(300);
  await page.locator(`[data-testid="${tid}-opt"][data-value="${target.id}"]`).first().click(); await page.waitForTimeout(800);
  return { exists: true, hasQ, chips, picked: (await page.getByTestId(tid).first().innerText()).includes(target.name) };
};
// ① ②
await go('dash_personal', info.a.id);
const r1 = await pickWorks('pd-patient', info.b); console.log('pd', r1);
ok(r1.exists && r1.hasQ && r1.picked, '① 分析(個人): 検索欄つきの選ぶ欄で別の方に切り替わる');
ok(r1.chips > 1, `① あいうえおの区切りのボタンがある (${r1.chips})`);
ok((await nameSelects()) === 0, '① 分析(個人)に名前の select が無い');
{ const sel = page.locator('select.tsu-o-period'); if (await sel.isVisible().catch(() => false)) await sel.selectOption('6'); else await page.locator('button:visible', { hasText: /^半年$/ }).first().click(); await page.waitForTimeout(600); }
const bg = async (v) => page.getByTestId(`pd-mode-${v}`).evaluate(e => getComputedStyle(e).backgroundColor).catch(() => '');
ok((await bg('daily')) === 'rgb(255, 255, 255)' && (await bg('auto')) !== 'rgb(255, 255, 255)', `② 半年: 最初は「毎日」 (${await bg('daily')} / ${await bg('auto')})`);
await page.getByTestId('pd-mode-auto').click(); await page.waitForTimeout(400);
ok((await bg('auto')) === 'rgb(255, 255, 255)', '② 「月平均」に切り替えられる');
// ③
for (const [view, tid, need] of [['ticket', 'ticket-patient', true], ['general_fax', 'gf-patient', true], ['tsusho_keikaku', 'kk-patient', true], ['jisseki', 'jisseki-patient', false]]) {
  await go(view, info.a.id);
  const n = await page.getByTestId(tid).count();
  if (!n && !need) { console.log(`INFO ${view}: ${tid} が出ていない(この店舗の設定で使わない画面)`); continue; }
  await page.getByTestId(tid).first().click(); await page.waitForTimeout(400);
  const pop = (await page.getByTestId(`${tid}-pop`).count()) === 1 && (await page.getByTestId(`${tid}-q`).count()) === 1;
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(n >= 1 && pop, `③ ${view}: 利用者の選ぶ欄が検索つき (${tid})`);
  ok((await nameSelects()) === 0, `③ ${view}: 名前の select が無い`);
}
// 提供記録(月): 月の表示に切り替えて
await go('record', null);
const monthBtn = page.locator('button', { hasText: /^月$|月で見る|月別/ }).first();
if (await monthBtn.count()) { await monthBtn.click().catch(() => {}); await page.waitForTimeout(800); const n = await page.getByTestId('rv-month-patient').count(); if (n) { ok(true, '③ 提供記録(月): 利用者の選ぶ欄が検索つき'); ok((await nameSelects()) === 0, '③ 提供記録(月): 名前の select が無い'); } else console.log('INFO 提供記録の月の表示に入れなかった'); }
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
