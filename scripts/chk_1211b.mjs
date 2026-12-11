// 2026-12-11 安定版 1211b(不具合の直しだけ: スマホの下のタブ・管理者の名前・売上入力の「万」)
//   A スマホの下のタブ: 見えている範囲がずれている間は、固定をやめてページの中の位置で置く(スクロールしても見えている画面の下端に付く)。ずれが無くなれば固定に戻る
//   E 各種設定の担当職員で管理者の名前を直す → スタッフ切替の管理者の行も同じ名前(行の番号はそのまま)・事業所情報の管理者名も
//   S 売上入力: 「234万」→ 2340000・全角の数字・カンマ
//   実行: node chk/chk_1211b.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch();
const mk = async (vp, phone) => { const ctx = await b.newContext({ viewport: vp, isMobile: !!phone, hasTouch: !!phone, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  if (phone) await ctx.addInitScript(() => { try { const vv = window.visualViewport; Object.defineProperty(vv, 'offsetTop', { get: () => window.__off || 0, configurable: true }); } catch {} });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
  await pickStaff();
  const go = async (view, pid = null, pre = null, side = '0') => { await page.evaluate(({ view, pid, pre, side }) => { sessionStorage.clear(); if (pre) sessionStorage.setItem(pre[0], pre[1]); localStorage.setItem('tsumugiSidebarOpen', side); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid, pre, side });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2300); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
  const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3') || 'null'));
  return { ctx, page, go, data }; };
const ask = (page) => page.locator('[data-testid="tsu-guard-ask"]');
const lines = (page) => page.locator('[data-testid="tsu-guard-list"] li').evaluateAll(els => els.map(e => e.innerText));

// ---------- A スマホの下のタブ
try { const { ctx, page, go } = await mk({ width: 390, height: 844 }, true); await go('dashboard');
  const m = (off) => page.evaluate((off) => { window.__off = off; const sh = window.__tsuVvApply ? window.__tsuVvApply() : -1; const bar = document.querySelector('.tsu-tabbar'); const r = bar.getBoundingClientRect(); return { sh, pos: getComputedStyle(bar).position, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), ih: window.innerHeight, sy: Math.round(window.scrollY) }; }, off);
  const a0 = await m(0); ok(a0.pos === 'fixed' && a0.bottom === a0.ih, `A ずれなし: 固定で画面の下端 (${JSON.stringify(a0)})`);
  const a1 = await m(150); ok(a1.pos === 'absolute' && a1.bottom === a1.ih + 150 && a1.h === a0.h, `A ずれ 150: 固定をやめて、見えている画面の下端に置く (${JSON.stringify(a1)})`);
  await page.evaluate(() => window.scrollTo(0, 400)); await page.waitForTimeout(400);
  const a2 = await page.evaluate(() => { const r = document.querySelector('.tsu-tabbar').getBoundingClientRect(); return { bottom: Math.round(r.bottom), sy: Math.round(window.scrollY), ih: window.innerHeight }; });
  ok(a2.sy > 50 && a2.bottom === a2.ih + 150, `A ずれたままスクロール: 置き直して同じ位置 (${JSON.stringify(a2)})`);
  const tap = await page.evaluate(() => { const bt = document.querySelector('.tsu-tabbar > button'); return !!bt && getComputedStyle(bt).pointerEvents !== 'none' && bt.getBoundingClientRect().height >= 44; }); ok(tap, 'A ずれている間もタブのボタンは押せる大きさ');
  const a3 = await m(0); ok(a3.pos === 'fixed' && a3.bottom === a3.ih, `A ずれが無くなれば固定に戻る (${JSON.stringify(a3)})`);
  await ctx.close(); } catch (e) { ok(false, 'A 例外 ' + String(e).slice(0, 200)); }

const { ctx, page, go, data } = await mk({ width: 1366, height: 900 }, false);
// ---------- E 管理者の名前を直す
try { const adm = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const a = d.diarySettings.staff.find(s => s.role === '管理者'); d.storeMembers = [{ id: 'm_adm_chk', name: a.name, roleLabel: '管理者', isAdmin: true }, ...d.diarySettings.staff.filter(s => s !== a).slice(0, 2).map((s, i) => ({ id: 'm_chk' + i, name: s.name, roleLabel: s.role }))]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return a.name; });
  await go('settings'); await page.locator('[data-testid="settings-vtab-diary"]').click(); await page.waitForTimeout(800);
  const parts = adm.split(/[\s　]+/); const sei = parts[0];
  const idx = await page.evaluate((sei) => { const ins = [...document.querySelectorAll('#appMainArea input')].filter(i => i.getBoundingClientRect().width > 0); const k = ins.findIndex(i => i.value === sei); if (k >= 0) ins[k].setAttribute('data-chk-adm', '1'); return k; }, parts.length > 1 ? sei : adm);
  ok(idx >= 0, `E 担当職員に管理者の名前の欄がある (${idx})`);
  const el = page.locator('[data-chk-adm="1"]'); await el.scrollIntoViewIfNeeded(); await el.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('検査姓', { delay: 10 }); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  await page.locator('[data-testid="settings-save"]').click(); await page.waitForTimeout(600);
  await page.waitForTimeout(1200);
  const d = await data(); const nw = d.diarySettings.staff.find(s => s.role === '管理者'); const sm = (d.storeMembers || []).filter(m => m.isAdmin);
  ok(nw && /^検査姓/.test(nw.name), `E 担当職員の管理者の名前が変わった`);
  ok(sm.length === 1 && sm[0].id === 'm_adm_chk' && sm[0].name === nw.name, `E スタッフ切替の管理者の行も同じ名前・行の番号はそのまま (${sm.map(m => m.id + ':' + (m.name === nw.name)).join(',')})`);
  ok((d.storeMembers || []).filter(m => String(m.id).startsWith('mem_admin_')).length === 0, 'E 管理者の行を作り直していない');
  ok(((d.systemSettings.facilityInfo || {}).manager || '') === nw.name, 'E 事業所情報の管理者名も同じ');
  await page.locator('[data-testid="settings-save"]').click().catch(() => {}); await page.waitForTimeout(1200);
  const d2 = await data(); ok((d2.storeMembers || []).filter(m => m.isAdmin).map(m => m.id).join() === 'm_adm_chk', 'E もう一度保存しても行の番号は同じ');
} catch (e) { ok(false, 'E 例外 ' + String(e).slice(0, 200)); }

// ---------- S 売上入力
try { await go('dash_operation'); await page.locator('button:visible', { hasText: /売上入力/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(700);
  await page.locator('div', { hasText: /^5月/ }).last().click({ timeout: 5000 }); await page.waitForTimeout(500);
  const inp = page.locator('[data-testid="sales-input"]');
  for (const [t, want] of [['234万', '2340000'], ['12万5000', '125000'], ['１２３４５', '12345'], ['1,234,567', '1234567']]) {
    await inp.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); await page.keyboard.type(t, { delay: 15 }); await inp.evaluate(e => e.blur()); await page.waitForTimeout(200);
    const v = await inp.inputValue(); ok(v === want, `S 売上入力 ${t} → ${v}`); }
} catch (e) { ok(false, 'S 例外 ' + String(e).slice(0, 200)); }
await ctx.close(); await b.close();
console.log(fails === 0 ? 'ALL PASS' : `FAILS ${fails}`); process.exit(fails ? 1 : 0);
