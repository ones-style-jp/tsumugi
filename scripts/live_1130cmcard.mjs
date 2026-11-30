// 2026-11-30 trial668(店舗データを軽くする 段 1): 3 台のつもり(テスト店舗)— ケアマネ担当者の名刺の写真を写真置き場へ
//   A・B = 試験版 / S・見張り = 安定版(名刺を店舗データの中へ入れる・写真置き場の名刺を知らない)
//   ① A: 検査用の事業所と担当者 2 名を作り、1 人目に名刺 → 店舗データには置き場所(misc/cm/…)だけ・写真の中身は入らない
//   ② B: 届く・写真置き場から読んで絵が出る・押すと大きく見られる
//   ③ S(安定版): 2 人目に名刺 → 店舗データの中(base64)。B に届いたら B と S を切る → A を開き直すと自動で写真置き場へ移る
//   ④ B(切れたまま・写真の中身を持っている): 2 人目の電話を直す → つなぐ → 写真の中身は戻らない・電話は入る
//   ⑤ S(切れたまま): 電話をもう一度直す → つなぐ → 安定版は写真の中身を書き戻す → 試験版の端末は置き場所の方を持ち続ける
//   ⑥ A: 1 人目の名刺を ✕ で消す(試験版の保存)→ クラウドも置き場所の方に戻る
//   ⑦ 片付け: 検査用の担当者・事業所を消す(新しい端末でも消えていること)。写真置き場に小さな検査用の絵が 2 枚ほど残る(だれの名簿にも付いていない)
//   画面に出すのは検査用の行だけ(お店の事業所・担当者の名前は出さない)
//   --many=25: 安定版で 1 人に名刺を 25 枚(店舗データの中)→ 試験版の端末が 20 枚 + 5 枚の 2 回に分けて全部移すこと(枚数の多いお店の予行)
//   node scripts/live_1130cmcard.mjs [--cleanup-only] [--many=25]   (LIVE_URL=試験版 / LIVE_STABLE_URL=安定版)
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const STABLE = (process.env.LIVE_STABLE_URL || 'https://tsumugi.ones-style.co.jp').replace(/\/$/, '');
const b = await chromium.launch(); const r = {}; const info = {};
const open = async (tag, view, base = BASE) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(base + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-card-' + Math.random().toString(36).slice(2, 6)); });
  await page.locator('input[autocomplete^="username"]').first().fill('test'); await page.locator('input[autocomplete="current-password"]').first().fill('testoooo');
  await page.locator('button[type=submit]:visible, button:visible:has-text("ログイン")').first().click(); await page.waitForTimeout(7000);
  // 「どなたですか」→ 試験 管理者 → 管理者パスワード(出たら) を、画面が落ち着くまで繰り返す
  // 「どなたですか」→ 試験 管理者 → 管理者パスワード(出たら test1234) を、画面が落ち着くまで繰り返す
  const settle = async () => { for (let i = 0; i < 6; i++) {
    const body = await page.locator('body').innerText();
    if (/管理者パスワードを入力/.test(body)) {
      const inp = page.locator('input[type=password]:visible, input[type=text]:visible, input:not([type]):visible').last();
      await inp.fill('test1234'); await page.waitForTimeout(200); await inp.press('Enter'); await page.waitForTimeout(1500);
      await page.locator('button:visible', { hasText: /^(入る|確認|OK|ログイン|決定)$/ }).first().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(4000);
      console.log(tag, 'after pw:', (await page.locator('body').innerText()).slice(0, 100).replace(/\n+/g, ' / ')); continue;
    }
    if (/どなたですか/.test(body)) { const el = page.locator('button:visible', { hasText: /試験 管理者/ }).first(); if (await el.count()) { await el.evaluate(b => b.click()); await page.waitForTimeout(3000); continue; } }
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-card-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };
const slog = (page, n = 80) => page.evaluate((n) => { try { return JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]').slice(-n).map(x => `${x.t} ${x.ev}${x.d ? ' ' + JSON.stringify(x.d).slice(0, 70) : ''}`); } catch { return []; } }, n);
const resume = async (page, view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const poll = async (fn, ms, step = 3000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise(z => setTimeout(z, step)); } };
const rowBtn = async (page, name, title) => { const idx = await page.evaluate(({ name, title }) => { const bs = [...document.querySelectorAll(`button[title="${title}"]`)].filter(b => b.offsetParent); return bs.findIndex(b => { const row = b.parentElement; return row && (row.innerText || '').split('\n')[0].trim() === name; }); }, { name, title }); if (idx < 0) return false; await page.locator(`button[title="${title}"]:visible`).nth(idx).click(); await page.waitForTimeout(700); return true; };
const addOffice = async (page, name) => { await page.locator('button:visible', { hasText: /事業所を追加/ }).first().click(); await page.waitForTimeout(500); await page.getByTestId('cm-office-name-new').fill(name); await page.waitForTimeout(200); await page.locator('button:visible', { hasText: /^追加$/ }).last().click(); await page.waitForTimeout(2500); };
const CLEAN_ONLY = process.argv.includes('--cleanup-only'); const BASIC = process.argv.includes('--basic'); // --basic = ①② だけ(置く・届く・絵が出る)。安定版にも読む側と書く側(テスト店舗)が入ったあとの本番の確かめ用
 const MANY = Number(((process.argv.find(a => a.startsWith('--many=')) || '').split('=')[1]) || 0);
const TAG = new Date().toTimeString().slice(0, 5).replace(':', '');
const MARK = /^検査用.*\(消してよい\)$/; const X = `検査用め${TAG}(消してよい)`; const P1 = `検査 いち${TAG}`, P2 = `検査 に${TAG}`;
const offs = (page) => page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); return ((d.systemSettings || {}).cmOffices || []).map(o => ({ name: o.name })); } catch { return []; } });
// 検査用の事業所の担当者だけ(名前・電話・名刺の形)。お店の担当者は数だけ
const cms = (page) => page.evaluate((src) => { try { const re = new RegExp(src); const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}');
  return ((d.systemSettings || {}).careManagers || []).filter(c => re.test(c.office || '')).map(c => ({ name: c.name, ph: c.phoneDirect || c.phone || '', cards: (c.businessCard || []).map(x => ({ sp: x.storagePath || '', inline: typeof x.data === 'string' && x.data.startsWith('data:'), len: (x.data || '').length })) })); } catch { return []; } }, MARK.source);
