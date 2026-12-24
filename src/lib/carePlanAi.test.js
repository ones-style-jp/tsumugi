import { describe, it, expect } from 'vitest';
import { CP_SCHEMA, CP_MODEL, cpBuildRequest, cpParseResponse, cpNormalize, cpProposals, cpApply, cpWarnings, cpKeep, cpDiffKeep, CP_READ_KIND, cpReadId, cpReadPrefix, cpReadRecord, cpReadsOf, cpFindRead, cpReadLabel, cpProposalsKk, cpProposalsUk, cpApplyUk, cpReadStatus } from './carePlanAi.js';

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

describe('carePlanAi 読み取った結果の控え(trial760)', () => {
  const rec = cpReadRecord({ pid: 7, key: 'abc123', files: [{ name: 'ケアプラン.pdf', size: 1000, hash: 'h1', pfId: 'pf_1' }], result: SAMPLE, usage: { input: 9000, output: 1500 }, model: 'claude-sonnet-5-5', planType: 'kaigo', at: 1765000000000, by: '検査の端末' });
  it('置き場の 1 件の形(結果は整えて丸ごと・利用者番号は文字)', () => {
    expect(CP_READ_KIND).toBe('cpread');
    expect(rec.pid).toBe('7'); expect(rec.key).toBe('abc123'); expect(rec.files[0]).toEqual({ name: 'ケアプラン.pdf', size: 1000, hash: 'h1', pfId: 'pf_1' });
    expect(rec.result.dayRows.length).toBe(1); expect(rec.result.draft.services.length).toBe(2); expect(rec.usage).toEqual({ input: 9000, output: 1500 });
    expect(JSON.stringify(rec).length).toBeLessThan(20000);
  });
  it('名前: 利用者番号_鍵(200 字以内)・利用者ごとに前から絞れる', () => {
    expect(cpReadId(7, 'abc')).toBe('7_abc'); expect(cpReadId(7, 'x'.repeat(100)).length).toBeLessThanOrEqual(42);
    expect(cpReadId(7, 'abc').startsWith(cpReadPrefix(7))).toBe(true); expect(cpReadId(17, 'abc').startsWith(cpReadPrefix(7))).toBe(false);
  });
  it('置き場の行 → その方の控え(新しい順・消した印と他の方は外す)・同じ鍵を探す', () => {
    const older = { ...rec, key: 'old', at: 1 };
    const rows = [{ item_id: '7_old', data: older, rev: 1 }, { item_id: '7_abc123', data: rec, rev: 2 }, { item_id: '7_del', data: { ...rec, key: 'del' }, rev: 3, deleted_at: '2026-12-15' }, { item_id: '70_abc', data: { ...rec, pid: '70' }, rev: 1 }, { item_id: '7_empty', data: {}, rev: 1 }];
    const rs = cpReadsOf(rows, 7);
    expect(rs.map((x) => x.key)).toEqual(['abc123', 'old']); expect(rs[0].rev).toBe(2);
    expect(cpFindRead(rs, 'abc123').key).toBe('abc123'); expect(cpFindRead(rs, 'nai')).toBe(null); expect(cpFindRead(rs, '')).toBe(null);
    expect(cpReadsOf(null, 7)).toEqual([]);
  });
  it('一覧の説明: 読み取った日・ファイル名・ケアプランの作成日', () => {
    const t = cpReadLabel(rec, (iso) => `和暦${iso}`);
    expect(t).toContain('に読み取り'); expect(t).toContain('ケアプラン.pdf'); expect(t).toContain('和暦2026-12-01');
  });
});

describe('carePlanAi 個別機能訓練計画書への案(trial760)', () => {
  const caps = { honninKibou: { c: 22, l: 3 }, kazokuKibou: { c: 18, l: 3 }, ryuiPoint: { c: 54, l: 1 }, longKatsudo: { c: 33, l: 1, p: 4 }, shortKatsudo: { c: 36, l: 1, p: 4 } };
  it('本人・家族の希望(空の欄はチェック)・留意事項(後ろに足す)・目標は候補だけ(チェックなし)', () => {
    const ps = cpProposalsKk(SAMPLE, { honninKibou: '', kazokuKibou: '前の文', ryuiPoint: '血圧に注意' }, { caps });
    const by = Object.fromEntries(ps.map((x) => [x.key, x]));
    expect(Object.keys(by)).toEqual(['honninKibou', 'kazokuKibou', 'ryuiPoint', 'longKatsudo', 'shortKatsudo']);
    expect(by.honninKibou.pick).toBe(true); expect(by.kazokuKibou.pick).toBe(false);
    expect(by.honninKibou.options.length).toBe(1); // 案とケアプランの文が同じなら 1 つに
    expect(by.ryuiPoint.next).toBe('血圧に注意。持病があり体調が不安定。転倒に注意。'); expect(by.ryuiPoint.pick).toBe(true);
    expect(by.longKatsudo.pick).toBe(false); expect(by.longKatsudo.next).toBe('');
    expect(by.longKatsudo.options.map((o) => o.kind)).toEqual(['ai', 'ai', 'cp']);
    expect(by.shortKatsudo.options[0].t).toBe('歩行練習で杖を使い 100m を休まず歩ける');
  });
  it('留意事項がもう入っていれば案を出さない・当てはめは欄の名前のまま', () => {
    const ps = cpProposalsKk(SAMPLE, { ryuiPoint: '持病があり体調が不安定。転倒に注意。' }, { caps });
    expect(ps.some((x) => x.key === 'ryuiPoint')).toBe(false);
    expect(cpApply({}, [{ key: 'honninKibou', next: '買い物に行きたい' }, { key: 'longKatsudo', next: '屋外を杖で歩ける' }])).toEqual({ honninKibou: '買い物に行きたい', longKatsudo: '屋外を杖で歩ける' });
  });
  it('中身が空の結果なら案は無い', () => {
    expect(cpProposalsKk({}, {}, { caps })).toEqual([]);
  });
});

