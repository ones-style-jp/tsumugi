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
// ★ 2026-12-11 1211b(総点検で見つけた: 再検のあと血圧と脈を両方測り直すと、先に入れた方で前の回の値が自動で入り、あとの欄のテンキーがその値の後ろに続けて「8872」「90128」になる):
//   その欄の今の値が「前の回のまま」(自動で入れた値)か。テンキーはこのとき空から始める(何も打たずに閉じれば値はそのまま)
export const tsuBpCarried = (rec, field) => {
  const m = String(field).match(/^(?:(bpUp|bpDn|pl)(St|En)_(AM|PM)|bp(St|En)_combo_(AM|PM))$/); if (!m || !rec || !Array.isArray(rec.bpRe)) return false;
  const kind = m[1] === 'pl' ? 'pl' : 'bp'; const last = _bpCarryLast(rec.bpRe, m[2] || m[4], m[3] || m[5]);
  return !!(last && last.carry === kind);
};
// ★ 2026-12-11 1211b(本部「再測定で脈だけ入れると、提供記録入力の血圧に 1 回目の値が入ってしまう。空欄のままにしてほしい」):
//   提供記録入力の欄に出す値。測り直していない方(前の回の値を自動で入れた方)は空で出す。
//   保存している値は変えない(分析・モニタリング・提供票・連絡帳は今までどおり読める)。空の欄を押して自分で入れれば、その値に替わる(tsuBpCarryClear)
export const tsuBpShown = (rec, field) => (tsuBpCarried(rec, field) ? '' : String((rec && rec[field]) || ''));
// ★ 2026-12-11 1211a(本部「脈だけ再検したのに、連絡帳の再測定の行に 1 回目の血圧も出る。測り直した方だけにしてほしい」):
//   連絡帳の「再測定」の行。logSorted = その列(開始)の控えを回数の順に・cur = 今の欄の値。
//   2 回目からで測り直した方だけを、それぞれいちばん新しい値で返す。測り直していない方(前の回の値を自動で入れた方 = 前の回の印 carry)は空。
//   印が無い回は両方測り直したとみる(同じ値をもう一度測ったのか見分けられないので、比べて決めることはしない)
export const tsuBpRecheckRow = (logSorted, cur) => {
  const s = (x) => (x == null ? '' : String(x));
  const meas = (Array.isArray(logSorted) ? logSorted : []).filter(Boolean).map(e => ({ up: s(e.up), dn: s(e.dn), pl: s(e.pl), carry: s(e.carry) }));
  const c = { up: s(cur && cur.up), dn: s(cur && cur.dn), pl: s(cur && cur.pl), carry: '' };
  if (c.up || c.dn || c.pl) meas.push(c);
  const out = { up: '', dn: '', pl: '' };
  for (let k = 1; k < meas.length; k++) {
    const m = meas[k], p = meas[k - 1];
    const kind = p.carry === 'bp' ? 'pl' : p.carry === 'pl' ? 'bp' : 'both';
    if (kind !== 'pl' && (m.up || m.dn)) { out.up = m.up; out.dn = m.dn; }
    if (kind !== 'bp' && m.pl) out.pl = m.pl;
  }
  return out;
};
export const tsuBpCarryLabel = (e) => (e && e.carry === 'bp' ? '脈だけ再検' : e && e.carry === 'pl' ? '血圧だけ再検' : '');
// ★ 2026-12-04 trial690(本部「提供票は、開始時の血圧に 1 回目を書き、2 回目からは右の再検の欄に。脈だけなら『2回目 脈』、血圧だけなら『2回目 血圧』」):
//   提供票(サービス提供記録)の表示用。開始・終了の欄 = 1 回目の値、lines = 2 回目以降(測り直した方だけ)。再測定の無い記録は今までどおり今の値。
//   どちらを測り直したかは、その前の回の印(carry: 'bp'=血圧は前の回のまま=脈だけ / 'pl'=脈は前の回のまま=血圧だけ)、印が無ければ前の回と比べる
export const tsuBpTicketCells = (rec) => {
  const r = rec || {};
  const s = (x) => (x == null ? '' : String(x));
  const out = { upSt: s(r.bpUpSt), dnSt: s(r.bpDnSt), plSt: s(r.plSt), tSt: s(r.bpTSt_AM || r.bpTSt_PM), upEn: s(r.bpUpEn), dnEn: s(r.bpDnEn), plEn: s(r.plEn), tEn: s(r.bpTEn_AM || r.bpTEn_PM), lines: [] };
  const log = Array.isArray(r.bpRe) ? r.bpRe.filter(Boolean) : [];
  ['St', 'En'].forEach(ph => {
    const es = log.filter(e => e.phase === ph); if (!es.length) return;
    const ams = [...new Set(es.map(e => e.ampm || 'AM'))];
    let am = ams[0];
    if (ams.length > 1) { const hit = ams.find(a => s(r[`bpUp${ph}_${a}`]) === s(r[`bpUp${ph}`])); if (hit) am = hit; }
    const L = es.filter(e => (e.ampm || 'AM') === am).sort((a, b) => (Number(a.n) || 0) - (Number(b.n) || 0));
    const g = (f) => { const x = r[`${f}_${am}`]; return x !== undefined ? s(x) : s(r[f]); };
    const meas = L.map(e => ({ up: s(e.up), dn: s(e.dn), pl: s(e.pl), time: s(e.time), carry: s(e.carry) }));
    const cur = { up: g(`bpUp${ph}`), dn: g(`bpDn${ph}`), pl: g(`pl${ph}`), time: s(r[`bpT${ph}_${am}`]) };
    if (cur.up || cur.dn || cur.pl) meas.push(cur);
    const f = meas[0]; out[`up${ph}`] = f.up; out[`dn${ph}`] = f.dn; out[`pl${ph}`] = f.pl; out[`t${ph}`] = f.time;
    for (let k = 1; k < meas.length; k++) {
      const m = meas[k], p = meas[k - 1];
      let kind = p.carry === 'bp' ? 'pl' : p.carry === 'pl' ? 'bp' : '';
      if (!kind) { const bpSame = m.up === p.up && m.dn === p.dn, plSame = m.pl === p.pl; kind = (bpSame && !plSame) ? 'pl' : (plSame && !bpSame) ? 'bp' : 'both'; }
      // ★ 2026-12-04 trial691(本部「長いと提供票に入りきらない」): 短く「②9:31 脈96」。回数は丸数字・「開始」は書かない(終了だけ「終了」)・血圧は「上/下」だけ
      const body = kind === 'pl' ? `脈${m.pl || '－'}` : kind === 'bp' ? `${m.up || '－'}/${m.dn || '－'}` : `${m.up || '－'}/${m.dn || '－'} 脈${m.pl || '－'}`;
      const no = (k + 1) <= 20 ? String.fromCharCode(0x2460 + k) : `${k + 1}回目`;
      out.lines.push(`${ph === 'En' ? '終了' : ''}${no}${m.time ? `${m.time}` : ''} ${body}`);
    }
  });
  return out;
};
// ★ 2026-12-11 trial730(本部「欄の下の『1回目 時刻 … 脈だけ再検 戻す』で列が広がる。『再1』を押したら大きな小窓で出してほしい」):
//   再検の小窓に出す行。logSorted = その列(開始 / 終了)の控えを回数の順に・cur = 今の欄の値({ up, dn, pl, time })。
//   行ごとに「どちらを測り直したか」(kind: both / pl = 脈だけ / bp = 血圧だけ)を付け、測り直していない方は空で返す(前の回の値は出さない)。
//   いちばん下が今の欄(cur: true・値が無ければ empty: true)
export const tsuBpReRows = (logSorted, cur) => {
  const s = (x) => (x == null ? '' : String(x));
  const L = (Array.isArray(logSorted) ? logSorted : []).filter(Boolean);
  const kindAfter = (p) => (!p ? 'both' : p.carry === 'bp' ? 'pl' : p.carry === 'pl' ? 'bp' : 'both');
  const row = (n, src, kind, extra) => ({ n, time: s(src && src.time), up: kind === 'pl' ? '' : s(src && src.up), dn: kind === 'pl' ? '' : s(src && src.dn), pl: kind === 'bp' ? '' : s(src && src.pl), kind, ...extra });
  const rows = L.map((e, k) => row(Number(e.n) || k + 1, e, kindAfter(k > 0 ? L[k - 1] : null), { at: e.at, cur: false }));
  const c = row(L.length + 1, cur, L.length ? kindAfter(L[L.length - 1]) : 'both', { at: null, cur: true });
  c.empty = !(c.up || c.dn || c.pl);
  rows.push(c);
  return rows;
};

