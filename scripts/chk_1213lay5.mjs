// 2026-12-13 trial741: 表示の残り(スマホ / iPad): 体力測定の項目名の欄・興味関心 / ADL / 実施の押す所・計画書の編集の上の段・クラス在籍表・招待のボタン・運転者の名前 / 休止の帯(終了日があるときは 再開日を設定 を出さない)
//   実行: node chk/chk_1213lay5.mjs [port]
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
const pid1 = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(x => x.status === '利用中' && !x.endDate).id);
const barH = (page) => page.evaluate(() => { const c = document.querySelector('[data-testid="kk-close"]'); if (!c) return null; const bar = c.parentElement; const r = bar.getBoundingClientRect(); const nm = bar.querySelector('.tsu-kk-ttl > span'); const ttl = bar.querySelector('.tsu-kk-ttl'); const btn = [...bar.querySelectorAll('button')].filter(x => x.offsetParent).map(x => { const q = x.getBoundingClientRect(); return { t: x.innerText.trim().slice(0, 10), top: Math.round(q.top), l: Math.round(q.left), r: Math.round(q.right) }; }); return { h: Math.round(r.height), nmW: nm ? Math.round(nm.getBoundingClientRect().width) : 0, nm: nm ? nm.innerText : '', ttlFs: ttl ? getComputedStyle(ttl).fontSize : '', btn, doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });

// ===== A スマホ: 各種設定 → 体力測定 の項目名の欄 =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page);
  await go(page, 'settings'); await w(page, 1000);
  await page.locator('[data-testid="settings-tabs"] button', { hasText: '体力測定' }).first().click().catch(() => {}); await w(page, 800);
  const m = await page.evaluate(() => { const t = document.querySelector('[data-testid="fit-items-table"]'); const ins = [...t.querySelectorAll('input[data-testid^="fit-item-name-"]')].map(i => ({ v: i.value, sw: i.scrollWidth, cw: i.clientWidth })); const tr = t.getBoundingClientRect(); return { ins, tbl: [Math.round(tr.left), Math.round(tr.right)], doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });
  const long = m.ins.find(x => /立ち上がり/.test(x.v));
  ok(!!long && long.sw <= long.cw, `A 「20秒立ち上がり」が欄に全部入る (${JSON.stringify(long)})`);
  ok(m.ins.length > 0 && m.ins.every(x => x.sw <= x.cw), `A 見本の項目名は どれも欠けない (${m.ins.filter(x => x.sw > x.cw).map(x => x.v).join(' / ')})`);
  ok(m.tbl[1] <= 390 && m.doc[0] <= m.doc[1], `A 表は画面の中 (${JSON.stringify(m.tbl)})`);
  const el = page.locator('input[data-testid^="fit-item-name-"]').first(); if (await el.count()) await el.scrollIntoViewIfNeeded(); await w(page, 300); await shot(page, 'a_fit.png');
  await ctx.close(); }

// ===== B スマホ: 興味・関心 のチェック・編集の上の段 =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page); const P = await pid1(page);
  await go(page, 'kyomi_kanshin', P); await w(page, 1000);
  const nw = (await page.getByTestId('kk-flow-blank').count()) ? page.getByTestId('kk-flow-blank') : (await page.getByTestId('kk-flow-start').count()) ? page.getByTestId('kk-flow-start') : page.locator('button:visible', { hasText: /新規作成/ }).first(); /* ★ trial774: 新規作成は「作成の流れ」の白紙から */ if (await nw.count()) { await nw.click(); await w(page, 1000); }
  const m = await page.evaluate(() => { const ls = [...document.querySelectorAll('[data-testid="ki-chk"]')].filter(l => l.offsetParent); const rs = ls.map(l => l.getBoundingClientRect()); return { n: ls.length, minH: Math.round(Math.min(...rs.map(r => r.height))), sameRow: Math.round(rs[0].top) === Math.round(rs[2].top), right: Math.round(Math.max(...rs.map(r => r.right))), gap: Math.round(rs[3].top - rs[0].top), doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });
  ok(m.n >= 90 && m.minH >= 40, `B チェックの行は 指で押せる高さ (${m.n} 個・いちばん低い ${m.minH}px)`);
  ok(m.sameRow && m.right <= 390 && m.doc[0] <= m.doc[1], `B 3 つのチェックは 1 行に並び、はみ出さない (右端 ${m.right})`);
  const c0 = page.locator('[data-testid="ki-chk"]').nth(1); await c0.tap({ position: { x: 30, y: 4 } }); await w(page, 200);
  ok(await c0.locator('input').isChecked(), 'B 行の上の方を押しても チェックが入る');
  const bh = await barH(page);
  ok(bh && bh.h <= 112, `B 編集の上の段は 2 段まで (${bh && bh.h}px・前は 190px ほど)`);
  ok(bh && bh.nmW > 20 && /様/.test(bh.nm) && bh.ttlFs === '0px', `B お名前は出す・題名の文字は出さない (${bh && bh.nm})`);
  ok(bh && bh.btn.every(x => x.l >= 0 && x.r <= 390) && bh.doc[0] <= bh.doc[1], 'B ボタンは画面の中');
  await shot(page, 'b_kyomi.png'); await ctx.close(); }

// ===== C スマホ: 通所介護計画書 の編集(上の段・実施 / 一部 / 未実施・1 日の流れの 削除) =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page); const P = await pid1(page);
  await go(page, 'tsusho_keikaku', P); await w(page, 1000);
  const nw = (await page.getByTestId('kk-flow-blank').count()) ? page.getByTestId('kk-flow-blank') : (await page.getByTestId('kk-flow-start').count()) ? page.getByTestId('kk-flow-start') : page.locator('button:visible', { hasText: /新規作成/ }).first(); /* ★ trial774: 新規作成は「作成の流れ」の白紙から */ if (await nw.count()) { await nw.click(); await w(page, 1200); }
  const bh = await barH(page);
  ok(bh && bh.h <= 160, `C 編集の上の段は 3 段まで (${bh && bh.h}px・前は 207px)`);
  const iSave = bh ? bh.btn.findIndex(x => /保存して閉じる/.test(x.t)) : -1; const sv = bh && bh.btn[iSave]; const later = bh ? bh.btn.filter(x => /ダウンロード|送付セット|下書き/.test(x.t)) : [];
  ok(sv && later.every(x => x.top > sv.top + 3 || (Math.abs(x.top - sv.top) <= 3 && x.l > sv.l)) /* ★ trial763: 同じ段は ±3px(ボタンの高さが 1px 違う) */, `C 「保存して閉じる」が ダウンロード・送付セット より先 (${JSON.stringify(bh && bh.btn.map(x => x.t))})`);
  ok(bh && bh.btn.every(x => x.l >= 0 && x.r <= 390) && bh.doc[0] <= bh.doc[1], 'C ボタンは画面の中');
  await shot(page, 'c_tk.png');
  { const tg = page.getByTestId('tk-eval-toggle'); if (await tg.count() && (await tg.getAttribute('aria-pressed')) !== 'true') { await tg.click(); await w(page, 300); } } // ★ trial762: 評価の欄はふだん隠す
  const m = await page.evaluate(() => { const j = [...document.querySelectorAll('[data-testid="tk-jisshi"]')].filter(x => x.offsetParent).map(x => Math.round(x.getBoundingClientRect().height)); const d = [...document.querySelectorAll('[data-testid="tk-flow-del"]')].filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.right)]; }); return { j, d }; });
  ok(m.j.length >= 3 && m.j.every(h => h >= 40), `C 実施 / 一部 / 未実施 は 指で押せる高さ (${m.j.slice(0, 3)})`);
  ok(m.d.length > 0 && m.d.every(q => q[0] >= 36 && q[1] >= 36 && q[2] <= 390), `C 1 日の流れの「削除」は 36px 以上・画面の中 (${JSON.stringify(m.d[0])})`);
  const dl = page.locator('[data-testid="tk-flow-del"]').first(); await dl.scrollIntoViewIfNeeded(); await w(page, 200); await shot(page, 'c_tk_flow.png');
  await ctx.close(); }

