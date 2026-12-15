import { describe, it, expect } from 'vitest';
import { CP_SCHEMA, CP_MODEL, cpBuildRequest, cpParseResponse, cpNormalize, cpProposals, cpApply, cpWarnings, cpKeep, cpDiffKeep } from './carePlanAi.js';

const SAMPLE = {
  tables: ['第1表', '第2表', '第3表'], readable: 'good', planDate: '2026-12-01', careLevel: '要介護2', ninteiFrom: '2026-06-01', ninteiTo: '2027-05-31',
  honninIkou: '自分の足で買い物に行きたい。', kazokuIkou: '転ばずに過ごしてほしい。', hoshin: '下肢の力を保ち、転倒を防ぐ。緊急時は長女に連絡。', shinsakaiIken: '',
  dayRows: [{ needs: '歩行が不安定', longGoal: '近所のスーパーまで歩いて行ける', longFrom: '2026-12-01', longTo: '2027-05-31', shortGoal: '杖で 100m 歩ける', shortFrom: '2026-12-01', shortTo: '2027-02-28', serviceContent: '機能訓練・入浴', serviceType: '地域密着型通所介護', provider: '見本デイ', frequency: '週2回', periodFrom: '2026-12-01', periodTo: '2027-05-31' }],
  otherServices: ['福祉用具貸与（見本用具）'], weekly: { days: ['月', '木'], timeFrom: '09:00', timeTo: '12:15' },
  draft: { honninKibou: '自分の足で買い物に行きたい。', kazokuKibou: '転ばずに過ごしてほしい。', longGoalOptions: ['デイで歩く練習を続け、屋外を杖で安定して歩ける', '下肢の運動を続け、買い物に行ける力を保つ'], shortGoalOptions: ['歩行練習で杖を使い 100m を休まず歩ける'],
    services: [{ content: '下肢の筋力運動と歩行練習', from: '2026-12-01', to: '2027-05-31' }, { content: '見守りでの入浴', from: '2026-12-01', to: '2027-05-31' }], ryuiten: '持病があり体調が不安定。転倒に注意。' },
  unsure: [],
};
const toJp = (iso) => { const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/); return `令和${Number(m[1]) - 2018}年${Number(m[2])}月${Number(m[3])}日`; };
const CAPS = { honninKibou: { c: 39, l: 2 }, kazokuKibou: { c: 39, l: 2 }, longGoal: { c: 52, l: 1 }, shortGoal: { c: 52, l: 1 }, svcContent: { c: 31, l: 1 }, iryoRisk: { c: 39, l: 2 } };

describe('carePlanAi 送る内容', () => {
  it('どの入れ物にも additionalProperties:false と required がある(決まった形の返事の条件)', () => {
    const walk = (s) => { if (s.type === 'object') { expect(s.additionalProperties).toBe(false); expect(s.required.sort()).toEqual(Object.keys(s.properties).sort()); Object.values(s.properties).forEach(walk); } if (s.type === 'array') walk(s.items); };
    walk(CP_SCHEMA);
  });
  it('PDF は document・写真は image で文の前に置く。事業所名と字数の上限が入る', () => {
    const rq = cpBuildRequest({ files: [{ kind: 'pdf', data: 'AAAA' }, { kind: 'image', mediaType: 'image/jpeg', data: 'BBBB' }], facilityName: '見本デイ', planType: 'kaigo', careLevel: '要介護2', caps: CAPS });
    expect(rq.kind).toBe('careplan'); expect(rq.model).toBe(CP_MODEL);
    const c = rq.messages[0].content; expect(c.map((x) => x.type)).toEqual(['document', 'image', 'text']);
    expect(c[0].source).toEqual({ type: 'base64', media_type: 'application/pdf', data: 'AAAA' });
    expect(c[2].text).toMatch(/この事業所: 見本デイ/); expect(c[2].text).toMatch(/honninKibou 78 字/); expect(c[2].text).toMatch(/content 31 字/);
    expect(rq.output_config.format.type).toBe('json_schema'); expect(rq.thinking).toBeUndefined(); expect(rq.temperature).toBeUndefined();
  });
});

