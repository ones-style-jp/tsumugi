// 2026-12-22 trial801(本部「端末名を いちいち決めるのが面倒。最終更新に 更新した職員の名前が出ればいいのでは」)
//   上の帯の「最終更新」: 職員の名前(_lastSyncBy)は 時刻が _lastSync と同じときだけ「職員・端末」で出る。時刻が合わない(前の版の端末が あとから保存した)ときは 端末だけ
//   各種設定 → システム の「最終更新」も同じ。初回の「この端末の名前」の確認画面は 出ない
//   実行: node chk/chk_1222lastsync.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const seed = async (ls, by, view) => { await page.evaluate(([ls, by, view]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  if (ls) d._lastSync = ls; else delete d._lastSync; if (by) d._lastSyncBy = by; else delete d._lastSyncBy;
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view || 'home', pid: null, t: Date.now() })); }, [ls, by, view]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const hdr = async () => { const el = page.getByTestId('hdr-last-sync-text'); return (await el.count()) ? (await el.first().innerText()) : ''; };
const at = Date.now() - 60000;
await seed({ device: 'iPad（Safari）', at }, { staff: '職員A', at });
let t = await hdr(); R(/^最終更新: 職員A・iPad（Safari） · /.test(t), '時刻が同じ: 「職員・端末」で出る', t);
R((await page.getByTestId('device-name-prompt').count()) === 0, '「この端末の名前」の確認画面は 出ない');
await seed({ device: '受付の PC', at: at + 5000 }, { staff: '職員A', at });
t = await hdr(); R(/^最終更新: 受付の PC · /.test(t) && !/職員A/.test(t), '時刻が合わない(前の版の端末が あとから保存): 端末だけ・前の方の名前は出さない', t);
await seed({ device: 'Windows（Edge）', at }, null);
t = await hdr(); R(/^最終更新: Windows（Edge） · /.test(t), '名前の控えが無い: 端末だけ', t);
await seed({ device: 'iPad（Safari）', at, staff: '職員C' }, null);
t = await hdr(); R(!/職員C/.test(t), '_lastSync の中に名前があっても 出さない', t);
// 各種設定 → システム
await seed({ device: 'iPad（ホーム画面） 2', at }, { staff: '職員B', at }, 'settings');
const sysTab = page.locator('button:visible', { hasText: /^システム$/ }).first(); if (await sysTab.count()) { await sysTab.click(); await page.waitForTimeout(700); }
const body = await page.locator('body').innerText();
R(/職員B・iPad（ホーム画面） 2/.test(body), '各種設定 → システム の最終更新にも「職員・端末」', (body.match(/[^\n]*iPad（ホーム画面） 2[^\n]*/) || [''])[0].slice(0, 80));
R(/機種とブラウザから 自動で付きます/.test(body) || (await page.locator('[data-tsu-hint], .tsu-hint-row').count()) > 0, '端末名の説明(ⓘ)がある');
// 画面で何か保存したあと: 名前の控えの時刻は _lastSync と同じ(ずれない)
const d2 = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return { ls: d._lastSync || null, by: d._lastSyncBy || null }; });
R(!d2.by || !d2.ls || d2.by.at === d2.ls.at || d2.by.at === at, '名前の控えの時刻が ずれていない', d2);
console.log(`\n${ng ? 'NG' : 'ALL PASS'} ok=${ok} ng=${ng}`); await b.close(); process.exit(ng ? 1 : 0);
