// ★ 2026-12-08 trial705(本部「ヘルパー・他のデイ・福祉用具などの名刺はどこに置くのがよいか」→ フェイスシートの「その他関係者」を広げる):
//   その他関係者(patient.relatedParties = [{ name, relation, office, phone, fax, cards? }])の種別・名刺・全体の一覧の決まり。
//   ・種別は今までの relation(文字)のまま。選ぶボタンは文字を入れるだけ(新しい項目を足さない = 前の版の端末とも同じ形)
//   ・名刺 cards = [{ id, name, type, uploadedAt, storagePath }]。写真そのものは写真置き場(店舗のデータには置き場所だけ)
//   ・同じ関係者 = 名前と事業所が同じ(前からの決まり・お知らせの送り先 _pidsOfRelated と同じ)
export const REL_KINDS = [
  { key: 'helper', label: 'ヘルパー（訪問介護）', short: 'ヘルパー', re: /ヘルパー|訪問介護|ホームヘルプ/ },
  { key: 'day', label: 'デイサービス（他事業所）', short: '他のデイ', re: /デイサ|通所介護|他.{0,2}デイ/ },
  { key: 'daycare', label: 'デイケア（通所リハ）', short: 'デイケア', re: /デイケア|通所リハ/ },
  { key: 'yougu', label: '福祉用具', short: '福祉用具', re: /福祉用具|用具|レンタル|住宅改修/ },
  { key: 'kango', label: '訪問看護', short: '訪問看護', re: /訪問看護|訪看/ },
  { key: 'houreha', label: '訪問リハ', short: '訪問リハ', re: /訪問リハ/ },
  { key: 'short', label: 'ショートステイ', short: 'ショート', re: /ショート|短期入所/ },
  { key: 'med', label: '病院・クリニック', short: '病院', re: /病院|クリニック|医院|診療所|主治医|かかりつけ|歯科/ },
  { key: 'yakkyoku', label: '薬局', short: '薬局', re: /薬局|薬剤/ },
  { key: 'houkatsu', label: '地域包括支援センター', short: '包括', re: /包括/ },
];
export const REL_KIND_OTHER = { key: 'other', label: 'その他', short: 'その他' };
const _s = (v) => String(v == null ? '' : v).trim();
// 種別の文字から、どの組か(当てはまらなければ その他)。デイケアはデイサービスより先に見る
export function relKindOf(relation) {
  const t = _s(relation); if (!t) return REL_KIND_OTHER;
  const order = ['daycare', 'houreha', 'kango', 'helper', 'day', 'yougu', 'short', 'yakkyoku', 'houkatsu', 'med'];
  for (const k of order) { const d = REL_KINDS.find(x => x.key === k); if (d && d.re.test(t)) return d; }
  return REL_KIND_OTHER;
}
export const relKey = (rp) => `${_s(rp && rp.name)}|${_s(rp && rp.office)}`;
export const relHasName = (rp) => !!(rp && (_s(rp.name) || _s(rp.office)));
// 名刺: 置き場所のあるものだけ・写真そのもの(data)は持たない(見本の画面=クラウドなし のときだけ data を残す: keepData)
export function relCleanCards(cards, keepData = false) {
  const seen = new Set(); const out = [];
  (Array.isArray(cards) ? cards : []).forEach(c => {
    if (!c || typeof c !== 'object') return;
    const path = _s(c.storagePath); const data = keepData ? _s(c.data) : '';
    if (!path && !data) return;
    const k = path || String(c.id); if (seen.has(k)) return; seen.add(k);
    out.push({ id: c.id != null ? c.id : k, name: _s(c.name), type: _s(c.type) || 'image/jpeg', uploadedAt: _s(c.uploadedAt), ...(path ? { storagePath: path } : { data }) });
  });
  return out;
}
const _kata = (v) => _s(v).normalize('NFKC').replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
const _cardsOf = (rp) => (Array.isArray(rp && rp.cards) ? rp.cards.filter(c => c && (c.storagePath || c.data)) : []);
// 全部の利用者の その他関係者 を、同じ関係者ごとに 1 行へ。空でない最初の値を採り、名刺は重ねずに合わせる
//   返り値 = [{ key, name, office, relation, kind, phone, fax, cards, pids, mixed }](mixed = 利用者によって電話・FAX・種別が違う)
export function relAggregate(patients, opts = {}) {
  const m = new Map();
  (Array.isArray(patients) ? patients : []).forEach(p => {
    if (!p || p.id == null) return;
    if (opts.skip && opts.skip(p)) return;
    (Array.isArray(p.relatedParties) ? p.relatedParties : []).forEach(rp => {
      if (!relHasName(rp)) return;
      const k = relKey(rp);
      let e = m.get(k);
      if (!e) { e = { key: k, name: _s(rp.name), office: _s(rp.office), relation: '', phone: '', fax: '', kana: '', cards: [], pids: [], mixed: false, _seen: new Set() }; m.set(k, e); }
      { const kv = _s(rp.kana); if (kv && !e.kana) e.kana = kv; } // ★ trial785: ふりがな(空でない最初の値)
      ['relation', 'phone', 'fax'].forEach(f => { const v = _s(rp[f]); if (!v) return; if (!e[f]) e[f] = v; else if (e[f] !== v) e.mixed = true; });
      _cardsOf(rp).forEach(c => { const ck = c.storagePath || String(c.id); if (e._seen.has(ck)) return; e._seen.add(ck); e.cards.push(c); });
      if (!e.pids.some(x => String(x) === String(p.id))) e.pids.push(p.id);
    });
  });
  const kOrder = [...REL_KINDS.map(k => k.key), 'other'];
  return [...m.values()].map(e => { const { _seen, ...r } = e; return { ...r, kind: relKindOf(r.relation) }; })
    .sort((a, b) => (kOrder.indexOf(a.kind.key) - kOrder.indexOf(b.kind.key)) || (a.office || a.name).localeCompare(b.office || b.name, 'ja') || a.name.localeCompare(b.name, 'ja'));
}
// 種別ごとの組に(一覧の見出し用)
export function relGroupByKind(list) {
  const out = [];
  (list || []).forEach(e => { let g = out.find(x => x.kind.key === e.kind.key); if (!g) { g = { kind: e.kind, items: [] }; out.push(g); } g.items.push(e); });
  return out;
}
export function relSearchHit(e, q) {
  const t = _s(q).toLowerCase(); if (!t) return true;
  if ([e.name, e.office, e.relation, e.kind && e.kind.label, e.phone, e.fax].some(v => _s(v).toLowerCase().includes(t))) return true;
  const kq = _kata(t).replace(/[\s\u3000]/g, ''); return !!kq && _kata(e.kana).replace(/[\s\u3000]/g, '').includes(kq); // ★ trial785: ふりがなでも(ひらがなで打っても)
}
// ほかの利用者に同じ関係者を足すときの写し
export function relCopyFor(e) {
  return { name: _s(e && e.name), relation: _s(e && e.relation), office: _s(e && e.office), phone: _s(e && e.phone), fax: _s(e && e.fax), ...(_s(e && e.kana) ? { kana: _s(e.kana) } : {}), ...(_cardsOf(e).length ? { cards: _cardsOf(e).map(c => ({ ...c })) } : {}) };
}
// 一覧で直した内容を、その関係者が入っている利用者ぜんぶへ(名前・事業所・種別・電話・FAX・名刺)。ほかの項目(登録したアカウントの印など)は残す
//   返り値 = { patients, changed }(変わった利用者だけ新しい物に = 保存のとき、その利用者の relatedParties にだけ時刻が刻まれる)
export function relApplyEdit(patients, key, next) {
  let changed = 0;
  const nx = { name: _s(next && next.name), relation: _s(next && next.relation), office: _s(next && next.office), phone: _s(next && next.phone), fax: _s(next && next.fax) };
  const cards = Array.isArray(next && next.cards) ? next.cards : null;
  const hasKana = !!next && next.kana !== undefined; const kana = hasKana ? _s(next.kana) : ''; // ★ trial785: ふりがな(渡されたときだけ書く = 前の版の呼び方では消さない)
  if (!nx.name && !nx.office) return { patients, changed: 0 };
  const out = (Array.isArray(patients) ? patients : []).map(p => {
    if (!p || !Array.isArray(p.relatedParties) || !p.relatedParties.some(rp => relHasName(rp) && relKey(rp) === key)) return p;
    let hit = false; const edited = new Set(); let kept = false;
    const arr = p.relatedParties.map(rp => {
      if (!relHasName(rp) || relKey(rp) !== key) return rp;
      const n = { ...rp, ...nx }; if (hasKana && kana !== _s(rp.kana)) { if (kana) n.kana = kana; else delete n.kana; } if (cards) { if (cards.length) n.cards = cards.map(c => ({ ...c })); else delete n.cards; }
      if (JSON.stringify(n) !== JSON.stringify(rp)) hit = true;
      edited.add(n); return n;
    }).filter(rp => { // 直した結果 同じ人が 2 行になったら、直した行を 1 つだけ残す
      if (!relHasName(rp) || relKey(rp) !== relKey(nx)) return true;
      if (edited.has(rp) && !kept) { kept = true; return true; }
      hit = true; return false;
    });
    if (!hit) return p;
    changed++;
    return { ...p, relatedParties: arr };
  });
  return { patients: changed ? out : patients, changed };
}
// ★ 2026-12-10 trial716(本部「名前を入れたとき、すでにいる方なら重複していますと出るように」):
//   list(relAggregate の結果)から、rp と同じ方かもしれない関係者を返す。
//   ・名前が入っていれば 名前が同じ方(空白のあり・なし、全角・半角のちがいは見ない。事業所がちがっても知らせる)
//   ・名前が空で事業所だけなら、その事業所の方
//   ・中身(名前・事業所・種別・電話・FAX)がまったく同じなら返さない(もう そろっている)
const _nk = (v) => _s(v).replace(/[\s　]/g, '');
//   opts.prefix = true のとき(名前を打っているあいだ): 打った文字で始まる名前の方も返す(姓だけ打っても候補に出る)。同じ名前の方を先に
export function relFindSame(list, rp, opts = {}) {
  const n = _nk(rp && rp.name), o = _nk(rp && rp.office);
  if (!n && !o) return [];
  const out = (Array.isArray(list) ? list : []).filter(e => {
    if (!e) return false;
    const en = _nk(e.name);
    const hit = n ? (opts.prefix ? (!!en && en.startsWith(n)) : en === n) : _nk(e.office) === o;
    if (!hit) return false;
    const same = ['name', 'office', 'relation', 'phone', 'fax'].every(f => _s(e[f]) === _s(rp && rp[f]));
    return !same;
  });
  return opts.prefix && n ? out.slice().sort((x, y) => (_nk(y.name) === n) - (_nk(x.name) === n)) : out;
}
// 一覧から新しく登録: 選んだ利用者の その他関係者 に足す(同じ名前・事業所の方がもう入っている利用者は そのまま)
//   返り値 = { patients, changed }(変わった利用者だけ新しい物に)
export function relAddTo(patients, pids, entry) {
  const c = relCopyFor(entry);
  if (!c.name && !c.office) return { patients, changed: 0 };
  const ids = new Set((Array.isArray(pids) ? pids : []).map(String));
  let changed = 0;
  const out = (Array.isArray(patients) ? patients : []).map(p => {
    if (!p || !ids.has(String(p.id))) return p;
    const arr = Array.isArray(p.relatedParties) ? p.relatedParties : [];
    if (arr.some(rp => relHasName(rp) && relKey(rp) === relKey(c))) return p;
    changed++;
    return { ...p, relatedParties: [...arr, { ...c, ...(c.cards ? { cards: c.cards.map(x => ({ ...x })) } : {}) }] };
  });
  return { patients: changed ? out : patients, changed };
}
// 一覧から外す: その関係者(名前と事業所が同じ)を、入っている利用者ぜんぶの その他関係者 から外す
//   返り値 = { patients, changed }(変わった利用者だけ新しい物に)
export function relRemove(patients, key) {
  let changed = 0;
  const out = (Array.isArray(patients) ? patients : []).map(p => {
    if (!p || !Array.isArray(p.relatedParties) || !p.relatedParties.some(rp => relHasName(rp) && relKey(rp) === key)) return p;
    changed++;
    return { ...p, relatedParties: p.relatedParties.filter(rp => !(relHasName(rp) && relKey(rp) === key)) };
  });
  return { patients: changed ? out : patients, changed };
}
// 担当者会議の出席者の「その他」に足す言葉(事業所 名前様)
export const relAttendeeLabel = (rp) => { const o = _s(rp && rp.office), n = _s(rp && rp.name); return [o, n ? `${n}様` : ''].filter(Boolean).join(' '); };
