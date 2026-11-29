// 2026-11-29 1129a/trial660: 「前もって入れた変更がその日に切り替わらない」の総点検(担当ケアマネ・今日の日付・和暦・基本利用日) の検査(見本ビルド)
//   A 開始日が来た担当ケアマネの予定(アプリを開いたとき): 切り替わる・FAX/電話は名簿から・前の行は前日で閉じる／先の日付・90日より前・あとから手で直した・終わった行 は切り替えない
//   B 利用者マスタを編集中(未保存)に「担当を変更」(今日から) → すぐ切り替わる・前の事業所の FAX を残さない → そのあと利用者マスタを保存しても戻らない・履歴に余計な行が増えない
//   C 「担当を変更」(先の日付)=予定 → 変更履歴で開始日を今日に直す → その日のうちに切り替わる(編集中の利用者マスタを保存しても戻らない)
//   U 朝 9 時より前(世界時ではまだ前の日): 「担当を変更」の開始日の初期値は今日・今日からの変更は「確定」ですぐ切り替わる
//   W 和暦の文字: 2018 年より前は平成・昭和(ソースの関数をそのまま動かす)
//   V 基本利用日を先の日付から変える予定がある状態で、日付のある画面(ホーム・日誌・体力測定・提供記録・稼働の集計・月間)が開ける
//   使い方: node chk/chk_1129cm.mjs 4175
import { chromium } from 'playwright';
import fs from 'node:fs';
const PORT = process.argv[2] || '4175'; const BASE = `http://localhost:${PORT}`;
const b = await chromium.launch(); const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };
const PC = { viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const jst = () => new Date(Date.now() + 9 * 3600 * 1000);
const iso = (d) => d.toISOString().slice(0, 10);
const D = (off) => { const d = jst(); d.setUTCDate(d.getUTCDate() + off); return iso(d); };
const TODAY = D(0), YDAY = D(-1);
const OFF = { A: '見本居宅あおぞら', B: '見本居宅みどり', C: '見本居宅こだま' };
const CM = { A: '担当 一郎', B: '担当 二郎', C: '担当 三郎' };
const MASTERS = { cmOffices: [{ name: OFF.A, kana: 'みほんきょたくあおぞら', fax: '03-0000-1111', phone: '03-0000-1110' }, { name: OFF.B, kana: 'みほんきょたくみどり', fax: '03-0000-2222' }, { name: OFF.C, kana: 'みほんきょたくこだま' }],
  careManagers: [{ office: OFF.A, name: CM.A, phone: '090-0000-0001' }, { office: OFF.B, name: CM.B, phone: '090-0000-0002', phoneDirect: '03-0000-2229' }, { office: OFF.C, name: CM.C }] };

const boot = async (view, seed, clockAt) => { const ctx = await b.newContext(PC); if (clockAt) await ctx.clock.install({ time: clockAt });
  const page = await ctx.newPage(); const errs = []; page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await page.evaluate(([view, seed, c]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.systemSettings = { ...(d.systemSettings || {}), cmOffices: c.MASTERS.cmOffices, careManagers: c.MASTERS.careManagers };
    const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate);
    const base = { cmOffice: c.OFF.A, cmName: c.CM.A, cmFax: '03-0000-1111', cmPhone: '090-0000-0001', cmOfficePhone: '03-0000-1110' };
    const cur = { office: c.OFF.A, name: c.CM.A, from: c.OLD, to: null, note: '' };
    const set = (p, o) => { ['cmHistory', '_fieldTs', 'cmOfficePhone'].forEach(k => delete p[k]); Object.assign(p, base, o); };
    const [A, B2, C, Dd, E, F] = ps;
    if (seed === 'due') {
      set(A, { cmHistory: [cur, { office: c.OFF.B, name: c.CM.B, from: c.P5, to: null, note: '担当変更' }] });
      set(B2, { cmHistory: [cur, { office: c.OFF.B, name: c.CM.B, from: c.FUT, to: null, note: '' }] });
      set(C, { cmHistory: [cur, { office: c.OFF.B, name: c.CM.B, from: c.P100, to: null, note: '' }] });
      set(Dd, { cmHistory: [cur, { office: c.OFF.B, name: c.CM.B, from: c.P5, to: null, note: '' }], _fieldTs: { cmOffice: Date.now(), cmName: Date.now() } }); // 予定の開始日のあとに手で直してある
      set(E, { cmHistory: [cur, { office: c.OFF.C, name: c.CM.C, from: c.P5, to: null, note: '' }] }); // 名簿に FAX・電話のない事業所へ
      set(F, { cmHistory: [cur, { office: c.OFF.B, name: c.CM.B, from: c.P40, to: c.P10, note: '' }] }); // もう終わった担当の行
    } else {
      set(A, { cmHistory: [cur] });
      if (seed === 'sched') { const dw = new Date(c.TODAY + 'T00:00:00').getDay(); const s = [...(A.scheduleAmPm || ['', '', '', '', '', '', ''])]; const old = s[dw] || 'AM'; s[dw] = old === 'AM' ? 'PM' : 'AM'; A.scheduleAmPm = s; A.scheduleChangeHistory = [...(A.scheduleChangeHistory || []), { dayIndex: dw, date: c.FUT, oldVal: old, newVal: s[dw] }]; }
    }
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view.v, pid: view.p === 'A' ? A.id : null, t: Date.now() }));
    return { A: A.id, B: B2.id, C: C.id, D: Dd.id, E: E.id, F: F.id }; },
  [view, seed, { OFF, CM, MASTERS, TODAY, OLD: D(-400), P5: D(-5), P10: D(-10), P40: D(-40), P100: D(-100), FUT: D(20) }]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); return { page, ids, ctx, errs }; };
