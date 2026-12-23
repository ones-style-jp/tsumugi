// ★ 2026-12-24 trial813(本部「アセスメントの『初回』などを選ぶところに、担当者会議の最新の内容を見て 候補が出てくると嬉しい。
//   なんで担当者会議を開いたのかが 書いてあるので、そことつながると『なんでだっけ?』がなくなる」):
//   担当者会議の 記録 / 予定 の開催理由から、「今回のアセスメントの理由」(9)の候補を作る。押すと 選択肢と備考に入る(自動では入れない)
export const ASMT_REASON_OPTS = ['新規', '更新（定期）', '区分変更', '状態の変化', '退院・退所', 'その他'];
// 担当者会議の開催理由(種類)→ アセスメントの理由の選択肢
export const asmtReasonOfMeet = (reasonType) => {
  const t = String(reasonType || '').trim(); if (!t) return '';
  if (/^初回|新規/.test(t)) return '新規';
  if (/区分変更/.test(t)) return '区分変更';
  if (/認定の更新|目標の更新|定期的な見直し/.test(t)) return '更新（定期）';
  if (/退院|退所/.test(t)) return '退院・退所';
  if (/状態の変化/.test(t) && /心身|ご本人|本人/.test(t)) return '状態の変化';
  return 'その他';
};
const dayMs = 86400000;
const toMs = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN; };
const md = (iso) => { const m = String(iso || '').match(/^\d{4}-(\d{1,2})-(\d{1,2})/); return m ? `${+m[1]}/${+m[2]}` : ''; };
// list = [{ kind: 'record' | 'event', date: 'YYYY-MM-DD', reasonType, text(開催理由の文) }]。asmtIso = アセスメントの実施日。
//   実施日の 180 日前から 60 日先まで。同じ日の 記録と予定は 記録だけ。実施日に近い順に 3 つまで。開催理由が空のものは出さない
export const ASMT_REASON_BACK_DAYS = 180, ASMT_REASON_AHEAD_DAYS = 60, ASMT_NOTE_MAX = 100;
export function asmtReasonCands(list, asmtIso) {
  const base = toMs(asmtIso); if (isNaN(base)) return [];
  const seen = new Set(); const out = [];
  (list || []).filter(x => x && String(x.text || x.reasonType || '').trim()).map(x => ({ ...x, ms: toMs(x.date) })).filter(x => !isNaN(x.ms) && x.ms >= base - ASMT_REASON_BACK_DAYS * dayMs && x.ms <= base + ASMT_REASON_AHEAD_DAYS * dayMs)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'record' ? -1 : 1) || Math.abs(a.ms - base) - Math.abs(b.ms - base))
    .forEach(x => { if (seen.has(x.date)) return; seen.add(x.date);
      const text = String(x.text || x.reasonType || '').trim(); const head = `${md(x.date)} 担当者会議${x.kind === 'event' ? '（予定）' : ''}: `;
      out.push({ kind: x.kind, date: x.date, v: asmtReasonOfMeet(x.reasonType || text), text, note: (head + text).slice(0, ASMT_NOTE_MAX), dist: Math.abs(x.ms - base) }); });
  return out.sort((a, b) => a.dist - b.dist).slice(0, 3).map(({ dist, ...r }) => r);
}
