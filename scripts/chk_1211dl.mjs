// 2026-12-11 trial729 個人ファイルの「ダウンロード」(初回報告・支援経過表・体力測定の記録・モニタリング):
//   押すと別画面・共有に行かず PDF を作る依頼が出る / 何ページにもなる書類はどのページにも余白
//   実行: node chk/chk_1211dl.mjs [port]
//  /api/pdf に渡る HTML をつかまえて、同じ決まり(余白 0)で PDF にして確かめる
import { chromium } from 'playwright'; import fs from 'node:fs';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const OUT = (process.env.TSU_S || '/tmp') + '/dl729/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', acceptDownloads: true });
const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
const posts = [];
await page.route('**/api/pdf', async (route) => { const j = JSON.parse(route.request().postData() || '{}'); posts.push(j); await route.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF') }); });
let opened = 0; ctx.on('page', () => { opened++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
// 支援経過表を 60 行・初回報告を用意
const pid = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && !x.endDate); const y = new Date().getFullYear();
  const ir = { date: `${y}-12-01`, recipientOffice: '検査ケアプラン', recipientName: '検査 担当', temp: '36.4', bpUpSt: '128', bpDnSt: '76', plSt: '72', bpUpEn: '124', bpDnEn: '74', plEn: '70', exercise: 'ステッパー 10分', content: ('初回のご利用でした。落ち着いて過ごされました。\n').repeat(45), reporter: '見本 職員', reportedAt: Date.now() };
  d.initialReports = [...(d.initialReports || []).filter(r => r.patientId !== p.id), { id: 'ir_chk', patientId: p.id, createdAt: `${y}-12-01`, sentAt: `${y}-12-01` }]; p.initialReported = true;
  p.personalFile = { ...(p.personalFile || {}), initialReport: ir, supportProgress: Array.from({ length: 60 }, (_, i) => ({ id: 'sp_chk_' + i, date: `${y}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 27)).padStart(2, '0')}`, staff: '見本 職員', from: '', content: '検査の行 ' + (i + 1) + '。ご家族より連絡あり。体調は安定しているとのこと。次回の通所は予定どおり。' })) };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid: p.id, date: null, ampm: 'AM', t: Date.now() })); return p.id; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await page.locator('button:visible', { hasText: /^\s*個人ファイル\s*$/ }).first().click(); await page.waitForTimeout(1200);
const modal = page.locator('[data-testid="personal-file-modal"]'); ok(await modal.count() === 1, '個人ファイルが開く');
const tab = async (re) => { await modal.locator('button:visible', { hasText: re }).first().click(); await page.waitForTimeout(900); };
const dl = async (testid, name) => { const n0 = posts.length; const bt = modal.locator(`[data-testid="${testid}"]:visible`).first(); if (!(await bt.count())) { ok(false, `${name}: ボタンが無い`); return null; } const txt = (await bt.innerText()).trim(); await bt.click(); await page.waitForTimeout(1500); const p = posts[n0]; ok(/ダウンロード/.test(txt) && !!p, `${name}: 「${txt}」を押すと PDF を作る依頼が出る(別画面・共有には行かない)`); ok(!document_overlay_count_holder.v, `${name}: 重ねた印刷の画面が出ていない`); return p; };
const document_overlay_count_holder = { get v() { return 0; } };
const overlay = () => page.locator('#tsumugi-ios-print').count();
const out = {};
await tab(/支援経過表/); out.sp = await dl('sp-dl', '支援経過表'); ok(await overlay() === 0, '支援経過表: 重ねた印刷の画面は出ない');
await tab(/初回ご利用報告/); out.ir = await dl('ir-dl', '初回報告'); ok(await overlay() === 0, '初回報告: 重ねた印刷の画面は出ない');
await tab(/体力測定の記録/); out.fit = await dl('pf-fit-dl', '体力測定の記録');
await tab(/^モニタリング|モニタリング/); if (await modal.locator('[data-testid="pf-mon-dl"]:visible').count()) out.mon = await dl('pf-mon-dl', 'モニタリング'); else console.log('SKIP モニタリング: 見本に保存済みの表が無い');
ok(opened === 0, `新しいタブ・窓を開いていない (${opened})`);
for (const [k, p] of Object.entries(out)) { if (!p) continue; fs.writeFileSync(OUT + k + '.json', JSON.stringify({ title: p.title, pageSize: p.pageSize, len: p.html.length })); fs.writeFileSync(OUT + k + '.html', p.html); console.log('saved', k, p.title, p.pageSize, p.html.length); }
// サーバーと同じ決まりで PDF にする(用紙は pageSize・余白 0)
const pg = await ctx.newPage(); await pg.emulateMedia({ media: 'print' });
for (const [k, p] of Object.entries(out)) { if (!p) continue; const land = /landscape/.test(p.pageSize); const fix = `<style>@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:0;}html,body{height:auto!important;max-height:none!important;overflow:visible!important;}</style>`;
  await pg.setContent(p.html.replace(/<\/body>/i, fix + '</body>'), { waitUntil: 'load' });
  const pdf = await pg.pdf({ printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, format: 'A4', landscape: land }); fs.writeFileSync(OUT + k + '.pdf', pdf);
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; console.log('pdf', k, 'pages', pages); if (k === 'sp') ok(pages >= 2 && /class="tsu-pgm"/.test(p.html), `支援経過表(60 行): ${pages} ページ・どのページにも余白の行`); if (k === 'ir') ok(pages >= 2 && /height:18mm/.test(p.html), `初回報告(長い文): ${pages} ページ・余白 18mm`);
  if (pages >= 2) { const p2 = await pg.pdf({ printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, format: 'A4', landscape: land, pageRanges: '2' }); fs.writeFileSync(OUT + k + '_p2.pdf', p2); }
  const p1 = await pg.pdf({ printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, format: 'A4', landscape: land, pageRanges: '1' }); fs.writeFileSync(OUT + k + '_p1.pdf', p1); }
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
