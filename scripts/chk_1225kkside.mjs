import { chromium } from 'playwright';
import { planSignHash, planSignNew } from '../src/lib/planSign.js';
import { kkNeedList } from '../src/lib/tkNeed.js';
const ESIGN = !process.argv.includes('--noesign'); // 画面での署名を出さない版(安定版)では 署名の印・札の確かめを飛ばす
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1500, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
// 2026-12-25(本部「他の計画書の箇所に取り掛かろう」): 個別機能訓練計画書(3-3)にも 広い画面の右の紙の見本(通所介護計画書と同じ・trial804)
//  ・広い画面は 右に いちばん新しい計画書の紙 → 行を押すと その計画書に・上の「ダウンロード」/ 行の「ダウンロード」は その計画書
//  ・狭い画面は 今までどおり(見本なし)・iPad 横(1180px)で はみ出さない・編集を開くと 見本は出さない
//  実行: node chk/chk_1225kkside.mjs --port 4175
const seed = () => page.evaluate(() => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  const p = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || '')))[0];
  const base = { patientId: p.id, programs: [], author: '見本 管理者', authorJob: '機能訓練指導員' };
  d.kinouKeikakuRecords = [...(d.kinouKeikakuRecords || []).filter(x => x.patientId !== p.id),
    { ...base, id: 'k1225a', createdAt: 1000, createdDate: '令和8年6月1日', shortKinou: '古い計画の短期目標', honninKibou: '古い希望' },
    { ...base, id: 'k1225b', createdAt: 2000, createdDate: '令和8年10月1日', prevDate: '令和8年6月1日', shortKinou: '新しい計画の短期目標', honninKibou: '歩きたい' }];
  localStorage.setItem(k, JSON.stringify(d)); return p.id; });