describe('carePlanAi 置き換えた書類(trial761)', () => {
  const r1 = { key: 'k1', at: Date.parse('2026-12-15T10:00:00+09:00'), files: [{ name: 'ケアプラン.pdf', pfId: 'pf_old' }] };
  const r2 = { key: 'k2', at: Date.parse('2026-12-15T11:00:00+09:00'), files: [{ name: 'スキャン.pdf', pfId: '' }] };
  it('元の書類が個人ファイルから外された控えに印・パソコンから読んだものは印なし', () => {
    const st = cpReadStatus([r1, r2], [{ id: 'pf_new', uploadedAt: '2026-12-15T03:00:00.000Z' }]);
    expect([...st.stale]).toEqual(['k1']);
  });
  it('読み取ったあとに入れたケアプランの書類を知らせる(読み取り済み・前に入れたものは出さない)', () => {
    const st = cpReadStatus([r1, r2], [{ id: 'pf_old', uploadedAt: '2026-12-15T00:30:00.000Z' }, { id: 'pf_new', uploadedAt: '2026-12-15T03:00:00.000Z' }, { id: 'pf_before', uploadedAt: '2026-12-14T00:00:00.000Z' }]);
    expect(st.newer.map((f) => f.id)).toEqual(['pf_new']); expect(st.stale.size).toBe(0);
    expect(cpReadStatus([], [{ id: 'x', uploadedAt: '2026-12-15T03:00:00.000Z' }]).newer).toEqual([]);
  });
  it('一覧の説明に読み取った時刻', () => { expect(cpReadLabel({ ...r1, at: new Date(2026, 11, 15, 10, 5).getTime() })).toMatch(/2026\/12\/15 10:05 に読み取り/); });
});

describe('carePlanAi 運動器機能向上計画書への案(trial824)', () => {
  const cur = { longGoal: '', ikou: '', ryui: '転倒に注意', months: [{ month: '1月', shortGoal: '' }, { month: '2月', shortGoal: 'x' }] };
  it('長期目標・短期目標(1 か月目): 案の文から選ぶ・空の欄はチェック・意向と留意事項は個別サービス計画書の形だけ', () => {
    const ps = cpProposalsUk(SAMPLE, cur, {});
    expect(ps.map((x) => x.key)).toEqual(['longGoal', 'm0shortGoal']);
    expect(ps[0].next).toBe('デイで歩く練習を続け、屋外を杖で安定して歩ける'); expect(ps[0].pick).toBe(true); expect(ps[0].options.map((o) => o.kind)).toEqual(['ai', 'ai', 'cp']);
    expect(ps[1].label).toBe('短期目標（1月）');
    const pk = cpProposalsUk(SAMPLE, cur, { kobetsu: true });
    expect(pk.map((x) => x.key)).toEqual(['longGoal', 'm0shortGoal', 'ikou', 'ryui']);
    expect(pk[2].next).toBe('本人：自分の足で買い物に行きたい。　家族：転ばずに過ごしてほしい。');
    expect(pk[3].next).toBe('転倒に注意。持病があり体調が不安定。転倒に注意。'); expect(pk[3].cur).toBe('転倒に注意');
  });
  it('当てはめ: 短期目標は 1 か月目へ・ほかの月はそのまま', () => {
    const p = cpApplyUk(cur, [{ key: 'm0shortGoal', next: '片足立ちが10秒できる' }, { key: 'longGoal', next: '買い物に行ける' }]);
    expect(p.longGoal).toBe('買い物に行ける'); expect(p.months[0]).toEqual({ month: '1月', shortGoal: '片足立ちが10秒できる' }); expect(p.months[1].shortGoal).toBe('x');
    expect(cpProposalsUk({}, cur, { kobetsu: true })).toEqual([]);
  });
});
