// 2026-12-24 trial816(本部「AI は時間がかかるので、ほかの画面へ行っても続けてほしい。終わったら知らせてほしい」)
//   A モニタリングの AI 下書き: 始める → 別の画面へ → 右下に進み具合 → 途中で届いた ほかの変更は消えない → 終わると知らせ → 「開く」で その月のモニタリングへ
//   B その画面を開いたまま終わったときは 今までどおり(知らせは残らない・保存の知らせが出る)
//   C 別の画面から「中止」→ できたところまで保存  D できなかったとき → オレンジの知らせに 理由
//   E 前の計画書の取り込み: 読み取り中に閉じる → 続く → 知らせ →「開く」で 結果の確かめが出る → 登録できる
//   F ケアプランの読み取り: 読み取り中に閉じる(前は 閉じられなかった)→ 続く → 知らせ →「開く」で 結果が出る
//   G スマホ幅: 知らせは下のバーの上・ボタンは 44px 以上・黒の塗りと赤を使わない
//   (AI の返事は 検査の中で決めた中身に差しかえる。本物の AI は呼ばない)   実行: node chk/chk_1224t816.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv.find(a => /^\d{4}$/.test(a)) || '4175'); })();
let ok = 0, ng = 0; const R = (c, label, extra) => { if (c) { ok++; console.log('ok   ' + label); } else { ng++; console.log('NG   ' + label + (extra !== undefined ? ' ' + JSON.stringify(extra).slice(0, 300) : '')); } };
const b = await chromium.launch();
const now = new Date(); const Y = now.getFullYear(), M = now.getMonth() + 1; const ym = `${Y}-${String(M).padStart(2, '0')}`; const per = `${Y}年${M}月`;
const MON = { s1: { sel: '', text: '検査の文1' }, goal: { sel: '', text: '検査の文2' }, s2: { sel: '', text: '検査の文3' }, s3: { sel: '', text: '検査の文4' }, s4: { sel: '', text: '検査の文5' } };
const newPage = async (vp, ai) => { const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: !!(vp && vp.width < 768) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { ng++; console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.route('**/api/ai-draft', async (route) => { if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) }); return ai(route); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page }; };
const reopen = async (page, view, pid) => { await page.evaluate(([v, pid, ym]) => { localStorage.setItem('tsumugiSidebarOpen', '1'); if (v === 'monitoring') sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym, filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })); }, [view, pid, ym]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
// 見本の方 n 名に 今月の出席を入れて、モニタリングの一覧で選べるようにする(今月のモニタリングは空にしておく)
const seedMon = (page, n) => page.evaluate(([Y, M, per, n]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const today = new Date().getDate();
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== per); d.ticketRecords = (d.ticketRecords || []).filter(t => !/^chk_t816/.test(String(t.id)));
  d.systemSettings = d.systemSettings || {}; d.systemSettings.aiUsage = {};
  const baseDays = (p) => { const sc = p.scheduleAmPm || []; const out = []; for (let i = 1; i <= today; i++) { const v = sc[new Date(Y, M - 1, i).getDay()]; if (v === 'AM' || v === 'PM' || v === '1日') out.push(i); } return out; };
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate && !(x.scheduleChangeHistory || []).length && baseDays(x).length >= 2).slice(0, n);
  ps.forEach((p, k) => baseDays(p).slice(0, 2).forEach((day, i) => d.ticketRecords.push({ id: `chk_t816_${k}_${i}`, patientId: p.id, date: `${M}月${day}日`, year: Y, status: '出席', bpUpSt: '118', bpDnSt: '72', plSt: '78', temp: '36.4', kibunArrival: 'good' })));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return ps.map(p => ({ id: p.id, name: p.name })); }, [Y, M, per, n]);
const monState = (page) => page.evaluate(([per, Y, M]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rs = (d.monitoringRecords || []).filter(x => x.period === per);
  return { ai: rs.filter(x => JSON.stringify(x.sheet || {}).includes('検査の文')).length, conf: rs.filter(x => x.confirmed).length, usage: Object.values((d.systemSettings && d.systemSettings.aiUsage) || {}).reduce((a, v) => a + Number(v || 0), 0), tokki: (d.ticketRecords || []).filter(t => /^chk_t816/.test(String(t.id)) && t.tokki === '途中で届いた特記').length }; }, [per, Y, M]);