const pat = (page, id) => page.evaluate((id) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return d.patients.find(p => p.id === id); }, id);
const poll = async (fn, ms = 8000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, 300)); } };
const hs = (p) => (p.cmHistory || []).map(h => `${h.office}|${h.name}|${h.from || ''}|${h.to || ''}`);
const modal = (page) => page.locator('div.fixed', { hasText: 'ケアマネジャーの変更' }).last();
// 利用者マスタを編集中(未保存)にする: サービス提供内容の「留意点」に書いて、基本情報へ戻る
const makeDirty = async (page, text) => { await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(500);
  const ta = page.locator('div', { has: page.locator('> label', { hasText: '留意点（スタッフへの申し送り）' }) }).last().locator('textarea');
  await ta.scrollIntoViewIfNeeded(); await ta.click(); await ta.type(text); await page.waitForTimeout(300);
  await page.locator('button:visible', { hasText: /^基本情報$/ }).first().click(); await page.waitForTimeout(500); };
// 「担当を変更」の小窓で 事業所・担当者・開始日 を入れる(事業所は 選ぶ欄でも、ブラウザのプルダウンでも)
const openChange = async (page) => { await page.locator('button:visible', { hasText: /^担当を変更$/ }).first().click(); await page.waitForTimeout(500); };
const setChange = async (page, office, name, from) => { const m = modal(page);
  if (await page.getByTestId('cm-change-office').count()) { await page.getByTestId('cm-change-office').click(); await page.waitForTimeout(350); await page.locator(`[data-testid="cm-change-office-opt"][data-value="${office}"]`).click(); await page.waitForTimeout(300); await m.locator('select').first().selectOption(name); }
  else { await m.locator('select').nth(0).selectOption(office); await page.waitForTimeout(200); await m.locator('select').nth(1).selectOption(name); }
  if (from) await m.locator('input[type="date"]').fill(from);
  await page.waitForTimeout(250); };
const saveMaster = async (page) => { await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1800); };

// ===== A 開始日が来た担当ケアマネの予定 =====
{ const { page, ids, ctx } = await boot({ v: 'home' }, 'due');
  const a = await poll(async () => { const p = await pat(page, ids.A); return p.cmOffice === OFF.B ? p : null; });
  ok('A1 前もって入れた担当ケアマネの変更: 開始日が来たら事業所・担当者が切り替わる', !!a && a.cmName === CM.B, a ? { o: a.cmOffice, n: a.cmName } : await pat(page, ids.A).then(p => ({ o: p.cmOffice, n: p.cmName })));
  ok('A2 FAX は新しい事業所のもの・電話は名簿の直通・前の事業所の電話は消える', !!a && a.cmFax === '03-0000-2222' && a.cmPhone === '03-0000-2229' && !a.cmOfficePhone, a && { fax: a.cmFax, tel: a.cmPhone, otel: a.cmOfficePhone });
  ok('A3 前の担当の行は開始日の前日で閉じる・予定の行はそのまま(行は増えない)', !!a && JSON.stringify(hs(a)) === JSON.stringify([`${OFF.A}|${CM.A}|${D(-400)}|${D(-6)}`, `${OFF.B}|${CM.B}|${D(-5)}|`]), a && hs(a));
  ok('A4 切り替えた項目に「新しく直した」印が付く(ほかの端末の古い控えに負けない)', !!a && !!(a._fieldTs && a._fieldTs.cmOffice > 0 && a._fieldTs.cmName > 0 && a._fieldTs.cmHistory > 0), a && a._fieldTs);
  const p2 = await pat(page, ids.B); ok('A5 開始日が先の予定は、まだ切り替えない', p2.cmOffice === OFF.A && p2.cmHistory.length === 2 && !p2.cmHistory[0].to, { o: p2.cmOffice });
  const p3 = await pat(page, ids.C); ok('A6 開始日が 90 日より前の行は、切り替えない(配った日に昔の分をまとめて書き換えない)', p3.cmOffice === OFF.A, { o: p3.cmOffice });
  const p4 = await pat(page, ids.D); ok('A7 開始日のあとに手で担当を直してある方は、切り替えない', p4.cmOffice === OFF.A, { o: p4.cmOffice });
  const p5 = await pat(page, ids.E); ok('A8 名簿に FAX・電話のない事業所へ: 前の事業所の FAX・電話を残さない', p5.cmOffice === OFF.C && p5.cmFax === '' && p5.cmPhone === '', { o: p5.cmOffice, fax: p5.cmFax, tel: p5.cmPhone });
  const p6 = await pat(page, ids.F); ok('A9 もう終わった担当の行(終了日が過ぎている)には、切り替えない', p6.cmOffice === OFF.A, { o: p6.cmOffice });
  await ctx.close(); }

