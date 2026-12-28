// 2026-12-28 trial843(本部「月の途中で まだ残りの通所があるときは 回数を出さない。その方の最後の予定の日が終わってから作れば 回数を載せてよい」
//   「『○日は』と細かく日付を並べない」「『転倒や痛みはありませんでした』は そもそも入れなくていい」「『〜との記録がありました』ではなく『〜そうです』」)
//   AI は /api/ai-draft を差し替える(本物の AI は呼ばない)。時計は 2026-12-30(水)10 時。対象月は 2026-12(月の途中)。
//   甲 = 火・金(最後の予定 12/29 まで 全部 記録あり)→ 回数を書いてよい  乙 = 火・木(12/31 が残っている)→ 回数を書かない
//   丙 = 火・金 + 12/31 に振替の予定 → 回数を書かない  丁 = 火・木(AI を使わずに確定)
//   A 渡す文(甲): 「予定9回のうち9回」・「すべて終わっている」  B 渡す文(乙・丙): 数字を渡さない・回数を書かない決まり・体調の行に回数なし
//   C 渡す文(共通): 日付を書かない・記録がありましたと書かない・起きなかったことを並べない・足された病名に日付なし
//   D 返ってきた文の網: 乙は 回数を外す / 甲は そのまま / 無かったことだけの文を落とす / 「〜との記録がありました」→「〜とのことでした」
//   E 下書きに控える印(monUse.nc)と 知らせ: 回数を書かずに作った下書きは あとで回数が変わっても 知らせない
//   F 決まった文(丁): 回数の文を出さない
//   実行: node chk/chk_1228mon843.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-30T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
const REPLY = { s1: { sel: '実施できた', text: '12月は30日までに9回ご利用されました。持久力の運動に取り組まれました。' }, goal: { sel: '一部達成', text: '持久力の運動を続けられました。' }, s2: { sel: '', text: '' },
  s3: { sel: '変化なし', text: '通所時にうかがった体調は、9回とも「良い」とのことでした。転倒や痛みはありませんでした。メロンパンをやめて2kg痩せたとの記録がありました。' }, s4: { sel: 'このまま継続', text: '持久力の運動を続けます。' }, check: [] };
const REPLY_C = { ...REPLY, s3: { sel: '変化なし', text: '気になる変化は見られませんでした。' } };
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
  const TF = ['', '', 'AM', '', '', 'AM', ''], TT = ['', '', 'AM', '', 'AM', '', ''];
  [A, B, C, D].forEach(p => { p.scheduleAmPm = (p === B || p === D) ? TT : TF; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-04-01'; delete p.endDate; p.status = '利用中'; p.kiou = ''; p.changeLog = []; p.docUpdates = [];
    p.personalFile = { ...(p.personalFile || {}), supportProgress: [], supportProgressHidden: [], faceSheet: { ...((p.personalFile || {}).faceSheet || {}), kiou: '' } }; });
  A.name = '検査 甲'; B.name = '検査 乙'; C.name = '検査 丙'; D.name = '検査 丁';
  A.kiou = '高血圧、脊柱管狭窄症'; A.changeLog = [{ date: '2026-12-05', field: 'kiou', label: '既往歴', oldValue: '高血圧', newValue: '高血圧、脊柱管狭窄症', note: '' }];
  const ids = new Set([A.id, B.id, C.id, D.id]);
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => !ids.has(t.patientId)); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => !ids.has(t.patientId));
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) { [A, B, C, D].forEach(p => delete d.monthlyShifts[k][p.id]); } });
  d.monthlyShifts['2026-12'] = { ...(d.monthlyShifts['2026-12'] || {}), [C.id]: { '31_AM': '振' } }; // 丙: 12/31 に振替の予定(まだ来ていない)
  let n = 0; const mk = (pid, day) => ({ id: 'chk843_' + (n++), patientId: pid, date: `12月${day}日`, year: Y, status: '出席', bpUpSt: '122', bpDnSt: '72', plSt: '74', temp: '36.4', kibunArrival: 'good', exercises: { u1: '5分' } });
  [1, 4, 8, 11, 15, 18, 22, 25, 29].forEach(day => { d.ticketRecords.push(mk(A.id, day)); d.ticketRecords.push(mk(C.id, day)); });
  [1, 3, 8, 10, 15, 17, 22, 24, 29].forEach(day => { d.ticketRecords.push(mk(B.id, day)); d.ticketRecords.push(mk(D.id, day)); });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { a: A.id, b: B.id, c: C.id, d: D.id };
});
const open = async (ym) => { await page.evaluate(([ym]) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym, filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); }, [ym || '2026-12']);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const rowOf = (nm) => page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first();
const ai = async (names) => { for (const nm of names) { const row = rowOf(nm); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(150); }
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3500);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptFor = (nm) => { const x = sent.filter(s => String((((s.messages || [])[0]) || {}).content || '').includes(`利用者: ${nm}`)).pop(); return x ? String(x.messages[0].content) : ''; };
const recOf = (id, period) => page.evaluate(([id, period]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === period) || null; }, [id, period || '2026年12月']);
const confBtnOf = (nm) => rowOf(nm).locator('button[title^="内容を確定します"], button[title^="クリックで確定を解除"]').first();
const line = (t, head) => (t.split('\n').find(l => l.startsWith(head)) || '');

