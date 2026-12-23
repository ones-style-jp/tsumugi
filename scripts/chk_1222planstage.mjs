// 2026-12-22 trial802(ほかのソフト調べの案 ①「期限を段階で知らせる」の 1 段目): 作成予定の画面に 段階の札(期限切れ / 1 か月以内 / 2 か月以内 / 3 か月以内)
//   ・数は 名(未作成・一時保存中は 数えない)・押すと その段階の方だけ・もう 1 回押すと 今までの「直近」(30 日以内)へ・月のボタンを押すと 段階は外れる
//   ・行の右に 期日(M/D)・期限切れの色は オレンジ(赤は使わない)・選んだボタンは 緑(黒の塗りは使わない)
//   実行: node chk/chk_1222planstage.mjs --port 4175
import { chromium } from 'playwright';
const ESIGN = !process.argv.includes('--noesign'); // 画面での署名を出さない版(安定版)では 署名の印・札の確かめを飛ばす
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const seed = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate && /要介護/.test(String(p.careLevel || ''))).slice(0, 5); if (ps.length < 5) return null;
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const jp = (x) => `令和${x.getFullYear() - 2018}年${x.getMonth() + 1}月${x.getDate()}日`;
  // 作成日 + 6 か月 = 期日(目標の達成予定日なし)。月の終わりで日がずれないよう 期日は 28 日までに寄せる
  const mk = (k) => { const due = new Date(t0); due.setDate(due.getDate() + k); if (due.getDate() > 28) due.setDate(due.getDate() + 4); const c = new Date(due); c.setMonth(c.getMonth() - 6); return { due, c, left: Math.round((due - t0) / 86400000) }; };
  const plan = [-5, 10, 45, 75, 120].map(mk);
  d.tsushoKeikakuRecords = ps.map((p, i) => ({ id: `chk_ps_${i}`, patientId: p.id, createdDate: jp(plan[i].c), createdAt: Date.now() - i, shortGoal: '見本', draft: false }));
  d.deletedIds = d.deletedIds || {};
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
  return { names: ps.map(p => p.name), left: plan.map(x => x.left), md: plan.map(x => `${x.due.getMonth() + 1}/${x.due.getDate()}`), total: d.patients.length }; });
