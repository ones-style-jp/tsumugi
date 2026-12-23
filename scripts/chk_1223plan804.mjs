// 2026-12-23 trial804:
//  A 一覧: 計画書ごとに「ダウンロード」/ 広い画面は 右に 選んだ計画書のプレビュー(行を押すと切り替わる)・狭い画面は 今までどおり
//  B 評価がまだ: 目標の達成予定の 30 日前から 行に「評価 未入力」・作成予定に 札と印・達成度を入れると消える・署名は外れない
//  C 紙: 短い文は字が大きく(枠は変わらない・見切れない)・達成 / 一部 / 未達 が 1 行・署名欄の見出しが はみ出さない・共同作成者 3 名が 1 行
//  D 共同作成者は 3 名まで
//  実行: node chk/chk_1223plan804.mjs --port 4175
import { chromium } from 'playwright';
import { planSignHash, planSignNew } from '../src/lib/planSign.js';
const ESIGN = !process.argv.includes('--noesign'); // 画面での署名を出さない版(安定版)では 署名の印・札の確かめを飛ばす
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1500, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const now = new Date(); const RW = (y, m) => `令和${y - 2018}年${m}月`;
const thisYm = RW(now.getFullYear(), now.getMonth() + 1); const far = new Date(now.getFullYear(), now.getMonth() + 5, 1); const farYm = RW(far.getFullYear(), far.getMonth() + 1);
const seed = (extra) => page.evaluate(([thisYm, farYm, extra]) => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.diarySettings = d.diarySettings || {}; d.diarySettings.staff = [...(d.diarySettings.staff || []).filter(x => !String(x.id).startsWith('st_c')), { id: 'st_c1', name: '見本 一郎', role: '生活相談員' }, { id: 'st_c2', name: '見本 二郎', role: '機能訓練指導員' }, { id: 'st_c3', name: '見本 三郎', role: '介護職員' }, { id: 'st_c4', name: '見本 四郎', role: '看護職員' }, { id: 'st_c5', name: '見本 五郎', role: '介護職員' }];
  const p = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || '')))[0];
  const sv = Array.from({ length: 5 }, (_, i) => ({ from: '', to: '', content: i < 2 ? '歩行訓練を行う' : '', jisshi: '', tassei: '', effect: '' }));
  const base = { patientId: p.id, planType: 'kaigo', services: sv, flow: [], author: '見本 管理者', authorJob: '管理者' };
  d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id),
    { ...base, id: 'p804a', createdAt: 1000, createdDate: '令和8年6月1日', shortGoal: '古い計画の短期目標', longGoal: '古い計画の長期目標', shortDueDate: '令和8年9月', longDueDate: '令和8年12月', shortAchieve: '達成', longAchieve: '一部', keii: '古い経緯' },
    { ...base, id: 'p804b', createdAt: 2000, createdDate: '令和8年10月1日', prevDate: '令和8年6月1日', shortGoal: '新しい計画の短期目標', longGoal: '新しい計画の長期目標', shortDueDate: thisYm, longDueDate: farYm, keii: '新しい経緯', honninKibou: '歩きたい', kazokuKibou: '転ばないでほしい', ...(extra || {}) }];
  d.planSigns = (d.planSigns || []).filter(s => s.planId !== 'p804a' && s.planId !== 'p804b');
  localStorage.setItem(k, JSON.stringify(d)); return p.id; }, [thisYm, farYm, extra || null]);
