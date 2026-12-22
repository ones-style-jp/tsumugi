// ★ 2026-12-17(本部「前から Excel などで作っている計画書を AI に読み込んでもらい、その計画書どおりの計画書を前回分として作る。
//   それをもとに新しい計画書も。評価していないものはそこで評価できて、前回との比較にも使えるように」):
//   前の通所介護計画書(Excel・PDF・写真)を AI で読み、つむぎの通所介護計画書の形(1 件)にする。
//   - 書き写すだけ(言い換え・要約・推測で埋めることはしない)。読み取りは職員が元の計画書と見比べて確かめるまで完成にしない(画面側の aiDraft)
//   - 通信はここではしない(送る内容の組み立て・返事の読み取り・計画書の形への当てはめだけ = テストできる形)
//   - サーバーはケアプランの読み取りと同じ通り道(kind: 'careplan' = 職員の確認・使える店舗の絞り込み・モデルはサーバーが決める)
import { CP_MODEL, CP_MAX_TOKENS } from './carePlanAi.js';

const S = { type: 'string' };
const E = (vals) => ({ type: 'string', enum: ['', ...vals] });
const obj = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });

export const PI_JISSHI = ['実施', '一部', '未実施'];
export const PI_TASSEI = ['達成', '一部', '未達成'];
export const PI_ACHIEVE = ['達成', '一部', '未達'];
export const PI_DATE_KEYS = ['createdDate', 'prevDate', 'firstDate', 'ninteiFrom', 'ninteiTo', 'longSetDate', 'longDueDate', 'shortSetDate', 'shortDueDate', 'saihyokaDate', 'setsumeiDate'];
// 文の欄(書かれていれば計画書に入れる)
export const PI_TEXT_KEYS = ['author', 'authorJob', 'cpOffice', 'cpAuthor', 'honninKibou', 'kazokuKibou', 'keii', 'shakaiSanka', 'kyotakuKankyo', 'kenkoJotai', 'iryoRisk', 'longGoal', 'shortGoal', 'tokki', 'soukatsu', 'setsumeisha'];
export const PI_LABELS = {
  createdDate: '作成日', prevDate: '前回作成日', firstDate: '初回作成日', author: '計画作成者', authorJob: '職種', cpOffice: '居宅介護支援事業所', cpAuthor: 'ケアマネジャー',
  ninteiFrom: '認定の有効期間(はじめ)', ninteiTo: '認定の有効期間(おわり)', honninKibou: '利用者本人の希望', kazokuKibou: '家族の希望', keii: '利用までの経緯',
  shakaiSanka: '社会参加の状況', kyotakuKankyo: '居宅の環境', kenkoJotai: '健康状態', iryoRisk: 'ケアの上での医学的リスク・留意事項',
  longGoal: '長期目標', longSetDate: '長期目標の設定日', longDueDate: '長期目標の達成予定日', longAchieve: '長期目標の達成度',
  shortGoal: '短期目標', shortSetDate: '短期目標の設定日', shortDueDate: '短期目標の達成予定日', shortAchieve: '短期目標の達成度',
  tokki: '特記事項', soukatsu: '総括', saihyokaDate: '再評価日', setsumeiDate: '説明・同意の日', setsumeisha: '説明者',
};

export const PI_SCHEMA = obj({
  isPlan: { type: 'string', enum: ['yes', 'no', 'unsure'] },
  docTitle: S,
  readable: { type: 'string', enum: ['good', 'partial', 'poor'] },
  planType: E(['kaigo', 'shien']),
  careLevel: S,
  createdDate: S, prevDate: S, firstDate: S, author: S, authorJob: S, cpOffice: S, cpAuthor: S, ninteiFrom: S, ninteiTo: S,
  honninKibou: S, kazokuKibou: S, keii: S, shakaiSanka: S, kyotakuKankyo: S, kenkoJotai: S, iryoRisk: S,
  longGoal: S, longSetDate: S, longDueDate: S, longAchieve: E(PI_ACHIEVE),
  shortGoal: S, shortSetDate: S, shortDueDate: S, shortAchieve: E(PI_ACHIEVE),
  services: { type: 'array', items: obj({ content: S, from: S, to: S, jisshi: E(PI_JISSHI), tassei: E(PI_TASSEI), effect: S }) },
  tokki: S, soukatsu: S, saihyokaDate: S, setsumeiDate: S, setsumeisha: S,
  unsure: { type: 'array', items: obj({ field: S, reason: S }) },
});

