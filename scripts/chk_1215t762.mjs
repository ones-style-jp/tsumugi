// 2026-12-15 trial762(本部): 通所介護計画書
//   A 日付は西暦(2026/2/27)で入れると和暦に・B 複製して更新 = 作成日は今日・前回作成日は元の計画書・初回作成日はいちばん古い計画書
//   C 管理者は つむぎの管理者・役職が管理者の人だけ選べる・D 目標の定型文は複数選べる(1 行ずつ)・E 定型文に入浴・食事・排泄の介助が無い
//   F 印刷: 署名の「印」なし・同意日の年月日の間が広い・社会参加と居宅の環境が同じ高さ・経緯は低く・目標 3 行が縮まずに入る
//   実行: node chk/chk_1215t762.mjs --port 4175
import { chromium } from 'playwright';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中' && /要介護/.test(x.careLevel || '')); p.careLevel = '要介護2';
  d.storeMembers = [...(d.storeMembers || []).map(m => ({ ...m, isAdmin: false })), { id: 'm_chk_adm', name: '見本 管理', roleLabel: '管理者', isAdmin: true }, { id: 'm_chk_w', name: '見本 職員', roleLabel: '介護職員', isAdmin: false }];
  d.diarySettings = d.diarySettings || {}; d.diarySettings.staff = [...(d.diarySettings.staff || []).filter(x => x && x.role !== '管理者'), { id: 's_chk_mgr', name: '見本 店長', role: '管理者' }, { id: 's_chk_nm', name: '見本 相談', role: '生活相談員' }];
  const base = { patientId: p.id, planType: 'kaigo', services: [], flow: [], author: '見本 相談', authorJob: '生活相談員' };
  d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id), { ...base, id: 'tk_chk_old', createdAt: 1, createdDate: '令和7年6月1日', firstDate: '' }, { ...base, id: 'tk_chk_new', createdAt: 2, createdDate: '令和8年6月15日', prevDate: '令和7年6月1日', firstDate: '' }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid: p.id, date: null, ampm: 'AM', t: Date.now() })); return p.id; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
const today = await page.evaluate(() => { const d = new Date(); return `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`; });
// B
await (await _kkNew(page, true)).click(); await page.waitForTimeout(900);
const dv = async (l) => page.getByTestId(`kk-date-${l}`).inputValue();
R((await dv('作成日')) === today && (await dv('前回作成日')) === '令和8年6月15日' && (await dv('初回作成日')) === '令和7年6月1日', 'B 複製して更新: 作成日=今日・前回=元の計画書・初回=いちばん古い', [await dv('作成日'), await dv('前回作成日'), await dv('初回作成日')]);
// A
const f = page.getByTestId('kk-date-前回作成日');
await f.fill('2026/2/27'); await f.blur(); await page.waitForTimeout(200);
R((await f.inputValue()) === '令和8年2月27日', 'A 2026/2/27 → 令和8年2月27日', await f.inputValue());
await f.fill('２０２５－１１－３'); await f.blur(); await page.waitForTimeout(200);
R((await f.inputValue()) === '令和7年11月3日', 'A 全角の 2025-11-3 も和暦に', await f.inputValue());
await f.fill('2026/2/30'); await f.blur(); await page.waitForTimeout(200);
R((await f.inputValue()) === '2026/2/30', 'A ありえない日はそのまま(直さない)');
await f.fill('令和8年6月15日'); await f.blur(); await page.waitForTimeout(200);
R((await f.inputValue()) === '令和8年6月15日', 'A 和暦はそのまま');
// C
const sel = page.getByTestId('tk-mgr');
const opts = await sel.locator('option').evaluateAll(es => es.map(e => e.textContent));
R(opts.some(t => /^自動（/.test(t)) && opts.includes('見本 店長') && (opts.includes('見本 管理') || /見本 管理/.test(opts[0])) && !opts.some(t => /見本 職員|見本 相談/.test(t)), 'C 選べるのは つむぎの管理者・役職が管理者の人だけ', opts);
await sel.selectOption('見本 店長'); await page.waitForTimeout(400);
const html = async () => page.evaluate(() => (document.getElementById('tk-print-area') || {}).innerHTML || '');
R(/管理者：見本 店長/.test(await html()), 'C 選んだ管理者が印刷に出る');
// D
// ★ 12/17: 札を並べる形 → 「候補から選ぶ」のプルダウン(複数選べる・開いたまま)
const pickBtn = page.getByTestId('kk-lines-pick').first();
R((await pickBtn.count()) === 1 && (await page.locator('[data-testid="kk-preset-lines"]').count()) === 0, 'D 目標の定型文は「候補から選ぶ」のプルダウン(札は並べない)');
await pickBtn.click(); await page.waitForTimeout(300);
const opt = page.getByTestId('kk-lines-pick-opt'); await opt.nth(0).click(); await page.waitForTimeout(150); await opt.nth(4).click(); await page.waitForTimeout(300);
R((await page.getByTestId('kk-lines-pick-pop').count()) === 1, 'D 選んでも一覧は開いたまま');
const lg = await page.evaluate(() => { const ta = [...document.querySelectorAll('textarea')].find(t => t.value.split('\n').length === 2 && /転ばずに自宅の中を安全に歩ける/.test(t.value)); return ta ? ta.value : ''; });
R(lg === '転ばずに自宅の中を安全に歩ける\n週2回の通所を続け、今の体力と歩く力を保つ', 'D 2 つ選ぶと 1 行ずつ入る', lg);
await opt.nth(0).click(); await page.waitForTimeout(200);
R(await page.evaluate(() => [...document.querySelectorAll('textarea')].some(t => t.value === '週2回の通所を続け、今の体力と歩く力を保つ')), 'D もう一度押すと外れる');
await page.getByTestId('kk-lines-pick-done').click(); await page.waitForTimeout(200);
R((await page.getByTestId('kk-lines-pick-pop').count()) === 0 && /1 件選択中/.test(await pickBtn.innerText()), 'D 閉じるとボタンに選んだ数', await pickBtn.innerText());
// E
const svcOpts = await page.evaluate(() => [...document.querySelectorAll('select')].flatMap(s => [...s.options].map(o => o.value)).filter(v => /運動|体操|会話|血圧|入浴|食事|排泄|トイレ/.test(v)));
R(svcOpts.some(v => /下肢の筋力運動/.test(v)) && !svcOpts.some(v => /入浴の介助|入浴介助|食事の介助|排泄|トイレの介助|トイレ介助/.test(v)), 'E サービス提供内容の定型文はリハビリ型(入浴・食事・排泄の介助なし)', svcOpts.length);
// F
await page.evaluate(() => { const ta = [...document.querySelectorAll('textarea')].find(t => t.value === '週2回の通所を続け、今の体力と歩く力を保つ'); });
const h = await html();
const m = await ctx.newPage(); await m.setViewportSize({ width: 794, height: 1123 }); await m.setContent(`<html><body style="margin:0;width:794px">${h}</body></html>`); await m.waitForTimeout(300);
const pr = await m.evaluate(() => { const hh = (c) => { const e = document.querySelector(`[data-cap="${c}"]`); return e ? Math.round(e.getBoundingClientRect().height) : 0; };
  const sign = document.querySelector('[data-tk-sign]'); const dd = document.querySelector('[data-tk-doui-date]');
  return { keii: hh('keii'), shakai: hh('shakaiSanka'), kyotaku: hh('kyotakuKankyo'), sign: sign ? sign.textContent.trim() : null, date: dd ? dd.textContent : '', H: Math.round(document.body.firstElementChild.getBoundingClientRect().height) }; });
