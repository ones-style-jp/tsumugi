// 2026-12-24 trial814:
//  A 通所介護計画書の入力の画面に「アセスメントシートから取り込む」: いちばん新しい回の 健康状態・社会との関わり・居住環境・家族等の状況・留意事項が 1 行ずつ入る
//    ・入っている文は残る(下に足す)・口腔「問題なし」は入れない・もう一度押しても 増えない・一時保存して 読み込み直しても残る
//  B アセスメントの無い方: 「（未入力）」と出て、押すと「まだありません」と聞く
//  C 一括自動生成に アセスメントシートも入る
//  D 色: 計画書の画面に 黒っぽい塗り・赤い字・紫のボタンが無い(一覧 / 入力の画面)
//  実行: node chk/chk_1224t814.mjs --port 4175 [--noesign]
import { chromium } from 'playwright';
const ESIGN = !process.argv.includes('--noesign');
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, l, x) => { if (c) { ok++; console.log('ok  ', l); } else { ng++; console.log('NG  ', l, x === undefined ? '' : JSON.stringify(x)); } };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));

const seed = await page.evaluate(() => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || ''))).slice(0, 3); const [A, B, C] = ps;
  const base = { planType: 'kaigo', services: [], flow: [], author: '見本 管理者', authorJob: '管理者', shortGoal: '短期の目標', longGoal: '長期の目標', createdAt: 1788220800000, createdDate: '令和8年9月1日', shortDueDate: '令和9年2月28日', longDueDate: '令和9年8月31日' };
  d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => !ps.some(p => p.id === x.patientId)),
    { ...base, id: 't814a', patientId: A.id, kenkoJotai: '病名：高血圧' },
    { ...base, id: 't814b', patientId: B.id },
    { ...base, id: 't814c', patientId: C.id }];
  const items = { health: { v: '注意が必要', note: '血圧が高め' }, shakai: { v: '少ない' }, kankyo: { v: '一部に課題', note: '玄関に段差' }, kazoku: { v: '日中独居' }, koukuu: { v: '問題なし' }, sonota: { note: '左の耳が遠い' }, adl: { v: '見守り' } };
  const asmt = (id) => ({ id, date: '2026-12-20', items, text: '', files: [], by: '見本 管理者', createdAt: '2026-12-20T01:00:00.000Z', updatedAt: '2026-12-20T01:00:00.000Z' });
  d.patients = d.patients.map(p => p.id === A.id ? { ...p, personalFile: { ...(p.personalFile || {}), assessments: [asmt('as814a')], assessment: asmt('as814a') } }
    : p.id === C.id ? { ...p, personalFile: { ...(p.personalFile || {}), assessments: [asmt('as814c')], assessment: asmt('as814c') } }
    : p.id === B.id ? { ...p, personalFile: { ...(p.personalFile || {}), assessments: [], assessment: null } } : p);
  localStorage.setItem(k, JSON.stringify(d)); return { A: A.id, B: B.id, C: C.id }; });
const dialogs = []; page.removeAllListeners('dialog'); let accept = true;
page.on('dialog', d => { dialogs.push(d.message()); (accept ? d.accept() : d.dismiss()).catch(() => {}); });
// 色の見分け: 半透明の帯は見ない・赤 = red-500〜700(オレンジは 青みが ほぼ無いので 入れない)
const odd = async () => page.locator('button:visible, label:visible, a:visible').evaluateAll(es => es.map(e => { const cs = getComputedStyle(e); const n = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const [r, g, b, a] = n(cs.backgroundColor); const [cr, cg, cb] = n(cs.color); const fill = a === undefined || a >= 0.9;
  const dark = fill && r < 80 && g < 90 && b < 110; const redBg = fill && r > 200 && g < 100 && b >= 25 && Math.abs(g - b) < 20; const purpleBg = fill && b > 190 && r > 60 && r < 140 && g < 110;
  const redTx = cr > 170 && cg < 90 && cb >= 25 && Math.abs(cg - cb) < 20; const purpleTx = cb > 170 && cr > 60 && cr < 130 && cg < 90;
  return (dark || redBg || purpleBg || redTx || purpleTx) ? ((e.innerText || '').replace(/\s+/g, ' ').slice(0, 20) + '|' + cs.backgroundColor + '|' + cs.color) : ''; }).filter(Boolean));
const fieldOf = async (labelRe) => page.evaluate((re) => { const R = new RegExp(re); const lb = [...document.querySelectorAll('label')].find(l => R.test(l.innerText || '')); if (!lb) return null; let n = lb.parentElement; for (let i = 0; i < 4 && n; i++) { const t = n.querySelector('textarea, input[type="text"], input:not([type])'); if (t) return t.value; n = n.parentElement; } return null; }, labelRe);

