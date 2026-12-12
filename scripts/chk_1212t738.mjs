// 2026-12-13 trial738: 総点検の残り(個人ファイルの介護度の未保存の確かめ・安否の印・モニタリングの前の言葉と打っている途中の文・送迎表の並べ直しの知らせ・ケアマネ事業所の削除・表示 2 か所)
//   実行: node chk/chk_1212t738.mjs [port]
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
const vis = async (page, id) => (await page.getByTestId(id).count()) > 0 && await page.getByTestId(id).first().isVisible();
const w = (page, ms) => page.waitForTimeout(ms);
const openPf = async (page) => { await page.locator('button:visible', { hasText: /個人ファイル/ }).first().click(); await w(page, 1200);
  if (!(await vis(page, 'pf-ins-care'))) { const tabs = page.locator('[data-testid^="pf-vtab-"]'); const c = await tabs.count(); for (let i = 0; i < c; i++) { await tabs.nth(i).click(); await w(page, 250); if (await vis(page, 'pf-ins-care')) break; } }
  return vis(page, 'pf-ins-care'); };

// ===== A 個人ファイル: 介護度を選んで、保存を押さずに閉じるとき =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  const P = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && !x.endDate); p.careLevel = '要介護1'; p.careLevelFrom = '2026-04-01'; p.careLevelTo = '2027-03-31'; p.careLevelHistory = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { id: p.id }; });
  const pt = async () => ((await data(page)).patients || []).find(x => x.id === P.id) || {};
  await go(page, 'master', P.id); await w(page, 800);
  ok(await openPf(page), 'A 用意: 個人ファイルに介護度の欄が出ている');
  ok((await page.getByTestId('pf-ins-care').inputValue()) === '要介護1', 'A 用意: 介護度は 要介護1');
  await page.getByTestId('pf-close-btn').click(); await w(page, 500);
  ok(!(await vis(page, 'tsu-guard-ask')) && (await page.getByTestId('personal-file-modal').count()) === 0, 'A 何も変えていなければ、聞かずに閉じる');
  await openPf(page);
  await page.getByTestId('pf-ins-care').selectOption('要介護3'); await w(page, 300);
  await page.getByTestId('pf-close-btn').click(); await w(page, 500);
  const txt = (await vis(page, 'tsu-guard-ask')) ? await page.getByTestId('tsu-guard-ask').innerText() : '';
  ok(txt.includes('保存していません') && txt.includes('介護度：要介護1 → 要介護3'), 'A 介護度を選んで × → 「保存していません」と 変えたところ(介護度：要介護1 → 要介護3)が出る');
  await page.getByTestId('tsu-guard-back').click(); await w(page, 400);
  ok((await page.getByTestId('personal-file-modal').count()) === 1 && (await page.getByTestId('pf-ins-care').inputValue()) === '要介護3', 'A 「編集に戻る」→ 個人ファイルは開いたまま・選んだ値も残る');
  await page.getByTestId('pf-close-btn').click(); await w(page, 500);
  await page.getByTestId('tsu-guard-discard').click(); await w(page, 800);
  ok((await page.getByTestId('personal-file-modal').count()) === 0 && (await pt()).careLevel === '要介護1', 'A 「保存せずに閉じる」→ 閉じる・介護度は 要介護1 のまま');
  await openPf(page);
  ok((await page.getByTestId('pf-ins-care').inputValue()) === '要介護1', 'A 開き直すと 要介護1(捨てた値は残らない)');
  await page.getByTestId('pf-ins-care').selectOption('要介護4'); await w(page, 300);
  await page.getByTestId('pf-close-btn').click(); await w(page, 500);
  await page.getByTestId('tsu-guard-save').click(); await w(page, 1500);
  const p2 = await pt();
  ok((await page.getByTestId('personal-file-modal').count()) === 0 && p2.careLevel === '要介護4' && (p2.careLevelHistory || []).length >= 1, 'A 「保存する」→ 閉じる・介護度は 要介護4・変更の履歴にも入る');
  await ctx.close(); }

