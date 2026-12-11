// 2026-12-11 trial730
//   R 再検の小窓(本部「欄の下の『1回目 時刻 … 脈だけ再検 戻す』で列が広がる・字が小さい。『再1』を押したら小窓で大きく出して、そこからさらに再検するか選べるように」)
//     「再」を押すと小窓(今までの回と今の値・大きな字)→「再検する」で今の値を控えて欄を空に／「この値に戻す」→ 確かめ → 戻る／欄の下の小さい行は出ない(列の幅が変わらない)
//     スマホの札・大きく表示でも同じ小窓／欠席の方は見るだけ(再検する・戻す は出ない)
//   Q 「どなたですか？」の PIN の数字は電卓の並び(3 列)・PC はキーボードの数字でも入る
//   実行: node chk/chk_1211repop.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch();
const mk = async (vp, phone) => { const ctx = await b.newContext({ viewport: vp, isMobile: !!phone, hasTouch: !!phone, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  const st = { dialogs: 0 }; page.on('dialog', d => { st.dialogs++; d.accept().catch(() => {}); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
  await pickStaff();
  const go = async () => { await page.evaluate(() => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, ampm: 'AM', t: Date.now() })); });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 3);
    ps.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.systemSettings.keypadDisabled = false; d.systemSettings.secondBpMode = 'end';
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  await go();
  return { ctx, page, go, st }; };
const pop = (page) => page.locator('[data-testid="bp-re-pop"]');
const T = (page, id) => page.locator(`[data-testid="${id}"]`);
const padPress = async (page, keys) => { for (const k of keys) { const p = page.locator('[data-testid="digital-keypad"]'); const bt = k === 'OK' ? p.locator('button', { hasText: /^確定$/ }) : p.locator('button').filter({ hasText: new RegExp('^' + k.replace(/[.+/]/g, '\\$&') + '$') }).first(); await bt.click({ timeout: 3000 }); await page.waitForTimeout(130); } };

