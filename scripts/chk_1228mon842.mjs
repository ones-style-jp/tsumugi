// 2026-12-28 trial842(本部「休止は つむぎの中の設定の言葉。長期のお休み などの方が伝わる」「フェイスシートの既往歴も入れてよい。脊柱管狭窄症を足したら 文に」
//   「体調を つむぎで聞いていることを ケアマネは知らないことがある」「通所時だけ聞くお店と 帰宅時も聞くお店がある」)
//   AI は /api/ai-draft を差し替える(本物の AI は呼ばない)。時計は 2026-12-28。対象月は 2026-11。
//   A 渡す文(甲 = 既往歴あり・11/5 に病名を足した・体調は 通所時と帰宅時): 既往歴の行・足された病名の行・使い方の決まり・体調の説明
//   B 渡す文(乙 = 既往歴なし・体調は 通所時だけ): 既往歴の行も決まりも無い・「通所時だけ」・帰宅時に触れない指示
//   C 渡す文(丙 = 長期のお休み = つむぎの「休止」): 記録の中に「休止」の字が無い・「長期のお休み中」／返ってきた文の「休止」は「お休み」に直して保存
//   D 「フェイスシートの既往歴」を材料から外す → 既往歴の行も 決まりも渡さない
//   E 決まった文(AI なしの確定・丁 = 体調は 通所時だけ): 「通所時にうかがっている体調は、〜とのことでした」・帰宅時に触れない
//   実行: node chk/chk_1228mon842.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-28T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
const REPLY = { s1: { sel: '実施できた', text: '11月は予定8回のうち8回ご利用されました。' }, goal: { sel: '一部達成', text: '持久力の運動を続けられました。' }, s2: { sel: '', text: '' }, s3: { sel: '変化なし', text: '通所時にうかがった体調は、8回とも「良い」とのことでした。' }, s4: { sel: 'このまま継続', text: '持久力の運動を続けます。' }, check: [] };
const REPLY_C = { s1: { sel: '実施できなかった', text: '11月1日から入院のため利用を休止しており、当月の通所はありませんでした。' }, goal: { sel: '評価困難', text: '' }, s2: { sel: '', text: '' }, s3: { sel: '経過観察を要する', text: '現在も休止中です。' }, s4: { sel: 'このまま継続', text: '休止期間が終わりましたら、再開の日をご相談します。' }, check: [] };
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  const body = JSON.parse(route.request().postData() || '{}'); sent.push(body);
  const isC = String((((body.messages || [])[0]) || {}).content || '').includes('利用者: 検査 丙');
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(isC ? REPLY_C : REPLY) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = () => page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => !/^2026年1[012]月$/.test(x.period));
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[012]/.test(String((h && (h.date || h)) || '')));
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, 4); if (ps.length < 4) return null; const [A, B, C, D] = ps;
  const ss = d.systemSettings; ss.exerciseItems = [{ id: 'u1', name: 'バイク', type: 'text', defaultUnit: '分' }];
  ss.exerciseItemsHistory = []; ss.individualExerciseItems = []; delete ss.exerciseKinds; delete ss.aiUsage; delete ss.monAiSources; ss.addons = { ...(ss.addons || {}), tsusho_keikaku: true };
  [A, B, C, D].forEach(p => { p.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-04-01'; delete p.endDate; p.status = '利用中'; p.kiou = ''; p.changeLog = []; p.docUpdates = [];
    p.personalFile = { ...(p.personalFile || {}), supportProgress: [], supportProgressHidden: [], faceSheet: { ...((p.personalFile || {}).faceSheet || {}), kiou: '' } }; });
  A.name = '検査 甲'; B.name = '検査 乙'; C.name = '検査 丙'; D.name = '検査 丁';
  A.kiou = '高血圧、脊柱管狭窄症'; A.changeLog = [{ date: '2026-10-02', field: 'kiou', label: '既往歴', oldValue: '未設定', newValue: '高血圧', note: '' }, { date: '2026-11-05', field: 'kiou', label: '既往歴', oldValue: '高血圧', newValue: '高血圧、脊柱管狭窄症', note: '' }];
  C.kiou = '慢性心不全'; C.status = '休止'; C.pauseHistory = [{ fromDate: '2026-11-01', toDate: '', reason: '入院（検査の理由）' }];
  const ids = new Set([A.id, B.id, C.id, D.id]);
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => !ids.has(t.patientId)); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => !ids.has(t.patientId));
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) { [A, B, C, D].forEach(p => delete d.monthlyShifts[k][p.id]); } });
  let n = 0; const mk = (pid, m, day, both) => ({ id: 'chk842_' + (n++), patientId: pid, date: `${m}月${day}日`, year: Y, status: '出席', bpUpSt: '122', bpDnSt: '72', plSt: '74', temp: '36.4', kibunArrival: 'good', ...(both ? { kibunDeparture: 'bad' } : {}), exercises: { u1: '5分' } });
  [6, 13, 20, 27].forEach(day => [A, B, C, D].forEach(p => d.ticketRecords.push(mk(p.id, 10, day, p === A))));
  [3, 6, 10, 13, 17, 20, 24, 27].forEach(day => { d.ticketRecords.push(mk(A.id, 11, day, true)); d.ticketRecords.push(mk(B.id, 11, day, false)); d.ticketRecords.push(mk(D.id, 11, day, false)); d.ticketRecords.push({ id: 'chk842_' + (n++), patientId: C.id, date: `11月${day}日`, year: Y, status: '休止', tokki: '' }); });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { a: A.id, b: B.id, c: C.id, d: D.id };
});
const open = async (ym) => { await page.evaluate(([ym]) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym, filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); }, [ym || '2026-11']);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const rowOf = (nm) => page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first();
const ai = async (names) => { for (const nm of names) { const row = rowOf(nm); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(150); }
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3500);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptFor = (nm) => { const x = sent.filter(s => String((((s.messages || [])[0]) || {}).content || '').includes(`利用者: ${nm}`)).pop(); return x ? String(x.messages[0].content) : ''; };
const recOf = (id, period) => page.evaluate(([id, period]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === period) || null; }, [id, period || '2026年11月']);
const confBtnOf = (nm) => rowOf(nm).locator('button[title^="内容を確定します"], button[title^="クリックで確定を解除"]').first();

