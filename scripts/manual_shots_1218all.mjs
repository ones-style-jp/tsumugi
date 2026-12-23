// 2026-12-18 マニュアル全体の撮り直し(試験版 trial776/777 の形・見本データだけ)
//   使い方(buildenv2 で): node --import ./chk/shot_fictional.mjs chk/manual_shots_1218all.mjs --base http://localhost:4175 --out <dir> [--only a,b,c]
//   見本の名刺・写真・CSV は --assets <フォルダ> で渡す(card_front.jpg / photo.jpg / meibo.csv・架空の内容)。--only で手順を選ぶ(後ろの *2/*3 が直した版)。
//   見本(VITE_E2E_DEMO=1)のビルドだけで動かす。本物の店舗・クラウドには書かない。
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4175'); const OUT = arg('--out', 'public/manual/img'); const ONLY = (arg('--only', '') || '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const NG = /扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川|田中|高橋/;
const VP = { pcTall: { width: 1500, height: 1400 }, phone: { width: 393, height: 852 }, pc: { width: 1366, height: 900 }, ipad: { width: 1180, height: 820 }, ipadV: { width: 820, height: 1180 } };
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
let ctx = null, page = null;
const open = async (kind = 'pc', opts = {}) => {
  if (ctx) await ctx.close().catch(() => {});
  ctx = await b.newContext({ viewport: VP[kind] || VP.pc, deviceScaleFactor: 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(opts.ipad ? { userAgent: IPAD_UA, hasTouch: true, isMobile: false } : {}), ...(opts.phone ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript((e2e) => { window.__tsumugiE2E = { ...(window.__tsumugiE2E || {}), ...e2e }; if (e2e._touch) { try { Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); } catch {} } }, { handoverTest: true, ...(opts.e2e || {}), ...(opts.ipad ? { _touch: true } : {}) });
  page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {}));
  return page;
};
const guard = async () => { const t = await page.locator('body').innerText().catch(() => ''); const m = t.match(NG); if (m) throw new Error('実在の名前らしき文字: ' + m[0]); };
const shot = async (name, loc, o = {}) => { await page.waitForTimeout(o.wait ?? 400); await guard(); const p = path.join(OUT, name + '.jpg');
  if (loc) await loc.screenshot({ path: p, type: 'jpeg', quality: 82 }); else await page.screenshot({ path: p, type: 'jpeg', quality: 82, fullPage: !!o.full, clip: o.clip }); console.log('shot', name); };
const btn = (re) => page.locator('button:visible', { hasText: re }).first();
const click = async (re, t = 4000) => { await btn(re).click({ timeout: t }); await page.waitForTimeout(500); };
const tryClick = async (re, t = 2500) => { try { await click(re, t); return true; } catch { return false; } };
const tid = (id) => page.getByTestId(id).first();
// 見本データの準備(端末の中だけ)
const seed = async (fn, arg) => {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await page.evaluate(([fnSrc, arg]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
    const nm = '（見本）つむぎデイサービス'; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), name: nm, facilityName: nm, phone: '03-0000-0000', fax: '03-0000-0001', officeNumber: '1300000001' };
    d._lastSync = { at: Date.now() - 3 * 60000, device: '見本の端末1', by: '見本 管理者' };
    const ps = d.patients.filter(x => x.status === '利用中'); const out = { ps: ps.map(p => p.id), names: ps.map(p => p.name) };
    if (fnSrc) { const f = new Function('d', 'out', 'arg', fnSrc); f(d, out, arg); }
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1');
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 管理者', roleLabel: '管理者' }));
    return out; }, [fn ? [].concat(fn).map(f => `(${f.toString()})(d, out, arg);`).join('\n') : '', arg || null]);
  return ids;
};
const go = async (view, pid = null, extra = {}) => { await page.evaluate(([view, pid, extra]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, t: Date.now(), ...extra })), [view, pid, extra]);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };

// 文字を含む小窓(白い角丸の箱)の枠を探して切り抜く
const cardBox = async (text) => page.evaluate((text) => { const ts = [].concat(text); const has = (e) => ts.every(t => (e.innerText || '').includes(t)); const all = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && has(e); });
  const leaf = all.filter(e => ![...e.children].some(c => has(c))).pop(); let e = leaf;
  while (e && e !== document.body) { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); if ((cs.backgroundColor === 'rgb(255, 255, 255)') && parseFloat(cs.borderTopLeftRadius) >= 8 && r.width < window.innerWidth * 0.95 && r.width > 200) return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, window.innerHeight - r.y) }; e = e.parentElement; } return null; }, text);
