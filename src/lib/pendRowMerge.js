// ★ 2026-12-04 未送信の提供記録の行(送れなかった分)を 1 行にまとめる計算だけ(画面や通信に触れない)。
//   端末は「変わった項目だけ」を送り、運動の○のような入れ物の項目(exercises など)は「変わった鍵だけ」を送る。
//   送れなかった行どうしを丸ごと置き換えでまとめると、後の行に無い鍵(先に付けた○)が落ちて、
//   電波が戻っても最後にさわった分しか届かなかった(血圧のような 1 つの値は最後の値が残るので届く)。
//   決まり:
//   ・入れ物どうしは鍵ごとに合わせる(同じ鍵は項目の時刻が新しい方。時刻が分からなければ後から来た方 b)
//   ・1 つの値・並び(配列)は、項目の時刻が新しい方。時刻が分からなければ後から来た方 b
//   ・消した印('')も 1 つの値として残す(サーバーで消すため)
//   ・項目の時刻(_fieldTs)は新しい方
//   ・2026-12-05: 鍵ごとの時刻(_fieldTs の「項目名#鍵」)が両方にある鍵は、その時刻が新しい方。鍵ごとの時刻も新しい方を残す
const _isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const _ts = (row, k) => { const t = row && row.data && row.data._fieldTs ? Number(row.data._fieldTs[k]) : NaN; return Number.isFinite(t) ? t : null; };

export function mergePendingRow(a, b) {
  const da = (a && a.data) || {}, db = (b && b.data) || {};
  const d = { ...da, ...db };
  const ft = { ...(da._fieldTs || {}), ...(db._fieldTs || {}) };
  Object.keys(da).forEach(k => {
    if (k === '_fieldTs' || !(k in db)) return;
    const ta = _ts(a, k), tb = _ts(b, k);
    const aNewer = ta != null && tb != null && ta > tb;
    if (_isObj(da[k]) && _isObj(db[k])) {
      const m = aNewer ? { ...db[k], ...da[k] } : { ...da[k], ...db[k] };
      Object.keys(da[k]).forEach(kk => { if (!(kk in db[k])) return; const sa = _ts(a, k + '#' + kk), sb = _ts(b, k + '#' + kk); if (sa != null && sb != null) m[kk] = sa > sb ? da[k][kk] : db[k][kk]; });
      d[k] = m;
    }
    else if (aNewer) d[k] = da[k];
    if (ta != null && (tb == null || ta > tb)) ft[k] = da._fieldTs[k];
  });
  Object.keys(da._fieldTs || {}).forEach(x => { if (x.indexOf('#') > 0 && Number(da._fieldTs[x]) > (Number(ft[x]) || 0)) ft[x] = da._fieldTs[x]; });
  if (Object.keys(ft).length) d._fieldTs = ft; else delete d._fieldTs;
  return { ...(a || {}), ...(b || {}), data: d };
}
