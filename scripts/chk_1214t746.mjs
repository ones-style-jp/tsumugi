// 2026-12-14 trial746: サービス提供記録 — 名前の左の「戻る」を外す・全員ぶんをまとめて出す(1 つの PDF + 両面印刷用の白紙 / 利用者ごと)・特記の紙は 130 字(trial748: まとめて送るので 1 名ずつに分けて数える)
//   実行: node chk/chk_1214t746.mjs [port]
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

// ===== A 名前の左の「戻る」は無い・上の帯の「〇〇に戻る」で戻れる =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); await open(page, { view: 'diary' }); await side(page, 'サービス提供記録').catch(() => {}); await w(page, 600);
  if (!(await page.evaluate(() => !!document.querySelector('.ticket-outer')))) { if (!(await sideHas(page, '利用者実績'))) { await side(page, '実績・モニタリング'); await w(page, 400); } await side(page, 'サービス提供記録'); await w(page, 1500); }
  const hd = await page.evaluate(() => { const h = document.querySelector('.thp'); return { has: !!h, btns: h ? [...h.querySelectorAll('button')].filter(x => x.offsetParent).map(x => (x.innerText || '').trim()) : [], first: h ? (h.querySelector('button,input') || {}).tagName : '' }; });
  ok(hd.has && !hd.btns.some(t => t === '戻る'), `A サービス提供記録の 名前の左に「戻る」は無い (${hd.btns.join('／')})`);
  ok(hd.btns.includes('全員まとめて') && hd.btns.includes('期間出力') && hd.btns.includes('ダウンロード'), 'A 道具の並びに「全員まとめて」(期間出力・ダウンロードは今までどおり)');
  const chip = page.getByTestId('back-chip'); const ct = (await chip.count()) ? (await chip.first().innerText()).trim() : '';
  ok(/日誌に戻る/.test(ct), `A 上の帯の「日誌に戻る」は出る (${ct})`);
  if (await chip.count()) { await chip.first().click(); await w(page, 1200); }
  ok((await rv(page)).view === 'diary', `A 押すと 日誌に戻る (${(await rv(page)).view})`);
  await shot(page, 'tk_header.png'); await ctx.close(); }

