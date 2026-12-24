import { describe, it, expect } from 'vitest';
import { kiBuildRequest, kiParseResponse, kiNormalize, kiToRecord, kiWarnings, KI_SCHEMA, kiSystemPrompt } from './kkImport.js';

const AI = {
  isPlan: 'yes', docTitle: '個別機能訓練計画書', readable: 'good', careLevel: '要介護1',
  createdDate: '2026-06-15', prevDate: '2025-12-10', firstDate: 'R7.6.1', author: '見本 指導', authorJob: '看護職員',
  jiritsuBody: 'A1', jiritsuDementia: 'IIa',
  honninKibou: '歩いて買い物に行きたい', kazokuKibou: '', shakaiSanka: '', kyotakuKankyo: '段差あり', byomei: '変形性膝関節症',
  hasshoDate: '2024-03-01', nyuinDate: '', taiinDate: '', chiryoKeika: '', gappei: '高血圧', ryuiPoint: '血圧に注意',
  longKinou: '膝の痛みが減る', longKatsudo: '', longSanka: '', longAchieve: '一部',
  shortKinou: '立ち上がりが楽になる', shortKatsudo: '', shortSanka: '', shortAchieve: '未達成',
  programs: [{ content: '下肢の筋力運動', point: '痛みのない範囲で', freqWeek: '週2回', time: '20分', person: '' }, { content: '', point: '', freqWeek: '', time: '', person: '' }],
  jikangaiJisshi: '', tokki: '', henka: '', kadai: '', setsumeiDate: '2026-06-20', setsumeisha: '見本 相談', unsure: [{ field: '短期目標の達成度', reason: '印が 2 つにかかっている' }],
};
const toJp = (iso) => `和${iso}`;

describe('前の個別機能訓練計画書の取り込み', () => {
  it('送る内容: ケアプランと同じ通り道・決まった形・利用者の名前を添える', () => {
    const b = kiBuildRequest({ files: [{ kind: 'text', data: '1行: A=作成日', name: '計画書.xlsx' }, { kind: 'pdf', data: 'AAA' }], patientName: '見本 一郎', careLevel: '要介護1' });
    expect(b.kind).toBe('careplan'); expect(b.use).toBe('planimport');
    expect(b.messages[0].content[0].source.media_type).toBe('text/plain');
    expect(b.messages[0].content[1].source.media_type).toBe('application/pdf');
    expect(b.messages[0].content[2].text).toMatch(/見本 一郎/);
    expect(b.output_config.format.schema).toBe(KI_SCHEMA);
    expect(kiSystemPrompt()).toMatch(/個別機能訓練計画書/); expect(kiSystemPrompt()).toMatch(/そのまま写す/);
  });
  it('形を整える: 日付は YYYY-MM-DD だけ・自立度の書きゆれ・達成度は決まった言葉だけ・頻度は数字・空の行は外す', () => {
    const r = kiNormalize(AI);
    expect(r.firstDate).toBe(''); expect(r.hasshoDate).toBe('2024-03-01');
    expect(r.jiritsuBody).toBe('A1'); expect(r.jiritsuDementia).toBe('Ⅱa');
    expect(kiNormalize({ jiritsuDementia: 'I' }).jiritsuDementia).toBe('Ⅰ'); expect(kiNormalize({ jiritsuDementia: 'IIIb' }).jiritsuDementia).toBe('Ⅲb'); expect(kiNormalize({ jiritsuDementia: 'Ⅳ' }).jiritsuDementia).toBe('Ⅳ');
    expect(kiNormalize({ jiritsuBody: 'ｊ２' }).jiritsuBody).toBe('J2'); expect(kiNormalize({ jiritsuBody: 'X9' }).jiritsuBody).toBe('');
    expect(r.shortAchieve).toBe(''); expect(r.longAchieve).toBe('一部');
    expect(r.programs.length).toBe(1); expect(r.programs[0].freqWeek).toBe('2');
  });
  it('計画書 1 件にする: 書かれた欄だけ上書き・日付は和暦・並びは作成日・確かめるまで完成にしない印', () => {
    const base = { id: 'kk_1', patientId: 3, createdAt: 999, createdDate: '今日', kazokuKibou: '既定', programs: [{ content: '' }], author: '' };
    const { rec, keys, evaluated } = kiToRecord(AI, base, { toJp, now: 5, files: ['計画書.xlsx'], model: 'm' });
    expect(rec.id).toBe('kk_1'); expect(rec.createdDate).toBe('和2026-06-15'); expect(rec.kazokuKibou).toBe('既定');
    expect(rec.jiritsuDementia).toBe('Ⅱa'); expect(rec.longAchieve).toBe('一部'); expect(rec.gappei).toBe('高血圧');
    expect(rec.programs).toEqual([{ content: '下肢の筋力運動', point: '痛みのない範囲で', freqWeek: '2', time: '20分', person: '機能訓練指導員' }]);
    expect(rec.createdAt).toBe(Date.parse('2026-06-15T09:00:00+09:00'));
    expect(rec.draft).toBe(false); expect(rec.imported).toMatchObject({ at: 5, files: ['計画書.xlsx'], docTitle: '個別機能訓練計画書' });
    expect(rec.aiDraft).toMatchObject({ checked: null, kind: 'import' }); expect(keys).toContain('programs.0'); expect(keys).toContain('jiritsuBody'); expect(keys).not.toContain('kazokuKibou');
    expect(evaluated).toBe(true);
    expect(kiToRecord({ ...AI, longAchieve: '' }, base, { toJp }).evaluated).toBe(false);
  });
  it('返事の読み取りと知らせ', () => {
    expect(kiParseResponse({ stop_reason: 'max_tokens', content: [] }).ok).toBe(false);
    const ok = kiParseResponse({ content: [{ type: 'text', text: JSON.stringify(AI) }], usage: { input_tokens: 3, output_tokens: 4 }, model: 'mm' });
    expect(ok.ok).toBe(true); expect(ok.result.author).toBe('見本 指導'); expect(ok.model).toBe('mm');
    expect(kiParseResponse({ content: [{ type: 'text', text: '{' }] }).ok).toBe(false);
    const w = kiWarnings({ ...AI, isPlan: 'no', docTitle: '通所介護計画書' }, { today: '2026-06-01', existingDates: ['2026-06-15'] }).map(x => x.k);
    expect(w).toEqual(['notplan', 'future', 'dup']);
    expect(kiWarnings({ ...AI, createdDate: '' }).map(x => x.k)).toEqual(['nodate']);
  });
});
