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
// ★ 2026-12-28 trial843(本部「月の途中で まだ残りの通所があるときは 回数を出さない。その方の最後の予定の日が終わってから作ったときは 回数を載せてよい」):
//   opt.noCount = その方の当月の予定が まだ残っている → 回数を書かせない(monNoCountRule)。opt.countOk = 月の途中でも 予定が全部終わっている → 「予定○回のうち○回」でよい
export function monNoCountRule() {
  return `・【この方は、当月の予定がまだ残っています】利用の回数・お休みの回数を、どの欄にも書かない（月が終わる前に数字を書くと、あとで回数が合わなくなるため）。「8回とも」「3回のうち2回」のように、通所の回数が分かる数え方もしない（「いずれも」「おおむね」と書く）。
・「○日までに」「○日時点で」「これまでのところ」とも書かない。「休まず」「予定どおり」「月を通して」など、月全体を言い切る言葉も使わない。月が終わってから読んでも おかしくない文にする（起きたことを、そのまま過去形で書く）。
・①は、回数に触れず、行った訓練の種類を中心に書く。お休みがあれば「発熱のためお休みされた日がありました」のように、理由だけを書く。`;
}
export function monMidRule({ m, today, dim, mid, planned, plannedSoFar, noCount, countOk }) {
  if (!mid) return noCount ? monNoCountRule() : '';
  const rest = Math.max(0, (Number(planned) || 0) - (Number(plannedSoFar) || 0));
  const head = `・【対象月はまだ途中】きょうは${m}月${today}日。材料は${m}月${today}日までの分だけ。${m}月${today + 1}日${today + 1 < dim ? `〜${dim}日` : ''}は実施日より後（まだ起きていない）。その日の利用・欠席・体調を書かない。`;
  if (noCount) return `${head}\n${monNoCountRule()}`;
  if (countOk) return `${head}\n・この方の当月の予定は、すべて終わっている。回数は「予定○回のうち○回ご利用」と、月が終わったときと同じ書き方でよい。`;
  return `・【対象月はまだ途中】きょうは${m}月${today}日。材料は${m}月${today}日までの分だけ。${m}月${today + 1}日${today + 1 < dim ? `〜${dim}日` : ''}は実施日より後（まだ起きていない）。その日の利用・欠席・体調を書かない。
・回数は「${m}月${today}日までに○回ご利用」と書く（○は通所実績の数字）。「予定○回のうち○回」「○回中○回」のように、予定の回数と並べて書かない${rest ? `（月の残りの予定 ${rest}回はまだ来ていないので、休んだように読めてしまう）` : ''}。お休みは、欠席・長期のお休みの記録がある回だけを「○回お休み」と書く。来ていない回を休みのように書かない。
・「月を通して」「1か月を通して」「今月も休まず」「皆勤」など、月が終わったあとのような言い方をしない。全体の様子は「${m}月${today}日までのところ」「これまでのところ」と書く。`;
}

// ★ trial837: 通所の回数の文(職員が読む 決まった文)。月の途中は 予定の回数と並べない
//   d = { month:'2026年12月', mid, asOfDay, planned, attended, shukseki, furikae, rinji, absent, kyushi }
export function monUseSentence(d) {
  const o = d || {}; const n = (v) => Number(v) || 0;
  const bd = [n(o.shukseki) ? `出席${n(o.shukseki)}回` : '', n(o.furikae) ? `振替${n(o.furikae)}回` : '', n(o.rinji) ? `臨時${n(o.rinji)}回` : ''].filter(Boolean).join('・');
  // ★ trial843: 当月の予定が まだ残っている方は 回数を書かない(あとで回数が合わなくなるため)
  if (o.noCount) return n(o.absent) + n(o.kyushi) ? `${o.month}は、お休みされた日もありました。` : '';
  if (!o.mid || o.countOk) return `${o.month}は予定${n(o.planned)}回のうち${n(o.attended)}回ご利用いただきました${bd ? `（${bd}）` : ''}。`;
  const abs = n(o.absent) + n(o.kyushi);
  return `${o.month}は${o.asOfDay}日までに${n(o.attended)}回ご利用いただきました${bd ? `（${bd}）` : ''}。${abs ? `お休みは${abs}回でした。` : ''}`;
}

