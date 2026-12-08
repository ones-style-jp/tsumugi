// ★ 2026-12-08 trial707(本部「送迎表で選んだ運転者が、ある職員だけ日誌に自動で入らない。登録し直しが要るのか」):
//   送迎表の運転者は「名前の文字」で持っている(plan.driver = { 車: 名前 })。日誌は職員の番号で印を付ける(log.driver = { a_車_番号: true })。
//   前は名前が 1 文字も違わないときだけ番号に直していた → 空白の有り無し、姓だけ(基本の送迎表を作ったあとで職員の名前をフルネームに直した・「その他」で打った)で入らなかった。
//   ① 空白を除いて同じ名前(送迎表の運転者の一覧と同じ数え方)② 無ければ、その日の名簿で「片方がもう片方の頭に当たる」方が 1 人だけのとき、その方
export const drvKey = (s) => String(s == null ? '' : s).normalize('NFKC').replace(/[\s　]+/g, '');
export function drvStaffIds(name, staff, activeStaff) {
  const k = drvKey(name); if (!k) return [];
  const all = (Array.isArray(staff) ? staff : []).filter(x => x && x.name);
  const exact = all.filter(x => drvKey(x.name) === k).map(x => x.id);
  if (exact.length) return exact;
  if (k.length < 2) return [];
  const pool = (Array.isArray(activeStaff) ? activeStaff : all).filter(x => x && x.name);
  const byName = new Map();
  pool.forEach(x => { const kk = drvKey(x.name); if (kk.length < 2) return; if (kk.startsWith(k) || k.startsWith(kk)) { if (!byName.has(kk)) byName.set(kk, []); byName.get(kk).push(x.id); } });
  return byName.size === 1 ? [...byName.values()][0] : [];
}
// 送迎表の運転者のうち、日誌に入っていない分。
//   add = 足せる印(その車・その向きに運転者がまだ 1 人も入っていないときだけ = 手で選んだ方は変えない)・names = その名前・miss = 日誌の職員に当てはまる方がいない名前
export function drvGap(plan, logDriver, staff, activeStaff) {
  const add = {}; const names = []; const miss = [];
  const drv = logDriver || {};
  const one = (pref, map, cars) => Object.keys(map || {}).forEach(cid => {
    const nm = String(map[cid] || '').trim(); if (!nm) return;
    if (!(((cars || {})[cid]) || []).length) return; // 誰も乗っていない車は見ない
    if (Object.keys(drv).some(key => drv[key] && key.startsWith(`${pref}_${cid}_`))) return;
    const ids = drvStaffIds(nm, staff, activeStaff);
    if (!ids.length) { if (!miss.includes(nm)) miss.push(nm); return; }
    ids.forEach(id => { add[`${pref}_${cid}_${id}`] = true; }); if (!names.includes(nm)) names.push(nm);
  });
  if (plan && typeof plan === 'object') {
    one('a', plan.driver, plan.cars);
    if (plan.dropMode === 'custom' && plan.drop) one('d', plan.drop.driver, plan.drop.cars);
  }
  return { add, names, miss };
}

// ★ 2026-12-08 trial707 / 安定版 1208b: 日誌の運転者の鍵「a_<車の番号>_<職員の番号>」から車の番号を取り出す。
//   前は「最後の _ より前が車の番号」と読んでいた → スタッフ管理から入った職員(番号が ds_sync_… と _ を含む)は
//   車の番号を「car1_ds_sync」と読み違え、「誰も乗っていない車」として運転者の印を消していた(10/21 から)。
//   分かっている車の番号 → 分かっている職員の番号 → 最後の _ の順で決める。
export function drvKeyCar(key, carIds, staffIds) {
  const m = /^[ad]_(.+)$/.exec(String(key == null ? '' : key)); if (!m) return '';
  const rest = m[1];
  let car = '';
  (Array.isArray(carIds) ? carIds : []).forEach(c => { const cs = String(c == null ? '' : c); if (cs && rest.startsWith(cs + '_') && cs.length > car.length) car = cs; });
  if (car) return car;
  let sid = '';
  (Array.isArray(staffIds) ? staffIds : []).forEach(x => { const ss = String(x == null ? '' : x); if (ss && rest.endsWith('_' + ss) && ss.length > sid.length) sid = ss; });
  if (sid) return rest.slice(0, rest.length - sid.length - 1);
  const i = rest.lastIndexOf('_'); return i > 0 ? rest.slice(0, i) : '';
}
