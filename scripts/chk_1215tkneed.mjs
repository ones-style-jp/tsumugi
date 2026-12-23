// 2026-12-15 trial754: 通所介護計画書 = 入力が必要な欄は 空のあいだ薄いオレンジ・入れると消える・上に「未入力 N か所」(押すと次の空欄へ)
//   健康状態の自動の文は 病名(既往歴)と服薬(主治医・医療機関は入れない)・経緯に既往歴を二重に出さない・特記事項の説明(ⓘ)
// 使い方: node chk/chk_1215tkneed.mjs --port 4175
import { chromium } from 'playwright';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
await page.evaluate(() => {
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k));
  d.patients = (d.patients || []).map(p => ({ ...p, kiou: '見本の病気A', personalFile: { ...(p.personalFile || {}), faceSheet: { ...((p.personalFile || {}).faceSheet || {}), chronicDiseases: '見本医師', medicalInstitution: '見本医院', medication: '見本の薬', lifeHistory: '見本の経緯' } } }));
  localStorage.setItem(k, JSON.stringify(d));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid: null, t: Date.now() }));
});
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await (await _kkNew(page)).click(); await page.waitForTimeout(700);
const chip = page.getByTestId('tk-need-chip');
R(await chip.count() === 1, '上に「未入力 N か所」');
const num = async () => Number(((await chip.innerText()).match(/(\d+)/) || [])[1] || 0);
const n0 = await num();
const marks = async () => page.locator('[data-tk-edit] [data-tsu-need="1"]').count();
R(n0 > 0 && (await marks()) === n0, '数と 印の付いた欄の数が合う', { n: n0, marks: await marks() });
// 健康状態・経緯
const ta = (label) => page.locator('[data-tk-edit] label', { hasText: label }).first().locator('xpath=ancestor::div[1]/..').locator('textarea').first();
const kenko = await ta('健康状態').inputValue();
R(/病名：見本の病気A/.test(kenko) && /服薬：見本の薬/.test(kenko) && !/主治医|医療機関|見本医師|見本医院/.test(kenko), '健康状態 = 病名と服薬(主治医・医療機関なし)', kenko);
const keii = await ta('通所介護利用までの経緯').inputValue();
R(/見本の経緯/.test(keii) && !/見本の病気A/.test(keii), '経緯に既往歴を二重に出さない', keii);
// 家族の希望(空)→ オレンジ → 入れると消える・数が 1 減る
const fam = ta('家族の希望'); const famWrap = fam.locator('xpath=ancestor::div[@data-tsu-need][1]');
R(await famWrap.count() === 1, '空の「家族の希望」に印');
const bg = await fam.evaluate(el => getComputedStyle(el).backgroundColor);
R(bg === 'rgb(255, 247, 237)', '空の欄は薄いオレンジ', bg);
const presetBg = await page.locator('[data-tk-edit] select[data-tsu-noneed]').first().evaluate(el => getComputedStyle(el).backgroundColor).catch(() => 'none');
R(presetBg !== 'rgb(255, 247, 237)', '定型文を選ぶ欄はオレンジにしない', presetBg);
await fam.fill('見本の希望'); await page.waitForTimeout(250);
const bg2 = await fam.evaluate(el => getComputedStyle(el).backgroundColor);
R(bg2 !== 'rgb(255, 247, 237)' && (await num()) === n0 - 1, '入れると印が消えて 数が 1 減る', { bg2, n: await num() });
await fam.fill(''); await page.waitForTimeout(250);
R((await num()) === n0, '消すと また印が付く');
// 特記事項は印なし・説明あり
const tok = ta('特記事項');
R(await tok.evaluate(el => !el.closest('[data-tsu-need="1"]')), '特記事項には印を付けない');
R(await page.locator('[data-tk-edit] .tsu-hint-row').filter({ has: page.locator('xpath=following-sibling::div[1]//label[contains(., "特記事項")]') }).count() >= 1, '特記事項の説明(ⓘ)がある');
// 押すと 次の空欄へ
await page.locator('[data-tk-edit]').evaluate(el => { const sc = el.closest('.overflow-y-auto'); if (sc) sc.scrollTop = sc.scrollHeight; });
await page.waitForTimeout(300); await chip.click(); await page.waitForTimeout(900);
const inView = await page.evaluate(() => { const el = document.querySelector('[data-tk-edit] [data-tsu-need="1"]'); const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
R(inView, '「未入力」を押すと 最初の空欄が画面に出る');
// 保存しても印は保存の中身に入らない(画面だけ)
await page.locator('button', { hasText: '一時保存' }).first().click(); await page.waitForTimeout(700);
const rec = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const a = d.tsushoKeikakuRecords || []; return a[a.length - 1] || null; });
R(!!rec && !('_need' in rec) && !JSON.stringify(rec).includes('tsu-need'), '保存の中身は変わらない(印は画面だけ)');
await page.screenshot({ path: process.argv.includes('--shot') ? process.argv[process.argv.indexOf('--shot') + 1] : '/dev/null' }).catch(() => {});
// iPad 縦: 上の段に収まる
await page.setViewportSize({ width: 820, height: 1180 }); await page.waitForTimeout(400);
const cb = await chip.boundingBox(); R(!!cb && cb.x + cb.width <= 820 && cb.height <= 60, 'iPad 縦でも上の段に収まる', cb);
await b.close();
console.log(ng ? `${ng} FAIL / ${ok + ng}` : `ALL PASS ${ok}`); process.exit(ng ? 1 : 0);
