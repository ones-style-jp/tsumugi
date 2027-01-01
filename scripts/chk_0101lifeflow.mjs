// chk_0101lifeflow.mjs — LIFE 提出(CSV)の通し確認: 架空の利用者を「画面の操作だけ」で入れて 4 様式 + 利用者情報の CSV を突き合わせる
//   使い方: cd <buildenv> && node chk/chk_0101lifeflow.mjs 4175   (見本ビルド・ログイン不要・全部架空のデータ)
//   用意として localStorage に直接入れるのは「店舗の設定」と「利用者マスタの基本」だけ。評価はすべて画面の操作で入れる。
import { chromium } from 'playwright'; import fs from 'fs'; import path from 'path';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const OUT = process.env.LF_OUT || path.join(process.cwd(), 'chk', 'out_0101lifeflow'); fs.mkdirSync(OUT, { recursive: true });
const PID = 5, PID2 = 7; // 例示 昭(要介護2) / 標本 豊(要介護2・一括評価だけで入れる方)
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', acceptDownloads: true }); const page = await ctx.newPage();
const dialogs = []; page.on('dialog', d => { dialogs.push(d.message()); d.accept().catch(() => {}); }); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
let dlBucket = null; page.on('download', async d => { try { const name = d.suggestedFilename(); const p = path.join(OUT, `${dlBucket ? dlBucket.tag : 'x'}__${name}`); await d.saveAs(p); if (dlBucket) dlBucket.files.push({ name, text: fs.readFileSync(p, 'utf8') }); } catch (e) { console.log('DLERR', e.message); } });
const collect = async (tag, fn, wait = 6500) => { dlBucket = { tag, files: [] }; const bk = dlBucket; await fn(); await page.waitForTimeout(wait); dlBucket = null; return bk.files; };
let OK = 0, NG = 0; const ngs = [];
const ok = (cond, label, detail = '') => { if (cond) { OK++; } else { NG++; ngs.push(`${label}${detail ? ' … ' + detail : ''}`); console.log('  NG', label, detail); } return cond; };
const note = (...a) => console.log('  ・', ...a);
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const pickStaff = async () => { if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); } };
const go = async (view, pid = null) => { await page.evaluate(({ view, pid }) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date: null, ampm: 'AM', t: Date.now() })); }, { view, pid });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await pickStaff(); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3') || 'null'));
const parseCsv = (text) => { const rows = []; let row = [], cur = '', q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; } if (cur !== '' || row.length) { row.push(cur); rows.push(row); } return rows; };
const csvObj = (text, insured) => { const rows = parseCsv(text); const type = rows[0][0]; const cols = rows[1]; const recs = rows.slice(2).map(r => Object.fromEntries(cols.map((c, i) => [c, r[i]]))); const rec = insured ? recs.find(r => r.insured_no === insured) : recs[0]; return { type, cols, recs, rec, typeRowLen: rows[0].length, widths: rows.slice(2).map(r => r.length) }; };
const BAD = /undefined|NaN|\[object|^true$|^false$|null/;
const cmp = (tag, rec, exp) => { if (!ok(!!rec, `${tag}: CSV に行がある`)) return; for (const k of Object.keys(rec)) { const e = (k in exp) ? exp[k] : ''; ok(rec[k] === e, `${tag}.${k}`, `期待「${e}」実際「${rec[k]}」`); ok(!BAD.test(rec[k]), `${tag}.${k} に undefined/NaN/true/false 等が無い`, rec[k]); } for (const k of Object.keys(exp)) ok(k in rec, `${tag}: 列 ${k} がある`); };

// ---------- 用意(設定と利用者マスタの基本だけ) ----------
await page.evaluate(({ PID, PID2 }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kasan_kinou2: true, kasan_kagaku: true, kasan_adl: true, kinou_keikaku: true, tsusho_keikaku: true };
  d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), officeNumber: '1399999999', serviceCode: '78', insurerNo: '131086', lifeDefaultJob: '柔道整復師' };
  const set = (id, no) => { const p = d.patients.find(x => x.id === id); p.insuranceNo = no; p.careLevelFrom = '2026-04-01'; p.careLevelTo = '2027-03-31'; p.personalFile = p.personalFile || {}; p.personalFile.faceSheet = { ...(p.personalFile.faceSheet || {}), adlLevel: 'J2', dementiaLevel: 'Ⅱa' }; };
  set(PID, '0000900001'); set(PID2, '0000900002'); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, { PID, PID2 });
const P0 = (await data()).patients.find(p => p.id === PID);
console.log(`対象: ${P0.name}(${P0.kana}) ${P0.gender} ${P0.birthDate} ${P0.careLevel} 利用開始 ${P0.startDate}`);
const selByLabel = async (label, value) => { const s = page.locator(`xpath=//span[normalize-space(text())="${label}"]/following-sibling::select`).first(); await s.selectOption(value); };
const dateFill = async (label, v) => { const el = page.getByTestId(`kk-date-${label}`); await el.fill(v); await el.press('Tab'); await page.waitForTimeout(150); };

// ---------- 1) 生活機能チェック(様式3-2)を個別の画面から ----------
console.log('\n[1] 生活機能チェック(様式3-2)');
const SK = { kikyo: { '寝返り': '自立', '起き上がり': '見守り', '座位保持': '一部介助', '立ち上がり': '全介助', '立位保持': '自立' },
  adl: { '食事': '自立', '移乗': '見守り', '整容': '見守り', 'トイレ動作': '一部介助', '入浴': '全介助', '歩行': '見守り', '階段昇降': '一部介助', '更衣': '自立', '排便管理': '全介助', '排尿管理': '見守り' },
  iadl: { '調理': '全介助', '掃除': '一部介助', '洗濯': '見守り', '買い物': '一部介助', '交通機関の利用': '全介助', '服薬管理': '見守り', '金銭管理': '自立', '電話の使用': '自立' },
  shinshin: { '麻痺': 'なし', '関節拘縮': '軽度', '筋力低下': '中等度', '関節痛': '軽度', 'バランス低下': '重度', '嚥下障害': 'なし', '視力低下': '軽度', '聴力低下': 'なし' } };
