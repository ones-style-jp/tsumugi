// 2026-12-24 職員向け「新しい機能のご案内（10月〜12月前半）」の写真の撮り直し(安定版の見本・架空のデータ・番号の印は画面に重ねて撮る)
//   使い方(buildenv_st2 で): node --import ./shot_fictional.mjs staff_shots_1224s.mjs --base http://localhost:4173 --out <dir> [--only a,b]
//   土台(open / seed / go / shot)は manual_shots_1218all.mjs と同じ。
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
const dumpBtns = async (tag) => { const t = await page.locator('button:visible').allInnerTexts().catch(() => []); console.log('BTNS', tag, JSON.stringify(t.map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 80))); };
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

// ---- 番号の印(オレンジの枠と丸数字)を画面に重ねる ----
const mark = async (loc, n, o = {}) => { await loc.evaluate((el, { n, o }) => { const r = el.getBoundingClientRect(); const pad = o.pad ?? 3;
  const mk = (css, txt) => { const e = document.createElement('div'); e.className = '__mk'; e.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;' + css; if (txt) e.textContent = txt; document.body.appendChild(e); };
  if (!o.noBox) mk(`left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border:2.5px solid #f97316;border-radius:${o.radius ?? 8}px;`);
  const d = o.size ?? 22; const side = o.side || 'r'; let cx, cy;
  if (side === 'r') { cx = r.right + pad + 3 + d / 2; cy = r.top + r.height / 2; } else if (side === 'l') { cx = r.left - pad - 3 - d / 2; cy = r.top + r.height / 2; }
  else if (side === 't') { cx = r.left + r.width / 2; cy = r.top - pad - 3 - d / 2; } else if (side === 'b') { cx = r.left + r.width / 2; cy = r.bottom + pad + 3 + d / 2; }
  else if (side === 'tr') { cx = r.right + pad; cy = r.top - pad; } else { cx = r.left - pad; cy = r.top - pad; }
  cx += (o.dx || 0); cy += (o.dy || 0);
  mk(`left:${cx - d / 2}px;top:${cy - d / 2}px;width:${d}px;height:${d}px;border-radius:50%;background:#f97316;color:#fff;font:800 ${Math.round(d * 0.6)}px/${d - 4}px system-ui,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35);`, String(n));
}, { n, o }); };
const unmark = () => page.evaluate(() => document.querySelectorAll('.__mk').forEach(e => e.remove()));
const e2eFromSS = () => { try { const j = JSON.parse(sessionStorage.getItem('e2eFlags') || 'null'); if (j) window.__tsumugiE2E = { ...(window.__tsumugiE2E || {}), ...j }; } catch {} };

// ---- スタッフ切替(サイドバー)と PIN の画面 ----
S('switch', async () => {
  await open('pc'); await ctx.addInitScript(e2eFromSS); await seed(seedHome);
  const ms = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const seen = new Set(); const out = [];
    [...(d.storeMembers || []).map(m => ({ id: m.id, name: m.name, roleLabel: m.roleLabel || '' })), ...((d.diarySettings || {}).staff || []).filter(x => !x._tempHelp).map(x => ({ id: x.id, name: x.name, roleLabel: x.role || '' }))].forEach(m => { const k = String(m.name || '').replace(/\s+/g, ''); if (!m.name || seen.has(k) || m.roleLabel === '管理者') return; seen.add(k); out.push(m); }); return out.slice(0, 3); });
  console.log('見本の職員', ms.length); if (ms.length < 2) return;
  const [A, B] = ms;
  await page.evaluate(([A, B]) => { sessionStorage.setItem('e2eFlags', JSON.stringify({ handoverTest: true, pinMembers: [B.id] }));
    sessionStorage.setItem('tsumugiStaffSession', JSON.stringify({ staffId: 's1', username: 'store1', role: 'staff', storeId: 'demo', storeName: '見本店', displayName: '見本店', token: '', kind: 'store', memberId: null, hasPin: false }));
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ ...A, isAdmin: false })); }, [A, B]);
  await go('dashboard');
  const sw = page.locator('button', { hasText: /スタッフ切替/ }).first(); await sw.click(); await page.waitForTimeout(400);
  const row = page.locator('button', { hasText: new RegExp(B.name.replace(/\s+/g, '\\s*') + '.*切替 →') }).first();
  const ro = tid('side-open-roster'); await ro.evaluate(e => { e.parentElement.style.maxHeight = 'none'; }); await page.waitForTimeout(200);
  await mark(sw.locator('span', { hasText: /スタッフ切替/ }).last(), 1, { side: 'r' }); await mark(row, 2, { side: 'r', pad: -2 }); await mark(ro, 3, { side: 'r', pad: -2 });
  await shot('switch_side', null, { clip: { x: 0, y: 0, width: 420, height: 560 } }); await unmark();
  await row.click(); await page.waitForTimeout(500);
  const pp = tid('pin-prompt'); if (await pp.count()) { const inner = pp.locator('xpath=./*[1]'); await shot('switch_pin', (await inner.count()) ? inner : pp); await shot('switch_pin_full'); } else console.log('no pin-prompt');
});

