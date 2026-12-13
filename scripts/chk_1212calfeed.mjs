// 2026-12-12 trial735: カレンダーを iPhone・Google のカレンダーに出す(各種設定 → システム / カレンダーの上の「スマホに出す」)
//   サーバー(/api/calendar)は にせもので受ける(鍵・権限・文の中身は src/lib/calendarApi.test.js と icsFeed.test.js)
//   A PC・管理者: 出しはじめる → URL・iPhone / Google の行き先・コピー → 作り直す(確かめ) → やめる
//   B 管理者でない方: 出しはじめる / 作り直す / やめる は出ない・入れるボタンは使える
//   C 各種設定 → システム にもある・サーバーが読めないときの知らせ
//   D スマホ: カレンダーの上には出さない・設定の中のボタンは 44px・はみ出さない
//   ★ 2026-12-13 trial744 で形が変わった(本部「色分けに統一」「端末のカレンダーに出す」): はじめから色分けの行(入れ先を選んで「入れる」)・
//     1 つにまとめる入れ方と URL は「ほかの入れ方」の中(この検査は そこを開いてから見る)。E は新しい形に書き直した
//   実行: node chk/chk_1212calfeed.mjs [port]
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

// ===== にせのサーバー(/api/calendar)。押した順と、送った中身を覚える =====
const mock = async (page, st) => { st.calls = []; await page.route('**/api/calendar', async (route) => {
  const b = JSON.parse(route.request().postData() || '{}'); st.calls.push(b); const adm = !!b.member_id;
  const info = { pastDays: 31, aheadDays: 92, maskDays: 14 }; const url = () => `https://feed.invalid/cal/store_demo/${st.key}.ics`;
  if (st.fail) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'カレンダーの設定に失敗しました。少し待ってから、もう一度お試しください' }) });
  if (b.action !== 'status' && !adm) return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: '管理者の方だけが変えられます。スタッフ切替で管理者の方を選んでから、もう一度押してください' }) });
  if (b.action === 'issue') { if (!st.on) { st.on = true; st.key = 'KEY1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'; } }
  if (b.action === 'renew') { st.on = true; st.key = 'KEY2bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'; }
  if (b.action === 'stop') { st.on = false; }
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...info, on: !!st.on, ...(st.on ? { url: url(), at: '2026-12-12T09:00:00.000Z', ...(adm ? { adminUrl: `https://feed.invalid/cal/store_demo/ADM${st.key}/aZGVtb19hZG0.ics` } : {}) } : {}), admin: adm }) });
}); };
const setRec = (page, rec) => page.evaluate((r) => sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(r)), rec);
const ADM = { id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }, STF = { id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' };
const vis = async (page, id) => (await page.getByTestId(id).count()) > 0 && await page.getByTestId(id).first().isVisible();
const more = async (page) => { if (!(await vis(page, 'calfeed-more'))) { await page.getByTestId('calfeed-more-toggle').click(); await page.waitForTimeout(300); } };
const shot = async (page, name) => { if (process.env.TSU_SHOT) { try { await page.screenshot({ path: `${process.env.TSU_SHOT}/${name}.png` }); } catch {} } };

// ===== A PC・管理者: カレンダーの上の「スマホに出す」 =====
{ const { ctx, page, dlg } = await mk({ width: 1366, height: 900 }); const st = { on: false }; await mock(page, st);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await setRec(page, ADM); await go(page, 'schedule'); await setRec(page, ADM);
  ok(await vis(page, 'sch-calfeed-open'), 'A カレンダーの上に「端末に出す」がある' + ((await page.getByTestId('sch-calfeed-open').innerText()).trim() === '端末に出す' ? '' : '(文字が違う)'));
  await page.getByTestId('sch-calfeed-open').click(); await page.waitForTimeout(600);
  ok(await vis(page, 'sch-calfeed-box') && (await page.getByTestId('calfeed-state').innerText()).includes('出していません'), 'A 小窓が開く・はじめは「出していません」');
  ok(await vis(page, 'calfeed-issue') && !(await vis(page, 'calfeed-url')), 'A 管理者には「出しはじめる」・URL はまだ無い');
  await page.getByTestId('calfeed-issue').click(); await page.waitForTimeout(600);
  ok((await page.getByTestId('calfeed-state').innerText()).includes('出しています'), 'A 押すと「出しています」');
  ok(await vis(page, 'calfeed-parts') && !(await vis(page, 'calfeed-more')), 'A はじめから色分けの行が出る・「ほかの入れ方」は閉じている');
  await more(page);
  const u1 = await page.getByTestId('calfeed-url').inputValue();
  ok(u1.startsWith('https:') && u1.includes('/cal/store_demo/KEY1') && u1.endsWith('.ics'), 'A URL が出る');
  const hi = await page.getByTestId('calfeed-ios').getAttribute('href'), hg = await page.getByTestId('calfeed-google').getAttribute('href');
  ok(hi === u1.replace(/^https:/, 'webcal:'), `A 「iPhone・iPad・Mac に入れる」は webcal の行き先 (${(hi || '').slice(0, 24)})` + ((await page.getByTestId('calfeed-ios').innerText()).trim() === 'iPhone・iPad・Mac に入れる' ? '' : '(文字が違う)'));
  ok((hg || '').includes('calendar.google.com/calendar/render?cid=webcal%3A%2F%2F') && decodeURIComponent((hg || '').split('cid=')[1] || '') === hi, 'A 「Google・Android に入れる」は Google カレンダーの行き先(URL は符号にして渡す)' + ((await page.getByTestId('calfeed-google').innerText()).trim() === 'Google・Android に入れる' ? '' : '(文字が違う)'));
  const ct = await page.getByTestId('calfeed-caution').innerText();
  ok(ct.includes('職員のほかには渡さない') && ct.includes('ホーム画面') && ct.includes('14 日間') && ct.includes('メモも'), 'A 気をつける点(渡さない・メモも見える・ロック画面・14 日)が出ている');
  await page.getByTestId('calfeed-copy').click(); await page.waitForTimeout(400);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  ok(clip === u1 && (await page.getByTestId('calfeed-msg').innerText()).includes('コピーしました'), 'A 「URL をコピー」でコピーされる');
  await shot(page, 'calfeed_pc_on');
  await page.getByTestId('calfeed-renew').click(); await page.waitForTimeout(300);
  const at = (await vis(page, 'calfeed-ask')) ? await page.getByTestId('calfeed-ask').innerText() : '';
  ok(at.includes('職員みんな') && at.includes('入れ直し') && at.includes('本当に作り直してよいですか？'), 'A 「URL を作り直す」: かならず画面の中に確かめが出る(みんなに効く・本当に…？)');
  ok(st.calls.length === 2, 'A 確かめが出ているあいだは、まだ作り直していない');
  await page.getByTestId('calfeed-ask-cancel').click(); await page.waitForTimeout(300);
  ok(!(await vis(page, 'calfeed-ask')) && (await page.getByTestId('calfeed-url').inputValue()) === u1 && st.calls.length === 2, 'A 「作り直さない」で閉じる・URL は変わらない');
  await page.getByTestId('calfeed-renew').click(); await page.waitForTimeout(300); await page.getByTestId('calfeed-ask-ok').click(); await page.waitForTimeout(600);
  const u2 = await page.getByTestId('calfeed-url').inputValue();
  ok(u2 !== u1 && /KEY2/.test(u2) && (await page.getByTestId('calfeed-msg').innerText()).includes('作り直しました'), 'A 確かめで「作り直す」を押すと URL が替わる');
  await page.getByTestId('calfeed-stop').click(); await page.waitForTimeout(300);
  const at2 = (await vis(page, 'calfeed-ask')) ? await page.getByTestId('calfeed-ask').innerText() : '';
  ok(at2.includes('本当にやめてよいですか？') && (await page.getByTestId('calfeed-state').innerText()).includes('出しています'), 'A 「出すのをやめる」: 確かめが出る・まだ止まっていない');
  await page.getByTestId('calfeed-ask-cancel').click(); await page.waitForTimeout(300);
  ok((await page.getByTestId('calfeed-state').innerText()).includes('出しています'), 'A 「やめない」で そのまま');
  await page.getByTestId('calfeed-stop').click(); await page.waitForTimeout(300); await page.getByTestId('calfeed-ask-ok').click(); await page.waitForTimeout(600);
  ok((await page.getByTestId('calfeed-state').innerText()).includes('出していません') && !(await vis(page, 'calfeed-url')), 'A 確かめで「出すのをやめる」を押すと止まる');
  ok(dlg.length === 0, 'A ブラウザの確かめ(window.confirm)は使っていない');
  const acts = st.calls.map(c => c.action).join(',');
  ok(acts === 'status,issue,renew,stop' && st.calls.every(c => c.member_id === 'demo_adm'), `A サーバーへは 見る → 出す → 作り直す → やめる の順・管理者の番号つき (${acts})`);
  await page.getByTestId('sch-calfeed-close').click(); await page.waitForTimeout(300);
  ok(!(await vis(page, 'sch-calfeed-box')), 'A × で閉じる');
  await ctx.close(); }

// ===== B PC・管理者でない方 =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); const st = { on: false }; await mock(page, st);
  await setRec(page, STF); await go(page, 'schedule'); await setRec(page, STF);
  await page.getByTestId('sch-calfeed-open').click(); await page.waitForTimeout(600);
  ok(await vis(page, 'calfeed-need-admin') && !(await vis(page, 'calfeed-issue')), 'B 管理者でない方には「出しはじめる」を出さない(管理者の方が… の文)');
  ok(st.calls.length === 1 && !st.calls[0].member_id, 'B 管理者でない方は 番号を送らない');
  await page.getByTestId('sch-calfeed-close').click(); st.on = true; st.key = 'KEY1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  await page.getByTestId('sch-calfeed-open').click(); await page.waitForTimeout(600);
  ok(await vis(page, 'calfeed-part-task-add') && !(await vis(page, 'calfeed-who')), 'B 出している店舗では、職員にも色分けの行(入れる)が出る・「管理者の方の専用」の文は出ない');
  await more(page);
  ok(await vis(page, 'calfeed-ios') && await vis(page, 'calfeed-google') && await vis(page, 'calfeed-copy') && !(await vis(page, 'calfeed-adm')), 'B 「ほかの入れ方」: 職員も 1 つにまとめる入れ方と「URL をコピー」を使える(管理者用は出ない)');
  ok(!(await vis(page, 'calfeed-renew')) && !(await vis(page, 'calfeed-stop')), 'B 管理者でない方には「作り直す」「やめる」を出さない');
  await ctx.close(); }

