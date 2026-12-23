// 2026-12-15 trial757(本部「個人ファイルにある計画書も PDF などを選べるように」): 計画書の AI 下書きで、個人ファイルの PDF・写真から選ぶ
//   ケアプラン・担当者会議 → 計画書 の書類だけ先に出す・「ほかの書類も出す」・選ぶと読み取りの一覧に入る・読み取りに送られる
//   実行: node chk/chk_1215aipf.mjs --port 4175
import { chromium } from 'playwright';
// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
const posts = [];
await page.route('**/api/ai-draft', async (route) => { const rq = route.request();
  if (rq.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, source: 'env' }) });
  let bd = {}; try { bd = JSON.parse(rq.postData() || '{}'); } catch { /* 読めない */ } posts.push(bd);
  return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'この店舗では、ケアプランの読み取りはまだ使えません。' }) }); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
const pdfUrl = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% kensa\n').toString('base64');
const pngUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await page.evaluate(([pdfUrl, pngUrl]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = (d.patients || []).find(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''));
  p.careLevel = '要介護2';
  p.personalFile = { ...(p.personalFile || {}), files: [
    { id: 'pf_k1', categoryId: 'cat_3', name: '見本ケアプラン.pdf', title: '見本ケアプラン', fileDate: '2026-12-01', type: 'pdf', mimeType: 'application/pdf', data: pdfUrl },
    { id: 'pf_k2', categoryId: 'cat_5', name: '見本計画書.png', title: '見本計画書', fileDate: '2026-11-01', type: 'image', mimeType: 'image/png', data: pngUrl },
    { id: 'pf_k3', categoryId: 'cat_1', name: '見本保険証.pdf', title: '見本保険証', fileDate: '2026-10-01', type: 'pdf', mimeType: 'application/pdf', data: pdfUrl },
  ] };
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(x => x.patientId !== p.id);
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid: p.id, date: null, ampm: 'AM', t: Date.now() })); }, [pdfUrl, pngUrl]);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await (await _kkNew(page)).click(); await page.waitForTimeout(700);
await page.getByTestId('tk-ai-open').click(); await page.waitForTimeout(300);
const btn = page.getByTestId('tk-ai-pf-open');
R((await btn.count()) === 1 && /3 件/.test(await btn.innerText()), '個人ファイルから選ぶ ボタン(件数つき)', await btn.innerText().catch(() => ''));
await btn.click(); await page.waitForTimeout(200);
const ids = await page.getByTestId('tk-ai-pf-list').locator('[data-pf-id]').evaluateAll(es => es.map(e => e.getAttribute('data-pf-id')));
R(JSON.stringify(ids) === JSON.stringify(['pf_k1', 'pf_k2']), 'はじめは ケアプラン・担当者会議 → 計画書 の書類だけ', ids);
R(/ケアプラン・担当者会議・2026-12-01・PDF/.test(await page.getByTestId('tk-ai-pf-list').innerText()), '分類・日付・PDF/写真 が出る');
await page.getByTestId('tk-ai-pf-all').click(); await page.waitForTimeout(200);
R((await page.getByTestId('tk-ai-pf-list').locator('[data-pf-id]').count()) === 3, 'ほかの書類も出す で 3 件');
await page.locator('[data-pf-id="pf_k1"]').getByTestId('tk-ai-pf-add').click(); await page.waitForTimeout(600);
R(/見本ケアプラン\.pdf/.test(await page.getByTestId('tk-ai-files').innerText().catch(() => '')), '選ぶと 読み取る一覧に入る');
R(/選びました/.test(await page.locator('[data-pf-id="pf_k1"]').innerText()) && await page.locator('[data-pf-id="pf_k1"]').getByTestId('tk-ai-pf-add').isDisabled(), '選んだ書類は「選びました」で 2 回入らない');
await page.locator('[data-pf-id="pf_k2"]').getByTestId('tk-ai-pf-add').click(); await page.waitForTimeout(800);
R((await page.getByTestId('tk-ai-files').locator('button', { hasText: '外す' }).count()) === 2, '写真も一緒に選べる(2 件)');
await page.getByTestId('tk-ai-run').click(); await page.getByTestId('tk-ai-err').waitFor({ timeout: 8000 }).catch(() => {});
const sent = JSON.stringify(posts[0] || {});
R(posts.length === 1 && /"type":"document"/.test(sent) && /"type":"image"/.test(sent) && sent.includes(Buffer.from('%PDF-1.4\n% kensa\n').toString('base64')), '読み取りに PDF と写真が送られる', sent.length);
await b.close(); console.log(ng ? `FAIL ${ng}` : `ALL PASS ${ok}`); process.exit(ng ? 1 : 0);