// ---- 再検 ----
S('bp', async () => {
  await open('pc'); await seed();
  await go('record', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500);
  const rows = page.locator('tbody tr');
  const kp = async (re) => { await page.locator('button:visible', { hasText: re }).last().click(); await page.waitForTimeout(250); };
  const typeSeq = async (arr) => { for (let j = 0; j < arr.length; j++) { await page.keyboard.type(arr[j], { delay: 30 }); await kp(j < arr.length - 1 ? /^次へ$/ : /^確定$/); } };
  await rows.nth(2).locator('input:visible').first().click(); await page.waitForTimeout(400); await typeSeq(['36.5', '138/78', '72']); await page.waitForTimeout(700);
  const re = rows.nth(2).locator('button:visible', { hasText: /^再/ }).first();
  const b0 = await rows.nth(0).boundingBox(); const b3 = await rows.nth(3).boundingBox();
  await mark(re, 1, { side: 'r', pad: 2, size: 20 });
  if (b0 && b3) await shot('bp_row', null, { clip: { x: Math.max(0, b0.x), y: b0.y - 46, width: Math.min(1100, 1366 - b0.x), height: b3.y + b3.height - b0.y + 50 } });
  await unmark(); await re.click(); await page.waitForTimeout(700);
  if (await tid('bp-re-pop').count()) { const inner = tid('bp-re-pop').locator('xpath=./*[1]'); await shot('bp_pop', (await inner.count()) ? inner : tid('bp-re-pop')); } else await dumpBtns('bp-re');
});

// ---- ホームの見本(申し送り・予定・タスク)と サイドバーの「計画書」 ----
const seedHome = (d, out) => { const pad = (n) => String(n).padStart(2, '0'); const iso = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; const T0 = iso(new Date()); const T1 = iso(new Date(Date.now() + 86400000));
  d.systemSettings = d.systemSettings || {}; d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const who = '見本 管理者'; const p = d.patients.find(x => x.status === '利用中' && !x.endDate && /要介護/.test(x.careLevel || '')) || d.patients.find(x => x.status === '利用中');
  const ck = [{ id: 'c1', text: '書類をそろえる' }, { id: 'c2', text: 'ケアマネへ FAX' }];
  out.pid = p.id; out.pname = p.name;
  d.scheduleEvents = [
    { id: 'ev_meet', title: '担当者会議', date: T0, start: '10:00', end: '11:00', patientId: p.id, color: '#6366f1', meetPlace: '自宅', meetReason: '短期目標の更新', _savedAt: Date.now() },
    { id: 'ev_plain', title: '車の点検', date: T0, start: '14:00', end: '15:00', patientId: '', color: '#059669', _savedAt: Date.now() },
    { id: 'tk1', kind: 'task', title: '月の書類の確認', date: T0, assignee: who, checklist: ck, done: { [`${T0}#c1`]: { by: who, at: Date.now() } }, color: '#059669', _savedAt: Date.now() },
    { id: 'm1', kind: 'memo', title: '朝から少し咳があるとご家族から連絡あり。運動は様子を見て軽めにしてください。体温は 2 回測ってください。', date: T0, patientId: p.id, by: who, from: 'ご家族', _savedAt: Date.now() },
    { id: 'm2', kind: 'memo', title: '午後から雨の予報です。送りの前に傘の確認をお願いします。', date: T0, patientId: '', by: who, _savedAt: Date.now() },
    { id: 'm3', kind: 'memo', title: 'あすは車 1 台が点検のため、送迎表を確認してください。', date: T1, patientId: '', by: who, _savedAt: Date.now() },
  ]; };
const swipe = (x1, y1, x2, y2) => page.evaluate(([x1, y1, x2, y2]) => { const el = document.elementFromPoint(x1, y1) || document.body; const mk = (type, x, y) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y }); return new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true }); }; el.dispatchEvent(mk('touchstart', x1, y1)); el.dispatchEvent(mk('touchend', x2, y2)); }, [x1, y1, x2, y2]);