await go('seikatsu_kinou', PID);
await page.locator('button:visible', { hasText: '新規作成' }).first().click(); await page.waitForTimeout(600);
await page.locator('select:visible').filter({ has: page.locator('option', { hasText: '（職員を選択）' }) }).first().selectOption({ label: '見本A' });
await page.locator('select:visible').filter({ has: page.locator('option', { hasText: '選択してください' }) }).first().selectOption('理学療法士');
for (const g of Object.keys(SK)) for (const [k, v] of Object.entries(SK[g])) await selByLabel(k, v);
{ const ta = page.locator('textarea:visible'); await ta.nth(0).fill('会話は問題なくできる'); await ta.nth(2).fill('架空の備考'); }
await page.locator('button:visible', { hasText: '保存して閉じる' }).click(); await page.waitForTimeout(900);
{ const d = await data(); const r = (d.seikatsuKinouRecords || []).find(x => x.patientId === PID); ok(!!r, '生活機能チェックが保存された'); if (r) { ok(r.recorderJob === '理学療法士', '記入者の職種が保存', r.recorderJob); ok(JSON.stringify(r.adl) === JSON.stringify(SK.adl), 'ADL 10 項目が保存'); note('作成日', r.recordDate, '記入者', r.recorder, 'draft', r.draft); } }

// ---------- 2) 興味・関心チェック(様式3-1) ----------
console.log('\n[2] 興味・関心チェック(様式3-1)');
await go('kyomi_kanshin', PID);
await page.locator('button:visible', { hasText: '新規作成' }).first().click(); await page.waitForTimeout(600);
{ const cb = page.locator('input[type=checkbox]:visible'); for (const i of [0, 4, 8, 31]) await cb.nth(i).check().catch(() => {}); }
await page.locator('button:visible', { hasText: '保存して閉じる' }).click(); await page.waitForTimeout(900);
ok(((await data()).kyomiKanshinRecords || []).some(x => x.patientId === PID), '興味・関心チェックが保存された');

// ---------- 3) ADL評価 + 科学的介護(個別の編集画面) ----------
console.log('\n[3] ADL評価・科学的介護(個別の編集画面)');
const BI = { eat: 10, transfer: 10, groom: 0, toilet: 5, bath: 0, walk: 10, stairs: 5, dress: 10, stool: 0, urine: 5 };
const BI_OPTS = { eat: [10, 5, 0], transfer: [15, 10, 5, 0], groom: [5, 0], toilet: [10, 5, 0], bath: [5, 0], walk: [15, 10, 5, 0], stairs: [10, 5, 0], dress: [10, 5, 0], stool: [10, 5, 0], urine: [10, 5, 0] };
const rowBtn = async (labelRe, btnText) => { const r = await page.evaluate(({ src, btnText }) => { const re = new RegExp(src); const labs = [...document.querySelectorAll('div')].filter(e => /\bw-4[04]\b/.test(e.className) && re.test((e.textContent || '').trim())); for (const l of labs) { const bt = [...l.parentElement.querySelectorAll('button')].find(x => (x.textContent || '').trim() === btnText); if (bt) { bt.click(); return true; } } return false; }, { src: labelRe, btnText }); if (!r) console.log('  (行が見つからない)', labelRe, btnText); await page.waitForTimeout(60); return r; };
await go('life_hub', PID);
await page.getByTestId('life-new').click(); await page.waitForTimeout(600);
await page.locator('xpath=//label[starts-with(normalize-space(.),"評価者")]/following-sibling::input').first().fill('見本A');
await page.locator('button:visible', { hasText: /^初月$/ }).click();
{ const opts = page.getByTestId('adl-opt'); let off = 0; for (const k of Object.keys(BI_OPTS)) { await opts.nth(off + BI_OPTS[k].indexOf(BI[k])).click(); off += BI_OPTS[k].length; } }
await page.locator('textarea:visible').first().fill('架空の備考(ADL)');
await rowBtn('^評価時点', '利用開始時');
await page.locator('[data-testid=kg-height] input[type=number]').fill('158.5'); await page.locator('[data-testid=kg-weight] input[type=number]').fill('52.3');
const ORAL = { '義歯の使用': 'あり', 'むせ': 'なし', '歯の汚れ': 'あり', '歯肉の腫れ・出血': 'なし', '褥瘡': 'なし' };
for (const [k, v] of Object.entries(ORAL)) await rowBtn('^' + k, v);
await page.locator('button:visible', { hasText: /^アルツハイマー病$/ }).click(); await page.locator('button:visible', { hasText: /^その他$/ }).click();
await page.locator('input[placeholder="その他の病名"]').fill('前頭側頭型認知症');
const DEM = [5, 4, 3, 2, 1, 5, 4];
{ const qs = page.locator('div.border-slate-100.rounded-lg.p-2'); ok(await qs.count() === 7, '生活・認知機能尺度の設問が 7 つ', String(await qs.count())); for (let i = 0; i < 7; i++) await qs.nth(i).locator('button', { hasText: new RegExp(`^${DEM[i]}$`) }).click(); }
await rowBtn('^Vitality Index', '1');
{ const sv = page.locator('.tsu-kk-bar button:visible', { hasText: /^保存/ }).first(); const t = (await sv.textContent()).trim(); ok(t === '保存', '必須残なしで保存できる表示', t); await sv.click(); await page.waitForTimeout(900); }
{ const d = await data(); const r = (d.adlRecords || []).find(x => x.patientId === PID); ok(!!r, 'ADL評価が保存された'); if (r) { note('保存された science =', JSON.stringify(r.science)); note('items =', JSON.stringify(r.items), 'adlMonth =', r.adlMonth, 'total =', r.total); } }
// 画面に入力欄の無い項目(科学的介護): 緊急入院 / 家族 / 退所 / Vitality 2〜5 / DBD13 / ICF ステージング
{ await page.locator('button:visible', { hasText: /^編集$/ }).first().click(); await page.waitForTimeout(500); const t = await page.evaluate(() => document.body.innerText); for (const w of ['緊急入院', 'DBD13', '退所', '同居', '家族等', '起床', '意思疎通']) note(`個別編集に「${w}」の字: ${t.includes(w) ? 'あり' : 'なし'}`); await page.getByTestId('kk-close').first().click(); await page.waitForTimeout(300); }

