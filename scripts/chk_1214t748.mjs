// 2026-12-14 trial748: 全員まとめて — 一覧のチェックで選ぶ・「利用者ごとの PDF」・何名ぶんかをまとめて送る・縮めて送る・枚数が合わないときは 1 名ずつ
//   実行: node chk/chk_1214t748.mjs [port]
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
const adm = (page) => page.evaluate(() => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true })));
const open = async (page, o) => { await page.evaluate((o) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ pid: null, ...o, t: Date.now() })), o); await page.reload({ waitUntil: 'networkidle' }); await w(page, 2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const rv = (page) => page.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('tsumugi_resume_view')) || {}; } catch { return {}; } });
const side = (page, label) => page.evaluate((label) => { const re = new RegExp('^' + label + '(\\s*\\d+)?$'); const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && re.test((b.innerText || '').trim())); for (const b of bs) { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (t && (b === t || b.contains(t))) { b.click(); return true; } } return false; }, label);
const sideHas = (page, label) => page.evaluate((label) => [...document.querySelectorAll('button')].some(b => b.offsetParent && (b.innerText || '').trim() === label), label);
const seed = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.forEach(p => { if (p.status === '利用中' && !p.endDate) { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; } }); d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.systemSettings.sidebarHidden = {}; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });

// ---- にせの PDF サーバー: 送られてきた HTML を 本物の Chrome で PDF にして返す(本番のサーバーと同じ作り方) ----
const pdfCtx = await b.newContext(); const pdfPage = await pdfCtx.newPage();
let pdfQ = Promise.resolve();
const mkPdf = (html) => { const run = async () => { await pdfPage.setContent(html, { waitUntil: 'load' }); await pdfPage.emulateMedia({ media: 'print' }); await pdfPage.addStyleTag({ content: '@page{size:A4 portrait;margin:0;}html,body{height:auto!important;max-height:none!important;overflow:visible!important;}' }); return pdfPage.pdf({ printBackground: true, preferCSSPageSize: true }); }; const p = pdfQ.then(run, run); pdfQ = p.catch(() => {}); return p; };
const mock = async (page, opt = {}) => { const log = []; await page.route('**/api/pdf**', async (route) => { const rq = route.request();
    if (rq.method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    let html = ''; try { const buf = rq.postDataBuffer(); const gz = (rq.headers()['x-tsu-gz'] === '1'); if (gz) log.gz = (log.gz || 0) + 1; html = JSON.parse((gz ? zlibM.gunzipSync(buf) : buf).toString('utf8') || '{}').html || ''; } catch {}
    log.reqs = (log.reqs || 0) + 1; log.sizes = [...(log.sizes || []), html.length];
    // trial748: 何名ぶんかを 1 回にまとめて送る → 1 名ずつ(id="print-content-ticket" の箱ごと)に分けて数える
    const segs = html.split('id="print-content-ticket"').slice(1); (segs.length ? segs : [html]).forEach(seg => log.push({ size: html.length, tp: (seg.match(/class="tp /g) || []).length, html: seg }));
    if (opt.extra && segs.length > 1) html = html.replace(/<\/body>/, '<div style="page-break-before:always">x</div></body>'); // 検査: まとめた PDF の枚数が合わないとき
    if (opt.fail) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'にせの失敗' }) });
    if (opt.delay) await new Promise(r => setTimeout(r, opt.delay));
    try { const buf = await mkPdf(html); await route.fulfill({ status: 200, contentType: 'application/pdf', body: buf }); } catch (err) { await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: String(err).slice(0, 80) }) }).catch(() => {}); } });
  return log; };
const sum = (page) => page.getByTestId('tkb-sum').evaluate(el => ({ n: Number(el.dataset.n), pages: Number(el.dataset.pages), blanks: Number(el.dataset.blanks), text: el.innerText }));
// 見本の利用者を 6 名にしぼる(全員 毎日 午前)。1 名を 12 月から休止・1 名を 12/1 利用開始・1 名を 12/15 利用開始(枚数が少ない)・1 名は基本利用日なし(行なし)
const TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const seed2 = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 6);
  const [A0, P, N, Z, E, A5] = act;
  P.status = '休止'; P.pauseHistory = [{ id: 'pz1', fromDate: '2026-12-01', toDate: '', reason: '検査の入院のため' }];
  N.startDate = '2026-12-01'; E.startDate = '2026-12-15';
  Z.scheduleAmPm = ['', '', '', '', '', '', '']; Z.scheduleChangeHistory = [];
  d.patients = act; d.monthlyShifts = {}; d.ticketRecords = (d.ticketRecords || []).filter(r => act.some(p => p.id === r.patientId) && !(r.year === 2026 && /^1[12]月/.test(r.date || '')));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
  sessionStorage.setItem('tsumugiOpenTicket', JSON.stringify({ month: '2026-12', patientId: A0.id }));
  const k = (p, kind) => ({ name: p.name, kana: p.kana || '', kind });
  return { list: [k(A0, 'a'), k(P, 'p'), k(N, 'n'), k(E, 'e'), k(A5, 'a')], paused: P.name, fresh: N.name, late: E.name, none: Z.name }; });
