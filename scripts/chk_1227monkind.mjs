// 2026-12-27 trial836(本部「モニタリングでも レッグプレスやレッグエクステンションより、下肢筋力を中心に運動した の方が伝わる」)
//   AI は /api/ai-draft を差し替えて、渡す文だけを確かめる(本物の AI は呼ばない)。時計は 2026-12-24。
//   1 渡す文に「運動の種類」の行: 下肢の筋力（②ﾚｯｸﾞP、⑤ﾚｯｸﾞE、ボール挟み）／持久力（①ﾊﾞｲｸ）・温浴は入らない
//   2 量の変化に 種類の言葉: 持久力（①ﾊﾞｲｸ）: 3分→5分
//   3 書き方の決まり(器具や種目の名前ではなく 種類の言葉で)
//   4 お店が種類を決め直すと そのとおりになる(⑤ﾚｯｸﾞE = 体幹・①ﾊﾞｲｸ = 種類なし)
//   実行: node chk/chk_1227monkind.mjs 4175   (--dump で渡す文の運動のところを表示)
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175'; const DUMP = process.argv.includes('--dump');
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-24T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  sent.push(JSON.parse(route.request().postData() || '{}'));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ s1: { sel: '実施できた', text: '検査の文1。' }, goal: { sel: '', text: '検査の文2。' }, s2: { sel: '', text: '検査の文3。' }, s3: { sel: '変化なし', text: '検査の文4。' }, s4: { sel: '', text: '検査の文5。' }, check: [] }) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = (kinds) => page.evaluate((kinds) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== '2026年12月');
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[12]/.test(String((h && (h.date || h)) || '')));
  const A = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate)[0]; if (!A) return null;
  A.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; A.scheduleHistory = []; A.scheduleChangeHistory = []; A.pauseHistory = []; A.startDate = '2025-01-01'; delete A.endDate;
  d.systemSettings.exerciseItems = [{ id: 'u1', name: '①ﾊﾞｲｸ', type: 'text', defaultUnit: '分' }, { id: 'u2', name: '②ﾚｯｸﾞP', type: 'text', defaultUnit: 'kg' }, { id: 'u5', name: '⑤ﾚｯｸﾞE', type: 'text', defaultUnit: 'kg' }, { id: 'on', name: '温浴', type: 'text', defaultUnit: '分' }, { id: 'ind_s1', name: '個別運動①', type: 'individual' }];
  d.systemSettings.exerciseItemsHistory = []; d.systemSettings.individualExerciseItems = [{ id: 'ie_ball', name: 'ボール挟み', defaultUnit: '回' }];
  if (kinds) d.systemSettings.exerciseKinds = kinds; else delete d.systemSettings.exerciseKinds;
  d.ticketRecords = (d.ticketRecords || []).filter(t => t.patientId !== A.id); d.fitnessRecords = (d.fitnessRecords || []).filter(t => t.patientId !== A.id);
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) delete d.monthlyShifts[k][A.id]; });
  let n = 0; const mk = (m, day, ex) => ({ id: 'chk_monkind_' + (n++), patientId: A.id, date: `${m}月${day}日`, year: Y, status: '出席', bpUpSt: '118', bpDnSt: '72', plSt: '76', temp: '36.4', kibunArrival: 'good', exercises: ex });
  const nov = { u1: '3分', u2: '20kg', on: '10分' }; const dec = { u1: '5分', u2: '20kg', u5: '10kg', on: '10分', ind_s1: { itemId: 'ie_ball', value: '20回' } };
  d.ticketRecords.push(mk(11, 17, nov), mk(11, 20, nov), mk(12, 1, dec), mk(12, 4, dec), mk(12, 8, dec));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { name: A.name, id: A.id };
}, kinds || null);
const open = async () => { await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym: '2026-12', filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ai = async (nm) => { const row = page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first(); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(200);
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3000);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptOf = (x) => String((((x || {}).messages || [])[0] || {}).content || '');
const exPart = (t) => t.split('\n').filter(l => /^(取り組んだ運動メニュー|運動の種類|運動メニューの変化)/.test(l)).join('\n');
{ const info = await seed(null); if (!info) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
  await open(); const went = await ai(info.name); const t = promptOf(sent[sent.length - 1]);
  if (DUMP) console.log(exPart(t));
  R(went && sent.length >= 1, 'AI の下書きを呼べた(渡す文を受け取った)', sent.length);
  R(/運動の種類（[^）]*）: 下肢の筋力（②ﾚｯｸﾞP、⑤ﾚｯｸﾞE、ボール挟み）／持久力（①ﾊﾞｲｸ）\n/.test(t), '1 「運動の種類」の行: 下肢の筋力（②ﾚｯｸﾞP、⑤ﾚｯｸﾞE、ボール挟み）／持久力（①ﾊﾞｲｸ）', (t.split('\n').find(l => /^運動の種類/.test(l)) || '').slice(-60));
  R(!/運動の種類（[^\n]*温浴/.test(t) && /取り組んだ運動メニュー: [^\n]*温浴/.test(t), '1 温浴は 種類のまとめに入らない(取り組んだ運動メニューには 今までどおり出る)');
  R(/量の様子\(当月の通所ごとの値を 日付順に見たもの\): 持久力（①ﾊﾞｲｸ）: 前月は3分／今月は/.test(t) /* trial845: 最後の値どうしではなく 月の中の推移を渡す */, '2 量の様子に 種類の言葉: 持久力（①ﾊﾞｲｸ）: 前月は3分／今月は…', (t.split('\n').find(l => /^運動メニューの変化/.test(l)) || '').slice(0, 120));
  R(/■ 運動の書き方/.test(t) && /器具や種目の名前（レッグプレス、バイク など）ではなく/.test(t) && /かっこで名前を添えることもしない/.test(t) && /下肢の筋力を中心に運動に取り組まれました/.test(t), '3 書き方の決まり(種類の言葉で・器具や種目の名前は書かない・trial840 で 指示を組み直し)'); }
{ const info = await seed({ u5: 'trunk', u1: 'none' }); const n0 = sent.length;
  await open(); await ai(info.name); const t = promptOf(sent[sent.length - 1]);
  if (DUMP) console.log(exPart(t));
  R(sent.length > n0 && /: 下肢の筋力（②ﾚｯｸﾞP、ボール挟み）／体幹（⑤ﾚｯｸﾞE）\n/.test(t) && !/持久力（①ﾊﾞｲｸ）/.test(t) && /[;；(): ]①ﾊﾞｲｸ: 前月は3分／今月は/.test(t) /* trial845 */, '4 お店が決め直した種類のとおり(⑤ﾚｯｸﾞE = 体幹・①ﾊﾞｲｸ = 種類なし → 名前のまま)', (t.split('\n').find(l => /^運動の種類/.test(l)) || '').slice(-50)); }
await b.close();
console.log(ng === 0 ? `ALL PASS ${ok}` : `FAIL ${ng} / ${ok + ng}`); process.exit(ng ? 1 : 0);
