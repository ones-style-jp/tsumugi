// ★ 2026-12-19 trial780(本部「従業員の追加・変更・削除は 各種設定の 1 か所だけに。そこから 最初の画面・日誌・送迎・シフト表・計画書へ」):
//   従業員名簿 = 各種設定の「従業員名簿」(中身は diarySettings.staff)。最初の画面の名簿(storeMembers)は、PIN・本人登録の結び先として残し、名簿に合わせる。
//   ここは画面を持たない決まりだけ(単体テスト roster.test.js)。
import { diaryStaffAddOnSelect } from './staffSync.js';

const norm = (s) => String(s || '').normalize('NFKC').replace(/[\s　]/g, '');
const activeOn = (st, d) => (!st._from || st._from <= d) && (!st._to || st._to >= d);
const isHq = (o) => !!o && (o.id === 'hq_viewer' || o.id === 'ds_sync_hq_viewer' || o._syncedFromMemberId === 'hq_viewer' || (o.name === '管理局' && (o.roleLabel === '管理者' || o.role === '管理者')));
const regular = (arr) => (Array.isArray(arr) ? arr : []).filter(s => s && !s._tempHelp && String(s.name || '').trim());

// いまの時間帯(午前 / 午後): 午後の開始から午後。午後の開始が無ければ 午前の終わりを過ぎたら午後。どちらも無ければ正午
export function rosterSlotNow(fi, now = new Date()) {
  const parseStart = (s) => { const m = String(s || '').match(/(\d{1,2})[:：](\d{2})/); return m ? ((+m[1]) * 60 + (+m[2])) : null; };
  const parseEnd = (s) => { const m = String(s || '').match(/[~～〜\-－].*?(\d{1,2})[:：](\d{2})/); return m ? ((+m[1]) * 60 + (+m[2])) : null; };
  const cur = now.getHours() * 60 + now.getMinutes();
  const pmStart = parseStart(fi && fi.serviceTimePM), amEnd = parseEnd(fi && fi.serviceTimeAM);
  if (pmStart != null) return cur >= pmStart ? 'PM' : 'AM';
  if (amEnd != null) return cur > amEnd ? 'PM' : 'AM';
  return cur >= 12 * 60 ? 'PM' : 'AM';
}

// 日誌で足した「この日だけ」の方: その日だけ。slot を渡すと、午前だけの方は午後に・午後だけの方は午前に出さない(strict)。
//   strict=false(最初の画面): 午前だけの方は午後になったら出さない。午後だけの方は朝から出す(午後の開始の前に入って準備するため)
export function rosterHelpOn(staff, iso, slot, strict = true) {
  const sl = (slot === 'AM' || slot === 'PM') ? slot : '';
  const seen = new Set(); const out = [];
  (Array.isArray(staff) ? staff : []).forEach(s => {
    if (!s || !s._tempHelp || !s._helpDate || s._helpDate !== iso) return;
    const n = String(s.name || '').trim(); if (!n) return;
    const ap = (s.ampm === 'AM' || s.ampm === 'PM') ? s.ampm : '';
    if (sl && ap && ap !== sl && (strict || ap === 'AM')) return;
    const k = `${norm(n)}|${s.role || ''}`; if (seen.has(k)) return; seen.add(k); out.push(s);
  });
  return out;
}

// 最初の画面・スタッフ切替に、名簿(storeMembers)の方を出すか。
//   名簿(従業員名簿の行)が 1 つも無い方 = 前からの方 → 出す。行がある方 → 今日 在籍している行があるときだけ。管理者は必ず出す(入れなくならないように)
export function rosterMemberShown(m, staff, today) {
  if (!m || !String(m.name || '').trim()) return false;
  if (m.isAdmin) return true;
  const nm = norm(m.name); const same = regular(staff).filter(s => norm(s.name) === nm);
  if (!same.length) return true;
  return same.some(s => activeOn(s, today));
}

// 応援の方か(今日 在籍している行に 応援 の印)
export function rosterIsOuen(staff, name, today) {
  const nm = norm(name); if (!nm) return false;
  const same = regular(staff).filter(s => norm(s.name) === nm && activeOn(s, today));
  return same.length > 0 && same.every(s => !!s._ouen);
}

// 最初の画面にだけ登録されている方(従業員名簿の行がまだ無い)
export function rosterOrphans(staff, members) {
  const reg = regular(staff); const seen = new Set(); const out = [];
  (Array.isArray(members) ? members : []).forEach(m => {
    if (!m || isHq(m) || !String(m.name || '').trim()) return; const nm = norm(m.name);
    if (reg.some(s => norm(s.name) === nm)) return;
    if (seen.has(nm)) return; seen.add(nm); out.push(m);
  });
  return out;
}