const cm = async (page, name) => (await cms(page)).find(c => c.name === name) || null;
const sizes = (page) => page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const l = (d.systemSettings || {}).careManagers || []; let inl = 0, st = 0; l.forEach(c => (c.businessCard || []).forEach(x => { if (typeof x.data === 'string' && x.data.startsWith('data:')) inl++; else if (x.storagePath) st++; })); return { persons: l.length, inlineCards: inl, storedCards: st, kb: Math.round(JSON.stringify(l).length / 1024) }; } catch { return null; } });
const stored = (c) => !!c && c.cards.length === 1 && c.cards[0].sp.startsWith('misc/cm/') && !c.cards[0].inline && c.cards[0].len === 0;
const inlined = (c) => !!c && c.cards.length === 1 && c.cards[0].inline && !c.cards[0].sp;
const png = await (async () => { const ctx = await b.newContext(); const p = await ctx.newPage(); const u = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 728; c.height = 440; const x = c.getContext('2d'); x.fillStyle = '#fff7ed'; x.fillRect(0, 0, 728, 440); x.fillStyle = '#9a3412'; x.font = '40px sans-serif'; x.fillText('検査用の名刺', 60, 220); return c.toDataURL('image/png'); }); await ctx.close(); return Buffer.from(u.split(',')[1], 'base64'); })();
// 担当者の行に印を付ける(並びが変わるので、使うたびに付け直す)
const mark = (page, name) => page.evaluate((name) => { document.querySelectorAll('[data-live-row]').forEach(e => e.removeAttribute('data-live-row')); const el = [...document.querySelectorAll('div.font-bold.text-sm.text-slate-800')].find(e => e.offsetParent && (e.textContent || '').trim() === name); const row = el && el.closest('div.shadow-sm'); if (!row) return false; row.setAttribute('data-live-row', '1'); return true; }, name);
const addPerson = async (page, office, sei, mei) => { await page.locator('button:visible', { hasText: /担当者を追加/ }).first().click(); await page.waitForTimeout(700);
  await page.getByTestId('cm-new-office').click(); await page.waitForTimeout(400); await page.getByTestId('cm-new-office-q').fill(office); await page.waitForTimeout(500);
  await page.locator(`[data-testid="cm-new-office-opt"][data-value="${office}"]`).first().click(); await page.waitForTimeout(400);
  await page.getByPlaceholder('姓 例: 鈴木').last().fill(sei); await page.getByPlaceholder('名 例: 一郎').last().fill(mei); await page.waitForTimeout(300);
  await page.locator('button:visible', { hasText: /^追加$/ }).last().click(); await page.waitForTimeout(2500); };
