// 2026-12-23 マニュアル: 安定版 1223b で入った機能の写真(見本の画面・名前は架空)
//   役職の切り替え / 最初の画面(PIN の方は名前に出ない)/ 分析(個人)のタブ / カレンダーの写真 / 自動削除の前のお知らせ / 最終更新 / 日誌の担当者追加 / 送迎表の運転者 / 従業員名簿の撮り直し
//   使い方(buildenv_st2 で): node --import ./chk/shot_fictional.mjs chk/manual_shots_1223st.mjs --base http://localhost:4173 --out <出力先> --photo <見本の写真の置き場> [--only side,who,...]
import { chromium } from 'playwright';
import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4173'); const OUT = arg('--out', 'public/manual/img'); const PH = arg('--photo', '.');
const only = (arg('--only', '') || '').split(',').filter(Boolean); const want = (k) => !only.length || only.includes(k);
const b = await chromium.launch({ args: ['--lang=ja-JP'] });
const NG = /扇橋|6458|ひかり|佐藤\s?健一|岩岡|長谷川|志田/;
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: phone ? 2 : 1.5, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.addInitScript(() => { const get = () => JSON.parse(sessionStorage.getItem('fakeOuen') || '{}'); const put = (o) => sessionStorage.setItem('fakeOuen', JSON.stringify(o));
    window.__tsumugiE2E = { ouenCtx: { list: async () => get(), issue: async (id, name, until, renew) => { const o = get(); if (!o[id] || renew) o[id] = { pin: '4821', until }; else o[id].until = until; put(o); return { ok: true }; }, revoke: async (id) => { const o = get(); delete o[id]; put(o); return { ok: true }; }, own: () => false, reload: () => {} } }; });
  return { ctx, page }; };
const guard = async (page) => { const t = await page.locator('body').innerText(); if (NG.test(t)) { console.log('NG: 実在の名前'); process.exit(1); } };
const shot = async (page, name, clip) => { await guard(page); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 82, ...(clip ? { clip } : {}) }); console.log('shot', name); };
const mark = (page, items) => page.evaluate((items) => { document.querySelectorAll('.tsu-shotmark').forEach(e => e.remove());
  items.forEach(({ sel, n, pos }) => { const el = document.querySelector(sel); if (!el) return; const r = el.getBoundingClientRect();
    const box = document.createElement('div'); box.className = 'tsu-shotmark'; Object.assign(box.style, { position: 'fixed', left: (r.left - 4) + 'px', top: (r.top - 4) + 'px', width: (r.width + 8) + 'px', height: (r.height + 8) + 'px', border: '3px solid #f97316', borderRadius: '8px', zIndex: 2147483646, pointerEvents: 'none' }); document.body.appendChild(box);
    if (!n) return;
    const c = document.createElement('div'); c.className = 'tsu-shotmark'; c.textContent = n; const L = pos === 'right' ? r.right + 6 : r.left - 34; Object.assign(c.style, { position: 'fixed', left: Math.max(2, L) + 'px', top: (r.top + r.height / 2 - 14) + 'px', width: '28px', height: '28px', borderRadius: '14px', background: '#f97316', color: '#fff', fontWeight: 'bold', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2147483647, pointerEvents: 'none' }); document.body.appendChild(c); }); }, items);
