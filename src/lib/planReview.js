// ★ 2026-12-29 trial856(本部 12/18「計画書の見直しだと、新しい目標と行動も入力しないといけない。欄を増やして」):
//   見直し(前回の計画書を写して次を作る)のときに、前回との違いを見るための道具。画面の部品は App.jsx(tk-review-guide / kk-review-same)
//   - 目標が 前回と同じか(前回が「達成」なのに 同じ文のまま なら知らせる)
//   - サービス提供内容・訓練の内容(行動)が 何行 前回と同じか
//   - 目標の期間が 前回のままか → 今回の期間の案(作成日から。長さは前回と同じ・前回が月末までなら月末まで)
import { parseJpDate, parseJpMonth, parseGoalEnd } from './planDues.js';
import { addMonthsClamp } from './mdYear.js';

const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
export const prSame = (a, b) => !!norm(a) && norm(a) === norm(b);
const eraDay = (d) => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`;
const eraMonth = (d) => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月`;
const eom = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
const isEom = (d) => d.getDate() === eom(d).getDate();
const day0 = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const hasDay = (s) => /\d\s*日/.test(String(s || '')) || /^\d{4}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*\d{1,2}/.test(String(s || '').trim());
// 期間の終わり(日が無ければ その月の末日)
const dueEnd = (s) => { const d = parseGoalEnd(s); if (!d) return null; return hasDay(s) ? d : eom(d); };
const setStart = (s) => parseJpDate(s) || parseJpMonth(s);

// 目標ごとの 前回との違い。defs = [{ key, label, achKey }]
export const prGoalRows = (cur, prev, defs) => (defs || []).map(d => {
  const prevText = norm(prev && prev[d.key]); const curText = norm(cur && cur[d.key]); const ach = norm(prev && prev[d.achKey]);
  const same = !!prevText && prevText === curText;
  return { key: d.key, label: d.label, prevText, curText, ach, same, warn: same && ach === '達成', empty: !curText };
});

// 行(サービス提供内容・訓練の内容)が 何行 前回と同じか
export const prRowsSame = (curRows, prevRows, key = 'content') => {
  const P = new Set((prevRows || []).map(r => norm(r && r[key])).filter(Boolean));
  const C = (curRows || []).map(r => norm(r && r[key])).filter(Boolean);
  return { total: C.length, same: C.filter(t => P.has(t)).length };
};

// 前回から写ったままの 評価の印(実施・達成・効果)の行数
export const prSvcEvalCopied = (curRows, prevRows) => {
  const key = (r) => [norm(r && r.content), norm(r && r.jisshi), norm(r && r.tassei), norm(r && r.effect)].join('\u0001');
  const P = new Set((prevRows || []).filter(r => r && (norm(r.jisshi) || norm(r.tassei) || norm(r.effect))).map(key));
  return (curRows || []).filter(r => r && (norm(r.jisshi) || norm(r.tassei) || norm(r.effect)) && P.has(key(r))).length;
};
export const prSvcEvalClear = (rows) => (rows || []).map(r => r ? { ...r, jisshi: '', tassei: '', effect: '' } : r);

// 目標の期間。stale = 前回のまま(同じ文字)か、終わりが 今回の作成日より前
//   next = 今回の案(設定日 = 作成日。長さは 前回の期間と同じ月数・読めなければ 短期 3 か月 / 長期 6 か月。前回が 月末まで・月だけ なら 同じ形)
export const PR_PERIOD_DEF = { short: 3, long: 6 };
export const prPeriod = (cur, prev, baseDate) => {
  const base = day0(baseDate || new Date());
  const items = ['long', 'short'].map(k => {
    const cs = norm(cur && cur[k + 'SetDate']), cd = norm(cur && cur[k + 'DueDate']);
    const ps = norm(prev && prev[k + 'SetDate']), pd = norm(prev && prev[k + 'DueDate']);
    const cdE = dueEnd(cd);
    const stale = (!!cd && cd === pd) || (!!cs && cs === ps) || (!!cdE && cdE < base);
    const psD = setStart(ps), pdE = dueEnd(pd);
    let n = PR_PERIOD_DEF[k];
    if (psD && pdE && pdE > psD) { const m = Math.round((pdE - psD) / 86400000 / 30.44); if (m >= 1 && m <= 36) n = m; }
    const monthOnly = !!pd && !hasDay(pd) && (!ps || !hasDay(ps));
    const toEom = monthOnly || (!!pdE && hasDay(pd) && isEom(pdE));
    let due = addMonthsClamp(base, n);
    if (monthOnly) due = new Date(base.getFullYear(), base.getMonth() + n - 1, 1); // 月だけの書き方は 月の数を 前回と同じに(10月〜12月 → 12月〜2月)
    else if (toEom) { const x = new Date(due); x.setDate(x.getDate() - 1); due = eom(x); }
    return { k, label: k === 'long' ? '長期目標' : '短期目標', stale, curSet: cs, curDue: cd, months: n,
      nextSet: monthOnly ? eraMonth(base) : eraDay(base), nextDue: monthOnly ? eraMonth(due) : eraDay(due) };
  });
  const next = {}; items.forEach(it => { if (it.stale) { next[it.k + 'SetDate'] = it.nextSet; next[it.k + 'DueDate'] = it.nextDue; } });
  return { stale: items.some(it => it.stale), items, next };
};

// ①〜⑤ の期間のうち、前回と同じ文字のまま のものを 今回の期間に(中身のある行だけ)。書き方は その行の今の形(令和… / ○月○日)に合わせる
const mdOf = (s) => { const d = parseJpDate(s) || parseJpMonth(s); return d ? `${d.getMonth() + 1}月${d.getDate()}日` : String(s || ''); };
export const prSvcPeriod = (curRows, prevRows, from, to) => {
  const P = new Set(); (prevRows || []).forEach(r => { if (!r) return; [r.from, r.to].forEach(v => { if (norm(v)) P.add(norm(v)); }); });
  let n = 0;
  const rows = (curRows || []).map(r => {
    if (!r || !norm(r.content)) return r;
    const fix = (v, nv) => { if (!norm(v) || !P.has(norm(v)) || !norm(nv)) return v; return /令和|平成|\d{4}/.test(v) ? nv : mdOf(nv); };
    const f = fix(r.from, from), t = fix(r.to, to);
    if (f === r.from && t === r.to) return r;
    n += 1; return { ...r, from: f, to: t };
  });
  return { rows, changed: n };
};