// ===== B 編集中に「担当を変更」(今日から) =====
{ const { page, ids, ctx } = await boot({ v: 'master', p: 'A' }, 'ui');
  await makeDirty(page, '検査の申し送り');
  await openChange(page);
  ok('B1 開始日の初期値は今日', await modal(page).locator('input[type="date"]').inputValue() === TODAY, await modal(page).locator('input[type="date"]').inputValue());
  await setChange(page, OFF.C, CM.C, null);
  await modal(page).locator('button', { hasText: /^確定$/ }).click(); await page.waitForTimeout(1500);
  const p1 = await pat(page, ids.A);
  ok('B2 今日からの変更: すぐ事業所・担当者が切り替わる', p1.cmOffice === OFF.C && p1.cmName === CM.C, { o: p1.cmOffice, n: p1.cmName });
  ok('B3 名簿に FAX・電話のない事業所: 前の事業所の FAX・電話を残さない(送り先にならない)', p1.cmFax === '' && p1.cmPhone === '' && !p1.cmOfficePhone, { fax: p1.cmFax, tel: p1.cmPhone, otel: p1.cmOfficePhone });
  ok('B4 変更履歴: 前の行はきのうで閉じ、新しい行が 1 行', JSON.stringify(hs(p1)) === JSON.stringify([`${OFF.A}|${CM.A}|${D(-400)}|${YDAY}`, `${OFF.C}|${CM.C}|${TODAY}|`]), hs(p1));
  await makeDirty(page, 'その2'); await saveMaster(page);
  const p2 = await pat(page, ids.A);
  ok('B5 そのあと利用者マスタを保存しても、担当は前に戻らない', p2.cmOffice === OFF.C && p2.cmName === CM.C && p2.cmFax === '', { o: p2.cmOffice, fax: p2.cmFax });
  ok('B6 変更履歴に余計な行が増えない(2 行のまま)', p2.cmHistory.length === 2, hs(p2));
  ok('B7 利用者マスタで入れた留意点は保存されている', /検査の申し送り/.test(String(p2.ryui || '')), p2.ryui);
  await ctx.close(); }

// ===== C 予定 → 変更履歴で開始日を今日に直す =====
{ const { page, ids, ctx } = await boot({ v: 'master', p: 'A' }, 'ui');
  await openChange(page); await setChange(page, OFF.B, CM.B, D(10));
  const lbl = (await modal(page).locator('button').last().innerText()).trim();
  ok('C1 先の日付は「予定として保存」', lbl === '予定として保存', lbl);
  await modal(page).locator('button', { hasText: /^予定として保存$/ }).click(); await page.waitForTimeout(1500);
  const p1 = await pat(page, ids.A);
  ok('C2 予定: 今の担当はそのまま・前の行は閉じない・予定の行が 1 行', p1.cmOffice === OFF.A && JSON.stringify(hs(p1)) === JSON.stringify([`${OFF.A}|${CM.A}|${D(-400)}|`, `${OFF.B}|${CM.B}|${D(10)}|`]), hs(p1));
  await makeDirty(page, '検査の申し送り'); // 利用者マスタを編集中のまま
  await page.locator('button:visible', { hasText: /変更履歴/ }).first().click(); await page.waitForTimeout(700);
  await page.getByTestId('hist-edit-cm-1').click(); await page.waitForTimeout(500);
  await page.getByTestId('hist-from').fill(TODAY); await page.waitForTimeout(200);
  await page.locator('div.fixed button:visible', { hasText: /^保存$/ }).last().click();
  const a = await poll(async () => { const p = await pat(page, ids.A); return p.cmOffice === OFF.B ? p : null; }, 10000);
  ok('C3 変更履歴で開始日を今日に直すと、その日のうちに切り替わる', !!a && a.cmName === CM.B && a.cmFax === '03-0000-2222', a ? { o: a.cmOffice, fax: a.cmFax } : await pat(page, ids.A).then(p => ({ o: p.cmOffice, h: hs(p) })));
  ok('C4 前の担当の行はきのうで閉じる', !!a && JSON.stringify(hs(a)) === JSON.stringify([`${OFF.A}|${CM.A}|${D(-400)}|${YDAY}`, `${OFF.B}|${CM.B}|${TODAY}|`]), a && hs(a));
  await page.locator('button:visible', { hasText: /^基本情報$/ }).first().click(); await page.waitForTimeout(500);
  const shown = await page.evaluate((o) => [...document.querySelectorAll('div,span,td')].some(x => x.offsetParent && x.children.length === 0 && x.textContent.includes(o)), OFF.B);
  ok('C5 開いたままの利用者マスタの表示も、新しい事業所', shown);
  await makeDirty(page, 'その2'); await saveMaster(page);
  const p2 = await pat(page, ids.A);
  ok('C6 編集中だった利用者マスタを保存しても、担当は前に戻らない・履歴に余計な行が増えない', p2.cmOffice === OFF.B && p2.cmName === CM.B && p2.cmHistory.length === 2, { o: p2.cmOffice, h: hs(p2) });
  await ctx.close(); }

