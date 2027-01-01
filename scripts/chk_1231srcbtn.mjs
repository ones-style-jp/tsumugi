// 2026-12-31 trial862(本部「取り込むボタンが ずっとあると 曖昧。まだ取り込まれていない / 変わっている ときだけ出す。押すと どこを変えるかが出る」)
//   K 個別機能訓練計画書 / T 通所介護計画書 / S スマホ: ボタンは 入れるものがあるときだけ・欄の数と名前・「入れずに 知らせを消す」・元が変わると また出る・「もう一度出す」
//   実行: node chk/chk_1231srcbtn.mjs [port]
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
  const cnt = (t) => page.getByTestId(t).count();
  R((await cnt('kk-src-head')) === 1 && (await cnt('kk-from-sk')) === 1 && (await cnt('kk-from-ky')) === 1, 'K 新しく作る: まだ入れていない様式(生活機能チェック・興味・関心)のボタンが出る');
  R((await cnt('kk-import-fs')) === 0 && (await cnt('kk-from-tk')) === 0, 'K 作るときに もう入った様式(フェイスシート・通所介護計画書)のボタンは 出ない', [await cnt('kk-import-fs'), await cnt('kk-from-tk')]);
  { const t = await tx(page, 'kk-from-sk'); R(/生活機能チェック（令和8年12月1日）から1欄/.test(t) && /まだ入っていません/.test(t) && /留意事項/.test(t), 'K ボタンに 欄の数・「まだ入っていません」・欄の名前', t); }
  { const t = await tx(page, 'kk-from-ky'); R(/から2欄/.test(t) && /希望/.test(t) && /社会参加/.test(t), 'K 興味・関心は 2 欄(本人の希望・社会参加)', t); }
  R((await page.getByTestId('kk-from-sk').getAttribute('data-state')) === 'new', 'K 印は new');
  { const bx = await page.getByTestId('kk-from-sk').boundingBox(); R(!!bx && bx.height >= 44, 'K ボタンの高さは 44px 以上', bx && Math.round(bx.height)); }
  // 入れずに 知らせを消す
  const ry0 = await fieldOf(page, '^機能訓練実施上の留意事項');
  await page.getByTestId('kk-from-sk').click(); await page.waitForTimeout(400);
  R((await cnt('kk-fill-skip')) === 1 && /入れずに知らせを消す/.test(await tx(page, 'kk-fill-skip')), 'K 小窓に「入れずに 知らせを消す」');
  await page.getByTestId('kk-fill-cancel').click(); await page.waitForTimeout(300);
  R((await cnt('kk-from-sk')) === 1, 'K 「やめる」では ボタンは残る');
  await page.getByTestId('kk-from-sk').click(); await page.waitForTimeout(400); await page.getByTestId('kk-fill-skip').click(); await page.waitForTimeout(400);
  R((await cnt('kk-from-sk')) === 0 && (await cnt('kk-fill')) === 0 && (await fieldOf(page, '^機能訓練実施上の留意事項')) === ry0, 'K 「入れずに 知らせを消す」で ボタンが消える・欄は変わらない');
  R(/もう一度出す（1件）/.test(await tx(page, 'kk-src-reset')), 'K 「取り込みの知らせを もう一度出す（1 件）」が出る', await tx(page, 'kk-src-reset'));
  // 興味・関心: 1 欄だけ入れる → 入れなかった欄も 見たことになる
  await page.getByTestId('kk-from-ky').click(); await page.waitForTimeout(400);
  await page.locator('[data-testid="kk-fill-row"][data-id="shakaiSanka"] input').uncheck(); await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(400);
  R((await cnt('kk-from-ky')) === 0 && (await cnt('kk-src-head')) === 0, 'K チェックを外した欄も 見たことになり、入れるものが無くなると 見出しも消える');
  R(/もう一度出す（2件）/.test(await tx(page, 'kk-src-reset')), 'K 消した知らせは 2 件(入れた欄は 数えない)', await tx(page, 'kk-src-reset'));
  // 保存しても 覚えている
  await page.locator('button', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
  const rec = ((await ld(page)).kinouKeikakuRecords || []).find(x => x.patientId === pid);
  R(!!rec && rec._srcSeen && ['ky:honninKibou', 'ky:shakaiSanka', 'sk:ryuiPoint', 'tk:kazokuKibou'].every(k => k in rec._srcSeen), 'K 保存: 見た印(_srcSeen)が 計画書に残る(通所介護計画書の 今の文も控える)', rec && Object.keys(rec._srcSeen));
  // 元の様式が変わったら また出る(内容が変わっています)
  await setField(page, '^家族の希望', '書きかえた');
  R((await cnt('kk-from-tk')) === 0, 'K 職員が書き直しただけでは「通所介護計画書から」は出ない');
  await page.locator('button', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
  await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const s = d.seikatsuKinouRecords.find(x => x.patientId === pid); s.shinshin = { ...s.shinshin, 嚥下障害: 'あり' };
    const t = d.tsushoKeikakuRecords.find(x => x.patientId === pid); t.kazokuKibou = '検査 家族の希望 改'; localStorage.setItem(K, JSON.stringify(d)); }, [K, pid]);
  await go(page, 'kinou_keikaku', pid); { const ed = page.locator('button:visible', { hasText: /^(続きを入力|編集|編集する)$/ }).first(); if ((await page.getByTestId('kk-src-box').count()) === 0 && (await page.locator('[data-kk-edit]').count()) === 0) { await ed.click().catch(() => {}); await page.waitForTimeout(1200); } }
  R((await cnt('kk-from-sk')) === 1 && (await page.getByTestId('kk-from-sk').getAttribute('data-state')) === 'chg' && /内容が変わっています/.test(await tx(page, 'kk-from-sk')), 'K 生活機能チェックを直すと ボタンが また出る(内容が変わっています)', [await cnt('kk-from-sk'), await tx(page, 'kk-from-sk')]);
  R((await cnt('kk-from-ky')) === 0, 'K 変わっていない様式(興味・関心)は 出ない');
  { const t = await tx(page, 'kk-from-tk'); R((await cnt('kk-from-tk')) === 1 && (await page.getByTestId('kk-from-tk').getAttribute('data-state')) === 'chg' && /から1欄/.test(t) && /家族の希望/.test(t), 'K 通所介護計画書が変わると ボタンが出る(変わった 1 欄だけ)', t); }
  await page.getByTestId('kk-from-tk').click(); await page.waitForTimeout(400); await page.getByTestId('kk-fill-skip').click(); await page.waitForTimeout(400);
  R((await cnt('kk-from-tk')) === 0 && (await fieldOf(page, '^家族の希望')) === '書きかえた', 'K 「入れずに 知らせを消す」で 消える(書いた文は そのまま)');
  // もう一度出す
  await page.getByTestId('kk-src-reset').click(); await page.waitForTimeout(400);
  R((await cnt('kk-from-tk')) === 1 && (await cnt('kk-from-ky')) === 1 && (await cnt('kk-src-reset')) === 0, 'K 「もう一度出す」で 消した知らせが 全部戻る', [await cnt('kk-from-tk'), await cnt('kk-from-ky')]);
  await ctx.close(); }
