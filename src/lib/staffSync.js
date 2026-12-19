// ★ 2026-12-19 trial778(本部「最初の画面で選べる職員が、各種設定の日誌の担当職員にいない」):
//   最初の画面(スタッフ切替)で選んだ方を日誌の担当職員(diarySettings.staff)へ足す決まり。
//   前は同じ名前の行があれば足さなかったため、「いつまで」の過ぎた行(過去の職員)だけの方は日誌の一覧に出ないままだった。
//   今日在籍している行(この日だけのヘルプは除く)があれば何もしない(null)。無ければ足した一覧を返す:
//   前に在籍していた行・この日だけ(ヘルプ)の行があるときは いつから=今日 の新しい行(過去の日誌に二重に出ない・前の行はそのまま)、初めての方は前と同じ ds_sync_<番号>。
const norm = (s) => String(s || '').normalize('NFKC').replace(/[\s　]/g, '');
const activeOn = (st, d) => (!st._from || st._from <= d) && (!st._to || st._to >= d);
export function diaryStaffAddOnSelect(staff, m, role, today, now = Date.now()) {
  const list = Array.isArray(staff) ? staff : [];
  const nm = norm(m && m.name); if (!nm) return null;
  const same = list.filter(s => s && norm(s.name) === nm);
  if (same.some(s => !s._tempHelp && activeOn(s, today))) return null;
  // 前に在籍していた行・この日だけ(ヘルプ)の行があるときは いつから=今日(その日の日誌に二重に出ない)
  const row = same.length ? { id: `ds${now}`, _syncedFromMemberId: m.id, role, name: m.name, ampm: 'both', _from: today }
    : { id: `ds_sync_${m.id}`, _syncedFromMemberId: m.id, role, name: m.name, ampm: 'both' };
  return [...list, row];
}