// ---------- 4) 個別機能訓練計画書(様式3-3) ----------
console.log('\n[4] 個別機能訓練計画書(様式3-3)');
const KK = { honnin: '自宅で"安全に"暮らしたい,\n孫と散歩に行きたい', kazoku: '転ばずに過ごしてほしい', shakai: '週1回 町内会の集まりに参加', kyotaku: '玄関に段差2段,手すりなし', chiryo: '内服で経過観察中', gappei: '高血圧は内服でコントロール良好', ryui: '血圧180以上は中止、休憩をこまめに', ryui2: '血圧180以上は中止\n休憩をこまめに',
  goals: { shortKinou: '下肢筋力の維持・向上', shortKatsudo: '見守りで屋内を安全に歩行できる', shortSanka: '町内の行事に参加できる', longKinou: 'バランス能力の向上', longKatsudo: '杖で屋外を20分歩ける', longSanka: '家族と外食に出かけられる' },
  icf: { shortKinou: ['b730', 'b710', 'b455'], shortKatsudo: ['d450', 'd410', ''], shortSanka: ['d910', '', ''], longKinou: ['b730', '', ''], longKatsudo: ['d4602', 'd465', 'd450'], longSanka: ['d920', 'd710', ''] },
  progs: [ { content: '下肢筋力をつけるためにスクワットを行う', point: '膝の痛みに注意', freq: '週2回', time: '20分', person: null },
           { content: '歩行の安定のために平行棒内で歩行練習を行う', point: 'ふらつきに注意, 近位見守り', freq: '週１回', time: '１５分', person: '理学療法士' },
           { content: '転倒予防のために片脚立ちを行う', point: '手すりを持つ', freq: '2', time: '10', person: '見本A' },
           { content: '関節が固くならないようストレッチを行う', point: '', freq: '週2〜3回', time: '5分×2', person: '看護師' } ],
  jikangai: '自宅で椅子からの立ち座りを1日10回', tokki: '架空の特記事項', henka: '歩行が安定し、ふらつきが減った', kadai: '自宅での運動が定着していない' };
await go('kinou_keikaku', PID);
{ const st = page.getByTestId('kk-flow-start'), bl = page.getByTestId('kk-flow-blank'); if (await bl.count()) await bl.first().click(); else await st.first().click(); await page.waitForTimeout(1200); }
await dateFill('作成日', '2026/12/10'); await dateFill('前回作成日', '2026/9/10'); await dateFill('初回作成日', '2024/6/20');
await dateFill('発症日・受傷日', '2015/3/10'); await dateFill('直近の入院日', '2026/8/5'); await dateFill('直近の退院日', '2026/8/25');
{ const ss = page.locator('select:visible').filter({ has: page.locator('option', { hasText: '（職員を選択）' }) }); await ss.nth(0).selectOption({ label: '見本A' }); await ss.nth(1).selectOption({ label: '見本B' }); }
{ const ta = page.locator('textarea:visible'); ok(await ta.count() === 18, '計画書の文の欄が 18', String(await ta.count()));
  const vals = [KK.honnin, KK.kazoku, KK.shakai, KK.kyotaku, null, KK.chiryo, KK.gappei, KK.ryui, KK.goals.shortKinou, KK.goals.shortKatsudo, KK.goals.shortSanka, KK.goals.longKinou, KK.goals.longKatsudo, KK.goals.longSanka, KK.jikangai, KK.tokki, KK.henka, KK.kadai];
  for (let i = 0; i < vals.length; i++) if (vals[i] != null) await ta.nth(i).fill(vals[i]); }
{ const ta = page.locator('textarea:visible').nth(7); await ta.fill(KK.ryui2); const v = await ta.inputValue(); note('留意事項の欄に 2 行の文を入れたとき 欄に残った値:', JSON.stringify(v)); await ta.fill(KK.ryui); ok((await ta.inputValue()) === KK.ryui, '留意事項(1 行)が欄に入った', await ta.inputValue()); }
// 傷病名コード: 病名の検索を試し、出なければ直接入力
{ const q = page.locator('input[placeholder^="病名を漢字で検索"]'); await q.click(); await q.fill('パーキンソン'); await page.waitForTimeout(1500);
  const hit = page.locator('[data-testid=kk-dz-inline] button:visible, [data-testid=kk-dz-inline] li:visible').filter({ hasText: 'パーキンソン' }).first();
  if (await hit.count()) { await hit.click(); note('傷病名: 検索から選んだ'); } else { await page.locator('input[placeholder="コード直接入力"]').fill('3320002'); note('傷病名: 検索に候補が出ず、コードを直接入力(3320002)'); } await page.waitForTimeout(300); }
// ICF コード(目標の欄のすぐ下の 3 つずつ)
{ const idx = await page.evaluate(() => { const ss = [...document.querySelectorAll('select')].filter(e => e.getBoundingClientRect().width > 0); return ss.map((e, i) => (e.options[0] && e.options[0].text.startsWith('ICF コード')) ? i : -1).filter(i => i >= 0); });
  ok(idx.length === 6, 'ICF コードの欄が 6 組', String(idx.length)); const ss = page.locator('select:visible'); const slots = ['shortKinou', 'shortKatsudo', 'shortSanka', 'longKinou', 'longKatsudo', 'longSanka'];
  for (let s = 0; s < 6; s++) for (let j = 0; j < 3; j++) { const v = KK.icf[slots[s]][j]; if (v) await ss.nth(idx[s] + j).selectOption(v); } }
