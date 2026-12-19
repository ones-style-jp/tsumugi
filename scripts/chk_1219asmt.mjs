// 2026-12-19 trial778 本部「アセスメントは保存したデータが残る、計画書と同じ感じに」「1〜8 は直すを押したらそこだけ入力・フェイスシートと同期」
//   「① と ② を 1 つに」「紙の番号の幅を狭く・項目名を 1 行・内容を広く」「最初の画面の職員が日誌の担当職員にいない」
//   ① 前の作り(assessment 1 つだけ)は一覧に 1 件 → 「新しく作る」で前の答えを写す(理由は空)→ 保存で 2 件・写しは新しい回
//   ② 1〜8 の 7(主訴・意向)を「直す」→ フェイスシートに保存(前の版も残る)→ フェイスシートの画面の欄にも同じ値
//   ③ 前の回を開くと「前の回」の知らせ・1〜8 は保存したときの内容(直したあとの値は出ない)・紙も同じ
//   ④ 紙: 列の幅(colgroup 7mm)・項目名の短い名前・答えと一言が同じ行
//   ⑤ タブ: ① フェイスシート・アセスメント / ② 通所介護計画書(tsusho_face も同じ画面)・作成の流れの計画書は ②
//   ⑥ 読み直しても回が残る・回を消すと一覧から外れる
//   (⑦ 最初の画面で選んだ職員を日誌の担当職員へ足す決まりは src/lib/staffSync.test.js。見本の画面には最初の職員選択が出ないため)
//   実行: node scripts/chk_1219asmt.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const K = 'daycareAppData_v3';
const ids = await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const ps = d.patients.filter(x => x.status === '利用中'); const A = ps[0];
  A.personalFile = { ...(A.personalFile || {}), assessments: undefined, faceSheetHistory: [],
    assessment: { text: '前の作りのまとめ', files: [], items: { adl: { v: '見守り', note: '見本の一言' }, reason: { v: '新規', note: '' } }, date: '2026-11-01', updatedAt: '2026-11-01T01:00:00.000Z', updatedBy: '職員A' },
    faceSheet: { ...((A.personalFile || {}).faceSheet || {}), needs: '見本の主訴（前）' } };
  d.seikatsuKinouRecords = (d.seikatsuKinouRecords || []).filter(x => x.patientId !== A.id);
  localStorage.setItem(K, JSON.stringify(d)); return { A: A.id }; }, K);