export function piSystemPrompt() {
  return [
    'あなたは、デイサービス(通所介護)の事業所が前から Excel・紙で作ってきた「通所介護計画書」(要支援の方は「個別サービス計画書」「介護予防通所介護計画書」など)を読み取り、新しいシステムに前回分の計画書として書き写す手伝いをします。結果は職員が元の計画書と見比べて確かめてから使います。確かめやすいことがいちばん大事です。',
    '',
    '書き写しの決まり',
    '- 書かれていることを、そのまま写す。言い換え・要約・言葉の追加をしない。書かれていない欄・読めない字は空文字にする。推測で埋めない。',
    '- 改行は、元の計画書で行が分かれている所だけに入れる(箇条書きの 1 つずつなど)。',
    '- 日付は西暦の YYYY-MM-DD に直す(令和 8 年 = 2026 年・R8.12.1 = 2026-12-01・H31 = 2019 年)。日まで書かれていない・読めないときは空文字にして unsure に書く。',
    '- isPlan: 渡された資料が通所介護計画書(個別サービス計画書を含む)なら yes、ケアプラン(居宅サービス計画書)・アセスメント・モニタリングなど別の書類なら no、分からなければ unsure。docTitle は資料の題名(書かれているまま)。',
    '- planType: 要介護の方の通所介護計画書なら kaigo、要支援・事業対象者の方の計画書なら shien。分からなければ空文字。careLevel は書かれている介護度(例: 要介護2)。',
    '- 欄の対応: createdDate=作成日(計画作成日) / prevDate=前回作成日 / firstDate=初回作成日 / author=計画作成者の名前 / authorJob=作成者の職種 / cpOffice=居宅介護支援事業所 / cpAuthor=担当ケアマネジャー / ninteiFrom・ninteiTo=認定の有効期間 / honninKibou=本人の希望・意向 / kazokuKibou=家族の希望・意向 / keii=通所介護利用までの経緯(活動歴・病歴) / shakaiSanka=社会参加の状況 / kyotakuKankyo=居宅の環境 / kenkoJotai=健康状態(病名・服薬など) / iryoRisk=ケアの上での医学的リスク・留意事項 / longGoal・shortGoal=長期目標・短期目標の文 / longSetDate・longDueDate・shortSetDate・shortDueDate=目標の設定日と達成予定日(期間が「R8.4〜R8.9」のように書かれていれば、はじめを設定日・おわりを達成予定日に) / tokki=特記事項 / soukatsu=総括・評価のまとめの文 / saihyokaDate=再評価日 / setsumeiDate=説明・同意の日 / setsumeisha=説明者。',
    '- services は「サービス提供内容」の行を上から順に最大 5 つ。content は内容の文、from・to はその行の期間(YYYY-MM-DD)。',
    '- 評価(実施・達成・効果)は、元の計画書で印(○・◎・✓・塗りつぶし・丸で囲む)が付いているか文字で書かれているときだけ入れる。印の無い欄は空文字(評価をしていない計画書もある)。jisshi は 実施/一部/未実施、tassei は 達成/一部/未達成、longAchieve・shortAchieve は 達成/一部/未達 のどれかに合わせる(「一部実施」→ 一部、「未達成」→ 未達 など)。effect は効果・満足度・評価の文をそのまま。',
    '- 印刷用の枠の見出し・欄の名前・記入例・「〇〇を記入」のような説明文は写さない。',
    '- Excel から写した文では、「12行: A=長期目標 | C=…」のように行の番号と列の名前(A・B・C…)が付いている。見出しのセルと同じ行・すぐ下の行の値を、その見出しの欄として読む。',
    '- unsure には、職員が元の計画書で確かめ直すべき所だけを書く(字がかすれて読みにくい・二通りに読める・評価の印がどの選択肢に付いているか分かりにくい・日付のつじつまが合わない など)。field は日本語の欄の名前で書く。確かめる所が無ければ空の配列。',
  ].join('\n');
}

