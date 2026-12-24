// 2026-12-15 trial760(本部「1 回読み込んだら記録しておいて、個別機能などに使えるように・同じものを 2 回読み込まない」)
//   通所介護計画書で 1 回読む → 同じファイル(個人ファイルから / パソコンから同じ中身)は AI に送らず前の結果 → 「AI でもう一度読み取る」で読み直す
//   個別機能訓練計画書で「ケアプランから入れる（AI）」→ 前の結果を使う(AI に送らない)→ 入れる → 確かめるまで完成にできない
//   実行: node chk/chk_1215cpread.mjs --port 4175
import { chromium } from 'playwright';
// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
const dialogs = []; page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
const SAMPLE = {
  tables: ['第1表', '第2表', '第3表'], readable: 'good', planDate: '2026-12-01', careLevel: '要介護2', ninteiFrom: '2026-06-01', ninteiTo: '2027-05-31',
  honninIkou: '自分の足で買い物に行きたい。', kazokuIkou: '転ばずに過ごしてほしい。', hoshin: '下肢の力を保ち、転倒を防ぐ。', shinsakaiIken: '',
  dayRows: [{ needs: '歩行が不安定', longGoal: '近所のスーパーまで歩いて行ける', longFrom: '2026-12-01', longTo: '2027-05-31', shortGoal: '杖で 100m 歩ける', shortFrom: '2026-12-01', shortTo: '2027-02-28', serviceContent: '機能訓練・入浴', serviceType: '地域密着型通所介護', provider: '見本デイ', frequency: '週2回', periodFrom: '2026-12-01', periodTo: '2027-05-31' }],
  otherServices: [], weekly: { days: ['月', '木'], timeFrom: '09:00', timeTo: '12:15' },
  draft: { honninKibou: '自分の足で買い物に行きたい。', kazokuKibou: '転ばずに過ごしてほしい。', longGoalOptions: ['デイで歩く練習を続け屋外を杖で歩ける'], shortGoalOptions: ['杖を使い 100m を休まず歩ける'],
    services: [{ content: '下肢の筋力運動と歩行練習', from: '2026-12-01', to: '2027-05-31' }], ryuiten: '転倒に注意。' },
  unsure: [],
};
const posts = [];
await page.route('**/api/ai-draft', async (route) => { const rq = route.request();
  if (rq.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, source: 'env' }) });
  posts.push(1);
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', usage: { input_tokens: 9000, output_tokens: 1500 }, content: [{ type: 'text', text: JSON.stringify(SAMPLE) }] }) }); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
const PDF = Buffer.from('%PDF-1.4\n% kensa cpread\n');
const pdfUrl = 'data:application/pdf;base64,' + PDF.toString('base64');
const pid = await page.evaluate((pdfUrl) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''));
  p.careLevel = '要介護2'; d.systemSettings = d.systemSettings || {}; d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true };
  p.personalFile = { ...(p.personalFile || {}), faceSheet: { ...((p.personalFile || {}).faceSheet || {}), needs: '' }, files: [{ id: 'pf_c1', categoryId: 'cat_3', name: '見本ケアプラン.pdf', title: '見本ケアプラン', fileDate: '2026-12-01', type: 'pdf', mimeType: 'application/pdf', data: pdfUrl }] };
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id);
  d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(x => x.patientId !== p.id);
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid: p.id, date: null, ampm: 'AM', t: Date.now() })); return p.id; }, pdfUrl);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await (await _kkNew(page)).click(); await page.waitForTimeout(700);

// 1) はじめて読む
await page.getByTestId('tk-ai-open').click(); await page.waitForTimeout(500);
R((await page.getByTestId('tk-ai-past').count()) === 0, 'はじめは「前に読み取ったケアプラン」は出ない');
await page.getByTestId('tk-ai-pf-open').click(); await page.locator('[data-pf-id="pf_c1"]').getByTestId('tk-ai-pf-add').click(); await page.waitForTimeout(600);
await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 });
R(posts.length === 1 && (await page.getByTestId('tk-ai-reused').count()) === 0, '1 回目は AI に送る(前の結果の印なし)', posts.length);
R(/入力 9,000/.test(await page.getByTestId('tk-ai-usage').innerText()), '使った量が出る');

