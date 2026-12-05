import { describe, it, expect } from 'vitest';
import { mergePendingRow } from './pendRowMerge.js';

const row = (data, extra = {}) => ({ id: 't1', patient_id: 'p1', ...extra, data });

describe('mergePendingRow(未送信の行をまとめる)', () => {
  it('運動の○を 2 回に分けて付けても、両方残る', () => {
    const a = row({ exercises: { squat: '○' }, _fieldTs: { exercises: 100 } });
    const b = row({ exercises: { walk: '○' }, _fieldTs: { exercises: 200 } });
    const m = mergePendingRow(a, b);
    expect(m.data.exercises).toEqual({ squat: '○', walk: '○' });
    expect(m.data._fieldTs.exercises).toBe(200);
  });
  it('3 回続けても全部残る', () => {
    let m = row({ exercises: { a: '○' }, _fieldTs: { exercises: 1 } });
    m = mergePendingRow(m, row({ exercises: { b: '○' }, _fieldTs: { exercises: 2 } }));
    m = mergePendingRow(m, row({ exercises: { c: '△' }, _fieldTs: { exercises: 3 } }));
    expect(m.data.exercises).toEqual({ a: '○', b: '○', c: '△' });
  });
  it('同じ鍵は後の値・消した印(空)も残す', () => {
    const a = row({ exercises: { a: '○', b: '○' }, _fieldTs: { exercises: 1 } });
    const b = row({ exercises: { a: '' }, _fieldTs: { exercises: 2 } });
    expect(mergePendingRow(a, b).data.exercises).toEqual({ a: '', b: '○' });
  });
  it('血圧などの 1 つの値は後の値・ほかの項目と時刻は合わさる', () => {
    const a = row({ bpHigh: '120', temp: '36.5', _fieldTs: { bpHigh: 1, temp: 1 } });
    const b = row({ bpHigh: '128', _fieldTs: { bpHigh: 2 } });
    const m = mergePendingRow(a, b);
    expect(m.data.bpHigh).toBe('128'); expect(m.data.temp).toBe('36.5');
    expect(m.data._fieldTs).toEqual({ bpHigh: 2, temp: 1 });
  });
  it('順番が逆(新しい方が先)でも、新しい値が残る', () => {
    const newer = row({ bpHigh: '128', exercises: { a: '' }, _fieldTs: { bpHigh: 9, exercises: 9 } });
    const older = row({ bpHigh: '120', exercises: { a: '○', b: '○' }, _fieldTs: { bpHigh: 5, exercises: 5 } });
    const m = mergePendingRow(newer, older);
    expect(m.data.bpHigh).toBe('128');
    expect(m.data.exercises).toEqual({ a: '', b: '○' });
    expect(m.data._fieldTs).toEqual({ bpHigh: 9, exercises: 9 });
  });
  it('時刻の無い行は、これまでどおり後から来た方', () => {
    const m = mergePendingRow(row({ tokki: 'あ', _fieldTs: { tokki: 5 } }), row({ tokki: 'い' }));
    expect(m.data.tokki).toBe('い'); expect(m.data._fieldTs.tokki).toBe(5);
    const n = mergePendingRow(row({ status: '出席' }), row({ status: '欠席' }));
    expect(n.data.status).toBe('欠席'); expect('_fieldTs' in n.data).toBe(false);
  });
  it('並び(配列)は鍵ごとにせず置き換える・行のほかの欄は後の方', () => {
    const a = row({ list: [1, 2], _fieldTs: { list: 1 } }, { date: '12月3日' });
    const b = row({ list: [3], _fieldTs: { list: 2 } }, { date: '12月4日' });
    const m = mergePendingRow(a, b);
    expect(m.data.list).toEqual([3]); expect(m.date).toBe('12月4日'); expect(m.id).toBe('t1');
  });
  it('鍵ごとの時刻(項目名#鍵)がある行: 同じ鍵は鍵の時刻が新しい方・鍵の時刻は大きい方を残す', () => {
    const a = row({ exercises: { u1: '○', u2: '△' }, _fieldTs: { exercises: 20, 'exercises#u1': 20, 'exercises#u2': 10 } });
    const b = row({ exercises: { u1: '', u3: '○' }, _fieldTs: { exercises: 15, 'exercises#u1': 15, 'exercises#u3': 15 } });
    const m = mergePendingRow(a, b);       // 後から来た行(b)の方が、u1 については古い
    expect(m.data.exercises).toEqual({ u1: '○', u2: '△', u3: '○' });
    expect(m.data._fieldTs).toEqual({ exercises: 20, 'exercises#u1': 20, 'exercises#u2': 10, 'exercises#u3': 15 });
    const n = mergePendingRow(b, a);       // 逆の順でも同じ
    expect(n.data.exercises).toEqual({ u1: '○', u2: '△', u3: '○' });
    expect(n.data._fieldTs).toEqual(m.data._fieldTs);
  });
  it('鍵の時刻が同じなら後から来た方・片方にしか鍵の時刻が無ければ項目の時刻で比べる', () => {
    const a = row({ exercises: { u1: '○' }, _fieldTs: { exercises: 30, 'exercises#u1': 30 } });
    expect(mergePendingRow(a, row({ exercises: { u1: '△' }, _fieldTs: { exercises: 30, 'exercises#u1': 30 } })).data.exercises).toEqual({ u1: '△' });
    // 鍵の時刻の無い行(古い版の控えから戻した行)との合成は、これまでどおり項目の時刻
    const old = row({ exercises: { u1: '', u2: '○' }, _fieldTs: { exercises: 10 } });
    const m = mergePendingRow(old, a);
    expect(m.data.exercises).toEqual({ u1: '○', u2: '○' });
    expect(m.data._fieldTs).toEqual({ exercises: 30, 'exercises#u1': 30 });
    const n = mergePendingRow(a, old);
    expect(n.data.exercises).toEqual({ u1: '○', u2: '○' });
    expect(n.data._fieldTs).toEqual({ exercises: 30, 'exercises#u1': 30 });
  });
  it('送り直しの行(鍵の時刻を 1 つ進めた行)を重ねても、ほかの鍵と時刻はそのまま', () => {
    const q = row({ exercises: { u2: '○' }, temp_AM: '36.5', _fieldTs: { exercises: 40, 'exercises#u2': 40, temp_AM: 40 } });
    const ra = row({ exercises: { u1: '○' }, _fieldTs: { exercises: 50, 'exercises#u1': 31 } });
    const m = mergePendingRow(q, ra);
    expect(m.data.exercises).toEqual({ u1: '○', u2: '○' }); expect(m.data.temp_AM).toBe('36.5');
    expect(m.data._fieldTs).toEqual({ exercises: 50, 'exercises#u1': 31, 'exercises#u2': 40, temp_AM: 40 });
    Object.values(m.data._fieldTs).forEach(t => expect(Number.isInteger(t)).toBe(true));
  });
  it('片方が空でも落ちない・元の行を書き換えない', () => {
    const b = row({ exercises: { a: '○' }, _fieldTs: { exercises: 1 } });
    expect(mergePendingRow(null, b).data.exercises).toEqual({ a: '○' });
    const a = row({ exercises: { z: '○' }, _fieldTs: { exercises: 0 } }); const snap = JSON.stringify(a);
    mergePendingRow(a, b); expect(JSON.stringify(a)).toBe(snap);
  });
});