// ===== B 小窓: 入れる方・出し方・白紙・枚数 =====
let INFO = null, PP = 7;
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); INFO = await seed2(page); const log = await mock(page); await open(page, { view: 'ticket' });
  const name0 = await page.evaluate(() => (document.querySelector('#print-content-ticket .tp') || {}).innerText || '');
  const tp0 = await page.evaluate(() => document.querySelectorAll('#print-content-ticket .tp').length);
  PP = tp0 === 5 ? 7 : 5; // 12 月 = 31 行: 1 枚 7 日なら 5 枚・5 日なら 7 枚
  ok(tp0 === 5 || tp0 === 7, `B 見本の 1 名ぶんは 12 月 ${tp0} 枚(1 枚 ${PP} 日)`);
  await page.getByTestId('tk-batch').click(); await w(page, 700);
  ok((await page.getByTestId('tkb').count()) === 1, 'B 「全員まとめて」を押すと 小窓が出る');
  const month = await page.evaluate(() => [document.querySelector('[data-testid="tkb-from"]').value, document.querySelector('[data-testid="tkb-to"]').value]);
  ok(month[0] === '2026-12' && month[1] === '2026-12', `B 期間は 見ていた月(${month.join('〜')})`);
  const ORD = kanaSort(INFO.list); const nAll = ORD.length; // 基本利用日なしの 1 名は 行が無いので入らない(休止の 1 名は入る)
  const lateP = Math.ceil(17 / PP); const EXP = ORD.map(x => x.kind === 'e' ? lateP : tp0); const SUM = EXP.reduce((a, c) => a + c, 0);
  const lateCame = TODAY >= '2026-12-15';
  const s1 = await sum(page);
  ok(s1.n === nAll && s1.pages === SUM + padOf(EXP) && s1.blanks === padOf(EXP), `B 全員: ${s1.n} 名(休止中の方も入る・行の無い方は入らない)・${s1.pages} 枚(白紙 ${s1.blanks} 枚) (${s1.text.split('\n')[0]})`);
  ok(await page.evaluate(() => document.querySelector('[data-testid="tkb-all"]').dataset.on === '1' && document.querySelector('[data-testid="tkb-one"]').dataset.on === '1' && document.querySelector('[data-testid="tkb-pad"]').checked), 'B はじめは 全員・1 つの PDF・両面印刷用の白紙あり');
  await shot(page, 'tkb_form.png');
  await page.getByTestId('tkb-came').click(); await w(page, 400); const s2 = await sum(page);
  ok(s2.n === nAll - 1 - (lateCame ? 0 : 1), `B 来た方だけ: 休止中の方・まだ来ていない方が外れる (${s2.n} 名)`);
  await page.getByTestId('tkb-all').click(); await page.getByTestId('tkb-pad').click(); await w(page, 300); const s3 = await sum(page);
  ok(s3.blanks === 0 && s3.pages === SUM && !/白紙/.test(s3.text), `B 白紙を外すと ${s3.pages} 枚(白紙の言葉も出ない)`);
  await page.getByTestId('tkb-zip').click(); await w(page, 300);
  ok((await page.getByTestId('tkb-pad-row').count()) === 0, 'B 利用者ごと(ZIP)のときは 白紙のチェックを出さない');
  await page.getByTestId('tkb-one').click(); await page.getByTestId('tkb-pad').click(); await w(page, 300);
  // 説明の ⓘ を押しても チェックは変わらない
  const hint = page.getByTestId('tkb-pad-row').locator('button').first(); if (await hint.count()) { await hint.click(); await w(page, 300); }
  ok(await page.getByTestId('tkb-pad').isChecked(), 'B 白紙の説明(ⓘ)を押しても チェックは変わらない');
  await page.keyboard.press('Escape').catch(() => {}); await page.mouse.click(700, 80).catch(() => {}); await w(page, 300);
  if (!(await page.getByTestId('tkb').count())) { await page.getByTestId('tk-batch').click(); await w(page, 500); }

  // ===== C 1 つの PDF(白紙あり) =====
  const dl = await runDl(page); await w(page, 500);
  const last = await page.evaluate(() => window.__tsuTkBatchLast);
  ok(dl.name === 'サービス提供記録_2026年12月_全員.pdf', `C ファイルの名前 (${dl.name})`);
  ok(log.length === nAll && JSON.stringify(log.map(e => e.tp)) === JSON.stringify(EXP) && log.reqs < nAll, `C PDF は 何名ぶんかを まとめて送る(${log.reqs} 回で ${log.length} 名・${log.map(e => e.tp).join('/')} 枚)`);
  const mx = Math.max(...log.map(e => e.size)); ok(mx < 3 * 1024 * 1024, `C 1 回に送る大きさは サーバーの上限(3MB)より小さい(いちばん大きいもの ${(mx / 1024).toFixed(0)} KB)`);
  ok(last && last.form === 'one' && last.n === nAll && last.blanks === padOf(EXP) && last.pages === SUM + padOf(EXP) && JSON.stringify(last.counts) === JSON.stringify(EXP), `C つないだ結果: ${last && last.pages} 枚・白紙 ${last && last.blanks} 枚・1 名ずつ ${last && last.counts.join('/')} 枚(紙の枚数 = PDF の枚数)`);
  const pi = await pdfInfo(page, dl.bytes);
  ok(pi.n === last.pages && pi.w === 595 && pi.h === 842, `C ダウンロードした PDF は ${pi.n} 枚・A4 縦 (${pi.w}×${pi.h})`);
  const starts = []; let at = 0; last.counts.forEach((c, i) => { starts.push(at); at += c + (i < last.counts.length - 1 && c % 2 ? 1 : 0); });
  ok(starts.every(i => i % 2 === 0 && !pi.blank[i]) && padOf(EXP) < nAll - 1 + (EXP.some(c => c % 2 === 0) ? 0 : 1), `C どの方も 奇数ページ目(紙の表)から始まる(偶数枚の方のあとには足さない・白紙 ${padOf(EXP)} 枚)`);
  const blanksAt = pi.blank.map((x, i) => x ? i : -1).filter(i => i >= 0); const want = last.counts.map((c, i) => (c % 2 === 1 && i < last.counts.length - 1) ? starts[i] + c : -1).filter(i => i >= 0);
  ok(JSON.stringify(blanksAt) === JSON.stringify(want), `C 白紙は 奇数枚の方のあとだけ(${blanksAt.length} 枚)・いちばん後ろには足さない`);
  // 1 回ぶんの HTML は その方だけ・ふりがな順・休止中の方も入っている
  const names = log.map(e => nameOf(e.html));
  ok(new Set(names).size === nAll && names.every(Boolean), `C 1 つの PDF に 1 名ずつ(${new Set(names).size} 名)`);
  ok(names.includes(INFO.paused) && !names.includes(INFO.none), 'C 休止中の方は入る・行の無い方は入らない');
  ok(JSON.stringify(names) === JSON.stringify(ORD.map(x => x.name)), 'C 並びは ふりがな順');
  ok(log.find(e => e.html.includes(INFO.paused)).html.includes('検査の入院のため'), 'C 休止中の方の紙には 休止の理由(特記)が出ている');
  ok((await page.getByTestId('tkb-done').count()) === 1 && /名/.test(await page.getByTestId('tkb').innerText()), 'C 終わると「できました」と 人数・枚数');
  await shot(page, 'tkb_done.png');
  const after = await page.evaluate(() => ({ host: document.querySelectorAll('[data-testid="tk-paper-host"]').length, ids: document.querySelectorAll('#print-content-ticket').length, name: (document.querySelector('#print-content-ticket .tp') || {}).innerText || '' }));
  ok(after.host === 0 && after.ids === 1 && after.name === name0, 'C 終わったあと 画面の紙は 元の方のまま(画面の外の紙は残らない)');
  await page.getByTestId('tkb-close').click(); await w(page, 300);
  ok((await page.getByTestId('tkb').count()) === 0, 'C 閉じるで小窓が閉じる');

  // ===== D 利用者ごと(ZIP) =====
  log.length = 0; await page.getByTestId('tk-batch').click(); await w(page, 500); await page.getByTestId('tkb-zip').click(); await w(page, 200);
  const dz = await runDl(page); await w(page, 400);
  ok(dz.name === 'サービス提供記録_2026年12月_全員.zip', `D ZIP の名前 (${dz.name})`);
  const zi = await page.evaluate(async (b64) => { const z = await window.JSZip.loadAsync(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); const fl = Object.keys(z.files).sort(); const heads = []; for (const f of fl) { const u = await z.files[f].async('uint8array'); heads.push(String.fromCharCode(...u.slice(0, 4))); } return { fl, heads }; }, dz.bytes.toString('base64'));
  ok(zi.fl.length === nAll && zi.heads.every(h => h === '%PDF'), `D ZIP の中は 1 名 1 ファイルの PDF (${zi.fl.length} ファイル)`);
  ok(zi.fl.every((f, i) => f.startsWith(String(i + 1).padStart(2, '0') + '_') && f.endsWith('_サービス提供記録_2026年12月.pdf')) && zi.fl[0].includes(names[0]), `D ファイルの名前は 番号_名前_サービス提供記録_年月 (${zi.fl[0].replace(names[0], '〇〇')})`);
  ok(await page.evaluate(() => localStorage.getItem('tsumugiTkBatchForm')) === 'zip', 'D 選んだ出し方は 次に開いたときも同じ');
  await page.getByTestId('tkb-close').click(); await w(page, 300);

  // ===== E 期間(11〜12 月)・来た方だけ・白紙なし =====
  log.length = 0; await page.getByTestId('tk-batch').click(); await w(page, 500);
  ok(await page.evaluate(() => document.querySelector('[data-testid="tkb-zip"]').dataset.on === '1'), 'E 開き直すと 前の出し方(ZIP)が選ばれている');
  await page.getByTestId('tkb-one').click(); await page.getByTestId('tkb-pad').uncheck(); await page.getByTestId('tkb-from').fill('2026-11'); await page.getByTestId('tkb-came').click(); await w(page, 600);
  const nov = Math.ceil(30 / PP), dec = tp0; const ORDE = ORD.filter(x => x.kind !== 'e' || lateCame); const EXPE = ORDE.map(x => x.kind === 'n' ? dec : x.kind === 'e' ? lateP : nov + dec); const SUME = EXPE.reduce((a, c) => a + c, 0); const s5 = await sum(page);
  ok(s5.n === ORDE.length && s5.pages === SUME, `E 11〜12 月・来た方: ${s5.n} 名(12 月から休止の方も 11 月に来ているので入る)・${s5.pages} 枚`);
  const de = await runDl(page, 180000); await w(page, 400); const lastE = await page.evaluate(() => window.__tsuTkBatchLast);
  ok(de.name === 'サービス提供記録_2026年11月〜2026年12月_来た方.pdf', `E ファイルの名前 (${de.name})`);
  const namesE = log.map(e => nameOf(e.html));
  const iFresh = namesE.indexOf(INFO.fresh);
  ok(iFresh >= 0 && lastE.counts[iFresh] === dec && JSON.stringify(lastE.counts) === JSON.stringify(EXPE) && namesE.includes(INFO.paused), `E 12/1 利用開始の方は 12 月ぶんだけ(${lastE.counts[iFresh]} 枚)・ほかの方は 11 月 + 12 月(${nov + dec} 枚)`);
  const pe = await pdfInfo(page, de.bytes); ok(pe.n === s5.pages && pe.blank.every(x => !x) && lastE.blanks === 0, `E 白紙なし・${pe.n} 枚(小窓の枚数と同じ)`);
  const mxE = Math.max(...log.map(e => e.size)); ok(mxE < 3 * 1024 * 1024, `E 2 か月ぶんでも 1 回に送る大きさは上限より小さい(${(mxE / 1024).toFixed(0)} KB)`);
  await page.getByTestId('tkb-close').click(); await w(page, 300);
  // 13 か月より長い期間は 終わりの 12 か月
  await page.getByTestId('tk-batch').click(); await w(page, 400); await page.getByTestId('tkb-from').fill('2025-01'); await w(page, 500);
  ok((await page.getByTestId('tkb-capped').count()) === 1 && /2026年1月〜2026年12月/.test(await page.getByTestId('tkb-capped').innerText()), 'E 12 か月より長い期間は 終わりの 12 か月を出す、と知らせる');
  await page.getByTestId('tkb-close').click(); await ctx.close(); }