// ★ trial837: AI に渡す「通所実績」の行。月の途中は 予定の回数(分母)を渡さない(渡すと「○回のうち○回」と書かれる)
//   d = 上と同じ + plannedSoFar ／ m = 対象月の数字
export function monAiUseLine(d, m) {
  const o = d || {}; const n = (v) => Number(v) || 0;
  const bd = `出席${n(o.shukseki)}回・振替${n(o.furikae)}回・臨時${n(o.rinji)}回`;
  // ★ trial843: 予定が残っている方には 数字を渡さない(渡すと 文に出る)
  if (o.noCount) return `${n(o.attended) === 0 ? '当月は、まだ通所がない。' : '当月に通所あり。'}この方の当月の予定は、まだ${Math.max(1, n(o.rest))}回残っている。このため、文には利用の回数・お休みの回数を書かない（数字は渡さない。下の「日ごとの記録」から数えて書くこともしない）。出席率も書かない`;
  if (!o.mid || o.countOk) return `予定${n(o.planned)}回（基本利用日の数・休業日を除く）のうち${n(o.attended)}回ご利用（${bd}）${n(o.attended) === 0 ? '　※当月は一度も通所なし' : ''}（文中で回数に触れるときはこの数字をそのまま使う。出席率は書かない）`;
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

// ★ 2026-12-28 trial843: 当月の予定が残っている方の文に 通所・お休みの回数が残っていたら外す(指示で止めきれなかったときの網)。
//   ・「8回とも」「全8回」→「いずれも」 ・「19日までに5回ご利用」→「ご利用」 ・「お休みは3回でした」→「お休みされた日がありました」
//   ・直しきれない文は、ほかに文が残るときだけ 文ごと落とす。体力測定の「5回から7回」や 血圧の高い日の回数は 触らない
const _USE = '(?:ご利用|利用|通所|ご参加|参加|出席|来所)'; const _N = '[0-9０-９]+';
const _RE_USECOUNT = new RegExp(`${_N}\\s*回(?:の|ほど|、)?\\s*${_USE}|${_USE}(?:は|が|も|回数は|の回数は)?\\s*(?:計|合計)?\\s*${_N}\\s*回(?!目|から|ずつ)|${_N}\\s*回(?:の|ほど)?\\s*(?:お休み|欠席|休まれ)|(?:お休み|欠席)(?:は|が|も)?\\s*(?:計|合計)?\\s*${_N}\\s*回(?!目)|${_N}\\s*回(?:とも|すべて|全て|のうち|中)|全\\s*${_N}\\s*回`);
export function monHasUseCount(text) { return _RE_USECOUNT.test(String(text == null ? '' : text)); }
export function monNoCount(text) {
  const src = String(text == null ? '' : text); if (!src.trim() || !_RE_USECOUNT.test(src)) return src;
  const fix = (t) => t
    .replace(new RegExp(`(?:ご?予定(?:の|は)?\\s*)?(?:${_N}\\s*回\\s*(?:のうち|中)[、,]?\\s*)?${_N}\\s*回\\s*の?\\s*${_USE}(?:でしたが|でしたものの|ではありましたが)、`, 'g'), '')
    .replace(new RegExp(`(?:ご?予定(?:の|は)?\\s*)?${_N}\\s*回\\s*(?:のうち|中)[、,]?\\s*${_N}\\s*回\\s*の?(?=\\s*を?\\s*${_USE})`, 'g'), '')
    .replace(new RegExp(`(?:${_N}\\s*月\\s*)?${_N}\\s*日(?:まで(?:に|で|の)?|時点で)[、,]?\\s*(?=${_N}\\s*回|${_USE})`, 'g'), '')
    .replace(new RegExp(`(?:全\\s*${_N}\\s*回|${_N}\\s*回)(?:の${_USE})?(?:とも|すべて|全て|のいずれも|いずれも)(?:で|に)?`, 'g'), 'いずれも')
    .replace(new RegExp(`全\\s*${_N}\\s*回の(${_USE})`, 'g'), '$1')
    .replace(new RegExp(`(?:計|合計)?\\s*${_N}\\s*回(?:の|ほど)?\\s*(${_USE})`, 'g'), '$1')
    .replace(new RegExp(`(?:お休み|欠席)(?:は|が|も)\\s*(?:計|合計)?\\s*${_N}\\s*回(でした|ありました|で、|あり、)`, 'g'), (_m, tail) => /、$/.test(tail) ? 'お休みされた日があり、' : 'お休みされた日がありました')
    .replace(new RegExp(`${_N}\\s*回(?:の|ほど)?\\s*(お休み|欠席|休まれ)`, 'g'), '$1');
  const ss = src.split(/(?<=[。．\n])/).filter(x => x.trim()); const out = [];
  ss.forEach(x => { if (!_RE_USECOUNT.test(x)) { out.push(x); return; } const y = fix(x); out.push(_RE_USECOUNT.test(y) ? null : y); });
  const kept = out.filter(x => x != null);
  // 直しきれない文は 落とす。全部落ちるときは、直せるところまで直した文を返す(空にしない)
  return (kept.length ? kept.join('') : ss.map(fix).join('')).trim();
}
