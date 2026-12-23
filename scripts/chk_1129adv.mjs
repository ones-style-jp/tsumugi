// 2026-11-29 trial663: 「前もって入れた変更が、その日が来る前から効いてしまう」の検査(見本ビルド)
//   S 基本利用日を先の日付から変える予定: 利用者マスタの変更履歴に「予定」の印・クラス在籍表は今日は前のまま／「いつの時点」を先の日にすると変更後・提供記録入力は その日の利用日
//   E 運動項目の「適用開始月」を先の月にした変更: 提供記録入力は その月が来るまで前の項目・その月の日付では新しい項目・各種設定に「まだ始まっていない変更」の知らせ
//   R スタッフの役職を先の日付から変える予定: 各種設定は今日の役職の枠に出て「予定」の札・先の日の変更を足しても壊れない・管理者は前もって入れられない・取り消し・保存・日誌は その日の役職
//   W 和暦の日付の欄: 年だけ選んでも入らない(月・日は空のまま)・3 つそろうと入る・「消す」で空に戻る
//   使い方: node chk/chk_1129adv.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4175'; const BASE = `http://localhost:${PORT}`;
const b = await chromium.launch(); const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };
const PC = { viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const jst = () => new Date(Date.now() + 9 * 3600 * 1000);
const iso = (d) => d.toISOString().slice(0, 10);
const D = (off) => { const d = jst(); d.setUTCDate(d.getUTCDate() + off); return iso(d); };
const dowOf = (s) => new Date(s + 'T00:00:00Z').getUTCDay();
const TODAY = D(0);
// 見本の店舗は日曜が休み → 日付のある画面は 日曜なら次の月曜で見る
const T0 = dowOf(TODAY) === 0 ? D(1) : TODAY; const DW = dowOf(T0); const DW2 = (DW % 6) + 1;
const FUT = D(20), FUT1 = D(21);
// T0 の次の月の、日曜でない日(5 日以降)
const T1 = (() => { const [y, m] = T0.split('-').map(Number); for (let day = 5; day < 12; day++) { const s = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; if (dowOf(s) !== 0) return s; } })();
const NEWEX = '見本新種目';
const ST = { id: 'stADV', name: '見本乙 予定' };

const boot = async (view, seed) => { const ctx = await b.newContext(PC);
  const page = await ctx.newPage(); const errs = []; const dlg = { prompt: null, msgs: [] };
  page.on('dialog', d => { dlg.msgs.push(d.type() + ':' + d.message().slice(0, 60)); if (d.type() === 'prompt' && dlg.prompt) d.accept(dlg.prompt); else d.accept(); });
  page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await page.evaluate(([view, seed, c]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.systemSettings = d.systemSettings || {}; d.diarySettings = d.diarySettings || {};
    const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate);
    const [A, B2] = ps; let exOld = null;
    if (seed === 'sched') {
      // A: いまは DW の午前に来ている → FUT から DW をやめて DW2 の午前へ／B: いまは DW に来ていない → FUT から DW の午前を足す
      const sa = ['', '', '', '', '', '', '']; sa[c.DW2] = 'AM'; A.scheduleAmPm = sa;
      A.scheduleChangeHistory = [{ dayIndex: c.DW, date: c.FUT, oldVal: 'AM', newVal: '' }, { dayIndex: c.DW2, date: c.FUT, oldVal: '', newVal: 'AM' }];
      const sb = [...(B2.scheduleAmPm || ['', '', '', '', '', '', ''])]; const oldB = ''; sb[c.DW] = 'AM'; B2.scheduleAmPm = sb;
      B2.scheduleChangeHistory = [{ dayIndex: c.DW, date: c.FUT, oldVal: oldB, newVal: 'AM' }];
      [A, B2].forEach(p => { delete p._fieldTs; });
      d.ticketRecords = (d.ticketRecords || []).filter(r => !((r.patientId === A.id || r.patientId === B2.id) && (r.date === c.T0 || r.date === c.FUT1)));
    }
    if (seed === 'ex') {
      const cur = (Array.isArray(d.systemSettings.exerciseItems) && d.systemSettings.exerciseItems.length) ? d.systemSettings.exerciseItems
        : [{ id: 'u1', name: '①ﾊﾞｲｸ', type: 'text', useKeypad: true, defaultUnit: '分' }, { id: 'u2', name: '②ﾚｯｸﾞP', type: 'text', useKeypad: true, defaultUnit: 'kg' }];
      exOld = cur.map(x => x.name);
      d.systemSettings.exerciseItems = [...cur, { id: 'uADV', name: c.NEWEX, type: 'text', useKeypad: true, defaultUnit: '回' }];
      d.systemSettings.exerciseItemsHistory = [...(d.systemSettings.exerciseItemsHistory || []).filter(h => h && h.effectiveTo < c.T0.slice(0, 7)), { effectiveTo: c.T0.slice(0, 7), items: cur }];
      delete d.systemSettings.exerciseItemsCleared;
    }
    if (seed === 'staff') {
      // いまは介護職員。FUT から生活相談員(前もって入れた変更)
      d.diarySettings.staff = [...(d.diarySettings.staff || []).filter(s => s && s.id !== c.ST.id), { id: c.ST.id, role: '生活相談員', name: c.ST.name, _roles: [{ until: c.FUTm1, role: '介護職員', role2: '' }] }];
      d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}) };
    }
    if (seed === 'wk') { ['careLevelHistory', '_fieldTs'].forEach(k => delete A[k]); Object.assign(A, { careLevel: '要介護1', careLevelFrom: '', careLevelTo: '' }); }
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view.v, pid: view.p === 'A' ? A.id : null, ...(view.date ? { date: view.date, ampm: 'AM' } : {}), t: Date.now() }));
    return { A: A.id, B: B2.id, an: A.name, bn: B2.name, exOld }; },
  [view, seed, { DW, DW2, FUT, FUT1, FUTm1: D(19), T0, NEWEX, ST }]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); return { page, ids, ctx, errs, dlg }; };
