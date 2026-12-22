// 2026-12-22 trial802:
//  A 計画書の一覧の 1 行ごとに 署名の印とボタン(本部「上の『署名をもらう』だと 署名済みか未署名か分かりづらい。編集・削除のところに」)
//    ・行に 未署名 / 署名済み の印・行の「署名をもらう」で その計画書の小窓が開く(古い方の計画書でも)・一覧のときは 上の段に 署名のボタンを出さない
//  B 計画書を保存すると、経緯・意向が フェイスシートの空いている欄へ入る(入っている欄は変えない)
//  C 作成予定: 行に ① アセスメント / ② 計画書 / 署名 の済み具合・「署名がまだ」の札
//  D フェイスシート・アセスメントの「② 通所介護計画書へ」を押すと、変えた内容が保存されてから移る(何も変えていなければ 回は増えない)
//  E 署名だけの画面のあいだは 保存の知らせを出さない
//  実行: node chk/chk_1222planrow.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
// 1 人目に 計画書を 2 つ作る(画面で作って保存 → 見直して次を作る代わりに、同じ中身の古い計画書を 1 つ足す)
const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || '')));
  const p = ps[0]; p.personalFile = p.personalFile || {}; p.personalFile.faceSheet = { ...(p.personalFile.faceSheet || {}), lifeHistory: '', currentSituation: '', needs: '' }; p.personalFile.assessments = []; delete p.personalFile.assessment;
  const q = ps[1]; q.personalFile = q.personalFile || {}; q.personalFile.assessments = []; delete q.personalFile.assessment;
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => r.patientId !== p.id && r.patientId !== q.id); d.planSigns = [];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return [p.id, q.id, p.name]; });
const [P, Q, Pname] = pid;
await nav('tsusho_keikaku', P);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
await page.locator('textarea:visible').first().fill('行の署名の検査の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
// 古い計画書を足す(いま作ったものの写し・作成日を 半年前に・経緯と希望を入れる)
const ids = await page.evaluate((P) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const cur = d.tsushoKeikakuRecords.find(r => r.patientId === P);
  const old = { ...JSON.parse(JSON.stringify(cur)), id: 'chk_row_old', createdDate: '令和8年6月1日', createdAt: 1, keii: '古い計画書の経緯', setsumeiDate: '', setsumeisha: '' };
  cur.keii = '検査の経緯（退院後に体力が落ちた）'; cur.honninKibou = '歩いて買い物に行きたい'; cur.kazokuKibou = '転ばないでほしい'; cur.setsumeiDate = ''; cur.setsumeisha = '';
  d.tsushoKeikakuRecords.push(old); const p = d.patients.find(x => x.id === P); p.personalFile.faceSheet = { ...(p.personalFile.faceSheet || {}), lifeHistory: '', currentSituation: '', needs: '' };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { cur: cur.id, old: old.id }; }, P);
