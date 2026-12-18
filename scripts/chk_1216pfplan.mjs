// 2026-12-16 trial766(本部): 個人ファイルの計画書に「つむぎで作った計画書」を 1 計画書 1 行で出す(写しは作らない)
//   A 3 つの入れ所に、その種類の計画書が並ぶ(一時保存の印・件数はファイル+計画書)
//   B 行を押すとその計画書を開く(通所介護計画書・個別機能訓練計画書)
//   C 保存して閉じるを 2 回押しても行は増えない(個人ファイルにファイルも増えない)
//   実行: node chk/chk_1216pfplan.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
const errs = []; page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''));
  p.careLevel = '要介護2'; d.systemSettings = d.systemSettings || {}; d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true, tsusho_keikaku: true };
  const pf = p.personalFile || (p.personalFile = {}); pf.files = (pf.files || []).filter(f => f.categoryId !== 'cat_5');
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id).concat([
    { id: 'tk_kensa_old', patientId: p.id, createdAt: 1, createdDate: '令和8年6月1日', author: '職員A', planType: 'kaigo', longGoal1: '見本の目標 前' },
    { id: 'tk_kensa_new', patientId: p.id, createdAt: 2, createdDate: '令和8年12月1日', author: '職員A', planType: 'kaigo', draft: true, longGoal1: '見本の目標 今' }]);
  d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(x => x.patientId !== p.id).concat([{ id: 'kk_kensa_1', patientId: p.id, createdAt: 3, createdDate: '令和8年11月20日', author: '職員B', authorJob: '機能訓練指導員' }]);
  d.undoukiRecords = (d.undoukiRecords || []).filter(x => x.patientId !== p.id);
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
const go = async (view) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const openPfPlan = async () => {
  await go('master');
  await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click(); await page.getByTestId('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
  await page.getByTestId('personal-file-modal').locator('button:visible').evaluateAll(es => { const x = es.find(e => e.innerText.trim() === '計画書'); if (x) x.click(); }); await page.waitForTimeout(800);
};
const cnt = async (k) => (await page.getByTestId(`pf-sub-count-${k}`).innerText().catch(() => '')).trim();
// ---------- A
await openPfPlan();
const rowsT = page.getByTestId('pf-plan-tsusho').locator('[data-testid^="pf-plan-row-"]');
R((await rowsT.count()) === 2, 'A 通所介護計画書の入れ所に 2 行', await rowsT.count());
const firstTxt = (await rowsT.first().innerText()).replace(/\s+/g, ' ');
R(/令和8年12月1日/.test(firstTxt) && /一時保存/.test(firstTxt) && /職員A/.test(firstTxt), 'A 新しい順・一時保存の印・作成者', firstTxt);
R((await page.getByTestId('pf-plan-kinou').locator('[data-testid^="pf-plan-row-"]').count()) === 1, 'A 個別機能訓練計画書に 1 行');
R((await page.getByTestId('pf-plan-undouki').count()) === 0, 'A 計画書が無い入れ所には出さない');
R((await cnt('tsusho')) === '2件' && (await cnt('kinou')) === '1件' && (await cnt('undouki')) === '0件', 'A 件数はファイル+計画書', [await cnt('tsusho'), await cnt('kinou'), await cnt('undouki')]);
R(/取り込んだファイルはまだありません/.test(await page.getByTestId('pf-sub-tsusho').innerText()), 'A ファイルが無いときの文');
// ---------- B 通所介護計画書を開く
await page.getByTestId('pf-plan-row-tk_kensa_old').click(); await page.waitForTimeout(1800);
const inTk = await page.evaluate(() => [...document.querySelectorAll('input,textarea')].some(e => e.value === '令和8年6月1日'));
R(inTk && (await page.locator('button:visible', { hasText: /保存して閉じる/ }).count()) > 0, 'B 行を押すとその通所介護計画書を開く');
// ---------- C 保存して閉じる → もう一度開いて保存して閉じる → 増えない
await page.locator('button:visible', { hasText: /保存して閉じる/ }).first().click(); await page.waitForTimeout(1200);
await page.locator('button:visible', { hasText: /^あとで$|^確かめました$/ }).first().click({ timeout: 500 }).catch(() => {});
let d = await data(); const n1 = d.tsushoKeikakuRecords.filter(r => r.patientId === pid).length;
await openPfPlan(); await page.getByTestId('pf-plan-row-tk_kensa_old').click(); await page.waitForTimeout(1800);
await page.locator('button:visible', { hasText: /保存して閉じる/ }).first().click(); await page.waitForTimeout(1200);
d = await data(); const n2 = d.tsushoKeikakuRecords.filter(r => r.patientId === pid).length;
const pfFiles = ((d.patients.find(x => x.id === pid).personalFile || {}).files || []).filter(f => f.categoryId === 'cat_5').length;
R(n1 === 2 && n2 === 2 && pfFiles === 0, 'C 保存を 2 回押しても計画書は 2 件のまま・個人ファイルにファイルは増えない', { n1, n2, pfFiles });
await openPfPlan();
R((await page.getByTestId('pf-plan-tsusho').locator('[data-testid^="pf-plan-row-"]').count()) === 2, 'C 個人ファイルの行も 2 行のまま');
// ---------- B 個別機能訓練計画書を開く
await page.getByTestId('pf-plan-row-kk_kensa_1').click(); await page.waitForTimeout(1800);
const inKk = await page.evaluate(() => [...document.querySelectorAll('input,textarea')].some(e => e.value === '令和8年11月20日'));
R(inKk, 'B 個別機能訓練計画書の行もその計画書を開く');
R(errs.length === 0, '画面のエラーなし', errs.slice(0, 2));
console.log(ng ? `FAIL ${ng} / ${ok + ng}` : `ALL OK ${ok}/${ok + ng}`);
await b.close(); process.exit(ng ? 1 : 0);
