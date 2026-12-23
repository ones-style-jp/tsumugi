// 2026-12-11 1211a 総点検で見つけた不具合の直し(その 3・LIFE の「あり / なし」)
//   個別の編集画面(ADL評価・科学的介護)で入れた 口腔 4 項目・褥瘡 の「あり / なし」が、提出側で正しく読まれること
//   ① 編集画面で入れて保存 → 数字(1 / 0)で保存される・LIFE提出の行に「口腔…が未入力」が出ない
//   ② 前の版で文字('1' / '0')のまま保存された分も同じ(未入力あつかいにならない)
//   ③ CSV: 口腔 4 項目 = 1・褥瘡「なし」= 0(「あり」の 1 で出ていた)
//   実行: node chk/chk_1211lifeyn.mjs [port]
import { chromium } from 'playwright';
import fs from 'fs';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', acceptDownloads: true }); const page = await ctx.newPage();
page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
await pickStaff();
const go = async (view, pid = null) => {
  await page.evaluate(({ view, pid }) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
};
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3') || 'null'));
const rec = async () => ((await data()).adlRecords || []).find(x => x.patientId === 1) || null;
try {
  // 用意: LIFE の加算と事業所の番号・1 人目の被保険者番号と自立度
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = { ...(d.systemSettings || {}), addons: { kasan_kinou2: true, kasan_kagaku: true, kasan_adl: true } }; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), officeNumber: '1312345678', insurerNo: '131234' };
    d.patients = d.patients.map(p => p.id === 1 ? { ...p, insuranceNo: p.insuranceNo || '0000012345', faceSheet: { ...(p.faceSheet || {}), adlLevel: 'J2', dementiaLevel: 'Ⅱa' } } : p); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  await go('life_hub', 1);
  const name = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === 1); return p ? p.name : ''; });
  await ((await page.getByTestId('life-new').count()) ? page.getByTestId('life-new') : page.locator('button:visible', { hasText: 'ADL評価を新規作成' }).first()).click(); /* ★ trial774: ボタンの名前が「＋ ADL評価を新しく作る」に */ await page.waitForTimeout(700);
  for (const t of ['10点 自立', '15点 自立', '5点 自立', '10点 失禁なし']) { const bt = page.locator('button:visible', { hasText: new RegExp('^' + t + '$') }); const n = await bt.count(); for (let i = 0; i < n; i++) await bt.nth(i).click(); }
  const num = page.locator('input[type=number]:visible'); await num.nth(0).fill('150'); await num.nth(1).fill('50');
  const rowBtn = (lb, yn) => page.locator('div.w-40', { hasText: new RegExp('^' + lb) }).first().locator('xpath=..').locator('button', { hasText: new RegExp('^' + yn + '$') });
  for (const lb of ['義歯の使用', 'むせ', '歯の汚れ', '歯肉の腫れ・出血']) await rowBtn(lb, 'あり').click();
  await rowBtn('褥瘡', 'なし').click();
  const g = await page.evaluate(() => { let n = 0; document.querySelectorAll('div').forEach(d => { const bs = [...d.children].filter(c => c.tagName === 'BUTTON'); if (bs.length >= 3 && /^(5|2)$/.test(bs[0].innerText.trim()) && !bs.some(x => /bg-blue-600/.test(x.className))) { bs[0].setAttribute('data-g', String(n++)); } }); return n; });
  for (let i = 0; i < g; i++) await page.locator(`[data-g="${i}"]`).click();
  await page.waitForTimeout(200);
  await page.locator('button.px-5:visible', { hasText: /^保存/ }).first().click(); await page.waitForTimeout(900);
  const r1 = await rec(); const s1 = (r1 && r1.science) || {};
  ok(!!r1, '用意: ADL評価が保存された');
  ok(['denture', 'choke', 'stains_on_teeth', 'condition_of_gums'].every(k => s1[k] === 1) && s1.bedsore === 0, `① 編集画面の「あり / なし」は数字で保存される (${JSON.stringify([s1.denture, s1.choke, s1.stains_on_teeth, s1.condition_of_gums, s1.bedsore])})`);
  const subRow = async () => { await go('life_submit'); return (await page.locator('tr', { hasText: name }).first().innerText().catch(() => '')).replace(/\s+/g, ' '); };
  const row1 = await subRow();
  ok(row1 && !/口腔/.test(row1), `① LIFE提出の行に「口腔…が未入力」が出ない (${row1.slice(0, 60)})`);
  // ② 前の版で文字のまま保存された分
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.adlRecords = (d.adlRecords || []).map(x => x.patientId === 1 ? { ...x, science: { ...(x.science || {}), denture: '1', choke: '1', stains_on_teeth: '1', condition_of_gums: '1', bedsore: '0' } } : x); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  const row2 = await subRow(); const s2 = ((await rec()) || {}).science || {};
  ok(s2.denture === '1' && s2.bedsore === '0', `② 用意: 文字のままの保存値 (${JSON.stringify([s2.denture, s2.bedsore])})`);
  ok(row2 && !/口腔/.test(row2), `② 文字で保存された分も未入力あつかいにならない (${row2.slice(0, 60)})`);
  // ③ CSV
  const bt = page.locator('button:visible', { hasText: 'まとめてCSV出力' }).first();
  ok(await bt.count() === 1 && !(await bt.isDisabled()), '③ 用意: まとめてCSV出力 が押せる');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), bt.click()]);
  let cols = [], vals = [];
  if (dl) { const p = await dl.path(); const tx = fs.readFileSync(p, 'utf8'); const ls = tx.split(/\r?\n/).filter(Boolean); const hi = ls.findIndex(l => /(^|,)bedsore(,|$)/.test(l)); if (hi >= 0 && ls[hi + 1]) { cols = ls[hi].split(','); vals = ls[hi + 1].split(','); } }
  const v = (k) => { const i = cols.indexOf(k); return i < 0 ? '(列なし)' : String(vals[i]).replace(/"/g, ''); };
  ok(!!dl && cols.length > 0, `③ 用意: CSV ができた (列 ${cols.length})`);
  ok(['denture', 'choke', 'stains_on_teeth', 'condition_of_gums'].every(k => v(k) === '1'), `③ CSV の口腔 4 項目 = 1 (${['denture', 'choke', 'stains_on_teeth', 'condition_of_gums'].map(v).join(',')})`);
  ok(v('bedsore') === '0', `③ CSV の褥瘡「なし」= 0 (${v('bedsore')})`);
} catch (e) { ok(false, `台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