const addCard = async (page, name, n = 1) => { if (!(await mark(page, name))) return false; await page.locator('[data-live-row] input[type="file"]').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: n > 1 ? `kensa${i + 1}.png` : 'kensa.png', mimeType: 'image/png', buffer: png })));
  for (let i = 0; i < 8; i++) { if (await page.getByTestId('tsu-rotate').count()) { await page.locator('[data-testid="tsu-rotate"] button', { hasText: /登録|保存/ }).last().click(); break; } await page.waitForTimeout(500); }
  await page.waitForTimeout(6000 + n * 300); return true; };
const editPhone = async (page, name, tel) => { if (!(await mark(page, name))) return false; await page.locator('[data-live-row] button[title="編集"]').click(); await page.waitForTimeout(800);
  const t = page.locator('input[inputmode="tel"]:visible').first(); await t.fill(tel); await t.press('Tab'); await page.waitForTimeout(200); await page.locator('button:visible', { hasText: /^更新$/ }).last().click(); await page.waitForTimeout(3000); return true; };
const cardImg = async (page, name, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = (await mark(page, name)) ? await page.locator('[data-live-row] img').first().evaluate(e => ({ ok: e.complete && e.naturalWidth > 0, http: /^https?:/.test(e.src), data: e.src.startsWith('data:') })).catch(() => null) : null; if ((v && v.ok) || Date.now() - t0 > ms) return v; await page.waitForTimeout(1500); } };
const pushes = async (page, n = 4) => (await slog(page, 80)).filter(x => /push|blocked|resend|cm-card/.test(x)).slice(-n).join('\n  ');
// 片付け: 検査用の事業所の担当者 → 事業所の順に消す(確認の窓は自動で「OK」)
const cleanup = async (page) => { await resume(page, 'cmmaster'); const ps = (await cms(page)).map(c => c.name); const os = (await offs(page)).filter(o => MARK.test(o.name)).map(o => o.name); console.log('cleanup: persons', ps.length, 'offices', os.length);
  for (const nm of ps) { const hit = (await mark(page, nm)) ? await page.locator('[data-live-row] button[title="削除"]').click().then(() => true).catch(() => false) : false; console.log('cleanup person:', hit ? 'deleted' : 'row not found', nm); await page.waitForTimeout(2500); }
  for (const nm of os) { const hit = await rowBtn(page, nm, '削除'); console.log('cleanup office:', hit ? 'deleted' : 'row not found', nm.slice(0, 8)); await page.waitForTimeout(2500); }
  await page.waitForTimeout(8000); return (await cms(page)).length === 0 && (await offs(page)).filter(o => MARK.test(o.name)).length === 0; };
const cloudLeft = async (tag) => { const C = await open(tag, 'home', STABLE); const n = (await cms(C.page)).length + (await offs(C.page)).filter(o => MARK.test(o.name)).length; await C.ctx.close(); return n; };

