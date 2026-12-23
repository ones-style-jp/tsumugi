// 2026-12-24 trial813(本部の 4 つ):
//  A 作成予定: 札の言葉は「未署名」「未評価」・行の印も 同じ言葉
//  B 通所介護計画書は 短期目標の終わりの月に並ぶ(長期の方が早くても 短期の月)・日まで書いた達成予定日は その日で数える
//  C 未署名の札: 画面での署名を出さない版(--noesign)でも出る = 説明・同意日が空の方・計画書の一覧の いちばん新しい行に「未署名」
//  D アセスメントの理由(9): 担当者会議の 記録 / 予定 の開催理由が 候補に出る・押すと 選択肢と備考に入る・保存して 読み込み直しても残る
//  実行: node chk/chk_1224t813.mjs --port 4175 [--noesign]
import { chromium } from 'playwright';
const ESIGN = !process.argv.includes('--noesign');
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, l, x) => { if (c) { ok++; console.log('ok  ', l); } else { ng++; console.log('NG  ', l, x === undefined ? '' : JSON.stringify(x)); } };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const now = new Date(); const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const RWd = (d) => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`; const RWm = (d) => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月`;
const shortEnd = new Date(now.getFullYear(), now.getMonth() + 3, 0); // 2 か月先の月の 末日(日まで書く)
const longEarly = new Date(now.getFullYear(), now.getMonth(), 1);     // 長期は 今月(短期より早い = 前は こちらの月に並んだ)
const in20 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 20); // あと 20 日(日まで書く・前は 月の 1 日で数えた)
const meetDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 4); const evDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 12);
const seed = await page.evaluate(([se, le, i20, md, ed]) => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || ''))).slice(0, 3); const [A, B, C] = ps;
  const base = { planType: 'kaigo', services: [], flow: [], author: '見本 管理者', authorJob: '管理者', shortGoal: '短期の目標', longGoal: '長期の目標' };
  d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => !ps.some(p => p.id === x.patientId)),
    { ...base, id: 't813a', patientId: A.id, createdAt: 1000, createdDate: '令和8年9月1日', shortDueDate: se, longDueDate: le },                    // 短期 = 2 か月先の月末・長期 = 今月
    { ...base, id: 't813b', patientId: B.id, createdAt: 1000, createdDate: '令和8年9月1日', shortDueDate: i20, longDueDate: '', setsumeiDate: '令和8年9月3日', setsumeisha: '見本 管理者' }, // あと 20 日・同意日あり
    { ...base, id: 't813c', patientId: C.id, createdAt: 1000, createdDate: '令和8年5月1日', shortDueDate: '', longDueDate: '' }];                     // 達成予定日なし
  d.planSigns = (d.planSigns || []).filter(s => !/^t813/.test(String(s.planId)));
  // 担当者会議: A に 記録(4 日前・区分変更)と 予定(12 日先・短期目標の更新)
  d.patients = d.patients.map(p => p.id !== A.id ? p : { ...p, personalFile: { ...(p.personalFile || {}), assessments: [], assessment: null, meetings: [{ id: 'm813', date: md, timeStart: '10:00', timeEnd: '10:30', locationType: '自宅', location: '自宅', attendees: '当事業所', reasonType: '区分変更（介護度の変更）', reasonNote: '歩行が不安定になった', careBefore: '要介護1', careAfter: '要介護2', reason: '区分変更（介護度の変更）（要介護1→要介護2） 歩行が不安定になった', content: '' }] } });
  d.scheduleEvents = [...(d.scheduleEvents || []).filter(e => e.id !== 'ev813'), { id: 'ev813', date: ed, start: '14:00', end: '14:30', title: '担当者会議', patientId: A.id, meet: { locationType: '自宅', reasonType: '短期目標の更新', reasonNote: '' } }];
  localStorage.setItem(k, JSON.stringify(d)); return { A: A.id, B: B.id, C: C.id, nA: A.name, nB: B.name, nC: C.name }; }, [RWd(shortEnd), RWm(longEarly), RWd(in20), iso(meetDay), iso(evDay)]);