await nav('tsusho_keikaku', P);
const rows = page.locator('[data-testid="tk-row"]');
R((await rows.count()) === 2, '計画書の一覧に 2 行', await rows.count());
const stOf = async (i) => rows.nth(i).getByTestId('plan-row-sign').getAttribute('data-st');
R((await stOf(0)) === 'none' && (await stOf(1)) === 'none', 'どちらの行にも「未署名」の印', [await stOf(0), await stOf(1)]);
R((await rows.nth(0).getByTestId('plan-sign-none').count()) === 1 && (await rows.nth(0).getByTestId('plan-sign-open').count()) === 1, '行に 未署名の印と「署名をもらう」のボタン');
const outside = await page.evaluate(() => [...document.querySelectorAll('[data-testid="plan-sign-open"], [data-testid="plan-sign-done"], [data-testid="plan-sign-needsave"]')].filter(e => !e.closest('[data-testid="plan-row-sign"]')).length);
R(outside === 0, '一覧のときは 上の段に 署名のボタンを出さない(行のボタンだけ)', outside);
// 古い方(2 行目)の行から 署名
await rows.nth(1).getByTestId('plan-sign-open').click(); await page.waitForTimeout(900);
R((await page.getByTestId('plan-sign-modal').count()) === 1, '行の「署名をもらう」で 小窓が開く');
await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(700);
const fb = await page.getByTestId('sign-full-pad').boundingBox();
const stroke = async (pts) => { await page.mouse.move(fb.x + fb.width * pts[0][0], fb.y + fb.height * pts[0][1]); await page.mouse.down(); for (const q of pts.slice(1)) await page.mouse.move(fb.x + fb.width * q[0], fb.y + fb.height * q[1], { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(120); };
await stroke([[.1, .3], [.25, .7], [.4, .3]]); await stroke([[.45, .3], [.6, .7], [.75, .35]]); await page.waitForTimeout(900);
await page.getByTestId('sign-full-agree').click(); await page.waitForTimeout(400); await page.getByTestId('sign-full-done').click(); await page.waitForTimeout(600);
await page.getByTestId('sign-date').fill('2026-12-22'); await page.getByTestId('sign-save').scrollIntoViewIfNeeded(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(1800);
let d = await data(); const sg = (d.planSigns || [])[0];
R(!!sg && sg.planId === ids.old, '署名は 押した行の計画書(古い方)に付く', sg && sg.planId);
R((await stOf(1)) === 'signed' && (await stOf(0)) === 'none', '押した行が「署名済み」・もう一方は「未署名」のまま', [await stOf(0), await stOf(1)]);
R(/署名済み 12月22日/.test(await rows.nth(1).getByTestId('plan-sign-done').innerText()), '行に「署名済み 12月22日（ご本人）」', await rows.nth(1).getByTestId('plan-sign-done').innerText());
R((await page.locator('#tk-print-area svg[data-plan-sign]').count()) >= 1, '紙には その計画書の署名が入っている');
await rows.nth(1).getByTestId('plan-sign-see').click(); await page.waitForTimeout(500);
R((await page.getByTestId('plan-sign-view').count()) === 1, '行の「署名を見る」で 署名が開く'); await page.getByTestId('plan-sign-close').click(); await page.waitForTimeout(300);
// 新しい方を 編集で開く → 上の段に 署名のボタンが出る(入力の画面では 今までどおり)→ 保存 → フェイスシートへ
await rows.nth(0).locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(900);
const topBar = await page.evaluate(() => [...document.querySelectorAll('[data-testid="plan-sign-open"], [data-testid="plan-sign-needsave"]')].filter(e => !e.closest('[data-testid="plan-row-sign"]')).length);
R(topBar >= 1, '入力の画面では 上の段に 署名のボタン(今までどおり)', topBar);
await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
d = await data(); const fs = ((d.patients.find(x => x.id === P).personalFile) || {}).faceSheet || {};
R(fs.lifeHistory === '検査の経緯（退院後に体力が落ちた）', 'B 計画書の経緯が フェイスシートの「通所の経緯」(空いていた)へ入る', fs.lifeHistory);
R(fs.needs === '本人：歩いて買い物に行きたい\n家族：転ばないでほしい', 'B 本人・家族の希望が フェイスシートの「主訴・意向」(空いていた)へ入る', fs.needs);
// もう一度: フェイスシートを書き換えてから 計画書を保存 → 変えない
await page.evaluate((P) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === P); p.personalFile.faceSheet.lifeHistory = '職員が書いた経緯'; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, P);
await nav('tsusho_keikaku', P); await rows.nth(0).locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(900); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
d = await data(); R(d.patients.find(x => x.id === P).personalFile.faceSheet.lifeHistory === '職員が書いた経緯', 'B 入っている欄は 変えない');
// E 署名だけの画面が出ているあいだは 保存の知らせを出さない(知らせの帯が「一筆戻す」の上に重なって 押せなかった)
await nav('tsusho_keikaku', P);
await rows.nth(0).getByTestId('plan-sign-open').click(); await page.waitForTimeout(700); await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(600);
const tz = await page.evaluate(() => { const t = document.createElement('div'); t.setAttribute('data-testid', 'save-toast'); t.textContent = '検査の知らせ'; t.id = 'chk-toast'; document.body.appendChild(t); return getComputedStyle(t).display; });
R(tz === 'none', 'E 署名だけの画面のあいだは 保存の知らせを出さない(ボタンに重ならない)', tz);
await page.getByTestId('sign-full-cancel').click(); await page.waitForTimeout(400);
const tz2 = await page.evaluate(() => { const t = document.getElementById('chk-toast'); const v = getComputedStyle(t).display; t.remove(); return v; });
R(tz2 !== 'none', 'E 署名の画面を閉じると 知らせは 今までどおり出る', tz2);
await page.getByTestId('plan-sign-close').click().catch(() => {}); await page.waitForTimeout(300);
// C 作成予定
await nav('keikaku_yotei', null);
const un = Number(await page.getByTestId('kk-stage-unsigned').getAttribute('data-n'));
R(un >= 1, 'C「署名がまだ」の札に 人数', un);
await page.getByTestId('kk-stage-unsigned').click(); await page.waitForTimeout(400);
const urow = page.locator('[data-testid="kk-yotei-item"]', { hasText: Pname });
R((await urow.count()) === 1, 'C「署名がまだ」を押すと いちばん新しい計画書が未署名の方が出る', await urow.count());
R((await urow.getByTestId('kk-yotei-sign').getAttribute('data-st')) === 'none' && (await urow.getByTestId('kk-yotei-plan').getAttribute('data-st')) === 'done' && (await urow.getByTestId('kk-yotei-asmt').getAttribute('data-st')) === 'none', 'C 行に ① アセスメント まだ / ② 計画書 済み / 署名 まだ', await urow.innerText().then(t => t.replace(/\s+/g, ' ')));
await page.getByTestId('kk-yotei-near').click(); await page.waitForTimeout(400);
const nrow = page.locator('[data-testid="kk-yotei-item"]', { hasText: '未作成' }).first();
R((await nrow.getByTestId('kk-yotei-plan').getAttribute('data-st')) === 'new' && (await nrow.getByTestId('kk-yotei-sign').count()) === 0, 'C 未作成の方の行は「② 計画書 未作成」・署名の印は出さない');
// D アセスメント → 計画書へ(変えていれば 保存してから移る)
await nav('tsusho_assess', Q);
await page.getByTestId('kk-prep-next').click(); await page.waitForTimeout(1200);
d = await data(); let qa = ((d.patients.find(x => x.id === Q).personalFile) || {}).assessments || [];
R(qa.length === 0, 'D 何も変えずに「通所介護計画書へ」→ アセスメントの回は 増えない', qa.length);
await nav('tsusho_assess', Q);
await page.locator('[data-testid="asmt-health-opt"][data-opt="注意が必要"]').click(); await page.waitForTimeout(200);
await page.getByTestId('asmt-health-note').fill('血圧が高めの日がある'); await page.waitForTimeout(200);
R((await page.getByTestId('asmt-dirty').count()) === 1, 'D 変えると「未保存」');
await page.getByTestId('kk-prep-next').click(); await page.waitForTimeout(1500);
d = await data(); qa = ((d.patients.find(x => x.id === Q).personalFile) || {}).assessments || [];
R(qa.length === 1 && qa[0].items && qa[0].items.health && qa[0].items.health.v === '注意が必要' && qa[0].items.health.note === '血圧が高めの日がある', 'D「通所介護計画書へ」を押すと 変えた内容が保存されている', qa[0] && qa[0].items && qa[0].items.health);
R((await page.locator('[data-testid="kk-flow-start"], [data-testid="tk-row"]').count()) >= 1, 'D 通所介護計画書の画面へ移っている');
// 上の並び(作成予定)へ移るときも 保存
await nav('tsusho_assess', Q);
await page.locator('[data-testid="asmt-adl-opt"][data-opt="見守り"]').click(); await page.waitForTimeout(200);
await page.locator('.tsu-kk-bar button', { hasText: /作成予定/ }).first().click(); await page.waitForTimeout(1500);
d = await data(); qa = ((d.patients.find(x => x.id === Q).personalFile) || {}).assessments || [];
R(qa.length === 1 && qa[0].items.adl && qa[0].items.adl.v === '見守り', 'D 上の並びから ほかへ移るときも 保存(同じ回に重ねる・回は増えない)', { n: qa.length, adl: qa[0] && qa[0].items.adl });
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