// ===== C 各種設定 → システム =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); const st = { on: true, key: 'KEY1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }; await mock(page, st);
  await setRec(page, ADM); await go(page, 'settings'); await setRec(page, ADM);
  await page.getByTestId('settings-vtab-system').click(); await page.waitForTimeout(900);
  const card = page.getByTestId('calfeed-card');
  ok((await card.count()) === 1 && (await page.getByText('端末のカレンダーに出す', { exact: true }).count()) >= 1 && (await page.getByText('スマホのカレンダーに出す', { exact: true }).count()) === 0, 'C 各種設定 → システム に「端末のカレンダーに出す」がある(前の名前は無い)');
  if (await card.count()) { await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); }
  ok((await vis(page, 'calfeed-state')) && (await page.getByTestId('calfeed-state').innerText()).includes('出しています') && await vis(page, 'calfeed-renew'), 'C 出している店舗・管理者: 状態と「URL を作り直す」');
  await shot(page, 'calfeed_settings');
  st.fail = true; await go(page, 'settings'); await page.getByTestId('settings-vtab-system').click(); await page.waitForTimeout(900);
  ok(await vis(page, 'calfeed-err') && (await page.getByTestId('calfeed-err').innerText()).includes('失敗しました'), 'C サーバーが読めないときは、その知らせだけを出す');
  await ctx.close(); }

