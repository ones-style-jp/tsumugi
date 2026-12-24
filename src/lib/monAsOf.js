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
export function monMidRule({ m, today, dim, mid, planned, plannedSoFar }) {
  if (!mid) return '';
  const rest = Math.max(0, (Number(planned) || 0) - (Number(plannedSoFar) || 0));
  return `・【対象月はまだ途中】きょうは${m}月${today}日。材料は${m}月${today}日までの分だけ。${m}月${today + 1}日${today + 1 < dim ? `〜${dim}日` : ''}は実施日より後（まだ起きていない）。その日の利用・欠席・体調を書かない。
・回数は「${m}月${today}日までの予定${plannedSoFar}回のうち、ご利用は何回」という数え方で書く。${rest ? `月の残りの予定（${rest}回）はまだ来ていないので、月全体の回数（${planned}回）と比べて「${planned}回のうち」と書かない。来ていない回を休みのように書かない。` : ''}`;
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
