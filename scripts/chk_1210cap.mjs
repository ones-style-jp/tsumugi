// 2026-12-10 1210b / trial717(本部「午前は 0〜12 時、午後は 12:01〜24 時で反映させれば、いつ見ても間違いなく出る」): 稼働率(定員ベース)の今日の分。
//   決まり: 今日の午前のコマは 12 時から(午前の記録が入っていれば)・午後のコマはあすから。出席の数(分子)も同じ決まりで数える
//   ① 今日の記録なし → 2 コマとも外す ② 午前の記録あり → 12 時前は 2 コマ外す・出席も数えない / 12 時からは 1 コマだけ外す・出席 +1
//   ③ 午後の記録もあり → ② と同じ(午後は今日のうちは数えない) ④ 午後の記録だけ → 2 コマ外す ⑤ ホームの「今月の稼働率」も同じ数
//   ※ 時計はいじらない。動かした時刻の側だけ確かめる(もう片方は src/lib/capToday.test.js)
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
const H = new Date().getHours(); const PM_NOW = H >= 12; const ec = PM_NOW ? 1 : 2, eu = PM_NOW ? 1 : 0; console.log('時刻', H, PM_NOW ? '(12 時から)' : '(12 時前)');
const NOTE = (n) => new RegExp(`今日の${n}コマはまだ入れていません（午前は12時すぎ・午後はあすから）`);
// ① 今日の記録なし
let P = await prep([]); let a = await read();
r.none_cut2 = a.cut === 2; r.none_den = a.den === P.cap * (P.slots - 2); r.none_note = NOTE(2).test(a.text);
r.none_rate = a.den > 0 ? a.rate === Math.round(a.used / a.den * 100) : a.rate === 0;
if (!r.none_cut2 || !r.none_den || !r.none_note) console.log('①', JSON.stringify(a), JSON.stringify(P));
// ② 午前の記録が 1 件
P = await prep(['AM']); const b1 = await read();
r.am_cut = b1.cut === ec; r.am_den = b1.den === P.cap * (P.slots - ec); r.am_used = b1.used === a.used + eu; r.am_note = NOTE(ec).test(b1.text);
if (!r.am_cut || !r.am_den || !r.am_used) console.log('②', JSON.stringify(b1), JSON.stringify(P));
// ③ 午後も 1 件(午後は今日のうちは数えない)
P = await prep(['AM', 'PM']); const c1 = await read();
r.both_cut = c1.cut === ec; r.both_den = c1.den === P.cap * (P.slots - ec); r.both_used = c1.used === a.used + eu; r.both_note = NOTE(ec).test(c1.text);
if (!r.both_cut || !r.both_den || !r.both_used) console.log('③', JSON.stringify(c1), JSON.stringify(P));
// ④ 午後の記録だけ → 2 コマとも外す
P = await prep(['PM']); const d1 = await read();
r.pm_only_cut2 = d1.cut === 2 && d1.den === P.cap * (P.slots - 2) && d1.used === a.used;
if (!r.pm_only_cut2) console.log('④', JSON.stringify(d1), JSON.stringify(P));
// ⑤ ホームも同じ数(記録なしに戻して比べる)
P = await prep([]); const a2 = await read(); await go('dashboard'); await page.getByTestId('home-today-rate').waitFor({ timeout: 8000 });
const ht = await page.getByTestId('home-today-rate').innerText(); const hm = ht.match(/(\d+)%/);
r.home_same = !!hm && Number(hm[1]) === a2.rate; if (!r.home_same) console.log('⑤', ht.replace(/\n/g, ' '), a2.rate);
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