// 上の方を従業員名簿の行にする(下書きに足すだけ。保存を押すまで書かない)。行の番号は 最初の画面で選んだときと同じ決まり(staffSync.js)
export function rosterAdopt(staff, members, today, roles, now = Date.now()) {
  let list = Array.isArray(staff) ? staff : []; const added = [];
  rosterOrphans(list, members).forEach((m, i) => {
    const role = (Array.isArray(roles) && roles.includes(m.roleLabel)) ? m.roleLabel : '介護職員';
    const nx = diaryStaffAddOnSelect(list, m, role, today, now + i); if (!nx) return;
    const row = nx[nx.length - 1]; const pp = String(m.name || '').trim().split(/[\s　]+/);
    nx[nx.length - 1] = { ...row, lastName: m.lastName || pp[0] || '', firstName: m.firstName || pp.slice(1).join(' ') };
    list = nx; added.push(m);
  });
  return { staff: list, added };
}

// 保存のとき: 従業員名簿(staff)を元に、最初の画面の名簿(members)を合わせる。
//   ・行の名前を直した → 同じ方の名簿も同じ名前に(番号・PIN はそのまま)
//   ・この画面で「完全に削除」した方(removedNames・その名前の行が 1 つも残っていない) → 名簿からも消す(removed = 墓石に入れる番号)。管理者は消さない。
//     「行が無くなった」だけでは消さない(古い下書きの保存で、ほかの端末が足した方まで消さないため)
//   ・在籍の終わった方は消さない(最初の画面には出さない rosterMemberShown。「復帰」で同じ番号のまま戻る)
//   ・行がまだ無い方(最初の画面にだけいる)は そのまま
export function rosterSyncMembers(prevStaff, staff, members, removedNames, now = Date.now()) {
  const prev = regular(prevStaff), cur = regular(staff);
  const curNames = new Set(cur.map(s => norm(s.name)));
  const gone = new Set([...(removedNames || [])].map(norm).filter(n => n && !curNames.has(n)));
  const curById = new Map(cur.map(s => [String(s.id), s]));
  const rename = new Map();
  prev.forEach(p => { const c = curById.get(String(p.id)); if (!c) return; const a = norm(p.name), b = norm(c.name); if (a && b && a !== b && !curNames.has(a)) rename.set(a, String(c.name).trim()); });
  const out = []; const removed = [];
  (Array.isArray(members) ? members : []).forEach(m => {
    if (!m || !String(m.name || '').trim()) return;
    if (isHq(m)) { out.push(m); return; }
    const nm = norm(m.name);
    if (rename.has(nm)) { const to = rename.get(nm); const pp = to.split(/[\s\u3000]+/); out.push({ ...m, name: to, lastName: pp[0] || to, firstName: pp.slice(1).join(' '), _savedAt: now }); return; }
    if (gone.has(nm) && !m.isAdmin) { removed.push(m.id); return; }
    out.push(m);
  });
  return { members: out, removed };
}

// 保存のとき: 下書き(draft)と いまの店舗データ(latest)を合わせる。
//   ・この画面で従業員名簿をさわっていない → いまの店舗データのまま(古い下書きで ほかの端末の変更を戻さない)
//   ・さわった → 下書き。ただし 下書きを作ったあとに ほかの端末が足した行(baseIds に無く、下書きにも無い)は残す(日誌の「この日だけ」の方・最初の画面で選んだ方)
export function rosterMergeDraft(draft, latest, baseIds, edited) {
  const d = Array.isArray(draft) ? draft : [], l = Array.isArray(latest) ? latest : [];
  if (!edited) return l.length ? l : d;
  if (!baseIds) return d;
  const have = new Set(d.map(r => String(r && r.id)));
  const extra = l.filter(r => r && r.id != null && !have.has(String(r.id)) && !baseIds.has(String(r.id)));
  return extra.length ? [...d, ...extra] : d;
}

