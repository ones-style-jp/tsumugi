// trial743: 特記の上限なし / 紙は 100 字まで +「続きは支援経過表」/ 支援経過表の行へ / 1 つ前の画面に戻る
//   実行: node chk/chk_1213t743.mjs [port]
import { chromium, devices } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const mk = async (vp) => { const ctx = await b.newContext({ ...(vp.viewport ? vp : { viewport: vp }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); const dlg = []; page.on('dialog', d => { dlg.push(d.message()); if (page.__dismiss) d.dismiss(); else d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page, dlg }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, p, x]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })); Object.entries(x || {}).forEach(([k, val]) => sessionStorage.setItem(k, val)); }, [view, pid, extra]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));

const w = (page, ms) => page.waitForTimeout(ms);
const OUT = process.env.TSU_SHOT || '';
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: OUT + name }); };
const adm = (page) => page.evaluate(() => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', roleLabel: '管理者', isAdmin: true })));
const rv = (page) => page.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('tsumugi_resume_view')) || {}; } catch { return {}; } });
const open = async (page, o) => { await page.evaluate((o) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ pid: null, ...o, t: Date.now() })), o); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const nav = async (page, label) => { const hit = await page.evaluate((label) => { const re = new RegExp('^' + label + '(\\s*\\d+)?$'); const c = [...document.querySelectorAll('button')].filter(b => b.offsetParent && re.test((b.innerText || '').trim())); for (const b of c) { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (t && (b === t || b.contains(t))) { b.click(); return true; } } return false; }, label); if (!hit) console.log('NAV 見つからない', label); await w(page, 1300); };
const nl = (t, c = 65) => { const ls = String(t).split('\n'); let u = 0; ls.forEach((ln, i) => { const n = [...ln].length; u += i < ls.length - 1 ? Math.max(1, Math.ceil(n / c)) * c : n; }); return u; };
const MORE = '…（続きは支援経過表）', NONE = '…（以下略）';
/* ★ 2026-12-14 trial746: 紙に入る量が 100 → 130 字(1 行 65 字)になった。T100 = ちょうど入る 130 字・T101 = 1 字多い 131 字(名前は前のまま)。日誌の紙は 100 字のまま */ const T100 = 'あ'.repeat(130), T101 = '見本の特記' + 'い'.repeat(126), T300 = 'ＺＺ長文' + 'う'.repeat(146) + '\n' + 'え'.repeat(150), TABS = '家族より連絡' + 'お'.repeat(144), TPZ = '検査のため' + 'か'.repeat(135), THID = '消した行の日' + 'き'.repeat(150);
// 全員が毎日 午前に来る形 + 11 月の記録(100 字 / 101 字 / 300 字と改行 / 欠席 150 字 / 休止 140 字 / 休止の短い字 / 支援経過表で消した行)
const seed = (page) => page.evaluate(([T100, T101, T300, TABS, TPZ, THID]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.patients.forEach(p => { if (p.status === '利用中' && !p.endDate) { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; } });
  d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
  const P = d.patients.find(p => p.status === '利用中' && !p.endDate);
  const id = (day) => `tr_${P.id}_2026_11_${day}`;
  const mkr = (day, status, tokki) => ({ id: id(day), patientId: P.id, name: P.name, kana: P.kana || '', date: `11月${day}日`, year: 2026, dayOfWeek: '日月火水木金土'[new Date(2026, 10, day).getDay()], status, tokki, exercises: {}, done: false, recorder: '見本 管理者', _savedAt: Date.now() - 86400000 });
  d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === P.id && r.year === 2026 && /^11月/.test(r.date || '')));
  d.ticketRecords.push(mkr(2, '出席', T100), mkr(3, '出席', T101), mkr(4, '出席', T300), mkr(5, '欠席', TABS), mkr(6, '休止', TPZ), mkr(7, '休止', '入院中'), mkr(9, '出席', THID));
  P.pauseHistory = [{ fromDate: '2026-11-06', toDate: '2026-11-07', reason: '検査入院' }];
  P.personalFile = { ...(P.personalFile || {}), supportProgressHidden: [...((P.personalFile || {}).supportProgressHidden || []), `st_${id(9)}`] };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now())); return { pid: P.id, name: P.name, id2: id(2), id3: id(3), id4: id(4), id5: id(5), id6: id(6), id7: id(7), id9: id(9) }; }, [T100, T101, T300, TABS, TPZ, THID]);

