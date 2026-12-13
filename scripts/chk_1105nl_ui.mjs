// 2026-11-05 trial525: 特記(提供記録 入力)の数が改行でその行の残りも増える
// 2026-12-13 trial743 で決まりが変わった(本部「特記の欄も文字数制限なしに。提供記録には 100 字まで入ると書いておけば」):
//   上限では止めない。数は今までどおり 改行=その行の残りも数える(紙に入る 100 字の目安)。100 を超えたら「◯ 字・紙は 100 字まで」。
//   曜日に左右されないように、見本の方を毎日 午前に来る形にしてから開く。
//   2026-12-14 trial746: 紙に入る量は 130 字(1 行 65 字 × 2 行)に。数は 改行 = 65 字の行の残り。欄は 105 字で 3 行目
//   2026-12-14 trial745: 表の特記の欄を広げた(1 行 = 50 字・紙と同じ)。100 字が 2 行でそのまま見える
//   実行: node scripts/chk_1105nl_ui.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); let ok = true;
for (const [label, dev] of [['pc', { viewport: { width: 1366, height: 900 } }]]) {
  const page = await (await b.newContext({ ...dev, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 160)));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.patients.forEach(p => { if (p.status === '利用中' && !p.endDate) { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; } });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', ampm: 'AM', t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
  const ta = page.locator('textarea[data-testid^="rv-tokki-"]:visible').first();
  const n = await ta.count(); if (!n) { console.log(label, 'tokki textarea not found'); ok = false; continue; }
  const cntOf = () => ta.evaluate(el => { const tr = el.closest('tr'); const c = tr && tr.querySelector('[data-testid="tokki-count"]'); return c ? [c.textContent.replace(/\s+/g, ' ').trim(), c.getAttribute('data-over')] : ['', '']; });
  // 末尾の空行は紙の量に数えない(trial743)。行の途中の改行は その行の残りも数える
  await ta.fill(''); await ta.fill('あいう\nえ'); await page.waitForTimeout(250);
  const c1 = await cntOf();
  await ta.fill('あいう\n'); await page.waitForTimeout(250); const c0 = await cntOf();
  await ta.fill('\n'.repeat(3) + 'あ'); await page.waitForTimeout(250); const v3 = await ta.inputValue(); const c3 = await cntOf();
  const r = { count_after_nl: c1[0] === '66 / 130' && c1[1] === '0', trailing_nl_not_counted: c0[0] === '3 / 130', no_limit_keeps_all: v3.length === 4, over_shown: c3[1] === '1' && /196 字ぶん/.test(c3[0]) && /紙は 130 字まで/.test(c3[0]), no_maxlength: (await ta.getAttribute('maxlength')) == null };
  // ★ 2026-12-14 trial745: 欄の 1 行は ちょうど 50 字(紙と同じ)。100 字は 2 行でそのまま見える・101 字で 3 行目に入る
  const lines = async (t) => { await ta.fill(t); await page.waitForTimeout(250); return ta.evaluate(el => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight); const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom); return { n: Math.round((el.scrollHeight - pad) / lh), fits: el.scrollHeight <= el.clientHeight + 1, w: Math.round(el.getBoundingClientRect().width) }; }); };
  //   (欄は 2 行ぶんの高さなので 1 行か 2 行かは見分けられない → 150 字 = 3 行・151 字 = 4 行 で 1 行 50 字を確かめる)
  const l100 = await lines('あ'.repeat(50) + 'い'.repeat(50)), l101 = await lines('あ'.repeat(105)), l150 = await lines('あ'.repeat(150)), l151 = await lines('あ'.repeat(151));
  Object.assign(r, { line_holds_50: l150.n === 3 && l151.n === 4, two_lines_100_visible: l100.n === 2 && l100.fits, third_line_from_101: l101.n === 3 });
  console.log(label, r, JSON.stringify([c1, c0, c3, l100, l101, l150, l151])); if (!Object.values(r).every(Boolean)) ok = false;
  await ta.fill(''); await page.waitForTimeout(200);
}
await b.close(); console.log(ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