// 2) 閉じて開き直す → 前に読み取ったケアプランが出る → 同じファイル(個人ファイル)を選ぶと AI に送らない
await page.getByTestId('tk-ai-close').click(); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-open').click(); await page.getByTestId('tk-ai-past').waitFor({ timeout: 4000 }).catch(() => {});
const pastTxt = await page.getByTestId('tk-ai-past').innerText().catch(() => '');
R((await page.getByTestId('tk-ai-past-use').count()) === 1 && /見本ケアプラン\.pdf/.test(pastTxt) && /に読み取り/.test(pastTxt) && /令和8年12月1日|R8|令和/.test(pastTxt), '開き直すと「前に読み取ったケアプラン」(読み取った日・ファイル名・作成日)', pastTxt.replace(/\s+/g, ' ').slice(0, 120));
await page.getByTestId('tk-ai-pf-open').click(); await page.locator('[data-pf-id="pf_c1"]').getByTestId('tk-ai-pf-add').click(); await page.waitForTimeout(600);
await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 });
R(posts.length === 1 && (await page.getByTestId('tk-ai-reused').count()) === 1, '同じファイルは AI に送らず前の結果(費用なし)', posts.length);
R(/なし/.test(await page.getByTestId('tk-ai-usage').innerText()), '使った量は「なし」');
R((await page.getByTestId('tk-ai-row-honninKibou').count()) === 1, '前の結果から計画書の案が出る');

// 3) パソコンから同じ中身(名前は違う)でも同じ → 「AI でもう一度読み取る」で読み直す
await page.locator('button', { hasText: '別のファイルを選ぶ' }).click(); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-files').locator('button', { hasText: '外す' }).first().click(); await page.waitForTimeout(200);
await page.getByTestId('tk-ai-file').setInputFiles({ name: 'スキャン_001.pdf', mimeType: 'application/pdf', buffer: PDF }); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 });
R(posts.length === 1 && (await page.getByTestId('tk-ai-reused').count()) === 1, 'パソコンから選んだ同じ中身のファイルも AI に送らない', posts.length);
R((await page.getByTestId('tk-ai-reread').count()) === 1, '「AI でもう一度読み取る」が出る');
await page.getByTestId('tk-ai-reread').click(); await page.waitForTimeout(1500);
R(posts.length === 2 && (await page.getByTestId('tk-ai-reused').count()) === 0 && dialogs.some(m => /費用がかかります/.test(m)), '確かめてから AI でもう一度読み取る', posts.length);
// 中身の違うファイルは AI に送る
await page.locator('button', { hasText: '別のファイルで読み直す' }).click(); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-files').locator('button', { hasText: '外す' }).first().click(); await page.waitForTimeout(200);
await page.getByTestId('tk-ai-file').setInputFiles({ name: '新しいケアプラン.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% kensa cpread 2\n') }); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 }); await page.waitForTimeout(300);
R(posts.length === 3, '中身の違うファイルは AI に送る', posts.length);
await page.getByTestId('tk-ai-close').click(); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-open').click(); await page.waitForTimeout(500);
R((await page.getByTestId('tk-ai-past-use').count()) === 2, '前に読み取ったケアプランは 2 件(同じものは 1 件にまとまる)', await page.getByTestId('tk-ai-past-use').count());
await page.getByTestId('tk-ai-close').click(); await page.waitForTimeout(300);