// ===== D スマホ =====
{ const { ctx, page } = await mk(devices['iPhone 13']); const st = { on: true, key: 'KEY1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }; await mock(page, st);
  await setRec(page, STF); await go(page, 'schedule'); await setRec(page, STF);
  ok(!(await vis(page, 'sch-calfeed-open')), 'D スマホ: カレンダーの上には出さない(見出しが狭い)');
  await go(page, 'settings'); await page.waitForTimeout(500);
  await page.locator('[data-testid="settings-tabs"] button', { hasText: 'システム' }).first().click(); // スマホは上の横の帯
  await page.waitForTimeout(900);
  const card = page.getByTestId('calfeed-card'); ok((await card.count()) === 1, 'D スマホ: 各種設定 → システム にある');
  if (await card.count()) { await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await more(page);
    const m = await page.evaluate(() => { const c = document.querySelector('[data-testid="calfeed-card"]'); const hs = ['calfeed-ios', 'calfeed-google', 'calfeed-copy', 'calfeed-target-apple', 'calfeed-target-google', 'calfeed-more-toggle'].map(id => { const e = c.querySelector(`[data-testid="${id}"]`); return e ? Math.round(e.getBoundingClientRect().height) : 0; }); const over = [...c.querySelectorAll('*')].filter(e => { const x = e.getBoundingClientRect(); return x.width > 0 && (x.right > window.innerWidth + 1 || x.left < -1); }).length; return { hs, over, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; });
    ok(m.hs.every(h => h >= 44), `D スマホ: ボタンは 44px 以上 (${m.hs.join(' / ')})`);
    ok(m.over === 0 && m.sw <= m.iw + 1, `D スマホ: 横にはみ出さない (はみ出し ${m.over}・幅 ${m.sw}/${m.iw})`);
    await shot(page, 'calfeed_phone'); }
  await ctx.close(); }

// ===== E 管理者用・色分けの行(trial737 → trial744 の形) =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 }); const st = { on: true, key: 'KEY1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }; await mock(page, st);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.scheduleEvents = [{ id: 'ev_x', date: '2026-12-20', title: '検査の予定', color: '#123456' }]; d.systemSettings.scheduleColorLabels = []; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.removeItem('tsumugiCalAdded'); });
  await setRec(page, ADM); await go(page, 'schedule'); await setRec(page, ADM);
  await page.getByTestId('sch-calfeed-open').click(); await page.waitForTimeout(600);
  ok(await vis(page, 'calfeed-who') && (await page.getByTestId('calfeed-who').innerText()).includes('管理者の方の専用'), 'E 管理者には「管理者の方の専用です」の文が出る');
  ok(!(await vis(page, 'calfeed-split-toggle')) && !(await vis(page, 'calfeed-split-adm')), 'E 「色を分けて入れる」「管理者用で分ける / 全員用で分ける」の切り替えは無い(色分けに統一)');
  const rows = await page.locator('[data-testid="calfeed-parts"] > [data-testid^="calfeed-part-"]').count();
  ok(rows === 8, `E はじめから ラベル 6 つ + タスク + ほかの予定(ラベルに無い色があるとき)の 8 行 (${rows})`);
  await more(page);
  ok(await vis(page, 'calfeed-adm'), 'E 「ほかの入れ方」に 管理者用(1 つにまとめる)の枠');
  const admHref = await page.getByTestId('calfeed-adm-ios').getAttribute('href'); const admUrl = await page.getByTestId('calfeed-adm-url').inputValue(); const u1 = await page.getByTestId('calfeed-url').inputValue();
  ok(admUrl.includes('/cal/store_demo/ADMKEY1') && admUrl.endsWith('/aZGVtb19hZG0.ics') && admHref === admUrl.replace(/^https:/, 'webcal:'), 'E 管理者用の URL と「iPhone・iPad・Mac に入れる」の行き先');
  ok((await page.getByTestId('calfeed-adm').innerText()).includes('ほかの方には渡さないでください') && u1.includes('/cal/store_demo/KEY1') && (await page.getByTestId('calfeed-more').innerText()).includes('全員用（職員に渡す URL'), 'E 管理者用は渡さない・職員に渡すのは全員用 の案内と URL');
  await page.getByTestId('calfeed-target-apple').click(); await page.waitForTimeout(200);
  const p1 = await page.getByTestId('calfeed-part-c3b82f6-add').getAttribute('href');
  ok(p1 === admUrl.replace(/^https:/, 'webcal:').replace(/\.ics$/, '.c3b82f6.ics'), 'E 管理者: 入れ先 iPhone・iPad・Mac → 管理者用の URL の後ろに「.c色」(webcal)');
  ok((await page.getByTestId('calfeed-part-rest-add').getAttribute('href')).endsWith('.rest.ics'), 'E ほかの予定の行');
  await page.getByTestId('calfeed-target-google').click(); await page.waitForTimeout(200);
  const g1 = await page.getByTestId('calfeed-part-task-add').getAttribute('href');
  ok((g1 || '').includes('calendar.google.com/calendar/render?cid=') && decodeURIComponent((g1 || '').split('cid=')[1] || '').endsWith('/aZGVtb19hZG0.task.ics') && (await page.getByTestId('calfeed-part-task-add').getAttribute('target')) === '_blank', 'E 入れ先 Google・Android → タスクの行は Google カレンダーの行き先(新しい画面で開く)');
  await shot(page, 'calfeed_split');
  await ctx.close(); }
{ const { ctx, page } = await mk(devices['iPhone 13']); const st = { on: true, key: 'KEY1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }; await mock(page, st);
  await setRec(page, STF); await go(page, 'settings'); await setRec(page, STF); await page.waitForTimeout(500);
  await page.locator('[data-testid="settings-tabs"] button', { hasText: 'システム' }).first().click(); await page.waitForTimeout(900);
  await page.getByTestId('calfeed-card').scrollIntoViewIfNeeded();
  ok(!(await vis(page, 'calfeed-who')), 'E 管理者でない方には「管理者の方の専用」を出さない');
  ok((await page.getByTestId('calfeed-target-apple').getAttribute('aria-pressed')) === 'true', 'E iPhone では 入れ先のはじめが iPhone・iPad・Mac');
  await more(page); const u1 = await page.getByTestId('calfeed-url').inputValue();
  ok(!(await vis(page, 'calfeed-adm')) && (await page.getByTestId('calfeed-part-c3b82f6-add').getAttribute('href')) === u1.replace(/^https:/, 'webcal:').replace(/\.ics$/, '/c3b82f6.ics'), 'E 管理者でない方: 全員用の URL の後ろに「/c色」が付く・管理者用の枠は無い');
  const m = await page.evaluate(() => { const c = document.querySelector('[data-testid="calfeed-parts"]'); const hs = [...c.querySelectorAll('[data-testid^="calfeed-part-"] a, [data-testid^="calfeed-part-"] button')].map(e => Math.round(e.getBoundingClientRect().height)); const over = [...c.querySelectorAll('*')].filter(e => { const x = e.getBoundingClientRect(); return x.width > 0 && (x.right > window.innerWidth + 1 || x.left < -1); }).length; const one = [...c.querySelectorAll('[data-testid^="calfeed-part-"]')].filter(r => r.tagName === 'DIV').every(r => { const ys = [...r.querySelectorAll('a,button')].map(e => Math.round(e.getBoundingClientRect().top)); return ys.length === 2 && Math.abs(ys[0] - ys[1]) <= 2; }); return { min: Math.min(...hs), n: hs.length, over, one, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; });
  ok(m.one, 'E スマホ: 1 つのラベルの「入れる」「コピー」は 1 行に並ぶ');
  ok(m.min >= 44 && m.over === 0 && m.sw <= m.iw + 1, `E スマホ: 色分けの行は 44px 以上・はみ出さない (最小 ${m.min}・${m.n} 個・はみ出し ${m.over})`);
  await page.getByTestId('calfeed-parts').scrollIntoViewIfNeeded(); await shot(page, 'calfeed_split_phone');
  await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