const shotCard = async (name, text, pad = 6) => { const bx = await cardBox(text); if (!bx) { console.log('card not found', name, text); return shot(name); } return shot(name, null, { clip: { x: Math.max(0, bx.x - pad), y: Math.max(0, bx.y - pad), width: bx.width + pad * 2, height: bx.height + pad * 2 } }); };
const steps = {};
const S = (name, fn) => { steps[name] = fn; };
// ------------------------------------------------------------------
S('basic', async () => {
  await open('pc'); await seed();
  await go('dashboard');
  const av = page.getByText(/アプリ版/).first(); await av.scrollIntoViewIfNeeded().catch(() => {});
  await shot('new_01_app_version', av.locator('xpath=..'));
  await shot('new_03_topbar', null, { clip: { x: 683, y: 0, width: 683, height: 64 } });
  if (await tryClick(/スタッフ切替/)) { await shot('staff_switch'); await tryClick(/スタッフ切替/); }
  if (await tryClick(/^表示設定$/)) { await shot('new_04_home_settings'); await page.keyboard.press('Escape'); await tryClick(/^閉じる$/, 800); }
  for (const [v, n] of [['schedule', 'staff_schedule'], ['record', 'staff_record'], ['print', 'staff_renraku'], ['diary', 'staff_diary'], ['cmmaster', 'staff_cmmaster'], ['family_admin', 'staff_family_admin']]) { try { await go(v); await shot(n); } catch (e) { console.log('skip', n, e.message.slice(0, 120)); } }
  try { await go('dash_operation'); await shot('staff_dash_operation', null, { full: true }); } catch (e) { console.log('skip dash_operation', e.message.slice(0, 120)); }
  await go('settings');
  for (const [t, n] of [['LIFE連携', 'staff_settings_life'], ['サービス提供内容', 'staff_settings_record'], ['日誌', 'staff_settings_diary'], ['システム', 'new_21_system'], ['ログイン・管理者', 'new_21_login_admin']]) { try { await click(new RegExp('^' + t + '$')); await page.waitForTimeout(500); await shot(n); } catch (e) { console.log('skip', n, e.message.slice(0, 120)); } }
});
S('login', async () => {
  await open('ipadV'); await page.goto(BASE + '/#stafflogin', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await shot('new_02_login');
  await open('ipad'); await page.goto(BASE + '/#picker', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await shot('new_02_who');
});

const dumpBtns = async (tag) => { const t = await page.locator('button:visible').allInnerTexts().catch(() => []); console.log('BTNS', tag, JSON.stringify(t.map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 80))); };
const rowOf = (name) => page.locator('tr', { has: page.getByText(name, { exact: true }) }).first();
const fillCell = async (inp, v) => { await inp.click(); await inp.fill(''); await inp.type(v, { delay: 20 }); await inp.press('Tab'); await page.waitForTimeout(300); };
S('record', async () => {
  await open('pc'); const ids = await seed();
  await go('record', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500);
  const rows = page.locator('tbody tr'); const n = await rows.count(); console.log('rows', n);
  const vals = [['36.5', '128/76', '72'], ['36.3', '152/88', '78'], ['36.6', '118/70', '66'], ['36.4', '134/80', '70']];
  const kp = async (re) => { await page.locator('button:visible', { hasText: re }).last().click(); await page.waitForTimeout(250); };
  const typeSeq = async (arr) => { for (let j = 0; j < arr.length; j++) { await page.keyboard.type(arr[j], { delay: 30 }); await kp(j < arr.length - 1 ? /^次へ$/ : /^確定$/); } };
  for (let i = 0; i < Math.min(4, n); i++) { await rows.nth(i).locator('input:visible').first().click(); await page.waitForTimeout(400); await typeSeq(vals[i]); }
  await page.waitForTimeout(800);
  // 2 行目を再検
  const re = rows.nth(1).locator('button:visible', { hasText: /^再/ }).first();
  await re.click(); await page.waitForTimeout(600);
  if (await tid('bp-re-go').count()) { await tid('bp-re-go').click(); await page.waitForTimeout(600); } else { await dumpBtns('bp-re'); }
  await tid('bp-re-close').click({ timeout: 1500 }).catch(() => {}); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  { await rows.nth(1).locator('input:visible').first().click(); await page.waitForTimeout(300); await kp(/^次へ$/); await typeSeq(['136/82', '74']); }
  await page.waitForTimeout(800);
  await shot('staff_record');
  const box = await rows.nth(0).boundingBox(); const box2 = await rows.nth(3).boundingBox();
  if (box && box2) await shot('staff_record_bp_recheck', null, { clip: { x: Math.max(0, box.x), y: Math.max(0, box.y - 50), width: Math.min(1000, 1366 - box.x), height: box2.y + box2.height - box.y + 50 } });
  await rows.nth(1).locator('button:visible', { hasText: /^再/ }).first().click(); await page.waitForTimeout(700);
  if (await tid('bp-re-pop').count()) { const inner = tid('bp-re-pop').locator('xpath=./*[1]'); await shot('dec_bp_recheck', (await inner.count()) ? inner : tid('bp-re-pop')); } else await dumpBtns('re1');
  await tid('bp-re-close').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(300);
  // 全画面の帯
  const fs = page.locator('main button:visible, button:visible', { hasText: /^全画面$/ });
  const k = await fs.count(); if (k) { await fs.nth(k - 1).click(); await page.waitForTimeout(1200); await shot('new_03_fullscreen_bar', null, { clip: { x: 0, y: 0, width: 1366, height: 150 } }); await tryClick(/通常画面/, 1500); }
  // 欠席 → 出席(特記の確かめ)
  if (ONLY.includes('record_fs')) return;
});
S('tokki', async () => {
  await open('pc'); await seed();
  await go('record', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500);
  const nm3 = (await page.locator('tbody tr').nth(2).locator('td').first().innerText()).replace(/体力測定/g, '').replace(/\s+/g, '').trim(); console.log('nm3', nm3);
  const r3 = page.locator('tbody tr').filter({ has: page.locator('td').first().filter({ hasText: new RegExp(nm3.split('').join('\\s*')) }) }).first(); const sel = r3.locator('select').first();
  await sel.selectOption('欠席'); await page.waitForTimeout(900); await page.screenshot({ path: OUT + '/_dbg_absent.jpg', type: 'jpeg' }); await dumpBtns('after-absent');
  await page.locator('button:visible, span:visible, div:visible', { hasText: /^体調不良$/ }).last().click(); await page.locator('textarea:visible').last().fill('微熱のため（見本）').catch(() => {});
  await page.locator('button:visible', { hasText: /^確定$/ }).last().click(); await page.waitForTimeout(900);
  for (const re of [/^閉じる$/, /^あとで$/]) await tryClick(re, 600);
  await r3.locator('select').first().selectOption('出席'); await page.waitForTimeout(900);
  if (await tid('tokki-ask').count()) { const inn = tid('tokki-ask').locator('xpath=./*[1]'); await shot('new_07_tokki_ask', (await inn.count()) ? inn : null); } else await dumpBtns('tokki-ask');
});
S('kibun', async () => {
  await open('ipad', { ipad: true }); await seed();
  await go('record', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500);
  const r = page.locator('tbody tr').first(); const plus = r.locator('button:visible', { hasText: /通所/ }).first();
  if (await plus.count()) { await plus.click(); } else { await dumpBtns('kibun-plus'); }
  await page.waitForTimeout(700);
  const g = tid('kibun-grid'); if (await g.count()) { await g.locator('button').first().click(); await page.waitForTimeout(600); }
  if (await tid('kibun-note').count()) { { const kn = tid('kibun-note'); const ta = (await kn.evaluate(e => /TEXTAREA|INPUT/.test(e.tagName))) ? kn : kn.locator('textarea, input[type=text]').first(); await ta.click().catch(() => {}); await ta.fill('朝から少し眠そう（見本）').catch(e => console.log('kn', e.message.slice(0, 80))); await page.waitForTimeout(400); } await shot('new_07_kibun_note'); } else await dumpBtns('kibun');
});

// 送迎表の見本: 今週(月〜土)の午前・午後に、車 3 台(時間・運転者・到着)/徒歩/その他/未割当 をそろえる
const seedTransport = (d) => {
  const pad = (n) => String(n).padStart(2, '0'); const isoOf = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'car1', name: '1号車', type: '', cap: '6' }, { id: 'car2', name: '2号車', type: '', cap: '6' }, { id: 'car3', name: '3号車', type: '', cap: '6' }];
  const st = (d.diarySettings.staff || []).filter(x => x && x.name).map(x => x.name); const drv = [st[1] || '見本A', st[3] || st[2] || '見本B', st[4] || '見本D'];
  const today = new Date(); today.setHours(0, 0, 0, 0); const mon = new Date(today); mon.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const ps = d.patients.filter(x => x.status === '利用中');
  d.transportPlans = {};
  for (let k = 0; k < 6; k++) { const dt = new Date(mon); dt.setDate(mon.getDate() + k); const iso = isoOf(dt); const dow = dt.getDay();
    ['AM', 'PM'].forEach(sl => { const come = ps.filter(p => { const v = (p.scheduleAmPm || [])[dow]; return v === sl || v === '1日'; }); if (come.length < 4) return;
      const walk = come.slice(0, come.length > 8 ? 2 : 1); const oth = come.slice(walk.length, walk.length + 1); const un = come.slice(walk.length + 1, walk.length + 1 + (come.length > 10 ? 2 : 1)); const ride = come.slice(walk.length + 1 + un.length);
      const cars = { car1: [], car2: [], car3: [] }; const per = Math.ceil(ride.length / 3) || 1; const st0 = sl === 'AM' ? 8 * 60 + 30 : 13 * 60;
      ride.forEach((p, i) => { const c = ['car1', 'car2', 'car3'][Math.min(2, Math.floor(i / per))]; const pos = cars[c].length; const mm = st0 + pos * 8 + (c === 'car2' ? 5 : c === 'car3' ? 10 : 0); cars[c].push({ pid: p.id, t: `${Math.floor(mm / 60)}:${pad(mm % 60)}` }); });
      const arrive = {}; Object.keys(cars).forEach(c => { const n = cars[c].length; const mm = st0 + (n ? (n - 1) * 8 : 0) + (c === 'car2' ? 5 : c === 'car3' ? 10 : 0) + 15; arrive[c] = `${Math.floor(mm / 60)}:${pad(mm % 60)}`; });
      const wt = sl === 'AM' ? '9:05' : '13:35';
      d.transportPlans[`${iso}_${sl}`] = { cars, walkers: walk.map(p => ({ pid: p.id, t: wt })), others: oth.map(p => ({ pid: p.id, t: '' })), un: un.map(p => ({ pid: p.id, t: '' })),
        driver: { car1: drv[0], car2: drv[1], car3: drv[2] }, arrive, memo: '', _savedAt: Date.now() }; }); }
};
S('transport', async () => {
  await open('pcTall'); await seed(seedTransport); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0'));
  await go('transport'); await page.waitForTimeout(800);
  await shot('staff_transport');
  await open('pc'); await seed(seedTransport);
  await go('transport'); await page.waitForTimeout(800);
  await shot('nov_transport', null, { clip: { x: 256, y: 0, width: 1110, height: 560 } });
  await open('phone', { phone: true }); await seed(seedTransport);
  await go('transport'); await page.waitForTimeout(800); await tryClick(/停車中です/, 2500); await tryClick(/^AM$/, 1500); await page.waitForTimeout(500);
  await shot('trial_tp_phone_ap');
  await page.evaluate(() => window.scrollBy(0, 99999)); const sc = page.locator('main, [data-tsu-scroll], .overflow-y-auto').first(); await sc.evaluate(el => { el.scrollTop = el.scrollHeight; }).catch(() => {}); await page.waitForTimeout(500);
  await shot('new_10_phone_bottom');
});

