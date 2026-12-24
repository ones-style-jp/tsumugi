// 2026-12-25 trial824: 運動器機能向上計画書(個別サービス計画書の形も)の紙の字の大きさ合わせ
//   紙の高さは 文の長さで変わらない(A4 1 枚・290mm 以下)・長い文は data-fit(小さく)・短い文は data-up(大きく)・同じ行の 3 か月は 同じ大きさ・とても長い文でも 1 枚
//   実行: node chk/chk_1225ukfit.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const A = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
const sheet = async (title, mode) => {
  const t = (n) => (mode === 'short' ? '短い文' : A.repeat(mode === 'huge' ? n * 3 : n));
  await page.evaluate(([title, x]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const p = (d.patients || []).find(p => p.status === '利用中' && /要支援|事業対象/.test(String(p.careLevel || '')));
    d.systemSettings.undoukiSeparate = true;
    const mo = (i) => ({ month: `${i + 1}月`, shortGoal: i === 1 ? '短' : x.sg, content: x.ct, times: ['10', '10', '10'], form: '個別', achieve: '一部', evalText: x.ev });
    d.undoukiRecords = (d.undoukiRecords || []).filter(r => r.patientId !== p.id).concat([{ id: 'uk_fit', patientId: p.id, createdAt: Date.now(), createdDate: '令和8年12月1日', author: '職員A', title: title || undefined,
      detail: x.dt, history: x.hi, ikou: x.ik, longGoal: x.lg, ryui: x.ry, months: [0, 1, 2].map(mo), menu: ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け'] }]);
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'undouki_keikaku', pid: p.id, t: Date.now() })); },
  [title, { dt: t(2), hi: t(5), ik: t(3), lg: t(4), ry: t(3), sg: t(1), ct: t(2), ev: t(2) }]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const html = await page.evaluate(() => { const el = document.getElementById('uk-print-area'); return el ? el.innerHTML : ''; });
  const p2 = await ctx.newPage(); await p2.setContent(`<html><body style="margin:0">${html}</body></html>`);
  const r = await p2.evaluate(() => { const mm = 96 / 25.4; const sh = document.querySelector('.uk-sheet'); sh.style.minHeight = '0';
    const cells = {}; document.querySelectorAll('[data-cap]').forEach(td => { cells[td.getAttribute('data-cap')] = { fit: td.getAttribute('data-fit'), up: td.getAttribute('data-up'), fs: td.style.fontSize, over: td.scrollHeight > td.clientHeight + 1 }; });
    return { h: +(sh.scrollHeight / mm).toFixed(1), cells }; });
  await p2.close(); return r;
};
for (const [title, lb] of [['', '運動器'], ['個別サービス計画書', '個別サービス計画書の形']]) {
  const s = await sheet(title, 'short'); const l = await sheet(title, 'long'); const h = await sheet(title, 'huge');
  R(s.h <= 290 && l.h <= 290 && h.h <= 297 && Math.abs(s.h - l.h) < 0.5, `${lb}: 紙の高さは文の長さで変わらない(短 ${s.h} / 長 ${l.h} / とても長い ${h.h} mm)`);
  const keys = title ? ['detail', 'history', 'ikou', 'longGoal', 'ryui', 'sg0', 'ct0', 'ev0'] : ['detail', 'history', 'longGoal', 'sg0', 'ct0', 'ev0'];
  R(keys.every(k => l.cells[k]) && (title ? true : !l.cells.ikou), `${lb}: 字を合わせる欄の印(data-cap)がある`, Object.keys(l.cells));
  R(keys.every(k => s.cells[k] && s.cells[k].up), `${lb}: 短い文は大きく(data-up)`, keys.filter(k => !(s.cells[k] && s.cells[k].up)));
  R(keys.every(k => h.cells[k].fit) && keys.every(k => !l.cells[k].over), `${lb}: 枠に入りきらない文は小さく(data-fit)・枠からはみ出さない`, keys.filter(k => !h.cells[k].fit || l.cells[k].over).concat(keys.map(k => h.cells[k].fs)));
  R(['sg0', 'sg1', 'sg2'].map(k => s.cells[k].fs).every((v, i, a) => v === a[0]), `${lb}: 同じ行の 3 か月は同じ大きさ(1 か月だけ短くても)`, ['sg0', 'sg1', 'sg2'].map(k => s.cells[k].fs));
  R(keys.every(k => !h.cells[k].over), `${lb}: とても長い文でも枠からはみ出さない`, keys.filter(k => h.cells[k].over));
}
console.log(`ok ${ok} / NG ${ng}`); console.log('DONE');
await b.close(); process.exit(ng ? 1 : 0);
