// 2026-12-29 1229b 本部「扇橋店だけ、安定版に その AI の作りを入れてほしい」
//   モニタリングの新しい作り(MonitoringViewNew)は 決めた店舗だけ。見本は VITE_MON_NEW=1 で作ったときだけ 新しい部品になる。
//   実行: node chk/chk_1229monstore.mjs <port> [--new]   (--new = VITE_MON_NEW=1 の見本)
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173'; const NEW = process.argv.includes('--new');
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 300) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const K = 'daycareAppData_v3';
const page = await (await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.individualExerciseItems = [{ id: 'ie_a', name: '立ち上がり', defaultUnit: '回' }, { id: 'ie_b', name: '歩行練習', defaultUnit: '分' }]; delete d.systemSettings.exerciseKinds;
  localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); }, K);
const go = async (view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, t: Date.now() })), view);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ld = () => page.evaluate((K) => JSON.parse(localStorage.getItem(K)), K);
// モニタリングの画面
await go('monitoring');
const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
R(/モニタリング/.test(body), 'モニタリングの画面が開く');
const mark = await page.getByTestId('mon-src-now').count();
R(NEW ? mark >= 1 : mark === 0, NEW ? '新しい部品(AI が見る記録の説明が出る)' : '今までの部品(新しい部品の印は無い)', mark);
// 各種設定の 訓練の種類
await go('settings'); await page.locator('button:visible', { hasText: /^サービス提供内容/ }).first().click(); await page.waitForTimeout(800);
const n = await page.locator('select[data-testid="ex-kind"]').count(); const hint = await page.getByTestId('ex-kind-hint').count();
if (!NEW) R(n === 0 && hint === 0, '今までの部品の店舗: 各種設定に「訓練の種類」の欄は出ない', { n, hint });
else {
  R(n >= 3 && hint === 1, '新しい部品の店舗: 運動の行に「訓練の種類」の欄と 説明', { n, hint });
  const sel = page.locator('select[data-testid="ex-kind"][data-ex-id="ie_b"]'); await sel.scrollIntoViewIfNeeded().catch(() => {});
  R((await sel.count()) === 1 && (await sel.locator('option').first().innerText()) === '自動（歩行）', '「歩行練習」は 自動（歩行）', (await sel.count()) ? await sel.locator('option').first().innerText() : null);
  await sel.selectOption('leg'); await page.waitForTimeout(1200); let d = await ld();
  R(((d.systemSettings || {}).exerciseKinds || {}).ie_b === 'leg', '選ぶと その場で保存', (d.systemSettings || {}).exerciseKinds);
  await sel.selectOption(''); await page.waitForTimeout(1200); d = await ld();
  R(!('ie_b' in ((d.systemSettings || {}).exerciseKinds || {})), '自動に戻すと 消える');
}
console.log(`\nOK ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
