// 2026-12-22 trial797(本部「日誌の担当追加は だいたいが応援。応援として名簿に登録・いつまで も日誌で・役職が管理者でも 管理者の権限は付けない」)
//   日誌の「担当者追加」→ 応援の行として 従業員名簿にも入る(来る期間 = この日だけ / いつまで)。役職が管理者の方・名簿にいる方と同じ名前の方は 今までどおり この日だけ
//   実行: node chk/chk_1222diaryouen.mjs --port 4175 [--out <スクショの置き場>/]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const OUT = (() => { const i = process.argv.indexOf('--out'); return i >= 0 ? process.argv[i + 1] : ''; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const mk = async (vw, vh) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const nav = async (page, view, date, ampm) => { await page.evaluate(([v, date, ampm]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, date: date || null, ampm: ampm || 'AM', t: Date.now() })); }, [view, date, ampm]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const staff = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).diarySettings || {}).staff || []);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const T = iso(new Date()); const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const T1 = plus(1), T3 = plus(3);
const md = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: OUT + name }); };
const openAdd = async (page) => { await page.locator('button:visible', { hasText: /^担当者追加$/ }).first().click(); await page.waitForTimeout(400); };
const add = async (page, { name, role, ampm, until }) => { await openAdd(page);
  if (role) await page.getByTestId('diary-add-box').locator('select').first().selectOption(role);
  if (ampm) await page.getByTestId('diary-add-box').locator('button', { hasText: ampm }).first().click();
  if (until) { await page.getByTestId('diary-add-span-until').click(); await page.waitForTimeout(150); await page.getByTestId('diary-add-until').fill(until); }
  await page.getByTestId('diary-add-name').fill(name); await page.getByTestId('diary-add-ok').click(); await page.waitForTimeout(500); };
const save = async (page) => { const sv = page.locator('button:visible', { hasText: /^保存$/ }).first(); if (await sv.count()) await sv.click().catch(() => {}); await page.waitForTimeout(2500); };
const diaryTxt = (page) => page.evaluate(() => { const el = document.querySelector('#diary-print-content') || document.body; return el.innerText; });

