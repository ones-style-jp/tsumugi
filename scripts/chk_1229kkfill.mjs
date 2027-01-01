// 2026-12-29 trial857 本部(12/18)「フェイスシートから引っ張ると 病名の『令和8年から発症』などが そのまま載って、個別は文字数の制限を超える。一括反映の仕様を変えたい」
//   K 個別機能訓練計画書: 新しく作ると 病名は名前だけ・合併疾患(1 行の欄)は 入る形に(入らなかった分を知らせる)・「フェイスシートから空欄を補完」は 入れる前に 欄と文を見せる
//   T 通所介護計画書: 新しく作ると 欄に入る形に・「一括自動生成」は 入れる前に見せて選べる・個別機能訓練計画書の訓練の内容は ①〜⑤ の空いている行へ
//   実行: node chk/chk_1229kkfill.mjs [port]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 500) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const dialogs = []; const K = 'daycareAppData_v3';
const newPage = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ld = (page) => page.evaluate((K) => JSON.parse(localStorage.getItem(K)), K);

const tx = async (page, tid) => ((await page.getByTestId(tid).first().innerText().catch(() => '')) || '').replace(/[\s　]+/g, '');
const KIOU = '高血圧（令和8年から発症・内服中）、糖尿病（平成20年から）\n脳梗塞後遺症 令和5年発症\n変形性膝関節症\n骨粗鬆症\n腰部脊柱管狭窄症\n慢性心不全';
const NAMES = '高血圧、糖尿病、脳梗塞後遺症、変形性膝関節症、骨粗鬆症、腰部脊柱管狭窄症、慢性心不全';
const prep = (page) => page.evaluate(([K, KIOU]) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || ''))).slice(0, 2);
  ps.forEach(p => { p.kiou = KIOU; p.ryui = '検査の留意 1 行目\n検査の留意 2 行目\n検査の留意 3 行目\n検査の留意 4 行目';
    p.personalFile = p.personalFile || {}; p.personalFile.faceSheet = { ...(p.personalFile.faceSheet || {}), kiou: KIOU, medication: '降圧剤・血糖降下薬・抗血小板薬・利尿薬・骨粗鬆症の薬を朝と夕に服用', allergies: '検査のアレルギー', pickupNotes: '検査の送迎の注意',
      needs: '本人：検査の本人の希望\n家族：検査の家族の希望', lifeHistory: '検査の経緯', hobby: '園芸', adlLevel: 'J2', dementiaLevel: 'I' }; });
  const ids = ps.map(p => p.id);
  ['tsushoKeikakuRecords', 'kinouKeikakuRecords', 'undoukiRecords'].forEach(k => { d[k] = (d[k] || []).filter(r => !ids.includes(r.patientId)); });
  localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return ids; }, [K, KIOU]);
const start = async (page) => { const bl = page.getByTestId('kk-flow-blank'); if (await bl.count()) await bl.click(); else await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200); };
// 見出しの文字から その欄の textarea の値
const fieldOf = (page, re) => page.evaluate((src) => { const r = new RegExp(src); const lb = [...document.querySelectorAll('label')].find(l => r.test(l.textContent || '') && l.offsetParent); if (!lb) return null; let el = lb.parentElement; for (let i = 0; i < 4 && el; i++) { const ta = el.querySelector('textarea'); if (ta) return ta.value; el = el.parentElement; } return null; }, re);
const setField = async (page, re, v) => { const h = await page.evaluateHandle((src) => { const r = new RegExp(src); const lb = [...document.querySelectorAll('label')].find(l => r.test(l.textContent || '') && l.offsetParent); let el = lb && lb.parentElement; for (let i = 0; i < 4 && el; i++) { const ta = el.querySelector('textarea'); if (ta) return ta; el = el.parentElement; } return null; }, re); await h.asElement().fill(v); await page.waitForTimeout(250); };