// 達成度(目標の欄): 短期=達成 / 長期=未達
await page.getByTestId('kk-short-achieve').selectOption('達成');
{ const la = page.locator('select:visible').filter({ has: page.locator('option', { hasText: /^達成度$/ }) }); ok(await la.count() === 2, '達成度の欄が 2 つ', String(await la.count())); await la.nth(1).selectOption('未達'); }
// 訓練プログラム 4 行
for (let i = 0; i < 3; i++) await page.locator('button:visible', { hasText: '＋ 行追加' }).click();
for (let i = 0; i < 4; i++) { const p = KK.progs[i]; await page.locator('input[placeholder^="○○のために"]').nth(i).fill(p.content); await page.locator('input[placeholder^="留意点"]').nth(i).fill(p.point); await page.locator('input[placeholder="週○回"]').nth(i).fill(p.freq); await page.locator('input[placeholder="○分"]').nth(i).fill(p.time); if (p.person) await page.locator('input[placeholder^="主な実施者"]').nth(i).fill(p.person); }
// LIFE 提出用コード: 合併症 / 達成度(短期 = 一部達成) / プログラム 3 のコード = 04 / プログラム 1 の職種 = 柔道整復師
const COMP = ['高血圧症', '糖尿病', '神経疾患'];
for (const c of COMP) await page.locator('label', { hasText: new RegExp(`^${c}$`) }).locator('input[type=checkbox]').check();
{ const au = page.locator('select:visible').filter({ has: page.locator('option', { hasText: '自動（文章から）' }) }); ok(await au.count() === 2, 'LIFE 用の達成度の欄が 2 つ', String(await au.count())); await au.nth(0).selectOption('2'); }
{ const pc = page.locator('select:visible').filter({ has: page.locator('option', { hasText: '内容から自動推定' }) }); const jc = page.locator('select:visible').filter({ has: page.locator('option', { hasText: /^職種コード$/ }) }); ok(await pc.count() === 4 && await jc.count() === 4, 'LIFE 用のプログラムコード・職種の欄が 4 行', `${await pc.count()}/${await jc.count()}`); await pc.nth(2).selectOption('04'); await jc.nth(0).selectOption('110'); }
await page.screenshot({ path: path.join(OUT, 'kk_filled.png'), fullPage: false });
{ const chip = page.getByTestId('kk-need-chip'); note('未入力の印:', (await chip.count()) ? (await chip.textContent()).trim() : 'なし'); }
await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(1200);
let KREC = null;
{ const d = await data(); const rs = (d.kinouKeikakuRecords || []).filter(x => x.patientId === PID); ok(rs.length === 1, '計画書が 1 件保存された', String(rs.length)); KREC = rs[0] || {}; note('createdDate', KREC.createdDate, 'prev', KREC.prevDate, 'first', KREC.firstDate, '発症', KREC.hasshoDate, '入院', KREC.nyuinDate, '退院', KREC.taiinDate, 'draft', KREC.draft); note('life =', JSON.stringify(KREC.life)); note('programs =', JSON.stringify((KREC.programs || []).map(p => [p.content, p.point, p.freqWeek, p.time, p.person]))); note('honninKibou(保存値) =', JSON.stringify(KREC.honninKibou), ' ryuiPoint =', JSON.stringify(KREC.ryuiPoint), ' byomei =', JSON.stringify(KREC.byomei)); note('shortAchieve', KREC.shortAchieve, 'longAchieve', KREC.longAchieve, 'author', KREC.author, 'planner', KREC.programPlanner); }

// ---------- 5) LIFE提出の一覧 ----------
console.log('\n[5] LIFE提出の一覧(提出ダッシュボード)');
const dashOf = async (pid, name) => { const out = {}; const sel = page.locator('select:visible').filter({ has: page.locator('option', { hasText: '（TIFI2024）' }) }).first(); for (const f of ['TIFI2024', 'AINT2024', 'FUNC2024', 'IDUA2024']) { await sel.selectOption(f); await page.waitForTimeout(300); const tr = page.locator('tr', { has: page.getByTestId(`life-sel-${pid}`) }); const tds = await tr.locator('td').allTextContents(); out[f] = { date: tds[2], status: tds[3], note: tds[4] }; } return out; };
await go('life_submit');
const dash1 = await dashOf(PID);
for (const f of Object.keys(dash1)) { console.log(`  ${f}: ${dash1[f].status} / 最新評価日 ${dash1[f].date} / ${dash1[f].note || '(確認事項なし)'}`); ok(/提出可/.test(dash1[f].status), `一覧 ${f} が「提出可」`, `${dash1[f].status} ${dash1[f].note}`); }
const exportSel = async (tag, pid) => { const cb = page.getByTestId(`life-sel-${pid}`); if (!(await cb.isChecked())) await cb.check(); const fl = await collect(tag, async () => { await page.getByTestId('life-export-selected').click(); }); await cb.uncheck(); return fl; };
const files1 = await exportSel('submit1', PID);
note('出たファイル:', files1.map(f => f.name).join(', '));
const exportUser = async (tag) => { const det = page.getByTestId('life-userinfo'); if (!(await det.evaluate(e => e.open))) await det.locator('summary').click(); return collect(tag, async () => { await page.locator('button:visible', { hasText: /^利用者情報CSV出力$/ }).click(); }, 2500); };
const user1 = await exportUser('user1');
note('利用者情報:', user1.map(f => f.name).join(', '));
const byForm = (files, id) => files.find(f => f.name.startsWith(id));

