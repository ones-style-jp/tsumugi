// 2026-12-03 段 2(月ごとの控え → store_items)の見本データでの検査。見本(置き場なし)は今までどおり店舗データの中で動く
//   (月ごとの控えの一覧は 2026-06-29 c45ad773 から画面に出していない = 個人ファイルの「サービス提供記録」は年月で開く方式)
//   ① 起動しても、先月分の控えは作らない(2026-12-04 trial685・本部「見えない写しは不要」) ② 前からある控えは残る ③ 画面が落ちない
//   実行: node chk/chk_1203msr.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const t = new Date(); const pm = new Date(t.getFullYear(), t.getMonth() - 1, 1); const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const mOld = ym(new Date(t.getFullYear(), t.getMonth() - 3, 1)), mPrev = ym(pm);
const pid = await page.evaluate(({ mOld, mPrev, py, pmo }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && !x.endDate);
  p.personalFile = { ...(p.personalFile || {}), monthlyServiceRecords: [{ id: `monthly_${mOld}_chk`, month: mOld, recordCount: 1, records: [{ id: 'r_old' }], generatedAt: `${mOld}-28T00:00:00.000Z` }] };
  d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === p.id && r.date === `${pmo}月10日` && r.year === py));
  d.ticketRecords.push({ id: 'tr_msr_prev', patientId: p.id, name: p.name, kana: p.kana || '', date: `${pmo}月10日`, year: py, status: '出席', exercises: {}, tokki: '' });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dashboard', pid: null, t: Date.now() })); return p.id; }, { mOld, mPrev, py: pm.getFullYear(), pmo: pm.getMonth() + 1 });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
const saved = await page.evaluate((pid) => ((JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(p => p.id === pid).personalFile || {}).monthlyServiceRecords || []).map(s => s.month).sort(), pid);
ok(!saved.includes(mPrev), `① 先月分(${mPrev})の控えは作らない (${saved.join(',')})`);
ok(saved.includes(mOld), `② 前からある控え(${mOld})は残る`);
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