describe('carePlanAi 返事の読み取り', () => {
  it('文のかたまりから JSON を読む・使った量も返す', () => {
    const p = cpParseResponse({ stop_reason: 'end_turn', model: 'claude-opus-5-5', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(SAMPLE) }], usage: { input_tokens: 9000, output_tokens: 1500 } });
    expect(p.ok).toBe(true); expect(p.result.dayRows[0].longGoal).toBe('近所のスーパーまで歩いて行ける'); expect(p.usage).toEqual({ input: 9000, output: 1500 });
  });
  it('断られた・途中で切れた・空・JSON でない は理由つきで失敗', () => {
    expect(cpParseResponse({ stop_reason: 'refusal', content: [] }).ok).toBe(false);
    expect(cpParseResponse({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{' }] }).error).toMatch(/途中で切れ/);
    expect(cpParseResponse({ stop_reason: 'end_turn', content: [] }).ok).toBe(false);
    expect(cpParseResponse({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'こんにちは' }] }).ok).toBe(false);
    expect(cpParseResponse({ error: { message: 'だめ' } }).error).toBe('だめ');
    expect(cpParseResponse(null).ok).toBe(false);
  });
  it('欠けた返事でも形をそろえる', () => {
    const n = cpNormalize({ draft: { services: [{ content: '' }, { content: 'あ' }] }, weekly: { days: ['月', '祝'] } });
    expect(n.dayRows).toEqual([]); expect(n.draft.services).toEqual([{ content: 'あ', from: '', to: '' }]); expect(n.weekly.days).toEqual(['月']); expect(n.readable).toBe('partial');
  });
});

describe('carePlanAi 計画書への当てはめ', () => {
  it('空の欄は初めからチェック・入力済みで違う欄はチェックなし', () => {
    const cur = { honninKibou: '', kazokuKibou: '前から入っていた文', longGoal: '', services: [{ content: '', from: '', to: '' }, { content: '前からの内容', from: '', to: '' }] };
    const ps = cpProposals(SAMPLE, cur, { caps: CAPS, toJp });
    const by = Object.fromEntries(ps.map((p) => [p.key, p]));
    expect(by.honninKibou.pick).toBe(true); expect(by.kazokuKibou.pick).toBe(false); expect(by.kazokuKibou.cur).toBe('前から入っていた文');
    expect(by.longGoal.options.map((o) => o.kind)).toEqual(['ai', 'ai', 'cp']); expect(by.longGoal.ref).toBe('近所のスーパーまで歩いて行ける');
    expect(by.longSetDate.next).toBe('令和8年12月1日'); expect(by.shortDueDate.next).toBe('令和9年2月28日');
    expect(by['services.0'].pick).toBe(true); expect(by['services.1'].pick).toBe(false); expect(by['services.0'].svc).toEqual({ i: 0, content: '下肢の筋力運動と歩行練習', from: '令和8年12月1日', to: '令和9年5月31日' });
    expect(by.tokki).toBeUndefined(); // 特記事項は職員が途中の変化を書く欄なので案を出さない(trial754)
    expect(by.iryoRisk.next).toBe('持病があり体調が不安定。転倒に注意。'); expect(by.iryoRisk.pick).toBe(true);
  });
  it('字数の上限を超える案には印が付く(切らない)', () => {
    const long = { ...SAMPLE, draft: { ...SAMPLE.draft, longGoalOptions: ['あ'.repeat(60)] } };
    const p = cpProposals(long, {}, { caps: CAPS, toJp }).find((x) => x.key === 'longGoal');
    expect(p.over).toBe(true); expect(p.next.length).toBe(60);
  });
  it('選んだものだけ書く・サービス内容はその段だけ(評価は残す)', () => {
    const cur = { honninKibou: 'A', kazokuKibou: 'B', services: [{ content: 'x', from: '', to: '', jisshi: '実施', tassei: '達成', effect: 'e' }] };
    const patch = cpApply(cur, [{ key: 'honninKibou', next: '新しい文' }, { key: 'services.0', svc: { content: '歩行練習', from: '令和8年12月1日', to: '' } }, { key: 'services.2', svc: { content: '入浴', from: '', to: '' } }]);
    expect(patch.honninKibou).toBe('新しい文'); expect(patch.kazokuKibou).toBeUndefined();
    expect(patch.services[0]).toEqual({ content: '歩行練習', from: '令和8年12月1日', to: '', jisshi: '実施', tassei: '達成', effect: 'e' });
    expect(patch.services[2].content).toBe('入浴'); expect(patch.services[1].content).toBe('');
    expect(cur.services[0].content).toBe('x');
  });
  it('何も選ばなければ何も変えない', () => { expect(cpApply({ a: 1 }, [])).toEqual({}); });
});

