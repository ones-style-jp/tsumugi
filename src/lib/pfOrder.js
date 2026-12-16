// ★ 2026-12-17(本部「書類をアップロードしたあと、前の書類を後から入れると順番がごちゃごちゃになる → 並び替えたい」)
//   個人ファイルの入れ所(カテゴリ / 契約・計画書の小分け)ごとの並び。
//   - 並びを手で変えたファイルには pfOrd(1, 2, 3 …・小さいほど上)が付く
//   - pfOrd の無いファイル(並びを変えたあとに足したもの・まだ一度も並べ替えていない所)は、今までどおり書類の日付の新しい順で上に
//   - 「日付の順に戻す」で pfOrd を外す
const dateOf = (f) => (f && (f.fileDate || String(f.uploadedAt || '').slice(0, 10))) || '';
const hasOrd = (f) => f && typeof f.pfOrd === 'number' && isFinite(f.pfOrd);

export function pfSort(list) {
  const a = (list || []).slice();
  a.sort((x, y) => {
    const ox = hasOrd(x), oy = hasOrd(y);
    if (ox !== oy) return ox ? 1 : -1; // 並べていない(新しく足した)方が上
    if (ox && oy && x.pfOrd !== y.pfOrd) return x.pfOrd - y.pfOrd;
    return dateOf(y).localeCompare(dateOf(x)) || String(y.uploadedAt || '').localeCompare(String(x.uploadedAt || ''));
  });
  return a;
}

// 見えている並び(pfSort のあと)で id を 1 つ上(dir=-1)/下(dir=+1)へ。返り値 = { id: 新しい pfOrd } (入れ所の全部に振り直す)・動かせなければ null
export function pfMove(sorted, id, dir) {
  const ids = (sorted || []).map(f => f.id);
  const i = ids.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return null;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  const out = {}; ids.forEach((k, n) => { out[k] = n + 1; });
  return out;
}

export const pfHasManual = (list) => (list || []).some(hasOrd);

// 月の見出し: 続いている同じ月を 1 つにまとめる(手で並べると同じ月が 2 か所に出ることがある)
export function pfMonthRuns(sorted) {
  const runs = [];
  for (const f of sorted || []) {
    const ym = dateOf(f).slice(0, 7);
    const key = ym.length === 7 ? ym : '不明';
    const last = runs[runs.length - 1];
    if (last && last.ym === key) last.files.push(f); else runs.push({ ym: key, files: [f] });
  }
  return runs;
}
