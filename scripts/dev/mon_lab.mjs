// 2026-12-28 モニタリングの AI 下書きの実験台(本部「5〜10 人で、チェックの組み合わせを変えて、どんな文が出るか確かめたい」)
//   架空の 10 名(検査 A〜J)の 2026 年 11 月の記録を見本データに入れ、材料のチェックの組み合わせごとに「AIで下書き」を押す。
//   /api/ai-draft は 試験版のサーバーへ そのまま回す(本物の AI)。渡した文・AI の返事・保存された文を JSON に残す。
//   実行: node chk/mon_lab.mjs 4175 --out <dir> --tag base [--combos all,noplan] [--people A,D,E,H] [--model claude-sonnet-5-5] [--dry]
//   ★ 2026-12-31(本部「10 名じゃなくて 4 名とかに」): 既定は 4 名(A = ふつう / D = 記録が少ない / E = 月の途中で終了 / H = 既往歴なし)。10 名ぜんぶは --people all
import { chromium } from 'playwright';
import fs from 'fs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
const OUT = arg('--out', '.'); const TAG = arg('--tag', 'base'); const MODEL = arg('--model', ''); const DRY = process.argv.includes('--dry'); const NOTHINK = process.argv.includes('--nothink');
const CLOCK = arg('--clock', '2026-12-28T10:00:00+09:00'); const YM = arg('--ym', '2026-11'); const UNTIL = Number(arg('--until', '99'));
const AI_URL = 'https://tsumugi-git-trial-ones-style.vercel.app/api/ai-draft';
// ★ trial846: お店ごとのチェックは やめた → 組み合わせは「その記録が そもそも無いお店」として、記録そのものを入れない形で試す
const COMBOS = {
  all: {},
  noplan: { plan: false },
  notext: { tokki: false, sp: false },
  nobody: { kibun: false, vital: false },
  noex: { exercise: false, fitness: false },
  min: { plan: false, tokki: false, sp: false, face: false, kibun: false, vital: false, exercise: false, fitness: false },
  noface: { face: false },
  planex: { tokki: false, sp: false, kibun: false, vital: false, fitness: false },
};
const want = (arg('--combos', '') || Object.keys(COMBOS).join(',')).split(',').filter(k => COMBOS[k]);
const TF = [3, 6, 10, 13, 17, 20, 24, 27], MT = [2, 5, 9, 12, 16, 19, 23, 26, 30], WS = [4, 7, 11, 14, 18, 21, 25, 28];
const TFo = [6, 13, 20, 27], MTo = [5, 12, 19, 26], WSo = [7, 14, 21, 28];
// 架空の 10 名。days = 11 月の記録(日 → 上書き)。abs = 欠席(日 → 理由)。prevEx = 10 月の運動
const PEOPLE_ALL = [
  { k: 'A', name: '検査 A', kiou: '変形性膝関節症', care: '要介護1', sch: 'TF', bp: [124, 74], ex: { u1: '5分', u2: '20kg', u5: '10kg' }, prevEx: { u1: '5分', u2: '20kg', u5: '10kg' },
    days: { 10: { ex: { u1: '6分', u2: '20kg', u5: '10kg' } }, 13: { ex: { u1: '6分', u2: '20kg', u5: '10kg' }, tokki: '階段昇降の練習。手すりを持てば、ふらつきなく10段を上り下りできた' }, 17: { ex: { u1: '8分', u2: '25kg', u5: '10kg' } }, 20: { ex: { u1: '8分', u2: '25kg', u5: '10kg' } }, 24: { ex: { u1: '8分', u2: '25kg', u5: '10kg' } }, 27: { ex: { u1: '8分', u2: '25kg', u5: '10kg' }, tokki: '「先週、娘とスーパーまで歩いて行けた」と笑顔で話された', ka: 'excellent', kar: '買い物に行けてうれしい' } },
    plan: { s: '自宅の階段（13段）を、手すりを使って一人で上り下りできる', l: '近所のスーパーまで歩いて買い物に行く' } },
  { k: 'B', name: '検査 B', kiou: '高血圧、糖尿病', care: '要介護2', sch: 'MT', bp: [138, 82], ex: { u1: '10分', u2: '30kg', u3: '15kg' }, prevEx: { u1: '10分', u2: '30kg', u3: '15kg' },
    days: { 12: { bp: [158, 92], ex: { u1: '10分', u2: '20kg', u3: '15kg' }, tokki: '血圧が高めのため、運動の負荷を下げて実施' }, 16: { bp: [162, 94], ex: { u1: '10分', u2: '20kg', u3: '15kg' }, tokki: '立ち上がりの際にふらつきあり。座って休み、5分ほどで落ち着いた', ka: 'normal', kd: 'bad', kdr: '少し疲れた' }, 19: { bp: [150, 88], ex: { u1: '10分', u2: '20kg', u3: '15kg' } }, 23: { ex: { u1: '10分', u2: '20kg', u3: '15kg' } }, 26: { ex: { u1: '10分', u2: '20kg', u3: '15kg' }, tokki: 'ふらつきなく過ごされた' }, 30: { ex: { u1: '10分', u2: '20kg', u3: '15kg' } } },
    sp: [{ date: '2026-11-17', from: 'ご家族（長女）', content: '電話あり。11/14 の受診で血圧の薬が変更になったとのこと。ふらつきに注意してほしいと依頼あり' }],
    plan: { s: '屋内を杖なしで安定して歩ける', l: '一人でバスに乗って外出する' } },
  { k: 'C', name: '検査 C', kiou: '腰椎圧迫骨折（2025年）', care: '要介護1', sch: 'TF', bp: [130, 78], ex: { u1: '8分', u2: '25kg' }, prevEx: { u1: '8分', u2: '25kg' },
    abs: { 10: '体調不良（発熱・咳）', 13: '体調不良（発熱・咳）', 17: '体調不良（発熱・咳）', 20: '通院・受診（整形外科）', 24: '本人・家族の都合' },
    days: { 27: { ex: { u1: '5分', u2: '20kg' }, tokki: '久しぶりの通所。「体がなまった」と話され、運動は軽めに実施' } },
    plan: { s: '休まず週2回通所し、体力を保つ', l: '自宅での家事（洗濯物干し）を続ける' } },
  { k: 'D', name: '検査 D', kiou: '慢性心不全', care: '要介護3', sch: 'MT', bp: [126, 72], ex: { u1: '5分', u2: '15kg' }, prevEx: { u1: '5分', u2: '15kg' }, none: true,
    pause: { fromDate: '2026-11-01', toDate: '', reason: '入院（肺炎）' },
    sp: [{ date: '2026-11-20', from: 'ケアマネジャー', content: '電話あり。経過は良好で、12月上旬に退院の見込みとのこと。退院後に再開の日を相談する' }],
    plan: { s: '椅子からの立ち上がりを一人で行う', l: '自宅のトイレまで一人で歩く' } },
  { k: 'E', name: '検査 E', kiou: 'アルツハイマー型認知症', care: '要介護2', sch: 'TF', bp: [132, 76], ex: { u1: '5分', heikobo: '2往復' }, prevEx: { u1: '5分', heikobo: '2往復' }, only: [3, 6, 10, 13], endDate: '2026-11-15',
    days: { 13: { tokki: '最終日。職員や他の利用者と挨拶を交わされた' } },
    sp: [{ date: '2026-11-13', from: 'ご家族（長男）', content: '来所。11/16 に特別養護老人ホームへ入所が決まったとのこと。当事業所の利用は 11/13 が最後になる' }],
    plan: { s: '歩行器で屋内を安全に移動する', l: '' } },
  { k: 'F', name: '検査 F', kiou: '脳梗塞後遺症（左片麻痺）', arrOnly: true, care: '要介護1', sch: 'WS', bp: [122, 70], ex: { u1: '5分', heikobo: '4往復' }, prevEx: { u1: '5分', heikobo: '3往復' },
    abs: { 18: '本人・家族の都合（法事）' }, days: { 7: { ex: { u1: '8分', heikobo: '4往復' } }, 11: { tokki: '歩行器での歩行。休憩なしで20m歩けた' }, 14: { ex: { u1: '8分', heikobo: '4往復' }, tokki: '体調が良く、バイクは8分行えた' }, 25: { ex: { u1: '8分', heikobo: '4往復' } } } }, // trial845: バイクが 日によって 5 分 / 8 分
  { k: 'G', name: '検査 G', kiou: '骨粗しょう症', care: '要支援2', sch: 'TF', bp: [118, 70], ex: { u2: '15kg', u5: '8kg', fumidai: '10回' }, prevEx: { u2: '15kg', u5: '8kg', fumidai: '10回' },
    days: { 3: { tokki: '間食のメロンパンをやめて、2kgやせたと話された' }, 6: { tokki: '「ここに来ると体が軽くなる」と話された' } },
    sp: [{ date: '2026-11-20', from: 'ご家族（長男）', content: '来所時に話あり。「家でも自分から体操をするようになった。表情が明るくなった」とのこと' }],
    fit: [{ date: '2026-08-11', values: { grip_r: '17', grip_l: '16', standup: '5', tug: '15.2' } }, { date: '2026-11-10', values: { grip_r: '18', grip_l: '16', standup: '7', tug: '13.5' } }],
    plan: { s: '趣味の園芸を、休憩を入れながら30分続けられる', l: '地域の集まりに月1回参加する' } },
  { k: 'H', name: '検査 H', arrOnly: true, care: '要介護1', sch: 'MT', bp: [128, 76], ex: { u1: '5分', u2: '20kg' }, prevEx: { u1: '5分', u2: '20kg' }, mood: 'normal', days: { 12: { ex: { u1: '8分', u2: '20kg' } } } }, // trial845: バイクが 1 回だけ 8 分
  { k: 'I', name: '検査 I', kiou: '変形性膝関節症、高血圧', care: '要介護2', sch: 'WS', bp: [128, 78], ex: { u1: '8分', u2: '25kg', u3: '12kg' }, prevEx: { u1: '8分', u2: '25kg', u3: '12kg' },
    abs: { 18: '通院・受診（整形外科）' },
    days: { 11: { bp: [146, 84], ex: { u3: '12kg' }, tokki: '11/9 の夜に自宅で転倒したとのこと。右ひざに打ち身あり、痛みの訴え。下肢の運動は休み、上肢を中心に実施', ka: 'bad', kar: 'ひざが痛い', kd: 'normal' }, 14: { ex: { u3: '12kg' }, tokki: '右ひざの痛みは軽くなったとのこと。歩行は見守りで実施' }, 21: { ex: { u1: '5分', u2: '15kg', u3: '12kg' }, tokki: '受診の結果、骨に異常なしとのこと。下肢の運動を軽い負荷で再開' }, 25: { ex: { u1: '5分', u2: '15kg', u3: '12kg' } }, 28: { ex: { u1: '5分', u2: '15kg', u3: '12kg' } } },
    plan: { s: '自宅内を伝い歩きで転ばずに移動する', l: '近所の公園まで散歩する' } },
  { k: 'J', name: '検査 J', kiou: '高血圧、脊柱管狭窄症', kiouLog: [{ date: '2026-11-05', field: 'kiou', label: '既往歴', oldValue: '高血圧', newValue: '高血圧、脊柱管狭窄症', note: '' }], arrOnly: true, care: '要支援1', sch: 'TF', bp: [120, 72], ex: { u1: '7分', heikobo: '3往復', fumidai: '10回' }, prevEx: { u1: '10分', u2: '20kg', fumidai: '10回' },
    plan: { s: '買い物袋を持って10分歩ける', l: '' } },
];
const _pk = String(arg('--people', 'A,D,E,H'));
const PEOPLE = _pk === 'all' ? PEOPLE_ALL : PEOPLE_ALL.filter(P => _pk.split(',').includes(P.k));
const SCH = { TF: { nov: TF, oct: TFo, arr: ['', '', 'AM', '', '', 'AM', ''] }, MT: { nov: MT, oct: MTo, arr: ['', 'AM', '', '', 'AM', '', ''] }, WS: { nov: WS, oct: WSo, arr: ['', '', '', 'AM', '', '', 'AM'] } };

