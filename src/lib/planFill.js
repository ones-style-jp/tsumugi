// ★ 2026-12-29 trial857(本部 12/18「フェイスシートから引っ張ると 病名の『令和8年から発症』などが そのまま載って、個別は文字数の制限を超える。一括反映の仕様を変えたい」):
//   ほかの様式から 計画書の欄へ入れる文を、欄に入る形に整える。何を外したかを返す(画面で知らせる)
//   順: そのまま入る → (1 行の欄は 改行を「／」に)→ 病名の行を 名前だけに(時期・かっこを外す)→ 後ろから 1 つずつ外す → それでも入らなければ 字で切る
const norm = (t) => String(t ?? '').trim();

// 病名の文から 名前だけ(「高血圧（令和8年から）」→「高血圧」)。App.jsx の kkDzNamesOf と同じ決まり
export const pfDzNames = (text) => [...new Set(String(text || '').replace(/[（(][^）)]*[）)]/g, '') /* かっこの中の「・」「、」で切らないよう 先に かっこごと外す */.split(/[、,，\n・\/／;；]/)
  .map(x => x.replace(/[（(][^）)]*[）)]?/g, '').replace(/(令和|平成|昭和|R|H|S)?\s*[0-9０-９元]+\s*年.*$/, '').replace(/(から|より)?(発症|受傷|治療中|通院中|服薬中|経過観察)$/, '').trim())
  .filter(x => x.length >= 2))];

// ok(text) = 欄に入るか。opts: oneLine(1 行の欄)/ dzAll(欄ぜんぶが病名)/ namesAlways(入るときも 名前だけに)/ cut(text) = 字で切る
// 戻り値 { text, how: 'none' | 'full' | 'join' | 'names' | 'drop' | 'cut', dropped: [外した言葉] }
export const pfFit = (text, ok, opts = {}) => {
  const raw = norm(text); if (!raw) return { text: '', how: 'none', dropped: [] };
  const fits = (t) => !ok || !!ok(t);
  if (!opts.namesAlways && fits(raw)) return { text: raw, how: 'full', dropped: [] };
  const sep = opts.oneLine ? '／' : '\n';
  const lines = raw.split('\n').map(x => x.trim()).filter(Boolean);
  if (!opts.namesAlways && opts.oneLine && fits(lines.join(sep))) return { text: lines.join(sep), how: 'join', dropped: [] };
  // 病名の行を 名前の並びに
  // 「病名：」の行の続き(見出しの無い行)は 病名のうち(既往歴が 何行かに分けて書いてあるとき)
  const grouped = []; lines.forEach(ln => { const head = /^[^：:\s]{1,12}[：:]/.test(ln); const prev = grouped[grouped.length - 1]; if (!head && prev && /^病名[：:]/.test(prev)) grouped[grouped.length - 1] = prev + '\n' + ln; else grouped.push(ln); });
  const segs = (opts.dzAll ? [raw] : grouped).map(s => {
    const pre = /^病名[：:]/.test(s) ? '病名：' : ''; if (!opts.dzAll && !pre) return { t: s };
    const ns = pfDzNames(pre ? s.replace(/^病名[：:]/, '') : s); return ns.length ? { pre, names: ns } : { t: opts.dzAll ? lines.join(sep) : s.split('\n').join(sep) };
  });
  const render = (L) => L.map(x => x.names ? x.pre + x.names.join('、') : x.t).filter(Boolean).join(sep);
  const hadNames = segs.some(x => x.names);
  if (fits(render(segs))) return { text: render(segs), how: hadNames ? 'names' : (opts.oneLine ? 'join' : 'full'), dropped: [] };
  // 後ろから 1 つずつ外す(病名の行は 名前を 1 つずつ・ほかの行は 行ごと)
  const L = segs.map(x => x.names ? { ...x, names: [...x.names] } : { ...x }); const dropped = [];
  for (let guard = 0; guard < 200 && !fits(render(L)); guard++) {
    const last = L[L.length - 1]; if (!last) break;
    if (last.names && last.names.length > 1) dropped.unshift(last.names.pop());
    else if (L.length > 1) { dropped.unshift(last.names ? last.pre + last.names.join('、') : last.t); L.pop(); }
    else break;
  }
  let out = render(L);
  if (fits(out)) return { text: out, how: 'drop', dropped };
  const cut = opts.cut ? norm(opts.cut(out)) : out; // 1 つだけ残っても入らない(長い 1 文)
  return { text: cut, how: 'cut', dropped: cut === out ? dropped : [...dropped, '（文の途中まで）'] };
};

