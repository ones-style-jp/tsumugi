// 2026-12-11 trial727
//   A スマホの下のタブ: 見えている範囲がずれている間は、固定をやめてページの中の位置で置く(スクロールしても見えている画面の下端に付く)。ずれが無くなれば固定に戻る
//   B カレンダーの入力画面: 何も変えずに × = そのまま閉じる／題名を打って × = 「保存していません」+ 変えたところ／編集に戻る・保存せずに閉じる・保存する
//   C フェイスシート: 欄を変えて × = 小窓(変えたところに項目名と 前 → 後)／保存せずに閉じる = 変わらない
//   D 各種設定: 「追加」の欄に書いたまま保存 = 聞く →「追加してから保存」で入る／「追加せずに保存」で入らない
//   E 各種設定の担当職員で管理者の名前を直す → スタッフ切替の管理者の行も同じ名前(行の番号はそのまま)・事業所情報の管理者名も
//   F 災害時の緊急連絡の下書き: 件名を打ったまま別の画面へ = 聞く(戻る = 残る・保存せずに移る = 移る)
//   実行: node chk/chk_1211guard.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch();
const mk = async (vp, phone) => { const ctx = await b.newContext({ viewport: vp, isMobile: !!phone, hasTouch: !!phone, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  if (phone) await ctx.addInitScript(() => { try { const vv = window.visualViewport; Object.defineProperty(vv, 'offsetTop', { get: () => (window.__offSy ? Math.round(window.scrollY) : (window.__off || 0)), configurable: true }); Object.defineProperty(vv, 'height', { get: () => (window.__vh != null ? window.__vh : Math.max(60, window.innerHeight - (window.__off || 0))), configurable: true }); } catch {} });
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
// ---------- B カレンダーの入力画面
try { const M = '[data-testid="sch-modal"]'; const open = async () => { await page.locator('[data-testid="sch-task-add"]').first().click(); await page.locator(M).waitFor({ timeout: 8000 }); await page.waitForTimeout(300); };
  const title = () => page.locator(`${M} input:not([type="date"]):not([type="time"]):not([type="number"]):not([type="hidden"]):not([type="checkbox"])`).first();
  await go('schedule', null, ['tsumugiSchDay', '2026-12-17']); await open();
  await page.locator('[data-testid="sch-modal-close"]').click(); await page.waitForTimeout(400);
  ok((await page.locator(M).count()) === 0 && (await ask(page).count()) === 0, 'B 何も変えずに × = 聞かずに閉じる');
  await open(); await title().click(); await page.keyboard.type('検査の題名B', { delay: 10 });
  await page.locator('[data-testid="sch-modal-close"]').click(); await page.waitForTimeout(400);
  const l1 = await lines(page); ok((await ask(page).count()) === 1 && l1.some(t => /検査の題名B/.test(t) && /空欄/.test(t)), `B 題名を打って × = 小窓に 変えたところ (${JSON.stringify(l1)})`);
  await page.locator('[data-testid="tsu-guard-back"]').click(); await page.waitForTimeout(300);
  ok((await page.locator(M).count()) === 1 && (await title().inputValue()) === '検査の題名B', 'B 編集に戻る = 入力画面も文字も残る');
  await page.locator('[data-testid="sch-modal-close"]').click(); await page.waitForTimeout(300); await page.locator('[data-testid="tsu-guard-discard"]').click(); await page.waitForTimeout(500);
  ok((await page.locator(M).count()) === 0 && !JSON.stringify(await data()).includes('検査の題名B'), 'B 保存せずに閉じる = 閉じて、保存されていない');
  await open(); await title().click(); await page.keyboard.type('検査の題名B2', { delay: 10 });
  await page.locator('[data-testid="sch-modal-close"]').click(); await page.waitForTimeout(300); await page.locator('[data-testid="tsu-guard-save"]').click(); await page.waitForTimeout(900);
  ok((await page.locator(M).count()) === 0 && JSON.stringify(await data()).includes('検査の題名B2'), 'B 保存する = 保存して閉じる');
} catch (e) { ok(false, 'B 例外 ' + String(e).slice(0, 200)); }

// ---------- C フェイスシート
try { await go('master', 2); await page.locator('button:visible', { hasText: /^フェイスシートで編集$/ }).first().click(); await page.waitForTimeout(1500);
  const box = page.locator('[data-tsu-guard="facesheet"]'); ok((await box.count()) === 1, 'C フェイスシートが開く');
  await page.locator('[data-testid="fs-x"]').click(); await page.waitForTimeout(400);
  ok((await box.count()) === 0 && (await ask(page).count()) === 0, 'C 何も変えずに × = 聞かずに閉じる');
  await go('master', 2); await page.locator('button:visible', { hasText: /^フェイスシートで編集$/ }).first().click(); await page.waitForTimeout(1500);
  const ta = box.locator('textarea:visible').first(); await ta.scrollIntoViewIfNeeded(); const before = await ta.inputValue(); await ta.click(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.type('検査の追記C', { delay: 10 });
  await page.locator('[data-testid="fs-x"]').click(); await page.waitForTimeout(400);
  const l = await lines(page); ok((await ask(page).count()) === 1 && l.some(t => /検査の追記C|→/.test(t)), `C 欄を変えて × = 小窓に 変えたところ (${JSON.stringify(l).slice(0, 160)})`);
  ok(l.length >= 1 && !/^入力欄：/.test(l[0]) && !/追加：/.test(l[0]) && /検査の追記C/.test(l[0]), `C 項目名が付き、足した文字が見える (${(l[0] || '').slice(0, 60)})`);
  await page.locator('[data-testid="tsu-guard-discard"]').click(); await page.waitForTimeout(600);
  ok((await box.count()) === 0 && !JSON.stringify(await data()).includes('検査の追記C'), 'C 保存せずに閉じる = 保存されていない');
  await go('master', 2); await page.locator('button:visible', { hasText: /^フェイスシートで編集$/ }).first().click(); await page.waitForTimeout(1500);
  const ta2 = box.locator('textarea:visible').first(); await ta2.click(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.type('検査の追記C2', { delay: 10 });
  await page.locator('[data-testid="fs-cancel"]').click(); await page.waitForTimeout(300); await page.locator('[data-testid="tsu-guard-save"]').click(); await page.waitForTimeout(1200);
  ok(JSON.stringify(await data()).includes('検査の追記C2'), 'C キャンセル → 保存する = 保存される');
} catch (e) { ok(false, 'C 例外 ' + String(e).slice(0, 200)); }

// ---------- D 各種設定の「追加」
try { await go('settings'); await page.locator('[data-testid="settings-vtab-record"]').click(); await page.waitForTimeout(600);
  const inp = page.locator('[data-tsu-add-in="補完ボタン"]'); await inp.scrollIntoViewIfNeeded(); await inp.click(); await page.keyboard.type('×9検査D', { delay: 10 });
  await page.locator('[data-testid="settings-save"]').click(); await page.waitForTimeout(400);
  const l = await lines(page); ok((await ask(page).count()) === 1 && l.some(t => /補完ボタン/.test(t) && /×9検査D/.test(t)), `D 追加を押さずに保存 = 聞く (${JSON.stringify(l)})`);
  await page.locator('[data-testid="tsu-guard-save"]').click(); await page.waitForTimeout(1500);
  ok(JSON.stringify((await data()).systemSettings).includes('×9検査D'), 'D 追加してから保存 = 入っている');
  ok((await inp.inputValue()) === '', 'D 追加の欄は空に戻る');
  await inp.click(); await page.keyboard.type('×8検査D', { delay: 10 }); await page.locator('[data-testid="settings-save"]').click(); await page.waitForTimeout(400);
  await page.locator('[data-testid="tsu-guard-discard"]').click(); await page.waitForTimeout(1500);
  ok(!JSON.stringify((await data()).systemSettings).includes('×8検査D'), 'D 追加せずに保存 = 入らない');
  await inp.fill(''); await page.waitForTimeout(200);
} catch (e) { ok(false, 'D 例外 ' + String(e).slice(0, 200)); }

// ---------- E 管理者の名前を直す
try { const adm = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const a = d.diarySettings.staff.find(s => s.role === '管理者'); d.storeMembers = [{ id: 'm_adm_chk', name: a.name, roleLabel: '管理者', isAdmin: true }, ...d.diarySettings.staff.filter(s => s !== a).slice(0, 2).map((s, i) => ({ id: 'm_chk' + i, name: s.name, roleLabel: s.role }))]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return a.name; });
  await go('settings'); await page.locator('[data-testid="settings-vtab-diary"]').click(); await page.waitForTimeout(800);
  const parts = adm.split(/[\s　]+/); const sei = parts[0];
  const idx = await page.evaluate((sei) => { const ins = [...document.querySelectorAll('#appMainArea input')].filter(i => i.getBoundingClientRect().width > 0); const k = ins.findIndex(i => i.value === sei); if (k >= 0) ins[k].setAttribute('data-chk-adm', '1'); return k; }, parts.length > 1 ? sei : adm);
  ok(idx >= 0, `E 担当職員に管理者の名前の欄がある (${idx})`);
  const el = page.locator('[data-chk-adm="1"]'); await el.scrollIntoViewIfNeeded(); await el.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('検査姓', { delay: 10 }); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  await page.locator('[data-testid="settings-save"]').click(); await page.waitForTimeout(600);
  if (await ask(page).count()) { await page.locator('[data-testid="tsu-guard-discard"]').click(); await page.waitForTimeout(600); }
  await page.waitForTimeout(1200);
  const d = await data(); const nw = d.diarySettings.staff.find(s => s.role === '管理者'); const sm = (d.storeMembers || []).filter(m => m.isAdmin);
  ok(nw && /^検査姓/.test(nw.name), `E 担当職員の管理者の名前が変わった`);
  ok(sm.length === 1 && sm[0].id === 'm_adm_chk' && sm[0].name === nw.name, `E スタッフ切替の管理者の行も同じ名前・行の番号はそのまま (${sm.map(m => m.id + ':' + (m.name === nw.name)).join(',')})`);
  ok((d.storeMembers || []).filter(m => String(m.id).startsWith('mem_admin_')).length === 0, 'E 管理者の行を作り直していない');
  ok(((d.systemSettings.facilityInfo || {}).manager || '') === nw.name, 'E 事業所情報の管理者名も同じ');
  await page.locator('[data-testid="settings-save"]').click().catch(() => {}); await page.waitForTimeout(1200);
  const d2 = await data(); ok((d2.storeMembers || []).filter(m => m.isAdmin).map(m => m.id).join() === 'm_adm_chk', 'E もう一度保存しても行の番号は同じ');
} catch (e) { ok(false, 'E 例外 ' + String(e).slice(0, 200)); }

// ---------- F 災害時の下書き
try { await go('emergency', null, null, '1'); await page.locator('button:visible', { hasText: /緊急連絡（メール・お知らせ）/ }).first().click(); await page.waitForTimeout(600);
  const sub = page.locator('[data-tsu-draft="件名"]'); await sub.scrollIntoViewIfNeeded(); await sub.click(); await page.keyboard.type('検査の件名F', { delay: 10 });
  await page.locator('button:visible', { hasText: /安否・連絡先一覧/ }).first().click(); await page.waitForTimeout(400);
  const l = await lines(page); ok((await ask(page).count()) === 1 && l.some(t => /件名/.test(t) && /検査の件名F/.test(t)), `F 下書きを残してタブを替える = 聞く (${JSON.stringify(l)})`);
  await page.locator('[data-testid="tsu-guard-back"]').click(); await page.waitForTimeout(300);
  ok((await sub.count()) === 1 && (await sub.inputValue()) === '検査の件名F', 'F 編集に戻る = 下書きが残る');
  await page.locator('span:visible', { hasText: /^ホーム$/ }).first().click({ timeout: 5000 }); await page.waitForTimeout(500);
  let asked = (await ask(page).count()) === 1;
  ok(asked, 'F 下書きを残して別の画面へ = 聞く');
  if (asked) { await page.locator('[data-testid="tsu-guard-discard"]').click(); await page.waitForTimeout(700); ok((await sub.count()) === 0, 'F 保存せずに移る = 移る'); }
} catch (e) { ok(false, 'F 例外 ' + String(e).slice(0, 200)); }
await ctx.close(); await b.close();
console.log(fails === 0 ? 'ALL PASS' : `FAILS ${fails}`); process.exit(fails ? 1 : 0);