R(!!seed, '見本に 要介護の利用中の方が 5 名以上', seed && seed.left);
const go = async (view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
await go('keikaku_yotei');
const N = async (k) => Number(await page.getByTestId(`kk-stage-${k}`).getAttribute('data-n'));
const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="kk-yotei-item"]')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
const has = (L, nm) => L.some(t => t.startsWith(nm + ' ') || t.includes(nm));
R((await page.getByTestId('kk-stage-bar').count()) === 1, '段階の札が出ている');
R((await N('over')) === 1 && (await N('m1')) === 1 && (await N('m2')) === 1 && (await N('m3')) === 1, '人数: 期限切れ 1・1 か月以内 1・2 か月以内 1・3 か月以内 1(未作成の方は 数えない)', { over: await N('over'), m1: await N('m1'), m2: await N('m2'), m3: await N('m3') });
let L = await rows();
R(has(L, seed.names[0]) && has(L, seed.names[1]) && !has(L, seed.names[2]) && !has(L, seed.names[3]) && !has(L, seed.names[4]), 'はじめ(直近)は 今までどおり 30 日以内(期限切れ・1 か月以内の方と 未作成の方)', L.length);
R(L.some(t => /未作成/.test(t)), '未作成の方は 今までどおり 一覧に出る');
await page.getByTestId('kk-stage-m2').click(); await page.waitForTimeout(400); L = await rows();
R(L.length === 1 && has(L, seed.names[2]), '「2 か月以内」を押すと その方だけ', L);
R(L[0].includes(`あと${seed.left[2]}日`) && L[0].includes(`（${seed.md[2]}）`), '行の右に あと N 日(期日 M/D)', L[0]);
R((await page.getByTestId('kk-stage-m2').getAttribute('data-on')) === '1' && (await page.getByTestId('kk-stage-bar').getAttribute('data-stage')) === 'm2', '押した札に 印');
const bg = await page.getByTestId('kk-stage-m2').evaluate(e => getComputedStyle(e).backgroundColor);
R(bg === 'rgb(47, 122, 61)', '選んだ札は 緑', bg);
await page.getByTestId('kk-stage-m3').click(); await page.waitForTimeout(400); L = await rows();
R(L.length === 1 && has(L, seed.names[3]), '「3 か月以内」を押すと その方だけ', L);
await page.getByTestId('kk-stage-over').click(); await page.waitForTimeout(400); L = await rows();
R(L.length === 1 && has(L, seed.names[0]) && /日超過/.test(L[0]), '「期限切れ」を押すと その方だけ・N 日超過', L);
const red = await page.evaluate(() => [...document.querySelectorAll('main [class*="red-"], .tsu-ph-cards [class*="red-"], .tsu-kk-bar [class*="red-"]')].length);
R(red === 0, '期限切れの色に 赤を使っていない', red);
const blk = await page.evaluate(() => [...document.querySelectorAll('.tsu-kk-bar button')].filter(e => getComputedStyle(e).backgroundColor === 'rgb(30, 41, 59)').length);
R(blk === 0, '月のボタンに 黒の塗りを使っていない', blk);
await page.getByTestId('kk-stage-over').click(); await page.waitForTimeout(400); L = await rows();
R(has(L, seed.names[0]) && has(L, seed.names[1]) && !has(L, seed.names[2]) && (await page.getByTestId('kk-stage-bar').getAttribute('data-stage')) === '', 'もう 1 回押すと 今までの「直近」へ戻る', L.length);
await page.getByTestId('kk-stage-m1').click(); await page.waitForTimeout(300); L = await rows();
R(L.length === 1 && has(L, seed.names[1]) && !L.some(t => /未作成/.test(t)), '「1 か月以内」は 期日のある方だけ(未作成の方は 出さない)', L);
// 月のボタンを押すと 段階は外れる
const dueM = Number(seed.md[4].split('/')[0]);
await page.getByTestId('kk-yotei-month-pick').selectOption(String(dueM)); await page.waitForTimeout(400); L = await rows(); // ★ trial803: 月は 枠の中の「時期を選ぶ」
R((await page.getByTestId('kk-stage-bar').getAttribute('data-stage')) === '' && has(L, seed.names[4]), '「時期を選ぶ」で月を選ぶと 段階は外れ、その月の方が出る(3 か月より先の方も 月で見られる)', L.length);
await page.getByTestId('kk-yotei-near').click(); await page.waitForTimeout(300);
// 個別機能訓練の作成予定にも 札(対象が無ければ 0 名)
await go('kinou_yotei');
R((await page.getByTestId('kk-stage-bar').count()) === 1, '個別機能訓練計画書の作成予定にも 段階の札');
await page.getByTestId('kk-stage-m3').click(); await page.waitForTimeout(300);
const body = await page.locator('body').innerText();
R((await N('m3')) > 0 || /この段階の方は いません/.test(body), '対象の方がいない段階は「この段階の方は いません」');
// スマホの幅: 札は 44px 以上・はみ出さない
await page.setViewportSize({ width: 390, height: 800 }); await go('keikaku_yotei');
const ph = await page.evaluate(() => { const bar = document.querySelector('[data-testid="kk-stage-bar"]'); if (!bar) return null; const br = bar.getBoundingClientRect(); const bs = [...bar.querySelectorAll('button')].map(e => e.getBoundingClientRect()); return { minH: Math.min(...bs.map(r => r.height)), inside: bs.every(r => r.left >= br.left - 1 && r.right <= br.right + 1), over: document.documentElement.scrollWidth - window.innerWidth }; });
R(!!ph && ph.minH >= 44 && ph.inside && ph.over <= 1, 'スマホの幅: 札は 44px 以上・枠からはみ出さない', ph);
// 署名がまだ: 見本の 5 名の計画書は 署名も 同意日も無い → 5 名。1 名に 紙の同意日を入れると 4 名
if (ESIGN) {
await page.setViewportSize({ width: 1366, height: 900 }); await go('keikaku_yotei');
R(Number(await page.getByTestId('kk-stage-unsigned').getAttribute('data-n')) === 5, '「署名がまだ」= 計画書はあるが 署名も 紙の同意日も無い方の人数', await page.getByTestId('kk-stage-unsigned').getAttribute('data-n'));
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.tsushoKeikakuRecords.find(r => r.id === 'chk_ps_4').setsumeiDate = '令和8年10月1日'; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
await go('keikaku_yotei');
R(Number(await page.getByTestId('kk-stage-unsigned').getAttribute('data-n')) === 4, '紙の同意日が入っている方は「署名がまだ」に数えない', await page.getByTestId('kk-stage-unsigned').getAttribute('data-n'));
await page.getByTestId('kk-stage-unsigned').click(); await page.waitForTimeout(400); L = await rows();
R(L.length === 4 && L.every(t => /未署名/.test(t)) && !has(L, seed.names[4]), '「署名がまだ」を押すと その方だけ・行に「署名 まだ」', L.length);
} else { await page.setViewportSize({ width: 1366, height: 900 }); await go('keikaku_yotei'); R((await page.getByTestId('kk-stage-unsigned').count()) === 1 && /未署名/.test(await page.getByTestId('kk-stage-unsigned').innerText()), '署名を出さない版: 「未署名」の札は出る(説明・同意日で数える・trial813)'); }
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
