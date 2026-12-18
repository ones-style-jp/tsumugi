import { describe, it, expect } from 'vitest';
import { piBuildRequest, piParseResponse, piNormalize, piToRecord, piWarnings, PI_SCHEMA, piSystemPrompt } from './planImport.js';

const AI = {
  isPlan: 'yes', docTitle: '通所介護計画書', readable: 'good', planType: 'kaigo', careLevel: '要介護２',
  createdDate: '2026-06-15', prevDate: '2025-12-10', firstDate: '2025-06-01', author: '見本 相談', authorJob: '生活相談員', cpOffice: '見本居宅', cpAuthor: '見本 ケア',
  ninteiFrom: '2026-04-01', ninteiTo: 'R9.3.31', honninKibou: '歩いて買い物に行きたい', kazokuKibou: '', keii: '見本の経緯', shakaiSanka: '', kyotakuKankyo: '', kenkoJotai: '高血圧', iryoRisk: '血圧に注意',
  longGoal: '転ばずに自宅の中を安全に歩ける\n杖で近所まで歩ける', longSetDate: '2026-06-15', longDueDate: '2026-12-31', longAchieve: '一部',
  shortGoal: '椅子から手を使わずに立ち上がれる', shortSetDate: '2026-06-15', shortDueDate: '2026-09-30', shortAchieve: '未達成',
  services: [{ content: '下肢の筋力運動', from: '2026-06-15', to: '2026-12-31', jisshi: '実施', tassei: '一部', effect: '立ち上がりが楽に' }, { content: '口腔体操', from: '', to: '', jisshi: '', tassei: '', effect: '' }, { content: '', from: '', to: '', jisshi: '', tassei: '', effect: '' }],
  tokki: '', soukatsu: '', saihyokaDate: '', setsumeiDate: '2026-06-20', setsumeisha: '見本 相談', unsure: [{ field: '短期目標の達成度', reason: '印が 2 つにかかっている' }],
};
const toJp = (iso) => `和${iso}`;

describe('前の計画書の取り込み', () => {
  it('送る内容: Excel の文は text の資料・PDF/写真はそのまま・ケアプランと同じ通り道・決まった形', () => {
    const b = piBuildRequest({ files: [{ kind: 'text', data: '1行: A=作成日', name: '計画書.xlsx' }, { kind: 'pdf', data: 'AAA' }, { kind: 'image', data: 'BBB' }], patientName: '見本 一郎', careLevel: '要介護2' });
    expect(b.kind).toBe('careplan');
    expect(b.messages[0].content[0]).toEqual({ type: 'document', source: { type: 'text', media_type: 'text/plain', data: '1行: A=作成日' }, title: '計画書.xlsx' });
    expect(b.messages[0].content[1].source.media_type).toBe('application/pdf');
    expect(b.messages[0].content[2].type).toBe('image');
    expect(b.messages[0].content[3].text).toMatch(/見本 一郎/);
    expect(b.output_config.format.schema).toBe(PI_SCHEMA);
    expect(piSystemPrompt()).toMatch(/そのまま写す/); expect(piSystemPrompt()).not.toMatch(/spl/);
  });
  it('形を整える: 日付は YYYY-MM-DD だけ・評価は決まった言葉だけ・空の行は外す', () => {
    const r = piNormalize(AI);
    expect(r.ninteiTo).toBe(''); expect(r.ninteiFrom).toBe('2026-04-01');
    expect(r.shortAchieve).toBe(''); expect(r.longAchieve).toBe('一部');
    expect(r.services.length).toBe(2);
  });
  it('計画書 1 件にする: 書かれた欄だけ上書き・日付は和暦・評価も入る・並びは作成日・確かめるまで完成にしない印', () => {
    const base = { id: 'tk_1', patientId: 3, createdAt: 999, createdDate: '今日', kazokuKibou: '既定', services: [], planType: 'kaigo', author: '' };
    const { rec, keys, evaluated } = piToRecord(AI, base, { toJp, now: 5, files: ['計画書.xlsx'], model: 'm' });
    expect(rec.id).toBe('tk_1'); expect(rec.createdDate).toBe('和2026-06-15'); expect(rec.kazokuKibou).toBe('既定');
    expect(rec.longGoal).toBe('転ばずに自宅の中を安全に歩ける\n杖で近所まで歩ける'); expect(rec.longAchieve).toBe('一部');
    expect(rec.services.length).toBe(5); expect(rec.services[0]).toEqual({ from: '和2026-06-15', to: '和2026-12-31', content: '下肢の筋力運動', jisshi: '実施', tassei: '一部', effect: '立ち上がりが楽に' });
    expect(rec.createdAt).toBe(Date.parse('2026-06-15T09:00:00+09:00'));
    expect(rec.draft).toBe(false); expect(rec.imported).toMatchObject({ at: 5, files: ['計画書.xlsx'], docTitle: '通所介護計画書' });
    expect(rec.aiDraft).toMatchObject({ checked: null, kind: 'import' }); expect(keys).toContain('services.1'); expect(keys).toContain('createdDate');
    expect(evaluated).toBe(true);
  });
  it('評価が無い計画書は evaluated=false', () => {
    const { evaluated } = piToRecord({ ...AI, longAchieve: '', services: [{ content: '運動', jisshi: '', tassei: '', effect: '' }] }, {}, { toJp });
    expect(evaluated).toBe(false);
  });
  it('知らせ: 計画書でない・作成日なし・同じ作成日・介護度の違い', () => {
    const w = (x, p) => piWarnings({ ...AI, ...x }, p).map((y) => y.k);
    expect(w({ isPlan: 'no' })).toContain('notplan');
    expect(w({ createdDate: '' })).toContain('nodate');
    expect(w({}, { existingDates: ['2026-06-15'] })).toContain('dup');
    expect(w({}, { careLevel: '要介護2' })).not.toContain('level');
    expect(w({}, { careLevel: '要介護3' })).toContain('level');
    expect(w({}, { today: '2026-01-01' })).toContain('future');
  });
  it('返事の読み取り: 断り・途中で切れた・壊れた JSON', () => {
    expect(piParseResponse({ stop_reason: 'refusal' }).ok).toBe(false);
    expect(piParseResponse({ stop_reason: 'max_tokens' }).error).toMatch(/途中で切れ/);
    expect(piParseResponse({ content: [{ type: 'text', text: '{' }] }).ok).toBe(false);
    const ok = piParseResponse({ content: [{ type: 'text', text: JSON.stringify(AI) }], usage: { input_tokens: 10, output_tokens: 2 }, model: 'x' });
    expect(ok.ok).toBe(true); expect(ok.result.createdDate).toBe('2026-06-15'); expect(ok.usage).toEqual({ input: 10, output: 2 });
  });
});