const body = (page) => page.evaluate(() => document.body.innerText.replace(/\s/g, ''));
const nz = (s) => String(s || '').replace(/\s/g, '');
const staffRow = (page) => page.evaluate((id) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.diarySettings.staff || []).find(s => s.id === id) || null; }, ST.id);

// ===== S 基本利用日 =====
{ const { page, ids, ctx, errs } = await boot({ v: 'master', p: 'A' }, 'sched');
  await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(600);
  ok('S1 利用者マスタの変更履歴: 先の日付の変更に「予定」の印が付く', await page.getByTestId('sched-hist-future').count() === 2, await page.getByTestId('sched-hist-future').count());
  ok('S1b エラーなし', errs.length === 0, errs); await ctx.close(); }
{ const { page, ctx, errs } = await boot({ v: 'class_roster' }, 'sched');
  const n = async (k) => { const t = await page.getByTestId(`cr-free-${k}`).innerText().catch(() => ''); const m = t.match(/(\d+)\s*／/); return m ? Number(m[1]) : null; };
  const a0 = await n(`${DW}_AM`), b0 = await n(`${DW2}_AM`);
  await page.getByTestId('cr-asof').fill(FUT1); await page.waitForTimeout(500);
  const a1 = await n(`${DW}_AM`), b1 = await n(`${DW2}_AM`);
  // DW の午前: A が抜けて B が入る(差し引き 0 なので、A・B を別々に見るため DW2 と合わせて確かめる)
  ok('S2 クラス在籍表: 今日は変更前の曜日・「いつの時点」を変更の日より先にすると変更後の曜日', a0 != null && b0 != null && b1 === b0 + 1 && a1 === a0, { today: [a0, b0], asof: [a1, b1] });
  ok('S3 「今日に戻す」が出る → 押すと今日の並びに戻る', await page.getByTestId('cr-asof-today').count() === 1 && (await page.getByTestId('cr-asof-today').click(), await page.waitForTimeout(400), (await n(`${DW2}_AM`)) === b0 && await page.getByTestId('cr-asof-today').count() === 0));
  ok('S3b エラーなし', errs.length === 0, errs); await ctx.close(); }
{ const { page, ids, ctx, errs } = await boot({ v: 'record', date: T0 }, 'sched');
  const t = await body(page);
  ok('S4 提供記録入力(変更の日より前): やめる予定の曜日にまだ出る・足す予定の曜日にはまだ出ない', t.includes(nz(ids.an)) && !t.includes(nz(ids.bn)), { a: t.includes(nz(ids.an)), b: t.includes(nz(ids.bn)), date: T0 });
  ok('S4b エラーなし', errs.length === 0, errs); await ctx.close(); }