const b = await chromium.launch();
async function runCombo(ck) {
  const sent = []; const log = (...a) => console.log(`[${TAG}/${ck}]`, ...a);
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.clock.install({ time: new Date(CLOCK) });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => log('PAGEERR', String(e).slice(0, 200)));
  await page.route('**/api/ai-draft', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
    const body = JSON.parse(route.request().postData() || '{}'); const prompt = String((((body.messages || [])[0]) || {}).content || '');
    const nm = (prompt.match(/^利用者: (検査 [A-J])/m) || [])[1] || '?'; const t0 = Date.now(); let data, status = 200;
    if (DRY) data = { content: [{ type: 'text', text: JSON.stringify({ s1: { sel: '実施できた', text: 'から打ちの文1。' }, goal: { sel: '概ね達成', text: 'から打ちの文2。' }, s2: { sel: '', text: 'から打ちの文3。' }, s3: { sel: '変化なし', text: 'から打ちの文4。' }, s4: { sel: 'このまま継続', text: 'から打ちの文5。' }, check: [] }) }] };
    else {
      const fwd = { ...body, storeId: 'store_test' }; if (MODEL) fwd.model = MODEL; if (NOTHINK) fwd.noThink = true; // ★ trial848: 考える段を止めた呼び方と比べる
      for (let i = 0; i < 3; i++) { try { const r = await fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fwd) }); status = r.status; data = await r.json().catch(() => ({})); if (r.ok) break; } catch (e) { status = 599; data = { error: String(e) }; } await new Promise(r => setTimeout(r, 3000)); }
    }
    const raw = ((data && data.content) || []).filter(c => c && c.type === 'text').map(c => c.text || '').join('');
    sent.push({ name: nm, prompt, raw, model: (data && data.model) || '', usage: (data && data.usage) || null, stop: data && data.stop_reason, status, ms: Date.now() - t0, askModel: body.model, maxTokens: body.max_tokens });
    log('AI', nm, status, (Date.now() - t0) + 'ms', (data && data.model) || '');
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data || {}) });
  });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  const ids = await page.evaluate(([PEOPLE, SCH, sources, YM, UNTIL]) => {
    const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const [Y, M] = YM.split('-').map(Number); const PM = M - 1;
    const period = `${Y}年${M}月`;
    d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== period);
    d.holidays = (d.holidays || []).filter(h => !/^2026-1[012]/.test(String((h && (h.date || h)) || '')));
    const ss = d.systemSettings; ss.exerciseItems = [
      { id: 'u1', name: 'バイク', type: 'text', defaultUnit: '分' }, { id: 'u2', name: 'レッグプレス', type: 'text', defaultUnit: 'kg' }, { id: 'u3', name: 'チェストプレス', type: 'text', defaultUnit: 'kg' },
      { id: 'u5', name: 'レッグエクステンション', type: 'text', defaultUnit: 'kg' }, { id: 'heikobo', name: '平行棒歩行', type: 'text', defaultUnit: '往復' }, { id: 'fumidai', name: '踏み台昇降', type: 'text', defaultUnit: '回' }];
    ss.fitnessItems = [{ id: 'grip_r', name: '握力（右）', unit: 'kg' }, { id: 'grip_l', name: '握力（左）', unit: 'kg' }, { id: 'standup', name: '20秒立ち上がり', unit: '回' }, { id: 'tug', name: 'TUGテスト', unit: '秒' }];
    ss.exerciseItemsHistory = []; ss.individualExerciseItems = []; delete ss.exerciseKinds; delete ss.aiUsage;
    ss.addons = { ...(ss.addons || {}), tsusho_keikaku: true }; if (ss.fitnessCycle) ss.fitnessCycle = { ...ss.fitnessCycle, disabled: false };
    delete ss.monAiSources; const off = sources || {}; // ★ trial846: off.tokki === false なら 特記を入れない(ほかも同じ)
    const pats = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, PEOPLE.length); if (pats.length < PEOPLE.length) return null;
    const pidSet = new Set(pats.map(p => p.id));
    d.ticketRecords = (d.ticketRecords || []).filter(t => !pidSet.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !pidSet.has(t.patientId));
    d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => !pidSet.has(t.patientId)); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => !pidSet.has(t.patientId));
    d.monthlyShifts = d.monthlyShifts || {}; Object.keys(d.monthlyShifts).forEach(k => { if (/^2026-1[012]$/.test(k)) pats.forEach(p => { delete d.monthlyShifts[k][p.id]; }); });
    let n = 0; const out = {};
    PEOPLE.forEach((P, i) => {
      const A = pats[i]; const sc = SCH[P.sch]; out[P.k] = A.id;
      A.name = P.name; A.careLevel = P.care; A.scheduleAmPm = sc.arr; A.scheduleHistory = []; A.scheduleChangeHistory = []; A.startDate = '2025-04-01'; delete A.endDate; A.status = '利用中'; A.pauseHistory = [];
      if (P.endDate) A.endDate = P.endDate;
      A.kiou = off.face === false ? '' : (P.kiou || ''); A.changeLog = (off.face === false ? [] : (P.kiouLog || [])).filter(e => !(e.date.slice(0, 7) === YM && Number(e.date.slice(8, 10)) > UNTIL)); A.docUpdates = []; // ★ trial842: 既往歴と その月に足された病名
      if (P.pause) { A.status = '休止'; A.pauseHistory = [P.pause]; }
      A.personalFile = { ...(A.personalFile || {}), supportProgress: (off.sp === false ? [] : (P.sp || [])).filter(e => !(e.date.slice(0, 7) === YM && Number(e.date.slice(8, 10)) > UNTIL)).map((e, j) => ({ id: `lab_sp_${P.k}_${j}`, staff: '職員A', ...e })), supportProgressHidden: [] };
      const mk = (m, day, o) => { const bp = (o && o.bp) || [P.bp[0] + ((day * 7) % 9) - 4, P.bp[1] + ((day * 5) % 7) - 3];
        const r = { id: `lab_${P.k}_${n++}`, patientId: A.id, date: `${m}月${day}日`, year: Y, status: '出席', ...(off.vital === false ? {} : { bpUpSt: String(bp[0]), bpDnSt: String(bp[1]), plSt: String(70 + (day % 8)), temp: (36.2 + (day % 4) / 10).toFixed(1) }), ...(off.kibun === false ? {} : { kibunArrival: (o && o.ka) || P.mood || 'good', ...(P.arrOnly ? {} : { kibunDeparture: (o && o.kd) || P.mood || 'good' }) }), exercises: off.exercise === false ? {} : { ...((o && o.ex) || P.ex) } };
        if (off.kibun !== false) { if (o && o.kar) r.kibunArrivalReason = o.kar; if (o && o.kdr) r.kibunDepartureReason = o.kdr; } if (o && o.tokki && off.tokki !== false) r.tokki = o.tokki; return r; };
      sc.oct.forEach(day => d.ticketRecords.push(mk(PM, day, { ex: P.prevEx })));
      if (!P.none) (P.only || sc.nov).filter(day => day <= UNTIL).forEach(day => { if (P.abs && P.abs[day]) d.ticketRecords.push({ id: `lab_${P.k}_${n++}`, patientId: A.id, date: `${M}月${day}日`, year: Y, status: '欠席', tokki: P.abs[day] }); else d.ticketRecords.push(mk(M, day, (P.days || {})[day])); });
      (off.fitness === false ? [] : (P.fit || [])).filter(f => !(f.date.slice(0, 7) === YM && Number(f.date.slice(8, 10)) > UNTIL)).forEach((f, j) => d.fitnessRecords.push({ id: `lab_fit_${P.k}_${j}`, patientId: A.id, ...f }));
      if (P.plan && off.plan !== false) d.tsushoKeikakuRecords.push({ id: `lab_plan_${P.k}`, patientId: A.id, createdDate: '令和8年9月1日', createdAt: Date.parse('2026-09-01T09:00:00+09:00'), shortGoal: P.plan.s, longGoal: P.plan.l });
    });
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return out;
  }, [PEOPLE, SCH, COMBOS[ck], YM, UNTIL]);
  if (!ids) { log('NO PATIENTS'); await ctx.close(); return null; }
  await page.evaluate(([YM]) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym: YM, filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); }, [YM]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const src = await page.locator('[data-testid="mon-src-now"]').first().innerText().catch(() => '');
  const miss = [];
  for (const P of PEOPLE) { const row = page.locator('.tsu-mon-table tbody tr', { hasText: new RegExp(P.name + '(?![A-Z])') }).first(); if (await row.count() !== 1) { miss.push(P.k); continue; } await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(80); }
  if (miss.length) log('行が無い:', miss.join(','));
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(500);
  const dlg = await page.locator('button', { hasText: /^OK$/ }).last(); await dlg.click(); 
  const [Y, M] = YM.split('-').map(Number); const period = `${Y}年${M}月`;
  const sheets = async () => page.evaluate(([period, ids]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const o = {}; Object.entries(ids).forEach(([k, id]) => { const rec = (d.monitoringRecords || []).find(x => x.patientId === id && x.period === period); o[k] = rec ? rec.sheet : null; }); return o; }, [period, ids]);
  let sh = {}; const need = PEOPLE.length - miss.length; const t0 = Date.now();
  while (Date.now() - t0 < 12 * 60 * 1000) { await page.waitForTimeout(3000); await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 300 }).catch(() => {}); sh = await sheets(); if (Object.values(sh).filter(Boolean).length >= need) break; }
  await page.waitForTimeout(1500);
  sh = await sheets();
  const res = { tag: TAG, combo: ck, sources: COMBOS[ck], srcLine: src, clock: CLOCK, ym: YM, model: MODEL || '(画面のまま)', people: PEOPLE.map(P => { const s = sent.filter(x => x.name === P.name).pop() || null; return { k: P.k, name: P.name, ai: !!s, material: s ? s.prompt.slice(s.prompt.indexOf('利用者:'), s.prompt.indexOf('各項目で、必ず下記の選択肢')) : '', promptLen: s ? s.prompt.length : 0, raw: s ? s.raw : '', model: s ? s.model : '', usage: s ? s.usage : null, stop: s ? s.stop : '', ms: s ? s.ms : 0, sheet: sh[P.k] || null }; }) };
  if (sent[0]) res.promptHead = sent[0].prompt.slice(0, sent[0].prompt.indexOf('利用者:'));
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/${TAG}_${ck}.json`, JSON.stringify(res, null, 1));
  log('done', Object.values(sh).filter(Boolean).length, '/', need, 'AI', sent.length, Math.round((Date.now() - t0) / 1000) + 's');
  await ctx.close(); return res;
}
await Promise.all(want.map(ck => runCombo(ck).catch(e => console.log(`[${TAG}/${ck}] ERR`, String(e).slice(0, 300)))));
await b.close(); console.log('ALL DONE');
