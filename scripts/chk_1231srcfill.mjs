// 2026-12-31 trial861(12/30 の残り): 計画書の「ほかの様式から取り込む」の 残りのボタンも、入れる前に 欄と文を見せて 欄に入る形で入れる
//   K 個別機能訓練計画書: 生活機能チェックから(留意事項 = 1 行の欄に書き足す)・興味・関心から(本人の希望 / 社会参加の状況に書き足す)・通所介護計画書から(入力済みは チェックしたときだけ置きかえ)
//   T 通所介護計画書: 個別機能訓練計画書から・興味・関心から
//   実行: node chk/chk_1231srcfill.mjs [port]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 500) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const dialogs = []; const K = 'daycareAppData_v3';
const newPage = async (vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(vp ? { hasTouch: true, isMobile: true } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ld = (page) => page.evaluate((K) => JSON.parse(localStorage.getItem(K)), K);
const tx = async (page, tid) => ((await page.getByTestId(tid).first().innerText().catch(() => '')) || '').replace(/[\s　]+/g, '');
const prep = (page) => page.evaluate(([K]) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || ''))).slice(0, 2);
  ps.forEach(p => { p.kiou = '検査病'; p.ryui = ''; p.personalFile = p.personalFile || {}; p.personalFile.faceSheet = { ...(p.personalFile.faceSheet || {}), kiou: '検査病', needs: '', lifeHistory: '', hobby: '', pickupNotes: '', allergies: '', medication: '', adlLevel: 'J2', dementiaLevel: 'I' }; });
  const ids = ps.map(p => p.id);
  ['tsushoKeikakuRecords', 'kinouKeikakuRecords', 'undoukiRecords', 'seikatsuKinouRecords', 'kyomiKanshinRecords'].forEach(k => { d[k] = (d[k] || []).filter(r => !ids.includes(r.patientId)); });
  ids.forEach(pid => {
    d.seikatsuKinouRecords.push({ id: `sk_${pid}_c`, patientId: pid, createdAt: Date.now() - 5000, recordDate: '令和8年12月1日', recorder: '', adl: { 歩行: '見守り', 入浴: '一部介助', 階段昇降: '一部介助', 食事: '自立' }, kikyo: { 立ち上がり: '見守り' }, iadl: { 買い物: '一部介助', 調理: '全介助', 掃除: '一部介助' }, shinshin: { 筋力低下: 'あり', 関節痛: 'あり', バランス低下: 'あり', 嚥下障害: 'なし' }, ninchi: '', kadai: '', bikou: '' });
    d.kyomiKanshinRecords.push({ id: `ki_${pid}_c`, patientId: pid, createdAt: Date.now() - 5000, recordDate: '令和8年12月1日', recorder: '', items: { 買い物: { shitemitai: true }, 散歩: { shitemitai: true }, '旅行・外出': { shitemitai: true }, 料理を作る: { shitemitai: true }, '歌・カラオケ': { shitemitai: true }, 書道: { shitemitai: true }, 読書: { shitemitai: true }, 写真: { shitemitai: true }, '俳句・川柳': { shitemitai: true }, 絵を描く: { shitemitai: true }, 音楽を聴く: { shitemitai: true }, 楽器の演奏: { shitemitai: true }, '編み物・手芸': { shitemitai: true }, 針仕事: { shitemitai: true }, 'テレビ・映画': { shitemitai: true }, '庭いじり・園芸': { shiteiru: true } }, custom: [], bikou: '' }); });
  d.tsushoKeikakuRecords.push({ id: `tk_${ids[0]}_c`, patientId: ids[0], createdAt: Date.now() - 9000, createdDate: '令和8年12月2日', honninKibou: '検査 本人の希望', kazokuKibou: '検査 家族の希望', shakaiSanka: '', kyotakuKankyo: '検査 居宅', adlLevel: 'A1', demLevel: '', kenkoJotai: '', longGoal: '', shortGoal: '' });
  d.kinouKeikakuRecords.push({ id: `kk_${ids[1]}_c`, patientId: ids[1], createdDate: '令和8年9月1日', createdAt: 5, _savedAt: '2026-09-01T00:00:00.000Z', honninKibou: '検査の個別の希望', shortKinou: '検査の機能', shortKatsudo: '検査の活動', longKinou: '検査の長期', programs: [{ content: '検査の立ち上がり練習' }] });
  localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return ids; }, [K]);