// ★ 2026-12-12 trial731(本部「再検したときは、開始の血圧を上に書いて、その下に再検の血圧・脈を。数値が 2 段になるように」):
//   連絡帳の 1 行(開始時 / 終了時)を 2 段にするための値。log = その列・その時間帯の控え(順は問わない)・cur = 今の欄の値。
//   控えが無ければ null(今までどおり 1 段)。first = 1 回目の値・re = 測り直した方だけ(それぞれいちばん新しい値 = tsuBpRecheckRow)。
//   reBp / rePl = 「再」の印を付ける方(下の段に値がある方。まだ何も入れていないときは最後の回の印から)。n = 測り直した回数
export const tsuBpCbTiers = (log, cur) => {
  const s = (x) => (x == null ? '' : String(x));
  const L = (Array.isArray(log) ? log : []).filter(Boolean).slice().sort((a, b) => (Number(a.n) || 0) - (Number(b.n) || 0));
  if (!L.length) return null;
  const first = { up: s(L[0].up), dn: s(L[0].dn), pl: s(L[0].pl) };
  const re = tsuBpRecheckRow(L, cur);
  const any = !!(re.up || re.dn || re.pl);
  const last = L[L.length - 1];
  const k = last.carry === 'bp' ? 'pl' : last.carry === 'pl' ? 'bp' : 'both';
  return { first, re, reBp: any ? !!(re.up || re.dn) : k !== 'pl', rePl: any ? !!re.pl : k !== 'bp', n: L.length };
};
