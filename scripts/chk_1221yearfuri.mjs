// 2026-12-21(本部「ほかの所にも 年またぎの不具合があれば 全部探して、年も付けるように」)その 1: 年をまたぐ振替(12 月の欠席 → 1 月へ振替)
//   ① 提供記録入力: 元の日(12 月)で「振替を取り消し」→ 保存 → 1 月(次の年)の振替の記録と月間表の印が消える。前の年の同じ日の記録・印は そのまま
//   ② 利用者マスタの月間: 1 月の振替のセルで 取り消し「出席に戻す」→ 12 月(前の年)の欠席の記録と印も消える
//   ③ 利用者マスタの月間: 12 月の欠席のセルで「取り消し」→ 1 月(次の年)の振替の記録と印も消える
//   ④ 休み連絡: 12 月の休み・1 月へ振替 → 文は「振替予定です」(前は 今年の 1 月とみて「振替いたしました」)
//   日付は固定せず「今年の最後の月曜 → その 8 日あと(次の年の火曜)」で作る
//   実行: node chk/chk_1221yearfuri.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const b = await chromium.launch(); const r = {}; const errs = [];
const pad = (n) => String(n).padStart(2, '0'); const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const Y = new Date().getFullYear();
const src = new Date(Y, 11, 31); while (src.getDay() !== 1) src.setDate(src.getDate() - 1);   // 今年の最後の月曜(欠席の日)
const dst = new Date(src); dst.setDate(src.getDate() + 8);                                    // 次の年の火曜(振替の日)
const sL = `${src.getMonth() + 1}月${src.getDate()}日`, dL = `${dst.getMonth() + 1}月${dst.getDate()}日`;
const sMK = `${src.getFullYear()}-${pad(src.getMonth() + 1)}`, dMK = `${dst.getFullYear()}-${pad(dst.getMonth() + 1)}`, oldMK = `${src.getFullYear()}-${pad(dst.getMonth() + 1)}`; // oldMK = 今年の 1 月(まちがいの元)
async function start(view, dateIso, extraSS) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const P = await page.evaluate(([view, dateIso, sL, dL, sMK, dMK, oldMK, sd, dd, sy, dy, extraSS]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
    const p = (d.patients || []).find(x => x.status === '利用中' && x.address); p.scheduleAmPm = ['', 'AM', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; delete p.endDate;
    d.holidays = []; d.ticketRecords = (d.ticketRecords || []).filter(x => x.patientId !== p.id); d.monthlyShifts = {};
    const blank = { temp: '', bpUpSt: '', bpDnSt: '', plSt: '', bpUpEn: '', bpDnEn: '', plEn: '', massage: '', exercises: {} };
    d.ticketRecords.push({ id: `tr_${p.id}_${sy}_12_${sd}`, patientId: p.id, name: p.name, kana: p.kana || '', date: sL, year: sy, dayOfWeek: '月', status: '欠席', tokki: `${dL}AMへ振替（通院）`, ...blank, _savedAt: 1 });
    d.ticketRecords.push({ id: `tr_${p.id}_${dy}_1_${dd}`, patientId: p.id, name: p.name, kana: p.kana || '', date: dL, year: dy, dayOfWeek: '火', status: '振替', furikaeAmpm: 'AM', tokki: `${sL}AM分振替`, ...blank, _savedAt: 1 });
    // 別の年の同じ日にも 振替の記録と印がある(巻きこまれてはいけない)。記録は 2 年先の 1 月(端末の控えは直近 35 日より前の記録を持たないので、前の年の記録は置けない)・印は今年の 1 月
    d.ticketRecords.push({ id: `tr_${p.id}_${dy + 1}_1_${dd}`, patientId: p.id, name: p.name, kana: p.kana || '', date: dL, year: dy + 1, dayOfWeek: '水', status: '振替', furikaeAmpm: 'AM', tokki: '1月2日AM分振替', ...blank, _savedAt: 1 });
    d.monthlyShifts[sMK] = { [p.id]: { [`${sd}_AM`]: '欠席' } }; d.monthlyShifts[dMK] = { [p.id]: { [`${dd}_AM`]: `振(12/${sd})` } }; d.monthlyShifts[oldMK] = { [p.id]: { [`${dd}_AM`]: '振(1/2)' } };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    Object.keys(extraSS || {}).forEach(k => sessionStorage.setItem(k, JSON.stringify(extraSS[k]).replace('"__PID__"', JSON.stringify(p.id))));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, date: dateIso, ampm: 'AM', t: Date.now() })); return { id: String(p.id), name: p.name }; },
    [view, dateIso, sL, dL, sMK, dMK, oldMK, src.getDate(), dst.getDate(), src.getFullYear(), dst.getFullYear(), extraSS || null]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page, P }; }
const snap = (page, pid) => page.evaluate(([pid, sL, dL, sMK, dMK, oldMK, sd, dd, sy, dy]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const recs = (d.ticketRecords || []).filter(x => String(x.patientId) === pid);
  const f = (lbl, y) => recs.filter(x => x.date === lbl && Number(x.year) === y).map(x => x.status).join(',');
  const sh = (mk, k) => (((d.monthlyShifts || {})[mk] || {})[pid] || {})[k];
  return { srcRec: f(sL, sy), dstRec: f(dL, dy), oldRec: f(dL, dy + 1), srcSh: sh(sMK, `${sd}_AM`), dstSh: sh(dMK, `${dd}_AM`), oldSh: sh(oldMK, `${dd}_AM`) }; },
  [pid, sL, dL, sMK, dMK, oldMK, src.getDate(), dst.getDate(), src.getFullYear(), dst.getFullYear()]);