// ===== A 提供記録入力(PC の表): 特記に上限なし・紙に入る量を数字で =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page);
  await open(page, { view: 'record', ampm: 'AM' });
  const ta = page.locator('textarea[data-testid^="rv-tokki-"]').first(); const pidA = (await ta.getAttribute('data-testid')).replace('rv-tokki-', '');
  const cnt = page.locator('tr', { has: page.locator(`[data-testid="rv-tokki-${pidA}"]`) }).getByTestId('tokki-count');
  ok((await ta.getAttribute('maxlength')) == null, 'A 特記の欄に 字数の上限(maxLength)が無い');
  ok(/130 字/.test((await ta.getAttribute('placeholder')) || ''), `A 空のとき「紙には 130 字まで」と薄い字で出る (${await ta.getAttribute('placeholder')})`);
  await ta.fill(T100); await w(page, 300);
  ok((await cnt.innerText()).replace(/\s+/g, ' ').trim() === '130 / 130' && (await cnt.getAttribute('data-over')) === '0', `A 130 字ちょうどは「130 / 130」(${(await cnt.innerText()).trim()})`);
  ok((await page.getByTestId('char-full').count()) === 0, 'A 「上限です」は出ない');
  await ta.fill(T101); await w(page, 300);
  ok((await ta.inputValue()) === T101 && (await cnt.getAttribute('data-over')) === '1' && /131 字/.test(await cnt.innerText()) && /紙は 130 字まで/.test(await cnt.innerText()), `A 131 字も入り「131 字・紙は 130 字まで」(${(await cnt.innerText()).replace(/\s+/g, ' ')})`);
  await ta.fill(T300); await w(page, 300);
  ok((await ta.inputValue()) === T300 && /297 字|30\d 字/.test(await cnt.innerText()), `A 300 字・改行つきも そのまま入る (${[...(await ta.inputValue())].length} 字 / ${(await cnt.innerText()).replace(/\s+/g, ' ')})`);
  const bx = await ta.boundingBox(); const rowH = await page.locator('tr', { has: page.locator(`[data-testid="rv-tokki-${pidA}"]`) }).first().evaluate(el => el.offsetHeight);
  const rowH2 = await page.locator('#record-table tbody tr').nth(1).evaluate(el => el.offsetHeight);
  ok(Math.abs(rowH - rowH2) <= 2, `A 長い特記を入れても 行の高さは変わらない (${rowH} / ${rowH2})`);
  // 一言で足しても切らない
  await ta.fill(T100); await w(page, 200);
  const pick = page.getByTestId(`rv-tokki-pick-${pidA}`);
  if (await pick.count()) { const opts = await pick.locator('option').allInnerTexts(); const idx = opts.findIndex((t, i) => i > 0 && t.trim()); if (idx > 0) { await pick.selectOption({ index: idx }); await w(page, 300); const v = await ta.inputValue(); ok([...v].length > 130 && v.startsWith(T100), `A 一言を足しても 130 字で切らない (${[...v].length} 字)`); } }
  await ta.fill(T300); await w(page, 3500);
  let d = await data(page); let saved = (d.ticketRecords || []).find(r => r.tokki === T300 && String(r.patientId) === String(pidA) && !/^11月/.test(r.date || ''));
  if (!saved) { await page.locator('button:visible', { hasText: /^保存$/ }).first().click().catch(() => {}); await w(page, 2500); d = await data(page); saved = (d.ticketRecords || []).find(r => r.tokki === T300 && !/^11月/.test(r.date || '')); }
  ok(!!saved, 'A 300 字の特記が そのまま保存される');
  await open(page, { view: 'record', ampm: 'AM' });
  ok((await page.getByTestId(`rv-tokki-${pidA}`).inputValue()) === T300, 'A 読み込み直しても 300 字のまま');
  await shot(page, 'a_record.png'); await ctx.close(); }

