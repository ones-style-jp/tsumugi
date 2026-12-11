// 2026-12-11 1211a 総点検で見つけた不具合の直し(その 2・送迎・予定・連絡の組)
//   ① 各種連絡の送付件数: 消してから 3 → 3(13 にならない)・全部消して 12 → 12(99 にならない)・全角の ５ → 5・空のまま離れたら元の枚数・＋/− は今までどおり
//   ② 災害時の一覧の緊急連絡先の電話がハイフン付きで出る(数字だけで出ていた)
//   ※ 同じ回に直した 3 件は、送迎表のドラッグからの一連が要るので、総点検の台本で確かめた(ここには入れていない):
//     休み連絡の振替の理由の括弧(通院・受診（◯◯）→ 理由欄と連絡事項に正しく出る)・送迎表の「戻す」の一覧が幅 1366 で画面に収まる(右端 1396px → 1357px)・担当者会議記録の出席者「その他」に空白が打てる
//   実行: node chk/chk_1211sweep2.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const go = async (view, date = null) => {
  await page.evaluate(({ view, date }) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, date, ampm: 'AM', t: Date.now() })); }, { view, date });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
};
// ① 送付件数
await go('general_fax');
const pg = page.locator('[data-testid="gf-pages"]');
ok(await pg.count() === 1, '① 送付件数の欄が出ている');
if (await pg.count() === 1) {
  const sheet = async () => { const t = await page.locator('body').innerText(); const m = t.match(/(\d+)\s*枚（表紙含）/); return m ? m[1] : '?'; };
  const blur = async () => { await page.keyboard.press('Tab'); await page.waitForTimeout(300); };
  await pg.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); await page.keyboard.type('3', { delay: 40 }); await blur();
  ok(await pg.inputValue() === '3' && await sheet() === '3', `① 消してから 3 → 3 (欄 ${await pg.inputValue()} / 送付状 ${await sheet()} 枚)`);
  await pg.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Delete'); await page.keyboard.type('12', { delay: 40 }); await blur();
  ok(await pg.inputValue() === '12' && await sheet() === '12', `① 全部消して 12 → 12 (欄 ${await pg.inputValue()} / 送付状 ${await sheet()} 枚)`);
  await pg.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText('５'); await blur();
  ok(await pg.inputValue() === '5' && await sheet() === '5', `① 全角の ５ → 5 (欄 ${await pg.inputValue()} / 送付状 ${await sheet()} 枚)`);
  await pg.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); await blur();
  ok(await pg.inputValue() === '5', `① 空のまま離れたら元の枚数 (欄 ${await pg.inputValue()})`);
  await pg.locator('xpath=following-sibling::button[1]').click(); await page.waitForTimeout(200);
  ok(await pg.inputValue() === '6', `① ＋ は今までどおり (欄 ${await pg.inputValue()})`);
  await pg.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('250', { delay: 40 }); await blur();
  ok(await pg.inputValue() === '99', `① 99 より大きい数は 99 (欄 ${await pg.inputValue()})`);
}
// ② 災害時の一覧: 緊急連絡先の電話(数字だけで持っている)がハイフン付きで出る
await go('emergency'); // 先に各種連絡の画面を離れる(離れる前に用意すると、画面の保存で用意が上書きされることがある)
const seedEmg = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.forEach(p => { p.emergencyContacts = [{ ...((p.emergencyContacts || [])[0] || {}), name: '検査 連絡先', relation: '長男', phone: '', phoneMobile: '09000000061' }]; }); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }); // 一覧に出る方がだれでも確かめられるよう、全員の 1 件目を同じ番号に
const seeded = () => page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.patients || []).some(p => ((p.emergencyContacts || [])[0] || {}).phoneMobile === '09000000061'); } catch { return false; } });
for (let k = 0; k < 3; k++) { await seedEmg(); await go('emergency'); if (await seeded()) break; }
await page.locator('button:visible', { hasText: '安否・連絡先一覧' }).first().click().catch(() => {}); await page.waitForTimeout(800);
const emg = await page.locator('body').innerText();
ok(/検査 連絡先/.test(emg), '② 用意: 一覧に緊急連絡先が出ている');
ok(/090-0000-0061/.test(emg) && !/09000000061/.test(emg), `② 緊急連絡先の電話がハイフン付き (${(emg.match(/検査 連絡先[^\n]{0,30}/) || [''])[0]})`);
const tel = await page.locator('a[href="tel:09000000061"]').count(); ok(tel >= 1, `② 押すと電話をかけられる(リンクは数字のまま) (${tel})`);
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