// ===== B 災害時: 安否の印は、ほかの画面を見て戻っても残る(その日のあいだ) =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  await go(page, 'emergency'); await w(page, 800);
  await page.locator('button', { hasText: /^全員 \d+名$/ }).first().click(); await w(page, 400);
  const firstOk = () => page.locator('table.tsu-cards tbody tr').first().locator('button', { hasText: /^無事$/ }).first();
  ok((await firstOk().count()) > 0, 'B 用意: 安否の一覧が出ている');
  ok(!(await vis(page, 'safety-restored')), 'B はじめは「印を出しています」の知らせなし');
  await firstOk().click(); await w(page, 400);
  ok(/bg-emerald-600/.test(await firstOk().getAttribute('class')), 'B 無事 を押すと印が付く');
  ok(!!(await page.evaluate(() => sessionStorage.getItem('tsumugiSafetyMarks'))), 'B 印は端末に控えられる');
  await go(page, 'dashboard'); await w(page, 600);
  await go(page, 'emergency'); await w(page, 800);
  await page.locator('button', { hasText: /^全員 \d+名$/ }).first().click(); await w(page, 400);
  ok((await vis(page, 'safety-restored')) && /bg-emerald-600/.test(await firstOk().getAttribute('class')), 'B ほかの画面を見て戻る → 印が残っていて、「◯時◯分に付けた安否の印を出しています」と知らせる');
  await page.locator('button', { hasText: /^クリア$/ }).first().click(); await w(page, 400);
  ok(!(await vis(page, 'safety-restored')) && !/bg-emerald-600/.test(await firstOk().getAttribute('class')) && !(await page.evaluate(() => sessionStorage.getItem('tsumugiSafetyMarks'))), 'B クリア → 印も控えも消える');
  await firstOk().click(); await w(page, 300);
  await page.evaluate(() => { const d = JSON.parse(sessionStorage.getItem('tsumugiSafetyMarks')); d.day = '2020-01-01'; sessionStorage.setItem('tsumugiSafetyMarks', JSON.stringify(d)); });
  await go(page, 'emergency'); await w(page, 800);
  await page.locator('button', { hasText: /^全員 \d+名$/ }).first().click(); await w(page, 400);
  ok(!(await vis(page, 'safety-restored')) && !/bg-emerald-600/.test(await firstOk().getAttribute('class')), 'B 前の日の印は出さない');
  await ctx.close(); }

