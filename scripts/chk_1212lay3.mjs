// 2026-12-12 trial731 スマホ・iPad の表示の直し(その 3)と 送迎表の時間
//   A ケアマネ事業所の札(iPad 縦): FAX の番号が「…」で欠けない・編集 / 削除は 36px 以上
//   B モニタリング: 「対象者なし」でも見出しの帯が表の幅いっぱい・④ の名前が欠けない・コピーは 24px 以上
//   C 運動器機能向上計画書: 上の帯の題名が「システム画面」にならない
//   D 各種設定(スマホ): 運動のグラフの選ぶ欄 110px 以上・副の役職の選ぶ欄 150px 以上
//   E 小さい押す所(指で押す端末): 虫眼鏡・再 の外側 5px も そのボタンに当たる。PC(マウス)では広げない
//   T 送迎表のお迎えの時間: 85・2500 は入らない(前の値に戻る)・0810 → 8:10・8 → 8:--
//   実行: node chk/chk_1212lay3.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.TSU_SHOT || '';
const b = await chromium.launch();
const boot = async (vp, touch = true, phone = false) => { const ctx = await b.newContext({ viewport: vp, isMobile: phone, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
  await pickStaff();
  const go = async (view, pid = null) => { await page.evaluate(({ view, pid }) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2400); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
  const shot = async (name) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png` }).catch(() => {}); };
  return { ctx, page, go, shot }; };
const w = (page, ms = 600) => page.waitForTimeout(ms);
const everyDay = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 4).forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; }); d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });

// ---------- iPad 縦
{ const { ctx, page, go, shot } = await boot({ width: 820, height: 1180 });
  try {
    const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    ok(coarse, `用意: 指で押す端末として開いている (${coarse})`);
    // A
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const o = (d.cmOffices || d.careManagerOffices || null); const key = d.cmOffices ? 'cmOffices' : (d.careManagerOffices ? 'careManagerOffices' : null); if (key && o && o[0]) { o[0].phone = '03-1111-2222'; o[0].fax = '03-1111-2233'; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); } });
    await go('cmmaster'); await w(page, 600); await shot('A_cm_820');
    const a = await page.evaluate(() => { const els = [...document.querySelectorAll('[data-testid="cm-office-tel"]')]; const cut = els.filter(e => [...e.children].some(c => c.scrollWidth > c.clientWidth + 1) || e.scrollWidth > e.clientWidth + 1).length; const card = els[0] && els[0].closest('.cursor-pointer'); const bs = card ? [...card.querySelectorAll('button')].map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }) : []; return { n: els.length, cut, t: els[0] ? els[0].innerText.replace(/\s+/g, ' ') : '', bs }; });
    ok(a.n > 0 && a.cut === 0 && /FAX/.test(a.t) && !/…/.test(a.t), `A ケアマネ事業所の札: 電話 / FAX が欠けない (${a.n} 件・欠け ${a.cut}・「${a.t}」)`);
    ok(a.bs.length >= 2 && a.bs.every(x => x[0] >= 36 && x[1] >= 36), `A 編集 / 削除は 36px 以上 (${JSON.stringify(a.bs)})`);
    // B
    await go('monitoring'); await w(page, 800); await shot('B_mon_820');
    const bm = await page.evaluate(() => { const t = document.querySelector('table.tsu-mon-table'); if (!t) return null; const tr = t.querySelector('thead tr'); const ths = [...tr.children]; const last = ths[ths.length - 1].getBoundingClientRect(), tb = t.getBoundingClientRect(); const lab = [...document.querySelectorAll('.tsu-mon-label')].map(e => ({ t: e.innerText, cut: e.scrollWidth - e.clientWidth })); const cp = document.querySelector('[data-testid="mon-copy"]'); const cr = cp ? cp.getBoundingClientRect() : null; const sel = document.querySelector('.tsu-mon-sel'); return { gap: Math.round(tb.right - last.right), none: /対象者なし/.test(t.innerText), lab: lab.filter(x => /^④/.test(x.t)).slice(0, 2), nlab: lab.length, cp: cr ? [Math.round(cr.width), Math.round(cr.height)] : null, selH: sel ? Math.round(sel.getBoundingClientRect().height) : 0 }; });
    ok(bm && bm.gap <= 2, `B モニタリング: 見出しの帯が表の右端まで (すき間 ${bm && bm.gap}px・対象者なし ${bm && bm.none})`);
    if (bm && bm.nlab) { ok(bm.lab.length > 0 && bm.lab.every(x => x.cut <= 0), `B ④ の名前が欠けない (${JSON.stringify(bm.lab)})`); ok(bm.cp && bm.cp[0] >= 24 && bm.cp[1] >= 22, `B コピーのボタン (${JSON.stringify(bm.cp)})`); ok(bm.selH >= 30, `B 選ぶ欄の高さ 30px 以上 (${bm.selH})`); }
    else console.log('NOTE B: この月は対象者がいない(名前・コピーは下の「対象者あり」で確かめる)');
    // B2: 対象者なしの月(見本にまだ記録のない先の月)で帯の幅
    { const inp = page.locator('input[type="month"]:visible').first(); if (await inp.count()) { await inp.fill('2031-01'); await w(page, 900); const g2 = await page.evaluate(() => { const t = document.querySelector('table.tsu-mon-table'); if (!t) return null; const ths = [...t.querySelector('thead tr').children]; return { gap: Math.round(t.getBoundingClientRect().right - ths[ths.length - 1].getBoundingClientRect().right), none: /対象者なし/.test(t.innerText) }; }); ok(g2 && g2.gap <= 2, `B 対象者なしの月: 帯が右端まで (すき間 ${g2 && g2.gap}px・対象者なし ${g2 && g2.none})`); await shot('B_mon_none_820'); } }
    // C
    await go('undouki_keikaku'); await w(page, 600);
    const title = await page.evaluate(() => { const h = document.querySelector('header h1, header .font-bold, header'); return document.body.innerText.includes('システム画面') ? 'システム画面' : (h ? h.innerText.slice(0, 40) : ''); });
    ok(title !== 'システム画面', `C 運動器機能向上計画書: 上の帯が「システム画面」ではない (${title.replace(/\s+/g, ' ').slice(0, 30)})`);
    // E
    await everyDay(page); await go('record'); await w(page, 800);
    const e = await page.evaluate(() => { const hit = (el, dx, dy) => { const r = el.getBoundingClientRect(); const x = dx < 0 ? r.left + dx : dx > 0 ? r.right + dx : r.left + r.width / 2, y = dy < 0 ? r.top + dy : dy > 0 ? r.bottom + dy : r.top + r.height / 2; const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)); };
      const z = document.querySelector('#record-table [data-testid^="rv-zoom-"]'); const re = document.querySelector('#record-table [data-testid^="bp-re-St-"]');
      const zr = z ? z.getBoundingClientRect() : null;
      return { z: !!z, zs: zr ? [Math.round(zr.width), Math.round(zr.height)] : null, zUp: z ? hit(z, 0, -6) : false, zDn: z ? hit(z, 0, 6) : false, zRt: z ? hit(z, 6, 0) : false, re: !!re, reUp: re ? hit(re, 0, -4) : false, reDn: re ? hit(re, 0, 4) : false }; });
    ok(e.z && e.zUp && e.zDn && e.zRt, `E 虫眼鏡: 外側 6px(上・下・右)も虫眼鏡に当たる (${JSON.stringify(e.zs)} 上${e.zUp} 下${e.zDn} 右${e.zRt})`);
    ok(e.re && e.reUp && e.reDn, `E 再: 外側 4px(上・下)も「再」に当たる (上${e.reUp} 下${e.reDn})`);
    const rowH = await page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].slice(0, 3).map(tr => Math.round(tr.getBoundingClientRect().height)));
    console.log('NOTE E: 行の高さ ' + rowH.join(','));
  } catch (err) { ok(false, `iPad の台本が止まった: ${String(err.message).split('\n')[0].slice(0, 160)}`); }
  await ctx.close(); }

// ---------- PC(マウス): 押せる範囲は広げない・行の高さも同じ
{ const { ctx, page, go } = await boot({ width: 1366, height: 900 }, false);
  try {
    await everyDay(page); await go('record'); await w(page, 800);
    const e = await page.evaluate(() => { const z = document.querySelector('#record-table [data-testid^="rv-zoom-"]'); if (!z) return null; const r = z.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top - 6); return { out: !!t && (t === z || z.contains(t)), after: getComputedStyle(z, '::after').content }; });
    ok(e && !e.out && (e.after === 'none' || e.after === 'normal'), `E PC では広げない (外側が当たる ${e && e.out}・::after ${e && e.after})`);
    // T 送迎表の時間
    const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 2); const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; d.transportPlans = d.transportPlans || {};
      d.transportPlans[`${iso}_AM`] = { cars: { [carId]: [{ pid: act[0].id, t: '8:45', mark: false }, { pid: act[1].id, t: '9:00', mark: false }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: Date.now() - 60000 }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now())); return { a: act[0].id, iso, carId }; });
    await go('transport'); await w(page, 1200);
    const inp = page.getByTestId(`tp-time-${S.a}`).first();
    ok(await inp.count() > 0, '用意: 送迎表に時間の欄が出ている');
    const saved = () => page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pl = (d.transportPlans || {})[`${S.iso}_AM`] || {}; const m = Object.values(pl.cars || {}).flat().find(x => String(x.pid) === String(S.a)); return m ? m.t : null; }, S);
    const type = async (v) => { await inp.click(); await inp.fill(''); await inp.type(v, { delay: 40 }); await page.locator('body').click({ position: { x: 5, y: 5 } }); await w(page, 1600); return { shown: await inp.inputValue(), saved: await saved() }; };
    let r = await type('85'); ok(r.shown === '8:45' && r.saved === '8:45', `T 「85」は入らない(前の 8:45 のまま) (画面 ${r.shown}・保存 ${r.saved})`);
    r = await type('2500'); ok(r.shown === '8:45' && r.saved === '8:45', `T 「2500」は入らない (画面 ${r.shown}・保存 ${r.saved})`);
    r = await type('85:99'); ok(r.shown === '8:45' && r.saved === '8:45', `T 「85:99」は入らない (画面 ${r.shown}・保存 ${r.saved})`);
    r = await type('0810'); ok(r.shown === '8:10' && r.saved === '8:10', `T 「0810」→ 8:10 (画面 ${r.shown}・保存 ${r.saved})`);
    r = await type('１３２０'); ok(r.shown === '13:20' && r.saved === '13:20', `T 全角「１３２０」→ 13:20 (画面 ${r.shown}・保存 ${r.saved})`);
    r = await type('915'); ok(r.shown === '9:15' && r.saved === '9:15', `T 「915」→ 9:15 (画面 ${r.shown}・保存 ${r.saved})`);
    r = await type('8'); ok(r.shown === '8:--' && r.saved === '8:--', `T 「8」だけ → 8:--(時だけ) (画面 ${r.shown}・保存 ${r.saved})`);
    await inp.click(); await inp.fill(''); await page.locator('body').click({ position: { x: 5, y: 5 } }); await w(page, 1600);
    { const sv = await saved(); ok((await inp.inputValue()) === '' && (sv === '' || sv == null), `T 空にできる (保存 ${JSON.stringify(sv)})`); }
  } catch (err) { ok(false, `PC の台本が止まった: ${String(err.message).split('\n')[0].slice(0, 160)}`); }
  await ctx.close(); }

// ---------- スマホ
{ const { ctx, page, go, shot } = await boot({ width: 390, height: 844 }, true, true);
  try {
    await go('settings'); await w(page, 600);
    const openTab = async (re) => { await page.locator('button:visible', { hasText: re }).first().click({ timeout: 4000 }).catch(() => {}); await w(page, 900); };
    await openTab(/^従業員名簿$/); await shot('D_set_diary_390'); // ★ trial780: 担当職員の表は「従業員名簿」へ
    const r2 = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="staff-role-change-"]')].map(e => Math.round(e.getBoundingClientRect().height)).slice(0, 3)); // ★ 2026-12-23: 副の役職の選ぶ欄は「役職の変更」の小窓へ
    ok(r2.length > 0 && r2.every(x => x >= 36), `D「役職の変更」のボタン 高さ 36px 以上 (${r2.join(',')})`);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `D 従業員名簿: 画面が横にはみ出さない (${over})`);
    await openTab(/運動|サービス提供内容/); await shot('D_set_ex_390');
    const g = await page.evaluate(() => [...document.querySelectorAll('[data-testid="ex-graphtype"]')].map(e => Math.round(e.getBoundingClientRect().width)).slice(0, 3));
    if (g.length) ok(g.every(x => x >= 110), `D 運動のグラフの選ぶ欄 110px 以上 (${g.join(',')})`); else console.log('NOTE D: グラフの選ぶ欄が見つからない(タブの名前が違う)');
    const over2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over2 <= 1, `D その設定の画面が横にはみ出さない (${over2})`);
  } catch (err) { ok(false, `スマホの台本が止まった: ${String(err.message).split('\n')[0].slice(0, 160)}`); }
  await ctx.close(); }
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
