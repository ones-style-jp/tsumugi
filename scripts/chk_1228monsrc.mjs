// 2026-12-28 trial837(本部「月の途中で作ると 残り 1 回あっても『4回中3回』になる」「AI が参考にするものを チェックで・店舗ごとに・
//   計画書のアドオンが無ければ 自動で対象外に」「送迎表のナビは 言葉か印の どちらかだけ」「時間の赤枠で 数字が見切れる」)
//   AI は /api/ai-draft を差し替えて、渡す文と 保存される文を確かめる(本物の AI は呼ばない)。時計は 2026-12-24(木・この方の利用日。まだ記録なし)。
//   A 月の途中の回数: きょうの分(まだ来ていない)を数えない・予定の回数と並べない・返ってきた「○回のうち○回」は直して保存
//   B 材料(初め): 計画書の目標・特記・体調・血圧・運動 が渡る／画面に「AIの材料」
//   C 計画書の機能が無い店舗: 目標は渡らない・「評価困難としない」の指示・各種設定で 押せない
//   D 各種設定 → モニタリング で 特記と血圧を外す → 保存される・渡す文から消える(体調と運動は残る)・戻すと 元どおり
//   E 送迎表: ナビのボタンは 言葉だけ(印なし)・時間の赤枠の欄は 中の広さが ふつうの欄と同じで 数字が欠けない
//   実行: node chk/chk_1228monsrc.mjs 4175   (--dump で渡す文を表示)
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175'; const DUMP = process.argv.includes('--dump');
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-24T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  sent.push(JSON.parse(route.request().postData() || '{}'));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ s1: { sel: '実施できた', text: '12月24日までの予定8回のうち7回ご利用いただきました。' }, goal: { sel: '概ね達成', text: '今月は4回中3回のご利用でしたが、下肢の筋力の運動を続けられました。' }, s2: { sel: '', text: '検査の文3。' }, s3: { sel: '変化なし', text: '検査の文4。' }, s4: { sel: '', text: '検査の文5。' }, check: [] }) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = (opt) => page.evaluate((opt) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== '2026年12月');
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[12]/.test(String((h && (h.date || h)) || '')));
  const A = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate)[0]; if (!A) return null;
  A.scheduleAmPm = ['', '', 'AM', '', 'AM', '', '']; A.scheduleHistory = []; A.scheduleChangeHistory = []; A.pauseHistory = []; A.startDate = '2025-01-01'; delete A.endDate;
  d.systemSettings.exerciseItems = [{ id: 'u1', name: '①ﾊﾞｲｸ', type: 'text', defaultUnit: '分' }, { id: 'u2', name: '②ﾚｯｸﾞP', type: 'text', defaultUnit: 'kg' }];
  d.systemSettings.exerciseItemsHistory = []; d.systemSettings.individualExerciseItems = [];
  const ad = { ...(d.systemSettings.addons || {}) }; ['tsusho_keikaku', 'kinou_keikaku', 'kasan_kinou2', 'kasan_kagaku', 'kasan_adl'].forEach(k => { delete ad[k]; });
  if (opt.plan) ad.tsusho_keikaku = true; d.systemSettings.addons = ad;
  if (opt.sources) d.systemSettings.monAiSources = opt.sources; else delete d.systemSettings.monAiSources;
  if (d.systemSettings.fitnessCycle) d.systemSettings.fitnessCycle = { ...d.systemSettings.fitnessCycle, disabled: false };
  d.ticketRecords = (d.ticketRecords || []).filter(t => t.patientId !== A.id); d.fitnessRecords = (d.fitnessRecords || []).filter(t => t.patientId !== A.id);
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) delete d.monthlyShifts[k][A.id]; });
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => t.patientId !== A.id); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => t.patientId !== A.id);
  d.tsushoKeikakuRecords.push({ id: 'chk_monsrc_plan', patientId: A.id, createdDate: '令和8年10月1日', createdAt: Date.now() - 86400000 * 80, shortGoal: '検査の短期目標（玄関の段差を一人で上がる）', longGoal: '検査の長期目標（近所へ買い物に行く）' });
  let n = 0; const mk = (m, day, more) => ({ id: 'chk_monsrc_' + (n++), patientId: A.id, date: `${m}月${day}日`, year: Y, status: '出席', bpUpSt: '118', bpDnSt: '72', plSt: '76', temp: '36.4', kibunArrival: 'good', exercises: { u1: '5分', u2: '20kg' }, ...(more || {}) });
  d.ticketRecords.push(mk(11, 17), mk(12, 1), mk(12, 3, { tokki: '検査の特記（歩行が安定）' }), mk(12, 8, { kibunArrivalReason: '検査の体調の理由（よく眠れた）' }), mk(12, 10), mk(12, 15), mk(12, 17), mk(12, 22));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { name: A.name, id: A.id };
}, opt || {});
const open = async (view) => { await page.evaluate((view) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym: '2026-12', filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view || 'monitoring', pid: null, t: Date.now() })); }, view || null);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ai = async (nm) => { const row = page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first(); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(200);
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3000);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptOf = (x) => String((((x || {}).messages || [])[0] || {}).content || '');
const line = (t, re) => (t.split('\n').find(l => re.test(l)) || '');
const sheetOf = (id) => page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rec = (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月'); return rec ? rec.sheet : null; }, [id]);
const ssOf = () => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).systemSettings || {}).monAiSources || null);

