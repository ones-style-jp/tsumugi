// ケアプラン(居宅サービス計画書 第1表〜第3表)を AI で読み取り、通所介護計画書の下書きにする(2026-12-11 試験版・テスト店舗だけ)
//   - 読み取りは下書き。職員が原本と見比べて確かめてから使う(確かめるまで印刷に進めない = 画面側)
//   - ここは通信しない: 送る内容の組み立て・返事の読み取り・計画書の欄への当てはめ・違いの一覧だけ(テストできる形)
export const CP_MODEL = 'claude-sonnet-5-5'; // ★ trial758(12/15 本部「Sonnet を使ってほしい」): Opus → Sonnet(費用 約半分)
export const CP_MAX_TOKENS = 16000;
export const CP_MAX_PDF_BYTES = 3 * 1024 * 1024;   // 送るときに約 1.33 倍になる。サーバーの受け取りは 4.5MB まで
export const CP_MAX_IMAGES = 6;
const DAYS = ['月', '火', '水', '木', '金', '土', '日'];

const S = { type: 'string' };
const obj = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
export const CP_SCHEMA = obj({
  tables: { type: 'array', items: { type: 'string', enum: ['第1表', '第2表', '第3表', 'その他'] } },
  readable: { type: 'string', enum: ['good', 'partial', 'poor'] },
  planDate: S, careLevel: S, ninteiFrom: S, ninteiTo: S,
  honninIkou: S, kazokuIkou: S, hoshin: S, shinsakaiIken: S,
  dayRows: { type: 'array', items: obj({ needs: S, longGoal: S, longFrom: S, longTo: S, shortGoal: S, shortFrom: S, shortTo: S, serviceContent: S, serviceType: S, provider: S, frequency: S, periodFrom: S, periodTo: S }) },
  otherServices: { type: 'array', items: S },
  weekly: obj({ days: { type: 'array', items: { type: 'string', enum: DAYS } }, timeFrom: S, timeTo: S }),
  draft: obj({
    honninKibou: S, kazokuKibou: S,
    longGoalOptions: { type: 'array', items: S }, shortGoalOptions: { type: 'array', items: S },
    services: { type: 'array', items: obj({ content: S, from: S, to: S }) },
    ryuiten: S,
  }),
  unsure: { type: 'array', items: obj({ field: S, reason: S }) },
});

const capOf = (caps, k, d) => { const b = caps && caps[k]; const n = b ? Number(b.c || 0) * Number(b.l || 1) : 0; return n > 0 ? n : d; };