// ===== F 失敗・中止 =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); await seed2(page); const log = await mock(page, { fail: true }); await open(page, { view: 'ticket' });
  await page.getByTestId('tk-batch').click(); await w(page, 500); await page.getByTestId('tkb-go').click();
  await page.getByTestId('tkb-error').waitFor({ timeout: 30000 }).catch(() => {});
  ok((await page.getByTestId('tkb-error').count()) === 1 && /作れませんでした/.test(await page.getByTestId('tkb-error').innerText()), 'F サーバーが失敗したら「作れませんでした」(ダウンロードはしない)');
  ok(log.reqs >= 2 && log.reqs <= 10, `F 失敗は やり直し(組で 1 回・1 名ずつで 1 回)のあと止まる(送った回数 ${log.reqs})`);
  await page.getByTestId('tkb-retry').click(); await w(page, 300);
  ok((await page.getByTestId('tkb-go').count()) === 1 && (await page.locator('[data-testid="tk-paper-host"]').count()) === 0, 'F 「もどる」で 入れる方を選ぶ所に戻る');
  await ctx.close(); }
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page); await seed2(page); const log = await mock(page, { delay: 1500 }); await open(page, { view: 'ticket' });
  await page.getByTestId('tk-batch').click(); await w(page, 500); let got = false; page.on('download', () => { got = true; });
  await page.getByTestId('tkb-go').click(); await w(page, 900);
  const pr = await page.getByTestId('tkb-prog').innerText().catch(() => '');
  ok(/作っています/.test(pr) && /名/.test(pr), `F 作っているあいだは 進み具合が出る (${pr.replace(/\s+/g, ' ')})`);
  await page.mouse.click(20, 20); await w(page, 200); ok((await page.getByTestId('tkb').count()) === 1, 'F 作っているあいだは 外を押しても閉じない');
  await shot(page, 'tkb_run.png');
  const r0 = log.reqs || 0; await page.getByTestId('tkb-stop').click(); await w(page, 5000);
  ok(!got && (await page.getByTestId('tkb-go').count()) === 1 && (log.reqs || 0) === r0, `F 中止すると 止まる(ダウンロードしない・中止のあとは送らない ${r0}→${log.reqs || 0} 回)`);
  await ctx.close(); }

