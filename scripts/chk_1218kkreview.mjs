// 2026-12-18 本部「個別の計画書の見直しで、病歴が増えたら傷病コードや目標・行動も入れ直すので、その欄もあると便利」trial775
//   ① 見直し(前回の計画書がある)で開くと、上に「見直しで直すところ」・各欄へ移るボタン(病名・傷病名コード / 新しい目標・ICF / 訓練の内容 / Ⅲ)
//   ② フェイスシートにあって計画書に無い病名は「＋ 〇〇 を病名に足す」(時期の言葉「令和8年から発症」は外す)→ 押すと病名の欄に「、」で足す
//   ③ 傷病名コードは病名のすぐ下・目標の ICF コードは各目標の欄のすぐ下(LIFE の枠には要約だけ)・ICF は機能 / 参加で分かれたまま
//   ④ 傷病名の候補はフェイスシートの病名が先・選ぶとコードが入り病名にも足す ⑤ 保存すると life.diseaseCode と life.goals が残る
//   ⑥ 初めての計画書(前回なし)には「見直しで直すところ」を出さない
//   実行: node scripts/chk_1218kkreview.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const K = 'daycareAppData_v3';
const ids = await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true, kasan_kinou2: true };
  const ps = d.patients.filter(x => x.status === '利用中'); const p = ps[0], q = ps[1]; p.careLevel = '要介護2'; q.careLevel = '要介護1';
  p.kiou = '高血圧症、脳梗塞（令和8年から発症）'; p.personalFile = { ...(p.personalFile || {}), faceSheet: { ...(((p.personalFile || {}).faceSheet) || {}), kiou: p.kiou } };
  d.kinouKeikakuRecords = [{ id: 'kk_prev_t', patientId: p.id, createdAt: Date.now() - 90 * 864e5, createdDate: '令和8年9月1日', byomei: '高血圧症', shortKinou: '見本の目標', programs: [{ content: '見本の訓練', point: '', freqWeek: '週2回', time: '10分', person: '機能訓練指導員' }], life: { diseaseCode: '', goals: {} } }];
  localStorage.setItem(K, JSON.stringify(d)); return { p: p.id, q: q.id }; }, K);
const go = async (v, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [v, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
await go('kinou_keikaku', ids.p);
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
r.guide = (await page.getByTestId('kk-review-guide').count()) === 1 && ['dz', 'goal', 'prog', 'after'].every(Boolean);
for (const k of ['dz', 'goal', 'prog', 'after']) r['go_' + k] = (await page.getByTestId('kk-review-go-' + k).count()) === 1;
const addBtns = await page.getByTestId('kk-review-adddz').allInnerTexts();
r.newdz = addBtns.length === 1 && /脳梗塞 を病名に足す/.test(addBtns[0]) && !/令和/.test(addBtns[0]);
await page.getByTestId('kk-review-adddz').first().click(); await page.waitForTimeout(300);
const byomei = async () => page.getByTestId('kk-dz-inline').locator('xpath=..').locator('textarea, input').first().inputValue();
r.added = (await byomei()) === '高血圧症、脳梗塞' && (await page.getByTestId('kk-review-newdz').count()) === 0;
// 移るボタン: 目標の欄が画面の上のほうへ
await page.getByTestId('kk-review-go-goal').click(); await page.waitForTimeout(900);
const top = await page.evaluate(() => Math.round(document.querySelector('[data-kk-sec="goal"]').getBoundingClientRect().top));
r.go_scroll = top >= -2 && top < 200;
// 傷病名コード: 病名のすぐ下・フェイスシートの病名が先に出る
r.dz_inline = (await page.getByTestId('kk-dz-inline').count()) === 1 && (await page.getByTestId('kk-life-dz-moved').count()) === 1;
const dzIn = page.getByTestId('kk-dz-inline').locator('input[placeholder^="病名"]');
await dzIn.click(); await page.waitForTimeout(2500);
const firstHits = await page.getByTestId('kk-dz-inline').locator('button span.font-bold').allInnerTexts();
r.prefer_first = firstHits.length >= 2 && /高血圧/.test(firstHits[0]) && /脳梗塞/.test(firstHits[1]);
await dzIn.fill('骨粗鬆'); await page.waitForTimeout(1500); console.log('mid', JSON.stringify(r), JSON.stringify(firstHits.slice(0,4)));
const hit = page.getByTestId('kk-dz-inline').locator('button', { hasText: '骨粗鬆症' }).first();
await hit.dispatchEvent('mousedown'); await page.waitForTimeout(400);
r.dz_pick = /骨粗鬆症/.test(await page.getByTestId('kk-dz-inline').innerText()) && /骨粗鬆症/.test(await byomei());
// ICF: 目標の欄のすぐ下・機能と参加で分かれている
r.icf_rows = (await page.locator('[data-testid^="kk-icf-"]').count()) === 6;
const kinouOpts = await page.getByTestId('kk-icf-shortKinou').locator('select').first().locator('option').evaluateAll(os => os.map(o => o.value));
const sankaOpts = await page.getByTestId('kk-icf-shortSanka').locator('select').first().locator('option').evaluateAll(os => os.map(o => o.value));
r.icf_split = kinouOpts.includes('b730') && !kinouOpts.includes('d450') && sankaOpts.includes('d910') && !sankaOpts.includes('b730');
await page.getByTestId('kk-icf-shortKinou').locator('select').first().selectOption('b730'); await page.waitForTimeout(200);
await page.locator('button', { hasText: '保存して閉じる' }).first().click(); await page.waitForTimeout(1200);
const saved = await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const rs = (d.kinouKeikakuRecords || []).filter(x => x.patientId === pid && x.id !== 'kk_prev_t'); return rs.map(x => ({ dz: x.life && x.life.diseaseCode, g: x.life && x.life.goals && x.life.goals.shortKinou, by: x.byomei })); }, [K, ids.p]);
r.saved = saved.length === 1 && !!saved[0].dz && (saved[0].g || [])[0] === 'b730' && /脳梗塞/.test(saved[0].by) && /骨粗鬆症/.test(saved[0].by);
// 初めての方: 見直しの枠は出さない
await go('kinou_keikaku', ids.q);
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
r.no_guide_first = (await page.getByTestId('kk-review-guide').count()) === 0 && (await page.getByTestId('kk-dz-inline').count()) === 1;
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
