// 2026-12-22 trial796(本部「カレンダーに URL を載せられるなら、写真も載せられると嬉しい」)
//   ① 予定の入力の画面に「写真」(写真を足す → 小さい絵が出る・外せる・4 枚まで)
//   ② 保存 → 予定を開くと メモの下に写真・一覧の行に「写真 N 枚」・読み込み直しても残る
//   ③ 編集で外して保存すると 消える・タスクにも付けられる・写真の無い予定は 今までどおり(photos を持たない)
//   ④ スマホの幅でも はみ出さない・「写真を足す」は 44px
//   実行: node chk/chk_1222calphoto.mjs --port 4175
import { chromium } from 'playwright';
import zlib from 'zlib';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
// 小さい PNG(色ちがい)を作る
const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const b of buf) r = t[(r ^ b) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const png = (w, h, rgb) => { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: w }, () => Buffer.from(rgb)))]); const raw = Buffer.concat(Array.from({ length: h }, () => row)); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
const F = (i) => ({ name: `mihon${i}.png`, mimeType: 'image/png', buffer: png(64, 48, [[60, 141, 71], [240, 150, 40], [80, 120, 200], [200, 200, 60], [120, 60, 160]][i % 5]) });
const b = await chromium.launch();
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  const dl = []; page.on('dialog', d => { dl.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page, dl }; };
const nav = async (page, view) => { await page.evaluate(([v]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, date: null, ampm: 'AM', t: Date.now() })); }, [view]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const vis = async (page, tid) => (await page.getByTestId(tid).filter({ visible: true }).count());
const evs = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []));
const openDetail = async (page, title) => { await page.locator('button:visible, div:visible', { hasText: new RegExp('^' + title + '$') }).first().click().catch(() => {}); await page.waitForTimeout(500); if (!(await vis(page, 'sch-evd-copy'))) { await page.getByText(title, { exact: false }).first().click().catch(() => {}); await page.waitForTimeout(500); } };

