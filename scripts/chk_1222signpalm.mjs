// 2026-12-22 trial799(本部が 利用者さんに書いてもらって):
//   A どの端末も「署名だけの画面」で書く(iPad・PC も)。書く枠と 上のボタンのほかは 反応しない(送る・選択・長押し・ダブルタップを止める)
//   B 手のひらの見分け: ペンのあとの指は線にしない / 書いているあいだの 2 つ目の触れは線にしない / 先に置いた手があっても書ける / 広い触れ・置いただけの触れは線にしない
//   C ボタンは上・書いているあいだと 書き終えて 0.4 秒は 受け付けない / 「一筆戻す」「書き直す」
//   実行: node chk/chk_1222signpalm.mjs --port 4175 [--out <スクショの置き場>/]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const OUT = (() => { const i = process.argv.indexOf('--out'); return i >= 0 ? process.argv[i + 1] : ''; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, ...(phone ? { isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const nav = async (page, view, pid) => { await page.evaluate(([v, pid]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })); }, [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const pidOf = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).patients || []).find(x => x.status === '利用中').id);
const signs = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).planSigns || []));
// 署名の画面まで行く(計画書を 1 つ作って保存 → 署名をもらう → ここを押して 署名を書く)
const toFull = async (page) => { const pid = await pidOf(page); await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900); await page.locator('textarea:visible').first().fill('署名の画面の検査の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400); await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(500); };
// 枠の中の点(割合)→ 画面の座標
const geo = (page) => page.evaluate(() => { const c = document.querySelector('[data-testid="sign-full-pad"]').getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height, rot: document.querySelector('[data-testid="sign-full"]').getAttribute('data-rot') }; });
// 枠に ポインターの出来事を送る(type: pen / touch / mouse・id・幅)
const pe = (page, kind, o) => page.evaluate(([kind, o]) => { const c = document.querySelector('[data-testid="sign-full-pad"]'); const b = c.getBoundingClientRect();
  const ev = new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: o.id, pointerType: o.type, isPrimary: o.id === 1, clientX: b.left + b.width * o.fx, clientY: b.top + b.height * o.fy, width: o.w || 1, height: o.h || 1, pressure: kind === 'pointerup' ? 0 : 0.5, buttons: kind === 'pointerup' ? 0 : 1 }); c.dispatchEvent(ev); }, [kind, o]);
const stroke = async (page, o, pts, hold) => { await pe(page, 'pointerdown', { ...o, fx: pts[0][0], fy: pts[0][1] }); for (const q of pts.slice(1)) { await pe(page, 'pointermove', { ...o, fx: q[0], fy: q[1] }); } if (hold) await page.waitForTimeout(hold); await pe(page, 'pointerup', { ...o, fx: pts[pts.length - 1][0], fy: pts[pts.length - 1][1] }); };
// 画面の線の数(「これで決める」を押して 保存される道すじの M の数で数える代わりに、ボタンの状態と 画面の中の数で見る)
const strokesN = (page) => page.evaluate(() => { const cv = document.querySelector('[data-testid="sign-full-pad"]'); const fk = Object.keys(cv).find(k => k.startsWith('__reactFiber')); let f = cv[fk]; while (f) { let h = f.memoizedState; let i = 0; while (h && i < 3) { const v = h.memoizedState; if (i === 2 && v && Array.isArray(v.current)) return v.current.length; h = h.next; i++; } f = f.return; } return -1; });
const dis = (page, id) => page.getByTestId(id).isDisabled();