// ---------- 6) CSV の突き合わせ ----------
console.log('\n[6] CSV の突き合わせ');
const COMMON = { care_facility_id: '1399999999', service_code: '78', insurer_no: '131086', insured_no: '0000900001', care_level: '22', impaired_elderly_independence_degree: '3', dementia_elderly_independence_degree: '3', version: '0310' };
const BIC = { barthel_index_meal: '2', barthel_transfer: '2', barthel_index_personal_hygiene_and_adjustment: '0', barthel_index_toilet_activity: '1', barthel_index_bathing: '0', barthel_index_flat_ground_walking: '2', barthel_index_stair_movement: '1', barthel_index_changing_clothes: '2', barthel_index_defecation_manage: '0', barthel_index_urination_manage: '1' };
const flat = (s) => String(s || '').replace(/[\r\n]+/g, '');
const EXP = {
  TIFI2024: { ...COMMON, external_system_management_number: '0000900001202701TIFI2024', facility_outpatient_category: '2', evaluate_date: '20270101', status: '1', ...BIC, height: '158.5', weight: '52.3', bedsore: '0', denture: '1', choke: '0', stains_on_teeth: '1', condition_of_gums: '0',
    diagnosis_of_dementia_01: '1', diagnosis_of_dementia_02: '0', diagnosis_of_dementia_03: '0', diagnosis_of_dementia_other: '1', diagnosis_of_dementia_other_name: '前頭側頭型認知症',
    diagnosis_of_dementia_evaluate_1_1: '5', diagnosis_of_dementia_evaluate_1_2: '4', diagnosis_of_dementia_evaluate_2: '3', diagnosis_of_dementia_evaluate_3: '2', diagnosis_of_dementia_evaluate_4: '1', diagnosis_of_dementia_evaluate_5: '5', diagnosis_of_dementia_evaluate_6: '4', vitality_index_01: '1' },
  AINT2024: { ...COMMON, external_system_management_number: '0000900001202701AINT2024', evaluate_date: '20270101', status: '1', ...BIC, first_month: '1', sixth_month: '0' },
  FUNC2024: { ...COMMON, external_system_management_number: '0000900001202701FUNC2024', trinity_attempt: '0', evaluate_date: '20270101', job_category: '080',
    meal_status: '2', is_meal_assignment: '0', transfer_bed_chair_status: '2', is_transfer_bed_chair_assignment: '1', personal_hygiene_and_adjustment_status: '1', is_personal_hygiene_and_adjustment_assignment: '1', toilet_behavior_status: '1', is_toilet_behavior_assignment: '1', bathe_status: '0', is_bathe_assignment: '1', walking_status: '2', is_walking_assignment: '1', up_stairs_status: '1', is_up_stairs_assignment: '1', dressing_status: '2', is_dressing_assignment: '0', defecation_status: '0', is_defecation_assignment: '1', urination_status: '1', is_urination_assignment: '1',
    cooking_status: '0', is_cooking_assignment: '1', washing_status: '2', is_washing_assignment: '1', cleaning_status: '1', is_cleaning_assignment: '1',
    roll_over_status: '3', is_roll_over_assignment: '0', get_up_status: '2', is_get_up_assignment: '1', sitting_status: '1', is_sitting_assignment: '1', rising_from_chair_status: '0', is_rising_from_chair_assignment: '1', standup_status: '3', is_standup_assignment: '0' },
  IDUA2024: (() => { const e = { ...COMMON, external_system_management_number: '0000900001202612IDUA2024', trinity_attempt: '0', evaluate_date: '20261210', last_date: '20260910', first_date: '20240620',
      user_request: flat(KK.honnin), user_family_request: KK.kazoku, social_participation: KK.shakai, housing_environment: KK.kyotaku, disease_name_code: '__DZ__',
      onset_date_year: '2015', onset_date_month: '03', onset_date_day: '10', latest_admission_date_year: '2026', latest_admission_date_month: '08', latest_admission_date_day: '05', latest_discharge_date_year: '2026', latest_discharge_date_month: '08', latest_discharge_date_day: '25',
      progress: KK.chiryo, implementation_status: flat(KK.ryui), short_goal_achievement: '2', long_goal_achievement: '3',
      program_planner: '見本B', himself_or_family_routine_work: KK.jikangai, functional_training_notice: KK.tokki, functional_training_summary: KK.henka, subject_and_factors: KK.kadai };
    const CK = { cerebrovascular_disease: 0, fracture: 0, pneumonia: 0, congestive_heart_failure: 0, urinary_tract_infection: 0, diabetes: 1, hypertension: 1, osteoporosis: 0, articular_rheumatism: 0, cancer: 0, depression_state: 0, dementia: 0, decubitus: 0, nervous_disease: 1, motor_disorder: 0, respiratory_disease: 0, circulatory_disease: 0, digestive_system_disease: 0, kidney_disease: 0, endocrine_disease: 0, skin_disease: 0, neurological_disease: 0, other: 0 };
    for (const [k, v] of Object.entries(CK)) e[`complications_control_${k}`] = String(v);
    const GP = { shortKinou: 'short_goal_functional_training_mind_and_body_function', shortKatsudo: 'short_goal_functional_training_activity', shortSanka: 'short_goal_functional_training_activity_join', longKinou: 'long_goal_functional_training_mind_and_body_function', longKatsudo: 'long_goal_functional_training_activity', longSanka: 'long_goal_functional_training_activity_join' };
    for (const [s, pfx] of Object.entries(GP)) { for (let j = 0; j < 3; j++) e[`${pfx}${j + 1}`] = KK.icf[s][j]; e[`${pfx}_contents`] = KK.goals[s]; }
    const PR = [['02', '膝の痛みに注意', '2', '20', '110'], ['08', 'ふらつきに注意, 近位見守り', '1', '15', '080'], ['04', '手すりを持つ', '2', '10', ''], ['', '', '2', '5', '040']];
    PR.forEach((p, i) => { const n = String(i + 1).padStart(2, '0'); e[`function_training_content_${n}`] = p[0]; e[`function_training_note_${n}`] = p[1]; e[`function_training_frequency_times_${n}`] = p[2]; e[`function_training_date_${n}`] = p[3]; e[`function_training_personnel_${n}`] = p[4]; });
    return e; })(),
};
const TYPE = { TIFI2024: 'SCIENTIFIC_NURSING_CARE_PROMOTION_2024', AINT2024: 'ADL_MAINTENANCE_ADDITION_2024', FUNC2024: 'LIFE_FUNCTION_CHECK_SHEET_2024', IDUA2024: 'INDIVIDUAL_FUNCTION_TRAINING_PLAN_2024' };
const NCOL = { TIFI2024: 114, AINT2024: 23, FUNC2024: 53, IDUA2024: 103 };
const checkSet = (tag, files, exp, opt = {}) => { const got = {}; for (const id of Object.keys(TYPE)) { const f = byForm(files, id); if (!ok(!!f, `${tag}: ${id} のファイルが出た`)) continue; const c = csvObj(f.text, '0000900001'); got[id] = c;
    ok(c.type === TYPE[id] && c.typeRowLen === 1, `${tag} ${id}: 1 行目 = 様式の種類の名前`, c.type); ok(c.widths.every(w => w === c.cols.length), `${tag} ${id}: データ行の列数 = 列名の数(${c.cols.length})`, c.widths.join(',')); note(`${id}: 列 ${c.cols.length}・データ ${c.recs.length} 行・CRLF ${/\r\n/.test(f.text) ? 'あり' : 'なし'}・BOM ${f.text.charCodeAt(0) === 0xFEFF ? 'あり' : 'なし'}・列数の覚え ${NCOL[id]}`);
    const e = { ...exp[id] }; if (id === 'IDUA2024' && e.disease_name_code === '__DZ__') { e.disease_name_code = String((KREC.life || {}).diseaseCode || '').padStart(7, '0'); }
    cmp(`${tag} ${id}`, c.rec, e); } return got; };