// ───── T 通所介護計画書
{ const { ctx, page } = await newPage(); const ids = await prep(page); const pid = ids[1];
  await go(page, 'tsusho_keikaku', pid); await start(page);
  const cnt = (t) => page.getByTestId(t).count();
  R((await cnt('tk-src-head')) === 1 && (await cnt('tk-from-kk')) === 1 && (await cnt('tk-from-ky')) === 1, 'T 新しく作る: 個別機能訓練計画書・興味・関心のボタンが出る');
  R((await cnt('tk-import-asmt')) === 0 && (await cnt('tk-import-all')) === 0, 'T アセスメントの無い方: アセスメントのボタンと 一括は 出ない', [await cnt('tk-import-asmt'), await cnt('tk-import-all'), await cnt('tk-import-fs')]);
  { const t = await tx(page, 'tk-from-kk'); R(/個別機能訓練計画書（令和8年9月1日）から\d欄/.test(t) && /長期目標/.test(t) && /ほか\d欄/.test(t), 'T ボタンに 欄の数と 欄の名前(3 つまで・あとは ほか N 欄)', t); }
  R((await cnt('tk-import-fs2')) === ((await cnt('tk-import-fs')) ? 1 : 0), 'T 基本情報の「フェイスシートから」も 入れるものがあるときだけ', [await cnt('tk-import-fs2'), await cnt('tk-import-fs')]);
  await page.getByTestId('tk-from-kk').click(); await page.waitForTimeout(400); await page.getByTestId('tk-fill-ok').click(); await page.waitForTimeout(500);
  R((await cnt('tk-from-kk')) === 0, 'T 入れたあとは ボタンが消える');
  await page.getByTestId('tk-from-ky').click(); await page.waitForTimeout(400); await page.getByTestId('tk-fill-skip').click(); await page.waitForTimeout(400);
  R((await cnt('tk-from-ky')) === 0 && (await cnt('tk-src-head')) === 0 && /もう一度出す/.test(await tx(page, 'tk-src-reset')), 'T 「入れずに 知らせを消す」で 消える・「もう一度出す」が残る', await tx(page, 'tk-src-reset'));
  await page.locator('button', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
  { const r = ((await ld(page)).tsushoKeikakuRecords || []).find(x => x.patientId === pid && x._srcSeen); R(!!r && !!r._srcSeen['ky:honninKibou'], 'T 保存: 見た印が残る', r && Object.keys(r._srcSeen)); }
  await page.getByTestId('tk-src-reset').click(); await page.waitForTimeout(400);
  R((await cnt('tk-from-ky')) === 1, 'T 「もう一度出す」で 戻る');
  await ctx.close(); }
// ───── S スマホの幅
{ const { ctx, page } = await newPage({ width: 390, height: 844 }); const ids = await prep(page); await go(page, 'kinou_keikaku', ids[0]); await start(page);
  const bx = await page.getByTestId('kk-src-box').boundingBox(); const b1 = await page.getByTestId('kk-from-ky').boundingBox();
  R(!!bx && !!b1 && b1.x >= bx.x && b1.x + b1.width <= bx.x + bx.width + 1 && bx.x + bx.width <= 391, 'S スマホで ボタンが 枠からはみ出さない', b1 && [Math.round(b1.x), Math.round(b1.width)]);
  await page.getByTestId('kk-from-ky').click(); await page.waitForTimeout(500);
  const sk = await page.getByTestId('kk-fill-skip').boundingBox(); const okb = await page.getByTestId('kk-fill-ok').boundingBox();
  R(!!sk && !!okb && sk.x >= 0 && okb.x + okb.width <= 391 && sk.height >= 44, 'S スマホで 小窓の 3 つのボタンが 画面に収まる', sk && okb && [Math.round(sk.x), Math.round(okb.x + okb.width)]);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/srcbtn_phone.png` });
  await ctx.close(); }
// ───── P 画面の写真(広い画面)
if (process.env.SHOT_DIR) { const { ctx, page } = await newPage(); const ids = await prep(page); await go(page, 'kinou_keikaku', ids[0]); await start(page);
  await page.getByTestId('kk-src-box').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT_DIR}/srcbtn_kk.png` });
  await go(page, 'tsusho_keikaku', ids[1]); await start(page); await page.getByTestId('tk-src-box').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT_DIR}/srcbtn_tk.png` }); await ctx.close(); }
console.log(`\n=== 結果: OK ${ok} / NG ${ng} ===`); if (dialogs.length) console.log('dialogs', dialogs.slice(0, 6).map(x => x.slice(0, 60)));
await b.close(); process.exit(ng ? 1 : 0);
