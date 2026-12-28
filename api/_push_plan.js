// つむぎ: カレンダーの予定の通知をいつ・何を送るかを決める(2026-10-27・第1段階)
//   ファイル名が _ で始まるため Vercel のエンドポイントにはならない。api/push.js の cron から使う。
//   ・前日のお知らせ: 店舗の設定の時刻(既定 17:00)を過ぎたら、あすの予定をまとめて1通
//   ・開始前のお知らせ: 開始の N 分前(既定 30 分)から開始までの間に1通(1分おきの点検で届く・2026-10-28 までは5分おき)
//   ・夜(20時〜7時)は送らない。通知の文には利用者名・題名を出さない(ロック画面に出るため)。ラベル(担当者会議・契約など)と時刻だけ
//   ・2026-10-30 タスク(kind:'task'): 朝のお知らせ(既定 9:00・今日のタスクと期限切れの数を1回)・時刻の入ったタスクは開始前に「タスクの時刻」。済んだ回は送らない。前日のお知らせ(あすの予定)には数えない
//   ・2026-11-02 開始の時刻ちょうど(atStart・既定 on): 時間の入った予定・タスクに「予定の時刻です」「タスクの時刻です」を1通(開始〜10分の点検窓・控え s|<id>|<日>)
//     繰り返しの判定は画面(App.jsx tsuOccursOn)と同じ: 毎月（最終営業日）・タスクの毎日は営業日だけ(定休日 closedDays・1日の休業日 holidays)
//   ・2026-11-27 trial646(ユーザー「あと30分で予定があります は長い」): 見出しを短く「予定30分前」「タスク15分前」「予定の時刻」「タスクの時刻」
//   ・2026-11-27 trial645(ユーザー「予定があります、だけでは開かないと分からない」): 予定の中身(ラベル・題名・利用者名・タスクの題名)を出す文 full も作る。
//     どちらを送るかは端末ごと(payloadFor): 店舗の設定 detail(既定 on)で、つむぎを detailDays 日(既定 7)以内に開いた端末だけ中身つき。ほかは今までどおりラベルと時刻だけ。
//     ロック中に隠すのは端末の設定(iPhone=プレビューを表示「ロックされていないとき」・Android=ロック画面の通知「内容を隠す」)
//   ・2026-11-30 trial670(本部「管理者だけに見せる予定」): 見せる範囲が「管理者だけ」の予定・タスク(adminOnly:true)は、どの通知にも数えない・出さない
//     (通知はお店の端末みんなに届くので、管理者だけのものを載せると中身が見えてしまう)。画面の方(App.jsx tsuEvHidden)は管理者のときだけ出す
//   ・2026-12-09 trial712(本部「管理者の予定やタスクの通知は、今は全体のものしか来ない。受け取れるように」): 「管理者だけ」の予定・タスクは、
//     みんなの通知には今までどおり数えない・出さない。別の通知(adminOnly:true の印・見出し「管理者の予定30分前」など・題名/ラベル/利用者名は出さない)を作り、
//     管理者が「管理者だけの予定もこの端末に届ける」を入れた端末にだけ送る(api/push.js が、送る前に その方が今も管理者かを isStoreAdminNow で確かめる)
//   ・2026-12-09 trial713(本部「通知の中身は管理者でも見せて大丈夫。その方が分かって作業しやすい」): 管理者あての通知にも、みんなの通知と同じ決まりで中身を出す
//     (ラベル・題名・利用者名。店舗の設定 detail が on で、detailDays 日以内に開いた端末だけ。ほかはラベルと時刻)。見出しは「管理者の…」のまま。みんなの通知には今までどおり出さない
export const JST_OFF = 9 * 60 * 60 * 1000;
export const PUSH_DEFAULTS = { on: true, dayBefore: true, dayBeforeAt: '17:00', before: true, beforeMin: 30, offColors: [], taskMorning: true, taskMorningAt: '09:00', atStart: true, detail: true, detailDays: 7, planDue: false }; // ★ 2026-11-02: atStart=開始の時刻ちょうどにも1通 ★ 2026-11-27 trial645: detail=中身を出す・detailDays=何日開いていない端末は伏せるか
// 画面(カレンダー)の既定のラベル。店舗が変えていれば systemSettings.scheduleColorLabels を使う
export const DEFAULT_LABELS = [
  { color: '#3b82f6', label: '担当者会議' }, { color: '#ef4444', label: '契約' }, { color: '#10b981', label: '見学' },
  { color: '#f59e0b', label: '避難訓練' }, { color: '#8b5cf6', label: '行事' }, { color: '#0ea5e9', label: 'その他' },
];
const pad2 = (n) => String(n).padStart(2, '0');
// d は JST にずらした Date(getUTC* で日本時間の年月日が読める)
export const isoOfJst = (d) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
const DOW = ['日', '月', '火', '水', '木', '金', '土'];