// ───── K 個別機能訓練計画書
{ const { ctx, page } = await newPage(); const ids = await prep(page); const pid = ids[0];
  R(ids.length === 2, 'K 準備: 既往歴が長い方', ids.length);
  await go(page, 'kinou_keikaku', pid); await start(page);
  const by = await fieldOf(page, '^病名$'); const gp = await fieldOf(page, '^合併疾患');
  R(by === NAMES, 'K 新しく作ると 病名は 名前だけ(時期・かっこは入らない)', by);
  R(!!gp && !/\n/.test(gp) && gp.startsWith('病名：' + NAMES) && !/令和|平成/.test(gp), 'K 合併疾患(1 行の欄)は 1 行で 入る形に', gp);
  R((await page.getByTestId('kk-fit-note').count()) === 1 && /服薬/.test(await tx(page, 'kk-fit-note')) && (await page.locator('[data-testid="kk-fit-note-row"][data-key="gappei"]').count()) === 1, 'K 入らなかった分(服薬)を 上で知らせる', await tx(page, 'kk-fit-note'));
  R((await page.locator('[data-testid="kk-fit-note-row"][data-key="byomei"]').count()) === 0, 'K 病名は 名前だけにしただけなので 知らせない');
  { const ry = await fieldOf(page, '^機能訓練実施上の留意事項'); R(!!ry && !/\n/.test(ry), 'K 留意事項(1 行の欄)に 改行は入らない', ry); }
  R((await fieldOf(page, '^利用者本人の希望')) === '検査の本人の希望' && (await fieldOf(page, '^家族の希望')) === '検査の家族の希望', 'K 本人の希望・家族の希望は フェイスシートの見出しで分けて入る', [await fieldOf(page, '^利用者本人の希望'), await fieldOf(page, '^家族の希望')]);
  await page.getByTestId('kk-fit-note-close').click(); await page.waitForTimeout(300);
  R((await page.getByTestId('kk-fit-note').count()) === 0, 'K 知らせは 閉じられる');
  // 空にして「フェイスシートから空欄を補完」
  await setField(page, '^病名$', ''); await setField(page, '^合併疾患', ''); await setField(page, '^利用者本人の希望', '検査で直した希望');
  dialogs.length = 0; await page.getByTestId('kk-import-fs').click(); await page.waitForTimeout(500);
  const rows = page.getByTestId('kk-fill-row');
  R((await page.getByTestId('kk-fill').count()) === 1 && (await rows.count()) === 2 && dialogs.length === 0, 'K「フェイスシートから空欄を補完」は 小窓で 入れる欄を見せる(空の 2 欄)', [await rows.count(), dialogs]);
  R((await page.locator('[data-testid="kk-fill-row"][data-id="gappei"] [data-testid="kk-fill-cut"]').count()) === 1 && (await page.locator('[data-testid="kk-fill-row"][data-id="byomei"] [data-testid="kk-fill-cut"]').count()) === 0, 'K 短くして入れる欄には その知らせ');
  R(/本人の希望/.test(await tx(page, 'kk-fill-kept')), 'K 入力済みで違う欄は「そのまま」と出る', await tx(page, 'kk-fill-kept'));
  await page.locator('[data-testid="kk-fill-row"][data-id="byomei"] input').uncheck(); await page.waitForTimeout(200);
  R(/1欄に入れる/.test(await tx(page, 'kk-fill-ok')), 'K チェックを外すと 数が減る', await tx(page, 'kk-fill-ok'));
  await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(500);
  R((await fieldOf(page, '^病名$')) === '' && (await fieldOf(page, '^合併疾患')) === gp && (await fieldOf(page, '^利用者本人の希望')) === '検査で直した希望', 'K チェックした欄だけ入る・入力済みは 変わらない', [await fieldOf(page, '^病名$'), await fieldOf(page, '^利用者本人の希望')]);
  // ★ trial862: チェックを外して入れた欄は「入れない」と決めたもの → ボタンは消える。「もう一度出す」で戻る
  R((await page.getByTestId('kk-import-fs').count()) === 0 && /もう一度出す（1件）/.test(await tx(page, 'kk-src-reset')), 'K チェックを外した欄は 見たことになり ボタンが消える(「もう一度出す（1 件）」)', await tx(page, 'kk-src-reset'));
  await page.getByTestId('kk-src-reset').click(); await page.waitForTimeout(400);
  await page.getByTestId('kk-import-fs').click(); await page.waitForTimeout(400);
  R((await page.getByTestId('kk-fill-row').count()) === 1, 'K もう一度押すと 残りの 1 欄');
  await page.getByTestId('kk-fill-cancel').click(); await page.waitForTimeout(300);
  R((await page.getByTestId('kk-fill').count()) === 0 && (await fieldOf(page, '^病名$')) === '', 'K やめる で 何も入らない');
  await page.getByTestId('kk-import-fs').click(); await page.waitForTimeout(300); await page.getByTestId('kk-fill-ok').click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
  { const d = await ld(page); const r = (d.kinouKeikakuRecords || []).find(x => x.patientId === pid);
    R(!!r && r.byomei === NAMES && r.gappei === gp && r._fitNotes === undefined, 'K 保存: 病名と合併疾患は 入れたとおり・知らせは 保存に残らない', r && [r.byomei, r._fitNotes]); }
  await ctx.close(); }
