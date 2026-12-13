// 2026-12-12 trial733
//   A 会議の準備: 残す期間の言い方(会議の当日中 / 翌日いっぱい / 3日後いっぱい / 1週間後いっぱい)・日数の決まりは同じ
//   B 担当者会議記録(新しい記録): 場所は「自宅」から・出席者は「当事業所」が先頭で最初から選んである。前からの記録は開いても変わらない
//   C 左上の「つむぎ」の段と右の上の帯: 区切りの線が同じ高さ(PC・iPad 横)
//   D 休み連絡: 担当を選び直して保存 → 開き直しても その担当のまま(送付状ごと)。ほかの送付状は今までどおり
//   E メールアドレス: 全角で打って欄を離れると半角になる(事業所情報)
//   F 利用者の新規登録: 同じ名前の方がいると確かめが出る・キャンセルで登録しない
//   G 新規登録: 打ちかけてキャンセル → 確かめ(trial734)
//   実行: node chk/chk_1212b.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const mk = async (vp) => { const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); const dlg = []; page.on('dialog', d => { dlg.push(d.message()); if (page.__dismiss) d.dismiss(); else d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page, dlg }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, p, x]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })); Object.entries(x || {}).forEach(([k, val]) => sessionStorage.setItem(k, val)); }, [view, pid, extra]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const { ctx, page, dlg } = await mk({ width: 1366, height: 900 });
try {
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; const t = new Date(); const today = iso(t);
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const P = act[0], Q = act[1];
    [P, Q].forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    d.scheduleEvents = [{ id: 'ev_b1', date: today, start: '14:00', end: '15:00', title: '担当者会議', note: '', color: '#059669', patientId: P.id, notify: false, _savedAt: Date.now() }];
    P.personalFile = { ...(P.personalFile || {}), categories: (P.personalFile || {}).categories || [], files: (P.personalFile || {}).files || [], meetings: [{ id: 'meet_old1', date: '2026-10-05', timeStart: '10:00', timeEnd: '10:30', locationType: '事業所', attendees: 'ご本人／担当ケアマネジャー', reason: '', content: '検査の前からの記録', _savedAt: 1 }] };
    const Y = t.getFullYear(), M = t.getMonth() + 1, D = t.getDate();
    d.ticketRecords = (d.ticketRecords || []).filter(r => !([P.id, Q.id].includes(r.patientId) && r.date === `${M}月${D}日`));
    [P, Q].forEach((p, i) => d.ticketRecords.push({ id: `chk_abs_${i}`, patientId: p.id, name: p.name, date: `${M}月${D}日`, year: Y, status: '欠席', tokki: '通院のため', exercises: {} }));
    d.faxDataStore = {};
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1');
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    return { today, pid: P.id, name: P.name, qid: Q.id, np: d.patients.length }; });
  // ===== C 左上の段 =====
  await go(page, 'schedule');
  const line = () => page.evaluate(() => { const a = document.querySelector('[data-testid="side-logo"]'); const h = document.querySelector('#appMainArea > header.tsu-app-header'); if (!a || !h) return null; const ra = a.getBoundingClientRect(), rh = h.getBoundingClientRect(); const img = a.querySelector('img').getBoundingClientRect(); return { a: Math.round(ra.bottom * 10) / 10, h: Math.round(rh.bottom * 10) / 10, at: ra.top, ht: rh.top, imgTop: img.top - ra.top, imgBot: ra.bottom - img.bottom, w: ra.width }; });
  let L = await line();
  ok(!!L && Math.abs(L.a - L.h) <= 0.5 && Math.abs(L.at - L.ht) <= 0.5, `C PC: 左上の段と右の上の帯の区切りの線が同じ高さ (${L && L.a} / ${L && L.h})`);
  ok(!!L && L.imgTop >= 2 && L.imgBot >= 2, `C PC: 印は段の中に収まっている (上 ${L && L.imgTop} / 下 ${L && L.imgBot})`);
  if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/b_sidebar.png`, clip: { x: 0, y: 0, width: 700, height: 220 } });
  await page.setViewportSize({ width: 1180, height: 820 }); await page.waitForTimeout(400); L = await line();
  ok(!!L && Math.abs(L.a - L.h) <= 0.5, `C iPad 横の幅: 同じ高さ (${L && L.a} / ${L && L.h})`);
  await page.setViewportSize({ width: 1366, height: 900 }); await page.evaluate(() => localStorage.setItem('tsumugiSidebarOpen', '0'));
  // ===== A 会議の準備の言い方 =====
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
  await page.evaluate((pid) => window.dispatchEvent(new CustomEvent('tsumugi-meet-prep', { detail: { pid } })), S.pid); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 });
  const kl = await page.evaluate(() => [0, 1, 3, 7].map(d => (document.querySelector(`[data-testid="meet-prep-keep-${d}"]`) || {}).innerText || ''));
  ok(kl.join('|') === '当日|翌日|3日後|1週間後', `A 残す期間の言い方(短く) (${kl.join(' / ')})`);
  ok(/控えをいつまで残すか/.test(await page.getByTestId('meet-prep-modal').innerText()), 'A 見出しは「控えをいつまで残すか」');
  ok(!/会議の日まで/.test(await page.getByTestId('meet-prep-modal').innerText()), 'A 「会議の日まで」は無い');
  await page.getByTestId('meet-prep-keep-0').click(); await page.waitForTimeout(200);
  { const t = new Date(); ok((await page.getByTestId('meet-prep-keep-until').innerText()).startsWith(`${t.getMonth() + 1}/${t.getDate()}`) || (await page.getByTestId('meet-prep-keep-until').innerText()).includes(`${t.getMonth() + 1}月${t.getDate()}日`), `A 「会議の当日中」= 会議の日の終わりに消える (${await page.getByTestId('meet-prep-keep-until').innerText()})`); }
  await page.getByTestId('meet-prep-keep-1').click(); await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
  // ===== B 新しい記録 =====
  await page.locator(`[data-testid="sch-month-grid"] [data-ds="${S.today}"] div[title^="担当者会議"]`).first().click(); await page.waitForTimeout(400);
  await page.getByTestId('sch-evd-to-meeting').click(); await page.getByTestId('meet-when-place').first().waitFor({ timeout: 15000 }); await page.waitForTimeout(800);
  const st = () => page.evaluate(() => { const pl = document.querySelector('[data-testid="meet-when-place"]'); const place = [...pl.querySelectorAll('button')].filter(x => getComputedStyle(x).backgroundColor !== 'rgb(255, 255, 255)').map(x => x.innerText.trim());
    const cbs = [...document.querySelectorAll('label')].filter(l => l.querySelector('input[type="checkbox"]') && /当事業所|ご本人|ご家族|担当ケアマネジャー|主治医/.test(l.innerText)); return { place, order: cbs.map(l => l.innerText.trim().replace(/（.*$/, '')).slice(0, 4), on: cbs.filter(l => l.querySelector('input').checked).map(l => l.innerText.trim().replace(/（.*$/, '')) }; });
  let m1 = await st();
  ok(m1.place.join() === '自宅', `B 新しい記録: 場所は「自宅」から (${m1.place.join()})`);
  ok(m1.order[0] === '当事業所' && m1.order[1] === 'ご本人', `B 出席者: 「当事業所」が先頭 (${m1.order.join(' / ')})`);
  ok(m1.on.join() === '当事業所', `B 出席者: 「当事業所」が最初から選んである (${m1.on.join()})`);
  if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/b_meet_new.png` });
  // 保存して中身を確かめる
  await page.evaluate(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && /^\s*(保存|保存する)\s*$/.test(x.innerText)); const z = (e) => { let n = e, m = 0; while (n && n !== document.body) { const v = parseInt(getComputedStyle(n).zIndex, 10); if (!isNaN(v)) m = Math.max(m, v); n = n.parentElement; } return m; }; bs.sort((x, y) => z(y) - z(x)); if (bs[0]) bs[0].click(); }); await page.waitForTimeout(1500);
  let d = await data(page); let pt = d.patients.find(x => x.id === S.pid); const nm = ((pt.personalFile || {}).meetings || []).find(x => x.id !== 'meet_old1');
  ok(!!nm && nm.locationType === '自宅' && /^当事業所/.test(nm.attendees || ''), `B 保存した記録: 場所 自宅・出席者 当事業所 (${nm && nm.locationType} / ${nm && nm.attendees})`);
  const old = ((pt.personalFile || {}).meetings || []).find(x => x.id === 'meet_old1');
  ok(!!old && old.locationType === '事業所' && old.attendees === 'ご本人／担当ケアマネジャー', 'B 前からの記録は変わっていない');
  // ===== D 休み連絡の担当 =====
  await go(page, 'absence_fax', S.pid, { tsumugiOpenFax: JSON.stringify({ type: 'absence', patientId: S.pid, date: S.today }) });
  const sel = page.getByTestId('fax-mgr-sel'); await sel.waitFor({ timeout: 10000 });
  const opts = await sel.evaluate(e => [...e.options].map(o => o.value).filter(v => v && !/^__/.test(v))); const cur0 = await sel.inputValue(); const pick = opts.find(v => v !== cur0 && !/その他/.test(v));
  ok(opts.length >= 2 && !!pick, `D (準備) 担当の候補が 2 人以上 (${opts.length})`);
  await sel.selectOption(pick); await page.waitForTimeout(300);
  await page.locator('button:visible', { hasText: /^\s*保存\s*$/ }).first().click(); await page.waitForTimeout(1200);
  d = await data(page); const fx = (d.faxDataStore || {})[`${S.today}_${S.pid}`];
  ok(!!fx && fx.mgr === pick, `D 保存すると、送付状に担当が残る (${fx && fx.mgr ? '残った' : '無い'})`);
  await go(page, 'absence_fax', S.pid, { tsumugiOpenFax: JSON.stringify({ type: 'absence', patientId: S.pid, date: S.today }) }); await sel.waitFor({ timeout: 10000 });
  ok((await sel.inputValue()) === pick, 'D 開き直しても、選んだ担当のまま');
  await go(page, 'absence_fax', S.qid, { tsumugiOpenFax: JSON.stringify({ type: 'absence', patientId: S.qid, date: S.today }) }); await sel.waitFor({ timeout: 10000 });
  ok((await sel.inputValue()) === cur0, 'D ほかの方の送付状は今までどおり(今の記録者から)');
  // ===== F 同じ名前 =====
  await go(page, 'master');
  await page.locator('button:visible', { hasText: /^新規$/ }).first().click(); await page.waitForTimeout(500);
  const [ln, fn] = String(S.name).split(/\s+/);
  const ins = page.locator('input:visible');
  const idx = await page.evaluate(() => [...document.querySelectorAll('input')].filter(e => e.offsetParent).map((e, i) => ({ i, ph: e.placeholder || '' })));
  const iL = idx.find(x => /例: 田中/.test(x.ph)), iF = idx.find(x => /例: 太郎/.test(x.ph));
  if (iL && iF && fn) {
    await ins.nth(iL.i).fill(ln); await ins.nth(iF.i).fill(fn); await page.waitForTimeout(200);
    page.__dismiss = true; const n0 = dlg.length;
    await page.locator('button:visible', { hasText: /追加のみ/ }).first().click(); await page.waitForTimeout(700);
    page.__dismiss = false;
    ok(dlg.length > n0 && /同じ名前の方が、すでに登録されています/.test(String(dlg[dlg.length - 1] || '')), `F 同じ名前で登録しようとすると確かめが出る (${dlg.length - n0} 回)`);
    d = await data(page); ok(d.patients.length === S.np, `F キャンセルすると登録されない (${d.patients.length} / ${S.np})`);
    ok(!String(dlg[dlg.length - 1] || '').includes(S.name), 'F 確かめの文に名前は書かない');
    // G 打ちかけてキャンセル(trial734)
    if (await page.getByTestId('newpt-cancel').count()) { await page.getByTestId('newpt-cancel').click(); await page.waitForTimeout(400);
      ok(await page.getByTestId('tsu-guard-ask').isVisible().catch(() => false), 'G 新規登録: 打ちかけてキャンセルすると確かめが出る');
      await page.getByTestId('tsu-guard-back').click(); await page.waitForTimeout(300); ok(await page.getByTestId('newpt-modal').isVisible() && (await ins.nth(iL.i).inputValue()) === ln, 'G 「編集に戻る」で打った内容が残っている');
      await page.getByTestId('newpt-cancel').click(); await page.waitForTimeout(300); await page.getByTestId('tsu-guard-discard').click(); await page.waitForTimeout(400); ok((await page.getByTestId('newpt-modal').count()) === 0, 'G 「保存せずに閉じる」で閉じる');
      await page.locator('button:visible', { hasText: /^新規$/ }).first().click(); await page.waitForTimeout(400); await page.getByTestId('newpt-cancel').click(); await page.waitForTimeout(400); ok((await page.getByTestId('tsu-guard-ask').count()) === 0 && (await page.getByTestId('newpt-modal').count()) === 0, 'G 何も打っていなければ、聞かずに閉じる'); }
    else ok(true, 'G (安定版には無い)');
  } else ok(false, `F 新規登録の欄が見つからない (${JSON.stringify(idx).slice(0, 200)})`);
  // ===== E メール =====
  await go(page, 'settings');
  await page.locator('button:visible, [role="tab"]:visible', { hasText: /事業所情報/ }).first().click().catch(() => {}); await page.waitForTimeout(600);
  const em = page.locator('input[type="email"]:visible').first();
  if (await em.count()) { await em.fill('　ｔｅｓｔ＿１＠ｅｘａｍｐｌｅ．ｃｏｍ '); await em.blur(); await page.waitForTimeout(300);
    ok((await em.inputValue()) === 'test_1@example.com', `E 全角のメールアドレスは、欄を離れると半角になる (${await em.inputValue()})`);
    await em.fill('a@example.com'); await em.blur(); await page.waitForTimeout(200); ok((await em.inputValue()) === 'a@example.com', 'E 半角はそのまま'); }
  else ok(false, 'E メールアドレスの欄が見つからない');
} catch (e) { ok(false, `台本が止まった: ${String(e.message).split('\n')[0].slice(0, 180)}`); }
await ctx.close(); await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