// ===== G 特記: 紙は 130 字まで・入りきらないときは 本文 119 字 +「…（続きは支援経過表）」 =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page);
  const T130 = '見本の特記' + 'あ'.repeat(125), T131 = '検査の特記' + 'い'.repeat(126), T100 = 'う'.repeat(100);
  const nm = await page.evaluate(([a, b2, c]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.filter(x => x.status === '利用中' && !x.endDate)[0];
    d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === p.id && r.year === 2026 && /^12月/.test(r.date || '')));
    [['12月1日', a], ['12月2日', b2], ['12月3日', c]].forEach(([date, tokki], i) => d.ticketRecords.push({ id: 1765000000000 + i, patientId: p.id, date, year: 2026, status: '出席', tokki, done: true }));
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugiOpenTicket', JSON.stringify({ month: '2026-12', patientId: p.id })); return { id: p.id, name: p.name }; }, [T130, T131, T100]);
  await open(page, { view: 'ticket' });
  const cell = (page, i) => page.evaluate((i) => { const rows = [...document.querySelectorAll('#print-content-ticket .tp tr.tokki-row')]; const td = rows[i].querySelectorAll('td')[1]; const wrap = td.querySelector('.cell-wrap'); const sp = wrap.querySelector('span'); const tail = sp.querySelector('[data-testid="tk-more"]'); const r = sp.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    return { text: sp.innerText, tail: tail ? tail.innerText : '', fs: parseFloat(getComputedStyle(sp).fontSize), inside: r.bottom <= wr.bottom + 1 && r.top >= wr.top - 1, lines: Math.round(r.height / (parseFloat(getComputedStyle(sp).fontSize) * 1.05)) }; }, i);
  const c130 = await cell(page, 0), c131 = await cell(page, 1), c100 = await cell(page, 2);
  ok(c130.text === T130 && !c130.tail, `G 130 字は 紙に全部出る(「続きは…」は付かない)`);
  ok(c130.inside && c130.fs >= 9 && c130.lines <= 2, `G 130 字が 2 行の枠の中に入る(字の大きさ ${c130.fs}px・${c130.lines} 行)`);
  ok(c131.tail === '…（続きは支援経過表）' || c131.tail === '…（以下略）', `G 131 字からは 終わりに言葉が付く (${c131.tail})`);
  const head = c131.text.replace(c131.tail, ''); ok([...head].length === 130 - [...c131.tail].length && T131.startsWith(head), `G そのときの本文は ${[...head].length} 字(合わせて 130 字)`);
  ok(c131.inside && c131.fs >= 9, `G 言葉が付いたときも 枠の中(${c131.fs}px)`);
  ok(c100.text === T100 && c100.fs === 10, `G 100 字は 今までどおり(${c100.fs}px)`);
  await page.evaluate(() => { const r = document.querySelectorAll('#print-content-ticket .tp tr.tokki-row')[0]; r && r.scrollIntoView({ block: 'center' }); }); await w(page, 300); await shot(page, 'tokki130_paper.png');
  // 提供記録入力の数字
  await open(page, { view: 'record', ampm: 'AM' });
  const ta = page.locator('textarea[data-testid^="rv-tokki-"]').first(); const cnt = () => ta.evaluate(el => { const c = el.parentElement.querySelector('[data-testid="tokki-count"]'); return c ? { over: c.dataset.over, text: c.innerText.replace(/\s+/g, ' ') } : null; });
  await ta.fill('あ'.repeat(130)); await w(page, 300); const k130 = await cnt();
  await ta.fill('あ'.repeat(131)); await w(page, 300); const k131 = await cnt();
  ok(k130 && k130.over === '0' && /130 \/ 130/.test(k130.text), `G 入力欄の数字: 130 字は「130 / 130」(${k130 && k130.text})`);
  ok(k131 && k131.over === '1' && /紙は 130 字まで/.test(k131.text), `G 131 字で「紙は 130 字まで」(${k131 && k131.text})`);
  await ta.fill(''); await w(page, 200); const ph = await ta.getAttribute('placeholder') || '';
  ok(/130 字まで/.test(ph), `G 薄い字の案内も 130 字 (${ph.slice(0, 30)})`);
  await ctx.close(); }