const kanaSort = (list) => list.slice().sort((a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja') || a.name.localeCompare(b.name, 'ja'));
const padOf = (counts) => counts.filter((c, i) => c % 2 === 1 && i < counts.length - 1).length;
const nameOf = (html) => { const m = html.match(/font-size:\s*26px[^>]*>([^<]+)</); return m ? m[1].trim() : ''; };
const pdfInfo = (page, bytes) => page.evaluate(async (b64) => { const doc = await window.PDFLib.PDFDocument.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); const pages = doc.getPages(); return { n: pages.length, blank: pages.map(p => !p.node.Contents()), w: Math.round(pages[0].getSize().width), h: Math.round(pages[0].getSize().height) }; }, bytes.toString('base64'));
const fs = await import('node:fs'); const zlibM = (await import('node:zlib')).default;
const runDl = async (page, ms = 120000) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: ms }), page.getByTestId('tkb-go').click()]); const path = await dl.path(); return { name: dl.suggestedFilename(), bytes: fs.readFileSync(path) }; };


// ===== I trial748: 一覧のチェックで選ぶ・「利用者ごとの PDF」・縮めて送る・枚数が合わないときは 1 名ずつ作り直す =====
const rowsOf = (page) => page.$$eval('[data-testid="tkb-row"]', els => els.map(e => ({ on: e.dataset.on === '1', name: (e.querySelector('span') || {}).innerText || '', h: e.getBoundingClientRect().height, text: e.innerText })));
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); const INFO = await seed2(page); const log = await mock(page); await open(page, { view: 'ticket' });
  await page.getByTestId('tk-batch').click(); await w(page, 700);
  const ORD = kanaSort(INFO.list); const nAll = ORD.length;
  let rs = await rowsOf(page);
  ok(rs.length === nAll && rs.every(r => r.on), `I 一覧に 予定のあった方が並び、はじめは全員にチェック (${rs.length} 名)`);
  ok(JSON.stringify(rs.map(r => r.name)) === JSON.stringify(ORD.map(x => x.name)), 'I 一覧の並びは ふりがな順');
  ok(rs.every(r => r.h >= 44), `I 一覧の 1 行は 44px 以上 (${Math.min(...rs.map(r => r.h)).toFixed(0)}px)`);
  ok(rs.some(r => r.name === INFO.paused && /休止/.test(r.text)), 'I 休止中の方には「休止」の印');
  ok((await page.getByTestId('tkb-all').getAttribute('data-on')) === '1', 'I 「全員」が選ばれている');
  ok((await page.getByTestId('tkb-q').count()) === 0, 'I 8 名までのときは さがす欄を出さない');
  const s0 = await sum(page);
  await page.locator('[data-testid="tkb-row"]').nth(0).click(); await w(page, 300); const s1 = await sum(page); rs = await rowsOf(page);
  ok(s1.n === nAll - 1 && !rs[0].on && (await page.getByTestId('tkb-all').getAttribute('data-on')) === '0', `I 1 名外すと ${s1.n} 名・「全員」の印も外れる`);
  ok(s1.pages < s0.pages, `I 枚数も減る (${s0.pages}→${s1.pages})`);
  await page.getByTestId('tkb-came').click(); await w(page, 300); rs = await rowsOf(page); const s2 = await sum(page);
  const pr = rs.find(r => r.name === INFO.paused);
  ok(pr && !pr.on && (await page.getByTestId('tkb-came').getAttribute('data-on')) === '1', 'I 「来た方だけ」: 休止中の方のチェックが外れる');
  ok(s2.n === rs.filter(r => r.on).length, `I 「来た方だけ」の人数 (${s2.n} 名)`);
  await page.getByTestId('tkb-none').click(); await w(page, 300); const s3 = await sum(page);
  ok(s3.n === 0 && /チェックの付いた方がいません/.test(s3.text) && (await page.getByTestId('tkb-go').isDisabled()), 'I 「すべて外す」: ダウンロードを押せない・知らせが出る');
  await page.getByTestId('tkb-all').click(); await w(page, 300); ok((await sum(page)).n === nAll, 'I 「全員」で 全員にもどる');
  // 2 名だけ選んで 1 つの PDF
  await page.getByTestId('tkb-none').click(); await w(page, 200);
  const pickN = [ORD[1].name, ORD[3].name];
  for (const nm of pickN) await page.locator('[data-testid="tkb-row"]', { hasText: nm }).first().click();
  await w(page, 300); const s4 = await sum(page);
  ok(s4.n === 2, `I 2 名だけ選べる (${s4.n} 名)`);
  log.length = 0; log.reqs = 0;
  const d1 = await runDl(page); const i1 = await pdfInfo(page, d1.bytes);
  const names1 = log.map(e => nameOf(e.html));
  ok(JSON.stringify(names1) === JSON.stringify(pickN), `I 選んだ 2 名だけが ふりがな順に入る (${names1.length} 名)`);
  ok(i1.n === s4.pages, `I PDF の枚数は 小窓の数と同じ (${i1.n} 枚)`);
  ok(/2名/.test(d1.name), `I ファイル名に 選んだ人数 (${d1.name.replace(/[^0-9名_.a-z]/g, '')})`);
  await page.getByTestId('tkb-close').click(); await w(page, 500);
  // 言葉: 利用者ごとの PDF(ZIP の言葉を出さない)
  await page.getByTestId('tk-batch').click(); await w(page, 500);
  const zb = (await page.getByTestId('tkb-zip').innerText()).trim();
  ok(zb === '利用者ごとの PDF', `I 出し方のボタンは「利用者ごとの PDF」 (${zb})`);
  await page.getByTestId('tkb-zip').click(); await w(page, 200);
  log.length = 0; log.reqs = 0; const d2 = await runDl(page, 120000);
  const done = await page.getByTestId('tkb-done').locator('xpath=..').innerText();
  ok(!/ZIP/.test(done) && /1 名ずつの PDF/.test(done), `I できたときの言葉に ZIP を出さない (${done.split('\n')[1] || ''})`);
  ok(/\.zip$/.test(d2.name), 'I ファイルは 1 つ(.zip)にまとめて保存する');
  const last2 = await page.evaluate(() => window.__tsuTkBatchLast);
  ok(last2 && last2.files === nAll && last2.reqs < nAll, `I 利用者ごとでも まとめて送る (${last2 && last2.reqs} 回で ${last2 && last2.files} 名)`);
  await ctx.close(); }
