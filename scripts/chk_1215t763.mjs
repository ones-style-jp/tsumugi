// 2026-12-15 trial763(本部): 通所介護計画書の ①〜⑤
//   A 「目標から案を入れる」= ① 体調の確認 ② 集団体操 + 目標に合う運動(買い物 → 下肢と上肢・歩行の安定 → 体幹)・期間と評価は残す・要支援は 4 つ
//   B 定型文に「自宅でできる運動」「家族と」の文が無い・上肢 / 体幹 / 集団体操の文がある
//   C スマホ(390px)の編集の上の段は 3 段(160px)まで・名前は短い(AI 下書き / 未入力 N)
//   実行: node chk/chk_1215t763.mjs --port 4175
import { chromium } from 'playwright';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const seed = async (page, shien) => page.evaluate((shien) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中');
  p.careLevel = shien ? '要支援2' : '要介護2';
  d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id), { id: 'tk_chk763', patientId: p.id, planType: shien ? 'shien' : 'kaigo', createdAt: 2, createdDate: '令和8年12月1日', longGoal: '近所のスーパーへ買い物に行ける', shortGoal: '歩行が安定し、転ばずに歩ける', honninKibou: '', flow: [],
    services: [{ from: '令和8年12月1日', to: '令和9年5月31日', content: '見本の前の内容', jisshi: '', tassei: '', effect: '' }] }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid: p.id, date: null, ampm: 'AM', t: Date.now() })); return p.id; }, shien);
const open = async (page) => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click({ timeout: 3000 }).catch(async () => { await (await _kkNew(page, true)).click(); }); await page.waitForTimeout(900); };
const svcVals = (page) => page.evaluate(() => [...document.querySelectorAll('label.tsu-kk-lbl')].filter(l => l.textContent.trim() === '目的とケアの提供方針・内容').map(l => { const ta = l.parentElement.parentElement.querySelector('textarea'); return ta ? ta.value : ''; }).filter(Boolean));
// A
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); let dlg = '';
  page.on('dialog', d => { dlg = d.message(); d.accept(); }); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  await seed(page, false); await open(page);
  const bt = page.getByTestId('tk-svc-from-goals'); R((await bt.count()) === 1, 'A 「目標から案を入れる」がある');
  await bt.click(); await page.waitForTimeout(400);
  const v = await svcVals(page);
  R(/入れかえます/.test(dlg), 'A 入っている内容があるときは確かめる', dlg.slice(0, 40));
  R(/血圧/.test(v[0] || '') && /集団体操/.test(v[1] || ''), 'A ① 体調の確認 ② 集団体操', v.slice(0, 2));
  R(v.some(x => /下肢/.test(x)) && v.some(x => /上肢/.test(x)) && v.some(x => /体幹/.test(x)) && !v.some(x => /見本の前/.test(x)), 'A 買い物 → 下肢と上肢・歩行の安定 → 体幹', v);
  R(!v.some(x => /自宅|家族/.test(x)), 'A 自宅・家族の文は入らない');
  const from = await page.locator('[data-tk-edit] input[placeholder="令和○年○月○日"]').first().inputValue();
  R(from === '令和8年12月1日', 'A 期間はそのまま', from);
  const opts = await page.evaluate(() => [...document.querySelectorAll('[data-tk-edit] select')].flatMap(s => [...s.options].map(o => o.value)).filter(x => /運動|体操|血圧|口腔/.test(x)));
  R(opts.some(x => /上肢の筋力運動/.test(x)) && opts.some(x => /体幹とバランス/.test(x)) && opts.some(x => /^集団体操で/.test(x)), 'B 定型文に 上肢 / 体幹 / 集団体操', opts.length);
  R(!opts.some(x => /自宅でできる運動|家族と様子/.test(x)), 'B 定型文に 自宅でできる運動・家族と の文が無い');
  await ctx.close(); }
// 要支援は 4 つ(別の窓で)
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); let dlg = '';
  page.on('dialog', d => { dlg = d.message(); d.accept(); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  await seed(page, true); await open(page);
  await page.getByTestId('tk-svc-from-goals').click(); await page.waitForTimeout(400);
  const v4 = await svcVals(page); R(v4.length === 4 && /①〜④/.test(dlg) && /血圧/.test(v4[0]), 'A 要支援は ①〜④', [v4.length, dlg.slice(0, 12)]);
  await ctx.close(); }
// D 計画書の欄の音声入力(マイク)。端末の音声認識は見本に置きかえる
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await ctx.addInitScript(() => { class FakeSR { start() { setTimeout(() => { this.onresult && this.onresult({ results: [[{ transcript: '見本の声の文' }]] }); setTimeout(() => this.onend && this.onend(), 500); }, 100); } stop() {} abort() {} } window.webkitSpeechRecognition = FakeSR; window.SpeechRecognition = FakeSR; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  await seed(page, false); await open(page);
  const n = await page.getByTestId('kk-mic').count(); R(n >= 10, 'D 計画書の欄にマイクがある', n);
  const idx = await page.evaluate(() => [...document.querySelectorAll('[data-testid="kk-mic"]')].findIndex(m => { const root = m.closest('div[data-tsu-need], div'); const r = m.parentElement.parentElement.parentElement.parentElement; const ta = r && r.querySelector('textarea'); return ta && /買い物/.test(ta.value); }));
  await page.getByTestId('kk-mic').nth(idx).click(); await page.waitForTimeout(1500);
  const after = await page.evaluate(() => [...document.querySelectorAll('[data-tk-edit] textarea')].map(t => t.value).find(v => /買い物/.test(v)) || '');
  R(after === '近所のスーパーへ買い物に行ける、見本の声の文', 'D 話した言葉が今の文の後ろに入る', after);
  await ctx.close(); }
// C スマホ
{ const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  await seed(page, false); await open(page);
  const bar = await page.evaluate(() => { const c = document.querySelector('[data-testid="kk-close"]'); const bar = c && c.parentElement; if (!bar) return null; const r = bar.getBoundingClientRect();
    return { h: Math.round(r.height), t: [...bar.querySelectorAll(':scope > button, :scope > span, :scope > label')].filter(x => x.offsetParent).map(x => x.innerText.trim()).filter(Boolean) }; });
  R(bar && bar.h <= 160, 'C スマホの上の段は 3 段まで', bar && bar.h);
  R(bar && !bar.t.some(x => /ケアプランから下書き|か所|ケアマネ送付/.test(x)), 'C スマホは短い名前', bar && bar.t);
  await ctx.close(); }
console.log(`\n${ok} PASS / ${ng} FAIL`);
await b.close(); process.exit(ng ? 1 : 0);
