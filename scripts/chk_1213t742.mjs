// 2026-12-13 trial742: PC の送迎表の名前の小窓の住所から地図・つかんで戻したとき小窓を出さない・休みの方をつかんで振替 / 提供記録の全画面は 60% まで / お知らせの曜日の並び
//   実行: node chk/chk_1213t742.mjs [port]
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
const w = (page, ms) => page.waitForTimeout(ms);
const OUT = process.env.TSU_SHOT || '';
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: OUT + name }); };
const adm = (page) => page.evaluate(() => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', roleLabel: '管理者', isAdmin: true })));

// ===== A PC の送迎表: 名前の小窓の住所を押すと、その方の場所を地図で開く(渡すのは番地まで) =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page);
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1);
    const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 2);
    act.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    act[0].address = '東京都架空区見本1-5-3'; act[0].addressBuilding = '都営見本一丁目アパート３号棟'; act[0].addressRoom = '205';
    act[1].address = ''; act[1].addressBuilding = ''; act[1].addressRoom = '';
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const cars = ((d.diarySettings || {}).cars || []); const carId = cars[0]?.id || 'car1';
    d.transportPlans = d.transportPlans || {};
    d.transportPlans[`${iso}_AM`] = { cars: { [carId]: act.map((p, i) => ({ pid: p.id, t: `8:${10 + i * 10}`, mark: false })) }, walkers: [], others: [], un: [], driver: {}, _savedAt: Date.now() - 60000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); return { iso, carId, n0: act[0].name, n1: act[1].name }; });
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1500);
  await page.locator(`[data-tpdrop="${S.carId}"][data-tpiso="${S.iso}"][data-tpslot="AM"] button`, { hasText: S.n0 }).first().click(); await w(page, 500);
  const a = page.getByTestId('tp-editp-map');
  ok((await a.count()) === 1, 'A 名前の小窓の住所が 押せる形で出る');
  if (await a.count()) {
    const m = await a.evaluate(el => ({ href: el.getAttribute('href'), target: el.getAttribute('target'), rel: el.getAttribute('rel'), txt: el.innerText }));
    const q = decodeURIComponent((m.href.split('query=')[1] || ''));
    ok(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/.test(m.href) && m.target === '_blank' && /noopener/.test(m.rel), 'A 押すと 別の画面で Google マップが開く');
    ok(q === '東京都架空区見本1-5-3', `A 地図に渡すのは番地まで(建物名・部屋番号は渡さない) (${q})`);
    ok(/都営見本一丁目アパート３号棟/.test(m.txt) && /205/.test(m.txt), `A 小窓の住所には 建物名・部屋番号も出たまま (${m.txt})`);
  }
  await shot(page, 'a_pop.png');
  await page.mouse.click(5, 5); await w(page, 400);
  await page.locator(`[data-tpdrop="${S.carId}"][data-tpiso="${S.iso}"][data-tpslot="AM"] button`, { hasText: S.n1 }).first().click(); await w(page, 500);
  ok((await page.getByTestId('tp-editp-map').count()) === 0 && /未入力/.test(await page.getByTestId('tp-editp-addr').innerText()), 'A 住所が無い方は 押す所を出さない');
  await ctx.close(); }

