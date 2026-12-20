import { describe, it, expect } from 'vitest';
import { relKindOf, relKey, relCleanCards, relAggregate, relGroupByKind, relSearchHit, relCopyFor, relApplyEdit, relAttendeeLabel, REL_KINDS, relFindSame, relAddTo, relRemove } from './relParties.js';

const P = () => [
  { id: 1, name: '見本 一郎', relatedParties: [
    { name: '検査 花子', relation: '訪問介護', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '', cards: [{ id: 'c1', name: 'card.jpg', type: 'image/jpeg', storagePath: 'misc/rel/aaa.jpg' }] },
    { name: '', relation: '福祉用具', office: '見本福祉用具', phone: '03-0000-0002', fax: '03-0000-0003' },
  ] },
  { id: 2, name: '見本 二郎', relatedParties: [
    { name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '03-0000-0009', addedByFamilyAccountId: 'acc1', cards: [{ id: 'c1', storagePath: 'misc/rel/aaa.jpg' }, { id: 'c2', storagePath: 'misc/rel/bbb.jpg' }] },
    { name: '', relation: '', office: '', phone: '' },
  ] },
  { id: 3, name: '見本 三郎' },
];

describe('relKindOf', () => {
  it('種別の文字から組を決める', () => {
    expect(relKindOf('訪問介護').key).toBe('helper');
    expect(relKindOf('ヘルパー').key).toBe('helper');
    expect(relKindOf('デイケア（通所リハ）').key).toBe('daycare');
    expect(relKindOf('デイサービス').key).toBe('day');
    expect(relKindOf('訪問看護').key).toBe('kango');
    expect(relKindOf('訪問リハビリ').key).toBe('houreha');
    expect(relKindOf('福祉用具レンタル').key).toBe('yougu');
    expect(relKindOf('かかりつけ医').key).toBe('med');
    expect(relKindOf('民生委員').key).toBe('other');
    expect(relKindOf('').key).toBe('other');
  });
  it('選ぶボタンの文字は、自分の組に当たる', () => { REL_KINDS.forEach(k => expect(relKindOf(k.label).key).toBe(k.key)); });
});

describe('relCleanCards', () => {
  it('置き場所のあるものだけ・写真そのものは持たない', () => {
    const r = relCleanCards([{ id: 1, name: 'a', storagePath: 'misc/rel/a.jpg', data: 'data:xxx' }, { id: 2, data: 'data:yyy' }, null, { id: 3, storagePath: 'misc/rel/a.jpg' }]);
    expect(r).toHaveLength(1); expect(r[0].storagePath).toBe('misc/rel/a.jpg'); expect(r[0].data).toBeUndefined();
  });
  it('見本の画面(クラウドなし)では data を残せる', () => { expect(relCleanCards([{ id: 2, data: 'data:yyy' }], true)[0].data).toBe('data:yyy'); });
});

describe('relAggregate', () => {
  it('同じ関係者は 1 行・利用者を並べる・名刺は重ねない', () => {
    const a = relAggregate(P());
    expect(a).toHaveLength(2);
    const h = a.find(x => x.name === '検査 花子');
    expect(h.pids).toEqual([1, 2]); expect(h.cards.map(c => c.storagePath)).toEqual(['misc/rel/aaa.jpg', 'misc/rel/bbb.jpg']);
    expect(h.kind.key).toBe('helper'); expect(h.fax).toBe('03-0000-0009'); expect(h.mixed).toBe(true);
    const y = a.find(x => x.office === '見本福祉用具'); expect(y.name).toBe(''); expect(y.kind.key).toBe('yougu'); expect(y.mixed).toBe(false);
  });
  it('種別の順に並ぶ・組に分ける', () => { const g = relGroupByKind(relAggregate(P())); expect(g.map(x => x.kind.key)).toEqual(['helper', 'yougu']); });
  it('外す利用者', () => { expect(relAggregate(P(), { skip: p => p.id === 2 }).find(x => x.name === '検査 花子').pids).toEqual([1]); });
  it('さがす', () => { const a = relAggregate(P()); expect(a.filter(e => relSearchHit(e, '福祉')).length).toBe(1); expect(a.filter(e => relSearchHit(e, '0001')).length).toBe(1); expect(a.filter(e => relSearchHit(e, '')).length).toBe(2); });
});

