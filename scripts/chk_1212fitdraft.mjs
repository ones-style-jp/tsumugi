// 2026-12-12 trial737: 体力測定の打ちかけを端末に控える(記録には入れない・離れただけでは記録しない)・開き直すと 戻す / 捨てる を聞く・24 時間で捨てる
//   実行: node chk/chk_1212fitdraft.mjs [port]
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

const DKEY = 'tsumugiFitDraft';
const vis = async (page, id) => (await page.getByTestId(id).count()) > 0 && await page.getByTestId(id).first().isVisible();
const draft = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), DKEY);
const firstInput = (page) => page.locator('[data-testid^="fit-row-"]').first().locator('input').first();

// ===== 体力測定: 打ちかけは端末に控える(記録には入れない)・開き直すと聞く =====
{ const { ctx, page, dlg } = await mk({ width: 1366, height: 900 });
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const P = act[0];
    d.systemSettings.keypadDisabled = true; d.fitnessRecords = (d.fitnessRecords || []).filter(r => r.patientId !== P.id);
    [P, act[1]].forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { pid: P.id, name: P.name, qname: act[1].name }; });
  await go(page, 'fitness', S.pid); await page.waitForTimeout(800);
  ok(!(await vis(page, 'fit-draft-ask')), 'F 打ちかけが無いときは何も聞かない');
  await firstInput(page).fill('23.5'); await page.waitForTimeout(400);
  let dr = await draft(page);
  ok(!!dr && String(dr.pid) === String(S.pid) && Object.values(dr.values).includes('23.5'), 'F 1 つ打つと、端末に控える');
  ok(((await data(page)).fitnessRecords || []).every(r => r.patientId !== S.pid), 'F 打っただけでは記録に入らない(保存を押すまで)');
  // 画面を離れた・スリープしたつもり(今までは ここで記録に入っていた)
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(((await data(page)).fitnessRecords || []).every(r => r.patientId !== S.pid), 'F ほかのアプリに切り替えた・スリープした だけでは記録に入らない');
  ok((await firstInput(page).inputValue()) === '23.5', 'F 戻ってくると、打ちかけはそのまま欄に残っている');
  // 再読み込み(保存しないまま)
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800); await go(page, 'fitness'); await page.waitForTimeout(800);
  ok(await vis(page, 'fit-draft-ask'), 'F 開き直すと「打ちかけがあります」と聞く');
  const t = (await page.getByTestId('fit-draft-ask').innerText().catch(() => ''));
  ok(t.includes(S.name) && t.includes('1 項目') && t.includes('まだ記録には入っていません'), 'F だれの・何項目かと、まだ記録に入っていないことが出る');
  await page.getByTestId('fit-draft-back').click(); await page.waitForTimeout(600);
  ok(!(await vis(page, 'fit-draft-ask')) && (await firstInput(page).inputValue()) === '23.5', 'F 「入力に戻す」で その方の欄に値が戻る');
  ok(((await data(page)).fitnessRecords || []).every(r => r.patientId !== S.pid), 'F 戻しただけでは記録に入らない');
  await page.locator('button', { hasText: /^保存$/ }).last().click(); await page.waitForTimeout(900);
  const rec = ((await data(page)).fitnessRecords || []).find(r => r.patientId === S.pid);
  ok(!!rec && Object.values(rec.values || {}).includes('23.5') && dlg.some(m => m.includes('保存しました')), 'F 「保存」を押すと記録に入る');
  ok((await draft(page)) === null, 'F 保存したら 控えは消える');
  // 捨てる
  await firstInput(page).fill('31'); await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800); await go(page, 'fitness'); await page.waitForTimeout(800);
  ok(await vis(page, 'fit-draft-ask'), 'F もう一度 打ちかけて開き直すと聞く');
  await page.getByTestId('fit-draft-drop').click(); await page.waitForTimeout(500);
  ok(!(await vis(page, 'fit-draft-ask')) && (await draft(page)) === null, 'F 「捨てる」で 控えが消える');
  const rec2 = ((await data(page)).fitnessRecords || []).find(r => r.patientId === S.pid);
  ok(!!rec2 && !Object.values(rec2.values || {}).includes('31'), 'F 捨てた値は記録に入っていない');
  // 24 時間より前の控えは聞かない
  await page.evaluate(([k, pid]) => localStorage.setItem(k, JSON.stringify({ store: '', pid, date: '2026-12-01', values: { x: '9' }, notes: {}, memo: null, t: Date.now() - 25 * 3600000 })), [DKEY, S.pid]);
  await go(page, 'fitness'); await page.waitForTimeout(800);
  ok(!(await vis(page, 'fit-draft-ask')), 'F 24 時間より前の控えは聞かない');
  // 別の方に切り替えるときの「保存しますか？」は今までどおり
  await go(page, 'fitness', S.pid); await page.waitForTimeout(800);
  await firstInput(page).fill('40'); await page.waitForTimeout(300);
  await page.getByTestId('fit-search-all').fill(S.qname.split(' ')[0]).catch(() => {}); await page.waitForTimeout(500);
  const other = page.locator('button', { hasText: S.qname }).first();
  ok((await other.count()) > 0, 'F 別の方が一覧にいる');
  if (await other.count()) { await other.click(); await page.waitForTimeout(500); ok(await vis(page, 'fit-switch-ask'), 'F 打ちかけのまま別の方を選ぶと「保存しますか？」(今までどおり)'); }
  await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
