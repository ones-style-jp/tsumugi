// 2026-11-30 ホーム「本日の業務」と上の帯を下へ引く「今日の予定」
//   ① 月末の週: 今日から 1 週間のうち次の月に入る日の予定も「1週間以内」に出る(これまでは今月の末日で切れていた)
//   ② 繰り返しの予定(毎週など)も、その日に当たれば ホームの今日の予定・1週間以内・スマホの「今日の予定」に出る(カレンダーと同じ数え方)
//   ③ 「この日だけ消す」で消した回は出ない／繰り返しの終わりの日を過ぎたら出ない
//   ④ サイドバー「ホーム」の新着の数: 今日の予定(繰り返しの回もふくむ)だけ数え、今日の日付のタスク・申し送りは数えない。「全て既読」で元の数に戻る
//   実行: node scripts/chk_1130home.mjs [--port 4175]   ※見本データだけ。月末まで 7 日より多い日は ① を今月の中の日で見る
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] || '4175'); })();
const r = {};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const add = (s, n) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const T = new Date(); const TODAY = iso(T);
const NEXT = add(TODAY, 3); const crosses = NEXT.slice(0, 7) !== TODAY.slice(0, 7);
const seed = async (page, view, bare) => { await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  await page.evaluate(([TODAY, NEXT, W7, W4, W14, view, bare]) => {
    const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.scheduleEvents = (d.scheduleEvents || []).filter(x => !/^chk_1130h/.test(String(x.id)) && x.date !== TODAY && !x.repeat); // 見本にもとからある今日の予定・繰り返しは外す(数を比べるため)
    d.noticeReads = {};
    const ev = (id, o) => d.scheduleEvents.push({ id: `chk_1130h_${id}`, start: '10:00', end: '11:00', note: '', color: '#3b82f6', _savedAt: Date.now(), ...o });
    if (!bare) {
    ev('one', { date: TODAY, title: '見本の今日だけの予定' });
    ev('next', { date: NEXT, title: '見本の三日後の予定' });
    ev('wk', { date: W7, title: '見本の毎週の予定', repeat: 'weekly', start: '11:00', end: '12:00' });            // 7 日前から毎週 → 今日に当たる
    ev('wk2', { date: W4, title: '見本の毎週その二', repeat: 'weekly', start: '13:00', end: '14:00' });            // 4 日前から毎週 → 3 日後に当たる
    ev('skip', { date: W7, title: '見本の消した回', repeat: 'weekly', start: '15:00', end: '16:00', skipDates: [TODAY] }); // 今日の回だけ消した
    ev('until', { date: W14, title: '見本の終わった繰り返し', repeat: 'weekly', repeatUntil: W7 });                // 先週で終わり
    d.scheduleEvents.push({ id: 'chk_1130h_task', kind: 'task', date: TODAY, title: '見本の今日のタスク', color: '#059669', _savedAt: Date.now() });
    d.scheduleEvents.push({ id: 'chk_1130h_memo', kind: 'memo', date: TODAY, title: '見本の今日の申し送り', note: '', _savedAt: Date.now() }); }
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', view === 'dashboard' ? '1' : '0');
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, t: Date.now() }));
  }, [TODAY, NEXT, add(TODAY, -7), add(TODAY, -4), add(TODAY, -14), view, !!bare]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 400 }).catch(() => {}); };
const b = await chromium.launch();
// PC のホーム
{ const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  const badge = async () => { const tx = await page.locator('button', { hasText: /^ホーム/ }).first().innerText().catch(() => ''); const m = tx.replace(/\s/g, '').match(/ホーム(\d+)/); return m ? Number(m[1]) : 0; };
  await seed(page, 'dashboard', true); const B0 = await badge();
  await seed(page, 'dashboard'); const B1 = await badge(); const t = await page.locator('body').innerText();
  r.home_today_single = /見本の今日だけの予定/.test(t);
  r.home_week_next = /見本の三日後の予定/.test(t);
  r.home_today_repeat = /見本の毎週の予定/.test(t);
  r.home_week_repeat = /見本の毎週その二/.test(t);
  const tt = await page.getByTestId('home-today-events').innerText().catch(() => ''); // 今日の予定の並び
  r.home_skip_hidden = !!tt && !/見本の消した回/.test(tt); r.home_skip_next_week = new RegExp(`${Number(add(TODAY, 7).slice(5, 7))}/${Number(add(TODAY, 7).slice(8))} 見本の消した回`).test(t); // 今日の回は消した → 今日には出ず、次の回(7 日後)が「1週間以内」に 1 行
  r.home_until_hidden = !/見本の終わった繰り返し/.test(t);
  r.badge_counts_events_only = B1 === B0 + 2;
  await page.locator('button', { hasText: /^全て既読$/ }).first().click().catch(() => {}); await page.waitForTimeout(500); const B2 = await badge(); r.badge_clears = B2 === B0;
  r.home_repeat_read = /既読/.test(await page.getByTestId('home-today-event-chk_1130h_wk').innerText().catch(() => ''));
  console.log('① 月をまたぐ週か', crosses, NEXT, '④ 新着の数', { B0, B1, B2 });
  await page.screenshot({ path: `${process.env.S || '.'}/shots/chk_1130home_pc.png` }).catch(() => {});
  await page.context().close(); }
// スマホ: 上の帯を下へ引く「今日の予定」
{ const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  const swipe = (x1, y1, x2, y2) => page.evaluate(([x1, y1, x2, y2]) => { const el = document.elementFromPoint(x1, y1) || document.body; const mk = (type, x, y) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y }); return new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true }); }; el.dispatchEvent(mk('touchstart', x1, y1)); el.dispatchEvent(mk('touchend', x2, y2)); }, [x1, y1, x2, y2]);
  await seed(page, 'diary'); const hdr = await page.locator('header.tsu-app-header').boundingBox();
  await swipe(200, Math.round(hdr.y + 20), 205, Math.round(hdr.y + 140)); await page.waitForTimeout(700);
  const tx = await page.getByTestId('tsu-today-sheet').innerText().catch(() => '');
  r.sheet_open = !!tx; r.sheet_single = /見本の今日だけの予定/.test(tx); r.sheet_repeat = /見本の毎週の予定/.test(tx); r.sheet_skip_hidden = !!tx && !/見本の消した回/.test(tx); r.sheet_until_hidden = !!tx && !/見本の終わった繰り返し/.test(tx);
  await page.context().close(); }
await b.close();
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); process.exit(Object.values(r).every(Boolean) ? 0 : 1);