// ===== B スマホの札: 欄が量に合わせて伸びる・はみ出さない =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page); await seed(page);
  await open(page, { view: 'record', ampm: 'AM' });
  await page.locator('[data-testid^="rv-crow-"]').first().click(); await w(page, 600);
  const ta = page.locator('textarea[data-testid^="rv-ctokki-"]:visible').first();
  ok((await ta.count()) === 1 && (await ta.evaluate(el => el.tagName)) === 'TEXTAREA' && (await ta.getAttribute('maxlength')) == null, 'B スマホの特記も 上限なしの欄');
  const h0 = (await ta.boundingBox()).height;
  await ta.fill('見本' + 'あ'.repeat(148)); await w(page, 400);
  const h1 = (await ta.boundingBox()).height; const bx = await ta.boundingBox();
  ok(h0 >= 43 && h1 > h0 + 20, `B 長い文を入れると 欄が伸びる (${Math.round(h0)} → ${Math.round(h1)}px)`);
  const cnt = page.getByTestId('tokki-count').first();
  ok(/150 字/.test(await cnt.innerText()) && /紙は 130 字まで/.test(await cnt.innerText()), `B 「150 字・紙は 130 字まで」(${(await cnt.innerText()).replace(/\s+/g, ' ')})`);
  const sw = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  ok(sw.sw <= sw.iw + 1 && bx.x + bx.width <= sw.iw + 1, `B 横にはみ出さない (${sw.sw} / ${sw.iw})`);
  await shot(page, 'b_phone.png'); await ctx.close(); }

