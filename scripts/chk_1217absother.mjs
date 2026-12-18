// 2026-12-17 trial771: 欠席理由を「その他」にして内容を書いたとき、休み連絡の「理由」に書いた内容を入れる(本部)
//   ① その他（孫の運動会）→ 理由「孫の運動会」 ② 体調不良（咳）→ 今までどおり「体調不良」 ③ その他(内容なし)→「その他」
//   実行: node scripts/chk_1217absother.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const t = new Date(); const absDay = iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 5));
const run = async (tokki) => {
  const pid = await page.evaluate(({ absDay, tokki }) => {
    const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && !x.endDate);
    p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.pauseHistory = []; d.holidays = [];
    const dd = new Date(absDay + 'T00:00:00'); const md = `${dd.getMonth() + 1}月${dd.getDate()}日`;
    d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === p.id && r.date === md));
    d.ticketRecords.push({ id: `t_ao_${absDay}`, patientId: p.id, name: p.name, kana: p.kana || '', date: md, year: dd.getFullYear(), status: '欠席', tokki, exercises: {} });
    d.faxDataStore = { ...(d.faxDataStore || {}) }; delete d.faxDataStore[`${absDay}_${p.id}`];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return p.id;
  }, { absDay, tokki });
  await page.evaluate(({ pid, absDay }) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'absence_fax', pid, t: Date.now(), ampm: 'AM' })); sessionStorage.setItem('tsumugiOpenFax', JSON.stringify({ type: 'absence', patientId: pid, date: absDay })); }, { pid, absDay });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
  return page.evaluate(() => { const lb = [...document.querySelectorAll('span')].find(s => s.textContent.trim() === '理由：'); const inp = lb && lb.parentElement.querySelector('input'); return inp ? inp.value : null; });
};
const r1 = await run('その他（孫の運動会）'); ok(r1 === '孫の運動会', `① その他（内容）→ 理由は書いた内容 (${r1})`);
const r2 = await run('体調不良（咳）'); ok(r2 === '体調不良', `② ほかの分類は今までどおり分類だけ (${r2})`);
const r3 = await run('その他'); ok(r3 === 'その他', `③ 内容のないその他は「その他」 (${r3})`);
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