const ids = await seed(); if (!ids) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
await open('2026-12'); const went = await ai(['検査 甲', '検査 乙', '検査 丙']);
const tA = promptFor('検査 甲'), tB = promptFor('検査 乙'), tC = promptFor('検査 丙');
R(went && !!tA && !!tB && !!tC, 'AI の下書きを呼べた(3 名ぶん)', sent.length);
// A 甲: 予定が全部終わっている → 回数を書いてよい
R(/^通所実績: 予定9回（基本利用日の数・休業日を除く）のうち9回ご利用/.test(line(tA, '通所実績:')), 'A1 最後の予定の日まで終わった方: 「予定9回のうち9回」を渡す', line(tA, '通所実績:').slice(0, 70));
R(/この方の当月の予定は、すべて終わっている。回数は「予定○回のうち○回ご利用」と、月が終わったときと同じ書き方でよい。/.test(tA) && !/当月の予定がまだ残っています/.test(tA) && /12月31日は実施日より後/.test(tA), 'A2 決まり: 月の途中でも 回数を書いてよい(先の日のことは書かない は残る)');
R(/\n通所時: 毎回「良い」/.test(tA) /* trial850: 毎回 同じ答えなら 回数を渡さない */ && /【この方は当月に 9 回ご利用があります】/.test(tA) && /利用の回数、お休みの回数と理由、行った訓練の種類を書く。/.test(tA), 'A3 体調の行・②の決まり・①の役割は 回数つきのまま');
// B 乙・丙: 予定が残っている → 回数を書かない
R(/^通所実績: 当月に通所あり。この方の当月の予定は、まだ1回残っている。このため、文には利用の回数・お休みの回数を書かない/.test(line(tB, '通所実績:')) && !/[0-9]回ご利用/.test(line(tB, '通所実績:')), 'B1 予定が残っている方(12/31 が残り): 数字を渡さない', line(tB, '通所実績:').slice(0, 60));
R(/【この方は、当月の予定がまだ残っています】利用の回数・お休みの回数を、どの欄にも書かない/.test(tB) && /「○日までに」「○日時点で」「これまでのところ」とも書かない。/.test(tB) && !/までに○回ご利用」と書く/.test(tB), 'B2 決まり: 回数を書かない・「○日までに」とも書かない');
R(/\n通所時: 毎回「良い」\n/.test(tB) /* trial850 */ && !/回うかがった/.test(tB) && /【この方は当月に 2 回以上ご利用があります（回数は文に書かない）】/.test(tB) && /行った訓練の種類を書く。お休みがあれば、その理由も書く。利用の回数・お休みの回数は書かない/.test(tB), 'B3 体調の行・②の決まり・①の役割に 回数が無い');
R(/^お休み（欠席・長期のお休みの記録がある回）: いまのところ記録なし（「休まず」とは書かない）/.test(line(tB, 'お休み（')), 'B4 お休みの行も 回数なし', line(tB, 'お休み（').slice(0, 60));
R(/^通所実績: 当月に通所あり。この方の当月の予定は、まだ1回残っている。/.test(line(tC, '通所実績:')) && /当月の予定がまだ残っています/.test(tC), 'B5 基本の曜日は終わっていても、先の日に振替の予定がある方は 回数を書かない', line(tC, '通所実績:').slice(0, 50));
// C 共通の決まり
R(/日付（「11月2日に」「2日には」）は書かない。/.test(tA) && /日ごとの記録を順に並べない/.test(tA) && /日付を書いてよいのは、転倒・けが、入院・退院・手術、長期のお休みの始まり、利用の終了だけ。/.test(tA), 'C1 日付を書かない(転倒・入院 などだけ)');
R(/「〜との記録がありました」「〜と記録されています」「記録では〜」と書かない。/.test(tA) && /良い例:「メロンパンをやめて2kg痩せたそうです」/.test(tA), 'C2 「〜との記録がありました」と書かない');
R(/起きなかったことを並べない。/.test(tA) && /無かったこと（転倒・痛み・発熱 など）を並べて欄をうめない。/.test(tA), 'C3 起きなかったことを並べない');
R(/\n当月にフェイスシートへ足された病名（いつ診断されたかは、ここからは分からない）: 脊柱管狭窄症\n/.test(tA) && !/に追記）/.test(tA) && /フェイスシートに書いた日は、診断の日ではないので書かない。/.test(tA), 'C4 足された病名に 書いた日を付けない', line(tA, '当月にフェイスシートへ').slice(0, 70));
R(!/日付を添えて、起きた順に/.test(tA) && !/その日の日付と数値を添える/.test(tA) && !/「3日はお休みで、8日は通所され、10日はお休みでした」/.test(tA), 'C5 日付を並べさせる前の言い回しが 残っていない');
// D 返ってきた文の網
const rA = await recOf(ids.a), rB = await recOf(ids.b), rC = await recOf(ids.c); const sa = rA && rA.sheet, sb = rB && rB.sheet, sc = rC && rC.sheet;
R(!!sb && sb.s1.text === '12月はご利用されました。持久力の運動に取り組まれました。', 'D1 予定が残っている方: ① の回数と「○日までに」を外して保存', sb && sb.s1.text);
R(!!sb && sb.s3.text === '通所時にうかがった体調は、いずれも「良い」とのことでした。メロンパンをやめて2kg痩せたとのことでした。', 'D2 「9回とも」→「いずれも」・無かったことの文を落とす・「〜との記録がありました」→「〜とのことでした」', sb && sb.s3.text);
R(!!sa && sa.s1.text === '12月は30日までに9回ご利用されました。持久力の運動に取り組まれました。' && sa.s3.text === '当月、既往歴に脊柱管狭窄症が加わりました。通所時にうかがった体調は、毎回「良い」とのことでした。メロンパンをやめて2kg痩せたとのことでした。' /* trial850: 体調の「9回とも」は「毎回」に */, 'D3 予定が全部終わった方: 回数は そのまま(無かったことの文は 落とす)・trial844: 足された病名が文に無ければ ④ の先頭に足す', sa && [sa.s1.text, sa.s3.text]);
R(!!sc && sc.s3.text === 'お変わりなく通所されました。' && sc.s3.sel === '変化なし', 'D4 ④ が 無かったことだけのとき:「お変わりなく通所されました。」', sc && sc.s3.text);
// E 控える印と 知らせ
R(!!rB && rB.monUse && rB.monUse.n === 9 && rB.monUse.nc === true && !!rC && rC.monUse && rC.monUse.nc === true && !!rA && rA.monUse && rA.monUse.n === 9 && !rA.monUse.nc, 'E1 回数を書かずに作った下書きに 印(nc)。回数を書いた下書きには 付かない', [rA && rA.monUse, rB && rB.monUse, rC && rC.monUse]);
await page.evaluate(([a, bb]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); (d.monitoringRecords || []).forEach(r => { if (r.period !== '2026年12月') return; if (r.patientId === a) r.monUse = { n: 7 }; if (r.patientId === bb) r.monUse = { n: 7, nc: true }; }); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [ids.a, ids.b]);
await open('2026-12');
R(await page.locator(`[data-testid="mon-stale-${ids.a}"]`).count() === 1 && await page.locator(`[data-testid="mon-stale-${ids.b}"]`).count() === 0, 'E2 下書きのあとに回数が増えたとき: 回数を書いた下書きには知らせ・書かなかった下書きには 出さない');
// F 決まった文
await confBtnOf('検査 丁').click(); await page.waitForTimeout(500);
await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(900);
const rD = await recOf(ids.d); const s1d = rD && rD.sheet && rD.sheet.s1 && rD.sheet.s1.text, s3d = rD && rD.sheet && rD.sheet.s3 && rD.sheet.s3.text;
R(!!rD && rD.confirmed === true && !!s1d && !/[0-9]+回/.test(s1d) && !/までに/.test(s1d), 'F1 決まった文(予定が残っている方): ① に回数を出さない', s1d);
R(!!s3d && !/大きな変化は見られませんでした/.test(s3d) && /通所時にうかがっている体調は、おおむね「良い」とのことでした。/.test(s3d), 'F2 決まった文の ④:「大きな変化は見られませんでした」を足さない', s3d);
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
