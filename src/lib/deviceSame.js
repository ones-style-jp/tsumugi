// つむぎ: 「同じ端末の別のブラウザ」を見分ける手がかり(2026-12-08 trial703)
//   本部「同意と同じように、端末名も Safari と Chrome で毎回聞かれないようにできる?」
//   同意は人(アカウント)に付くのでサーバーが覚えられるが、端末名はブラウザの保存先に付く。同じ iPhone でも Safari・Chrome・ホーム画面のアプリは
//   保存先が別々で、サイトの側からは同じ端末だと分からない(Apple が分からないようにしている)。
//   そこで「同じ職員 ID」+「同じ種類・同じ画面の大きさ」の端末がこの店舗に 1 つだけあるスマホは、同じ端末とみて前の名前をそのまま使う。
//   iPad・パソコンは、同じ機種を同じ ID で何台も使うお店があるので決めつけない(候補の先頭に出すだけ・今までどおり聞く)。

// 種類と画面の大きさ。例: 'iphone:393x852@3'。iPad の Safari は Mac と名乗るので、指で触れる Mac は iPad とみる
export function tsuDeviceSigOf({ ua, touch, w, h, dpr } = {}) {
  const u = String(ua || ''); const tp = Number(touch) || 0;
  const kind = /iPhone|iPod/.test(u) ? 'iphone'
    : (/iPad/.test(u) || (/Macintosh/.test(u) && tp > 1)) ? 'ipad'
    : /Android/.test(u) ? (/Mobile/.test(u) ? 'android' : 'androidtab')
    : /Windows/.test(u) ? 'win' : /Macintosh/.test(u) ? 'mac' : 'other';
  const a = Math.round(Number(w) || 0), b = Math.round(Number(h) || 0); if (!a || !b) return '';
  const r = Math.round((Number(dpr) || 1) * 100) / 100;
  return `${kind}:${Math.min(a, b)}x${Math.max(a, b)}@${r}`;
}
export const tsuSigIsPhone = (sig) => /^(iphone|android):/.test(String(sig || ''));
// 職員 ID はそのまま置かず、短い印にする(照らし合わせるだけ)
export function tsuWhoHash(username) { const t = 'tsu-who|' + String(username || ''); let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const _named = (v) => !!(v && v.name && v.name !== '名称未設定の端末' && v.name !== '管理局');
// d = 端末の控え(diag_<店舗>)・id = この端末の印・who = { sig, sid }。
//   cands = 同じ職員 ID・同じ種類と画面の端末が使っている名前(新しい順・重なりなし)
//   name  = スマホで、cands が 1 つだけのとき、その名前(聞かずに使う)。ほかは null
export function deviceNameSameGuess(d, id, who) {
  if (!d || typeof d !== 'object' || !who || !who.sig || !who.sid) return { name: null, cands: [] };
  const keys = Object.keys(d).filter(k => !k.startsWith('__') && k !== id && _named(d[k]) && d[k].sig === who.sig && d[k].sid === who.sid)
    .sort((a, b) => (Number(d[b].at) || 0) - (Number(d[a].at) || 0));
  const cands = [...new Set(keys.map(k => String(d[k].name)))];
  return { name: (tsuSigIsPhone(who.sig) && cands.length === 1) ? cands[0] : null, cands };
}
