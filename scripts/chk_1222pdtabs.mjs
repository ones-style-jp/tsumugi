// 2026-12-22 trial797(本部の 2 点)
//   A 職員の 分析(個人)にも タブ(通所記録・モニタリング・計画書)。ダウンロードの書類は 今までどおり(モニタリングも入る)
//   B 送迎表(iPad): 車の見出しの運転者は 上に小さく「運転」・下に名前を 1 行で(「運転 名字 / 名前」と折り返さない)
//   実行: node chk/chk_1222pdtabs.mjs --port 4175 [--out <スクショの置き場>/]
import { chromium } from 'playwright';
const ESIGN = !process.argv.includes('--noesign'); // 画面での署名を出さない版(安定版)では 署名済みの計画書の枠は出ない
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const OUT = (() => { const i = process.argv.indexOf('--out'); return i >= 0 ? process.argv[i + 1] : ''; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const nav = async (page, view, pid, date) => { await page.evaluate(([v, pid, date]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: date || null, ampm: 'AM', t: Date.now() })); }, [view, pid, date]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const vis = async (page, tid) => (await page.getByTestId(tid).filter({ visible: true }).count());
const D = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const pats = async (page) => ((await D(page)).patients || []).filter(x => x.status === '利用中').map(x => x.id);
const secs = (page) => page.evaluate(() => Object.fromEntries(['sec-basicinfo', 'sec-trend', 'sec-monitoring', 'sec-plans', 'sec-detail'].map(k => { const e = document.getElementById(k); return [k.slice(4), !!e && !!(e.offsetParent || e.getClientRects().length)]; })));
const chips = (page) => page.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.offsetParent && /^(モニタリング|計画書|詳細記録|基本情報|通所)$/.test(x.textContent.trim()) && !x.getAttribute('data-testid')).map(x => x.textContent.trim()));
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: OUT + name }); };

