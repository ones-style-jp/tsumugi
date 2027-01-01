// 2026-12-31 担当者会議記録の小窓(trial860 / 安定版 1231a) と 分析(個人)の 日々の詳細記録(trial860)
//   F: 小窓は「置き場」(いま見えている範囲)の中に出る・iPad は ページの中の位置(absolute)・キーボードが出ているあいだは その上に収まる・上の 保存 / 終了 が見切れない
//   S(試験版だけ): 右下のつまみで 横・縦の大きさ(文字の大きさは変わらない)・「分割」= 本体を左に寄せて 記録を右に・境目で幅を変える・たたむ / 全画面 / 終了で 本体が戻る・この端末に覚える
//   D(試験版だけ): 日々の詳細記録 = 下に動かしても 見出しの行が残る・血圧を測った時刻・再検の行
//   実行: node chk/chk_1231meetfloat.mjs --port 4175   (安定版の組み立て: --port 4173 --stable)
import { chromium, devices } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const STABLE = process.argv.includes('--stable');
const b = await chromium.launch(); const r = {}; const errs = [];
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const fakeVv = (h, top) => `(() => { const f = { get width() { return window.innerWidth; }, height: ${h}, offsetTop: ${top}, offsetLeft: 0, pageTop: ${top}, pageLeft: 0, scale: 1, addEventListener() {}, removeEventListener() {} }; try { Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => f }); } catch {} })();`;
async function open(label, dev, init) {
  const ctx = await b.newContext({ ...dev, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); if (init) await ctx.addInitScript(init); const page = await ctx.newPage();
  page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { errs.push(`${label}: ${e.message.slice(0, 160)}`); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  await page.evaluate(() => { localStorage.removeItem('tsumugi_meet_float_ui'); });
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中');
    p.personalFile = { ...(p.personalFile || {}), meetings: [] }; p.docBurden = [{ id: 'b1', name: 'image.jpg', type: 'image/jpeg', data: 'data:image/jpeg;base64,AAAA', uploadedAt: '2026年8月4日' }];
    p.startDate = '2025-01-27'; p.cmOffice = p.cmOffice || '見本ケアプラン'; p.cmName = p.cmName || '見本 花子';
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); Object.keys(localStorage).filter(k => k.startsWith('tsumugi_meet_draft')).forEach(k => localStorage.removeItem(k)); sessionStorage.removeItem('tsumugi_resume_meeting_float'); return p.id; });
  const openPF = async (tab) => { await page.evaluate(([pid, tab]) => { sessionStorage.setItem('tsumugiReopenPF', JSON.stringify(tab ? { patientId: pid, tab } : { patientId: pid })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, t: Date.now() })); }, [pid, tab]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {}); };
  const M = page.locator('[data-testid="personal-file-modal"]');
  const nMeet = () => page.evaluate((pid) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(p => p.id === pid).personalFile.meetings || []).length, pid);
  const fl = page.getByTestId('meeting-float');
  const openCM = async () => { if (!(await M.count())) await openPF('cat_3'); await page.locator('[data-testid="personal-file-modal"] button:visible', { hasText: /ケアプラン・担当者会議/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300); };
  await openPF('cat_3'); await openCM(); await page.getByTestId('meet-new-float').click(); await page.waitForTimeout(700);
  return { ctx, page, fl, pid, openPF, openCM };
}
const geo = (page) => page.evaluate(() => { const q = (s) => document.querySelector(s); const f = q('[data-testid="meeting-float"]'), st = q('[data-testid="meeting-float-stage"]'), ar = q('.tsu-app-root'); if (!f || !st) return null;
  const a = f.getBoundingClientRect(), s = st.getBoundingClientRect(), ap = ar ? ar.getBoundingClientRect() : null; const ta = q('[data-testid="meet-content"]');
  return { l: a.left, t: a.top, r: a.right, b: a.bottom, w: a.width, h: a.height, sl: s.left, st: s.top, sw: s.width, sh: s.height, abs: st.dataset.abs, spos: getComputedStyle(st).position, fpos: getComputedStyle(f).position, mode: f.dataset.mode || '', iw: window.innerWidth, ih: window.innerHeight,
    appW: ap ? ap.width : 0, appR: ap ? ap.right : 0, dockCls: document.documentElement.classList.contains('tsu-meet-dock'), fs: ta ? parseFloat(getComputedStyle(ta).fontSize) : 0, docScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    head: (() => { const x = q('[data-testid="meeting-float-close"]'); if (!x) return null; const c = x.getBoundingClientRect(); return { t: c.top, b: c.bottom }; })() }; });