// ---------- R(PC 幅)
try { const { ctx, page, st } = await mk({ width: 1366, height: 900 }, false);
  const pids = await page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].filter(tr => tr.querySelector('[data-testid^="bp-cell-"][data-testid$="bpSt_combo_AM"]') && tr.querySelector('[data-testid^="bp-re-St-"]')).map(tr => tr.dataset.rvPid).slice(0, 3));
  ok(pids.length === 3, `R 用意: 午前の方が 3 人 (${pids.join(',')})`);
  const [A, B] = pids;
  const bp = (pid) => T(page, `bp-cell-${pid}-bpSt_combo_AM`);
  const pl = (pid) => page.locator(`#record-table tr[data-rv-pid="${pid}"] input[inputmode="numeric"]`).first();
  const btn = (pid) => T(page, `bp-re-St-${pid}`);
  const read = (pid) => page.evaluate((pid) => { const tr = document.querySelector(`#record-table tr[data-rv-pid="${pid}"]`); const c = tr.querySelector('[data-testid$="bpSt_combo_AM"]'); const i = tr.querySelector('input[inputmode="numeric"]'); const bt = tr.querySelector('[data-testid^="bp-re-St-"]'); const td = c.closest('td'); return { bp: (c.innerText || '').replace(/\s+/g, ''), pl: i ? i.value : '', btn: bt ? bt.innerText.trim() : null, kind: bt ? bt.dataset.reKind : null, amber: bt ? /bg-amber-100/.test(bt.className) : false, tdW: Math.round(td.getBoundingClientRect().width), tdH: Math.round(td.getBoundingClientRect().height), rowTxt: (tr.innerText || '').replace(/\s+/g, ' '), mini: tr.querySelectorAll('[data-testid="bp-re-mini"], [data-testid="bp-re-row"]').length }; }, pid);
  const fill = async (pid) => { await bp(pid).click(); await page.waitForTimeout(250); await padPress(page, ['1', '5', '0', '/', '9', '0', 'OK']); await pl(pid).click(); await page.waitForTimeout(250); await padPress(page, ['8', '8', 'OK']); await page.waitForTimeout(400); };
  // 欄が空で控えも無いとき: 押しても何も出ない
  await btn(A).click(); await page.waitForTimeout(400); ok((await pop(page).count()) === 0, 'R 欄が空・控えなし: 「再」を押しても小窓は出ない');
  await fill(A); const v0 = await read(A);
  ok(v0.bp.startsWith('150/90') && v0.pl === '88' && v0.btn === '再' && !v0.amber, `R 1 回目を入れた (${v0.bp.slice(0, 8)} 脈${v0.pl} ボタン「${v0.btn}」)`);
  // 小窓が出る・確かめの知らせ(window.confirm)は出ない
  const d0 = st.dialogs; await btn(A).click(); await page.waitForTimeout(500);
  const t1 = (await pop(page).innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok((await pop(page).count()) === 1 && st.dialogs === d0, `R 「再」を押すと小窓(知らせの窓は出ない) (${st.dialogs - d0})`);
  ok(/開始時の血圧・脈/.test(t1) && /いま（1回目）/.test(t1) && /150 \/ 90/.test(t1) && /脈 ?88/.test(t1) && /「1回目」として残して/.test(t1), `R 小窓: 今の値と「1回目として残す」の説明 (${t1.slice(0, 90)})`);
  { const m = await page.evaluate(() => { const p = document.querySelector('[data-testid="bp-re-pop"]'); const box = p.firstElementChild.getBoundingClientRect(); let minFs = 99; const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (!n.nodeValue.trim()) continue; const fs = parseFloat(getComputedStyle(n.parentElement).fontSize); if (fs < minFs) minFs = fs; } const bts = [...p.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height)); const num = [...p.querySelectorAll('span')].filter(x => /^150 \/ 90$/.test(x.innerText.trim())).map(x => parseFloat(getComputedStyle(x).fontSize))[0]; return { minFs, bts, num, inX: box.left >= 0 && box.right <= window.innerWidth, inY: box.top >= 0 }; });
    ok(m.minFs >= 15 && m.num >= 22 && m.bts.every(h => h >= 44) && m.inX && m.inY, `R 小窓の字は 15px 以上・数字は 22px 以上・ボタンは 44px 以上 (${JSON.stringify(m)})`); }
  // 閉じる → 何も変わらない
  await T(page, 'bp-re-close').click(); await page.waitForTimeout(400); { const v = await read(A); ok((await pop(page).count()) === 0 && v.bp.startsWith('150/90') && v.pl === '88' && v.btn === '再', `R 「閉じる」: 値はそのまま (${v.bp.slice(0, 8)} 脈${v.pl})`); }
  // 再検する
  await btn(A).click(); await page.waitForTimeout(400); await T(page, 'bp-re-go').click(); await page.waitForTimeout(600);
  const v1 = await read(A);
  ok((await pop(page).count()) === 0 && !/\d/.test(v1.bp) && v1.pl === '' && v1.btn === '再1' && v1.amber, `R 「再検する」: 欄が空・ボタンは「再1」 (${v1.bp} / 脈${v1.pl} / ${v1.btn})`);
  ok(v1.mini === 0 && !/1回目/.test(v1.rowTxt) && !/戻す/.test(v1.rowTxt), 'R 欄の下に「1回目 …  戻す」の行は出ない');
  ok(Math.abs(v1.tdW - v0.tdW) <= 1 && Math.abs(v1.tdH - v0.tdH) <= 1, `R 列の幅・行の高さは 再検の前と同じ (幅 ${v0.tdW} → ${v1.tdW}・高さ ${v0.tdH} → ${v1.tdH})`);
  // 欄が空のまま開く: 「まだ入っていません」・再検するは押せない
  await btn(A).click(); await page.waitForTimeout(400);
  { const t = (await pop(page).innerText()).replace(/\s+/g, ' '); const dis = await T(page, 'bp-re-go').isDisabled(); ok(/1回目/.test(t) && /150 \/ 90/.test(t) && /いま（2回目）/.test(t) && /まだ入っていません/.test(t) && dis, `R 入れる前に開く: 1 回目の値と「まだ入っていません」・「再検する」は押せない (${t.slice(0, 80)})`); }
  await T(page, 'bp-re-close').click(); await page.waitForTimeout(300);
  // 脈だけ測り直す
  await pl(A).click(); await page.waitForTimeout(250); await padPress(page, ['7', '2', 'OK']); await page.waitForTimeout(500);
  const v2 = await read(A); ok(!/\d/.test(v2.bp) && v2.pl === '72' && v2.kind === 'pl', `R 脈だけ 72: 血圧の欄は空のまま・ボタンの印は脈だけ (${v2.bp} / 脈${v2.pl} / ${v2.kind})`);
  await btn(A).click(); await page.waitForTimeout(400);
  { const rows = await page.evaluate(() => [...document.querySelectorAll('[data-testid="bp-re-pop"] [data-testid="bp-re-row"], [data-testid="bp-re-pop"] [data-testid="bp-re-cur"]')].map(e => (e.innerText || '').replace(/\s+/g, ' ').trim()));
    ok(rows.length === 2 && /^1回目/.test(rows[0]) && /150 \/ 90/.test(rows[0]) && /脈 ?88/.test(rows[0]) && /この値に戻す/.test(rows[0]), `R 小窓 1 行目: 1 回目の値と「この値に戻す」 (${rows[0]})`);
    ok(/いま（2回目）/.test(rows[1] || '') && /脈だけ/.test(rows[1]) && /脈 ?72/.test(rows[1]) && !/150/.test(rows[1]) && /血圧 ?－/.test(rows[1]), `R 小窓 今の行: 脈だけ・血圧は「－」(1 回目の血圧は出さない) (${rows[1]})`); }
  // この値に戻す → 確かめ → やめる / 戻す
  await T(page, 'bp-re-del').first().click(); await page.waitForTimeout(300);
  ok((await T(page, 'bp-re-undo-ask').count()) === 1 && /いまの値は消えます/.test((await T(page, 'bp-re-undo-ask').innerText()).replace(/\s+/g, '')), 'R 「この値に戻す」: 小窓の中で確かめる(いまの値は消えます)');
  await T(page, 'bp-re-del-no').click(); await page.waitForTimeout(300); ok((await T(page, 'bp-re-undo-ask').count()) === 0 && (await pop(page).count()) === 1, 'R 「やめる」: 確かめが消えて小窓は開いたまま');
  await T(page, 'bp-re-del').first().click(); await page.waitForTimeout(300); const d1 = st.dialogs; await T(page, 'bp-re-del-ok').click(); await page.waitForTimeout(600);
  const v3 = await read(A); ok((await pop(page).count()) === 0 && st.dialogs === d1 && v3.bp.startsWith('150/90') && v3.pl === '88' && v3.btn === '再' && !v3.amber, `R 「戻す」: 1 回目の値に戻り、ボタンは「再」 (${v3.bp.slice(0, 8)} 脈${v3.pl} / ${v3.btn})`);
  // 2 回測り直す(脈だけ → 両方)・保存 → 再読み込み
  await btn(A).click(); await page.waitForTimeout(300); await T(page, 'bp-re-go').click(); await page.waitForTimeout(500);
  await pl(A).click(); await page.waitForTimeout(250); await padPress(page, ['7', '2', 'OK']); await page.waitForTimeout(500);
  await btn(A).click(); await page.waitForTimeout(300); { const t = (await T(page, 'bp-re-note').innerText()).replace(/\s+/g, ''); ok(/「2回目」として残して/.test(t), `R 2 回目の説明 (${t.slice(0, 40)})`); } await T(page, 'bp-re-go').click(); await page.waitForTimeout(500);
  await bp(A).click(); await page.waitForTimeout(250); await padPress(page, ['1', '3', '0', '/', '8', '0', 'OK']); await pl(A).click(); await page.waitForTimeout(250); await padPress(page, ['6', '6', 'OK']); await page.waitForTimeout(3800);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const v4 = await read(A); ok(v4.bp.startsWith('130/80') && v4.pl === '66' && v4.btn === '再2', `R 再読み込み後: 130/80 脈 66・ボタンは「再2」 (${v4.bp.slice(0, 8)} 脈${v4.pl} / ${v4.btn})`);
  await btn(A).click(); await page.waitForTimeout(400);
  { const rows = await page.evaluate(() => [...document.querySelectorAll('[data-testid="bp-re-pop"] [data-testid="bp-re-row"], [data-testid="bp-re-pop"] [data-testid="bp-re-cur"]')].map(e => (e.innerText || '').replace(/\s+/g, ' ').trim()));
    ok(rows.length === 3 && /^1回目/.test(rows[0]) && /150 \/ 90/.test(rows[0]) && /^2回目/.test(rows[1]) && /脈だけ/.test(rows[1]) && /脈 ?72/.test(rows[1]) && !/150/.test(rows[1]) && /いま（3回目）/.test(rows[2]) && /130 \/ 80/.test(rows[2]) && /脈 ?66/.test(rows[2]) && !/だけ/.test(rows[2]), `R 再読み込み後の小窓: 3 行(1 回目 / 2 回目 脈だけ / いま 両方) (${JSON.stringify(rows)})`); }
  // 幕を押しても閉じる
  await page.mouse.click(8, 500); await page.waitForTimeout(300); ok((await pop(page).count()) === 0, 'R 小窓の外を押すと閉じる');
  // 欠席の方: 控えがあればボタンは出て、見るだけ
  await fill(B); await btn(B).click(); await page.waitForTimeout(300); await T(page, 'bp-re-go').click(); await page.waitForTimeout(500); await pl(B).click(); await page.waitForTimeout(250); await padPress(page, ['7', '0', 'OK']); await page.waitForTimeout(3800);
  await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rs = (d.ticketRecords || []).filter(x => String(x.patientId) === String(pid) && Array.isArray(x.bpRe) && x.bpRe.length); rs.forEach(r => { r.status = '欠席'; r._savedAt = Date.now(); }); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); window.__n = rs.length; }, B);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  { const n = await btn(B).count(); if (n) { await btn(B).click(); await page.waitForTimeout(400); }
    const t = (await pop(page).innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(n === 1 && /1回目/.test(t) && (await T(page, 'bp-re-go').count()) === 0 && (await T(page, 'bp-re-del').count()) === 0 && (await T(page, 'bp-re-close').count()) === 1, `R 欠席の方: 控えは見られる・「再検する」「この値に戻す」は出ない (ボタン ${n} / ${t.slice(0, 60)})`); if (n) await T(page, 'bp-re-close').click(); }
  // 大きく表示
  { const zb = page.locator(`#record-table tr[data-rv-pid="${A}"] button[title*="大きな文字"]`).first(); if (await zb.count()) { await zb.click(); await page.waitForTimeout(700);
      const z = T(page, `zoom-bp-re-St-${A}`); const zt = (await z.innerText().catch(() => '')).trim(); const mini = await page.locator('[data-testid="bp-re-mini"]').count();
      await z.click().catch(() => {}); await page.waitForTimeout(400); const shown = await pop(page).count(); const top = shown ? await page.evaluate(() => { const p = document.querySelector('[data-testid="bp-re-pop"]').firstElementChild.getBoundingClientRect(); const e = document.elementFromPoint(p.left + p.width / 2, p.top + 20); return !!(e && e.closest('[data-testid="bp-re-pop"]')); }) : false;
      ok(zt === '再検2' && mini === 0 && shown === 1 && top, `R 大きく表示: ボタン「再検2」・下の行なし・小窓がいちばん手前 (${zt} / ${mini} / ${shown} / ${top})`); if (shown) await T(page, 'bp-re-close').click(); }
    else ok(false, 'R 大きく表示のボタンが見つからない'); }
  await ctx.close(); } catch (e) { ok(false, 'R 例外 ' + String(e.message || e).split('\n')[0].slice(0, 200)); }

