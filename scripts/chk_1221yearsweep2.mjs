// 2026-12-21(本部「ほかの所にも 年またぎの不具合があれば 全部探して、年も付けるように」)その 2 と、同じ日の 2 件
//   ① 分析(個人): 1 月に 3 か月で開く → グラフと詳細記録が 12 月 → 1 月 の順(前は 1 月が先頭)
//   ② 1 月の時計で モニタリング・分析(稼働)・体力測定・連絡帳・提供記録入力 を開いても 画面が落ちない
//   ③ ホーム: 退所後の自動削除が 30 日以内の方に お知らせ(あと 7 日 / あと 20 日)・設定なしの方は出ない・押すと利用者マスタ(残りの日数つき)
//   ④ 提供記録入力: 介護整体の担当「ヘルプ」が 幅の狭い画面でも 1 行(折り返さない)
//   時計は「次の年の最初の月曜の 3 日あと」に合わせる(日付は固定しない)
//   実行: node chk/chk_1221yearsweep2.mjs --port 4175   (安定版の組み立て: --port 4173 --stable)
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const STABLE = process.argv.includes('--stable');
const b = await chromium.launch(); const r = {}; const errs = [];
const pad = (n) => String(n).padStart(2, '0'); const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const Y = new Date().getFullYear();
const mons = []; { const d = new Date(Y, 11, 31); while (mons.length < 3) { if (d.getDay() === 1) mons.unshift(new Date(d)); d.setDate(d.getDate() - 1); } }   // 今年の最後の月曜 3 つ
const jan = new Date(Y + 1, 0, 1); while (jan.getDay() !== 1) jan.setDate(jan.getDate() + 1);                                                              // 次の年の最初の月曜
const now = new Date(jan); now.setDate(jan.getDate() + 3); now.setHours(10, 0, 0, 0);                                                                       // その 3 日あと(木曜)の 10 時
const days = [...mons, jan]; const lab = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
const plus = (base, n) => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };
const yearsAgo = (d, n) => new Date(d.getFullYear() - n, d.getMonth(), d.getDate());
async function start(view, opt = {}) {
  const ctx = await b.newContext({ viewport: { width: opt.w || 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.clock.install({ time: now });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { errs.push(`${view}: ${e.message.slice(0, 160)}`); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const P = await page.evaluate(([view, days, dateIso, del7, del20, delNo]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const act = (d.patients || []).filter(x => x.status === '利用中' && x.address);
    const p = act[0]; p.scheduleAmPm = ['', 'AM', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; delete p.endDate;
    d.holidays = []; d.ticketRecords = (d.ticketRecords || []).filter(x => x.patientId !== p.id); d.monthlyShifts = {};
    days.forEach(([y, m, dd], i) => d.ticketRecords.push({ id: `tr_${p.id}_${y}_${m}_${dd}`, patientId: p.id, name: p.name, kana: p.kana || '', date: `${m}月${dd}日`, year: y, dayOfWeek: '月', status: '出席', tokki: '', temp: `36.${i + 1}`, bpUpSt: String(120 + i), bpDnSt: String(70 + i), plSt: String(60 + i), bpUpEn: '', bpDnEn: '', plEn: '', massage: i === 3 ? 'ヘルプ' : '', exercises: {}, kibunArrival: 'good', _savedAt: 1 }));
    // 退所した方 3 名(架空): あと 7 日で消える / あと 20 日で消える / 削除しない
    const q = act.slice(1, 4); const setEnd = (x, end, yrs) => { x.status = '利用終了'; x.endDate = end; x.autoDeleteYears = yrs; x.autoDeleteAfter5Years = yrs === 5; };
    setEnd(q[0], del7, 2); setEnd(q[1], del20, 5); setEnd(q[2], del7, 0);
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: view === 'dash_personal' ? p.id : null, date: dateIso, ampm: 'AM', t: Date.now() }));
    return { id: String(p.id), name: p.name, q: q.map(x => ({ id: String(x.id), name: x.name })) }; },
    [view, days.map(d => [d.getFullYear(), d.getMonth() + 1, d.getDate()]), opt.date || iso(jan), iso(yearsAgo(plus(now, 7), 2)), iso(yearsAgo(plus(now, 20), 5)), iso(yearsAgo(plus(now, 7), 2))]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2300); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page, P }; }
const want = days.map(lab);

// ① 分析(個人): 1 月に 3 か月
{ const { ctx, page } = await start('dash_personal');
  await page.locator('button:visible', { hasText: /^3ヶ月$/ }).first().click(); await page.waitForTimeout(1200);
  const info = await page.evaluate(() => ({ svg: [...document.querySelectorAll('svg text')].map(t => t.textContent.trim()).filter(t => /^\d+\/\d+$/.test(t)), det: [...document.querySelectorAll('[data-testid="det-table"] tr')].map(tr => (tr.innerText.match(/^\s*(\d+)月(\d+)日/) || []).slice(1).join('/')).filter(Boolean) }));
  console.log('① ', JSON.stringify(info));
  r.a_graph_has_labels = info.svg.length >= 4;
  r.a_graph_order = info.svg.length >= 4 && info.svg.every((t, i) => t === want[i % 4]);        // 12 月 → 1 月 の順のくり返し
  r.a_detail_order = JSON.stringify(info.det.slice(0, 4)) === JSON.stringify(want);
  await ctx.close(); }
// ② 1 月の時計で ほかの画面も落ちない
for (const [view, key] of [['monitoring', 'b_monitoring'], ['dash_operation', 'b_operation'], ['fitness', 'b_fitness'], ['print', 'b_contact_book'], ['record', 'b_record'], ['settings', 'b_settings']]) {
  const before = errs.length; const { ctx, page } = await start(view);
  const txt = await page.evaluate(() => document.body.innerText.length); r[key + '_opens'] = txt > 200 && errs.length === before;
  await ctx.close(); }
// ③ ホーム: 退所後の自動削除のお知らせ(試験版だけの機能。安定版の組み立てには --stable を付けて飛ばす)
if (!STABLE) { const { ctx, page, P } = await start('dashboard');
  const box = page.getByTestId('home-autodel'); r.c_notice_shown = (await box.count()) === 1;
  const rows = await page.getByTestId('home-autodel-row').evaluateAll(els => els.map(e => ({ days: e.getAttribute('data-days'), text: e.innerText.replace(/\s+/g, ' ') })));
  console.log('③ ', JSON.stringify(rows));
  r.c_two_rows_near_first = rows.length === 2 && rows[0].days === '7' && rows[1].days === '20';
  r.c_names = rows.length === 2 && rows[0].text.includes(P.q[0].name) && rows[1].text.includes(P.q[1].name) && !rows.some(x => x.text.includes(P.q[2].name));   // 「削除しない」の方は出ない
  r.c_words_7 = rows.length === 2 && /あと 7 日（\d{4}年\d+月\d+日）で すべて削除されます/.test(rows[0].text);
  r.c_words_20 = rows.length === 2 && /\d{4}年\d+月\d+日（あと 20 日）に すべて削除されます/.test(rows[1].text);
  const still = await page.evaluate((ids) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return ids.every(id => (d.patients || []).some(p => String(p.id) === id)); }, P.q.map(x => x.id));
  r.c_not_deleted_yet = still;
  if (rows.length) { await page.getByTestId('home-autodel-open').first().click(); await page.waitForTimeout(1800);
    const soon = page.getByTestId('pm-autodel-soon'); r.c_master_opened = (await soon.count()) >= 1; if (r.c_master_opened) r.c_master_days = /あと 7 日で すべて削除されます/.test(await soon.first().innerText()); }
  await ctx.close(); }
