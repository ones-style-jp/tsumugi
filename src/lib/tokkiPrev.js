// 2026-12-29 trial855(本部「特記をもっと書いてもらうには」→「特記の欄に その方の目標と前回の特記を 薄く出しておく。入力すれば そちらになる」「しばらく特記がない方に印」)
//   ・前回の特記 = その日より前の、来た日(出席・振替・臨時)の いちばん新しい特記(「◯月◯日へ振替」の印は特記に数えない)
//   ・目標 = いちばん新しい計画書(一時保存でない)の短期目標。通所介護計画書 → 個別機能訓練計画書 → 運動器機能向上計画書 の順
//   ・印 = 最後に特記を書いた日(1 回も無ければ はじめて来た日)から TOKKI_GAP_DAYS 日以上
//   どれも画面に薄く出すだけで、記録には入れない(保存・同期の決まりは変えない)
import { recYmd } from './mdYear.js';
import { parseJpDate } from './planDues.js';

const str = (v) => (v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);
const pad = (n) => String(n).padStart(2, '0');
export const TOKKI_GAP_DAYS = 14;
const ATTEND = new Set(['出席', '振替', '臨時']);

export const tokkiRecIso = (r, todayIso) => { try { const x = recYmd(r, todayIso); if (!x) return ''; if (typeof x === 'string') return x; if (x.y && x.m && x.d) return `${x.y}-${pad(x.m)}-${pad(x.d)}`; return ''; } catch { return ''; } };

// 利用者ごとに { iso, text, firstIso }(beforeIso より前だけを見る)
export const tokkiPrevMap = (records, beforeIso, todayIso) => {
  const out = {}; const lim = str(beforeIso); if (!lim) return out;
  arr(records).forEach((r) => {
    if (!r || r.patientId == null || !ATTEND.has(str(r.status))) return;
    const iso = tokkiRecIso(r, todayIso); if (!iso || iso >= lim) return;
    const k = str(r.patientId); const o = out[k] || (out[k] = { iso: '', text: '', firstIso: '' });
    if (!o.firstIso || iso < o.firstIso) o.firstIso = iso;
    const t = str(r.tokki).replace(/\s+/g, ' ').trim(); if (!t || /へ振替/.test(t)) return;
    if (iso > o.iso) { o.iso = iso; o.text = t; }
  });
  return out;
};

const GOAL_SRC = [['tsushoKeikakuRecords', ['shortGoal']], ['kinouKeikakuRecords', ['shortKinou', 'shortKatsudo', 'shortSanka']], ['undoukiRecords', ['shortGoal', 'longGoal']]];
// 利用者ごとの 短期目標(文字)。計画書が無い・目標が空なら 入らない
export const tokkiGoalMap = (appData) => {
  const out = {};
  GOAL_SRC.forEach(([key, fields]) => {
    const best = {};
    arr(appData && appData[key]).forEach((r) => { if (!r || r.draft || r.patientId == null) return; const d = parseJpDate(r.createdDate); if (!d) return; const k = str(r.patientId); const c = best[k]; const at = Number(r.createdAt) || 0; if (!c || d > c.d || (+d === +c.d && at > c.at)) best[k] = { d, at, r }; });
    Object.keys(best).forEach((k) => { if (out[k]) return; const g = fields.map((f) => str(best[k].r[f]).replace(/\s+/g, ' ').trim()).find(Boolean); if (g) out[k] = g; });
  });
  return out;
};

const cut = (s, n) => { const a = [...str(s)]; return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };
// 欄に薄く出す文(無ければ '')。前回の特記が先・目標が後
export const tokkiHint = ({ goal, prev } = {}) => {
  const lines = [];
  if (prev && prev.text && prev.iso) { const m = str(prev.iso).match(/^\d{4}-(\d{2})-(\d{2})/); lines.push(`前回${m ? `（${+m[1]}/${+m[2]}）` : ''}: ${cut(prev.text, 80)}`); }
  if (str(goal).trim()) lines.push(`目標: ${cut(str(goal).trim(), 40)}`);
  return lines.join('\n');
};

const dayOf = (iso) => { const m = str(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : null; };
// 特記が無い週の数(TOKKI_GAP_DAYS 日に満たなければ 0)
export const tokkiGapWeeks = (info, iso) => {
  if (!info) return 0; const base = info.iso || info.firstIso; const a = dayOf(base), b = dayOf(iso); if (a == null || b == null) return 0;
  const days = b - a; return days >= TOKKI_GAP_DAYS ? Math.floor(days / 7) : 0;
};
