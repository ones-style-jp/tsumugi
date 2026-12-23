// 2026-12-15 trial756: 通所介護計画書 = 自立度を説明つきで選ぶ(計画書・フェイスシート)・利用予定の欄を外して特記事項に印刷しない・既往歴は利用者マスタ → 空ならフェイスシート
// 使い方: node chk/chk_1215t756.mjs --port 4175
import { chromium, devices } from 'playwright';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const prep = async (vp, kiouMaster) => {
  const ctx = await b.newContext({ ...(vp.viewport ? vp : { viewport: vp }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const pid = await page.evaluate((km) => {
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
    const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k));
    d.patients = (d.patients || []).map(p => ({ ...p, kiou: km, scheduleAmPm: ['', 'AM', '', 'PM', '', '', ''], personalFile: { ...(p.personalFile || {}), faceSheet: { ...((p.personalFile || {}).faceSheet || {}), kiou: '見本の病気F', medication: '見本の薬', adlLevel: '', dementiaLevel: '' } } }));
    localStorage.setItem(k, JSON.stringify(d));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid: null, t: Date.now() })); return null;
  }, kiouMaster);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page };
};
const ta = (page, label) => page.locator('[data-tk-edit] label', { hasText: label }).first().locator('xpath=ancestor::div[1]/..').locator('textarea').first();
{ const { ctx, page } = await prep({ width: 1280, height: 900 }, '');
  await (await _kkNew(page)).click(); await page.waitForTimeout(700);
  const kenko = await ta(page, '健康状態').inputValue();
  R(/病名：見本の病気F/.test(kenko), '利用者マスタの既往歴が空なら フェイスシートの既往歴が健康状態に', kenko);
  // 自立度
  const adl = page.getByTestId('tk-adl-pick'); const dem = page.getByTestId('tk-dem-pick');
  R(await adl.locator('[data-level]').count() === 9 && await dem.locator('[data-level]').count() === 8, '自立度は 9 段 / 8 段の行');
  const j1 = await adl.locator('[data-level="J1"]').innerText(); const c2 = await adl.locator('[data-level="C2"]').innerText(); const m = await dem.locator('[data-level="M"]').innerText();
  R(/電車・バス/.test(j1) && /寝返りも自分ではうてない/.test(c2) && /専門の医療/.test(m), '行ごとに 状態の説明', { j1, c2 });
  await adl.locator('[data-level="A2"]').click(); await dem.locator('[data-level="Ⅱb"]').click(); await page.waitForTimeout(200);
  R(await adl.locator('[data-level="A2"]').getAttribute('aria-checked') === 'true' && await dem.locator('[data-level="Ⅱb"]').getAttribute('aria-checked') === 'true', '押すと選ばれる');
  const hs = await adl.locator('[data-level]').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().height)));
  R(hs.every(h => h >= 40), '行の高さは 40px 以上', hs);
  // 利用予定の欄が無い
  R(await page.locator('[data-tk-edit]', { hasText: '利用曜日・時間帯' }).count() === 0 && await page.locator('[data-tk-edit]', { hasText: '提供時間区分' }).count() === 0, '利用予定(利用曜日・提供時間区分)の欄が無い');
  await ta(page, '特記事項').fill('自宅に手すりを付けた。目標は継続。'); await page.waitForTimeout(200);
  await page.locator('button', { hasText: '保存して閉じる' }).first().click(); await page.waitForTimeout(900);
  const rec = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const a = d.tsushoKeikakuRecords || []; return a[a.length - 1] || null; });
  R(!!rec && rec.adlLevel === 'A2' && rec.demLevel === 'Ⅱb', '保存の値は J1 などの記号のまま', rec && [rec.adlLevel, rec.demLevel]);
  const html = await page.evaluate(() => { const el = document.getElementById('tk-print-area'); return el ? el.innerText : ''; });
  R(html.length > 0 && !/利用予定：|提供時間区分：/.test(html) && /自宅に手すりを付けた/.test(html), '印刷の特記事項に 利用予定を入れない', html.length);
  // 再度開くと選んだまま
  const fs2 = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => String(x.id) === String((d.tsushoKeikakuRecords || []).slice(-1)[0].patientId)); return p && p.personalFile && p.personalFile.faceSheet; });
  R(!!fs2 && fs2.adlLevel === 'A2', '計画書で選んだ自立度は フェイスシートにも入る(前からの作り)', fs2 && fs2.adlLevel);
  await ctx.close(); }
{ const { ctx, page } = await prep({ width: 1280, height: 900 }, '見本の病気M');
  await (await _kkNew(page)).click(); await page.waitForTimeout(700);
  const kenko = await ta(page, '健康状態').inputValue();
  R(/病名：見本の病気M/.test(kenko) && !/見本の病気F/.test(kenko), '担当者会議記録などで直した既往歴(利用者マスタ)が先', kenko);
  await ctx.close(); }
// スマホ: 自立度の行がはみ出さない
{ const { ctx, page } = await prep(devices['iPhone 13'], '');
  await (await _kkNew(page)).click(); await page.waitForTimeout(900);
  const over = await page.getByTestId('tk-dem-pick').evaluate(el => [...el.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length);
  R(over === 0, 'スマホでも 自立度の行がはみ出さない', over);
  if (process.argv.includes('--shot')) { await page.getByTestId('tk-adl-pick').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.argv[process.argv.indexOf('--shot') + 1] }); }
  await ctx.close(); }
await b.close();
console.log(ng ? `${ng} FAIL / ${ok + ng}` : `ALL PASS ${ok}`); process.exit(ng ? 1 : 0);