const got1 = checkSet('一覧から', files1, EXP);
// 利用者情報
{ const f = user1[0]; if (ok(!!f, '利用者情報 CSV が出た')) { const c = csvObj(f.text, '0000900001'); ok(c.type === 'SERVICE_USER_INFO', '利用者情報: 1 行目', c.type); note('利用者情報: 行数', c.recs.length, '列数', c.cols.length);
  cmp('利用者情報', c.rec, { care_facility_id: '1399999999', service_code: '78', external_system_management_number: '0000900001', insurer_no: '131086', insured_no: '0000900001', last_name: '例示', first_name: '昭', last_name_kana: 'ﾚｲｼﾞ', first_name_kana: 'ｱｷﾗ', gender: '1', birthday: '19450122', certified_date: '', care_period_start: '20260401', care_period_end: '20270331', care_level: '22', impaired_elderly_independence_degree: '3', dementia_elderly_independence_degree: '3', start_date: '20240615', end_date: '', death_date: '', remarks: '', version: '0310' }); } }

// ---------- 7) 利用者ごとの画面の「まとめて保存」と同じか ----------
console.log('\n[7] 利用者ごとの画面の「この利用者の様式をまとめて保存」');
await go('life_hub', PID);
{ const t = (await page.getByTestId('life-person-bundle').textContent()) || ''; note(t.replace(/\s+/g, ' ').slice(0, 60)); }
const files2 = await collect('person', async () => { await page.getByTestId('life-person-bundle-btn').click(); }, 5500);
for (const id of Object.keys(TYPE)) { const a = byForm(files1, id), b2 = byForm(files2, id); ok(!!a && !!b2 && a.text === b2.text, `利用者ごとの画面の ${id} が 一覧からの CSV と同じ`, b2 ? '' : 'ファイルなし'); }
{ const t = await page.evaluate(() => document.body.innerText); const m = t.match(/要確認（\d+件）[\s\S]{0,300}/g) || []; m.forEach(x => note('利用者ごとの画面の要確認:', x.replace(/\s+/g, ' ').slice(0, 200))); }

// ---------- 8) 再読み込みのあとも同じ CSV ----------
console.log('\n[8] 再読み込みのあと');
await go('life_submit');
const files3 = await exportSel('reload', PID);
for (const id of Object.keys(TYPE)) { const a = byForm(files1, id), b2 = byForm(files3, id); ok(!!a && !!b2 && a.text === b2.text, `再読み込みのあとの ${id} が同じ`); }

// ---------- 9) 入口のゆらぎ: 一括評価(評価・計画を始める)から同じ日の評価を直す ----------
console.log('\n[9] 一括評価から同じ日の評価を直す(義歯 あり→なし / 体重 52.3→53 / 食事 10→5)');
const openBatch = async (pid) => { await go('kinou_patient', pid); await page.getByTestId('kk-start').click(); await page.waitForTimeout(1200); };
const bRow = (label) => page.locator('div.flex.items-center.gap-2.rounded-lg.border.p-2', { has: page.locator('span', { hasText: new RegExp(`^${label}$`) }) });
await openBatch(PID);
{ const t = await page.evaluate(() => document.body.innerText); for (const w of ['対象月区分', '生活・認知機能尺度', 'Vitality', '褥瘡', '測定不可', '記入者の職種']) note(`一括評価の画面に「${w}」: ${t.includes(w) ? 'あり' : 'なし'}`); }
await bRow('義歯の使用').locator('button', { hasText: /^なし$/ }).click();
await page.locator('xpath=//label[normalize-space(.)="体重(kg)"]/following-sibling::input').fill('53');
await bRow('食事').locator('select').selectOption('5');
{ const sv = page.locator('div.fixed.inset-0.z-50 button:visible', { hasText: /^保存/ }).first(); note('保存ボタン:', (await sv.textContent()).trim()); await sv.click(); await page.waitForTimeout(1000); }
{ const d = await data(); const r = (d.adlRecords || []).filter(x => x.patientId === PID); ok(r.length === 1, '一括評価で直しても ADL の記録は 1 件のまま', String(r.length)); const a = r[0] || {}; note('science =', JSON.stringify(a.science)); note('items.eat', a.items && a.items.eat, 'adlMonth', a.adlMonth, 'total(保存値)', a.total, '正しい合計', Object.values(a.items || {}).reduce((s, v) => s + Number(v || 0), 0));
  ok(a.total === Object.values(a.items || {}).reduce((s, v) => s + Number(v || 0), 0), '一括評価で点数を変えたあと 保存された合計(total)が点数の合計と合う', `total=${a.total}`);
  const sk = (d.seikatsuKinouRecords || []).filter(x => x.patientId === PID); ok(sk.length === 1, '生活機能チェックは 1 件のまま', String(sk.length)); note('生活機能チェックの記入者の職種(一括評価の保存のあと):', sk[0] && sk[0].recorderJob); }