// いくつかの欄を まとめて整える。src = { 欄: 文 }・caps = { 欄: box }・ok(text, box)・cut(text, box)・rules = { 欄: { oneLine, dzAll, namesAlways } }
// 戻り値 { vals: { 欄: 入れる文 }, notes: [{ key, how, dropped }](形を変えた欄だけ) }
export const pfFitAll = (src, caps, ok, cut, rules) => {
  const vals = {}, notes = [];
  Object.keys(src || {}).forEach(k => {
    const box = caps && caps[k]; const rule = { ...((rules && rules[k]) || {}) }; if (box && box.l === 1 && rule.oneLine === undefined) rule.oneLine = true;
    if (!box && !rule.namesAlways) { vals[k] = src[k]; return; }
    const r = pfFit(src[k], box ? (t) => ok(t, box) : null, { ...rule, cut: box ? (t) => cut(t, box) : undefined });
    vals[k] = r.text; if (r.how === 'drop' || r.how === 'cut') notes.push({ key: k, how: r.how, dropped: r.dropped });
  });
  return { vals, notes };
};

// ★ 2026-12-31 trial861: 入っている文の下に 書き足す(生活機能チェック・興味関心から)。入っている文は変えない。
//   入りきらなければ 足す文の後ろから 1 つずつ外す(区切り = 改行・「／」・「、」)。何も足せないときは nofit
// 戻り値 { text(欄に入る全文), added(足した分), how: 'none' | 'same' | 'full' | 'drop' | 'cut' | 'nofit', dropped }
export const pfAppend = (cur, add, ok, opts = {}) => {
  const c = norm(cur), a0 = norm(add); if (!a0) return { text: c, added: '', how: 'none', dropped: [] };
  const flat = (t) => String(t).replace(/[\s／]+/g, '');
  if (c && flat(c).includes(flat(a0))) return { text: c, added: '', how: 'same', dropped: [] };
  const sep = opts.oneLine ? '／' : '\n';
  const a1 = opts.oneLine ? a0.split('\n').map(x => x.trim()).filter(Boolean).join('／') : a0;
  const fits = (t) => !ok || !!ok(t); const join = (x) => (c ? c + sep + x : x);
  if (fits(join(a1))) return { text: join(a1), added: a1, how: 'full', dropped: [] };
  let a = a1; const dropped = [];
  for (let g = 0; g < 200; g++) {
    const m = /^([\s\S]*)[\n／、]([^\n／、]*)$/.exec(a); if (!m || !m[1].trim()) break;
    if (m[2].trim()) dropped.unshift(m[2].trim()); a = m[1].trim();
    if (c && flat(c).includes(flat(a))) return { text: c, added: '', how: 'same', dropped: [] }; // 前に 入るところまで入れた分(もう一度押したとき 同じ文を重ねない)
    if (fits(join(a))) return { text: join(a), added: a, how: 'drop', dropped };
  }
  if (c) return { text: c, added: '', how: 'nofit', dropped: [a0] };
  const cut = opts.cut ? norm(opts.cut(a)) : a;
  return cut ? { text: cut, added: cut, how: 'cut', dropped: cut === a ? dropped : [...dropped, '（文の途中まで）'] } : { text: '', added: '', how: 'nofit', dropped: [a0] };
};