const rec = (t) => t.slice(t.indexOf('■ 記録'));
const ids = await seed(); if (!ids) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
await open('2026-11'); const went = await ai(['検査 甲', '検査 乙', '検査 丙']);
const tA = promptFor('検査 甲'), tB = promptFor('検査 乙'), tC = promptFor('検査 丙');
R(went && !!tA && !!tB && !!tC, 'AI の下書きを呼べた(3 名ぶん)', sent.length);
// A 甲
R(/\n既往歴・現病歴（フェイスシート。前からの病気を含む・背景として使う）: 高血圧、脊柱管狭窄症\n/.test(tA), 'A1 既往歴の行が渡る');
R(/\n当月にフェイスシートへ足された病名（いつ診断されたかは、ここからは分からない）: 脊柱管狭窄症\n/.test(tA) /* trial843: 書いた日は渡さない */ && !/高血圧（1[01]月/.test(tA), 'A2 その月に足された病名だけ(前の月に足した 高血圧 は出ない)', (tA.split('\n').find(l => /^当月にフェイスシートへ/.test(l)) || '').slice(0, 90));
R(/■ 既往歴（フェイスシート）の使い方/.test(tA) && /「当月にフェイスシートへ足された病名」があるときは、④に必ず書く/.test(tA) && /フェイスシートに書いた日は、診断の日ではないので書かない。/.test(tA), 'A3 既往歴の使い方の決まり');
R(/「体調」は、通所時と帰宅時に職員がご本人にうかがって、5 段階（とても良い／良い／普通／すぐれない／悪い）で記録しているもの。/.test(tA) && /段階の言葉だけを書かない。/.test(tA), 'A4 体調の説明(聞き取りだと分かる書き方に)');
R(/\n体調の聞き取り（通所時と帰宅時。職員がご本人にうかがって 5 段階で記録したもの）:\n通所時（8回うかがった）: おおむね「良い」（内訳: 良い 8回）\n帰宅時（8回うかがった）: おおむね「すぐれない」（内訳: すぐれない 8回）\n/.test(tA) && !/イマイチ/.test(rec(tA)), 'A5 体調は 通所時と帰宅時を分けて・「イマイチ」は「すぐれない」で渡す');
// B 乙
R(!/既往歴・現病歴（フェイスシート/.test(tB) && !/■ 既往歴（フェイスシート）の使い方/.test(tB), 'B1 既往歴が空の方には 行も決まりも渡さない');
R(/\n体調の聞き取り（通所時だけ。帰宅時は うかがっていない。職員がご本人にうかがって 5 段階で記録したもの）:\n通所時（8回うかがった）: おおむね「良い」/.test(tB) && !/\n帰宅時（/.test(tB) && !/帰宅時 /.test(rec(tB)), 'B2 通所時だけ聞くお店: 帰宅時の行が無い');
R(/このお店が体調をうかがうのは通所時だけ。帰宅時の体調には触れない/.test(tB) && /「体調」は、通所時に職員がご本人にうかがって/.test(tB), 'B3 「帰宅時には触れない」の指示');
// C 丙
R(/利用状況: 長期のお休み中（2026年11月1日から・理由: 入院（検査の理由））/.test(tC) && !/休止/.test(rec(tC)), 'C1 記録の中に「休止」の字が無い(長期のお休み中)', (rec(tC).match(/[^\n]*休止[^\n]*/) || [''])[0].slice(0, 80));
R(/「休止」「休止中」は、つむぎの中の設定の言葉。/.test(tC) && /「○月○日から、入院のためお休みが続いています」「長期のお休み」のように書く。/.test(tC), 'C2 「休止」を文に使わない指示');
const rC = await recOf(ids.c); const sc = rC && rC.sheet;
R(!!sc && sc.s1.text === '11月1日から入院のため利用をお休みしており、当月の通所はありませんでした。' && sc.s3.text === '現在も長期のお休み中です。' && sc.s4.text === 'お休みの期間が終わりましたら、再開の日をご相談します。', 'C3 返ってきた文の「休止」は「お休み」に直して保存', sc && [sc.s1.text, sc.s3.text, sc.s4.text]);
// D 前に 材料から外していたお店(trial846: 設定が残っていても 見ない)
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.monAiSources = { face: false }; d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== '2026年11月'); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
sent.length = 0; await open('2026-11'); await ai(['検査 甲']); const tA2 = promptFor('検査 甲');
R(!!tA2 && /既往歴・現病歴（フェイスシート/.test(tA2) && /■ 既往歴（フェイスシート）の使い方/.test(tA2) && /体調の聞き取り（/.test(tA2), 'D1 前に「フェイスシートの既往歴」を外していたお店でも、既往歴の行と決まりが渡る(trial846: チェックは やめた)');
// E 決まった文
await confBtnOf('検査 丁').click(); await page.waitForTimeout(500);
await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(900);
const rD = await recOf(ids.d); const s3d = rD && rD.sheet && rD.sheet.s3 && rD.sheet.s3.text;
R(!!rD && rD.confirmed === true && /通所時にうかがっている体調は、おおむね「良い」とのことでした。/.test(s3d || '') && !/帰宅時/.test(s3d || ''), 'E1 決まった文: 聞き取りだと分かる文・通所時だけ', s3d);
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
