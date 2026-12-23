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
