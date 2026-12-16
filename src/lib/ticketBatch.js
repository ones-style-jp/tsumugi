// ★ 2026-12-14 trial746(本部「12 月に来た利用者の提供記録を まとめて印刷・ダウンロードできるように。休止中の方も特記に書いてあったりするので 基本 入れておく。
//   両面印刷だと 3 枚の方の次の方が裏に刷られてしまう → 奇数枚の方に白紙を足すか、利用者ごとの ZIP か」):
//   サービス提供記録を 全員ぶん まとめて出すときの決まり(誰を入れるか・何枚になるか・白紙を足す所・ファイルの名前)。画面や PDF には触らない計算だけ
export const TK_BATCH_MAX_MONTHS = 12;
export const TK_EX_PER_ROW = 10; // 画面の紙(TicketView)と同じ: 運動が 10 項目までなら 1 枚 7 日・超えたら 5 日
export const tkPerPage = (exLen) => ((exLen || 0) <= TK_EX_PER_ROW ? 7 : 5);

const pad2 = (n) => String(n).padStart(2, '0');
const ymOf = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{1,2})$/); if (!m) return null; const y = Number(m[1]), mo = Number(m[2]); return (mo >= 1 && mo <= 12) ? { y, m: mo } : null; };

// 'YYYY-MM' 〜 'YYYY-MM' の月の並び(逆に入っていたら入れかえる・長すぎるときは 終わりの cap か月)
export const tkMonths = (from, to, cap = TK_BATCH_MAX_MONTHS) => {
  let a = ymOf(from), b = ymOf(to);
  if (!a && !b) return [];
  if (!a) a = b; if (!b) b = a;
  if (a.y * 12 + a.m > b.y * 12 + b.m) { const t = a; a = b; b = t; }
  const out = [];
  let y = a.y, m = a.m, g = 0;
  while ((y < b.y || (y === b.y && m <= b.m)) && g < 600) { out.push({ y, m, key: `${y}-${pad2(m)}` }); m++; if (m > 12) { m = 1; y++; } g++; }
  return cap && out.length > cap ? out.slice(out.length - cap) : out;
};

// 来た日の状態(予定=まだ来ていない日は数えない)
export const tkCame = (st) => st === '出席' || st === '振替' || st === '臨時';

