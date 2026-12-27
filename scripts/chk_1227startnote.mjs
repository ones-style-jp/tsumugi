// 2026-12-27 trial834(本部「利用者を登録するときに、利用開始日を設定してくださいの注意書きを」):
//   A 利用開始日が空・記録なし → 一覧に「利用開始日 未設定」の札・開くと「入れるまで、提供記録入力には出ません」
//   B 利用開始日が空・記録あり → 「はじめて利用した日を入れてください」
//   C 利用開始日あり → 札も知らせも出ない。開始日を 記録より後の日に直す →「利用開始日より前に、記録が 2 件あります」
//     → 保存しても 空の出席の記録は消えない(墓石も付かない)。開始日を前に戻す → 知らせが消える
//   N 新規登録の小窓: 空のとき知らせ・日付を入れると消える・空のままでも登録できる(必須にしない)
//   実行: node chk/chk_1227startnote.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const b = await chromium.launch(); const res = []; const errs = [];
const ok = (c, m, x) => { res.push([!!c, m]); console.log(`${c ? 'PASS' : 'FAIL'} ${m}${x !== undefined ? ' / ' + x : ''}`); };
const pad = (n) => String(n).padStart(2, '0'); const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date(); now.setHours(10, 0, 0, 0);
const dAgo = (n) => { const x = new Date(now); x.setDate(x.getDate() - n); return x; };
async function open(pi) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => errs.push(`${e.message.slice(0, 160)}`));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const ids = await page.evaluate(([pi, d14, d21]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const act = (d.patients || []).filter(x => x.status === '利用中'); const ps = act.slice(0, 3); const idset = new Set(ps.map(x => x.id));
    ps.forEach(p => { p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; delete p.endDate; p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; });
    delete ps[0].startDate; delete ps[1].startDate; ps[2].startDate = '2025-01-01';
    d.holidays = []; d.monthlyShifts = {};
    d.ticketRecords = (d.ticketRecords || []).filter(x => !idset.has(x.patientId));
    const mk = (p, isoS, tag) => { const x = new Date(isoS + 'T00:00:00'); return { id: `tr_chk834_${tag}`, patientId: p.id, name: p.name, date: `${x.getMonth() + 1}月${x.getDate()}日`, year: x.getFullYear(), status: '出席', tokki: '', exercises: {} }; };
    d.ticketRecords.push(mk(ps[1], d14, 'b1'), mk(ps[2], d14, 'c1'), mk(ps[2], d21, 'c2'));
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid: ps[pi].id, t: Date.now() }));
    return ps.map(p => p.id); }, [pi, iso(dAgo(14)), iso(dAgo(21))]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page, ids }; }
const txt = async (page, tid) => { const l = page.locator(`[data-testid="${tid}"]:visible`); return (await l.count()) ? ((await l.first().innerText()) || '').replace(/[\s　]+/g, '') : ''; };
const store = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return { recs: (d.ticketRecords || []).filter(r => String(r.id).startsWith('tr_chk834_')).map(r => r.id).sort(), tomb: Object.keys((d.deletedIds || {}).ticketRecords || {}).filter(k => k.startsWith('tr_chk834_')), pats: (d.patients || []).map(p => ({ id: p.id, sd: p.startDate || '' })) }; });
const setStart = async (page, isoS) => { const [y, m, dd] = isoS.split('-'); const yIn = page.locator('input[aria-label="年"]:visible').first(); await yIn.scrollIntoViewIfNeeded();
  await yIn.click(); await yIn.fill(''); await yIn.pressSequentially(y, { delay: 40 }); await page.waitForTimeout(150);
  const mIn = page.locator('input[aria-label="月"]:visible').first(); await mIn.fill(''); await mIn.pressSequentially(String(+m), { delay: 40 }); await page.waitForTimeout(150);
  const dIn = page.locator('input[aria-label="日"]:visible').first(); await dIn.click(); await dIn.fill(''); await dIn.pressSequentially(String(+dd), { delay: 40 }); await page.keyboard.press('Tab'); await page.waitForTimeout(500); };