// ───── T 通所介護計画書
{ const { ctx, page } = await newPage(); const ids = await prep(page); const pid = ids[1];
  await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K));
    d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).concat([{ id: 'kk_chk_fill', patientId: pid, createdDate: '令和8年9月1日', createdAt: 5, _savedAt: '2026-09-01T00:00:00.000Z', honninKibou: '検査の個別の希望', shortKinou: '検査の機能', shortKatsudo: '検査の活動', longKinou: '検査の長期',
      programs: [{ content: '検査の立ち上がり練習' }, { content: '検査の歩行練習' }] }]); localStorage.setItem(K, JSON.stringify(d)); }, [K, pid]);
  await go(page, 'tsusho_keikaku', pid); await start(page);
  const kj = await fieldOf(page, '^健康状態'); const ir = await fieldOf(page, '^ケアの上での医学的リスク');
  R(!!kj && kj.split('\n').length <= 4 && /^病名：/.test(kj) && !/令和|平成/.test(kj) && /服薬：/.test(kj), 'T 新しく作ると 健康状態は 欄に入る形(病名は名前だけ・服薬も残る)', kj);
  R(!!ir && ir.split('\n').length <= 4 && /検査の留意 1 行目/.test(ir), 'T 留意事項は 4 行まで', ir);
  R((await page.getByTestId('tk-fit-note').count()) === 1 && (await page.locator('[data-testid="tk-fit-note-row"][data-key="iryoRisk"]').count()) === 1 && /アレルギー|送迎/.test(await tx(page, 'tk-fit-note')) && (await page.locator('[data-testid="tk-fit-note-row"][data-key="kenkoJotai"]').count()) === 0, 'T 入らなかった分(留意事項の後ろの行)を知らせる・健康状態は 知らせない', await tx(page, 'tk-fit-note'));
  // 一括自動生成
  await setField(page, '^健康状態', '');
  dialogs.length = 0; await page.getByTestId('tk-import-all').click(); await page.waitForTimeout(600);
  const ids2 = await page.getByTestId('tk-fill-row').evaluateAll(els => els.map(e => e.getAttribute('data-id')));
  R(dialogs.length === 0 && ids2.includes('fs:kenkoJotai') && ids2.includes('kk:shortGoal') && ids2.includes('kk:longGoal') && ids2.includes('kk:svc') && !ids2.includes('kk:honninKibou') && !ids2.includes('fs:honninKibou'), 'T 一括自動生成は 小窓で 入れる欄を見せる(空の欄だけ・フェイスシート + 個別機能訓練計画書)', ids2);
  R(/検査の立ち上がり練習/.test(await page.locator('[data-testid="tk-fill-row"][data-id="kk:svc"]').innerText()), 'T 訓練の内容が ①〜⑤ の空いている行に入ると出る');
  await page.locator('[data-testid="tk-fill-row"][data-id="kk:longGoal"] input').uncheck(); await page.waitForTimeout(200);
  await page.getByTestId('tk-fill-ok').click(); await page.waitForTimeout(600);
  R((await fieldOf(page, '^健康状態')) === kj, 'T 健康状態が 入る', await fieldOf(page, '^健康状態'));
  { const g = await page.locator('[data-tk-sec="goal"] textarea').evaluateAll(els => els.map(e => e.value)); R(g[0] === '' && g[1] === '検査の機能／検査の活動', 'T 短期目標だけ入る(長期は チェックを外した)', g); }
  { const sv = await page.locator('[data-tk-sec="svc"] textarea').evaluateAll(els => els.map(e => e.value)); R(sv[0] === '検査の立ち上がり練習' && sv[1] === '検査の歩行練習' && sv[2] === '', 'T ①② に 訓練の内容が入る(前は 入らなかった)', sv.slice(0, 3)); }
  // もう 1 つの「フェイスシートから空欄を補完」も 小窓
  R((await page.getByTestId('tk-import-fs').count()) === 0 && (await page.getByTestId('tk-import-fs2').count()) === 0, 'T 入れる空欄が無いときは フェイスシートのボタンは 出ない'); // ★ trial862
  await setField(page, '^健康状態', ''); await page.getByTestId('tk-import-fs2').click(); await page.waitForTimeout(400);
  R((await page.locator('[data-testid="tk-fill-row"][data-id="fs:kenkoJotai"]').count()) === 1, 'T 基本情報の横の「フェイスシートから空欄を補完」も 同じ小窓');
  await page.getByTestId('tk-fill-x').click(); await page.waitForTimeout(300);
  await page.locator('button', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
  { const d = await ld(page); const r = (d.tsushoKeikakuRecords || []).find(x => x.patientId === pid);
    R(!!r && r._fitNotes === undefined && r.services[0].content === '検査の立ち上がり練習' && r.shortGoal === '検査の機能／検査の活動' && !r.programs, 'T 保存: 知らせは残らない・①② と短期目標は 入れたとおり', r && [r._fitNotes, r.shortGoal]); }
  await ctx.close(); }
// スマホの幅
{ const b2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await b2.newPage(); page.on('dialog', d => d.accept());
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await prep(page); await go(page, 'kinou_keikaku', ids[0]); await start(page);
  await setField(page, '^病名$', ''); await setField(page, '^合併疾患', '');
  await page.getByTestId('kk-import-fs').click(); await page.waitForTimeout(500);
  const box = await page.locator('[data-testid="kk-fill"] > div').boundingBox();
  R(!!box && box.x >= 0 && box.x + box.width <= 391 && box.y >= 0 && box.y + box.height <= 845, 'S スマホで 小窓は 画面に収まる', box && [Math.round(box.x), Math.round(box.width), Math.round(box.height)]);
  const hs = await page.locator('[data-testid="kk-fill-ok"], [data-testid="kk-fill-cancel"]').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().height)));
  R(hs.every(h => h >= 44), 'S 小窓のボタンは 44px 以上', hs);
  await b2.close(); }
console.log(`\n=== 結果: OK ${ok} / NG ${ng} ===`); if (dialogs.length) console.log('dialogs', dialogs.slice(0, 6).map(x => x.slice(0, 60)));
await b.close(); process.exit(ng ? 1 : 0);