// ===== E 運動項目 =====
{ const { page, ids, ctx, errs } = await boot({ v: 'record', date: T0 }, 'ex');
  const t = await body(page);
  ok('E1 提供記録入力(適用開始月より前): 新しい項目はまだ出ない・前の項目のまま', !t.includes(NEWEX) && t.includes(nz(ids.exOld[0])), { hasNew: t.includes(NEWEX), hasOld: t.includes(nz(ids.exOld[0])), date: T0 });
  ok('E1b エラーなし', errs.length === 0, errs); await ctx.close(); }
{ const { page, ctx, errs } = await boot({ v: 'record', date: T1 }, 'ex');
  const t = await body(page);
  ok('E2 提供記録入力(適用開始月の日付): 新しい項目が出る', t.includes(NEWEX), { date: T1 });
  ok('E2b エラーなし', errs.length === 0, errs); await ctx.close(); }
{ const { page, ctx, errs } = await boot({ v: 'settings' }, 'ex');
  await page.getByTestId('settings-vtab-record').click(); await page.waitForTimeout(800);
  const note = page.getByTestId('ex-pending-note');
  ok('E3 各種設定: 「まだ始まっていない変更があります」の知らせが出る・一覧は変更後の項目', await note.count() === 1 && /まだ始まっていない変更/.test(await note.innerText()) && (await page.locator(`input[value="${NEWEX}"]`).count() > 0 || (await body(page)).includes(NEWEX)), await note.count() ? (await note.innerText()).slice(0, 40) : null);
  ok('E3b エラーなし', errs.length === 0, errs); await ctx.close(); }

const _chgRole = async (page, id, role, iso) => { await page.getByTestId(`staff-role-change-${id}`).click(); await page.waitForTimeout(400); await page.getByTestId('staff-role-pop-act-main').click(); await page.waitForTimeout(200); await page.getByTestId('staff-role-pop-main-sel').selectOption(role); await page.getByTestId('staff-role-pop-main-date').fill(iso); { const q = page.getByTestId('staff-role-pop-qual'); if (await q.count()) await q.selectOption({ index: 1 }); } /* ★ 2026-12-23: することを選んでから入力・資格が要る役職は 資格も */ await page.getByTestId('staff-role-pop-main-ok').click(); await page.waitForTimeout(500); await page.getByTestId('staff-role-pop-close').click(); await page.waitForTimeout(400); }; // ★ 2026-12-23: 役職は「役職の変更」の小窓で(次の役職 + いつから) // // ★ 1202d: いつからは画面の中の小窓
// ===== R スタッフの役職 =====
{ const { page, ctx, errs, dlg } = await boot({ v: 'settings' }, 'staff');
  await page.getByTestId('settings-vtab-staff').click(); await page.waitForTimeout(800); // ★ trial780: 担当職員の表は「従業員名簿」へ
  const inGroup = (role) => page.locator(`[data-testid="staff-group-${role}"] [data-testid="staff-row-${ST.id}"]`).count();
  const pend = () => page.getByTestId(`staff-role-pending-${ST.id}`).allInnerTexts();
  ok('R1 各種設定: 今日の役職(介護職員)の枠に出る・先の役職(生活相談員)の枠には出ない', await inGroup('介護職員') === 1 && await inGroup('生活相談員') === 0, { kaigo: await inGroup('介護職員'), soudan: await inGroup('生活相談員') });
  const p1 = await pend(); ok('R2 「予定: ○/○ から 生活相談員」の札が出る', p1.length === 1 && p1[0].includes(FUT.replace(/-/g, '/')) && p1[0].includes('生活相談員'), p1);
  // もっと先の日から看護師へ(先に入っている変更を壊さない)
  dlg.prompt = D(40); await _chgRole(page, ST.id, '看護師', D(40)); await page.waitForTimeout(700);
  const p2 = await pend(); ok('R3 もっと先の日の変更を足しても、前の予定はそのまま(予定が 2 つ・今日の枠は変わらない)', p2.length === 2 && p2[0].includes('生活相談員') && p2[1].includes(D(40).replace(/-/g, '/')) && p2[1].includes('看護師') && await inGroup('介護職員') === 1, p2);
  // 管理者は前もって入れられない
  dlg.prompt = D(50); dlg.msgs.length = 0; await _chgRole(page, ST.id, '管理者', D(50)); await page.waitForTimeout(700);
  ok('R4 管理者への変更は前もって入れられない(知らせが出て、何も変わらない)', dlg.msgs.some(m => m.startsWith('alert:') && m.includes('前もって入れることができません')) && (await pend()).length === 2, dlg.msgs);
  // 手前の予定を取り消す
  dlg.prompt = null; await page.getByTestId(`staff-role-pending-cancel-${ST.id}`).first().click(); await page.waitForTimeout(700);
  const p3 = await pend(); ok('R5 手前の予定を「取り消す」→ その予定だけ消える', p3.length === 1 && p3[0].includes('看護師'), p3);
  const sv = page.locator('button:visible', { hasText: /^保存$/ }); if (await sv.count()) { await sv.first().click(); await page.waitForTimeout(1500); }
  const s = await staffRow(page);
  ok('R6 保存: 最後の役職=看護師・その前の日までは介護職員(区切りは 1 つ)', !!s && s.role === '看護師' && (s._roles || []).length === 1 && s._roles[0].until === D(39) && s._roles[0].role === '介護職員', s && { role: s.role, roles: s._roles });
  ok('R6b エラーなし', errs.length === 0, errs); await ctx.close(); }
{ const { page, ctx, errs } = await boot({ v: 'diary', date: T0 }, 'staff');
  const t = await page.evaluate(() => document.body.innerText);
  const roleOf = (t, name) => { const a = t.indexOf('担当職員'); const bIdx = t.indexOf('利用者', a + 1); const sec = t.slice(a, bIdx > 0 ? bIdx : undefined); const i = sec.indexOf(name); if (i < 0) return ''; let best = '', bi = -1; ['管理者', '生活相談員', '機能訓練指導員', '看護師', '介護職員'].forEach(rl => { const j = sec.lastIndexOf(rl, i); if (j > bi) { bi = j; best = rl; } }); return best; };
  const r0 = roleOf(t, ST.name) || roleOf(t, ST.name.split(' ')[0]);
  ok('R7 日誌(変更の日より前): 担当職員の欄では今の役職(介護職員)に出る', r0 === '介護職員', { role: r0, date: T0 });
  ok('R7b エラーなし', errs.length === 0, errs); await ctx.close(); }