await go('life_submit');
const dash2 = await dashOf(PID); for (const f of Object.keys(dash2)) ok(/提出可/.test(dash2[f].status), `一括評価のあと 一覧 ${f} が「提出可」`, `${dash2[f].status} ${dash2[f].note}`);
const files4 = await exportSel('afterbatch', PID);
{ const E2 = JSON.parse(JSON.stringify(EXP)); E2.TIFI2024.denture = '0'; E2.TIFI2024.weight = '53'; E2.TIFI2024.barthel_index_meal = '1'; E2.AINT2024.barthel_index_meal = '1'; checkSet('一括評価のあと', files4, E2); }

// ---------- 10) 一括評価だけで入れた方(別の架空の方)は 4 様式が提出可になるか ----------
console.log('\n[10] 一括評価だけで入れた方(標本 豊)');
await openBatch(PID2);
{ await page.locator('input[placeholder="直接入力もできます"]').first().fill('見本A');
  for (const [lb, pt] of [['食事', 10], ['移乗（ベッド⇔車椅子）', 15], ['整容', 5], ['トイレ動作', 10], ['入浴', 5], ['歩行（平地45m）', 15], ['階段昇降', 10], ['更衣', 10], ['排便コントロール', 10], ['排尿コントロール', 10]]) await bRow(lb.replace(/[（）⇔]/g, '.')).locator('select').selectOption(String(pt));
  await page.locator('xpath=//label[normalize-space(.)="身長(cm)"]/following-sibling::input').fill('160'); await page.locator('xpath=//label[normalize-space(.)="体重(kg)"]/following-sibling::input').fill('55');
  for (const k of ['義歯の使用', '食事中のむせ', '歯の汚れ', '歯肉の腫れ・出血']) await bRow(k).locator('button', { hasText: /^なし$/ }).click();
  await page.locator('label', { hasText: /^その他$/ }).locator('input[type=checkbox]').first().check(); await page.locator('input[placeholder="病名"]').fill('正常圧水頭症');
  const sks = page.locator('div.bg-slate-50.rounded-lg', { has: page.locator('span') }).locator('select'); const n = await sks.count(); for (let i = 0; i < n; i++) { const o = await sks.nth(i).locator('option').allTextContents(); await sks.nth(i).selectOption({ label: o[1] }); }
  const sv = page.locator('div.fixed.inset-0.z-50 button:visible', { hasText: /^保存/ }).first(); note('保存ボタン:', (await sv.textContent()).trim()); await sv.click(); await page.waitForTimeout(1000); }
{ const d = await data(); const a = (d.adlRecords || []).find(x => x.patientId === PID2); ok(!!a, '一括評価だけの方の ADL が保存された'); if (a) note('science =', JSON.stringify(a.science), 'adlMonth =', a.adlMonth, 'total =', a.total); const sk = (d.seikatsuKinouRecords || []).find(x => x.patientId === PID2); if (sk) note('生活機能チェック: recorder =', sk.recorder, 'recorderJob =', sk.recorderJob, 'shinshin =', JSON.stringify(sk.shinshin)); }
await go('life_submit');
const dash3 = await dashOf(PID2); for (const f of Object.keys(dash3)) console.log(`  ${f}: ${dash3[f].status} / ${dash3[f].note || ''}`);
ok(/提出可/.test(dash3.TIFI2024.status), '一括評価だけで 科学的介護推進が「提出可」になる', `${dash3.TIFI2024.status} ${dash3.TIFI2024.note}`);
ok(/提出可/.test(dash3.AINT2024.status), '一括評価だけで ADL維持等が「提出可」になる(対象月区分を選べる)', `${dash3.AINT2024.status} ${dash3.AINT2024.note}`);
ok(/提出可/.test(dash3.FUNC2024.status), '一括評価だけで 生活機能チェックが「提出可」になる', `${dash3.FUNC2024.status} ${dash3.FUNC2024.note}`);
{ await go('life_hub', PID2); const t = await page.evaluate(() => document.body.innerText); const m = t.match(/合計 [^\n]{0,20}/g) || []; note('利用者ごとの画面の合計の表示:', m.slice(0, 3).join(' | ')); ok(!/合計\s*(undefined|NaN)/.test(t) && !/合計\s*\/100/.test(t), '一括評価で作った評価の合計が一覧に出る', m.slice(0, 2).join(' | ')); }