// ===== D スマホ: ADL評価 の選ぶ所 =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page); const P = await pid1(page);
  await go(page, 'life_hub', P); await w(page, 1000);
  const nw = page.locator('button:visible', { hasText: /ADL評価を新規作成|ADL評価を新しく作る/ }).first(); if (await nw.count()) { await nw.click(); await w(page, 1000); }
  const m = await page.evaluate(() => { const bs = [...document.querySelectorAll('[data-testid="adl-opt"]')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()); return { n: bs.length, minH: bs.length ? Math.round(Math.min(...bs.map(r => r.height))) : 0, right: bs.length ? Math.round(Math.max(...bs.map(r => r.right))) : 0, doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });
  ok(m.n >= 20 && m.minH >= 40, `D ADL の点数は 指で押せる高さ (${m.n} 個・いちばん低い ${m.minH}px)`);
  ok(m.right <= 390 && m.doc[0] <= m.doc[1], 'D はみ出さない');
  const bh = await barH(page); ok(bh && bh.h <= 112, `D 編集の上の段は 2 段まで (${bh && bh.h}px)`);
  const o = page.locator('[data-testid="adl-opt"]').first(); await o.scrollIntoViewIfNeeded(); await w(page, 200); await shot(page, 'd_adl.png');
  await ctx.close(); }