// ---- D 色(一覧) + A ----
await nav('tsusho_keikaku', seed.A);
R((await odd()).length === 0, 'D 一覧の画面に 黒っぽい塗り・赤・紫のボタンが無い', await odd());
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
const btn = page.getByTestId('tk-import-asmt');
R(await btn.count() === 1 && /令和8年12月20日/.test(await btn.innerText()), 'A 「アセスメントシートから取り込む」に いちばん新しい回の実施日が出る', await btn.innerText().catch(() => ''));
R((await odd()).length === 0, 'D 入力の画面に 黒っぽい塗り・赤・紫のボタンが無い', (await odd()).slice(0, 6));
dialogs.length = 0; await btn.click(); await page.waitForTimeout(600);
R(dialogs.some(m => /アセスメントシート（令和8年12月20日）から/.test(m) && /健康状態/.test(m) && /居宅の環境/.test(m)), 'A 押すと 入れる欄を並べて聞く', dialogs);
const kenko = await fieldOf('^健康状態'); const shakai = await fieldOf('社会参加の状況'); const kyotaku = await fieldOf('居宅の環境'); const risk = await fieldOf('医学的リスク');
R(kenko === '病名：高血圧\n健康状態：注意が必要（血圧が高め）', 'A 健康状態: 入っていた文の下に 1 行足す', kenko);
R(/社会との関わり：少ない/.test(shakai || ''), 'A 社会参加の状況に 入る', shakai);
R(/居住環境：一部に課題（玄関に段差）/.test(kyotaku || '') && /家族等の状況：日中独居/.test(kyotaku || ''), 'A 居宅の環境に 2 行入る', kyotaku);
R(/留意事項：左の耳が遠い/.test(risk || '') && !/口腔/.test(risk || ''), 'A 留意事項が入る・口腔「問題なし」は入れない', risk);
dialogs.length = 0; await btn.click(); await page.waitForTimeout(500);
R(dialogs.some(m => /もう入っています/.test(m)) && (await fieldOf('^健康状態')) === kenko, 'A もう一度押しても 増えない(「もう入っています」)', dialogs);
await page.locator('button:visible', { hasText: /^一時保存$/ }).first().click(); await page.waitForTimeout(1200);
const saved = (await data()).tsushoKeikakuRecords.filter(r => r.patientId === seed.A && r.id !== 't814a');
R(saved.length === 1 && saved[0].kenkoJotai === kenko && /家族等の状況：日中独居/.test(saved[0].kyotakuKankyo || ''), 'A 一時保存に 残る', saved.map(r => [r.id, r.kenkoJotai]));
const prev = (await data()).tsushoKeikakuRecords.find(r => r.id === 't814a');
R(prev && prev.kenkoJotai === '病名：高血圧', 'A 前回の計画書は 変わらない', prev && prev.kenkoJotai);

// ---- B アセスメントの無い方 ----
await nav('tsusho_keikaku', seed.B); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
R(/未入力/.test(await page.getByTestId('tk-import-asmt').innerText()), 'B アセスメントの無い方は「（未入力）」', await page.getByTestId('tk-import-asmt').innerText().catch(() => ''));
accept = false; dialogs.length = 0; await page.getByTestId('tk-import-asmt').click(); await page.waitForTimeout(500); accept = true;
R(dialogs.some(m => /まだありません/.test(m)) && await page.getByTestId('tk-import-asmt').count() === 1, 'B 押すと「まだありません」と聞く(いいえ なら そのまま)', dialogs);

// ---- C 一括自動生成 ----
await nav('tsusho_keikaku', seed.C); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1200);
dialogs.length = 0; await page.getByTestId('tk-import-all').click(); await page.waitForTimeout(900);
// ★ 2026-12-29 trial857: 入れる前に 欄と文を見せる小窓になった(前は 確かめの窓 → すぐ入って「取り込みました」)
R((await page.locator('[data-testid="tk-fill-row"][data-id="as"]').count()) === 1, 'C 一括自動生成に アセスメントシートも入る(小窓に 1 行)', await page.getByTestId('tk-fill-row').count());
await page.getByTestId('tk-fill-ok').click(); await page.waitForTimeout(700);
R(/健康状態：注意が必要（血圧が高め）/.test((await fieldOf('^健康状態')) || ''), 'C 健康状態に 入っている', await fieldOf('^健康状態'));

console.log(`結果: ok ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