// ---------- R(スマホ幅)
try { const { ctx, page } = await mk({ width: 390, height: 844 }, true);
  const row = page.locator('[data-testid^="rv-crow-"]').first(); const pid = (await row.getAttribute('data-testid')).replace('rv-crow-', ''); await row.click(); await page.waitForTimeout(800);
  await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); window.__pid = pid; }, pid);
  const rb = T(page, `bp-re-St-${pid}`).first();
  // 値を入れる(札の血圧・脈)
  const cells = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="rvp-"]')].map(e => e.getAttribute('data-testid')).slice(0, 40));
  const tap = async (sel, keys) => { await page.locator(sel).first().click(); await page.waitForTimeout(300); await padPress(page, keys); await page.waitForTimeout(300); };
  const bpSel = (await page.locator('button:visible', { hasText: '開始 血圧' }).count()) ? 'button:visible:has-text("開始 血圧")' : null;
  if (!bpSel) { console.log('phone cells', JSON.stringify(cells)); }
  if (bpSel) { await tap(bpSel, ['1', '5', '0', '/', '9', '0', 'OK']);
    await rb.click(); await page.waitForTimeout(500);
    const m = await page.evaluate(() => { const p = document.querySelector('[data-testid="bp-re-pop"]'); if (!p) return null; const box = p.firstElementChild.getBoundingClientRect(); const cl = p.querySelector('[data-testid="bp-re-close"]').getBoundingClientRect(); return { l: Math.round(box.left), r: Math.round(box.right), w: window.innerWidth, clB: Math.round(cl.bottom), ih: window.innerHeight, sw: p.scrollWidth, cw: p.clientWidth }; });
    ok(!!m && m.l >= 0 && m.r <= m.w && m.sw <= m.cw + 1 && m.clB <= m.ih, `R スマホ: 小窓が画面の幅に収まり、「閉じる」まで見えている (${JSON.stringify(m)})`);
    await T(page, 'bp-re-go').click(); await page.waitForTimeout(600);
    const t = (await rb.innerText()).replace(/\s+/g, ''); const mini = await page.locator('[data-testid="bp-re-mini"], [data-testid="bp-re-row"]').count();
    ok(/開始時を再測定（1回）/.test(t) && mini === 0, `R スマホ: 「開始時を再測定（1回）」・下の小さい行なし (${t} / ${mini})`); }
  else ok(false, 'R スマホ: 血圧の欄が見つからない');
  await ctx.close(); } catch (e) { ok(false, 'R スマホ 例外 ' + String(e.message || e).split('\n')[0].slice(0, 200)); }

