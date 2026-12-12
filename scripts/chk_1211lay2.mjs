// 2026-12-11 trial730 スマホ・iPad の表示の直し(その 2)
//   F 体力測定の対象者一覧(スマホ): 下のタブを覆わない
//   G 利用者名簿「絞り込み」の小窓(360px): 一覧の枠からはみ出さない・「閉じる」が押せる
//   H ホームの表示設定: 項目の名前が細く折れない(幅 150px 以上)
//   I 各種設定 → 日誌 のスケジュールの時間の欄: 「12:10〜12:35」が欄に収まる
//   J 通所介護計画書の編集 の予定時間の欄: 104px 以上
//   K 分析(個人): 体力測定の表の見出しが 1 行・利用者を選ぶ欄が 120px 以上
//   L 分析(稼働)の数値詳細: 行の見出しは横へ送っても残る
//   S 個人ファイルの支援経過表(iPad 縦): はみ出しているときに「← 横に送れます →」
//   実行: node chk/chk_1211lay2.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.TSU_SHOT || '';
const b = await chromium.launch();
const boot = async (vp, phone = true) => { const ctx = await b.newContext({ viewport: vp, isMobile: phone, hasTouch: true, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
  await pickStaff();
  const go = async (view, pid = null) => { await page.evaluate(({ view, pid }) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2400); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
  const shot = async (name) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png` }).catch(() => {}); };
  return { ctx, page, go, shot }; };
const w = (page, ms = 600) => page.waitForTimeout(ms);
const tapText = async (page, re) => { await page.locator('button:visible, [role=button]:visible, summary:visible', { hasText: re }).first().click({ timeout: 5000 }); await w(page, 900); };

for (const [name, vp] of [['390', { width: 390, height: 844 }], ['360', { width: 360, height: 740 }]]) {
  const { ctx, page, go, shot } = await boot(vp);
  // ---------- F 体力測定
  try { await go('fitness'); await w(page, 600);
    let r = await page.evaluate(() => { const d = document.querySelector('[data-testid="fit-roster"]'), t = document.querySelector('.tsu-tabbar'); if (!d || !t) return null; const dr = d.getBoundingClientRect(), tr = t.getBoundingClientRect(); const open = dr.right > 10; const hits = [...t.querySelectorAll(':scope > button')].map(bt => { const x = bt.getBoundingClientRect(); const e = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return !!(e && e.closest('.tsu-tabbar')); }); return { open, dB: Math.round(dr.bottom), tT: Math.round(tr.top), hits }; });
    if (r && !r.open) { await page.locator('button:visible', { hasText: /対象者|名簿|一覧/ }).first().click().catch(() => {}); await w(page, 700); r = await page.evaluate(() => { const d = document.querySelector('[data-testid="fit-roster"]'), t = document.querySelector('.tsu-tabbar'); const dr = d.getBoundingClientRect(), tr = t.getBoundingClientRect(); const hits = [...t.querySelectorAll(':scope > button')].map(bt => { const x = bt.getBoundingClientRect(); const e = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return !!(e && e.closest('.tsu-tabbar')); }); return { open: dr.right > 10, dB: Math.round(dr.bottom), tT: Math.round(tr.top), hits }; }); }
    await shot(`F_${name}`);
    ok(r && r.open && r.dB <= r.tT + 1 && r.hits.length >= 4 && r.hits.every(Boolean), `F ${name} 体力測定の対象者一覧: 下のタブの上で止まり、タブは 全部押せる (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `F ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- G 絞り込み
  try { await go('master'); await w(page, 500);
    if (!(await page.locator('button:visible', { hasText: /^絞り込み/ }).count())) { await page.locator('button:visible', { hasText: /名簿|一覧/ }).first().click().catch(() => {}); await w(page, 700); }
    await page.locator('button:visible', { hasText: /^絞り込み/ }).first().click(); await w(page, 600);
    const r = await page.evaluate(() => { const p = document.querySelector('[data-testid="master-filter-pop"]'); if (!p) return null; const pr = p.getBoundingClientRect(); const d = p.closest('.tsu-roster-drawer'); const dr = d ? d.getBoundingClientRect() : { right: innerWidth, left: 0 }; const cl = [...p.querySelectorAll('button')].find(x => /閉じる/.test(x.innerText)); const cr = cl.getBoundingClientRect(); const e = document.elementFromPoint(cr.right - 3, cr.top + cr.height / 2); return { l: Math.round(pr.left), r: Math.round(pr.right), dl: Math.round(dr.left), dr: Math.round(Math.min(dr.right, innerWidth)), hit: e === cl || cl.contains(e) }; });
    await shot(`G_${name}`);
    ok(r && r.l >= r.dl && r.r <= r.dr && r.hit, `G ${name} 絞り込みの小窓: 一覧の枠の中・「閉じる」の右端まで押せる (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `G ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- H ホームの表示設定
  try { await go('dashboard'); await tapText(page, /^表示設定$/);
    const r = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="home-tasks-cfg-"]')].filter(e => e.tagName === 'DIV').map(e => { const l = e.querySelector('label'); const x = l.getBoundingClientRect(); return { k: e.dataset.testid.replace('home-tasks-cfg-', ''), w: Math.round(x.width), h: Math.round(x.height), over: e.scrollWidth > e.clientWidth + 1 }; }));
    await shot(`H_${name}`);
    const bad = r.filter(x => x.w < 150 || x.over); const tp = r.find(x => x.k === 'tpNotice'), ab = r.find(x => x.k === 'absence');
    ok(r.length >= 10 && bad.length === 0 && tp && tp.h <= 22 && ab && ab.h <= 40, `H ${name} 表示設定: 名前の幅 150px 以上・「送迎時間の変更」は 1 行・「休み未連絡…」は 2 行まで (${JSON.stringify({ n: r.length, bad, tp, ab })})`);
  } catch (e) { ok(false, `H ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- I 日誌のスケジュールの時間
  try { await go('settings'); await tapText(page, /^日誌$/);
    const r = await page.evaluate(() => { const ins = [...document.querySelectorAll('input[placeholder="時間"]')].filter(e => e.getBoundingClientRect().width > 0); return { n: ins.length, cut: ins.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.value), w: ins[0] ? Math.round(ins[0].getBoundingClientRect().width) : 0, sample: ins.slice(0, 3).map(e => e.value), over: document.documentElement.scrollWidth > innerWidth + 1 }; });
    await shot(`I_${name}`);
    ok(r.n >= 3 && r.cut.length === 0 && !r.over && r.sample.some(v => /〜/.test(v)), `I ${name} 日誌のスケジュール: 時間の欄で字が切れない (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `I ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- J 通所介護計画書の予定時間
  try { await go('tsusho_keikaku', 9); await tapText(page, /新規作成/);
    const r = await page.evaluate(() => { const rows = [...document.querySelectorAll('[data-testid="tk-flow-row"]')]; const o = rows.map(x => { const i = x.querySelectorAll('input'); const a = i[0].getBoundingClientRect(), c = i[1].getBoundingClientRect(), d = x.querySelector('button').getBoundingClientRect(); return { tw: Math.round(a.width), cw: Math.round(c.width), cut: i[0].scrollWidth > i[0].clientWidth + 1, v: i[0].value, right: Math.round(d.right) }; }); return { n: o.length, o: o.slice(0, 3), bad: o.filter(x => x.tw < 104 || x.cut || x.cw < 100 || x.right > innerWidth).length, badV: o.filter(x => x.tw < 104 || x.cut || x.cw < 100 || x.right > innerWidth).slice(0, 3), vw: innerWidth }; });
    await shot(`J_${name}`);
    ok(r.n >= 1 && r.bad === 0, `J ${name} 通所介護計画書: 予定時間の欄は 104px 以上で切れない・「削除」まで画面の中 (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `J ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- K 分析(個人)
  try { await go('dash_personal', 9); await w(page, 800);
    const r = await page.evaluate(() => { const th = [...document.querySelectorAll('[data-testid="pd-fit-th"]')].map(e => Math.round(e.getBoundingClientRect().height)); const pk = document.querySelector('[data-testid="pd-patient"]'); const pr = pk ? pk.getBoundingClientRect() : null; const hd = document.querySelector('.tsu-dash-hdr'); return { th, pw: pr ? Math.round(pr.width) : 0, pTxt: pk ? (pk.innerText || pk.value || '').trim().slice(0, 12) : '', hOver: hd ? hd.scrollWidth > hd.clientWidth + 1 : null, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
    await shot(`K_${name}`);
    ok(r.pw >= 120 && !r.over && r.hOver === false, `K ${name} 分析(個人): 利用者を選ぶ欄が 120px 以上・帯がはみ出さない (${JSON.stringify({ pw: r.pw, pTxt: r.pTxt, hOver: r.hOver })})`);
    ok(r.th.length === 0 || r.th.every(h => h <= 34), `K ${name} 分析(個人): 体力測定の表の見出しが 1 行 (${JSON.stringify(r.th)})`);
  } catch (e) { ok(false, `K ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- L 分析(稼働)
  try { await go('dash_operation'); await w(page, 1000);
    const r = await page.evaluate(() => { const l = document.querySelector('[data-testid="ops-detail-label"]'); if (!l) return null; let sc = l.parentElement; while (sc && !(sc.scrollWidth > sc.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(sc).overflowX))) sc = sc.parentElement; if (!sc) return { noScroll: true, pos: getComputedStyle(l).position }; const before = Math.round(l.getBoundingClientRect().left); sc.scrollLeft = 220; const after = Math.round(l.getBoundingClientRect().left); const sl = sc.scrollLeft; const bg = getComputedStyle(l).backgroundColor; sc.scrollLeft = 0; return { pos: getComputedStyle(l).position, before, after, sl, bg, scL: Math.round(sc.getBoundingClientRect().left) }; });
    await shot(`L_${name}`);
    ok(r && r.pos === 'sticky' && (r.noScroll || (r.sl > 100 && Math.abs(r.after - r.before) <= 2 && !/rgba\(0, 0, 0, 0\)/.test(r.bg))), `L ${name} 分析(稼働)の数値詳細: 行の見出しは横へ送っても残る (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `L ${name} 例外 ` + String(e).slice(0, 200)); }
  await ctx.close();
}
// ---------- S 個人ファイルの支援経過表(iPad 縦・横)
for (const [name, vp] of [['iPad 縦', { width: 820, height: 1180 }], ['iPad 横', { width: 1180, height: 820 }]]) {
  try { const { ctx, page, shot } = await boot(vp, false);
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && !x.endDate); p.personalFile = { ...(p.personalFile || {}) }; p.personalFile.supportProgress = Array.from({ length: 4 }, (_, i) => ({ id: `chk_sp_${i}`, date: `2026-12-0${i + 1}`, staff: '見本 職員A', from: '', content: `検査の行 ${i + 1}`, _ts: Date.now() })); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.clear(); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid: p.id, date: null, ampm: 'AM', t: Date.now() })); });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
    await page.locator('button:visible', { hasText: /^\s*個人ファイル\s*$/ }).first().click(); await page.waitForTimeout(1200);
    const modal = page.locator('[data-testid="personal-file-modal"]'); await modal.locator('button:visible', { hasText: /支援経過表/ }).first().click(); await page.waitForTimeout(900);
    const r = await page.evaluate(() => { const sc = document.querySelector('[data-testid="sp-xscroll"]'); if (!sc) return null; const h = sc.previousElementSibling && sc.previousElementSibling.getAttribute('data-testid') === 'tsu-xhint' ? sc.previousElementSibling : null; return { over: sc.scrollWidth > sc.clientWidth + 2, hint: !!h, txt: h ? h.innerText.trim() : '', fs: h ? parseFloat(getComputedStyle(h).fontSize) : 0, cw: sc.clientWidth, sw: sc.scrollWidth }; });
    await shot(`S_${name.replace(' ', '')}`);
    ok(r && r.over === r.hint && (!r.hint || (/横に送れます/.test(r.txt) && r.fs >= 12)), `S ${name} 支援経過表: はみ出しているときだけ「← 横に送れます →」 (${JSON.stringify(r)})`);
    if (name === 'iPad 縦') ok(r && r.over && r.hint, `S ${name} 縦では はみ出していて、知らせが出ている`);
    await ctx.close(); } catch (e) { ok(false, `S ${name} 例外 ` + String(e).slice(0, 200)); }
}
await b.close();
console.log(`\n${n - fails}/${n} PASS` + (fails ? `  FAIL ${fails}` : ''));
process.exit(fails ? 1 : 0);
