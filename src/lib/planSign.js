// ★ 2026-12-21(本部「計画書は つむぎで全部。署名も つむぎでできたら」): 計画書の 画面での署名(説明・同意)。
//   - 署名は 計画書の記録の中ではなく 別の並び appData.planSigns に 1 件ずつ足す(消すときは墓石)。
//     計画書の記録は 保存のたびに丸ごと置きかわる(新しい _savedAt が勝つ)ので、記録の中に入れると 古い画面の保存で署名が消える。足すだけの並びなら消えない
//   - 絵は 画像ではなく 線の道すじ(path・400×130 のます目・1 件 1〜3 KB)。店舗データを重くしない・紙にそのまま線で出る・電波が無くても書ける
//   - 署名したときの計画書の中身の印(hash)を控える。あとで中身が変わったら「署名のあとに内容が変わりました」= 紙に署名を出さない(変わった内容に 前の署名が乗らないように)
//   通信・React は使わない(単体テストあり)
export const PLAN_SIGN_W = 400, PLAN_SIGN_H = 130;
// 中身の印に入れない項目(同意の日付・説明者・状態の印など。署名のあとに書き足しても「内容が変わった」としない)
const HASH_SKIP = new Set(['draft', 'setsumeiDate', 'setsumeisha', 'doui', 'consentDate', 'consentName', 'familyName', 'relation', 'reportDate', 'aiDraft', 'seals']);
const _empty = (v) => v == null || v === '' || v === false || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);
// ★ 2026-12-23 trial804: 評価(目標の達成度・総括・再評価日・①〜⑤の 実施 / 達成 / 効果・個別機能訓練の 実施後の変化 / 課題)は、署名のあと 期間の終わりに入れるもの。
//   入れただけで「署名のあとに内容が変わりました」になっていた → 評価の欄は 中身の印に入れない。前の決まり(評価も入れた印)で付けた署名も そのまま通す(planSignValid)
const HASH_EVAL = new Set(['shortAchieve', 'longAchieve', 'soukatsu', 'saihyokaDate', 'evaluator', 'henka', 'kadai']);
const HASH_EVAL_SVC = new Set(['jisshi', 'tassei', 'effect']);
// ★ 2027-01-01 trial867: 運動器機能向上計画書の 月ごとの「月末の評価」(months[].achieve / evalText)も 署名のあとに入れるもの → 中身の印に入れない。
//   署名のときに空だった評価は もともと印に入っていない(空の項目は見ない)ので、前に付けた署名も そのまま通る(評価が入っていた署名は planSignHashFull で通る)
const HASH_EVAL_MONTH = new Set(['achieve', 'evalText']);
const _subSkip = (k) => (k === 'services' ? HASH_EVAL_SVC : k === 'months' ? HASH_EVAL_MONTH : null);
function _stable(v, top, ev, skip) {
  if (Array.isArray(v)) return '[' + v.map(x => _stable(x, false, false, skip)).join(',') + ']';
  if (v && typeof v === 'object') {
    const ks = Object.keys(v).filter(k => !k.startsWith('_') && !(top && HASH_SKIP.has(k)) && !(top && ev && HASH_EVAL.has(k)) && !(skip && skip.has(k))).sort();
    const parts = [];
    ks.forEach(k => { const s = _stable(v[k], false, false, (top && ev) ? _subSkip(k) : null); if (s !== '' && s !== '[]' && s !== '{}') parts.push(JSON.stringify(k) + ':' + s); });
    return '{' + parts.join(',') + '}';
  }
  if (_empty(v)) return '';
  return JSON.stringify(typeof v === 'number' ? v : String(v));
}
const _hashOf = (s) => {
  let h1 = 5381, h2 = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = ((h1 << 5) + h1 + c) | 0; h2 = ((h2 << 5) + h2 ^ c) | 0; }
  return (h1 >>> 0).toString(36) + '-' + (h2 >>> 0).toString(36) + '-' + s.length.toString(36);
};
// 計画書の中身の印(鍵の並び順・空の項目・_ で始まる時刻の項目・評価の欄は見ない)
export function planSignHash(rec) {
  if (!rec || typeof rec !== 'object') return '';
  return _hashOf(_stable(rec, true, true, null));
}
// 前の決まりの印(評価の欄も入れる)。trial803 までに付けた署名を そのまま通すため
export function planSignHashFull(rec) {
  if (!rec || typeof rec !== 'object') return '';
  return _hashOf(_stable(rec, true, false, null));
}
// 書いた線(画面の点)→ 400×130 のます目の道すじ。近すぎる点は間引く
export function strokesToPath(strokes, srcW, srcH) {
  const w = Number(srcW) || PLAN_SIGN_W, h = Number(srcH) || PLAN_SIGN_H; const kx = PLAN_SIGN_W / w, ky = PLAN_SIGN_H / h;
  const out = [];
  (Array.isArray(strokes) ? strokes : []).forEach(st => {
    const pts = []; let lx = null, ly = null;
    (Array.isArray(st) ? st : []).forEach((p, i, arr) => {
      const x = Math.max(0, Math.min(PLAN_SIGN_W, Math.round(Number(p[0]) * kx))), y = Math.max(0, Math.min(PLAN_SIGN_H, Math.round(Number(p[1]) * ky)));
      if (isNaN(x) || isNaN(y)) return;
      if (lx != null && i !== arr.length - 1 && Math.abs(x - lx) + Math.abs(y - ly) < 2) return;
      if (lx === x && ly === y) return;
      pts.push(x + ' ' + y); lx = x; ly = y;
    });
    if (pts.length === 1) pts.push(pts[0]);            // 点だけ(「、」など)も残す
    if (pts.length) out.push('M' + pts[0] + 'L' + pts.slice(1).join(' '));
  });
  return out.join('');
}
// 道すじは 数字と M L と空白だけ(同期で届いた文字を そのまま紙の HTML に入れるので、ほかの文字は落とす)
export const planSignPathSafe = (d) => String(d || '').replace(/[^ML0-9 ]/g, '');
// 書いた線の入る範囲(余白つき)。紙の署名の欄は低い(10mm ほど)ので、書いた範囲に合わせて大きく出す
export function planSignBox(d) {
  const n = (String(d || '').match(/[0-9.]+/g) || []).map(Number).filter(x => isFinite(x));
  if (n.length < 2) return [0, 0, PLAN_SIGN_W, PLAN_SIGN_H];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < n.length; i += 2) { if (n[i] < x0) x0 = n[i]; if (n[i] > x1) x1 = n[i]; if (n[i + 1] < y0) y0 = n[i + 1]; if (n[i + 1] > y1) y1 = n[i + 1]; }
  const pad = 6; let w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2; let x = x0 - pad, y = y0 - pad;
  // 点や短い線だけのときに 大きく引きのばさない
  if (w < 90) { x -= (90 - w) / 2; w = 90; } if (h < 30) { y -= (30 - h) / 2; h = 30; }
  const r = (v) => Math.round(v * 10) / 10; return [r(x), r(y), r(w), r(h)];
}
export function planSignSvg(sign, style) {
  const d = planSignPathSafe(sign && sign.path); if (!d) return '';
  const bx = planSignBox(d);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bx.join(' ')}" preserveAspectRatio="xMidYMid meet" data-plan-sign="1" style="${style || 'height:100%;max-width:100%;display:block;margin:0 auto;'}"><path d="${d}" fill="none" stroke="#111827" stroke-width="${Math.round(bx[3] * 0.035 * 10) / 10}" stroke-linecap="round" stroke-linejoin="round"/></svg>`; // 線の太さは 出す高さの 3.5%(紙の 10mm の欄で 0.35mm ほど)
}
// その計画書の いちばん新しい署名(取り消したものは 並びから外れている)
export function planSignOf(signs, planId) {
  let best = null;
  (Array.isArray(signs) ? signs : []).forEach(s => { if (s && String(s.planId) === String(planId) && (!best || (Number(s.at) || 0) > (Number(best.at) || 0))) best = s; });
  return best;
}
// 署名が 今の中身のものか
export const planSignValid = (sign, rec) => !!(sign && rec && sign.hash && (sign.hash === planSignHash(rec) || sign.hash === planSignHashFull(rec)));
// 紙・画面に出してよい署名(今の中身のものだけ)。無ければ null
export const planSignFor = (signs, rec) => { const s = rec ? planSignOf(signs, rec.id) : null; return planSignValid(s, rec) ? s : null; };
export function planSignNew({ planId, kind, patientId, signer, signerName, relation, staffName, date, path, hash, now }) {
  const t = Number(now) || Date.now();
  return { id: `ps_${planId}_${t}`, planId: String(planId), kind: String(kind || ''), patientId, signer: signer === 'proxy' ? 'proxy' : 'self',
    signerName: String(signerName || '').trim(), relation: signer === 'proxy' ? String(relation || '').trim() : '', staffName: String(staffName || '').trim(),
    date: String(date || '').slice(0, 10), at: t, path: planSignPathSafe(path), hash: String(hash || ''), _savedAt: t };
}
export function planSignDateJp(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (!m) return '';
  const y = +m[1]; return `${y >= 2019 ? '令和' + (y - 2018 === 1 ? '元' : y - 2018) : y}年${+m[2]}月${+m[3]}日`;
}
// 「ご本人」/「代筆 〇〇（長女）」
export function planSignWho(sign) {
  if (!sign) return '';
  if (sign.signer !== 'proxy') return 'ご本人';
  return `代筆 ${sign.signerName || ''}${sign.relation ? `（${sign.relation}）` : ''}`.trim();
}

