// ★ 2026-12-22 trial802: 計画書・加算の「次に作る時期」の計算を App.jsx から ここへ移した(中身は同じ)。
//   画面(作成予定・ホーム・サイドバーの数)と、あとで作る 通知のサーバー(api/_push_plan.js)が 同じ決まりを使うため。
//   足したもの: 段階(planDueStage)と 段階ごとの人数(planDueStageCounts)= 期限切れ / 1 か月以内 / 2 か月以内 / 3 か月以内
import { addMonthsClamp } from './mdYear.js';
import { dateIsoAny } from './logic.js';
import { planSignOf, planSignValid } from './planSign.js';
import { TSU_ESIGN } from './releaseFlags.js';
import { planMonthRange } from './exKindCount.js'; // ★ trial867: 運動器機能向上計画書の「i か月目」の期間

const addMonths = (d, n) => addMonthsClamp(d, n);
const ymKey = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;

// 計画書の作成日は「令和8年7月16日」形式(和暦)で保存されている。期限の計算のため Date に戻す。西暦(2026-07-16 / 2026年7月16日)も受け付ける
export const parseJpDate = (s) => {
  const t = String(s ?? '').trim();
  if (!t) return null;
  let m = t.match(/令和\s*(\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/);
  if (m) return new Date(2018 + Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/平成\s*(\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/);
  if (m) return new Date(1988 + Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/昭和\s*(\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/);
  if (m) return new Date(1925 + Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/^(\d{4})\s*[-/年]\s*(\d+)\s*[-/月]\s*(\d+)/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(t);
  return isNaN(d.getTime()) ? null : d;
};
// 「令和8年3月」「令和8年3月31日」など月までの指定も拾う(目標の達成予定日用)
export const parseJpMonth = (s) => {
  const t = String(s ?? '').trim();
  if (!t) return null;
  let m = t.match(/令和\s*(\d+)\s*年\s*(\d+)\s*月/);
  if (m) return new Date(2018 + Number(m[1]), Number(m[2]) - 1, 1);
  m = t.match(/^(\d{4})\s*[-/年]\s*(\d+)/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return parseJpDate(t);
};
// ★ 2026-12-24 trial813(本部「次の月に振り分けるのは 作成日から 6 か月ではなく、短期目標の終了時の月に」):
//   目標の終わり(達成予定日)を読む。日まで書いてあれば その日(前は 月の 1 日に丸めていた)・月までなら その月の 1 日(前と同じ)。
//   「令和8年10月〜令和9年3月」のように 期間で書いてあるときは 終わりの方(いちばん後ろの 年月)を取る
export const parseGoalEnd = (s) => {
  const t = String(s ?? '').trim(); if (!t) return null;
  const re = /(令和|平成|昭和)\s*(\d+)\s*年\s*(\d+)\s*月(?:\s*(\d+)\s*日)?|(\d{4})\s*[-/年.]\s*(\d{1,2})(?:\s*[-/月.]\s*(\d{1,2}))?/g;
  let m, last = null; while ((m = re.exec(t))) last = m;
  if (!last) return parseJpMonth(t);
  if (last[1]) { const y = (last[1] === '令和' ? 2018 : last[1] === '平成' ? 1988 : 1925) + Number(last[2]); return new Date(y, Number(last[3]) - 1, last[4] ? Number(last[4]) : 1); }
  const mo = Number(last[6]); if (!(mo >= 1 && mo <= 12)) return parseJpMonth(t);
  return new Date(Number(last[5]), mo - 1, last[7] ? Number(last[7]) : 1);
};
export const kpCareGroup = (p) => { const cl = String(p?.careLevel || ''); if (cl.includes('要介護') && !cl.includes('経過的')) return 'kaigo'; if (cl.includes('要支援') || cl.includes('事業対象') || cl.includes('経過的')) return 'shien'; return 'none'; };
export const tkLevelType = (lv) => { const v = String(lv || ''); if (!v) return null; return (v.includes('要介護') && !v.includes('経過的')) ? 'kaigo' : ((v.includes('要支援') || v.includes('事業対象') || v.includes('経過的')) ? 'shien' : null); };
export const tkPlanTypeOf = (rec, patient) => (rec && (rec.planType === 'kaigo' || rec.planType === 'shien')) ? rec.planType : ((rec && rec.zantei && tkLevelType(rec.zanteiLevel)) || (kpCareGroup(patient) === 'shien' ? 'shien' : 'kaigo'));
export const isPatientResigned = (p, now) => { // now: 今日(省くと 端末の今日)
    if (!p || !p.endDate) return false;
    const _eIso = dateIsoAny(p.endDate); if (!_eIso) return false; // ★ 2026-10-30: 読めない文字の終了日は「終了日なし」(退所扱いにしない)
    const end = new Date(_eIso); const today = (now instanceof Date) ? new Date(now) : new Date(); // ★ filter(isPatientListable) の形で呼ぶと 2 つ目に並びの番号が来る → Date のときだけ使う
    end.setHours(0,0,0,0); today.setHours(0,0,0,0);
    return end < today; 
};
// 退所済み(利用終了日を過ぎた／status が退所・終了)は 一覧に出さない
export const isPatientListable = (p, now) => !!p && !isPatientResigned(p, now) && !/退所|終了/.test(String(p.status || ''));
export const tsuUkSeparate = (ss) => !!(ss && ss.undoukiSeparate); // ★ 2026-11-23 trial616(ユーザー「全店舗が必要なわけじゃない。各種設定の計画書で作るかどうか選べるように。作らないなら個別サービス計画書の中に運動の内容、作るなら個別サービス計画書には書かない(重複)」): 運動器機能向上計画書を別の書類で作る店舗か(各種設定→計画書)
// 通所介護計画書 : 短期目標の達成予定日(=見直し期限・無ければ 長期)。どちらも未入力なら作成日から6ヶ月(仮)。
// 個別機能訓練 / 運動器機能向上 : 前回作成から3ヶ月ごと。科学的介護推進 : 直近のADL評価から3ヶ月ごと。ADL維持等加算 : 評価から6ヶ月後に再評価。
// いずれも「未作成」は即対象。期限の1ヶ月前になったら一覧に出す(opts.includeFuture で 先の分も返す)
export const PLAN_DUE_LEAD_DAYS = 30;
export const computePlanDues = (appData, baseDate, opts) => {
  const today = baseDate ? new Date(baseDate) : new Date();
  today.setHours(0,0,0,0);
  const addons = appData?.systemSettings?.addons || {};
  const _includeFuture = !!(opts && opts.includeFuture); // ★ 2026-09-08: 月別ブラウズ用に先の予定も返す
  const _notStarted = (opts && typeof opts.notStarted === 'function') ? opts.notStarted : null; // ★ trial802: 「まだ利用が始まっていない方」の見分けは 呼ぶ側から(画面 = 提供記録の有無も見る)
  const out = [];
  const latestBy = (arr, pid, dateKey) => (arr||[])
    .filter(r => r && r.patientId === pid)
    .map(r => ({ r, d: parseJpDate(r[dateKey]) }))
    .filter(x => x.d)
    .sort((a,b) => b.d - a.d)[0] || null;
  const push = (patient, kind, label, due, view, note) => {
    if (!due) return;
    const daysLeft = Math.round((due - today) / 86400000);
    if (!_includeFuture && daysLeft > PLAN_DUE_LEAD_DAYS) return; // まだ先 → 出さない(月別ブラウズ時は返す)
    out.push({ patient, kind, label, due, view, note, daysLeft, overdue: daysLeft < 0, ym: ymKey(due) });
  };
  (appData?.patients || []).filter(p => p && (p.status === '利用中' || p.status === '休止') && (isPatientListable(p, today) && !(_notStarted && _notStarted(p, appData)))).forEach(p => {
    // --- 通所介護計画書 ---
    // ★ 2026-11-23 trial616: 個別サービス計画書(要支援)の予定は店舗の設定に関係なく出す(trial613 の「兼用を作った方は出さない」はやめた)。運動器機能向上計画書は「別に作る」の店舗だけ
    const _ukSep = tsuUkSeparate(appData?.systemSettings);
    {
    // ★ 一時保存(draft)対応(2026-09-08 店舗要望): 期日の計算は完成版(draftでない)だけで行い、
    //   最新が一時保存中なら「作成予定」に残して続きから作成できるようにする。
    const _tkDraft = latestBy((appData?.tsushoKeikakuRecords||[]).filter(r=>r&&r.draft), p.id, 'createdDate');
    const tk = latestBy((appData?.tsushoKeikakuRecords||[]).filter(r=>r&&!r.draft), p.id, 'createdDate');
    if (_tkDraft && (!tk || _tkDraft.d >= tk.d)) push(p, 'tsusho', '通所介護計画書', today, 'tsusho_keikaku', '一時保存中(続きから作成)');
    else if (!tk) push(p, 'tsusho', '通所介護計画書', today, 'tsusho_keikaku', '未作成');
    else if (!tk.r.zantei && (kpCareGroup(p) === 'kaigo' || kpCareGroup(p) === 'shien') && tkPlanTypeOf(tk.r, p) !== kpCareGroup(p)) push(p, 'tsusho', '通所介護計画書', today, 'tsusho_keikaku', '介護度が変わりました(作り直し)'); // ★ trial776: 要介護 ⇄ 要支援
    else {
      // ★ trial813: 短期目標の終わりの月に置く(前は 短期と長期の早い方)。短期が無ければ 長期・どちらも無ければ 作成から 6 か月(仮)
      const short = parseGoalEnd(tk.r.shortDueDate) || parseGoalEnd(tk.r.shortPeriod);
      const long  = parseGoalEnd(tk.r.longDueDate)  || parseGoalEnd(tk.r.longPeriod);
      const due = short || long || addMonths(tk.d, 6);
      push(p, 'tsusho', '通所介護計画書', due, 'tsusho_keikaku', short ? '短期目標の達成予定' : long ? '長期目標の達成予定' : '達成予定日が未入力（作成から6ヶ月）');
    }
    }
    // --- 個別機能訓練計画書 (3ヶ月ごと) ---
    // ★ 2026-10-28: 個別機能訓練計画書(個別機能訓練加算)・ADL維持等加算は要介護だけ。要支援・事業対象者は出さない(介護度が未登録の方は出す)
    const _kaigoOk = kpCareGroup(p) !== 'shien';
    if (_kaigoOk && (addons.kasan_kinou2 || (appData?.kinouKeikakuRecords||[]).some(r=>r.patientId===p.id))) {
      const _kkDraft = latestBy((appData?.kinouKeikakuRecords||[]).filter(r=>r&&r.draft), p.id, 'createdDate');
      const kk = latestBy((appData?.kinouKeikakuRecords||[]).filter(r=>r&&!r.draft), p.id, 'createdDate');
      if (_kkDraft && (!kk || _kkDraft.d >= kk.d)) push(p, 'kinou', '個別機能訓練計画書', today, 'kinou_keikaku', '一時保存中(続きから作成)');
      else if (!kk) { if (addons.kasan_kinou2) push(p, 'kinou', '個別機能訓練計画書', today, 'kinou_keikaku', '未作成'); }
      else push(p, 'kinou', '個別機能訓練計画書', addMonths(kk.d, 3), 'kinou_keikaku', '前回作成から3ヶ月');
    }
    // --- 運動器機能向上計画書(要支援・事業対象者・3ヶ月ごと) ★ 2026-11-22 trial612。「未作成」は店舗がこの計画書を使い始めてから(1件でもあれば)出す
    if (kpCareGroup(p) === 'shien' && (_ukSep || (appData?.undoukiRecords||[]).some(r => r && r.patientId === p.id))) { // ★ trial616: 別に作る店舗か、すでにこの方の記録があるときだけ
      const _ukAll = (appData?.undoukiRecords||[]);
      const _ukDraft = latestBy(_ukAll.filter(r=>r&&r.draft), p.id, 'createdDate');
      const uk = latestBy(_ukAll.filter(r=>r&&!r.draft), p.id, 'createdDate');
      if (_ukDraft && (!uk || _ukDraft.d >= uk.d)) push(p, 'undouki', '運動器機能向上計画書', today, 'undouki_keikaku', '一時保存中(続きから作成)');
      else if (!uk) { if (_ukSep) push(p, 'undouki', '運動器機能向上計画書', today, 'undouki_keikaku', '未作成'); }
      else push(p, 'undouki', '運動器機能向上計画書', addMonths(uk.d, 3), 'undouki_keikaku', '前回作成から3ヶ月');
    }
    // --- 加算: ADL評価(Barthel)を起点に再評価時期を出す ---
    const adl = (appData?.adlRecords||[])
      .filter(r => r && r.patientId === p.id)
      .map(r => ({ r, d: parseJpDate(r.evalDate) }))
      .filter(x => x.d)
      .sort((a,b) => b.d - a.d)[0] || null;
    if (addons.kasan_kagaku) {
      if (!adl) push(p, 'kagaku', '科学的介護推進体制加算', today, 'kasan_kagaku', 'ADL評価が未実施');
      else push(p, 'kagaku', '科学的介護推進体制加算', addMonths(adl.d, 3), 'kasan_kagaku', '前回評価から3ヶ月');
    }
    if (addons.kasan_adl && _kaigoOk) {
      if (!adl) push(p, 'adl', 'ADL維持等加算', today, 'kasan_adl', 'ADL評価が未実施');
      else push(p, 'adl', 'ADL維持等加算', addMonths(adl.d, 6), 'kasan_adl', '評価から6ヶ月後の再評価');
    }
  });
  return out.sort((a,b) => a.due - b.due || String(a.patient.kana||'').localeCompare(String(b.patient.kana||''), 'ja'));
};

// ★ trial802: 段階。new = 未作成(ADL評価が未実施を含む)/ draft = 一時保存中 / redo = 介護度が変わった(作り直し)/ over = 期限切れ /
//   m1 = あと 30 日まで / m2 = 31〜60 日 / m3 = 61〜90 日 / later = それより先
export const PLAN_STAGES = [['over', '期限切れ'], ['m1', '1 か月以内'], ['m2', '2 か月以内'], ['m3', '3 か月以内']];
export const planDueStage = (d) => {
  if (!d) return 'later';
  const n = String(d.note || '');
  if (n === '未作成' || n === 'ADL評価が未実施') return 'new';
  if (n.startsWith('一時保存')) return 'draft';
  if (n.startsWith('介護度が変わりました')) return 'redo';
  const k = Number(d.daysLeft);
  if (k < 0) return 'over';
  if (k <= 30) return 'm1';
  if (k <= 60) return 'm2';
  if (k <= 90) return 'm3';
  return 'later';
};
// 段階ごとの人数(同じ方に 2 つの書類があっても 1 名・いちばん急ぐ段階で数える)。n = 件数ではなく 名
const _STAGE_ORDER = ['over', 'redo', 'draft', 'new', 'm1', 'm2', 'm3', 'later'];
export const planDueStageCounts = (dues) => {
  const best = new Map();
  (dues || []).forEach(d => { if (!d || !d.patient) return; const st = planDueStage(d); const id = String(d.patient.id); const cur = best.get(id); if (cur == null || _STAGE_ORDER.indexOf(st) < _STAGE_ORDER.indexOf(cur)) best.set(id, st); });
  const out = { over: 0, redo: 0, draft: 0, new: 0, m1: 0, m2: 0, m3: 0, later: 0 };
  best.forEach(st => { out[st] += 1; });
  return out;
};

// ★ 2026-12-23 trial803: 計画書の署名の状態(画面の行の印・作成予定の「署名がまだ」・朝の通知が 同じ決まりを使う)
//   draft = 一時保存 / signed = 画面の署名(中身が変わっていない)/ stale = 署名のあとに中身が変わった / paper = 紙の同意日だけ / none = どちらも無い
export const PLAN_SIGN_KEYS = { tsusho: 'tsushoKeikakuRecords', kinou: 'kinouKeikakuRecords', undouki: 'undoukiRecords' };
export const planPaperIso = (kind, rec) => rec ? (kind === 'undouki' ? (dateIsoAny(rec.consentDate) || '') : (dateIsoAny(rec.setsumeiDate) || '')) : '';
export const planSignStateOf = (appData, kind, rec) => {
  if (!rec) return { st: 'none' }; if (rec.draft) return { st: 'draft' };
  const last = planSignOf((appData && appData.planSigns) || [], rec.id);
  if (planSignValid(last, rec)) return { st: 'signed', sign: last };
  if (last) return { st: 'stale', sign: last };
  const paper = planPaperIso(kind, rec); return paper ? { st: 'paper', paper } : { st: 'none' };
};
// その方の いちばん新しい計画書(一時保存でない)
export const planLatestOf = (appData, kind, pid) => { const key = PLAN_SIGN_KEYS[kind]; if (!key) return null;
  return ((appData && appData[key]) || []).filter(r => r && String(r.patientId) === String(pid) && !r.draft).map(r => ({ r, d: parseJpDate(r.createdDate) })).filter(x => x.d).sort((a, b) => (b.d - a.d) || ((Number(b.r.createdAt) || 0) - (Number(a.r.createdAt) || 0)))[0]?.r || null; };
// 署名がまだの方(いちばん新しい計画書に 画面の署名も 紙の同意日も無い / 署名のあとに中身が変わった)の 利用者番号
export const planUnsignedIds = (appData, dues) => { const ids = new Set();
  (dues || []).forEach(d => { if (!d || !d.patient || !PLAN_SIGN_KEYS[d.kind]) return; const r = planLatestOf(appData, d.kind, d.patient.id); if (!r) return; const st = planSignStateOf(appData, d.kind, r).st; if (st === 'none' || st === 'stale') ids.add(String(d.patient.id)); });
  return ids; };
// 朝の通知に出す数。over = 期限切れ / m1 = 1 か月以内 / unsigned = 署名がまだ / fresh = きのうは入っていなかったのに きょう 期限切れ・1 か月以内に入った方
//   (未作成・一時保存・作り直しは数えない = つむぎで計画書を作っていない店舗に 毎朝届かないように)
export const planDueNotice = (appData, baseDate) => {
  const t0 = baseDate ? new Date(baseDate) : new Date(); t0.setHours(0, 0, 0, 0); const y0 = new Date(t0); y0.setDate(y0.getDate() - 1);
  const stageMap = (dues) => { const best = new Map(); (dues || []).forEach(d => { const st = planDueStage(d); const id = String(d.patient.id); const cur = best.get(id); if (cur == null || _STAGE_ORDER.indexOf(st) < _STAGE_ORDER.indexOf(cur)) best.set(id, st); }); return best; };
  const dues = computePlanDues(appData, t0, { includeFuture: true });
  const now = stageMap(dues), prev = stageMap(computePlanDues(appData, y0, { includeFuture: true }));
  let over = 0, m1 = 0, fresh = 0;
  now.forEach((st, id) => { if (st === 'over') over += 1; else if (st === 'm1') m1 += 1; else return; const p = prev.get(id); if (p !== st && !(st === 'm1' && p === 'over')) fresh += 1; });
  return { over, m1, unsigned: TSU_ESIGN ? planUnsignedIds(appData, dues).size : 0, fresh }; // 画面での署名を出さない版は「署名がまだ」を数えない
};

// ★ 2026-12-23 trial804(本部「計画書で 評価がまだの人も。目標の期間が切れる 1 か月前ぐらいに『評価 未入力』と分かりやすく」):
//   いちばん新しい計画書の 目標の達成度(短期・長期)が 入っていないか。目標の達成予定日の 30 日前から(過ぎたあとも 入れるまで)
//   通所介護計画書 = 短期・長期 それぞれの達成予定日(どちらも無ければ 作成から 6 か月・どちらかの達成度が入っていれば 済み)
//   個別機能訓練計画書 = 作成から 3 か月(短期目標の達成度)
//   返す値: null(まだ早い・入っている)/ { need: [{ key, label, due }], due, daysLeft }
export const PLAN_EVAL_LEAD_DAYS = 30;
export const planEvalNeed = (kind, rec, baseDate) => {
  if (!rec || rec.draft) return null;
  const today = baseDate ? new Date(baseDate) : new Date(); today.setHours(0, 0, 0, 0);
  const left = (d) => Math.round((d - today) / 86400000);
  const has = (k) => !!String(rec[k] || '').trim();
  const need = [];
  if (kind === 'tsusho') {
    const sd = parseGoalEnd(rec.shortDueDate) || parseGoalEnd(rec.shortPeriod); const ld = parseGoalEnd(rec.longDueDate) || parseGoalEnd(rec.longPeriod);
    if (sd || ld) {
      if (sd && !has('shortAchieve') && left(sd) <= PLAN_EVAL_LEAD_DAYS) need.push({ key: 'shortAchieve', label: '短期目標', due: sd });
      if (ld && !has('longAchieve') && left(ld) <= PLAN_EVAL_LEAD_DAYS) need.push({ key: 'longAchieve', label: '長期目標', due: ld });
    } else {
      const c = parseJpDate(rec.createdDate); const due = c ? addMonths(c, 6) : null;
      if (due && !has('shortAchieve') && !has('longAchieve') && left(due) <= PLAN_EVAL_LEAD_DAYS) need.push({ key: 'shortAchieve', label: '目標', due });
    }
  } else if (kind === 'kinou') {
    const c = parseJpDate(rec.createdDate); const due = c ? addMonths(c, 3) : null;
    if (due && !has('shortAchieve') && left(due) <= PLAN_EVAL_LEAD_DAYS) need.push({ key: 'shortAchieve', label: '短期目標', due });
  } else if (kind === 'undouki') {
    // ★ 2027-01-01 trial867: 運動器機能向上計画書 = 月ごとの「月末の評価」。その月の終わりの日(期間の終わりで切る)が来たのに 達成度が空の月。目標も実施内容も空の月は 数えない
    const pf = dateIsoAny(rec.periodFrom) || dateIsoAny(rec.createdDate) || ''; const pt = dateIsoAny(rec.periodTo) || '';
    if (!pf) return null;
    (rec.months || []).forEach((m, i) => { if (!m || String(m.achieve || '').trim()) return; if (!String(m.shortGoal || '').trim() && !String(m.content || '').trim()) return;
      const rg = planMonthRange(pf, pt, i, m.month, '9999-12-31'); if (!rg) return;
      const due = new Date(Number(rg.to.slice(0, 4)), Number(rg.to.slice(5, 7)) - 1, Number(rg.to.slice(8, 10)));
      if (left(due) <= 0) need.push({ key: `m${i}`, label: `${i + 1}か月目`, due, i }); });
  } else return null;
  if (!need.length) return null;
  const due = need.map(x => x.due).sort((a, b) => a - b)[0];
  return { need, due, daysLeft: left(due) };
};
// その方の いちばん新しい計画書の 評価がまだか(kind = tsusho / kinou)
export const planEvalOf = (appData, kind, pid, baseDate) => { if (kind !== 'tsusho' && kind !== 'kinou' && kind !== 'undouki') return null; const r = planLatestOf(appData, kind, pid); return r ? planEvalNeed(kind, r, baseDate) : null; };
// 評価がまだの方の 利用者番号(作成予定の並びから)
export const planEvalIds = (appData, dues, baseDate) => { const ids = new Set();
  (dues || []).forEach(d => { if (!d || !d.patient) return; if (planEvalOf(appData, d.kind, d.patient.id, baseDate)) ids.add(String(d.patient.id)); });
  return ids; };