const TOKKI = '午前中は少しだるさがあると話されていたが、体温・血圧とも変わりなし。集団体操は最後まで参加され、個別運動では立ち上がりを 10 回 × 2 セット行った。昼食は全量召し上がった。午後はご家族から、来週の通院の日に利用をお休みしたいとのお話があり、振替の日を相談した。帰りの車では足のむくみを気にされていたため、次回の来所のときに様子をうかがう。（見本）';
// ---- 特記の字数(提供記録入力 → サービス提供記録の紙) ----
S('tokki', async () => {
  await open('pc'); const ids = await seed(seedHome); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0'));
  await go('record', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500);
  const ta = page.locator(`tr[data-rv-pid="${ids.pid}"] textarea`).last(); console.log('tokki ta', await ta.count(), await page.locator(`tr[data-rv-pid="${ids.pid}"] textarea`).count());
  await ta.scrollIntoViewIfNeeded(); await ta.fill(TOKKI); await page.waitForTimeout(600); await ta.evaluate(e => { e.blur(); let q = e; while (q && !(q.scrollWidth > q.clientWidth + 20 && /auto|scroll/.test(getComputedStyle(q).overflowX))) q = q.parentElement; if (q) q.scrollLeft = q.scrollWidth; e.scrollTop = 0; e.style.height = (e.scrollHeight + 2) + 'px'; }); await page.waitForTimeout(600);
  const tr = ta.locator('xpath=ancestor::tr[1]'); const bx = await tr.boundingBox(); const hd = await page.locator('thead').first().boundingBox();
  const cnt = ta.locator('xpath=ancestor::td[1]').locator('text=/紙は/').first(); console.log('cnt', await cnt.count(), (await ta.locator('xpath=ancestor::td[1]').innerText().catch(() => '')).slice(-60).replace(/\n/g, '|'));
  await mark(ta, 1, { side: 'tl', pad: 1, size: 20, dx: 2, dy: 2 }); if (await cnt.count()) await mark(cnt.locator('xpath=..'), 2, { side: 't', pad: 3, size: 20, dy: 2 });
  const y0 = hd && bx.y - hd.y < 260 ? hd.y : bx.y - 96; if (bx) await shot('tokki_row', null, { clip: { x: 0, y: y0, width: 1366, height: bx.y + bx.height - y0 + 56 } });
  await unmark(); await tryClick(/^保存$/, 2000); await page.waitForTimeout(1500);
  await go('ticket', ids.pid); await page.waitForTimeout(800);
  const tail = page.getByText(/続きは支援経過表/).first(); console.log('tail', await tail.count());
  if (await tail.count()) { await tail.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); const tb = await tail.boundingBox(); await mark(tail, 3, { side: 'r', pad: 2, size: 20 });
    await shot('tokki_paper', null, { clip: { x: Math.max(0, tb.x - 1080), y: Math.max(0, tb.y - 150), width: 1200, height: 230 } }); await unmark(); } else await shot('_tokki_paper_dbg');
});

