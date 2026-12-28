// 2026-12-28 trial845(本部「バイクが 6 分から 8 分に増えました は、1 回だけなのか・ふだんは 6 分で 1 回だけ 8 分なのか・そこからずっと 8 分なのかで 意味が変わる」)
//   AI は /api/ai-draft を差し替える(本物の AI は呼ばない)。時計は 2026-12-28。対象月は 2026-11(前月 10 月は 4 回とも 6 分)。
//   甲 = 1 回だけ 8 分  乙 = 途中から ずっと 8 分  丙 = 日によって 6 分 / 8 分  丁 = ずっと 6 分(前月と同じ)
//   A 渡す文: 「量の様子」に 月の中の推移が言葉で入る(最後の値どうしの「6分→8分」ではない)  B 変わっていない運動は 渡さない  C 書き方の決まり
//   実行: node chk/chk_1228mon845.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-28T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
const REPLY = { s1: { sel: '実施できた', text: '持久力の運動に取り組まれました。' }, goal: { sel: '一部達成', text: '持久力の運動を続けられました。' }, s2: { sel: '', text: '' }, s3: { sel: '変化なし', text: 'お変わりなく通所されました。' }, s4: { sel: 'このまま継続', text: '持久力の運動を続けます。' }, check: [] };
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  const body = JSON.parse(route.request().postData() || '{}'); sent.push(body);
  
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(REPLY) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = () => page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => !/^2026年1[012]月$/.test(x.period));
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[012]/.test(String((h && (h.date || h)) || '')));
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, 4); if (ps.length < 4) return null; const [A, B, C, D] = ps;
  const ss = d.systemSettings; ss.exerciseItems = [{ id: 'u1', name: 'バイク', type: 'text', defaultUnit: '分' }, { id: 'u2', name: 'レッグプレス', type: 'text', defaultUnit: 'kg' }];
  ss.exerciseItemsHistory = []; ss.individualExerciseItems = []; delete ss.exerciseKinds; delete ss.aiUsage; delete ss.monAiSources; ss.addons = { ...(ss.addons || {}), tsusho_keikaku: true };
  [A, B, C, D].forEach(p => { p.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-04-01'; delete p.endDate; p.status = '利用中'; p.kiou = ''; p.changeLog = []; p.docUpdates = [];
    p.personalFile = { ...(p.personalFile || {}), supportProgress: [], supportProgressHidden: [], faceSheet: { ...((p.personalFile || {}).faceSheet || {}), kiou: '' } }; });
  A.name = '検査 甲'; B.name = '検査 乙'; C.name = '検査 丙'; D.name = '検査 丁';
  const ids = new Set([A.id, B.id, C.id, D.id]);
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => !ids.has(t.patientId)); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => !ids.has(t.patientId));
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) { [A, B, C, D].forEach(p => delete d.monthlyShifts[k][p.id]); } });
  let n = 0; const mk = (pid, m, day, bike) => ({ id: 'chk845_' + (n++), patientId: pid, date: `${m}月${day}日`, year: Y, status: '出席', bpUpSt: '122', bpDnSt: '72', plSt: '74', temp: '36.4', kibunArrival: 'good', exercises: { u1: bike, u2: '20kg' } });
  [6, 13, 20, 27].forEach(day => [A, B, C, D].forEach(p => d.ticketRecords.push(mk(p.id, 10, day, '6分'))));
  const NOV = [3, 6, 10, 13, 17, 20, 24, 27]; const SEQ = { a: [6, 6, 8, 6, 6, 6, 6, 6], b: [6, 6, 6, 8, 8, 8, 8, 8], c: [6, 8, 6, 8, 6, 6, 8, 6], d: [6, 6, 6, 6, 6, 6, 6, 6] };
  // 記録は わざと 日付の逆順に入れる(並び順ではなく 日付で見ていることを確かめる)
  [...NOV].reverse().forEach((day) => { const i = NOV.indexOf(day); d.ticketRecords.push(mk(A.id, 11, day, SEQ.a[i] + '分')); d.ticketRecords.push(mk(B.id, 11, day, SEQ.b[i] + '分')); d.ticketRecords.push(mk(C.id, 11, day, SEQ.c[i] + '分')); d.ticketRecords.push(mk(D.id, 11, day, SEQ.d[i] + '分')); });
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

const exLine = (t) => (t.split('\n').find(l => /^運動メニューの変化/.test(l)) || '');
const ids = await seed(); if (!ids) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
await open('2026-11'); const went = await ai(['検査 甲', '検査 乙', '検査 丙', '検査 丁']);
const tA = promptFor('検査 甲'), tB = promptFor('検査 乙'), tC = promptFor('検査 丙'), tD = promptFor('検査 丁');
R(went && !!tA && !!tB && !!tC && !!tD, 'AI の下書きを呼べた(4 名ぶん)', sent.length);
R(/量の様子\(当月の通所ごとの値を 日付順に見たもの\): [^\n]*バイク[^\n]*: 前月は6分／今月はふだんは6分。1回だけ8分の日があった（その後は6分に戻っている）/.test(exLine(tA)), 'A1 1 回だけ 8 分の方:「ふだんは6分。1回だけ8分の日があった」', exLine(tA).slice(0, 130));
R(/バイク[^\n]*: 前月は6分／今月は月の初めは6分、途中から8分（その後は続けて8分）/.test(exLine(tB)), 'A2 途中から ずっと 8 分の方:「月の初めは6分、途中から8分（その後は続けて8分）」', exLine(tB).slice(0, 130));
R(/バイク[^\n]*: 前月は6分／今月は6分の日が多く、ときどき8分の日があった（日によって違う）/.test(exLine(tC)), 'A3 日によって違う方:「6分の日が多く、ときどき8分の日があった」', exLine(tC).slice(0, 130));
R(!/6分→8分/.test(tA + tB + tC) && !/量の変化\(前月→今月\)/.test(tA + tB + tC), 'A4 最後の値どうしの「6分→8分」は 渡さない');
R(/^運動メニューの変化: 前月から運動メニューに大きな変更なし$/.test(exLine(tD)), 'B1 前月と同じで 月の中でも変わらない方: 量の様子を渡さない', exLine(tD).slice(0, 80));
R(!/レッグプレス[^\n；]*: 前月は/.test(exLine(tA)), 'B2 変わっていない運動(レッグプレス 20kg)は 量の様子に出ない');
R(/運動の量は、記録の「量の様子」のとおりに書く。/.test(tA) && /1 回だけ違う日があったとき・日によって違うときは、「増えました」と書かず/.test(tA) && /日によって変えた理由（体調 など）は、特記や体調の理由に書いてあるときだけ添える。/.test(tA), 'C1 書き方の決まり(1 回だけ・日によって違うときは「増えました」と書かない)');
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
