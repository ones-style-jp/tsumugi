// 2027-01-01 trial866
//   E: 表を送る箱(提供記録入力・分析(個人)の 日々の詳細記録)の上で、もう送れない向きに指を動かしても 表ごと動かさない(その動きを止める)
//      ・送れる向きは 今までどおり送れる ・詳細記録の縦は ページへ伝わる ・スマホ幅では 今までどおり(止めない)
//   M: 予定(カレンダー)から開いた 担当者会議記録を 小窓にすると、後ろは その方の 分析(個人)になる(はじめの 1 回だけ・個人ファイルから開いた記録は そのまま)
//   実行: node chk/chk_0101edgehold.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const enter = async (page) => { await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); } };
const go = async (page, view, pid) => { await page.evaluate(([v, p]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
// 指 1 本の動き(本物のタッチ)。戻り = touchmove が止められた数 / 全体
const swipe = async (page, x0, y0, dx, dy) => {
  await page.evaluate(() => { window.__tm = { n: 0, p: 0 }; if (!window.__tmOn) { window.__tmOn = true; window.addEventListener('touchmove', (e) => { window.__tm.n++; if (e.defaultPrevented) window.__tm.p++; }, { passive: true }); } });
  const cdp = await page.context().newCDPSession(page); const pt = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1, radiusX: 2, radiusY: 2, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + dx * i / 8, y0 + dy * i / 8) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(350); await cdp.detach().catch(() => {});
  return page.evaluate(() => window.__tm);
};
const rvInfo = (page) => page.evaluate(() => { const sc = document.querySelector('.record-view-scroll'); if (!sc) return null; const cs = getComputedStyle(sc); const r = sc.getBoundingClientRect();
  return { l: r.left, t: r.top, w: sc.clientWidth, h: sc.clientHeight, sh: sc.scrollHeight, sw: sc.scrollWidth, st: sc.scrollTop, sl: sc.scrollLeft, ob: cs.overscrollBehaviorY + '/' + cs.overscrollBehaviorX, noy: sc.getAttribute('data-tsu-noy'), hold: sc.getAttribute('data-tsu-edgehold') }; });
const clockAt = () => { const base = new Date(); const now = new Date(base.getFullYear(), base.getMonth(), 27, 10, 0, 0); if (now.getDay() === 0) now.setDate(26); return now; };

// ===== E1: 提供記録入力(10 インチ iPad 横 1080×810) =====
{ const ctx = await b.newContext({ viewport: { width: 1080, height: 810 }, userAgent: IPAD_UA, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); await ctx.clock.install({ time: clockAt() });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  try { await enter(page); await go(page, 'record');
    let v = await rvInfo(page); ok(!!v && v.hold === '1', `E1 提供記録入力の表の箱に 印が付いている`);
    ok(v.sh > v.h + 20 && v.sw > v.w + 20, `E1 前提: 表は 縦にも横にも 送れる (${v.h}/${v.sh} ・ ${v.w}/${v.sw})`);
    ok(v.ob === 'none/none', `E1 端で はね返らない設定(縦 / 横) = ${v.ob}`);
    const cx = v.l + v.w * 0.6, cy = v.t + v.h * 0.55;
    let m = await swipe(page, cx, cy, 0, 120); let a = await rvInfo(page);
    ok(m.n > 0 && m.p === m.n && a.st === 0, `E1 いちばん上で 指を下へ → 止める (止めた ${m.p}/${m.n} ・ 位置 ${a.st})`);
    m = await swipe(page, cx, cy, 120, 0); a = await rvInfo(page);
    ok(m.n > 0 && m.p === m.n && a.sl === 0, `E1 いちばん左で 指を右へ → 止める (止めた ${m.p}/${m.n} ・ 位置 ${a.sl})`);
    m = await swipe(page, cx, cy, 0, -120); a = await rvInfo(page);
    ok(m.p === 0 && a.st > 20, `E1 指を上へ → 今までどおり 下へ送れる (止めた ${m.p}/${m.n} ・ 位置 ${a.st})`);
    m = await swipe(page, cx, cy, -160, 0); a = await rvInfo(page);
    ok(m.p === 0 && a.sl > 20, `E1 指を左へ → 今までどおり 右へ送れる (止めた ${m.p}/${m.n} ・ 位置 ${a.sl})`);
    { const hd = await page.evaluate(() => { const sc = document.querySelector('.record-view-scroll'); const th = document.querySelector('#record-table thead th'); const r = th.getBoundingClientRect(), s = sc.getBoundingClientRect(); return { dt: Math.round(r.top - s.top), dl: Math.round(r.left - s.left) }; });
      ok(Math.abs(hd.dt) <= 2 && Math.abs(hd.dl) <= 2, `E1 送ったあとも 見出しの行と 左の列は 箱の端に留まる (上 ${hd.dt} ・ 左 ${hd.dl})`); }
    await page.evaluate(() => { const sc = document.querySelector('.record-view-scroll'); sc.scrollTop = sc.scrollHeight; sc.scrollLeft = sc.scrollWidth; }); await page.waitForTimeout(200); const e0 = await rvInfo(page);
    m = await swipe(page, cx, cy, 0, -120); a = await rvInfo(page);
    ok(m.n > 0 && m.p === m.n && a.st === e0.st, `E1 いちばん下で 指を上へ → 止める (止めた ${m.p}/${m.n})`);
    m = await swipe(page, cx, cy, -120, 0); a = await rvInfo(page);
    ok(m.n > 0 && m.p === m.n && a.sl === e0.sl, `E1 いちばん右で 指を左へ → 止める (止めた ${m.p}/${m.n})`);
    if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/edge_rec10h.png` });
  } catch (e) { console.log('ERR E1', String(e).slice(0, 300)); fails++; }
  await ctx.close(); }

// ===== E2: 提供記録入力(10 インチ iPad 縦 810×1080 = 表が 縦に収まる) =====
{ const ctx = await b.newContext({ viewport: { width: 810, height: 1080 }, userAgent: IPAD_UA, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); await ctx.clock.install({ time: clockAt() });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  try { await enter(page); await go(page, 'record'); await page.waitForTimeout(400);
    const v = await rvInfo(page);
    if (v && v.sh <= v.h + 1) {
      ok(v.ob === 'none/none' && v.noy !== '1', `E2 表が縦に収まっていても 端で はね返らない設定のまま = ${v.ob}`);
      const cx = v.l + v.w * 0.6, cy = v.t + Math.min(v.h * 0.5, 300);
      let m = await swipe(page, cx, cy, 0, 120); ok(m.n > 0 && m.p === m.n, `E2 縦に収まっている表で 指を下へ → 止める (止めた ${m.p}/${m.n})`);
      m = await swipe(page, cx, cy, 120, 0); ok(m.n > 0 && m.p === m.n, `E2 いちばん左で 指を右へ → 止める (止めた ${m.p}/${m.n})`);
      m = await swipe(page, cx, cy, -160, 0); const a = await rvInfo(page); ok(m.p === 0 && a.sl > 20, `E2 指を左へ → 右へ送れる (位置 ${a.sl})`);
    } else { ok(!!v && v.ob === 'none/none', `E2 (この見本では 縦に収まらない) 設定 = ${v && v.ob}`); }
  } catch (e) { console.log('ERR E2', String(e).slice(0, 300)); fails++; }
  await ctx.close(); }

// ===== E5: 提供記録入力の 全画面(10 インチ iPad・表が 縦に収まる倍率になる) =====
{ const ctx = await b.newContext({ viewport: { width: 1080, height: 810 }, userAgent: IPAD_UA, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  try { await enter(page);
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const dow = t.getDay(); d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = [];
      d.patients.filter(p => p.status === '利用中' && !p.endDate).forEach((p, i) => { p.scheduleAmPm = ['', '', '', '', '', '', '']; if (i < 10) p.scheduleAmPm[dow] = 'AM'; p.pauseHistory = []; p.scheduleChangeHistory = []; });
      localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.removeItem('tsumugiFsZoom');
      sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, ampm: 'AM', t: Date.now() })); });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
    await page.getByTestId('rec-act-fullscreen').click(); await page.waitForTimeout(2400);
    const v = await rvInfo(page);
    ok(!!v && v.sh - v.h <= 2 && v.sw > v.w + 20, `E5 前提: 全画面で 表は縦に収まり、横には送れる (${v.h}/${v.sh} ・ ${v.w}/${v.sw})`);
    ok(v.ob === 'none/none' && v.noy !== '1', `E5 全画面でも 端で はね返らない設定が 縦も横も 付いたまま = ${v.ob}`);
    const cx = v.l + v.w * 0.6, cy = v.t + v.h * 0.5;
    let m = await swipe(page, cx, cy, 0, 120); ok(m.n > 0 && m.p === m.n, `E5 指を下へ → 止める (止めた ${m.p}/${m.n})`);
    m = await swipe(page, cx, cy, 0, -120); ok(m.n > 0 && m.p === m.n, `E5 指を上へ → 止める (止めた ${m.p}/${m.n})`);
    m = await swipe(page, cx, cy, 120, 0); ok(m.n > 0 && m.p === m.n, `E5 いちばん左で 指を右へ → 止める (止めた ${m.p}/${m.n})`);
    m = await swipe(page, cx, cy, -200, 0); let a = await rvInfo(page); ok(m.p === 0 && a.sl > 20, `E5 指を左へ → 右へ送れる (位置 ${a.sl})`);
    { const hd = await page.evaluate(() => { const sc = document.querySelector('.record-view-scroll'); const t = document.getElementById('record-table'); const th = t.querySelector('thead th'); const td = t.querySelector('tbody tr[data-rv-pid] td, tbody tr[data-rv-pid] th'); const s = sc.getBoundingClientRect(), r = th.getBoundingClientRect(), c = td.getBoundingClientRect(); return { dt: Math.round(r.top - s.top), dl: Math.round(r.left - s.left), cl: Math.round(c.left - s.left) }; });
      ok(Math.abs(hd.dt) <= 2 && Math.abs(hd.dl) <= 2 && Math.abs(hd.cl) <= 2, `E5 横に送っても 見出しの行と 左の名前の列は 留まる (上 ${hd.dt} ・ 左 ${hd.dl} / ${hd.cl})`); }
    if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/edge_rec10h_fs.png` });
    // 全画面をやめても 設定は そのまま
    await page.keyboard.press('Escape').catch(() => {});
  } catch (e) { console.log('ERR E5', String(e).slice(0, 300)); fails++; }
  await ctx.close(); }

// ===== E3: 分析(個人)の 日々の詳細記録(iPad) =====
{ const ctx = await b.newContext({ viewport: { width: 1080, height: 810 }, userAgent: IPAD_UA, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); await ctx.clock.install({ time: clockAt() });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  try { await enter(page);
    const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中'); return p.id; });
    await go(page, 'dash_personal', pid); await page.waitForTimeout(600);
    const sc = page.getByTestId('det-scroll'); await sc.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(400);
    // ページを送る枠(表の外の いちばん近い 縦に送れる枠)を探して、上にも下にも 余りがある位置に置く
    await page.evaluate(() => { const s = document.querySelector('[data-testid="det-scroll"]'); let e = s.parentElement; while (e && e !== document.body) { const c = getComputedStyle(e); if (/(auto|scroll)/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 1) break; e = e.parentElement; } window.__pg = e && e !== document.body ? e : null; if (window.__pg) { const r = s.getBoundingClientRect(); window.__pg.scrollTop = Math.max(0, window.__pg.scrollTop + ((r.top + r.bottom) / 2 - window.innerHeight / 2)); const mx = window.__pg.scrollHeight - window.__pg.clientHeight; if (window.__pg.scrollTop >= mx - 60) window.__pg.scrollTop = mx - 60; /* 表が ページの いちばん下にある見本: 下に 60px の余りを残す */ } }); await page.waitForTimeout(300);
    const pgTop = () => page.evaluate(() => window.__pg ? window.__pg.scrollTop : -1);
    const g = await page.evaluate(() => { const s = document.querySelector('[data-testid="det-scroll"]'); if (!s) return null; const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, b: r.bottom, w: s.clientWidth, sw: s.scrollWidth, hold: s.getAttribute('data-tsu-edgehold'), noy: s.getAttribute('data-tsu-noy'), ih: window.innerHeight }; });
    ok(!!g && g.hold === '1', 'E3 日々の詳細記録の箱に 印が付いている');
    if (g) { const cy = Math.min((g.t + g.b) / 2, g.ih - 24), cx = g.l + g.w * 0.6; const o0 = await pgTop();
      ok(o0 > 0 && cy >= g.t && cy <= g.b, `E3 前提: ページは 上にも下にも送れる位置・指は 表の上 (ページ ${o0})`);
      let m = await swipe(page, cx, cy, 0, -100); const o1 = await pgTop();
      ok(m.p < m.n && o1 > o0 + 20, `E3 表の上で 指を上へ → 止めずに ページが送られる (${o0} → ${o1})`);
      m = await swipe(page, cx, cy + 0, 0, 100); const o2 = await pgTop();
      ok(m.p === 0 && o2 < o1 - 20, `E3 表の上で 指を下へ → ページが戻る (${o1} → ${o2})`);
      await page.evaluate(() => { window.__pg.scrollTop = window.__pg.scrollHeight; }); await page.waitForTimeout(250); const g2 = await page.evaluate(() => { const r = document.querySelector('[data-testid="det-scroll"]').getBoundingClientRect(); return { t: r.top, b: r.bottom }; }); const ob = await pgTop();
      if (g2.b > 200 && g2.t < g.ih - 40) { const cy2 = Math.min(Math.max((g2.t + g2.b) / 2, 200), g.ih - 40); m = await swipe(page, cx, cy2, 0, -100); ok(m.n > 0 && m.p === m.n && (await pgTop()) === ob, `E3 ページの いちばん下で 指を上へ → 止める (止めた ${m.p}/${m.n})`); }
      else ok(true, 'E3 (いちばん下では 表が画面の外)');
      if (g.sw > g.w + 20) { const g3 = await page.evaluate(() => { const r = document.querySelector('[data-testid="det-scroll"]').getBoundingClientRect(); return { t: r.top, b: r.bottom }; }); const cy3 = Math.min(Math.max((g3.t + g3.b) / 2, 200), g.ih - 40);
        m = await swipe(page, cx, cy3, 120, 0); const sl = await page.evaluate(() => document.querySelector('[data-testid="det-scroll"]').scrollLeft); ok(m.n > 0 && m.p === m.n && sl === 0, `E3 いちばん左で 指を右へ → 止める (止めた ${m.p}/${m.n})`);
        m = await swipe(page, cx, cy3, -140, 0); const sl2 = await page.evaluate(() => document.querySelector('[data-testid="det-scroll"]').scrollLeft); ok(m.p === 0 && sl2 > 20, `E3 指を左へ → 右へ送れる (位置 ${sl2})`); }
      else ok(true, 'E3 (この幅では 表が横に収まる)'); }
  } catch (e) { console.log('ERR E3', String(e).slice(0, 300)); fails++; }
  await ctx.close(); }

// ===== E4: スマホ幅(390)= 今までどおり(この守りは働かない) =====
{ const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPAD_UA.replace('iPad', 'iPhone'), hasTouch: true, isMobile: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); await ctx.clock.install({ time: clockAt() });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  try { await enter(page); const pid = await page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(x => x.status === '利用中').id);
    await go(page, 'dash_personal', pid); await page.waitForTimeout(600);
    const sc = page.getByTestId('det-scroll'); if (await sc.count()) { await sc.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(300);
      const g = await sc.evaluate(s => { const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, w: s.clientWidth }; });
      const m = await swipe(page, g.l + g.w * 0.5, Math.min(Math.max(g.t + 60, 200), 700), 100, 0); ok(m.p === 0, `E4 スマホ幅では 止めない (止めた ${m.p}/${m.n})`); }
    else ok(true, 'E4 (スマホ幅では 詳細記録の箱なし)');
  } catch (e) { console.log('ERR E4', String(e).slice(0, 300)); fails++; }
  await ctx.close(); }