// ===== A 署名だけの画面(iPad・PC・スマホ) =====
for (const [tag, vw, vh, ph] of [['iPad 横', 1180, 820, false], ['iPad 縦', 820, 1180, false], ['PC', 1366, 768, false], ['スマホ 縦', 390, 844, true]]) {
  const { ctx, page } = await mk(vw, vh, ph); await toFull(page);
  const g = await page.evaluate(() => { const f = document.querySelector('[data-testid="sign-full"]'); const fb = f.getBoundingClientRect(); const c = document.querySelector('[data-testid="sign-full-pad"]').getBoundingClientRect(); const cs = getComputedStyle(f);
    const bs = ['undo', 'clear', 'cancel', 'done'].map(k => { const r = document.querySelector(`[data-testid="sign-full-${k}"]`).getBoundingClientRect(); return { k, l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), m: Math.round(Math.min(r.width, r.height)) }; });
    return { rot: f.getAttribute('data-rot'), full: Math.round(fb.left) === 0 && Math.round(fb.top) === 0 && Math.round(fb.width) === window.innerWidth && Math.round(fb.height) === window.innerHeight, pad: [c.left, c.top, c.width, c.height].map(Math.round), vw: window.innerWidth, vh: window.innerHeight, ta: cs.touchAction, us: cs.userSelect || cs.webkitUserSelect, bs, bodyOv: document.body.style.overflow }; });
  R(g.full && g.rot === (ph ? '1' : '0'), `A ${tag}: 署名だけの画面が 画面いっぱいに開く(スマホを縦に持っているときだけ 90 度回す)`, { rot: g.rot, pad: g.pad });
  R(g.ta === 'none' && g.us === 'none' && g.bodyOv === 'hidden', `A ${tag}: 画面ごと 送る・拡大・選択を止めている`, { ta: g.ta, us: g.us });
  R(g.bs.every(x => x.l >= 0 && x.t >= 0 && x.r <= g.vw && x.b <= g.vh && x.m >= 44), `A ${tag}: 一筆戻す・書き直す・やめる・これで決める が画面の中・44px`, g.bs.map(x => x.k + ':' + x.m));
  // ボタンは 書く枠より「手前」(書く向きで上)= 手のひらが当たりにくい
  const above = g.rot === '1' ? g.bs.every(x => x.l >= g.pad[0] + g.pad[2] - 2) : g.bs.every(x => x.b <= g.pad[1] + 2);
  R(above, `A ${tag}: ボタンは 書く枠の上(手のひらが当たりにくい側)`);
  const long = Math.max(g.pad[2], g.pad[3]); R(long >= Math.max(g.vw, g.vh) * (ph ? 0.78 : 0.6) && g.pad[0] >= 0 && g.pad[1] >= 0 && g.pad[0] + g.pad[2] <= g.vw && g.pad[1] + g.pad[3] <= g.vh, `A ${tag}: 書く枠は大きく 画面の中に収まる`, { long });
  // 枠の外を押しても 何も起きない(小窓のボタンが下にあっても 反応しない・画面も動かない)
  const before = await page.evaluate(() => ({ y: window.scrollY, modal: !!document.querySelector('[data-testid="plan-sign-modal"]'), full: !!document.querySelector('[data-testid="sign-full"]') }));
  const outPt = g.rot === '1' ? [g.pad[0] / 2 + 1, g.vh / 2] : [g.vw / 2, Math.min(g.vh - 6, g.pad[1] + g.pad[3] + (g.vh - g.pad[1] - g.pad[3]) / 2)];
  await page.mouse.click(outPt[0], outPt[1]); await page.mouse.dblclick(outPt[0], outPt[1]); await page.mouse.wheel(0, 400); await page.waitForTimeout(200);
  const prevented = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); const r = {}; for (const k of ['touchstart', 'touchmove', 'touchend', 'dblclick', 'contextmenu', 'selectstart', 'wheel']) { const ev = new Event(k, { bubbles: true, cancelable: true }); el.dispatchEvent(ev); r[k] = ev.defaultPrevented; } return { r, inFull: !!el.closest('[data-testid="sign-full"]') }; }, outPt);
  const after = await page.evaluate(() => ({ y: window.scrollY, modal: !!document.querySelector('[data-testid="plan-sign-modal"]'), full: !!document.querySelector('[data-testid="sign-full"]'), sel: String(window.getSelection()) }));
  R(prevented.inFull && Object.values(prevented.r).every(Boolean), `A ${tag}: 枠の外の 触れ・ダブルタップ・長押しの小窓・選択・送り を止める`, prevented.r);
  R(after.full && after.modal && after.y === before.y && after.sel === '' && await strokesN(page) === 0, `A ${tag}: 枠の外を押しても 何も起きない(画面も動かない・選択もされない・線も入らない)`);
  // 枠の中でも 長押しの小窓・選択は出さない
  const inPrev = await page.evaluate(() => { const el = document.querySelector('[data-testid="sign-full-pad"]'); const r = {}; for (const k of ['touchstart', 'touchend', 'dblclick', 'contextmenu', 'selectstart']) { const ev = new Event(k, { bubbles: true, cancelable: true }); el.dispatchEvent(ev); r[k] = ev.defaultPrevented; } return r; });
  R(Object.values(inPrev).every(Boolean), `A ${tag}: 枠の中の 早い 2 画(ダブルタップ)・長押しでも 選択・小窓にならない`, inPrev);
  // ボタンの上では 押すことを止めない(押せる)
  const btnPrev = await page.evaluate(() => { const el = document.querySelector('[data-testid="sign-full-cancel"]'); const ev = new Event('touchend', { bubbles: true, cancelable: true }); el.dispatchEvent(ev); return ev.defaultPrevented; });
  R(btnPrev === false, `A ${tag}: ボタンは 押せる(止めない)`);
  if (OUT) await page.screenshot({ path: OUT + 'sign_' + tag.replace(/\s/g, '') + '.png' });
  await ctx.close(); }