// ===== B 提供記録の全画面: 人数が多いときは 60% で止めて、下へ送って見る =====
{ const { ctx, page } = await mk({ width: 1180, height: 820 }); await adm(page);
  const seed = (n) => page.evaluate((n) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); let k = 0;
    d.patients.forEach(p => { if (p.status === '利用中' && !p.endDate && k < n) { k++; p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; } else if (p.status === '利用中') { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleChangeHistory = []; } });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.removeItem('tsumugiFsZoom'); return k; }, n);
  const st = () => page.evaluate(() => { const t = document.getElementById('record-table'); const sc = t.closest('.record-view-scroll'); const rows = t.querySelectorAll('tbody tr').length; const cell = t.querySelector('tbody tr td'); return { rows, zoom: document.querySelector('[data-testid="fs-zoom-val"]').innerText.trim(), short: !!document.querySelector('[data-testid="fs-fit-short"]') && !!document.querySelector('[data-testid="fs-fit-short"]').offsetParent, sh: sc.scrollHeight, ch: sc.clientHeight, canScroll: getComputedStyle(sc).overflowY }; });
  const n30 = await seed(30); await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, ampm: 'AM', t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
  await page.getByTestId('rec-act-fullscreen').click(); await w(page, 1500);
  let s = await st();
  ok(n30 >= 25 && s.rows >= 25, `B 用意: ${s.rows} 行の全画面`);
  ok(parseInt(s.zoom, 10) >= 60, `B 人数が多くても 60% より小さくしない (${s.zoom}・前は 45%)`);
  ok(s.short && s.sh > s.ch && /auto|scroll/.test(s.canScroll), `B 入りきらないことを帯に出し、下へ送れる (${JSON.stringify(s)})`);
  await shot(page, 'b_fs30.png');
  await page.getByTestId('fs-zoom-minus').click(); await w(page, 500); s = await st();
  ok(parseInt(s.zoom, 10) === 55 && !s.short, `B 自分で － を押せば もっと小さくできる・知らせは消える (${s.zoom})`);
  await page.getByTestId('fs-zoom-fit').click(); await w(page, 800); s = await st();
  ok(parseInt(s.zoom, 10) === 60 && s.short, `B 「全員」で 60% に戻る (${s.zoom})`);
  await seed(10); await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, ampm: 'AM', t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
  await page.getByTestId('rec-act-fullscreen').click(); await w(page, 1500); s = await st();
  ok(s.rows >= 10 && s.rows <= 12 && !s.short && s.sh <= s.ch + 1 && parseInt(s.zoom, 10) >= 100, `B 10 人は今までどおり 全員が 1 画面に入る (${JSON.stringify(s)})`);
  await shot(page, 'b_fs10.png'); await ctx.close(); }

// ===== C スマホ: お知らせ(個別に表示)の曜日は 1 行 =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page);
  await go(page, 'family_admin'); await w(page, 1200);
  const sp = page.locator('label:visible', { hasText: '個別に表示' }).first(); if (await sp.count()) { await sp.click(); await w(page, 500); }
  const g = page.getByTestId('fa-filter-days').first();
  ok((await g.count()) > 0 && await g.isVisible(), 'C 用意: 曜日の絞り込みが出ている');
  if ((await g.count()) > 0) {
    const m = await g.evaluate(el => { const bs = [...el.querySelectorAll('button')].map(b => b.getBoundingClientRect()); return { n: bs.length, tops: [...new Set(bs.map(r => Math.round(r.top)))].length, right: Math.round(Math.max(...bs.map(r => r.right))), minH: Math.round(Math.min(...bs.map(r => r.height))), doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });
    ok(m.n >= 6 && m.tops === 1, `C 曜日は 1 行に並ぶ(「土」だけ落ちない) (${JSON.stringify(m)})`);
    ok(m.right <= 390 && m.doc[0] <= m.doc[1] && m.minH >= 32, `C はみ出さない・押せる高さ (${m.minH}px)`);
    await g.scrollIntoViewIfNeeded(); await shot(page, 'c_days.png');
  }
  await ctx.close(); }