// ===== U 朝 9 時より前 =====
{ const { page, ids, ctx } = await boot({ v: 'master', p: 'A' }, 'ui', new Date(TODAY + 'T07:30:00+09:00'));
  const inPage = await page.evaluate(() => [new Date().toISOString().slice(0, 10), (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()]);
  ok('U0 検査の前提: 画面の時計は朝 7 時半(世界時ではまだ前の日)', inPage[0] === YDAY && inPage[1] === TODAY, inPage);
  await openChange(page);
  const v = await modal(page).locator('input[type="date"]').inputValue();
  ok('U1 朝 9 時より前でも、開始日の初期値は今日', v === TODAY, v);
  await setChange(page, OFF.B, CM.B, null);
  const lbl = (await modal(page).locator('button').last().innerText()).trim();
  ok('U2 今日からの変更は「確定」(予定にならない)', lbl === '確定', lbl);
  await modal(page).locator('button').last().click(); await page.waitForTimeout(1500);
  const p1 = await pat(page, ids.A);
  ok('U3 すぐ切り替わる', p1.cmOffice === OFF.B && p1.cmName === CM.B, { o: p1.cmOffice, h: hs(p1) });
  await ctx.close(); }

// ===== W 和暦の文字 =====
{ const src = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const l1 = src.split('\n').find(l => l.startsWith('const tsuJpEraDate = '));
  const i0 = src.indexOf('const parseJpDate = (s) => {'); const i1 = src.indexOf('\n};', i0);
  const f = new Function(`${l1}\n${src.slice(i0, i1 + 3)}\nreturn { tsuJpEraDate, parseJpDate };`)();
  const c = [['2026-11-29', '令和8年11月29日'], ['2019-05-01', '令和1年5月1日'], ['2019-04-30', '平成31年4月30日'], ['2015-03-10', '平成27年3月10日'], ['1989-01-08', '平成1年1月8日'], ['1989-01-07', '昭和64年1月7日'], ['1985-06-01', '昭和60年6月1日']];
  const got = c.map(([i]) => f.tsuJpEraDate(i));
  ok('W1 カレンダーで選んだ日の文字: 2018 年より前は平成・昭和(令和0年・令和-○年にならない)', JSON.stringify(got) === JSON.stringify(c.map(x => x[1])), got);
  const back = c.map(([i, w]) => { const d = f.parseJpDate(w); return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null; });
  ok('W2 その文字をもう一度読める(昭和も)', JSON.stringify(back) === JSON.stringify(c.map(x => x[0])), back);
  ok('W3 空・日付でない文字はそのまま', f.tsuJpEraDate('') === '' && f.tsuJpEraDate(null) === '' && f.tsuJpEraDate('令和8年春ごろ') === '令和8年春ごろ'); }

// ===== V 日付のある画面が開ける =====
for (const v of ['dashboard', 'diary', 'fitness', 'record', 'dash_operation', 'schedule']) { const { page, ctx, errs } = await boot({ v }, 'sched');
  await page.waitForTimeout(1200);
  const len = await page.evaluate(() => document.body.innerText.length);
  ok(`V(${v}) 基本利用日の変更予定があっても開ける(エラーなし)`, errs.length === 0 && len > 200, { errs, len });
  await ctx.close(); }

await b.close();
const ng = R.filter(r => !r[1]); console.log(`\n${R.length - ng.length}/${R.length} PASS`); if (ng.length) { console.log('NG:', ng.map(r => r[0]).join(' / ')); process.exit(1); }
