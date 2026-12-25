import { describe, it, expect } from 'vitest';
import { kkSuggest, ksSkNeeds, ksKyFlags } from './kkSuggest.js';
const P = {
  goalKinou: ['下肢筋力の維持・向上', '体幹の安定性の向上', 'バランス能力の向上', '持久力の維持・向上', '嚥下・口腔の機能を保つ'],
  goalKatsudo: ['見守りで屋内を安全に歩行できる', '手すりを使って階段の昇り降りができる', 'トイレ動作を自分でできる', '杖を使って屋外を安全に歩ける'],
  goalSanka: ['近所のコンビニへ買い物に行ける', '家族と外食に出かけられる', '畑・庭の手入れを続けられる'],
  progContent: ['下肢筋力訓練（椅子からの立ち座り）', '歩行訓練（平行棒・屋内）', '屋外歩行訓練', '階段昇降訓練', 'バランス訓練（片足立ち・踏み台）'],
  ryui: ['転倒に注意し見守りの下で行う', '中腰・前かがみの姿勢は避ける', '水分補給をこまめに行う'],
};
describe('kkSuggest(チェックシートから定型文の候補)', () => {
  it('介助のいる項目と してみたい から 合う定型文を選ぶ', () => {
    const sk = { adl: { 歩行: '見守り', 食事: '自立' }, iadl: { 買い物: '一部介助' }, shinshin: { 嚥下障害: 'なし' } };
    const ky = { items: { 買い物: { shitemitai: true }, '庭いじり・園芸': { shiteiru: true } } };
    const s = kkSuggest({ sk, ky, presets: P });
    expect(s.any).toBe(true);
    expect(s.goalSanka[0]).toBe('近所のコンビニへ買い物に行ける');
    expect(s.goalSanka).toContain('畑・庭の手入れを続けられる');
    expect(s.goalKatsudo).toContain('杖を使って屋外を安全に歩ける');
    expect(s.progContent).toContain('屋外歩行訓練');
    expect(s.ryui).toContain('転倒に注意し見守りの下で行う');
    expect(s.goalKinou).not.toContain('嚥下・口腔の機能を保つ'); // なし は数えない
    expect(s.why.join('|')).toMatch(/歩行（見守り）/); expect(s.why.join('|')).toMatch(/してみたい）: 買い物/);
  });
  it('チェックシートがないときは 候補なし', () => {
    const s = kkSuggest({ presets: P }); expect(s.any).toBe(false); expect(s.why).toEqual([]);
  });
  it('定型文に合う文がなければ出さない(定型文は本部が直せる)', () => {
    const s = kkSuggest({ sk: { adl: { 歩行: '見守り' } }, presets: { goalKatsudo: ['テレビを見る'] } });
    expect(s.goalKatsudo).toEqual([]);
  });
  it('項目の取り出し', () => {
    expect(ksSkNeeds({ kikyo: { 立ち上がり: '一部介助' }, shinshin: { 麻痺: 'あり', 関節痛: 'なし' } })).toEqual([['立ち上がり', '一部介助'], ['麻痺', 'あり']]);
    expect(ksKyFlags({ items: { 散歩: { shitemitai: true } }, custom: [{ name: 'カラオケ大会', shitemitai: true }] }, 'shitemitai')).toEqual(['散歩', 'カラオケ大会']);
  });
});