// ---- ホーム・申し送り・担当者会議の予定 ----
S('home', async () => {
  await open('pc'); await seed(seedHome); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go('dashboard');
  await shot('home', null, { clip: { x: 0, y: 0, width: 1366, height: 640 } });
  await tid('memo-open-m1').click(); await page.waitForTimeout(500); await shot('memo_detail', null, { clip: { x: 0, y: 0, width: 1366, height: 640 } });
  await tid('memo-detail-close').click(); await page.waitForTimeout(300);
  await tid('home-today-event-ev_meet').click(); await page.waitForTimeout(600); await shot('meet_event', null, { clip: { x: 0, y: 0, width: 1366, height: 640 } });
});
// ---- カレンダーの一覧・保存していませんの小窓 ----
S('cal', async () => {
  await open('pc'); await seed(seedHome); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go('schedule');
  await tid('sch-view-list').click(); await page.waitForTimeout(600); await shot('cal_list', null, { clip: { x: 0, y: 0, width: 1366, height: 640 } });
  await tid('sch-event-add').click(); await page.waitForTimeout(500); await page.locator('[data-testid="sch-modal"] input').first().fill('見本の予定'); await page.waitForTimeout(200);
  await tid('sch-modal-close').click(); await page.waitForTimeout(500); await shot('unsaved_guard', null, { clip: { x: 0, y: 0, width: 1366, height: 700 } });
});
// ---- 欠席の「誰からの連絡ですか」・全員ぶんまとめて出す・個人ファイル ----
S('absent', async () => {
  await open('pc'); const ids = await seed(seedHome); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go('record', null, { ampm: 'AM' }); await tryClick(/^AM$/, 1500);
  const row = page.locator(`tr[data-rv-pid="${ids.pid}"]`).first(); await row.locator('select').first().selectOption('欠席'); await page.waitForTimeout(700);
  if (await tid('rv-abs-from').count()) { await mark(tid('rv-abs-from'), 1, { side: 'r', pad: 4 }); await shot('absent_from', null, { clip: { x: 0, y: 0, width: 1366, height: 640 } }); await unmark(); } else console.log('no rv-abs-from');
});
S('ticket', async () => {
  await open('pc'); await seed(seedHome); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go('ticket'); await tid('tk-batch').click(); await page.waitForTimeout(900); await shot('ticket_batch', null, { clip: { x: 0, y: 0, width: 1366, height: 640 } });
});
S('pf', async () => {
  await open('pc'); const ids = await seed(seedHome); await go('master', ids.pid);
  await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click(); await tid('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
  await tid('personal-file-modal').locator('button:visible').evaluateAll(es => { const x = es.find(e => e.innerText.trim() === '計画書'); if (x) x.click(); }); await page.waitForTimeout(800);
  await shot('pf_plan3', null, { clip: { x: 0, y: 0, width: 1366, height: 640 } });
});

// ---- 送迎表(今日の列に番号) ----
// 今日の午前: 配ったときの控え(_base)を置いて 1 人の時間を変える(赤い枠・未対応)・1 人を欠席に(休み ◯名)
const seedTpChg = (d) => { const pad = (n) => String(n).padStart(2, '0'); const x = new Date(); const iso = `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  // 未割当は この冊子では説明しないので、3 号車の後ろへ入れておく
  Object.values(d.transportPlans || {}).forEach(q => { const off = { car1: 0, car2: 5, car3: 10 }; const base = (Object.values(q.cars || {}).flat()[0] || {}).t || '8:30'; const st0 = Number(String(base).split(':')[0]) >= 12 ? 13 * 60 : 8 * 60 + 30;
    (q.un || []).forEach(u => { const cid = Object.keys(q.cars).sort((x, y) => q.cars[x].length - q.cars[y].length)[0]; const mm = st0 + q.cars[cid].length * 8 + off[cid]; q.cars[cid].push({ pid: u.pid, t: `${Math.floor(mm / 60)}:${pad(mm % 60)}` }); }); q.un = [];
    Object.keys(q.cars).forEach(cid => { const n = q.cars[cid].length; const mm = st0 + (n ? (n - 1) * 8 : 0) + off[cid] + 15; if (q.arrive) q.arrive[cid] = `${Math.floor(mm / 60)}:${pad(mm % 60)}`; }); });
  const pl = (d.transportPlans || {})[`${iso}_AM`]; if (!pl) return;
  const snap = { cars: {}, walkers: (pl.walkers || []).map(m => m.pid), walkT: Object.fromEntries((pl.walkers || []).map(m => [m.pid, m.t])), others: (pl.others || []).map(m => m.pid), driver: { ...(pl.driver || {}) } };
  Object.keys(pl.cars).forEach(c => { snap.cars[c] = pl.cars[c].map(m => ({ pid: m.pid, t: m.t })); }); pl._base = snap; pl._baseAt = Date.now() - 3600000; pl._baseId = 'b1';
  const m = (pl.cars.car2 || [])[1]; if (m) m.t = '9:00';
  const ab = (pl.cars.car1 || []).slice(-1)[0]; if (ab) { pl.cars.car1 = pl.cars.car1.filter(u => u.pid !== ab.pid); snap.cars.car1 = snap.cars.car1.filter(u => u.pid !== ab.pid); d.ticketRecords = d.ticketRecords || []; d.ticketRecords.push({ id: 'shot_abs1', patientId: ab.pid, date: `${x.getMonth() + 1}月${x.getDate()}日`, year: x.getFullYear(), status: '欠席', ampm: 'AM', absenceReason: '体調不良' }); } };
S('transport', async () => {
  await open('pcTall'); await page.setViewportSize({ width: 1500, height: 1750 }); await seed([seedTransport, seedTpChg]);
  await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0')); await go('transport'); await page.waitForTimeout(900);
  const iso = await page.evaluate(() => { const x = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; });
  const pid2 = await page.evaluate((iso) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pl = (d.transportPlans || {})[`${iso}_AM`]; return pl && pl.cars.car2 && pl.cars.car2[1] ? pl.cars.car2[1].pid : null; }, iso);
  let navi = tid(`tp-navi-${iso}-AM-car1`); if (!(await navi.count())) navi = tid(`tp-navi-day-${iso}-AM-car1`); console.log('navi', await navi.count()); const nb = await navi.boundingBox(); const pmLbl = await tid('tp-week-lbl-PM').boundingBox().catch(() => null);
  const x0 = nb.x + nb.width - 250, x1 = nb.x + nb.width + 20, yMax = pmLbl ? pmLbl.y : 1700;
  const inCol = async (loc) => { const n = await loc.count(); for (let i = 0; i < n; i++) { const q = await loc.nth(i).boundingBox(); if (q && q.x >= x0 && q.x <= x1 && q.y < yMax) return loc.nth(i); } return null; };
  const m1 = await inCol(page.locator('summary', { hasText: /休み\s*\d+名/ })); const m2 = pid2 ? await inCol(page.getByTestId(`tp-time-${pid2}`)) : null;
  const m6 = await inCol(page.getByText(/徒歩/)); const seat = tid(`tp-seatbtn-${iso}-AM`);
  console.log('marks', !!m1, !!m2, await tid('tp-chg-btn').count(), !!m6, await seat.count(), 'pm', pmLbl && Math.round(pmLbl.y));
  if (m1) await mark(m1, 1, { side: 'r', pad: 1, size: 20, dx: -6 });
  if (m2) await mark(m2, 2, { side: 'tr', pad: 1, size: 20, radius: 6, dx: 2, dy: -2 });
  if (await tid('tp-chg-btn').count()) await mark(tid('tp-chg-btn'), 3, { side: 'tl', pad: 1, size: 20, dx: 4, dy: 2 });
  await mark(navi, 4, { side: 't', pad: 1, size: 20, dy: 4 });
  if (await seat.count()) await mark(seat.locator('xpath=..'), 5, { side: 'r', pad: 1, size: 20, dx: -4 });
  if (m6) await mark(m6, 6, { side: 'r', pad: 1, size: 20, dx: -8 });
  const other = page.locator('button:visible', { hasText: /^その他/ }).first(); await mark(other, 7, { side: 'tr', pad: 1, size: 20, dx: -6, dy: 2 });
  await shot('tp_week', null, { clip: { x: 0, y: 0, width: 1500, height: Math.min(1750, (pmLbl ? pmLbl.y : 1500) - 4) } });
  await unmark(); await other.click(); await page.waitForTimeout(500);
  const item = page.locator('button:visible, div[role="button"]:visible', { hasText: /^基本の送迎表/ }).first(); const ob = await other.boundingBox();
  if (await item.count()) await mark(item, 7, { side: 'l', pad: 0, size: 22 });
  await shot('tp_other', null, { clip: { x: ob.x - 330, y: ob.y - 14, width: 600, height: 260 } }); await unmark();
});

// ---- スマホ ----
S('phone', async () => {
  await open('phone', { phone: true }); await seed(seedHome); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0'));
  await go('dashboard'); await shot('ph_home');
  const slot = page.locator('.tsu-tabbar > button[data-custom]').first();
  await mark(slot, 1, { side: 't', pad: -1, dy: 6, dx: 8 }); await shot('ph_home_slot'); await unmark();
  await slot.dispatchEvent('pointerdown'); await page.waitForTimeout(750); await slot.dispatchEvent('pointerup'); await page.waitForTimeout(500); await shot('ph_free');
  await go('dashboard');
  await swipe(388, 400, 250, 402); await page.waitForTimeout(700); await shot('ph_side');
  await go('record'); await shot('ph_record');
  await page.getByText('未入力').first().click(); await page.waitForTimeout(700); await shot('ph_record_open'); await go('record');
  await go('dashboard'); const hdr = await page.locator('header.tsu-app-header').boundingBox();
  await swipe(200, Math.round(hdr.y + 20), 205, Math.round(hdr.y + 140)); await page.waitForTimeout(700); await shot('ph_today');
});
// ------------------------------------------------------------------
for (const [k, fn] of Object.entries(steps)) { if (ONLY.length && !ONLY.includes(k)) continue; try { await fn(); } catch (e) { console.log('STEP FAIL', k, String(e.message || e).slice(0, 300)); } }
await b.close();
