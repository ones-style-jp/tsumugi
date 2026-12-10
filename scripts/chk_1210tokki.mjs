// 2026-12-10 1210c / trial719(本部「欠席にして特記に入力したあと、出席に戻すと特記が空白に戻る。空にするか残すか選べるように」):
//   ① 欠席(特記あり)→ 出席: 小窓が出て特記の内容が見える ② やめる → 欠席のまま・特記もそのまま
//   ③ 特記を残す → 出席になり特記は残る(保存後も) ④ 特記を空にする → 出席になり特記は空 ⑤ 特記が空の欠席 → 聞かずに出席
//   実行: node scripts/chk_1210tokki.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const go = async (view) => { await page.evaluate((view) => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, t: Date.now() })); }, view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
await go('record');
await page.locator('#record-table tr[data-rv-pid]').first().waitFor({ timeout: 10000 });
const pids = await page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].filter(tr => tr.getAttribute('data-rv-status') === '出席').slice(0, 4).map(tr => tr.getAttribute('data-rv-pid')));
r.have_rows = pids.length === 4;
// 下ごしらえ: 4 人を今日 欠席に(3 人は特記あり・1 人は特記なし)
const TK = ['検査の特記 その1', '検査の特記 その2', '検査の特記 その3', ''];
await page.evaluate(([pids, TK]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = new Date(); const y = now.getFullYear(), m = now.getMonth() + 1, dd = now.getDate(); const label = `${m}月${dd}日`;
  pids.forEach((pid, i) => { const p = d.patients.find(x => String(x.id) === String(pid)); let rec = (d.ticketRecords || []).find(x => String(x.patientId) === String(pid) && x.date === label && (!x.year || Number(x.year) === y));
    if (!rec) { rec = { id: `tr_${p.id}_${y}_${m}_${dd}`, patientId: p.id, date: label, year: y }; d.ticketRecords.push(rec); }
    rec.status = '欠席'; rec.tokki = TK[i]; });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [pids, TK]);
await go('record'); await page.locator('#record-table tr[data-rv-pid]').first().waitFor({ timeout: 10000 });
const sel = (pid) => page.locator(`#record-table tr[data-rv-pid="${pid}"] select`).first();
const recOf = (pid) => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = new Date(); const label = `${now.getMonth() + 1}月${now.getDate()}日`; const x = (d.ticketRecords || []).find(x => String(x.patientId) === String(pid) && x.date === label && (!x.year || Number(x.year) === now.getFullYear())); return x ? { status: x.status || '', tokki: x.tokki || '' } : null; }, pid);
const rowTxt = (pid) => page.evaluate((pid) => { const tr = document.querySelector(`#record-table tr[data-rv-pid="${pid}"]`); return [...tr.querySelectorAll('textarea, input[type="text"]:not([readonly])')].map(x => x.value).join('|'); }, pid);
r.prep_absent = (await sel(pids[0]).inputValue()) === '欠席' && (await rowTxt(pids[0])).includes(TK[0]);
// ① ②
await sel(pids[0]).selectOption('出席'); await page.getByTestId('tokki-ask').waitFor({ timeout: 5000 });
r.ask_shown = (await page.getByTestId('tokki-ask-text').innerText()) === TK[0] && /出席に戻します/.test(await page.getByTestId('tokki-ask').innerText());
await page.getByTestId('tokki-ask-cancel').click(); await page.waitForTimeout(400);
r.cancel_stays = (await page.getByTestId('tokki-ask').count()) === 0 && (await sel(pids[0]).inputValue()) === '欠席' && (await rowTxt(pids[0])).includes(TK[0]);
// ③ 残す
await sel(pids[0]).selectOption('出席'); await page.getByTestId('tokki-ask-keep').click(); await page.waitForTimeout(500);
r.keep_screen = (await sel(pids[0]).inputValue()) === '出席' && (await rowTxt(pids[0])).includes(TK[0]);
// ④ 空にする
await sel(pids[1]).selectOption('出席'); await page.getByTestId('tokki-ask').waitFor({ timeout: 5000 });
r.ask_second = (await page.getByTestId('tokki-ask-text').innerText()) === TK[1];
await page.getByTestId('tokki-ask-clear').click(); await page.waitForTimeout(500);
r.clear_screen = (await sel(pids[1]).inputValue()) === '出席' && !(await rowTxt(pids[1])).includes(TK[1]);
// ⑤ 特記が空 → 聞かない
await sel(pids[3]).selectOption('出席'); await page.waitForTimeout(500);
r.empty_no_ask = (await page.getByTestId('tokki-ask').count()) === 0 && (await sel(pids[3]).inputValue()) === '出席';
// 自動保存のあと
await page.waitForTimeout(2500);
const a = await recOf(pids[0]), b2 = await recOf(pids[1]), c = await recOf(pids[2]), e = await recOf(pids[3]);
r.saved_keep = !!a && a.status !== '欠席' && a.tokki === TK[0];
r.saved_clear = !!b2 && b2.status !== '欠席' && b2.tokki === '';
r.untouched_third = !!c && c.status === '欠席' && c.tokki === TK[2];
r.saved_empty = !e || e.status !== '欠席';
if (!r.saved_keep || !r.saved_clear || !r.untouched_third) console.log('SAVED', JSON.stringify([a, b2, c, e]));
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