// files: [{ kind:'pdf'|'image'|'text', mediaType?, data, name? }](text は Excel から写した文)
export function piBuildRequest({ files, patientName, careLevel }) {
  const content = [];
  (files || []).forEach((f) => {
    if (f.kind === 'pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data } });
    else if (f.kind === 'text') content.push({ type: 'document', source: { type: 'text', media_type: 'text/plain', data: String(f.data || '') }, title: String(f.name || 'Excel の計画書').slice(0, 120) });
    else content.push({ type: 'image', source: { type: 'base64', media_type: f.mediaType || 'image/jpeg', data: f.data } });
  });
  content.push({ type: 'text', text: [
    'この前の計画書を、決まりどおりに書き写してください。',
    patientName ? `利用者(照らし合わせ用。違う方の計画書なら unsure に「利用者の名前が違う」と書く): ${patientName}` : '',
    careLevel ? `利用者マスタの今の介護度(照らし合わせ用。計画書に書かれた介護度はそのまま careLevel に入れる): ${careLevel}` : '',
  ].filter(Boolean).join('\n') });
  return {
    kind: 'careplan', use: 'planimport' /* ★ 12/23: 利用量の内訳(前の計画書の取り込み) */, model: CP_MODEL, max_tokens: CP_MAX_TOKENS,
    system: piSystemPrompt(),
    messages: [{ role: 'user', content }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: PI_SCHEMA } },
  };
}

const str = (v) => String(v == null ? '' : v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
const oneOf = (v, list) => { const s = str(v); return list.includes(s) ? s : ''; };
const isIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

export function piNormalize(r) {
  const o = r && typeof r === 'object' ? r : {};
  const out = {
    isPlan: ['yes', 'no', 'unsure'].includes(o.isPlan) ? o.isPlan : 'unsure', docTitle: str(o.docTitle),
    readable: ['good', 'partial', 'poor'].includes(o.readable) ? o.readable : 'partial',
    planType: oneOf(o.planType, ['kaigo', 'shien']), careLevel: str(o.careLevel),
    longAchieve: oneOf(o.longAchieve, PI_ACHIEVE), shortAchieve: oneOf(o.shortAchieve, PI_ACHIEVE),
    services: arr(o.services).map((x) => ({ content: str(x && x.content), from: str(x && x.from), to: str(x && x.to), jisshi: oneOf(x && x.jisshi, PI_JISSHI), tassei: oneOf(x && x.tassei, PI_TASSEI), effect: str(x && x.effect) }))
      .filter((x) => x.content || x.effect || x.jisshi || x.tassei).slice(0, 5),
    unsure: arr(o.unsure).map((x) => ({ field: str(x && x.field), reason: str(x && x.reason) })).filter((x) => x.field || x.reason),
  };
  PI_TEXT_KEYS.forEach((k) => { out[k] = str(o[k]); });
  PI_DATE_KEYS.forEach((k) => { const v = str(o[k]); out[k] = isIso(v) ? v : ''; });
  return out;
}

export function piParseResponse(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'AI から返事がありませんでした。' };
  if (data.error) return { ok: false, error: String((data.error && data.error.message) || data.error) };
  if (data.stop_reason === 'refusal') return { ok: false, error: 'AI がこの資料の読み取りを断りました。別のファイルで試すか、手で入力してください。' };
  if (data.stop_reason === 'max_tokens') return { ok: false, error: '資料が長く、読み取りが途中で切れました。1 人分の計画書だけにして試してください。' };
  const text = arr(data.content).filter((b) => b && b.type === 'text').map((b) => b.text || '').join('');
  if (!text.trim()) return { ok: false, error: 'AI の返事に内容がありませんでした。もう一度試してください。' };
  let j; try { j = JSON.parse(text); } catch { return { ok: false, error: 'AI の返事を読み取れませんでした。もう一度試してください。' }; }
  const u = data.usage || {};
  return { ok: true, result: piNormalize(j), usage: { input: Number(u.input_tokens) || 0, output: Number(u.output_tokens) || 0 }, model: String(data.model || '') };
}

