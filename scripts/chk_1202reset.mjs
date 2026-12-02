// 2026-12-02 1202b(本部「タスクの時刻をリセットしても、一度入れた時刻が消えない」)
//   ① 日付・時刻の欄の「最初の値」(defaultValue)が空 → フォームのリセット(最初の値に戻す動き)で空になる
//   ② カレンダーのタスク・予定の時刻の「×」で時刻が消え、保存して開き直しても空のまま
//   実行: node scripts/chk_1202reset.mjs [--port 4175]   ※見本データだけ
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const PHONE = process.argv.includes('--phone');
const r = {};
const b = await chromium.launch(); const ctx = await b.newContext(PHONE ? { viewport: { width: 390, height: 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.scheduleEvents = (d.scheduleEvents || []).filter(x => !/^検査 1202/.test(String(x.title || ''))); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 400 }).catch(() => {});
const reset = (loc) => loc.evaluate(el => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, el.defaultValue); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
// ① タスクの時刻
console.log('step1');
await page.getByTestId('sch-add').click(); await page.waitForTimeout(400); await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(300);
await page.locator('[data-testid="sch-modal"] input').first().fill('検査 1202 タスク');
const st = page.getByTestId('sch-start-time'); await st.fill('10:30'); await page.waitForTimeout(300);
r.time_set = (await st.inputValue()) === '10:30';
r.default_empty = (await st.evaluate(el => el.defaultValue)) === '';
await reset(st); await page.waitForTimeout(300); r.reset_clears = (await st.inputValue()) === '';
// ② ×
await st.fill('09:15'); await page.waitForTimeout(300); r.x_shown = (await page.getByTestId('sch-start-time-clear').count()) === 1;
await page.getByTestId('sch-start-time-clear').click(); await page.waitForTimeout(300); r.x_clears = (await st.inputValue()) === '' && (await page.getByTestId('sch-start-time-clear').count()) === 0;
await st.fill('11:00'); await page.waitForTimeout(200); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(800);
let ev = await page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []).find(x => x.title === '検査 1202 タスク'));
r.saved_time = !!ev && ev.start === '11:00';
// 開き直して × → 保存 → 空のまま
await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() })));
const opened = await page.locator('text=検査 1202 タスク').first().click().then(() => true).catch(() => false); await page.waitForTimeout(400);
if (opened) { await page.locator('button:visible', { hasText: /^編集$/ }).last().click().catch(() => {}); await page.waitForTimeout(400); }
if (await page.getByTestId('sch-start-time-clear').count()) { await page.getByTestId('sch-start-time-clear').click(); await page.waitForTimeout(200); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(800);
  ev = await page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []).find(x => x.title === '検査 1202 タスク')); r.saved_cleared = !!ev && !ev.start; }
else r.saved_cleared = false;
// ③ 予定の終了の時刻と日付の欄(ほかの日付の欄も同じ仕組み)
await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 400 }).catch(() => {});
await page.getByTestId('sch-add').click(); await page.waitForTimeout(400); await page.getByTestId('sch-kind-event').click().catch(() => {}); await page.waitForTimeout(200);
const et = page.getByTestId('sch-end-time'); await page.getByTestId('sch-start-time').fill('13:00'); await et.fill('14:00'); await page.waitForTimeout(200);
await reset(et); await page.waitForTimeout(200); r.end_reset_clears = (await et.inputValue()) === '';
r.date_default_empty = await page.getByTestId('sch-start-date').evaluate(el => el.defaultValue === '' && el.value !== '');
await page.getByTestId('sch-modal-close').click().catch(() => {});
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.scheduleEvents = (d.scheduleEvents || []).filter(x => !/^検査 1202/.test(String(x.title || ''))); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
await b.close();
const ok = Object.values(r).every(Boolean); console.log(r, ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