// ===== A 職員の 分析(個人)のタブ =====
{ const { ctx, page } = await mk(1366, 1000, false); const [pid] = await pats(page);
  await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = Date.now(); d.monitoringRecords = [...(d.monitoringRecords || []), { id: 'mon_chk_' + now, patientId: pid, period: '2026年11月', createdAt: now, createdDate: '2026-12-01', summary: '検査のモニタリングの要約', monConfirmedAt: new Date(now).toISOString(), monStatus: 'confirmed', confirmed: true, _savedAt: now }]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, pid);
  // 通所介護計画書を 1 つ作っておく
  await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
  await page.locator('textarea:visible').first().fill('分析のタブの検査の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  const planId = await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const r = (d.tsushoKeikakuRecords || []).filter(x => String(x.patientId) === String(pid)).pop(); return r && r.id; }, pid);
  await nav(page, 'dash_personal', pid); await page.waitForTimeout(800);
  const tabs = await page.locator('[data-testid^="pd-tab-"]:visible').allInnerTexts();
  R(tabs.join('|') === '通所記録|モニタリング|計画書|支援経過表', 'A 分析(個人): タブは 通所記録・モニタリング・計画書・支援経過表(trial798 で 4 つに)', tabs);
  const s1 = await secs(page); const c1 = await chips(page);
  R(s1.basicinfo && s1.trend && s1.detail && !s1.monitoring && !s1.plans, 'A 通所記録のタブ(初め): 記録だけ(モニタリングは出ない)', s1);
  R(c1.includes('詳細記録') && c1.includes('通所') && !c1.includes('モニタリング'), 'A 通所記録の 項目の並びから モニタリングを外した', c1);
  R(await page.locator('.tsu-period-tabs:visible').count() === 1, 'A 通所記録のタブには 期間の選ぶ欄');
  await shot(page, 'a_records.png');
  await page.getByTestId('pd-tab-monitoring').click(); await page.waitForTimeout(900); const s2 = await secs(page);
  R(await vis(page, 'pd-pane-monitoring') === 1 && s2.monitoring && !s2.basicinfo && !s2.trend && !s2.detail, 'A モニタリングのタブ: モニタリングだけ', s2);
  const monTxt = await page.getByTestId('pd-pane-monitoring').innerText();
  R(/モニタリング/.test(monTxt) && /2026年11月|確定済み|まだありません/.test(monTxt), 'A モニタリングのタブに 中身', monTxt.replace(/\n/g, ' / ').slice(0, 80));
  R(await page.locator('.tsu-period-tabs:visible').count() === 0 && await page.locator('.tsu-o-scope:visible').count() === 0 && (await chips(page)).length === 0, 'A モニタリングのタブには 期間の欄・表示内容・項目の並びを出さない');
  R(await page.locator('.tsu-o-dl:visible').count() === 1, 'A ダウンロードのボタンは 残る');
  await shot(page, 'a_monitoring.png');
  await page.getByTestId('pd-tab-plans').click(); await page.waitForTimeout(900);
  R(await vis(page, 'pd-pane-plans') === 1 && await vis(page, 'cm-plans') === (ESIGN ? 1 : 0) && await vis(page, 'cm-plans-note') === (ESIGN ? 1 : 0) && await vis(page, 'pd-plans-made') === 1, 'A 計画書のタブ: 署名済みの計画書(署名を出す版だけ)と つむぎで作った計画書');
  const madeTxt = await page.getByTestId('pd-plans-made').innerText();
  R(planId && await vis(page, `pf-plan-row-${planId}`) === 1 && /通所介護計画書/.test(madeTxt) && !/ファイルを追加/.test(madeTxt), 'A 作った通所介護計画書が 1 行で出る(見出しは書類の名前)', madeTxt.replace(/\n/g, ' / ').slice(0, 90));
  const sx = await page.evaluate(() => ({ sx: document.documentElement.scrollWidth, vw: window.innerWidth })); R(sx.sx <= sx.vw, 'A 横にはみ出さない', sx);
  await shot(page, 'a_plans.png');
  // 利用者を変えても タブはそのまま・通所記録に戻すと グラフが出る
  await page.getByTestId('pd-tab-records').click(); await page.waitForTimeout(900); const s3 = await secs(page);
  R(s3.basicinfo && s3.trend && s3.detail && !s3.monitoring, 'A 通所記録に戻すと 記録が出る', s3);
  // ダウンロード: モニタリングのタブから押しても 書類は今までどおり(モニタリングも 通所も入る)
  await page.getByTestId('pd-tab-monitoring').click(); await page.waitForTimeout(600);
  await page.evaluate(() => { window.__ph = null; window.addEventListener('setPrintHtml', (e) => { window.__ph = (e.detail && e.detail.html) || ''; }); });
  await page.locator('.tsu-o-dl:visible').click(); await page.waitForTimeout(400);
  await page.locator('button:visible', { hasText: 'ダウンロード（PDFを生成）' }).click();
  await page.waitForFunction(() => window.__ph != null, null, { timeout: 90000 }).catch(() => {});
  const ph = await page.evaluate(() => { const h = window.__ph || ''; const t = h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' '); return { len: h.length, mon: /モニタリング/.test(t), kesseki: /欠席一覧/.test(t), ids: ['sec-latest', 'sec-trend', 'sec-kibun', 'sec-vital', 'sec-fitness', 'sec-absence', 'sec-kyushi', 'sec-monitoring'].filter(k => h.includes(`id="${k}"`)) }; });
  R(ph.len > 5000 && ph.mon && ph.kesseki && ['sec-trend', 'sec-vital', 'sec-absence', 'sec-monitoring'].every(k => ph.ids.includes(k)), 'A ダウンロードの書類に モニタリングも 通所の記録も入る(今までどおり)', ph);
  await page.waitForTimeout(1200);
  await page.keyboard.press('Escape').catch(() => {});
  const after = await page.evaluate(() => ({ on: document.querySelector('[data-testid="pd-tab-monitoring"]')?.getAttribute('data-on') }));
  R(after.on === '1', 'A ダウンロードのあとも モニタリングのタブのまま', after);
  // 計画書の行を押すと その計画書が開く
  await nav(page, 'dash_personal', pid); await page.waitForTimeout(600);
  await page.getByTestId('pd-tab-plans').click(); await page.waitForTimeout(700);
  await page.getByTestId(`pf-plan-row-${planId}`).click(); await page.waitForTimeout(1800);
  const opened = await page.evaluate(() => ({ save: !!document.querySelector('[data-testid="tk-save-close"]'), ta: [...document.querySelectorAll('textarea')].some(t => t.offsetParent && /分析のタブの検査の文/.test(t.value)) }));
  R(opened.save && opened.ta, 'A 計画書の行を押すと その計画書の入力の画面が開く', opened);
  await ctx.close(); }