export function cpSystemPrompt() {
  return [
    'あなたは、デイサービス(通所介護)の事業所で、ケアマネジャーから届いた居宅サービス計画書(ケアプラン。第1表・第2表・第3表。介護予防サービス・支援計画書のこともある)を読み取り、通所介護計画書の下書きに使う材料を取り出します。結果は職員が原本と見比べて確かめてから使います。確かめやすいことがいちばん大事です。',
    '',
    '読み取りの決まり',
    '- 書かれていることだけを取り出す。書かれていない欄・読めない字は空文字にする。推測で埋めない。',
    '- unsure には、職員が原本で確かめ直すべき所だけを書く: 字がかすれて読みにくい・二通りに読める・日付や期間のつじつまが合わない・事業所名が登録と違う、など。field は日本語の欄の名前(例:「第2表 短期目標の期間」)で書く。渡された資料にその表が無いだけの欄(tables を見れば分かる)と、利用者マスタとの違い(画面が別に知らせる)は書かない。確かめる所が無ければ空の配列にする。',
    '- 原文を入れる欄(honninIkou・kazokuIkou・hoshin・shinsakaiIken・dayRows の各欄)は、書かれている文をそのまま写す。言い換えや要約をしない。',
    '- 日付は西暦の YYYY-MM-DD に直す(令和 8 年 = 2026 年・R8.12.1 = 2026-12-01)。日まで書かれていない・読めないときは空文字にして unsure に書く。',
    '- tables には、渡された資料に入っていた表を入れる。readable は全体の読みやすさ(good = はっきり読める / partial = 一部読みにくい / poor = 大半が読みにくい)。',
    '- 第2表は 1 行ずつ見る。サービス種別が通所介護(地域密着型通所介護・デイサービス・通所型サービス・介護予防通所介護を含む)の行のうち、「この事業所」の行を dayRows に入れる。ケアプランに通所介護の事業所が 1 つだけなら、名前の書き方が違っていても(略称・店舗名の有無など)その行を入れ、名前がはっきり違うときは unsure に「事業所名が登録と違う」と書く。通所介護の事業所が 2 つ以上あるときは、「この事業所」の名前に合う方だけを入れ、どちらか決めきれないときは全部入れて unsure に書く。それ以外の通所介護の行と、ほかのサービス種別の行は、otherServices に「サービス種別（事業所名）」の形で入れる。',
    '- 第3表(週間サービス計画表)からは、通所介護の曜日と時間帯を weekly に入れる。第3表が無いときは、第2表の頻度に曜日が書かれていればそれを入れ、無ければ空にする。',
    '',
    'draft(通所介護計画書に入れる文の案)の決まり',
    '- honninKibou・kazokuKibou は、本人・家族の意向の文。上限の字数に収まるならそのまま、収まらないときだけ意味を変えずに短くする。',
    '- longGoalOptions・shortGoalOptions は、dayRows の長期目標・短期目標をふまえ、「この事業所に通う場面で、何をどこまでできるようになるか」を具体的にした文を 3〜4 個ずつ(職員が 2〜3 個を組み合わせて選ぶので、1 つずつは 1 つのことだけを書く)。ケアプランの文の丸写しにはしない。ケアプランに無い事実(数値・病名・本人の言葉・回数)は足さない。dayRows が空なら空の配列にする。',
    '- この事業所は、半日型のリハビリ型デイサービス(地域密着型)で、入浴・食事・排泄の介助は行わない。運動(筋力・歩行・バランス・柔軟性・持久力)と、体操や会話による交流・口腔体操などを行う。',
    '- services は、dayRows のサービス内容のうち、この事業所で行うこと(機能訓練・運動・交流・口腔機能など)を漏らさず、1 つずつ分けて最大 5 つ。content は「何の運動を・何のために」が分かる具体的な文にする(例: 「マシンを使った下肢の筋力運動で、立ち上がりと歩行の安定を図る」)。入浴・食事・排泄の介助は services に入れない(ケアプランにあれば unsure に「この事業所では行わないサービスがある」と書く)。services はすべてデイサービスの中で行うことにし、目標につながる運動を選ぶ(歩く・外出 → 下肢の筋力、買い物・上の棚の物を取る・物を持つ → 下肢と上肢の筋力、歩行の安定・転ばない → 体幹とバランス、長く歩く → 持久力、玄関の段差・階段・バスの乗り降り → 段差昇降、浴槽をまたぐ → 足を高く上げる運動と片足立ち、畑・仏壇・畳 → 床からの立ち上がり、トイレ → 立ち上がりと方向転換、ベッド・車いす → 起き上がりと乗り移り、箸・ボタン・字を書く → 手指の体操、膝や腰の痛み・靴下をはく → ストレッチ、むせ・会話 → 口腔体操と発声、物忘れ → 頭の体操、人との交流・趣味 → レクリエーション)。体調の確認(血圧・脈拍)と集団体操も入れてよい。自宅での運動の指導や家族との連携は services に書かない。ケアプランに無い手順や判断(「可否を確認する」など)は足さない。from・to はその行の期間。',
    '- ryuiten は、計画書の「ケアの上での医学的リスク・留意事項」に入れる文。総合的な援助の方針・認定審査会の意見・第2表のうち、通所の場面でケアの上で気をつけること(持病・体調の不安定さ・体力の低下・転倒の心配・血圧・嚥下など)を短くまとめる。主治医・医療機関・緊急時の連絡先(名前・電話番号)は入れない(フェイスシートにある)。書かれていないことは足さない。無ければ空文字。',
    '- 計画書の「特記事項」は、職員が期間の途中の変化(手すりを付けた・目標は継続 など)を書く欄なので、案は作らない。',
  ].join('\n');
}