const P = await seed();
const rows = () => page.locator('[data-testid="tk-row"]');
const sideText = async () => page.evaluate(() => { const f = document.querySelector('[data-testid="plan-side-frame"]'); try { return f && f.contentDocument ? f.contentDocument.body.innerText : ''; } catch { return ''; } });
// ダウンロード = /api/pdf に渡る紙。つかまえて 中身を見る(見本には サーバーが無い)
const posts = []; await page.route('**/api/pdf', async (route) => { let j = {}; try { j = JSON.parse(route.request().postData() || '{}'); } catch {} posts.push(j); await route.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF') }); });
const modalHas = async (t) => { const j = posts[posts.length - 1]; return !!(j && String(j.html || '').includes(t)); };
const closeModal = async () => { posts.length = 0; for (let i = 0; i < 6 && await page.getByTestId('pdf-job').count(); i++) { await page.getByTestId('pdf-job').locator('button', { hasText: /閉じる/ }).first().click({ timeout: 600 }).catch(() => {}); await page.waitForTimeout(300); } };
// ---- A 一覧 ----
await nav('tsusho_keikaku', P);
R((await rows().count()) === 2 && (await page.getByTestId('tk-row-dl').count()) === 2, 'A 計画書ごとに「ダウンロード」がある', [await rows().count(), await page.getByTestId('tk-row-dl').count()]);
R((await page.getByTestId('tk-split').getAttribute('data-on')) === '1' && (await page.getByTestId('plan-side').count()) === 1, 'A 広い画面(1500px)は 右にプレビュー');
await page.waitForTimeout(900);
R(/令和8年10月1日/.test(await page.getByTestId('plan-side-which').innerText()) && /最新/.test(await page.getByTestId('plan-side-which').innerText()) && (await sideText()).includes('新しい計画の短期目標'), 'A はじめは いちばん新しい計画書の紙が出る', (await page.getByTestId('plan-side-which').innerText()));
R((await rows().nth(0).getAttribute('data-picked')) === '1' && (await rows().nth(1).getAttribute('data-picked')) === '0', 'A 出している計画書の行に 印');
const g0 = await page.evaluate(() => { const m = document.querySelector('[data-testid="tk-split-main"]').getBoundingClientRect(); const s = document.querySelector('[data-testid="tk-split-side"]').getBoundingClientRect(); const f = document.querySelector('[data-testid="plan-side-frame"]'); return { mainW: Math.round(m.width), sideW: Math.round(s.width), right: Math.round(s.right), vw: window.innerWidth, over: document.documentElement.scrollWidth - window.innerWidth, scale: Number(f.getAttribute('data-scale')) }; });
R(g0.sideW >= 600 && g0.mainW >= 600 && g0.over <= 1 && g0.scale > 0.75, 'A 左右に 一覧と紙が並ぶ(横にはみ出さない)', g0);
await rows().nth(1).locator('div').first().click({ position: { x: 5, y: 5 } }); await page.waitForTimeout(900);
R((await rows().nth(1).getAttribute('data-picked')) === '1' && /令和8年6月1日/.test(await page.getByTestId('plan-side-which').innerText()) && !/最新/.test(await page.getByTestId('plan-side-which').innerText()) && (await sideText()).includes('古い計画の短期目標'), 'A 行を押すと その計画書の紙に切り替わる', await page.getByTestId('plan-side-which').innerText());
await page.locator('button:visible', { hasText: /^ダウンロード$/ }).first().click(); await page.waitForTimeout(900); // 上の帯
R(await modalHas('古い計画の短期目標') && !(await modalHas('新しい計画の短期目標')), 'A 上の「ダウンロード」は 選んだ計画書');
await closeModal();
await rows().nth(0).getByTestId('tk-row-dl').click(); await page.waitForTimeout(1100);
R(await modalHas('新しい計画の短期目標') && !(await modalHas('古い計画の短期目標')), 'A 1 行目の「ダウンロード」= 1 行目の計画書');
await closeModal();
await rows().nth(1).getByTestId('tk-row-dl').click(); await page.waitForTimeout(1100);
R(await modalHas('古い計画の短期目標') && !(await modalHas('新しい計画の短期目標')), 'A 2 行目の「ダウンロード」= 2 行目(前の)計画書');
await closeModal();
await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(600);
R((await page.getByTestId('tk-split').getAttribute('data-on')) === '0' && (await page.getByTestId('plan-side').count()) === 0 && (await page.getByTestId('tk-row-dl').count()) === 2, 'A 狭い画面(900px)は プレビューなし・行のダウンロードは ある');
await rows().nth(1).getByTestId('tk-row-dl').click(); await page.waitForTimeout(1100);
R(await modalHas('古い計画の短期目標'), 'A 狭い画面でも 2 行目の計画書をダウンロードできる');
await closeModal();
await page.setViewportSize({ width: 1180, height: 820 }); await page.waitForTimeout(700);
const g1 = await page.evaluate(() => ({ on: document.querySelector('[data-testid="tk-split"]').getAttribute('data-on'), over: document.documentElement.scrollWidth - window.innerWidth, rowOver: [...document.querySelectorAll('[data-testid="tk-row"]')].some(r => r.scrollWidth > r.clientWidth + 1) }));
R(g1.on === '1' && g1.over <= 1 && !g1.rowOver, 'A iPad 横(1180px)でも 並ぶ・はみ出さない', g1);
await page.setViewportSize({ width: 1500, height: 900 }); await page.waitForTimeout(500);
// ---- B 評価がまだ ----
R((await page.getByTestId('tk-row-eval').count()) === 1 && (await rows().nth(0).getByTestId('tk-row-eval').count()) === 1 && /評価 未入力（短期目標）/.test(await page.getByTestId('tk-row-eval').innerText()), 'B いちばん新しい計画書の行に「評価 未入力（短期目標）」', await page.getByTestId('tk-row-eval').innerText().catch(() => ''));
await nav('keikaku_yotei', null);
const n0 = Number(await page.getByTestId('kk-stage-eval').getAttribute('data-n'));
R(n0 >= 1, 'B 作成予定に「評価がまだ」の札(人数)', n0);
await page.getByTestId('kk-stage-eval').click(); await page.waitForTimeout(400);
const yr = await page.evaluate(() => [...document.querySelectorAll('[data-testid="kk-yotei-item"], [data-testid="kk-yotei-row"]')].map(e => !!e.querySelector('[data-testid="kk-yotei-eval"]')));
R(yr.length >= 1 && yr.every(Boolean), 'B 札を押すと 評価がまだの方だけ・行に「評価 未入力」の印', yr.length);
// 署名をもらった計画書に 評価を入れても 署名は外れない: 1 回 保存して形をそろえる → 署名を足す
await nav('tsusho_keikaku', P);
await rows().nth(0).locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(800);
await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
const rec1 = (await data()).tsushoKeikakuRecords.find(r => r.id === 'p804b');
const sg = planSignNew({ planId: 'p804b', kind: 'tsusho', patientId: P, signer: 'self', signerName: '見本', staffName: '見本 管理者', date: '2026-10-02', path: 'M10 10L60 60L120 20', hash: planSignHash(rec1), now: 5000 });
await page.evaluate((sg) => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k)); d.planSigns = [...(d.planSigns || []), sg]; localStorage.setItem(k, JSON.stringify(d)); }, sg);
await nav('tsusho_keikaku', P);
if (ESIGN) R((await rows().nth(0).getByTestId('plan-row-sign').getAttribute('data-st')) === 'signed', 'B (用意)署名済みの計画書');
await rows().nth(0).getByTestId('tk-row-eval').click(); await page.waitForTimeout(1000);
R((await page.getByTestId('tk-short-achieve').count()) === 1 && await page.getByTestId('tk-short-achieve').isVisible(), 'B「評価 未入力」を押すと 編集の画面の 達成度の所が開く');
await page.getByTestId('tk-short-achieve').locator('button', { hasText: /^一部$/ }).click(); await page.waitForTimeout(200);
await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
R((await page.getByTestId('tk-row-eval').count()) === 0, 'B 達成度を入れると「評価 未入力」は消える');
if (ESIGN) R((await rows().nth(0).getByTestId('plan-row-sign').getAttribute('data-st')) === 'signed', 'B 評価を入れても 署名は外れない(署名済みのまま)', await rows().nth(0).getByTestId('plan-row-sign').getAttribute('data-st'));
await nav('keikaku_yotei', null);
R(Number(await page.getByTestId('kk-stage-eval').getAttribute('data-n')) === n0 - 1, 'B 作成予定の「評価がまだ」の人数が 1 減る', [n0, await page.getByTestId('kk-stage-eval').getAttribute('data-n')]);
// ---- C 紙 ----
const sheet = async (extra) => { await seed(extra); await nav('tsusho_keikaku', P);
  const html = await page.evaluate(() => { const el = document.getElementById('tk-print-area'); return el ? el.innerHTML : ''; });
  return page.evaluate(async (html) => { const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:794px;background:#fff;z-index:99999;'; box.innerHTML = html; document.body.appendChild(box); await new Promise(r => setTimeout(r, 250));
    const root = box.firstElementChild; const kids = [...root.children].map(k => Math.round(k.getBoundingClientRect().height)); const q = (s) => box.querySelector(s); const fs = (s) => { const e = q(s); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; };
    const ach = [...q('[data-tk-ach]').querySelectorAll('span')].map(s => Math.round(s.getBoundingClientRect().top)); const lab = q('[data-tk-sign-lab]'); const co = q('[data-tk-coauth]'); const coTd = co ? co.closest('td') : null;
    const o = { kids, rootH: Math.round(root.getBoundingClientRect().height), up: box.querySelectorAll('[data-up]').length, fit: box.querySelectorAll('[data-fit]').length,
      keii: fs('[data-cap="keii"]'), honnin: fs('[data-cap="honninKibou"]'), kazoku: fs('[data-cap="kazokuKibou"]'), longG: fs('[data-cap="longGoal"]'), shortG: fs('[data-cap="shortGoal"]'), svc: fs('[data-cap="svcContent"]'), shakai: fs('[data-cap="shakaiSanka"]'),
      over: [...box.querySelectorAll('[data-cap]')].filter(td => td.scrollHeight > td.clientHeight + 2).map(td => td.getAttribute('data-cap')),
      achOneLine: ach.length === 3 && Math.max(...ach) - Math.min(...ach) <= 2, achFits: q('[data-tk-ach]').scrollWidth <= q('[data-tk-ach]').clientWidth + 1,
      labFits: lab.scrollWidth <= lab.clientWidth + 1, labText: lab.innerText.replace(/\s+/g, ''),
      co: co ? { fits: co.scrollWidth <= co.clientWidth + 1, h: Math.round(co.getBoundingClientRect().height), fs: parseFloat(getComputedStyle(co).fontSize), inTd: co.getBoundingClientRect().right <= coTd.getBoundingClientRect().right + 1 } : null };
    box.remove(); return o; }, html); };