// 予定・申し送り・タスク・休み・送迎時間の変更の見本
const seedHome = (d, out) => {
  const pad = (n) => String(n).padStart(2, '0'); const t = new Date(); const iso = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; const ym = iso.slice(0, 7);
  const isoAdd = (k) => { const x = new Date(t); x.setDate(x.getDate() + k); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const ps = d.patients.filter(x => x.status === '利用中'); const A = ps[2], B = ps[5];
  d.scheduleEvents = [
    { id: 'ev_m1', date: iso, start: '14:00', end: '14:30', title: '担当者会議', label: '担当者会議', color: '#3b82f6', patientId: A.id, meet: { locationType: '自宅' }, _savedAt: Date.now() },
    { id: 'ev_m2', date: isoAdd(3), start: '10:00', end: '11:00', title: '契約', label: '契約', color: '#ef4444', patientId: B.id, _savedAt: Date.now() },
    { id: 'ev_m3', date: isoAdd(-10), start: '15:00', end: '15:30', title: '避難訓練', label: '避難訓練', color: '#f59e0b', repeat: 'monthly', _savedAt: Date.now() },
    { id: 'ev_m4', date: isoAdd(-2), start: '', end: '', title: '見学（見本）', label: '見学', color: '#10b981', _savedAt: Date.now() },
    { id: 'ev_k1', kind: 'memo', date: iso, title: '午後の送迎は2号車が点検のため1台少なめ（見本）', _savedAt: Date.now() },
    { id: 'ev_k2', kind: 'task', date: iso, title: '月末の請求の確認（見本）', _savedAt: Date.now() },
  ];
  // 休み未連絡: 今日の午前に来る方 1 名を欠席に
  const dow = t.getDay(); const absP = ps.find(p => (p.scheduleAmPm || [])[dow] === 'AM' && p.id !== A.id);
  if (absP) { d.monthlyShifts = d.monthlyShifts || {}; d.monthlyShifts[ym] = d.monthlyShifts[ym] || {}; d.monthlyShifts[ym][absP.id] = { ...(d.monthlyShifts[ym][absP.id] || {}), [`${t.getDate()}_AM`]: '欠席' }; }
  // 送迎時間の変更: 今日の午前の送迎表に「配った控え」と「連絡帳で渡した時間」をつける
  const k = `${iso}_AM`; const pl = (d.transportPlans || {})[k];
  if (pl) { pl._base = JSON.parse(JSON.stringify({ cars: pl.cars, walkers: pl.walkers, others: pl.others })); const all = Object.values(pl.cars).flat();
    pl._cbT = {}; all.slice(0, 3).forEach((m, i) => { pl._cbT[m.pid] = ['8:20', '8:30', '8:25'][i]; });
    if (all[0]) pl._telDone = { [all[0].pid]: { ck: '0', on: true, t: Date.now() } }; }
  out.absName = absP && absP.name;
};
S('home', async () => {
  await open('pc'); await seed([seedTransport, seedHome]);
  await go('dashboard'); await page.waitForTimeout(800);
  await shot('new_04_home_alerts');
  const ev = page.getByText(/担当者会議/).first(); if (await ev.count()) { await ev.click().catch(() => {}); await page.waitForTimeout(700); await shotCard('home_event_detail', '会議の準備'); await page.keyboard.press('Escape'); await tryClick(/^閉じる$/, 800); }
  await go('schedule'); await page.waitForTimeout(800); await shot('staff_schedule');
  await go('transport'); await page.waitForTimeout(800);
  if (await tryClick(/未対応/, 2500)) { await page.waitForTimeout(700); await shotCard('trial_tp_chg_colors', '配布後に時間が変わった方'); } else await dumpBtns('tp-notice');
});
S('settings2', async () => {
  await open('pc'); await seed((d) => { const p = d.patients.find(x => x.status === '利用中'); d.patients.push({ ...JSON.parse(JSON.stringify(p)), id: 99001, startDate: '2026-12-01' }); });
  await go('settings');
  for (const [t, n] of [['system', 'new_21_system'], ['login', 'new_21_login_admin']]) { try { await tid('settings-vtab-' + t).click(); await page.waitForTimeout(800); await shot(n); } catch (e) { console.log('skip', n, e.message.slice(0, 120)); } }
  try { await tid('settings-vtab-record').click(); await page.waitForTimeout(800); await shot('staff_settings_record'); } catch (e) { console.log('skip rec', e.message.slice(0, 100)); }
  try { await tid('settings-vtab-data').click(); await page.waitForTimeout(800); await dumpBtns('data');
    await page.getByText(/一括削除（管理者用）/).first().click(); await page.waitForTimeout(800); await dumpBtns('bulkdel');
    await page.getByText(/^重複候補/).first().click(); await page.waitForTimeout(800); await shot('new_21_dup_candidates'); } catch (e) { console.log('skip dup', e.message.slice(0, 160)); }
});

const enterVitals = async () => {
  await go('record', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500);
  const rows = page.locator('tbody tr');
  const kp = async (re) => { await page.locator('button:visible', { hasText: re }).last().click(); await page.waitForTimeout(250); };
  const typeSeq = async (arr) => { for (let j = 0; j < arr.length; j++) { await page.keyboard.type(arr[j], { delay: 30 }); await kp(j < arr.length - 1 ? /^次へ$/ : /^確定$/); } };
  const vals = [['36.5', '128/76', '72'], ['36.3', '152/88', '78'], ['36.6', '118/70', '66'], ['36.4', '134/80', '70']];
  for (let i = 0; i < 4; i++) { await rows.nth(i).locator('input:visible').first().click(); await page.waitForTimeout(400); await typeSeq(vals[i]); }
  await rows.nth(1).locator('button:visible', { hasText: /^再/ }).first().click(); await page.waitForTimeout(600);
  if (await tid('bp-re-go').count()) { await tid('bp-re-go').click(); await page.waitForTimeout(600); }
  await tid('bp-re-close').click({ timeout: 1000 }).catch(() => {});
  await rows.nth(1).locator('input:visible').first().click(); await page.waitForTimeout(300); await kp(/^次へ$/); await typeSeq(['136/82', '74']);
  await tryClick(/^保存$/, 2000); await page.waitForTimeout(1200);
};
S('flow', async () => {
  await open('pc'); await seed([seedTransport, seedHome]);
  await enterVitals();
  await go('print', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500); await page.waitForTimeout(1200);
  await shot('staff_renraku');
  if (await tryClick(/^印刷設定$/)) { await page.waitForTimeout(500); await dumpBtns('printset');
    await tryClick(/^1面/, 1500); await page.waitForTimeout(300);
    const sel = page.locator('select:visible'); const n = await sel.count(); for (let i = 0; i < n; i++) { const opts = await sel.nth(i).locator('option').allInnerTexts(); const b6 = opts.find(o => /B6/.test(o)); if (b6) { await sel.nth(i).selectOption({ label: b6 }); break; } }
    await tryClick(/B6/, 1000); await page.waitForTimeout(600); await shot('new_08_print_b6'); await tryClick(/^印刷設定$/, 1000); }
  if (await tryClick(/^各種入力$/)) { await page.waitForTimeout(600); await shotCard('trial_cb_hub', ['次回予定', '連絡事項', '項目']); await dumpBtns('cbhub');
    if (await tryClick(/次回予定/, 2000)) { await page.waitForTimeout(700); await shot('trial_cb_nextjump'); } await page.keyboard.press('Escape'); }
  await go('diary', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500); await page.waitForTimeout(1200);
  await shot('staff_diary');
  await page.getByText('迎え', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800); await shotCard('new_09_pickup_assign', '適用');
});

const ASSET = (n) => path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'shots_all', 'assets', n);
const ASSETS = arg('--assets', ''); const asset = (n) => ASSETS ? path.join(ASSETS, n) : ASSET(n);
const innerOf = async (testid) => { const t = tid(testid); const inn = t.locator('xpath=./*[1]'); return (await inn.count()) ? inn : t; };
S('login2', async () => {
  await open('ipadV'); await page.route('**/api/staff-auth', () => {}); await page.goto(BASE + '/#stafflogin', { waitUntil: 'load' }); await page.waitForTimeout(1800); await shot('new_02_login');
});
S('appver', async () => {
  await open('pc'); await seed(); await go('dashboard');
  const av = page.getByText(/アプリ版/).first(); await av.scrollIntoViewIfNeeded().catch(() => {});
  await av.evaluate(el => { const w = document.createTreeWalker(el.parentElement, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) n.nodeValue = n.nodeValue.replace(/upd-[0-9a-z-]+|trial\d+[a-z]?/g, 'upd-2026-1218a'); });
  const bx = await av.locator('xpath=..').boundingBox(); await shot('new_01_app_version', null, { clip: { x: 0, y: Math.max(0, bx.y - 60), width: 256, height: bx.height + 90 } });
});
S('tpcopy', async () => {
  await open('pc'); await seed(seedTransport); await go('transport');
  await tid('tp-copy-prev').click(); await page.waitForTimeout(700); await shot('new_10_copy', await innerOf('tp-copy-ask'));
});
S('furikae', async () => {
  await open('pcTall'); await seed([seedTransport, (d) => { const t = new Date(); const pad = (n) => String(n).padStart(2, '0'); const mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7)); const ym = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}`;
    const ps = d.patients.filter(x => x.status === '利用中' && (x.scheduleAmPm || [])[1] === 'AM'); const p = ps[ps.length - 1]; if (!p) return; d.monthlyShifts = d.monthlyShifts || {}; d.monthlyShifts[ym] = d.monthlyShifts[ym] || {}; d.monthlyShifts[ym][p.id] = { ...(d.monthlyShifts[ym][p.id] || {}), [`${mon.getDate()}_AM`]: '欠席' };
    const key = Object.keys(d.transportPlans).sort()[0]; const pl = d.transportPlans[key]; ['walkers', 'others', 'un'].forEach(k => { pl[k] = (pl[k] || []).filter(x => x.pid !== p.id); }); Object.keys(pl.cars).forEach(c => { pl.cars[c] = pl.cars[c].filter(x => x.pid !== p.id); }); }]);
  await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go('transport'); await page.waitForTimeout(800);
  const sm = page.locator('summary:visible', { hasText: /^休み/ }).first(); if (!(await sm.count())) { console.log('no 休み summary'); return; }
  await sm.click(); await page.waitForTimeout(500);
  const det = sm.locator('xpath=..'); const nm = det.locator('[draggable="true"]').first(); console.log('drag items', await det.locator('[draggable="true"]').count());
  const target = page.locator('[data-testid^="tp-car-"], td').nth(20);
  const cars = page.getByText(/^2号車/).nth(2);
  const src = (await nm.count()) ? nm : det.locator('div,span,li').last();
  const a = await src.boundingBox(); const bt = await cars.boundingBox(); console.log('boxes', !!a, !!bt);
  if (a && bt) { await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(a.x + (bt.x + 40 - a.x) * i / 12, a.y + (bt.y + 30 - a.y) * i / 12); await page.waitForTimeout(40); } await page.mouse.up(); await page.waitForTimeout(900); }
  await page.screenshot({ path: OUT + '/_dbg_furikae.jpg', type: 'jpeg' }); const fbx = await cardBox(['振替']); console.log('fk', JSON.stringify(fbx)); if (fbx) await shotCard('new_10_furikae_drag', ['振替']);
});
S('fitdraft', async () => {
  await open('ipad', { ipad: true }); const ids = await seed((d, out) => { const pad = (n) => String(n).padStart(2, '0'); const t = new Date(); const iso = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
    localStorage.setItem('tsumugiFitDraft', JSON.stringify({ store: '', pid: out.ps[1], date: iso, values: { grip: '24.5', tug: '9.8' }, notes: {}, memo: '', t: Date.now() })); });
  await go('fitness'); await page.waitForTimeout(800);
  if (await tid('fit-draft-ask').count()) await shot('new_11_fit_draft', await innerOf('fit-draft-ask')); else { await page.screenshot({ path: OUT + '/_dbg_fit.jpg', type: 'jpeg' }); console.log('no fit-draft-ask'); }
  await tid('fit-draft-back').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(800);
  await shot('staff_fitness');
});
S('tanto', async () => {
  await open('pc'); await seed(); await go('absence_fax'); await page.waitForTimeout(800);
  const sel = page.locator('select:visible').filter({ has: page.locator('option', { hasText: /その他（名前と職種/ }) }).first();
  if (!(await sel.count())) { await page.screenshot({ path: OUT + '/_dbg_tanto.jpg', type: 'jpeg' }); console.log('no tanto select'); return; }
  await sel.selectOption('__other'); await page.waitForTimeout(500);
  const o = tid('fax-mgr-other'); await o.locator('input').first().fill('見本 一子').catch(() => {}); await o.locator('input').nth(1).fill('看護師').catch(() => {});
  const box = await o.locator('xpath=ancestor::div[contains(@style,"280")][1]').boundingBox().catch(() => null) || await o.boundingBox();
  await shot('new_12_tanto_list', null, { clip: { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: box.height + 20 } });
});
S('roster', async () => {
  await open('pc'); await seed(); await go('roster'); await page.waitForTimeout(900);
  const cell = tid('roster-root').locator('td').nth(12); await cell.click().catch(() => {}); await page.waitForTimeout(700);
  const box = await cardBox(['勤務区分', '閉じる']); if (box) await shotCard('new_13_kubun_popup', ['勤務区分', '閉じる']); else { await page.screenshot({ path: OUT + '/_dbg_roster.jpg', type: 'jpeg' }); await dumpBtns('roster'); }
});
S('jisseki', async () => {
  await open('pc'); await seed(); await go('jisseki'); await page.waitForTimeout(900);
  if (await tryClick(/^利用者ごと$/)) { await page.waitForTimeout(800); await shot('new_14_riyosha_goto'); } else { await dumpBtns('jisseki'); }
});
S('ikkatsu', async () => {
  await open('pc'); await seed(); await go('monitoring'); await page.waitForTimeout(900);
  await tid('mon-bulk-confirm').click({ timeout: 3000 }).catch(e => console.log('bulk', e.message.slice(0, 80))); await page.waitForTimeout(800);
  const bx = await cardBox(['まとめて確定']); if (bx) await shotCard('new_15_ikkatsu_confirm', ['まとめて確定']); else { await page.screenshot({ path: OUT + '/_dbg_ikk.jpg', type: 'jpeg' }); await dumpBtns('ikk'); }
});
S('masternew', async () => {
  await open('pc'); await seed(); await go('master'); await page.waitForTimeout(800);
  await shot('staff_master', null, { clip: { x: 0, y: 0, width: 256, height: 900 } });
  if (await tryClick(/^(＋\s*)?新規/)) { await page.waitForTimeout(700); await shotCard('new_16_new_patient', ['新規利用者の追加']); await tryClick(/^キャンセル$|^閉じる$/, 1000); await page.keyboard.press('Escape'); }
  await go('master');
  if (await tid('csv-open').count()) { await tid('csv-open').click(); await page.waitForTimeout(700);
    const fi = page.locator('input[type=file]'); const k = await fi.count(); for (let i = 0; i < k; i++) { const acc = (await fi.nth(i).getAttribute('accept')) || ''; if (/csv/i.test(acc)) { await fi.nth(i).setInputFiles(asset('meibo.csv')); break; } }
    await page.waitForTimeout(1200); await shotCard('new_16_csv_keep', ['CSV']); await page.screenshot({ path: OUT + '/_dbg_csv.jpg', type: 'jpeg' }); }
});
S('masterpid', async () => {
  await open('pc'); const ids = await seed((d) => { const p = d.patients.find(x => x.id === 3); if (p) { p.status = '休止'; p.pauseHistory = [{ fromDate: '2026-12-01', reason: '入院のため（見本）' }]; } });
  await go('master', ids.ps[0]); await page.waitForTimeout(900); await shot('staff_master_detail');
  for (const [re, n] of [[/^サービス提供内容$/, 'staff_master_service'], [/^変更履歴$/, 'staff_master_history'], [/^アカウント管理$/, 'staff_master_account']]) { if (await tryClick(re)) { await page.waitForTimeout(700); await shot(n); } else console.log('tab?', n); }
  await go('master', 3); await page.waitForTimeout(900); await tryClick(/^サービス提供内容$/); await page.waitForTimeout(700);
  if (await tid('pause-resume-btn').count()) { await tid('pause-resume-btn').click(); await page.waitForTimeout(700); await page.screenshot({ path: OUT + '/new_16_pause_band.jpg', type: 'jpeg', quality: 82 }); console.log('shot new_16_pause_band (full)'); } else { await page.screenshot({ path: OUT + '/_dbg_pause.jpg', type: 'jpeg' }); }
});
S('period', async () => {
  await open('pc'); const ids = await seed(); await go('ticket', ids.ps[0]); await page.waitForTimeout(900);
  if (await tryClick(/期間出力/)) { await page.waitForTimeout(700); await shot('new_16_period_out', null, { clip: { x: 256, y: 0, width: 1110, height: 420 } }); } else await dumpBtns('ticket');
});
S('rel', async () => {
  await open('pc'); await seed(); await go('cmmaster'); await page.waitForTimeout(800);
  await tid('rel-list-open').click(); await page.waitForTimeout(700); await shot('_rel_a', await innerOf('rel-list'));
  await tid('rel-list-new').click().catch(() => {}); await page.waitForTimeout(700); await shot('_rel_b');
  const card = page.locator('input[type=file]'); console.log('files', await card.count());
});
S('meishi', async () => {
  await open('pc'); await seed(); await go('cmmaster'); await page.waitForTimeout(800);
  const fc = page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null);
  await page.locator('button:visible', { hasText: /^名刺$/ }).first().click(); await page.waitForTimeout(600); await dumpBtns('meishi1');
  let ch = await fc; if (!ch) { const fc2 = page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null); await tryClick(/撮る|写真|選ぶ|追加/, 1500); ch = await fc2; }
  if (!ch) { await page.screenshot({ path: OUT + '/_dbg_meishi.jpg', type: 'jpeg' }); return; }
  await ch.setFiles(asset('card_front.jpg')); await page.waitForTimeout(1500); await dumpBtns('meishi-rot');
  await page.screenshot({ path: OUT + '/_dbg_meishi_rot.jpg', type: 'jpeg' });
  await tryClick(/^(この向きで)?(決定|OK|登録|使う|これでよい)/, 2000); await page.waitForTimeout(1500); await dumpBtns('meishi-side');
  const bx = await cardBox(['裏も撮りますか']); if (bx) await shotCard('new_17_meishi_back', ['裏も撮りますか']); else await page.screenshot({ path: OUT + '/_dbg_meishi2.jpg', type: 'jpeg' });
});
S('mondetail', async () => {
  await open('ipad', { ipad: true }); const ids = await seed(); await go('dash_personal', ids.ps[0]); await page.waitForTimeout(1200);
  const tg = page.locator('[data-testid^="mon-sheet-toggle-"]').first(); if (await tg.count()) { await tg.scrollIntoViewIfNeeded(); await tg.click(); await page.waitForTimeout(800); }
  await page.screenshot({ path: OUT + '/_dbg_mon.jpg', type: 'jpeg', fullPage: true }); await dumpBtns('mon');
});
S('postcrop', async () => {
  await open('pc'); await seed(); await go('family_admin'); await page.waitForTimeout(800);
  await page.locator('input[type=file]').first().setInputFiles(asset('photo.jpg')); await page.waitForTimeout(1500);
  await shot('new_19_post_photo_crop');
});
S('pill', async () => {
  await open('pc'); await seed(); await go('record', null, { ampm: 'AM' });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-push-pill', { detail: { st: 'busy' } }))); await page.waitForTimeout(300); await shot('_pill_a', null, { clip: { x: 1050, y: 0, width: 316, height: 64 } });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-push-pill', { detail: { st: 'done' } }))); await page.waitForTimeout(200); await shot('_pill_b', null, { clip: { x: 1050, y: 0, width: 316, height: 64 } });
});
S('pdfready', async () => {
  await open('ipad', { ipad: true }); await seed(); await go('print', null, { ampm: 'AM' }); await page.waitForTimeout(800);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-pdf-job', { detail: { status: 'ready', title: '連絡帳', url: 'blob:about:blank', fname: '連絡帳_見本.pdf' } }))); await page.waitForTimeout(700);
  if (await tid('pdf-job').count()) { await shot('new_23_pdf_ready', await innerOf('pdf-job')); await shot('new_08_ipad_pdf'); } else { await page.screenshot({ path: OUT + '/_dbg_pdf.jpg', type: 'jpeg' }); }
});
S('push', async () => {
  await open('pc'); await ctx.grantPermissions(['notifications'], { origin: BASE }); await seed(); await go('settings');
  await tid('settings-vtab-system').click(); await page.waitForTimeout(600); await page.getByText('この端末の通知', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/_dbg_push.jpg', type: 'jpeg' }); await dumpBtns('push');
});

S('ikkatsu2', async () => {
  await open('pc'); await seed([seedTransport, seedHome]); await enterVitals();
  await go('monitoring'); await page.waitForTimeout(1200);
  await tid('mon-bulk-confirm').click({ timeout: 3000 }).catch(e => console.log('bulk', e.message.slice(0, 80))); await page.waitForTimeout(800);
  const bx = await cardBox(['まとめて確定']); if (bx) await shotCard('new_15_ikkatsu_confirm', ['まとめて確定']); else { await page.screenshot({ path: OUT + '/_dbg_ikk.jpg', type: 'jpeg' }); }
});
S('tanto2', async () => {
  await open('pc'); const ids = await seed([seedTransport, seedHome]); console.log('abs', ids.absName); await go('absence_fax'); await page.waitForTimeout(900);
  if (ids.absName) await page.getByText(ids.absName).first().click().catch(e => console.log('absclick', e.message.slice(0, 80)));
  await page.waitForTimeout(1200); await dumpBtns('fax1');
  const sel = page.locator('select:visible').filter({ has: page.locator('option', { hasText: /その他（名前と職種/ }) }).first();
  if (!(await sel.count())) { await page.screenshot({ path: OUT + '/_dbg_tanto.jpg', type: 'jpeg' }); console.log('no tanto select'); return; }
  await sel.selectOption('__other'); await page.waitForTimeout(500);
  const o = tid('fax-mgr-other'); await o.locator('input').first().fill('見本 一子').catch(() => {}); await o.locator('input').nth(1).fill('看護師').catch(() => {});
  const box = await o.locator('xpath=ancestor::div[contains(@style,"280")][1]').boundingBox().catch(() => null) || await o.boundingBox();
  await shot('_tanto_other', null, { clip: { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: box.height + 20 } });
  await sel.selectOption({ index: 0 }).catch(() => {}); await page.waitForTimeout(300);
  await page.locator('button:visible', { hasText: /^一覧$/ }).first().click().catch(e => console.log('ichiran', e.message.slice(0, 60))); await page.waitForTimeout(700); await dumpBtns('ichiran');
  const bx = await cardBox(['その他（名前と職種']); console.log('tl', JSON.stringify(bx)); if (bx) await shotCard('new_12_tanto_list', ['その他（名前と職種']); else await page.screenshot({ path: OUT + '/_dbg_tanto2.jpg', type: 'jpeg' });
});
S('jisseki2', async () => {
  await open('pc'); await seed([seedTransport, seedHome]); await enterVitals(); await go('jisseki'); await page.waitForTimeout(900);
  await tryClick(/^利用者ごと$/); await page.waitForTimeout(600);
  await page.locator('button:visible', { hasText: /利用者を選択/ }).first().click().catch(e => console.log('pk', e.message.slice(0, 60))); await page.waitForTimeout(700); await page.screenshot({ path: OUT + '/_dbg_pick.jpg', type: 'jpeg' });
  const opt = page.getByText(/^\s*架空\s*昭\s*$/).last(); if (await opt.count()) await opt.click(); else { await dumpBtns('pick'); const b2 = page.locator('button:visible').filter({ hasText: /見本|例示|試作|模擬/ }).first(); await b2.click().catch(() => {}); }
  await page.waitForTimeout(1000); await shot('new_14_riyosha_goto');
});
S('furikae2', async () => {
  await open('pcTall'); await seed([seedTransport, (d) => { const t = new Date(); const pad = (n) => String(n).padStart(2, '0'); const mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7)); const ym = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}`;
    const ps = d.patients.filter(x => x.status === '利用中' && (x.scheduleAmPm || [])[1] === 'AM'); const p = ps[ps.length - 1]; if (!p) return; d.monthlyShifts = d.monthlyShifts || {}; d.monthlyShifts[ym] = d.monthlyShifts[ym] || {}; d.monthlyShifts[ym][p.id] = { ...(d.monthlyShifts[ym][p.id] || {}), [`${mon.getDate()}_AM`]: '欠席' };
    const key = Object.keys(d.transportPlans).sort()[0]; const pl = d.transportPlans[key]; ['walkers', 'others', 'un'].forEach(k => { pl[k] = (pl[k] || []).filter(x => x.pid !== p.id); }); Object.keys(pl.cars).forEach(c => { pl.cars[c] = pl.cars[c].filter(x => x.pid !== p.id); }); }]);
  await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go('transport'); await page.waitForTimeout(800);
  const sm = page.locator('summary:visible', { hasText: /^休み/ }).first(); await sm.click(); await page.waitForTimeout(500);
  const det = sm.locator('xpath=..'); const html = await det.evaluate(e => e.outerHTML.slice(0, 1500)); console.log('DET', html);
  const nm = det.locator('[data-tpdrag]').first(); await page.mouse.move(700, 700); await page.mouse.wheel(0, -480); await page.waitForTimeout(600); const a = await nm.boundingBox();
  const iso2 = await page.evaluate(() => { const t = new Date(); const m = new Date(t); m.setDate(t.getDate() - ((t.getDay() + 6) % 7) + 1); const p = (n) => String(n).padStart(2, '0'); return `${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}`; }); const tgt = page.locator(`[data-tpdrop="car1"][data-tpiso="${iso2}"]`).first(); const bt0 = await tgt.boundingBox(); const bt = bt0 && { x: bt0.x, y: bt0.y + bt0.height - 30 }; console.log('boxes', JSON.stringify(a), JSON.stringify(bt));
  if (a && bt) { await page.mouse.move(a.x + 10, a.y + a.height / 2); await page.mouse.down(); await page.waitForTimeout(700); for (let i = 1; i <= 15; i++) { await page.mouse.move(a.x + 10 + (bt.x + 60 - a.x - 10) * i / 15, a.y + (bt.y - a.y) * i / 15); await page.waitForTimeout(50); } await page.waitForTimeout(300); await page.mouse.up(); await page.waitForTimeout(1000); }
  await page.screenshot({ path: OUT + '/_dbg_furikae.jpg', type: 'jpeg' }); const fbx = await cardBox(['振替']); console.log('fk', JSON.stringify(fbx)); if (fbx) await shotCard('new_10_furikae_drag', ['振替']);
});

