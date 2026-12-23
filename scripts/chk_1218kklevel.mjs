// 2026-12-18 本部「要介護 ⇄ 要支援 になったとき、計画書は自動で切り替わる？必要なところは入った状態で」trial776
//   ① 通所介護計画書: 前回=要介護の計画書・今=要支援 → 作成予定に「介護度が変わりました」・「見直して次の計画書を作る」で要支援の計画書になり、
//      目標・希望は前回から・ケアマネ(包括)は利用者マスタの今の値・個別の運動は提供記録から・切り替えの知らせ → 保存すると planType=shien
//   ② 個別機能訓練計画書: 要支援 → 要介護 で初めて作ると、運動器機能向上計画書から長期目標・短期目標・本人の希望・留意事項が入る
//   ③ 運動器機能向上計画書: 要介護 → 要支援 で初めて作ると、個別機能訓練計画書から目標・意向・留意事項が入る
//   実行: node scripts/chk_1218kklevel.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const K = 'daycareAppData_v3';
const ids = await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true, kasan_kinou2: true }; d.systemSettings.undoukiSeparate = true;
  const ps = d.patients.filter(x => x.status === '利用中'); const A = ps[0], B = ps[1], C = ps[2]; const now = Date.now();
  A.careLevel = '要支援1'; A.cmOffice = '見本地域包括支援センター'; A.cmName = '見本 担当';
  B.careLevel = '要介護1'; C.careLevel = '要支援2';
  d.tsushoKeikakuRecords = [{ id: 'tk_prev_lv', patientId: A.id, createdAt: now - 200 * 864e5, createdDate: '令和8年6月1日', planType: 'kaigo', cpOffice: '見本居宅介護支援', longGoal: '見本の長期目標', shortGoal: '見本の短期目標', honninKibou: '見本の希望', services: [], flow: [] }];
  d.kinouKeikakuRecords = [{ id: 'kk_prev_lv', patientId: C.id, createdAt: now - 100 * 864e5, createdDate: '令和8年9月1日', longKinou: '見本の長期 機能', longKatsudo: '見本の長期 活動', shortKinou: '見本の短期 機能', honninKibou: '見本の希望C', ryuiPoint: '見本の留意C', programs: [] }];
  d.undoukiRecords = [{ id: 'uk_prev_lv', patientId: B.id, createdAt: now - 100 * 864e5, createdDate: '令和8年9月1日', longGoal: '見本の長期B', ikou: '見本の意向B', ryui: '見本の留意B', months: [{ month: '9月', shortGoal: '見本の短期B1' }, { month: '10月', shortGoal: '見本の短期B2' }] }];
  localStorage.setItem(K, JSON.stringify(d)); return { A: A.id, B: B.id, C: C.id }; }, K);
const go = async (v, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [v, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
// ① 通所介護計画書
await go('keikaku_yotei', null);
r.due_note = /介護度が変わりました/.test(await page.locator('body').innerText());
await go('tsusho_keikaku', ids.A);
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
r.tk_switched_note = (await page.getByTestId('tk-type-switched').count()) === 1 && (await page.getByTestId('tk-type-mismatch').count()) === 0;
r.tk_shien = (await page.getByTestId('tk-type-shien').getAttribute('class')).includes('bg-teal-600');
await page.locator('button', { hasText: '保存して閉じる' }).first().click(); await page.waitForTimeout(1200);
const tk = await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); return (d.tsushoKeikakuRecords || []).filter(x => x.patientId === pid && x.id !== 'tk_prev_lv').map(x => ({ t: x.planType, lg: x.longGoal, cp: x.cpOffice, ex: (x.exercises || []).length })); }, [K, ids.A]);
r.tk_saved = tk.length === 1 && tk[0].t === 'shien' && tk[0].lg === '見本の長期目標' && tk[0].cp === '見本地域包括支援センター';
// ② 個別機能訓練計画書(要支援 → 要介護)
await go('kinou_keikaku', ids.B);
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
r.kk_from_uk_note = (await page.getByTestId('kk-from-other').count()) === 1;
const kkVals = await page.evaluate(() => [...document.querySelectorAll('textarea')].map(t => t.value));
r.kk_from_uk = kkVals.includes('見本の長期B') && kkVals.includes('見本の短期B2') && kkVals.includes('見本の意向B'); // 留意事項はフェイスシート(利用者マスタ)の値が先
await page.locator('button', { hasText: '保存して閉じる' }).first().click(); await page.waitForTimeout(1000);
// ③ 運動器機能向上計画書(要介護 → 要支援)
await go('undouki_keikaku', ids.C);
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
r.uk_from_kk_note = (await page.getByTestId('uk-from-other').count()) === 1;
const ukVals = await page.evaluate(() => [...document.querySelectorAll('textarea, input')].map(t => t.value));
await page.getByTestId('uk-save').click(); await page.waitForTimeout(1000);
const uk = await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); return (d.undoukiRecords || []).filter(x => x.patientId === pid); }, [K, ids.C]);
r.uk_from_kk = ukVals.some(v => /見本の長期 機能/.test(v) && /見本の長期 活動/.test(v)) && ukVals.some(v => /見本の短期 機能/.test(v)) && uk.length === 1 && uk[0].ikou === '見本の希望C' && uk[0].ryui === '見本の留意C';
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