{ const { ctx, page } = await mk(1366, 1000);
  // 休みの日でも日誌を開けるように・記録者(管理者)を入れておく
  const regName = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.holidays = []; d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); const st = ((d.diarySettings || {}).staff || []).find(s => s && s.name && !s._tempHelp && s.role !== '管理者' && !s._to); return st ? st.name : ''; });
  await nav(page, 'diary', T, 'AM');
  await openAdd(page);
  const m0 = await page.evaluate(() => { const bx = document.querySelector('[data-testid="diary-add-box"]'); const r = bx.getBoundingClientRect(); return { note: document.querySelector('[data-testid="diary-add-note"]')?.innerText || '', day: document.querySelector('[data-testid="diary-add-span-day"]')?.getAttribute('data-on'), until: !!document.querySelector('[data-testid="diary-add-until"]'), inside: r.top >= 0 && r.bottom <= window.innerHeight }; });
  R(/応援/.test(m0.note) && /従業員名簿/.test(m0.note) && /PIN/.test(m0.note) && m0.day === '1' && !m0.until && m0.inside, '小窓: 応援として名簿に入る の説明・来る期間は 初めが「この日だけ」', m0);
  await shot(page, 'd_modal.png');
  await page.locator('[data-testid="diary-add-box"] button', { hasText: '閉じる' }).click(); await page.waitForTimeout(200);

  // ① この日だけ → 応援の行(その日から その日まで)
  await add(page, { name: '応援 見本' }); await save(page);
  let st = await staff(page); const a = st.find(s => s.name === '応援 見本');
  R(a && a._ouen === true && a._viaDiary === true && a._from === T && a._to === T && !a._tempHelp && a.role === '介護職員', '① この日だけ: 応援の行として保存(その日から その日まで・この日だけの印は付けない)', a);
  R(/応援 見本/.test(await diaryTxt(page)), '① 日誌の担当職員に出る');
  // ② いつまで・午前だけ・看護師
  await add(page, { name: '応援 期間', role: '看護師', ampm: 'AM のみ', until: T3 }); await save(page);
  st = await staff(page); const p = st.find(s => s.name === '応援 期間');
  R(p && p._ouen && p._viaDiary && p._from === T && p._to === T3 && p.ampm === 'AM' && p.role === '看護師', '② いつまで: その日まで の応援の行(午前だけ)', p);
  // ③ 役職が管理者 → 今までどおり この日だけ
  await add(page, { name: '応援 管理', role: '管理者' }); await save(page);
  st = await staff(page); const g = st.find(s => s.name === '応援 管理');
  R(g && g._tempHelp === true && g._helpDate === T && !g._ouen && !g._viaDiary, '③ 役職が管理者の方は 今までどおり この日だけ(名簿・最初の画面に出さない)', g);
  // ④ 名簿にいる方と同じ名前 → この日だけ
  if (regName) { await add(page, { name: regName, role: '看護師' }); await save(page); st = await staff(page); const sm = st.filter(s => s.name === regName);
    R(sm.some(s => s._tempHelp && s._helpDate === T) && !sm.some(s => s._viaDiary), '④ 名簿にいる方と同じ名前は この日だけ(応援の行を作らない)', sm.map(s => ({ role: s.role, t: !!s._tempHelp, v: !!s._viaDiary }))); }
  else R(false, '④ 用意: 名簿の方が見つからない');
  // ⑤ 小窓の一覧: 応援の印と期間
  await openAdd(page);
  const l = await page.evaluate(([aid, pid]) => ({ a: document.querySelector(`[data-testid="diary-add-ouen-${aid}"]`)?.innerText || '', p: document.querySelector(`[data-testid="diary-add-ouen-${pid}"]`)?.innerText || '', list: document.querySelector('[data-testid="diary-add-list"]')?.innerText || '', pin: document.querySelectorAll('[data-testid^="diary-add-pin"]').length }), [a.id, p.id]);
  R(l.a === `応援・${md(T)}だけ` && l.p === `応援・${md(T3)}まで` && /この日だけ/.test(l.list) && /応援 管理/.test(l.list), '⑤ 小窓の一覧: 応援の方には 期間の印・管理者の方は この日だけ の印', l);
  R(l.pin === 0, '⑤ 見本(クラウドなし)では PIN の行は出ない', l.pin);
  await shot(page, 'd_list.png');
  await page.locator('[data-testid="diary-add-box"] button', { hasText: '閉じる' }).click(); await page.waitForTimeout(200);

  // ⑥ 従業員名簿: 応援・日誌で追加 の印
  await page.evaluate(() => { sessionStorage.setItem('tsumugiAdminVerified', '1'); });
  await nav(page, 'settings'); await page.getByTestId('settings-vtab-staff').click(); await page.waitForTimeout(1200);
  const ro = await page.evaluate(([aid, pid, gid]) => ({ a: !!document.querySelector(`[data-testid="staff-ouen-${aid}"]`) && !!document.querySelector(`[data-testid="staff-viadiary-${aid}"]`), p: !!document.querySelector(`[data-testid="staff-ouen-${pid}"]`) && !!document.querySelector(`[data-testid="staff-viadiary-${pid}"]`), g: !!document.querySelector(`[data-testid="staff-ouen-${gid}"]`), txt: /応援 見本/.test(document.body.innerText) && /応援 期間/.test(document.body.innerText), help: document.querySelector('[data-testid="roster-help-today"]')?.innerText || '' }), [a.id, p.id, g.id]);
  R(ro.a && ro.p && ro.txt && !ro.g, '⑥ 従業員名簿に 応援の行として出る(「応援」「日誌で追加」の印)', ro);
  R(!/応援 管理/.test(ro.help) && !/応援 見本/.test(ro.help), '⑥ 「今日だけの方」の枠に 応援の方・管理者の役職で足した方は出ない(管理者の役職の方は 日誌だけ)', ro.help.slice(0, 60));
  await shot(page, 'd_roster.png');

  // ⑦ 次の日の日誌: この日だけの方は出ない・いつまでの方は 午前だけ出る
  await nav(page, 'diary', T1, 'AM'); const dA = await diaryTxt(page);
  R(!/応援 見本/.test(dA) && /応援 期間/.test(dA) && !/応援 管理/.test(dA), '⑦ 次の日の午前: この日だけの方は出ない・いつまでの方は出る');
  await nav(page, 'diary', T1, 'PM'); const dP = await diaryTxt(page);
  R(!/応援 期間/.test(dP) && !/応援 見本/.test(dP), '⑦ 次の日の午後: 午前だけの方は出ない');
  // ⑧ 途中の日で削除 → 行は消さず「いつまで」が前の日に
  await nav(page, 'diary', T1, 'AM'); await openAdd(page);
  await page.getByTestId(`diary-add-row-${p.id}`).locator('button', { hasText: '削除' }).click(); await page.waitForTimeout(300);
  await page.locator('[data-testid="diary-add-box"] button', { hasText: '閉じる' }).click(); await save(page);
  st = await staff(page); const p2 = st.find(s => s.id === p.id);
  R(p2 && p2._to === T && p2._from === T, '⑧ 途中の日で削除: 行は残り「いつまで」が前の日になる(前の日の日誌から消えない)', p2 && { from: p2._from, to: p2._to });
  await nav(page, 'diary', T, 'AM'); R(/応援 期間/.test(await diaryTxt(page)), '⑧ 初めの日の日誌には そのまま出ている');
  // ⑨ 初めの日で削除 → 行ごと消える
  await openAdd(page); await page.getByTestId(`diary-add-row-${a.id}`).locator('button', { hasText: '削除' }).click(); await page.waitForTimeout(300);
  await page.locator('[data-testid="diary-add-box"] button', { hasText: '閉じる' }).click(); await save(page);
  st = await staff(page); R(!st.some(s => s.id === a.id), '⑨ 足した日の日誌で削除: 行ごと消える');
  await ctx.close(); }