// ===== C サービス提供記録の紙: 100 字までは今までどおり・超えたら 入る所までと「…（続きは支援経過表）」 =====
// ===== D 押すと 支援経過表のその日の行へ・「サービス提供記録に戻る」で同じ方・同じ月へ =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); const S0 = await seed(page);
  await open(page, { view: 'ticket', pid: S0.pid });
  await page.locator('input[type="month"]').first().fill('2026-11'); await w(page, 1500);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#print-content-ticket tr.tokki-row')].map(tr => { const wrap = tr.querySelector('td:last-child .cell-wrap'); const sp = wrap && wrap.querySelector(':scope > span'); const more = wrap && wrap.querySelector('[data-testid="tk-more"]'); return { h: tr.offsetHeight, text: wrap ? wrap.innerText : '', fs: sp ? parseFloat(getComputedStyle(sp).fontSize) : 0, sh: sp ? sp.scrollHeight : 0, ch: wrap ? wrap.clientHeight : 0, more: more ? more.innerText : '', go: more ? more.getAttribute('data-go') : '', color: more ? getComputedStyle(more).color : '', deco: more ? getComputedStyle(more).textDecorationLine : '' }; }));
  const R = await rows(); const day = (n) => R[n - 1];
  ok(R.length >= 30 && R.every(r => r.h <= 31), `C 特記の行の高さは 30px のまま (${R.length} 行・最大 ${Math.max(...R.map(r => r.h))}px)`);
  ok(day(2).text === T100 && !day(2).more && day(2).fs >= 9.5, `C 130 字は そのまま全部出る・字の大きさも同じ (${day(2).fs}px)`);
  ok(day(3).more === MORE && day(3).go === '1' && day(3).text.endsWith(MORE) && nl(day(3).text) <= 130 && T101.startsWith(day(3).text.slice(0, -MORE.length)), `C 131 字は 入る所まで +「…（続きは支援経過表）」(${[...day(3).text].length} 字)`);
  ok(day(3).fs >= 9.5 && day(3).sh <= day(3).ch + 1, `C 字の大きさは変えない・枠からはみ出さない (${day(3).fs}px・${day(3).sh}/${day(3).ch})`);
  ok(day(4).more === MORE && nl(day(4).text.replace(/\s+/g, ' ')) <= 130 && day(4).text.startsWith('ＺＺ長文') && day(4).sh <= day(4).ch + 1, `C 300 字・改行つきも 紙に入る量で切る (${[...day(4).text].length} 字)`);
  ok(day(5).more === MORE && day(5).go === '1' && day(5).text.startsWith('家族より連絡'), 'C 欠席の理由が長いときも 同じ出し方');
  ok(day(6).more === MORE && day(6).go === '1', 'C 休止の日の長い特記も「続きは支援経過表」');
  ok(day(7).text === '入院中' && !day(7).more, 'C 短い特記は そのまま');
  ok(day(9).more === NONE && day(9).go === '0' && day(9).text.endsWith(NONE), `C 支援経過表でその行を消してあるときは「…（以下略）」(押せない) (${day(9).more})`);
  ok(/rgb\(4, 120, 87\)/.test(day(3).color) && /underline/.test(day(3).deco), `C 画面では 押せると分かる色と下線 (${day(3).color})`);
  const over = await page.evaluate(() => [...document.querySelectorAll('#print-content-ticket .tp')].map(tp => tp.scrollHeight - tp.clientHeight));
  ok(over.every(x => x <= 1), `C 紙は 1 枚に収まったまま (${over.join(',')})`);
  await shot(page, 'c_ticket.png');
  // D
  await page.locator('#print-content-ticket tr.tokki-row').nth(2).getByTestId('tk-more').click(); await w(page, 2000);
  const pf = await page.evaluate((k) => { const el = [...document.querySelectorAll('[data-sp-id]')].find(x => x.getAttribute('data-sp-id') === k); const r = el ? el.getBoundingClientRect() : null; const ta = el ? el.querySelector('textarea') : null; return { head: (document.querySelector('[data-testid="pf-cat-head"]') || {}).innerText || '', has: !!el, flash: el ? el.getAttribute('data-sp-flash') : null, inView: !!r && r.top >= 0 && r.bottom <= window.innerHeight, text: ta ? ta.value : (el ? el.innerText : '') }; }, `st_${S0.id3}`);
  ok((await rv(page)).view === 'master' && /支援経過表/.test(pf.head), `D 押すと その方の個人ファイルの支援経過表が開く (${pf.head.split('\n')[0]})`);
  ok(pf.has && pf.flash === '1' && pf.inView, `D その日の行が 見える所に色つきで出る (${JSON.stringify({ has: pf.has, flash: pf.flash, inView: pf.inView })})`);
  ok(pf.text.includes(T101), 'D 支援経過表の行には 全文が入っている');
  const vis = await page.evaluate((k) => { const el = [...document.querySelectorAll('[data-sp-id]')].find(x => x.getAttribute('data-sp-id') === k); const ta = el && el.querySelector('textarea'); return ta ? { sh: ta.scrollHeight, ch: ta.clientHeight } : null; }, `st_${S0.id4}`);
  ok(!!vis && vis.sh <= vis.ch + 2, `D 300 字の行も、送らずに全文が見える (${JSON.stringify(vis)})`);
  const ex = await page.evaluate(([k5, k6, k7, k9, TABS, TPZ]) => { const f = (k) => [...document.querySelectorAll('[data-sp-id]')].find(x => x.getAttribute('data-sp-id') === k); const tx = (el) => el ? ((el.querySelector('textarea') || {}).value || el.innerText) : ''; return { r5: tx(f(k5)).includes(TABS), r6: tx(f(k6)).includes(TPZ), r7: !!f(k7), r9: !!f(k9) }; }, [`st_${S0.id5}`, `st_${S0.id6}`, `st_${S0.id7}`, `st_${S0.id9}`, TABS, TPZ]);
  ok(ex.r5 && ex.r6, `D 欠席の理由・休止の日の長い特記も 支援経過表に全文 (${JSON.stringify(ex)})`);
  ok(!ex.r7 && !ex.r9, 'D 休止の期間の短い特記は 今までどおり行を出さない・消した行は出ない');
  await shot(page, 'd_support.png');
  const chip = page.getByTestId('back-chip-pf');
  ok((await chip.count()) === 1 && /サービス提供記録に戻る/.test(await chip.innerText()), `D 個人ファイルの上に「サービス提供記録に戻る」(${(await chip.count()) ? await chip.innerText() : 'なし'})`);
  await chip.click(); await w(page, 2000);
  const back = { view: (await rv(page)).view, month: await page.locator('input[type="month"]').first().inputValue().catch(() => ''), name: await page.getByTestId('ticket-patient').innerText().catch(() => '') };
  ok(back.view === 'ticket' && back.month === '2026-11' && back.name.includes(S0.name), `D 押すと サービス提供記録の 同じ方・同じ月に戻る (${JSON.stringify(back)})`);
  ok((await page.getByTestId('back-chip').count()) === 0, 'D 戻ったあとは「戻る」を出さない(戻る先が無い)');
  // 欠席の日からも飛べる
  await page.locator('#print-content-ticket tr.tokki-row').nth(4).getByTestId('tk-more').click(); await w(page, 2000);
  const f5 = await page.evaluate((k) => { const el = [...document.querySelectorAll('[data-sp-id]')].find(x => x.getAttribute('data-sp-id') === k); return !!el && el.getAttribute('data-sp-flash') === '1'; }, `st_${S0.id5}`);
  ok(f5, 'D 欠席の日の「続きは支援経過表」からも その日の行へ');
  // × で閉じても、上の帯から戻れる
  await page.getByTestId('pf-close-btn').click(); await w(page, 800);
  const chip2 = page.getByTestId('back-chip');
  ok((await chip2.count()) === 1 && /サービス提供記録に戻る/.test(await chip2.innerText()), 'D 個人ファイルを閉じても、上の帯に「サービス提供記録に戻る」');
  await shot(page, 'd_master_chip.png');
  await ctx.close(); }

