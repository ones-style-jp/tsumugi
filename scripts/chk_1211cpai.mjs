// 2026-12-11 trial721(本部「計画書の AI を早めに使ってみたい」): ケアプランの PDF を AI で読み取り、通所介護計画書の下書きにする。
//   サーバー(/api/ai-draft)は差し替えて、画面の流れを確かめる: 選ぶ → 読み取る → 欄ごとの案(今の文と並べる)→ チェックした欄だけ入る →
//   確かめるまで 保存して閉じる・ダウンロード に進めない → 確かめました → 保存 → 複製した次の計画書で「前回のケアプランとの違い」
//   実行: node scripts/chk_1211cpai.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const dialogs = [];
const SAMPLE = {
  tables: ['第1表', '第2表', '第3表'], readable: 'good', planDate: '2026-12-01', careLevel: '要介護5', ninteiFrom: '2026-06-01', ninteiTo: '2027-05-31',
  honninIkou: '自分の足で買い物に行きたい。', kazokuIkou: '転ばずに過ごしてほしい。', hoshin: '下肢の力を保ち、転倒を防ぐ。緊急時は長女に連絡。', shinsakaiIken: '',
  dayRows: [{ needs: '歩行が不安定', longGoal: '近所のスーパーまで歩いて行ける', longFrom: '2026-12-01', longTo: '2027-05-31', shortGoal: '杖で 100m 歩ける', shortFrom: '2026-12-01', shortTo: '2027-02-28', serviceContent: '機能訓練・入浴', serviceType: '地域密着型通所介護', provider: '', frequency: '週2回', periodFrom: '2026-12-01', periodTo: '2027-05-31' }],
  otherServices: ['福祉用具貸与（見本用具）'], weekly: { days: ['月', '木'], timeFrom: '09:00', timeTo: '12:15' },
  draft: { honninKibou: '自分の足で買い物に行きたい。', kazokuKibou: '転ばずに過ごしてほしい。', longGoalOptions: ['デイで歩く練習を続け、屋外を杖で安定して歩ける', '下肢の運動を続け、買い物に行ける力を保つ'], shortGoalOptions: ['歩行練習で杖を使い 100m を休まず歩ける'],
    services: [{ content: '下肢の筋力運動と歩行練習', from: '2026-12-01', to: '2027-05-31' }, { content: '見守りでの入浴', from: '2026-12-01', to: '2027-05-31' }], ryuiten: '持病があり体調が不安定。転倒に注意。' },
  unsure: [{ field: '第3表の時間帯', reason: '字がかすれている' }],
};
const reply = (o) => JSON.stringify({ id: 'msg_x', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(o) }], usage: { input_tokens: 9123, output_tokens: 1456 } });
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
let mode = 'ok'; const posts = [];
await page.route('**/api/ai-draft', async (route) => { const rq = route.request();
  if (rq.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, source: 'env' }) });
  let bd = {}; try { bd = JSON.parse(rq.postData() || '{}'); } catch { /* 読めない */ } posts.push({ body: bd, tok: rq.headers()['x-tsu-token'] });
  await new Promise(z => setTimeout(z, 1200));
  if (mode === 'forbidden') return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'この店舗では、ケアプランの読み取りはまだ使えません。' }) });
  if (mode === 'refusal') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ stop_reason: 'refusal', content: [] }) });
  if (mode === 'changed') return route.fulfill({ status: 200, contentType: 'application/json', body: reply({ ...SAMPLE, dayRows: [{ ...SAMPLE.dayRows[0], shortGoal: '杖で 200m 歩ける', frequency: '週3回' }], weekly: { days: ['月', '水', '木'], timeFrom: '09:00', timeTo: '12:15' } }) });
  return route.fulfill({ status: 200, contentType: 'application/json', body: reply(SAMPLE) }); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''));
  p.careLevel = '要介護2'; p.scheduleAmPm = ['', 'AM', '', '', '', 'AM', '']; p.scheduleChangeHistory = []; p.faceSheet = { ...(p.faceSheet || {}), needs: '', honninKibou: '' };
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id);
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid: p.id, date: null, ampm: 'AM', t: Date.now() })); return p.id; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
const rec = () => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.tsushoKeikakuRecords || []).filter(x => x.patientId === pid).sort((a, c) => (c.createdAt || 0) - (a.createdAt || 0)); }, pid);
const pdf = { name: '見本ケアプラン.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% 検査用\n') };
await page.locator('button:visible', { hasText: '新規作成' }).first().click(); await page.waitForTimeout(700);
// ① 入口
r.open_button = (await page.getByTestId('tk-ai-open').count()) === 1;
await page.getByTestId('tk-ai-open').click(); await page.waitForTimeout(300);
r.dialog_note = (await page.getByTestId('tk-ai').count()) === 1 && /架空のケアプラン/.test(await page.getByTestId('tk-ai-note').innerText());
r.run_disabled_without_file = await page.getByTestId('tk-ai-run').isDisabled();
// ② 断られたとき・使えない店舗のときは理由を出して、選ぶ画面に戻る
await page.getByTestId('tk-ai-file').setInputFiles(pdf); await page.waitForTimeout(200);
r.file_listed = /見本ケアプラン\.pdf/.test(await page.getByTestId('tk-ai-files').innerText());
mode = 'forbidden'; await page.getByTestId('tk-ai-run').click(); await page.waitForTimeout(400);
r.reading_shown = (await page.getByTestId('tk-ai-reading').count()) === 1 && await page.getByTestId('tk-ai-close').isDisabled();
await page.getByTestId('tk-ai-err').waitFor({ timeout: 8000 });
r.forbidden_msg = /まだ使えません/.test(await page.getByTestId('tk-ai-err').innerText()) && (await page.getByTestId('tk-ai-result').count()) === 0;
mode = 'refusal'; await page.getByTestId('tk-ai-run').click(); await page.waitForTimeout(2200);
r.refusal_msg = /断りました/.test(await page.getByTestId('tk-ai-err').innerText());
// ③ 読み取り
mode = 'ok'; await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 });
const last = posts[posts.length - 1].body;
r.request_shape = last.kind === 'careplan' && last.messages[0].content[0].type === 'document' && last.messages[0].content[0].source.media_type === 'application/pdf' && last.output_config.format.type === 'json_schema' && !!last.system && posts[posts.length - 1].tok !== undefined;
r.tables = /第1表・第2表・第3表/.test(await page.getByTestId('tk-ai-tables').innerText());
const wt = await page.getByTestId('tk-ai-warns').innerText();
r.warn_carelevel = /介護度が違います/.test(wt) && /要介護5/.test(wt) && /要介護2/.test(wt);
r.warn_days = /利用する曜日が違います/.test(wt) && /月・木/.test(wt) && /月・金/.test(wt);
r.unsure = /第3表の時間帯/.test(await page.getByTestId('tk-ai-unsure').innerText());
r.no_cpdiff_first = (await page.getByTestId('tk-ai-cpdiff').count()) === 0;
r.usage = /9,123/.test(await page.getByTestId('tk-ai-usage').innerText());
const on = async (k) => (await page.getByTestId(`tk-ai-row-${k}`).getAttribute('data-on')) === '1';
r.rows = (await page.locator('[data-testid^="tk-ai-row-"]').count()) === 11;
r.ref_shown = /近所のスーパーまで歩いて行ける/.test(await page.getByTestId('tk-ai-ref-longGoal').innerText());
r.empty_checked = await on('longGoal') && await on('longSetDate') && await on('services.0') && await on('iryoRisk');
// ④ 目標の候補: 2 つ目の案・ケアプランの文のまま(そのまま入れた知らせ)
// ★ trial762: 目標の候補は押すたびに 1 行ずつ足す / 外す → ほかの行を外してから選ぶ
const pickOnly = async (key, idx) => { const bs = page.locator(`[data-testid^="tk-ai-opt-${key}-"]`); const n = await bs.count();
  for (let j = 0; j < n; j++) { if (j === idx) continue; if ((await bs.nth(j).getAttribute('aria-pressed')) === 'true') { await bs.nth(j).click(); await page.waitForTimeout(120); } }
  const b = page.getByTestId(`tk-ai-opt-${key}-${idx}`); if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click(); };