// だれを入れるか。months = [{ rows: その月の全員ぶんの行(generateMonthlySchedule), perPage }]
//   all=true : その期間に行がある方 全員(休止・欠席だけの方も。事業所の休みの行しか無い方は入れない)
//   all=false: その期間に 1 日でも来た方だけ
// 返り値は ふりがな順。pages = その方の枚数(行のある月ごとに 切り上げ)
export const tkBatchPick = (patients, months, opts) => {
  const all = !(opts && opts.all === false);
  const by = new Map();
  (months || []).forEach((mo) => {
    const per = Math.max(1, Number(mo && mo.perPage) || 7);
    const cnt = new Map();
    ((mo && mo.rows) || []).forEach((r) => {
      if (!r || r.patientId == null) return;
      const k = String(r.patientId);
      const o = by.get(k) || { came: false, any: false, pages: 0, days: 0 };
      if (tkCame(r.status)) { o.came = true; o.days++; }
      if (r.status !== '休業') o.any = true;
      by.set(k, o);
      cnt.set(k, (cnt.get(k) || 0) + 1);
    });
    cnt.forEach((n, k) => { by.get(k).pages += Math.max(1, Math.ceil(n / per)); });
  });
  const out = [];
  (Array.isArray(patients) ? patients : []).forEach((p) => {
    if (!p || p.id == null) return;
    const o = by.get(String(p.id));
    if (!o || !(all ? o.any : o.came)) return;
    out.push({ id: p.id, name: String(p.name || ''), kana: String(p.kana || ''), came: o.came, days: o.days, pages: o.pages });
  });
  out.sort((a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja') || a.name.localeCompare(b.name, 'ja') || String(a.id).localeCompare(String(b.id)));
  return out;
};

// 白紙を足す所: 枚数が奇数の方のあと(いちばん後ろの方には足さない)。counts = 利用者ごとの枚数
export const tkPadPlan = (counts, pad) => {
  const c = (counts || []).map((n) => Math.max(0, Number(n) || 0));
  const after = c.map((n, i) => !!pad && n % 2 === 1 && i < c.length - 1);
  const blanks = after.filter(Boolean).length;
  return { after, blanks, total: c.reduce((a, n) => a + n, 0) + blanks };
};

// ファイルの名前に使えない字を外す
export const tkSafeName = (s) => String(s || '').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80) || '名前なし';
export const tkPeriodLabel = (months) => { const a = (months || [])[0], b = (months || [])[(months || []).length - 1]; if (!a) return ''; return a.key === b.key ? `${a.y}年${a.m}月` : `${a.y}年${a.m}月〜${b.y}年${b.m}月`; };
// ZIP の中のファイルの名前(ふりがな順に並ぶよう 頭に番号・同じ名前の方がいても重ならない)
export const tkZipNames = (targets, label) => {
  const w = String((targets || []).length).length < 2 ? 2 : String(targets.length).length;
  return (targets || []).map((t, i) => `${String(i + 1).padStart(w, '0')}_${tkSafeName(t.name)}_サービス提供記録_${tkSafeName(label)}.pdf`);
};

// ★ 2026-12-14 trial748(本部「PDF にするのをもう少し早く」): 1 名ずつ送ると 1 回 2〜4 秒かかる → 何名ぶんかを 1 回にまとめて送る(5 名で 7 秒ほど)・同時に何回か送る
// 送る組を決める。items = [{ bytes }](並び順のまま)。1 組は maxN 名まで・合わせて maxBytes まで(1 名で超える方は その方だけの組)
export const TK_CHUNK_MAX_N = 3; // 本番で測った: 20 名で 5 名ずつ・同時 6 組 = 16〜19 秒 / 3 名ずつ・同時 8 組 = 14 秒
export const TK_CHUNK_MAX_BYTES = 2.3 * 1024 * 1024; // PDF を作るサーバーは 1 回 3MB まで(送るときの包みのぶんを空ける)
export const tkChunks = (items, opts) => {
  const maxN = Math.max(1, Number(opts && opts.maxN) || TK_CHUNK_MAX_N);
  const maxB = Math.max(1, Number(opts && opts.maxBytes) || TK_CHUNK_MAX_BYTES);
  const out = []; let cur = []; let sz = 0;
  (items || []).forEach((it, i) => {
    const b = Math.max(0, Number(it && it.bytes) || 0);
    if (cur.length && (cur.length >= maxN || sz + b > maxB)) { out.push(cur); cur = []; sz = 0; }
    cur.push(i); sz += b;
  });
  if (cur.length) out.push(cur);
  return out;
};
// まとめて作った PDF を、利用者ごとのページに切り分ける場所。counts = 組の中の方ごとの枚数 → [{ start, n }]
export const tkSplitPlan = (counts) => { let s = 0; return (counts || []).map((c) => { const n = Math.max(0, Number(c) || 0); const o = { start: s, n }; s += n; return o; }); };
// 紙の HTML の枚数(1 枚 = class="tp …" の箱 1 つ)
export const tkPaperPages = (html) => (String(html || '').match(/class="tp[ "]/g) || []).length;
// 選んだ方の見出し(ファイル名に使う): 候補の全員 → 全員 / 来た方と同じ → 来た方 / それ以外 → N名
export const tkPickLabel = (cands, sel) => {
  const c = cands || [], s = sel || [];
  if (s.length && s.length === c.length) return '全員';
  const came = c.filter((t) => t.came).map((t) => String(t.id)).sort().join('|');
  if (s.length && s.map((t) => String(t.id)).sort().join('|') === came) return '来た方';
  return `${s.length}名`;
};