// ===== W 和暦の日付の欄 =====
{ const { page, ctx, errs } = await boot({ v: 'master', p: 'A' }, 'wk');
  await page.locator('button:visible', { hasText: '個人ファイルで編集' }).first().click(); await page.waitForTimeout(1200);
  const sec = page.locator('div.mt-3', { hasText: '保険証の内容（選んで' }).last();
  const val = (k) => sec.locator(`[data-testid="wk-${k}"]`).first().getAttribute('data-value');
  const pick = async (k, v) => { await sec.locator(`[data-testid="wk-${k}"]`).first().click(); await page.waitForTimeout(250); await page.locator(`[data-testid="wk-${k}-opt"][data-value="${v}"]`).click(); await page.waitForTimeout(300); };
  ok('W0 保険証の欄が開く・認定有効期間の開始は空', await sec.count() === 1 && !(await val('y')) && !(await val('m')), { y: await val('y'), m: await val('m') });
  await pick('y', 8);
  ok('W1 年だけ選ぶ: 月・日は空のまま(勝手に入らない)・「年・月・日をすべて選ぶと入ります」が出る', (await val('y')) === '8' && !(await val('m')) && !(await val('d')) && await sec.getByTestId('wk-draft-note').count() === 1, { y: await val('y'), m: await val('m'), d: await val('d'), note: await sec.getByTestId('wk-draft-note').count() });
  await pick('m', 4);
  ok('W2 月まで選ぶ: まだ入らない', !(await val('d')) && await sec.getByTestId('wk-draft-note').count() === 1);
  await pick('d', 1);
  ok('W3 日まで選ぶ: 日付が入る(知らせは消える)', (await val('y')) === '8' && (await val('m')) === '4' && (await val('d')) === '1' && await sec.getByTestId('wk-draft-note').count() === 0, { y: await val('y'), m: await val('m'), d: await val('d') });
  await sec.getByTestId('wk-clear').first().click(); await page.waitForTimeout(400);
  ok('W4 「消す」: 空に戻る', !(await val('y')) && !(await val('m')) && !(await val('d')), { y: await val('y'), m: await val('m'), d: await val('d') });
  await pick('y', 8); await sec.getByTestId('wk-clear').first().click(); await page.waitForTimeout(300);
  ok('W5 途中まで選んで「消す」: 下書きも消える', !(await val('y')) && await sec.getByTestId('wk-draft-note').count() === 0);
  ok('W5b エラーなし', errs.length === 0, errs); await ctx.close(); }

await b.close();
const ng = R.filter(r => !r[1]); console.log(`\n${R.length - ng.length}/${R.length} PASS`); if (ng.length) { console.log('NG:', ng.map(r => r[0]).join(' / ')); process.exit(1); }