// ★ 2026-12-21 段 ②(ケアマネの画面の「計画書」の枠): 署名をもらったときの紙を そのまま控える(あとで計画書を直しても、署名した紙は変わらない)。
//   置き場は store_items(種類 plansnap・店舗データの中には入れない = 重くしない)。鍵は「利用者の番号_署名の id」(利用者ごとに探せる・消せる)
export const PLAN_SNAP_KIND = 'plansnap';
export const planSnapPrefix = (pid) => `${pid}_`;
export const planSnapId = (pid, signId) => `${pid}_${signId}`;
export const PLAN_KIND_LABEL = { tsusho: '通所介護計画書', kinou: '個別機能訓練計画書', undouki: '運動器機能向上計画書' };
export const planSignTitle = (sign) => String((sign && sign.title) || PLAN_KIND_LABEL[sign && sign.kind] || '計画書');

// ★ 2026-12-22 trial799(本部が 利用者さんに書いてもらって「手のひら・小指側が触れると 画面が揺れる・線が入る」): 署名の画面での 手のひらの見分け。
//   触れ始め(pointerdown)を どう扱うか: 'start' = 新しい 1 画 / 'replace' = いま書いている 1 画を捨てて こちらを書く / 'ignore' = 線にしない
//   ・ペンで書き始めたあと(penSeen)の 指・手のひら(touch)は 線にしない
//   ・広い触れ(手のひら・小指のつけ根)は 線にしない(指先は 40〜50px くらい)
//   ・書いているあいだの 2 つ目の触れは 線にしない。ただし ペンは いつでも勝つ / 先の触れが 置いたまま動いていない(手のひら)なら あとの触れで書ける
export const SIGN_PALM_SIZE = 90, SIGN_PALM_STILL = 8, SIGN_PALM_STILL_MS = 150, SIGN_REST_MOVE = 5, SIGN_REST_MS = 800;
export function signPalmDown({ type, w, h, penSeen, active } = {}) {
  const t = type || 'mouse';
  if (t === 'touch' && penSeen) return 'ignore';
  if (t === 'touch' && Math.max(Number(w) || 0, Number(h) || 0) >= SIGN_PALM_SIZE) return 'ignore';
  if (!active) return 'start';
  if (t === 'pen' && active.type !== 'pen') return 'replace';
  if (t === 'touch' && active.type === 'touch' && (Number(active.moved) || 0) < SIGN_PALM_STILL && (Number(active.age) || 0) >= SIGN_PALM_STILL_MS) return 'replace';
  return 'ignore';
}
// 離したとき: 動かないまま長く触れていた 指・手のひらは 線(点)にしない(ペンの点・短い点は残す)
export function signPalmRest({ type, moved, age } = {}) {
  return (type || 'mouse') === 'touch' && (Number(moved) || 0) < SIGN_REST_MOVE && (Number(age) || 0) > SIGN_REST_MS;
}
