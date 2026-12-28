// ★ 2026-12-24 trial817 / 1224c(本部「12月24日に作ったモニタリングの AI の文に、25日・28日のことが書いてある。
//   3回来ているのに『4回のうち3回』と書かれる(4回めは これから)。17日と24日は休み、再開後の22日…と日付の順が合わない。
//   当月は通所が無いのに『体力測定を行い』と書かれる」):
//   モニタリングの文を「月の途中」で作るときの決まりを 1 か所に。
//   ・対象月が今月で、まだ月末でない = 月の途中(mid)。材料は きょうまで・予定の回数も きょうまで
//   ・体力測定は 対象月に測った分だけを「当月の測定」として渡す(前の月までの分は 比べるための参考)
//   ・AI が先の日付を書いたら、その文は落とす(材料から外したうえでの 念のための網)

// 対象月(y 年 m 月)が 今どこまで進んでいるか
export function monAsOf(y, m, now = new Date()) {
  const dim = new Date(y, m, 0).getDate();
  const cur = (y === now.getFullYear() && m === now.getMonth() + 1);
  const future = (y > now.getFullYear()) || (y === now.getFullYear() && m > now.getMonth() + 1);
  const today = cur ? now.getDate() : (future ? 0 : dim);
  const p2 = (n) => String(n).padStart(2, '0');
  return { cur, dim, today, mid: cur && today < dim, untilIso: `${y}-${p2(m)}-${p2(Math.max(today, 0))}` };
}

// 体力測定を「対象月に測った分(きょうまで)」と「その前のいちばん新しい 1 件」に分ける。日付は YYYY-MM-DD
export function monFitSplit(recs, y, m, untilIso) {
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  const arr = (Array.isArray(recs) ? recs : []).filter(r => r && typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.date));
  const inMonth = arr.filter(r => r.date.slice(0, 7) === ym && (!untilIso || r.date.slice(0, 10) <= untilIso)).sort((a, b) => a.date.localeCompare(b.date));
  const prev = arr.filter(r => r.date.slice(0, 7) < ym).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  return { inMonth, prev };
}

// AI に渡す「月の途中」の決まり(月の途中でなければ 空)
// ★ 2026-12-28 trial837(本部「月の途中で作ると、残り 1 回あっても『4回中3回のご利用』になる。月の途中でも 文がおかしくならない言い回しに」):
//   月の途中は 予定の回数と並べて書かせない(「○日までに ○回ご利用」)。お休みは 欠席・休止の記録がある回だけ。
//   「月を通して」など、月が終わったあとのような言い方もしない
export function monMidRule({ m, today, dim, mid, planned, plannedSoFar }) {
  if (!mid) return '';
  const rest = Math.max(0, (Number(planned) || 0) - (Number(plannedSoFar) || 0));
  return `・【対象月はまだ途中】きょうは${m}月${today}日。材料は${m}月${today}日までの分だけ。${m}月${today + 1}日${today + 1 < dim ? `〜${dim}日` : ''}は実施日より後（まだ起きていない）。その日の利用・欠席・体調を書かない。
・回数は「${m}月${today}日までに○回ご利用」と書く（○は通所実績の数字）。「予定○回のうち○回」「○回中○回」のように、予定の回数と並べて書かない${rest ? `（月の残りの予定 ${rest}回はまだ来ていないので、休んだように読めてしまう）` : ''}。お休みは、欠席・長期のお休みの記録がある回だけを「○回お休み」と書く。来ていない回を休みのように書かない。
・「月を通して」「1か月を通して」「今月も休まず」「皆勤」など、月が終わったあとのような言い方をしない。全体の様子は「${m}月${today}日までのところ」「これまでのところ」と書く。`;
}

// ★ trial837: 通所の回数の文(職員が読む 決まった文)。月の途中は 予定の回数と並べない
//   d = { month:'2026年12月', mid, asOfDay, planned, attended, shukseki, furikae, rinji, absent, kyushi }
export function monUseSentence(d) {
  const o = d || {}; const n = (v) => Number(v) || 0;
  const bd = [n(o.shukseki) ? `出席${n(o.shukseki)}回` : '', n(o.furikae) ? `振替${n(o.furikae)}回` : '', n(o.rinji) ? `臨時${n(o.rinji)}回` : ''].filter(Boolean).join('・');
  if (!o.mid) return `${o.month}は予定${n(o.planned)}回のうち${n(o.attended)}回ご利用いただきました${bd ? `（${bd}）` : ''}。`;
  const abs = n(o.absent) + n(o.kyushi);
  return `${o.month}は${o.asOfDay}日までに${n(o.attended)}回ご利用いただきました${bd ? `（${bd}）` : ''}。${abs ? `お休みは${abs}回でした。` : ''}`;
}

