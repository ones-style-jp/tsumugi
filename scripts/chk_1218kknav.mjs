// 2026-12-18 本部「計画書の仕様変更」trial774
//   ① サイドバー: 通所介護計画書 / 個別機能訓練計画書 / LIFE / 加算(ADL維持等加算・科学的介護推進体制加算)・計画書の中の左の並び(kk-side)は無い
//   ② 上の帯は ①②③ の手順のタブ(通所=アセスメントシート・フェイスシート・通所介護計画書 / 個別=生活機能チェック・興味関心・個別機能訓練計画書)
//   ③ ③ の画面に「作成の流れ」・ボタン 1 つで作る(新しく / 見直し)・「＋ 新規作成」「複製して更新」は無い
//   ④ ADL の画面は科学的介護の欄が無い / 科学的介護の画面は身長・体重に「測定不可」と「体力測定の最新から入れる」
//   ⑤ ICF の目標コード: 機能の欄に d の、参加の欄に b のコードが無い ⑥ 印刷: 通所の署名欄が横に広い・個別にも署名欄・発症日は小さい枠
//   実行: node scripts/chk_1218kknav.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true, kasan_kagaku: true, kasan_adl: true, kasan_kinou2: true };
  const p = d.patients.find(x => x.status === '利用中' && /要介護/.test(x.careLevel || '')); const now = Date.now();
  d.kinouKeikakuRecords = []; d.tsushoKeikakuRecords = []; d.adlRecords = []; d.seikatsuKinouRecords = [{ id: 'sk_t', patientId: p.id, recordDate: '令和8年12月1日', _savedAt: now }];
  d.fitnessRecords = [...(d.fitnessRecords || []).filter(x => x.patientId !== p.id), { id: 'fit_t', patientId: p.id, date: '2026-12-01', values: { height: '152.5', weight: '48.2' } }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
const go = async (v) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [v, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
await go('tsusho_keikaku');
const side = await page.locator('aside, nav').first().innerText().catch(() => '');
const body = await page.locator('body').innerText();
r.side_items = ['通所介護計画書', '個別機能訓練計画書', 'LIFE', 'ADL維持等加算', '加算'].every(t => body.includes(t)) && /科学的介護\s*推進体制加算/.test(body);
r.no_old_group = !body.includes('個別機能訓練・LIFE');
r.no_inner_side = (await page.getByTestId('kk-side').count()) === 0;
r.tsusho_tabs = (await page.getByTestId('kk-tab-tsusho_assess').count()) === 1 && (await page.getByTestId('kk-tab-tsusho_face').count()) === 0 /* ★ trial778: ① と ② を 1 つに */ && (await page.getByTestId('kk-tab-kyomi_kanshin').count()) === 0;
r.flow_card = (await page.getByTestId('kk-flow').count()) === 1;
r.no_new_btn = (await page.locator('button:visible', { hasText: '＋ 新規作成' }).count()) === 0;
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(800);
r.flow_start_opens = (await page.getByTestId('tk-save-close').count()) === 1;
await go('kinou_keikaku');
r.kinou_tabs = (await page.getByTestId('kk-tab-seikatsu_kinou').count()) === 1 && (await page.getByTestId('kk-tab-kyomi_kanshin').count()) === 1;
r.kinou_step1_done = (await page.getByTestId('kk-tab-seikatsu_kinou').getAttribute('data-done')) === '1';
await go('tsusho_face');
r.face_view = (await page.getByTestId('kk-face-summary').count()) === 1;
await page.getByTestId('kk-face-edit').click(); await page.waitForTimeout(1200);
r.face_form_opens = /フェイスシート/.test(await page.locator('body').innerText()) && (await page.locator('button:visible', { hasText: /^保存/ }).count()) > 0;
await go('kasan_adl');
await page.getByTestId('life-new').click(); await page.waitForTimeout(600);
r.adl_no_kagaku = (await page.getByTestId('kg-height').count()) === 0;
await go('kasan_kagaku');
await page.getByTestId('life-new').click(); await page.waitForTimeout(600);
r.kagaku_has_na = (await page.getByTestId('kg-height-na').count()) === 1;
await page.getByTestId('kg-fit-import').click(); await page.waitForTimeout(300);
r.fit_import = (await page.getByTestId('kg-height').locator('input[type=number]').inputValue()) === '152.5';
await page.getByTestId('kg-weight-na').check(); await page.waitForTimeout(200);
r.na_disables = await page.getByTestId('kg-weight').locator('input[type=number]').isDisabled();
// ICF: 個別機能訓練計画書の編集
await go('kinou_keikaku'); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
const icf = await page.evaluate(() => { const sels = [...document.querySelectorAll('select')].filter(s => [...s.options].some(o => /^b730/.test(o.value) || /^d450/.test(o.value) || /^d910/.test(o.value)));
  return sels.map(s => [...s.options].map(o => o.value).filter(Boolean)); });
r.icf_split = icf.length >= 9 && icf.slice(0, 3).every(a => a.includes('b730') && !a.includes('d450')) && icf.slice(6, 9).every(a => a.includes('d910') && !a.includes('b730') && !a.includes('d450'));
// 印刷
const pr = await page.evaluate(() => { const k = document.getElementById('kk-print-area'); return { sign: !!(k && k.querySelector('[data-testid="kk-print-sign"]')), dates: !!(k && k.querySelector('[data-testid="kk-print-dates"]')) }; });
r.kk_print_sign = pr.sign && pr.dates;
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