const gone = (v) => v === '' || v === '出席';
const openMaster = async (page, P, target) => { await page.locator('button:visible').filter({ hasText: new RegExp('^' + P.name) }).first().click(); await page.waitForTimeout(1200); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click({ timeout: 4000 }).catch(() => console.log('tab not found')); await page.waitForTimeout(800);
  const want = `${target.getFullYear()}年${target.getMonth() + 1}月`; const lab = page.locator('span.tabular-nums', { hasText: /^\d{4}年\d+月$/ }).first();
  for (let i = 0; i < 30; i++) { const t = (await lab.innerText()).trim(); if (t === want) break; const m = t.match(/(\d{4})年(\d+)月/); const cur = Number(m[1]) * 12 + Number(m[2]); const tg = target.getFullYear() * 12 + target.getMonth() + 1; await lab.locator(tg > cur ? 'xpath=following-sibling::button[1]' : 'xpath=preceding-sibling::button[1]').click(); await page.waitForTimeout(250); }
  return (await lab.innerText()).trim() === want; };

// ① 提供記録入力: 元の日で 振替を取り消し → 保存
{ const { ctx, page, P } = await start('record', iso(src));
  const row = page.locator(`#record-table tr[data-rv-pid="${P.id}"]`); r.a_row_shown = (await row.count()) >= 1;
  if (r.a_row_shown) { await row.first().locator('select').first().selectOption('取り消し'); await page.waitForTimeout(400); await page.locator('button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1600); }
  const s = await snap(page, P.id); console.log('① ', JSON.stringify(s));
  r.a_next_year_rec_removed = gone(s.dstRec); r.a_next_year_mark_removed = s.dstSh === undefined;
  r.a_src_back = gone(s.srcRec) && s.srcSh === undefined;
  r.a_old_year_untouched = s.oldRec === '振替' && s.oldSh === '振(1/2)';
  await ctx.close(); }
// ② 利用者マスタの月間: 1 月の振替のセル → 取り消し →「出席」に戻す
{ const { ctx, page, P } = await start('master', iso(dst));
  r.b_month_opened = await openMaster(page, P, dst);
  await page.getByTestId(`ms-cell-${dst.getDate()}-AM`).click(); await page.waitForTimeout(400);
  await page.locator('button:visible', { hasText: /^取り消し$/ }).first().click(); await page.waitForTimeout(400);
  await page.locator('button:visible', { hasText: /「出席」に戻す/ }).first().click(); await page.waitForTimeout(1400);
  const s = await snap(page, P.id); console.log('② ', JSON.stringify(s));
  r.b_dst_removed = gone(s.dstRec) && s.dstSh === undefined;
  r.b_prev_year_src_rec_back = gone(s.srcRec); r.b_prev_year_src_mark_removed = s.srcSh === undefined;
  r.b_old_year_untouched = s.oldRec === '振替' && s.oldSh === '振(1/2)';
  await ctx.close(); }
// ③ 利用者マスタの月間: 12 月の欠席のセル → 取り消し
{ const { ctx, page, P } = await start('master', iso(src));
  r.c_month_opened = await openMaster(page, P, src);
  await page.getByTestId(`ms-cell-${src.getDate()}-AM`).click(); await page.waitForTimeout(400);
  await page.locator('div.fixed.inset-0 button:visible', { hasText: /^取り消し$/ }).last().click(); await page.waitForTimeout(1400); // 小窓の「取り消し」(欠席をやめて 元の出席に)
  const s = await snap(page, P.id); console.log('③ ', JSON.stringify(s));
  r.c_src_back = gone(s.srcRec) && s.srcSh !== '欠席';
  r.c_next_year_pair_removed = gone(s.dstRec) && s.dstSh === undefined;
  r.c_old_year_untouched = s.oldRec === '振替' && s.oldSh === '振(1/2)';
  await ctx.close(); }
// ④ 休み連絡の文
{ const { ctx, page, P } = await start('absence_fax', iso(src), { tsumugiOpenFax: { type: 'absence', patientId: '__PID__', date: iso(src) } });
  await page.waitForTimeout(800);
  const txt = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map(t => t.value).join('\n') + '\n' + document.body.innerText);
  const past = new Date() > new Date(dst.getFullYear(), dst.getMonth(), dst.getDate() + 1); // この台本を 振替日のあとに回したときは過去形が正しい
  r.d_notice_has_furikae_line = new RegExp(`${dL}.*に振替`).test(txt);
  r.d_notice_tense = past ? /振替いたしました/.test(txt) : (/振替予定です/.test(txt) && !/振替いたしました/.test(txt));
  if (!r.d_notice_has_furikae_line || !r.d_notice_tense) console.log('④ ', (txt.match(/（なお[^）]*）/) || ['(文なし)'])[0]);
  await ctx.close(); }
r.z_no_pageerror = errs.length === 0;
const bad = Object.keys(r).filter(k => r[k] !== true);
Object.keys(r).forEach(k => console.log((r[k] === true ? 'OK  ' : 'NG  ') + k));
console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad.length ? 1 : 0);