const rowsTxt = async () => page.locator('[data-testid="kk-yotei-item"], [data-testid="kk-yotei-row"]').evaluateAll(es => es.map(e => e.innerText.replace(/\s+/g, ' ')));
const rowOf = async (name) => (await rowsTxt()).find(t => t.includes(name)) || '';
// ---- A 言葉 ----
await nav('keikaku_yotei');
const bar = await page.getByTestId('kk-stage-bar').innerText();
R(/未評価/.test(bar) && /未署名/.test(bar) && !/評価がまだ|署名がまだ/.test(bar), 'A 札の言葉は「未署名」「未評価」(「〜がまだ」は出ない)', bar.replace(/\s+/g, ' ').slice(0, 160));
R((await page.getByTestId('kk-stage-unsigned').count()) === 1 && (await page.getByTestId('kk-stage-eval').count()) === 1, 'A 未署名 / 未評価 の札がある(期限切れ・1〜3 か月以内 と同じ並び)');
const body0 = await page.locator('body').innerText(); R(!/評価 未入力|署名 まだ/.test(body0), 'A 画面に 前の言葉(評価 未入力 / 署名 まだ)が無い');
// ---- B 短期目標の終わりの月 ----
const mPick = async (m) => { await page.getByTestId('kk-yotei-month-pick').selectOption(String(m)); await page.waitForTimeout(600); };
await mPick(shortEnd.getMonth() + 1);
const rA = await rowOf(seed.nA); R(!!rA && /短期目標の達成予定/.test(rA), 'B 短期目標の終わりの月を選ぶと その方が出る(長期が今月でも)', rA.slice(0, 120));
await mPick(now.getMonth() + 1);
R(!(await rowOf(seed.nA)), 'B 長期の月(今月)には 出ない', (await rowOf(seed.nA)).slice(0, 80));
const rC = await rowOf(seed.nC);
await page.getByTestId('kk-yotei-near').click().catch(() => {}); await page.waitForTimeout(500);
await page.getByTestId('kk-stage-m1').click(); await page.waitForTimeout(600);
const rB = await rowOf(seed.nB); R(!!rB && new RegExp(`あと\\s*20\\s*日|${in20.getMonth() + 1}/${in20.getDate()}`).test(rB), 'B 日まで書いた達成予定日は その日で数える(あと 20 日)', rB.slice(0, 140));
await page.getByTestId('kk-stage-over').click(); await page.waitForTimeout(600);
const rC2 = await rowOf(seed.nC); R(!!rC2 && /達成予定日が未入力（作成から6ヶ月）/.test(rC2), 'B 達成予定日が無い方は「達成予定日が未入力（作成から6ヶ月）」と出る', (rC2 || rC).slice(0, 140));
// ---- C 未署名 ----
await page.getByTestId('kk-stage-unsigned').click(); await page.waitForTimeout(600);
const un = await rowsTxt();
R(un.some(t => t.includes(seed.nA)) && un.some(t => t.includes(seed.nC)) && !un.some(t => t.includes(seed.nB)), 'C 未署名 = 説明・同意日(と署名)が無い方だけ(同意日が入っている方は 出ない)', un.length);
R(un.filter(t => t.includes(seed.nA)).every(t => /未署名/.test(t)), 'C 行の印も「未署名」');
await nav('tsusho_keikaku', seed.A);
const rs = page.locator('[data-testid="plan-row-sign"]');
R((await rs.count()) === 1 && (await rs.first().getAttribute('data-st')) === 'none' && /未署名/.test(await rs.first().innerText()), 'C 計画書の一覧の行に「未署名」', await rs.count());
R((await page.getByTestId('plan-sign-open').count()) === (ESIGN ? 1 : 0), ESIGN ? 'C 署名のボタンがある(試験版)' : 'C 署名のボタンは 出ない(署名を出さない版)');
await nav('tsusho_keikaku', seed.B);
R(/同意|紙で同意/.test(await page.locator('[data-testid="plan-row-sign"]').first().innerText()), 'C 同意日が入っている計画書は「同意 〇月〇日」', await page.locator('[data-testid="plan-row-sign"]').first().innerText());
// ---- D アセスメントの理由の候補 ----
await nav('tsusho_assess', seed.A);
if (await page.getByTestId('asmt-new').count()) { await page.getByTestId('asmt-new').click().catch(() => {}); await page.waitForTimeout(500); }
const cands = page.getByTestId('asmt-reason-cands');
R((await cands.count()) === 1, 'D 担当者会議の開催理由から(候補)が出る');
const c0 = page.getByTestId('asmt-reason-cand-0'), c1 = page.getByTestId('asmt-reason-cand-1');
R((await c0.getAttribute('data-kind')) === 'record' && (await c0.getAttribute('data-v')) === '区分変更' && /歩行が不安定になった/.test(await c0.innerText()), 'D 1 つ目 = 近い方の 記録(区分変更・理由の文つき)', (await c0.innerText()).replace(/\s+/g, ' '));
R((await c1.getAttribute('data-kind')) === 'event' && (await c1.getAttribute('data-v')) === '更新（定期）' && /予定/.test(await c1.innerText()), 'D 2 つ目 = 予定(短期目標の更新 → 更新（定期）)', (await c1.innerText()).replace(/\s+/g, ' '));
const optOn = async () => page.locator('[data-testid="asmt-reason-opt"][aria-pressed="true"]').evaluateAll(es => es.map(e => e.getAttribute('data-opt')));
R((await optOn()).length === 0 && (await page.getByTestId('asmt-reason-note').inputValue()) === '', 'D 押すまでは 入らない(自動では入れない)');
await page.getByTestId('asmt-reason-use-0').click(); await page.waitForTimeout(300);
const note0 = await page.getByTestId('asmt-reason-note').inputValue();
R(JSON.stringify(await optOn()) === JSON.stringify(['区分変更']) && /担当者会議: 区分変更/.test(note0) && /歩行が不安定になった/.test(note0) && note0.length <= 100, 'D 押すと 選択肢「区分変更」と 備考(〇/〇 担当者会議: …)に入る', note0);
R(/入れました/.test(await page.getByTestId('asmt-reason-use-0').innerText()), 'D 入れた候補に 印');
await page.getByTestId('asmt-save').click(); await page.waitForTimeout(1200);
const d1 = await data(); const pA = d1.patients.find(p => p.id === seed.A); const recs = ((pA.personalFile || {}).assessments) || [];
const saved = recs.map(r => (r.items || {}).reason).find(x => x && x.v === '区分変更');
R(!!saved && /歩行が不安定になった/.test(saved.note || ''), 'D 保存すると 記録に残る', recs.length);
await nav('tsusho_assess', seed.A);
R(JSON.stringify(await optOn()) === JSON.stringify(['区分変更']) && (await page.getByTestId('asmt-reason-note').inputValue()) === note0, 'D 読み込み直しても 残っている');
// 会議の無い方には 出ない
await nav('tsusho_assess', seed.C);
R((await page.getByTestId('asmt-reason-cands').count()) === 0, 'D 担当者会議の無い方には 候補の枠が出ない');
console.log(`結果: ok ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
