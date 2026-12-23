// 2026-12-23(本部「日誌の生活相談員に 同じ方が 2 人いる。12/1〜12/18 は 2 人、それ以降は 1 人」)
//   名簿で 同じ名前の行を 1 行にまとめた方(主 = 管理者・副 = 生活相談員)は、まとめる前の日は「生活相談員の行」も在籍のまま。
//   日誌の生活相談員の欄に「生活相談員の行」と「管理者の行(副 = 生活相談員)」が 別々に並んでいた → 同じ名前は 1 つに。
//   実行: node chk/chk_1223diarydup.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, name, extra) => { if (c) { ok++; console.log('  ok  ', name); } else { ng++; console.log('  NG  ', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const w = (ms) => new Promise(r => setTimeout(r, ms));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sh = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const _t = new Date(); const _d1 = new Date(_t); _d1.setDate(_t.getDate() - 9); while (_d1.getDay() === 0 || _d1.getDay() === 6 || _d1.getDay() === 1) _d1.setDate(_d1.getDate() - 1); // 過去の 火〜金
const T = iso(_t), D1 = iso(_d1), Y = sh(T, -1);
const b = await chromium.launch();
let page = null;
const open = async (vp, staff, logs) => { const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(700);
  await page.evaluate(([staff, logs]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    d.diarySettings = { ...(d.diarySettings || {}), staff }; d.diaryLogs = { ...(d.diaryLogs || {}), ...logs };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [staff, logs]);
  return ctx; };
const goDiary = async (date) => { await page.evaluate((date) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'diary', pid: null, date, ampm: 'AM', t: Date.now() })), date); await page.reload({ waitUntil: 'networkidle' }); await w(2200); };
// 名前の字が 髙 / 高 で違っていても 同じ方
const staff = [
  { id: 'ds_a', role: '管理者', role2: '生活相談員', name: '検査 髙任', ampm: 'both' },     // 1 行にまとめた行(副 = 生活相談員)
  { id: 'ds_b', role: '生活相談員', role2: '', name: '検査 高任', ampm: 'both', _to: Y },   // まとめる前の 生活相談員の行(きのうまで)
  { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' } ];
const names = async (role) => (await page.getByTestId(`diary-staffbox-${role}`).first().innerText()).split(/\n/).map(x => x.trim()).filter(x => /検査/.test(x));
const boxOn = async (role) => page.getByTestId(`diary-staffbox-${role}`).first().evaluate(el => [...el.querySelectorAll('input[type=checkbox]')].map(c => c.checked));

let ctx = await open({ width: 1366, height: 1000 }, staff, { [`${D1}_AM`]: { staff: {} } });
await goDiary(D1);
const i1 = await names('生活相談員'), i2 = await names('管理者');
R(i1.length === 1, 'まとめる前の日: 生活相談員の欄に 同じ方は 1 回だけ(直す前は 2 回)', i1);
R(i2.length === 1, '管理者の欄には 今までどおり 1 回', i2);
R((await names('介護職員')).length === 1, 'ほかの方は そのまま');
await goDiary(T); const i3 = await names('生活相談員'); R(i3.length === 1 && /髙任/.test(i3[0]), '今日(前の行の在籍が終わったあと)も 1 回', i3);
await ctx.close();

// チェックの入っている行を残す(チェックが消えて見えない)
ctx = await open({ width: 390, height: 844 }, staff, { [`${D1}_AM`]: { staff: { ds_a: true, 'ds_a@sub:生活相談員': true }, staffSubV: 1 } });
await goDiary(D1);
const pa = page.getByTestId('dpc-staff-ds_a'), pb = page.getByTestId('dpc-staff-ds_b');
R(await pa.count() === 2 && await pb.count() === 0 && (await pa.nth(1).getAttribute('aria-pressed')) === 'true', 'スマホ: 副の役職の行にチェックがあれば その行を残す(チェックつき)', [await pa.count(), await pb.count()]);
await ctx.close();
ctx = await open({ width: 390, height: 844 }, staff, { [`${D1}_AM`]: { staff: { ds_b: true } } });
await goDiary(D1);
R(await page.getByTestId('dpc-staff-ds_b').count() === 1 && await page.getByTestId('dpc-staff-ds_a').count() === 1 && (await page.getByTestId('dpc-staff-ds_b').getAttribute('aria-pressed')) === 'true', 'スマホ: 主の役職の行にチェックがあれば その行を残す');
await ctx.close();
// 押したら その行にチェックが入り、開き直しても 1 回のまま
ctx = await open({ width: 390, height: 844 }, staff, { [`${D1}_AM`]: { staff: {} } });
await goDiary(D1);
await page.getByTestId('dpc-staff-ds_b').click(); await w(600); await page.keyboard.press('Escape').catch(() => {});
const tm = page.locator('button', { hasText: /^(スキップ|閉じる|キャンセル)$/ }); if (await tm.count()) await tm.first().click().catch(() => {}); await w(1500);
const st = await page.evaluate((k) => ((JSON.parse(localStorage.getItem('daycareAppData_v3')).diaryLogs || {})[k] || {}).staff || {}, `${D1}_AM`);
R(st.ds_b === true && await page.getByTestId('dpc-staff-ds_b').count() === 1 && await page.locator('[data-testid^="dpc-staff-ds_a"]').count() === 1, '押すと 出ている行にチェックが入る(同じ方は 1 回のまま)', st);
await ctx.close();
// ---- 名前が空の管理者の行(本部の閲覧用の行)が先にあっても、「〇〇は上記記録を確認しました」は 名簿の管理者 ----
ctx = await open({ width: 1366, height: 1000 }, [
  { id: 'ds_sync_hq_viewer', role: '管理者', name: '' },
  { id: 'ds_n', role: '管理者', role2: '', name: '検査 新任', ampm: 'both' },
  { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' } ], {});
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), manager: '検査 古い' }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
await goDiary(T);
{ const ml = ((await page.locator('text=は上記記録を確認しました').first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim(); R(/検査 新任は上記記録を確認しました/.test(ml), '名前が空の管理者の行があっても 日誌の管理者は 名簿の管理者(事業所情報の前の名前にならない)', ml); }
await ctx.close();

await b.close();
console.log(`\n結果: ok ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
