// 2026-12-18 マニュアル 22章「計画書・LIFE」の写真(試験版 trial774〜777 の形)
//   使い方(buildenv2 で): node --import ./chk/shot_fictional.mjs chk/manual_shots_1218kk.mjs --base http://localhost:4175 --out <R>/public/manual/img
import { chromium } from 'playwright';
import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4175'); const OUT = arg('--out', 'public/manual/img');
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept());
const guard = async () => { const t = await page.locator('body').innerText(); if (/扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川/.test(t)) { console.log('NG: 実在の名前'); process.exit(1); } };
const shot = async (name, loc) => { await guard(); const p = path.join(OUT, name + '.jpg'); if (loc) await loc.screenshot({ path: p, type: 'jpeg', quality: 82 }); else await page.screenshot({ path: p, type: 'jpeg', quality: 82 }); console.log('shot', name); };
await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const ids = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
  const nm = '（見本）つむぎデイサービス'; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), name: nm, facilityName: nm, phone: '03-0000-0000', fax: '03-0000-0001', officeNumber: '1300000001', serviceCode: '78', insurerNo: '131000' };
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true, kasan_adl: true, kasan_kagaku: true, kasan_kinou2: true };
  const ps = d.patients.filter(x => x.status === '利用中'); const A = ps.find(x => /要介護/.test(x.careLevel || '')) || ps[0]; const now = Date.now();
  A.kiou = '高血圧症、脳梗塞（令和8年から）'; A.personalFile = { ...(A.personalFile || {}), faceSheet: { ...(((A.personalFile || {}).faceSheet) || {}), kiou: A.kiou, needs: '自分で歩いて買い物に行きたい', adlLevel: 'J2', dementiaLevel: 'Ⅰ', hobby: '園芸・歌' }, assessment: { ...(((A.personalFile || {}).assessment) || {}) } };
  d.fitnessRecords = [...(d.fitnessRecords || []).filter(x => x.patientId !== A.id), { id: 'fit_m', patientId: A.id, date: '2026-12-01', values: { height: '152.5', weight: '48.2' } }];
  d.seikatsuKinouRecords = [{ id: 'sk_m', patientId: A.id, recordDate: '令和8年11月25日', _savedAt: now }];
  d.kyomiKanshinRecords = [{ id: 'ky_m', patientId: A.id, recordDate: '令和8年11月25日', items: { '散歩': { shiteiru: true }, '園芸': { shitemitai: true } }, custom: [], _savedAt: now }];
  d.kinouKeikakuRecords = [{ id: 'kk_m1', patientId: A.id, createdAt: now - 90 * 864e5, createdDate: '令和8年9月1日', byomei: '高血圧症', shortKinou: '立ち上がりが安定する', shortKatsudo: '室内を杖で歩ける', shortSanka: 'デイの体操に参加する', longKinou: '下肢の筋力が保たれる', longKatsudo: '近所まで歩いて出かけられる', longSanka: '地域の集まりに参加する', programs: [{ content: '下肢の筋力をつけるために立ち座りの練習をする', point: '血圧を確かめてから', freqWeek: '週2回', time: '10分', person: '機能訓練指導員' }], _savedAt: now - 90 * 864e5 }];
  d.tsushoKeikakuRecords = [{ id: 'tk_m1', patientId: A.id, createdAt: now - 180 * 864e5, createdDate: '令和8年6月1日', planType: 'kaigo', longGoal: '自宅での生活を続けられる', shortGoal: '週2回デイに通い体を動かす', services: [{ content: '体操で体を動かす', effect: '', from: '', to: '' }], flow: [], _savedAt: now - 180 * 864e5 }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1'); return { A: A.id }; });
const go = async (view, pid) => { await page.evaluate(([view, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
// 1) 作成予定(サイドバーの計画書の並びも写る)
await go('keikaku_yotei', ids.A); await shot('kk22_yotei');
// 2) 通所介護計画書: ③ の画面(作成の流れ)
await go('tsusho_keikaku', ids.A); await shot('kk22_tsusho_flow');
// 3) ① アセスメントシート ② フェイスシート
await go('tsusho_assess', ids.A); await shot('kk22_tsusho_assess');
await go('tsusho_face', ids.A); await shot('kk22_tsusho_face');
// 4) 通所介護計画書の入力(見直し)
await go('tsusho_keikaku', ids.A); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200); await shot('kk22_tsusho_edit');
await page.getByTestId('kk-close').click().catch(() => {}); await page.waitForTimeout(600);
// 5) 個別機能訓練計画書: ③ の画面 → 見直しの入力
await go('kinou_keikaku', ids.A); await shot('kk22_kinou_flow');
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
await page.getByTestId('kk-review-guide').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await shot('kk22_kinou_review', page.getByTestId('kk-review-guide'));
await page.getByTestId('kk-review-adddz').first().click().catch(() => {}); await page.waitForTimeout(300);
await shot('kk22_kinou_dz', page.locator('[data-kk-sec="dz"]'));
await shot('kk22_kinou_goal', page.locator('[data-kk-sec="goal"]'));
// 6) 印刷(通所介護計画書・個別機能訓練計画書)
for (const [v, id, nm] of [['kinou_keikaku', 'kk-print-area', 'kk22_kinou_print'], ['tsusho_keikaku', 'tk-print-area', 'kk22_tsusho_print']]) {
  await go(v, ids.A); const ok = await page.evaluate((id) => { const el = document.getElementById(id); if (!el) return false; el.style.display = 'block'; el.style.position = 'fixed'; el.style.left = '0'; el.style.top = '0'; el.style.zIndex = '99999'; el.style.background = '#fff'; el.style.width = '794px'; return true; }, id);
  if (ok) await shot(nm, page.locator('#' + id)); }
// 7) LIFE・加算
await go('life_submit', null); await shot('kk22_life_submit');
await go('kasan_kagaku', ids.A); await page.getByTestId('life-new').click(); await page.waitForTimeout(800);
const kg = page.getByTestId('kg-height'); if (await kg.count()) { await kg.evaluate(el => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); await shot('kk22_kagaku_na'); }
await go('kasan_adl', ids.A); await shot('kk22_kasan_adl');
await b.close();
