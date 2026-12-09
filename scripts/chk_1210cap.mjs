// 2026-12-10 1210b / trial716(本部「稼働率 76% はおかしくない?」): 稼働率(定員ベース)の今日の分。
//   ① 今日の提供記録がまだ無い → 今日の午前・午後の 2 コマは分母に入れない(枠数の説明にも出る)
//   ② 午前の記録(振替・午前)が入る → 午後の 1 コマだけ外す ③ 午後も入る → 外さない
//   ④ ホームの「今月の稼働率」も同じ数になる
//   実行: node scripts/chk_1210cap.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const go = async (view) => { await page.evaluate((view) => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, t: Date.now() })); }, view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
// 下ごしらえ: 今日を営業日に(定休日を今日でない曜日に・今日の休業日を外す)・今日の記録を消す
const prep = (add) => page.evaluate((add) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = new Date(); const y = now.getFullYear(), m = now.getMonth() + 1, dd = now.getDate(), dow = now.getDay();
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; const label = `${m}月${dd}日`;
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [(dow + 3) % 7] };
  d.holidays = (d.holidays || []).filter(h => String((h && (h.date || h)) || '') !== iso);
  d.ticketRecords = (d.ticketRecords || []).filter(r => !(String(r.date || '').includes(label) && (!r.year || Number(r.year) === y)) && !String(r.id).startsWith('chkcap_'));
  const act = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate);
  (add || []).forEach((ap, i) => { const p = act[i]; d.ticketRecords.push({ id: `chkcap_${ap}`, patientId: p.id, date: label, year: y, dayOfWeek: '日月火水木金土'[dow], status: '振替', furikaeAmpm: ap, tokki: '' }); });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  // 今日までの営業コマ(今日も入れた数)を、台本の側で数える
  const cap = Number(d.systemSettings.facilityInfo.capacity) || 10; const closed = d.systemSettings.facilityInfo.closedDays; const hol = new Map(); (d.holidays || []).forEach(h => { const ds = String((h && (h.date || h)) || ''); if (ds) hol.set(ds, (h && h.ampm && h.ampm !== '1日') ? h.ampm : '1日'); });
  let slots = 0; for (let k = 1; k <= dd; k++) { const dt = new Date(y, m - 1, k); if (closed.includes(dt.getDay())) continue; const h = hol.get(`${y}-${String(m).padStart(2, '0')}-${String(k).padStart(2, '0')}`); if (h === '1日') continue; slots += (h === 'AM' || h === 'PM') ? 1 : 2; }
  return { cap, slots }; }, add);
const read = async () => { await go('dash_operation'); await page.getByTestId('ops-cap-note').waitFor({ timeout: 8000 }); const note = page.getByTestId('ops-cap-note');
  const frac = (await page.getByTestId('ops-cap-frac').innerText()).match(/(\d+)\/(\d+)/); return { cut: Number(await note.getAttribute('data-today-cut')), text: await note.innerText(), used: Number(frac[1]), den: Number(frac[2]), rate: parseInt(await page.getByTestId('ops-cap-rate').innerText(), 10) }; };
// ① 今日の記録なし
let P = await prep([]); let a = await read();
r.none_cut2 = a.cut === 2; r.none_den = a.den === P.cap * (P.slots - 2); r.none_note = /今日のまだ記録が無い2コマは入れていません/.test(a.text);
r.none_rate = a.den > 0 ? a.rate === Math.round(a.used / a.den * 100) : a.rate === 0;
if (!r.none_cut2 || !r.none_den) console.log('①', JSON.stringify(a), JSON.stringify(P));
// ② 午前の記録が 1 件
P = await prep(['AM']); const b1 = await read();
r.am_cut1 = b1.cut === 1; r.am_den = b1.den === P.cap * (P.slots - 1); r.am_used = b1.used === a.used + 1; r.am_note = /今日のまだ記録が無い1コマは入れていません/.test(b1.text);
if (!r.am_cut1 || !r.am_den || !r.am_used) console.log('②', JSON.stringify(b1), JSON.stringify(P));
// ③ 午後も 1 件
P = await prep(['AM', 'PM']); const c1 = await read();
r.both_cut0 = c1.cut === 0; r.both_den = c1.den === P.cap * P.slots; r.both_used = c1.used === a.used + 2; r.both_note = !/今日のまだ記録が無い/.test(c1.text);
if (!r.both_cut0 || !r.both_den) console.log('③', JSON.stringify(c1), JSON.stringify(P));
// ④ ホームも同じ数(記録なしに戻して比べる)
P = await prep([]); const a2 = await read(); await go('dashboard'); await page.getByTestId('home-today-rate').waitFor({ timeout: 8000 });
const ht = await page.getByTestId('home-today-rate').innerText(); const hm = ht.match(/(\d+)%/);
r.home_same = !!hm && Number(hm[1]) === a2.rate; if (!r.home_same) console.log('④', ht.replace(/\n/g, ' '), a2.rate);
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