describe('relCopyFor / relAttendeeLabel', () => {
  it('写し', () => { const c = relCopyFor(relAggregate(P())[0]); expect(c).toEqual({ name: '検査 花子', relation: '訪問介護', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '03-0000-0009', cards: [{ id: 'c1', name: 'card.jpg', type: 'image/jpeg', storagePath: 'misc/rel/aaa.jpg' }, { id: 'c2', storagePath: 'misc/rel/bbb.jpg' }] }); });
  it('名刺が無ければ cards を持たない', () => { expect('cards' in relCopyFor({ office: '見本' })).toBe(false); });
  it('出席者の言葉', () => { expect(relAttendeeLabel({ office: '見本ヘルパー', name: '検査 花子' })).toBe('見本ヘルパー 検査 花子様'); expect(relAttendeeLabel({ office: '見本福祉用具' })).toBe('見本福祉用具'); });
});

describe('relApplyEdit', () => {
  it('入っている利用者ぜんぶに反映・ほかの利用者は同じ物のまま・ほかの項目は残す', () => {
    const ps = P(); const key = relKey(ps[0].relatedParties[0]);
    const r = relApplyEdit(ps, key, { name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション', phone: '03-1111-2222', fax: '03-0000-0009', cards: [{ id: 'c2', storagePath: 'misc/rel/bbb.jpg' }] });
    expect(r.changed).toBe(2); expect(r.patients[2]).toBe(ps[2]);
    expect(r.patients[0].relatedParties[0].phone).toBe('03-1111-2222'); expect(r.patients[0].relatedParties[0].cards).toHaveLength(1);
    expect(r.patients[1].relatedParties[0].addedByFamilyAccountId).toBe('acc1');
    expect(r.patients[0].relatedParties[1]).toBe(ps[0].relatedParties[1]);
    expect(r.patients[1].relatedParties[1]).toBe(ps[1].relatedParties[1]); // 空の行はそのまま
  });
  it('変わらなければ同じ物を返す', () => { const ps = P(); const e = relAggregate(ps).find(x => x.office === '見本福祉用具'); const r = relApplyEdit(ps, e.key, { ...e }); expect(r.changed).toBe(0); expect(r.patients).toBe(ps); });
  it('名刺を全部外す', () => { const ps = P(); const r = relApplyEdit(ps, relKey(ps[0].relatedParties[0]), { name: '検査 花子', relation: '訪問介護', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '', cards: [] }); expect('cards' in r.patients[0].relatedParties[0]).toBe(false); });
  it('名前も事業所も空にはしない', () => { const ps = P(); expect(relApplyEdit(ps, relKey(ps[0].relatedParties[0]), { name: '', office: '' }).changed).toBe(0); });
  it('直した結果 同じ人が 2 行になったら 1 行に', () => {
    const ps = [{ id: 1, relatedParties: [{ name: '検査 花子', office: '見本A', phone: '1' }, { name: '検査 花子', office: '見本B', phone: '2' }] }];
    const r = relApplyEdit(ps, '検査 花子|見本B', { name: '検査 花子', office: '見本A', phone: '2' });
    expect(r.patients[0].relatedParties).toHaveLength(1);
    expect(r.patients[0].relatedParties[0].phone).toBe('2'); // 直した行が残る
  });
});

// ★ 2026-12-10 trial716
describe('relFindSame 同じ方かもしれない関係者', () => {
  const pts = [
    { id: 1, relatedParties: [{ name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '' }] },
    { id: 2, relatedParties: [{ name: '検査 次郎', relation: '福祉用具', office: '見本福祉用具', phone: '', fax: '' }] },
  ];
  const all = relAggregate(pts);
  it('名前が同じなら知らせる(空白のあり・なし、全角の空白は見ない)', () => {
    expect(relFindSame(all, { name: '検査花子' }).map(e => e.name)).toEqual(['検査 花子']);
    expect(relFindSame(all, { name: '検査　花子', office: '別の事業所' }).length).toBe(1);
  });
  it('名前がちがえば知らせない', () => { expect(relFindSame(all, { name: '検査 三郎', office: '見本ヘルパーステーション' })).toEqual([]); });
  it('名前が空で事業所だけなら、その事業所の方', () => { expect(relFindSame(all, { name: '', office: '見本福祉用具' }).map(e => e.name)).toEqual(['検査 次郎']); });
  it('中身がまったく同じなら知らせない(もう そろっている)', () => {
    expect(relFindSame(all, { name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '' })).toEqual([]);
  });
  it('何も入っていなければ空', () => { expect(relFindSame(all, { name: '', office: '' })).toEqual([]); expect(relFindSame(null, null)).toEqual([]); });
});
describe('relAddTo 一覧から新しく登録', () => {
  const pts = [{ id: 1, name: 'A' }, { id: 2, name: 'B', relatedParties: [{ name: '検査 花子', office: '見本ヘルパーステーション' }] }, { id: 3, name: 'C' }];
  const e = { name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '', cards: [{ id: 'c1', storagePath: 'misc/rel/x.jpg' }], isNew: true, pids: [1, 2] };
  it('選んだ利用者にだけ足す・もう入っている利用者はそのまま・ほかの利用者は同じ物', () => {
    const r = relAddTo(pts, [1, 2], e);
    expect(r.changed).toBe(1);
    expect(r.patients[0].relatedParties).toEqual([{ name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション', phone: '03-0000-0001', fax: '', cards: [{ id: 'c1', storagePath: 'misc/rel/x.jpg' }] }]);
    expect(r.patients[1]).toBe(pts[1]); expect(r.patients[2]).toBe(pts[2]);
  });
  it('名前も事業所も無ければ何もしない', () => { const r = relAddTo(pts, [1], { name: '', office: '' }); expect(r.changed).toBe(0); expect(r.patients).toBe(pts); });
  it('だれも変わらなければ元の並びを返す', () => { const r = relAddTo(pts, [2], e); expect(r.changed).toBe(0); expect(r.patients).toBe(pts); });
});
describe('relRemove 一覧から外す', () => {
  const pts = [{ id: 1, relatedParties: [{ name: '検査 花子', office: 'A' }, { name: '検査 次郎', office: 'B' }] }, { id: 2, relatedParties: [{ name: '検査 花子', office: 'A' }] }, { id: 3, relatedParties: [{ name: '検査 花子', office: 'べつ' }] }, { id: 4 }];
  it('名前と事業所が同じ方だけを、入っている利用者ぜんぶから外す', () => {
    const r = relRemove(pts, '検査 花子|A');
    expect(r.changed).toBe(2);
    expect(r.patients[0].relatedParties).toEqual([{ name: '検査 次郎', office: 'B' }]); expect(r.patients[1].relatedParties).toEqual([]);
    expect(r.patients[2]).toBe(pts[2]); expect(r.patients[3]).toBe(pts[3]);
  });
  it('当てはまる方がいなければ元の並び', () => { const r = relRemove(pts, 'いない|X'); expect(r.changed).toBe(0); expect(r.patients).toBe(pts); });
});
describe('relFindSame の prefix(名前を打っているあいだの候補)', () => {
  const pts = [
    { id: 1, endDate: '2026-01-31', relatedParties: [{ name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション', phone: '03-0000-0001' }] },
    { id: 2, relatedParties: [{ name: '検査 花代', office: '見本デイ' }, { name: '見本 太郎', office: '見本福祉用具' }] },
  ];
  const all = relAggregate(pts);
  it('姓だけ打っても、その姓で始まる方が候補に出る(利用が終わった利用者に入っていた方も)', () => { expect(relFindSame(all, { name: '検査' }, { prefix: true }).map(e => e.name).sort()).toEqual(['検査 花代', '検査 花子']); });
  it('prefix なしでは、同じ名前のときだけ', () => { expect(relFindSame(all, { name: '検査' })).toEqual([]); });
  it('同じ名前の方が先に並ぶ', () => { const p2 = [...pts, { id: 3, relatedParties: [{ name: '検査 花', office: 'X' }] }]; expect(relFindSame(relAggregate(p2), { name: '検査花' }, { prefix: true })[0].name).toBe('検査 花'); });
});

// ★ 2026-12-20 trial785(本部「すべての名前は 漢字とふりがなで枠を分けて」): その他関係者の ふりがな
describe('その他関係者の ふりがな', () => {
  const PK = () => [
    { id: 1, relatedParties: [{ name: '検査 花子', office: '見本ヘルパー', relation: '訪問介護', phone: '', fax: '' }] },
    { id: 2, relatedParties: [{ name: '検査 花子', office: '見本ヘルパー', relation: '訪問介護', phone: '', fax: '', kana: 'ケンサ ハナコ', memo: '残す' }] },
    { id: 3, relatedParties: [{ name: '検査 次郎', office: '見本用具', relation: '福祉用具' }] },
  ];
  it('一覧は 空でない最初の ふりがなを採る', () => { const a = relAggregate(PK()); expect(a.find(e => e.name === '検査 花子').kana).toBe('ケンサ ハナコ'); expect(a.find(e => e.name === '検査 次郎').kana).toBe(''); });
  it('ふりがなでも探せる(ひらがなで打っても・空白なしでも)', () => { const e = relAggregate(PK()).find(x => x.name === '検査 花子'); expect(relSearchHit(e, 'けんさ')).toBe(true); expect(relSearchHit(e, 'ケンサハナ')).toBe(true); expect(relSearchHit(e, 'やまだ')).toBe(false); expect(relSearchHit(relAggregate(PK()).find(x => x.name === '検査 次郎'), 'けんさ')).toBe(false); });
  it('写しに ふりがなが付く(無ければ持たない)', () => { const a = relAggregate(PK()); expect(relCopyFor(a.find(e => e.name === '検査 花子')).kana).toBe('ケンサ ハナコ'); expect('kana' in relCopyFor(a.find(e => e.name === '検査 次郎'))).toBe(false); });
  it('直すと 入っている利用者ぜんぶに ふりがなが入る・ほかの項目は残す', () => {
    const ps = PK(); const r = relApplyEdit(ps, relKey(ps[0].relatedParties[0]), { name: '検査 花子', office: '見本ヘルパー', relation: '訪問介護', phone: '', fax: '', kana: 'ケンサ ハナコ' });
    expect(r.changed).toBe(1); expect(r.patients[0].relatedParties[0].kana).toBe('ケンサ ハナコ'); expect(r.patients[1]).toBe(ps[1]); expect(r.patients[1].relatedParties[0].memo).toBe('残す'); expect(r.patients[2]).toBe(ps[2]);
  });
  it('ふりがなを渡さない呼び方(前の版)では 消さない・空で渡せば消す・無い方に空を渡しても変わらない', () => {
    const ps = PK(); const k = relKey(ps[1].relatedParties[0]); const base = { name: '検査 花子', office: '見本ヘルパー', relation: '訪問介護', phone: '', fax: '' };
    const r0 = relApplyEdit(ps, k, base); expect(r0.changed).toBe(0); expect(r0.patients).toBe(ps);
    const r1 = relApplyEdit(ps, k, { ...base, kana: '' }); expect(r1.changed).toBe(1); expect('kana' in r1.patients[1].relatedParties[0]).toBe(false); expect(r1.patients[0]).toBe(ps[0]);
  });
  it('一覧から足すときも ふりがなが付く', () => { const ps = PK(); const r = relAddTo(ps, [3], { name: '検査 花子', office: '見本ヘルパー', relation: '訪問介護', kana: 'ケンサ ハナコ' }); expect(r.patients[2].relatedParties[1].kana).toBe('ケンサ ハナコ'); });
});