// ★ 2026-12-22 trial797(本部「日誌の担当追加は だいたいが応援。応援として 名簿に登録してほしい」): 日誌の「担当者を追加」で足す行。
//   ・ふつう = 応援の行(従業員名簿に出る・その日(iso)から until まで。until が無い / 前の日なら その日だけ)。_viaDiary = 日誌から足した印
//   ・役職が管理者 = 今までどおり「この日だけ」(日誌にだけ出る・最初の画面には出さない = 管理者の権限は 名簿で登録した方だけ)
//   ・その日 名簿に在籍している方と同じ名前 = 今までどおり「この日だけ」(ご本人の行・ログインが もうある。役職ちがいで その日だけ入る、など)
export function rosterDiaryAdd(staff, who, iso, until, now = Date.now()) {
  const nm = String((who && who.name) || '').trim(); if (!nm || !iso) return null;
  const role = (who && who.role) || '介護職員'; const ampm = (who && (who.ampm === 'AM' || who.ampm === 'PM')) ? who.ampm : 'both';
  const k = rosterNameKey(nm);
  const same = (Array.isArray(staff) ? staff : []).some(s => s && !s._tempHelp && rosterNameKey(s.name) === k && activeOn(s, iso));
  if (role === '管理者' || same) return { id: `s${now}`, name: nm, role, ampm, _tempHelp: true, _helpDate: iso };
  const to = (/^\d{4}-\d{2}-\d{2}$/.test(String(until || '')) && until >= iso) ? until : iso;
  return { id: `s${now}`, name: nm, role, ampm, _ouen: true, _from: iso, _to: to, _viaDiary: true };
}
// 日誌から足した応援の方を、いまの時間帯に 最初の画面へ出すか(午前だけの方は 午後になったら出さない。午後だけの方は 朝から出す = rosterHelpOn の strict=false と同じ)
export const rosterDiaryRowShown = (st, slot) => !(st && st._viaDiary && st.ampm === 'AM' && slot === 'PM');

// ★ 2026-12-19 trial781(本部「同じ名前の人がいたら そっちでも同期するように」): 同じ名前の行 = 同じ方として扱う。
//   名前の鍵: 空白を除く + よく打ち分けられる字(髙 / 高・﨑 / 崎)は同じに見る
export const rosterNameKey = (s) => norm(s).replace(/髙/g, '高').replace(/﨑/g, '崎');

// PIN のある本人のログイン(accounts)を、番号でも名前でも引けるようにする。
//   結び先の番号(member_id)が いまの一覧に出ていない(役職ちがいの行・作り直した行)ときも、同じ名前なら その方の PIN として扱う
export function rosterPinIndex(accounts, members, staff) {
  const idName = new Map();
  (Array.isArray(members) ? members : []).forEach(m => { if (m && m.id != null && String(m.name || '').trim()) idName.set(String(m.id), m.name); });
  (Array.isArray(staff) ? staff : []).forEach(s => { if (s && s.id != null && !s._tempHelp && !idName.has(String(s.id)) && String(s.name || '').trim()) idName.set(String(s.id), s.name); });
  const ids = new Set(); const byName = new Map();
  (Array.isArray(accounts) ? accounts : []).forEach(a => {
    if (!a || a.is_active === false || !a.has_pin || !a.member_id) return;
    const id = String(a.member_id); ids.add(id);
    const k = rosterNameKey(idName.has(id) ? idName.get(id) : a.name); // 一覧に居る方は いまの名前・居ない方は 登録したときの名前
    if (k && !byName.has(k)) byName.set(k, id);
  });
  return { ids, byName };
}
// その方の PIN が結ばれている番号(無ければ '')
export function rosterPinIdOf(idx, m) {
  if (!idx || !m) return '';
  const id = String(m.id);
  if (idx.ids.has(id)) return id;
  return idx.byName.get(rosterNameKey(m.name)) || '';
}

// 在籍(いつから・いつまで)・区分は 人にひもづく → いま名簿に出ている同じ名前の行にも同じ値を入れる。
//   在籍の終わった前の行(履歴)と「この日だけ」の行は触らない
export function rosterSetSameName(staff, i, field, val, today) {
  const a = Array.isArray(staff) ? [...staff] : []; const cur = a[i]; if (!cur) return a;
  a[i] = { ...cur, [field]: val };
  const k = rosterNameKey(cur.name); if (!k) return a;
  a.forEach((s, j) => {
    if (j === i || !s || s._tempHelp || rosterNameKey(s.name) !== k) return;
    // 在籍の終わった行は触らない。ただし「いつまで」を直すとき、同じ日に一緒に外した行は一緒に直す(復帰で片方だけ戻らないように・trial782)
    if (s._to && today && s._to < today && !(field === '_to' && cur._to && s._to === cur._to)) return;
    a[j] = { ...s, [field]: val };
  });
  return a;
}

// 同じ名前の行がほかにあるか(いま名簿に出ている行どうし)。返り値 = ほかの行の役職の一覧
export function rosterSameNameRoles(staff, i, today) {
  const cur = (Array.isArray(staff) ? staff : [])[i]; if (!cur) return [];
  const k = rosterNameKey(cur.name); if (!k) return [];
  const out = [];
  staff.forEach((s, j) => { if (j === i || !s || s._tempHelp || rosterNameKey(s.name) !== k) return; if (s._to && today && s._to < today) return; out.push(s.role || ''); });
  return out;
}