const A = await open('A', 'cmmaster'); let made = false;
if (CLEAN_ONLY) { const okc = await cleanup(A.page); await A.page.waitForTimeout(12000); const n = await cloudLeft('C'); console.log(okc && n === 0 ? 'CLEANUP OK' : 'CLEANUP INCOMPLETE', n); await b.close(); process.exit(okc && n === 0 ? 0 : 1); }
try {
  if ((await cms(A.page)).length || (await offs(A.page)).some(o => MARK.test(o.name))) { console.log('leftover test rows → cleanup first'); await cleanup(A.page); await resume(A.page, 'cmmaster'); }
  info.before = await sizes(A.page); console.log('store before:', JSON.stringify(info.before));
  // テスト店舗に前からある「店舗データの中の名刺」は、A を開いた時点で自動で移る → 終わるのを待つ
  if (info.before && info.before.inlineCards > 0) { const mv = await poll(async () => (await slog(A.page, 120)).filter(x => /cm-card-move/.test(x)).pop() || null, 120000, 4000); console.log('existing cards moved:', mv); await A.page.waitForTimeout(8000); info.afterFirstMove = await sizes(A.page); console.log('store after first move:', JSON.stringify(info.afterFirstMove)); r.z_existing_moved = !!mv && !!info.afterFirstMove && info.afterFirstMove.inlineCards === 0; await resume(A.page, 'cmmaster'); }
  if (MANY) {
    // 枚数の多いお店の予行: 安定版で 1 人に MANY 枚 → 試験版の端末が全部移す
    await addOffice(A.page, X); made = true; await addPerson(A.page, X, '検査', 'いち' + TAG); r.m1_person_added = !!(await cm(A.page, P1));
    await A.page.waitForTimeout(10000); await A.ctx.setOffline(true);
    const Sd = await open('S', 'cmmaster', STABLE); r.m2_stable_got_person = !!(await poll(async () => !!(await cm(Sd.page, P1)), 60000)); await resume(Sd.page, 'cmmaster');
    r.m3_stable_cards_added = await addCard(Sd.page, P1, MANY); const s1 = await poll(async () => { const c = await cm(Sd.page, P1); return c && c.cards.length === MANY ? c : null; }, 60000);
    r.m4_stable_all_inline = !!s1 && s1.cards.every(x => x.inline && !x.sp); info.inlineKb = s1 ? Math.round(s1.cards.reduce((a, x) => a + x.len, 0) / 1024) : null; console.log('S cards', s1 && s1.cards.length, 'inline KB', info.inlineKb);
    await Sd.page.waitForTimeout(15000); console.log('S log:\n  ' + await pushes(Sd.page, 4)); await Sd.ctx.close();
    await A.ctx.setOffline(false); await resume(A.page, 'cmmaster'); info.beforeMove = await poll(async () => { const z = await sizes(A.page); return z && z.inlineCards === MANY ? z : null; }, 30000, 700); console.log('A before move:', JSON.stringify(info.beforeMove)); r.m5_a_got_inline = !!info.beforeMove; // 取り込みが済むまで待つ(移し始めるのは 8 秒より後)
    const done = await poll(async () => { const c = await cm(A.page, P1); return c && c.cards.length === MANY && c.cards.every(x => x.sp.startsWith('misc/cm/') && !x.inline) ? c : null; }, 240000, 4000);
    r.m6_all_moved = !!done; await A.page.waitForTimeout(12000); console.log('A log:\n  ' + (await slog(A.page, 200)).filter(x => /cm-card|push-ok|blocked/.test(x)).slice(-8).join('\n  '));
    r.m7_paths_unique = !!done && new Set(done.cards.map(x => x.sp)).size === MANY; info.afterMove = await sizes(A.page); console.log('A after move:', JSON.stringify(info.afterMove));
    const mvLog = (await slog(A.page, 200)).filter(x => /cm-card-move/.test(x)).pop() || ''; r.m8_log_counts = new RegExp('"n":' + MANY + ',"left":0,"dropped":0').test(mvLog); console.log('move log:', mvLog);
    const C = await open('C', 'cmmaster', STABLE); const c1 = await cm(C.page, P1); r.m9_cloud_all_paths = !!c1 && c1.cards.length === MANY && c1.cards.every(x => x.sp.startsWith('misc/cm/') && !x.inline && x.len === 0); info.cloudAfter = await sizes(C.page); console.log('cloud after:', JSON.stringify(info.cloudAfter)); await C.ctx.close();
    await resume(A.page, 'cmmaster'); await mark(A.page, P1); await A.page.waitForTimeout(8000); await mark(A.page, P1);
    const imgs = await A.page.locator('[data-live-row] img').evaluateAll(es => ({ n: es.length, ok: es.filter(e => e.complete && e.naturalWidth > 0).length })); r.m10_all_shown_after_reload = imgs.n === MANY && imgs.ok === MANY; console.log('A imgs', JSON.stringify(imgs));
    throw { skipMain: true };
  }
  // ① A: 検査用の事業所・担当者 2 名・1 人目に名刺
  await addOffice(A.page, X); made = true; await addPerson(A.page, X, '検査', 'いち' + TAG); await addPerson(A.page, X, '検査', 'に' + TAG);
  r.a1_persons_added = !!(await cm(A.page, P1)) && !!(await cm(A.page, P2));
  r.a2_card_added = await addCard(A.page, P1); const a1 = await cm(A.page, P1); r.a3_card_is_path_only = stored(a1); console.log('① A', JSON.stringify(a1));
  const ai = await cardImg(A.page, P1); r.a4_card_shown = !!ai && ai.ok; console.log('① A img', JSON.stringify(ai));
  await A.page.waitForTimeout(12000); console.log('A log:\n  ' + await pushes(A.page));
  // ② B(試験版): 届く・絵が出る・押すと大きく
  const B = await open('B', 'cmmaster');
  r.b1_got_card_path = !!(await poll(async () => stored(await cm(B.page, P1)), 60000)); await resume(B.page, 'cmmaster');
  const bi = await cardImg(B.page, P1); r.b2_card_shown_from_storage = !!bi && bi.ok && bi.http; console.log('② B img', JSON.stringify(bi));
  if (await mark(B.page, P1)) { await B.page.locator('[data-live-row] img').first().click(); await B.page.waitForTimeout(1500); r.b3_card_opens_big = await B.page.getByTestId('tsu-img-view').count() === 1; await B.page.keyboard.press('Escape'); await B.page.waitForTimeout(400); if (await B.page.getByTestId('tsu-img-view').count()) await B.page.locator('[data-testid="tsu-img-view"] button').first().click().catch(() => {}); await B.page.waitForTimeout(400); } else r.b3_card_opens_big = false;
  if (BASIC) { await B.ctx.close(); throw { skipMain: true }; }
  // B は「写真の中身を持ったままの端末」の役。自分で写真置き場へ移さないよう、置く通信だけ止める
  await B.ctx.route(/\/storage\/v1\/object\//, (rt) => { const m = rt.request().method(); return (m === 'POST' || m === 'PUT') ? rt.abort() : rt.continue(); });
  // ③ S(安定版): 2 人目に名刺 → 店舗データの中。A は切っておく(B が受け取る前に移さないように)
  await A.ctx.setOffline(true);
  const Sd = await open('S', 'cmmaster', STABLE); const O = await open('O', 'home', STABLE);
  r.s1_stable_got_persons = !!(await poll(async () => (await cm(Sd.page, P2)) && stored(await cm(Sd.page, P1)), 60000)); await resume(Sd.page, 'cmmaster');
  const si = await cardImg(Sd.page, P1, 6000); info.stable_shows_stored_card = !!si && si.ok; console.log('③ S(安定版)は写真置き場の名刺を出せるか:', info.stable_shows_stored_card);
  r.s2_stable_card_added = await addCard(Sd.page, P2); const s2 = await cm(Sd.page, P2); r.s3_stable_card_inline = inlined(s2); console.log('③ S', JSON.stringify(s2));
  r.b4_b_holds_inline = !!(await poll(async () => inlined(await cm(B.page, P2)), 120000, 2000)); await B.ctx.setOffline(true);
  r.o1_cloud_inline_first = !!(await poll(async () => inlined(await cm(O.page, P2)), 60000)); await Sd.ctx.setOffline(true);
  // A をつないで開き直す → 自動で写真置き場へ
  await A.ctx.setOffline(false); await resume(A.page, 'cmmaster');
  const mv2 = await poll(async () => { const c = await cm(A.page, P2); return stored(c) ? ((await slog(A.page, 120)).filter(x => /cm-card-move/.test(x)).pop() || 'moved') : null; }, 150000, 4000);
  r.a5_moved_to_storage = !!mv2; console.log('③ A move:', mv2, JSON.stringify(await cm(A.page, P2)));
  const ai2 = await cardImg(A.page, P2); r.a6_moved_card_shown = !!ai2 && ai2.ok;
  r.o2_cloud_moved = !!(await poll(async () => stored(await cm(O.page, P2)), 90000)); console.log('③ cloud', JSON.stringify(await cm(O.page, P2)));
  console.log('A log:\n  ' + await pushes(A.page, 6));
  // ④ B(切れたまま・写真の中身を持っている): 2 人目の電話を直す → つなぐ
  r.b5_b_still_inline = inlined(await cm(B.page, P2));
  r.b6_b_edit = await editPhone(B.page, P2, '03-0000-0001'); const b2 = await cm(B.page, P2); console.log('④ B offline', JSON.stringify(b2 && { ph: b2.ph, inline: b2.cards[0] && b2.cards[0].inline }));
  await B.ctx.setOffline(false);
  r.o3_cloud_got_phone = !!(await poll(async () => { const c = await cm(O.page, P2); return c && c.ph === '03-0000-0001'; }, 180000));
  await O.page.waitForTimeout(8000); const o3 = await cm(O.page, P2); r.o4_cloud_keeps_path = stored(o3) && o3.ph === '03-0000-0001'; console.log('④ cloud', JSON.stringify(o3));
  r.b7_b_healed = !!(await poll(async () => stored(await cm(B.page, P2)), 60000)); r.a7_a_keeps_path = !!(await poll(async () => { const c = await cm(A.page, P2); return stored(c) && c.ph === '03-0000-0001'; }, 60000));
  console.log('B log:\n  ' + await pushes(B.page, 8));
  // ⑤ S(安定版・切れたまま・写真の中身を持っている): 電話を直す → つなぐ → 安定版は写真の中身を書き戻す
  r.s4_s_edit = await editPhone(Sd.page, P2, '03-0000-0002'); await Sd.ctx.setOffline(false);
  r.a8_a_got_phone2 = !!(await poll(async () => { const c = await cm(A.page, P2); return c && c.ph === '03-0000-0002'; }, 180000));
  await A.page.waitForTimeout(6000); const a8 = await cm(A.page, P2); r.a9_a_keeps_path_after_stable = stored(a8) && a8.ph === '03-0000-0002'; console.log('⑤ A', JSON.stringify(a8));
  const b8 = await poll(async () => { const c = await cm(B.page, P2); return c && c.ph === '03-0000-0002' ? c : null; }, 60000); r.b8_b_keeps_path_after_stable = stored(b8); console.log('⑤ B', JSON.stringify(b8));
  const o5 = await cm(O.page, P2); info.stable_wrote_inline_back = inlined(o5); console.log('⑤ cloud(安定版が書き戻したか):', info.stable_wrote_inline_back, JSON.stringify(o5 && { ph: o5.ph }));
  // ⑥ A: 1 人目の名刺を ✕ で消す(試験版の保存)→ クラウドも置き場所の方に戻る
  await resume(A.page, 'cmmaster'); const a9 = await cm(A.page, P2); r.a10_a_keeps_path_after_reload = stored(a9);
  if (await mark(A.page, P1)) { await cardImg(A.page, P1, 8000); await mark(A.page, P1); await A.page.locator('[data-live-row] img').first().locator('xpath=..').locator('button').click(); await A.page.waitForTimeout(3000); }
  const a10 = await cm(A.page, P1); r.a11_card_deleted = !!a10 && a10.cards.length === 0;
  await A.page.waitForTimeout(12000); console.log('A log:\n  ' + await pushes(A.page, 5));
  await O.ctx.close(); await Sd.ctx.close(); await B.ctx.close();
  // 新しい端末(安定版 = クラウドをそのまま受け取る)で見る
  const C = await open('C', 'home', STABLE); const c1 = await cm(C.page, P1), c2 = await cm(C.page, P2); console.log('⑥ cloud(new device)', JSON.stringify({ c1, c2 }));
  r.c1_cloud_path_and_phone = stored(c2) && c2.ph === '03-0000-0002'; r.c2_cloud_card_deleted = !!c1 && c1.cards.length === 0; info.after = await sizes(C.page); console.log('store after:', JSON.stringify(info.after)); await C.ctx.close();
} catch (e) { if (!(e && e.skipMain)) { console.log('ERROR', String(e && e.stack || e).slice(0, 700)); r.no_error = false; } }
finally { if (made) { try { await A.ctx.setOffline(false); r.y_cleanup_local = await cleanup(A.page); await A.page.waitForTimeout(12000); const n = await cloudLeft('C2'); r.y_cleanup_cloud = n === 0; console.log('cleanup left in cloud:', n); } catch (e) { console.log('CLEANUP ERROR', String(e && e.message || e).slice(0, 300)); r.y_cleanup_local = false; } } }
console.log('INFO', JSON.stringify(info));
const bad = Object.entries(r).filter(([, v]) => v !== true); console.log(JSON.stringify(r, null, 1)); console.log(bad.length ? 'NG ' + bad.map(x => x[0]).join(',') : 'ALL OK ' + Object.keys(r).length);
await b.close(); process.exit(bad.length ? 1 : 0);
