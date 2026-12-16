// 2026-12-16 trial765(本部「ケアマネの名刺も、表を撮ったら裏も撮るか聞いてほしい」)
//   ケアマネ事業所・担当者の「名刺」に写真 1 枚 → 「裏も撮りますか？」→ ①裏を選ぶ = 1 枚(縦に長い)が足される ②表だけ = 1 枚 ③やめる = 足されない
//   PDF・2 枚まとめては今までどおり(小窓なし)。その他関係者の名刺(部品をまとめた)も同じ小窓が出る
//   実行: node scripts/chk_1216cmcard.mjs [--port 4175]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200))); page.on('dialog', d => d.accept());
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
  d.systemSettings.cmOffices = [{ name: '見本居宅', fax: '03-0000-0002' }]; d.systemSettings.careManagers = [{ office: '見本居宅', name: '例示 一郎', kana: 'レイジ イチロウ', businessCard: [] }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'cmmaster', pid: null, t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
// 写真を作る(表=緑・裏=オレンジ)
const png = async (color, w, h) => Buffer.from((await page.evaluate(([c, w, h]) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, w, h); return cv.toDataURL('image/png').split(',')[1]; }, [color, w, h])), 'base64');
const front = { name: 'front.png', mimeType: 'image/png', buffer: await png('#16a34a', 910, 550) }, back = { name: 'back.png', mimeType: 'image/png', buffer: await png('#f97316', 910, 550) };
const cards = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const c = (d.systemSettings.careManagers || []).find(x => x.name === '例示 一郎'); return (c && c.businessCard) || []; });
const passRot = async () => { for (let i = 0; i < 6; i++) { const ok = page.locator('button:visible', { hasText: /^(この向きで登録|この向きで入れる|すべてこの向きで登録|入れる|OK|決定|このまま入れる)$/ }).first(); if (await ok.count()) { await ok.click().catch(() => {}); await page.waitForTimeout(500); } if (await page.getByTestId('cm-card-side').count()) return true; await page.waitForTimeout(400); } return !!(await page.getByTestId('cm-card-side').count()); };
// ① 表 → 裏
await page.getByTestId('cm-card-file').first().setInputFiles(front); r.askShown = await passRot();
const txt = r.askShown ? await page.getByTestId('cm-card-side').innerText() : ''; r.askText = /裏も撮りますか/.test(txt) && /表だけで登録/.test(txt) && /やめる/.test(txt);
await page.getByTestId('cm-card-back-file').setInputFiles(back); for (let i = 0; i < 10 && (await page.getByTestId('cm-card-side').count()); i++) { const ok = page.locator('button:visible', { hasText: /^(この向きで登録|この向きで入れる|すべてこの向きで登録|入れる|OK|決定|このまま入れる)$/ }).first(); if (await ok.count()) await ok.click().catch(() => {}); await page.waitForTimeout(500); }
let c = await cards(); r.joined = c.length === 1 && await page.evaluate((src) => new Promise(ok => { const im = new Image(); im.onload = () => ok(im.height > im.width); im.onerror = () => ok(false); im.src = src; }), c[0].data || '');
// ② 表だけ
await page.getByTestId('cm-card-file').first().setInputFiles(front); await passRot(); await page.getByTestId('cm-card-side-front').click(); await page.waitForTimeout(800);
c = await cards(); r.frontOnly = c.length === 2 && await page.evaluate((src) => new Promise(ok => { const im = new Image(); im.onload = () => ok(im.width > im.height); im.onerror = () => ok(false); im.src = src; }), c[1].data || '');
// ③ やめる
await page.getByTestId('cm-card-file').first().setInputFiles(front); await passRot(); await page.getByTestId('cm-card-side-cancel').click(); await page.waitForTimeout(600);
r.cancelNoAdd = (await cards()).length === 2 && !(await page.getByTestId('cm-card-side').count());
// ④ 2 枚まとめて = 小窓なしで 2 枚
await page.getByTestId('cm-card-file').first().setInputFiles([front, back]); for (let i = 0; i < 8; i++) { const ok = page.locator('button:visible', { hasText: /^(この向きで登録|この向きで入れる|すべてこの向きで登録|入れる|OK|決定|このまま入れる|すべて入れる)$/ }).first(); if (await ok.count()) await ok.click().catch(() => {}); await page.waitForTimeout(500); }
r.multiNoAsk = (await cards()).length === 4 && !(await page.getByTestId('cm-card-side').count());
console.log(JSON.stringify(r)); const ok = Object.values(r).every(v => v === true); console.log(ok ? 'ALL OK' : 'NG'); await b.close(); process.exit(ok ? 0 : 1);
