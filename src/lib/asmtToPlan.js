// ★ 2026-12-24 trial814(作成の流れは ① フェイスシート・アセスメント → ② 通所介護計画書 なのに、① の 10〜23 の答えが ② に入らなかった):
//   アセスメントシートの答えを、通所介護計画書の 4 つの欄へ 1 行ずつ入れる。
//     健康状態(10)                      → 健康状態
//     社会との関わり(20)                → 利用者本人の社会参加の状況
//     居住環境(22)・家族等の状況(21)    → 利用者の居宅の環境
//     口腔(18・「問題なし」だけなら入れない)・その他留意すべき事項(23) → ケアの上での医学的リスク・留意事項
//   行は「見出し：選んだ答え（一言）」の形。同じ見出しの行が もう入っていれば その行を置きかえる(見直しのとき 前のアセスメントの行が残らない)。
//   欄に入りきる行だけ入れる(入力の欄は 枠に入る分までしか打てない作り = KKField と同じ決まり)。入りきらない行は 入れずに 知らせる。
const t = (v) => String(v ?? '').trim();
const line = (label, x, skipV) => { const v = t(x && x.v), n = t(x && x.note); if (!v && !n) return ''; if (skipV && skipV.includes(v) && !n) return ''; return `${label}：${v && n ? `${v}（${n}）` : (v || n)}`; };
export const ASMT_PLAN_FIELDS = [['kenkoJotai', '健康状態'], ['shakaiSanka', '社会参加の状況'], ['kyotakuKankyo', '居宅の環境'], ['iryoRisk', '医学的リスク・留意事項']];
export function asmtPlanLines(items) {
  const it = (items && typeof items === 'object') ? items : {};
  const f = (a) => a.filter(Boolean);
  return {
    kenkoJotai: f([line('健康状態', it.health)]),
    shakaiSanka: f([line('社会との関わり', it.shakai)]),
    kyotakuKankyo: f([line('居住環境', it.kankyo), line('家族等の状況', it.kazoku)]),
    iryoRisk: f([line('口腔', it.koukuu, ['問題なし']), line('留意事項', it.sonota)]),
  };
}
// cur = 今の欄の文 / lines = 入れたい行 / fits(文) = 欄に入りきるか。返り: { v, put: 入れた行の数, full: 入りきらなかった行の数 }
export function asmtPlanMerge(cur, lines, fits) {
  const ok = typeof fits === 'function' ? fits : () => true;
  let rows = String(cur ?? '').split('\n'); while (rows.length && !t(rows[rows.length - 1])) rows.pop();
  let put = 0, full = 0;
  for (const ln of (lines || [])) {
    const label = ln.slice(0, ln.indexOf('：') + 1); if (!label) continue;
    const i = rows.findIndex(r => t(r).startsWith(label));
    if (i >= 0 && t(rows[i]) === ln) continue;
    const next = i >= 0 ? rows.map((r, k) => (k === i ? ln : r)) : [...rows, ln];
    if (ok(next.join('\n'))) { rows = next; put++; } else full++;
  }
  return { v: rows.join('\n'), put, full };
}
// 計画書(rec)に アセスメントの答え(items)を重ねる。caps = 欄ごとの大きさ・boxOk(文, 欄) = 入りきるか。返り: { patch, put: [欄の名前], full: [欄の名前] }
export function asmtPlanApply(rec, items, caps, boxOk) {
  const L = asmtPlanLines(items); const patch = {}; const put = [], full = [];
  ASMT_PLAN_FIELDS.forEach(([k, label]) => {
    if (!L[k].length) return;
    const r = asmtPlanMerge(rec && rec[k], L[k], (s) => !boxOk || boxOk(s, caps && caps[k]));
    if (r.put) { patch[k] = r.v; put.push(label); }
    if (r.full) full.push(label);
  });
  return { patch, put, full };
}
