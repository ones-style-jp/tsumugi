// ★ 2026-12-21(本部「ほかの所にも 年またぎの不具合があれば 全部探して、年も付けるように」):
//   提供記録の日付は「M月D日」+ year、振替の特記(「1月5日へ振替」「12月28日分振替」)・月間表の印(「振(12/28)」)には年が無い。
//   年を当てる決まりを 1 か所に。
//   - mdNearYear / mdNearIso: 基準の日(baseIso)にいちばん近い年(前の年・同じ年・次の年のうち)。振替の元と先・欠席と振替日のように
//     「基準の日の前後 数週間」にある日付に使う(12/28 の欠席 → 1/5 へ振替、1/5 の振替 → 元は 12/28)
//   - recYearOf: 記録の年。year が無い古い記録は 番号(tr_<利用者>_<年>_<月>_<日>)から(月日が記録の日付と合うときだけ)。無ければ null
//   - recOnDay: 記録が その年のその日(M月D日)のものか。年の分からない古い記録は どの年にも合う(前からの決まり)
//   連絡帳の「次回」は 先の日だけを見るので lib/cbNextYear.js を使う
//   - recYearGuess: 記録の年(無ければ「今日から 2 か月先までで いちばん新しい年」。記録は過去か 少し先の予定なので)
//   - recYmd / recYmKey('YYYY-MM') / recDayNum(並べ替え用): 月ごとの集計・並べ替えは これで(月の数字だけで比べない)
//   - addMonthsClamp: N か月後(8/31 の 6 か月後は 2/28。setMonth のままだと 3/3 に飛ぶ)
//   - famTokkiOvOf: ご家族向けの特記の 表示/非表示(鍵が「M月D日」で年が無い)を、印を付けた時刻から年を見て読む
//   - jstDayOf: サーバー(UTC)で「日本の今日」
const _pad = (n) => String(n).padStart(2, '0');
export function mdNearYear(mm, dd, baseIso) {
  const m = Number(mm), d = Number(dd);
  const bm = String(baseIso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!bm || !m || !d) return bm ? Number(bm[1]) : new Date().getFullYear();
  const y = Number(bm[1]); const base = new Date(y, Number(bm[2]) - 1, Number(bm[3])).getTime();
  let best = y, bestDiff = Infinity;
  [y, y - 1, y + 1].forEach(c => { const diff = Math.abs(new Date(c, m - 1, d).getTime() - base); if (diff < bestDiff) { best = c; bestDiff = diff; } });
  return best;
}
export function mdNearIso(mdText, baseIso) {
  const t = String(mdText || '');
  // 年まで書いてある文字(2026/12/28・2026-12-28)は そのまま(「2026/12」を 月/日 と読み違えない)
  const full = t.match(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); if (full) return `${full[1]}-${_pad(+full[2])}-${_pad(+full[3])}`;
  const m = t.match(/(\d+)月\s*(\d+)日/) || t.match(/(?:^|[^\d\/])(\d{1,2})\/(\d{1,2})(?![\d\/])/); if (!m) return '';
  return `${mdNearYear(+m[1], +m[2], baseIso)}-${_pad(+m[1])}-${_pad(+m[2])}`;
}
export function recYearOf(r) {
  if (!r) return null;
  if (r.year != null && r.year !== '' && Number(r.year)) return Number(r.year);
  const im = String(r.id == null ? '' : r.id).match(/^tr_.*_(\d{4})_(\d{1,2})_(\d{1,2})$/);
  const dm = String(r.date || '').match(/(\d+)月\s*(\d+)日/);
  if (im && dm && Number(im[2]) === Number(dm[1]) && Number(im[3]) === Number(dm[2])) return Number(im[1]);
  // ★ 2026-12-25(本部「来年の 1 月が 前の年の 1 月と被らないように」): 番号が作った時刻(Date.now())の古い記録は、その時刻にいちばん近い年(記録は その日の前後に作る)
  const tn = (typeof r.id === 'number' || /^\d{13}$/.test(String(r.id == null ? '' : r.id))) ? Number(r.id) : 0;
  if (dm && tn > 1e12 && tn < 1e13) { const c = new Date(tn); return mdNearYear(+dm[1], +dm[2], `${c.getFullYear()}-${_pad(c.getMonth() + 1)}-${_pad(c.getDate())}`); }
  return null;
}
export function recOnDay(r, dateStr, year) {
  if (!r || r.date !== dateStr) return false;
  const ry = recYearOf(r);
  return ry == null || year == null || year === '' || ry === Number(year);
}