const start = async (page) => { const bl = page.getByTestId('kk-flow-blank'); if (await bl.count()) await bl.click(); else await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200); };
const taOf = (src) => { const r = new RegExp(src); const lb = [...document.querySelectorAll('label')].find(l => r.test(l.textContent || '') && l.offsetParent); let el = lb && lb.parentElement; for (let i = 0; i < 4 && el; i++) { const ta = el.querySelector('textarea'); if (ta) return ta; el = el.parentElement; } return null; };
const fieldOf = (page, re) => page.evaluate(`(${taOf.toString()})(${JSON.stringify(re)})?.value ?? null`);
const setField = async (page, re, v) => { await page.evaluate(`(() => { const t = (${taOf.toString()})(${JSON.stringify(re)}); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, ${JSON.stringify(v)}); t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await page.waitForTimeout(250); };
const W = (t) => Array.from(String(t)).reduce((n, ch) => n + (/[ -~｡-ﾟ]/.test(ch) ? 0.6 : 1), 0);
const linesOf = (t, c) => String(t).split('\n').reduce((n, ln) => n + Math.max(1, Math.ceil(W(ln) / c)), 0);
const rowIds = (page, tid) => page.getByTestId(`${tid}-fill-row`).evaluateAll(els => els.map(e => e.getAttribute('data-id')));

// ───── K 個別機能訓練計画書
{ const { ctx, page } = await newPage(); const ids = await prep(page); const pid = ids[0];
  await go(page, 'kinou_keikaku', pid); await start(page);
  R((await fieldOf(page, '^利用者本人の希望')) === '検査 本人の希望', 'K 準備: 新しく作ると 通所介護計画書の希望が入っている', await fieldOf(page, '^利用者本人の希望'));
  // 生活機能チェックから(空の 1 行の欄)
  await setField(page, '^機能訓練実施上の留意事項', '');
  dialogs.length = 0; await page.getByTestId('kk-from-sk').click(); await page.waitForTimeout(500);
  R((await page.getByTestId('kk-fill').count()) === 1 && dialogs.length === 0 && JSON.stringify(await rowIds(page, 'kk')) === '["ryuiPoint"]', 'K 生活機能チェックから: 確かめの窓ではなく 小窓で 入れる欄と文を見せる', [await rowIds(page, 'kk'), dialogs]);
  const skText = await page.locator('[data-testid="kk-fill-row"][data-id="ryuiPoint"] [data-testid="kk-fill-text"]').innerText();
  R(/【心身機能】筋力低下:あり/.test(skText) && !/\n/.test(skText) && W(skText) <= 54, 'K 1 行の欄に入る長さで 見せる', [skText, W(skText)]);
  R((await page.locator('[data-testid="kk-fill-row"][data-id="ryuiPoint"] [data-testid="kk-fill-cut"]').count()) === 1 && /掃除/.test(await tx(page, 'kk-fill-cut')), 'K 入らなかった分を 小窓で知らせる', await tx(page, 'kk-fill-cut'));
  R((await page.getByTestId('kk-fill-tag').count()) === 0 && (await page.getByTestId('kk-fill-pre').count()) === 0, 'K 空の欄には「書き足します」の札は出ない');
  await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(500);
  const ry1 = await fieldOf(page, '^機能訓練実施上の留意事項');
  R(ry1 === skText && (await page.getByTestId('kk-fill').count()) === 0, 'K 見せた文が そのまま入る(欄からあふれない)', ry1);
  // ★ trial862: 入れるものが無くなったら ボタンは出ない(前は 押すと「もう入っています」)
  R((await page.getByTestId('kk-from-sk').count()) === 0, 'K 入れたあとは ボタンが出ない(同じ文を重ねない)');
  R((await fieldOf(page, '^機能訓練実施上の留意事項')) === ry1, 'K 欄は変わらない');
  // 欄がいっぱいのとき
  await setField(page, '^機能訓練実施上の留意事項', 'あ'.repeat(50));
  R((await page.getByTestId('kk-from-sk').count()) === 0 && (await fieldOf(page, '^機能訓練実施上の留意事項')) === 'あ'.repeat(50), 'K 欄がいっぱいのときも ボタンは出ない(入っている文は削らない)');
  // 入っている文の下に書き足す(入れたあと 文を直しても 同じ知らせは出ない → 「もう一度出す」で出す)
  await setField(page, '^機能訓練実施上の留意事項', '膝の痛みに注意');
  R((await page.getByTestId('kk-from-sk').count()) === 0 && /もう一度出す/.test(await tx(page, 'kk-src-reset')), 'K 入れたあと 文を直しても 同じ知らせは出ない(「もう一度出す」が出る)', await tx(page, 'kk-src-reset'));
  await page.getByTestId('kk-src-reset').click(); await page.waitForTimeout(400);
  await page.getByTestId('kk-from-sk').click(); await page.waitForTimeout(400);
  R(/下に書き足します/.test(await tx(page, 'kk-fill-tag')) && /膝の痛みに注意/.test(await tx(page, 'kk-fill-pre')), 'K 入っている欄は「下に書き足します」と 入っている文を見せる', [await tx(page, 'kk-fill-tag'), await tx(page, 'kk-fill-pre')]);
  await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(400);
  { const v = await fieldOf(page, '^機能訓練実施上の留意事項'); R(v.startsWith('膝の痛みに注意／【心身機能】') && !/\n/.test(v) && W(v) <= 54, 'K 入っている文は残り、1 行のまま 後ろに足される', [v, W(v)]); }
  // 興味・関心から
  dialogs.length = 0; await page.getByTestId('kk-from-ky').click(); await page.waitForTimeout(500);
  R(dialogs.length === 0 && JSON.stringify(await rowIds(page, 'kk')) === '["honninKibou","shakaiSanka"]', 'K 興味・関心から: 本人の希望 と 社会参加の状況 の 2 行', await rowIds(page, 'kk'));
  R(/下に書き足します/.test(await page.locator('[data-testid="kk-fill-row"][data-id="honninKibou"]').innerText()) && !/下に書き足します/.test(await page.locator('[data-testid="kk-fill-row"][data-id="shakaiSanka"]').innerText()), 'K 入っている欄だけ「下に書き足します」');
  R((await page.locator('[data-testid="kk-fill-row"][data-id="honninKibou"] [data-testid="kk-fill-cut"]').count()) === 1, 'K 本人の希望に 入りきらない分を知らせる', await page.locator('[data-testid="kk-fill-row"][data-id="honninKibou"] [data-testid="kk-fill-cut"]').innerText().catch(() => ''));
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/kk_src_ky.png` });
  await page.locator('[data-testid="kk-fill-row"][data-id="shakaiSanka"] input').uncheck(); await page.waitForTimeout(200);
  await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(400);
  const hk = await fieldOf(page, '^利用者本人の希望');
  R(/^検査 本人の希望\nしてみたい：/.test(hk) && linesOf(hk, 22) <= 3 && (await fieldOf(page, '社会参加の状況')) === '', 'K チェックした欄だけ・3 行の欄に収まる形で入る', [hk, linesOf(hk, 22), await fieldOf(page, '社会参加の状況')]);
  // 通所介護計画書から(入力済みは チェックしたときだけ)
  // ★ trial862: 職員が書き直しただけでは ボタンは出ない。通所介護計画書の方が あとで変わったときに出る(保存のときに 今の文を控える)
  await setField(page, '^家族の希望', '書きかえた');
  R((await page.getByTestId('kk-from-tk').count()) === 0, 'K 書き直しただけでは「通所介護計画書から」は出ない');
  await page.locator('button', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
  await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const t = d.tsushoKeikakuRecords.find(x => x.patientId === pid); t.kazokuKibou = '検査 家族の希望 改'; t.honninKibou = '検査 本人の希望 改'; localStorage.setItem(K, JSON.stringify(d)); }, [K, pid]);
  await go(page, 'kinou_keikaku', pid); { const ed = page.locator('button:visible', { hasText: /^(続きを入力|編集|編集する)$/ }).first(); if ((await page.getByTestId('kk-src-box').count()) === 0 && (await page.locator('[data-kk-edit]').count()) === 0) { await ed.click().catch(() => {}); await page.waitForTimeout(1200); } }
  dialogs.length = 0; await page.getByTestId('kk-from-tk').click(); await page.waitForTimeout(500);
  const tkIds = await rowIds(page, 'kk');
  R(dialogs.length === 0 && tkIds.includes('kazokuKibou') && tkIds.includes('honninKibou') && /令和8年12月2日/.test(await page.getByTestId('kk-fill').innerText()), 'K 通所介護計画書が変わると: 違う欄を 小窓で見せる', tkIds);
  R(await page.locator('[data-testid="kk-fill-row"][data-id="kazokuKibou"] input').isChecked() === false && /入力済み/.test(await page.locator('[data-testid="kk-fill-row"][data-id="kazokuKibou"]').innerText()) && await page.getByTestId('kk-fill-ok').isDisabled(), 'K 入力済みの欄は はじめは チェックなし(勝手に置きかえない)');
  await page.locator('[data-testid="kk-fill-row"][data-id="kazokuKibou"] input').check(); await page.waitForTimeout(200);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/kk_src_tk.png` });
  await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(400);
  R((await fieldOf(page, '^家族の希望')) === '検査 家族の希望 改' && (await fieldOf(page, '^利用者本人の希望')) === hk, 'K チェックした欄だけ 置きかわる', [await fieldOf(page, '^家族の希望')]);
  R((await page.getByTestId('kk-from-tk').count()) === 0, 'K 入れたあとは ボタンが消える(入れなかった欄も 見たことになる)');
  await page.locator('button', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
  { const d = await ld(page); const r = (d.kinouKeikakuRecords || []).find(x => x.patientId === pid); R(!!r && r.honninKibou === hk && r.kazokuKibou === '検査 家族の希望 改' && /^膝の痛みに注意／/.test(r.ryuiPoint || ''), 'K 保存: 入れたとおりに残る', r && [r.kazokuKibou, r.ryuiPoint]); }
  await ctx.close(); }
// ───── T 通所介護計画書
{ const { ctx, page } = await newPage(); const ids = await prep(page); const pid = ids[1];
  await go(page, 'tsusho_keikaku', pid); await start(page);
  dialogs.length = 0; await page.getByTestId('tk-from-kk').click(); await page.waitForTimeout(500);
  const k1 = await rowIds(page, 'tk');
  R(dialogs.length === 0 && (await page.getByTestId('tk-fill').count()) === 1 && k1.includes('kk:longGoal') && k1.includes('kk:shortGoal') && k1.includes('kk:svc'), 'T 個別機能訓練計画書から: 小窓で 入れる欄を見せる', k1);
  await page.getByTestId('tk-fill-ok').click(); await page.waitForTimeout(500);
  { const g = await page.locator('[data-tk-sec="goal"] textarea').evaluateAll(els => els.map(e => e.value)); const sv = await page.locator('[data-tk-sec="svc"] textarea').evaluateAll(els => els.map(e => e.value));
    R(g[0] === '検査の長期' && g[1] === '検査の機能／検査の活動' && sv[0] === '検査の立ち上がり練習', 'T 目標と ① に入る', [g, sv[0]]); }
  const h0 = await fieldOf(page, '^(ご)?本人の希望|^利用者本人の希望');
  dialogs.length = 0; await page.getByTestId('tk-from-ky').click(); await page.waitForTimeout(500);
  R(dialogs.length === 0 && JSON.stringify(await rowIds(page, 'tk')) === '["ky:honninKibou"]' && /してみたい：/.test(await tx(page, 'tk-fill-text')), 'T 興味・関心から: 小窓で 足す文を見せる', [await rowIds(page, 'tk'), dialogs]);
  R(!h0 || (/下に書き足します/.test(await tx(page, 'tk-fill-tag')) && (await tx(page, 'tk-fill-pre')).includes(h0.replace(/[\s　]+/g, ''))), 'T 入っている文があれば「下に書き足します」', h0);
  await page.getByTestId('tk-fill-ok').click(); await page.waitForTimeout(500);
  { const d0 = await page.evaluate(() => [...document.querySelectorAll('textarea')].map(t => t.value).find(v => /してみたい：/.test(v)) || '');
    R(!!d0 && (h0 ? d0.startsWith(h0 + '\n') : true) && linesOf(d0, 39) <= 4, 'T 本人の希望に 欄に収まる形で 足される(入っている文は残る)', [d0, linesOf(d0, 39)]); }
  R((await page.getByTestId('tk-from-ky').count()) === 0 && (await page.getByTestId('tk-fill').count()) === 0, 'T 入れたあとは ボタンが出ない(重ねない)'); // ★ trial862
  await ctx.close(); }
// ───── S スマホの幅
{ const { ctx, page } = await newPage({ width: 390, height: 844 }); const ids = await prep(page); await go(page, 'kinou_keikaku', ids[0]); await start(page);
  await page.getByTestId('kk-from-ky').click(); await page.waitForTimeout(500);
  const box = await page.locator('[data-testid="kk-fill"] > div').boundingBox();
  R(!!box && box.x >= 0 && box.x + box.width <= 391 && box.y >= 0 && box.y + box.height <= 845, 'S スマホで 小窓は 画面に収まる', box && [Math.round(box.x), Math.round(box.width), Math.round(box.height)]);
  await ctx.close(); }
console.log(`\n=== 結果: OK ${ok} / NG ${ng} ===`); if (dialogs.length) console.log('dialogs', dialogs.slice(0, 6).map(x => x.slice(0, 60)));
await b.close(); process.exit(ng ? 1 : 0);
