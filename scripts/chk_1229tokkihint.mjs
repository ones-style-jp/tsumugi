// 2026-12-29 trial855 本部「特記の欄に その方の目標と前回の特記を 薄く出しておく。入力すれば そちらになる」「しばらく特記がない方に印」
//   H 提供記録入力の特記の欄: 空のとき 薄い字で「前回（月/日）: …」「目標: …」・どちらも無い方は 今までの薄い字(130 字)・打つと 打った字だけが記録に入る
//   G 印「特記 N 週なし」: 最後の特記から 14 日以上・1 回も無い方は はじめて来た日から・最近書いた方には出ない・打つと消える・欠席の方には出ない
//   実行: node chk/chk_1229tokkihint.mjs [port]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 500) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const dialogs = []; const K = 'daycareAppData_v3';
const newPage = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ld = (page) => page.evaluate((K) => JSON.parse(localStorage.getItem(K)), K);
const NOW = new Date(); const ago = (n) => { const d = new Date(NOW); d.setDate(d.getDate() - n); return d; };
const md = (d) => `${d.getMonth() + 1}月${d.getDate()}日`; const sl = (d) => `${d.getMonth() + 1}/${d.getDate()}`; const jp = (d) => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
{ const { ctx, page } = await newPage();
  const P = await page.evaluate(([K, recs, cd]) => { const d = JSON.parse(localStorage.getItem(K)); d.holidays = [];
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
    const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 4); const ids = ps.map(p => p.id);
    ps.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.startDate = '2026-01-01'; p.pauseHistory = []; });
    d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.includes(t.patientId)); d.monthlyShifts = d.monthlyShifts || {};
    const add = (i, r) => d.ticketRecords.push({ id: `chk_tk_${i}_${r.date}`, patientId: ids[i], name: ps[i].name, date: r.date, year: r.year, status: r.status, tokki: r.tokki, exercises: {} });
    recs.forEach(([i, r]) => add(i, r));
    ['tsushoKeikakuRecords', 'kinouKeikakuRecords', 'undoukiRecords'].forEach(k => { d[k] = (d[k] || []).filter(r => !ids.includes(r.patientId)); });
    d.tsushoKeikakuRecords.push({ id: 'tk_chk_h', patientId: ids[0], planType: 'kaigo', createdDate: cd, shortGoal: '一人で買い物に行く', createdAt: 9 });
    localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return ids; },
    [K, [[0, { date: md(ago(20)), year: ago(20).getFullYear(), status: '出席', tokki: '歩行は安定' }], [0, { date: md(ago(8)), year: ago(8).getFullYear(), status: '出席', tokki: '' }], [0, { date: md(ago(6)), year: ago(6).getFullYear(), status: '欠席', tokki: '体調不良（発熱）' }],
      [1, { date: md(ago(30)), year: ago(30).getFullYear(), status: '出席', tokki: '' }], [2, { date: md(ago(5)), year: ago(5).getFullYear(), status: '出席', tokki: '膝の痛みの訴えあり' }], [3, { date: md(ago(40)), year: ago(40).getFullYear(), status: '出席', tokki: '前の特記' }]], jp(ago(60))]);
  await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, t: Date.now(), ampm: 'AM' }))); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const ta = (pid) => page.locator(`tr[data-rv-pid="${pid}"] textarea[data-testid^="rv-tokki-"]`).first(); const gap = (pid) => page.locator(`tr[data-rv-pid="${pid}"] [data-testid^="rv-tokki-gap-"]`);
  R((await ta(P[0]).count()) === 1, 'H 行と特記の欄がある', await page.locator('tr[data-rv-pid]').count());
  const ph0 = await ta(P[0]).getAttribute('placeholder');
  R(ph0 === `前回（${sl(ago(20))}）: 歩行は安定\n目標: 一人で買い物に行く`, 'H 空の欄に 薄い字で 前回の特記(来た日の分・欠席の理由は入らない)と 目標', ph0);
  R((await ta(P[0]).inputValue()) === '', 'H 欄の中身は 空のまま(薄い字は 記録に入らない)');
  const ph1 = await ta(P[1]).getAttribute('placeholder'); R(/130 字/.test(ph1 || ''), 'H 前回の特記も目標も無い方は 今までの薄い字', ph1);
  const ph2 = await ta(P[2]).getAttribute('placeholder'); R(ph2 === `前回（${sl(ago(5))}）: 膝の痛みの訴えあり`, 'H 目標が無い方は 前回の特記だけ', ph2);
  R((await gap(P[0]).count()) === 1 && /特記\s*2週なし/.test((await gap(P[0]).innerText()).replace(/\n/g, '')), 'G 最後の特記から 20 日 →「特記 2週なし」', await gap(P[0]).innerText().catch(() => ''));
  R((await gap(P[1]).count()) === 1 && /4週なし/.test(await gap(P[1]).innerText()), 'G 特記が 1 回も無い方は はじめて来た日(30 日前)から →「4週なし」', await gap(P[1]).innerText().catch(() => ''));
  R((await gap(P[2]).count()) === 0, 'G 5 日前に書いた方には 出ない');
  R((await gap(P[3]).count()) === 1 && /5週なし/.test(await gap(P[3]).innerText()), 'G 40 日前 →「5週なし」');
  // 打つと 打った字だけが入る・印が消える
  await ta(P[0]).click(); await ta(P[0]).fill('立ち上がりが安定してきた'); await page.waitForTimeout(600);
  R((await ta(P[0]).inputValue()) === '立ち上がりが安定してきた' && (await gap(P[0]).count()) === 0, 'G 打つと 印は消える・欄には 打った字だけ');
  await page.waitForTimeout(3500);
  { const d = await ld(page); const t = (d.ticketRecords || []).filter(x => x.patientId === P[0] && x.date === md(NOW)); const all = JSON.stringify((d.ticketRecords || []).filter(x => P.includes(x.patientId) && x.date === md(NOW)).map(x => x.tokki || ''));
    R(!/前回（|目標:/.test(all), 'H 今日の記録に 薄い字の文は 入っていない', all.slice(0, 200));
    R(t.length === 0 || t[0].tokki === '立ち上がりが安定してきた', 'H 保存された特記は 打った字', t.map(x => x.tokki)); }
  // 消すと 薄い字と印が戻る
  await ta(P[0]).fill(''); await page.waitForTimeout(500);
  R((await ta(P[0]).getAttribute('placeholder')) === ph0 && (await gap(P[0]).count()) === 1, 'H 消すと 薄い字と印が戻る');
  // 欠席にした方には 出ない
  const sel = page.locator(`tr[data-rv-pid="${P[3]}"] select`).first(); await sel.selectOption('欠席'); await page.waitForTimeout(400);
  await page.getByTestId('rv-abs-from').selectOption('ご本人'); await page.getByTestId('rv-status-ok').click(); await page.waitForTimeout(900);
  R((await gap(P[3]).count()) === 0 && /欠席理由/.test((await ta(P[3]).getAttribute('placeholder')) || ''), 'G 欠席の方には 印も 前回の薄い字も 出ない', await ta(P[3]).getAttribute('placeholder'));
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/tokkihint.png`, fullPage: false });
  await ctx.close(); }
console.log(`\nOK ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