// ★ trial837: AI に渡す「通所実績」の行。月の途中は 予定の回数(分母)を渡さない(渡すと「○回のうち○回」と書かれる)
//   d = 上と同じ + plannedSoFar ／ m = 対象月の数字
export function monAiUseLine(d, m) {
  const o = d || {}; const n = (v) => Number(v) || 0;
  const bd = `出席${n(o.shukseki)}回・振替${n(o.furikae)}回・臨時${n(o.rinji)}回`;
  if (!o.mid) return `予定${n(o.planned)}回（基本利用日の数・休業日を除く）のうち${n(o.attended)}回ご利用（${bd}）${n(o.attended) === 0 ? '　※当月は一度も通所なし' : ''}（文中で回数に触れるときはこの数字をそのまま使う。出席率は書かない）`;
  const rest = Math.max(0, n(o.planned) - n(o.plannedSoFar)); const abs = n(o.absent) + n(o.kyushi);
  return `${m}月${o.asOfDay}日までに${n(o.attended)}回ご利用（${bd}）。${n(o.attended) === 0 ? `※${m}月${o.asOfDay}日まで一度も通所なし。` : ''}お休み（欠席・長期のお休みの記録がある回）は${abs}回。${rest ? `このあと月末までに、まだ来ていない予定が${rest}回ある（休みではない）。` : ''}（文中の回数は「${m}月${o.asOfDay}日までに${n(o.attended)}回ご利用」と書く。「○回のうち○回」「○回中○回」とは書かない。出席率は書かない）`;
}

const _toHalf = (s) => String(s == null ? '' : s).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
// 月の途中で作った文から、きょうより先の日付(同じ月)に触れた文を落とす。全部落ちたら空
export function monDropFuture(text, asOf) {
  const src = String(text == null ? '' : text); const a = asOf || {};
  if (!src.trim() || !a.mid || !a.today || !a.dim || !a.m) return src;
  const isFuture = (t0) => {
    const t = _toHalf(t0);
    const re1 = /(\d{1,2})\s*月\s*(\d{1,2})\s*日/g; let x;
    while ((x = re1.exec(t))) { if (Number(x[1]) === a.m && Number(x[2]) > a.today && Number(x[2]) <= a.dim) return true; }
    // 月の付かない「25日」。 「3日間」「2日目」「10日ほど」などの長さ・回数は日付ではない
    const re2 = /(^|[^\d月])(\d{1,2})\s*日(?!\s*(間|目|ほど|以上|以内|おき|ぶり|分|連続|前|後|程度|くらい|ぐらい))/g;
    while ((x = re2.exec(t))) { const d = Number(x[2]); if (d > a.today && d <= a.dim) return true; }
    return false;
  };
  const kept = src.split(/(?<=[。．\n])/).filter(s => s.trim() && !isFuture(s));
  return kept.join('').replace(/\n{3,}/g, '\n\n').trim();
}

// ★ trial837: 念のための網。月の途中に作った文に「予定4回のうち3回ご利用」「4回中3回のご利用」が残っていたら、「3回ご利用」に直す
//   (利用・通所・参加・出席・来所 の回数のときだけ。「3回のうち1回は早退」のような ほかの数え方は そのまま)
export function monMidCount(text, asOf) {
  const src = String(text == null ? '' : text); const a = asOf || {};
  if (!src.trim() || !a.mid) return src;
  return src.replace(/(までの)?\s*(?:ご?予定(?:の|は)?\s*)?[0-9０-９]+\s*回\s*(?:のうち|中)[、,]?\s*([0-9０-９]+)\s*回(?=\s*(?:の|を)?\s*(?:ご利用|利用|通所|ご参加|参加|出席|来所))/g,
    (_m, made, k) => `${made ? 'までに' : ''}${k}回`);
}
