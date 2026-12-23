// 2026-12-18 マニュアル 22章 ① アセスメントシート(課題分析標準項目・trial777)の写真
//   使い方(buildenv2 で): node --import ./chk/shot_fictional.mjs chk/manual_shots_1218asmt.mjs --base http://localhost:4175 --out <R>/public/manual/img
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
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const ps = d.patients.filter(x => x.status === '利用中'); const A = ps.find(x => /要介護/.test(x.careLevel || '')) || ps[0]; const now = Date.now();
  A.personalFile = { ...(A.personalFile || {}), faceSheet: { ...(((A.personalFile || {}).faceSheet) || {}), needs: '自分で歩いて買い物に行きたい', adlLevel: 'J2', dementiaLevel: 'Ⅰ', hobby: '園芸・歌', lifeHistory: '退院後、体力をつけるため通所を始めた' }, assessment: undefined };
  d.seikatsuKinouRecords = [{ id: 'sk_m', patientId: A.id, createdAt: now, recordDate: '令和8年11月25日', _savedAt: now, adl: { '食事': '自立', '移乗': '見守り', '歩行': '一部介助', '入浴': '一部介助', '整容': '自立', 'トイレ動作': '自立', '排便管理': '自立', '排尿管理': '自立', '更衣': '自立', '階段昇降': '一部介助' }, kikyo: {}, iadl: { '調理': '一部介助', '買い物': '一部介助', '掃除': '自立' }, shinshin: { '筋力低下': '軽度' }, ninchi: '', kadai: '', bikou: '' }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1'); return { A: A.id }; });
const go = async (view, pid) => { await page.evaluate(([view, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
await go('tsusho_assess', ids.A);
await page.locator('[data-testid="asmt-reason-opt"][data-opt="更新（定期）"]').click();
await page.getByTestId('asmt-basic-toggle').click(); await page.waitForTimeout(300);
await shot('kk22_tsusho_assess');
await page.getByTestId('asmt-row-adl').scrollIntoViewIfNeeded(); await page.evaluate(() => { const el = document.querySelector('[data-testid="asmt-row-health"]'); el && el.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(300);
await shot('kk22_tsusho_assess_items');
// スマホ
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(600);
await page.evaluate(() => { const el = document.querySelector('[data-testid="asmt-row-adl"]'); el && el.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(300);
await shot('asmt_phone_check');
await b.close();