// 縮めて送る(gzip)・枚数が合わないときは 1 名ずつ
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); const INFO = await seed2(page); const log = await mock(page); await open(page, { view: 'ticket' });
  await page.evaluate(() => { window.__tsuPdfGz = true; });
  await page.getByTestId('tk-batch').click(); await w(page, 600); const s = await sum(page);
  const d = await runDl(page); const inf = await pdfInfo(page, d.bytes);
  ok((log.gz || 0) >= 1 && log.gz === log.reqs, `I 大きい紙は 縮めて送る (${log.gz || 0} / ${log.reqs} 回)`);
  ok(inf.n === s.pages, `I 縮めて送っても PDF は同じ枚数 (${inf.n} 枚)`);
  await ctx.close(); }
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); const INFO = await seed2(page); const log = await mock(page, { extra: true }); await open(page, { view: 'ticket' });
  await page.getByTestId('tk-batch').click(); await w(page, 600); const s = await sum(page);
  const d = await runDl(page); const inf = await pdfInfo(page, d.bytes);
  ok(inf.n === s.pages, `I まとめた PDF の枚数が合わないときは 1 名ずつ作り直して 正しい枚数 (${inf.n} / ${s.pages} 枚)`);
  ok(log.reqs === Math.ceil(s.n / 3) + s.n, `I そのとき送ったのは まとめて ${Math.ceil(s.n / 3)} 回 + 1 名ずつ ${s.n} 回 (${log.reqs} 回)`);
  await ctx.close(); }
// 8 名をこえると さがす欄
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); await mock(page);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && !x.endDate); sessionStorage.setItem('tsumugiOpenTicket', JSON.stringify({ month: '2026-12', patientId: p.id })); });
  await open(page, { view: 'ticket' }); await page.getByTestId('tk-batch').click(); await w(page, 900);
  const all = await rowsOf(page);
  ok(all.length > 8 && (await page.getByTestId('tkb-q').count()) === 1, `I 8 名をこえると さがす欄が出る (${all.length} 名)`);
  const kana = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.kana && x.status === '利用中'); return p ? { k: p.kana.replace(/\s.*/, ''), name: p.name } : null; });
  if (kana) { await page.getByTestId('tkb-q').fill(kana.k); await w(page, 300); const f = await rowsOf(page);
    ok(f.length >= 1 && f.length < all.length && f.some(r => r.name === kana.name), `I さがすと しぼれる (${f.length} 名)`);
    ok((await sum(page)).n === all.length, 'I さがしても チェックは変わらない(全員のまま)'); }
  await ctx.close(); }

await pdfCtx.close();
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