const save = async (page) => { await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1800); };

// A 利用開始日が空・記録なし
{ const { ctx, page } = await open(0);
  ok((await page.locator('[data-testid="pm-nostart"]:visible').count()) === 2, 'A 一覧: 利用開始日が空の 2 名に「利用開始日 未設定」の札', await page.locator('[data-testid="pm-nostart"]:visible').count());
  const t = await txt(page, 'pm-start-note'); ok(/利用開始日が入っていません/.test(t) && /入れるまで、提供記録入力には出ません/.test(t), 'A 開いた画面: 「入れるまで、提供記録入力には出ません」', t.slice(0, 60));
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/startnote_A.png` : '/dev/null' }).catch(() => {});
  await ctx.close(); }
// B 利用開始日が空・記録あり
{ const { ctx, page } = await open(1);
  const t = await txt(page, 'pm-start-note'); ok(/はじめて利用した日を入れてください/.test(t) && !/提供記録入力には出ません/.test(t), 'B 記録のある方: 「はじめて利用した日を入れてください」', t.slice(0, 60));
  await ctx.close(); }
// C 利用開始日あり → 記録より後の日に直す
{ const { ctx, page, ids } = await open(2);
  ok(!(await txt(page, 'pm-start-note')) && !(await txt(page, 'pm-start-early')), 'C 利用開始日が入っている方: 知らせは出ない');
  await setStart(page, iso(dAgo(7)));
  const t = await txt(page, 'pm-start-early'); ok(/利用開始日より前に、記録が2件あります/.test(t) && t.includes(iso(dAgo(21)).replace(/-/g, '/')), 'C 記録より後の日にした: 「記録が 2 件あります(いちばん古い記録の日)」', t.slice(0, 70));
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/startnote_C.png` : '/dev/null' }).catch(() => {});
  await save(page); let s = await store(page);
  ok((s.pats.find(p => p.id === ids[2]) || {}).sd === iso(dAgo(7)), 'C 保存 → 利用開始日が入る', (s.pats.find(p => p.id === ids[2]) || {}).sd);
  ok(s.recs.includes('tr_chk834_c1') && s.recs.includes('tr_chk834_c2') && s.tomb.length === 0, 'C 保存しても 開始日より前の空の出席は消えない(墓石なし)', JSON.stringify({ recs: s.recs, tomb: s.tomb }));
  await setStart(page, iso(dAgo(30)));
  ok(!(await txt(page, 'pm-start-early')), 'C 利用開始日を はじめの記録より前に直す → 知らせが消える');
  await save(page); s = await store(page);
  ok(s.recs.length === 3 && s.tomb.length === 0, 'C 直して保存 → 記録は 3 件のまま', JSON.stringify({ recs: s.recs, tomb: s.tomb }));
  await ctx.close(); }
// N 新規登録の小窓
{ const { ctx, page } = await open(2);
  await page.locator('button:visible', { hasText: /^新規$/ }).first().click(); await page.waitForTimeout(600);
  const t = await txt(page, 'np-start-note'); ok(/利用開始日を設定してください/.test(t) && /提供記録入力には出ません/.test(t), 'N 新規登録: 空のとき「利用開始日を設定してください」', t.slice(0, 50));
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/startnote_N.png` : '/dev/null' }).catch(() => {});
  const dt = page.locator('label:has-text("決まっていれば") + input[type="date"]').first(); await dt.fill(iso(now)); await page.waitForTimeout(300);
  ok(!(await txt(page, 'np-start-note')), 'N 利用開始日を入れると 知らせが消える');
  await dt.fill(''); await page.waitForTimeout(300);
  ok(!!(await txt(page, 'np-start-note')), 'N 空に戻すと また出る');
  await ctx.close(); }
ok(errs.length === 0, '画面のエラーなし', errs.slice(0, 3).join(' | '));
await b.close(); const nf = res.filter(r => !r[0]).length; console.log(nf ? `FAIL ${nf} / ${res.length}` : `ALL PASS ${res.length}`); process.exit(nf ? 1 : 0);