// ===== C モニタリング: 一覧に無い前の言葉・打っている途中の文 =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const Y = t.getFullYear(), M = t.getMonth() + 1, D = t.getDate(); const cur = `${Y}年${M}月`;
    const P = d.patients.filter(p => p.status === '利用中' && !p.endDate)[0];
    P.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; P.scheduleChangeHistory = []; P.pauseHistory = []; P.startDate = '2025-01-01';
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    d.monitoringRecords = [{ id: 'chk_m738', patientId: P.id, period: cur, createdAt: 1, confirmed: false, sheet: { s1: { sel: '継続中(旧)', text: '検査: はじめの文' }, goal: { sel: '', text: '' }, s2: { sel: '', text: '' }, s3: { sel: '', text: '' }, s4: { sel: '', text: '' } } }];
    d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === P.id && r.date === `${M}月${D}日`));
    d.ticketRecords.push({ id: 'chk_m738_att', patientId: P.id, name: P.name, date: `${M}月${D}日`, year: Y, status: '出席', exercises: {} });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { pid: P.id }; });
  await go(page, 'monitoring'); await w(page, 1500);
  const rec = async () => ((await data(page)).monitoringRecords || []).find(r => r.id === 'chk_m738') || {};
  const selShown = await page.evaluate(() => [...document.querySelectorAll('select.tsu-mon-sel')].filter(s => s.value === '継続中(旧)').map(s => (s.options[s.selectedIndex] || {}).text));
  ok(selShown.length === 1 && selShown[0] === '継続中(旧)', `C 一覧に無い前の言葉が入った記録 → 選ぶ欄にその言葉が出る(「— 選択 —」にならない) (${JSON.stringify(selShown)})`);
  await page.locator('.tsu-mon-text', { hasText: '検査: はじめの文' }).first().click(); await w(page, 500);
  const ta = page.getByTestId(`mon-cell-${S.pid}-s1`);
  ok((await ta.count()) === 1, 'C 文を押すと、打つ欄が開く');
  await ta.fill('検査: 打っている途中の文'); await w(page, 300);
  ok(((await rec()).sheet || {}).s1.text === '検査: はじめの文', 'C 打っている途中は まだ保存されていない(欄を離れたときに保存する作り)');
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1500);
  const r2 = await rec();
  ok((r2.sheet || {}).s1.text === '検査: 打っている途中の文' && (r2.sheet || {}).s1.sel === '継続中(旧)', `C 欄を離れる前に再読み込み → 打った文が残る・選ぶ欄の前の言葉もそのまま (${((r2.sheet || {}).s1 || {}).text})`);
  ok(!(await page.evaluate(() => localStorage.getItem('tsumugiMonCellDraft'))), 'C 保存したら、端末の控えは消える');
  await page.locator('.tsu-mon-text', { hasText: '検査: 打っている途中の文' }).first().click(); await w(page, 500);
  await page.getByTestId(`mon-cell-${S.pid}-s1`).fill('検査: 欄を離れて保存した文'); await page.locator('body').click({ position: { x: 5, y: 5 } }); await w(page, 1200);
  ok(((await rec()).sheet || {}).s1.text === '検査: 欄を離れて保存した文' && !(await page.evaluate(() => localStorage.getItem('tsumugiMonCellDraft'))), 'C ふつうに欄を離れたとき → 今までどおり保存・控えは残さない');
  await ctx.close(); }

// ===== D 送迎表: 手で並べたあとに時間を打って並びが変わったら、知らせる =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1);
    const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 3);
    act.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; d.transportPlans = d.transportPlans || {};
    d.transportPlans[`${iso}_AM`] = { cars: { [carId]: [{ pid: act[0].id, t: '8:30', mark: false }, { pid: act[1].id, t: '8:10', mark: false }, { pid: act[2].id, t: '8:20', mark: false }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: Date.now() - 60000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() }));
    return { a: act[0].id, bb: act[1].id, c: act[2].id, iso, carId }; });
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1500);
  await page.evaluate(() => { window.__toasts = []; window.addEventListener('tsumugi-toast', e => window.__toasts.push(String((e.detail || {}).msg || ''))); });
  const order = () => page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pl = (d.transportPlans || {})[`${S.iso}_AM`] || {}; return ((pl.cars || {})[S.carId] || []).map(m => m.pid); }, S);
  const inp = page.getByTestId(`tp-time-${S.c}`).first();
  ok((await inp.count()) > 0, 'D 用意: 送迎表に時間の欄が出ている');
  const type = async (v) => { await inp.click(); await inp.fill(''); await inp.type(v, { delay: 40 }); await page.locator('body').click({ position: { x: 5, y: 5 } }); await w(page, 1600); };
  await type('0821');
  let o = await order(); let ts = await page.evaluate(() => window.__toasts);
  ok(JSON.stringify(o) === JSON.stringify([S.bb, S.c, S.a]) && ts.filter(x => x.includes('時間の順に並べ直しました')).length === 1, `D 時間を打って並びが変わった → 「時間の順に並べ直しました」と知らせる (並び ${JSON.stringify(o)}・知らせ ${ts.length})`);
  await type('0822');
  o = await order(); ts = await page.evaluate(() => window.__toasts);
  ok(JSON.stringify(o) === JSON.stringify([S.bb, S.c, S.a]) && ts.filter(x => x.includes('時間の順に並べ直しました')).length === 1, 'D 並びが変わらない時間の直しでは、知らせない');
  await ctx.close(); }

