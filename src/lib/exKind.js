// ★ 2026-12-27 trial836(本部「レッグプレスやボール挟みの名前では 計画書・モニタリングで分かりづらい。下肢筋力 のような言い方に」):
//   運動(マシン運動・個別運動のメニュー)に「訓練の種類」を付ける。計画書とモニタリングは 種類の言葉で書き、運動の名前は 日々の記録に残す。
//   ・保存: systemSettings.exerciseKinds = { 運動の id: 種類の key }('none' = 種類なし・'' / 無い = 名前から当たりを付ける)
//   ・国の通知(Vol.1217)の例も「歩行機能を向上させる訓練(筋力向上訓練、耐久性訓練、屋内外歩行訓練等)」= 訓練の種類の言い方
export const EX_KINDS = [
  { key: 'leg', label: '下肢筋力', phrase: '下肢の筋力向上訓練', mon: '下肢の筋力' },
  { key: 'arm', label: '上肢筋力', phrase: '上肢の筋力向上訓練', mon: '上肢の筋力' },
  { key: 'trunk', label: '体幹', phrase: '体幹の筋力訓練', mon: '体幹' },
  { key: 'balance', label: 'バランス', phrase: 'バランス訓練', mon: 'バランス' },
  { key: 'endurance', label: '持久力', phrase: '持久力をつける訓練', mon: '持久力' },
  { key: 'rom', label: '柔軟性・関節の動き', phrase: '関節の動きを保つ訓練', mon: '柔軟性・関節の動き' },
  { key: 'gait', label: '歩行', phrase: '歩行訓練', mon: '歩行' },
  { key: 'hand', label: '手指の動き', phrase: '手指の動きの訓練', mon: '手指の動き' },
  { key: 'adl', label: '生活動作', phrase: '生活動作の訓練', mon: '生活動作' },
  { key: 'oral', label: '口・飲み込み', phrase: '口の体操・飲み込みの訓練', mon: '口・飲み込み' },
  { key: 'cog', label: '頭の体操', phrase: '頭の体操', mon: '頭の体操' },
  { key: 'relax', label: '温め・ほぐし', phrase: '温め・ほぐし', mon: '温め・ほぐし', notTraining: true }, // 温浴・ホットパックなど(訓練には数えない)
];
export const EX_KIND_NONE = 'none';
const BY = Object.fromEntries(EX_KINDS.map((k) => [k.key, k]));
export const exKindDef = (key) => BY[key] || null;
export const exKindLabel = (key) => (BY[key] ? BY[key].label : '');
export const exKindPhrase = (key) => (BY[key] ? BY[key].phrase : '');

// 名前を比べやすい形に(半角カナ → 全角・丸数字や番号を外す・空白を外す)
const norm = (name) => String(name == null ? '' : name).normalize('NFKC').replace(/^[\s\d.．、)）(（]+/, '').replace(/[\s　]+/g, '');
// 名前からの当たり(上から順に見る・はじめに合ったもの)
const GUESS = [
  ['relax', /温浴|足浴|ホットパック|マッサージ|メドマー|低周波|電気|ウォーターベッド|物理療法/],
  ['oral', /口腔|嚥下|パタカラ|発声|口の体操/],
  ['cog', /脳トレ|計算|認知|頭の体操|パズル|塗り絵|間違い探し/],
  ['gait', /歩行|平行棒|階段|屋外|ウォーキング|杖/],
  ['balance', /バランス|片足|踏み台|タンデム|継ぎ足/],
  ['endurance', /バイク|エルゴ|自転車|ステッパー|有酸素|トレッドミル|ニューステップ|持久/],
  ['adl', /起き上がり|寝返り|更衣|着替え|トイレ動作|入浴動作|家事|調理|洗濯|掃除|生活動作|ADL/i],
  ['trunk', /体幹|腹筋|背筋|トーソ|ツイスト|ブリッジ|ドローイン|アブドミナル|バックエクステ/],
  ['rom', /滑車|プーリー|ストレッチ|可動域|柔軟|肩回し|体操/],
  ['hand', /手指|巧緻|握力|お手玉|ペグ|グーパー|ハンド|つまみ/],
  ['arm', /チェスト|ラット|ローイング|ショルダー|プルダウン|上肢|腕|セラバンド|ダンベル|アーム/],
  ['leg', /レッグ|ヒップ|スクワット|下肢|立ち上が|立ち座|膝|ひざ|ボール挟|ボールはさ|つま先|かかと|踵|カーフ|アブダク|アダク|もも上げ|腿上げ|足踏み|タオルギャザー|脚/],
];
export const exKindGuess = (name) => { const n = norm(name); if (!n) return ''; for (const [k, re] of GUESS) { if (re.test(n)) return k; } return ''; };