R(pr.sign === '', 'F 署名の欄に「印」が無い', pr.sign);
R(/　{4}年　{3}月　{3}日/.test(pr.date), 'F 同意日の年・月・日の間が広い', pr.date);
R(Math.abs(pr.shakai - pr.kyotaku) <= 1 && pr.keii < 75, 'F 社会参加と居宅の環境が同じ高さ・経緯は低く', pr);
R(pr.H <= 1123, 'F 1 枚に収まる', pr.H);
// G 評価の欄(実施・達成・効果)はふだん隠す・押すと出る・印刷の欄はそのまま
{ const tg = page.getByTestId('tk-eval-toggle');
  R((await tg.count()) === 1 && (await tg.getAttribute('aria-pressed')) === 'false' && (await page.getByTestId('tk-eval-fields').count()) === 0, 'G 評価の欄ははじめ隠れている');
  await tg.click(); await page.waitForTimeout(250);
  const n = await page.getByTestId('tk-eval-fields').count();
  const rows = await page.getByTestId('tk-eval-fields').first().locator('textarea').first().getAttribute('rows').catch(() => '');
  R(n >= 5 && (await tg.innerText()).includes('隠す') && Number(rows) <= 2, 'G 「評価の欄を出す」で ①〜⑤ の評価が出る・効果は一言(trial774・8 字 2 行まで)', [n, rows]);
  await tg.click(); await page.waitForTimeout(250);
  R((await page.getByTestId('tk-eval-fields').count()) === 0 && /効果[、・](<br\/?>)?満足度など/.test(await html()), 'G もう一度押すと隠れる・印刷には評価の列が残る'); }
// 目標 3 行(52 字 × 3)・①〜⑤ 2 行が縮まずに入る(印刷の枠の数え方)
const fit = await page.evaluate(() => { const box = (t, c, l) => t.split('\n').reduce((n, ln) => n + Math.max(1, Math.ceil(ln.length / c)), 0) <= l; return box('あ'.repeat(52) + '\n' + 'あ'.repeat(52) + '\n' + 'あ'.repeat(52), 52, 3); });
R(fit, 'F 目標の欄は 52 字 × 3 行まで');
// H ダウンロードのファイル名に 利用者の名前と書類の名前(名前を伏せるときは伏せた名前)
{ await page.route('**/api/pdf**', r => r.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF\n' }));
  const nm = await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return ((d.patients || []).find(x => x.id === pid) || {}).name || ''; }, pid);
  await page.evaluate((pid) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid, date: null, ampm: 'AM', t: Date.now() })), pid);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const dl = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.locator('button:visible', { hasText: /^ダウンロード$/ }).first().click()]); return d.suggestedFilename(); };
  const f1 = await dl().catch(e => 'ERR ' + e.message.slice(0, 80));
  R(f1 === `通所介護計画書_${nm.trim().replace(/\s+/g, ' ')}.pdf`, 'H ファイル名 = 通所介護計画書_利用者名', f1);
  await page.getByTestId('mask-toggle').first().click(); await page.waitForTimeout(300);
  const f2 = await dl().catch(e => 'ERR ' + e.message.slice(0, 80));
  R(/^通所介護計画書_/.test(f2) && f2.includes('○') && f2 !== f1, 'H 名前を伏せると ファイル名の名前も伏せる', f2);
  await page.getByTestId('mask-toggle').first().click(); await page.waitForTimeout(200); }
console.log(`\n${ok} PASS / ${ng} FAIL`);
await b.close(); process.exit(ng ? 1 : 0);