// ★ 2026-12-19 trial782(本部「PIN で入るなら 同じ方が 2 か所に出る意味がない。主の役職で入って、スタッフ切替で副の役職を選べるように」):
//   最初の画面・スタッフ切替は 1 人 1 つ。cands = 一覧の候補(名簿 storeMembers → 従業員名簿の行 の順・役職は今日のもの)。
//   主の役職 = 管理者の行があれば管理者・無ければ先頭の候補。ほかの行の役職と副の役職は roles の 2 番目から(role2 = その先頭)
export function rosterPeople(cands) {
  const map = new Map(); const order = [];
  (Array.isArray(cands) ? cands : []).forEach(c => { if (!c || !String(c.name || '').trim()) return; const k = rosterNameKey(c.name); if (!map.has(k)) { map.set(k, []); order.push(k); } map.get(k).push(c); });
  return order.map(k => {
    const rows = map.get(k);
    const main = rows.find(c => c.isAdmin || c.roleLabel === '管理者') || rows[0];
    const mainRole = main.roleLabel || '';
    const roles = []; const add = (r) => { if (r && !roles.includes(r)) roles.push(r); };
    add(mainRole); rows.forEach(c => add(c.roleLabel)); rows.forEach(c => add(c.role2));
    const subs = roles.filter(r => r !== mainRole);
    const out = { ...main, roleLabel: mainRole, isAdmin: !!(main.isAdmin || mainRole === '管理者') };
    delete out.role2; delete out.roles;
    if (subs.length) { out.role2 = subs[0]; out.roles = [mainRole, ...subs]; }
    if (rows.some(c => c.ouen)) out.ouen = true;
    return out;
  });
}
// その方の 主でない役職で入るときの 1 件(番号は同じ・管理者の権限は その役職が管理者のときだけ)
export function rosterRoleEntry(p, role) {
  if (!p || !role || role === (p.roleLabel || '')) return p;
  const out = { ...p, roleLabel: role, isAdmin: role === '管理者', subOf: p.roleLabel || '' };
  delete out.role2;
  return out;
}

// ★ 2026-12-19 trial784(本部「応援の方には 何日まで使える PIN を つむぎが自動で」): 保存してある名簿と、サーバーにある応援用の PIN を比べて、することを決める。
//   pins = { 行の番号: { pin, until } }。own(st) = その方に ご自身のログインがある(応援用の PIN は作らない)。
//   issue  = 応援・いつまで が今日以降・PIN がまだ無い行(同じ名前の行は 1 つだけ)
//   extend = PIN の期限が 行の「いつまで」と違う(番号はそのまま 期限だけ合わせる)
//   revoke = 行が無い・応援でなくなった・「いつまで」を過ぎた
//   「いつまで」が空の応援の行は そのまま(PIN は 出したときの期限まで)
export function rosterOuenPinPlan(staff, pins, today, own) {
  const list = (Array.isArray(staff) ? staff : []).filter(s => s && !s._tempHelp);
  const pm = (pins && typeof pins === 'object') ? pins : {};
  const issue = [], extend = [], revoke = [];
  Object.keys(pm).forEach(id => {
    const st = list.find(s => String(s.id) === String(id));
    if (!st || !st._ouen || (st._to && st._to < today)) { revoke.push(String(id)); return; }
    if (st._to && st._to !== (pm[id] && pm[id].until)) extend.push({ id: String(id), name: String(st.name || '').trim(), until: st._to });
  });
  const seen = new Set(Object.keys(pm).map(id => { const st = list.find(s => String(s.id) === String(id)); return st ? rosterNameKey(st.name) : ''; }).filter(Boolean));
  list.forEach(st => {
    const k = rosterNameKey(st.name); if (!k || !st._ouen || !st._to || st._to < today) return;
    if (st._from && st._from > st._to) return;
    if (pm[String(st.id)] || seen.has(k)) return;
    if (typeof own === 'function' && own(st)) return;
    seen.add(k); issue.push({ id: String(st.id), name: String(st.name || '').trim(), until: st._to });
  });
  return { issue, extend, revoke };
}
// その行に見せる応援用の PIN(同じ名前の行に結ばれているものも)。無ければ null
export function rosterOuenPinOf(staff, pins, st) {
  const pm = (pins && typeof pins === 'object') ? pins : {}; if (!st) return null;
  if (pm[String(st.id)]) return { id: String(st.id), ...pm[String(st.id)] };
  const k = rosterNameKey(st.name); if (!k) return null;
  const hit = Object.keys(pm).find(id => { const o = (Array.isArray(staff) ? staff : []).find(s => s && String(s.id) === String(id)); return o && rosterNameKey(o.name) === k; });
  return hit ? { id: String(hit), ...pm[hit] } : null;
}
