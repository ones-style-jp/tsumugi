// 2026-12-12 trial736: A カレンダーの終わりの日を開始より前にしたときの知らせ / B モニタリングの確定を解除したものは自動でまた確定にしない
//   実行: node chk/chk_1212t736.mjs [port]
import { chromium, devices } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const mk = async (vp) => { const ctx = await b.newContext({ ...(vp.viewport ? vp : { viewport: vp }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); const dlg = []; page.on('dialog', d => { dlg.push(d.message()); if (page.__dismiss) d.dismiss(); else d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page, dlg }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, p, x]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })); Object.entries(x || {}).forEach(([k, val]) => sessionStorage.setItem(k, val)); }, [view, pid, extra]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));

const isoAdd = (n) => { const t = new Date(); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const vis = async (page, id) => (await page.getByTestId(id).count()) > 0 && await page.getByTestId(id).first().isVisible();

// ===== A カレンダー: 終わりの日を開始より前にしたとき、直したことを知らせる =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.scheduleEvents = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  await go(page, 'schedule');
  await page.getByTestId('sch-add').click(); await page.waitForTimeout(500);
  await page.locator('[data-testid="sch-modal"] input[placeholder="タイトルまたは予定を説明"]').fill('検査の研修');
  await page.getByTestId('sch-start-date').fill(isoAdd(3)); await page.waitForTimeout(200);
  ok(!(await vis(page, 'sch-end-note')), 'A はじめは知らせなし');
  await page.getByTestId('sch-end-date').fill(isoAdd(5)); await page.waitForTimeout(200);
  ok(!(await vis(page, 'sch-end-note')) && (await page.getByTestId('sch-end-date').inputValue()) === isoAdd(5), 'A 終わりの日を後の日にする → そのまま入る・知らせなし');
  await page.getByTestId('sch-end-date').fill(isoAdd(1)); await page.waitForTimeout(300);
  ok((await vis(page, 'sch-end-note')) && (await page.getByTestId('sch-end-note').innerText()).includes('開始の日より前にはできません') && (await page.getByTestId('sch-end-date').inputValue()) === isoAdd(3), 'A 終わりの日を開始より前にする → 同じ日に直して、そのことを知らせる');
  await page.getByTestId('sch-end-date').fill(isoAdd(4)); await page.waitForTimeout(300);
  ok(!(await vis(page, 'sch-end-note')), 'A 正しい日を入れ直すと知らせは消える');
  await page.getByTestId('sch-start-date').fill(isoAdd(6)); await page.waitForTimeout(300);
  ok((await vis(page, 'sch-end-note')) && (await page.getByTestId('sch-end-note').innerText()).includes('終わりの日も同じ日にしました') && (await page.getByTestId('sch-end-date').inputValue()) === isoAdd(6), 'A 開始の日を終わりより後にする → 終わりも同じ日にして知らせる');
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  const ev = ((await data(page)).scheduleEvents || []).find(e => e.title === '検査の研修');
  ok(!!ev && ev.date === isoAdd(6) && !ev.endDate && !('_endNote' in ev), 'A 保存した予定に、知らせの文は入らない(1 日の予定で保存)');
  await ctx.close(); }

// ===== B モニタリング: 確定を解除したものは、締切を過ぎていても自動でまた確定にしない =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const Y = t.getFullYear(), M = t.getMonth() + 1, D = t.getDate();
    const pv = new Date(Y, M - 2, 1); const prev = `${pv.getFullYear()}年${pv.getMonth() + 1}月`, cur = `${Y}年${M}月`;
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const P = act[0], Q = act[1];
    [P, Q].forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const sheet = (x) => ({ s1: { text: x }, goal: { text: '' }, s2: { text: '' }, s3: { text: '' }, s4: { text: '' } });
    d.monitoringRecords = [
      { id: 'chk_m1', patientId: P.id, period: prev, createdAt: 1, sheet: sheet('検査: 解除した前の月の文'), confirmed: false, monNoAuto: true },
      { id: 'chk_m2', patientId: Q.id, period: prev, createdAt: 1, sheet: sheet('検査: 書きかけの前の月の文'), confirmed: false },
      { id: 'chk_m3', patientId: P.id, period: cur, createdAt: 1, sheet: sheet('検査: 今月の文'), confirmed: true, monAnnId: 'monann_chk_m3_1', monNotifiedAt: '2026-12-01T00:00:00.000Z', monConfirmedAt: '2026-12-01T00:00:00.000Z' },
    ];
    d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === P.id && r.date === `${M}月${D}日`));
    d.ticketRecords.push({ id: 'chk_m_att', patientId: P.id, name: P.name, date: `${M}月${D}日`, year: Y, status: '出席', exercises: {} });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { pid: P.id, qid: Q.id }; });
  await go(page, 'monitoring'); await page.waitForTimeout(1500);
  let d = await data(page); const rec = (id) => (d.monitoringRecords || []).find(r => r.id === id) || {};
  ok(rec('chk_m1').confirmed === false && rec('chk_m1').monNoAuto === true, 'B 確定を解除してあった前の月の分は、画面を開いても自動で確定にならない');
  ok(rec('chk_m2').confirmed === true && rec('chk_m2').monAutoConfirmed === true, 'B 書きかけのままの前の月の分は、今までどおり自動で確定になる');
  const off = page.locator('button[title="クリックで確定を解除"]').first();
  ok((await off.count()) > 0, 'B 今月の確定済みの方に「確定を解除」がある');
  if (await off.count()) { await off.click(); await page.waitForTimeout(1200); d = await data(page);
    ok(rec('chk_m3').confirmed === false && rec('chk_m3').monNoAuto === true, 'B 確定を解除すると、自動で確定しない印が付く');
    await go(page, 'monitoring'); await page.waitForTimeout(1500); d = await data(page);
    ok(rec('chk_m3').confirmed === false, 'B 開き直しても解除のまま');
    const on = page.locator('button[title^="内容を確定します"]').first();
    if (await on.count()) { await on.click(); await page.waitForTimeout(1200); d = await data(page); }
    ok(rec('chk_m3').confirmed === true && !rec('chk_m3').monNoAuto, 'B もう一度 確定を押すと確定になり、印は消える'); }
  await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