// ===== A2 スマホ: タブが出る・横にはみ出さない =====
{ const { ctx, page } = await mk(390, 844, true); const [pid] = await pats(page);
  await nav(page, 'dash_personal', pid); await page.waitForTimeout(800);
  const g = await page.evaluate(() => { const t = document.querySelector('[data-testid="pd-tabs"]'); const r = t && t.getBoundingClientRect(); const bs = t ? [...t.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height)) : []; return { top: r && Math.round(r.top), bottom: r && Math.round(r.bottom), bs, sx: document.documentElement.scrollWidth, vw: window.innerWidth }; });
  R(g.top != null && g.bs.length === 4 && g.bs.every(h => h >= 40) && g.sx <= g.vw && g.bottom < 260, 'A2 スマホ: タブが出る(押せる高さ 40px 以上・上の段は 260px まで・横にはみ出さない)', g);
  await page.getByTestId('pd-tab-monitoring').click(); await page.waitForTimeout(800);
  R(await vis(page, 'pd-pane-monitoring') === 1, 'A2 スマホ: モニタリングのタブ'); await shot(page, 'a2_phone_mon.png');
  await page.getByTestId('pd-tab-plans').click(); await page.waitForTimeout(800);
  const g2 = await page.evaluate(() => ({ sx: document.documentElement.scrollWidth, vw: window.innerWidth }));
  R(await vis(page, 'pd-pane-plans') === 1 && g2.sx <= g2.vw, 'A2 スマホ: 計画書のタブ(横にはみ出さない)', g2); await shot(page, 'a2_phone_plans.png');
  await ctx.close(); }

// ===== B 送迎表(iPad): 運転 / 名前 =====
for (const [vw, vh, lbl] of [[1024, 768, 'iPad 横'], [820, 1180, 'iPad 縦'], [1366, 900, 'PC']]) {
  const { ctx, page } = await mk(vw, vh, false);
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const dow = t.getDay(); const mon = new Date(t); mon.setDate(t.getDate() - ((dow + 6) % 7)); const iso = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 3);
    act.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const cars = ((d.diarySettings || {}).cars || []); const carId = cars[0]?.id || 'car1';
    d.transportPlans = d.transportPlans || {};
    d.transportPlans[`${iso}_AM`] = { cars: { [carId]: act.map((p, i) => ({ pid: p.id, t: `8:${10 + i * 10}`, mark: false })) }, walkers: [], others: [], un: [], driver: { [carId]: '検査用 運転太郎' }, _savedAt: Date.now() - 60000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); return { iso, carId }; });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
  const d = await page.evaluate((S) => { const el = document.querySelector(`[data-testid="tp-driver-txt-${S.iso}-AM-${S.carId}"]`); if (!el) return null; const lb = el.querySelector('[data-testid="tp-driver-lbl"]'); const nm = lb && lb.nextElementSibling; if (!lb || !nm) return { txt: el.innerText };
    const a = lb.getBoundingClientRect(), n = nm.getBoundingClientRect(), r = el.getBoundingClientRect(); const inner = nm.firstElementChild.getBoundingClientRect(); const head = el.closest('button').getBoundingClientRect(); const navi = document.querySelector(`[data-testid="tp-navi-${S.iso}-AM-${S.carId}"]`);
    return { txt: el.innerText, lblBottom: Math.round(a.bottom), nameTop: Math.round(n.top), nameH: Math.round(n.height), left: Math.round(a.left) === Math.round(n.left), fit: inner.right <= n.right + 1, innerW: Math.round(inner.width), headH: Math.round(head.height), navi: !!navi, r: Math.round(r.right), nl: navi ? Math.round(navi.getBoundingClientRect().left) : 99999 }; }, S);
  R(d && /^運転\n検査用 運転太郎$/.test((d.txt || '').trim()), `B ${lbl}: 「運転」改行「名前」の形`, d && d.txt);
  R(d && d.lblBottom <= d.nameTop + 1 && d.left && d.nameH <= 20 && d.fit && d.innerW > 20, `B ${lbl}: 名前は「運転」の下に 1 行で 欠けずに入る`, d);
  R(d && d.headH <= 36 && d.r <= d.nl, `B ${lbl}: 車の見出しの高さ 36px まで・ナビのボタンに重ならない`, d && { headH: d.headH, r: d.r, nl: d.nl });
  await shot(page, `b_tp_${vw}.png`);
  await ctx.close(); }

await b.close();
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
