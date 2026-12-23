// 2026-12-19 マニュアル 22章 フェイスシート・アセスメント(trial778: 保存した回の一覧・1〜8 を直す・① と ② を 1 つに・紙)の写真
//   使い方(buildenv2 で): node --import ./chk/shot_fictional.mjs chk/manual_shots_1219asmt.mjs --base http://localhost:4175 --out <R>/public/manual/img
import { chromium } from 'playwright';
import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4175'); const OUT = arg('--out', 'public/manual/img');
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept());
const guard = async (p0) => { const t = await (p0 || page).locator('body').innerText(); if (/扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川|志田/.test(t)) { console.log('NG: 実在の名前'); process.exit(1); } };
const shot = async (name, loc, p0) => { await guard(p0); const p = path.join(OUT, name + '.jpg'); if (loc) await loc.screenshot({ path: p, type: 'jpeg', quality: 82 }); else await (p0 || page).screenshot({ path: p, type: 'jpeg', quality: 82 }); console.log('shot', name); };
await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const ids = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const ps = d.patients.filter(x => x.status === '利用中'); const A = ps.find(x => /要介護/.test(x.careLevel || '')) || ps[0]; const now = Date.now();
  const fs = { ...(((A.personalFile || {}).faceSheet) || {}), needs: '自分で歩いて買い物に行きたい', currentSituation: '日中はひとりで過ごすことが多い', adlLevel: 'J2', dementiaLevel: 'Ⅰ', hobby: '園芸・歌', lifeHistory: '退院後、体力をつけるため通所を始めた' };
  const basicOld = [{ no: 1, label: '基本情報', pl: '基本情報', v: '' }, { no: 7, label: '主訴・意向', pl: '主訴・意向', v: '家の中を安全に歩きたい' }];
  A.personalFile = { ...(A.personalFile || {}), faceSheet: fs,
    assessments: [
      { id: 'm_a1', date: '2026-06-10', text: '退院直後。屋内の歩行に見守りが要る。', items: { reason: { v: '退院・退所', note: '' }, adl: { v: '見守り', note: '歩行 見守り' }, health: { v: '注意が必要', note: '血圧が高め' } }, files: [], by: '見本 職員', createdAt: '2026-06-10T01:00:00Z', updatedAt: '2026-06-10T01:00:00Z', basic: null },
      { id: 'm_a2', date: '2026-12-15', text: '屋外の歩行に一部介助。買い物の練習を続ける。', items: { reason: { v: '更新（定期）', note: '' }, adl: { v: '一部介助', note: '歩行 一部介助・階段昇降 一部介助' }, iadl: { v: '一部介助', note: '調理 一部介助・買い物 一部介助' }, health: { v: '注意が必要', note: '血圧が高め' } }, files: [], by: '見本 職員', createdAt: '2026-12-15T01:00:00Z', updatedAt: '2026-12-15T01:00:00Z' }] };
  A.personalFile.assessments[0].basic = basicOld;
  A.personalFile.assessment = { id: 'm_a2', text: A.personalFile.assessments[1].text, items: A.personalFile.assessments[1].items, date: '2026-12-15', files: [], updatedAt: '2026-12-15T01:00:00Z' };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1'); return { A: A.id }; });
const go = async (view, pid) => { await page.evaluate(([view, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
await go('tsusho_assess', ids.A);
await page.getByTestId('asmt-basic-toggle').click(); await page.waitForTimeout(300);
await shot('kk22_tsusho_assess');
await page.getByTestId('asmt-basic-edit-7').click(); await page.waitForTimeout(300);
await page.evaluate(() => { const el = document.querySelector('[data-testid="asmt-basic-5"]'); el && el.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(300);
await shot('kk22_tsusho_asmt_edit');
await page.getByTestId('asmt-basic-cancel-7').click();
await page.evaluate(() => { const el = document.querySelector('[data-testid="asmt-row-health"]'); el && el.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(300);
await shot('kk22_tsusho_assess_items');
// 紙
await page.getByTestId('asmt-download').click(); await page.waitForTimeout(800);
const html = await page.evaluate(() => (window.__tsuLastDlDoc && window.__tsuLastDlDoc.html) || '');
const p2 = await ctx.newPage(); await p2.setViewportSize({ width: 794, height: 1123 }); await p2.setContent(`<div style="padding:45px;background:#fff">${html}</div>`); await p2.waitForTimeout(500);
await shot('kk22_tsusho_asmt_paper', null, p2); await p2.close();
// 作成の流れ(② 通所介護計画書の画面の上)
await go('tsusho_keikaku', ids.A);
await shot('kk22_tsusho_flow');
await b.close();
