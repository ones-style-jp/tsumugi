// 2026-12-25 trial826(本部「個別機能訓練計画書は 興味・関心と生活機能を見てプランを考える・通所介護計画書はケアプランから・通所介護計画書にあるもの(家族の希望など)は AI でなく通所介護計画書から」)
//   A 新規作成で 通所介護計画書(一時保存は除く)の希望などが入る・「通所介護計画書から取り込む」で置きかえ
//   B チェックシートに合う候補(AI なし): 理由の文・目標の「定型文から ▼」の上の段・訓練の札で行に入る
//   C チェックシートから訓練の案(AI): 材料の一覧・送るのは文字だけ(use kkplan)・案を選んで入れる → 確かめるまで止まる → 保存
//   D チェックシートが無い方: 案は作れない(知らせ)
//   (AI の返事は検査の中で決まった中身に差しかえる。本物の AI は呼ばない)
//   実行: node chk/chk_1225kkplan.mjs --port 4175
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
const ld = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const vals = (page) => page.locator('[data-kk-edit] textarea, [data-kk-edit] input').evaluateAll(es => es.map(e => e.value));
const KP = { longKinou: ['下肢の筋力を保つ'], longKatsudo: ['杖で近所のスーパーまで歩ける'], longSanka: ['週1回 買い物に行ける'], shortKinou: ['立ち上がりが楽になる'], shortKatsudo: ['杖で屋外を200m歩ける', '屋外を10分歩ける'], shortSanka: [],
  programs: [{ content: '立ち座りで下肢の力をつける', point: '膝の痛みに留意', freqWeek: '週2回', time: '10回×2', why: '買い物で歩くため' }, { content: '屋外歩行で歩く距離をのばす', point: '転倒に留意', freqWeek: '2', time: '10分', why: 'スーパーまで歩くため' }],
  ryuiPoint: '膝の痛みが出たら中止する', jikangaiJisshi: '自宅で立ち座りを10回', reason: '買い物に行きたいという希望と 歩行の見守りから', unsure: [] };
