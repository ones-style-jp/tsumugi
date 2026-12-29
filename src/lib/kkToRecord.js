// ★ 2026-12-27 trial835(本部「計画書の訓練内容を 日々の提供記録へ」): 個別機能訓練計画書(3-3)の訓練項目の行で選んだ運動を、
//   その方の提供記録入力の個別運動(はじめから選ばれている運動 = individualExerciseSlotDefaults)に入れる。
//   ・計画書の行には _exIds(お店の個別運動メニューの id の並び)で持つ。_ で始まる鍵は 署名の照合(planSign)に入らない = あとから選んでも署名は外れない。紙には出さない
//   ・反映は 職員が「提供記録入力に反映する」を押したときだけ。値の入っている日の記録は変わらない(tsuIndEffId の決まり)
//   ・計画書に無い運動は消さない: 計画書の運動を前から入れ、空いた枠に 今までの運動を残す
const str = (v) => (v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);

// 計画書で選んだ運動(行の順・重なりは 1 つ・メニューに無い id は外す)
export const kkExIdsOf = (rec, menu) => {
  const ok = new Set(arr(menu).map((m) => str(m && m.id)).filter(Boolean)); const out = []; const seen = new Set();
  const take = (ids) => arr(ids).forEach((id) => { const k = str(id); if (k && ok.has(k) && !seen.has(k)) { seen.add(k); out.push(k); } });
  // ★ trial852: 要支援の方の計画書(運動器機能向上計画書・個別サービス計画書)は 計画書そのものに _exIds を持つ(行ごとに分けない)。行に持つ形(3-3 の programs)も そのまま読む
  take(rec && rec._exIds);
  arr(rec && rec.programs).forEach((p) => take(p && p._exIds));
  return out;
};

// 反映したときの形を作る(書き込みはしない)。
//   patient = 利用者 / slots = 個別運動の枠 [{id,name}] / menu = お店のメニュー [{id,name}] / curDefaults = 今の枠の運動 {枠id: 運動id}(tsuIndSlotDefaults の結果) / exIds = 計画書で選んだ運動
//   返り値: rows = 枠ごとの [{slotId, slotName, id, name, prevId, prevName, from: 'plan' | 'keep' | ''}] / overflow = 枠に入りきらなかった運動 / added = 新しく「その方が使う運動」に足した id / changed / patient(変わらなければ 同じ参照)
export const kkRecordPlan = ({ patient, slots, menu, curDefaults, exIds }) => {
  const sl = arr(slots).filter((s) => s && s.id); const mn = arr(menu).filter((m) => m && m.id);
  const nameOf = (id) => { const m = mn.find((x) => str(x.id) === str(id)); return m ? str(m.name) : ''; };
  const cur = (curDefaults && typeof curDefaults === 'object') ? curDefaults : {};
  const plan = []; arr(exIds).forEach((id) => { const k = str(id); if (k && nameOf(k) !== '' && !plan.includes(k)) plan.push(k); });
  const keep = sl.map((s) => str(cur[s.id])).filter((id) => id && !plan.includes(id));
  const order = [...plan.map((id) => ({ id, from: 'plan' })), ...keep.map((id) => ({ id, from: 'keep' }))];
  const rows = sl.map((s, i) => { const o = order[i] || { id: '', from: '' }; const prevId = str(cur[s.id]); return { slotId: s.id, slotName: str(s.name), id: o.id, name: nameOf(o.id), prevId, prevName: nameOf(prevId), from: o.from }; });
  const overflow = plan.slice(sl.length).map((id) => ({ id, name: nameOf(id) }));
  const raw = patient ? patient.individualExercises : null;
  const added = Array.isArray(raw) ? plan.filter((id) => !raw.some((x) => x && str(x.itemId) === id)) : [];
  const slotChanged = rows.some((r) => r.id !== r.prevId);
  const changed = !!patient && sl.length > 0 && plan.length > 0 && (slotChanged || added.length > 0);
  if (!changed) return { rows, overflow, added: [], changed: false, patient };
  const next = { ...patient };
  if (added.length) next.individualExercises = [...raw, ...added.map((id) => ({ itemId: id, defaultValue: '' }))];
  if (slotChanged) { const sd = {}; rows.forEach((r) => { sd[r.slotId] = r.id || ''; }); next.individualExerciseSlotDefaults = sd; }
  return { rows, overflow, added, changed: true, patient: next };
};

// 確かめの文(小窓に出す)
export const kkRecordPlanText = (res) => {
  const lines = arr(res && res.rows).map((r) => `${r.slotName || '個別運動'}: ${r.name || '（なし）'}${r.id === r.prevId ? '（今のまま）' : `（今: ${r.prevName || 'なし'}）`}`);
  const over = arr(res && res.overflow);
  return lines.join('\n') + (over.length ? `\n\n枠に入りきらない運動（提供記録入力で 選べるようにだけします）: ${over.map((o) => o.name).join('・')}` : '');
};
