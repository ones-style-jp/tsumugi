// ★ 2026-12-02 1202a(本部「管理局で承認しましたと出たのに、店舗は申請中のまま・承認するボタンがまた出る」):
//   管理者の交代の申請を、本部が承認/承認しないときの計算。クラウドの最新(data)を受け取り、直した data を返す(画面や通信には触れない)。
//   承認 = 新しい管理者を「管理者」に・前の管理者を申請の役職に(名簿 storeMembers と日誌の担当職員の役職は履歴つき)・管理者パスワードの消去・一時譲渡の解除。
//   申請が無い/申請中でない(取り下げ済み・処理済み)ときは null。
//   opts: approve(true/false)・reason(承認しない理由)・now(画面の時刻)・today('YYYY-MM-DD')・ts(同期の時刻 syncNow)
//         normalize(名前の照合)・roleChange(st, 'role', 役職, today) → 変えた行 か null(App.jsx の tsuStaffRoleChange)
export function handoverDecide(data, opts = {}) {
  const d = data || {};
  const ss = d.systemSettings || {};
  const ho = ss.adminAuth && ss.adminAuth.handover;
  if (!ho || typeof ho !== 'object' || ho.status !== 'pending') return null;
  const { approve, reason = '', now = Date.now(), today = '', ts = now } = opts;
  const normalize = opts.normalize || ((s) => String(s || '').normalize('NFKC'));
  const roleChange = opts.roleChange || null;
  const nextAuth = { ...(ss.adminAuth || {}) };
  if (!approve) {
    nextAuth.handover = { ...ho, status: 'rejected', reason: String(reason || '').slice(0, 200), decidedAt: now };
    nextAuth.setAt = now;
    return { ho: nextAuth.handover, data: { ...d, systemSettings: { ...ss, adminAuth: nextAuth, _fieldTs: { ...(ss._fieldTs || {}), adminAuth: ts } } } };
  }
  const _nn = normalize(ho.newMemberName || '').trim();
  let found = false;
  // storeMembers は id ごとに _savedAt の新しい方が勝つので、変えた人に今の時刻を付ける
  let members = (Array.isArray(d.storeMembers) ? d.storeMembers : []).map(m => {
    if (!m) return m;
    if (String(m.id) === String(ho.newMemberId) || (_nn && normalize(m.name || '').trim() === _nn)) { found = true; return { ...m, roleLabel: '管理者', isAdmin: true, _savedAt: ts }; }
    if (m.isAdmin || m.roleLabel === '管理者') return { ...m, roleLabel: ho.oldNewRole || '介護職員', isAdmin: false, _savedAt: ts };
    return m;
  });
  if (!found) members = [...members, { id: now, name: ho.newMemberName, roleLabel: '管理者', isAdmin: true, _savedAt: ts }];
  // 日誌の担当職員の役職も、前の日までの役職を履歴に残して変える(trial519 の _roles)
  let staffCh = false;
  const ds = d.diarySettings || {};
  const oldN = new Set((ho.oldMemberNames || []).map(x => normalize(x || '').trim()));
  const staff = (Array.isArray(ds.staff) ? ds.staff : []).map(st => {
    if (!st || !st.name || !roleChange) return st;
    if (st._to && today && st._to < today) return st; // ★ trial697: もういない方(いつまで が過去)の役職は変えない
    const n = normalize(st.name).trim(); let role = null;
    if (_nn && n === _nn) role = '管理者';
    else if (oldN.has(n) && st.role === '管理者') role = ho.oldNewRole || '介護職員';
    if (!role) return st;
    const nx = roleChange(st, 'role', role, today); if (!nx) return st;
    staffCh = true; return nx;
  });
  // ★ 2026-12-07 trial697: 新しい管理者が日誌の担当職員にいなければ、今日から「管理者」で足す(送付状や計画書の名前の候補に出るように)
  let staffOut = staff;
  if (_nn && Array.isArray(ds.staff) && !staff.some(st => st && st.name && normalize(st.name).trim() === _nn && (!st._to || !today || st._to >= today))) {
    staffOut = [...staff, { id: `ds${now}`, role: '管理者', name: String(ho.newMemberName || '').trim(), ...(today ? { _from: today } : {}) }];
    staffCh = true;
  }
  delete nextAuth.passwordHash; delete nextAuth.resetCodeHash; delete nextAuth.resetCodeExp;
  nextAuth.handover = { ...ho, status: 'approved', approvedAt: now };
  nextAuth.setAt = now;
  // 項目時刻を刻む(刻まないと、開いたままの店舗の端末の保存で前の内容に戻る)
  const nextDs = Array.isArray(ds.staff) ? { ...ds, staff: staffOut, ...(staffCh ? { _fieldTs: { ...(ds._fieldTs || {}), staff: ts } } : {}) } : ds;
  return {
    ho: nextAuth.handover,
    data: {
      ...d,
      storeMembers: members,
      ...(d.diarySettings || staffCh ? { diarySettings: nextDs } : {}),
      systemSettings: { ...ss, adminAuth: nextAuth, adminDelegate: null, _fieldTs: { ...(ss._fieldTs || {}), adminAuth: ts, adminDelegate: ts } },
    },
  };
}

// 本部から店舗の管理者パスワードを消す(忘れたときの最後の手段)。クラウドの最新を受け取り、直した data を返す
export function adminPwResetApply(data, ts) {
  const d = data || {};
  const ss = d.systemSettings || {};
  const nextAuth = { ...(ss.adminAuth || {}) };
  delete nextAuth.passwordHash; delete nextAuth.resetCodeHash; delete nextAuth.resetCodeExp;
  nextAuth.setAt = ts;
  return { ...d, systemSettings: { ...ss, adminAuth: nextAuth, _fieldTs: { ...(ss._fieldTs || {}), adminAuth: ts } } };
}