const P = await seed();
const rows = () => page.locator('[data-testid="kk-row"]');
const sideText = async () => page.evaluate(() => { const f = document.querySelector('[data-testid="plan-side-frame"]'); try { return f && f.contentDocument ? f.contentDocument.body.innerText : ''; } catch { return ''; } });
const posts = []; await page.route('**/api/pdf', async (route) => { let j = {}; try { j = JSON.parse(route.request().postData() || '{}'); } catch {} posts.push(j); await route.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF') }); });
const modalHas = async (t) => { const j = posts[posts.length - 1]; return !!(j && String(j.html || '').includes(t)); };
const closeModal = async () => { posts.length = 0; for (let i = 0; i < 6 && await page.getByTestId('pdf-job').count(); i++) { await page.getByTestId('pdf-job').locator('button', { hasText: /閉じる/ }).first().click({ timeout: 600 }).catch(() => {}); await page.waitForTimeout(300); } };
await nav('kinou_keikaku', P);
R((await rows().count()) === 2, 'A 計画書が 2 行', await rows().count());
R((await page.getByTestId('kk-split').getAttribute('data-on')) === '1' && (await page.getByTestId('plan-side').count()) === 1, 'A 広い画面(1500px)は 右にプレビュー');
await page.waitForTimeout(900);
R(/令和8年10月1日/.test(await page.getByTestId('plan-side-which').innerText()) && /最新/.test(await page.getByTestId('plan-side-which').innerText()) && (await sideText()).includes('新しい計画の短期目標') && (await sideText()).includes('個別機能訓練計画書'), 'A はじめは いちばん新しい計画書の紙', await page.getByTestId('plan-side-which').innerText());
R((await rows().nth(0).getAttribute('data-picked')) === '1' && (await rows().nth(1).getAttribute('data-picked')) === '0', 'A 出している計画書の行に 印');
const g0 = await page.evaluate(() => { const m = document.querySelector('[data-testid="kk-split-main"]').getBoundingClientRect(); const s = document.querySelector('[data-testid="kk-split-side"]').getBoundingClientRect(); const f = document.querySelector('[data-testid="plan-side-frame"]'); return { mainW: Math.round(m.width), sideW: Math.round(s.width), over: document.documentElement.scrollWidth - window.innerWidth, scale: f ? Number(f.getAttribute('data-scale')) : 0 }; });
R(g0.sideW >= 600 && g0.mainW >= 500 && g0.over <= 1 && g0.scale > 0.7, 'A 左右に 一覧と紙が並ぶ(横にはみ出さない)', g0);
await rows().nth(1).locator('div').first().click({ position: { x: 5, y: 5 } }); await page.waitForTimeout(900);
R((await rows().nth(1).getAttribute('data-picked')) === '1' && /令和8年6月1日/.test(await page.getByTestId('plan-side-which').innerText()) && !/最新/.test(await page.getByTestId('plan-side-which').innerText()) && (await sideText()).includes('古い計画の短期目標'), 'A 行を押すと その計画書の紙に切り替わる', await page.getByTestId('plan-side-which').innerText());
await page.locator('button:visible', { hasText: /^ダウンロード$/ }).first().click(); await page.waitForTimeout(1100);
R(await modalHas('古い計画の短期目標') && !(await modalHas('新しい計画の短期目標')), 'A 上の「ダウンロード」は 選んだ計画書');
await closeModal();
await rows().nth(0).getByTestId('kk-row-dl').click(); await page.waitForTimeout(1300);
R(await modalHas('新しい計画の短期目標') && !(await modalHas('古い計画の短期目標')), 'A 1 行目の「ダウンロード」= 1 行目の計画書');
await closeModal(); await page.waitForTimeout(400);
R((await rows().nth(1).getAttribute('data-picked')) === '1' && (await sideText()).includes('古い計画の短期目標'), 'A ダウンロードのあとも 選んでいた計画書のまま');
await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(600);
R((await page.getByTestId('kk-split').getAttribute('data-on')) === '0' && (await page.getByTestId('plan-side').count()) === 0 && (await page.getByTestId('kk-row-dl').count()) === 2, 'A 狭い画面(900px)は プレビューなし');
await page.setViewportSize({ width: 1180, height: 820 }); await page.waitForTimeout(700);
const g1 = await page.evaluate(() => ({ on: document.querySelector('[data-testid="kk-split"]').getAttribute('data-on'), over: document.documentElement.scrollWidth - window.innerWidth, rowOver: [...document.querySelectorAll('[data-testid="kk-row"]')].some(r => r.scrollWidth > r.clientWidth + 1) }));
R(g1.on === '1' && g1.over <= 1 && !g1.rowOver, 'A iPad 横(1180px)でも 並ぶ・はみ出さない', g1);
await page.setViewportSize({ width: 1500, height: 900 }); await page.waitForTimeout(500);
await rows().nth(0).locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(800);
R((await page.getByTestId('plan-side').count()) === 0 && (await page.getByTestId('kk-split').getAttribute('data-on')) === '0', 'A 編集の画面では 見本を出さない');
// ---- C 評価がまだ: いちばん新しい計画書が 作成から 3 か月の 30 日前を過ぎ、短期目標の達成度が空 → 行に「未評価（短期目標）」・押すと編集の達成度の所
const _old = new Date(); _old.setMonth(_old.getMonth() - 3); const _oldJp = `令和${_old.getFullYear() - 2018}年${_old.getMonth() + 1}月${_old.getDate()}日`;
await page.evaluate(([pid, dt]) => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k)); const r = (d.kinouKeikakuRecords || []).find(x => x.id === 'k1225b'); r.createdDate = dt; r.shortAchieve = ''; localStorage.setItem(k, JSON.stringify(d)); }, [P, _oldJp]);
await nav('kinou_keikaku', P);
R((await page.getByTestId('kk-row-eval').count()) === 1 && (await rows().nth(0).getByTestId('kk-row-eval').count()) === 1 && /未評価（短期目標）/.test(await page.getByTestId('kk-row-eval').innerText()), 'C いちばん新しい計画書の行に「未評価（短期目標）」', await page.getByTestId('kk-row-eval').innerText().catch(() => ''));
await page.getByTestId('kk-row-eval').click(); await page.waitForTimeout(900);
const _ach = page.getByTestId('kk-short-achieve');
R((await _ach.count()) === 1 && await _ach.isVisible(), 'C 押すと 編集の画面の 短期目標の達成度が見える所へ');
await _ach.selectOption('一部'); await page.waitForTimeout(200);
await page.locator('button:visible', { hasText: /^保存して閉じる$|^保存$/ }).first().click(); await page.waitForTimeout(1200);
R((await page.getByTestId('kk-row-eval').count()) === 0, 'C 達成度を入れて保存すると 印が消える');
// ---- D 未入力の印: 編集を開くと 上に「未入力 N か所」(lib と同じ数)・空の欄が薄いオレンジ・押すと空欄へ・入れると減る
await nav('kinou_keikaku', P);
const recB = (await data()).kinouKeikakuRecords.find(x => x.id === 'k1225b'); const needN = kkNeedList(recB, !ESIGN).length;
await rows().nth(0).locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(900);
const chip = page.getByTestId('kk-need-chip');
R(needN > 3 && (await chip.count()) === 1 && new RegExp(`未入力 ${needN}`).test(await chip.innerText()), 'D 上に「未入力 N か所」(数が決まりと同じ)', [needN, await chip.innerText().catch(() => '')]);
const byo = page.locator('label', { hasText: /^病名$/ }).first().locator('xpath=../..');
R((await byo.getAttribute('data-tsu-need')) === '1' && (await page.locator('[data-kk-edit] [data-tsu-need="1"]').count()) >= needN, 'D 空の欄に 印(病名ほか)');
const bg = await byo.locator('textarea').first().evaluate(el => getComputedStyle(el).backgroundColor);
R(bg === 'rgb(255, 247, 237)', 'D 空の欄は 薄いオレンジ', bg);
await chip.click(); await page.waitForTimeout(700);
R(await page.locator('[data-kk-edit] [data-tsu-need="1"]').first().evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }), 'D 押すと いちばん上の空欄が見える所へ');
await byo.locator('textarea').first().fill('変形性膝関節症'); await page.waitForTimeout(300);
R(new RegExp(`未入力 ${needN - 1}`).test(await chip.innerText()) && (await byo.getAttribute('data-tsu-need')) !== '1', 'D 入れると 1 つ減り 印が消える', await chip.innerText());
const sk = page.locator('label', { hasText: /^（活動）$/ }).nth(1).locator('xpath=../..');
R((await sk.getAttribute('data-tsu-need')) === '1', 'D 長期目標が 3 つとも空なら 印');
await sk.locator('textarea').first().fill('屋外を歩ける'); await page.waitForTimeout(300);
R((await page.locator('label', { hasText: /^（機能）$/ }).nth(1).locator('xpath=../..').getAttribute('data-tsu-need')) !== '1', 'D 長期目標を 1 つ入れると 3 つとも印が消える');
await page.locator('button:visible', { hasText: /^キャンセル$|^閉じる$|^戻る$/ }).first().click().catch(() => {}); await page.waitForTimeout(500);
// ---- B 運動器機能向上計画書(要支援・店舗の設定で「別に作る」)も 同じ見本 ----
const PU = await page.evaluate(() => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k));
  const p = d.patients.find(x => x.status === '利用中' && !x.endDate && /要支援|事業対象/.test(String(x.careLevel || ''))); if (!p) return null;
  d.systemSettings = d.systemSettings || {}; d.systemSettings.undoukiSeparate = true;
  const base = { patientId: p.id, months: [], menu: [] };
  d.undoukiRecords = [...(d.undoukiRecords || []).filter(x => x.patientId !== p.id),
    { ...base, id: 'u1225a', createdAt: 1000, createdDate: '令和8年6月1日', longGoal: '古い運動器の長期目標' },
    { ...base, id: 'u1225b', createdAt: 2000, createdDate: '令和8年10月1日', longGoal: '新しい運動器の長期目標' }];
  localStorage.setItem(k, JSON.stringify(d)); return p.id; });