const _todayOf = (todayIso) => { const b = String(todayIso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); const t = b ? new Date(+b[1], +b[2] - 1, +b[3]) : new Date(); t.setHours(0, 0, 0, 0); return t; };
export function recYearGuess(r, todayIso) {
  const ry = recYearOf(r); if (ry != null) return ry;
  const t = _todayOf(todayIso); const y = t.getFullYear();
  const dm = String((r && r.date) || '').match(/(\d+)月\s*(\d+)日/); if (!dm) return y;
  // 番号が 作った時刻の古い記録は その時刻にいちばん近い年(記録は その日の前後に作る)
  if (r && typeof r.id === 'number' && r.id > 1e12) { const c = new Date(r.id); return mdNearYear(+dm[1], +dm[2], `${c.getFullYear()}-${_pad(c.getMonth() + 1)}-${_pad(c.getDate())}`); }
  return new Date(y, +dm[1] - 1, +dm[2]).getTime() > t.getTime() + 62 * 86400000 ? y - 1 : y;
}
export function recYmd(r, todayIso) {
  const dm = String((r && r.date) || '').match(/(\d+)月\s*(\d+)日/); if (!dm) return null;
  return { y: recYearGuess(r, todayIso), m: +dm[1], d: +dm[2] };
}
export function recYmKey(r, todayIso) { const x = recYmd(r, todayIso); return x ? `${x.y}-${_pad(x.m)}` : ''; }
export function recDayNum(r, todayIso) { const x = recYmd(r, todayIso); return x ? x.y * 10000 + x.m * 100 + x.d : 0; }
export function addMonthsClamp(date, n) {
  const x = new Date(date instanceof Date ? date.getTime() : date); if (isNaN(x.getTime())) return x;
  const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + Number(n || 0));
  x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return x;
}
// 時刻の無い印は 2026-11-19 より前に付けたもの(その後は かならず at が入る)
const FAM_OV_NOAT_LAST_YEAR = 2026;
export function famTokkiOvOf(ftoPid, dateKey, recId, year) {
  const o = (ftoPid && typeof ftoPid === 'object') ? ftoPid : {};
  const byDate = dateKey != null ? o[dateKey] : null;
  const ok = (ov) => {
    const y = Number(year); if (!y) return true;
    const dm = String(dateKey || '').match(/(\d+)月\s*(\d+)日/); if (!dm) return true;
    const at = Number(ov && ov.at) || 0;
    if (!at) return y <= FAM_OV_NOAT_LAST_YEAR;
    const a = new Date(at); const aIso = `${a.getFullYear()}-${_pad(a.getMonth() + 1)}-${_pad(a.getDate())}`;
    return mdNearYear(+dm[1], +dm[2], aIso) === y;
  };
  if (byDate && ok(byDate)) return byDate;
  const byId = recId != null ? o[recId] : null;
  return byId || {};
}
export function jstDayOf(isoOrMs) {
  const t = isoOrMs == null ? Date.now() : (typeof isoOrMs === 'number' ? isoOrMs : new Date(isoOrMs).getTime());
  return new Date((isNaN(t) ? Date.now() : t) + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

// ★ 2026-12-25(本部「表示に年は付けなくていいが、裏で 来年の 1 月が前の年の 1 月と被らないように」)
//   振替の特記(「12月28日AM分振替」「1月5日へ振替」)が その年のその日(iso)を指すか。特記の月日の年は 振替の記録の日にいちばん近い年。
//   「11月5日」の中の「1月5日」は別の日として読む。年の分からない古い記録は前どおり(月日だけ)
export function tokkiFuriRefersTo(r, iso) {
  const t = String((r && r.tokki) || ''); if (!t.includes('振替')) return false;
  const bm = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (!bm) return false;
  const ry = recYearOf(r); const rdm = String((r && r.date) || '').match(/(\d+)月\s*(\d+)日/);
  const rIso = (ry && rdm) ? `${ry}-${String(+rdm[1]).padStart(2, '0')}-${String(+rdm[2]).padStart(2, '0')}` : '';
  const re = /(?:^|[^0-9])(\d{1,2})月\s*(\d{1,2})日/g; let m;
  while ((m = re.exec(t))) { if (+m[1] !== +bm[2] || +m[2] !== +bm[3]) continue; if (!rIso || mdNearYear(+m[1], +m[2], rIso) === +bm[1]) return true; }
  return false;
}
//   月間表の印「振(M/D)」で その年のその日(iso)から振り替えたマス。返すのは 印のあるマスの日付(YYYY-MM-DD)の一覧。年は マスの年月にいちばん近い年
export function shiftFuriFromCells(monthlyShifts, pid, iso) {
  const bm = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (!bm) return [];
  const tag = `振(${+bm[2]}/${+bm[3]})`; const out = [];
  Object.entries(monthlyShifts || {}).forEach(([ym, mo]) => { const ymm = String(ym).match(/^(\d{4})-(\d{1,2})$/); if (!ymm) return; const dd = (mo && mo[pid]) || {};
    Object.keys(dd).forEach(k => { if (dd[k] !== tag) return; const dn = parseInt((String(k).split('_')[0]) || '0', 10); if (!dn) return;
      const cIso = `${ymm[1]}-${String(+ymm[2]).padStart(2, '0')}-${String(dn).padStart(2, '0')}`; if (mdNearYear(+bm[2], +bm[3], cIso) === +bm[1]) out.push(cIso); }); });
  return out;
}
