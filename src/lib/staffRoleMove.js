// ★ 2026-12-23(本部「12/1 から管理者が変わっているのに、12/1 の日誌は前の管理者のまま」):
//   役職の変更の「いつから」を、あとから直す。
//   管理者の交代は 本部が承認した日から名簿の役職が変わる(承認が 1 日おくれると、交代の日の日誌は前の管理者のまま)。
//   名簿の画面では いまの役職と同じ役職を選べないので、日付だけを直す入口が無かった。
//   担当職員(diarySettings.staff)の 1 行 = { role, role2, _from, _to, _roles:[{ until, role, role2 }] }(_roles = その日まで有効だった前の役職)
const dayShift = (iso, n) => { const d = new Date(String(iso) + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const segsOf = (st) => { const s0 = st || {}; const hist = (Array.isArray(s0._roles) ? s0._roles : []).filter(x => x && x.until).map(x => ({ until: String(x.until), role: x.role || '', role2: x.role2 || '' })).sort((a, b) => a.until.localeCompare(b.until)); return [...hist, { until: '', role: s0.role || '', role2: s0.role2 || '' }]; };
const fromSegs = (st, segs) => { const merged = []; segs.forEach(g => { const pz = merged[merged.length - 1]; if (pz && pz.role === g.role && pz.role2 === g.role2) merged[merged.length - 1] = g; else merged.push(g); });
  const last = merged[merged.length - 1]; const roles = merged.slice(0, -1).map(g => ({ until: g.until, role: g.role, role2: g.role2 })); const next = { ...(st || {}), role: last.role, role2: last.role2 }; if (roles.length) next._roles = roles; else delete next._roles; return next; };

// もう始まっている役職の変更(今日までに始まったもの)。古い順。
//   { from: 'YYYY-MM-DD', role, role2, prevRole, prevRole2 }
export function staffRoleStarted(st, todayIso) {
  const segs = segsOf(st); const out = [];
  segs.forEach((g, i) => { if (i === 0) return; const from = dayShift(segs[i - 1].until, 1); if (todayIso && from > todayIso) return; out.push({ from, role: g.role, role2: g.role2, prevRole: segs[i - 1].role, prevRole2: segs[i - 1].role2 }); });
  return out;
}

// fromIso から始まっている変更を、newIso からに直す。
//   返り値 { st } か { err }。err = 'none'(その変更が無い)/ 'same'(同じ日)/ 'future'(今日より先)/ 'prev'(その前の変更より前)/ 'next'(次の変更より後)
//   その前の役職が 1 日も残らないとき(在籍の始まりより前・最初の役職)は、前の役職の区切りを消す(はじめから その役職)
export function staffRoleMove(st, fromIso, newIso, todayIso) {
  const segs = segsOf(st);
  const i = segs.findIndex((g, k) => k > 0 && dayShift(segs[k - 1].until, 1) === fromIso);
  if (i < 1 || !newIso) return { err: 'none' };
  if (newIso === fromIso) return { err: 'same' };
  if (todayIso && newIso > todayIso) return { err: 'future' };
  if (segs[i].until && newIso > segs[i].until) return { err: 'next', at: dayShift(segs[i].until, 1) };
  const prevStart = i - 1 > 0 ? dayShift(segs[i - 2].until, 1) : ((st && st._from) || '');
  if (i - 1 > 0 && newIso <= prevStart) return { err: 'prev', at: prevStart };
  const out = segs.map(g => ({ ...g }));
  if (i - 1 === 0 && prevStart && newIso <= prevStart) out.splice(0, 1); // 在籍の始まりから その役職
  else out[i - 1].until = dayShift(newIso, -1);
  return { st: fromSegs(st, out) };
}
