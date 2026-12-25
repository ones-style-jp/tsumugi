// ★ trial826(12/25 本部「個別機能訓練計画書は 興味・関心と生活機能を見て、AI がこういう運動がいいというプランを考える。
//   通所介護計画書はケアプランをもとに。通所介護計画書にあるもの(家族の希望など)は AI ではなく通所介護計画書から」):
//   生活機能チェック(3-2)・興味・関心チェック(3-1)を中心に、読み取り済みのケアプランと通所介護計画書は「合わせる相手」として渡し、
//   目標(機能・活動・参加 / 長期・短期)・訓練項目・留意事項の案を作る。ファイルは送らない(文字だけ・読み取りの費用はかからない)。
//   決まりは 厚労省 介護保険最新情報 Vol.1217(令和 6 年 3 月 15 日)Ⅰ1 ⑴⑵
import { CP_MODEL } from './carePlanAi.js';
import { ksSkNeeds, ksKyFlags } from './kkSuggest.js';
const str = (v) => String(v == null ? '' : v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
export const KP_MAX_TOKENS = 8000;
export const KP_GOALS = [['longKinou', '長期目標（機能）'], ['longKatsudo', '長期目標（活動）'], ['longSanka', '長期目標（参加）'], ['shortKinou', '短期目標（機能）'], ['shortKatsudo', '短期目標（活動）'], ['shortSanka', '短期目標（参加）']];
const _opts = { type: 'array', items: { type: 'string' } };
export const KP_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    ...Object.fromEntries(KP_GOALS.map(([k]) => [k, _opts])),
    programs: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { content: { type: 'string' }, point: { type: 'string' }, freqWeek: { type: 'string' }, time: { type: 'string' }, why: { type: 'string' } }, required: ['content', 'point', 'freqWeek', 'time', 'why'] } },
    ryuiPoint: { type: 'string' },
    jikangaiJisshi: { type: 'string' },
    reason: { type: 'string' },
    unsure: _opts,
  },
  required: [...KP_GOALS.map(([k]) => k), 'programs', 'ryuiPoint', 'jikangaiJisshi', 'reason', 'unsure'],
};
export function kpSystemPrompt() {
  return [
    'あなたは地域密着型通所介護(半日型・リハビリ型のデイサービス)の機能訓練指導員の補助です。個別機能訓練計画書(厚労省 別紙様式3-3)の目標と訓練項目の案を作ります。',
    '決まり(厚労省 介護保険最新情報 Vol.1217):',
    '- 目標は、興味・関心チェックシートで分かった本人のしたいこと・していること、生活機能チェックシートで分かった居宅での生活(ADL・IADL・起居動作・心身機能)をもとに立てる。',
    '- ケアプラン(居宅サービス計画)と通所介護計画書は、合わせる相手。食い違わないようにするが、写すだけにしない。',
    '- 長期目標は「機能(心身機能)」「活動(ADL・家事・屋外歩行など)」「参加(家庭や地域での役割)」をバランスよく。座る・立つ・歩くだけでなく、トイレに行く、一人で風呂に入る、買い物に行くなど、具体的な生活の行為を入れる。',
    '- 短期目標は、長期目標を達成するのに必要な行為に分けたもの(おおむね 3 か月で達成できること)。',
    '- 訓練項目は、短期目標の達成に必要な運動。今の心身の状態でできるものにし、複数の種類を出す。半日型なので 入浴・食事・排泄の介助は入れない。',
    '- 自宅でもできる運動(自主訓練)があれば jikangaiJisshi に書く。',
    '書き方:',
    '- やさしい日本語。名前・病院名などの個人が分かる言葉は書かない。資料に無いこと(病名・数値)を作らない。',
    '- 目標の各欄は 案を 1〜2 個。字数の上限を必ず守る(上限は依頼の中に書く)。',
    '- programs は 2〜4 個。content は「何の運動を・何のために」を 30 字以内、point(留意点)は 20 字以内、freqWeek は 数字だけ(利用の回数を超えない)、time は「10分」「10回×2」など、why は その運動を選んだ理由を 40 字以内。',
    '- ryuiPoint(機能訓練実施上の留意事項)は 1 行(上限を守る)。病気・痛み・血圧・転倒など運動で気をつけること。',
    '- reason は 案の考え方を 80 字以内。資料が足りないとき・食い違うときは unsure に短く書く。',
    '- 返事は決まった JSON だけ。',
  ].join('\n');
}
const _line = (label, v) => (str(v) ? `${label}: ${str(v)}` : '');
// 材料 → 依頼の文。sk = 生活機能チェック / ky = 興味・関心チェック / cp = ケアプランの読み取り結果(result) / tk = 通所介護計画書 / cur = いま書いている個別機能訓練計画書
export function kpBuildRequest({ sk, ky, cp, tk, cur, caps, careLevel, useDays } = {}) {
  const c = cur || {}; const C = caps || {}; const capT = (k) => { const b = C[k]; return b ? `${b.c * (b.l || 1)}字` : ''; };
  const parts = [];
  parts.push('【利用者】', _line('介護度', careLevel), _line('利用の曜日', useDays), _line('病名', c.byomei), _line('合併症・服薬', c.gappei), _line('いまの留意事項', c.ryuiPoint), _line('障害高齢者の日常生活自立度', c.jiritsuBody), _line('認知症高齢者の日常生活自立度', c.jiritsuDementia));
  if (sk) {
    const g = (o) => Object.keys(o || {}).filter((k) => str(o[k])).map((k) => `${k}=${str(o[k])}`).join('、');
    parts.push(`【生活機能チェックシート（${str(sk.recordDate) || '日付なし'}）】`, _line('起居動作', g(sk.kikyo)), _line('ADL', g(sk.adl)), _line('IADL', g(sk.iadl)), _line('心身機能', g(sk.shinshin)), _line('認知機能・コミュニケーション', sk.ninchi), _line('生活上の課題・背景因子', sk.kadai), _line('備考', sk.bikou));
    const nd = ksSkNeeds(sk); if (nd.length) parts.push(_line('介助・見守りがいる項目', nd.map(([k, v]) => `${k}(${v})`).join('、')));
  } else parts.push('【生活機能チェックシート】まだありません');
  if (ky) {
    parts.push(`【興味・関心チェックシート（${str(ky.recordDate) || '日付なし'}）】`, _line('している', ksKyFlags(ky, 'shiteiru').join('、')), _line('してみたい', ksKyFlags(ky, 'shitemitai').join('、')), _line('興味がある', ksKyFlags(ky, 'kyomi').join('、')), _line('備考', ky.bikou));
  } else parts.push('【興味・関心チェックシート】まだありません');
  parts.push('【本人・家族の希望（計画書の欄）】', _line('本人の希望', c.honninKibou), _line('家族の希望', c.kazokuKibou), _line('社会参加の状況', c.shakaiSanka), _line('居宅の環境', c.kyotakuKankyo));
  if (cp) {
    const rows = arr(cp.dayRows);
    parts.push('【ケアプラン（読み取り済み・合わせる相手）】', _line('本人の意向', cp.honninIkou), _line('家族の意向', cp.kazokuIkou), _line('総合的な援助の方針', cp.hoshin),
      _line('課題（ニーズ）', [...new Set(rows.map((x) => str(x && x.needs)).filter(Boolean))].join(' ／ ')), _line('長期目標', [...new Set(rows.map((x) => str(x && x.longGoal)).filter(Boolean))].join(' ／ ')), _line('短期目標', [...new Set(rows.map((x) => str(x && x.shortGoal)).filter(Boolean))].join(' ／ ')));
  }
  if (tk) parts.push('【通所介護計画書（合わせる相手）】', _line('長期目標', tk.longGoal), _line('短期目標', tk.shortGoal), _line('援助の方針', tk.hoshin));
  parts.push('【字数の上限】', KP_GOALS.map(([k, l]) => `${l} ${capT(k) || '33字'}`).join('・'), `機能訓練実施上の留意事項 ${capT('ryuiPoint') || '54字'}・サービス利用時間以外に実施すること ${capT('jikangaiJisshi') || '26字'}`);
  return {
    kind: 'careplan', use: 'kkplan', model: CP_MODEL, max_tokens: KP_MAX_TOKENS,
    system: kpSystemPrompt(),
    messages: [{ role: 'user', content: [{ type: 'text', text: parts.filter(Boolean).join('\n') + '\n\nこの方の個別機能訓練計画書の 目標・訓練項目・留意事項の案を作ってください。' }] }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: KP_SCHEMA } },
  };
}
const _freq = (v) => { const m = String(v || '').replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xFEE0)).match(/\d+/); return m ? m[0] : ''; };
export function kpNormalize(j) {
  const o = j && typeof j === 'object' ? j : {}; const out = {};
  KP_GOALS.forEach(([k]) => { out[k] = [...new Set(arr(o[k]).map(str).filter(Boolean))].slice(0, 3); });
  out.programs = arr(o.programs).map((p) => ({ content: str(p && p.content), point: str(p && p.point), freqWeek: _freq(p && p.freqWeek), time: str(p && p.time), why: str(p && p.why) })).filter((p) => p.content).slice(0, 6);
  out.ryuiPoint = str(o.ryuiPoint); out.jikangaiJisshi = str(o.jikangaiJisshi); out.reason = str(o.reason); out.unsure = arr(o.unsure).map(str).filter(Boolean);
  return out;
}
export function kpParseResponse(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'AI から返事がありませんでした。' };
  if (data.error) return { ok: false, error: String((data.error && data.error.message) || data.error) };
  if (data.stop_reason === 'refusal') return { ok: false, error: 'AI が案づくりを断りました。手で入力してください。' };
  if (data.stop_reason === 'max_tokens') return { ok: false, error: 'AI の返事が途中で切れました。もう一度お試しください。' };
  const text = arr(data.content).filter((b) => b && b.type === 'text').map((b) => b.text || '').join('');
  if (!text.trim()) return { ok: false, error: 'AI の返事に内容がありませんでした。もう一度試してください。' };
  let j; try { j = JSON.parse(text); } catch { return { ok: false, error: 'AI の返事を読み取れませんでした。もう一度試してください。' }; }
  const u = data.usage || {};
  return { ok: true, result: kpNormalize(j), usage: { input: Number(u.input_tokens) || 0, output: Number(u.output_tokens) || 0 }, model: String(data.model || '') };
}
// 案 → 画面の行。空の欄ははじめのチェックあり・入っている欄はなし(選べば置きかえ)
export function kpRows(result, cur) {
  const r = kpNormalize(result); const c = cur || {}; const rows = [];
  KP_GOALS.forEach(([k, label]) => { if (!r[k].length) return; rows.push({ key: k, label, cur: str(c[k]), options: r[k], pick: str(c[k]) ? -1 : 0 }); });
  if (r.programs.length) { const empty = !arr(c.programs).some((p) => str(p && p.content)); rows.push({ key: 'programs', label: '訓練項目', cur: arr(c.programs).map((p) => str(p && p.content)).filter(Boolean).join('／'), programs: r.programs, pick: empty ? 0 : -1 }); }
  if (r.ryuiPoint && !str(c.ryuiPoint).includes(r.ryuiPoint)) rows.push({ key: 'ryuiPoint', label: '機能訓練実施上の留意事項', cur: str(c.ryuiPoint), options: [r.ryuiPoint], pick: 0, append: !!str(c.ryuiPoint) }); // 留意事項は 足す(入っている文の後ろへ)
  if (r.jikangaiJisshi) rows.push({ key: 'jikangaiJisshi', label: 'サービス利用時間以外に実施すること', cur: str(c.jikangaiJisshi), options: [r.jikangaiJisshi], pick: str(c.jikangaiJisshi) ? -1 : 0 });
  return rows;
}
// 選んだ行(pick = 選んだ案の番号・-1 = 入れない)を計画書に当てはめる。返り値 { rec, keys }
export function kpApply(cur, rows, o = {}) {
  const rec = { ...(cur || {}) }; const keys = []; const person = o.person || '機能訓練指導員';
  arr(rows).forEach((row) => {
    if (!row || row.pick == null || row.pick < 0) return;
    if (row.key === 'programs') { rec.programs = arr(row.programs).map((p) => ({ content: p.content, point: p.point, freqWeek: p.freqWeek, time: p.time, person })); keys.push('programs'); return; }
    const t = str(arr(row.options)[row.pick]); if (!t) return;
    if (row.append && str(rec[row.key])) rec[row.key] = `${str(rec[row.key]).replace(/[。、\s]+$/, '')}。${t}`; else rec[row.key] = t;
    keys.push(row.key);
  });
  return { rec, keys };
}