const drag = async (page, x0, y0, dx, dy) => { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 + dx / 2, y0 + dy / 2, { steps: 4 }); await page.mouse.move(x0 + dx, y0 + dy, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(250); };
const near = (a, b2, t = 2) => Math.abs(a - b2) <= t;

// ── F: PC ──
{
  const { ctx, page, fl } = await open('pc', { viewport: { width: 1366, height: 900 } });
  let g = await geo(page);
  r.F1_pc_stage = !!g && g.abs === '0' && g.spos === 'fixed' && g.fpos === 'absolute' && near(g.sw, g.iw) && near(g.sh, g.ih);
  r.F2_pc_right_bottom = !!g && near(g.iw - g.r, 16) && near(g.ih - g.b, 16) && g.t >= 0 && g.l >= 0;
  r.F3_pc_head_visible = !!g && !!g.head && g.head.t >= 0 && g.head.b <= g.ih;
  // つかんで動かす(帯の 題名のあたり)
  await drag(page, g.l + 60, g.t + 18, -300, -120); let g2 = await geo(page);
  r.F4_pc_drag = near(g2.l, g.l - 300, 3) && near(g2.t, g.t - 120, 3);
  await drag(page, g2.l + 60, g2.t + 18, -3000, -3000); g2 = await geo(page);
  r.F5_pc_clamp = g2.l >= 3 && g2.t >= 3 && g2.l <= 6 && g2.t <= 6;
  // 入力して 保存できる
  await page.getByTestId('meet-content').fill('検査の記録'); await page.waitForTimeout(200);
  r.F6_pc_type = (await page.getByTestId('meet-content').inputValue()) === '検査の記録';
  if (!STABLE) {
    // ── S: 大きさ(右下のつまみ) ──
    g = await geo(page); const fs0 = g.fs;
    await drag(page, g.r - 8, g.b - 8, 220, 160); g2 = await geo(page);
    r.S1_resize_w = near(g2.w, g.w + 220, 4); r.S2_resize_h = g2.h >= g.h + 100 || near(g2.h, g.h + 160, 4); r.S3_resize_font_same = g2.fs === fs0;
    r.S4_resize_lefttop_stay = near(g2.l, g.l, 2) && near(g2.t, g.t, 2);
    await page.getByTestId('meeting-float-zoomin').click(); await page.waitForTimeout(200); const g3 = await geo(page);
    r.S5_zoom_font_only = g3.fs > fs0 && near(g3.w, g2.w, 2);
    await page.getByTestId('meeting-float-zoomout').click(); await page.waitForTimeout(200);
    // ── S: 分割 ──
    await page.getByTestId('meeting-float-dock').click(); await page.waitForTimeout(400); let d = await geo(page);
    r.S6_dock_mode = d.mode === 'dock' && d.dockCls && near(d.r, d.iw) && near(d.t, 0) && near(d.h, d.ih);
    r.S7_dock_third = near(d.w, Math.round(d.iw / 3), 3);
    r.S8_dock_no_overlap = d.appR <= d.l + 1 && near(d.appW, d.iw - d.w, 2);
    // ★ 2027-01-01 trial863: 画面いっぱいに固定して出す窓(個人ファイルなど)も 左に収まる(本体の中の窓 / body に直接出す窓)
    const fixedR = () => page.evaluate(() => { const ar = document.querySelector('.tsu-app-root'); const a = document.createElement('div'); a.className = 'fixed inset-0'; a.style.pointerEvents = 'none'; ar.appendChild(a); const b = document.createElement('div'); b.className = 'fixed inset-0'; b.style.pointerEvents = 'none'; document.body.appendChild(b); const o = { a: a.getBoundingClientRect().right, aw: a.getBoundingClientRect().width, b: b.getBoundingClientRect().right, iw: window.innerWidth }; a.remove(); b.remove(); return o; });
    { const x = await fixedR(); r.S8b_dock_fixed_inside = x.a <= d.l + 1 && x.b <= d.l + 1 && x.aw > 300; if (!r.S8b_dock_fixed_inside) console.log('S8b', JSON.stringify(x), d.l); }
    r.S9_dock_head = !!d.head && d.head.t >= 0;
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/meet_dock_pc.png` }).catch(() => {});
    // 境目をつかんで 幅を変える
    await drag(page, d.l + 6, 450, -150, 0); let d2 = await geo(page);
    r.S10_divider = near(d2.w, d.w + 150, 6) && near(d2.appW, d2.iw - d2.w, 2);
    // たたむ → 本体が戻る → 開く → また分割
    await page.getByTestId('meeting-float-min').click(); await page.waitForTimeout(400);
    r.S11_fold_restores = await page.evaluate(() => { const ap = document.querySelector('.tsu-app-root').getBoundingClientRect(); return Math.abs(ap.width - window.innerWidth) <= 1 && !document.documentElement.classList.contains('tsu-meet-dock') && !!document.querySelector('[data-testid="meeting-float-pill"]'); });
    { const x = await fixedR(); r.S11b_fold_fixed_full = Math.abs(x.a - x.iw) <= 1 && Math.abs(x.b - x.iw) <= 1; }
    await page.locator('button', { hasText: /（タップで開く）/ }).click(); await page.waitForTimeout(400); d = await geo(page);
    r.S12_unfold_dock = d.mode === 'dock' && d.dockCls && near(d.w, d2.w, 2);
    // 全画面 → 戻すと分割
    await page.getByTestId('meeting-float-size').click(); await page.waitForTimeout(400); d = await geo(page);
    r.S13_full = d.mode === 'full' && !d.dockCls && near(d.w, d.iw) && near(d.appW, d.iw, 1);
    await page.getByTestId('meeting-float-size').click(); await page.waitForTimeout(400); d = await geo(page);
    r.S14_back_to_dock = d.mode === 'dock' && d.dockCls;
    // 入力した文は そのまま
    r.S15_text_kept = (await page.getByTestId('meet-content').inputValue()) === '検査の記録';
    // 終了(保存せず) → 本体が戻る
    await page.getByTestId('meeting-float-close').click(); await page.waitForTimeout(300);
    await page.locator('button:visible', { hasText: /保存せずに終了/ }).first().click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(500);
    r.S16_close_restores = await page.evaluate(() => { const ap = document.querySelector('.tsu-app-root').getBoundingClientRect(); return Math.abs(ap.width - window.innerWidth) <= 1 && !document.documentElement.classList.contains('tsu-meet-dock') && !document.querySelector('[data-testid="meeting-float-stage"]'); });
    // この端末に覚える → もう一度 小窓で開くと 分割のまま
    r.S17_pref_saved = await page.evaluate(() => { try { const o = JSON.parse(localStorage.getItem('tsumugi_meet_float_ui')); return o.mode === 'dock' && o.ratio > 0.4 && o.w > 500; } catch { return false; } });
  }
  await ctx.close();
}
if (!STABLE) {
  // 覚えた形で開く(分割) → 重ねるに戻す
  const { ctx, page } = await open('pc2', { viewport: { width: 1366, height: 900 } }, `try { localStorage.setItem('tsumugi_meet_float_ui', JSON.stringify({ scale: 1, w: 0, h: 0, mode: 'dock', ratio: 0.4 })); } catch {}`);
  await page.waitForTimeout(100); let d = await geo(page);
  r.S18_pref_used = !!d && (d.mode === 'dock' ? near(d.w, Math.round(1366 * 0.4), 3) : false);
  await page.getByTestId('meeting-float-dock').click(); await page.waitForTimeout(400); d = await geo(page);
  r.S19_undock = d.mode === 'float' && !d.dockCls && near(d.appW, d.iw, 1) && d.w < 400;
  await ctx.close();
}
// ── S: iPad 縦向き(820px)は 本体が 720px より狭くなるので 分割しない(重ねる小窓のまま)(2027-01-01 trial864) ──
if (!STABLE) {
  const { ctx, page } = await open('ipad-v', { viewport: { width: 820, height: 1180 }, userAgent: IPAD_UA, hasTouch: true, isMobile: false }, `try { localStorage.setItem('tsumugi_meet_float_ui', JSON.stringify({ scale: 1, w: 0, h: 0, mode: 'dock', ratio: 0.4 })); } catch {}`);
  await page.evaluate(() => { try { localStorage.setItem('tsumugi_meet_float_ui', JSON.stringify({ scale: 1, w: 0, h: 0, mode: 'dock', ratio: 0.4 })); } catch {} });
  const x = await page.evaluate(() => { const f = document.querySelector('[data-testid="meeting-float"]'); if (!f) return null; const fr = f.getBoundingClientRect(); const ap = document.querySelector('.tsu-app-root').getBoundingClientRect(); let worst = 0, n = 0; f.querySelectorAll('input, textarea, select, button').forEach(el => { const q = el.getBoundingClientRect(); if (!q.width || !q.height) return; n++; worst = Math.max(worst, q.right - fr.right, fr.left - q.left); }); return { worst, n, fl: fr.left, fw: fr.width, appW: ap.width, iw: window.innerWidth, dock: document.documentElement.classList.contains('tsu-meet-dock'), btn: !!document.querySelector('[data-testid="meeting-float-dock"]'), dk: window.__tsuDockW || 0 }; });
  r.S20_portrait_no_dock = !!x && !x.dock && !x.btn && near(x.appW, x.iw, 1) && !x.dk;
  r.S21_portrait_inputs_inside = !!x && x.n > 5 && x.worst <= 1;
  if (!r.S20_portrait_no_dock || !r.S21_portrait_inputs_inside) console.log('S20/21', JSON.stringify(x));
  await ctx.close();
}
// ── S: 広い窓(1440px)で分割 → 本体は「その幅の端末」の並びに・記録は 半分まで・帯の文字が重ならない(2027-01-01 trial864) ──
if (!STABLE) {
  const { ctx, page } = await open('pc1440', { viewport: { width: 1440, height: 900 } });
  const st = () => page.evaluate(() => { const ar = document.querySelector('.tsu-app-root'); let pr = document.getElementById('chk-lg-probe'); if (!pr) { pr = document.createElement('div'); pr.id = 'chk-lg-probe'; pr.className = 'lg:hidden'; pr.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;pointer-events:none'; ar.appendChild(pr); }
    const sb = document.querySelector('[data-testid="app-sidebar"]'); const sr = sb ? sb.getBoundingClientRect() : null; const hd = document.querySelector('.tsu-app-header'); const hr = hd.getBoundingClientRect();
    const kids = [...hd.children].map(e => e.getBoundingClientRect()).filter(q => q.width > 0 && q.height > 0).sort((a, b2) => a.left - b2.left); let over = 0; for (let i = 1; i < kids.length; i++) over = Math.max(over, kids[i - 1].right - kids[i].left); const out = kids.length ? Math.max(kids[kids.length - 1].right - hr.right, hr.left - kids[0].left) : 0;
    const tg = document.querySelector('[data-testid="hdr-side-toggle"]'); const lf = document.querySelector('[data-testid="hdr-left"]'); const tgIn = tg && lf ? tg.getBoundingClientRect().right <= lf.getBoundingClientRect().right + 1 : false;
    return { dk: window.__tsuDockW || 0, lgHidden: getComputedStyle(pr).display === 'none', sideShown: !!sr && sr.width > 100 && sr.left >= -1 && sr.right > 100, appW: ar.getBoundingClientRect().width, iw: window.innerWidth, over, out, tgIn, viewW: hr.width }; });
  let x0 = await st();
  r.S22_before_wide = !x0.dk && x0.lgHidden && x0.sideShown;
  await page.getByTestId('meeting-float-dock').click(); await page.waitForTimeout(900); let d = await geo(page); let x = await st();
  r.S23_dock_layout_w = near(d.w, 480, 2) && x.dk === 960 && near(x.appW, 960, 2);
  r.S24_dock_css_narrow = !x.lgHidden; // 1024px 以上の決まり(lg:)が 切れている = 本体は 960px の端末の並び
  r.S25_dock_sidebar_closed = !x.sideShown;
  r.S26_header_no_overlap = x.over <= 1 && x.out <= 1 && x.tgIn;
  if (!r.S26_header_no_overlap) console.log('S26', JSON.stringify(x));
  // 境目を いっぱいまで左へ → 記録は 半分まで
  await drag(page, d.l + 6, 450, -700, 0); await page.waitForTimeout(600); d = await geo(page); x = await st();
  r.S27_half_max = near(d.w, 720, 2) && near(x.appW, 720, 2) && x.dk === 768;
  // 帯が こんでいても 重ならない(名前の札のかわりに 幅 260px の札を足して確かめる)
  const x2 = await page.evaluate(() => { const hd = document.querySelector('.tsu-app-header'); const lf = document.querySelector('[data-testid="hdr-left"]'); const f = document.createElement('div'); f.id = 'chk-fake-chip'; f.style.cssText = 'flex-shrink:50;min-width:0;width:260px;height:24px;overflow:hidden;white-space:nowrap'; f.textContent = 'ログイン中：検査 職員 交代'; lf.after(f); const hr = hd.getBoundingClientRect(); const kids = [...hd.children].map(e => e.getBoundingClientRect()).filter(q => q.width > 0 && q.height > 0).sort((a, b2) => a.left - b2.left); let over = 0; for (let i = 1; i < kids.length; i++) over = Math.max(over, kids[i - 1].right - kids[i].left); const out = kids.length ? Math.max(kids[kids.length - 1].right - hr.right, hr.left - kids[0].left) : 0; const tg = document.querySelector('[data-testid="hdr-side-toggle"]'); const ok = tg.getBoundingClientRect().right <= lf.getBoundingClientRect().right + 1; f.remove(); return { over, out, ok }; });
  r.S28_header_crowded_no_overlap = x2.over <= 1 && x2.out <= 1 && x2.ok;
  if (!r.S28_header_crowded_no_overlap) console.log('S28', JSON.stringify(x2));
  await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/meet_dock_1440_half.png` }).catch(() => {});
  // 重ねるに戻す → 並びも サイドバーも 元に戻る
  await page.getByTestId('meeting-float-dock').click(); await page.waitForTimeout(900); x = await st();
  r.S29_undock_restores = !x.dk && x.lgHidden && near(x.appW, x.iw, 1) && x.sideShown;
  if (!r.S29_undock_restores) console.log('S29', JSON.stringify(x));
  // もう一度 分割 → 終了(保存せず)でも 元に戻る
  await page.getByTestId('meeting-float-dock').click(); await page.waitForTimeout(700);
  await page.getByTestId('meeting-float-close').click(); await page.waitForTimeout(300);
  await page.locator('button:visible', { hasText: /保存せずに終了/ }).first().click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(900); x = await st();
  r.S30_close_restores = !x.dk && x.lgHidden && near(x.appW, x.iw, 1);
  await ctx.close();
}
// ── S: iPad 横向き(1180px)で分割 → サイドバーは たたまれ、分割をやめると 開いた形に戻る(2027-01-01 trial864) ──
if (!STABLE) {
  const { ctx, page } = await open('ipad-h-dock', { viewport: { width: 1180, height: 820 }, userAgent: IPAD_UA, hasTouch: true, isMobile: false });
  const side = () => page.evaluate(() => { const sb = document.querySelector('[data-testid="app-sidebar"]'); const q = sb ? sb.getBoundingClientRect() : null; return { shown: !!q && q.width > 100 && q.left >= -1 && q.right > 100, dk: window.__tsuDockW || 0, appW: document.querySelector('.tsu-app-root').getBoundingClientRect().width }; });
  const s0 = await side();
  await page.getByTestId('meeting-float-dock').click(); await page.waitForTimeout(900); const s1 = await side(); const d = await geo(page);
  r.S31_ipad_dock = s0.shown && !s1.shown && near(d.w, 393, 3) && s1.dk === 787 && near(s1.appW, 787, 2);
  await page.getByTestId('meeting-float-dock').click(); await page.waitForTimeout(900); const s2 = await side();
  r.S32_ipad_undock_sidebar_back = s2.shown && !s2.dk && near(s2.appW, 1180, 1);
  if (!r.S31_ipad_dock || !r.S32_ipad_undock_sidebar_back) console.log('S31/32', JSON.stringify({ s0, s1, s2, w: d.w }));
  await ctx.close();
}
// ── F: iPad(横・ページの中の位置) ──
{
  const { ctx, page } = await open('ipad', { viewport: { width: 1180, height: 820 }, userAgent: IPAD_UA, hasTouch: true, isMobile: false });
  const g = await geo(page);
  r.F7_ipad_abs = !!g && g.abs === '1' && g.spos === 'absolute' && g.fpos === 'absolute';
  r.F8_ipad_in_view = !!g && g.l >= 0 && g.t >= 0 && g.r <= g.iw && g.b <= g.ih && near(g.iw - g.r, 16) && near(g.ih - g.b, 16);
  r.F9_ipad_doc_not_scroll = !!g && g.docScroll <= 0;
  await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/meet_float_ipad.png` }).catch(() => {});
  await ctx.close();
}
// ── F: iPad でキーボードが出ている形(見えている範囲 = 上の 420px) ──
{
  const { ctx, page } = await open('ipad-kb', { viewport: { width: 1180, height: 820 }, userAgent: IPAD_UA, hasTouch: true, isMobile: false }, fakeVv(420, 0));
  const g = await geo(page);
  r.F10_kb_fit = !!g && near(g.sh, 420) && g.b <= 420 + 1 && g.h <= 412 + 1 && g.t >= 0;
  r.F11_kb_head = !!g && !!g.head && g.head.t >= 0 && g.head.b <= 420;
  await ctx.close();
}
// ── F: iPad が ページを下へずらしている形(ずれ 200・見えている範囲 420) ──
{
  const { ctx, page } = await open('ipad-shift', { viewport: { width: 1180, height: 820 }, userAgent: IPAD_UA, hasTouch: true, isMobile: false }, fakeVv(420, 200));
  const g = await geo(page);
  r.F12_shift_follow = !!g && near(g.st, 200) && g.t >= 200 - 1 && g.b <= 620 + 1;
  r.F13_shift_head = !!g && !!g.head && g.head.t >= 200 - 1;
  r.F14_shift_doc_not_scroll = !!g && g.docScroll <= 0;
  await ctx.close();
}
// ── F: スマホ(今までどおり 画面に固定) ──
{
  const { ctx, page } = await open('phone', devices['iPhone 13']);
  const g = await geo(page);
  r.F15_phone_fixed = !!g && g.abs === '0' && g.spos === 'fixed' && g.r <= g.iw + 1 && g.l >= 0;
  r.F16_phone_no_dock = (await page.getByTestId('meeting-float-dock').count()) === 0;
  await ctx.close();
}
// ── D: 分析(個人)の 日々の詳細記録(試験版だけ)。iPad の大きさ と スマホの大きさ(_phone)で ──
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
for (const dv of [{ tag: '', opt: { viewport: { width: 1180, height: 820 } } }, { tag: '_phone', opt: { viewport: { width: 390, height: 844 }, userAgent: IPHONE_UA, hasTouch: true, isMobile: true } }]) {
  if (STABLE) break; const rr = r; { const r = {};
  const base = new Date(); const now = new Date(base.getFullYear(), base.getMonth(), 27, 10, 0, 0); if (now.getDay() === 0) now.setDate(26);
  const ctx = await b.newContext({ ...dv.opt, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); await ctx.clock.install({ time: now });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { errs.push(`det: ${e.message.slice(0, 160)}`); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  await page.evaluate(([y, m]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const p = (d.patients || []).filter(x => x.status === '利用中' && x.address)[0]; p.scheduleAmPm = ['', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; delete p.endDate;
    d.holidays = []; d.ticketRecords = (d.ticketRecords || []).filter(x => x.patientId !== p.id);
    const wd = ['日', '月', '火', '水', '木', '金', '土'];
    for (let dd = 1; dd <= 25; dd++) { const dt = new Date(y, m - 1, dd); if (dt.getDay() === 0) continue;
      const rec = { id: `tr_${p.id}_${y}_${m}_${dd}`, patientId: p.id, name: p.name, kana: p.kana || '', date: `${m}月${dd}日`, year: y, dayOfWeek: wd[dt.getDay()], status: '出席', tokki: `検査の特記 ${dd}`, temp: '36.4', bpUpSt: '124', bpDnSt: '74', plSt: '66', bpUpEn: '120', bpDnEn: '70', plEn: '64', massage: '', exercises: {}, kibunArrival: 'good', _savedAt: Date.now() };
      if (dd === 5 || dd === 6 && dt.getDay() === 0) { /* 下で */ }
      d.ticketRecords.push(rec); }
    const recs = d.ticketRecords.filter(x => x.patientId === p.id);
    // 2 件目: 測った時刻だけ ／ 3 件目: 再検あり(1 回目 150/92 脈70 9:05 → 2 回目 138/84 脈72 9:20)・終了は 1 回だけ(15:40)
    Object.assign(recs[1], { bpTSt_AM: '9:10' });
    Object.assign(recs[2], { bpUpSt: '138', bpDnSt: '84', plSt: '72', bpUpSt_AM: '138', bpDnSt_AM: '84', plSt_AM: '72', bpTSt_AM: '9:20', bpTEn_AM: '15:40', bpRe: [{ phase: 'St', ampm: 'AM', n: 1, up: '150', dn: '92', pl: '70', time: '9:05', at: 1 }] });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dash_personal', pid: p.id, t: Date.now() }));
  }, [now.getFullYear(), now.getMonth() + 1]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const tb = page.getByTestId('det-table');
  if (!(await tb.count())) { await page.locator('#sec-detail').click().catch(() => {}); await page.waitForTimeout(400); }
  r.D0_table = (await tb.count()) === 1 && (await tb.locator('tbody tr').count()) >= 18;
  if (r.D0_table) {
    await page.getByTestId('det-scroll').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    // ★ 2027-01-01 trial865: 上下は ページと一緒に動く(表の枠の中だけの 上下の動きは無い)・見出しは 帯の下に留まる・横に動かすと 見出しも同じだけ動き 日付と状態は 左に残る
    const m = await page.evaluate(async () => { const q = (s) => document.querySelector(s); const sc = q('[data-testid="det-scroll"]'), hd = q('[data-testid="det-head"]'), tb = q('[data-testid="det-table"]'); const wait = (ms) => new Promise(z => setTimeout(z, ms));
      if (!sc || !hd || !tb) return { none: true };
      let sp = sc.parentElement; while (sp && sp !== document.body && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight + 1)) sp = sp.parentElement;
      const inEl = sp && sp !== document.body; const setTop = (v) => { if (inEl) sp.scrollTop = v; else window.scrollTo(0, v); }; const getTop = () => (inEl ? sp.scrollTop : window.scrollY);
      const noInner = sc.scrollHeight <= sc.clientHeight + 1 && getComputedStyle(sc).overflowY === 'hidden';
      const row15 = tb.querySelector('tbody tr:nth-child(15)'); const pin = q('[data-det-pin]');
      setTop(getTop() + row15.getBoundingClientRect().top - 300); await wait(300);
      const pinB = pin ? pin.getBoundingClientRect().bottom : 0; const h = hd.getBoundingClientRect(); const r15 = row15.getBoundingClientRect();
      const stuck = Math.abs(h.top - pinB) <= 2 && r15.top > h.bottom - 1; const firstRowGone = tb.querySelector('tbody tr').getBoundingClientRect().bottom < h.bottom;
      const hth = [...hd.querySelectorAll('th')], tds = [...row15.querySelectorAll('td')]; let worst = 0; for (let i = 0; i < Math.min(hth.length, tds.length); i++) { const a = hth[i].getBoundingClientRect(), b2 = tds[i].getBoundingClientRect(); worst = Math.max(worst, Math.abs(a.left - b2.left), Math.abs(a.width - b2.width)); }
      sc.scrollLeft = 300; await wait(250); const c = sc.getBoundingClientRect(); const a0 = hth[0].getBoundingClientRect(), a5 = hth[5].getBoundingClientRect(), b0 = tds[0].getBoundingClientRect(), b5 = tds[5].getBoundingClientRect();
      const out = { noInner, stuck, firstRowGone, worst, nCol: hth.length, nTd: tds.length, sl: sc.scrollLeft, hsl: hd.scrollLeft, leftHead: Math.abs(a0.left - c.left) <= 1.5, leftCell: Math.abs(b0.left - c.left) <= 1.5, colSync: Math.abs(a5.left - b5.left) <= 1.5, bg: getComputedStyle(hth[5]).backgroundColor, dbg: [Math.round(h.top), Math.round(pinB), Math.round(r15.top), Math.round(h.bottom)] };
      sc.scrollLeft = 0; setTop(1e6); await wait(300); const h9 = hd.getBoundingClientRect(); const pin9 = pin ? pin.getBoundingClientRect().bottom : 0; out.headSeen = h9.top >= pin9 - 2 && h9.bottom <= window.innerHeight; out.dbg9 = [Math.round(h9.top), Math.round(pin9)];
      setTop(0); await wait(200); out.box = (() => { const x = tb.getBoundingClientRect(); return { x: x.left + 200, y: Math.min(window.innerHeight - 60, Math.max(x.top + 40, 200)) }; })(); out.top0 = getTop(); return out; });
    r.D1_no_inner_scroll = m.noInner === true;
    // 表の上で 上下に動かすと ページが動く(表の中で止まらない)
    { await page.mouse.move(m.box.x, m.box.y); await page.mouse.wheel(0, 400); await page.waitForTimeout(400);
      const t1 = await page.evaluate(() => { const sc = document.querySelector('[data-testid="det-scroll"]'); let sp = sc.parentElement; while (sp && sp !== document.body && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight + 1)) sp = sp.parentElement; return (sp && sp !== document.body) ? sp.scrollTop : window.scrollY; });
      r.D1b_wheel_moves_page = t1 > m.top0 + 100; if (!r.D1b_wheel_moves_page) console.log('wheel', m.top0, t1, JSON.stringify(m.box)); }
    r.D2_head_sticky = m.stuck === true && m.firstRowGone === true && m.bg !== 'rgba(0, 0, 0, 0)';
    r.D2b_head_seen_under_bar = m.headSeen === true;
    r.D2c_cols_aligned = m.worst <= 1.5 && m.nCol === m.nTd;
    r.D3_left_sticky = m.leftHead && m.leftCell && m.colSync && Math.abs(m.sl - m.hsl) <= 1;
    if (!r.D2_head_sticky || !r.D2b_head_seen_under_bar || !r.D2c_cols_aligned || !r.D3_left_sticky || !r.D1_no_inner_scroll) console.log('det', JSON.stringify(m));
    const rows = tb.locator('tbody tr');
    const cell = async (i, id) => (await rows.nth(i).getByTestId(id).innerText()).replace(/\s+/g, ' ').trim();
    const c0 = await cell(0, 'det-bp-st'), c1 = await cell(1, 'det-bp-st'), c2 = await cell(2, 'det-bp-st'), e2 = await cell(2, 'det-bp-en');
    r.D4_no_time_plain = /^124\/74 ?\(66\)$/.test(c0);
    r.D5_time_shown = /124\/74/.test(c1) && /9:10/.test(c1) && !/再検/.test(c1);
    r.D6_recheck = /150\/92/.test(c2) && /9:05/.test(c2) && /再検/.test(c2) && /9:20/.test(c2) && /138\/84/.test(c2) && /脈72/.test(c2);
    r.D7_end_time = /120\/70/.test(e2) && /15:40/.test(e2) && !/再検/.test(e2);
    if (!r.D6_recheck || !r.D5_time_shown) console.log('cells', JSON.stringify({ c0, c1, c2, e2 }));
    await page.evaluate(() => { const sc = document.querySelector('[data-testid="det-scroll"]'); let sp = sc.parentElement; while (sp && sp !== document.body && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight + 1)) sp = sp.parentElement; const row = sc.querySelector('tbody tr:nth-child(8)'); const d = row.getBoundingClientRect().top - 260; if (sp && sp !== document.body) sp.scrollTop += d; else window.scrollBy(0, d); sc.scrollLeft = 120; }); await page.waitForTimeout(300);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/det_sticky${dv.tag}.png` }).catch(() => {});
  }
  await ctx.close();
  for (const k of Object.keys(r)) rr[k + dv.tag] = r[k]; } }
r.no_page_error = errs.length === 0; if (errs.length) console.log('ERR', errs.slice(0, 5));
await b.close();
const ks = Object.keys(r); const ng = ks.filter(k => r[k] !== true);
console.log(JSON.stringify(r, null, 1)); console.log(`RESULT ${ng.length ? 'FAIL' : 'PASS'} ${ks.length - ng.length}/${ks.length}${ng.length ? ' NG: ' + ng.join(',') : ''}`);
process.exit(ng.length ? 1 : 0);
