// 2026-12-29 trial856 本部(12/18)「計画書の見直しだと 新しい目標と行動も入力しないといけない。欄を増やして」
//   T 通所介護計画書: 見直して次を作ると 上に「見直しで直すところ」= 前回の評価(達成度・総括 → 前回の計画書へ)・目標と行動が 前回と同じか・目標の期間を 今回の期間に直す・①〜⑤ の評価の印は写さない
//   K 個別機能訓練計画書: 見直しの枠に 前回と同じかの行・前回の短期目標が「達成」なのに 同じままなら知らせる
//   実行: node chk/chk_1229kkreview.mjs [port]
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
const NOW = new Date(); NOW.setHours(0, 0, 0, 0);
const era = (d) => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`;
const addM = (d, n) => { const x = new Date(d); const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return x; };
const eomPrev = (d) => { const x = new Date(d); x.setDate(x.getDate() - 1); return new Date(x.getFullYear(), x.getMonth() + 1, 0); };
const EXP = { set: era(NOW), longDue: era(eomPrev(addM(NOW, 6))), shortDue: era(eomPrev(addM(NOW, 3))) };
const admin = (page) => page.evaluate(([K]) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || '')));
  localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return ps.slice(0, 3).map(p => p.id); }, [K]);
const SVC = (ev) => [{ from: '令和8年7月1日', to: '令和8年12月31日', content: '検査の体調の確認', jisshi: ev ? '実施' : '', tassei: ev ? '達成' : '', effect: ev ? '良好' : '' }, { from: '7月1日', to: '12月31日', content: '検査の下肢の運動', jisshi: ev ? '実施' : '', tassei: ev ? '一部' : '', effect: '' },
  { from: '', to: '', content: '', jisshi: '', tassei: '', effect: '' }, { from: '', to: '', content: '', jisshi: '', tassei: '', effect: '' }, { from: '', to: '', content: '', jisshi: '', tassei: '', effect: '' }];
const PREV = (pid) => ({ id: 'tk_chk_prev', patientId: pid, planType: 'kaigo', createdDate: '令和8年7月1日', createdAt: 5, _savedAt: '2026-07-01T00:00:00.000Z', author: '見本 管理者', authorJob: '管理者',
  longGoal: '検査の長期目標', longSetDate: '令和8年7月1日', longDueDate: '令和8年12月31日', longAchieve: '', shortGoal: '検査の短期目標', shortSetDate: '令和8年7月1日', shortDueDate: '令和8年9月30日', shortAchieve: '',
  keii: '検査の経緯', honninKibou: '検査の希望', kazokuKibou: '検査の家族の希望', kenkoJotai: '検査の健康状態', iryoRisk: '検査の留意事項', shakaiSanka: '検査の社会参加', kyotakuKankyo: '検査の居宅', services: SVC(true), flow: [{ time: '9:00', content: '検査' }] });
const seedTk = (page, pid, extra) => page.evaluate(([K, pid, prev, extra]) => { const d = JSON.parse(localStorage.getItem(K));
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => r.patientId !== pid).concat(prev ? [prev] : []).concat(extra || []); localStorage.setItem(K, JSON.stringify(d)); }, [K, pid, PREV(pid), extra || null]);

// ───── T 通所介護計画書の見直し
{ const { ctx, page } = await newPage(); const ids = await admin(page); const pid = ids[0];
  R(ids.length >= 2, 'T 準備: 要介護の方', ids.length);
  await seedTk(page, pid); await go(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
  R((await page.getByTestId('tk-review-guide').count()) === 1, 'T 見直して次を作ると 上に「見直しで直すところ」');
  R(/検査の長期目標/.test(await tx(page, 'tk-prev-text-longGoal')) && /検査の短期目標/.test(await tx(page, 'tk-prev-text-shortGoal')), 'T 前回の目標が 出ている');
  R((await page.getByTestId('tk-prev-none-longAchieve').count()) === 1 && (await page.getByTestId('tk-prev-none-shortAchieve').count()) === 1, 'T 前回の達成度が まだなら「未評価」');
  R((await page.getByTestId('tk-eval-fields').count()) === 0 && (await page.getByTestId('tk-review-evalleft').count()) === 0, 'T 新しい計画書に ①〜⑤ の評価の印は 写っていない(評価の欄は閉じている)', await page.getByTestId('tk-eval-fields').count());
  R((await page.getByTestId('tk-review-longGoal').getAttribute('data-same')) === '1' && (await page.getByTestId('tk-review-shortGoal').getAttribute('data-same')) === '1', 'T 目標は どちらも「前回と同じ」');
  R((await page.getByTestId('tk-review-svc').getAttribute('data-same')) === '2' && (await page.getByTestId('tk-review-svc').getAttribute('data-total')) === '2', 'T 行動は「2 行のうち 2 行が 前回と同じ」', await tx(page, 'tk-review-svc'));
  R((await page.getByTestId('tk-review-warn-shortGoal').count()) === 0, 'T 前回が未評価なら 注意は出ない');
  const pr = page.getByTestId('tk-review-period');
  R((await pr.getAttribute('data-stale')) === '1' && (await tx(page, 'tk-review-period-long')).includes((EXP.set + '〜' + EXP.longDue)) && (await tx(page, 'tk-review-period-short')).includes((EXP.set + '〜' + EXP.shortDue)), 'T 目標の期間が 前回のまま → 今回の案(作成日から・前回と同じ長さ・月末まで)', [await tx(page, 'tk-review-period-long'), EXP]);
  R(/2行/.test(await tx(page, 'tk-review-period-svc')), 'T ①〜⑤ の期間も 2 行 直すと出る', await tx(page, 'tk-review-period-svc'));
  await page.getByTestId('tk-review-period-fix').click(); await page.waitForTimeout(500);
  R((await page.getByTestId('tk-review-period').getAttribute('data-stale')) === '0' && (await page.getByTestId('tk-review-period-fix').count()) === 0, 'T「今回の期間に直す」で 直る(ボタンは消える)');
  // 前回の評価: 短期 = 達成 → 同じ文のまま なら注意
  await page.locator('[data-testid="tk-prev-shortAchieve"][data-v="達成"]').click(); await page.waitForTimeout(300);
  R((await page.getByTestId('tk-review-warn-shortGoal').count()) === 1 && (await page.getByTestId('tk-review-warn-longGoal').count()) === 0 && (await page.getByTestId('tk-prev-none-shortAchieve').count()) === 0, 'T 前回の短期を「達成」にすると 同じ文のままの短期目標に 注意が出る');
  await page.locator('[data-testid="tk-prev-longAchieve"][data-v="一部"]').click(); await page.waitForTimeout(200);
  const goalTa = page.locator('[data-tk-sec="goal"] textarea'); await goalTa.nth(1).fill('検査の新しい短期目標'); await page.waitForTimeout(400);
  R((await page.getByTestId('tk-review-shortGoal').getAttribute('data-same')) === '0' && (await page.getByTestId('tk-review-warn-shortGoal').count()) === 0 && /変えました/.test(await tx(page, 'tk-review-shortGoal')), 'T 短期目標を書きかえると「変えました」になり 注意が消える', await tx(page, 'tk-review-shortGoal'));
  await page.locator('[data-testid="tk-prev-soukatsu"] textarea').fill('検査の総括'); await page.waitForTimeout(200);
  // 欄へ移る
  await page.getByTestId('tk-review-go-svc').click(); await page.waitForTimeout(900);
  { const bb = await page.locator('[data-tk-sec="svc"]').boundingBox(); R(!!bb && bb.y >= 0 && bb.y < 500, 'T「サービス提供内容（行動）」で その欄へ移る', bb && Math.round(bb.y)); }
  const svcTa = page.locator('[data-tk-sec="svc"] textarea'); await svcTa.nth(1).fill('検査の新しい行動'); await page.waitForTimeout(300);
  R((await page.getByTestId('tk-review-svc').getAttribute('data-same')) === '1', 'T 行動を 1 行 書きかえると「2 行のうち 1 行」', await tx(page, 'tk-review-svc'));
  await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  { const d = await ld(page); const L = (d.tsushoKeikakuRecords || []).filter(r => r.patientId === pid); const nw = L.find(r => r.id !== 'tk_chk_prev'); const pv = L.find(r => r.id === 'tk_chk_prev');
    R(!!nw && !nw.draft && nw.longSetDate === EXP.set && nw.longDueDate === EXP.longDue && nw.shortSetDate === EXP.set && nw.shortDueDate === EXP.shortDue, 'T 保存: 新しい計画書の 目標の期間は 今回の期間', nw && [nw.longSetDate, nw.longDueDate, nw.shortSetDate, nw.shortDueDate]);
    const md = (s) => s.replace(/^令和\d+年/, '');
    R(!!nw && nw.services[0].from === EXP.set && nw.services[0].to === EXP.longDue && nw.services[1].from === md(EXP.set) && nw.services[1].to === md(EXP.longDue), 'T 保存: ①② の期間も 今回の期間(書き方は その行のまま)', nw && nw.services.slice(0, 2).map(x => [x.from, x.to]));
    R(!!nw && nw.services.every(x => !x.jisshi && !x.tassei && !x.effect) && nw.shortGoal === '検査の新しい短期目標' && nw.longGoal === '検査の長期目標' && nw.services[1].content === '検査の新しい行動' && !nw.shortAchieve && !nw.longAchieve, 'T 保存: 新しい計画書に 評価は入っていない・目標と行動は 書いたとおり');
    R(!!pv && pv.shortAchieve === '達成' && pv.longAchieve === '一部' && pv.soukatsu === '検査の総括', 'T 保存: 前回の計画書に 達成度と総括が入る', pv && [pv.shortAchieve, pv.longAchieve, pv.soukatsu]);
    R(!!pv && pv.services[0].jisshi === '実施' && pv.services[0].tassei === '達成' && pv.longDueDate === '令和8年12月31日' && pv.services[0].from === '令和8年7月1日' && pv.shortGoal === '検査の短期目標', 'T 保存: 前回の計画書の ①〜⑤ の評価・期間・目標は そのまま'); }
  // 一時保存に 前回の評価の印が写っている(この版より前に写した分)
  await seedTk(page, pid, [{ ...PREV(pid), id: 'tk_chk_draft', draft: true, createdAt: 9, createdDate: era(NOW), prevDate: '令和8年7月1日' }]); await go(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
  R((await page.getByTestId('tk-review-evalleft').count()) === 1 && /2行/.test(await tx(page, 'tk-review-evalleft')) && (await page.getByTestId('tk-eval-fields').count()) > 0, 'T 前に写した一時保存には「前回の評価の印が写っています（2 行）」', await tx(page, 'tk-review-evalleft'));
  await page.getByTestId('tk-review-evalclear').click(); await page.waitForTimeout(400);
  R((await page.getByTestId('tk-review-evalleft').count()) === 0 && (await page.getByTestId('tk-eval-fields').count()) === 0, 'T「評価の印を消す」で 消える(評価の欄も閉じる)');
  // 前回が無い方には 出ない
  await seedTk(page, ids[1]); await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); d.tsushoKeikakuRecords = d.tsushoKeikakuRecords.filter(r => r.patientId !== pid); localStorage.setItem(K, JSON.stringify(d)); }, [K, ids[1]]);
  await go(page, 'tsusho_keikaku', ids[1]); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
  R((await page.locator('[data-tk-edit]').count()) === 1 && (await page.getByTestId('tk-review-guide').count()) === 0, 'T はじめての計画書には 出ない');
  // スマホの幅で はみ出さない
  await ctx.close(); }
{ const b2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await b2.newPage(); page.on('dialog', d => d.accept());
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await admin(page); await seedTk(page, ids[0]); await go(page, 'tsusho_keikaku', ids[0]);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
  const g = page.getByTestId('tk-review-guide'); const bb = await g.boundingBox().catch(() => null);
  const over = await g.evaluate(el => [...el.querySelectorAll('*')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1); }).length).catch(() => -1);
  R(!!bb && bb.x >= 0 && bb.x + bb.width <= 391 && over === 0, 'T スマホの幅でも 枠は はみ出さない', { bb: bb && [Math.round(bb.x), Math.round(bb.width)], over });
  // 押せる範囲(見えない広げた分 ::after も入れる)。この枠で足したボタンだけ(ⓘ の印・定型文のボタンは 全体の決まり)
  const hs = await g.locator('button[data-testid^="tk-prev-"], button[data-testid^="tk-review-"]').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); const a = getComputedStyle(e, '::after'); const ex = a && a.content !== 'none' && a.position === 'absolute' ? -2 * (parseFloat(a.top) || 0) : 0; return Math.round(r.height + ex); }));
  R(hs.length >= 9 && hs.every(h => h >= 40), 'T スマホで ボタンの押せる範囲は 40px 以上', hs);
  await b2.close(); }
// ───── K 個別機能訓練計画書の見直し
{ const { ctx, page } = await newPage(); const ids = await admin(page); const pid = ids[2] || ids[0];
  await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K));
    d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(r => r.patientId !== pid).concat([{ id: 'kk_chk_prev', patientId: pid, createdDate: '令和8年9月1日', createdAt: 5, _savedAt: '2026-09-01T00:00:00.000Z', author: '見本 管理者',
      shortKinou: '検査の機能', shortKatsudo: '検査の活動', shortSanka: '', longKinou: '検査の長期の機能', longKatsudo: '', longSanka: '', shortAchieve: '達成', longAchieve: '',
      programs: [{ content: '検査の立ち上がり', point: '', freqWeek: '2', time: '10分', person: '機能訓練指導員' }, { content: '検査の歩行', point: '', freqWeek: '2', time: '10分', person: '機能訓練指導員' }] }]);
    localStorage.setItem(K, JSON.stringify(d)); }, [K, pid]);
  await go(page, 'kinou_keikaku', pid); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
  R((await page.getByTestId('kk-review-guide').count()) === 1 && (await page.getByTestId('kk-review-same').count()) === 1, 'K 見直しの枠に 前回と同じかの行');
  R(/2つのうち2つが前回と同じ/.test(await tx(page, 'kk-review-same-short')) && /1つのうち1つが前回と同じ/.test(await tx(page, 'kk-review-same-long')) && /2行のうち2行が前回と同じ/.test(await tx(page, 'kk-review-same-prog')), 'K 短期 2 つ・長期 1 つ・訓練 2 行が 前回と同じ', [await tx(page, 'kk-review-same-short'), await tx(page, 'kk-review-same-long'), await tx(page, 'kk-review-same-prog')]);
  R(/達成/.test(await tx(page, 'kk-review-warn')) && /機能・活動/.test(await tx(page, 'kk-review-warn')), 'K 前回の短期目標が「達成」→ 同じままの目標(機能・活動)を知らせる', await tx(page, 'kk-review-warn'));
  await page.locator('[data-kk-sec="goal"] textarea').nth(0).fill('検査の新しい機能'); await page.waitForTimeout(400);
  R(/2つのうち1つが前回と同じ/.test(await tx(page, 'kk-review-same-short')) && /活動/.test(await tx(page, 'kk-review-warn')) && !/機能/.test((await tx(page, 'kk-review-warn')).replace(/個別機能/g, '')), 'K 機能を書きかえると 2 つのうち 1 つ・知らせは 活動だけ', [await tx(page, 'kk-review-same-short'), await tx(page, 'kk-review-warn')]);
  await page.locator('[data-kk-sec="goal"] textarea').nth(1).fill('検査の新しい活動'); await page.waitForTimeout(400);
  R((await page.getByTestId('kk-review-warn').count()) === 0, 'K どちらも書きかえると 知らせは消える');
  await ctx.close(); }
console.log(`\n=== 結果: OK ${ok} / NG ${ng} ===`); if (dialogs.length) console.log('dialogs', dialogs.slice(0, 6).map(x => x.slice(0, 60)));
await b.close(); process.exit(ng ? 1 : 0);