// ===== E スマホ: クラス在籍表 は横に動かない =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page);
  await go(page, 'class_roster'); await w(page, 1000);
  const m = await page.evaluate(() => { const sc = document.querySelector('[data-testid="cr-scroll"]'); const k = [...sc.children].map(c => { const r = c.getBoundingClientRect(); const cs = getComputedStyle(c); return [Math.round(r.left), Math.round(r.right), cs.borderLeftWidth, cs.borderTopLeftRadius]; }); const t = sc.querySelector('table').getBoundingClientRect(); return { cw: sc.clientWidth, sw: sc.scrollWidth, k, t: [Math.round(t.left), Math.round(t.right)], doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; });
  ok(m.sw <= m.cw + 1, `E 枠の中で横に動かない (中身 ${m.sw} / 枠 ${m.cw}・前は 378 / 366)`);
  ok(m.k.length === 2 && m.k.every(q => q[0] === 0 && q[1] === 390 && q[2] === '0px' && q[3] === '0px'), `E 白い枠は端から端まで(角・左右の線なし) (${JSON.stringify(m.k)})`);
  ok(m.t[0] >= 0 && m.t[1] <= 390 && m.doc[0] <= m.doc[1], `E 表は画面の中 (${JSON.stringify(m.t)})`);
  await shot(page, 'e_roster.png'); await ctx.close(); }

// ===== F iPad 縦: ケアマネ担当者の札の 招待のボタン・送迎表の車の見出しの 運転者の名前 =====
{ const { ctx, page } = await mk(devices['iPad Mini']); await adm(page);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.systemSettings.cmOffices = [{ name: '検査居宅介護支援事業所あおぞら', kana: 'アケンサ', phone: '03-1111-2222', fax: '03-1111-2223', address: '東京都架空区見本町1-2-3' }];
    d.systemSettings.careManagers = [{ office: '検査居宅介護支援事業所あおぞら', name: '検査 太郎', email: 'kensa@example.com' }, { office: '検査居宅介護支援事業所あおぞら', name: '検査 花子' }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  await go(page, 'cmmaster'); await w(page, 1000);
  const m = await page.evaluate(() => ['cm-invite-paper', 'cm-invite-mail'].map(t => [...document.querySelectorAll(`[data-testid="${t}"]`)].filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.height), Math.round(r.right)]; })));
  ok(m[0].length === 2 && m[1].length === 2 && [...m[0], ...m[1]].every(q => q[0] >= 32 && q[1] <= 768), `F 招待のボタンは 32px 以上・画面の中 (${JSON.stringify(m)})`);
  await shot(page, 'f_cm.png');
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1);
    const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 3);
    act.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const cars = ((d.diarySettings || {}).cars || []); const carId = cars[0]?.id || 'car1';
    d.transportPlans = d.transportPlans || {};
    d.transportPlans[`${iso}_AM`] = { cars: { [carId]: act.map((p, i) => ({ pid: p.id, t: `8:${10 + i * 10}`, mark: false })) }, walkers: [], others: [], un: [], driver: { [carId]: '検査用 運転太郎' }, _savedAt: Date.now() - 60000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); return { iso, carId }; });
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1500);
  const d = await page.evaluate((S) => { const el = document.querySelector(`[data-testid="tp-driver-txt-${S.iso}-AM-${S.carId}"]`); if (!el) return null; const r = el.getBoundingClientRect(); const head = el.closest('button').getBoundingClientRect(); const navi = document.querySelector(`[data-testid="tp-navi-${S.iso}-AM-${S.carId}"]`); const rg = document.createRange(); rg.selectNodeContents(el); const rects = [...rg.getClientRects()]; return { txt: el.innerText, sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth, inside: rects.every(q => q.right <= r.right + 1 && q.bottom <= r.bottom + 1), rows: new Set(rects.map(q => Math.round(q.top))).size, headH: Math.round(head.height), navi: !!navi, r: Math.round(r.right), nl: navi ? Math.round(navi.getBoundingClientRect().left) : 0 }; }, S);
  ok(d && d.navi && /運転太郎/.test(d.txt), `F 用意: 運転者の名前とナビが出ている (${JSON.stringify(d)})`);
  ok(d && d.sh <= d.ch + 1 && d.sw <= d.cw + 1 && d.inside && d.sh <= 32, `F 運転者の名前は欠けない(入りきらないときは 2 行) (高さ ${d && d.sh}px)`);
  ok(d && /検査用\n?\s*運転太郎|検査用 運転太郎/.test(d.txt) && d.headH <= 34, `F 車の見出しの高さは ほぼ同じ (${d && d.headH}px)`);
  ok(d && d.r <= d.nl, 'F 名前は ナビ のボタンに重ならない');
  await shot(page, 'f_tp.png'); await ctx.close(); }