const unmark = (page) => page.evaluate(() => document.querySelectorAll('.tsu-shotmark').forEach(e => e.remove()));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const d0 = new Date(); const T = iso(d0); const T6 = iso(new Date(d0.getTime() + 6 * 86400e3));
// 見本データの下ごしらえ(店舗の名前は架空・従業員名簿・管理者で入っている形)
const seed = async (page, extra) => { await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return await page.evaluate(([T, T6, extra]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.diarySettings = d.diarySettings || {};
    const nm = '（見本）つむぎデイサービス'; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), name: nm, facilityName: nm, phone: '03-0000-0000', fax: '03-0000-0001' };
    d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true };
    d.diarySettings.staff = [
      { id: 'stA', role: '管理者', role2: '生活相談員', name: '見本 花子', lastName: '見本', firstName: '花子', kana: 'ミホン ハナコ', kanaLast: 'ミホン', kanaFirst: 'ハナコ' },
      { id: 'stB', role: '生活相談員', name: '例示 太郎', lastName: '例示', firstName: '太郎', kana: 'レイジ タロウ', kanaLast: 'レイジ', kanaFirst: 'タロウ', role2: '介護職員' },
      { id: 'stK', role: '機能訓練指導員', name: '架空 次郎', lastName: '架空', firstName: '次郎', kana: 'カクウ ジロウ', kanaLast: 'カクウ', kanaFirst: 'ジロウ' },
      { id: 'stE', role: '介護職員', name: '見本 良子', lastName: '見本', firstName: '良子', kana: 'ミホン ヨシコ', kanaLast: 'ミホン', kanaFirst: 'ヨシコ' },
      ...(extra && extra.noOuen ? [] : [{ id: 'stD', role: '介護職員', name: '例示 代表', lastName: '例示', firstName: '代表', _ouen: true, _from: T, _to: T6 }]),
      { id: 'stP', role: '看護師', name: '架空 和子', _to: '2026-11-30' },
      ...(extra && extra.help ? [{ id: 'sH2', role: '介護職員', name: '見本 応援', ampm: 'both', _tempHelp: true, _helpDate: T }] : [])];
    d.storeMembers = [{ id: 'm1', name: '見本 花子', roleLabel: '管理者', isAdmin: true, _savedAt: 1 }];
    const ps = d.patients.filter(x => x.status === '利用中'); const A = ps.find(x => /要介護/.test(x.careLevel || '')) || ps[0]; const now = Date.now();
    d.tsushoKeikakuRecords = [{ id: 'tk_m1', patientId: A.id, createdAt: now - 20 * 864e5, createdDate: '令和8年12月1日', planType: 'kaigo', longGoal: '自宅での生活を続けられる', shortGoal: '週2回デイに通い体を動かす', services: [{ content: '体操で体を動かす', effect: '', from: '', to: '' }], flow: [], _savedAt: now - 20 * 864e5 }];
    d._lastSync = { device: 'iPad（Safari）', at: now - 5 * 60000 }; d._lastSyncBy = { staff: '見本 花子', at: now - 5 * 60000 };
    if (extra && extra.autodel) { const B = ps.find(x => x.id !== A.id); if (B) { const e = new Date(); e.setFullYear(e.getFullYear() - 2); e.setDate(e.getDate() + 20); B.endDate = `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`; B.status = '終了'; B.autoDeleteYears = 2; } }
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1'); localStorage.setItem('tsumugiDeviceName', 'iPad（Safari）'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '見本 花子', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugiAdminVerified', '1');
    return { A: A.id }; }, [T, T6, extra || null]); };
const go = async (page, view, pid, date) => { await page.evaluate(([view, pid, date]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: pid ?? null, date: date || null, ampm: 'AM', t: Date.now() })), [view, pid, date]);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };

// 1) サイドバーの名前と スタッフ切替のいちばん上「役職を切り替える（ご自身）」
if (want('side')) { const { ctx, page } = await mk(1280, 860); await seed(page); await go(page, 'dashboard');
  await page.locator('button', { hasText: 'スタッフ切替' }).first().click(); await page.waitForTimeout(600);
  const bb = await page.evaluate(() => { const hs = [...document.querySelectorAll('div')].filter(x => x.textContent.trim() === '役職を切り替える（ご自身）'); const h = hs[hs.length - 1]; if (!h) return null; const row = h.nextElementSibling; h.setAttribute('data-shot', 'myrole-h'); if (row) row.setAttribute('data-shot', 'myrole-row'); const r = (row || h).getBoundingClientRect(); return { bottom: r.bottom, right: r.right }; });
  console.log('side', bb);
  await mark(page, [{ sel: '[data-shot="myrole-row"]', n: '①', pos: 'right' }]);
  await shot(page, 'st1223_side_role', { x: 0, y: 40, width: 420, height: 330 }); await ctx.close(); }

// 1b) ご自身のログインで入ったときの「役職切替」
if (want('myrole')) { const { ctx, page } = await mk(1280, 860); await seed(page);
  await page.evaluate(() => sessionStorage.setItem('tsumugiStaffSession', JSON.stringify({ kind: 'person', role: 'staff', name: '見本 花子', username: 'mihon', memberId: 'm1' })));
  await go(page, 'dashboard');
  const n = await page.getByTestId('side-myrole-toggle').count(); console.log('myrole toggle', n);
  if (n) { await page.getByTestId('side-myrole-toggle').click(); await page.waitForTimeout(500); await mark(page, [{ sel: '[data-testid="side-myrole-toggle"]', n: '①', pos: 'right' }]); await shot(page, 'st1223_myrole', { x: 0, y: 40, width: 420, height: 230 }); }
  await ctx.close(); }

// 2) 最初の画面(どなたですか): PIN を登録した方は名前に出ない
if (want('who')) { const { ctx, page } = await mk(1024, 768); await page.goto(BASE + '/#picker', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.trim() === 'テスト店') n.nodeValue = '（見本）つむぎデイサービス'; });
  await shot(page, 'st1223_who'); await ctx.close(); }

