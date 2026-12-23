// 2026-12-11 スマホの幅(390x844・360x740)での直しの確かめ
//   T サービス提供記録「期間出力」: 道具の段が画面の中(左へはみ出さない)・期間の月の欄が押せる位置
//   N 個別機能訓練計画書の編集: 右へはみ出す欄が無い
//   M 体調を選ぶ小窓: 5 つが縦に並び、文字が 1 行
//   A アカウント管理の小窓: 招待のボタンの文字が折れない・共通ログイン URL の欄に幅がある
//   C 利用者名簿 CSV の小窓: 3 つの見出しが 1 行
//   P (試験版だけ) 提供記録入力: テンキーを出しても、押した欄がテンキーの上に見えている
//   実行: node chk/chk_1211phone.mjs [port]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); if (i >= 0 && /^\d+$/.test(process.argv[i + 1] || '')) return process.argv[i + 1]; return process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173'; })(); // ★ 12/23: --port 4175 の書き方でも読む(読めずに いつも 4173 を見ていた)
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const ver = await (await fetch(`http://localhost:${PORT}/version.json`)).json().catch(() => ({}));
const TRIAL = /trial/.test(JSON.stringify(ver)); console.log('build', JSON.stringify(ver).slice(0, 60), 'trial=' + TRIAL);
const b = await chromium.launch();
const boot = async (vp) => { const ctx = await b.newContext({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
  await pickStaff();
  const go = async (view, pid = null) => { await page.evaluate(({ view, pid }) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2400); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
  return { ctx, page, go }; };
const w = (page, ms = 600) => page.waitForTimeout(ms);
const tapText = async (page, re) => { await page.locator('button:visible, [role=button]:visible, summary:visible', { hasText: re }).first().click({ timeout: 5000 }); await w(page, 900); };

for (const [name, vp] of [['390', { width: 390, height: 844 }], ['360', { width: 360, height: 740 }]]) {
  const { ctx, page, go } = await boot(vp);
  // ---------- T 期間出力
  try { await go('ticket', 9); await tapText(page, /^期間出力$/);
    const r = await page.evaluate(() => { const q = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width)]; }; const ins = [...document.querySelectorAll('[data-testid="tk-period"] input')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }); return { tools: q('[data-testid="tk-tools"]'), period: q('[data-testid="tk-period"]'), ins, vw: innerWidth }; });
    ok(r.tools && r.tools[0] >= 0 && r.tools[1] <= r.vw, `T ${name} 道具の段が画面の中 (${JSON.stringify(r.tools)} / ${r.vw})`);
    ok(r.ins.length === 2 && r.ins.every(x => x[0] >= 0 && x[1] <= r.vw && x[1] - x[0] >= 70), `T ${name} 期間の月の欄が 2 つとも画面の中 (${JSON.stringify(r.ins)})`);
    const hit = await page.evaluate(() => [...document.querySelectorAll('[data-testid="tk-period"] input')].every(e => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t === e || e.contains(t); })); ok(hit, `T ${name} 月の欄が押せる(上に何も重なっていない)`);
  } catch (e) { ok(false, `T ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- N 個別機能訓練計画書
  try { await go('kinou_keikaku', 9); if (await page.getByTestId('kk-flow-start').count()) { await page.getByTestId('kk-flow-start').first().click({ timeout: 5000 }); await w(page, 900); } else await tapText(page, /新規作成/); // ★ trial774 から「作成の流れ」のボタン
    const r = await page.evaluate(() => { const sc = document.querySelector('.tsu-ph-cards'); if (!sc) return null; const over = [...sc.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; }); return { cw: sc.clientWidth, sw: sc.scrollWidth, over: over.length }; });
    ok(r && r.over === 0 && r.sw <= r.cw + 1, `N ${name} 個別機能訓練計画書: 右へはみ出す欄が無い (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `N ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- M 体調 / P テンキー
  try {
    // ★ 2026-12-12: 土曜・日曜・休業日は番号 9 の方が出ていなかった(検査の側の都合)→ 見本の 20 人を毎日 午前の利用にしてから開く
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 20).forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; }); d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
    await go('record'); await page.locator('[data-testid="rv-crow-9"]').click(); await w(page, 800);
    if (TRIAL) { const out = [];
      for (const re of [/踏み台/, /ステッパー/]) { const bt = page.locator('button:visible', { hasText: re }).first(); if (!(await bt.count())) continue;
        await bt.evaluate(e => { const r = e.getBoundingClientRect(); window.scrollBy(0, r.bottom - (innerHeight - 110)); }); await w(page, 300);
        const before = await bt.evaluate(e => Math.round(e.getBoundingClientRect().bottom)); await bt.click(); await w(page, 900);
        const r = await page.evaluate(() => { const pad = document.querySelector('[data-testid="digital-keypad"]'); if (!pad) return null; const p = pad.getBoundingClientRect(); const a = document.querySelector('.ring-2.ring-amber-300'); if (!a) return { noActive: true }; const q = a.getBoundingClientRect(); return { fieldBottom: Math.round(q.bottom), fieldTop: Math.round(q.top), padTop: Math.round(p.top), vis: q.bottom <= p.top + 1 && q.top >= 0 }; });
        out.push({ before, ...(r || { nopad: true }) });
        await page.evaluate(() => { const pad = document.querySelector('[data-testid="digital-keypad"]'); const x = pad && [...pad.querySelectorAll('button')].find(b => /確定/.test(b.innerText)); if (x) x.click(); }); await w(page, 500); }
      ok(out.length >= 2 && out.every(x => x.vis) && out.some(x => x.before > x.padTop), `P ${name} テンキーを出すと、下に隠れるはずの欄がテンキーの上へ動いて見えている (${JSON.stringify(out)})`); await go('record'); await page.locator('[data-testid="rv-crow-9"]').click(); await w(page, 800); }
    await page.locator('button:visible', { hasText: /^通所/ }).first().click(); await w(page, 900);
    const m = await page.evaluate(() => { const g = document.querySelector('[data-testid="kibun-grid"]'); if (!g) return null; const bs = [...g.children].map(b => { const r = b.getBoundingClientRect(); const l = b.lastElementChild.getBoundingClientRect(); return { x: Math.round(r.left), r: Math.round(r.right), y: Math.round(r.top), h: Math.round(r.height), lh: Math.round(l.height), lw: Math.round(l.width) }; }); return { n: bs.length, maxLabelH: Math.max(...bs.map(x => x.lh)), inScreen: bs.every(x => x.x >= 0 && x.r <= innerWidth), stacked: bs.every((x, i) => i === 0 || x.y >= bs[i - 1].y + bs[i - 1].h - 1), minH: Math.min(...bs.map(x => x.h)), bottom: Math.max(...bs.map(x => x.y + x.h)), vh: innerHeight }; });
    ok(m && m.n === 5 && m.maxLabelH <= 36 && m.inScreen && m.stacked && m.minH >= 44, `M ${name} 体調の 5 つが縦に並び、文字は 1 行 (${JSON.stringify(m)})`);
  } catch (e) { ok(false, `M ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- C CSV
  try { await go('master'); await page.locator('[data-testid="csv-open"]').first().click(); await w(page, 900);
    const r = await page.evaluate(() => { const g = document.querySelector('[data-testid="csv-cards"]'); if (!g) return null; return [...g.children].map(b => { const t = b.firstElementChild.getBoundingClientRect(); const r = b.getBoundingClientRect(); return [Math.round(t.height), Math.round(r.width)]; }); });
    ok(r && r.length === 3 && r.every(x => x[0] <= 24 && x[1] >= 200), `C ${name} CSV の小窓の 3 つが縦に並び、見出しは 1 行 (${JSON.stringify(r)})`);
  } catch (e) { ok(false, `C ${name} 例外 ` + String(e).slice(0, 200)); }
  // ---------- A アカウント管理
  try { await go('master', 9); await w(page, 400); const bt = page.locator('button:visible', { hasText: /^\s*アカウント管理\s*$/ }).first(); if (!(await bt.count())) { await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find(b => /^\s*アカウント管理\s*$/.test(b.innerText || '')); if (x) x.click(); }); } else await bt.click({ timeout: 4000 }).catch(async () => { await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find(b => /^\s*アカウント管理\s*$/.test(b.innerText || '')); if (x) x.click(); }); }); await w(page, 1000);
    const r = await page.evaluate(() => { const g = document.querySelector('[data-testid="acc-invite-btns"]'); const u = document.querySelector('[data-testid="acc-login-url"]'); if (!g) return null; return { hs: [...g.children].map(b => Math.round(b.getBoundingClientRect().height)), right: Math.max(...[...g.children].map(b => Math.round(b.getBoundingClientRect().right))), url: u ? Math.round(u.getBoundingClientRect().width) : -1, vw: innerWidth }; });
    ok(r && r.hs.length === 3 && r.hs.every(h => h <= 34) && r.right <= r.vw, `A ${name} 招待のボタンの文字が折れない (${JSON.stringify(r)})`);
    ok(r && r.url >= 150, `A ${name} 共通ログイン URL の欄に幅がある (${r && r.url}px)`);
  } catch (e) { ok(false, `A ${name} 例外 ` + String(e).slice(0, 200)); }
  await ctx.close();
}
// iPad の縦: 体調の文字が 1 行
try { const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {}));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800); if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 20).forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; }); d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }); // ★ 2026-12-12: 土曜・日曜でも人が出るように
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, date: null, ampm: 'AM', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2400);
  { const pid = await page.locator('#record-table tr[data-rv-pid]').first().getAttribute('data-rv-pid'); await page.locator(`[data-testid="rv-kibun-open-arrival-${pid}"]`).first().click(); await page.waitForTimeout(900); }
  const m = await page.evaluate(() => { const g = document.querySelector('[data-testid="kibun-grid"]'); if (!g) return null; const bs = [...g.children].map(b => { const l = b.lastElementChild.getBoundingClientRect(); const r = b.getBoundingClientRect(); return { lh: Math.round(l.height), over: l.right > r.right + 1 || l.left < r.left - 1 }; }); return { n: bs.length, maxLabelH: Math.max(...bs.map(x => x.lh)), over: bs.filter(x => x.over).length }; });
  ok(m && m.n === 5 && m.maxLabelH <= 36 && m.over === 0, `M iPad 縦: 体調の文字が 1 行で札の中 (${JSON.stringify(m)})`); await ctx.close(); } catch (e) { ok(false, 'M iPad 例外 ' + String(e).slice(0, 200)); }
await b.close();
console.log(`\n${n - fails}/${n} PASS` + (fails ? `  FAIL ${fails}` : ''));
process.exit(fails ? 1 : 0);