// ---------- 11) 計画書を「一時保存」のままにしたとき ----------
console.log('\n[11] 計画書の一時保存(下書き)');
await go('kinou_keikaku', PID);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(1200);
{ const v = await page.getByTestId('kk-date-作成日').inputValue(); note('「計画書を作る」で開いた作成日:', v, '/ 前回作成日:', await page.getByTestId('kk-date-前回作成日').inputValue(), '/ 初回作成日:', await page.getByTestId('kk-date-初回作成日').inputValue()); }
{ const i = await page.evaluate((v) => [...document.querySelectorAll('textarea')].filter(e => e.getBoundingClientRect().width > 0).findIndex(e => e.value === v), KK.goals.shortKinou); ok(i >= 0, '複製した計画書に 短期目標(機能)の文が引き継がれている', String(i)); await page.locator('textarea:visible').nth(i).fill('（下書き）下肢筋力の向上'); const au = page.locator('select:visible').filter({ has: page.locator('option', { hasText: '自動（文章から）' }) }); note('複製した計画書の LIFE 用の達成度(短期 / 長期)の欄の値:', JSON.stringify(await au.nth(0).inputValue()), JSON.stringify(await au.nth(1).inputValue()), '/ 目標の欄の達成度:', JSON.stringify(await page.getByTestId('kk-short-achieve').inputValue())); }
await page.locator('button:visible', { hasText: /^一時保存$/ }).click(); await page.waitForTimeout(900); await page.getByTestId('kk-close').first().click(); await page.waitForTimeout(600);
{ const d = await data(); const rs = (d.kinouKeikakuRecords || []).filter(x => x.patientId === PID); note('計画書の件数', rs.length, rs.map(r => `${r.createdDate}${r.draft ? '(下書き)' : '(完成)'}`).join(' / ')); }
await go('life_submit');
const dash4 = await dashOf(PID); console.log(`  IDUA2024: ${dash4.IDUA2024.status} / 最新評価日 ${dash4.IDUA2024.date} / ${dash4.IDUA2024.note || ''}`);
const files5 = await exportSel('draft', PID);
{ const f = byForm(files5, 'IDUA2024'); const c = f ? csvObj(f.text, '0000900001') : null; if (c && c.rec) { const usesDraft = c.rec.evaluate_date === '20270101' && c.rec.short_goal_functional_training_mind_and_body_function_contents === '（下書き）下肢筋力の向上'; console.log(`  事実: LIFE の一覧と CSV は ${usesDraft ? '下書き(一時保存)の計画書' : '完成済みの前の計画書'} を使う (evaluate_date=${c.rec.evaluate_date} / 短期機能=「${c.rec.short_goal_functional_training_mind_and_body_function_contents}」 / last_date=${c.rec.last_date} / first_date=${c.rec.first_date} / 達成度 短期=${c.rec.short_goal_achievement} 長期=${c.rec.long_goal_achievement})`); ok(usesDraft, '(2027-01-01 の決まり) いちばん新しい計画書が 一時保存でも CSV に使う(止めずに 一覧で知らせる)', `evaluate_date=${c.rec.evaluate_date}`); ok(c.rec.short_goal_achievement === '', '複製した計画書で まだ評価していない達成度(短期)は空で出る', `短期=${c.rec.short_goal_achievement}(前の計画書で選んだ LIFE 用の達成度が引き継がれている)`); ok(/一時保存/.test(dash4.IDUA2024.status + dash4.IDUA2024.note), '一覧に 一時保存（作成中）の知らせが出る', `${dash4.IDUA2024.status} / ${dash4.IDUA2024.note}`); } else ok(false, '下書きのあと IDUA の CSV が出た'); }

// ---------- 12) 訓練プログラムの行を消したとき・平成の日付 ----------
console.log('\n[12] 訓練プログラムの 1 行目を消す / 初回作成日を 2018/4/1(平成)にする');
await go('kinou_keikaku', PID);
await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(1200);
await dateFill('初回作成日', '2018/4/1'); await dateFill('直近の入院日', '令和8年8月'); note('初回作成日の欄:', await page.getByTestId('kk-date-初回作成日').inputValue(), '/ 発症日の欄:', await page.getByTestId('kk-date-発症日・受傷日').inputValue());
await page.locator('button:visible', { hasText: /^削除$/ }).first().click(); await page.waitForTimeout(300);
await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(1200);
{ const d = await data(); const r = (d.kinouKeikakuRecords || []).filter(x => x.patientId === PID).sort((a, b2) => (b2.createdAt || 0) - (a.createdAt || 0))[0]; note('保存後 programs =', JSON.stringify((r.programs || []).map(p => [p.content.slice(0, 8), p.person]))); note('保存後 life.programCodes =', JSON.stringify(r.life && r.life.programCodes), 'personCodes =', JSON.stringify(r.life && r.life.personCodes), 'draft', r.draft, 'firstDate', r.firstDate); }
await go('life_submit');
const dash5 = await dashOf(PID); console.log(`  IDUA2024: ${dash5.IDUA2024.status} / ${dash5.IDUA2024.note || ''}`);
const files6 = await exportSel('delprog', PID);
{ const f = byForm(files6, 'IDUA2024'); const c = f ? csvObj(f.text, '0000900001') : null; if (c && c.rec) { const r = c.rec;
    for (let i = 1; i <= 4; i++) { const n = String(i).padStart(2, '0'); note(`行 ${i}: content=${r[`function_training_content_${n}`]} note=${r[`function_training_note_${n}`]} 回数=${r[`function_training_frequency_times_${n}`]} 時間=${r[`function_training_date_${n}`]} 職種=${r[`function_training_personnel_${n}`]}`); }
    ok(r.function_training_content_01 === '08' && r.function_training_personnel_01 === '080', '1 行目を消したあと 新しい 1 行目(歩行練習・理学療法士)のコード = 08 / 080', `${r.function_training_content_01} / ${r.function_training_personnel_01}`);
    ok(r.function_training_content_02 === '04', '新しい 2 行目(片脚立ち・コード 04 を選んだ行)のコード = 04', r.function_training_content_02);
    ok(r.function_training_content_03 === '', '新しい 3 行目(ストレッチ・自動推定なし)のコード = 空', r.function_training_content_03);
    ok(r.first_date === '20180401', '初回作成日 2018/4/1 → first_date = 20180401', r.first_date); note(`直近の入院日に「令和8年8月」(年月だけ)を入れたとき: 年=${r.latest_admission_date_year} 月=${r.latest_admission_date_month} 日=${r.latest_admission_date_day} / 一覧の確認事項=「${dash5.IDUA2024.note || ''}」`); ok(!!r.latest_admission_date_year || /入院/.test(dash5.IDUA2024.note || ''), '入院日が CSV に出ないとき 一覧に知らせが出る', `年=「${r.latest_admission_date_year}」確認事項=「${dash5.IDUA2024.note || ''}」`); ok(/^(\d{8})?$/.test(r.first_date), 'first_date が 8 桁の数字か空', r.first_date); ok(/^(\d{8})?$/.test(r.last_date), 'last_date が 8 桁の数字か空', r.last_date); } else ok(false, '行を消したあと IDUA の CSV が出た', `${dash5.IDUA2024.status} ${dash5.IDUA2024.note}`); }

console.log(`\n===== 結果: OK ${OK} / NG ${NG} =====`); ngs.forEach(x => console.log(' NG:', x));
fs.writeFileSync(path.join(OUT, 'dialogs.txt'), dialogs.join('\n-----\n'));
await b.close();