// 3) 分析(個人)の 4 つのタブ
if (want('pd')) { const { ctx, page } = await mk(1280, 860); const ids = await seed(page); await go(page, 'dash_personal', ids.A); await page.waitForTimeout(800);
  await mark(page, [{ sel: '[data-testid="pd-tabs"]', n: '', pos: 'right' }]); await shot(page, 'st1223_pd_tabs', { x: 0, y: 0, width: 1280, height: 560 }); await unmark(page);
  await page.getByTestId('pd-tab-plans').click(); await page.waitForTimeout(900); await shot(page, 'st1223_pd_plans', { x: 0, y: 0, width: 1280, height: 420 });
  await page.getByTestId('pd-tab-support').click(); await page.waitForTimeout(900); console.log('support rows', await page.getByTestId('pd-support-row').count()); await shot(page, 'st1223_pd_support', { x: 0, y: 0, width: 1280, height: 620 });
  await ctx.close(); }

// 4) カレンダーの予定に写真
if (want('cal')) { const { ctx, page } = await mk(1280, 900); await seed(page); await go(page, 'schedule');
  await page.getByTestId('sch-add').click(); await page.waitForTimeout(800);
  const m = page.getByTestId('sch-modal'); await m.locator('input[aria-label="タイトル"]').fill('避難訓練の打ち合わせ');
  await page.getByTestId('sch-note').fill('会場の並びは写真のとおりです。').catch(() => {});
  await page.getByTestId('sch-photo-add').setInputFiles([path.join(PH, 'sample_photo1.jpg'), path.join(PH, 'sample_photo2.jpg')]); await page.waitForTimeout(2500);
  console.log('photos', await page.locator('[data-testid^="sch-photo-"]:visible').count());
  await page.getByTestId('sch-photos').scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(400);
  await mark(page, [{ sel: '[data-testid="sch-photo-add-btn"]', n: '①', pos: 'right' }]);
  const bx = await m.boundingBox(); await shot(page, 'st1223_cal_photo', bx ? { x: Math.max(0, bx.x - 10), y: Math.max(0, bx.y - 10), width: Math.min(1280, bx.width + 20), height: Math.min(900, bx.height + 20) } : undefined);
  await ctx.close(); }

// 5) 退所後の自動削除の前のお知らせ(ホーム)
if (want('autodel')) { const { ctx, page } = await mk(1280, 860); await seed(page, { autodel: true }); await go(page, 'dashboard'); await page.waitForTimeout(600);
  const n = await page.getByTestId('home-autodel').count(); console.log('autodel', n);
  if (n) { await page.getByTestId('home-autodel').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); const bx = await page.getByTestId('home-autodel').boundingBox();
    await shot(page, 'st1223_home_autodel', { x: Math.max(0, bx.x - 16), y: Math.max(0, bx.y - 70), width: Math.min(1280 - Math.max(0, bx.x - 16), bx.width + 32), height: bx.height + 100 }); }
  await ctx.close(); }

// 6) 上の帯の最終更新(職員の名前・端末・時刻)
if (want('lastsync')) { const { ctx, page } = await mk(1440, 860); await seed(page); await go(page, 'dashboard'); await page.waitForTimeout(500);
  const bx = await page.getByTestId('hdr-last-sync-text').boundingBox().catch(() => null); console.log('lastsync', bx && Math.round(bx.x));
  if (bx) { await mark(page, [{ sel: '[data-testid="hdr-last-sync-text"]', n: '', pos: 'right' }]); await shot(page, 'st1223_lastsync', { x: Math.max(0, bx.x - 380), y: 0, width: Math.min(1440 - Math.max(0, bx.x - 380), 1000), height: 64 }); }
  await ctx.close(); }

// 7) 日誌の「担当者追加」
if (want('diary')) { const { ctx, page } = await mk(1280, 900); await seed(page, { noOuen: true }); await go(page, 'diary'); await page.waitForTimeout(600);
  await page.locator('button:visible', { hasText: '担当者追加' }).first().click(); await page.waitForTimeout(700);
  await page.getByTestId('diary-add-name').fill('架空 三郎').catch(() => {}); await page.waitForTimeout(300);
  const bx = await page.getByTestId('diary-add-box').boundingBox(); console.log('diary box', !!bx);
  await shot(page, 'st1223_diary_add', bx ? { x: Math.max(0, bx.x - 16), y: Math.max(0, bx.y - 16), width: Math.min(1280, bx.width + 32), height: Math.min(900, bx.height + 32) } : undefined);
  await ctx.close(); }

