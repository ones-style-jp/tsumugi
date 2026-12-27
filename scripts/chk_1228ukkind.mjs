// 2026-12-28 本部「運動器機能向上計画書の実施内容を 種類の言葉にしてください」trial839
//   ・「実施内容」の欄の候補は 訓練の種類の言葉(下肢の筋力向上訓練 など)。運動の名前(レッグプレス など)と 丸数字は 候補に出さない
//   ・上の段「この方の運動から」= この方が 記録で付けている運動の種類(2 つ・3 つなら まとめた文も)
//   ・選ぶと 欄に入る → 保存 → 紙(ダウンロードの中身)にも その言葉・紙の運動メニュー(名前の一覧)は 今までどおり
//   ・前に作った計画書の文は そのまま
//   実行: node chk/chk_1228ukkind.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); let okN = 0, ngN = 0;
const R = (c, name, extra) => { if (c) okN++; else ngN++; console.log(`${c ? 'OK  ' : 'NG  '} ${name}${extra !== undefined ? ' ' + JSON.stringify(extra).slice(0, 400) : ''}`); };
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ngN++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const K = 'daycareAppData_v3';
const ids = await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true }; d.systemSettings.undoukiSeparate = true;
  const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate); const A = ps[0], B = ps[1];
  A.careLevel = '要支援1'; B.careLevel = '要支援2';
  // B: 前に作った計画書(運動の名前で書いてある)
  d.undoukiRecords = [{ id: 'uk_old_1228', patientId: B.id, createdAt: Date.now() - 100 * 864e5, createdDate: '令和8年9月1日', longGoal: '見本の長期', months: [{ month: '9月', shortGoal: '見本の短期', content: '② レッグプレス', times: ['', '', ''], form: '個別' }], menu: ['見本バイク', '見本レッグプレス'] }];
  localStorage.setItem(K, JSON.stringify(d));
  const exNames = (d.systemSettings.exerciseItems || []).map(x => x && x.name).filter(Boolean);
  return { A: A.id, B: B.id, exNames, planned: A.plannedExercises || null }; }, K);
const go = async (v, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [v, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
await go('undouki_keikaku', ids.A);
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
const box = page.getByTestId('uk-content');
R((await box.count()) === 3, 'A 「実施内容」の欄が 3 か月ぶん', await box.count());
const lbl = await box.first().locator('label').first().innerText();
R(/実施内容/.test(lbl) && /種類/.test(lbl) && !/運動メニュー/.test(lbl), 'A 見出しは「実施内容（訓練の種類の言葉で）」', lbl);
const opts = await box.first().locator('select').first().evaluate(sel => ({ all: [...sel.querySelectorAll('option')].map(o => o.value).filter(Boolean), groups: [...sel.querySelectorAll('optgroup')].map(g => ({ label: g.label, opts: [...g.querySelectorAll('option')].map(o => o.value) })) }));
R(opts.all.includes('下肢の筋力向上訓練') && opts.all.includes('歩行訓練') && opts.all.includes('バランス訓練') && opts.all.includes('持久力をつける訓練'), 'A 候補は 訓練の種類の言葉', opts.all.slice(0, 14));
R(!opts.all.some(v => /[①-⑳]/.test(v)) && !opts.all.some(v => /レッグ|バイク|ﾚｯｸﾞ|ﾊﾞｲｸ|チェスト|ﾁｪｽﾄ|プレス/.test(v)), 'A 候補に 運動の名前・丸数字は出ない');
R(new Set(opts.all).size === opts.all.length, 'A 同じ候補が 2 回出ない', opts.all.length);
const top = (opts.groups.find(g => g.label === 'この方の運動から') || { opts: [] }).opts;
console.log('INFO この方の運動から =', JSON.stringify(top), '/ お店の運動 =', JSON.stringify(ids.exNames).slice(0, 200));
R(top.length >= 1 && top.every(v => /訓練|体操|ほぐし/.test(v)), 'A 上の段「この方の運動から」に この方の運動の種類', top);
{ const one = top.filter(v => !/を行う$/.test(v) && v !== '温め・ほぐし').length; R((one >= 2 && one <= 3) ? /を行う$/.test(top[0]) : !top.some(v => /を行う$/.test(v)), 'A 種類が 2 つ・3 つなら いちばん上に まとめた文(4 つ以上は 1 つずつ)', { one, first: top[0] }); }
// 選ぶ → 欄に入る
const ta = box.first().locator('textarea').first();
await box.first().locator('select').first().selectOption(top[0]); await page.waitForTimeout(300);
R((await ta.inputValue()) === top[0], 'B 選ぶと 欄に入る', await ta.inputValue());
await box.nth(1).locator('select').first().selectOption('歩行訓練'); await page.waitForTimeout(200);
await box.nth(1).locator('select').first().selectOption('バランス訓練'); await page.waitForTimeout(300);
R((await box.nth(1).locator('textarea').first().inputValue()) === '歩行訓練\nバランス訓練', 'B 2 つ選ぶと 下に足される', await box.nth(1).locator('textarea').first().inputValue());
await ta.fill('自分で書いた文'); await page.waitForTimeout(200);
R((await ta.inputValue()) === '自分で書いた文', 'B 手で書くこともできる');
await ta.fill(''); await box.first().locator('select').first().selectOption('下肢の筋力向上訓練'); await page.waitForTimeout(300);
// 紙
const paper = await page.evaluate(() => { const el = document.getElementById('uk-print-area'); return el ? el.textContent : ''; });
R(/下肢の筋力向上訓練/.test(paper) && /歩行訓練/.test(paper), 'C 紙の「実施内容」に 種類の言葉', paper.length);
R(/運動メニュー/.test(paper) && /[①②]/.test(paper), 'C 紙の運動メニュー(名前の一覧)は 今までどおり');
await page.getByTestId('uk-save').click(); await page.waitForTimeout(1200);
const saved = await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); return (d.undoukiRecords || []).filter(x => x.patientId === pid).map(x => ({ c: (x.months || []).map(m => m.content), menu: (x.menu || []).length })); }, [K, ids.A]);
R(saved.length === 1 && saved[0].c[0] === '下肢の筋力向上訓練' && saved[0].c[1] === '歩行訓練\nバランス訓練' && saved[0].menu > 0, 'C 保存される(運動メニューも そのまま)', saved);
// 前に作った計画書
await go('undouki_keikaku', ids.B);
const paperB = await page.evaluate(() => { const el = document.getElementById('uk-print-area'); return el ? el.textContent : ''; });
R(/② レッグプレス/.test(paperB), 'D 前に作った計画書の文は そのまま(紙)');
const oldRec = await page.evaluate(([K]) => { const d = JSON.parse(localStorage.getItem(K)); const r = (d.undoukiRecords || []).find(x => x.id === 'uk_old_1228'); return r && r.months[0].content; }, [K]);
R(oldRec === '② レッグプレス', 'D 前に作った計画書の中身は 変わらない', oldRec);
await page.screenshot({ path: 'chk/out_1228ukkind.png' }).catch(() => {});
console.log(`\nOK ${okN} / NG ${ngN}`); await b.close(); process.exit(ngN ? 1 : 0);