R(!!PU, 'B 見本に要支援の方がいる');
await nav('undouki_keikaku', PU); await page.waitForTimeout(900);
const urows = () => page.locator('[data-testid="uk-row"]');
R((await urows().count()) === 2 && (await page.getByTestId('uk-split').getAttribute('data-on')) === '1' && (await page.getByTestId('plan-side').count()) === 1, 'B 広い画面は 右にプレビュー', await urows().count());
R(/最新/.test(await page.getByTestId('plan-side-which').innerText()) && (await sideText()).includes('新しい運動器の長期目標'), 'B はじめは いちばん新しい計画書の紙');
await urows().nth(1).locator('div').first().click({ position: { x: 5, y: 5 } }); await page.waitForTimeout(900);
R((await urows().nth(1).getAttribute('data-picked')) === '1' && (await sideText()).includes('古い運動器の長期目標'), 'B 行を押すと その計画書の紙に切り替わる');
await page.getByTestId('uk-print').click(); await page.waitForTimeout(1100);
R(await modalHas('古い運動器の長期目標') && !(await modalHas('新しい運動器の長期目標')), 'B 上の「ダウンロード」は 選んだ計画書');
await closeModal();
await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(600);
R((await page.getByTestId('uk-split').getAttribute('data-on')) === '0' && (await page.getByTestId('plan-side').count()) === 0, 'B 狭い画面は プレビューなし');
await page.setViewportSize({ width: 1500, height: 900 });
console.log(`結果: ok ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
