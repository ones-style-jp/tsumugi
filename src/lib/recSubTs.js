// ★ 2026-12-05 提供記録の「入れ物の項目」(運動の○ exercises など)を、鍵ごとの時刻で合わせる計算だけ(画面や通信に触れない)。
//   これまで時刻は項目ごと(_fieldTs.exercises)に 1 つだけだった。そのため 2 台で同じ方の別の運動に ○ を付け、
//   片方の通信が切れていた(遅れていた)とき、
//     ・届いた行の方が新しい → 届いた行の鍵で全部上書き(空の鍵も)= 自分がいま付けた ○ が消える
//     ・サーバーは「古い時刻の行」の中身を捨てる = 通信が戻っても ○ が届かない
//   という形で、通信が切れていた端末の ○ だけが消えていた(試験店舗の 2 台で再現)。
//   決まり(recSubTs.test.js の「何台かの端末を乱数で動かす」で、どの端末も最後はクラウドと同じになることを確かめている):
//   ・鍵ごとの時刻は _fieldTs の中に「項目名#鍵」で持つ(整数だけ。サーバーは _fieldTs の鍵を大きい方で残すのでそのまま保たれる)
//   ・どちらにも鍵の時刻が無い項目は、これまでどおり項目の時刻で比べる(以前の記録は今までと同じ動き)
//   ・鍵の時刻がある項目は「クラウドの行が正。手元を残すのは、手元の鍵の時刻がクラウドより新しい鍵だけ」
//       - クラウドの行が「項目を丸ごと書いた」(項目の時刻が鍵の時刻のどれよりも新しい = 古い版の端末・SQL での直し)なら、その項目の時刻も鍵の時刻として比べる
//       - 手元が覚えている「丸ごと書いた時刻」は比べない(クラウドの前の状態の写しにすぎず、後から届いた行の方が新しい)
//       - 同じ時刻ならクラウドの行(手元の項目の時刻は自分が別の鍵を書いても上がるので、「空でない方」にすると、ほかの端末が消した ○ がこの端末にだけ残る)
//       - クラウドの行に「鍵の時刻だけあって値が無い」鍵は、その時刻で空(サーバーは古い時刻の行の中身を捨てても鍵の時刻は記録する)
//       - 合わせたあとの時刻は、鍵ごとに大きい方(丸ごと書いた時刻に引き上げない)
//   ・前に読んだ行より古い状態の行が後から届くことがある(リアルタイムの知らせと定期の読み込みの前後)。サーバーの項目の時刻は増えるだけなので、
//     前に読んだ行の項目の時刻(seen)より小さい行は、その項目について古い → 手元のまま(receiveRow の opt.seen)
//   ・この端末が送った鍵は「控え」(createSubPend)に入れ、クラウドの行で届いたと確かめるまで持つ。
//     サーバーは古い時刻の行の中身を捨てても、鍵の時刻だけは記録する。届いた行が「鍵の時刻は同じなのに値が違う」なら、
//     入らなかったということ → 鍵の時刻を 1 つ進めて、その鍵だけ送り直す(receiveRow。サーバーは項目の時刻が同じ行なら受け取る)
//   ・ほかの端末が後からその鍵を書いていたら(鍵の時刻が新しい・後から丸ごと書いた)、控えを外してクラウドに従う
//   残る限り:
//   ・サーバーは行を項目の時刻で受け取るので、項目の時刻が新しい行に入っていた古い鍵が、ほかの端末の後の値を上書きすることがある
//     (同じ鍵を 2 台でさわったとき。どの端末も最後はクラウドの値にそろう)
//   ・古い版の端末は項目を丸ごと書く → その前に通信が切れた端末で付けた ○ は、古い版の端末の後の保存に負ける(全端末を新しい版にそろえる)
//   ・SQL でこの項目を直すときは _fieldTs の項目の時刻も進める(進めないと、端末は「前に読んだ行より古い」と見る)
export const SUB_SEP = '#';
export const SUBPEND_LS = 'tsumugiSubPend_v1';
export const SUBPEND_IDB = 'subpend';
export const SUBPEND_MAX_AGE_MS = 8 * 24 * 60 * 60 * 1000; // 8 日たっても確かめられない控えはあきらめる
export const SUBPEND_MAX = 2000;
export const SUBPEND_MAX_BUMPS = 30; // ★ 2026-12-10: 同じ鍵の送り直し(鍵の時刻を進める)はここまで。超えたらあきらめてクラウドの行に従う(何かの食い違いで止まらなくなるのを防ぐ)
export const SUBPEND_GRACE_MS = 20000; // 送った行が届く前の(古い)行を読んだだけ、と見なす時間。これを過ぎても鍵の時刻が記録されていなければ送り直す
export const subTsKey = (k, kk) => k + SUB_SEP + kk;
const _isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const _emp = (v) => v == null || v === '';
const _num = (v) => Number(v) || 0;
// ★ 2026-12-10: 値が「組」(個別運動の欄 = { itemId, value })のとき、クラウド(jsonb)は鍵を並べかえて返す({ value, itemId })。
//   並び順のまま比べると「鍵の時刻は同じなのに値が違う = 入らなかった」と見なし、鍵の時刻を 1 つ進めて送り直す → 返ってきた行でまた同じ、が止まらなかった
//   (テスト店舗の診断の記録で、同じ 10 行を毎秒送り直していた)。鍵の並び順は見ないで比べる
const _canon = (v) => { if (Array.isArray(v)) return v.map(_canon); if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(k => { if (v[k] !== undefined) o[k] = _canon(v[k]); }); return o; } return v; };
const _same = (a, b) => { if (_emp(a) && _emp(b)) return true; try { return JSON.stringify(_canon(a ?? null)) === JSON.stringify(_canon(b ?? null)); } catch { return false; } };
const _fts = (r) => (r && r._fieldTs && typeof r._fieldTs === 'object') ? r._fieldTs : {};