// ===== G PC: 見た目は今までどおり =====
{ const { ctx, page } = await mk({ width: 1280, height: 800 }); await adm(page); const P = await pid1(page);
  await go(page, 'kyomi_kanshin', P); await w(page, 1000);
  const nw = (await page.getByTestId('kk-flow-blank').count()) ? page.getByTestId('kk-flow-blank') : (await page.getByTestId('kk-flow-start').count()) ? page.getByTestId('kk-flow-start') : page.locator('button:visible', { hasText: /新規作成/ }).first(); /* ★ trial774: 新規作成は「作成の流れ」の白紙から */ if (await nw.count()) { await nw.click(); await w(page, 1000); }
  const bh = await barH(page);
  const m = await page.evaluate(() => { const l = document.querySelector('[data-testid="ki-chk"]'); return Math.round(l.getBoundingClientRect().height); });
  ok(bh && bh.ttlFs === '14px' && bh.h <= 60, `G PC の編集の上の段は 1 段・題名も出る (${bh && bh.h}px・${bh && bh.ttlFs})`);
  ok(m < 30, `G PC のチェックの行の高さは今までどおり (${m}px)`);
  await ctx.close(); }

// ===== H 利用者マスタ: いまの休止に終了日が入っているときは「再開日を設定」を出さない =====
{ const { ctx, page } = await mk({ width: 1280, height: 800 }); await adm(page);
  const P = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const iso = (n) => { const t = new Date(); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
    const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate); const a = ps[0], b2 = ps[1];
    a.status = '休止'; a.pauseHistory = [{ reason: '検査入院', fromDate: iso(-9), toDate: iso(4) }]; a.statusUpdatedAt = Date.now();
    b2.status = '休止'; b2.pauseHistory = [{ reason: '検査入院', fromDate: iso(-9), toDate: '' }]; b2.statusUpdatedAt = Date.now();
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { a: a.id, b: b2.id, from: iso(-9).replace(/-/g, '/'), to: iso(4).replace(/-/g, '/') }; });
  await go(page, 'master', P.a); await w(page, 1200); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await w(page, 600);
  let per = page.getByTestId('pause-period');
  ok((await per.count()) === 1, 'H 用意: 休止の帯が出ている(終了日あり)');
  if (await per.count()) {
    const t = await per.innerText();
    ok(t.includes(P.from) && t.includes(P.to) && /利用中に戻ります/.test(t), `H 期間(開始〜終了)が出る (${t})`);
    ok((await page.getByTestId('pause-resume-btn').count()) === 0, 'H 終了日が入っているので「再開日を設定」は出ない');
    await page.locator('button[title="終了日をクリア"]').first().click(); await w(page, 600);
    ok((await page.getByTestId('pause-resume-btn').count()) === 1 && /休止開始/.test(await page.getByTestId('pause-period').innerText()), 'H 終了日を消すと「再開日を設定」が戻る');
  }
  await go(page, 'master', P.b); await w(page, 1200); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await w(page, 600);
  ok((await page.getByTestId('pause-resume-btn').count()) === 1 && /休止開始/.test(await page.getByTestId('pause-period').innerText()), 'H 終了日が無い休止は 今までどおり「再開日を設定」が出る');
  await shot(page, 'h_pause.png'); await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
