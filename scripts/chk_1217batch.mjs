// 2026-12-17(本部の依頼 まとめ)
//   A 利用者マスタ: 電話番号は tel:・メールアドレスは mailto: で押せる(本人・ケアマネ・ご家族)
//   B 前の計画書を取り込む(AI): Excel を選ぶ → 送る内容に Excel の文 → 結果 → 前回分として登録(作成日の順に並ぶ・評価も入る・確かめるまで印)
//     .xls は分かる言葉で断る・同じ作成日の 2 回目は知らせる・「これをもとに新しい計画書」は前回作成日=取り込んだ計画書
//     (AI の返事は検査の中で決まった中身に差しかえる。本物の AI は呼ばない)
//   C 送迎表: 送りの座席表の「送りのナビ」は送りの順番(席のある方が先)で経路案内
//   D Windows の印(tsuForceWin)で字体が BIZ UDPゴシック から・広い画面で計画書の幅が広がる
//   実行: node chk/chk_1217batch.mjs --port 4175 [--fixtures <scripts/fixtures のパス>]
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const FIX = (() => { const i = process.argv.indexOf('--fixtures'); return i >= 0 ? process.argv[i + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const errs = [];
const b = await chromium.launch();
const newPage = async (vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.addInitScript(() => { try { localStorage.setItem('tsumugiTpDriveAck', String(Date.now())); } catch {} });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const go = async (page, view, pid, date) => { await page.evaluate(([v, pid, date]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, date: date || null, ampm: 'AM', t: Date.now() })), [view, pid, date]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };

// ---------- A
{
  const { ctx, page } = await newPage();
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中');
    p.phone = '03-1234-5678'; p.phoneMobile = '090-1111-2222'; p.email = 'mihon@example.com';
    p.emergencyContacts = [{ name: '見本 花子', relation: '長女', phone: '03-3333-4444', phoneMobile: '080-5555-6666', email: 'kazoku@example.com' }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await go(page, 'master', pid);
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href^="tel:"], a[href^="mailto:"]')].map(a => a.getAttribute('href')));
  R(hrefs.includes('tel:0312345678') && hrefs.includes('tel:09011112222') && hrefs.includes('mailto:mihon@example.com'), 'A 本人の電話・メールが押せる', hrefs);
  R(hrefs.includes('tel:0333334444') && hrefs.includes('tel:08055556666') && hrefs.includes('mailto:kazoku@example.com'), 'A ご家族の電話・メールが押せる');
  const cm = await page.getByTestId('pm-cm-tel').count();
  R(cm === 0 || /^tel:/.test(await page.getByTestId('pm-cm-tel').first().getAttribute('href')), 'A ケアマネの事業所の電話(あれば)も押せる', cm);
  await ctx.close();
}
// ---------- B
const AI = {
  isPlan: 'yes', docTitle: '通所介護計画書', readable: 'good', planType: 'kaigo', careLevel: '要介護2',
  createdDate: '2026-06-15', prevDate: '', firstDate: '2025-06-01', author: '見本 相談', authorJob: '生活相談員', cpOffice: '', cpAuthor: '', ninteiFrom: '', ninteiTo: '',
  honninKibou: '歩いて買い物に行きたい', kazokuKibou: '', keii: '', shakaiSanka: '', kyotakuKankyo: '', kenkoJotai: '', iryoRisk: '',
  longGoal: '転ばずに自宅の中を安全に歩ける', longSetDate: '2026-06-15', longDueDate: '2026-12-31', longAchieve: '',
  shortGoal: '椅子から手を使わずに立ち上がれる', shortSetDate: '', shortDueDate: '', shortAchieve: '',
  services: [{ content: '下肢の筋力運動', from: '', to: '', jisshi: '実施', tassei: '', effect: '' }],
  tokki: '', soukatsu: '', saihyokaDate: '', setsumeiDate: '', setsumeisha: '', unsure: [],
};
{
  const { ctx, page } = await newPage();
  let sent = null;
  await page.route('**/api/ai-draft', async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
    sent = JSON.parse(route.request().postData() || '{}');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(AI) }], stop_reason: 'end_turn', model: 'claude-sonnet-5-5', usage: { input_tokens: 100, output_tokens: 50 } }) });
  });
  const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && /要介護/.test(x.careLevel || '')); p.careLevel = '要介護2';
    d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true };
    d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id), { id: 'tk_chk_now', patientId: p.id, planType: 'kaigo', services: [], flow: [], createdAt: 2, createdDate: '令和8年12月1日', author: '見本 相談', longGoal: '今の目標' }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return p.id; });
  await go(page, 'tsusho_keikaku', pid);
  R((await page.getByTestId('tk-import-open').count()) === 1, 'B 一覧に「前の計画書を取り込む（AI）」');
  await page.getByTestId('tk-import-open').click(); await page.getByTestId('tk-import').waitFor({ timeout: 5000 });
  await page.getByTestId('tk-import-input').setInputFiles(path.join(FIX, '古い形.xls')); await page.waitForTimeout(300);
  R(/古い形の Excel（\.xls）は読めません/.test(await page.getByTestId('tk-import-err').innerText().catch(() => '')), 'B .xls は分かる言葉で断る');
  await page.getByTestId('tk-import-input').setInputFiles(path.join(FIX, '見本_通所介護計画書.xlsx')); await page.waitForTimeout(300);
  R(/Excel/.test(await page.getByTestId('tk-import-files').innerText()), 'B Excel を選べる');
  await page.getByTestId('tk-import-run').click(); await page.getByTestId('tk-import-rows').waitFor({ timeout: 15000 });
  const doc = sent && sent.messages && sent.messages[0].content.find(c => c.type === 'document');
  R(!!doc && doc.source.type === 'text' && /長期目標/.test(doc.source.data) && /2026-06-15/.test(doc.source.data) && /F=実施/.test(doc.source.data) && sent.kind === 'careplan', 'B 送る内容に Excel の文(日付は西暦・評価の印の列も)', doc ? doc.source.data.slice(0, 160) : null);
  const rowsTxt = await page.getByTestId('tk-import-rows').innerText();
  R(/令和8年6月15日/.test(rowsTxt) && /転ばずに自宅の中を安全に歩ける/.test(rowsTxt) && /実施: 実施/.test(rowsTxt), 'B 結果に作成日(和暦)・目標・評価', rowsTxt.slice(0, 120));
  R(/評価（実施・達成・効果）も読み取りました/.test(await page.getByTestId('tk-import-eval').innerText()), 'B 評価があることを知らせる');
  await page.getByTestId('tk-import-save').click(); await page.waitForTimeout(1500);
  R(/AI で前の計画書から取り込みました/.test(await page.getByTestId('tk-ai-banner').innerText().catch(() => '')), 'B 登録すると確かめる画面(元の計画書と見比べる印)');
  let d = await page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
  const imp = d.tsushoKeikakuRecords.filter(r => r.patientId === pid && r.imported);
  R(imp.length === 1 && imp[0].createdDate === '令和8年6月15日' && imp[0].services[0].jisshi === '実施' && imp[0].aiDraft && imp[0].aiDraft.checked === null && imp[0].prevDate === '', 'B 保存: 作成日・評価・確かめていない印・前回作成日は空(今の計画書を前回にしない)', imp[0] && { cd: imp[0].createdDate, prev: imp[0].prevDate });
  await page.getByTestId('kk-close').click(); await page.waitForTimeout(800);
  const listTxt = await page.locator('main, body').first().innerText();
  R(listTxt.indexOf('令和8年12月1日') >= 0 && listTxt.indexOf('令和8年12月1日') < listTxt.lastIndexOf('令和8年6月15日'), 'B 一覧は作成日の順(取り込んだ前回分は今の計画書の下)');
  R(/AI で取り込み・未確認/.test(await page.getByTestId('tk-imported-tag').first().innerText()), 'B 一覧に「AI で取り込み・未確認」');
  // 2 回目(同じ作成日)→ 知らせ・これをもとに新しい計画書
  await page.getByTestId('tk-import-open').click(); await page.getByTestId('tk-import-input').setInputFiles(path.join(FIX, '見本_通所介護計画書.xlsx')); await page.waitForTimeout(300);
  await page.getByTestId('tk-import-run').click(); await page.getByTestId('tk-import-rows').waitFor({ timeout: 15000 });
  R(/同じ作成日の計画書が、もうつむぎにあります/.test(await page.getByTestId('tk-import-warns').innerText().catch(() => '')), 'B 同じ作成日の 2 回目は知らせる');
  await page.getByTestId('tk-import-dup').click(); await page.waitForTimeout(1500);
  const prev = await page.getByTestId('kk-date-前回作成日').inputValue().catch(() => '');
  R(prev === '令和8年6月15日' && (await page.getByTestId('tk-ai-banner').count()) === 0, 'B これをもとに新しい計画書: 前回作成日=取り込んだ計画書・取り込みの印は写さない', prev);
  await ctx.close();
}
// ---------- C 送りのナビ
{
  const { ctx, page } = await newPage();
  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const day = new Date(); day.setDate(day.getDate() + 1); if (day.getDay() === 0) day.setDate(day.getDate() + 1); const iso = isoOf(day);
  const TOWN = ['あおば町', 'さくら町', 'もみじ町', 'ひばり町'];
  const ids = await page.evaluate(([iso, TOWN]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings.cars = [{ id: 'c1', name: '1号車', type: '', cap: '6' }];
    d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), address: '東京都江東区見本1-1' };
    const act = d.patients.filter(p => p.status === '利用中').slice(0, 4); const dow = new Date(iso + 'T00:00:00').getDay();
    act.forEach((p, i) => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.address = `東京都江東区${TOWN[i]}1-${i + 1}`; p.zip = ''; });
    const [A, B, C, D] = act.map(p => p.id);
    d.transportPlans = { [`${iso}_AM`]: { cars: { c1: [A, B, C, D].map((pid, i) => ({ pid, t: `8:${30 + i * 5}` })) }, walkers: [], others: [], un: [], dropMode: 'custom',
      drop: { cars: { c1: [{ pid: A }, { pid: B }, { pid: C, seat: 0 }, { pid: D, seat: 1 }] }, walkers: [], others: [], depart: {}, departAuto: {} }, _savedAt: Date.now() } };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return { A, B, C, D }; }, [iso, TOWN]);
  await go(page, 'transport', null, iso);
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await page.getByTestId(`tp-seatbtn-${iso}-AM`).first().click(); await page.waitForTimeout(800);
  R((await page.getByTestId('tp-seat-navi-c1').count()) === 1, 'C 送りの座席表に「送りのナビ」');
  await page.getByTestId('tp-seat-navi-c1').click(); await page.waitForTimeout(300);
  const u = decodeURIComponent((await page.evaluate(() => window.__opened[0] || '')).split('waypoints=')[1] || '');
  const order = TOWN.map((t, i) => [i, u.indexOf(t)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]).map(x => 'ABCD'[x[0]]).join('');
  R(order === 'CDAB', 'C 送りの順番(席のある方が先)で経路案内', { order, u: u.slice(0, 120) });
  await ctx.close();
}
// ---------- D Windows の見た目
{
  const { ctx, page } = await newPage({ width: 1920, height: 1080 });
  await page.evaluate(() => localStorage.setItem('tsuForceWin', '1')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  const st = await page.evaluate(() => ({ cls: document.documentElement.className, ff: getComputedStyle(document.body).fontFamily, fs: getComputedStyle(document.documentElement).fontSize }));
  R(/tsu-win/.test(st.cls) && /BIZ UDP/.test(st.ff) && st.fs === '18px', 'D Windows の印・字体は BIZ UDPゴシック から・広い画面は文字の元を大きく', st);
  const sm = await page.evaluate(() => { const w = document.createElement('div'); w.className = 'tsu-plan-wide'; w.innerHTML = '<span class="text-[10px]">あと10字</span><div data-testid="tk-paper-host"><span class="text-[10px]">紙</span></div>'; document.body.appendChild(w); const [a, b] = w.querySelectorAll('span'); const r = [getComputedStyle(a).fontSize, getComputedStyle(b).fontSize]; w.remove(); return r; });
  R(sm[0] === '12.5px' && sm[1] === '10px', 'D 計画書の中の小さい字も大きく・紙の見本はそのまま', sm);
  const stk = await page.evaluate(() => getComputedStyle(document.body).webkitTextStroke || getComputedStyle(document.body).getPropertyValue('-webkit-text-stroke-width'));
  R(/0\.35px/.test(String(stk)), 'D Windows の広い画面は字を少し太く(輪郭の線)', stk);
  await page.evaluate(() => localStorage.removeItem('tsuForceWin')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  const st2 = await page.evaluate(() => ({ cls: document.documentElement.className, fs: getComputedStyle(document.documentElement).fontSize }));
  R(!/tsu-win/.test(st2.cls) && st2.fs === '16px', 'D Windows でない端末は今までどおり', st2);
  await ctx.close();
}
R(errs.length === 0, '画面のエラーなし', errs.slice(0, 2));
console.log(ng ? `FAIL ${ng} / ${ok + ng}` : `ALL OK ${ok}/${ok + ng}`);
await b.close();