// 8) 送迎表: 車の見出しの運転者(PC)と スマホの 1 日の一覧の車の見出し
const tpSeed = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const dow = t.getDay(); const mon = new Date(t); mon.setDate(t.getDate() - ((dow + 6) % 7)); const iso = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
  const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 4);
  act.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
  d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
  const cars = ((d.diarySettings || {}).cars || []); const carId = cars[0]?.id || 'car1';
  d.transportPlans = d.transportPlans || {};
  d.transportPlans[`${iso}_AM`] = { cars: { [carId]: act.map((p, i) => ({ pid: p.id, t: `8:${10 + i * 10}`, mark: false })) }, walkers: [], others: [], un: [], driver: { [carId]: '例示 太郎' }, _savedAt: Date.now() - 60000 };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { iso, carId }; });
if (want('tp')) { const { ctx, page } = await mk(1280, 860); await seed(page); const S = await tpSeed(page); await go(page, 'transport', null, S.iso); await page.waitForTimeout(800);
  const sel = `[data-testid="tp-driver-txt-${S.iso}-AM-${S.carId}"]`; const bx = await page.locator(sel).boundingBox().catch(() => null); console.log('tp driver', !!bx);
  if (bx) { await mark(page, [{ sel, n: '', pos: 'right' }]); await shot(page, 'st1223_tp_driver', { x: Math.max(0, bx.x - 200), y: Math.max(0, bx.y - 70), width: 620, height: 300 }); }
  await ctx.close(); }
if (want('tpphone')) { const { ctx, page } = await mk(390, 844, true); await seed(page); const S = await tpSeed(page); await go(page, 'transport', null, S.iso); await page.waitForTimeout(1200);
  await page.locator('button:visible', { hasText: /停車中です/ }).first().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(600);
  await shot(page, 'st1223_tp_phone'); await ctx.close(); }

// 9) 従業員名簿(今の見た目で撮り直し): roster_01 / 02 / 03 / 05(04 = ログイン・PIN の小窓は 見本では出ないので そのまま)
if (want('roster')) { const { ctx, page } = await mk(1280, 860); await seed(page); await go(page, 'settings');
  await page.getByTestId('settings-vtab-staff').click(); await page.waitForTimeout(900);
  await mark(page, [{ sel: '[data-testid="settings-vtab-staff"]', n: '①', pos: 'right' }, { sel: '[data-testid="staff-acct-stB"]', n: '②', pos: 'right' }]);
  await shot(page, 'roster_01'); await unmark(page);
  { const row = page.getByTestId('staff-row-stD'); await row.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); const bx = await row.boundingBox();
    await mark(page, [{ sel: '[data-testid="staff-kind-stD"]', n: '①', pos: 'left' }, { sel: '[data-testid="staff-to-stD"]', n: '②', pos: 'left' }, { sel: '[data-testid="staff-ouenpin-stD"]', n: '③', pos: 'right' }]);
    await shot(page, 'roster_05', { x: Math.max(0, bx.x - 44), y: Math.max(0, bx.y - 60), width: Math.min(1280 - Math.max(0, bx.x - 44), bx.width + 60), height: bx.height + 76 }); await unmark(page); await page.evaluate(() => document.querySelector('[data-testid="settings-content"]').scrollTo(0, 0)); await page.waitForTimeout(300); }
  await page.getByTestId('staff-retire-stE').click(); await page.waitForTimeout(500);
  const box = await page.locator('[data-testid="staff-retire-ask"] [role="dialog"]').boundingBox();
  await shot(page, 'roster_02', box ? { x: Math.max(0, box.x - 24), y: Math.max(0, box.y - 24), width: box.width + 48, height: box.height + 48 } : undefined);
  await page.getByTestId('staff-retire-ask-cancel').click(); await page.waitForTimeout(300);
  await page.locator('button', { hasText: 'スタッフ切替' }).first().click(); await page.waitForTimeout(600);
  await page.evaluate(() => { const el = document.querySelector('[data-testid="side-open-roster"]'); const sc = el && el.parentElement; if (sc) { sc.style.maxHeight = 'none'; } }); await page.waitForTimeout(300);
  const bb = await page.evaluate(() => { const el = document.querySelector('[data-testid="side-open-roster"]'); const r = el.getBoundingClientRect(); return { bottom: r.bottom, right: r.right }; });
  await mark(page, [{ sel: '[data-testid="side-open-roster"]', n: '①', pos: 'right' }]);
  await shot(page, 'roster_03', { x: 0, y: 40, width: Math.min(1280, bb.right + 50), height: Math.min(820, bb.bottom - 40 + 16) });
  await ctx.close(); }
await b.close();