/** その項目の鍵の時刻のうち、いちばん新しいもの(無ければ 0) */
export function maxSubTs(fts, k) {
  const p = k + SUB_SEP; let m = 0;
  Object.keys(fts || {}).forEach(x => { if (x.indexOf(p) === 0) { const t = _num(fts[x]); if (t > m) m = t; } });
  return m;
}

/** 保存のとき: 入れ物の項目で、値が変わった鍵に時刻を刻む(fts を書き換える)。刻んだ鍵の数を返す(空↔未入力は変わっていない扱い) */
export function stampSubKeys(fts, k, oldVal, newVal, now) {
  if (!_isObj(newVal)) return 0;
  const o = _isObj(oldVal) ? oldVal : {};
  let n = 0;
  new Set([...Object.keys(o), ...Object.keys(newVal)]).forEach(kk => { if (!_same(o[kk], newVal[kk])) { fts[subTsKey(k, kk)] = now; n++; } });
  return n;
}

/** 送る行(変わった鍵だけ)に、その鍵の時刻を添える */
export function subStampsFor(srcFts, k, partial) {
  const out = {};
  if (!_isObj(partial)) return out;
  Object.keys(partial).forEach(kk => { const t = _num((srcFts || {})[subTsKey(k, kk)]); if (t) out[subTsKey(k, kk)] = t; });
  return out;
}

/** 記録 2 つを項目の時刻で合わせる(base に incoming を重ねる)。入れ物の項目は鍵ごと。
 *  opt.subTie: 鍵の時刻が同じで値が違うときに採る側 'incoming' | 'base'(クラウドの行の側を指す)。無ければ空でない方 */
