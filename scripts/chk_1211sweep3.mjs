// 2026-12-11 1211a 総点検で見つけた不具合の直し(その 4・「足す」を押さずに保存すると、打った項目が入らない)
//   ① 興味・関心チェックシート: 「項目を追加」の欄に打って「＋ 追加」を押さずに「一時保存」→ 足した項目として保存される・欄は空に戻る・再読み込みのあとも出る
//   ② カレンダーのタスク: チェック項目の欄に打って「足す」を押さずに「保存」→ その項目も入る・次に開いた入力画面の欄は空(前の文字を持ちこさない)
//   実行: node chk/chk_1211sweep3.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
await pickStaff();
const go = async (view, pid = null, pre = null) => {
  await page.evaluate(({ view, pid, pre }) => { sessionStorage.clear(); if (pre) sessionStorage.setItem(pre[0], pre[1]); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid, pre });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2300); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
};
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3') || 'null'));
// ① 興味・関心チェックシート
try {
  await go('kyomi_kanshin', 2); await page.locator('button:visible', { hasText: /新規作成/ }).first().click(); await page.waitForTimeout(700);
  const add = page.locator('input[placeholder="項目を追加（例：陶芸）"]');
  await add.fill('検査の趣味A'); await page.locator('button:visible', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(900);
  let r = ((await data()).kyomiKanshinRecords || []).filter(x => x.patientId === 2);
  ok(r.length === 1 && (r[0].custom || []).some(c => c.name === '検査の趣味A'), `① 「＋ 追加」を押さずに一時保存 → 足した項目として保存される (${JSON.stringify(r[0] && r[0].custom)})`);
  ok(await add.inputValue() === '' && await page.locator('input[value="検査の趣味A"]:visible').count() + await page.getByText('検査の趣味A').count() >= 1, `① 欄は空に戻り、足した項目の行に出る (欄 ${JSON.stringify(await add.inputValue())})`);
  await page.locator('button:visible', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(700);
  r = ((await data()).kyomiKanshinRecords || []).filter(x => x.patientId === 2);
  ok((r[0].custom || []).filter(c => c.name === '検査の趣味A').length === 1, `① もう一度 一時保存しても 2 重に足されない (${(r[0].custom || []).length} 件)`);
  await go('kyomi_kanshin', 2); await page.locator('button:visible', { hasText: /^(編集|続きから作成)$/ }).first().click(); await page.waitForTimeout(700);
  ok(await page.locator('input[value="検査の趣味A"]:visible').count() + await page.getByText('検査の趣味A').count() >= 1, '① 再読み込みして開き直しても、足した項目が出る');
} catch (e) { ok(false, `① 台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
// ② カレンダーのタスクのチェック項目
try {
  const M = '[data-testid="sch-modal-save"]';
  const open = async () => { await go('schedule', null, ['tsumugiSchDay', '2026-12-17']); };
  const setTitle = async (t) => { const el = page.locator('[data-testid="sch-modal"] input:not([type="date"]):not([type="time"]):not([type="number"]):not([type="hidden"])').first(); await el.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); await page.keyboard.type(t, { delay: 12 }); };
  await open(); await page.locator('[data-testid="sch-task-add"]').first().click(); await page.locator(M).waitFor({ timeout: 8000 });
  await setTitle('検査タスク CK1');
  const nw = page.locator('[data-testid="sch-ck-new"]');
  await nw.click(); await page.keyboard.type('手順 1', { delay: 12 }); await page.locator('[data-testid="sch-ck-add"]').click();
  await nw.click(); await page.keyboard.type('足すを押していない手順 2', { delay: 12 });
  await page.locator(M).click(); await page.waitForTimeout(1000);
  const ev = ((await data()).scheduleEvents || []).find(x => x.title === '検査タスク CK1');
  const texts = ((ev && ev.checklist) || []).map(c => c.text);
  ok(!!ev, '② 用意: タスクが保存された');
  ok(texts.length === 2 && texts[0] === '手順 1' && texts[1] === '足すを押していない手順 2', `② 「足す」を押していない項目も保存に入る (${JSON.stringify(texts)})`);
  ok(new Set(((ev && ev.checklist) || []).map(c => c.id)).size === texts.length, '② 項目の番号が重ならない');
  await open(); await page.locator('[data-testid="sch-task-add"]').first().click(); await page.locator(M).waitFor({ timeout: 8000 });
  ok(await nw.inputValue() === '', `② 次に開いた入力画面の欄は空 (${JSON.stringify(await nw.inputValue())})`);
  // 打ちかけて閉じ、別のタスクを新しく作る → 前の文字を持ちこさない
  await nw.click(); await page.keyboard.type('閉じる前の打ちかけ', { delay: 10 });
  await page.locator('[data-testid="sch-modal-close"]').first().click(); await page.waitForTimeout(500);
  await page.locator('[data-testid="tsu-guard-discard"]').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400); // trial727 から: 打ちかけがあると「保存していません」と聞く → 保存せずに閉じる
  await page.locator('[data-testid="sch-task-add"]').first().click(); await page.locator(M).waitFor({ timeout: 8000 });
  ok(await nw.inputValue() === '', `② 打ちかけて閉じたあと、新しく開いた入力画面の欄は空 (${JSON.stringify(await nw.inputValue())})`);
} catch (e) { ok(false, `② 台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