// 営業日(定休日・1日の休業日でない)。ctx = { closedDays, holidays }
const fullHolidays = (hs) => { const s = new Set(); (Array.isArray(hs) ? hs : []).forEach(h => { const d = String((h && (h.date || h)) || ''); const ap = h && typeof h === 'object' ? h.ampm : ''; if (d && (!ap || ap === '1日')) s.add(d); }); return s; };
const isBiz = (dstr, ctx) => { if (!ctx) return true; const closed = Array.isArray(ctx.closedDays) ? ctx.closedDays : [0]; const [y, m, d] = dstr.split('-').map(Number); if (closed.includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())) return false; if (!ctx._hol) ctx._hol = fullHolidays(ctx.holidays); return !ctx._hol.has(dstr); };
const firstBizOfMonth = (y, m, ctx) => { const n = new Date(Date.UTC(y, m, 0)).getUTCDate(); for (let d = 1; d <= n; d++) { const s = `${y}-${pad2(m)}-${pad2(d)}`; if (isBiz(s, ctx)) return s; } return null; }; // ★ trial680
const nthBizOfMonth = (y, m, n, ctx) => { const k = Math.max(1, Math.min(23, Number(n) || 1)); const dim = new Date(Date.UTC(y, m, 0)).getUTCDate(); let c = 0, last = null; for (let d = 1; d <= dim; d++) { const s = `${y}-${pad2(m)}-${pad2(d)}`; if (isBiz(s, ctx)) { c++; last = s; if (c === k) return s; } } return last; }; // ★ trial682
const lastBizOfMonth = (y, m, ctx) => { for (let d = new Date(Date.UTC(y, m, 0)).getUTCDate(); d >= 1; d--) { const s = `${y}-${pad2(m)}-${pad2(d)}`; if (isBiz(s, ctx)) return s; } return null; };
export const isTask = (e) => !!e && e.kind === 'task';
export const taskDoneOn = (e, dstr) => { const x = e && e.done && e.done[dstr]; return !!x && !x.off; };
// 画面(App.jsx tsuOccursOn)と同じ繰り返しの判定
// ★ 2026-12-03 trial680: タスクの closedShift('before' 前の営業日 / 'after' 後の営業日)。毎週・毎月(同じ日)・毎月(第◯曜日)・毎年 に効く(App.jsx と同じ)
const SHIFT_REPEATS = new Set(['weekly', 'monthly', 'monthly_nth', 'yearly']);
export const shiftOf = (e) => (isTask(e) && SHIFT_REPEATS.has(e.repeat) && (e.closedShift === 'before' || e.closedShift === 'after')) ? e.closedShift : '';
export function occursOn(e, dstr, ctx) {
  if (!e || !e.date) return false;
  if (Array.isArray(e.skipDates) && e.skipDates.includes(dstr)) return false; // ★ 2026-11-24 trial625: 「この日だけ消す」で消した日
  const sh = shiftOf(e); if (!sh || !ctx) return occursRaw(e, dstr, ctx);
  if (!isBiz(dstr, ctx)) return false;
  if (occursRaw(e, dstr, ctx)) return true;
  const st = sh === 'before' ? 1 : -1; let d = dstr;
  for (let k = 0; k < 21; k++) { d = isoAdd(d, st); if (isBiz(d, ctx)) return false; if (occursRaw(e, d, ctx)) return true; }
  return false;
}
function occursRaw(e, dstr, ctx) {
  if (!e || !e.date) return false;
  if (e.date === dstr) return true;
  if (!e.repeat || e.repeat === 'none') return false;
  if (dstr < e.date) return false;
  if (e.repeatUntil && dstr > e.repeatUntil) return false;
  const every = Math.max(1, Number(e.repeatEvery) || 1);
  const [y1, m1, d1] = e.date.split('-').map(Number);
  const [y2, m2, d2] = dstr.split('-').map(Number);
  const base = Date.UTC(y1, m1 - 1, d1), cur = Date.UTC(y2, m2 - 1, d2);
  const diff = Math.round((cur - base) / 86400000);
  if (e.repeat === 'daily') return diff > 0 && diff % every === 0 && (!isTask(e) || isBiz(dstr, ctx));
  if (e.repeat === 'weekly') return diff > 0 && diff % (7 * every) === 0;
  if (e.repeat === 'monthly') { if (d1 !== d2) return false; const mo = (y2 - y1) * 12 + (m2 - m1); return mo > 0 && mo % every === 0; }
  if (e.repeat === 'monthly_lastbiz') { const mo = (y2 - y1) * 12 + (m2 - m1); if (!(mo > 0 && mo % every === 0)) return false; return lastBizOfMonth(y2, m2, ctx) === dstr; }
  if (e.repeat === 'monthly_firstbiz') { const mo = (y2 - y1) * 12 + (m2 - m1); if (!(mo > 0 && mo % every === 0)) return false; return firstBizOfMonth(y2, m2, ctx) === dstr; } // ★ trial680
  if (e.repeat === 'monthly_nbiz') { const mo = (y2 - y1) * 12 + (m2 - m1); if (!(mo > 0 && mo % every === 0)) return false; return nthBizOfMonth(y2, m2, e.nthBiz, ctx) === dstr; } // ★ trial682
  if (e.repeat === 'yearly') { if (m1 !== m2 || d1 !== d2) return false; const yr = y2 - y1; return yr > 0 && yr % every === 0; }
  if (e.repeat === 'monthly_nth') {
    const bd = new Date(base).getUTCDay(), cd = new Date(cur).getUTCDay(); if (bd !== cd) return false;
    const nth = Math.floor((d2 - 1) / 7) + 1; const lastDom = new Date(Date.UTC(y2, m2, 0)).getUTCDate(); const isLast = d2 + 7 > lastDom;
    const weeks = e.monthlyNthWeeks || []; return weeks.includes(nth) || (isLast && weeks.includes('last'));
  }
  return false;
}
export function labelOf(e, colorLabels) {
  const c = String((e && e.color) || '').toLowerCase();
  const own = (Array.isArray(colorLabels) ? colorLabels : []).find(x => x && String(x.color || '').toLowerCase() === c);
  const def = DEFAULT_LABELS.find(x => x.color === c);
  return String((own && own.label) || (def && def.label) || '予定').slice(0, 20);
}
// ★ trial645: 中身つきの文。「担当者会議：ご自宅で（山田 太郎様）」。題名にラベル・名字が入っていれば重ねない。names = { 利用者番号: 氏名 }
export function evText(e, colorLabels, names) {
  const t = String((e && e.title) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (isTask(e)) return t ? `タスク：${t}` : 'タスク';
  const lb = labelOf(e, colorLabels);
  const nm = (e && e.patientId != null && names) ? String(names[String(e.patientId)] || '').replace(/\s+/g, ' ').trim() : '';
  const sur = nm.split(' ')[0];
  const head = !t ? lb : (t === lb || t.includes(lb) ? t : `${lb}：${t}`);
  return head + (nm && !(sur && t.includes(sur)) ? `（${nm}様）` : '');
}
// ★ trial645: 端末ごとにどちらの文を送るか。中身つき(full)は、店舗の設定が on で、その端末がつむぎを detailDays 日以内に開いた(seen)ときだけ
export function payloadFor(it, sub, nowMs) {
  const seen = Date.parse((sub && sub.seen) || '') || 0;
  const fresh = !!it.full && seen > 0 && (nowMs - seen) <= Math.max(1, Number(it.detailDays) || 7) * 86400000;
  return fresh ? { title: it.full.title, body: it.full.body, detail: true } : { title: it.title, body: it.body, detail: false };
}
const minOf = (s) => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const isoAdd = (dstr, n) => { const [y, m, d] = dstr.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`; };
// 済んでいないタスクの数(画面のホームと同じ: 繰り返しは31日前まで・繰り返しなしはずっと)。today=今日の回、over=期限切れ
export function openTaskCounts(events, today, ctx) {
  let nToday = 0, nOver = 0, nNoDate = 0; const from = isoAdd(today, -31); const todayTasks = []; // ★ trial645: 今日の回(中身つきの文に題名を出す)
  (Array.isArray(events) ? events : []).filter(isTask).filter(t => t.adminOnly !== true).forEach(t => {
    const t0 = shiftOf(t) === 'before' ? isoAdd(t.date || '', -21) : t.date; // ★ trial680: 前へずらすタスクは最初の回が開始日より前に出ることがある
    if (!t.date || t0 > today) return;
    if (!t.repeat || t.repeat === 'none') { if (!taskDoneOn(t, t.date)) { if (t.noDate === true) nNoDate++; /* ★ trial849: 期日を決めていないタスクは 期限切れに数えない */ else if (t.date === today) { nToday++; todayTasks.push(t); } else nOver++; } return; }
    let d = t0 > from ? t0 : from; let g = 0;
    while (d <= today && g++ < 430) { if (occursOn(t, d, ctx) && !taskDoneOn(t, d)) { if (d === today) { nToday++; todayTasks.push(t); } else nOver++; } d = isoAdd(d, 1); }
  });
  return { nToday, nOver, nNoDate, todayTasks };
}

// 1店舗ぶんの「いま送るもの」を返す。sent = 送った鍵の控え(重ねて送らない)
export function planStore({ storeId, events, colorLabels, cfg, closedDays, holidays, names, _adm }, nowMs, sent) {
  const c = { ...PUSH_DEFAULTS, ...((cfg && typeof cfg === 'object') ? cfg : {}) };
  if (c.on === false) return [];
  const j = new Date(nowMs + JST_OFF); const hm = j.getUTCHours() * 60 + j.getUTCMinutes();
  if (hm < 7 * 60 || hm >= 20 * 60) return []; // 夜は送らない
  const today = isoOfJst(j); const tmr = new Date(nowMs + JST_OFF + 86400000); const tomorrow = isoOfJst(tmr);
  // ★ 2026-12-08(本部「電波のある iPhone・Apple Watch でも、30分前の通知が開始の時刻に一緒に来た」): 通知に開始の時刻(at・ms)を持たせる。
  //   端末は届いた時刻で「◯分前」を数え直す(public/sw-push.js)。配る側や端末の都合で遅れて届いても、見出しがうそにならない
  const day0 = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()) - JST_OFF; const atOf = (st) => day0 + st * 60000;
  const off = new Set((Array.isArray(c.offColors) ? c.offColors : []).map(x => String(x).toLowerCase()));
  // ★ 2026-10-30: 申し送りメモ(kind:'memo')は予定ではないので通知しない。タスク(kind:'task')はラベルで止めない・下の別の決まりで送る
  const ctx = { closedDays: Array.isArray(closedDays) ? closedDays : [0], holidays: Array.isArray(holidays) ? holidays : [] };
  const all = (Array.isArray(events) ? events : []).filter(e => e && e.id != null && e.date && e.kind !== 'memo' && e.adminOnly !== true); // ★ trial670: 管理者だけの予定・タスクは通知しない
  const list = all.filter(e => !isTask(e) && !off.has(String(e.color || '').toLowerCase()));
  const tasks = all.filter(isTask);
  const byStart = (a, b) => String(a.start || '99').localeCompare(String(b.start || '99'));
  const out = []; const S = sent || {};
  // ★ trial645: 中身つきの文(full)。detail:false の店舗は作らない。利用者名は names(runCron が要るときだけ読む)
  const det = c.detail !== false; const dDays = Math.max(1, Math.min(60, Number(c.detailDays) || 7));
  const tx = (e) => evText(e, colorLabels, names);
  const withFull = (item, full, evs) => (det ? { ...item, full, detailDays: dDays, needNames: (evs || []).some(e => e && e.patientId != null && e.patientId !== '') } : item);
  if (c.before !== false) {
    const bm = Math.max(5, Math.min(180, Number(c.beforeMin) || 30));
    [...list, ...tasks.filter(t => !taskDoneOn(t, today))].filter(e => occursOn(e, today, ctx)).sort(byStart).forEach(e => {
      const st = minOf(e.start); if (st == null) return;
      if (hm >= st - bm && hm < st) {
        const key = `${storeId}|b|${e.id}|${today}`; if (S[key]) return;
        const rem = st - hm;
        // ★ 2026-12-07(本部「13:45 の 30分前の通知が来ず、14:15 に開始の通知と一緒に来た」): 電波の無い端末へは通知を配る側が預かり、つながったときに届けるため、
        //   開始を過ぎてから「30分前」が届いた。預かってもらうのは開始の時刻まで(ttl 秒)にして、過ぎたら配らない
        const ttl = Math.max(60, rem * 60);
        const hh = String(e.start).slice(0, 5);
        if (isTask(e)) { out.push(withFull({ key, ttl, at: atOf(st), kind: 'beforeTask', title: `タスク${rem}分前`, body: `${hh} タスク`, tag: `tsumugi-b-${e.id}-${today}`, path: '/?tsugo=dashboard' }, { title: `タスク${rem}分前`, body: `${hh} ${tx(e)}` }, [e])); return; }
        out.push(withFull({ key, ttl, at: atOf(st), kind: 'before', title: `予定${rem}分前`, body: `${hh} ${labelOf(e, colorLabels)}`, tag: `tsumugi-b-${e.id}-${today}`, path: '/?tsugo=schedule' }, { title: `予定${rem}分前`, body: `${hh} ${tx(e)}` }, [e]));
      }
    });
  }
  // ★ 2026-11-02(ユーザー要望「前日と30分前に加えて、その時刻になったときにも通知を」): 開始の時刻ちょうどに1通(開始〜10分後までの点検で届く・済んだタスクは送らない・1回だけ)
  if (c.atStart !== false) {
    [...list, ...tasks.filter(t => !taskDoneOn(t, today))].filter(e => occursOn(e, today, ctx)).sort(byStart).forEach(e => {
      const st = minOf(e.start); if (st == null) return;
      if (hm >= st && hm < st + 10) {
        const key = `${storeId}|s|${e.id}|${today}`; if (S[key]) return;
        const hh = String(e.start).slice(0, 5);
        if (isTask(e)) { out.push(withFull({ key, ttl: 900, at: atOf(st), kind: 'startTask', title: 'タスクの時刻', body: `${hh} タスク`, tag: `tsumugi-s-${e.id}-${today}`, path: '/?tsugo=dashboard' }, { title: 'タスクの時刻', body: `${hh} ${tx(e)}` }, [e])); return; }
        out.push(withFull({ key, ttl: 900, at: atOf(st), kind: 'start', title: '予定の時刻', body: `${hh} ${labelOf(e, colorLabels)}`, tag: `tsumugi-s-${e.id}-${today}`, path: '/?tsugo=schedule' }, { title: '予定の時刻', body: `${hh} ${tx(e)}` }, [e]));
      }
    });
  }
  if (c.dayBefore !== false) {
    const at = minOf(c.dayBeforeAt) ?? 17 * 60;
    const key = `${storeId}|d|${tomorrow}`;
    if (hm >= at && !S[key]) {
      const L = list.filter(e => occursOn(e, tomorrow, ctx)).sort(byStart);
      if (L.length) {
        const tm = (e) => (e.start ? String(e.start).slice(0, 5) : '終日');
        const head = L.slice(0, 4).map(e => `${tm(e)} ${labelOf(e, colorLabels)}`).join('・');
        const more = L.length > 4 ? ` ほか${L.length - 4}件` : '';
        const ttl = `あすの予定 ${L.length}件（${tmr.getUTCMonth() + 1}/${tmr.getUTCDate()} ${DOW[tmr.getUTCDay()]}）`;
        // ★ trial645: 中身つきは1件ずつ改行(通知を広げると全部読める)
        out.push(withFull({ key, kind: 'dayBefore', title: ttl, body: head + more, tag: `tsumugi-d-${tomorrow}`, path: '/?tsugo=schedule' }, { title: ttl, body: L.slice(0, 4).map(e => `${tm(e)} ${tx(e)}`).join('\n') + more }, L.slice(0, 4)));
      } else out.push({ key, kind: 'none', skip: true }); // 予定が無い日も控え(何度も数えない)
    }
  }
  // タスクの朝のお知らせ: 設定の時刻(既定 9:00)を過ぎたら、今日のタスクと期限切れの数を1回(題名は出さない)
  if (c.taskMorning !== false && tasks.length) {
    const at = minOf(c.taskMorningAt) ?? 9 * 60; const key = `${storeId}|tm|${today}`;
    if (hm >= at && !S[key]) {
      const { nToday, nOver, nNoDate, todayTasks } = openTaskCounts(tasks, today, ctx);
      const ttl = `今日のタスク ${nToday}件${nOver ? `・期限切れ ${nOver}件` : ''}${nNoDate ? `・期日なし ${nNoDate}件` : ''}`; // ★ trial849: 期日なしだけのときは 朝の通知を出さない(下の条件は そのまま)
      const tl = (todayTasks || []).slice(0, 3).map(t => String(t.title || '').replace(/\s+/g, ' ').trim().slice(0, 30)).filter(Boolean);
      if (nToday + nOver) out.push(withFull({ key, kind: 'taskMorning', title: ttl, body: '押すとホームの本日の業務を開きます', tag: `tsumugi-tm-${today}`, path: '/?tsugo=dashboard' }, { title: ttl, body: tl.length ? tl.join('・') + (nToday > tl.length ? ` ほか${nToday - tl.length}件` : '') : '押すとホームの本日の業務を開きます' }, []));
      else out.push({ key, kind: 'none', skip: true });
    }
    // ★ 2026-12-03 trial682: 「前の日にも知らせる」のタスク(remindPrev)。朝のお知らせと同じ時刻に、あすの分を1回
    const keyP = `${storeId}|tp|${today}`;
    if (hm >= at && !S[keyP]) {
      const TP = tasks.filter(t => t.remindPrev === true && occursOn(t, tomorrow, ctx) && !taskDoneOn(t, tomorrow)).sort(byStart);
      if (TP.length) {
        const ttl = `あすのタスク ${TP.length}件（${tmr.getUTCMonth() + 1}/${tmr.getUTCDate()} ${DOW[tmr.getUTCDay()]}）`;
        const tl = TP.slice(0, 3).map(t => String(t.title || '').replace(/\s+/g, ' ').trim().slice(0, 30)).filter(Boolean);
        out.push(withFull({ key: keyP, kind: 'taskPrev', title: ttl, body: '押すとカレンダーを開きます', tag: `tsumugi-tp-${tomorrow}`, path: '/?tsugo=schedule' }, { title: ttl, body: tl.join('・') + (TP.length > tl.length ? ` ほか${TP.length - tl.length}件` : '') }, []));
      } else out.push({ key: keyP, kind: 'none', skip: true });
    }
  }
  // ★ 2026-12-09 trial712: 「管理者だけ」の予定・タスクの通知(上の決まりを そのまま使い、控えの鍵は <店舗>|adm|… で分ける)。
  //   ★ trial713: 中身(ラベル・題名・利用者名)は、みんなの通知と同じ決まりで出す(trial712 では題名・色・利用者を外していた)。届くのは管理者が入れた端末だけ(api/push.js)
  if (!_adm) {
    const A = (Array.isArray(events) ? events : []).filter(e => e && e.id != null && e.date && e.kind !== 'memo' && e.adminOnly === true && (isTask(e) || !off.has(String(e.color || '').toLowerCase())));
    if (A.length) {
      const inner = planStore({ storeId: `${storeId}|adm`, events: A.map(e => ({ ...e, adminOnly: false })), colorLabels, cfg: c, closedDays, holidays, names, _adm: true }, nowMs, sent);
      inner.forEach(it => { if (it.skip) { out.push(it); return; }
        out.push({ ...it, adminOnly: true, title: `管理者の${it.title}`, ...(it.full ? { full: { ...it.full, title: `管理者の${it.full.title}` } } : {}), tag: String(it.tag || '').replace(/^tsumugi-(d|tm|tp)-/, 'tsumugi-$1a-') }); }); // 前日・朝のまとめは、みんなの通知と同じ印(tag)にしない(上書きされる)
    }
  }
  return out;
}
// ★ 2026-12-09 trial712: その方(スタッフ切替・担当職員の番号)が、今日 その店舗の管理者か。画面(App.jsx isMemberAdmin / tsuMemberRoleNow / tsuStaffRoleOn)と同じ決まり。
//   d = { storeMembers, staff(日誌の担当職員), adminDelegate(管理者の一時的な譲り先) }・today = 'YYYY-MM-DD'(日本の日付)
const nfkc = (v) => String(v || '').normalize('NFKC').trim();
const stActiveOn = (st, d) => !!st && (!st._from || st._from <= d) && (!st._to || st._to >= d);
const stRoleOn = (st, d) => { const h = Array.isArray(st && st._roles) ? st._roles.filter(x => x && x.until && x.until >= d).sort((a, b) => String(a.until).localeCompare(String(b.until))) : []; return h.length ? (h[0].role || '') : ((st && st.role) || ''); };
const memberRoleNow = (m, staff, d) => { const nm = nfkc(m && m.name); const lab = (m && m.roleLabel) || ''; if (!nm) return lab;
  const same = staff.filter(x => x && !x._tempHelp && nfkc(x.name) === nm && stActiveOn(x, d)); if (!same.length) return lab;
  if (same.some(x => stRoleOn(x, d) === lab)) return lab;
  const hit = same.find(x => (x.role || '') === lab || (Array.isArray(x._roles) ? x._roles : []).some(h => h && (h.role || '') === lab)); return hit ? stRoleOn(hit, d) : lab; };
export function isStoreAdminNow(memberId, d, today) {
  const id = String(memberId == null ? '' : memberId); if (!id || id === 'hq_viewer' || !d || !today) return false;
  const staff = Array.isArray(d.staff) ? d.staff : [];
  const dl = d.adminDelegate; if (dl && typeof dl === 'object' && String(dl.memberId) === id && (!dl.from || today >= dl.from) && (!dl.until || today <= dl.until)) return true;
  const m = (Array.isArray(d.storeMembers) ? d.storeMembers : []).find(x => x && String(x.id) === id && !x._deleted);
  if (m && (m.isAdmin === true || memberRoleNow(m, staff, today) === '管理者')) return true;
  const s = staff.find(x => x && String(x.id) === id && !x._tempHelp && !x._deleted);
  return !!(s && stActiveOn(s, today) && stRoleOn(s, today) === '管理者');
}

// ★ 2026-12-23 trial803(本部「計画書の期限を 朝に端末で知らせる通知」): 計画書の見直しの時期を 朝のお知らせと同じ時刻に 1 回。
//   ・店舗が 各種設定 → 通知 で入れたときだけ(planDue: true・既定は入れない)
//   ・送るのは 月曜と、きょう新しく「期限切れ」「1 か月以内」に入った方がいる日だけ(同じ数を毎朝 送らない)。数が 0 なら送らない
//   ・文は 人数だけ(名前は出さない)。計画書の一覧は大きいので、送るかもしれない時刻になった店舗だけ api/push.js が読む
export function planDueWanted({ storeId, cfg }, nowMs, sent) {
  const c = { ...PUSH_DEFAULTS, ...((cfg && typeof cfg === 'object') ? cfg : {}) };
  if (c.on === false || c.planDue !== true) return false;
  const j = new Date(nowMs + JST_OFF); const hm = j.getUTCHours() * 60 + j.getUTCMinutes();
  if (hm < 7 * 60 || hm >= 20 * 60) return false;
  if (hm < (minOf(c.taskMorningAt) ?? 9 * 60)) return false;
  return !(sent || {})[`${storeId}|pd|${isoOfJst(j)}`];
}
// notice = { over, m1, unsigned, fresh }(src/lib/planDues.js planDueNotice)。読めなかったときは notice = null(その日は送らない・何度も読まない)
export function planDueItem({ storeId, notice }, nowMs) {
  const j = new Date(nowMs + JST_OFF); const today = isoOfJst(j); const key = `${storeId}|pd|${today}`;
  const n = notice || {}; const over = Number(n.over) || 0, m1 = Number(n.m1) || 0, un = Number(n.unsigned) || 0, fresh = Number(n.fresh) || 0;
  if (!notice || over + m1 + un === 0 || !(j.getUTCDay() === 1 || fresh > 0)) return { key, kind: 'none', skip: true };
  const head = [over ? `期限切れ ${over}名` : '', m1 ? `1か月以内 ${m1}名` : ''].filter(Boolean).join('・');
  const title = head ? `計画書の見直し ${head}` : `計画書の署名がまだ ${un}名`;
  const body = [head && un ? `署名がまだ ${un}名` : '', '押すと計画書の作成予定を開きます'].filter(Boolean).join('・');
  return { key, kind: 'planDue', title, body, tag: `tsumugi-pd-${today}`, path: '/?tsugo=keikaku_yotei' };
}
