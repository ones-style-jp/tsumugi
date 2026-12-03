// ★ 2026-12-03 1203e(ユーザー「店舗によって再検査は血圧だけ・脈だけのことがある。脈だけ入れると提供記録の血圧が空・提供票も1回目が出たり空だったり」):
//   再測定で片方だけ測り直したら、測り直さなかった方は前の回(最後の控え)の値を使う(自動・選ぶ設定はなし)。App.jsx から使う
const _bpCarryLast = (log, ph, am) => { const L = log.filter(e => e && e.phase === ph && (e.ampm || 'AM') === am); return L.length ? L.reduce((a, b) => ((Number(b.n) || 0) >= (Number(a.n) || 0) ? b : a)) : null; };
export const tsuBpCarry = (rec) => {
  if (!rec || !Array.isArray(rec.bpRe) || !rec.bpRe.length) return rec;
  let out = rec, log = null;
  ['St', 'En'].forEach(ph => ['AM', 'PM'].forEach(am => {
    const last = _bpCarryLast(rec.bpRe, ph, am); if (!last) return;
    const fu = `bpUp${ph}_${am}`, fd = `bpDn${ph}_${am}`, fp = `pl${ph}_${am}`;
    const hasBp = String(out[fu] ?? '') !== '' || String(out[fd] ?? '') !== '', hasPl = String(out[fp] ?? '') !== '';
    if (hasBp === hasPl) return;
    let upd = null, mark = '';
    if (!hasBp && (last.up || last.dn)) { upd = { [fu]: String(last.up || ''), [fd]: String(last.dn || '') }; mark = 'bp'; }
    else if (!hasPl && last.pl) { upd = { [fp]: String(last.pl) }; mark = 'pl'; }
    if (!upd) return;
    out = { ...out, ...upd };
    log = log || rec.bpRe.map(e => (e ? { ...e } : e));
    const le = log.find(e => e && e.at === last.at && e.phase === ph); if (le) le.carry = mark;
  }));
  return log ? { ...out, bpRe: log } : out;
};
// 空だった方を自分で入れ直したら、その回の印(carry)を外す
export const tsuBpCarryClear = (rec, field) => {
  const m = String(field).match(/^(bpUp|bpDn|pl)(St|En)_(AM|PM)$/); if (!m || !rec || !Array.isArray(rec.bpRe)) return rec;
  const kind = m[1] === 'pl' ? 'pl' : 'bp'; const last = _bpCarryLast(rec.bpRe, m[2], m[3]); if (!last || last.carry !== kind) return rec;
  return { ...rec, bpRe: rec.bpRe.map(e => (e === last ? (({ carry, ...x }) => { void carry; return x; })(e) : e)) };
};
export const tsuBpCarryLabel = (e) => (e && e.carry === 'bp' ? '脈だけ再検' : e && e.carry === 'pl' ? '血圧だけ再検' : '');
