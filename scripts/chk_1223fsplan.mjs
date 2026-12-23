// 2026-12-23 trial803:
//  A 計画書 → フェイスシート: 完成で保存したとき、職員が直した 経緯・希望を フェイスシートへ(前の内容と日付を残す)。直していない欄(前回から写しただけ)は 書かない
//  B フェイスシート → 計画書: 前回を写して作るとき、フェイスシートで変わった欄にだけ「フェイスシートが更新されています」→ 押すと その欄が変わる / 「このままにする」
//  C フェイスシートの画面に「〇月〇日に 計画書から更新しました」と 前の内容。その欄を直すと 出なくなる
//  D アセスメントの入力欄は「備考」/ 作成予定は 右上の月の並びをやめて 枠の中の「時期を選ぶ」
//  実行: node chk/chk_1223fsplan.mjs --port 4175
import { chromium } from 'playwright';
const ESIGN = !process.argv.includes('--noesign'); // 画面での署名を出さない版(安定版)では 署名の印・札の確かめを飛ばす
const STG = ESIGN ? 'kk-stage-unsigned' : 'kk-stage-m1';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const fsOf = async (P) => (((await data()).patients.find(x => x.id === P).personalFile) || {}).faceSheet || {};
const kk = (label) => page.locator('label.tsu-kk-lbl', { hasText: label }).first().locator('xpath=ancestor::div[2]').locator('textarea').first();
// 用意: 1 人目のフェイスシートを決めた形に・計画書を空に
const P = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || '')))[0];
  p.personalFile = p.personalFile || {}; p.personalFile.faceSheet = { ...(p.personalFile.faceSheet || {}), lifeHistory: '検査の経緯その一', currentSituation: '', needs: '本人：歩きたい\n家族：転ばないでほしい', hobby: '将棋', planSync: undefined };
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => r.patientId !== p.id); d.planSigns = [];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
// ---- A: 新しく作る → 経緯を直して保存 ----
await nav('tsusho_keikaku', P);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
R((await kk('通所介護利用までの経緯').inputValue()) === '検査の経緯その一', 'A 新しい計画書に フェイスシートの経緯が入る');
R((await kk('利用者本人の希望').inputValue()) === '歩きたい' && (await kk('家族の希望').inputValue()) === '転ばないでほしい', 'A フェイスシートの「本人：」「家族：」が 2 つの欄に分かれて入る', [await kk('利用者本人の希望').inputValue(), await kk('家族の希望').inputValue()]);
await kk('通所介護利用までの経緯').fill('計画書で直した経緯'); await page.waitForTimeout(200);
await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
let fs = await fsOf(P);
R(fs.lifeHistory === '計画書で直した経緯', 'A 計画書で直した経緯が フェイスシートの「通所の経緯」に入る(上書き)', fs.lifeHistory);
R(fs.needs === '本人：歩きたい\n家族：転ばないでほしい' && fs.hobby === '将棋', 'A 直していない欄・ほかの欄は そのまま');
R(!!(fs.planSync && fs.planSync.lifeHistory && fs.planSync.lifeHistory.prev === '検査の経緯その一' && fs.planSync.lifeHistory.at && !fs.planSync.needs), 'A いつ・どの計画書から・前の内容 を残す', fs.planSync && Object.keys(fs.planSync));
const hist = (((await data()).patients.find(x => x.id === P).personalFile) || {}).faceSheetHistory || [];
R(hist.length >= 1 && hist[hist.length - 1].updatedBy === '計画書', 'A フェイスシートの版の履歴に「計画書」の版が足される', hist.length && hist[hist.length - 1].updatedBy);
const toast = await page.getByTestId('save-toast').innerText().catch(() => '');
R(/フェイスシートの「通所の経緯」も更新しました/.test(toast), 'A 保存の知らせに「フェイスシートの『通所の経緯』も更新しました」', toast);
let rec = (await data()).tsushoKeikakuRecords.find(r => r.patientId === P);
R(!!rec._fsSnap && rec._fsSnap.keii === '計画書で直した経緯' && !rec._fsNew && !rec._fsTouched, 'A 計画書に フェイスシートの控えが残る(知らせ・直した印は 残さない)');
// ---- B: フェイスシートを直す → 前回を写して作る ----
await page.evaluate((P) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === P); p.personalFile.faceSheet.lifeHistory = 'フェイスシートで直した経緯'; p.personalFile.faceSheet.needs = '本人：買い物に行きたい\n家族：転ばないでほしい'; p.personalFile.faceSheet.updatedAt = new Date().toISOString(); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, P);
await nav('tsusho_keikaku', P);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
R((await kk('通所介護利用までの経緯').inputValue()) === '計画書で直した経緯', 'B 前回を写した下書きは 前回の文のまま(自動では書きかえない)');
R((await page.getByTestId('kk-fsnew-keii').count()) === 1 && (await page.getByTestId('kk-fsnew-honninKibou').count()) === 1, 'B 変わった欄(経緯・本人の希望)に「フェイスシートが更新されています」');
R((await page.getByTestId('kk-fsnew-kazokuKibou').count()) === 0 && (await page.getByTestId('kk-fsnew-kenkoJotai').count()) === 0, 'B 変わっていない欄には 出さない');
R(/フェイスシートで直した経緯/.test(await page.getByTestId('kk-fsnew-text-keii').innerText()), 'B 知らせに フェイスシートの今の文');
await page.getByTestId('kk-fsnew-apply-keii').click(); await page.waitForTimeout(300);
R((await kk('通所介護利用までの経緯').inputValue()) === 'フェイスシートで直した経緯' && (await page.getByTestId('kk-fsnew-keii').count()) === 0, 'B「フェイスシートの内容にする」で その欄が変わり 知らせが消える');
await page.getByTestId('kk-fsnew-skip-honninKibou').click(); await page.waitForTimeout(300);
R((await kk('利用者本人の希望').inputValue()) === '歩きたい' && (await page.getByTestId('kk-fsnew-honninKibou').count()) === 0, 'B「このままにする」で 文は変えずに 知らせだけ消える');
await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
fs = await fsOf(P);
R(fs.lifeHistory === 'フェイスシートで直した経緯' && fs.needs === '本人：買い物に行きたい\n家族：転ばないでほしい', 'B 職員が直していない欄(写しただけ・そのままにした)は フェイスシートを 上書きしない', [fs.lifeHistory, fs.needs]);
// 知らせを残したまま 一時保存 → 続きから: 知らせが続く
await page.evaluate((P) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === P); p.personalFile.faceSheet.lifeHistory = 'さらに直した経緯'; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, P);
await nav('tsusho_keikaku', P);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
R((await page.getByTestId('kk-fsnew-keii').count()) === 1, 'B 次に写すときは 前回の保存のあとに変わった欄だけ(経緯)', await page.locator('[data-testid^="kk-fsnew-apply-"]').count());
await page.locator('button:visible', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
await nav('tsusho_keikaku', P);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
R((await page.getByTestId('kk-fsnew-keii').count()) === 1, 'B 一時保存の続きでも 知らせが残っている');
await kk('利用者本人の希望').fill('計画書で直した希望'); await page.waitForTimeout(200);
await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
fs = await fsOf(P);
R(fs.needs === '本人：計画書で直した希望\n家族：転ばないでほしい' && fs.lifeHistory === 'さらに直した経緯', 'A 希望を直すと「主訴・意向」の本人の分だけ変わる(家族の分・経緯は そのまま)', [fs.needs, fs.lifeHistory]);
// ---- C: フェイスシートの画面 ----
await nav('tsusho_assess', P);
const b7 = page.getByTestId('asmt-basic-7'); if (!(await b7.count())) { await page.getByTestId('asmt-basic-toggle').click(); await page.waitForTimeout(300); }
const d = new Date(); const md = `${d.getMonth() + 1}月${d.getDate()}日に 計画書`;
R((await page.getByTestId('asmt-basic-7').innerText()).includes(md), 'C アセスメントの 7 主訴・意向 の行に「〇月〇日に 計画書…から更新しました」', (await page.getByTestId('asmt-basic-7').innerText()).replace(/\s+/g, ' ').slice(0, 120));
R(!(await page.getByTestId('asmt-basic-2').innerText()).includes('計画書'), 'C あとから フェイスシートで直した欄(経緯)には 出さない');
// D 備考
const ph = await page.getByTestId('asmt-health-note').getAttribute('placeholder');
R(/^備考/.test(ph) && !/一言/.test(ph), 'D アセスメントの入力欄は「備考」', ph);
// ---- D 作成予定 ----
await nav('keikaku_yotei', null);
R((await page.locator('.tsu-kk-bar button', { hasText: /^(直近|\d+月)$/ }).count()) === 0, 'D 上の帯の「直近・1月〜12月」の並びは無い');
const pick = page.getByTestId('kk-yotei-month-pick');
R((await pick.count()) === 1 && (await page.getByTestId('kk-stage-bar').getByTestId('kk-yotei-month-pick').count()) === 1, 'D「時期を選ぶ」は 段階の札と同じ枠の中');
const opts = await pick.locator('option').allInnerTexts();
R(opts.length === 13 && opts[0] === '月を選ぶ' && opts[1] === `${d.getFullYear()}年${d.getMonth() + 1}月`, 'D 月は 今月から 12 か月(年つき)', opts.slice(0, 3));
R((await page.getByTestId('kk-yotei-near').count()) === 0, 'D 何も選んでいないときは「選ぶのをやめる」を出さない');
const m2 = ((d.getMonth() + 2) % 12) + 1; await pick.selectOption(String(m2)); await page.waitForTimeout(400);
R((await pick.getAttribute('data-on')) === '1' && (await page.getByTestId('kk-yotei-near').count()) === 1, 'D 月を選ぶと 欄が緑に・「選ぶのをやめる」が出る');
const heads = await page.locator('[data-testid="kk-yotei-month"]').allInnerTexts();
R(heads.every(t => new RegExp(`年${m2}月`).test(t.split('\n')[0])), 'D 選んだ月の方だけ', heads.map(t => t.split('\n')[0]).slice(0, 3));
await page.getByTestId(STG).click(); await page.waitForTimeout(300);
R((await pick.inputValue()) === '' && (await page.getByTestId(STG).getAttribute('data-on')) === '1', 'D 札を押すと 月の選びは外れる(どちらか 1 つ)');
await page.getByTestId('kk-yotei-near').click(); await page.waitForTimeout(300);
R((await page.getByTestId(STG).getAttribute('data-on')) === '0' && (await page.getByTestId('kk-yotei-near').count()) === 0, 'D「選ぶのをやめる」で 元の一覧へ');
await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(400);
const g = await page.evaluate(() => { const bar = document.querySelector('[data-testid="kk-stage-bar"]').getBoundingClientRect(); const p = document.querySelector('[data-testid="kk-yotei-month-pick"]').getBoundingClientRect(); return { inside: p.left >= bar.left - 1 && p.right <= bar.right + 1, h: Math.round(p.height), over: document.documentElement.scrollWidth - window.innerWidth }; });
R(g.inside && g.h >= 36 && g.over <= 1, 'D スマホの幅: 「時期を選ぶ」が枠の中・はみ出さない', g);
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