// 運動の項目が少ない店舗(列が少ない = 特記の 1 行がいちばん短い形)でも 130 字が枠に入る
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); await adm(page); await seed(page);
  const T130 = '見本の特記' + 'あ'.repeat(125), T200 = '検査の特記' + 'い'.repeat(195);
  await page.evaluate(([a, b2]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.filter(x => x.status === '利用中' && !x.endDate)[0];
    d.systemSettings.exerciseItems = (d.systemSettings.exerciseItems || []).slice(0, 3); d.systemSettings.exerciseItemsHistory = []; d.systemSettings.kibunDisabled = true;
    d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === p.id && r.year === 2026 && /^12月/.test(r.date || '')));
    [['12月1日', a], ['12月2日', b2]].forEach(([date, tokki], i) => d.ticketRecords.push({ id: 1765000000100 + i, patientId: p.id, date, year: 2026, status: '出席', tokki, done: true }));
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugiOpenTicket', JSON.stringify({ month: '2026-12', patientId: p.id })); }, [T130, T200]);
  await open(page, { view: 'ticket' });
  const cell = (i) => page.evaluate((i) => { const rows = [...document.querySelectorAll('#print-content-ticket .tp tr.tokki-row')]; const td = rows[i].querySelectorAll('td')[1]; const wrap = td.querySelector('.cell-wrap'); const sp = wrap.querySelector('span'); const tail = sp.querySelector('[data-testid="tk-more"]'); const r = sp.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); const cols = document.querySelector('#print-content-ticket .tp tr.hd-row') ? document.querySelectorAll('#print-content-ticket .tp tr.hd-row')[0].children.length : 0;
    return { text: sp.innerText, tail: tail ? tail.innerText : '', fs: parseFloat(getComputedStyle(sp).fontSize), inside: r.bottom <= wr.bottom + 1 && r.top >= wr.top - 1, cols, w: Math.round(wr.width) }; }, i);
  const a = await cell(0), c = await cell(1);
  ok(a.text === T130 && !a.tail && a.inside && a.fs >= 9, `G 列の少ない紙でも 130 字が全部 枠の中(字の大きさ ${a.fs}px・欄の幅 ${a.w}px)`);
  ok(!!c.tail && c.inside && c.fs >= 9 && [...c.text].length === 130, `G 列の少ない紙でも 長い特記は 130 字ぶん + 言葉が枠の中(${c.fs}px)`);
  await page.evaluate(() => { const r = document.querySelectorAll('#print-content-ticket .tp tr.tokki-row')[0]; r && r.scrollIntoView({ block: 'center' }); }); await w(page, 300); await shot(page, 'tokki130_narrow.png');
  await ctx.close(); }