// 電波が無いあいだの流れ: 端末は自動保存のたびに「前の保存から変わった鍵だけ」の行を作る(diffRecordRows)。
//   送れなかった行をまとめたものを、電波が戻ってからサーバーへ送る。サーバーは項目の時刻が新しければ、入れ物を鍵ごとに重ねる。
describe('電波が無いあいだに運動の○を何回かに分けて付けた流れ', () => {
  const partial = (prev, next, ts) => { // diffRecordRows が入れ物の項目で送る形(変わった鍵だけ)
    const out = {}; Object.keys(next).forEach(k => { if (prev[k] !== next[k]) out[k] = next[k]; });
    return row({ exercises: out, _fieldTs: { exercises: ts } });
  };
  const server = (cur, inc) => { // upsert_ticket_records の決まり(項目の時刻が新しい → cur || inc)
    const tOld = (cur._fieldTs || {}).exercises || 0, tInc = (inc._fieldTs || {}).exercises || 0;
    return tInc > tOld ? { ...cur, exercises: { ...cur.exercises, ...inc.exercises }, _fieldTs: { exercises: tInc } } : cur;
  };
  it('最後にさわった分だけでなく、全部の○がサーバーに入る', () => {
    const cloud = { exercises: { warmup: '○' }, _fieldTs: { exercises: 10 } }; // 電波が切れる前に届いていた分
    const s0 = { warmup: '○' };
    const s1 = { ...s0, squat: '○' }, s2 = { ...s1, walk: '○', bike: '×' }, s3 = { ...s2, stretch: '○', bike: '○' };
    let pend = null;
    [[s0, s1, 20], [s1, s2, 30], [s2, s3, 40]].forEach(([p, n, t]) => { const r = partial(p, n, t); pend = pend ? mergePendingRow(pend, r) : r; });
    const after = server(cloud, pend.data);
    expect(after.exercises).toEqual(s3);
  });
});