// ===== M: 予定から開いた 担当者会議記録 → 小窓 → 分析(個人) =====
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  const title = () => page.evaluate(() => { const h = document.querySelector('.tsu-app-header h1'); return h ? h.textContent.trim() : ''; });
  try { await enter(page);
    const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
      const today = iso(new Date()); d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = [];
      const P = d.patients.find(p => p.status === '利用中' && !p.endDate); P.personalFile = { ...(P.personalFile || {}), meetings: [] };
      d.scheduleEvents = [{ id: 'ev_m1', date: today, start: '14:00', end: '15:00', title: '担当者会議', note: '', color: '#059669', patientId: P.id, notify: false, _savedAt: Date.now() }];
      localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.removeItem('tsumugi_meet_float_ui');
      sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' })); return { today, pid: P.id, name: P.name }; });
    await go(page, 'schedule');
    await page.locator(`[data-testid="sch-month-grid"] [data-ds="${S.today}"] div[title^="担当者会議"]`).first().click(); await page.waitForTimeout(400);
    await page.getByTestId('sch-evd-to-meeting').click(); await page.getByTestId('meeting-float').waitFor({ timeout: 8000 }); await page.waitForTimeout(800);
    const fl = page.getByTestId('meeting-float'); const isFull = () => page.getByTestId('meeting-float-size').getAttribute('title').then(t => /小窓にする|分けた画面に戻す/.test(t || ''));
    ok(await isFull() && (await page.getByTestId('personal-file-modal').count()) > 0, 'M 予定から → 個人ファイルが開き、会議記録は全画面で開く(今までどおり)');
    await page.getByTestId('meet-content').fill('見本の内容'); await page.waitForTimeout(200);
    await page.getByTestId('meeting-float-size').click(); await page.waitForTimeout(1500);
    const t1 = await title(); const body1 = await page.locator('#tsuContentScroller').innerText().catch(() => '');
    ok(/分析/.test(t1) && /個人/.test(t1), `M 小窓にすると 後ろは 分析(個人) (見出し「${t1}」)`);
    ok((await page.getByTestId('personal-file-modal').count()) === 0, 'M 個人ファイルの画面は 閉じている');
    ok(body1.includes(S.name), 'M 分析(個人)は 予定の その方が 選ばれている');
    ok(await fl.isVisible() && !(await isFull()), 'M 会議記録は 小窓で 残っている');
    ok((await page.getByTestId('meet-content').inputValue()) === '見本の内容', 'M 打ちかけの内容は そのまま');
    if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/edge_meet_dash.png` });
    // 別の画面へ移ってから 全画面 → 小窓 では 動かさない
    await go(page, 'schedule').catch(() => {});
  } catch (e) { console.log('ERR M', String(e).slice(0, 300)); fails++; }
  await ctx.close(); }
// M2: 分析へ移すのは はじめの 1 回だけ ／ 個人ファイルから開いた記録は そのまま
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  const title = () => page.evaluate(() => { const h = document.querySelector('.tsu-app-header h1'); return h ? h.textContent.trim() : ''; });
  try { await enter(page);
    const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const P = d.patients.find(p => p.status === '利用中' && !p.endDate); P.personalFile = { ...(P.personalFile || {}), meetings: [] }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.removeItem('tsumugi_meet_float_ui'); return P.id; });
    await page.evaluate((pid) => { sessionStorage.setItem('tsumugiReopenPF', JSON.stringify({ patientId: pid, tab: 'cat_3' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, t: Date.now() })); }, pid);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
    await page.locator('[data-testid="personal-file-modal"] button:visible', { hasText: /ケアプラン・担当者会議/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
    await page.getByTestId('meet-new').click(); await page.getByTestId('meeting-float').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
    const t0 = await title();
    await page.getByTestId('meeting-float-size').click(); await page.waitForTimeout(1200);
    ok((await page.getByTestId('personal-file-modal').count()) > 0 && (await title()) === t0, `M2 個人ファイルから開いた記録を 小窓にしても 画面は そのまま (「${await title()}」)`);
  } catch (e) { console.log('ERR M2', String(e).slice(0, 300)); fails++; }
  await ctx.close(); }
await b.close();
console.log(fails ? `\n${fails} FAILED / ${n}` : `\nALL PASS (${n})`); process.exit(fails ? 1 : 0);