// files: [{ kind:'pdf'|'image', mediaType, data(base64・改行なし) }]
export function cpBuildRequest({ files, facilityName, planType, careLevel, caps }) {
  const content = [];
  (files || []).forEach((f) => {
    if (f.kind === 'pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data } });
    else content.push({ type: 'image', source: { type: 'base64', media_type: f.mediaType || 'image/jpeg', data: f.data } });
  });
  const lim = { honnin: capOf(caps, 'honninKibou', 78), kazoku: capOf(caps, 'kazokuKibou', 78), goal: capOf(caps, 'longGoal', 52), svc: capOf(caps, 'svcContent', 31), ryuiten: capOf(caps, 'iryoRisk', 78) };
  content.push({ type: 'text', text: [
    'このケアプランを読み取ってください。',
    `この事業所: ${String(facilityName || '').trim() || '（名前の登録なし。通所介護の行はすべて dayRows に入れる）'}`,
    `計画書の種類: ${planType === 'shien' ? '要支援・事業対象者(個別サービス計画書)' : '要介護(通所介護計画書)'}`,
    careLevel ? `利用者マスタの介護度(照らし合わせ用。ケアプランに書かれた介護度はそのまま careLevel に入れる): ${careLevel}` : '',
    `字数の上限(全角で数える): honninKibou ${lim.honnin} 字 / kazokuKibou ${lim.kazoku} 字 / 目標の候補 1 つ ${lim.goal} 字 / services の content ${lim.svc} 字 / ryuiten ${lim.ryuiten} 字`,
  ].filter(Boolean).join('\n') });
  return {
    kind: 'careplan', use: 'careplan' /* ★ 12/23: 利用量の内訳(ケアプランから下書き) */, model: CP_MODEL, max_tokens: CP_MAX_TOKENS,
    system: cpSystemPrompt(),
    messages: [{ role: 'user', content }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: CP_SCHEMA } },
  };
}

const str = (v) => String(v == null ? '' : v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
export function cpNormalize(r) {
  const o = r && typeof r === 'object' ? r : {};
  const d = o.draft && typeof o.draft === 'object' ? o.draft : {};
  const w = o.weekly && typeof o.weekly === 'object' ? o.weekly : {};
  return {
    tables: arr(o.tables).map(str).filter(Boolean), readable: ['good', 'partial', 'poor'].includes(o.readable) ? o.readable : 'partial',
    planDate: str(o.planDate), careLevel: str(o.careLevel), ninteiFrom: str(o.ninteiFrom), ninteiTo: str(o.ninteiTo),
    honninIkou: str(o.honninIkou), kazokuIkou: str(o.kazokuIkou), hoshin: str(o.hoshin), shinsakaiIken: str(o.shinsakaiIken),
    dayRows: arr(o.dayRows).map((x) => ({ needs: str(x && x.needs), longGoal: str(x && x.longGoal), longFrom: str(x && x.longFrom), longTo: str(x && x.longTo), shortGoal: str(x && x.shortGoal), shortFrom: str(x && x.shortFrom), shortTo: str(x && x.shortTo), serviceContent: str(x && x.serviceContent), serviceType: str(x && x.serviceType), provider: str(x && x.provider), frequency: str(x && x.frequency), periodFrom: str(x && x.periodFrom), periodTo: str(x && x.periodTo) })),
    otherServices: arr(o.otherServices).map(str).filter(Boolean),
    weekly: { days: arr(w.days).map(str).filter((x) => DAYS.includes(x)), timeFrom: str(w.timeFrom), timeTo: str(w.timeTo) },
    draft: { honninKibou: str(d.honninKibou), kazokuKibou: str(d.kazokuKibou), longGoalOptions: arr(d.longGoalOptions).map(str).filter(Boolean), shortGoalOptions: arr(d.shortGoalOptions).map(str).filter(Boolean),
      services: arr(d.services).map((x) => ({ content: str(x && x.content), from: str(x && x.from), to: str(x && x.to) })).filter((x) => x.content).slice(0, 5), ryuiten: str(d.ryuiten) },
    unsure: arr(o.unsure).map((x) => ({ field: str(x && x.field), reason: str(x && x.reason) })).filter((x) => x.field || x.reason),
  };
}

// AI の返事(Messages API の形)→ { ok, result, usage } か { ok:false, error }
export function cpParseResponse(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'AI から返事がありませんでした。' };
  if (data.error) return { ok: false, error: String((data.error && data.error.message) || data.error) };
  if (data.stop_reason === 'refusal') return { ok: false, error: 'AI がこの資料の読み取りを断りました。別のファイルで試すか、手で入力してください。' };
  if (data.stop_reason === 'max_tokens') return { ok: false, error: '資料が長く、読み取りが途中で切れました。ページを分けて試してください。' };
  const text = arr(data.content).filter((b) => b && b.type === 'text').map((b) => b.text || '').join('');
  if (!text.trim()) return { ok: false, error: 'AI の返事に内容がありませんでした。もう一度試してください。' };
  let j; try { j = JSON.parse(text); } catch { return { ok: false, error: 'AI の返事を読み取れませんでした。もう一度試してください。' }; }
  const u = data.usage || {};
  return { ok: true, result: cpNormalize(j), usage: { input: Number(u.input_tokens) || 0, output: Number(u.output_tokens) || 0 }, model: String(data.model || '') };
}

const isIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const firstRow = (rows, k) => (rows.find((x) => x[k]) || rows[0] || {});

// 計画書の欄への案の一覧。cur = 今の計画書(editing)・o = { caps, lenOf, toJp(iso→和暦) }
//   1 件 = { key, label, src(出どころ), ref(ケアプランの原文), cur, next, options?(候補), cap, pick(初めからチェックするか) }
export function cpProposals(result, cur, o = {}) {
  const r = cpNormalize(result); const e = cur || {}; const caps = o.caps || {};
  const lenOf = o.lenOf || ((t) => String(t || '').length); const toJp = o.toJp || ((x) => x);
  const jp = (iso) => (isIso(iso) ? toJp(iso) : '');
  const out = [];
  const add = (key, label, src, ref, next, extra = {}) => {
    const c = str(extra.curVal !== undefined ? extra.curVal : e[key]); const n = str(next);
    if (!n && !(extra.options && extra.options.length)) return;
    const cap = extra.cap || 0;
    out.push({ key, label, src, ref: str(ref), cur: c, next: n, options: extra.options || null, cap, over: cap > 0 && lenOf(n) > cap, same: c === n, pick: !c && !!n, ...(extra.more || {}) });
  };
  const rows = r.dayRows;
  add('honninKibou', '利用者本人の希望', '第1表 本人の意向', r.honninIkou, r.draft.honninKibou, { cap: capOf(caps, 'honninKibou', 0) });
  add('kazokuKibou', '家族の希望', '第1表 家族の意向', r.kazokuIkou, r.draft.kazokuKibou, { cap: capOf(caps, 'kazokuKibou', 0) });
  const lg = firstRow(rows, 'longGoal'); const sg = firstRow(rows, 'shortGoal');
  const lgRef = [...new Set(rows.map((x) => x.longGoal).filter(Boolean))]; const sgRef = [...new Set(rows.map((x) => x.shortGoal).filter(Boolean))];
  if (r.draft.longGoalOptions.length || lgRef.length) add('longGoal', '長期目標', '第2表 長期目標（通所介護の行）', lgRef.join(' ／ '), r.draft.longGoalOptions[0] || lgRef[0] || '', { cap: capOf(caps, 'longGoal', 0), options: [...r.draft.longGoalOptions.map((t) => ({ t, kind: 'ai' })), ...lgRef.map((t) => ({ t, kind: 'cp' }))] });
  add('longSetDate', '長期目標の設定日', '第2表 長期目標の期間', lg.longFrom, jp(lg.longFrom));
  add('longDueDate', '長期目標の達成予定日', '第2表 長期目標の期間', lg.longTo, jp(lg.longTo));
  if (r.draft.shortGoalOptions.length || sgRef.length) add('shortGoal', '短期目標', '第2表 短期目標（通所介護の行）', sgRef.join(' ／ '), r.draft.shortGoalOptions[0] || sgRef[0] || '', { cap: capOf(caps, 'shortGoal', 0), options: [...r.draft.shortGoalOptions.map((t) => ({ t, kind: 'ai' })), ...sgRef.map((t) => ({ t, kind: 'cp' }))] });
  add('shortSetDate', '短期目標の設定日', '第2表 短期目標の期間', sg.shortFrom, jp(sg.shortFrom));
  add('shortDueDate', '短期目標の達成予定日', '第2表 短期目標の期間', sg.shortTo, jp(sg.shortTo));
  const svcs = Array.isArray(e.services) ? e.services : [];
  const svcRef = [...new Set(rows.map((x) => x.serviceContent).filter(Boolean))].join(' ／ ');
  r.draft.services.forEach((s, i) => {
    const c = svcs[i] || {}; const per = [jp(s.from), jp(s.to)];
    const nextTxt = s.content; const curTxt = str(c.content);
    out.push({ key: `services.${i}`, label: `サービス提供内容 ${'①②③④⑤'[i]}`, src: '第2表 サービス内容（通所介護の行）', ref: svcRef, cur: [curTxt, [str(c.from), str(c.to)].filter(Boolean).join('〜')].filter(Boolean).join('　'), next: [nextTxt, per.filter(Boolean).join('〜')].filter(Boolean).join('　'),
      options: null, cap: capOf(caps, 'svcContent', 0), over: capOf(caps, 'svcContent', 0) > 0 && lenOf(nextTxt) > capOf(caps, 'svcContent', 0), same: curTxt === nextTxt && str(c.from) === per[0] && str(c.to) === per[1], pick: !curTxt, svc: { i, content: nextTxt, from: per[0], to: per[1] } });
  });
  // ★ trial754(12/15 本部): 方針・審査会の意見から通所で気をつけることは「留意事項」へ(今の文の後ろに足す)。特記事項は職員が途中の変化を書く欄なので案を出さない
  const ry = r.draft.ryuiten; const ryCur = str(e.iryoRisk);
  if (ry && !ryCur.includes(ry)) add('iryoRisk', 'ケアの上での医学的リスク・留意事項', '第1表 総合的な援助の方針・認定審査会の意見', [r.hoshin, r.shinsakaiIken].filter(Boolean).join(' ／ '), ryCur ? `${ryCur}\n${ry}` : ry, { cap: capOf(caps, 'iryoRisk', 0), more: { pick: true } });
  return out;
}