// 4) 個別機能訓練計画書(画面を切り替えるだけ・読み込み直さない)
await page.getByTestId('kk-close').first().click().catch(() => {}); await page.waitForTimeout(400);
const nav = page.locator('button:visible, a:visible', { hasText: /^個別機能訓練計画書/ }).first();
await nav.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(800);
await page.getByTestId('kk-tab-kinou_keikaku').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(600); // 12/23: サイドバーから開くと 作成予定が最初 → ③ の計画書へ
await (await _kkNew(page)).click().catch(() => {}); await page.waitForTimeout(700);
R((await page.getByTestId('kk-ai-open').count()) === 1, '個別機能訓練計画書に「ケアプランから入れる（AI）」');
await page.getByTestId('kk-ai-open').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 4000 }).catch(() => {});
// ★ trial825: 個別機能訓練計画書では 開いたときに 前に読み取った結果(いちばん新しいもの)が そのまま出る
R((await page.getByTestId('tk-ai-result').count()) === 1 && (await page.getByTestId('tk-ai-reused').count()) === 1 && posts.length === 3, '開いたときに 通所介護計画書で読み取った結果がそのまま出る(AI に送らない)', posts.length);
await page.locator('button', { hasText: '別のファイルを選ぶ' }).click(); await page.getByTestId('tk-ai-past').waitFor({ timeout: 4000 }).catch(() => {});
R((await page.getByTestId('tk-ai-past-use').count()) === 2 && (await page.getByTestId('tk-ai-result').count()) === 0, '「別のファイルを選ぶ」で 選ぶ画面(前の結果 2 件)に戻れる・勝手に戻らない');
await page.getByTestId('tk-ai-past-use').last().click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 4000 });
R(posts.length === 3 && (await page.getByTestId('tk-ai-reused').count()) === 1, '個別機能訓練計画書では AI に送らない', posts.length);
const keys = await page.locator('[data-testid^="tk-ai-row-"]').evaluateAll(es => es.map(e => e.getAttribute('data-testid').replace('tk-ai-row-', '')));
R(JSON.stringify(keys) === JSON.stringify(['honninKibou', 'kazokuKibou', 'ryuiPoint', 'longKatsudo', 'shortKatsudo']), '個別機能訓練計画書の欄(希望・留意事項・目標(活動))', keys);
R((await page.getByTestId('tk-ai-row-longKatsudo').getAttribute('data-on')) === '0' && (await page.getByTestId('tk-ai-row-ryuiPoint').getAttribute('data-on')) === '1', '目標ははじめチェックなし・留意事項はチェック', [await page.getByTestId('tk-ai-row-longKatsudo').getAttribute('data-on'), await page.getByTestId('tk-ai-row-ryuiPoint').getAttribute('data-on'), (await page.getByTestId('tk-ai-text-ryuiPoint').inputValue().catch(() => '')).slice(0, 60)]);
await page.getByTestId('tk-ai-opt-longKatsudo-0').click(); await page.waitForTimeout(200);
R((await page.getByTestId('tk-ai-row-longKatsudo').getAttribute('data-on')) === '1', '目標の案を選ぶとチェックが付く');
await page.getByTestId('tk-ai-apply').click(); await page.waitForTimeout(500);
R((await page.getByTestId('tk-ai').count()) === 0 && (await page.getByTestId('kk-ai-banner').count()) === 1, '入れると小窓が閉じて「確かめました」の帯');
const vals = await page.locator('input:visible, textarea:visible').evaluateAll(es => es.map(e => e.value));
R(vals.includes('デイで歩く練習を続け屋外を杖で歩ける') && vals.some(v => /転倒に注意。/.test(v)), '長期目標(活動)と留意事項に入った', vals.filter(v => /転倒|歩/.test(v)).map(v => v.slice(0, 40)));
const nd = dialogs.length; await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(400);
R(dialogs.length === nd + 1 && /確かめていません/.test(dialogs[dialogs.length - 1] || '') && (await page.getByTestId('kk-ai-banner').count()) === 1, '確かめる前は 保存して閉じる に進めない');
await page.getByTestId('kk-ai-confirm').click(); await page.waitForTimeout(300);
R((await page.getByTestId('kk-ai-checked').count()) === 1, '確かめました で 確かめ済み');
await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(800);
const saved = await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const r = (d.kinouKeikakuRecords || []).find(x => x.patientId === pid); return r ? { lk: r.longKatsudo, ai: !!(r.aiDraft && r.aiDraft.checked) } : null; }, pid);
R(saved && saved.lk === 'デイで歩く練習を続け屋外を杖で歩ける' && saved.ai, '保存される(確かめ済みの印つき)', saved);
console.log(`\n${ok} PASS / ${ng} FAIL`);
await b.close(); process.exit(ng ? 1 : 0);
