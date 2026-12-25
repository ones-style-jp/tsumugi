// 2026-12-25 trial828(本部「通所と運動器とかでも、同じ作成日の計画書は一つにまとめるように」)
//   通所介護計画書(tk)・運動器機能向上計画書(uk)それぞれ:
//   A 一覧の知らせ →「これを残してまとめる」→ 1 件に(空いている欄は写す・消した印)
//   B 保存して閉じるとき 同じ作成日がほかにあれば聞く → OK でまとめる
//   C 作る・見直すとき いちばん新しい計画書が今日なら それを開く(増やさない)
//   実行: node chk/chk_1225plandup.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const dialogs = [];
const newPage = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, ampm: 'AM', t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ld = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const jst = new Date(Date.now() + 9 * 3600e3); const TODAY = `令和${jst.getUTCFullYear() - 2018}年${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日`;
const CASES = [
  { tid: 'tk', key: 'tsushoKeikakuRecords', view: 'tsusho_keikaku', care: /要介護/, save: 'tk-save-close', goal: 'longGoal', fill: 'kazokuKibou' },
  { tid: 'uk', key: 'undoukiRecords', view: 'undouki_keikaku', care: /要支援|事業対象/, save: 'uk-save', goal: 'longGoal', fill: 'ikou' },
];
for (const C of CASES) {
  const { ctx, page } = await newPage();
  const pid = await page.evaluate((C) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const p = d.patients.filter(x => x.status === '利用中' && new RegExp(C.care).test(x.careLevel || ''))[0];
    d.systemSettings.undoukiSeparate = true;
    d[C.key] = (d[C.key] || []).filter(r => r.patientId !== p.id);
    const base = { patientId: p.id, author: '' };
    d[C.key].push({ ...base, id: `${C.tid}_${p.id}_a`, createdAt: 1000, _savedAt: 1000, createdDate: '令和8年7月1日', [C.goal]: '検査A目標', [C.fill]: '' });
    d[C.key].push({ ...base, id: `${C.tid}_${p.id}_b`, createdAt: 2000, _savedAt: 2000, createdDate: '令和8年7月1日', [C.goal]: '検査B目標', [C.fill]: '検査 写す文' });
    d[C.key].push({ ...base, id: `${C.tid}_${p.id}_c`, createdAt: 500, _savedAt: 500, createdDate: '令和8年6月1日', [C.goal]: '検査C目標' });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; }, { ...C, care: C.care.source });
  await go(page, C.view, pid); await page.getByTestId(`kk-tab-${C.view}`).click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(700);
  const T = C.tid;
  R((await page.getByTestId(`${T}-dup-group`).count()) === 1 && (await page.getByTestId(`${T}-dup-rec`).count()) === 2 && /令和8年7月1日（2 件）/.test(await page.getByTestId(`${T}-dup`).innerText().catch(() => '')), `${T} A 一覧に「作成日が同じ計画書」の知らせ`);
  dialogs.length = 0; await page.getByTestId(`${T}-dup-rec`).filter({ hasText: '検査A目標' }).getByTestId(`${T}-dup-keep`).click(); await page.waitForTimeout(800);
  let d = await ld(page); let rs = (d[C.key] || []).filter(r => r.patientId === pid); const a = rs.find(r => r.id === `${T}_${pid}_a`);
  R(dialogs.some(m => /1 つにまとめます/.test(m)) && rs.length === 2 && a && a[C.fill] === '検査 写す文' && a[C.goal] === '検査A目標' && !rs.some(r => r.id === `${T}_${pid}_b`), `${T} A 選んだ方を残し 空いている欄は写す`, { n: rs.length });
  R(!!(((d.deletedIds || {})[C.key] || {})[`${T}_${pid}_b`]) && (await page.getByTestId(`${T}-dup`).count()) === 0, `${T} A 消した方に印・知らせが消える`);
  await page.evaluate(([pid, TODAY, C]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d[C.key].push({ patientId: pid, id: `${C.tid}_${pid}_d`, createdAt: Date.now() - 60000, _savedAt: Date.now() - 60000, createdDate: TODAY, [C.goal]: '検査D目標', author: '' });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [pid, TODAY, { ...C, care: '' }]);
  await go(page, C.view, pid); await page.getByTestId(`kk-tab-${C.view}`).click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(700);
  await page.getByTestId('kk-flow-blank').first().click(); await page.waitForTimeout(1200);
  dialogs.length = 0; await page.getByTestId(C.save).first().click(); await page.waitForTimeout(1000);
  d = await ld(page); rs = (d[C.key] || []).filter(r => r.patientId === pid && r.createdDate === TODAY);
  R(dialogs.some(m => /同じ作成日（/.test(m) && /ほかに 1 件/.test(m)) && rs.length === 1 && rs[0].id !== `${T}_${pid}_d` && rs[0][C.goal] === '検査D目標', `${T} B 保存して閉じるとき聞かれ OK で 1 つに`, { n: rs.length, dl: dialogs.slice(-1).map(x => x.slice(0, 60)) });
  const n0 = (d[C.key] || []).filter(r => r.patientId === pid).length;
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(1200);
  const v = await page.locator('textarea, input').evaluateAll(es => es.map(e => e.value));
  R(v.includes('検査D目標'), `${T} C いちばん新しい計画書が今日なら それを開く`);
  dialogs.length = 0; await page.getByTestId(C.save).first().click(); await page.waitForTimeout(900);
  d = await ld(page);
  R((d[C.key] || []).filter(r => r.patientId === pid).length === n0 && !dialogs.some(m => /同じ作成日/.test(m)), `${T} C 保存しても増えない`, n0);
  await ctx.close();
}
console.log(`ok ${ok} / NG ${ng}`); console.log('DONE');
await b.close(); process.exit(ng ? 1 : 0);