// 選んだ案を計画書に当てはめる。picks = [{ key, next, svc? }](画面で直した文を next に入れて渡す)
export function cpApply(cur, picks) {
  const e = cur || {}; const patch = {}; let services = null;
  (picks || []).forEach((p) => {
    if (!p || !p.key) return;
    if (p.key.startsWith('services.')) {
      const i = Number(p.key.split('.')[1]); if (!(i >= 0 && i < 5) || !p.svc) return;
      if (!services) services = (Array.isArray(e.services) ? e.services : []).map((x) => ({ ...x }));
      while (services.length <= i) services.push({ from: '', to: '', content: '', jisshi: '', tassei: '', effect: '' });
      services[i] = { ...services[i], content: str(p.svc.content), ...(p.svc.from ? { from: p.svc.from } : {}), ...(p.svc.to ? { to: p.svc.to } : {}) };
    } else patch[p.key] = str(p.next);
  });
  if (services) patch.services = services;
  return patch;
}

// 利用者マスタ・今の計画書との食い違い(知らせるだけ)。p = { careLevel, days:['月',…], ninteiTo(ISO) }
export function cpWarnings(result, p = {}) {
  const r = cpNormalize(result); const out = [];
  const norm = (v) => String(v || '').replace(/[\s　]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  if (r.careLevel && p.careLevel && norm(r.careLevel) !== norm(p.careLevel)) out.push({ k: 'careLevel', text: `介護度が違います。ケアプラン「${r.careLevel}」／利用者マスタ「${p.careLevel}」` });
  if (r.weekly.days.length && Array.isArray(p.days) && p.days.length) {
    const a = [...r.weekly.days].sort().join(''), b = [...p.days].sort().join('');
    if (a !== b) out.push({ k: 'days', text: `利用する曜日が違います。ケアプラン「${DAYS.filter((d) => r.weekly.days.includes(d)).join('・')}」／基本利用日「${DAYS.filter((d) => p.days.includes(d)).join('・')}」` });
  }
  const nt = isIso(p.ninteiTo) ? p.ninteiTo : (isIso(r.ninteiTo) ? r.ninteiTo : '');
  if (nt) r.dayRows.forEach((x) => { [['長期目標の期間', x.longTo], ['短期目標の期間', x.shortTo], ['サービスの期間', x.periodTo]].forEach(([l, v]) => { if (isIso(v) && v > nt && !out.some((w) => w.k === 'over' + l)) out.push({ k: 'over' + l, text: `${l}の終わり（${v}）が、認定の有効期間の終わり（${nt}）を越えています。` }); }); });
  if (!r.dayRows.length) out.push({ k: 'norow', text: '第2表から、この事業所の通所介護の行を見つけられませんでした。目標とサービス内容の案は作っていません。' });
  if (r.readable === 'poor') out.push({ k: 'poor', text: '資料の大半が読みにくい状態でした。読み取り結果を特に注意して確かめてください。' });
  return out;
}

// 計画書に残す控え(次のケアプランとの違いを出すため・小さく)
export function cpKeep(result, meta = {}) {
  const r = cpNormalize(result);
  return { at: meta.at || 0, file: str(meta.file).slice(0, 80), planDate: r.planDate, careLevel: r.careLevel, honninIkou: r.honninIkou, kazokuIkou: r.kazokuIkou,
    rows: r.dayRows.map((x) => ({ longGoal: x.longGoal, longFrom: x.longFrom, longTo: x.longTo, shortGoal: x.shortGoal, shortFrom: x.shortFrom, shortTo: x.shortTo, serviceContent: x.serviceContent, frequency: x.frequency })),
    days: r.weekly.days, time: [r.weekly.timeFrom, r.weekly.timeTo].filter(Boolean).join('〜') };
}

// ケアプランの前回と今回の違い。a = 前回の控え(cpKeep)・b = 今回の控え
export function cpDiffKeep(a, b) {
  if (!a || !b) return [];
  const out = []; const j = (v) => (Array.isArray(v) ? v.filter(Boolean).join(' ／ ') : str(v));
  const cmp = (label, x, y) => { const p = j(x), q = j(y); if (p !== q) out.push({ label, before: p, after: q }); };
  const col = (rows, k) => [...new Set(arr(rows).map((x) => str(x && x[k])).filter(Boolean))];
  cmp('介護度', a.careLevel, b.careLevel);
  cmp('本人の意向', a.honninIkou, b.honninIkou); cmp('家族の意向', a.kazokuIkou, b.kazokuIkou);
  cmp('長期目標', col(a.rows, 'longGoal'), col(b.rows, 'longGoal'));
  cmp('長期目標の期間', arr(a.rows).map((x) => [x.longFrom, x.longTo].filter(Boolean).join('〜')).filter(Boolean)[0] || '', arr(b.rows).map((x) => [x.longFrom, x.longTo].filter(Boolean).join('〜')).filter(Boolean)[0] || '');
  cmp('短期目標', col(a.rows, 'shortGoal'), col(b.rows, 'shortGoal'));
  cmp('短期目標の期間', arr(a.rows).map((x) => [x.shortFrom, x.shortTo].filter(Boolean).join('〜')).filter(Boolean)[0] || '', arr(b.rows).map((x) => [x.shortFrom, x.shortTo].filter(Boolean).join('〜')).filter(Boolean)[0] || '');
  cmp('サービス内容', col(a.rows, 'serviceContent'), col(b.rows, 'serviceContent'));
  cmp('頻度', col(a.rows, 'frequency'), col(b.rows, 'frequency'));
  cmp('曜日', DAYS.filter((d) => arr(a.days).includes(d)).join('・'), DAYS.filter((d) => arr(b.days).includes(d)).join('・'));
  cmp('時間帯', a.time, b.time);
  return out;
}

// ★ trial760(12/15 本部「1 回読み込んだら記録しておいて個別機能訓練計画書にも使えるように・同じものを 2 回読み込まない」):
//   読み取った結果を置き場(store_items・種類 cpread・1 件 = 利用者 × ファイルの中身)に残す。
//   同じファイル(中身の指紋が同じ)を選んだら AI を使わずに前の結果を出す。個人ファイルから選んでも、パソコンから選んでも同じ中身なら同じ。
export const CP_READ_KIND = 'cpread';
export const cpReadId = (pid, key) => `${String(pid)}_${String(key || '').slice(0, 40)}`;
export const cpReadPrefix = (pid) => `${String(pid)}_`;
// 置き場に入れる 1 件(結果は整えた形で丸ごと)
export function cpReadRecord({ pid, key, files, result, usage, model, planType, at, by } = {}) {
  return {
    v: 1, pid: String(pid), key: str(key), at: Number(at) || 0, by: str(by).slice(0, 80), planType: planType === 'shien' ? 'shien' : 'kaigo', model: str(model).slice(0, 60),
    files: arr(files).map((f) => ({ name: str(f && f.name).slice(0, 80), size: Number(f && f.size) || 0, hash: str(f && f.hash).slice(0, 64), pfId: str(f && f.pfId).slice(0, 80) })),
    result: cpNormalize(result), usage: { input: Number(usage && usage.input) || 0, output: Number(usage && usage.output) || 0 },
  };
}
// 置き場の行(storeItemsList の返事)→ その利用者の控え(新しい順・消した印の行と中身の無い行は外す)
export function cpReadsOf(rows, pid) {
  return arr(rows).filter((x) => x && !x.deleted_at && x.data && x.data.result && String(x.data.pid) === String(pid) && x.data.key)
    .map((x) => ({ ...x.data, result: cpNormalize(x.data.result), rev: Number(x.rev) || 0, itemId: str(x.item_id) }))
    .sort((a, b) => (b.at || 0) - (a.at || 0));
}
export const cpFindRead = (reads, key) => (key ? arr(reads).find((r) => r && r.key === key) || null : null);
// 控えの一覧に出す 1 行の説明(読み取った日・ファイル名・ケアプランの作成日)
export function cpReadLabel(r, toJp = (x) => x) {
  if (!r) return '';
  const d = r.at ? new Date(r.at) : null;
  const when = d ? `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} に読み取り` : ''; // ★ trial761: 同じ日に読み直したものを見分けられるよう時刻も
  const names = arr(r.files).map((f) => f.name).filter(Boolean).join('、');
  const pd = r.result && isIso(r.result.planDate) ? `ケアプランの作成日 ${toJp(r.result.planDate)}` : '';
  return [when, names, pd].filter(Boolean).join('・');
}

// 個別機能訓練計画書(様式3-3)の欄への案。読み取った結果は同じものを使う(AI は使わない)
//   本人・家族の希望 = 案の文 / ケアプランの文のまま から選ぶ・留意事項 = 今の文の後ろに足す・目標(活動)= 候補だけ(はじめはチェックなし)
export function cpProposalsKk(result, cur, o = {}) {
  const r = cpNormalize(result); const e = cur || {}; const caps = o.caps || {};
  const lenOf = o.lenOf || ((t) => String(t || '').length);
  const out = [];
  const add = (key, label, src, ref, next, extra = {}) => {
    const c = str(e[key]); const n = str(next);
    const opts = (extra.options || []).filter((x, i, a) => x.t && a.findIndex((y) => y.t === x.t) === i);
    if (!n && !opts.length) return;
    const cap = capOf(caps, key, 0);
    out.push({ key, label, src, ref: str(ref), cur: c, next: n, options: opts.length ? opts : null, cap, over: cap > 0 && lenOf(n) > cap, same: c === n, pick: extra.pick !== undefined ? extra.pick : (!c && !!n) });
  };
  add('honninKibou', '本人の希望', '第1表 本人の意向', r.honninIkou, r.draft.honninKibou || r.honninIkou, { options: [{ t: r.draft.honninKibou, kind: 'ai' }, { t: r.honninIkou, kind: 'cp' }] });
  add('kazokuKibou', '家族の希望', '第1表 家族の意向', r.kazokuIkou, r.draft.kazokuKibou || r.kazokuIkou, { options: [{ t: r.draft.kazokuKibou, kind: 'ai' }, { t: r.kazokuIkou, kind: 'cp' }] });
  const ry = r.draft.ryuiten; const ryCur = str(e.ryuiPoint);
  if (ry && !ryCur.includes(ry)) add('ryuiPoint', '機能訓練実施上の留意事項', '第1表 総合的な援助の方針・認定審査会の意見', [r.hoshin, r.shinsakaiIken].filter(Boolean).join(' ／ '), ryCur ? `${ryCur.replace(/[。、\s]+$/, '')}。${ry}` : ry, { pick: true }); // 印刷の欄が 1 行なので改行しないでつなぐ
  const rows = r.dayRows;
  const lgRef = [...new Set(rows.map((x) => x.longGoal).filter(Boolean))]; const sgRef = [...new Set(rows.map((x) => x.shortGoal).filter(Boolean))];
  if (r.draft.longGoalOptions.length || lgRef.length) add('longKatsudo', '長期目標（活動）', '第2表 長期目標（参考）', lgRef.join(' ／ '), '', { pick: false, options: [...r.draft.longGoalOptions.map((t) => ({ t, kind: 'ai' })), ...lgRef.map((t) => ({ t, kind: 'cp' }))] });
  if (r.draft.shortGoalOptions.length || sgRef.length) add('shortKatsudo', '短期目標（活動）', '第2表 短期目標（参考）', sgRef.join(' ／ '), '', { pick: false, options: [...r.draft.shortGoalOptions.map((t) => ({ t, kind: 'ai' })), ...sgRef.map((t) => ({ t, kind: 'cp' }))] });
  return out;
}

// ★ trial824(12/25 本部「計画書の残っているところを すべて試験版に」): 運動器機能向上計画書・個別サービス計画書(運動器)の欄への案。読み取った結果は同じものを使う
//   長期目標・短期目標(1 か月目)= 案の文から選ぶ(空の欄はチェック)・意向と留意事項は 個別サービス計画書の形(kobetsu)のときだけ(運動器機能向上計画書の紙には無い欄)
//   短期目標は 欄の名前 m0shortGoal で返す(当てはめるときに 1 か月目の短期目標へ)
export function cpProposalsUk(result, cur, o = {}) {
  const r = cpNormalize(result); const e = cur || {}; const caps = o.caps || {};
  const lenOf = o.lenOf || ((t) => String(t || '').length);
  const out = [];
  const add = (key, label, src, ref, next, c0, extra = {}) => {
    const c = str(c0); const n = str(next);
    const opts = (extra.options || []).filter((x, i, a) => x.t && a.findIndex((y) => y.t === x.t) === i);
    if (!n && !opts.length) return;
    const cap = capOf(caps, key, 0);
    out.push({ key, label, src, ref: str(ref), cur: c, next: n, options: opts.length ? opts : null, cap, over: cap > 0 && lenOf(n) > cap, same: c === n, pick: extra.pick !== undefined ? extra.pick : (!c && !!n) });
  };
  const rows = r.dayRows;
  const lgRef = [...new Set(rows.map((x) => x.longGoal).filter(Boolean))]; const sgRef = [...new Set(rows.map((x) => x.shortGoal).filter(Boolean))];
  if (r.draft.longGoalOptions.length || lgRef.length) add('longGoal', '長期目標', '第2表 長期目標（参考）', lgRef.join(' ／ '), r.draft.longGoalOptions[0] || lgRef[0] || '', e.longGoal, { options: [...r.draft.longGoalOptions.map((t) => ({ t, kind: 'ai' })), ...lgRef.map((t) => ({ t, kind: 'cp' }))] });
  const m0 = (Array.isArray(e.months) && e.months[0]) || {};
  if (r.draft.shortGoalOptions.length || sgRef.length) add('m0shortGoal', `短期目標（${str(m0.month) || '1 か月目'}）`, '第2表 短期目標（参考）', sgRef.join(' ／ '), r.draft.shortGoalOptions[0] || sgRef[0] || '', m0.shortGoal, { options: [...r.draft.shortGoalOptions.map((t) => ({ t, kind: 'ai' })), ...sgRef.map((t) => ({ t, kind: 'cp' }))] });
  if (o.kobetsu) {
    const j = (a, b) => [a && `本人：${a}`, b && `家族：${b}`].filter(Boolean).join('　');
    const ai = j(r.draft.honninKibou, r.draft.kazokuKibou); const cp = j(r.honninIkou, r.kazokuIkou);
    add('ikou', '本人・家族の意向', '第1表 本人・家族の意向', cp, ai || cp, e.ikou, { options: [{ t: ai, kind: 'ai' }, { t: cp, kind: 'cp' }] });
    const ry = r.draft.ryuiten; const ryCur = str(e.ryui);
    if (ry && !ryCur.includes(ry)) add('ryui', '留意事項', '第1表 総合的な援助の方針・認定審査会の意見', [r.hoshin, r.shinsakaiIken].filter(Boolean).join(' ／ '), ryCur ? `${ryCur.replace(/[。、\s]+$/, '')}。${ry}` : ry, ryCur, { pick: true });
  }
  return out;
}
// 運動器の案の当てはめ: m0shortGoal は 1 か月目の短期目標へ(ほかは欄の名前のまま)
export function cpApplyUk(cur, picks) {
  const e = cur || {}; const patch = {};
  (picks || []).forEach((p) => {
    if (!p || !p.key) return;
    if (p.key === 'm0shortGoal') { const ms = (Array.isArray(e.months) ? e.months : []).map((x) => ({ ...x })); if (!ms.length) return; ms[0] = { ...ms[0], shortGoal: str(p.next) }; patch.months = ms; }
    else patch[p.key] = str(p.next);
  });
  return patch;
}

// ★ trial761(12/15 本部「ケアプランが変わって、同じ日付・同じ名前で書類を置き換えたら、もう一度読み取れるように」):
//   読み取りは中身の指紋で見分けるので、置き換えた書類は自動でもう一度読む。そのうえで一覧が紛らわしくならないよう
//   ・元の書類(個人ファイル)が外されている控え = 置き換え前かもしれない印(stale)
//   ・読み取ったあとに個人ファイルに入ったケアプランの書類 = 「新しいケアプランがあります」(newer)
//   pfFiles = 今の個人ファイルのケアプランの書類([{ id, uploadedAt }])
export function cpReadStatus(reads, pfFiles) {
  const ids = new Set(arr(pfFiles).map((f) => str(f && f.id)).filter(Boolean));
  const stale = new Set();
  arr(reads).forEach((r) => { const pf = arr(r && r.files).map((f) => f.pfId).filter(Boolean); if (pf.length && !pf.some((x) => ids.has(x))) stale.add(r.key); });
  const used = new Set(arr(reads).flatMap((r) => arr(r && r.files).map((f) => f.pfId).filter(Boolean)));
  const lastAt = arr(reads).reduce((m, r) => Math.max(m, Number(r && r.at) || 0), 0);
  const newer = arr(pfFiles).filter((f) => f && f.id && !used.has(f.id) && lastAt > 0 && (Date.parse(f.uploadedAt || '') || 0) > lastAt)
    .sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || '')));
  return { stale, newer };
}