await pickOnly('longGoal', 1); await page.waitForTimeout(150);
r.opt_pick = (await page.getByTestId('tk-ai-text-longGoal').inputValue()) === '下肢の運動を続け、買い物に行ける力を保つ';
await pickOnly('shortGoal', 1); await page.waitForTimeout(150);
r.asis_note = (await page.getByTestId('tk-ai-asis-shortGoal').count()) === 1 && (await page.getByTestId('tk-ai-text-shortGoal').inputValue()) === '杖で 100m 歩ける';
// ⑤ 枠に入らない文はチェックできない(切らない)
await page.getByTestId('tk-ai-text-iryoRisk').fill('あ'.repeat(200)); await page.waitForTimeout(200);
r.over_blocks = (await page.getByTestId('tk-ai-over-iryoRisk').count()) === 1 && !(await on('iryoRisk')) && await page.getByTestId('tk-ai-on-iryoRisk').isDisabled();
await page.getByTestId('tk-ai-text-iryoRisk').fill('持病があり、転倒に注意する。'); await page.waitForTimeout(200);
r.over_cleared = (await page.getByTestId('tk-ai-over-iryoRisk').count()) === 0 && !(await page.getByTestId('tk-ai-on-iryoRisk').isDisabled()) && !(await on('iryoRisk'));
// ⑥ 1 つ外して入れる(家族の希望は入れない)
await page.getByTestId('tk-ai-all').click(); await page.waitForTimeout(150);
r.all_checked = await on('iryoRisk') && await on('kazokuKibou');
await page.getByTestId('tk-ai-on-kazokuKibou').click(); await page.waitForTimeout(150);
await page.getByTestId('tk-ai-apply').click(); await page.waitForTimeout(600);
r.dialog_closed = (await page.getByTestId('tk-ai').count()) === 0;
r.banner = (await page.getByTestId('tk-ai-banner').count()) === 1 && /10 欄/.test(await page.getByTestId('tk-ai-banner').innerText());
const formText = await page.evaluate(() => [...document.querySelectorAll('textarea, input')].map(e => e.value).join('\n'));
r.form_filled = /下肢の運動を続け、買い物に行ける力を保つ/.test(formText) && /杖で 100m 歩ける/.test(formText) && /令和8年12月1日/.test(formText) && /令和9年2月28日/.test(formText) && /下肢の筋力運動と歩行練習/.test(formText) && /見守りでの入浴/.test(formText) && /持病があり、転倒に注意する。/.test(formText) && /自分の足で買い物に行きたい。/.test(formText);
r.unpicked_not_written = !/転ばずに過ごしてほしい。/.test(formText);
// ⑦ 確かめるまで進めない(一時保存はできる)
dialogs.length = 0; await page.locator('button:visible', { hasText: /^保存して閉じる$/ }).first().click(); await page.waitForTimeout(500);
r.close_blocked = dialogs.some(m => /まだ確かめていません/.test(m)) && (await page.getByTestId('tk-ai-banner').count()) === 1;
dialogs.length = 0; await page.locator('button:visible', { hasText: /^ダウンロード$/ }).first().click(); await page.waitForTimeout(500);
r.download_blocked = dialogs.some(m => /まだ確かめていません/.test(m));
await page.locator('button:visible', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(900);
{ const x = (await rec())[0]; r.draft_saved = !!x && x.draft === true && !!x.aiDraft && x.aiDraft.checked === null && x.aiDraft.keys.length === 10 && x.longGoal === '下肢の運動を続け、買い物に行ける力を保つ' && x.services[1].content === '見守りでの入浴' && x.cpRead.rows[0].shortGoal === '杖で 100m 歩ける' && x.cpRead.days.join('') === '月木'; }
await page.getByTestId('tk-ai-confirm').click(); await page.waitForTimeout(300);
r.confirmed = (await page.getByTestId('tk-ai-banner').count()) === 0 && (await page.getByTestId('tk-ai-checked').count()) === 1;
dialogs.length = 0; await page.locator('button:visible', { hasText: /^保存して閉じる$/ }).first().click(); await page.waitForTimeout(1200);
{ const x = (await rec())[0]; r.final_saved = !dialogs.some(m => /まだ確かめていません/.test(m)) && !!x && x.draft === false && !!(x.aiDraft && x.aiDraft.checked && x.aiDraft.checked.at); }
// ⑧ 再読み込みのあとも残る
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
{ const x = (await rec())[0]; r.after_reload = !!x && x.longGoal === '下肢の運動を続け、買い物に行ける力を保つ' && !!x.cpRead && !!x.aiDraft.checked; }
// ⑨ 次の計画書(複製): AI の印は写さない・前回のケアプランとの違いが出る
await page.locator('button:visible', { hasText: /複製/ }).first().click(); await page.waitForTimeout(800);
r.dup_no_banner = (await page.getByTestId('tk-ai-banner').count()) === 0 && (await page.getByTestId('tk-ai-checked').count()) === 0 && (await page.getByTestId('tk-ai-open').count()) === 1;
mode = 'changed'; await page.getByTestId('tk-ai-open').click(); await page.waitForTimeout(300);
await page.getByTestId('tk-ai-file').setInputFiles(pdf); await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 });
const dt = (await page.getByTestId('tk-ai-cpdiff').count()) ? await page.getByTestId('tk-ai-cpdiff').innerText() : '';
r.cpdiff = /3 か所/.test(dt) && /短期目標/.test(dt) && /杖で 100m 歩ける → 杖で 200m 歩ける/.test(dt) && /頻度/.test(dt) && /月・木 → 月・水・木/.test(dt);
r.filled_unchecked = !(await on('longGoal')) && /下肢の運動を続け/.test(await page.getByTestId('tk-ai-cur-longGoal').innerText());
await page.screenshot({ path: '/tmp/chk_1211cpai_result.png', fullPage: true }).catch(() => {});
await page.getByTestId('tk-ai-close').click(); await page.waitForTimeout(300);
r.close_keeps_form = (await page.getByTestId('tk-ai').count()) === 0 && (await page.getByTestId('tk-ai-banner').count()) === 0;
console.log(r, Object.values(r).every(Boolean) ? 'PASS' : 'FAIL'); await b.close(); process.exit(Object.values(r).every(Boolean) ? 0 : 1);
