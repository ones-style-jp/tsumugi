// 2026-12-11 1211a(本部「脈だけ再検したのに、連絡帳の再測定の行に 1 回目の血圧も出る。測り直した方だけにしてほしい」)
//   提供記録入力で 1 回目(150/90 脈 88)→「再」→ 片方だけ測り直す → 連絡帳
//   ① 血圧の設定が「開始時のみ」(連絡帳は 開始時 / 再測定 の 2 行):
//        脈だけ測り直した方 = 再測定の行は脈 72 だけ(血圧は空)・開始時の行は 1 回目
//        血圧だけ測り直した方 = 再測定の行は 128/76 だけ(脈は空)
//        両方測り直した方 = 両方
//   ② 血圧の設定が「開始時 + 終了時」(連絡帳は最新の値の 1 行):
//        trial731 から 2 段: 上 = 1 回目(150/90 脈 88)・下 = 測り直した方だけ(印は「再」)
//   ③ 提供記録入力の欄は今までどおり(脈だけ測り直した方の血圧の欄は前の回の値・「脈だけ再検」の印 = 1203e)
//   実行: node chk/chk_1211cbrecheck.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
await pickStaff();
const go = async (view) => {
  await page.evaluate((view) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, ampm: 'AM', t: Date.now() })); }, view);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
};
const setMode = (mode) => page.evaluate((mode) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = { ...(d.systemSettings || {}), secondBpMode: mode }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, mode);
// 日曜・休業日でも人が出るように、見本の 3 人を毎日午前の利用にする。血圧の設定は「開始時のみ」
await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 3);
  ps.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
  d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.systemSettings.keypadDisabled = false; d.systemSettings.secondBpMode = 'startOnly';
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
});
await go('record');
const pids = await page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].filter(tr => tr.querySelector('[data-testid^="bp-cell-"][data-testid$="bpSt_combo_AM"]') && tr.querySelector('[data-testid^="bp-re-St-"]')).map(tr => tr.dataset.rvPid).slice(0, 3));
ok(pids.length === 3, `用意: 午前の方が 3 人 出ている (${pids.join(',')})`);
const pad = () => page.locator('[data-testid="digital-keypad"]');
const press = async (keys) => { for (const k of keys) { const p = pad(); const bt = k === 'OK' ? p.locator('button', { hasText: /^確定$/ }) : p.locator('button').filter({ hasText: new RegExp('^' + k.replace(/[.+/]/g, '\\$&') + '$') }).first(); await bt.click({ timeout: 3000 }); await page.waitForTimeout(130); } };
const bp = (pid) => page.locator(`[data-testid="bp-cell-${pid}-bpSt_combo_AM"]`);
const pl = (pid) => page.locator(`#record-table tr[data-rv-pid="${pid}"] input[inputmode="numeric"]`).first();
const read = (pid) => page.evaluate((pid) => { const tr = document.querySelector(`#record-table tr[data-rv-pid="${pid}"]`); const c = tr.querySelector('[data-testid$="bpSt_combo_AM"]'); const i = tr.querySelector('input[inputmode="numeric"]'); const m = tr.querySelector('[data-testid="bp-re-carry"]'); const k = ((tr.querySelector('[data-testid^="bp-re-St-"]') || {}).dataset || {}).reKind || ''; return { bp: (c.innerText || '').replace(/\s+/g, ''), pl: i ? i.value : '', mark: m ? m.innerText : (k === 'pl' ? '脈だけ再検' : k === 'bp' ? '血圧だけ再検' : '') }; }, pid); // trial730: 欄の下の行は無くなり、印は「再」のボタンの data-re-kind
const first = async (pid) => { await bp(pid).click(); await page.waitForTimeout(250); await press(['1', '5', '0', '/', '9', '0', 'OK']); await pl(pid).click(); await page.waitForTimeout(250); await press(['8', '8', 'OK']); await page.waitForTimeout(400); await page.locator(`[data-testid="bp-re-St-${pid}"]`).click(); await page.waitForTimeout(800); { const g = page.locator('[data-testid="bp-re-go"]'); if (await g.count()) { await g.click(); await page.waitForTimeout(500); } } /* trial730: 「再」は小窓 → 「再検する」 */ };
if (pids.length === 3) {
  const [A, B, C] = pids;
  try {
    await first(A); await pl(A).click(); await page.waitForTimeout(250); await press(['7', '2', 'OK']); await page.waitForTimeout(400);                                   // A: 脈だけ
    await first(B); await bp(B).click(); await page.waitForTimeout(250); await press(['1', '2', '8', '/', '7', '6', 'OK']); await page.waitForTimeout(400);                // B: 血圧だけ
    await first(C); await bp(C).click(); await page.waitForTimeout(250); await press(['1', '3', '0', '/', '8', '0', 'OK']); await pl(C).click(); await page.waitForTimeout(250); await press(['6', '6', 'OK']); await page.waitForTimeout(400); // C: 両方
    const va = await read(A);
    ok(!/\d/.test(va.bp) && va.pl === '72' && va.mark === '脈だけ再検', `③ 提供記録入力の欄(1211b): 脈だけ測り直した方の血圧は空のまま・印 (${va.bp.slice(0, 8)} 脈${va.pl} / ${va.mark})`);
    await page.waitForTimeout(3500); // 自動保存
    // ① 開始時のみ
    await go('print'); await page.waitForTimeout(800);
    const cb = () => page.evaluate(() => window.__tsuCbBp || {});
    let v = await cb();
    const s = (x) => (x ? `${x.up || ''}/${x.dn || ''} 脈${x.pl || ''}` : '(なし)');
    ok(v[A] && v[A].up === '150' && v[A].dn === '90' && v[A].pl === '88', `① 脈だけの方: 開始時の行は 1 回目 (${s(v[A])})`);
    ok(v[A] && v[A].r2 && !v[A].r2.up && !v[A].r2.dn && v[A].r2.pl === '72', `① 脈だけの方: 再測定の行は脈 72 だけ(血圧は空) (${s(v[A] && v[A].r2)})`);
    ok(v[B] && v[B].r2 && v[B].r2.up === '128' && v[B].r2.dn === '76' && !v[B].r2.pl, `① 血圧だけの方: 再測定の行は 128/76 だけ(脈は空) (${s(v[B] && v[B].r2)})`);
    ok(v[C] && v[C].r2 && v[C].r2.up === '130' && v[C].r2.dn === '80' && v[C].r2.pl === '66', `① 両方の方: 再測定の行は両方 (${s(v[C] && v[C].r2)})`);
    // 画面の文字でも(再測定の行に 150 / 90 が出ていない行が 1 つ以上・脈 72 だけの行がある)
    const rows2 = await page.locator('[data-testid="cb-vitals-row2"]').evaluateAll(els => els.map(e => (e.innerText || '').replace(/\s+/g, ' ').trim()));
    ok(rows2.some(t => /再測定/.test(t) && /72/.test(t) && !/\d+ \/ \d+/.test(t)), `① 画面: 再測定の行が脈 72 だけの紙がある (${JSON.stringify(rows2.filter(t => /72|128|130/.test(t)).slice(0, 3))})`);
    ok(rows2.some(t => /128 \/ 76/.test(t) && !/88/.test(t)), '① 画面: 再測定の行が 128 / 76 だけの紙がある');
    // ② 開始時 + 終了時
    await setMode('end'); await go('print'); await page.waitForTimeout(800);
    v = await cb();
    ok(v[A] && v[A].up === '150' && v[A].pl === '72', `② 脈だけの方: 行は最新の値(血圧は 1 回目・脈は測り直した値) (${s(v[A])})`);
    // ★ trial731: 測り直した行は 2 段(上 = 1 回目・下 = 測り直した方だけ・印は「再」)
    const nPl = await page.locator('[data-testid="cb-re-pl"]').count(), nBp = await page.locator('[data-testid="cb-re-bp"]').count();
    ok(nPl === 2, `② 脈だけ / 両方の方: 下の段の「脈拍」の所に「再」(2 枚)・血圧だけの方の脈には付けない (${nPl})`);
    ok(nBp === 2, `② 血圧だけ / 両方の方: 下の段の「血圧」の所に「再」(2 枚)・脈だけの方の血圧には付けない (${nBp})`);
    { const mk = await page.evaluate(() => [...document.querySelectorAll('[data-testid="cb-re-pl"], [data-testid="cb-re-bp"]')].map(e => ({ t: e.innerText.trim(), fs: parseFloat(getComputedStyle(e).fontSize) }))); ok(mk.length === 4 && mk.every(x => x.t === '再' && x.fs >= 16), `② 印は どれも「再」・16px 以上 (${JSON.stringify(mk)})`); }
    const tw = await page.evaluate(() => [...document.querySelectorAll('.cb-page')].map(pg => { const row = pg.querySelector('[data-testid="cb-vitals-row1"]'); if (!row || !row.querySelector('[data-testid="cb-two"]')) return null; const t = (k) => ((row.querySelector(`[data-testid="${k}"]`) || {}).innerText || '').replace(/\s+/g, ''); const tr = row.closest('tr'); const fs = parseFloat(getComputedStyle(row.querySelector('[data-testid="cb-first-bp"]')).fontSize);
      return { f: t('cb-first-bp'), fp: t('cb-first-pl'), r: t('cb-re-bp-v'), rp: t('cb-re-pl-v'), h: Math.round(tr.getBoundingClientRect().height), over: row.scrollHeight - row.clientHeight, fs, top: Math.round(row.querySelector('[data-testid="cb-first-bp"]').getBoundingClientRect().top), bot: Math.round(row.querySelector('[data-testid="cb-re-bp-v"]').getBoundingClientRect().top) }; }).filter(Boolean));
    ok(tw.length === 3, `② 測り直した 3 人の紙だけ 2 段 (${tw.length})`);
    ok(tw.every(x => x.f === '150/90' && x.fp === '88'), `② 上の段は 3 人とも 1 回目(150 / 90・脈 88) (${JSON.stringify(tw.map(x => x.f + ' ' + x.fp))})`);
    ok(tw.some(x => x.r === '' && x.rp === '72'), '② 脈だけの方: 下の段は脈 72 だけ(血圧は空)');
    ok(tw.some(x => x.r === '128/76' && x.rp === ''), '② 血圧だけの方: 下の段は 128 / 76 だけ(脈は空)');
    ok(tw.some(x => x.r === '130/80' && x.rp === '66'), '② 両方の方: 下の段は 130 / 80・脈 66');
    ok(tw.every(x => x.bot > x.top + 15 && x.fs >= 22), `② 2 段に分かれている・数字は 22px 以上 (${JSON.stringify(tw.map(x => [x.top, x.bot, x.fs]))})`);
    const h1 = await page.evaluate(() => [...document.querySelectorAll('[data-testid="cb-vitals-row1"]')].map(r => Math.round(r.closest('tr').getBoundingClientRect().height)));
    ok(new Set(h1).size === 1 && tw.every(x => x.over <= 1), `② 行の高さは測り直していない方と同じ・はみ出さない (${[...new Set(h1)].join(',')}px / ${tw.map(x => x.over).join(',')})`);
    const rows1 = await page.locator('[data-testid="cb-vitals-row1"]').evaluateAll(els => els.map(e => (e.innerText || '').replace(/\s+/g, ' ').trim()));
    ok(rows1.every(t => !/再測定|\(再\)/.test(t)), '② 「再測定」「(再)」の文字は出ない');
    if (process.env.TSU_SHOT) { const el = page.locator('.cb-page').filter({ has: page.locator('[data-testid="cb-two"]') }); const n = await el.count(); for (let i = 0; i < n; i++) await el.nth(i).locator('table').first().screenshot({ path: `${process.env.TSU_SHOT}/cb2_${i}.png` }).catch(() => {}); }
  } catch (e) { ok(false, `台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
}
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
