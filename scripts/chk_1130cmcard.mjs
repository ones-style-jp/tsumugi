// 2026-11-30 trial668(店舗データを軽くする 段 1): ケアマネ担当者の名刺の表示を部品(TsuCmCard)に替えた。見本(クラウドなし)で、今までどおり使えることを確かめる
//   A ケアマネ事業所・担当者: 名刺の絵が出る・押すと大きく見られる・PDF は「PDF」の札・名刺を足せる(見本では店舗データの中へ)・✕ で消せる
//   B 利用者マスタ: 担当ケアマネの名刺が出る・押すと大きく見られる
//   写真置き場へ置く側(テスト店舗だけ)は live_1130cmcard.mjs で確かめる
//   使い方: node chk/chk_1130cmcard.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4175'; const BASE = `http://localhost:${PORT}`;
const b = await chromium.launch(); const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };
const PC = { viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const boot = async (view, pid) => { const ctx = await b.newContext(PC); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await page.evaluate(([view, pid]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const mk = (txt, col) => { const c = document.createElement('canvas'); c.width = 364; c.height = 220; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 364, 220); x.fillStyle = '#14532d'; x.font = '24px sans-serif'; x.fillText(txt, 24, 110); return c.toDataURL('image/png'); };
    const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate); const A = ps[0];
    d.systemSettings = d.systemSettings || {};
    d.systemSettings.cmOffices = [{ name: 'さくら居宅', kana: 'サクラキョタク', phone: '03-0000-0001', fax: '' }];
    d.systemSettings.careManagers = [{ office: 'さくら居宅', name: '見本 担当A', kana: 'ミホン タントウエー', kanaLast: 'ミホン', kanaFirst: 'タントウエー',
      businessCard: [{ id: 1001.5, data: mk('見本の名刺 1', '#f0fdf4'), name: 'meishi1.png', type: 'image/png', uploadedAt: '2026年11月1日' }, { id: 1002.5, data: 'data:application/pdf;base64,JVBERi0xLjQK', name: 'meishi.pdf', type: 'application/pdf', uploadedAt: '2026年11月1日' }] },
      { office: 'さくら居宅', name: '見本 担当B', kana: 'ミホン タントウビー', kanaLast: 'ミホン', kanaFirst: 'タントウビー' }];
    A.cmOffice = 'さくら居宅'; A.cmName = '見本 担当A';
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: pid === 'A' ? A.id : null, t: Date.now() }));
    return { A: A.id }; }, [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); return { page, ids, ctx }; };
const cards = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.systemSettings.careManagers || []).map(c => (c.businessCard || []).map(x => ({ id: x.id, name: x.name, inline: typeof x.data === 'string' && x.data.startsWith('data:'), sp: x.storagePath || '' }))); });
const png = await (async () => { const ctx = await b.newContext(); const p = await ctx.newPage(); const u = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 728; c.height = 440; const x = c.getContext('2d'); x.fillStyle = '#fff7ed'; x.fillRect(0, 0, 728, 440); x.fillStyle = '#9a3412'; x.font = '40px sans-serif'; x.fillText('見本の名刺 2', 60, 220); return c.toDataURL('image/png'); }); await ctx.close(); return Buffer.from(u.split(',')[1], 'base64'); })();

// ===== A ケアマネ事業所・担当者 =====
{ const { page, ctx } = await boot('cmmaster', null);
  const im = page.locator('img[alt="meishi1.png"]');
  const a1 = await im.first().evaluate(e => ({ n: document.querySelectorAll('img[alt="meishi1.png"]').length, h: Math.round(e.getBoundingClientRect().height), ok: e.complete && e.naturalWidth > 0, data: e.src.startsWith('data:') })).catch(() => null);
  ok('A1 名刺の絵が出ている(高さ 60)', a1 && a1.n === 1 && a1.h === 60 && a1.ok && a1.data, a1);
  const pdf = await page.locator('div[title="meishi.pdf"]').first().evaluate(e => ({ t: e.innerText.trim(), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) })).catch(() => null);
  ok('A2 PDF の名刺は「PDF」の札(壊れた絵にならない)', pdf && pdf.t === 'PDF' && pdf.h === 60 && pdf.w >= 40, pdf);
  await im.first().click(); await page.waitForTimeout(500);
  ok('A3 名刺を押すと大きく見られる', await page.getByTestId('tsu-img-view').count() === 1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  if (await page.getByTestId('tsu-img-view').count()) { await page.locator('[data-testid="tsu-img-view"] button').first().click().catch(() => {}); await page.waitForTimeout(300); }
  ok('A3b 閉じられる', await page.getByTestId('tsu-img-view').count() === 0);
  // 担当B に名刺を足す
  const inputs = page.locator('input[type="file"][accept="image/*,application/pdf"]');
  const nIn = await inputs.count();
  await inputs.nth(nIn - 1).setInputFiles({ name: 'meishi2.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(900);
  if (await page.getByTestId('tsu-rotate').count()) { await page.locator('[data-testid="tsu-rotate"] button', { hasText: /登録|保存/ }).last().click(); }
  // 2026-12-16 trial765/1216c: 写真 1 枚のときは「裏も撮りますか？」を聞く → この検査は表だけで登録
  await page.waitForTimeout(600); if (await page.getByTestId('cm-card-side').count()) { await page.getByTestId('cm-card-side-front').click(); await page.waitForTimeout(900); }
  await page.waitForTimeout(1800);
  const c2 = await cards(page); const whoB = c2.findIndex(x => x.some(y => y.name === 'meishi2.png'));
  ok('A4 名刺を足せる(見本では店舗データの中へ・写真置き場へは置かない)', whoB >= 0 && c2[whoB].length === 1 && c2[whoB][0].inline && !c2[whoB][0].sp, c2);
  ok('A4b 足した名刺の絵が出ている', await page.locator('img[alt="meishi2.png"]').first().evaluate(e => e.complete && e.naturalWidth > 0).catch(() => false));
  ok('A4c ほかの担当者の名刺はそのまま', c2.some(x => x.length === 2 && x[0].name === 'meishi1.png' && x[0].inline && x[1].name === 'meishi.pdf'), c2);
  // ✕ で消す(足した名刺)
  await page.locator('img[alt="meishi2.png"]').first().locator('xpath=..').locator('button').click(); await page.waitForTimeout(1200);
  const c3 = await cards(page);
  ok('A5 ✕ で消せる', !c3.some(x => x.some(y => y.name === 'meishi2.png')) && c3.some(x => x.length === 2), c3);
  await ctx.close(); }

// ===== B 利用者マスタ =====
{ const { page, ctx } = await boot('master', 'A');
  const im = page.locator('img[alt="meishi1.png"]');
  await im.first().scrollIntoViewIfNeeded().catch(() => {});
  const b1 = await im.first().evaluate(e => ({ ok: e.complete && e.naturalWidth > 0, h: Math.round(e.getBoundingClientRect().height) })).catch(() => null);
  ok('B1 利用者マスタに担当ケアマネの名刺が出る', b1 && b1.ok && b1.h >= 60 && b1.h <= 160, b1);
  ok('B1b PDF は札', await page.locator('div[title="meishi.pdf"]').count() === 1);
  await im.first().click(); await page.waitForTimeout(500);
  ok('B2 押すと大きく見られる', await page.getByTestId('tsu-img-view').count() === 1);
  await ctx.close(); }

await b.close();
const ng = R.filter(r => !r[1]); console.log(ng.length ? `NG ${ng.length}/${R.length}` : `ALL OK ${R.length}/${R.length}`); process.exit(ng.length ? 1 : 0);
