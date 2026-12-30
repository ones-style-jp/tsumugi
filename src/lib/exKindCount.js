// ★ 2026-12-30 trial858(計画書の残り「訓練の種類ごとの実施回数を 評価とモニタリングに」):
//   提供記録入力に入れた運動(○ や数値)を、訓練の種類(下肢筋力 など・lib/exKind.js)ごとに「何回の通所で行ったか」で数える。
//   ・計画書の評価(前回の計画書の評価・①〜⑤ の実施 / 達成)のそばに「記録では：通所 26 回のうち 下肢筋力 24 回」と出す
//   ・モニタリングの AI に「どの種類を中心に取り組んだか」の材料として渡す(予定が残っている方は 数字でなく「毎回」「ときどき」の言葉で)
//   数えるのは 記録に入れた運動だけ(集団体操など 記録に無いものは 数えない)。温め・ほぐしは 訓練に数えない(rows には notTraining の印つきで入る)
import { EX_KINDS, exKindOf } from './exKind.js';

// 値が「行った」か(○・数値・文字 = 行った ／ 空・×・ー = 行っていない)
const NOT_DONE = /^[×✕xXｘＸーｰ—\-－―]+$/;
export const exValDone = (v) => { const s = String(v == null ? '' : v).trim(); return !!s && !NOT_DONE.test(s); };

// その日の記録で 行った運動 [{ id, name }]。
//   slots = 運動項目(マシン運動 + 個別運動の枠 type:'individual')・menu = 個別運動のメニュー・effId(cur, slotId) = 枠に入っている運動の id(省くと 記録の itemId)
export const exDoneOn = (rec, opt) => {
  const o = opt || {}; const ex = rec && rec.exercises; if (!ex || typeof ex !== 'object') return [];
  const menu = Array.isArray(o.menu) ? o.menu : []; const out = []; const seen = new Set();
  const push = (it) => { if (it && it.id != null && !seen.has(it.id)) { seen.add(it.id); out.push({ id: it.id, name: it.name }); } };
  (Array.isArray(o.slots) ? o.slots : []).forEach((sl) => { if (!sl) return; const v = ex[sl.id];
    if (sl.type === 'individual') { const cur = (v && typeof v === 'object') ? v : { value: v }; if (!exValDone(cur.value)) return;
      const id = o.effId ? o.effId(cur, sl.id) : cur.itemId; const m = menu.find((x) => x && x.id === id); if (m) push(m); return; }
    if (exValDone(v && typeof v === 'object' ? v.value : v)) push(sl); });
  return out;
};

// 通所の記録の一覧 → 種類ごとの回数。
//   返り値: { visits(通所の回数), withEx(運動の記録がある回), rows: [{ key, label, mon, notTraining, n, names }](EX_KINDS の順), rest: [{ name, n }](種類の分からない運動) }
export const exKindCount = (recs, opt) => {
  const o = opt || {}; const kinds = o.kinds || {}; const L = (Array.isArray(recs) ? recs : []).filter(Boolean);
  const cnt = new Map(); const names = new Map(); const rest = new Map(); let withEx = 0;
  L.forEach((r) => { const done = exDoneOn(r, o); if (done.length) withEx++; const ks = new Set();
    done.forEach((it) => { const k = exKindOf(it, kinds); if (!k) { rest.set(it.name, (rest.get(it.name) || 0) + 1); return; }
      ks.add(k); if (!names.has(k)) names.set(k, []); if (!names.get(k).includes(it.name)) names.get(k).push(it.name); });
    ks.forEach((k) => cnt.set(k, (cnt.get(k) || 0) + 1)); });
  const rows = EX_KINDS.filter((k) => cnt.has(k.key)).map((k) => ({ key: k.key, label: k.label, mon: k.mon, notTraining: !!k.notTraining, n: cnt.get(k.key), names: names.get(k.key) }));
  return { visits: L.length, withEx, rows, rest: [...rest].map(([name, n]) => ({ name, n })) };
};

// 回数を言葉に(total = 運動の記録がある回)。1 回だけのときは 言葉にしない
export const exKindFreqWord = (n, total) => { if (!n || !total || total < 2) return ''; if (n >= total) return '毎回'; const r = n / total; return r >= 0.75 ? 'ほとんどの回' : r >= 0.4 ? '半分ほどの回' : 'ときどき'; };

// 回数の多い順(同じなら EX_KINDS の順)・訓練だけ
export const exKindCountTop = (res) => ((res && res.rows) || []).filter((r) => !r.notTraining).map((r, i) => ({ r, i })).sort((a, b) => (b.r.n - a.r.n) || (a.i - b.i)).map((x) => x.r);

// モニタリングの AI に渡す 1 行('' = 渡さない)。noCount = 当月の予定が残っている方(数字を渡さない)
//   例: 「通所 8 回のうち: 下肢の筋力 8回（毎回）／持久力 6回／バランス 2回」・noCount「下肢の筋力: 毎回／持久力: ほとんどの回／バランス: ときどき」
export const exKindCountLine = (res, opt) => {
  const top = exKindCountTop(res); if (!top.length || !res.withEx) return '';
  const tot = res.withEx;
  if (opt && opt.noCount) return top.map((r) => { const w = exKindFreqWord(r.n, tot); return w ? `${r.mon}: ${w}` : r.mon; }).join('／');
  const head = res.withEx < res.visits ? `通所 ${res.visits} 回のうち 運動の記録がある ${tot} 回について` : `通所 ${tot} 回のうち`;
  return `${head}: ${top.map((r) => `${r.mon} ${r.n}回${tot > 1 && r.n >= tot ? '（毎回）' : ''}`).join('／')}`;
};