export function mergeRecTs(base, incoming, opt) {
  const b = base || {}, inc = incoming || {};
  const bF = _fts(b), iF = _fts(inc);
  const subTie = opt && opt.subTie;
  const out = { ...b };
  Object.keys(inc).forEach(k => {
    if (k === 'id' || k === '_savedAt' || k === '_fieldTs') return;
    const iv = inc[k], bv = b[k];
    const ift = _num(iF[k]), bft = _num(bF[k]);
    const iObj = _isObj(iv), bObj = _isObj(bv);
    if (iObj || bObj) {
      const bo = bObj ? bv : {}, io = iObj ? iv : {};
      const iMax = maxSubTs(iF, k), bMax = maxSubTs(bF, k);
      if (!iMax && !bMax) {
        // 鍵の時刻がどちらにも無い(以前の記録・古い版) → これまでどおり
        if (ift > bft) { const m = { ...bo }; Object.keys(io).forEach(kk => { m[kk] = io[kk]; }); out[k] = m; return; }
        if (bft > ift) return;
        const m = { ...bo };
        Object.keys(io).forEach(kk => { const v2 = io[kk]; if (v2 !== undefined && v2 !== '') m[kk] = v2; else if (!(kk in m)) m[kk] = v2; });
        out[k] = m; return;
      }
      // 項目の時刻が鍵の時刻のどれよりも新しい = 項目を丸ごと書いた(古い版の端末・SQL での直し)→ 全部の鍵がその時刻
      const iBase = ift > iMax ? ift : 0, bBase = bft > bMax ? bft : 0;
      // 鍵の時刻どうしの比べ方(1 = 重ねる側, -1 = 土台)。クラウドの行が正で、手元を残すのは「手元の鍵の時刻がクラウドより新しい」鍵だけ。
      //   手元の「丸ごと書いた時刻」は比べない(クラウドの前の状態の写し。サーバーが後から受け取った行の方がいまの値)
      const cmp = (si0, sb0) => {
        if (subTie === 'incoming') return sb0 > Math.max(si0, iBase) ? -1 : 1;
        if (subTie === 'base') return si0 > Math.max(sb0, bBase) ? 1 : -1;
        const si = Math.max(si0, iBase), sb = Math.max(sb0, bBase);
        return si > sb ? 1 : (sb > si ? -1 : 0);
      };
      const m = { ...bo };
      Object.keys(io).forEach(kk => {
        const sk = subTsKey(k, kk);
        const si0 = _num(iF[sk]), sb0 = _num(bF[sk]);
        const sub = !!(si0 || sb0);
        const c = sub ? cmp(si0, sb0) : (ift > bft ? 1 : (bft > ift ? -1 : 0));
        if (c > 0) { m[kk] = io[kk]; return; }
        if (c < 0) return;
        // 同じ時刻で値が違う → クラウドの行の側(鍵の時刻が無い鍵も。手元の項目の時刻は自分が別の鍵を書いた時刻でも上がるので、
        //   「同じなら空でない方」のままだと、ほかの端末が消した ○ がこの端末にだけ残る)
        if (subTie === 'incoming') { m[kk] = io[kk]; return; }
        if (subTie === 'base') { if (!(kk in m) && !sb0) m[kk] = io[kk]; return; }
        const v2 = io[kk]; if (v2 !== undefined && v2 !== '') m[kk] = v2; else if (!(kk in m)) m[kk] = v2;
      });
      // 重ねる側に「鍵の時刻だけあって値が無い」鍵 = その時刻で空(サーバーは古い時刻の行の中身を捨てても鍵の時刻は記録する。消した印がそれに当たる)。
      //   これを見ないと、通信が切れていた端末の古い ○ が、ほかの端末が後から消したのにその端末にだけ残る
      const p = k + SUB_SEP;
      Object.keys(iF).forEach(sk => {
        if (sk.indexOf(p) !== 0) return;
        const kk = sk.slice(p.length);
        if (kk in io || !(kk in m) || _emp(m[kk])) return;
        const c = cmp(_num(iF[sk]), _num(bF[sk]));
        if (c > 0 || (c === 0 && subTie === 'incoming')) m[kk] = '';
      });
      out[k] = m; return;
    }
    if (ift > bft) { out[k] = iv; return; }
    if (bft > ift) return;
    if (iv !== undefined && iv !== '') out[k] = iv;
  });
  const mf = { ...bF };
  Object.keys(iF).forEach(k => { const t = _num(iF[k]); if (t > _num(mf[k])) mf[k] = t; });
  if (Object.keys(mf).length) out._fieldTs = mf;
  return out;
}

/** 読んだクラウドの行の、項目の時刻を覚える(鍵の時刻がある項目だけ)。seen を書き換える */
export function noteSeen(seen, server) {
  const sF = _fts(server);
  Object.keys(sF).forEach(sk => {
    const i = sk.indexOf(SUB_SEP); if (i <= 0) return;
    const k = sk.slice(0, i); const t = _num(sF[k]);
    if (t > _num(seen[k])) seen[k] = t;
  });
  return seen;
}

/** 送る行から「この保存で刻んだ鍵」(鍵の時刻 = at)を控えの形で取り出す。entries を書き換え、入れた数を返す */
export function pendFromRow(entries, row, at, wall) {
  const d = (row && row.data) || {}; const ft = _fts(d);
  let n = 0;
  Object.keys(ft).forEach(sk => {
    const i = sk.indexOf(SUB_SEP); if (i <= 0) return;
    if (_num(ft[sk]) !== _num(at) || !_num(at)) return;
    const k = sk.slice(0, i), kk = sk.slice(i + 1);
    if (!_isObj(d[k]) || !(kk in d[k])) return;
    entries[sk] = { t: _num(at), v: d[k][kk] == null ? '' : d[k][kk], at: _num(wall) };
    n++;
  });
  return n;
}

