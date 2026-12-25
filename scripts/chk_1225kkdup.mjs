// 2026-12-25 trial827(本部「人によって、個別機能訓練計画書で同じ日のが 2 つあったりする(7 月 1 日とか)。1 つにした方がいい」)
//   A 一覧の知らせ「作成日が同じ計画書があります」→「これを残してまとめる」→ 1 件に(空いている欄は消す方から写す・消した印)
//   B 保存して閉じるとき 同じ作成日がほかにあれば聞く → OK でまとめる
//   C 作る・見直すとき いちばん新しい計画書が今日なら それを開く(増やさない)
//   実行: node chk/chk_1225kkdup.mjs --port 4175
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
{
  const { ctx, page } = await newPage();
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const p = d.patients.filter(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''))[0];
    d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true };
    d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(r => r.patientId !== p.id);
    const base = { patientId: p.id, author: '', authorJob: '機能訓練指導員', programs: [{ content: '', point: '', freqWeek: '', time: '', person: '機能訓練指導員' }] };
    d.kinouKeikakuRecords.push({ ...base, id: `kk_${p.id}_a`, createdAt: 1000, _savedAt: 1000, createdDate: '令和8年7月1日', shortKinou: '検査A目標', kazokuKibou: '' });
    d.kinouKeikakuRecords.push({ ...base, id: `kk_${p.id}_b`, createdAt: 2000, _savedAt: 2000, createdDate: '令和8年7月1日', shortKinou: '検査B目標', kazokuKibou: '検査 家族の希望' });
    d.kinouKeikakuRecords.push({ ...base, id: `kk_${p.id}_c`, createdAt: 500, _savedAt: 500, createdDate: '令和8年6月1日', shortKinou: '検査C目標' });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await go(page, 'kinou_keikaku', pid); await page.getByTestId('kk-tab-kinou_keikaku').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(600);
  // A
  R((await page.getByTestId('kk-dup-group').count()) === 1 && (await page.getByTestId('kk-dup-rec').count()) === 2 && /令和8年7月1日（2 件）/.test(await page.getByTestId('kk-dup').innerText()), 'A 一覧に「作成日が同じ計画書」の知らせ(7 月 1 日 2 件)');
  dialogs.length = 0; await page.getByTestId('kk-dup-rec').filter({ hasText: '検査A目標' }).getByTestId('kk-dup-keep').click(); await page.waitForTimeout(800);
  let d = await ld(page); let rs = (d.kinouKeikakuRecords || []).filter(r => r.patientId === pid);
  const a = rs.find(r => r.id === `kk_${pid}_a`);
  R(dialogs.some(m => /1 つにまとめます/.test(m) && /空いている 1 欄/.test(m)) && rs.length === 2 && a && a.kazokuKibou === '検査 家族の希望' && a.shortKinou === '検査A目標' && !rs.some(r => r.id === `kk_${pid}_b`), 'A 選んだ方を残し 空いている欄は消す方から写す', { n: rs.length, dl: dialogs.slice(-1) });
  R(!!(((d.deletedIds || {}).kinouKeikakuRecords || {})[`kk_${pid}_b`]) && (await page.getByTestId('kk-dup').count()) === 0, 'A 消した方に印(ほかの端末でも消える)・知らせが消える');
  // B
  await page.evaluate(([pid, TODAY]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.kinouKeikakuRecords.push({ patientId: pid, id: `kk_${pid}_d`, createdAt: Date.now() - 60000, _savedAt: Date.now() - 60000, createdDate: TODAY, shortKinou: '検査D目標', kazokuKibou: '', author: '', programs: [] });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [pid, TODAY]);
  await go(page, 'kinou_keikaku', pid); await page.getByTestId('kk-tab-kinou_keikaku').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(600);
  await page.getByTestId('kk-flow-blank').first().click(); await page.waitForTimeout(1000);
  dialogs.length = 0; await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(900);
  d = await ld(page); rs = (d.kinouKeikakuRecords || []).filter(r => r.patientId === pid && r.createdDate === TODAY);
  R(dialogs.some(m => /同じ作成日（/.test(m) && /ほかに 1 件/.test(m)) && rs.length === 1 && rs[0].id !== `kk_${pid}_d` && rs[0].shortKinou === '検査D目標', 'B 保存して閉じるとき聞かれ、OK で 1 つに(いま書いた方を残し 空いている欄は写す)', { n: rs.length, dl: dialogs.slice(-1) });
  // C
  const n0 = (d.kinouKeikakuRecords || []).filter(r => r.patientId === pid).length;
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(1000);
  const v = await page.locator('[data-kk-edit] textarea, [data-kk-edit] input').evaluateAll(es => es.map(e => e.value));
  R(v.includes('検査D目標') && v.includes(TODAY), 'C いちばん新しい計画書が今日なら 新しく作らずに それを開く');
  dialogs.length = 0; await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(800);
  d = await ld(page);
  R((d.kinouKeikakuRecords || []).filter(r => r.patientId === pid).length === n0 && !dialogs.some(m => /同じ作成日/.test(m)), 'C 保存しても増えない(聞かれない)', n0);
  await ctx.close();
}
console.log(`ok ${ok} / NG ${ng}`); console.log('DONE');
await b.close(); process.exit(ng ? 1 : 0);
