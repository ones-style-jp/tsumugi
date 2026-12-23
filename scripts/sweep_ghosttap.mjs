// 2026-12-23(本部「ほかでも 小窓で後ろが反応するところがないか 調べて」)
//   タブレットの大きさ + タッチで、主な画面のボタンを 1 つずつ押し、小窓が開いたら 閉じる / 決める ボタンを押して、
//   「小窓が消えたあとのタップ(click)が 後ろの画面に届いたか」を数える(見回り用。見本データだけ・実データには触らない)
//   実行: node chk/sweep_ghosttap.mjs --port 4175 [--views record,diary] [--max 60]
import { chromium } from 'playwright';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const PORT = arg('--port', '4175'); const MAX = +arg('--max', '60');
const VIEWS = arg('--views', 'home,record,diary,transport,ticket,master,settings,cmmaster,dash_personal,dashboard,fitness,class_roster,jisseki,absence_fax,general_fax,family_admin,emergency').split(',');
const w = (ms) => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1024, height: 768 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, acceptDownloads: false }); const page = await ctx.newPage();
page.on('dialog', d => d.accept().catch(() => {})); const perr = []; page.on('pageerror', e => perr.push(e.message.slice(0, 160)));
ctx.on('page', p => { if (p !== page) p.close().catch(() => {}); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(700);
const SKIP = /印刷|ダウンロード|PDF|ログアウト|FAX を送|送信する|Excel|CSV|取り込|全画面|更新|共有|ナビ|地図|カメラ|撮影|写真を|ファイルを選/;
const install = () => page.evaluate(() => { if (window.__gt) return; window.__gt = { leaks: [], tap: null };
  const layerOf = (el) => { let n = el && el.nodeType === 1 ? el : (el && el.parentElement); while (n && n !== document.body && n !== document.documentElement) { if (n.parentNode === document.body && n.id !== 'root') return n; try { if (getComputedStyle(n).position === 'fixed' && n.getAttribute('data-testid') !== 'app-sidebar' && !n.classList.contains('tsu-tabbar')) return n; } catch {} n = n.parentElement; } return null; };
  const desc = (el) => { if (!el) return ''; const t = el.closest && el.closest('[data-testid]'); return `${el.tagName}${t ? '#' + t.dataset.testid : ''}:${String(el.innerText || el.value || '').replace(/\s+/g, ' ').slice(0, 24)}`; };
  window.__gtLayerOf = layerOf;
  window.addEventListener('pointerdown', (e) => { const L = layerOf(e.target); window.__gt.tap = { L, from: desc(e.target), layer: L ? desc(L).slice(0, 60) : '', x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener('click', (e) => { const t = window.__gt.tap; if (!t || !t.L) return; if (e.detail === 0 && !e.clientX && !e.clientY) return; const gone = !t.L.isConnected || t.L.offsetParent === null && getComputedStyle(t.L).display === 'none'; if (!gone) return; if (t.L.contains(e.target)) return; const L2 = layerOf(e.target);
    window.__gt.leaks.push({ from: t.from, layer: t.layer, to: desc(e.target), toLayer: L2 ? desc(L2).slice(0, 40) : '(後ろの画面)', reached: null }); const ix = window.__gt.leaks.length - 1; const mark = () => { window.__gt.leaks[ix].reached = true; }; document.body.addEventListener('click', mark, { once: true }); setTimeout(() => { document.body.removeEventListener('click', mark); if (window.__gt.leaks[ix].reached === null) window.__gt.leaks[ix].reached = false; }, 0); }, true); });
let guardN = 0; // 全体の守り(lib/ghostTap.js)が click を止めた回数(ふつうの操作では 0 のはず)
const go = async (view) => { guardN += await page.evaluate(() => window.__tsuGhostN || 0).catch(() => 0); await page.evaluate((v) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, ampm: 'AM', t: Date.now() })); }, view); await page.reload({ waitUntil: 'networkidle' }); await w(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 300 }).catch(() => {}); await install(); };
const layers = () => page.evaluate(() => [...document.querySelectorAll('body > *:not(#root):not(script):not(style)'), ...document.querySelectorAll('#root [role="dialog"]')].filter(el => { const r = el.getBoundingClientRect(); const fx = el.querySelector && (getComputedStyle(el).position === 'fixed' || [...el.children].some(c => getComputedStyle(c).position === 'fixed')); return (r.width > 40 && r.height > 40) || fx; }).filter(el => el.getAttribute('data-testid') !== 'tsu-kb-close' && el.getAttribute('data-testid') !== 'tsu-edge-band').length);
const tapXY = async (x, y) => { await page.touchscreen.tap(x, y); };
const out = []; let tested = 0, popups = 0;
for (const view of VIEWS) {
  await go(view); const base = await layers();
  const sel = '#root button:visible, #root [role="button"]:visible';
  const n = Math.min(MAX, await page.locator(sel).count()); let vp = 0;
  for (let i = 0; i < n; i++) {
    if (await layers() !== base) { await go(view); }
    const bt = page.locator(sel).nth(i); if (!(await bt.count())) break;
    const info = await bt.evaluate(el => ({ t: String(el.innerText || el.getAttribute('aria-label') || el.title || '').replace(/\s+/g, ' ').slice(0, 30), side: !!el.closest('[data-testid="app-sidebar"], .tsu-tabbar'), dis: el.disabled })).catch(() => null);
    if (!info || info.side || info.dis || SKIP.test(info.t)) continue;
    await bt.scrollIntoViewIfNeeded({ timeout: 800 }).catch(() => {}); const bb = await bt.boundingBox().catch(() => null); if (!bb || bb.y < 0 || bb.y > 760) continue;
    await page.evaluate(() => { window.__gt && (window.__gt.leaks = []); }).catch(() => {});
    await tapXY(bb.x + bb.width / 2, bb.y + bb.height / 2); await w(450); tested++;
    await install().catch(() => {});
    let lk = await page.evaluate(() => window.__gt ? window.__gt.leaks.splice(0) : []).catch(() => []);
    lk.forEach(l => out.push({ view, step: `開く: ${info.t}`, ...l }));
    if (await layers().catch(() => base) > base) { popups++; vp++;
      // 小窓の中の 閉じる / 決める を 押す(上の小窓から)
      for (const re of [/^(✕|×|X|x)$/, /閉じる/, /キャンセル|やめる|中止/, /^(決定|OK|はい|適用|選ぶ|完了)$/, /^戻る$/]) {
        const c = await page.evaluate((src) => { const re = new RegExp(src); const ls = [...document.querySelectorAll('body > *:not(#root)'), ...document.querySelectorAll('#root [role="dialog"]')]; for (let k = ls.length - 1; k >= 0; k--) { const bs = [...ls[k].querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent !== null && re.test(String(b.innerText || b.getAttribute('aria-label') || '').trim())); if (bs.length) { const r = bs[0].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, t: String(bs[0].innerText || bs[0].getAttribute('aria-label') || '').trim().slice(0, 12) }; } } return null; }, re.source).catch(() => null);
        if (!c) continue;
        await tapXY(c.x, c.y); await w(500); await install().catch(() => {});
        lk = await page.evaluate(() => window.__gt ? window.__gt.leaks.splice(0) : []).catch(() => []);
        lk.forEach(l => out.push({ view, step: `${info.t} →「${c.t}」`, ...l }));
        if (await layers().catch(() => base) <= base) break; }
    }
    const still = await page.evaluate((v) => { try { return JSON.parse(sessionStorage.getItem('tsumugi_resume_view') || '{}').view; } catch { return ''; } }, view).catch(() => '');
    if (still && still !== view) await go(view);
  }
  console.log(`${view}: ボタン ${n} / 小窓 ${vp}`);
}
console.log(`\n押したボタン ${tested}・開いた小窓 ${popups}・後ろに届いたタップ ${out.length}(うち 画面まで届いた ${out.filter(o => o.reached).length})`);
guardN += await page.evaluate(() => window.__tsuGhostN || 0).catch(() => 0); console.log(`全体の守りが止めた回数 ${guardN}`);
out.forEach(o => console.log('  LEAK', JSON.stringify(o)));
if (perr.length) console.log('pageerror', [...new Set(perr)].slice(0, 5));
await b.close(); process.exit(out.filter(o => o.reached).length ? 1 : 0);
