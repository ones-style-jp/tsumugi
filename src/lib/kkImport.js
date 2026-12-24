// ★ 2026-12-25 trial824(本部「計画書の残っているところを すべて試験版に」): 前の個別機能訓練計画書(別紙様式 3-3)を AI で取り込む。
//   通所介護計画書の取り込み(lib/planImport.js)と同じ考え方: 書き写すだけ・確かめるまで完成にしない(aiDraft kind:'import')・通信はここではしない
import { CP_MODEL, CP_MAX_TOKENS } from './carePlanAi.js';

const S = { type: 'string' };
const E = (vals) => ({ type: 'string', enum: ['', ...vals] });
const obj = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });

export const KI_ACHIEVE = ['達成', '一部', '未達'];
export const KI_BODY = ['自立', 'J1', 'J2', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const KI_DEM = ['自立', 'Ⅰ', 'Ⅱa', 'Ⅱb', 'Ⅲa', 'Ⅲb', 'Ⅳ', 'M'];
export const KI_DATE_KEYS = ['createdDate', 'prevDate', 'firstDate', 'hasshoDate', 'nyuinDate', 'taiinDate', 'setsumeiDate'];
export const KI_TEXT_KEYS = ['author', 'authorJob', 'honninKibou', 'kazokuKibou', 'shakaiSanka', 'kyotakuKankyo', 'byomei', 'chiryoKeika', 'gappei', 'ryuiPoint',
  'longKinou', 'longKatsudo', 'longSanka', 'shortKinou', 'shortKatsudo', 'shortSanka', 'jikangaiJisshi', 'tokki', 'henka', 'kadai', 'setsumeisha'];
export const KI_LABELS = {
  createdDate: '作成日', prevDate: '前回作成日', firstDate: '初回作成日', author: '計画作成者', authorJob: '職種',
  jiritsuBody: '障害高齢者の日常生活自立度', jiritsuDementia: '認知症高齢者の日常生活自立度',
  honninKibou: '利用者本人の希望', kazokuKibou: '家族の希望', shakaiSanka: '社会参加の状況', kyotakuKankyo: '居宅の環境',
  byomei: '病名', hasshoDate: '発症日・受傷日', nyuinDate: '直近の入院日', taiinDate: '直近の退院日', chiryoKeika: '治療経過', gappei: '合併疾患・コントロール状態', ryuiPoint: '機能訓練実施上の留意事項',
  longKinou: '長期目標（機能）', longKatsudo: '長期目標（活動）', longSanka: '長期目標（参加）', longAchieve: '長期目標の達成度',
  shortKinou: '短期目標（機能）', shortKatsudo: '短期目標（活動）', shortSanka: '短期目標（参加）', shortAchieve: '短期目標の達成度',
  jikangaiJisshi: 'サービス提供時間外の実施', tokki: '特記事項', henka: '利用者の状態の変化', kadai: '課題・今後の方針', setsumeiDate: '説明日', setsumeisha: '説明者',
};

export const KI_SCHEMA = obj({
  isPlan: { type: 'string', enum: ['yes', 'no', 'unsure'] },
  docTitle: S,
  readable: { type: 'string', enum: ['good', 'partial', 'poor'] },
  careLevel: S,
  createdDate: S, prevDate: S, firstDate: S, author: S, authorJob: S,
  jiritsuBody: E(KI_BODY), jiritsuDementia: E(KI_DEM),
  honninKibou: S, kazokuKibou: S, shakaiSanka: S, kyotakuKankyo: S,
  byomei: S, hasshoDate: S, nyuinDate: S, taiinDate: S, chiryoKeika: S, gappei: S, ryuiPoint: S,
  longKinou: S, longKatsudo: S, longSanka: S, longAchieve: E(KI_ACHIEVE),
  shortKinou: S, shortKatsudo: S, shortSanka: S, shortAchieve: E(KI_ACHIEVE),
  programs: { type: 'array', items: obj({ content: S, point: S, freqWeek: S, time: S, person: S }) },
  jikangaiJisshi: S, tokki: S, henka: S, kadai: S, setsumeiDate: S, setsumeisha: S,
  unsure: { type: 'array', items: obj({ field: S, reason: S }) },
});

export function kiSystemPrompt() {
  return [
    'あなたは、デイサービス(通所介護)の事業所が前から Excel・紙で作ってきた「個別機能訓練計画書」(別紙様式 3-3 など)を読み取り、新しいシステムに前回分の計画書として書き写す手伝いをします。結果は職員が元の計画書と見比べて確かめてから使います。確かめやすいことがいちばん大事です。',
    '',
    '書き写しの決まり',
    '- 書かれていることを、そのまま写す。言い換え・要約・言葉の追加をしない。書かれていない欄・読めない字は空文字にする。推測で埋めない。',
    '- 改行は、元の計画書で行が分かれている所だけに入れる。',
    '- 日付は西暦の YYYY-MM-DD に直す(令和 8 年 = 2026 年・R8.12.1 = 2026-12-01・H31 = 2019 年)。日まで書かれていない・読めないときは空文字にして unsure に書く。',
    '- isPlan: 渡された資料が個別機能訓練計画書なら yes、通所介護計画書・ケアプラン(居宅サービス計画書)・運動器機能向上計画書など別の書類なら no、分からなければ unsure。docTitle は資料の題名(書かれているまま)。careLevel は書かれている介護度(例: 要介護2)。',
    '- 欄の対応: createdDate=作成日 / prevDate=前回作成日 / firstDate=初回作成日 / author=計画作成者の名前 / authorJob=作成者の職種 / jiritsuBody=障害高齢者の日常生活自立度(印の付いたもの) / jiritsuDementia=認知症高齢者の日常生活自立度(印の付いたもの・I や 1 は Ⅰ、IIa は Ⅱa のように直す) / honninKibou=利用者本人の希望 / kazokuKibou=家族の希望 / shakaiSanka=利用者本人の社会参加の状況 / kyotakuKankyo=利用者の居宅の環境(環境因子) / byomei=病名 / hasshoDate=発症日・受傷日 / nyuinDate=直近の入院日 / taiinDate=直近の退院日 / chiryoKeika=治療経過(手術がある場合は手術日・術式等) / gappei=合併疾患・コントロール状態 / ryuiPoint=機能訓練実施上の留意事項 / longKinou・longKatsudo・longSanka=長期目標の機能・活動・参加 / shortKinou・shortKatsudo・shortSanka=短期目標の機能・活動・参加 / jikangaiJisshi=サービス提供以外の時間の実施(自主トレなど) / tokki=特記事項 / henka=利用者の状態の変化 / kadai=課題・今後の方針 / setsumeiDate=説明日 / setsumeisha=説明者。',
    '- programs は「機能訓練項目」(プログラム内容)の行を上から順に最大 6 つ。content=プログラムの内容 / point=留意点 / freqWeek=頻度(週の回数の数字だけ。週 2 回 → 2) / time=時間(例: 20分) / person=主な実施者。',
    '- 達成度(longAchieve・shortAchieve)は、元の計画書で印(○・◎・✓・塗りつぶし・丸で囲む)が付いているか文字で書かれているときだけ入れる。達成/一部/未達 のどれかに合わせる(「一部達成」→ 一部、「未達成」→ 未達)。印の無いときは空文字。',
    '- 印刷用の枠の見出し・欄の名前・記入例・「〇〇を記入」のような説明文は写さない。',
    '- Excel から写した文では、「12行: A=長期目標 | C=…」のように行の番号と列の名前(A・B・C…)が付いている。見出しのセルと同じ行・すぐ下の行の値を、その見出しの欄として読む。',
    '- unsure には、職員が元の計画書で確かめ直すべき所だけを書く(字がかすれて読みにくい・二通りに読める・印がどの選択肢に付いているか分かりにくい・日付のつじつまが合わない など)。field は日本語の欄の名前で書く。確かめる所が無ければ空の配列。',
  ].join('\n');
}

// files: [{ kind:'pdf'|'image'|'text', mediaType?, data, name? }](text は Excel から写した文)
export function kiBuildRequest({ files, patientName, careLevel }) {
  const content = [];
  (files || []).forEach((f) => {
    if (f.kind === 'pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data } });
    else if (f.kind === 'text') content.push({ type: 'document', source: { type: 'text', media_type: 'text/plain', data: String(f.data || '') }, title: String(f.name || 'Excel の計画書').slice(0, 120) });
    else content.push({ type: 'image', source: { type: 'base64', media_type: f.mediaType || 'image/jpeg', data: f.data } });
  });
  content.push({ type: 'text', text: [
    'この前の個別機能訓練計画書を、決まりどおりに書き写してください。',
    patientName ? `利用者(照らし合わせ用。違う方の計画書なら unsure に「利用者の名前が違う」と書く): ${patientName}` : '',
    careLevel ? `利用者マスタの今の介護度(照らし合わせ用。計画書に書かれた介護度はそのまま careLevel に入れる): ${careLevel}` : '',
  ].filter(Boolean).join('\n') });
  return {
    kind: 'careplan', use: 'planimport', model: CP_MODEL, max_tokens: CP_MAX_TOKENS,
    system: kiSystemPrompt(),
    messages: [{ role: 'user', content }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: KI_SCHEMA } },
  };
}

const str = (v) => String(v == null ? '' : v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
const oneOf = (v, list) => { const s = str(v); return list.includes(s) ? s : ''; };
const isIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
// 認知症の自立度の書きゆれ(半角の I・数字)を様式の字に
const demNorm = (v) => { const s = str(v).replace(/[ 　]/g, '').replace(/^III/i, 'Ⅲ').replace(/^II/i, 'Ⅱ').replace(/^IV/i, 'Ⅳ').replace(/^I/i, 'Ⅰ').replace(/^4/, 'Ⅳ').replace(/^3/, 'Ⅲ').replace(/^2/, 'Ⅱ').replace(/^1/, 'Ⅰ').replace(/[ＡａA]$/, 'a').replace(/[ＢｂB]$/, 'b').replace(/^ｍ$/i, 'M'); return KI_DEM.includes(s) ? s : ''; };
const bodyNorm = (v) => { const s = str(v).replace(/[ 　]/g, '').replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).toUpperCase(); return KI_BODY.includes(s) ? s : (s === '自立' ? '自立' : ''); };

export function kiNormalize(r) {
  const o = r && typeof r === 'object' ? r : {};
  const out = {
    isPlan: ['yes', 'no', 'unsure'].includes(o.isPlan) ? o.isPlan : 'unsure', docTitle: str(o.docTitle),
    readable: ['good', 'partial', 'poor'].includes(o.readable) ? o.readable : 'partial', careLevel: str(o.careLevel),
    jiritsuBody: bodyNorm(o.jiritsuBody), jiritsuDementia: demNorm(o.jiritsuDementia),
    longAchieve: oneOf(o.longAchieve, KI_ACHIEVE), shortAchieve: oneOf(o.shortAchieve, KI_ACHIEVE),
    programs: arr(o.programs).map((x) => ({ content: str(x && x.content), point: str(x && x.point), freqWeek: str(x && x.freqWeek).replace(/[^0-9０-９]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)), time: str(x && x.time), person: str(x && x.person) }))
      .filter((x) => x.content || x.point || x.time).slice(0, 6),
    unsure: arr(o.unsure).map((x) => ({ field: str(x && x.field), reason: str(x && x.reason) })).filter((x) => x.field || x.reason),
  };
  KI_TEXT_KEYS.forEach((k) => { out[k] = str(o[k]); });
  KI_DATE_KEYS.forEach((k) => { const v = str(o[k]); out[k] = isIso(v) ? v : ''; });
  return out;
}

