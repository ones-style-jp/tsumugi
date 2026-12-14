// 2026-12-14 trial749(本部「アップデートのお知らせ 70 件がバーっと 1 段落・カレンダー/特記 … がバラバラ。項目ごとにまとめて」):
//   お知らせの小窓を 種類ごと → 項目(画面)ごとに並べる・上に項目の札・探すための言葉を出さない・new/fix/feature の種類も出す(前は出ていなかった)
//   実行: node chk/chk_1214t749.mjs --port 4175 [notes.json]
import { chromium } from 'playwright';
import fs from 'node:fs';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4173'; })();
const NOTES = process.argv.find(a => a.endsWith('.json')) || '';
const notes = JSON.parse(fs.readFileSync(NOTES, 'utf8'));
const main = notes.notes[0]; const NI = main.items.length; const TOP = [...new Set(main.items.map(x => x.topic))];
const b = await chromium.launch(); let n = 0, fails = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
async function start(vp) {
  const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.route('**/update-notes.json*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(notes) }));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await page.locator('button', { hasText: /つむぎ運営からのお知らせ/ }).first().click().catch(() => {}); await page.waitForTimeout(500);
  return { ctx, page }; }
const openRow = async (page, day) => { let row = page.getByTestId(`home-dev-row-upd-day-${day}`); if (!(await row.count())) { await page.locator('button', { hasText: /つむぎ運営からのお知らせ/ }).first().click().catch(() => {}); await page.waitForTimeout(400); }
  row = page.getByTestId(`home-dev-row-upd-day-${day}`); if (!(await row.count())) { const past = page.locator('button', { hasText: /過去のお知らせ/ }); if (await past.count()) { await past.first().click(); await page.waitForTimeout(400); } }
  await page.getByTestId(`home-dev-row-upd-day-${day}`).first().click(); await page.waitForTimeout(600); };
{ const { ctx, page } = await start({ width: 1366, height: 900 }); await openRow(page, main.date);
  const det = page.getByTestId('notice-detail'); const tx = await det.innerText();
  ok(await page.getByTestId('notice-items').count() === 1, 'お知らせの小窓に 変更点の一覧が出る');
  const cnt = (await page.getByTestId('notice-count').innerText()).trim();
  ok(new RegExp(`変更点 ${NI}件`).test(cnt) && new RegExp(`${TOP.length} の項目`).test(cnt), `1 行目は「変更点 ${NI}件・${TOP.length} の項目」だけ (${cnt})`);
  ok(!tx.includes(main.body.slice(0, 12)), '探すための言葉(body)は出さない');
  ok((await page.getByTestId('notice-item').count()) === NI, `全部の項目が出る (${await page.getByTestId('notice-item').count()} / ${NI})`);
  const heads = await page.$$eval('[data-testid="notice-topic-head"]', els => els.map(e => e.childNodes[0].textContent.trim()));
  ok(JSON.stringify(heads) === JSON.stringify(TOP), `項目の見出しは お知らせの並びのまま ${heads.length} 個 (${heads.slice(0, 4).join('・')} …)`);
  ok(heads.length === new Set(heads).size, '同じ項目の見出しは 1 つ(バラバラにならない)');
  const chips = await page.getByTestId('notice-topic-chip').count(); ok(chips === TOP.length, `上に 項目の札 ${chips} 個`);
  ok(/新機能/.test(tx) && /変更/.test(tx) && /不具合の修正/.test(tx), '各行に 新機能 / 変更 / 不具合の修正 の印');
  const cal = TOP.indexOf('端末のカレンダーに出す');
  if (cal >= 0) { const box0 = await page.getByTestId(`notice-topic-${cal}`).boundingBox();
    await page.getByTestId('notice-topic-chip').nth(cal).click(); await page.waitForTimeout(900);
    const box1 = await page.getByTestId(`notice-topic-${cal}`).boundingBox(); const dbx = await det.boundingBox();
    ok(box1 && dbx && box1.y >= dbx.y - 2 && box1.y < dbx.y + dbx.height / 2 && box1.y < box0.y, `札を押すと その項目へ送る (${Math.round(box0.y)}→${Math.round(box1.y)})`); }
  await ctx.close(); }
{ const { ctx, page } = await start({ width: 1366, height: 900 }); await openRow(page, '2026-12-13');
  const its = await page.getByTestId('notice-item').count(); const heads = await page.$$eval('[data-testid="notice-topic-head"]', els => els.map(e => e.childNodes[0].textContent.trim()));
  ok(its === 4, `前の形の種類(new / fix / feature)の項目も全部出る (${its} / 4)`);
  ok(JSON.stringify(heads) === JSON.stringify(['送迎表', '日誌']), `項目は「→」の前で分ける (${heads.join('・')})`);
  const t = await page.getByTestId('notice-detail').innerText(); ok(/休み/.test(t) && /座席/.test(t) && !/送迎表 → 休み/.test(t), '「→」の後ろは各行に小さく出す');
  await ctx.close(); }
{ const { ctx, page } = await start({ width: 390, height: 844 }); await openRow(page, main.date);
  const over = await page.evaluate(() => { const d = document.querySelector('[data-testid="notice-detail"]'); return d ? d.scrollWidth - d.clientWidth : 99; });
  ok(over <= 1, `スマホ: 小窓は横にはみ出さない (${over})`);
  const chipH = await page.$$eval('[data-testid="notice-topic-chip"]', els => Math.min(...els.map(e => e.getBoundingClientRect().height)));
  ok(chipH >= 32, `スマホ: 項目の札は押せる高さ (${chipH}px)`);
  await ctx.close(); }
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