// ===== B 手のひらの見分け / C 一筆戻す・ボタンの受け付け =====
{ const { ctx, page } = await mk(1180, 820, false); await toFull(page);
  const PEN = { id: 11, type: 'pen', w: 1, h: 1 }, FIN = { id: 21, type: 'touch', w: 40, h: 44 }, FIN2 = { id: 22, type: 'touch', w: 42, h: 40 }, PALM = { id: 31, type: 'touch', w: 130, h: 90 };
  // 1) 指で 2 画 → 一筆戻す → 1 画
  await stroke(page, FIN, [[.1, .3], [.2, .6], [.3, .3]]); await stroke(page, FIN, [[.35, .3], [.45, .6]]);
  R(await strokesN(page) === 2 && !(await dis(page, 'sign-full-undo')), 'C 指で 2 画 書ける');
  await page.getByTestId('sign-full-undo').click(); await page.waitForTimeout(100);
  R(await strokesN(page) === 2, 'C 書き終えてすぐ(0.4 秒のあいだ)は ボタンを受け付けない(手のひらで押されない)');
  await page.waitForTimeout(500); await page.getByTestId('sign-full-undo').click(); await page.waitForTimeout(100);
  R(await strokesN(page) === 1, 'C 「一筆戻す」で 最後の 1 画だけ消える');
  await page.getByTestId('sign-full-undo').click(); await page.waitForTimeout(100);
  R(await strokesN(page) === 0 && await dis(page, 'sign-full-undo') && await dis(page, 'sign-full-done'), 'C もう 1 回で 空に(決められない)');
  // 2) 書いているあいだは ボタンを受け付けない
  await pe(page, 'pointerdown', { ...FIN, fx: .1, fy: .3 }); await pe(page, 'pointermove', { ...FIN, fx: .3, fy: .5 });
  await page.getByTestId('sign-full-cancel').evaluate(el => el.click()); await page.waitForTimeout(100);
  R(await page.getByTestId('sign-full').count() === 1, 'C 書いているあいだに「やめる」に触れても 閉じない');
  // 3) 書いているあいだの 2 つ目の触れ(手のひら・別の指)は 線にしない
  await stroke(page, FIN2, [[.7, .8], [.75, .85]]); await stroke(page, PALM, [[.8, .9], [.85, .9]]);
  await pe(page, 'pointermove', { ...FIN, fx: .5, fy: .3 }); await pe(page, 'pointerup', { ...FIN, fx: .5, fy: .3 });
  R(await strokesN(page) === 1, 'B 書いているあいだの 2 つ目の触れ・手のひらは 線にならない', await strokesN(page));
  // 4) 広い触れ(手のひら)だけ → 線にしない
  await stroke(page, PALM, [[.6, .7], [.7, .75], [.8, .7]]);
  R(await strokesN(page) === 1, 'B 広い触れ(手のひら)は 線にならない');
  // 5) 置いただけ(動かないまま長く)→ 点にしない / 短い点は残る
  await stroke(page, FIN2, [[.6, .2]], 950);
  R(await strokesN(page) === 1, 'B 動かないまま長く触れただけ(手を置いた)は 点にならない');
  await stroke(page, FIN2, [[.62, .22]]);
  R(await strokesN(page) === 2, 'B 短い点(濁点など)は 残る');
  // 6) 先に置いた手(動かない触れ)があっても あとの指で書ける
  await pe(page, 'pointerdown', { ...FIN2, fx: .9, fy: .9 }); await page.waitForTimeout(250);
  await stroke(page, FIN, [[.2, .7], [.3, .8], [.4, .7]]);
  await pe(page, 'pointerup', { ...FIN2, fx: .9, fy: .9 });
  R(await strokesN(page) === 3, 'B 先に手を置いていても あとの指で書ける(置いた手は 線にならない)', await strokesN(page));
  // 7) ペンが来たら それまでの 指・手のひらの線は捨てる。ペンのあとの 指は 線にしない
  await stroke(page, PEN, [[.1, .2], [.3, .5], [.5, .2]]);
  R(await strokesN(page) === 1, 'B ペンで書き始めたら それまでに入った 指・手のひらの線は消える(ペンの 1 画だけ)', await strokesN(page));
  await stroke(page, FIN, [[.6, .6], [.7, .7]]); await stroke(page, PALM, [[.8, .8], [.9, .8]]);
  R(await strokesN(page) === 1, 'B ペンのあとの 指・手のひらは 線にならない');
  await stroke(page, PEN, [[.55, .2], [.6, .5]]); await stroke(page, PEN, [[.65, .2], [.7, .5]]);
  R(await strokesN(page) === 3, 'B ペンは 続けて書ける(早い 2 画も 2 画として入る)');
  // 8) ペンで書いているあいだに 手のひらが触れて 離れても ペンの線は続く
  await pe(page, 'pointerdown', { ...PEN, fx: .75, fy: .2 }); await pe(page, 'pointermove', { ...PEN, fx: .8, fy: .4 });
  await stroke(page, PALM, [[.9, .9], [.92, .9]]); await stroke(page, FIN2, [[.85, .85], [.9, .8]]);
  await pe(page, 'pointermove', { ...PEN, fx: .85, fy: .2 }); await pe(page, 'pointerup', { ...PEN, fx: .85, fy: .2 });
  R(await strokesN(page) === 4, 'B ペンで書いているあいだに 手が触れても ペンの線は そのまま続く');
  // 9) 書き直す → 空・そのあとは 指でも書ける
  await page.waitForTimeout(500); await page.getByTestId('sign-full-clear').click(); await page.waitForTimeout(100);
  R(await strokesN(page) === 0, 'C 「書き直す」で 全部消える');
  await stroke(page, FIN, [[.1, .3], [.5, .6], [.9, .3]]);
  R(await strokesN(page) === 1, 'C 書き直したあとは 指でも書ける');
  if (OUT) await page.screenshot({ path: OUT + 'sign_written.png' });
  // 10) trial800: 承諾のチェックは 書く方が入れる。入るまで 決められない。書き終えてすぐ(0.4 秒)は チェックも受けない
  R(await dis(page, 'sign-full-done') && (await page.getByTestId('sign-full-agree').getAttribute('data-on')) === '0', 'C 書いても、承諾のチェックが入るまで 決められない');
  await page.getByTestId('sign-full-agree').click(); await page.waitForTimeout(60);
  R((await page.getByTestId('sign-full-agree').getAttribute('data-on')) === '0', 'C 書き終えてすぐは チェックも受けない(手が当たっただけで入らない)');
  await page.waitForTimeout(500); await page.getByTestId('sign-full-agree').click(); await page.waitForTimeout(120);
  R((await page.getByTestId('sign-full-agree').getAttribute('data-on')) === '1' && !(await dis(page, 'sign-full-done')), 'C チェックを入れると 決められる');
  { const ag = await page.getByTestId('sign-full-agree').boundingBox(); const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-testid="sign-full-agree"] > span:last-child')).fontSize));
    R(ag.height >= 44 && fs >= 18, 'C 承諾の行は 大きい字(18px 以上)・押しやすい高さ', { h: ag.height, fs }); }
  await page.getByTestId('sign-full-done').click(); await page.waitForTimeout(400);
  R((await page.getByTestId('sign-told-state').getAttribute('data-on')) === '1' && /チェックを入れました/.test(await page.getByTestId('sign-told-state').innerText()), 'C 小窓に「書く方がチェックを入れました」と出る');
  // 欄の並び: 重ならない・同じ高さ(本部「説明・同意日と説明した職員が重なる・大きさが少し違う」)
  { const g = await page.evaluate(() => { const q = (t) => document.querySelector(`[data-testid="${t}"]`).getBoundingClientRect(); const a = q('sign-who-self'), b = q('sign-who-proxy'), d = q('sign-date'), s = q('sign-staff'); const r = (x) => ({ l: Math.round(x.left), r: Math.round(x.right), t: Math.round(x.top), h: Math.round(x.height) }); return { a: r(a), b: r(b), d: r(d), s: r(s), fs: parseFloat(getComputedStyle(document.querySelector('[data-testid="sign-told-state"]')).fontSize) }; });
    R(g.a.h === 48 && g.b.h === 48 && g.d.h === 48 && g.s.h === 48, 'C 小窓の欄は どれも同じ高さ(48px)', g);
    R(g.b.r <= g.d.l && (g.d.r <= g.s.l || g.d.t !== g.s.t), 'C 説明・同意日の欄は 隣の欄に重ならない', g);
    R(g.fs >= 16, 'C 承諾の文は 16px 以上', g.fs); }
  R(await page.getByTestId('sign-full').count() === 0 && await page.getByTestId('sign-full-preview').count() === 1, 'C 「これで決める」で 小窓に戻り 書いた署名が見える');
  await page.getByTestId('sign-save').click(); await page.waitForTimeout(1500);
  const sg = (await signs(page)).pop();
  R(!!sg && /^M\d+ \d+L/.test(sg.path) && (sg.path.match(/M/g) || []).length === 1, 'C 署名を保存できる(書いた 1 画だけが入る)', sg && sg.path.slice(0, 40));
  await ctx.close(); }
// やめる → 何も入らない
{ const { ctx, page } = await mk(820, 1180, false); await toFull(page);
  await stroke(page, { id: 1, type: 'mouse' }, [[.1, .3], [.5, .6]]); await page.waitForTimeout(500);
  await page.getByTestId('sign-full-cancel').click(); await page.waitForTimeout(300);
  R(await page.getByTestId('sign-full').count() === 0 && await page.getByTestId('sign-full-preview').count() === 0 && await page.getByTestId('sign-save').isDisabled(), 'C 「やめる」で 小窓に戻る(署名は入らない)');
  await ctx.close(); }
await b.close(); console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