// ===== E 1 つ前の画面に戻る(PC): 日誌 → 送迎表 → その日の日誌 / 提供記録入力 → 連絡帳 → 同じ日・午後 =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page);
  const D = await page.evaluate(() => { const t = new Date(); t.setDate(t.getDate() - 3); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() - 1); return { iso: `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`, md: `${t.getMonth() + 1}月${t.getDate()}日` }; });
  await open(page, { view: 'diary', date: D.iso, ampm: 'AM' });
  ok((await page.getByTestId('back-chip').count()) === 0, 'E 開いた直後は「戻る」を出さない');
  ok((await rv(page)).date === D.iso, `E 用意: ${D.md} の日誌`);
  await nav(page, '送迎表');
  let chip = page.getByTestId('back-chip');
  ok((await rv(page)).view === 'transport' && (await chip.count()) === 1 && (await chip.innerText()).trim() === '日誌に戻る', `E 送迎表へ移ると 上の帯に「日誌に戻る」(${(await chip.count()) ? (await chip.innerText()).trim() : 'なし'})`);
  const hb = await page.evaluate(() => { const c = document.querySelector('[data-testid="back-chip"]').getBoundingClientRect(); const h = document.querySelector('header.tsu-app-header').getBoundingClientRect(); const t = document.querySelector('header.tsu-app-header h1').getBoundingClientRect(); return { in: c.top >= h.top && c.bottom <= h.bottom + 0.5, after: c.left >= t.right - 0.5, hh: Math.round(h.height) }; });
  ok(hb.in && hb.after && hb.hh === 48, `E 上の帯の高さ(48px)は変わらず、画面名の右に出る (${JSON.stringify(hb)})`);
  await shot(page, 'e_transport.png');
  await chip.click(); await w(page, 1800);
  let r = await rv(page); const txt = await page.locator('#appMainArea').innerText();
  ok(r.view === 'diary' && r.date === D.iso && r.ampm === 'AM', `E 押すと ${D.md} の日誌に戻る(今日に戻らない) (${JSON.stringify({ v: r.view, d: r.date, a: r.ampm })})`);
  ok(txt.includes(D.md.replace('月', ' 月 ').replace('日', ' 日')) || txt.includes(D.md), `E 日誌の紙の日付も ${D.md}`);
  ok((await page.getByTestId('back-chip').count()) === 0, 'E 戻ったあとは「戻る」を出さない');
  await shot(page, 'e_diary_back.png');
  // ホームから来たときは出さない
  await nav(page, 'ホーム');
  ok((await page.getByTestId('back-chip').count()) === 1 && /日誌に戻る/.test(await page.getByTestId('back-chip').innerText()), 'E ホームへ移ったときは「日誌に戻る」');
  await nav(page, '送迎表');
  ok((await page.getByTestId('back-chip').count()) === 0, 'E 1 つ前がホームのときは出さない');
  // 提供記録入力(その日・午後) → 連絡帳 → 戻る
  await open(page, { view: 'record', date: D.iso, ampm: 'PM' });
  await nav(page, '連絡帳');
  chip = page.getByTestId('back-chip');
  ok((await chip.count()) === 1 && (await chip.innerText()).trim() === '提供記録入力に戻る', `E 連絡帳へ移ると「提供記録入力に戻る」(${(await chip.count()) ? (await chip.innerText()).trim() : 'なし'})`);
  await chip.click(); await w(page, 1800); r = await rv(page);
  ok(r.view === 'record' && r.date === D.iso && r.ampm === 'PM', `E 押すと 同じ日・午後の提供記録入力に戻る (${JSON.stringify({ v: r.view, d: r.date, a: r.ampm })})`);
  // 送迎表を離れたら今日に戻す決まりは、ふつうに移るときは今までどおり
  await open(page, { view: 'transport', date: D.iso, ampm: 'AM' });
  await nav(page, '日誌'); r = await rv(page);
  ok(r.view === 'diary' && r.date !== D.iso, `E 送迎表から ふつうに日誌へ移ると 今までどおり今日(次の営業日)の日誌 (${r.date})`);
  await page.getByTestId('back-chip').click(); await w(page, 1800); r = await rv(page);
  ok(r.view === 'transport' && r.date === D.iso, `E 「送迎表に戻る」で 見ていた週の送迎表へ (${r.date})`);
  await ctx.close(); }