// ④ 介護整体の担当「ヘルプ」は 折り返さない(幅の狭い画面でも)
for (const w of [1366, 1024]) { const { ctx, page, P } = await start('record', { w, date: iso(jan) });
  const row = page.locator(`#record-table tr[data-rv-pid="${P.id}"]`); const nm = row.getByTestId('massage-name'); const ok = (await nm.count()) >= 1; r[`d_name_shown_${w}`] = ok;
  if (ok) { const m = await nm.first().evaluate(el => { const sp = el.firstElementChild || el; const rg = document.createRange(); rg.selectNodeContents(sp); const tops = [...new Set([...rg.getClientRects()].map(x => Math.round(x.top)))]; return { text: el.innerText, lines: tops.length, ws: getComputedStyle(sp).whiteSpace, fs: parseFloat(getComputedStyle(sp).fontSize), over: sp.scrollWidth > el.clientWidth + 1 }; });
    console.log('④ ', w, JSON.stringify(m)); r[`d_one_line_${w}`] = m.text.trim() === 'ヘルプ' && m.lines === 1 && m.ws === 'nowrap'; r[`d_fits_${w}`] = !m.over && m.fs >= 7; }
  await ctx.close(); }
await b.close();
r.no_page_errors = errs.length === 0; if (errs.length) console.log('page errors:', errs);
const ng = Object.entries(r).filter(([, v]) => v !== true);
console.log(JSON.stringify(r, null, 1)); console.log(ng.length ? `NG: ${ng.map(([k]) => k).join(', ')}` : `ALL OK (${Object.keys(r).length})`);
process.exit(ng.length ? 1 : 0);