{ const { ctx, page, dl } = await mk(1366, 1000, false);
  await nav(page, 'schedule'); await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(500);
  R(await vis(page, 'sch-photos') === 1 && await vis(page, 'sch-photo-add-btn') === 1, '① 予定の入力の画面に「写真」の枠と「写真を足す」');
  await page.getByLabel('タイトル').fill('写真つきの見本の予定');
  await page.getByTestId('sch-note').fill('持ち物: 上ばき');
  await page.getByTestId('sch-photo-add').setInputFiles([F(0), F(1)]); await page.waitForTimeout(1500);
  R(await page.locator('[data-testid^="sch-photo-"][data-testid$="0"] img, [data-testid="sch-photo-1"] img').count() === 2, '① 写真を 2 枚足すと 小さい絵が 2 つ');
  await page.getByTestId('sch-photo-del-0').click(); await page.waitForTimeout(300);
  R(await page.locator('[data-testid="sch-photos"] img').count() === 1, '① × で外せる');
  await page.getByTestId('sch-photo-add').setInputFiles([F(2), F(3), F(4), F(0)]); await page.waitForTimeout(2000);
  R(await page.locator('[data-testid="sch-photos"] img').count() === 4 && await vis(page, 'sch-photo-add-btn') === 0 && dl.some(m => /4 枚まで/.test(m)), '① 4 枚まで(それ以上は付かない・知らせが出る・「写真を足す」が消える)', dl.slice(-1));
  await page.getByTestId('sch-photo-del-3').click(); await page.getByTestId('sch-photo-del-2').click(); await page.waitForTimeout(300);
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  let e1 = (await evs(page)).find(e => e.title === '写真つきの見本の予定');
  R(!!e1 && Array.isArray(e1.photos) && e1.photos.length === 2 && e1.photos.every(p => p.id && (p.url || p.storagePath)) && e1.note === '持ち物: 上ばき', '② 保存: 予定に写真 2 枚(場所だけを持つ)', e1 && { n: (e1.photos || []).length, keys: Object.keys((e1.photos || [{}])[0]) });
  R(await page.locator('[data-testid^="sch-photo-count-"]:visible').count() >= 1 && /写真 2 枚/.test(await page.locator('[data-testid^="sch-photo-count-"]:visible').first().innerText()), '② 一覧の行に「写真 2 枚」');
  await openDetail(page, '写真つきの見本の予定');
  const det = await page.evaluate(() => { const d = document.querySelector('[data-testid="sch-evd-photos"]'); const n = document.querySelector('[data-testid="sch-evd-note"]'); return d ? { imgs: d.querySelectorAll('img').length, loaded: [...d.querySelectorAll('img')].every(i => i.naturalWidth > 0), afterNote: !!n && (n.compareDocumentPosition(d) & 4) > 0, w: Math.round(d.querySelector('img').getBoundingClientRect().width) } : null; });
  R(!!det && det.imgs === 2 && det.loaded && det.afterNote && det.w >= 100, '② 予定を開くと メモの下に写真 2 枚(絵が読めている)', det);
  await page.locator('[data-testid="sch-evd-photos"] img').first().click(); await page.waitForTimeout(700);
  R(await vis(page, 'tsu-img-view') === 1, '② 写真を押すと 大きく開く(写真を見る画面)'); await page.locator('[data-testid="tsu-img-view"] [data-act="close"]').click().catch(() => {}); await page.waitForTimeout(300);
  R(await vis(page, 'tsu-img-view') === 0 && await vis(page, 'sch-evd-photos') === 1, '② 閉じると 予定の小窓に戻る');
  await nav(page, 'schedule'); e1 = (await evs(page)).find(e => e.title === '写真つきの見本の予定');
  R(!!e1 && (e1.photos || []).length === 2, '② 読み込み直しても 写真は残る');
  // ③ 編集で外す
  await openDetail(page, '写真つきの見本の予定'); await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/cal_detail.png' : '/dev/null' }).catch(() => {}); await page.locator('button:visible', { hasText: /^編集$/ }).last().click(); await page.waitForTimeout(600);
  R(await page.locator('[data-testid="sch-photos"] img').count() === 2, '③ 編集を開くと 付けてある写真が出る');
  await page.getByTestId('sch-photo-del-1').click(); await page.getByTestId('sch-photo-del-0').click(); await page.waitForTimeout(200); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  e1 = (await evs(page)).find(e => e.title === '写真つきの見本の予定');
  R(!!e1 && !('photos' in e1), '③ 全部外して保存すると 写真を持たない予定に戻る', e1 && Object.keys(e1).filter(k => k === 'photos'));
  // 写真の無い予定・タスク
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(400); await page.getByLabel('タイトル').fill('写真なしの見本'); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1000);
  const e2 = (await evs(page)).find(e => e.title === '写真なしの見本'); R(!!e2 && !('photos' in e2), '③ 写真を付けない予定は 今までどおり(photos を持たない)');
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(400); await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(300); await page.getByLabel('やること').fill('写真つきのタスク'); await page.getByTestId('sch-photo-add').setInputFiles([F(1)]); await page.waitForTimeout(1200); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1000);
  const e3 = (await evs(page)).find(e => e.title === '写真つきのタスク'); R(!!e3 && e3.kind === 'task' && (e3.photos || []).length === 1, '③ タスクにも写真を付けられる');
  // 動画は付かない
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(400); const n0 = dl.length; await page.getByTestId('sch-photo-add').setInputFiles([{ name: 'a.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x') }]); await page.waitForTimeout(600);
  R(await page.locator('[data-testid="sch-photos"] img').count() === 0 && dl.length > n0, '③ 動画は付かない(知らせが出る)');
  await ctx.close(); }

// ④ スマホ
{ const { ctx, page } = await mk(390, 844, true);
  await nav(page, 'schedule'); const add = page.getByTestId('sch-add'); await add.first().click(); await page.waitForTimeout(600);
  if (!(await vis(page, 'sch-photos'))) { await page.locator('button:visible', { hasText: /^予定$/ }).first().click().catch(() => {}); await page.waitForTimeout(500); }
  await page.getByTestId('sch-photo-add').setInputFiles([F(0), F(1), F(2), F(3)]); await page.waitForTimeout(2000);
  const g = await page.evaluate(() => { const c = document.querySelector('[data-testid="sch-photos"]'); const r = c.getBoundingClientRect(); const imgs = [...c.querySelectorAll('img')].map(i => i.getBoundingClientRect()); return { right: Math.round(r.right), vw: window.innerWidth, sx: document.documentElement.scrollWidth, n: imgs.length, inside: imgs.every(b => b.left >= r.left - 1 && b.right <= r.right + 1) }; });
  R(g.n === 4 && g.inside && g.right <= g.vw && g.sx <= g.vw, '④ スマホ: 4 枚付けても 幅に収まる', g);
  await page.getByTestId('sch-photo-del-3').click(); await page.waitForTimeout(300);
  const hb = await page.getByTestId('sch-photo-add-btn').boundingBox(); R(!!hb && hb.height >= 44, '④ スマホ:「写真を足す」は 44px', hb && Math.round(hb.height));
  await ctx.close(); }
await b.close(); console.log(`\n${ok} OK / ${ng} NG`); process.exit(ng ? 1 : 0);