const pick = async (page, names) => { for (const nm of names) { await page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first().locator('input[type="checkbox"]').first().check(); } await page.waitForTimeout(200); };
const startAi = async (page) => { await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400); const dlg = await page.locator('button', { hasText: /^OK$/ }).last().locator('xpath=ancestor::div[2]').innerText().catch(() => ''); await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(300); return dlg; };
const goCal = async (page) => { await page.locator('button:visible').filter({ hasText: /^カレンダー$/ }).first().click(); await page.waitForTimeout(800); };
const job = (page) => page.getByTestId('bg-job');
const waitSt = (page, st, ms) => page.locator(`[data-testid="bg-job"][data-st="${st}"]`).first().waitFor({ timeout: ms || 30000 }).then(() => true).catch(() => false);

// ---------- A・B・C・D モニタリング
{
  let delay = 1500, fail = false, calls = 0;
  const { ctx, page } = await newPage(null, async (route) => { calls++; await new Promise(r => setTimeout(r, delay)); if (fail) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: '検査の失敗' } }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(MON) }] }) }); });
  const ps = await seedMon(page, 5); await reopen(page, 'monitoring');
  R(ps.length === 5 && (await page.locator('.tsu-mon-table tbody tr input[type="checkbox"]').count()) >= 5, 'A 準備: 見本の方 5 名が 一覧で選べる', ps.length);
  await pick(page, ps.slice(0, 4).map(p => p.name)); const dlg = await startAi(page);
  R(/ほかの画面へ行っても、作成は続きます/.test(dlg), 'A 始める前の確かめに「ほかの画面へ行っても続く」', dlg.slice(0, 120));
  R(await waitSt(page, 'run', 4000) && /モニタリング（\d+月分）の AI 下書き \d \/ 4 名/.test(await page.getByTestId('bg-job-line').first().innerText()), 'A 右下に進み具合(0 / 4 名)', await page.getByTestId('bg-job-line').first().innerText().catch(() => ''));
  await goCal(page);
  R((await page.locator('.tsu-mon-table').count()) === 0 && (await job(page).count()) === 1 && (await job(page).first().getAttribute('data-st')) === 'run', 'A 別の画面(カレンダー)へ行っても 進み具合が出ている');
  // 途中で ほかの端末から届いた変更(提供記録の特記)→ 終わったあとも残る
  await page.evaluate(() => window.__tsumugiE2E.applyRemoteRecords([{ id: 'chk_t816_4_0', tokki: '途中で届いた特記' }])); await page.waitForTimeout(300);
  const mid = await page.getByTestId('bg-job-line').first().innerText().catch(() => '');
  R(await waitSt(page, 'done', 20000), 'A 別の画面にいるあいだに 終わる', mid);
  const lineA = await page.getByTestId('bg-job-line').first().innerText().catch(() => ''); const msgA = await page.getByTestId('bg-job-msg').first().innerText().catch(() => '');
  R(/AI 下書きが終わりました/.test(lineA) && /4 名分を作成して保存しました/.test(msgA), 'A 終わると 知らせ(「終わりました」「4 名分を作成して保存」)', [lineA, msgA]);
  await page.waitForTimeout(1200); let st = await monState(page);
  R(st.ai === 4 && st.usage === 4 && st.conf === 0, 'A 4 名分が保存されている(未確定・AI の回数 +4)', st);
  R(st.tokki === 1, 'A 作成のあいだに届いた ほかの変更(特記)は 消えていない', st);
  R(calls === 4, 'A AI に送ったのは 4 回', calls);
  await page.waitForTimeout(9000); R((await job(page).count()) === 1, 'A 別の画面にいるときの知らせは 閉じるまで残る');
  await page.getByTestId('bg-job-open').first().click(); await page.waitForTimeout(1500);
  R((await page.locator('.tsu-mon-table').count()) > 0 && (await job(page).count()) === 0 && (await page.evaluate((nm) => [...document.querySelectorAll('.tsu-mon-table tbody tr')].some(r => (r.innerText || '').includes(nm) && (/検査の文1/.test(r.innerText) || [...r.querySelectorAll('textarea, input')].some(e => /検査の文1/.test(e.value || '')))), ps[0].name)), 'A 「開く」で モニタリングの画面へ(知らせは消える・下書きが出ている)', [await page.locator('.tsu-mon-table').count(), await job(page).count()]);
  // B 開いたまま
  calls = 0; delay = 700; await pick(page, [ps[4].name]); await startAi(page);
  R(await waitSt(page, 'run', 3000) && /（作業中）/.test(await page.getByTestId('bg-job-line').first().innerText()), 'B 1 名だけのときは「（作業中）」(中止のボタンは出さない)', await page.getByTestId('bg-job-stop').count());
  await page.getByTestId('save-toast').filter({ hasText: '1名のモニタリング表を作成・保存しました' }).waitFor({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600); st = await monState(page);
  R(st.ai === 5 && (await job(page).count()) === 0, 'B その画面を開いたまま終わったときは 知らせを残さない(保存の知らせだけ)', [st, await job(page).count()]);
  // C 中止
  await seedMon(page, 5); await reopen(page, 'monitoring'); calls = 0; delay = 1500;
  await pick(page, ps.slice(0, 4).map(p => p.name)); await startAi(page); await waitSt(page, 'run', 4000); await goCal(page);
  await page.waitForTimeout(1800); await page.getByTestId('bg-job-stop').first().click();
  R(await waitSt(page, 'stop', 15000) && /中止しました/.test(await page.getByTestId('bg-job-line').first().innerText()), 'C 別の画面から「中止」→「中止しました」');
  await page.waitForTimeout(1000); st = await monState(page);
  R(st.ai >= 1 && st.ai < 4 && calls < 4 && st.usage === st.ai, 'C できたところまで保存(残りは AI に送らない)', [st, calls]);
  R((await page.getByTestId('bg-job-open').count()) === 0, 'C 中止の知らせに「開く」は出さない');
  await page.getByTestId('bg-job-close').first().click(); await page.waitForTimeout(200); R((await job(page).count()) === 0, 'C 「閉じる」で消える');
  // D 失敗
  await seedMon(page, 5); await reopen(page, 'monitoring'); fail = true; delay = 600;
  await pick(page, ps.slice(0, 2).map(p => p.name)); await startAi(page); await waitSt(page, 'run', 4000); await goCal(page);
  R(await waitSt(page, 'error', 15000), 'D 全員できなかったときは「できませんでした」');
  const errs = await page.getByTestId('bg-job-errs').first().innerText().catch(() => '');
  R(/検査の失敗/.test(errs) && errs.includes(ps[0].name), 'D 知らせに できなかった方と理由', errs.slice(0, 120));
  const bc = await job(page).first().evaluate(e => getComputedStyle(e).borderTopColor);
  R(/234, 88, 12/.test(bc), 'D できなかった知らせは オレンジの枠(赤は使わない)', bc);
  st = await monState(page); R(st.ai === 0 && st.usage === 0, 'D 何も保存しない・AI の回数も増えない', st);
  await ctx.close();
}
// ---------- E 前の計画書の取り込み
{
  const AI = { isPlan: 'yes', docTitle: '通所介護計画書', readable: 'good', planType: 'kaigo', careLevel: '要介護2', createdDate: '2026-06-15', prevDate: '', firstDate: '2025-06-01', author: '見本 相談', authorJob: '生活相談員', cpOffice: '', cpAuthor: '', ninteiFrom: '', ninteiTo: '',
    honninKibou: '歩いて買い物に行きたい', kazokuKibou: '', keii: '', shakaiSanka: '', kyotakuKankyo: '', kenkoJotai: '', iryoRisk: '', longGoal: '転ばずに自宅の中を安全に歩ける', longSetDate: '2026-06-15', longDueDate: '2026-12-31', longAchieve: '',
    shortGoal: '椅子から手を使わずに立ち上がれる', shortSetDate: '', shortDueDate: '', shortAchieve: '', services: [{ content: '下肢の筋力運動', from: '', to: '', jisshi: '実施', tassei: '', effect: '' }], tokki: '', soukatsu: '', saihyokaDate: '', setsumeiDate: '', setsumeisha: '', unsure: [] };
  let delay = 3000, calls = 0;
  const { ctx, page } = await newPage(null, async (route) => { calls++; await new Promise(r => setTimeout(r, delay));
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(AI) }], stop_reason: 'end_turn', model: 'claude-sonnet-5-5', usage: { input_tokens: 100, output_tokens: 50 } }) }); });
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && /要介護/.test(x.careLevel || '')); p.careLevel = '要介護2';
    d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true };
    d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id), { id: 'tk_chk_now', patientId: p.id, planType: 'kaigo', services: [], flow: [], createdAt: 2, createdDate: '令和8年12月1日', author: '見本 相談', longGoal: '今の目標' }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await reopen(page, 'tsusho_keikaku', pid);
  const PDF = Buffer.from('%PDF-1.4\n% kensa t816 import\n');
  await page.getByTestId('tk-import-open').click(); await page.getByTestId('tk-import').waitFor({ timeout: 5000 });
  await page.getByTestId('tk-import-input').setInputFiles({ name: '前の計画書.pdf', mimeType: 'application/pdf', buffer: PDF }); await page.waitForTimeout(300);
  await page.getByTestId('tk-import-run').click(); await page.getByTestId('tk-import-reading').waitFor({ timeout: 4000 });
  R(/閉じて ほかの作業をしても、読み取りは続きます/.test(await page.getByTestId('tk-import-reading').innerText()), 'E 読み取り中の文に「閉じても続く」');
  await page.getByTestId('tk-import-close').click(); await page.waitForTimeout(300);
  R((await page.getByTestId('tk-import').count()) === 0 && (await job(page).count()) === 1 && /前の計画書の読み取り（作業中）/.test(await page.getByTestId('bg-job-line').first().innerText()), 'E 読み取り中に閉じる → 右下に「前の計画書の読み取り（作業中）」');
  // 読み取り中に もう一度開くと「読み取っています」(二重に始めない)
  await page.getByTestId('tk-import-open').click(); await page.waitForTimeout(400);
  R((await page.getByTestId('tk-import-reading').count()) === 1 && calls === 1, 'E 読み取り中に 開き直すと「読み取っています」(AI には 1 回だけ)', calls);
  await page.getByTestId('tk-import-close').click(); await goCal(page);
  R(await waitSt(page, 'done', 15000) && /まだ登録していません/.test(await page.getByTestId('bg-job-msg').first().innerText()), 'E 別の画面にいるあいだに終わる →「読み取りました。まだ登録していません」');
  await page.getByTestId('bg-job-open').first().click(); await page.getByTestId('tk-import-rows').waitFor({ timeout: 8000 }).catch(() => {});
  const rowsTxt = await page.getByTestId('tk-import-rows').innerText().catch(() => '');
  R(/令和8年6月15日/.test(rowsTxt) && /転ばずに自宅の中を安全に歩ける/.test(rowsTxt) && (await job(page).count()) === 0, 'E 「開く」で 計画書の画面に移り、読み取った結果の確かめが出る(知らせは消える)', rowsTxt.slice(0, 80));
  await page.getByTestId('tk-import-save').click(); await page.waitForTimeout(1500);
  const saved = await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.tsushoKeikakuRecords || []).filter(x => x.patientId === pid && x.longGoal === '転ばずに自宅の中を安全に歩ける' && x.aiDraft).length; }, pid);
  R(saved === 1 && calls === 1, 'E そのまま登録できる(前回分として 1 件・AI は 1 回だけ)', [saved, calls]);
  await ctx.close();
}
// ---------- F ケアプランの読み取り
{
  const SAMPLE = { tables: ['第1表', '第2表', '第3表'], readable: 'good', planDate: '2026-12-01', careLevel: '要介護2', ninteiFrom: '2026-06-01', ninteiTo: '2027-05-31', honninIkou: '自分の足で買い物に行きたい。', kazokuIkou: '転ばずに過ごしてほしい。', hoshin: '下肢の力を保ち、転倒を防ぐ。', shinsakaiIken: '',
    dayRows: [{ needs: '歩行が不安定', longGoal: '近所のスーパーまで歩いて行ける', longFrom: '2026-12-01', longTo: '2027-05-31', shortGoal: '杖で 100m 歩ける', shortFrom: '2026-12-01', shortTo: '2027-02-28', serviceContent: '機能訓練・入浴', serviceType: '地域密着型通所介護', provider: '見本デイ', frequency: '週2回', periodFrom: '2026-12-01', periodTo: '2027-05-31' }],
    otherServices: [], weekly: { days: ['月', '木'], timeFrom: '09:00', timeTo: '12:15' }, draft: { honninKibou: '自分の足で買い物に行きたい。', kazokuKibou: '転ばずに過ごしてほしい。', longGoalOptions: ['デイで歩く練習を続け屋外を杖で歩ける'], shortGoalOptions: ['杖を使い 100m を休まず歩ける'], services: [{ content: '下肢の筋力運動と歩行練習', from: '2026-12-01', to: '2027-05-31' }], ryuiten: '転倒に注意。' }, unsure: [] };
  let calls = 0;
  const { ctx, page } = await newPage(null, async (route) => { calls++; await new Promise(r => setTimeout(r, 3000));
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', usage: { input_tokens: 9000, output_tokens: 1500 }, content: [{ type: 'text', text: JSON.stringify(SAMPLE) }] }) }); });
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中' && /要介護/.test(x.careLevel || '')); p.careLevel = '要介護2';
    d.systemSettings = d.systemSettings || {}; d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true }; d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id);
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await reopen(page, 'tsusho_keikaku', pid);
  const nb = async () => { if (await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return page.locator('button', { hasText: '＋ 新規作成' }).first(); };
  await (await nb()).click(); await page.waitForTimeout(700);
  await page.getByTestId('tk-ai-open').click(); await page.waitForTimeout(500);
  await page.getByTestId('tk-ai-file').setInputFiles({ name: 'ケアプラン.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% kensa t816 cpread\n') }); await page.waitForTimeout(300);
  await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-reading').waitFor({ timeout: 4000 });
  R(/ほかの作業をしても、読み取りは続きます/.test(await page.getByTestId('tk-ai-reading').innerText()) && !(await page.getByTestId('tk-ai-close').isDisabled()), 'F 読み取り中も「閉じる」が押せる(前は 押せなかった)');
  await page.getByTestId('tk-ai-close').click(); await page.waitForTimeout(300);
  R((await page.getByTestId('tk-ai').count()) === 0 && /ケアプランの読み取り（作業中）/.test(await page.getByTestId('bg-job-line').first().innerText().catch(() => '')), 'F 閉じると 右下に「ケアプランの読み取り（作業中）」・計画書の入力は続けられる');
  R(await waitSt(page, 'done', 15000) && /ケアプランを読み取りました/.test(await page.getByTestId('bg-job-msg').first().innerText()), 'F 終わると 知らせ');
  await page.getByTestId('bg-job-open').first().click(); await page.getByTestId('tk-ai-result').waitFor({ timeout: 8000 }).catch(() => {});
  R((await page.getByTestId('tk-ai-result').count()) === 1 && (await page.getByTestId('tk-ai-row-honninKibou').count()) === 1 && (await job(page).count()) === 0 && calls === 1, 'F 「開く」で 読み取った結果が出る(AI は 1 回だけ・知らせは消える)', calls);
  await ctx.close();
}
// ---------- G スマホ幅
{
  const { ctx, page } = await newPage({ width: 390, height: 844 }, async (route) => { await new Promise(r => setTimeout(r, 1200)); return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: '検査の失敗' } }) }); });
  const ps = await seedMon(page, 3); await reopen(page, 'monitoring');
  const made = await page.evaluate(() => !!document.querySelector('[data-testid="mon-fold-ai"]'));
  if (made) { await page.evaluate(() => { const c = [...document.querySelectorAll('.tsu-mon-table tbody tr input[type="checkbox"]')].slice(0, 2); c.forEach(x => x.click()); }); await page.waitForTimeout(300);
    await page.getByTestId('mon-fold-ai').click(); await page.waitForTimeout(400); await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(300);
    // 下のバーから 別の画面へ(スマホ)
    const navs = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent && e.getBoundingClientRect().top > window.innerHeight - 90).map(e => (e.innerText || '').trim().replace(/\s+/g, ' ')));
    const tab = page.locator('button:visible').filter({ hasText: /^(ホーム|カレンダー|送迎表|送迎)$/ }).last(); if (await tab.count()) await tab.click().catch(() => {}); else console.log('     (下のバー)', JSON.stringify(navs)); await page.waitForTimeout(500); }
  const done = made && await waitSt(page, 'error', 15000);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {});
  if (done) { const g = await page.evaluate(() => { const d = document.querySelector('[data-testid="bg-dock"]'); const r = d.getBoundingClientRect(); const bs = [...d.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height));
      const cols = [...d.querySelectorAll('*')].flatMap(e => { const c = getComputedStyle(e); return [c.backgroundColor, c.color, c.borderTopColor]; }); const rgb = (c) => (c.match(/\d+(\.\d+)?/g) || []).map(Number);
      const bad = cols.filter(c => { const [r0, g0, b0, a] = rgb(c); if (a !== undefined && a < 0.9) return false; return (r0 > 200 && g0 < 80 && b0 < 80 && Math.abs(g0 - b0) < 30 && b0 >= 25); });
      const black = [...d.querySelectorAll('*')].filter(e => { const [r0, g0, b0, a] = rgb(getComputedStyle(e).backgroundColor); return (a === undefined || a > 0.9) && r0 < 60 && g0 < 60 && b0 < 60; }).length;
      return { bottom: Math.round(window.innerHeight - r.bottom), w: Math.round(r.width), bs, bad: bad.length, black }; });
    R(g.bottom >= 60 && g.w >= 360 && g.bs.every(h => h >= 44) && g.bad === 0 && g.black === 0, 'G スマホ幅: 知らせは下のバーの上・横いっぱい・ボタン 44px 以上・赤と黒の塗りなし', g); }
  else R(false, 'G スマホ幅で 知らせが出る', { made });
  await ctx.close();
}
await b.close();
console.log(`結果: ok ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
