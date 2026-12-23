// 2026-12-24 安定版: 画面での署名と ケアマネの画面のタブを 出さない版(src/lib/releaseFlags.js TSU_ESIGN = false / TSU_CM_TABS = false)
//  A 通所介護計画書: 入力の画面に 説明者と 説明・同意日の欄(前からの形)・「署名をもらう」は どこにも出ない・保存した説明者が 紙に入る
//  B 作成予定: 「署名がまだ」の札と 行の署名の印は 出ない(期限の段階と「評価がまだ」は 出る)
//  C 個別機能訓練計画書: 入力の画面に 説明日・説明者の欄
//  D ケアマネの見本の画面: タブは お知らせ / 通所記録 だけ(モニタリングは 通所記録の中)
//  E 分析(個人)の「計画書」のタブ: 署名済みの計画書の枠は 出ない・つむぎで作った計画書の一覧は 出る
//  実行: node chk/chk_1224esignoff.mjs --port 4173   (試験版 = 署名を出す版に流すと A の最初で止まる)
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4173'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'ok ' : 'NG ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(900); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const cnt = (id) => page.getByTestId(id).count();
const signUi = () => page.evaluate(() => document.querySelectorAll('[data-testid="plan-sign-open"], [data-testid="plan-sign-done"], [data-testid="plan-sign-needsave"], [data-testid="plan-sign-later"], [data-testid="plan-sign-none"]').length);
const P = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || '')))[0];
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => r.patientId !== p.id); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(r => r.patientId !== p.id); d.planSigns = [];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });

// A 通所介護計画書
await nav('tsusho_keikaku', P);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
R((await cnt('tk-setsumei')) === 1 && (await cnt('tk-setsumeisha')) === 1, 'A 入力の画面に 説明者と 説明・同意日の欄');
R((await signUi()) === 0, 'A 入力の画面に 署名のボタン・案内は 出ない', await signUi());
R((await page.getByTestId('tk-setsumeisha').getAttribute('data-tsu-need')) === '1', 'A 説明者が空のあいだは 入力が必要な欄の印');
const staffName = await page.getByTestId('tk-setsumeisha').evaluate(el => { const o = [...el.options].find(x => x.value); return o ? o.value : ''; });
R(!!staffName, 'A 説明者の候補に 職員がいる');
await page.getByTestId('tk-setsumeisha').selectOption(staffName); await page.waitForTimeout(300);
R((await page.getByTestId('tk-setsumeisha').getAttribute('data-tsu-need')) == null, 'A 選ぶと 印が消える');
await page.locator('textarea:visible').first().fill('署名を出さない版の検査の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
let d = await data(); const rec = (d.tsushoKeikakuRecords || []).find(r => r.patientId === P);
R(!!rec && rec.setsumeisha === staffName, 'A 説明者が 計画書に保存される', rec && rec.setsumeisha);
R((d.planSigns || []).length === 0, 'A 署名の並びは 増えない');
await nav('tsusho_keikaku', P);
R((await page.locator('[data-testid="tk-row"]').count()) === 1 && (await signUi()) === 0, 'A 一覧の行に 署名の印・ボタンは 出ない', [await page.locator('[data-testid="tk-row"]').count(), await signUi()]);
R((await cnt('tk-row-dl')) === 1, 'A 行の「ダウンロード」は 出る');
R((await cnt('plan-row-sign')) === 1 && /未署名|同意/.test(await page.getByTestId('plan-row-sign').innerText()) && (await page.getByTestId('plan-row-sign').locator('button').count()) === 0, 'A いちばん新しい行に「未署名」か「同意 〇月〇日」の印だけ(ボタンなし・trial813)', await page.getByTestId('plan-row-sign').innerText().catch(() => ''));
const paper = await page.evaluate(() => { const e = document.getElementById('tk-print-area'); return e ? e.innerText : ''; });
R(paper.includes(staffName), 'A 紙の説明者の欄に 保存した職員の名前', paper.length);
await page.locator('[data-testid="tk-row"]').first().locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(900);
R((await signUi()) === 0 && (await page.getByTestId('tk-setsumeisha').inputValue()) === staffName, 'A 編集で開くと 説明者が入っている・署名のボタンは 出ない');
await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1200);

// B 作成予定
await nav('keikaku_yotei', null);
R((await cnt('kk-stage-bar')) === 1, 'B 期限の段階の札は 出る');
R((await cnt('kk-stage-unsigned')) === 1 && /未署名/.test(await page.getByTestId('kk-stage-unsigned').innerText()), 'B 「未署名」の札は 出る(説明・同意日が空の方・trial813)');
R(!/署名 済み|署名 もう一度|紙で同意/.test(await page.locator('body').innerText()), 'B 行の印に 画面の署名の言葉(署名 済み / もう一度 / 紙で同意)は 出ない');
R((await cnt('kk-stage-eval')) === 1 && /未評価/.test(await page.getByTestId('kk-stage-eval').innerText()), 'B 「未評価」の札は 出る');
R(!/署名がまだ|署名をもらう|署名を見る/.test(await page.locator('body').innerText()), 'B 画面に「署名をもらう」「署名を見る」が無い');

// C 個別機能訓練計画書
await nav('kinou_keikaku', P);
const start = page.getByTestId('kk-flow-start'); if (await start.count()) { await start.first().click(); await page.waitForTimeout(900); }
if (!(await cnt('kk-setsumei'))) { const nb = page.locator('button:visible', { hasText: /新規作成|新しく作る|計画書を作る/ }); if (await nb.count()) { await nb.first().click(); await page.waitForTimeout(900); } }
R((await cnt('kk-setsumei')) === 1, 'C 入力の画面に 説明日・説明者の欄');
R((await signUi()) === 0, 'C 署名のボタン・案内は 出ない', await signUi());

// D ケアマネの見本の画面
await page.evaluate((pid) => sessionStorage.setItem('tsumugiPreviewJump', JSON.stringify({ pid, kind: 'caremanager' })), P); await nav('family_admin'); await page.waitForTimeout(900);
const tabs = await page.locator('[data-testid^="fp-tab-"]:visible').allInnerTexts();
R(tabs.join('/') === 'お知らせ/通所記録', 'D ケアマネの見本の画面のタブは お知らせ / 通所記録 だけ', tabs);
await page.getByTestId('fp-tab-records').click(); await page.waitForTimeout(1500);
R((await cnt('cm-plans')) === 0, 'D 「計画書」の枠は 出ない');
R((await page.locator('#sec-detail').count()) === 1 || (await page.locator('#sec-basicinfo').count()) === 1, 'D 通所記録の中身は 出る');

// E 分析(個人)の「計画書」のタブ
await nav('dash_personal', P); await page.waitForTimeout(800);
if (await cnt('pd-tab-plans')) { await page.getByTestId('pd-tab-plans').click(); await page.waitForTimeout(800); }
R((await cnt('pd-plans')) === 1 && (await cnt('pd-plans-made')) === 1, 'E 「計画書」のタブに つむぎで作った計画書の一覧');
R((await cnt('cm-plans')) === 0, 'E 署名済みの計画書の枠は 出ない');
console.log(`結果: ok ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