const noRealPh = async () => page.evaluate(() => document.querySelectorAll('input[placeholder],textarea[placeholder]').forEach(e => { e.placeholder = e.placeholder.replace(/田中/g, '見本').replace(/タナカ/g, 'ミホン'); }));
S('newpat2', async () => {
  await open('pcTall'); await seed(); await go('master'); await page.waitForTimeout(800);
  await tryClick(/^(＋\s*)?新規/); await page.waitForTimeout(700); await noRealPh(); await shotCard('new_16_new_patient', ['新規利用者の追加', '追加のみ']);
});
S('csv2', async () => {
  await open('pc'); await seed(); await go('master'); await page.waitForTimeout(800);
  await tid('csv-open').click(); await page.waitForTimeout(700);
  await page.getByText('インポート', { exact: true }).first().click().catch(e => console.log('imp', e.message.slice(0, 60))); await page.waitForTimeout(700); await dumpBtns('csv-imp');
  const fi = page.locator('input[type=file]'); const k = await fi.count(); let done = false; for (let i = 0; i < k; i++) { const acc = (await fi.nth(i).getAttribute('accept')) || ''; console.log('acc', i, acc); if (/csv|text/i.test(acc)) { await fi.nth(i).setInputFiles(asset('meibo.csv')); done = true; break; } }
  if (!done) { const ta = page.locator('textarea:visible').first(); if (await ta.count()) await ta.fill(require_csv()); }
  await page.waitForTimeout(1200); await dumpBtns('csv-after'); await page.screenshot({ path: OUT + '/_dbg_csv2.jpg', type: 'jpeg' });
  const bx = await cardBox(['CSV より後']); console.log('csvk', JSON.stringify(bx)); if (bx) await shotCard('new_16_csv_keep', ['CSV より後']);
});
const require_csv = () => fs.readFileSync(asset('meibo.csv'), 'utf8').replace(/^﻿/, '');
S('pause2', async () => {
  await open('pc'); await seed((d) => { const p = d.patients.find(x => x.id === 3); if (p) { p.status = '休止'; p.pauseHistory = [{ fromDate: '2026-12-01', reason: '入院のため（見本）' }]; } });
  await go('master', 3); await page.waitForTimeout(900); await tryClick(/^サービス提供内容$/); await page.waitForTimeout(700);
  const band = tid('pause-resume-btn').locator('xpath=ancestor::div[contains(@class,"rounded")][1]'); await shot('_pause_a', band);
  await tid('pause-resume-btn').click(); await page.waitForTimeout(700); await shotCard('_pause_b', ['再開日の設定', '再開する']);
});
S('rel2', async () => {
  await open('pc'); await seed((d) => { const ps = d.patients.filter(x => x.status === '利用中');
    ps[0].relatedParties = [{ id: 'rp1', relation: 'ヘルパー', office: '見本ヘルパーステーション', name: '見本 太郎', tel: '03-0000-0002', fax: '03-0000-0003' }, { id: 'rp2', relation: '福祉用具', office: '見本福祉用具センター', name: '例示 次郎', tel: '03-0000-0004' }];
    ps[1].relatedParties = [{ id: 'rp3', relation: '訪問看護', office: '見本訪問看護ステーション', name: '試作 花子', tel: '03-0000-0005' }]; });
  await go('cmmaster'); await page.waitForTimeout(800);
  await tid('rel-list-open').click(); await page.waitForTimeout(700); await shot('_rel_a', await innerOf('rel-list'));
  await tid('rel-list-new').click().catch(() => {}); await page.waitForTimeout(700); await noRealPh(); await shotCard('_rel_b', ['関係者を新しく登録']);
});
S('meishi2', async () => {
  await open('pc'); await seed(); await go('cmmaster'); await page.waitForTimeout(800);
  const fc = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
  await page.getByText('名刺', { exact: true }).first().click(); await page.waitForTimeout(700); await dumpBtns('meishi1');
  let ch = await fc; if (!ch) { const fc2 = page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null); await tryClick(/撮る|写真|選ぶ|追加|カメラ/, 1500); ch = await fc2; }
  if (!ch) { await page.screenshot({ path: OUT + '/_dbg_meishi.jpg', type: 'jpeg' }); return; }
  await ch.setFiles(asset('card_front.jpg')); await page.waitForTimeout(1500);
  await tryClick(/この向きで登録/, 2500); await page.waitForTimeout(1800); await dumpBtns('meishi-side');
  const bx = await cardBox(['裏も撮りますか']); if (bx) await shotCard('new_17_meishi_back', ['裏も撮りますか']); else await page.screenshot({ path: OUT + '/_dbg_meishi2.jpg', type: 'jpeg' });
});
S('pdf2', async () => {
  await open('ipad', { ipad: true }); await seed(); await go('print', null, { ampm: 'AM' }); await page.waitForTimeout(800);
  await page.evaluate(() => { try { navigator.share = async () => {}; navigator.canShare = () => true; } catch {} const blob = new Blob(['%PDF-1.4 見本'], { type: 'application/pdf' }); window.dispatchEvent(new CustomEvent('tsumugi-pdf-job', { detail: { status: 'ready', title: '連絡帳', url: URL.createObjectURL(blob), blob, fname: '連絡帳_見本.pdf' } })); }); await page.waitForTimeout(700);
  await shotCard('new_23_pdf_ready', ['PDFができました']); await shot('new_08_ipad_pdf');
});
S('crop2', async () => {
  await open('pc'); await seed(); await go('family_admin'); await page.waitForTimeout(800);
  await page.locator('input[type=file]').first().setInputFiles(asset('photo.jpg')); await page.waitForTimeout(1500);
  await shotCard('new_19_post_photo_crop', ['写真の向きと範囲を確認']);
});
S('mon2', async () => {
  await open('ipad', { ipad: true }); const ids = await seed(); await go('dash_personal', ids.ps[2]); await page.waitForTimeout(1200);
  await tryClick(/^3ヶ月$/, 1500); await page.waitForTimeout(600);
  await tryClick(/^モニタリング$/, 1500); await page.waitForTimeout(900);
  const tg = page.locator('[data-testid^="mon-sheet-toggle-"]').first(); console.log('tg', await tg.count()); if (await tg.count()) { await tg.scrollIntoViewIfNeeded(); await tg.click(); await page.waitForTimeout(900); await tg.evaluate(e => e.scrollIntoView({ block: 'start' })); await page.waitForTimeout(400); }
  await shot('_mon_a');
  await tryClick(/^詳細記録$/, 1500); await page.waitForTimeout(900);
  const sc = await page.evaluate(() => { const els = [...document.querySelectorAll('table')].map(t => { let e = t.parentElement; while (e && e !== document.body) { if (e.scrollWidth > e.clientWidth + 20 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return e; e = e.parentElement; } return null; }).filter(Boolean); const e = els[els.length - 1]; if (!e) return null; e.scrollLeft = 420; e.scrollIntoView({ block: 'start' }); return { w: e.scrollWidth, c: e.clientWidth }; });
  console.log('sc', JSON.stringify(sc)); await page.waitForTimeout(600); await shot('_mon_b');
});

S('csv3', async () => {
  await open('pc'); await seed(); await go('master'); await page.waitForTimeout(800);
  await tid('csv-open').click(); await page.waitForTimeout(700); await page.getByText('インポート', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(600);
  await page.locator('input[type=file][accept*="csv"]').first().setInputFiles(asset('meibo.csv')); await page.waitForTimeout(1200);
  const t = page.getByText(/CSV より後|CSVより後/).first(); console.log('cnt', await t.count());
  if (await t.count()) { await t.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); const blk = t.locator('xpath=ancestor::*[self::div or self::fieldset][2]'); const bx = await blk.boundingBox(); console.log(JSON.stringify(bx)); await shot('new_16_csv_keep', null, { clip: { x: bx.x - 8, y: bx.y - 8, width: bx.width + 16, height: bx.height + 16 } }); }
  else { const txt = await page.locator('body').innerText(); console.log((txt.match(/.{0,40}(上書き|残す).{0,40}/g) || []).slice(0, 6)); }
});
S('mon3', async () => {
  await open('pc'); await seed([seedTransport, seedHome]); await enterVitals();
  await go('monitoring'); await page.waitForTimeout(1200);
  const cb = page.locator('button:visible', { hasText: /✓ 確定/ }).first(); const row = cb.locator('xpath=ancestor::tr[1]');
  const nm = await cb.evaluate(b => { let e = b.parentElement; while (e && !/要介護|要支援|事業対象/.test(e.innerText || '')) e = e.parentElement; return e ? (e.innerText || '').split('\n').map(x => x.trim()).filter(Boolean)[0].replace(/誕生月/, '').trim() : ''; }); console.log('mon name', nm);
  await cb.click(); await page.waitForTimeout(700); await tryClick(/^OK$/, 2000); await page.waitForTimeout(1200);
  const pid = await page.evaluate((nm) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => (x.name || '').replace(/\s/g, '') === nm.replace(/\s/g, '')); return p && p.id; }, nm); console.log('pid', pid);
  await page.setViewportSize(VP.ipad); await go('dash_personal', pid); await page.waitForTimeout(1200);
  await tryClick(/^モニタリング$/, 1500); await page.waitForTimeout(900);
  const tg = page.locator('[data-testid^="mon-sheet-toggle-"]').first(); console.log('tg', await tg.count()); if (await tg.count()) { await tg.click(); await page.waitForTimeout(900); await tg.evaluate(e => e.scrollIntoView({ block: 'start' })); await page.waitForTimeout(400); }
  await shot('_mon_a');
  await tryClick(/^詳細記録$/, 1500); await page.waitForTimeout(900);
  const sc = await page.evaluate(() => { const els = [...document.querySelectorAll('table')].map(t => { let e = t.parentElement; while (e && e !== document.body) { if (e.scrollWidth > e.clientWidth + 20 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return e; e = e.parentElement; } return null; }).filter(Boolean); const e = els[els.length - 1]; if (!e) return null; e.scrollLeft = 420; e.scrollIntoView({ block: 'start' }); return { w: e.scrollWidth, c: e.clientWidth }; });
  console.log('sc', JSON.stringify(sc)); await page.waitForTimeout(600); await shot('_mon_b');
});
// ------------------------------------------------------------------
for (const [k, fn] of Object.entries(steps)) { if (ONLY.length && !ONLY.includes(k)) continue; try { await fn(); } catch (e) { console.log('STEP FAIL', k, String(e.message || e).slice(0, 300)); } }
await b.close();