// ===== D PC の送迎表: つかんで動かして元の場所に戻したら 小窓は出ない / 押しただけなら出る / 休みの方をつかんで別の日へ → 振替 =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page);
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1);
    const isoOf = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if (t.getDay() === 5) t.setDate(t.getDate() + 3); // 金曜なら次の月曜(同じ週の表に 2 日並べる)
    const t2 = new Date(t); t2.setDate(t2.getDate() + 1); const iso = isoOf(t), iso2 = isoOf(t2);
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const A = act[0], B = act[1], X = act[2], Y = act[3];
    d.patients.forEach(p => { if (p.status === '利用中') { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleChangeHistory = []; } });
    [A, B].forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    [X, Y].forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[t.getDay()] = 'AM'; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    Y.status = '休止'; Y.pauseHistory = [{ reason: '検査入院', fromDate: isoOf(new Date(Date.now() - 5 * 86400000)), toDate: '' }];
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === X.id));
    d.ticketRecords.push({ id: `tr_${X.id}_${t.getFullYear()}_${t.getMonth() + 1}_${t.getDate()}`, patientId: X.id, name: X.name, kana: X.kana || '', date: `${t.getMonth() + 1}月${t.getDate()}日`, year: t.getFullYear(), dayOfWeek: '日月火水木金土'[t.getDay()], status: '欠席', tokki: '体調不良', exercises: {}, done: false, _savedAt: Date.now() - 60000 });
    const cars = ((d.diarySettings || {}).cars || []); const carId = cars[0]?.id || 'car1';
    d.transportPlans = d.transportPlans || {};
    d.transportPlans[`${iso}_AM`] = { cars: { [carId]: [A, B].map((p, i) => ({ pid: p.id, t: `8:${10 + i * 10}`, mark: false })) }, walkers: [], others: [], un: [], driver: {}, _savedAt: Date.now() - 60000 };
    d.transportPlans[`${iso2}_AM`] = { cars: { [carId]: [A, B].map((p, i) => ({ pid: p.id, t: `8:${10 + i * 10}`, mark: false })) }, walkers: [], others: [], un: [], driver: {}, _savedAt: Date.now() - 60000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); return { iso, iso2, carId, A: A.id, nA: A.name, X: X.id, nX: X.name, Y: Y.id, md2: `${t2.getMonth() + 1}月${t2.getDate()}日`, md1: `${t.getMonth() + 1}月${t.getDate()}日`, d2: t2.getDate(), mk2: `${t2.getFullYear()}-${String(t2.getMonth() + 1).padStart(2, '0')}` }; });
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1500);
  const nameBtn = page.locator(`[data-tpdrop="${S.carId}"][data-tpiso="${S.iso}"][data-tpslot="AM"] button`, { hasText: S.nA }).first();
  const bb = await nameBtn.boundingBox(); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  const pop = () => page.getByTestId('tp-editp-addr').count();
  // つかむ → 動かす → 元の場所に戻して離す
  await page.mouse.move(cx, cy); await page.mouse.down(); await w(page, 350);
  for (let i = 1; i <= 8; i++) { await page.mouse.move(cx + i * 15, cy + i * 4); await w(page, 25); }
  for (let i = 7; i >= 0; i--) { await page.mouse.move(cx + i * 15, cy + i * 4); await w(page, 25); }
  await page.mouse.up(); await w(page, 600);
  ok((await pop()) === 0, 'D つかんで動かし、元の場所に戻して離したときは 小窓が出ない');
  const ordOk = await page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const c = d.transportPlans[`${S.iso}_AM`].cars[S.carId]; return c.length === 2 && c[0].pid === S.A; }, S);
  ok(ordOk, 'D 並びは変わっていない');
  // そのあと ふつうに押す
  await w(page, 300); await nameBtn.click(); await w(page, 500);
  ok((await pop()) === 1, 'D そのあと 名前を押すと 小窓が出る');
  await page.mouse.click(5, 5); await w(page, 400);
  // ゆっくり押しただけ(動かさない)
  await page.mouse.move(cx, cy); await page.mouse.down(); await w(page, 350); await page.mouse.up(); await w(page, 500);
  ok((await pop()) === 1, 'D 動かさずに ゆっくり押しただけなら 今までどおり小窓が出る');
  await page.mouse.click(5, 5); await w(page, 400);
  // 休みの方
  const lst = page.getByTestId(`tp-abs-list-${S.iso}-AM`);
  await page.locator('details', { has: lst }).locator('summary').click(); await w(page, 400);
  const chip = page.getByTestId(`tp-abs-${S.iso}-AM-${S.X}`);
  ok((await chip.count()) === 1 && (await page.getByTestId(`tp-abs-${S.iso}-AM-${S.Y}`).count()) === 0 && /./.test(await lst.innerText()), 'D 休みの一覧: 欠席の方は つかめる・休止の方は つかめない');
  await shot(page, 'd_abs.png');
  const c1 = await chip.boundingBox(); const zone = page.locator(`[data-tpdrop="${S.carId}"][data-tpiso="${S.iso2}"][data-tpslot="AM"]`).first(); const z = await zone.boundingBox();
  // 同じ日の車へ落としても 何も起きない
  const z0 = await page.locator(`[data-tpdrop="${S.carId}"][data-tpiso="${S.iso}"][data-tpslot="AM"]`).first().boundingBox();
  await page.mouse.move(c1.x + c1.width / 2, c1.y + c1.height / 2); await page.mouse.down(); await w(page, 350);
  { const zz = await page.locator(`[data-tpdrop="${S.carId}"][data-tpiso="${S.iso}"][data-tpslot="AM"]`).first().boundingBox(); if (zz) Object.assign(z0, zz); } // 12/28(trial839): つかんだ名前は その場のまま・まわりが動く → 落とす先は つかんだあとの位置で見る
  for (let i = 1; i <= 10; i++) { await page.mouse.move(c1.x + (z0.x + 40 - c1.x) * i / 10, c1.y + (z0.y + z0.height - 12 - c1.y) * i / 10); await w(page, 30); }
  await w(page, 150); await page.mouse.up(); await w(page, 600);
  const same = await page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return d.transportPlans[`${S.iso}_AM`].cars[S.carId].length; }, S);
  ok(same === 2 && (await page.locator('text=を振替として登録').count()) === 0, 'D 休みの方を 同じ日の車へ落としても 入らない(振替の小窓も出ない)');
  // 次の日の車へ → 振替の小窓
  const c2 = await chip.boundingBox();
  await page.mouse.move(c2.x + c2.width / 2, c2.y + c2.height / 2); await page.mouse.down(); await w(page, 350);
  { const zz = await zone.boundingBox(); if (zz) Object.assign(z, zz); }
  for (let i = 1; i <= 12; i++) { await page.mouse.move(c2.x + (z.x + 40 - c2.x) * i / 12, c2.y + (z.y + z.height - 12 - c2.y) * i / 12); await w(page, 30); }
  await w(page, 200); await page.mouse.up(); await w(page, 800);
  const fk = page.locator('div', { hasText: /を振替として登録/ }).last();
  ok((await page.locator('text=を振替として登録').count()) > 0, 'D 休みの方を 次の日へ動かすと 振替の小窓が出る');
  await shot(page, 'd_fk.png');
  const reg = page.locator('button.bg-emerald-600:visible').last(); await reg.click(); await w(page, 1200);
  const r = await page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const r1 = d.ticketRecords.find(x => x.patientId === S.X && x.date === S.md1), r2 = d.ticketRecords.find(x => x.patientId === S.X && x.date === S.md2); const p2 = d.transportPlans[`${S.iso2}_AM`]; const inCar = (p2.cars[S.carId] || []).some(m => m.pid === S.X); return { s1: r1 && r1.status, t1: r1 && r1.tokki, s2: r2 && r2.status, sh: (((d.monthlyShifts || {})[S.mk2] || {})[S.X] || {})[`${S.d2}_AM`], inCar }; }, S);
  ok(r.s1 === '欠席' && /へ振替（体調不良）/.test(r.t1 || ''), `D 休んだ日は 欠席のまま・理由を引き継いで「◯月◯日AMへ振替」 (${r.t1})`);
  ok(r.s2 === '振替' && r.sh === '振替' && r.inCar, `D 次の日は 振替・車に入る (${JSON.stringify(r)})`);
  ok((await page.getByTestId(`tp-abs-${S.iso}-AM-${S.X}`).count()) === 0, 'D 振替になった休みは もうつかめない');
  await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
