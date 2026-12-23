// ★ 2026-12-23(本部「12/1 から管理者が変わっているのに、12/1 の日誌は前の管理者のまま」
//   「主の役職は 何日からがあるのに、副の役職には無い。役職も それぞれ 何日から何日まで があればいい」):
//   役職の期間(主の役職 / 副の役職 それぞれ いつから〜いつまで)を出して、あとから直す。
//   管理者の交代は 本部が承認した日から名簿の役職が変わる(承認が 1 日おくれると、交代の日の日誌は前の管理者のまま)。
//   名簿の「役職を変える…」は いまと同じ役職を選べないので、日付だけを直す入口が無かった。
//   担当職員(diarySettings.staff)の 1 行 = { role, role2, _from, _to, _roles:[{ until, role, role2 }] }(_roles = その日まで有効だった前の役職の組)
import { rosterNameKey } from './roster.js';
const dayShift = (iso, n) => { const d = new Date(String(iso) + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const segsOf = (st) => { const s0 = st || {}; const hist = (Array.isArray(s0._roles) ? s0._roles : []).filter(x => x && x.until).map(x => ({ until: String(x.until), role: x.role || '', role2: x.role2 || '' })).sort((a, b) => a.until.localeCompare(b.until)); return [...hist, { until: '', role: s0.role || '', role2: s0.role2 || '' }]; };
const fromSegs = (st, segs) => { const norm = segs.map(g => (g.role2 && g.role2 === g.role) ? { ...g, role2: '' } : g); const merged = []; norm.forEach(g => { const pz = merged[merged.length - 1]; if (pz && pz.role === g.role && pz.role2 === g.role2) merged[merged.length - 1] = g; else merged.push(g); });
  const last = merged[merged.length - 1]; const roles = merged.slice(0, -1).map(g => ({ until: g.until, role: g.role, role2: g.role2 })); const next = { ...(st || {}), role: last.role, role2: last.role2 }; if (roles.length) next._roles = roles; else delete next._roles; return next; };

// 項目(role = 主の役職 / role2 = 副の役職)ごとの期間。古い順。
//   [{ from, to, val }]  from '' = はじめから・to '' = 終わりなし(いまも)。副の役職が無い期間は val ''
export function staffRolePeriods(st, field) {
  const out = []; let from = '';
  segsOf(st).forEach(g => { const v = g[field] || ''; const pz = out[out.length - 1]; if (pz && pz.val === v) pz.to = g.until; else out.push({ from, to: g.until, val: v }); from = g.until ? dayShift(g.until, 1) : ''; });
  return out;
}
// 2 つの項目の期間から 行を組み直す
const fromPeriods = (st, main, sub) => {
  const cuts = Array.from(new Set([...main, ...sub].map(p => p.to).filter(Boolean))).sort();
  const at = (ps, b) => (ps.find(p => !p.to || (b && p.to >= b)) || ps[ps.length - 1]).val;
  return fromSegs(st, [...cuts, ''].map(b => ({ until: b, role: at(main, b), role2: at(sub, b) })));
};

// k 番めの期間(staffRolePeriods の並び)の いつから / いつまで を直す。返り値 { st } か { err, at }
//   主の役職: いつからだけ(いつまで = 次の役職が始まる前の日)。副の役職: いつから・いつまで(空 = はじめから / 終わりなし)
//   err = 'none'(その期間が無い)/ 'same'(変わっていない)/ 'future'(いつからが 今日より先)/ 'order'(いつまでが いつからより前)
//         'prev'(前の期間より前・at = 前の期間の始まり)/ 'next'(次の期間より後・at = 次の期間の終わり)/ 'needFrom' / 'needTo'(空にできない)/ 'fixed'(主の役職の いつまで・最初の いつから は直せない)
export function staffRolePeriodSet(st, field, k, newFrom, newTo, todayIso) {
  const other = field === 'role' ? 'role2' : 'role';
  const P = staffRolePeriods(st, field).map(p => ({ ...p })); const p = P[k];
  if (!p || (field !== 'role' && field !== 'role2')) return { err: 'none' };
  const nf = newFrom || '', nt = newTo || '';
  if (nf === p.from && nt === p.to) return { err: 'same' };
  if (nf && todayIso && nf > todayIso) return { err: 'future' };
  if (nf && nt && nt < nf) return { err: 'order' };
  const isMain = field === 'role';
  if (isMain && nt !== p.to) return { err: 'fixed' };
  let k2 = k; // 直したあとの この期間の番号
  // ---- いつから ----
  if (nf !== p.from) {
    if (k === 0) { // 最初の期間に いつからを付ける = その前は 役職なし(副の役職だけ)
      if (isMain || !p.val) return { err: 'fixed' };
      if (p.to && nf > p.to) return { err: 'order' };
      P.unshift({ from: '', to: dayShift(nf, -1), val: '' }); p.from = nf; k2 = 1;
    } else {
      const pv = P[k - 1];
      if (!nf) { if (k !== 1) return { err: 'needFrom' }; P.splice(0, 1); p.from = ''; k2 = 0; } // はじめから
      else {
        if (p.to && nf > p.to) return { err: 'order' };
        const pvStart = pv.from || ((k - 1 === 0 && st && st._from) || '');
        if (k - 1 > 0 && nf <= pv.from) return { err: 'prev', at: pv.from };
        if (k - 1 === 0 && pvStart && nf <= pvStart) { P.splice(0, 1); p.from = ''; k2 = 0; } // 在籍の始まりから その役職
        else { pv.to = dayShift(nf, -1); p.from = nf; }
      }
    }
  }
  // ---- いつまで(副の役職だけ) ----
  if (nt !== p.to) {
    const nx = P[k2 + 1];
    if (!nt) { // 終わりを消す = このまま続く(次が「副の役職なし」で終わりなしのときだけ)
      if (!nx || nx.val || nx.to) return { err: 'needTo' };
      P.splice(k2 + 1, 1); p.to = '';
    } else if (!nx) { P.push({ from: dayShift(nt, 1), to: '', val: '' }); p.to = nt; } // 終わりを付ける = 次の日から 副の役職なし
    else { if (nx.to && nt >= nx.to) return { err: 'next', at: nx.to }; p.to = nt; nx.from = dayShift(nt, 1); }
  }
  const O = staffRolePeriods(st, other);
  return { st: isMain ? fromPeriods(st, P, O) : fromPeriods(st, O, P) };
}

// ★ 2026-12-23(本部「名簿では 前の管理者は 11 月の最後の日までなのに、日誌では 12/1 も管理者でいる」):
//   名簿は「同じ名前で 今日の役職も同じ行」を 1 行しか出さない。管理者の交代は 同じ名前の管理者の行を ぜんぶ変えるので、
//   出ていない行(または「過去の職員」に移った行)に 前の日付の履歴が残り、日誌には その行の役職も出ていた。
//   同じ方の 同じ役職の行(ふたご)= 同じ名前で、その行の在籍の最後の日(在籍中なら今日)の主の役職が同じ行。役職ごとに 2 行ある兼務の方(主の役職がちがう)は ふたごではない
const roleAt = (st, iso) => segsOf(st).find(g => !g.until || g.until >= iso) || { role: '', role2: '' };
export function staffRoleTwins(staff, i, todayIso) {
  const arr = staff || []; const me = arr[i]; if (!me) return []; const k = rosterNameKey(me.name); if (!k) return [];
  const out = [];
  arr.forEach((x, j) => { if (j === i || !x || x._tempHelp || rosterNameKey(x.name) !== k) return;
    let d = (x._to && x._to < todayIso) ? x._to : todayIso; if (me._to && me._to < d) d = me._to;
    if ((roleAt(x, d).role || '') === (roleAt(me, d).role || '')) out.push(j); });
  return out;
}
// 役職の履歴が同じか
export const staffRoleSame = (a, b) => JSON.stringify(segsOf(a)) === JSON.stringify(segsOf(b));
// from の役職の履歴を to に写す(在籍・名前・id などは to のまま)
export function staffRoleCopy(from, to) {
  const n = { ...(to || {}), role: (from && from.role) || '', role2: (from && from.role2) || '' };
  if (from && Array.isArray(from._roles) && from._roles.length) n._roles = from._roles.map(x => ({ ...x })); else delete n._roles;
  return n;
}

// ★ 2026-12-23(本部「生活相談員や機能訓練指導員は 資格が必要なので、役職に足すときは 必ず資格を入力するように」):
//   資格が要る役職。足した方・その役職に変えた / 付けた方は、資格を入れるまで 保存を止める(前から資格が空の方は 印だけ・保存は止めない)
export const STAFF_QUAL_ROLES = ['生活相談員', '機能訓練指導員', '看護師'];
const hasQual = (st) => Array.isArray(st && st.quals) && st.quals.some(q => q && String(q).trim());
const needRoles = (st, todayIso) => { const a = roleAt(st, todayIso); return [...new Set([a.role, a.role2, st.role, st.role2].filter(r => STAFF_QUAL_ROLES.includes(r)))]; };
// その行で、資格が要るのに 資格が 1 つも無い役職(今日の主 / 副・これからの役職)
export function staffQualNeed(st, todayIso) { return (!st || hasQual(st)) ? [] : needRoles(st, todayIso); }
// 保存を止める行。同じ名前の行は 同じ方(どれかの行に資格があれば よい)。応援の方・1 日だけの手伝い・在籍の終わった方・名前の無い行は 見ない
export function staffQualNeedRows(draft, saved, todayIso) {
  const rows = (draft || []).filter(st => st && !st._tempHelp && String(st.name || '').trim());
  const qualOf = new Set(rows.filter(hasQual).map(st => rosterNameKey(st.name)));
  const sv = new Map((saved || []).filter(Boolean).map(x => [String(x.id), x])); const out = []; const seen = new Set();
  rows.forEach(st => { if (st._ouen || (st._to && st._to < todayIso)) return; const k = rosterNameKey(st.name); if (qualOf.has(k) || seen.has(k)) return;
    const need = needRoles(st, todayIso); if (!need.length) return;
    const old = sv.get(String(st.id)); const oldNeed = old ? needRoles(old, todayIso) : [];
    if (!old || hasQual(old) || need.some(r => !oldNeed.includes(r))) { seen.add(k); out.push({ id: st.id, name: st.name, roles: need }); } });
  return out;
}
