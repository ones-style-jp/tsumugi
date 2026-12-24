// 2026-12-25 trial824(本部「計画書の残っているところを すべて試験版に」)
//   A 個別機能訓練計画書: 前の計画書を取り込む(AI)→ 結果 → 前回分として登録(作成日・自立度・訓練項目・確かめるまでの印)→ 一覧の札・ダウンロードは止まる
//     同じ作成日の 2 回目は知らせる・「これをもとに新しい計画書」は前回作成日 = 取り込んだ計画書・AI の印は写さない
//   B 運動器機能向上計画書: ケアプランから入れる(AI)→ 長期目標・1 か月目の短期目標(意向・留意事項は無い)→ 確かめるまで 保存して閉じるは止まる → 確かめて保存
//   B2 個別サービス計画書の形: 意向・留意事項の案も出る
//   (AI の返事は検査の中で決まった中身に差しかえる。本物の AI は呼ばない)
//   実行: node chk/chk_1225kkimp.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const dialogs = [];
const newPage = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, ampm: 'AM', t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const PDF = Buffer.from('%PDF-1.4\n% kensa kkimport\n');
const ld = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
// ---------- A
const KI = {
  isPlan: 'yes', docTitle: '個別機能訓練計画書', readable: 'good', careLevel: '要介護1',
  createdDate: '2026-06-15', prevDate: '', firstDate: '2025-06-01', author: '見本 指導', authorJob: '機能訓練指導員', jiritsuBody: 'A1', jiritsuDementia: 'IIa',
  honninKibou: '歩いて買い物に行きたい', kazokuKibou: '', shakaiSanka: '', kyotakuKankyo: '', byomei: '変形性膝関節症', hasshoDate: '', nyuinDate: '', taiinDate: '', chiryoKeika: '', gappei: '', ryuiPoint: '膝の痛みに注意',
  longKinou: '膝の痛みが減る', longKatsudo: '', longSanka: '', longAchieve: '一部', shortKinou: '立ち上がりが楽になる', shortKatsudo: '', shortSanka: '', shortAchieve: '',
  programs: [{ content: '下肢の筋力運動', point: '痛みのない範囲で', freqWeek: '週2回', time: '20分', person: '' }],
  jikangaiJisshi: '', tokki: '', henka: '', kadai: '', setsumeiDate: '', setsumeisha: '', unsure: [],
};
{
  const { ctx, page } = await newPage(); let sent = null;
  await page.route('**/api/ai-draft', async (route) => { if (route.request().method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
    sent = JSON.parse(route.request().postData() || '{}');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(KI) }], stop_reason: 'end_turn', model: 'claude-sonnet-5-5', usage: { input_tokens: 100, output_tokens: 50 } }) }); });
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''));
    d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true };
    d.kinouKeikakuRecords = [...(d.kinouKeikakuRecords || []).filter(x => x.patientId !== p.id), { id: 'kk_chk_now', patientId: p.id, createdAt: 2, createdDate: '令和8年12月1日', author: '見本 指導', shortKinou: '今の目標', programs: [] }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await go(page, 'kinou_keikaku', pid);
  R((await page.getByTestId('kk-import-open').count()) === 1, 'A 一覧に「前の計画書を取り込む（AI）」');
  await page.getByTestId('kk-import-open').click(); await page.getByTestId('tk-import').waitFor({ timeout: 5000 });
  R(/個別機能訓練計画書/.test(await page.getByTestId('tk-import').innerText()), 'A 小窓の説明は 個別機能訓練計画書');
  await page.getByTestId('tk-import-input').setInputFiles({ name: '前の計画書.pdf', mimeType: 'application/pdf', buffer: PDF }); await page.waitForTimeout(300);
  await page.getByTestId('tk-import-run').click(); await page.getByTestId('tk-import-rows').waitFor({ timeout: 15000 });
  R(sent && /個別機能訓練計画書/.test(sent.system || '') && sent.use === 'planimport' && sent.output_config && sent.output_config.format.schema.properties.programs, 'A 送る内容: 個別機能訓練計画書の決まりと形');
  const rowsTxt = await page.getByTestId('tk-import-rows').innerText();
  R(/障害高齢者の日常生活自立度/.test(rowsTxt) && /機能訓練項目 1/.test(rowsTxt) && /週2回/.test(rowsTxt) && /Ⅱa/.test(rowsTxt), 'A 結果に 自立度・訓練項目(頻度)が出る');
  R(/達成度・状態の変化・課題も読み取りました/.test(await page.getByTestId('tk-import-eval').innerText()), 'A 達成度があることを知らせる');
  await page.getByTestId('tk-import-save').click(); await page.waitForTimeout(1500);
  R(/AI で前の計画書から取り込みました/.test(await page.getByTestId('kk-ai-banner').innerText().catch(() => '')), 'A 登録すると確かめる画面(元の計画書と見比べる印)');
  let d = await ld(page); const imp = (d.kinouKeikakuRecords || []).filter(r => r.patientId === pid && r.imported);
  R(imp.length === 1 && imp[0].createdDate === '令和8年6月15日' && imp[0].jiritsuDementia === 'Ⅱa' && imp[0].programs[0].freqWeek === '2' && imp[0].longAchieve === '一部' && imp[0].aiDraft && imp[0].aiDraft.checked === null && imp[0].prevDate === '' && !imp[0].fromOther,
    'A 保存: 作成日・自立度・訓練項目・達成度・確かめていない印・前回作成日は空', imp[0] && { cd: imp[0].createdDate, dem: imp[0].jiritsuDementia });
  await page.getByTestId('kk-close').click(); await page.waitForTimeout(800);
  const tag = await page.getByTestId('kk-imported-tag').first().innerText().catch(() => '');
  R(/AI で取り込み・未確認/.test(tag), 'A 一覧に「AI で取り込み・未確認」', tag);
  const listTxt = await page.locator('body').innerText();
  R(listTxt.indexOf('令和8年12月1日') >= 0 && listTxt.indexOf('令和8年12月1日') < listTxt.lastIndexOf('令和8年6月15日'), 'A 一覧は作成日の順(取り込んだ前回分は今の計画書の下)');
  dialogs.length = 0;
  const rowImp = page.getByTestId('kk-row').filter({ has: page.getByTestId('kk-imported-tag') }).first();
  await rowImp.getByTestId('kk-row-dl').click(); await page.waitForTimeout(500);
  R(dialogs.some(m => /まだ確かめていません/.test(m)), 'A 確かめるまで ダウンロードは止まる');
  await page.getByTestId('kk-import-open').click(); await page.getByTestId('tk-import-input').setInputFiles({ name: '前の計画書.pdf', mimeType: 'application/pdf', buffer: PDF }); await page.waitForTimeout(300);
  await page.getByTestId('tk-import-run').click(); await page.getByTestId('tk-import-rows').waitFor({ timeout: 15000 });
  R(/同じ作成日の計画書が、もうつむぎにあります/.test(await page.getByTestId('tk-import-warns').innerText().catch(() => '')), 'A 同じ作成日の 2 回目は知らせる');
  await page.getByTestId('tk-import-dup').click(); await page.waitForTimeout(1500);
  const prevV = await page.getByTestId('kk-date-前回作成日').inputValue().catch(() => '');
  R(prevV === '令和8年6月15日' && (await page.getByTestId('kk-ai-banner').count()) === 0 && (await page.locator('[data-kk-edit]').count()) === 1, 'A 「これをもとに新しい計画書」: 前回作成日 = 取り込んだ計画書・AI の印は写さない', prevV);
  await ctx.close();
}
// ---------- B
const CP = {
  tables: ['第1表', '第2表', '第3表'], readable: 'good', planDate: '2026-12-01', careLevel: '要支援2', ninteiFrom: '2026-06-01', ninteiTo: '2027-05-31',
  honninIkou: '自分の足で買い物に行きたい。', kazokuIkou: '転ばずに過ごしてほしい。', hoshin: '下肢の力を保ち、転倒を防ぐ。', shinsakaiIken: '',
  dayRows: [{ needs: '歩行が不安定', longGoal: '近所のスーパーまで歩いて行ける', longFrom: '2026-12-01', longTo: '2027-05-31', shortGoal: '杖で 100m 歩ける', shortFrom: '2026-12-01', shortTo: '2027-02-28', serviceContent: '運動器機能向上', serviceType: '通所型サービス', provider: '見本デイ', frequency: '週1回' }],
  otherServices: [], weekly: { days: ['月'], timeFrom: '09:00', timeTo: '12:15' },
  draft: { honninKibou: '自分の足で買い物に行きたい。', kazokuKibou: '転ばずに過ごしてほしい。', longGoalOptions: ['デイで歩く練習を続け、屋外を杖で安定して歩ける'], shortGoalOptions: ['歩行練習で杖を使い 100m を休まず歩ける'],
    services: [], ryuiten: '膝の痛みに注意。' },
  unsure: [],
};
let ukPosts = 0; // ★ trial825: AI に送った回数
const ukCase = async (title, label) => {
  const { ctx, page } = await newPage();
  await page.route('**/api/ai-draft', async (route) => { if (route.request().method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, source: 'env' }) });
    ukPosts++; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 150 }, content: [{ type: 'text', text: JSON.stringify(CP) }] }) }); });
  const pid = await page.evaluate((title) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && /要支援|事業対象/.test(x.careLevel || ''));
    d.systemSettings.undoukiSeparate = true; if (title) d.systemSettings.undoukiTitle = title; else delete d.systemSettings.undoukiTitle;
    d.undoukiRecords = (d.undoukiRecords || []).filter(r => r.patientId !== p.id); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; }, title);
  await go(page, 'undouki_keikaku', pid);
  const blank = (await page.getByTestId('kk-flow-blank').count()) ? page.getByTestId('kk-flow-blank') : page.getByTestId('kk-flow-start');
  await blank.first().click(); await page.waitForTimeout(1200);
  R((await page.getByTestId('uk-ai-open').count()) === 1, `${label} 入力の画面に「ケアプランから入れる（AI）」`);
  await page.getByTestId('uk-ai-open').click(); await page.waitForTimeout(500);
  await page.getByTestId('tk-ai-file').setInputFiles({ name: 'ケアプラン.pdf', mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4\n% kensa uk ${label}\n`) }); await page.waitForTimeout(300);
  await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 });
  const keys = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="tk-ai-row-"]')].map(e => e.getAttribute('data-testid').slice(10)));
  return { ctx, page, pid, keys };
};
{
  const { ctx, page, pid, keys } = await ukCase('', 'B');
  R(keys.join(',') === 'longGoal,m0shortGoal', 'B 案は 長期目標・1 か月目の短期目標(意向・留意事項は無い)', keys);
  await page.getByTestId('tk-ai-apply').click(); await page.waitForTimeout(600);
  R(/AI の下書きが 2 欄に入っています/.test(await page.getByTestId('uk-ai-banner').innerText().catch(() => '')), 'B 入れると 確かめる印');
  const form = await page.getByTestId('uk-form').evaluate(el => [...el.querySelectorAll('textarea, input')].map(x => x.value).join('|'));
  R(form.includes('デイで歩く練習を続け、屋外を杖で安定して歩ける') && form.includes('歩行練習で杖を使い 100m を休まず歩ける'), 'B 長期目標と 1 か月目の短期目標に入る');
  dialogs.length = 0; await page.getByTestId('uk-save').click(); await page.waitForTimeout(600);
  let d = await ld(page);
  R(dialogs.some(m => /まだ確かめていません/.test(m)) && !(d.undoukiRecords || []).some(r => r.patientId === pid), 'B 確かめるまで 保存して閉じるは止まる');
  await page.getByTestId('uk-ai-confirm').click(); await page.waitForTimeout(300); await page.getByTestId('uk-save').click(); await page.waitForTimeout(1200);
  d = await ld(page); const r = (d.undoukiRecords || []).find(r => r.patientId === pid);
  R(r && r.aiDraft && r.aiDraft.checked && r.longGoal === 'デイで歩く練習を続け、屋外を杖で安定して歩ける' && r.months[0].shortGoal === '歩行練習で杖を使い 100m を休まず歩ける' && !r.months[1].shortGoal, 'B 確かめて保存: 目標が入る・2 か月目はそのまま');
  // ★ trial825: もう一度開くと 前に読み取った結果が そのまま出る(AI に送らない)
  { const n0 = ukPosts; const blank2 = (await page.getByTestId('kk-flow-blank').count()) ? page.getByTestId('kk-flow-blank') : page.getByTestId('kk-flow-start');
    await blank2.first().click(); await page.waitForTimeout(1200);
    await page.getByTestId('uk-ai-open').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 4000 }).catch(() => {});
    R((await page.getByTestId('tk-ai-reused').count()) === 1 && ukPosts === n0 && n0 === 1, 'B 2 回目に開くと 前の読み取り結果がそのまま出る(AI に送らない)', [n0, ukPosts]); }
  await ctx.close();
}
{
  const { ctx, page, keys } = await ukCase('個別サービス計画書', 'B2');
  R(keys.join(',') === 'longGoal,m0shortGoal,ikou,ryui', 'B2 個別サービス計画書の形: 意向・留意事項の案も出る', keys);
  await ctx.close();
}
console.log(`ok ${ok} / NG ${ng}`); console.log('DONE');
await b.close(); process.exit(ng ? 1 : 0);