// 読み取った結果 → 計画書 1 件。base = 新規作成と同じ既定の計画書(newRecord)・o = { toJp(ISO→和暦), now, files:[名前], model }
//   書かれていた欄だけ base を上書きする。作成日が分かれば並び(createdAt)もその日に合わせる(前回分として正しい位置に並ぶ)
export function piToRecord(result, base, o = {}) {
  const r = piNormalize(result); const b = base || {}; const toJp = o.toJp || ((x) => x); const now = Number(o.now) || Date.now();
  const rec = { ...b }; const keys = [];
  const put = (k, v) => { if (v === '' || v == null) return; rec[k] = v; keys.push(k); };
  PI_TEXT_KEYS.forEach((k) => put(k, r[k]));
  PI_DATE_KEYS.forEach((k) => put(k, r[k] ? toJp(r[k]) : ''));
  put('longAchieve', r.longAchieve); put('shortAchieve', r.shortAchieve);
  if (r.planType) put('planType', r.planType);
  if (r.services.length) {
    const sv = r.services.map((x) => ({ from: x.from && isIso(x.from) ? toJp(x.from) : '', to: x.to && isIso(x.to) ? toJp(x.to) : '', content: x.content, jisshi: x.jisshi, tassei: x.tassei, effect: x.effect }));
    while (sv.length < 5) sv.push({ from: '', to: '', content: '', jisshi: '', tassei: '', effect: '' });
    rec.services = sv; r.services.forEach((_, i) => keys.push(`services.${i}`));
  }
  if (r.createdDate) { const t = Date.parse(`${r.createdDate}T09:00:00+09:00`); if (Number.isFinite(t)) rec.createdAt = t; }
  rec.draft = false;
  rec.imported = { at: now, files: arr(o.files).map(str).filter(Boolean).slice(0, 6), model: str(o.model).slice(0, 60), docTitle: r.docTitle.slice(0, 80) };
  rec.aiDraft = { at: now, keys, checked: null, kind: 'import' };
  return { rec, keys, evaluated: r.services.some((x) => x.jisshi || x.tassei || x.effect) || !!(r.longAchieve || r.shortAchieve) };
}

// 画面で知らせること(取り込む前)
export function piWarnings(result, p = {}) {
  const r = piNormalize(result); const out = [];
  if (r.isPlan === 'no') out.push({ k: 'notplan', text: `通所介護計画書ではないようです（${r.docTitle || '題名なし'}）。ケアプランからの下書きは、計画書の編集画面の「ケアプランから下書き（AI）」を使ってください。` });
  if (!r.createdDate) out.push({ k: 'nodate', text: '作成日を読み取れませんでした。取り込んだあと、計画書の「作成日」を入れてください（並びの順に使います）。' });
  if (r.createdDate && p.today && r.createdDate > p.today) out.push({ k: 'future', text: '作成日が今日より後になっています。元の計画書と見比べてください。' });
  if (r.createdDate && arr(p.existingDates).includes(r.createdDate)) out.push({ k: 'dup', text: '同じ作成日の計画書が、もうつむぎにあります。同じ計画書を 2 回取り込んでいないか確かめてください。' });
  const norm = (v) => String(v || '').replace(/[\s　]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  if (r.careLevel && p.careLevel && norm(r.careLevel) !== norm(p.careLevel)) out.push({ k: 'level', text: `計画書の介護度は「${r.careLevel}」、利用者マスタの今の介護度は「${p.careLevel}」です（前の計画書なら、違っていても取り込めます）。` });
  if (r.readable === 'poor') out.push({ k: 'poor', text: '資料の大半が読みにくい状態でした。取り込んだあと、特に注意して確かめてください。' });
  return out;
}