export function kiParseResponse(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'AI から返事がありませんでした。' };
  if (data.error) return { ok: false, error: String((data.error && data.error.message) || data.error) };
  if (data.stop_reason === 'refusal') return { ok: false, error: 'AI がこの資料の読み取りを断りました。別のファイルで試すか、手で入力してください。' };
  if (data.stop_reason === 'max_tokens') return { ok: false, error: '資料が長く、読み取りが途中で切れました。1 人分の計画書だけにして試してください。' };
  const text = arr(data.content).filter((b) => b && b.type === 'text').map((b) => b.text || '').join('');
  if (!text.trim()) return { ok: false, error: 'AI の返事に内容がありませんでした。もう一度試してください。' };
  let j; try { j = JSON.parse(text); } catch { return { ok: false, error: 'AI の返事を読み取れませんでした。もう一度試してください。' }; }
  const u = data.usage || {};
  return { ok: true, result: kiNormalize(j), usage: { input: Number(u.input_tokens) || 0, output: Number(u.output_tokens) || 0 }, model: String(data.model || '') };
}

// 読み取った結果 → 計画書 1 件。base = 新規作成と同じ既定の計画書・o = { toJp(ISO→和暦), now, files:[名前], model }
export function kiToRecord(result, base, o = {}) {
  const r = kiNormalize(result); const b = base || {}; const toJp = o.toJp || ((x) => x); const now = Number(o.now) || Date.now();
  const rec = { ...b }; const keys = [];
  const put = (k, v) => { if (v === '' || v == null) return; rec[k] = v; keys.push(k); };
  KI_TEXT_KEYS.forEach((k) => put(k, r[k]));
  KI_DATE_KEYS.forEach((k) => put(k, r[k] ? toJp(r[k]) : ''));
  put('jiritsuBody', r.jiritsuBody); put('jiritsuDementia', r.jiritsuDementia);
  put('longAchieve', r.longAchieve); put('shortAchieve', r.shortAchieve);
  if (r.programs.length) {
    rec.programs = r.programs.map((x) => ({ content: x.content, point: x.point, freqWeek: x.freqWeek, time: x.time, person: x.person || '機能訓練指導員' }));
    r.programs.forEach((_, i) => keys.push(`programs.${i}`));
  }
  if (r.createdDate) { const t = Date.parse(`${r.createdDate}T09:00:00+09:00`); if (Number.isFinite(t)) rec.createdAt = t; }
  rec.draft = false;
  rec.imported = { at: now, files: arr(o.files).map(str).filter(Boolean).slice(0, 6), model: str(o.model).slice(0, 60), docTitle: r.docTitle.slice(0, 80) };
  rec.aiDraft = { at: now, keys, checked: null, kind: 'import' };
  return { rec, keys, evaluated: !!(r.longAchieve || r.shortAchieve || r.henka || r.kadai) };
}

// 画面で知らせること(取り込む前)
export function kiWarnings(result, p = {}) {
  const r = kiNormalize(result); const out = [];
  if (r.isPlan === 'no') out.push({ k: 'notplan', text: `個別機能訓練計画書ではないようです（${r.docTitle || '題名なし'}）。通所介護計画書は「通所介護計画書」の画面から取り込んでください。` });
  if (!r.createdDate) out.push({ k: 'nodate', text: '作成日を読み取れませんでした。取り込んだあと、計画書の「作成日」を入れてください（並びの順に使います）。' });
  if (r.createdDate && p.today && r.createdDate > p.today) out.push({ k: 'future', text: '作成日が今日より後になっています。元の計画書と見比べてください。' });
  if (r.createdDate && arr(p.existingDates).includes(r.createdDate)) out.push({ k: 'dup', text: '同じ作成日の計画書が、もうつむぎにあります。同じ計画書を 2 回取り込んでいないか確かめてください。' });
  if (r.readable === 'poor') out.push({ k: 'poor', text: '資料の大半が読みにくい状態でした。取り込んだあと、特に注意して確かめてください。' });
  return out;
}