// その運動の種類('' = 分からない / 種類なし)。お店が決めたもの(kinds)が先・無ければ名前から
export const exKindOf = (item, kinds) => {
  if (!item) return ''; const m = (kinds && typeof kinds === 'object') ? kinds : {}; const v = m[item.id];
  if (v === EX_KIND_NONE) return ''; if (v && BY[v]) return v;
  return exKindGuess(item.name);
};
// お店が決めたか(画面の「自動」の印に使う)
export const exKindIsSet = (item, kinds) => { const v = item && kinds && kinds[item.id]; return v === EX_KIND_NONE || !!(v && BY[v]); };

// 運動の一覧 [{id,name}] を 種類ごとにまとめる(EX_KINDS の順)。返り値: { groups: [{ key, label, mon, names }], rest: [名前](種類なし) }
export const exKindGroups = (items, kinds, { training = false } = {}) => {
  const map = new Map(); const rest = [];
  (Array.isArray(items) ? items : []).forEach((it) => { if (!it) return; const nm = String(it.name == null ? '' : it.name).trim(); if (!nm) return; const k = exKindOf(it, kinds);
    if (!k || (training && BY[k].notTraining)) { if (!rest.includes(nm)) rest.push(nm); return; }
    if (!map.has(k)) map.set(k, []); if (!map.get(k).includes(nm)) map.get(k).push(nm); });
  const groups = EX_KINDS.filter((k) => map.has(k.key)).map((k) => ({ key: k.key, label: k.label, mon: k.mon, names: map.get(k.key) }));
  return { groups, rest };
};
// モニタリングの材料の 1 行(例: 下肢の筋力（②レッグP、⑤レッグE）／持久力（①バイク）)
export const exKindLine = (items, kinds) => { const { groups } = exKindGroups(items, kinds, { training: true });
  return groups.map((g) => `${g.mon}（${g.names.join('、')}）`).join('／'); };
// ★ 2026-12-29 trial852(本部の決まり「計画書は 訓練の種類の言葉で・運動の名前は 日々の記録に」): 要支援の計画書の「個別の運動の実施内容」の行を 種類の言葉で作る。
//   items = [{ id, name, value }](その方が 記録で付けている運動と 量)。同じ種類の運動は 1 行にまとめる(量は その種類の運動が 1 つのときだけ入れる・2 つ以上は 空 = 職員が書く)。
//   種類の分からない運動は 名前のまま 1 行ずつ。温め・ほぐしは 訓練に数えないので入れない。返り値: [{ key, content, amount, names }](EX_KINDS の順・そのあと 種類なし)
export const exKindRows = (items, kinds) => {
  const map = new Map(); const rest = [];
  (Array.isArray(items) ? items : []).forEach((it) => { if (!it) return; const nm = String(it.name == null ? '' : it.name).trim(); if (!nm) return; const v = String(it.value == null ? '' : it.value).trim();
    const k = exKindOf(it, kinds); if (k && BY[k].notTraining) return;
    if (!k) { if (!rest.some((r) => r.content === nm)) rest.push({ key: '', content: nm, amount: v, names: [nm] }); return; }
    if (!map.has(k)) map.set(k, []); if (!map.get(k).some((x) => x.name === nm)) map.get(k).push({ name: nm, value: v }); });
  return [...EX_KINDS.filter((k) => map.has(k.key)).map((k) => { const L = map.get(k.key); return { key: k.key, content: k.phrase, amount: L.length === 1 ? L[0].value : '', names: L.map((x) => x.name) }; }), ...rest];
};
// 計画書の行の文の候補(選んだ種類から)
export const exKindSentence = (keys) => { const ps = (Array.isArray(keys) ? keys : []).map(exKindPhrase).filter(Boolean); return ps.length ? `${ps.join('と')}を行う` : ''; };
// ★ 2026-12-28 trial839(本部「運動器機能向上計画書の実施内容を 種類の言葉に」): 「実施内容」の欄の候補。
//   top = この方が 記録で付けている運動の種類から(2 つ・3 つなら まとめた文も。4 つ以上は 文が長くなるので 1 つずつ選ぶ)・all = 種類の言葉ぜんぶ(EX_KINDS の順)
export const exKindPlanOptions = (mine, kinds) => {
  const { groups } = exKindGroups(mine, kinds);
  const keys = groups.map((g) => g.key); const tr = keys.filter((k) => !BY[k].notTraining);
  const top = []; if (tr.length >= 2 && tr.length <= 3) top.push(exKindSentence(tr)); keys.forEach((k) => { const ph = exKindPhrase(k); if (ph && !top.includes(ph)) top.push(ph); });
  return { top, all: EX_KINDS.map((k) => k.phrase) };
};
