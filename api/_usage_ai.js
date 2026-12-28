// ★ 2026-12-23 trial803(本部「AI は 月ごと + 店舗ごとに。モニタリングでいくら・計画書でいくら。計画書は ケアプランからの下書きと 前の計画書の読み込みを分けて」
//   「AWS の 写真・PDF が 0 になっている」): 利用量の集計の決まり(鍵の名前だけで数える・中身は読まない)。画面を持たない = 検査しやすい形で ここに置く
//
// AI の記録の鍵: usage/anthropic/<年月>/<日時>-<乱数>-<系統>-i<入力>-o<出力>-s<店舗>[.<使いみち>].json
//   使いみち(use): monitoring = モニタリングの下書き / careplan = ケアプランから計画書の下書き / planimport = 前の計画書の取り込み / kkplan = チェックシートから個別機能訓練の案
//   2026-12-23 より前の記録には 使いみちが無い → 系統で見分ける(haiku = モニタリング・sonnet/opus = 計画書(内訳の記録なし)= plan)
export const AI_USES = ['monitoring', 'careplan', 'planimport', 'kkplan', 'plan', 'other']; // ★ trial826: kkplan = 個別機能訓練計画書の チェックシートから訓練の案
export const AI_USE_LABEL = { monitoring: 'モニタリングの下書き', careplan: '計画書: ケアプランから下書き', planimport: '計画書: 前の計画書の取り込み', kkplan: '計画書: チェックシートから訓練の案', plan: '計画書（内訳の記録なし）', other: 'そのほか' };
export const aiUseClean = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
// ★ 2026-12-28 trial849(本部「目安ではなく ちゃんとした数値を」→ 目安の金額が 実際の約 10 倍に出ていた): モデルの版も 鍵の名前に残す
//   モニタリングは 12/15(安定版は 12/16)から「同じ系統のいちばん新しい版」を自動で使う = Haiku 5.5(入力 $0.10・出力 $0.50)。
//   概算は 前の版(Haiku 4.5 = $1 / $5)の単価のままだった。鍵は …-v55-haiku-i… の形(前の版の読み取りは .*- で そのまま読める)
export const aiVerOf = (model) => { const m = /^claude-(?:sonnet|haiku|opus)-(\d{1,2})(?:-(\d{1,2}))?(?:-|$)/.exec(String(model || '')); return m ? Number(m[1]) * 10 + (Number(m[2]) || 0) : 0; };
export function aiUsageKey({ ym, stamp, rand, fam, input, output, sid, use, ver }) {
  const u = aiUseClean(use); const v = Number(ver) > 0 ? `v${Math.round(Number(ver))}-` : '';
  return `usage/anthropic/${ym}/${stamp}-${rand}-${v}${fam}-i${Number(input) || 0}-o${Number(output) || 0}-s${sid}${u ? '.' + u : ''}.json`;
}
export function aiUsageParseKey(key) {
  const m = /^usage\/anthropic\/(\d{4}-\d{2})\/.*-(haiku|sonnet|opus|other)-i(\d+)-o(\d+)-s([A-Za-z0-9_-]*)(?:\.([a-z0-9]+))?\.json$/.exec(String(key || '')); if (!m) return null;
  const fam = m[2]; const raw = m[6] || '';
  const use = AI_USES.includes(raw) && raw !== 'plan' ? raw : (raw ? 'other' : (fam === 'haiku' ? 'monitoring' : (fam === 'sonnet' || fam === 'opus') ? 'plan' : 'other'));
  const k = String(key); const vm = /-v(\d{1,3})-(?:haiku|sonnet|opus|other)-i\d+-o\d+-s/.exec(k); const dm = /\/(\d{8})T\d{6}-/.exec(k);
  return { ym: m[1], fam, input: Number(m[3]) || 0, output: Number(m[4]) || 0, sid: m[5] || 'unknown', use, ver: vm ? Number(vm[1]) : 0, day: dm ? dm[1] : '' };
}
// 1 件の単価 [入力, 出力](ドル / 100 万トークン)。rates.anthropicUsdPerM = 今の版の単価。
//   anthropicOlder[系統] = { below: この版より前は, rate } / anthropicNoVer[系統] = { before: この日より前の 版の印の無い記録は, ver } / anthropicLong[系統] = { from, over, rate }(長い入力の単価)
export function aiRateFor(r, rates) {
  const per = (rates && rates.anthropicUsdPerM) || {}; const fam = r && r.fam; let rt = per[fam] || per.other || [3, 15];
  const nv = rates && rates.anthropicNoVer && rates.anthropicNoVer[fam]; const od = rates && rates.anthropicOlder && rates.anthropicOlder[fam]; const lg = rates && rates.anthropicLong && rates.anthropicLong[fam];
  let ver = Number(r && r.ver) || 0;
  if (!ver && nv && r.day && r.day < String(nv.before)) ver = Number(nv.ver) || 0;
  if (ver && od && ver < Number(od.below)) return od.rate;
  if (lg && (!ver || ver >= Number(lg.from)) && Number(r.input) > Number(lg.over)) return lg.rate;
  return rt;
}
const blank = () => ({ calls: 0, input: 0, output: 0, estUsd: 0 });
const add = (o, r, usd) => { o.calls += 1; o.input += r.input; o.output += r.output; o.estUsd += usd; };
const fin = (o, usdJpy) => ({ ...o, estUsd: Math.round(o.estUsd * 1000) / 1000, estJpy: Math.round(o.estUsd * usdJpy) });
// keys = S3 の鍵の並び。rates = { anthropicUsdPerM: { haiku: [入力, 出力], … }, usdJpy }
export function aiUsageSummarize(keys, rates, ymNow) {
  const usdJpy = Number(rates && rates.usdJpy) || 150;
  const months = {};
  for (const k of (keys || [])) {
    const r = aiUsageParseKey(k); if (!r) continue; const rt = aiRateFor(r, rates); const usd = (r.input * rt[0] + r.output * rt[1]) / 1e6;
    const mo = months[r.ym] = months[r.ym] || { ym: r.ym, ...blank(), byStore: {}, byUse: {}, byFam: {} };
    add(mo, r, usd);
    const st = mo.byStore[r.sid] = mo.byStore[r.sid] || { ...blank(), byUse: {} }; add(st, r, usd);
    add(st.byUse[r.use] = st.byUse[r.use] || blank(), r, usd);
    add(mo.byUse[r.use] = mo.byUse[r.use] || blank(), r, usd);
    mo.byFam[r.fam] = (mo.byFam[r.fam] || 0) + 1;
  }
  const finUse = (bu) => Object.fromEntries(Object.entries(bu).map(([k, v]) => [k, fin(v, usdJpy)]));
  const list = Object.values(months).sort((x, y) => y.ym.localeCompare(x.ym)).map(mo => ({ ...fin({ calls: mo.calls, input: mo.input, output: mo.output, estUsd: mo.estUsd }, usdJpy), ym: mo.ym, byFam: mo.byFam, byUse: finUse(mo.byUse),
    byStore: Object.fromEntries(Object.entries(mo.byStore).map(([sid, st]) => [sid, { ...fin({ calls: st.calls, input: st.input, output: st.output, estUsd: st.estUsd }, usdJpy), byUse: finUse(st.byUse) }])) }));
  const cur = list.find(x => x.ym === ymNow) || { ym: ymNow, calls: 0, input: 0, output: 0, estUsd: 0, estJpy: 0, byStore: {}, byUse: {}, byFam: {} };
  return { ym: ymNow, month: cur, byStore: cur.byStore, byFam: cur.byFam, months: list };
}
// AWS S3 の控えの種類。写真・PDF は api/backup-photos.js が storage/<元の場所> に置く(前は pf/ で数えていて、いつも 0 と出ていた)
export function awsGroupOf(key) {
  const k = String(key || '');
  return (k.startsWith('storage/') || k.startsWith('pf/')) ? 'photos' : k.startsWith('app_state/') ? 'appState' : k.startsWith('ticket_records/') ? 'records' : k.startsWith('tables/') ? 'tables' : k.startsWith('usage/') ? 'usage' : 'other';
}