const L = (n) => 'あ'.repeat(n);
const s0 = await sheet({ keii: '', honninKibou: '', kazokuKibou: '', shortGoal: '', longGoal: '' });            // 空
const s1 = await sheet({ coAuthors: '機能訓練指導員 見本 二郎／看護職員 見本 四郎／生活相談員 見本 一郎', shortAchieve: '一部' }); // 短い文
const s2 = await sheet({ keii: L(81 * 4), honninKibou: L(39 * 4), kazokuKibou: '短い', shortGoal: L(150), longGoal: L(150) }); // 枠いっぱい
const s3 = await sheet({ keii: L(600), honninKibou: L(300), shortGoal: L(260), longGoal: L(40) }); // 入りきらない
R(s1.up > 0 && s1.keii > 11 && s1.honnin > 11 && s1.longG > 11 && s1.svc > 11, 'C 短い文は 字が大きい(9px → 12px ほど)', { keii: s1.keii, honnin: s1.honnin, goal: s1.longG, svc: s1.svc });
R(s1.honnin === s1.kazoku && s1.longG === s1.shortG, 'C 並んだ欄(本人 / 家族の希望・長期 / 短期目標)は 同じ大きさ');
R(JSON.stringify(s1.kids) === JSON.stringify(s0.kids) && s1.rootH === s0.rootH && s1.over.length === 0, 'C 字を大きくしても 枠の高さは変わらない・見切れない', { over: s1.over });
R(s2.keii === 9 && s2.honnin === 9 && s2.kazoku === 9 && s2.longG === 9 && s2.fit === 0 && s2.over.length === 0 && JSON.stringify(s2.kids) === JSON.stringify(s0.kids), 'C 枠いっぱいの文は 今までどおり 9px(経緯 81 字 × 4 行・目標 50 字 × 3 行)', { keii: s2.keii, goal: s2.longG, fit: s2.fit, over: s2.over });
R(s3.fit > 0 && s3.keii < 9 && s3.shortG < 9 && s3.longG === 9 && s3.over.length === 0 && JSON.stringify(s3.kids) === JSON.stringify(s0.kids), 'C 入りきらない文は 小さくして入れる(枠は変わらない・片方が長い目標は そろえない)', { keii: s3.keii, shortG: s3.shortG, longG: s3.longG, over: s3.over });
R(s0.achOneLine && s0.achFits && s1.achOneLine && s1.achFits, 'C 目標達成度の「達成・一部・未達」が 横 1 行(丸を付けても)');
R(s1.labFits && s1.labText === '利用者（本人）署名', 'C 署名欄の見出し「利用者（本人）署名」が 枠からはみ出さない', s1.labText);
R(!!s1.co && s1.co.fits && s1.co.inTd && s1.co.h <= 14 && s1.co.fs >= 6, 'C 共同作成者 3 名が 1 行で入る', s1.co);
// ---- D 共同作成者は 3 名まで ----
await seed(); await nav('tsusho_keikaku', P);
await rows().nth(0).locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(800);
await page.getByTestId('tk-coauthors').locator('summary').click(); await page.waitForTimeout(200);
const boxes = page.getByTestId('tk-coauthors').locator('input[type=checkbox]'); const nb = await boxes.count();
for (let i = 0; i < 3; i++) { await boxes.nth(i).check(); await page.waitForTimeout(120); }
const st = await page.evaluate(() => { const bs = [...document.querySelectorAll('[data-testid="tk-coauthors"] input[type=checkbox]')]; return { on: bs.filter(x => x.checked).length, offDisabled: bs.filter(x => !x.checked).every(x => x.disabled), full: !!document.querySelector('[data-testid="tk-coauthors-full"]') }; });
R(nb >= 4 && st.on === 3 && st.offDisabled && st.full, 'D 3 名を選ぶと ほかは選べない・「3 名まで」と出る', { nb, ...st });
await boxes.nth(0).uncheck(); await page.waitForTimeout(150);
R(await page.evaluate(() => [...document.querySelectorAll('[data-testid="tk-coauthors"] input[type=checkbox]')].every(x => !x.disabled)), 'D 1 名を外すと また選べる');
await page.getByTestId('tk-coauthors-free').fill('甲／乙／丙／丁／戊'); await page.waitForTimeout(200);
R((await page.getByTestId('tk-coauthors-free').inputValue()) === '甲／乙／丙', 'D 直接入力も 3 名まで', await page.getByTestId('tk-coauthors-free').inputValue());
// ---- E 個別機能訓練計画書も 行ごとにダウンロード ----
await page.evaluate((P) => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k));
  d.kinouKeikakuRecords = [...(d.kinouKeikakuRecords || []).filter(x => x.patientId !== P),
    { id: 'k804a', patientId: P, createdAt: 1000, createdDate: '令和8年6月1日', shortKinou: '古い機能訓練の目標', author: '見本 管理者' },
    { id: 'k804b', patientId: P, createdAt: 2000, createdDate: '令和8年10月1日', shortKinou: '新しい機能訓練の目標', author: '見本 管理者' }];
  localStorage.setItem(k, JSON.stringify(d)); }, P);
await nav('kinou_keikaku', P); posts.length = 0;
const kr = page.locator('[data-testid="kk-row"]');
R((await kr.count()) === 2 && (await page.getByTestId('kk-row-dl').count()) === 2, 'E 個別機能訓練計画書の行にも「ダウンロード」', [await kr.count(), await page.getByTestId('kk-row-dl').count()]);
await kr.nth(1).getByTestId('kk-row-dl').click(); await page.waitForTimeout(1200);
R(await modalHas('古い機能訓練の目標') && !(await modalHas('新しい機能訓練の目標')), 'E 2 行目の「ダウンロード」= 前の計画書');
await closeModal();
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