describe('carePlanAi 食い違いの知らせ', () => {
  it('介護度・曜日・認定期間を越える期間', () => {
    const w = cpWarnings(SAMPLE, { careLevel: '要介護１', days: ['月', '金'], ninteiTo: '2027-03-31' });
    expect(w.map((x) => x.k)).toEqual(['careLevel', 'days', 'over長期目標の期間', 'overサービスの期間']);
  });
  it('全角と半角の違いだけなら介護度は同じとみる・同じ曜日なら出さない', () => {
    expect(cpWarnings(SAMPLE, { careLevel: '要介護２', days: ['木', '月'] })).toEqual([]);
  });
  it('通所介護の行が無い・読みにくい', () => {
    const w = cpWarnings({ ...SAMPLE, dayRows: [], readable: 'poor' }, {});
    expect(w.map((x) => x.k)).toEqual(['norow', 'poor']);
  });
});

describe('carePlanAi 前回のケアプランとの違い', () => {
  it('変わった所だけ出る', () => {
    const a = cpKeep(SAMPLE, { at: 1, file: 'a.pdf' });
    const b = cpKeep({ ...SAMPLE, dayRows: [{ ...SAMPLE.dayRows[0], shortGoal: '杖で 200m 歩ける', frequency: '週3回' }], weekly: { days: ['月', '水', '木'], timeFrom: '09:00', timeTo: '12:15' } }, { at: 2 });
    const d = cpDiffKeep(a, b);
    expect(d.map((x) => x.label)).toEqual(['短期目標', '頻度', '曜日']);
    expect(d[2]).toEqual({ label: '曜日', before: '月・木', after: '月・水・木' });
    expect(cpDiffKeep(a, a)).toEqual([]); expect(cpDiffKeep(null, b)).toEqual([]);
  });
});

describe('carePlanAi 留意事項と特記事項(trial754)', () => {
  it('通所で気をつけることは留意事項の後ろに足す・同じ文があれば出さない', () => {
    const ps = cpProposals(SAMPLE, { iryoRisk: 'アレルギー：卵' }, { caps: CAPS, toJp });
    const ry = ps.find((x) => x.key === 'iryoRisk');
    expect(ry.next).toBe('アレルギー：卵\n持病があり体調が不安定。転倒に注意。'); expect(ry.pick).toBe(true); expect(ry.cur).toBe('アレルギー：卵');
    expect(cpProposals(SAMPLE, { iryoRisk: 'アレルギー：卵\n持病があり体調が不安定。転倒に注意。' }, { caps: CAPS, toJp }).find((x) => x.key === 'iryoRisk')).toBeUndefined();
    expect(ps.find((x) => x.key === 'tokki')).toBeUndefined();
  });
  it('決まりに 主治医・緊急時の連絡先を入れない と 特記事項は案を作らない が入る・上限は留意事項の字数', () => {
    const rq = cpBuildRequest({ files: [], facilityName: '見本デイ', planType: 'kaigo', caps: CAPS });
    expect(rq.system).toMatch(/主治医・医療機関・緊急時の連絡先.*入れない/); expect(rq.system).toMatch(/特記事項.*案は作らない/);
    expect(rq.messages[0].content.at(-1).text).toMatch(/ryuiten 78 字/);
    expect(CP_SCHEMA.properties.draft.properties.tokki).toBeUndefined(); expect(CP_SCHEMA.properties.draft.properties.ryuiten).toBeTruthy();
  });
});