/**
 * クラウドの行(server)を手元の記録(local)に合わせる。
 *   pend: この記録の控え { '項目#鍵': { t: 鍵の時刻, v: 入れた値, at: 入れた時計の時刻 } } / null
 *   opt.serverBase: true = クラウドの行を土台にして手元を重ねる(起動時の読み込み。1 つの値の項目はこれまでどおり手元の空でない方)
 *   opt.queued: この記録の、まだ送っていない(返事待ちの)行。そこに同じ鍵が入っていれば送り直さない
 *   opt.now: 時計の時刻
 *   opt.seen: この記録について、前に読んだクラウドの行の項目の時刻 { 項目: 時刻 }(端末が開いているあいだだけ持つ。この関数が書き足す)。
 *             それより小さい項目の時刻の行は、前に読んだ行より古い状態 → その項目は手元のまま
 * 返り値 { merged, reassert: 送り直す行 | null, pend: 残った控え | null, pendChanged }
 */
export function receiveRow(local, server, pend, opt) {
  const o = opt || {};
  const S = server || {};
  const sF = _fts(S);
  const L = { ...(local || S) };
  L._fieldTs = { ..._fts(local || S) };
  const now = _num(o.now);
  const qd = (o.queued && o.queued.data) || null; const qF = qd ? _fts(qd) : {};
  const left = {}; let pendChanged = false;
  const again = []; // 送り直す鍵 [k, kk, sk, 値, 鍵の時刻]
  Object.keys(pend || {}).forEach(sk => {
    const e = pend[sk]; const i = sk.indexOf(SUB_SEP);
    if (!e || i <= 0 || !_num(e.t)) { pendChanged = true; return; }
    const k = sk.slice(0, i), kk = sk.slice(i + 1);
    const t = _num(e.t), sS = _num(sF[sk]);
    const sTop = _num(sF[k]), sMax = maxSubTs(sF, k);
    const sEff = Math.max(sS, sTop > sMax ? sTop : 0);
    const sv = _isObj(S[k]) ? S[k][kk] : undefined;
    if (sEff > t) { pendChanged = true; return; }                       // ほかの端末が後から書いた → クラウドに従う
    if (sS === t && (_same(sv, e.v))) { pendChanged = true; return; }   // 届いた
    let t2 = t, bumped = false;
    if (sS === t) { t2 = t + 1; bumped = true; pendChanged = true; }    // 鍵の時刻だけ記録されて、値は入らなかった → 1 つ進めて送り直す
    const tries = _num(e.n) + (bumped ? 1 : 0);
    if (bumped && tries > SUBPEND_MAX_BUMPS) return;                    // 何度送り直しても入らない → あきらめてクラウドの行に従う(控えから外す)
    left[sk] = bumped ? { ...e, t: t2, n: tries } : e;
    const cur = _isObj(L[k]) ? L[k] : {};
    if (!(kk in cur) || !_same(cur[kk], e.v)) L[k] = { ...cur, [kk]: e.v }; // 手元は、この端末が入れた値
    if (_num(L._fieldTs[sk]) < t2) L._fieldTs[sk] = t2;
    if (_num(L._fieldTs[k]) < t2) L._fieldTs[k] = t2;
    if (_same(sv, e.v)) return;                                         // 値は同じ(鍵の時刻がまだ記録されていないだけ)→ 待つ
    const inQueue = !!(qd && _isObj(qd[k]) && (kk in qd[k]) && _num(qF[sk]) >= t2);
    if (inQueue) return;                                                // これから送る行に入っている
    if (!bumped && !(now && _num(e.at) && now - _num(e.at) > SUBPEND_GRACE_MS)) return; // 送った行が届く前の行を読んだだけ(届けばもう一度この行が来る)
    again.push([k, kk, sk, e.v, t2]);
  });
  const merged = o.serverBase ? mergeRecTs(S, L, { subTie: 'base' }) : mergeRecTs(L, S, { subTie: 'incoming' });
  // 前に読んだ行より古い状態の行 → その項目は手元のまま(同じ鍵の時刻のまま値だけ違う古い行で、手元を巻き戻さない)
  if (o.seen && local) {
    Object.keys(o.seen).forEach(k => { if (_num(sF[k]) < _num(o.seen[k]) && (k in L)) merged[k] = L[k]; });
  }
  if (o.seen) noteSeen(o.seen, S);
  let reassert = null;
  if (again.length && merged.id != null) {
    const data = {}, ft = {};
    again.forEach(([k, kk, sk, v, t2]) => {
      (data[k] = data[k] || {})[kk] = v == null ? '' : v;
      ft[sk] = t2;
      // 項目の時刻はクラウドの行に合わせる(同じ時刻の行は受け取られ、鍵ごとに重なる)。手元の項目の時刻は使わない(ほかの鍵まで「丸ごと書いた」扱いにしない)
      ft[k] = Math.max(_num(ft[k]), _num(sF[k]), t2);
    });
    data._fieldTs = ft;
    reassert = { id: String(merged.id), patientId: merged.patientId ?? null, recDate: null, data };
  }
  return { merged, reassert, pend: Object.keys(left).length ? left : null, pendChanged };
}

