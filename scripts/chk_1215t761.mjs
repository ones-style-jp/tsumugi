// 2026-12-15 trial761(本部):
//   A 個人ファイルの「計画書」を 通所介護計画書・個別機能訓練計画書・運動器機能向上計画書 に分ける(足す所を選べる・移せる・前からのファイルは題名で分かれる)
//   B ケアプランを置き換えたら: 読み取ったあとに入れたケアプランを知らせて選べる → 中身が違うので AI でもう一度読む・一覧に読み取った時刻
//   実行: node chk/chk_1215t761.mjs --port 4175
import { chromium } from 'playwright';
// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
const SAMPLE = { tables: ['第2表'], readable: 'good', planDate: '2026-12-01', careLevel: '要介護2', ninteiFrom: '', ninteiTo: '', honninIkou: '', kazokuIkou: '', hoshin: '', shinsakaiIken: '',
  dayRows: [{ needs: '', longGoal: '近所まで歩ける', longFrom: '', longTo: '', shortGoal: '杖で歩ける', shortFrom: '', shortTo: '', serviceContent: '機能訓練', serviceType: '通所介護', provider: '見本デイ', frequency: '週2回', periodFrom: '', periodTo: '' }],
  otherServices: [], weekly: { days: [], timeFrom: '', timeTo: '' }, draft: { honninKibou: '', kazokuKibou: '', longGoalOptions: ['屋外を歩ける'], shortGoalOptions: ['杖で 50m 歩ける'], services: [], ryuiten: '' }, unsure: [] };
const posts = [];
await page.route('**/api/ai-draft', async (route) => { const rq = route.request();
  if (rq.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, source: 'env' }) });
  posts.push(1); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', usage: { input_tokens: 5000, output_tokens: 900 }, content: [{ type: 'text', text: JSON.stringify(SAMPLE) }] }) }); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const pdfA = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% kensa 761 A\n').toString('base64');
const pdfB = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% kensa 761 B (kaitei)\n').toString('base64');
const pid = await page.evaluate(([PNG, pdfA, pdfB]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''));
  p.careLevel = '要介護2'; d.systemSettings = d.systemSettings || {}; d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true, tsusho_keikaku: true };
  const pf = p.personalFile || (p.personalFile = {}); const now = new Date().toISOString();
  pf.files = (pf.files || []).filter(f => f.categoryId !== 'cat_5' && f.categoryId !== 'cat_3').concat([
    { id: 'pf_t1', categoryId: 'cat_5', name: 't1.png', title: '見本 通所介護計画書', type: 'image', mimeType: 'image/png', data: PNG, fileDate: '2026-12-01', uploadedAt: now },
    { id: 'pf_t2', categoryId: 'cat_5', name: 't2.png', title: '見本 個別機能訓練計画書', type: 'image', mimeType: 'image/png', data: PNG, fileDate: '2026-12-01', uploadedAt: now },
    { id: 'pf_t3', categoryId: 'cat_5', name: 't3.png', title: '見本 運動器機能向上計画書', type: 'image', mimeType: 'image/png', data: PNG, fileDate: '2026-12-01', uploadedAt: now },
    { id: 'pf_cpA', categoryId: 'cat_3', name: 'ケアプラン.pdf', title: '見本ケアプラン', type: 'pdf', mimeType: 'application/pdf', data: pdfA, fileDate: '2026-12-01', uploadedAt: '2026-12-01T00:00:00.000Z' },
    { id: 'pf_cpB', categoryId: 'cat_3', name: 'ケアプラン.pdf', title: '見本ケアプラン', type: 'pdf', mimeType: 'application/pdf', data: pdfB, fileDate: '2026-12-01', uploadedAt: '2099-01-01T00:00:00.000Z' },
  ]);
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id);
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; }, [PNG, pdfA, pdfB]);
const go = async (view) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));