// 計画書の文(サービス提供内容・訓練項目)に出てくる 訓練の種類。目的の言葉(「歩行の安定を図る」)でなく 行うこと(「下肢の筋力運動」)に当てる
const TEXT_RE = [
  ['leg', /下肢|足腰|足の力|脚力|立ち上がり(?:の)?(?:練習|訓練)|スクワット|かかと上げ|足を高く上げ/],
  ['arm', /上肢|腕の(?:筋力|力|運動)|肩と腕/],
  ['trunk', /体幹|腹筋|背筋/],
  ['balance', /バランス|片足立ち|踏み台/],
  ['endurance', /有酸素|持久力|耐久性|自転車こぎ|エルゴ|バイク/],
  ['rom', /ストレッチ|関節の(?:運動|動き)|柔軟|可動域/],
  ['gait', /歩行(?:の)?(?:訓練|練習)|歩く練習|平行棒|屋外歩行/],
  ['hand', /手指|つまむ|巧緻|手先/],
  ['adl', /生活動作(?:の)?(?:訓練|練習)|更衣(?:の)?(?:訓練|練習)|家事(?:の)?(?:訓練|練習)/],
  ['oral', /口腔|口の体操|発声|嚥下|飲み込みの(?:訓練|練習)/],
  ['cog', /頭の体操|脳トレ|計算|回想/],
];
export const exKindsInText = (text) => { const s = String(text == null ? '' : text).normalize('NFKC'); if (!s.trim()) return []; return TEXT_RE.filter(([, re]) => re.test(s)).map(([k]) => k); };

// 行に出す種類の回数(keys = その行の種類)。お店の運動に その種類が 1 つも無いとき(avail に無い)は 数えようがないので出さない
//   返り値: [{ key, label, n }]
export const exKindCountFor = (res, keys, avail) => {
  const rows = (res && res.rows) || []; const has = (k) => !avail || (avail.has ? avail.has(k) : avail.includes(k));
  return (Array.isArray(keys) ? keys : []).map((k) => { const d = EX_KINDS.find((x) => x.key === k); if (!d || d.notTraining) return null; const r = rows.find((x) => x.key === k);
    if (!r && !has(k)) return null; return { key: k, label: d.label, n: r ? r.n : 0 }; }).filter(Boolean);
};

// 計画書の「数える期間」: 作成日から、次の計画書の作成日の前の日(無ければ 今日)まで。長くても 直近の 12 か月。
//   どれも YYYY-MM-DD。返り値: { from, to, clipped(12 か月で切った) } / null(作成日が無い・まだ始まっていない)
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dOf = (iso, addDay) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + (addDay || 0));
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const planCountRange = (createdIso, nextIso, todayIso) => {
  const f = String(createdIso || ''); const today = String(todayIso || ''); if (!ISO.test(f) || !ISO.test(today)) return null;
  let t = today; const nf = String(nextIso || ''); if (ISO.test(nf) && nf > f) { const p = isoOf(dOf(nf, -1)); if (p < t) t = p; }
  if (t < f) return null;
  const lim = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 13, Number(t.slice(8, 10)) + 1); const limIso = isoOf(lim);
  return f < limIso ? { from: limIso, to: t, clipped: true } : { from: f, to: t, clipped: false };
};

// ★ trial859: 運動器機能向上計画書の「i か月目」の数える期間。期間の始まり(periodFrom)の月から数えて、欄の月(label = 「11月」)に合う月。
//   期間の始まり・終わり・今日で切る。返り値: { from, to } / null(まだ来ていない月・期間が無い)
export const planMonthRange = (periodFromIso, periodToIso, i, label, todayIso) => {
  const pf = String(periodFromIso || ''), today = String(todayIso || ''); if (!ISO.test(pf) || !ISO.test(today)) return null;
  const pt = ISO.test(String(periodToIso || '')) ? String(periodToIso) : '';
  const ym = (k) => { const d = new Date(Number(pf.slice(0, 4)), Number(pf.slice(5, 7)) - 1 + k, 1); return { y: d.getFullYear(), m: d.getMonth() + 1 }; };
  const want = Number((String(label == null ? '' : label).normalize('NFKC').match(/(\d{1,2})\s*月/) || [])[1] || 0);
  let pick = ym(Number(i) || 0); if (want) { for (let k = 0; k <= 3; k++) { const c = ym(k); if (c.m === want) { pick = c; break; } } }
  const mk = `${pick.y}-${String(pick.m).padStart(2, '0')}`; let f = `${mk}-01`, t = `${mk}-${String(new Date(pick.y, pick.m, 0).getDate()).padStart(2, '0')}`;
  if (f < pf) f = pf; if (pt && t > pt) t = pt; if (t > today) t = today;
  return t < f ? null : { from: f, to: t };
};