/**
 * 「この端末が送って、まだ届いたと確かめていない鍵」の控え。端末に残す(localStorage と IndexedDB)。
 * env: ls { get, set → 書けたら true, remove } / idbWrite(key, valueOrNull) / idbRead(key) / now()
 */
export function createSubPend(env) {
  const e = env || {};
  const ls = e.ls || { get: () => null, set: () => false, remove: () => {} };
  const idbWrite = e.idbWrite || (() => {});
  const idbRead = e.idbRead || (async () => null);
  const now = e.now || (() => Date.now());
  const map = new Map(); // `${storeId}|${id}` -> { '項目#鍵': { t, v, at } }
  let dirty = false;
  const keyOf = (storeId, id) => storeId + '|' + String(id);
  const take = (arr) => {
    let n = 0;
    (Array.isArray(arr) ? arr : []).forEach(ent => {
      if (!Array.isArray(ent)) return;
      const [k, o] = ent; if (!k || !o || typeof o !== 'object') return;
      const cur = { ...(map.get(k) || {}) };
      Object.keys(o).forEach(sk => { const x = o[sk]; if (!x || !_num(x.t)) return; if (!cur[sk] || _num(cur[sk].t) < _num(x.t)) { cur[sk] = { t: _num(x.t), v: x.v, at: _num(x.at), ...(_num(x.n) ? { n: _num(x.n) } : {}) }; n++; } });
      if (Object.keys(cur).length) map.set(k, cur);
    });
    return n;
  };
  const save = () => {
    dirty = false;
    const t0 = now();
    [...map.entries()].forEach(([k, o]) => {
      Object.keys(o).forEach(sk => { if (t0 - _num(o[sk].at) > SUBPEND_MAX_AGE_MS) delete o[sk]; });
      if (!Object.keys(o).length) map.delete(k);
    });
    const arr = [...map.entries()].slice(-SUBPEND_MAX);
    try { idbWrite(SUBPEND_IDB, arr.length ? arr : null); } catch {}
    try {
      if (!arr.length) { ls.remove(SUBPEND_LS); return; }
      if (!ls.set(SUBPEND_LS, JSON.stringify(arr))) ls.remove(SUBPEND_LS); // 書けなかったら古い控えを残さない(IndexedDB の方が正)
    } catch {}
  };
  return {
    restoreLs() { try { const raw = ls.get(SUBPEND_LS); return raw ? take(JSON.parse(raw)) : 0; } catch { return 0; } },
    async restoreIdb() { try { return take(await idbRead(SUBPEND_IDB)); } catch { return 0; } },
    /** 送る行から、この保存で刻んだ鍵(鍵の時刻 = at)を控える */
    noteRows(storeId, rows, at) {
      let n = 0;
      (rows || []).forEach(r => {
        if (!r || r.id == null) return;
        const k = keyOf(storeId, r.id);
        const cur = { ...(map.get(k) || {}) };
        const c = pendFromRow(cur, r, at, now());
        if (c) { map.set(k, cur); n += c; }
      });
      if (n) save();
      return n;
    },
    get(storeId, id) { return map.get(keyOf(storeId, id)) || null; },
    /** 合わせたあとの控えを書き戻す(保存は save でまとめて) */
    put(storeId, id, entries) {
      const k = keyOf(storeId, id);
      if (entries && Object.keys(entries).length) map.set(k, entries); else map.delete(k);
      dirty = true;
    },
    drop(storeId, ids) { let n = 0; (ids || []).forEach(id => { if (map.delete(keyOf(storeId, id))) n++; }); if (n) save(); return n; },
    ids(storeId) { const p = storeId + '|'; const out = []; map.forEach((_, k) => { if (k.indexOf(p) === 0) out.push(k.slice(p.length)); }); return out; },
    save() { if (dirty) save(); },
    size() { let n = 0; map.forEach(o => { n += Object.keys(o).length; }); return n; },
  };
}
