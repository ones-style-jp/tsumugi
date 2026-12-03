// ★ 2026-11-30 trial667(本部「複数日で作成してたら今回分だけなのか選択なのか、全部に反映させるのか確認してほしい。予定やタスクも同様」)
//   予定・タスク・申し送り(scheduleEvents の 1 行)を直すとき、「どの日の分を直すか」を決めるための計算だけを置く(画面・保存は App.jsx)。
//   ・何日か続くもの(date〜endDate)と、複製で作った同じ内容のもの(copyOf が同じ) = 日を選んで直せる
//   ・繰り返し(repeat) = この回だけ／この日から先／すべて
//   行を分けるときは、元の行は番号をそのまま(残る日だけに縮める)、直した日の分は新しい番号の行にする。
//   同期は番号ごと(新しい方が勝つ・削除の印が勝つ)なので、元の行を消して作り直すことはしない。

const _add = (iso, n) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return String(iso || '');
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(n || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const _str = (v) => (v === undefined || v === null) ? '' : String(v);

export const evIsRepeat = (e) => !!(e && e.repeat && e.repeat !== 'none');
// 繰り返しでない行の「終わりの日」。タスクは 1 日だけ(endDate を持たない決まり)
export const evEndOf = (e) => (e && e.date && e.endDate && String(e.endDate) > String(e.date) && e.kind !== 'task') ? String(e.endDate) : _str(e && e.date);
// 繰り返しでない行が出る日(「この日だけ消す」で消した日 skipDates を除く)。繰り返しは空
export const evDaysOf = (e) => {
  if (!e || !e.date || evIsRepeat(e)) return [];
  const end = evEndOf(e); const sk = new Set((Array.isArray(e.skipDates) ? e.skipDates : []).map(String));
  const out = []; let d = String(e.date), n = 0;
  while (d <= end && n++ < 400) { if (!sk.has(d)) out.push(d); d = _add(d, 1); }
  return out;
};
// keep の日だけを残した行(番号はそのまま)。端は date/endDate を縮め、途中の抜けは skipDates。残る日が無ければ null
export const evKeepDays = (e, keep) => {
  const ks = new Set((keep || []).map(String)); const days = evDaysOf(e).filter(d => ks.has(d));
  if (!days.length) return null;
  const out = { ...e, date: days[0] }; delete out.endDate; delete out.skipDates;
  if (days.length > 1) {
    out.endDate = days[days.length - 1];
    const has = new Set(days); const inner = []; let d = _add(days[0], 1), n = 0;
    while (d < out.endDate && n++ < 400) { if (!has.has(d)) inner.push(d); d = _add(d, 1); }
    if (inner.length) out.skipDates = inner;
  }
  return out;
};
// 中身(keys)が同じか。空・未設定は同じに数える
export const evSameContent = (a, b, keys) => (keys || []).every(k => _str(a && a[k]) === _str(b && b[k]));
// base と「同じもの」として並べる行 = 元(copyOf か自分の番号)が同じ・繰り返しでない・中身が同じ(1 つずつ直した写しは入れない)
export const evScopeGroup = (list, base, keys, same) => {
  if (!base || evIsRepeat(base)) return [];
  const root = base.copyOf || base.id;
  return (Array.isArray(list) ? list : []).filter(r => r && r.id != null && !evIsRepeat(r) && (r.copyOf || r.id) === root && (!same || same(r)) && (r.id === base.id || evSameContent(r, base, keys)));
};
// 並べる行の「日」の一覧 [{id, iso}](日付の順)
export const evScopeOcc = (group) => {
  const out = []; (group || []).forEach(r => evDaysOf(r).forEach(iso => out.push({ id: r.id, iso })));
  return out.sort((a, b) => a.iso.localeCompare(b.iso) || _str(a.id).localeCompare(_str(b.id)));
};
// sel = { 行の番号: [直す日] }。patch = 直す中身(または 行 → 中身 の関数)。
//   その行の日をすべて選んだ → その行をそのまま書きかえる(番号は同じ)
//   一部だけ選んだ → 元の行は選ばなかった日だけに縮める(番号は同じ)。選んだ日は新しい番号の行にして中身を入れる(copyOf = 元)
//   opts: mkId(行)=新しい番号 / now=保存の時刻 / drop=新しい行に持たせない項目 / extra=新しい行に入れる項目
export const evApplyScope = (list, sel, patch, opts = {}) => {
  const out = []; const changed = []; const created = [];
  (Array.isArray(list) ? list : []).forEach(rec => {
    const picked = rec && rec.id != null && sel ? sel[rec.id] : null;
    if (!Array.isArray(picked) || !picked.length || evIsRepeat(rec)) { out.push(rec); return; }
    const days = evDaysOf(rec); const ps = new Set(picked.map(String)); const hit = days.filter(d => ps.has(d));
    if (!hit.length) { out.push(rec); return; }
    const pv = (typeof patch === 'function' ? patch(rec) : patch) || {};
    if (hit.length === days.length) { const nx = { ...rec, ...pv, _savedAt: opts.now }; out.push(nx); changed.push(nx); return; }
    const rest = evKeepDays(rec, days.filter(d => !ps.has(d))); const part = evKeepDays(rec, hit);
    const nx = { ...part, ...pv, id: opts.mkId(rec), copyOf: rec.copyOf || rec.id, ...(opts.extra || {}), _savedAt: opts.now };
    (opts.drop || []).forEach(k => { delete nx[k]; });
    out.push({ ...rest, _savedAt: opts.now }); out.push(nx); created.push(nx);
  });
  return { list: out, changed, created };
};
const _REP_KEYS = ['repeat', 'repeatEvery', 'repeatUntil', 'monthlyNthWeeks', 'skipDates', 'endDate'];
// 繰り返しの「この回だけ」。base = 元の行(その日を消した日に足す・番号は同じ) / one = その日 1 回分の新しい行(繰り返しなし)
//   タスクの済みは、その回の分だけ新しい行へ持っていく
export const evSplitOccurrence = (rec, iso, patch, opts = {}) => {
  if (!rec || !iso || !evIsRepeat(rec)) return null;
  const sk = Array.from(new Set([...(Array.isArray(rec.skipDates) ? rec.skipDates : []).map(String), String(iso)])).sort();
  const base = { ...rec, skipDates: sk, _savedAt: opts.now };
  const one = { ...rec, ...(patch || {}), id: opts.mkId(rec), date: String(iso), copyOf: rec.copyOf || rec.id, ...(opts.extra || {}), _savedAt: opts.now };
  _REP_KEYS.forEach(k => { delete one[k]; });
  delete one.done; if (rec.done) { const dn = {}; Object.keys(rec.done).forEach(k => { if (k === iso || k.startsWith(`${iso}#`)) dn[k] = rec.done[k]; }); if (Object.keys(dn).length) one.done = dn; } // ★ trial682: チェック項目の印(日付#項目)も
  return { base, one };
};
// 繰り返しの「この日から先すべて」。base = 元の行(前の日で終わり・番号は同じ) / tail = その日から始まる新しい行(繰り返しは同じ)
//   その日が最初の回(かそれより前)なら null(分ける意味がない = すべてを直す)
export const evSplitFrom = (rec, iso, patch, opts = {}) => {
  if (!rec || !iso || !evIsRepeat(rec) || String(iso) <= String(rec.date)) return null;
  const sk = (Array.isArray(rec.skipDates) ? rec.skipDates : []).map(String);
  const base = { ...rec, repeatUntil: _add(iso, -1), _savedAt: opts.now };
  const skB = sk.filter(d => d < iso); if (skB.length) base.skipDates = skB; else delete base.skipDates;
  const tail = { ...rec, ...(patch || {}), id: opts.mkId(rec), date: String(iso), copyOf: rec.copyOf || rec.id, ...(opts.extra || {}), _savedAt: opts.now };
  const skT = sk.filter(d => d >= iso); if (skT.length) tail.skipDates = skT; else delete tail.skipDates;
  delete tail.done;
  if (rec.done) { const dn = {}; Object.keys(rec.done).forEach(k => { if (k >= iso) dn[k] = rec.done[k]; }); if (Object.keys(dn).length) tail.done = dn; }
  return { base, tail };
};
