// ★ 2026-12-03 段 2(店舗データを軽くする設計・11/30 本部承認): 月ごとの提供記録の控え(personalFile.monthlyServiceRecords)を
//   店舗データ(app_state)から新しい表 store_items(kind = 'msr'・item_id = 「利用者番号_YYYY-MM」)へ移す。
//   ここは画面や通信に触れない計算だけ(App.jsx と supabase.js から使う)。
//   決まり:
//   ・置き場(store_items)に同じ利用者・同じ月の行があれば、そちらが正(消した印の行なら、その月は出さない)。
//   ・置き場に無い月は、店舗データの中の控えをそのまま出す(移す前・移せなかった分・安定版の古い端末が作った分)。
//   ・店舗データから外すのは、置き場にあることを確かめた月だけ。

export const MSR_KIND = 'msr';
export const msrItemId = (pid, month) => `${pid}_${month}`;
export const msrParseId = (id) => { const m = /^(.+)_(\d{4}-\d{2})$/.exec(String(id || '')); return m ? { pid: m[1], month: m[2] } : null; };

// 置き場の行(store_items の 1 行: { item_id, data, rev, deleted_at })を、利用者ごと・月ごとにまとめる
export function msrRowsByPatient(rows) {
  const by = new Map();
  (Array.isArray(rows) ? rows : []).forEach(r => {
    if (!r || r.kind && r.kind !== MSR_KIND) return;
    const k = msrParseId(r.item_id); if (!k) return;
    if (!by.has(k.pid)) by.set(k.pid, new Map());
    by.get(k.pid).set(k.month, r);
  });
  return by;
}

// 画面に出す一覧: 店舗データの中(inline)と置き場の行(rowsOfPatient: Map<月, 行> か 行の配列)を合わせる。
//   返す要素には、置き場の行から来たものに _msr: { rev } を付ける(消すときに使う)
export function msrMergeForView(inline, rowsOfPatient) {
  const rows = rowsOfPatient instanceof Map ? rowsOfPatient : msrRowsByPatient(rowsOfPatient).values().next().value || new Map();
  const out = [];
  const seen = new Set();
  rows.forEach((r, month) => {
    seen.add(month);
    if (r.deleted_at) return;
    const d = r.data && typeof r.data === 'object' ? r.data : null;
    if (!d || !Array.isArray(d.records)) return;
    out.push({ ...d, month: d.month || month, _msr: { rev: Number(r.rev) || 0 } });
  });
  (Array.isArray(inline) ? inline : []).forEach(s => {
    if (!s || !s.month || seen.has(s.month)) return;
    out.push(s);
  });
  return out;
}

// 店舗データの中の控えを、置き場へ書く行にする(新しく作る = base_rev 0)。同じ利用者・同じ月が 2 つあれば新しい方
export function msrInlineToRows(patients, by = '') {
  const rows = [];
  (Array.isArray(patients) ? patients : []).forEach(p => {
    const list = p && p.personalFile && Array.isArray(p.personalFile.monthlyServiceRecords) ? p.personalFile.monthlyServiceRecords : [];
    const byMonth = new Map();
    list.forEach(s => {
      if (!s || !/^\d{4}-\d{2}$/.test(String(s.month || '')) || !Array.isArray(s.records)) return;
      const cur = byMonth.get(s.month);
      if (!cur || String(s.generatedAt || '') > String(cur.generatedAt || '')) byMonth.set(s.month, s);
    });
    byMonth.forEach((s, month) => {
      const t = Date.parse(s.generatedAt || '') || 0;
      rows.push({ kind: MSR_KIND, id: msrItemId(p.id, month), data: s, base_rev: 0, saved_at: t, by });
    });
  });
  return rows;
}

// put_store_items の返事から「置き場にある」と分かった item_id の集まり(書けた・すでにあった)
//   bad(名前・中身・大きすぎ)と missing(読んだ版が無い)は「無い」とみなす(店舗データの中に残す)
export function msrPresentIds(results) {
  const ok = new Set();
  (Array.isArray(results) ? results : []).forEach(x => {
    if (!x || x.kind !== MSR_KIND || !x.id) return;
    if (x.ok) { ok.add(String(x.id)); return; }
    if (x.bad || x.missing) return;
    if (Number(x.rev) > 0) ok.add(String(x.id)); // すでにある(同じ月を別の端末が先に移した・作った)
  });
  return ok;
}

// 店舗データから、置き場にある月の控えを外す(変わらない利用者は同じもの = 時刻を刻まない)
export function msrStripInline(patients, presentIds) {
  if (!Array.isArray(patients) || !presentIds || !presentIds.size) return patients;
  let changed = false;
  const next = patients.map(p => {
    const pf = p && p.personalFile;
    const list = pf && Array.isArray(pf.monthlyServiceRecords) ? pf.monthlyServiceRecords : null;
    if (!list || !list.length) return p;
    const keep = list.filter(s => !(s && s.month && presentIds.has(msrItemId(p.id, s.month))));
    if (keep.length === list.length) return p;
    changed = true;
    return { ...p, personalFile: { ...pf, monthlyServiceRecords: keep } };
  });
  return changed ? next : patients;
}

// 月初めの自動の控え: 前の月の記録がある利用者のうち、店舗データにも置き場にも無い方の行を作る
//   recordsOf(p) → その月の提供記録(並べ済み)・existingIds = 置き場にある item_id(消した印の行も含む = 消した月は作り直さない)
export function msrAutoRows(patients, month, recordsOf, existingIds, nowIso, by = '') {
  const rows = [];
  (Array.isArray(patients) ? patients : []).forEach(p => {
    if (!p || p.id == null) return;
    const id = msrItemId(p.id, month);
    if (existingIds && existingIds.has(id)) return;
    const inl = (p.personalFile && p.personalFile.monthlyServiceRecords) || [];
    if (inl.some(s => s && s.month === month)) return; // 店舗データの中にある = 移す処理に任せる
    const records = recordsOf(p) || [];
    if (!records.length) return;
    const data = { id: `monthly_${month}_${Date.parse(nowIso) || 0}_${p.id}`, month, recordCount: records.length, records, generatedAt: nowIso, autoCreated: true };
    rows.push({ kind: MSR_KIND, id, data, base_rev: 0, saved_at: Date.parse(nowIso) || 0, by });
  });
  return rows;
}

// 移すときに置き場にすでに同じ月があった行のうち、店舗データの中の方が新しく作ったもの(generatedAt が後)は、置き場の版(rev)の上に書き直す行にする
export function msrNewerRetry(rows, results) {
  const byId = new Map((Array.isArray(results) ? results : []).filter(x => x && !x.ok && !x.bad && !x.missing && Number(x.rev) > 0).map(x => [String(x.id), x]));
  const out = [];
  (Array.isArray(rows) ? rows : []).forEach(r => {
    const x = byId.get(String(r.id)); if (!x) return;
    const mine = String((r.data && r.data.generatedAt) || ''), theirs = String((x.data && x.data.generatedAt) || '');
    if (x.deleted || !mine || mine <= theirs) return; // 消した月は戻さない・置き場の方が新しいか同じならそのまま
    out.push({ ...r, base_rev: Number(x.rev) });
  });
  return out;
}