// ===== H スマホ・iPad =====
{ const { ctx, page } = await mk(devices['iPhone 13']); await adm(page); await seed(page); await seed2(page); const log = await mock(page); await open(page, { view: 'ticket' });
  const bt = page.getByTestId('tk-batch'); await bt.scrollIntoViewIfNeeded().catch(() => {});
  const m = await page.evaluate(() => { const b = document.querySelector('[data-testid="tk-batch"]'); const r = b.getBoundingClientRect(); const h = document.querySelector('.thp'); return { l: r.left, rgt: r.right, iw: window.innerWidth, docW: document.documentElement.scrollWidth, back: [...h.querySelectorAll('button')].some(x => (x.innerText || '').trim() === '戻る') }; });
  ok(m.l >= 0 && m.rgt <= m.iw + 1 && m.docW <= m.iw + 1 && !m.back, `H スマホ:「全員まとめて」は画面の中・横にはみ出さない・名前の左の「戻る」は無い (${Math.round(m.l)}〜${Math.round(m.rgt)} / ${m.iw})`);
  await bt.click(); await w(page, 600);
  const d = await page.evaluate(() => { const box = document.querySelector('[data-testid="tkb"]').firstElementChild; const r = box.getBoundingClientRect(); const hs = [...box.querySelectorAll('button[data-testid^="tkb-"],input[type="month"],[data-testid="tkb-pad-row"] label')].filter(x => x.offsetParent).map(x => Math.round(x.getBoundingClientRect().height)); return { l: r.left, rgt: r.right, iw: window.innerWidth, minH: Math.min(...hs), fs: [...box.querySelectorAll('input[type="month"]')].map(x => getComputedStyle(x).fontSize) }; });
  ok(d.l >= 0 && d.rgt <= d.iw && d.fs.every(f => parseFloat(f) >= 16), `H スマホ: 小窓は画面の中・月の欄の字は 16px (${Math.round(d.l)}〜${Math.round(d.rgt)} / ${d.iw}・${d.fs.join('/')})`);
  ok(d.minH >= 44, `H スマホ: 小窓のボタン・欄は 44px 以上 (いちばん低いもの ${d.minH}px)`);
  await shot(page, 'tkb_phone.png');
  // iPhone: 1 つの PDF は いつもの「PDFができました」の小窓へ
  await page.getByTestId('tkb-go').click(); await page.getByTestId('pdf-job').waitFor({ timeout: 120000 }).catch(() => {}); await w(page, 500);
  const pj = await page.evaluate(() => { const j = document.querySelector('[data-testid="pdf-job"]'); return { has: !!j, text: j ? j.innerText : '', tkb: document.querySelectorAll('[data-testid="tkb"]').length }; });
  ok(pj.has && /PDFができました/.test(pj.text) && pj.tkb === 0, 'H iPhone: 1 つの PDF は いつもの「PDFができました」の小窓(共有・印刷)に渡る');
  ok(log.length === INFO.list.length, `H iPhone でも 全員ぶん作る(${log.length} 名)`);
  await shot(page, 'tkb_phone_done.png'); await ctx.close(); }
{ const { ctx, page } = await mk(devices['iPad Pro 11 landscape']); await adm(page); await seed(page); await seed2(page); await mock(page); await open(page, { view: 'ticket' });
  await page.getByTestId('tk-batch').click(); await w(page, 500); await page.getByTestId('tkb-zip').click(); await page.getByTestId('tkb-go').click();
  await page.getByTestId('tkb-done').waitFor({ timeout: 120000 }).catch(() => {}); await w(page, 300);
  ok((await page.getByTestId('tkb-share').count()) === 1 && (await page.getByTestId('tkb-again').count()) === 0, 'H iPad: ZIP は「保存する（共有メニュー）」のボタンで渡す');
  await shot(page, 'tkb_ipad_zip.png'); await ctx.close(); }

await pdfCtx.close();
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