// ---------- Q 「どなたですか？」の PIN
for (const [name, vp] of [['PC', { width: 1366, height: 900 }], ['iPad 縦', { width: 820, height: 1180 }], ['スマホ', { width: 390, height: 844 }]]) {
  try { const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
    await page.goto(`http://localhost:${PORT}/#picker`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
    const g = await page.evaluate(() => { const q = document.querySelector('[data-testid="quick-pin"]'); if (!q) return null; const r = (d) => { const e = q.querySelector(`[data-testid="quick-pin-${d}"]`); const x = e.getBoundingClientRect(); return { x: Math.round(x.left), y: Math.round(x.top), w: Math.round(x.width), h: Math.round(x.height), r: Math.round(x.right) }; }; const o = {}; ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'del'].forEach(d => { o[d] = r(d); }); const qb = q.getBoundingClientRect(); return { o, qr: Math.round(qb.right), ql: Math.round(qb.left), iw: window.innerWidth }; });
    const o = g && g.o;
    const calc = !!o && o['1'].y === o['2'].y && o['2'].y === o['3'].y && o['4'].y > o['1'].y && o['4'].x === o['1'].x && o['7'].x === o['1'].x && o['5'].x === o['2'].x && o['8'].x === o['2'].x && o['0'].x === o['2'].x && o['0'].y > o['8'].y && o['del'].x === o['1'].x && o['del'].y === o['0'].y && o['6'].x === o['3'].x && o['9'].x === o['3'].x;
    const big = !!o && Object.values(o).every(k => k.h >= 48 && k.w >= 60) && Object.values(o).every(k => k.x >= g.ql && k.r <= g.qr && k.r <= g.iw);
    ok(calc && big, `Q ${name}: 数字は電卓の並び(3 列・0 は 8 の下)・48px 以上・枠の中 (${o ? JSON.stringify({ 1: o['1'], 3: o['3'], 0: o['0'] }) : 'なし'})`);
    if (name === 'PC') {
      await page.keyboard.type('99'); await page.waitForTimeout(200);
      let dots = await page.evaluate(() => [...document.querySelectorAll('[data-testid="quick-pin-dots"] > div')].filter(e => getComputedStyle(e).backgroundColor === 'rgb(61, 80, 33)').length);
      ok(dots === 2, `Q PC: キーボードの数字でも入る (丸 ${dots})`);
      await page.keyboard.press('Backspace'); await page.waitForTimeout(200); dots = await page.evaluate(() => [...document.querySelectorAll('[data-testid="quick-pin-dots"] > div')].filter(e => getComputedStyle(e).backgroundColor === 'rgb(61, 80, 33)').length);
      ok(dots === 1, `Q PC: Backspace で 1 つ消える (丸 ${dots})`);
      await page.keyboard.press('Backspace'); await page.keyboard.type('1234'); await page.waitForTimeout(600);
      ok((await page.evaluate(() => window.__tsumugiE2E && window.__tsumugiE2E.picked)) === 'm1', 'Q PC: キーボードで 4 桁 → 本人として入る'); }
    await ctx.close(); } catch (e) { ok(false, `Q ${name} 例外 ` + String(e.message || e).split('\n')[0].slice(0, 200)); } }

await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