const go = async (v, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [v, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const sel = (k) => page.evaluate((k) => { const b = document.querySelector(`[data-testid="asmt-${k}-opt"][aria-pressed="true"]`); return b ? b.getAttribute('data-opt') : ''; }, k);
const pfOf = (pid) => page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const p = d.patients.find(x => x.id === pid); return p.personalFile || {}; }, [K, pid]);
const recRows = () => page.locator('[data-testid^="asmt-rec-"]').count();
// ①
await go('tsusho_assess', ids.A);
r.legacy_one = (await recRows()) === 1 && (await page.getByTestId('asmt-text').inputValue()) === '前の作りのまとめ' && (await page.getByTestId('asmt-dirty').count()) === 0;
// ② 7 を直す(この回は いちばん新しい回なので直せる)
await page.getByTestId('asmt-basic-toggle').click(); await page.waitForTimeout(200);
r.basic_old_needs = /見本の主訴（前）/.test(await page.getByTestId('asmt-basic-7').innerText());
r.no_edit_1_8 = (await page.getByTestId('asmt-basic-edit-1').count()) === 0 && (await page.getByTestId('asmt-basic-edit-8').count()) === 0 && (await page.getByTestId('asmt-basic-open-1').count()) === 1;
// 前の作りの回を先に保存して、そのときの 1〜8 を控える(実施日はそのまま)
await page.getByTestId('asmt-text').fill('前の作りのまとめ（保存し直し）'); await page.getByTestId('asmt-save').click(); await page.waitForTimeout(1000);
let pf = await pfOf(ids.A);
r.migrated = Array.isArray(pf.assessments) && pf.assessments.length === 1 && pf.assessments[0].id === 'asmt_legacy' && (pf.assessments[0].basic || []).some(x => x.no === 7 && /前/.test(x.v));
await page.getByTestId('asmt-basic-edit-7').click(); await page.waitForTimeout(200);
await page.getByTestId('asmt-fs-needs').fill('見本の主訴（後）'); await page.getByTestId('asmt-basic-save-7').click(); await page.waitForTimeout(1000);
pf = await pfOf(ids.A);
r.fs_saved = pf.faceSheet.needs === '見本の主訴（後）' && (pf.faceSheetHistory || []).length === 1 && (pf.faceSheetHistory[0].snapshot || {}).needs === '見本の主訴（後）';
r.basic_new_needs = /見本の主訴（後）/.test(await page.getByTestId('asmt-basic-7').innerText());
// 新しく作る
await page.getByTestId('asmt-new').click(); await page.waitForTimeout(300);
r.copied = (await page.getByTestId('asmt-copied').count()) === 1 && (await sel('adl')) === '見守り' && (await sel('reason')) === '' && (await page.getByTestId('asmt-text').inputValue()) === '';
await page.locator('[data-testid="asmt-reason-opt"][data-opt="更新（定期）"]').click();
await page.getByTestId('asmt-text').fill('新しいまとめ');
await page.getByTestId('asmt-save').click(); await page.waitForTimeout(1000);
pf = await pfOf(ids.A);
const live = (pf.assessments || []).filter(x => !x.deleted);
r.two = live.length === 2 && pf.assessment.text === '新しいまとめ' && pf.assessment.id !== 'asmt_legacy' && (await recRows()) === 2;
// ③ 前の回を開く
await page.getByTestId('asmt-rec-asmt_legacy').click(); await page.waitForTimeout(300);
r.old_open = (await page.getByTestId('asmt-old').count()) === 1 && (await page.getByTestId('asmt-text').inputValue()) === '前の作りのまとめ（保存し直し）' && (await sel('reason')) === '新規';
const bt = await page.getByTestId('asmt-basic-7').innerText();
r.old_snapshot = /見本の主訴（前）/.test(bt) && !/見本の主訴（後）/.test(bt) && (await page.getByTestId('asmt-basic-edit-7').count()) === 0;
await page.getByTestId('asmt-download').click(); await page.waitForTimeout(800);
let html = await page.evaluate(() => (window.__tsuLastDlDoc && window.__tsuLastDlDoc.html) || '');
r.dl_old = /見本の主訴（前）/.test(html) && !/見本の主訴（後）/.test(html);
// ④ 紙の形
r.dl_cols = /<colgroup><col style="width:7mm"><col style="width:40mm"><col><\/colgroup>/.test(html) && /コミュニケーションの状況/.test(html) && /white-space:nowrap/.test(html)
  && /見守り<\/span>・一部介助・全介助<span style="margin-left:8px">見本の一言<\/span>/.test(html);
// ⑥ 読み直し
await go('tsusho_assess', ids.A);
r.reload_two = (await recRows()) === 2 && (await page.getByTestId('asmt-text').inputValue()) === '新しいまとめ';
// ⑤ タブ・次へ・tsusho_face
r.tabs = (await page.getByTestId('kk-tab-tsusho_face').count()) === 0 && /フェイスシート・アセスメント/.test(await page.getByTestId('kk-tab-tsusho_assess').innerText()) && /② 通所介護計画書へ/.test(await page.getByTestId('kk-prep-next').innerText())
  && (await page.getByTestId('kk-tab-tsusho_assess').getAttribute('data-done')) === '1';
await go('tsusho_face', ids.A);
r.face_same = (await page.getByTestId('asmt-card').count()) === 1 && (await page.getByTestId('kk-tab-tsusho_assess').getAttribute('aria-current')) === 'page';
// フェイスシートの画面の欄にも同じ値
await page.getByTestId('kk-face-edit').click(); await page.waitForTimeout(1200);
r.fs_form = (await page.getByTestId('fs-needs').count()) === 1 && (await page.getByTestId('fs-needs').inputValue()) === '見本の主訴（後）';
await page.keyboard.press('Escape').catch(() => {});
await go('tsusho_keikaku', ids.A);
r.flow = (await page.getByTestId('kk-flow-tsusho_assess').count()) === 1 && (await page.getByTestId('kk-flow-tsusho_face').count()) === 0 && /^②/.test((await page.getByTestId('kk-flow-start').innerText()).trim());
// ⑥ 消す
await go('tsusho_assess', ids.A);
await page.getByTestId('asmt-remove').click(); await page.waitForTimeout(1200);
pf = await pfOf(ids.A);
r.removed = (await recRows()) === 1 && pf.assessment.id === 'asmt_legacy' && (pf.assessments || []).some(x => x.deleted);
r.no_errors = errs.length === 0;
console.log(r); const ok = Object.values(r).every(Boolean); console.log(ok ? 'PASS' : 'FAIL'); await b.close(); process.exit(ok ? 0 : 1);
