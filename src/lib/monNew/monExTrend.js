// ★ 2026-12-28 trial845(本部「バイクが 6 分から 8 分に増えました とあるが、その 1 回だけなのか、ふだんは 6 分で 1 回だけ 8 分なのか、
//   最初は 6 分で そこからは ずっと 8 分なのかで ニュアンスが変わる。『6 分を行ったり、体調によって 8 分を行えたりしていました』のように」):
//   前は「前の月の最後の値 → 今月の最後の値」だけを AI に渡していた(1 回だけ 8 分の月も「6分→8分」になった)。
//   → 当月の通所ごとの値を 日付順に見て、どう推移したかを 言葉で渡す。
//   seq = 当月の値(日付順) ・ prev = 前月の値(日付順)。返すのは AI に渡す 1 行ぶんの説明(伝えることが無ければ '')
const _num = (v) => { const m = String(v == null ? '' : v).normalize('NFKC').match(/^\s*(-?\d+(?:\.\d+)?)/); return m ? Number(m[1]) : null; };
const _usual = (arr) => { const c = new Map(); arr.forEach(v => c.set(v, (c.get(v) || 0) + 1)); let best = null, bn = 0; arr.forEach(v => { if (c.get(v) >= bn) { best = v; bn = c.get(v); } }); return { v: best, varied: c.size > 1 }; };
export function monExPattern(seq, prev) {
  const now = (Array.isArray(seq) ? seq : []).map(v => String(v == null ? '' : v).trim()).filter(Boolean);
  const pv = (Array.isArray(prev) ? prev : []).map(v => String(v == null ? '' : v).trim()).filter(Boolean);
  if (!now.length) return '';
  const uniq = [...new Set(now)]; const cnt = (v) => now.filter(x => x === v).length; const pu = pv.length ? _usual(pv) : null;
  const head = pu ? `前月は${pu.varied ? 'おもに' : ''}${pu.v}／` : '';
  if (uniq.length === 1) {
    if (!pu || pu.v === uniq[0]) return ''; // 前月と同じで、月の中でも変わっていない
    if (now.length === 1) return `${head}今月は${uniq[0]}（今月の 1 回だけ。続くかは、まだ分からない）`;
    return `${head}今月は毎回${uniq[0]}（前月から変わって、そのまま続いている）`;
  }
  let desc = '';
  if (uniq.length === 2) {
    const [a, b] = uniq; const sw = now.indexOf(b); const single = now.slice(sw).every(x => x === b); // a…a b…b と 1 回だけ切り替わったか
    if (single && cnt(b) === 1) desc = `${a}で続け、最後の回だけ${b}（${b}が続いているかは、まだ分からない）`;
    else if (single && cnt(a) === 1) desc = `最初の回は${a}、その後は続けて${b}`;
    else if (single) desc = `月の初めは${a}、途中から${b}（その後は続けて${b}）`;
    else {
      const [m, n] = cnt(a) >= cnt(b) ? [a, b] : [b, a];
      if (cnt(n) === 1) desc = `ふだんは${m}。1回だけ${n}の日があった（その後は${m}に戻っている）`;
      else if (cnt(m) - cnt(n) <= 1) desc = `${a}の日と${b}の日があった（日によって違う）`;
      else desc = `${m}の日が多く、ときどき${n}の日があった（日によって違う）`;
    }
  } else {
    const ns = now.map(_num);
    if (ns.every(x => x != null)) {
      const up = ns.every((x, i) => i === 0 || x >= ns[i - 1]), down = ns.every((x, i) => i === 0 || x <= ns[i - 1]);
      const lo = now[ns.indexOf(Math.min(...ns))], hi = now[ns.indexOf(Math.max(...ns))];
      desc = up ? `${now[0]}から少しずつ増やし、月の終わりは${now[now.length - 1]}` : down ? `${now[0]}から少しずつ減らし、月の終わりは${now[now.length - 1]}` : `${lo}〜${hi}のあいだで、日によって違う`;
    } else desc = `日によって違う（${uniq.join('・')}）`;
  }
  return `${head}今月は${desc}`;
}