// ===== F スマホ・iPad: 「戻る」が上の帯に収まる =====
for (const [nm, vp, label] of [['ph', devices['iPhone 13'], '戻る'], ['ipad', devices['iPad Mini'], '日誌に戻る']]) { const { ctx, page } = await mk(vp); await adm(page); await seed(page);
  const D = await page.evaluate(() => { const t = new Date(); t.setDate(t.getDate() - 3); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() - 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; });
  await open(page, { view: 'diary', date: D, ampm: 'AM' });
  if (nm !== 'ph') { await page.getByTestId('hdr-side-toggle').click(); await w(page, 600); } await nav(page, '送迎表');
  const chip = page.getByTestId('back-chip');
  const g = (await chip.count()) ? await page.evaluate(() => { const c = document.querySelector('[data-testid="back-chip"]'); const r = c.getBoundingClientRect(); const h = document.querySelector('header.tsu-app-header'); const hr = h.getBoundingClientRect(); const others = [...h.querySelectorAll('button, [data-testid="hdr-recorder"]')].filter(x => x !== c && !c.contains(x) && x.offsetParent).map(x => x.getBoundingClientRect()); const hit = others.some(o => !(o.right <= r.left + 0.5 || o.left >= r.right - 0.5)); return { text: c.innerText.trim(), h: Math.round(r.height), in: r.left >= 0 && r.right <= window.innerWidth + 0.5 && r.top >= hr.top - 0.5 && r.bottom <= hr.bottom + 0.5, hit, hh: Math.round(hr.height), sw: document.documentElement.scrollWidth <= window.innerWidth + 1 }; }) : null;
  ok(!!g && g.text === label, `F ${nm} 送迎表へ移ると「${label}」(${g ? g.text : 'なし'})`);
  ok(!!g && g.in && !g.hit && g.sw && g.hh === 48, `F ${nm} 上の帯に収まり、ほかのボタンと重ならない (${JSON.stringify(g)})`);
  ok(!!g && g.h >= 40, `F ${nm} 指で押せる高さ (${g ? g.h : 0}px)`);
  await shot(page, `f_${nm}.png`);
  if (g) { await chip.click(); await w(page, 1800); const r = await rv(page); ok(r.view === 'diary' && r.date === D, `F ${nm} 押すと その日の日誌に戻る (${r.view} ${r.date})`); }
  await ctx.close(); }

// ===== G 日誌の紙: 長い特記は 入る所までと「…（続きは支援経過表）」・行の高さは変わらない =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); const S0 = await seed(page);
  await open(page, { view: 'diary', date: '2026-11-04', ampm: 'AM' });
  const g = await page.evaluate(() => { const tds = [...document.querySelectorAll('#appMainArea td')].filter(td => /^ＺＺ長文/.test(td.innerText || '')); const td = tds[0]; if (!td) return null; const tr = td.closest('tr'); const sib = tr.nextElementSibling || tr.previousElementSibling; return { text: td.innerText, h: tr.offsetHeight, h2: sib ? sib.offsetHeight : 0 }; });
  ok(!!g && g.text.endsWith(MORE) && nl(g.text.replace(/\s+/g, ' '), 50) <= 100, `G 日誌の(紙は 100 字のまま)「様子・欠席理由」も 入る所まで +「…（続きは支援経過表）」(${g ? [...g.text].length : 0} 字)`);
  ok(!!g && Math.abs(g.h - g.h2) <= 1, `G 日誌の行の高さは ほかの行と同じ (${g ? g.h : 0} / ${g ? g.h2 : 0})`);
  await shot(page, 'g_diary.png'); await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