// ===== E ケアマネ事業所の削除: 担当者も一緒に・利用者の人数を知らせる =====
{ const { ctx, page, dlg } = await mk({ width: 1366, height: 900 });
  const P = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.systemSettings.cmOffices = [{ name: '検査居宅A', kana: 'アケンサ' }, { name: '検査居宅B', kana: 'イケンサ' }];
    d.systemSettings.careManagers = [{ office: '検査居宅A', name: '検査 太郎' }, { office: '検査居宅A', name: '検査 花子' }, { office: '検査居宅B', name: '検査 次郎' }];
    d.systemSettings.cmTombstones = {};
    d.patients.forEach(p => { if (p.cmOffice === '検査居宅A' || p.cmOffice === '検査居宅B') p.cmOffice = ''; });
    const p = d.patients.find(x => x.status === '利用中' && !x.endDate); p.cmOffice = '検査居宅A'; p.cmName = '検査 太郎';
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { id: p.id }; });
  await go(page, 'cmmaster'); await w(page, 1000);
  const del = page.getByTestId('cm-office-del');
  ok((await del.count()) === 2, `E 用意: 事業所が 2 つ出ている (${await del.count()})`);
  const st = async () => { const d = await data(page); const ss = d.systemSettings || {}; return { off: (ss.cmOffices || []).map(o => o.name), mg: (ss.careManagers || []).map(c => c.name), tb: Object.keys(ss.cmTombstones || {}), pt: (d.patients.find(x => x.id === P.id) || {}).cmOffice }; };
  page.__dismiss = true; await del.first().click(); await w(page, 600); page.__dismiss = false;
  const m1 = dlg[dlg.length - 1] || '';
  ok(m1.includes('担当者 2 名も一緒に削除します') && m1.includes('利用者が 1 名います'), 'E 削除を押す → 担当者 2 名も一緒に消すこと・利用者が 1 名いることを知らせる');
  let s1 = await st();
  ok(s1.off.length === 2 && s1.mg.length === 3, 'E キャンセル → 何も消えない');
  await del.first().click(); await w(page, 1200);
  s1 = await st();
  ok(JSON.stringify(s1.off) === JSON.stringify(['検査居宅B']) && JSON.stringify(s1.mg) === JSON.stringify(['検査 次郎']), `E OK → 事業所と、その担当者 2 名が消える(ほかの事業所の担当者は残る) (${JSON.stringify(s1.off)} ${JSON.stringify(s1.mg)})`);
  ok(s1.tb.includes('off|検査居宅A') && s1.tb.includes('cm|検査居宅A|検査 太郎') && s1.tb.includes('cm|検査居宅A|検査 花子'), 'E 消した印(ほかの端末から戻らないため)が、事業所と担当者の両方に付く');
  ok(s1.pt === '検査居宅A', 'E 利用者の担当ケアマネの欄は変えない');
  await ctx.close(); }

// ===== F 表示: iPad 縦 =====
{ const { ctx, page } = await mk({ width: 820, height: 1180 });
  await go(page, 'emergency'); await w(page, 800);
  await page.locator('button', { hasText: /^全員 \d+名$/ }).first().click(); await w(page, 400);
  const th = await page.evaluate(() => { const t = [...document.querySelectorAll('table.tsu-cards thead th')].find(x => x.innerText.trim() === '緊急連絡先'); if (!t) return null; const r = document.createRange(); r.selectNodeContents(t); return r.getClientRects().length; });
  ok(th === 1, `F 災害時の見出し「緊急連絡先」が 1 行 (${th})`);
  const P = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return d.patients.find(x => x.status === '利用中' && !x.endDate).id; });
  await go(page, 'tsusho_keikaku', P); await w(page, 1000);
  const nw = page.locator('button:visible', { hasText: /新規作成/ }).first();
  if (await nw.count()) { await nw.click(); await w(page, 1200); }
  const g = await page.evaluate(() => { const el = document.querySelector('[data-testid="tk-short-achieve"]'); if (!el) return null; const tops = [...el.children].map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2)); return { n: tops.length, spread: Math.max(...tops) - Math.min(...tops) }; });
  ok(g && g.n === 4 && g.spread <= 6, `F 通所介護計画書の「達成度」と 達成 / 一部 / 未達 が同じ行 (${JSON.stringify(g)})`);
  await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