// ---------- A 個人ファイルの計画書
await go('master');
await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click(); await page.getByTestId('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
const pfm = page.getByTestId('personal-file-modal');
await pfm.locator('button:visible').evaluateAll(es => { const x = es.find(e => e.innerText.trim() === '計画書'); if (x) x.click(); }); await page.waitForTimeout(800);
const cnt = async (k) => (await page.getByTestId(`pf-sub-count-${k}`).innerText().catch(() => '')).trim();
R((await page.getByTestId('pf-sub-tsusho').count()) === 1 && (await page.getByTestId('pf-sub-kinou').count()) === 1 && (await page.getByTestId('pf-sub-undouki').count()) === 1, 'A 計画書の中が 3 つに分かれる');
R((await cnt('tsusho')) === '1件' && (await cnt('kinou')) === '1件' && (await cnt('undouki')) === '1件', 'A 前からのファイルは題名で分かれる', [await cnt('tsusho'), await cnt('kinou'), await cnt('undouki')]);
R((await page.getByTestId('pf-sub-pick').locator('button').count()) === 3, 'A 足す所を 3 つから選べる');
R((await page.getByTestId('pf-sub-tsusho').getByTestId('pf-sub-move').count()) === 2, 'A ほかの 2 つへ移すボタン');
await page.getByTestId('pf-sub-pick-undouki').click(); await page.waitForTimeout(150);
await page.locator('[data-testid="pf-files"] input[type=file]').first().setInputFiles({ name: 'undouki2.png', mimeType: 'image/png', buffer: Buffer.from(PNG.split(',')[1], 'base64') }); await page.waitForTimeout(800);
await page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(1800);
R((await cnt('undouki')) === '2件', 'A 運動器機能向上計画書を選んで足すとそこへ', await cnt('undouki'));
await page.getByTestId('pf-sub-tsusho').locator('[data-testid="pf-sub-move"][data-to="kinou"]').first().click(); await page.waitForTimeout(900);
R((await cnt('tsusho')) === '0件' && (await cnt('kinou')) === '2件', 'A 通所介護計画書 → 個別機能訓練計画書 へ移せる');
await page.waitForTimeout(1500);
let d = await data(); let fl = (d.patients.find(x => x.id === pid).personalFile.files || []).filter(f => f.categoryId === 'cat_5');
R(fl.some(f => f.id === 'pf_t1' && f.sub === 'kinou') && fl.some(f => f.name === 'undouki2.png' && f.sub === 'undouki') && fl.some(f => f.id === 'pf_t3' && f.sub === undefined), 'A 保存される(前からのファイルは書きかえない)', fl.map(f => [f.id.slice(0, 8), f.sub || '-']));
await pfm.locator('button:visible', { hasText: '契約・同意関係' }).first().click(); await page.waitForTimeout(500);
R((await page.getByTestId('pf-sub-pick').locator('button').count()) === 2 && (await page.getByTestId('pf-sub-contract').count()) === 1, 'A 契約・同意関係は 2 つのまま');
await pfm.locator('button:visible', { hasText: '基本情報' }).first().click(); await page.waitForTimeout(500);
R((await page.getByTestId('pf-sub-pick').count()) === 0, 'A ほかの分類は分けない');

// ---------- B ケアプランの置き換え
await go('tsusho_keikaku');
await (await _kkNew(page)).click(); await page.waitForTimeout(700);
await page.getByTestId('tk-ai-open').click(); await page.waitForTimeout(500);
await page.getByTestId('tk-ai-pf-open').click(); await page.waitForTimeout(200);
const pfTxt = await page.getByTestId('tk-ai-pf-list').innerText();
await page.getByTestId('tk-ai-pf-all').click().catch(() => {}); await page.waitForTimeout(200);
R(/計画書（個別機能訓練計画書）/.test(await page.getByTestId('tk-ai-pf-list').innerText()), 'B 選ぶ一覧に計画書のどれか(個別機能訓練計画書 など)が出る');
await page.locator('[data-pf-id="pf_cpA"]').getByTestId('tk-ai-pf-add').click(); await page.waitForTimeout(600);
await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 });
R(posts.length === 1, 'B 1 回目は AI に送る');
await page.getByTestId('tk-ai-close').click(); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-open').click(); await page.getByTestId('tk-ai-past').waitFor({ timeout: 4000 }).catch(() => {});
const pastTxt = await page.getByTestId('tk-ai-past').innerText().catch(() => '');
R(/\d{1,2}:\d{2} に読み取り/.test(pastTxt), 'B 一覧に読み取った時刻', pastTxt.replace(/\s+/g, ' ').slice(0, 80));
R((await page.getByTestId('tk-ai-past-newer').count()) === 1 && /読み取ったあとに個人ファイルへ入れたケアプラン/.test(await page.getByTestId('tk-ai-past-newer').innerText()), 'B 置き換えた新しいケアプランを知らせる');
await page.getByTestId('tk-ai-past-newer-pick').click(); await page.waitForTimeout(800);
R(/ケアプラン\.pdf/.test(await page.getByTestId('tk-ai-files').innerText().catch(() => '')), 'B 「新しいケアプランを選ぶ」で読み取る一覧に入る');
await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 }); await page.waitForTimeout(300);
R(posts.length === 2 && (await page.getByTestId('tk-ai-reused').count()) === 0, 'B 同じ名前・同じ日付でも中身が違うので AI でもう一度読む', posts.length);
await page.getByTestId('tk-ai-close').click(); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-open').click(); await page.getByTestId('tk-ai-past').waitFor({ timeout: 4000 }).catch(() => {});
R((await page.getByTestId('tk-ai-past-use').count()) === 2 && (await page.getByTestId('tk-ai-past-newer').count()) === 0, 'B 読み取ったあとは知らせが消え、結果は 2 件');

// ---------- C 個人ファイルのケアプランの横の「計画書作成」
await go('master');
await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click(); await page.getByTestId('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
await page.getByTestId('personal-file-modal').locator('button:visible').evaluateAll(es => { const x = es.find(e => e.innerText.trim() === 'ケアプラン・担当者会議'); if (x) x.click(); }); await page.waitForTimeout(800);
R((await page.getByTestId('pf-make-plan').count()) === 2, 'C ケアプランの書類の横に「計画書作成」', await page.getByTestId('pf-make-plan').count());
await page.getByTestId('pf-make-plan').first().click(); await page.waitForTimeout(2500);
R((await page.getByTestId('personal-file-modal').count()) === 0 && (await page.getByTestId('tk-save-close').count()) === 1, 'C 押すと通所介護計画書の作成画面へ');
R((await page.getByTestId('tk-ai').count()) === 1 && /ケアプラン\.pdf/.test(await page.getByTestId('tk-ai-files').innerText().catch(() => '')), 'C 読み取りの小窓が その書類を選んだ状態で開く');
R(posts.length === 2, 'C 開いただけでは AI に送らない(職員が「読み取る」を押す)', posts.length);
await page.getByTestId('pf-make-plan').count();
console.log(`\n${ok} PASS / ${ng} FAIL`);
await b.close(); process.exit(ng ? 1 : 0);