// ⑩ 最初の画面・スタッフ切替: 応援の枠に出る(午前だけの方は 午後は出ない = 単体テスト)。iPad でも小窓が画面に入る
{ const { ctx, page } = await mk(1024, 768);
  await page.evaluate(([T, T3]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.holidays = []; d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    d.diarySettings.staff = [...(d.diarySettings.staff || []), { id: 's900', name: '応援 一郎', role: '介護職員', ampm: 'both', _ouen: true, _from: T, _to: T3, _viaDiary: true }, { id: 's901', name: '応援 過去', role: '介護職員', ampm: 'both', _ouen: true, _from: '2026-12-01', _to: '2026-12-01', _viaDiary: true }];
    const adm = (d.storeMembers || []).find(m => m && (m.isAdmin || m.roleLabel === '管理者')) || { id: 'm_adm', name: '検 管理', roleLabel: '管理者', isAdmin: true };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(adm)); sessionStorage.setItem('tsumugiAdminVerified', '1'); }, [T, T3]);
  await nav(page, 'diary', T, 'AM');
  const sw = page.locator('button', { hasText: 'スタッフ切替' }).first();
  if (await sw.count()) { await sw.click(); await page.waitForTimeout(600);
    const side = await page.evaluate(() => { const el = document.querySelector('[data-testid="side-open-roster"]'); const box = el && el.parentElement; return box ? box.innerText : ''; });
    R(/応援/.test(side) && /応援 一郎/.test(side) && !/応援 過去/.test(side), '⑩ スタッフ切替: 日誌から足した応援の方が 応援の枠に出る(過ぎた方は出ない)', side.replace(/\n/g, ' / ').slice(0, 160));
    await page.keyboard.press('Escape').catch(() => {}); await page.mouse.click(700, 400).catch(() => {}); await page.waitForTimeout(300); }
  else R(false, '⑩ スタッフ切替のボタンが無い');
  await nav(page, 'diary', T, 'AM'); await openAdd(page); await page.getByTestId('diary-add-span-until').click(); await page.waitForTimeout(200);
  const bx = await page.evaluate(() => { const r = document.querySelector('[data-testid="diary-add-box"]').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight, until: !!document.querySelector('[data-testid="diary-add-until"]') }; });
  R(bx.until && bx.top >= 0 && bx.bottom <= bx.vh, '⑩ iPad 横: 小窓(いつまで の欄を出しても)画面に入る', bx);
  await shot(page, 'd_ipad_modal.png');
  await ctx.close(); }

await b.close();
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