{ // A・B
  const info = await seed({ plan: true }); if (!info) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
  await open(); const went = await ai(info.name); const t = promptOf(sent[sent.length - 1]);
  if (DUMP) console.log(t.slice(t.indexOf('利用者:')));
  const use = line(t, /^通所実績:/);
  R(went && sent.length >= 1, 'AI の下書きを呼べた(渡す文を受け取った)', sent.length);
  R(use.startsWith('通所実績: 当月に通所あり。この方の当月の予定は、まだ3回残っている。このため、文には利用の回数・お休みの回数を書かない') && !/[0-9]回ご利用/.test(use) /* trial843: 予定が残っている方には 数字を渡さない */, 'A1 通所実績の行: 予定が残っている(きょうの分も まだ)→ 回数を渡さない', use.slice(0, 110));
  R(!/通所実績: [^\n]*予定\d+回（基本利用日/.test(t) && !/12月24日までの予定\d+回のうち/.test(t), 'A2 渡す文に「予定○回のうち」が無い');
  R(/当月の予定がまだ残っています/.test(t) && /「○日までに」「○日時点で」「これまでのところ」とも書かない/.test(t) && /「休まず」「予定どおり」「月を通して」/.test(t), 'A3 月の途中の決まり(回数を書かない・月が終わったような言い方をしない)');
  const sh = await sheetOf(info.id);
  R(!!sh && sh.s1.text === 'ご利用いただきました。', 'A4 返ってきた「12月24日までの予定8回のうち7回ご利用」は 回数を外して保存(trial843)', sh && sh.s1.text);
  R(!!sh && sh.goal.text === '今月は下肢の筋力の運動を続けられました。', 'A5 「4回中3回のご利用でしたが、」も外れる', sh && sh.goal.text);
  R(/計画の目標（通所介護計画・個別機能訓練計画）:\n【通所介護計画】短期: 検査の短期目標/.test(t), 'B1 計画書の目標が渡る');
  R(/特記（当月の記録[^\n]*:\n・12月3日: 検査の特記（歩行が安定）/.test(t), 'B2 特記が渡る');
  R(/バイタル: 当月は、事業所の基準（上155以上\/下90以上、上100未満）に当たる日も、普段と大きく違う日もありませんでした/.test(t) /* ★ trial841: 基準に当たる日が無い月は 平均を渡さない */ && /血圧118/.test(t) && /体調の聞き取り（/.test(t) && /通所時: おおむね「/.test(t) /* trial843: 予定が残っている方は 回数なし */ && /検査の体調の理由（よく眠れた）/.test(t) && /取り組んだ運動メニュー: /.test(t), 'B3 血圧・体調・運動が渡る');
  R(/・12月1日 出席: 血圧118\/72、脈拍76、体温36.4℃、体調 通所時/.test(t), 'B4 日ごとの記録に 数値と体調', line(t, /^・12月1日 出席/).slice(0, 60));
  const now = await page.locator('[data-testid="mon-src-now"]').first().innerText().catch(() => '');
  R(/AIの材料：通所の回数とお休み・計画書の目標・特記・支援経過表・フェイスシートの既往歴・体調と その理由・血圧・脈拍・体温・運動・体力測定/.test(now) && !/使わない/.test(now), 'B5 画面に「AIの材料」(初めは 全部)', now.slice(0, 90));
}
{ // C 計画書の機能が無い店舗
  const info = await seed({ plan: false }); const n0 = sent.length;
  await open(); await ai(info.name); const t = promptOf(sent[sent.length - 1]);
  R(sent.length > n0 && !/計画の目標（通所介護計画/.test(t) && !/検査の短期目標/.test(t), 'C1 計画書の機能が無い店舗: 目標は渡らない(計画書が残っていても)');
  R(/目標が無いこと・記録が少ないことを理由に「評価困難」としない/.test(t) && /「計画」「目標」という言葉は使わない/.test(t) && !/計画の目標に対して、当月どこまで進んだか/.test(t), 'C2 「目標が無いことを理由に 評価困難としない」の指示(trial840 で 指示を組み直し)');
  const now = await page.locator('[data-testid="mon-src-now"]').first().innerText().catch(() => '');
  R(/（使わない：計画書の目標）/.test(now), 'C3 画面に「使わない：計画書の目標」', now.slice(0, 110));
  await open('settings'); await page.locator('button:visible', { hasText: /^モニタリング/ }).first().click(); await page.waitForTimeout(700);
  const cb = page.locator('[data-testid="mon-src-plan"]');
  R(await cb.count() === 1 && await cb.isDisabled() && !(await cb.isChecked()) && /計画書の機能を使っていない店舗のため、対象外です/.test(await page.locator('[data-testid="mon-src-row-plan"]').innerText()), 'C4 各種設定: 計画書の目標は 押せない(理由つき)');
}
{ // D 各種設定で外す
  const info = await seed({ plan: true });
  await open('settings'); await page.locator('button:visible', { hasText: /^モニタリング/ }).first().click(); await page.waitForTimeout(700);
  const n = await page.locator('[data-testid^="mon-src-"][type="checkbox"]').count();
  R(n === 8 /* ★ trial842: フェイスシートの既往歴 を足した */ && await page.locator('[data-testid="mon-src-face"]').isChecked() && await page.locator('[data-testid="mon-src-plan"]').isChecked() && await page.locator('[data-testid="mon-src-plan"]').isEnabled(), 'D1 各種設定 → モニタリング に 7 つのチェック(初めは 全部入り・計画書の機能がある店舗は 押せる)', n);
  await page.locator('[data-testid="mon-src-tokki"]').uncheck(); await page.waitForTimeout(600); await page.locator('[data-testid="mon-src-vital"]').uncheck(); await page.waitForTimeout(900);
  const sv = await ssOf();
  R(JSON.stringify(sv) === JSON.stringify({ tokki: false, vital: false }), 'D2 外すと その場で保存(外したものだけ)', sv);
  const n0 = sent.length; await open(); await ai(info.name); const t = promptOf(sent[sent.length - 1]);
  if (DUMP) console.log(t.slice(t.indexOf('利用者:')));
  R(sent.length > n0 && !/特記（当月の記録/.test(t) && !/検査の特記/.test(t), 'D3 特記を外す → 渡す文に 特記が無い');
  R(!/バイタル\(参考/.test(t) && !/バイタル: 当月は/.test(t) && !/脈拍: 平均/.test(t) && !/血圧118/.test(t), 'D4 血圧・脈拍・体温を外す → 平均も 日ごとの数値も無い', line(t, /^・12月1日 出席/).slice(0, 60));
  R(/体調の聞き取り（/.test(t) && /・12月1日 出席: 体調 通所時/.test(t) && /取り組んだ運動メニュー: /.test(t) && /計画の目標（通所介護計画/.test(t), 'D5 外していない材料(体調・運動・計画書の目標)は 残る');
  const now = await page.locator('[data-testid="mon-src-now"]').first().innerText().catch(() => '');
  R(/（使わない：特記・血圧・脈拍・体温）/.test(now), 'D6 画面に「使わない：特記・血圧・脈拍・体温」', now.slice(0, 120));
  await open('settings'); await page.locator('button:visible', { hasText: /^モニタリング/ }).first().click(); await page.waitForTimeout(700);
  R(!(await page.locator('[data-testid="mon-src-tokki"]').isChecked()) && !(await page.locator('[data-testid="mon-src-vital"]').isChecked()) && await page.locator('[data-testid="mon-src-sp"]').isChecked(), 'D7 開き直しても 外したまま');
  await page.locator('[data-testid="mon-src-tokki"]').check(); await page.waitForTimeout(600); await page.locator('[data-testid="mon-src-vital"]').check(); await page.waitForTimeout(900);
  const sv2 = await ssOf(); R(JSON.stringify(sv2) === '{}', 'D8 戻すと 空(全部使う)', sv2);
}
{ // E 送迎表
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate).slice(0, 3);
    ps.forEach(p => { p.scheduleAmPm = ['', 'AM', 'AM', 'AM', 'AM', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.transportPlans = d.transportPlans || {}; d.transportPlans['2026-12-24_AM'] = { cars: { car1: [{ pid: ps[0].id, t: '8:30', mark: false }, { pid: ps[1].id, t: '8:40', mark: false }], car2: [{ pid: ps[2].id, t: '8:45', mark: false }] }, walkers: [], others: [], un: [], memo: '', driver: { car1: '', car2: '' }, _savedAt: Date.now() };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  await open('transport'); await page.waitForTimeout(800);
  const navi = page.locator('[data-testid^="tp-navi-"]');
  const nN = await navi.count(); const bad = await navi.evaluateAll(els => els.filter(el => el.querySelector('svg') || el.textContent.trim() !== 'ナビ').length);
  R(nN > 0 && bad === 0, 'E1 送迎表の「ナビ」は 言葉だけ(印なし)', { n: nN, bad });
  const times = page.locator('input[data-testid^="tp-time-"]'); const nT = await times.count();
  const m = await times.evaluateAll(els => { const one = (el, red) => { const had = el.classList.contains('tsu-tp-redbox'); const keep = el.className;
      if (red && !had) el.className = keep.replace('border border-slate-300', 'border border-red-600 text-slate-800 tsu-tp-redbox'); const v0 = el.value; el.value = '13:05';
      const cs = getComputedStyle(el); const r = { cw: el.clientWidth, sw: el.scrollWidth, bl: cs.borderLeftWidth, pl: cs.paddingLeft, sh: cs.boxShadow }; el.value = v0; el.className = keep; return r; };
    const el = els.find(e => /^\d{1,2}:\d{2}$/.test(e.value)) || els[0]; if (!el) return null; return { plain: one(el, false), red: one(el, true) }; });
  R(nT > 0 && !!m && m.red.cw === m.plain.cw && m.red.bl === '1px' && m.red.pl === '0px' && /inset/.test(m.red.sh) && m.red.sw <= m.red.cw, 'E2 時間の赤枠: 欄の中の広さが ふつうの欄と同じ(線 1px + 内側の影)・「13:05」が欠けない', m);
}
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
