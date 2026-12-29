// ★ 2026-12-28 trial842(本部「フェイスシートや既往歴も 入れてよいのでは。フェイスシートで 脊柱管狭窄症を追加したら、文に入るように」):
//   モニタリングの AI に渡す「フェイスシートの既往歴・現病歴」と、「その月に足された病名」。
//   ・既往歴は 利用者の kiou(フェイスシート・利用者マスタ・担当者会議の記録のどこで直しても ここに入る)。空なら フェイスシートの控え
//   ・足された病名は、直したときの控えから: changeLog(利用者マスタ / 担当者会議の記録・field 'kiou')と docUpdates(フェイスシートの編集・label '既往歴・現病歴')
//     前と後を「、」「・」改行などで区切って比べ、後にだけある言葉を「足された」とする。診断の日は分からない(控えの日付は つむぎに書いた日)
const _norm = (x) => String(x == null ? '' : x).normalize('NFKC').replace(/[\s　]+/g, '');
const _EMPTY = new Set(['未設定', '（空）', '(空)', '（空欄）', '(空欄)']);
const _clean = (v) => { const t = String(v == null ? '' : v).trim(); return _EMPTY.has(t) ? '' : t; };
const _split = (v) => _clean(v).split(/[、,，\n\r・;；／\/]+/).map(x => x.trim()).filter(Boolean);

// いまの既往歴・現病歴(1 行に・長すぎる分は切る)
export function monKiouText(patient, max = 300) {
  const p = patient || {}; const fs = (p.personalFile && p.personalFile.faceSheet) || {};
  const t = (String(p.kiou || '').trim() || String(fs.kiou || '').trim()).replace(/\s*[\n\r]+\s*/g, '、').replace(/\s+/g, ' ');
  return [...t].slice(0, max).join('');
}

// 後にだけある言葉(足された病名)。200 字で切られた控えは、切れた最後の言葉を比べない
export function monKiouDiff(before, after) {
  const cut = (v) => { const a = _split(v); return [..._clean(v)].length >= 200 ? a.slice(0, -1) : a; };
  const b = new Set(cut(before).map(_norm)); const seen = new Set();
  return cut(after).filter(x => { const k = _norm(x); if (!k || b.has(k) || seen.has(k)) return false; seen.add(k); return true; });
}

const _isoLocal = (v) => { const s = String(v == null ? '' : v); const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(T|$)/);
  if (m && !m[4]) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
  const d = new Date(s); if (isNaN(d.getTime())) { const j = s.match(/^(\d{4})[\/年](\d{1,2})[\/月](\d{1,2})/); return j ? `${j[1]}-${String(j[2]).padStart(2, '0')}-${String(j[3]).padStart(2, '0')}` : ''; }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// その月(y 年 m 月・untilIso まで)に足された病名。戻り値 [{ iso, day, items: ['脊柱管狭窄症'] }](日付順・同じ言葉は 最初の 1 回だけ)
export function monKiouAdded(patient, y, m, untilIso) {
  const p = patient || {}; const ym = `${y}-${String(m).padStart(2, '0')}`; const evs = [];
  (Array.isArray(p.changeLog) ? p.changeLog : []).forEach(c => { if (!c || !(c.field === 'kiou' || /既往歴/.test(String(c.label || '')))) return; evs.push({ iso: _isoLocal(c.date), before: c.oldValue, after: c.newValue }); });
  (Array.isArray(p.docUpdates) ? p.docUpdates : []).forEach(u => { if (!u || !Array.isArray(u.changes)) return; u.changes.forEach(c => { if (c && /既往歴/.test(String(c.label || ''))) evs.push({ iso: _isoLocal(u.at), before: c.before, after: c.after }); }); });
  const now = new Set(_split(monKiouText(p, 2000)).map(_norm)); const seen = new Set(); const out = [];
  evs.filter(e => e.iso && e.iso.slice(0, 7) === ym && (!untilIso || e.iso <= untilIso)).sort((a, b) => a.iso.localeCompare(b.iso)).forEach(e => {
    // いまの既往歴に残っている言葉だけ(足したあとで消した言葉は 出さない)
    const items = monKiouDiff(e.before, e.after).filter(x => { const k = _norm(x); if (seen.has(k) || (now.size && !now.has(k))) return false; seen.add(k); return true; });
    if (items.length) out.push({ iso: e.iso, day: Number(e.iso.slice(8, 10)), items });
  });
  return out;
}

// ★ 2026-12-28 trial844: その月に足された病名が AI の文のどこにも出ていないとき、④ の先頭に 1 文を足す(指示では「④に必ず書く」だが、実験で 6 通りのうち 1 通りで抜けた)。
//   texts = ①〜⑤の文の配列 ・ items = 足された病名 ・ s3 = ④ の文 ・ max = 1 欄に入る字数。入りきらないときは 文を変えず miss を返す(要確認へ)
export function monKiouEnsure(texts, items, s3, max) {
  const all = (Array.isArray(texts) ? texts : []).map(x => String(x == null ? '' : x)).join('\n'); const cur = String(s3 == null ? '' : s3);
  const miss = [...new Set((Array.isArray(items) ? items : []).map(x => String(x || '').trim()).filter(Boolean))].filter(x => !all.includes(x));
  if (!miss.length) return { text: cur, added: false, miss: [] };
  const add = `当月、既往歴に${miss.join('、')}が加わりました。`;
  if (Number(max) > 0 && [...(add + cur)].length > Number(max)) return { text: cur, added: false, miss };
  return { text: add + cur, added: true, miss };
}