const setup = (page, withSheets) => page.evaluate((withSheets) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const ps = d.patients.filter(x => x.status === '利用中' && /要介護/.test(x.careLevel || '')); const p = withSheets ? ps[0] : ps[1];
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true };
  d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(r => r.patientId !== p.id);
  d.seikatsuKinouRecords = (d.seikatsuKinouRecords || []).filter(r => r.patientId !== p.id);
  d.kyomiKanshinRecords = (d.kyomiKanshinRecords || []).filter(r => r.patientId !== p.id);
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => r.patientId !== p.id);
  if (withSheets) {
    d.seikatsuKinouRecords.push({ id: `sk_${p.id}_1`, patientId: p.id, createdAt: Date.now() - 5000, recordDate: '令和8年12月1日', recorder: '', adl: { 歩行: '見守り', 食事: '自立' }, kikyo: {}, iadl: { 買い物: '一部介助' }, shinshin: { 嚥下障害: 'なし' }, ninchi: '', kadai: '転倒の不安から外出が減った', bikou: '' });
    d.kyomiKanshinRecords.push({ id: `ki_${p.id}_1`, patientId: p.id, createdAt: Date.now() - 5000, recordDate: '令和8年12月1日', recorder: '', items: { 買い物: { shitemitai: true }, '庭いじり・園芸': { shiteiru: true } }, custom: [], bikou: '' });
    d.tsushoKeikakuRecords.push({ id: `tk_${p.id}_1`, patientId: p.id, createdAt: Date.now() - 9000, createdDate: '令和8年12月2日', honninKibou: '検査 本人の希望', kazokuKibou: '検査 家族の希望', shakaiSanka: '', kyotakuKankyo: '検査 居宅', adlLevel: 'A1', demLevel: '', kenkoJotai: '病名：検査病', longGoal: '屋外を杖で歩ける', shortGoal: '杖で100m歩ける' });
    d.tsushoKeikakuRecords.push({ id: `tk_${p.id}_2`, patientId: p.id, createdAt: Date.now() - 1000, createdDate: '令和8年12月20日', draft: true, honninKibou: '一時保存の希望', kazokuKibou: '一時保存の家族' });
  }
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; }, withSheets);
const openNew = async (page) => { const bl = (await page.getByTestId('kk-flow-blank').count()) ? page.getByTestId('kk-flow-blank') : page.getByTestId('kk-flow-start'); await bl.first().click(); await page.waitForTimeout(1200); };
{
  const { ctx, page } = await newPage(); const sent = [];
  await page.route('**/api/ai-draft', async (route) => { const rq = route.request(); if (rq.method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, source: 'env' }) });
    sent.push(JSON.parse(rq.postData() || '{}'));
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1800, output_tokens: 600 }, content: [{ type: 'text', text: JSON.stringify(KP) }] }) }); });
  const pid = await setup(page, true); await go(page, 'kinou_keikaku', pid);
  await page.getByTestId('kk-tab-kinou_keikaku').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(500);
  await openNew(page);
  // A
  let v = await vals(page);
  R(v.includes('検査 家族の希望') && v.includes('検査 本人の希望') && v.includes('検査 居宅') && !v.includes('一時保存の家族'), 'A 新規作成で 通所介護計画書の希望・居宅の環境が入る(一時保存の分は使わない)');
  R(v.some(x => /検査病/.test(x)), 'A 健康状態(病名)も 合併疾患の欄へ');
  const kz = page.locator('[data-kk-edit] textarea').filter({ hasText: '' }); // 値で探す
  await page.evaluate(() => { const t = [...document.querySelectorAll('[data-kk-edit] textarea')].find(e => e.value === '検査 家族の希望'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, '書きかえた'); t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(300);
  R((await vals(page)).includes('書きかえた'), 'A 家族の希望を手で書きかえ');
  // ★ trial862: 書き直しただけでは ボタンは出ない(通所介護計画書が変わったとき・欄が空のときだけ)。空にすると 出る
  R((await page.getByTestId('kk-from-tk').count()) === 0, 'A 書き直しただけでは「通所介護計画書から」は出ない');
  await page.evaluate(() => { const t = [...document.querySelectorAll('[data-kk-edit] textarea')].find(e => e.value === '書きかえた'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, ''); t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(300);
  dialogs.length = 0; await page.getByTestId('kk-from-tk').click(); await page.waitForTimeout(400);
  { const row = page.locator('[data-testid="kk-fill-row"][data-id="kazokuKibou"]'); const t = await page.getByTestId('kk-fill').innerText().catch(() => '');
    const pre = /通所介護計画書（令和8年12月2日）/.test(t) && /家族の希望/.test(t) && (await row.locator('input').isChecked()) === true;
    await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(400);
    R(pre && dialogs.length === 0 && (await vals(page)).includes('検査 家族の希望'), '空にした欄は「通所介護計画書から」で 小窓で確かめてから入る', [pre, t.replace(/\s+/g, ' ').slice(0, 120)]); }
  // B
  const why = await page.getByTestId('kk-suggest').innerText().catch(() => '');
  R(/歩行（見守り）/.test(why) && /買い物（一部介助）/.test(why) && /してみたい）: 買い物/.test(why) && /している）: 庭いじり・園芸/.test(why), 'B チェックシートに合う候補の理由が出る', why.replace(/\s+/g, ' ').slice(0, 160));
  const tops = await page.locator('[data-testid="kk-preset-top"]').evaluateAll(es => es.map(e => [...e.querySelectorAll('option')].map(o => o.value)));
  R(tops.length === 6 && tops.some(t => t.includes('近所のコンビニへ買い物に行ける')) && tops.some(t => t.some(x => /歩/.test(x))), 'B 目標 6 欄の「定型文から ▼」の上の段に 合う候補', tops.map(t => t.length));
  const sp = page.getByTestId('kk-sug-prog-btn'); const nSp = await sp.count(); const t0 = (await sp.first().innerText()).replace(/^＋\s*/, '');
  R(nSp >= 2, 'B 訓練項目の上に 合う訓練の札', nSp);
  await sp.first().click(); await page.waitForTimeout(300);
  R((await vals(page)).includes(t0) && (await sp.first().isDisabled()), 'B 札を押すと 空の行に入る(もう押せない)', t0);
  // C
  R((await page.getByTestId('kk-ai-open').count()) === 0, 'C 「ケアプランから入れる（AI）」は 個別機能訓練計画書から外れた');
  await page.getByTestId('kk-plan-ai-open').click(); await page.getByTestId('kp-ai').waitFor({ timeout: 4000 }); await page.waitForTimeout(800);
  const on = async (k) => page.getByTestId(`kp-src-${k}`).getAttribute('data-on');
  R((await on('sk')) === '1' && (await on('ky')) === '1' && (await on('tk')) === '1' && (await on('cp')) === '0', 'C 材料の一覧(チェックシート 2 つ・通所介護計画書あり・ケアプランは未読み取り)');
  await page.getByTestId('kp-run').click(); await page.getByTestId('kp-result').waitFor({ timeout: 8000 });
  const bd = sent[0] || {}; const c0 = ((bd.messages || [])[0] || {}).content || []; const tx = (c0[0] || {}).text || '';
  R(sent.length === 1 && bd.kind === 'careplan' && bd.use === 'kkplan' && c0.length === 1 && c0[0].type === 'text', 'C 送るのは文字だけ(ファイルなし)・使いみち kkplan', [sent.length, bd.use, c0.length]);
  R(/してみたい: 買い物/.test(tx) && /介助・見守りがいる項目: 歩行\(見守り\)/.test(tx) && /通所介護計画書（合わせる相手）/.test(tx) && /長期目標: 屋外を杖で歩ける/.test(tx) && !/ケアプラン（読み取り済み/.test(tx), 'C 依頼の中身(チェックシート・通所介護計画書。ケアプランは無いので入れない)');
  R(/買い物に行きたい/.test(await page.getByTestId('kp-reason').innerText()), 'C 考え方が出る');
  R((await page.getByTestId('kp-row-longKatsudo').getAttribute('data-pick')) === '0' && (await page.getByTestId('kp-row-programs').getAttribute('data-pick')) === '-1', 'C 空の欄は選んだ状態・訓練項目は 入っているので「入れない」');
  await page.getByTestId('kp-opt-shortKatsudo-1').click(); await page.getByTestId('kp-opt-programs-0').click(); await page.waitForTimeout(200);
  await page.getByTestId('kp-apply').click(); await page.waitForTimeout(600);
  R((await page.getByTestId('kp-ai').count()) === 0 && /AI の案が/.test(await page.getByTestId('kk-ai-banner').innerText()), 'C 入れると 小窓が閉じて「AI の案」の帯');
  v = await vals(page);
  R(v.includes('杖で近所のスーパーまで歩ける') && v.includes('屋外を10分歩ける') && v.includes('屋外歩行で歩く距離をのばす') && !v.includes(t0), 'C 目標と訓練項目が入る(訓練項目は 案に置きかえ)');
  dialogs.length = 0; await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(500);
  R(dialogs.some(m => /AI の案を、まだ確かめていません/.test(m) && /チェックシート/.test(m)), 'C 確かめる前は 保存して閉じるに進めない', dialogs.slice(-1));
  await page.getByTestId('kk-ai-confirm').click(); await page.waitForTimeout(300); await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(1000);
  const d = await ld(page); const r = (d.kinouKeikakuRecords || []).find(x => x.patientId === pid);
  R(r && r.aiDraft && r.aiDraft.kind === 'kkplan' && r.aiDraft.checked && r.longKatsudo === '杖で近所のスーパーまで歩ける' && r.programs.length === 2 && r.programs[1].freqWeek === '2' && r.programs[0].person === '機能訓練指導員' && r.kazokuKibou === '検査 家族の希望', 'C 確かめて保存(印 kkplan・訓練項目 2 つ)', r && { k: r.aiDraft && r.aiDraft.kind, n: r.programs && r.programs.length });
  await ctx.close();
}
{
  const { ctx, page } = await newPage();
  await page.route('**/api/ai-draft', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, source: 'env' }) }));
  const pid = await setup(page, false); await go(page, 'kinou_keikaku', pid);
  await page.getByTestId('kk-tab-kinou_keikaku').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(500);
  await openNew(page);
  R((await page.getByTestId('kk-suggest-none').count()) === 1 && (await page.getByTestId('kk-sug-prog').count()) === 0, 'D チェックシートが無い方: 候補の代わりに 入れると候補が出る旨');
  await page.getByTestId('kk-plan-ai-open').click(); await page.getByTestId('kp-ai').waitFor({ timeout: 4000 }); await page.waitForTimeout(600);
  R((await page.getByTestId('kp-nosheet').count()) === 1 && (await page.getByTestId('kp-run').isDisabled()), 'D 案は作れない(先にチェックシート)');
  await ctx.close();
}
console.log(`ok ${ok} / NG ${ng}`); console.log('DONE');
await b.close(); process.exit(ng ? 1 : 0);
