import { describe, it, expect } from 'vitest';
import {
  encodeInviteToken,
  decodeInviteToken,
  normalizeInviteCode,
  resolveIndividualExerciseValue,
  monitoringStatusFromRate,
  exercisePrimaryNumber,
  mergeTpTelDone,
  mergeTaskDone,
  pickHolidays,
  mergeSalesRecords,
  mergeStoreMembers,
  mergeFamilyTokkiOverrides,
  mergeNoticeReads,
  holidayAmpmOn,
  fullHolidaySet,
  holidayClosesSlots,
  bootCacheKeepable, pushEmptyGuard,
} from './logic.js';

describe('invite token', () => {
  it('encode→decode で元のオブジェクトに戻る (日本語含む)', () => {
    const obj = { c: 'FAM-1234-5678', p: 5, s: 'store_a', e: 'a@b.jp', r: '長男', x: '2026-07-01' };
    const t = encodeInviteToken(obj);
    expect(typeof t).toBe('string');
    expect(t).not.toMatch(/[+/=]/); // URLセーフ
    expect(decodeInviteToken(t)).toEqual(obj);
  });
  it('不正トークンは null', () => {
    expect(decodeInviteToken('')).toBeNull();
    expect(decodeInviteToken('!!!notbase64')).toBeNull();
  });
});

describe('normalizeInviteCode', () => {
  it('小文字・記号混じりを FAM-XXXX-XXXX 形に整形', () => {
    expect(normalizeInviteCode('fam12345678')).toBe('FAM-1234-5678');
    expect(normalizeInviteCode('FAM-1234-5678')).toBe('FAM-1234-5678');
    expect(normalizeInviteCode('ab')).toBe('AB');
  });
  it('数字だけの入力は 1234-5678 形に整形(全角・空白・ハイフン混じりも)', () => {
    expect(normalizeInviteCode('12345678')).toBe('1234-5678');
    expect(normalizeInviteCode('1234-5678')).toBe('1234-5678');
    expect(normalizeInviteCode('1234 5678')).toBe('1234-5678');
    expect(normalizeInviteCode('123')).toBe('123');
    expect(normalizeInviteCode('123456789')).toBe('1234-5678');
  });
});

describe('resolveIndividualExerciseValue (個別運動 ○→基準値)', () => {
  const inds = [{ itemId: 'walk', defaultValue: '15分' }, { itemId: 'bar', defaultValue: '10/20' }];
  it('通常運動(オブジェクトでない)は undefined', () => {
    expect(resolveIndividualExerciseValue('15分', inds)).toBeUndefined();
    expect(resolveIndividualExerciseValue('○', inds)).toBeUndefined();
  });
  it('○ は基準値に変換', () => {
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: '○' }, inds)).toBe('15分');
    expect(resolveIndividualExerciseValue({ itemId: 'bar', value: '◯' }, inds)).toBe('10/20');
  });
  it('基準値が無ければ null', () => {
    expect(resolveIndividualExerciseValue({ itemId: 'none', value: '○' }, inds)).toBeNull();
  });
  it('数値はそのまま', () => {
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: '20分' }, inds)).toBe('20分');
  });
  it('×・ー・空 は null', () => {
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: '×' }, inds)).toBeNull();
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: 'ー' }, inds)).toBeNull();
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: '' }, inds)).toBeNull();
  });
  it('circleモード(連絡帳): 実施なら○、×・空は非表示', () => {
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: '20分' }, inds, 'circle')).toBe('○');
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: '○' }, inds, 'circle')).toBe('○');
    expect(resolveIndividualExerciseValue({ itemId: 'walk', value: '×' }, inds, 'circle')).toBeNull();
  });
});

describe('monitoringStatusFromRate', () => {
  it('未通所→実施できなかった', () => { expect(monitoringStatusFromRate(0, null)).toBe('実施できなかった'); });
  it('100%→実施できた', () => { expect(monitoringStatusFromRate(5, 100)).toBe('実施できた'); });
  it('67%→概ね実施できた', () => { expect(monitoringStatusFromRate(2, 67)).toBe('概ね実施できた'); });
  it('30%→一部実施できなかった', () => { expect(monitoringStatusFromRate(1, 30)).toBe('一部実施できなかった'); });
});

describe('exercisePrimaryNumber', () => {
  it('分数・単位つきから主数値を抽出', () => {
    expect(exercisePrimaryNumber('10/20')).toBe(10);
    expect(exercisePrimaryNumber('15分')).toBe(15);
    expect(exercisePrimaryNumber('3往復')).toBe(3);
    expect(exercisePrimaryNumber('36.5')).toBe(36.5);
  });
  it('○・ー・空 は null', () => {
    expect(exercisePrimaryNumber('○')).toBeNull();
    expect(exercisePrimaryNumber('ー')).toBeNull();
    expect(exercisePrimaryNumber('')).toBeNull();
    expect(exercisePrimaryNumber(null)).toBeNull();
  });
});

// ★ 2026-10-02 同期の穴の対策(扇橋 上野様の件)
import { deepSame, sameStateIgnoringMeta, reconcileRemoteRecords, mergeDraftRows, tsuLastSyncOf, backfillFaceSheetText } from './logic.js';
describe('deepSame / sameStateIgnoringMeta', () => {
  it('キーの順番が違っても同じ・undefined のキーは無いのと同じ', () => {
    expect(deepSame({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
    expect(deepSame({ a: 1, x: undefined }, { a: 1 })).toBe(true);
    expect(deepSame({ a: '8:10' }, { a: '8:15' })).toBe(false);
  });
  it('時刻の印と最後に保存した端末だけ違う店舗データは「同じ」(書かない)', () => {
    const cloud = { patients: [{ id: 1, name: 'a' }], __clock: 100, _lastSync: { device: 'A', at: 1 } };
    const next = { _lastSync: { device: 'B', at: 2 }, patients: [{ name: 'a', id: 1 }], __clock: 200 };
    expect(sameStateIgnoringMeta(next, cloud)).toBe(true);
    expect(sameStateIgnoringMeta({ ...next, patients: [{ id: 1, name: 'b' }] }, cloud)).toBe(false);
  });
});
describe('reconcileRemoteRecords (保存で、届いたばかりの他端末の変更を消さない)', () => {
  const base = [{ id: 'tr_75', status: '出席', temp_AM: '', _fieldTs: { status: 1 } }, { id: 'tr_31', kibunArrival: '' }];
  it('土台の後に届いた欠席は、保存で触っていなければ残る', () => {
    const cur = [{ id: 'tr_75', status: '欠席', temp_AM: '', _fieldTs: { status: 9 } }, base[1]];
    const next = [{ id: 'tr_75', status: '出席', temp_AM: '', _fieldTs: { status: 1 } }, { id: 'tr_31', kibunArrival: 'good' }];
    const { recs, n } = reconcileRemoteRecords(cur, base, next);
    expect(n).toBe(1);
    expect(recs[0].status).toBe('欠席');
    expect(recs[0]._fieldTs.status).toBe(9);
    expect(recs[1].kibunArrival).toBe('good');
  });
  it('保存で変えた項目は保存の値が勝つ', () => {
    const cur = [{ id: 'tr_75', status: '欠席', temp_AM: '' }, base[1]];
    const next = [{ id: 'tr_75', status: '振替', temp_AM: '' }, base[1]];
    expect(reconcileRemoteRecords(cur, base, next).recs[0].status).toBe('振替');
  });
  it('手元にだけ届いた新しい記録は足し、この保存で消した記録は戻さない', () => {
    const cur = [...base, { id: 'tr_new', status: '欠席' }];
    const next = [base[0]]; // tr_31 はこの保存で削除
    const { recs } = reconcileRemoteRecords(cur, base, next);
    expect(recs.map(r => r.id).sort()).toEqual(['tr_75', 'tr_new']);
  });
});
describe('mergeDraftRows (編集中でも、触っていない人・項目は最新に)', () => {
  it('触っていない上野様の行は最新(欠席)・編集中の方の入力は残る', () => {
    const base = [{ id: 75, status: '出席', temp_AM: '' }, { id: 31, status: '出席', kibunArrival: '' }];
    const draft = [{ id: 75, status: '出席', temp_AM: '' }, { id: 31, status: '出席', kibunArrival: 'good' }];
    const fresh = [{ id: 75, status: '欠席', temp_AM: '' }, { id: 31, status: '出席', kibunArrival: '' }];
    const { rows, base: nb, kept } = mergeDraftRows(fresh, draft, base);
    expect(rows[0].status).toBe('欠席');
    expect(rows[1].kibunArrival).toBe('good');
    expect(kept).toBe(1);
    expect(nb[1].kibunArrival).toBe(''); // 次回も「この端末の入力」として残すため base は元のまま
  });
});
describe('mergeDraftRows (外した行・足した行)', () => {
  it('この端末で外した行は作り直しても戻らない／足した行は残る', () => {
    const base = [{ id: 1, status: '出席' }, { id: 2, status: '出席' }];
    const draft = [{ id: 2, status: '出席' }, { id: 3, status: '臨時' }];
    const fresh = [{ id: 1, status: '出席' }, { id: 2, status: '欠席' }];
    const r1 = mergeDraftRows(fresh, draft, base);
    expect(r1.rows.map(r => r.id)).toEqual([2, 3]);
    expect(r1.rows[0].status).toBe('欠席');
    const r2 = mergeDraftRows(fresh, r1.rows, r1.base);
    expect(r2.rows.map(r => r.id)).toEqual([2, 3]);
  });
});

describe('施設休業日の同期(pickHolidays・2026-10-28)', () => {
  const H1 = [{ date: '2026-12-29', name: '年末年始', ampm: '1日' }, { date: '2026-12-30', name: '年末年始', ampm: '1日' }];
  it('古い中身の端末(時刻が古い)が送っても、クラウドの新しい休業日を消さない', () => {
    const r = pickHolidays({ holidays: [], _holTs: 100 }, { holidays: H1, _holTs: 200 });
    expect(r.from).toBe('cloud'); expect(r.holidays).toEqual(H1); expect(r.ts).toBe(200);
  });
  it('手元で後から編集した(時刻が新しい)ときは手元を採る(削除も含む)', () => {
    expect(pickHolidays({ holidays: [], _holTs: 300 }, { holidays: H1, _holTs: 200 })).toEqual({ from: 'local', holidays: [], ts: 300 });
    expect(pickHolidays({ holidays: H1, _holTs: 300 }, { holidays: [] }).from).toBe('local');
  });
  it('どちらにも時刻が無い(前の版のデータ)ときは手元。ただし手元が空でクラウドにあればクラウドを残す', () => {
    expect(pickHolidays({ holidays: [] }, { holidays: H1 }).from).toBe('cloud');
    expect(pickHolidays({}, { holidays: H1 }).holidays).toEqual(H1);
    const L = [{ date: '2026-08-13', name: '夏季休暇' }];
    expect(pickHolidays({ holidays: L }, { holidays: H1 }).holidays).toEqual(L);
    expect(pickHolidays({ holidays: [] }, { holidays: [] }).from).toBe('local');
  });
  it('同じ時刻なら手元(送り直しで中身が変わらない)', () => {
    expect(pickHolidays({ holidays: H1, _holTs: 200 }, { holidays: H1, _holTs: 200 }).from).toBe('local');
  });
});

describe('送迎表のコマの合わせ方(2 台＋クラウドの通し)', () => {
  // 送る側(lib/supabase.js)と取り込む側(App.jsx)の決まりをそのまま写す
  const pushMerge = (lv, cv) => { if (!cv) return lv; const lt = Number(lv && lv._savedAt) || 0, ct = Number(cv && cv._savedAt) || 0; return (lt >= ct) ? mergeTpTelDone(lv, cv) : mergeTpTelDone(cv, lv); };
  const pullMerge = (lv, cv) => { if (!lv) return cv; if (!cv) return lv; const lt = Number(lv._savedAt) || 0, ct = Number(cv._savedAt) || 0; if (lt > ct) return mergeTpTelDone(lv, cv); const w = mergeTpTelDone(cv, lv); return w; };
  it('並びを直す・連絡済・連絡帳の時間を 2 台でばらばらに行っても、送り合えば同じ内容にそろい、方ごとのいちばん新しい連絡済と時間が残る', () => {
    let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick = (n) => Math.floor(rnd() * n);
    for (let round = 0; round < 400; round++) {
      let clock = 1000; const tick = () => (clock += 1 + pick(5));
      const base = { cars: { c1: [{ pid: 1, t: '9:00' }, { pid: 2, t: '9:10' }] }, walkers: [{ pid: 3, t: '9:30' }], _savedAt: tick() };
      let cloud = base; const dev = [base, base];
      const lastTel = {}, lastCb = {};
      const steps = 6 + pick(10);
      for (let i = 0; i < steps; i++) {
        const d = pick(2); const op = pick(6); const cur = dev[d];
        if (op === 0) { // 並びを直す(丸ごと保存)
          const at = tick(); const order = pick(2) ? [1, 2] : [2, 1];
          const tOf = (pid) => { const m = [...Object.values(cur.cars || {}).flat(), ...(cur.walkers || [])].find(x => x.pid === pid); return (m && m.t) || ''; };
          dev[d] = { ...cur, cars: { c1: order.map(pid => ({ pid, t: tOf(pid) })) }, _savedAt: at };
        } else if (op === 1) { // 連絡済を付ける/外す
          const pid = 1 + pick(3); const at = tick(); const v = { ck: '0', on: !!pick(2), t: at };
          dev[d] = { ...cur, _telDone: { ...(cur._telDone || {}), [pid]: v } }; lastTel[pid] = v;
        } else if (op === 2) { // 連絡帳で次回の時間
          const pid = 1 + pick(3); const at = tick(); const t = `${8 + pick(3)}:${String(pick(6) * 10).padStart(2, '0')}`;
          const pl = JSON.parse(JSON.stringify(cur));
          Object.keys(pl.cars || {}).forEach(c => pl.cars[c].forEach(m => { if (m.pid === pid) m.t = t; })); (pl.walkers || []).forEach(m => { if (m.pid === pid) m.t = t; });
          pl._cbT = { ...(pl._cbT || {}), [pid]: t }; pl._cbTAt = { ...(pl._cbTAt || {}), [pid]: at };
          dev[d] = pl; lastCb[pid] = { t, at };
        } else if (op === 3) { cloud = pushMerge(dev[d], cloud); dev[d] = cloud; } // 送る
        else { dev[d] = pullMerge(dev[d], cloud); } // 取り込む
      }
      // 送り合う(取り込む→送る を 2 台で 2 巡)
      for (let k = 0; k < 2; k++) for (let d = 0; d < 2; d++) { dev[d] = pullMerge(dev[d], cloud); cloud = pushMerge(dev[d], cloud); dev[d] = cloud; }
      for (let d = 0; d < 2; d++) dev[d] = pullMerge(dev[d], cloud);
      expect(dev[0]).toEqual(cloud); expect(dev[1]).toEqual(cloud);
      Object.keys(lastTel).forEach(pid => { expect(cloud._telDone[pid]).toEqual(lastTel[pid]); });
      Object.keys(lastCb).forEach(pid => { expect(cloud._cbT[pid]).toBe(lastCb[pid].t); expect(cloud._cbTAt[pid]).toBe(lastCb[pid].at);
        // コマの保存より後に入れた時間は、乗っている方の時間にも入っている
        if (lastCb[pid].at > cloud._savedAt) { const m = [...Object.values(cloud.cars || {}).flat(), ...(cloud.walkers || [])].find(x => x.pid === Number(pid)); expect(m.t).toBe(lastCb[pid].t); } });
      // 3 人とも 1 回ずつ乗っている(並びが壊れていない)
      expect([...Object.values(cloud.cars).flat(), ...cloud.walkers].map(x => x.pid).sort()).toEqual([1, 2, 3]);
    }
  });
});

describe('送迎表の連絡済の同期(mergeTpTelDone)', () => {
  it('新しい方のコマを採用しても、もう一方で付けた連絡済は残る', () => {
    const a = { cars: {}, _savedAt: 200, _telDone: { 1: { ck: '10', on: true, t: 100 } } };
    const b = { cars: {}, _savedAt: 150, _telDone: { 2: { ck: '20', on: true, t: 140 } } };
    const m = mergeTpTelDone(a, b);
    expect(m._savedAt).toBe(200);
    expect(m._telDone[1].on).toBe(true);
    expect(m._telDone[2].on).toBe(true);
  });
  it('同じ方は時刻(t)が新しい方(外した操作も)を残し、変化が無ければ同じ参照を返す', () => {
    const a = { _savedAt: 200, _telDone: { 1: { ck: '10', on: true, t: 100 } } };
    const b = { _savedAt: 150, _telDone: { 1: { ck: '10', on: false, t: 180 } } };
    expect(mergeTpTelDone(a, b)._telDone[1].on).toBe(false);
    const c = { _savedAt: 150, _telDone: { 1: { ck: '10', on: false, t: 50 } } };
    expect(mergeTpTelDone(a, c)).toBe(a);
    expect(mergeTpTelDone(a, { _savedAt: 1 })).toBe(a);
  });
  it('連絡帳で入れた次回の時間は方ごとに新しい方(2026-12-05)。コマの保存より後に入れた時間は、乗っている方の時間にも入る', () => {
    // 端末 A: 並びを直した(保存 200)。端末 B: 古い並び(保存 150)のまま、連絡帳で 1 番の方の時間を入れた(300)
    const a = { cars: { c1: [{ pid: 1, t: '9:00' }, { pid: 2, t: '9:10' }] }, walkers: [{ pid: 3, t: '9:30' }], _savedAt: 200 };
    const b = { cars: { c1: [{ pid: 2, t: '9:10' }, { pid: 1, t: '8:45' }] }, walkers: [], _savedAt: 150, _cbT: { 1: '8:45' }, _cbTAt: { 1: 300 } };
    const m = mergeTpTelDone(a, b);
    expect(m.cars.c1.map(x => x.pid)).toEqual([1, 2]); // 並びは A のまま
    expect(m.cars.c1[0].t).toBe('8:45'); expect(m.cars.c1[1].t).toBe('9:10');
    expect(m._cbT[1]).toBe('8:45'); expect(m._cbTAt[1]).toBe(300); expect(m._savedAt).toBe(200);
    expect(a.cars.c1[0].t).toBe('9:00'); // 元は書き換えない
    // 徒歩の方も同じ
    const m2 = mergeTpTelDone(a, { _savedAt: 150, _cbT: { 3: '9:20' }, _cbTAt: { 3: 300 } });
    expect(m2.walkers[0].t).toBe('9:20'); expect(m2.cars).toBe(a.cars);
  });
  it('採用した側のコマの方が後に保存されていれば、時間は直した人のまま(控えだけ残す)。古い控え・同じ控えでは同じ参照', () => {
    const a = { cars: { c1: [{ pid: 1, t: '9:00' }] }, _savedAt: 400 };
    const b = { cars: { c1: [{ pid: 1, t: '8:45' }] }, _savedAt: 150, _cbT: { 1: '8:45' }, _cbTAt: { 1: 300 } };
    const m = mergeTpTelDone(a, b);
    expect(m.cars).toBe(a.cars); expect(m._cbT[1]).toBe('8:45'); expect(m._cbTAt[1]).toBe(300);
    // もう一度合わせても変わらない(同じ参照)
    expect(mergeTpTelDone(m, b)).toBe(m);
    // 負けた側の控えの方が古い → 何もしない
    const a2 = { cars: { c1: [{ pid: 1, t: '9:00' }] }, _savedAt: 100, _cbT: { 1: '9:00' }, _cbTAt: { 1: 500 } };
    expect(mergeTpTelDone(a2, b)).toBe(a2);
    // 時刻の無い古い控え(_cbTAt なし)は合わせない
    expect(mergeTpTelDone(a, { _savedAt: 1, _cbT: { 1: '7:00' } })).toBe(a);
  });
  it('連絡済と連絡帳の時間が両方あっても、両方残る', () => {
    const a = { cars: { c1: [{ pid: 1, t: '9:00' }] }, _savedAt: 200, _telDone: { 1: { ck: '10', on: true, t: 100 } } };
    const b = { cars: { c1: [{ pid: 1, t: '9:00' }] }, _savedAt: 200, _telDone: { 2: { ck: '0', on: true, t: 250 } }, _cbT: { 1: '8:30' }, _cbTAt: { 1: 260 } };
    const m = mergeTpTelDone(a, b);
    expect(m._telDone[1].on).toBe(true); expect(m._telDone[2].on).toBe(true); expect(m.cars.c1[0].t).toBe('8:30');
    // 逆向きに合わせても同じ結果(どちらの端末が先に送っても同じになる)
    const m3 = mergeTpTelDone(b, a);
    expect(m3._telDone[1].on).toBe(true); expect(m3._telDone[2].on).toBe(true); expect(m3._cbT[1]).toBe('8:30');
  });
});

describe('半日休業(holidayAmpmOn・holidayClosesSlots・2026-10-28)', () => {
  const H = [{ date: '2026-12-29', name: '年末年始' }, '2026-12-30', { date: '2027-01-20', name: '雪のため', ampm: 'AM' }, { date: '2027-01-21', name: '雪', ampm: 'PM' }, { date: '2027-01-22', ampm: '1日' }];
  it('その日の時間帯', () => {
    expect(holidayAmpmOn(H, '2026-12-29')).toBe('1日');
    expect(holidayAmpmOn(H, '2026-12-30')).toBe('1日');
    expect(holidayAmpmOn(H, '2027-01-20')).toBe('AM');
    expect(holidayAmpmOn(H, '2027-01-21')).toBe('PM');
    expect(holidayAmpmOn(H, '2027-01-22')).toBe('1日');
    expect(holidayAmpmOn(H, '2027-01-23')).toBe(null);
    expect(holidayAmpmOn(null, '2027-01-23')).toBe(null);
  });
  it('全日休業の日付だけ', () => {
    expect([...fullHolidaySet(H)].sort()).toEqual(['2026-12-29', '2026-12-30', '2027-01-22']);
  });
  it('来る時間帯が全部ふさがるか', () => {
    expect(holidayClosesSlots(null, true, false)).toBe(false);
    expect(holidayClosesSlots('1日', false, false)).toBe(true);
    expect(holidayClosesSlots('AM', true, false)).toBe(true);
    expect(holidayClosesSlots('AM', false, true)).toBe(false);
    expect(holidayClosesSlots('AM', true, true)).toBe(false);
    expect(holidayClosesSlots('PM', false, true)).toBe(true);
    expect(holidayClosesSlots('PM', false, false)).toBe(false);
  });
});

describe('カレンダーのタスクの済みの同期(mergeTaskDone)', () => {
  it('別の端末で別の回を済みにしても両方残る', () => {
    const a = { id: 't', kind: 'task', _savedAt: 2, done: { '2026-10-30': { by: 'A', at: 200 } } };
    const b = { id: 't', kind: 'task', _savedAt: 1, done: { '2026-10-29': { by: 'B', at: 100 } } };
    const m = mergeTaskDone(a, b);
    expect(Object.keys(m.done).sort()).toEqual(['2026-10-29', '2026-10-30']);
  });
  it('同じ回は新しい方(戻したのが後なら戻した方)', () => {
    const a = { id: 't', kind: 'task', _savedAt: 2, done: { '2026-10-30': { by: 'A', at: 100 } } };
    const b = { id: 't', kind: 'task', _savedAt: 1, done: { '2026-10-30': { off: true, by: 'B', at: 300 } } };
    expect(mergeTaskDone(a, b).done['2026-10-30'].off).toBe(true);
    expect(mergeTaskDone(b, a).done['2026-10-30'].off).toBe(true);
  });
  it('足すものが無ければ同じものを返す', () => {
    const a = { id: 't', kind: 'task', done: { x: { at: 5 } } };
    expect(mergeTaskDone(a, { id: 't', done: { x: { at: 1 } } })).toBe(a);
    expect(mergeTaskDone(a, null)).toBe(a);
  });
});

import { dateIsoAny, healPatientDates } from './logic';
describe('日付をどの書き方でも読む(dateIsoAny・扇橋店の CSV 取込 2026-10-30)', () => {
  it('よくある書き方', () => {
    expect(dateIsoAny('1940-05-15')).toBe('1940-05-15');
    expect(dateIsoAny('1940/5/15')).toBe('1940-05-15');
    expect(dateIsoAny('2024/06/01 0:00')).toBe('2024-06-01');
    expect(dateIsoAny('1940年5月15日')).toBe('1940-05-15');
    expect(dateIsoAny('１９４０／５／１５')).toBe('1940-05-15');
    expect(dateIsoAny('19400515')).toBe('1940-05-15');
    expect(dateIsoAny('2024.6.1')).toBe('2024-06-01');
  });
  it('和暦・Excel の通し番号・月/日/年', () => {
    expect(dateIsoAny('昭和15年5月15日')).toBe('1940-05-15');
    expect(dateIsoAny('S15.5.15')).toBe('1940-05-15');
    expect(dateIsoAny('s15/5/15')).toBe('1940-05-15');
    expect(dateIsoAny('令和6年6月1日')).toBe('2024-06-01');
    expect(dateIsoAny('R6.6.1')).toBe('2024-06-01');
    expect(dateIsoAny('令和元年5月1日')).toBe('2019-05-01');
    expect(dateIsoAny('H30-4-1')).toBe('2018-04-01');
    expect(dateIsoAny('45444')).toBe('2024-06-01'); // Excel: 2024/6/1
    expect(dateIsoAny('14746')).toBe('1940-05-15');
    expect(dateIsoAny('6/1/2024')).toBe('2024-06-01');
    expect(dateIsoAny('25/12/2024')).toBe('2024-12-25');
  });
  it('読めない文字と空は空', () => {
    expect(dateIsoAny('')).toBe(''); expect(dateIsoAny(null)).toBe(''); expect(dateIsoAny('不明')).toBe('');
    expect(dateIsoAny('2024/13/1')).toBe(''); expect(dateIsoAny('2023/2/29')).toBe(''); expect(dateIsoAny('99999')).toBe(''); expect(dateIsoAny('123')).toBe('');
  });
  it('利用者の日付をそろえる(healPatientDates)', () => {
    const pats = [{ id: 1, birthDate: 'S15.5.15', startDate: '45444', endDate: '', careLevelTo: '2027-03-31' }, { id: 2, birthDate: '1950-01-01', startDate: '不明' }, { id: 3 }];
    const r = healPatientDates(pats);
    expect(r.fixed).toEqual([{ id: 1, field: 'birthDate', from: 'S15.5.15', to: '1940-05-15' }, { id: 1, field: 'startDate', from: '45444', to: '2024-06-01' }]);
    expect(r.patients[0]).toEqual({ id: 1, birthDate: '1940-05-15', startDate: '2024-06-01', endDate: '', careLevelTo: '2027-03-31' });
    expect(r.patients[1]).toBe(pats[1]); expect(r.patients[2]).toBe(pats[2]); // 直す所がない方は同じ参照(同期の時刻を刻まない)
    const r2 = healPatientDates(r.patients); expect(r2.fixed).toEqual([]); expect(r2.patients).toBe(r.patients); // もう一度かけても変わらない
  });
});

import { healPausedStatus } from './logic';
describe('休止の終了日を過ぎた方の状態を利用中に(healPausedStatus・2026-10-30)', () => {
  it('最新の休止の終了日が今日より前なら利用中・それ以外は触らない', () => {
    const pats = [
      { id: 1, status: '休止', pauseHistory: [{ fromDate: '2026-06-01', toDate: '2026-07-01' }, { fromDate: '2026-09-01', toDate: '2026-10-26' }] }, // 直す
      { id: 2, status: '休止', pauseHistory: [{ fromDate: '2026-09-01', toDate: '2026-11-05' }] }, // 終了日が先
      { id: 3, status: '休止', pauseHistory: [{ fromDate: '2026-09-01' }] }, // 終了日なし
      { id: 4, status: '休止', pauseHistory: [{ fromDate: '2026-09-01', toDate: '2026-10-26' }, { fromDate: '2026-12-01' }] }, // 先の休止予定が最新
      { id: 5, status: '利用中', pauseHistory: [{ fromDate: '2026-09-01', toDate: '2026-10-26' }] },
      { id: 6, status: '休止', pauseHistory: [{ fromDate: '2026-09-01', toDate: '2026-10-30' }] }, // 終了日が今日(当日は休止)
      { id: 7, status: '休止', pauseHistory: [] },
    ];
    const r = healPausedStatus(pats, '2026-10-30');
    expect(r.fixed.map(f => f.id)).toEqual([1]);
    expect(r.patients[0].status).toBe('利用中'); expect(typeof r.patients[0].statusUpdatedAt).toBe('number');
    [1, 2, 3, 4, 5, 6].forEach(i => expect(r.patients[i]).toBe(pats[i]));
    expect(healPausedStatus(r.patients, '2026-10-30').fixed).toEqual([]);
    expect(healPausedStatus(pats, 'x').patients).toBe(pats);
  });
});

import { normalizeInsuranceNo, healInsuranceNo } from './logic';
describe('被保険者番号を10桁に(2026-10-30)', () => {
  it('前に0を足す・全角や空白も直す・10桁以上や記号入りは触らない', () => {
    expect(normalizeInsuranceNo('123456')).toBe('0000123456');
    expect(normalizeInsuranceNo('１２３４５６７８９')).toBe('0123456789');
    expect(normalizeInsuranceNo(' 1234 5678 ')).toBe('0012345678');
    expect(normalizeInsuranceNo('H12345')).toBe('H000012345');
    expect(normalizeInsuranceNo('h123456789')).toBe('H123456789');
    expect(normalizeInsuranceNo('0123456789')).toBe('0123456789');
    expect(normalizeInsuranceNo('12345678901')).toBe('12345678901');
    expect(normalizeInsuranceNo('12-34/56')).toBe('12-34/56'.replace('-', ''));
    expect(normalizeInsuranceNo('')).toBe(''); expect(normalizeInsuranceNo(null)).toBe('');
  });
  it('healInsuranceNo は直した方だけ新しい参照', () => {
    const pats = [{ id: 1, insuranceNo: '98765' }, { id: 2, insuranceNo: '0000098765' }, { id: 3 }, { id: 4, insuranceNo: 'H1' }];
    const r = healInsuranceNo(pats);
    expect(r.fixed).toEqual([{ id: 1, from: '98765', to: '0000098765' }, { id: 4, from: 'H1', to: 'H000000001' }]);
    expect(r.patients[1]).toBe(pats[1]); expect(r.patients[2]).toBe(pats[2]); expect(r.patients[0].insuranceNo).toBe('0000098765');
    expect(healInsuranceNo(r.patients).fixed).toEqual([]);
  });
});

import { healStalePauseRecords } from './logic';
describe('休止中に保存された先の日の記録を出席に戻す(healStalePauseRecords・2026-11-01)', () => {
  const today = '2026-11-01'; const now = Date.parse('2026-11-01T09:00:00+09:00'); const old = now - 3600 * 1000;
  const pats = [
    { id: 1, status: '利用中', pauseHistory: [{ reason: '入院', fromDate: '2026-10-10', toDate: '2026-10-26' }] },   // 休止は終わった
    { id: 2, status: '休止', pauseHistory: [{ reason: '入院', fromDate: '2026-10-20', toDate: '2026-11-20' }] },     // 休止中
  ];
  const paused = (p, iso) => (p.pauseHistory || []).some(h => h.fromDate <= iso && (!h.toDate || iso <= h.toDate));
  const sched = (p, iso) => iso !== '2026-11-09'; // 11/9 だけ予定なし
  const rec = (id, pid, iso, extra) => ({ id, patientId: pid, date: `${Number(iso.slice(5, 7))}月${Number(iso.slice(8, 10))}日`, year: Number(iso.slice(0, 4)), status: '休止', tokki: '', _savedAt: old, ...(extra || {}) });
  it('休止が終わった方の今日以降・予定日の休止記録だけ出席に戻す(過去・休止中の方・予定なし・付けたばかり・遠すぎる先は触らない)', () => {
    const recs = [
      rec('a', 1, '2026-11-08', { tokki: '休止（2026/10/10〜）' }), // 対象: 特記も消す
      rec('b', 1, '2026-11-01', { tokki: '家族の都合' }),           // 対象(今日): 特記は休止の書き込みでないので残す
      rec('c', 1, '2026-10-25'),                                   // 過去(2026-11-01 より前) → 触らない
      rec('d', 2, '2026-11-08'),                                   // 休止中 → 触らない
      rec('e', 1, '2026-11-09'),                                   // 予定なし → 触らない
      rec('f', 1, '2026-11-15', { _savedAt: now - 60 * 1000 }),    // 付けたばかり → 触らない
      rec('g', 1, '2027-02-01'),                                   // 62日より先 → 触らない
      { id: 'h', patientId: 1, date: '11月8日', year: 2026, status: '出席', _savedAt: old }, // 休止でない
    ];
    const r = healStalePauseRecords(recs, pats, today, paused, sched, { now });
    expect(r.fixed.map(f => f.id)).toEqual(['a', 'b']);
    const by = Object.fromEntries(r.records.map(x => [x.id, x]));
    expect(by.a.status).toBe('出席'); expect(by.a.tokki).toBe(''); expect(by.b.status).toBe('出席'); expect(by.b.tokki).toBe('家族の都合');
    ['c', 'd', 'e', 'f', 'g', 'h'].forEach(k => expect(by[k]).toBe(recs.find(x => x.id === k)));
    expect(healStalePauseRecords(r.records, pats, today, paused, sched, { now }).fixed).toEqual([]);
  });
  it('直す物がなければ同じ配列を返す', () => { const recs = [rec('d', 2, '2026-11-08')]; expect(healStalePauseRecords(recs, pats, today, paused, sched, { now }).records).toBe(recs); });
  // ★ 2026-11-22 1122b: 過ぎた日(2026-11-01 以降)も対象・数値が入っている記録は触らない
  it('過ぎた日でも 2026-11-01 以降の休止の期間外の休止は出席に戻す(数値入りは触らない・11/1 より前は触らない)', () => {
    const today2 = '2026-11-22'; const now2 = Date.parse('2026-11-22T09:00:00+09:00'); const old2 = now2 - 3600 * 1000;
    const pats2 = [{ id: 1, status: '利用中', pauseHistory: [{ reason: '入院', fromDate: '2026-11-01', toDate: '2026-11-10' }] }];
    const recs = [
      rec('p1', 1, '2026-11-11', { _savedAt: old2 }),                       // 終了日の翌日 → 出席
      rec('p2', 1, '2026-11-17', { _savedAt: old2, temp: '36.5' }),         // 数値入り → 触らない
      rec('p3', 1, '2026-11-05', { _savedAt: old2 }),                       // 休止中 → 触らない
      rec('p4', 1, '2026-10-31', { _savedAt: old2 }),                       // 11/1 より前 → 触らない
      rec('p5', 1, '2026-11-18', { _savedAt: old2, bpUpSt_PM: '120' }),     // 午後の血圧入り → 触らない
    ];
    const r = healStalePauseRecords(recs, pats2, today2, paused, () => true, { now: now2 });
    expect(r.fixed.map(f => f.id)).toEqual(['p1']);
    const by = Object.fromEntries(r.records.map(x => [x.id, x])); expect(by.p1.status).toBe('出席');
    ['p2', 'p3', 'p4', 'p5'].forEach(k => expect(by[k]).toBe(recs.find(x => x.id === k)));
  });
});

import { healPausedAttendRecords } from './logic';
describe('休止の期間に入っている日の出席の記録を休止にそろえる(healPausedAttendRecords・2026-11-27 1127d)', () => {
  const now = Date.parse('2026-11-27T10:00:00+09:00'); const old = now - 3600 * 1000; const fresh = now - 60 * 1000;
  const pats = [
    { id: 1, status: '休止', statusUpdatedAt: now - 30 * 60 * 1000, pauseHistory: [{ reason: '入院', fromDate: '2026-11-20' }] },                 // 11/20 から休止中(終了日なし)
    { id: 2, status: '利用中', statusUpdatedAt: old, pauseHistory: [{ reason: '旅行', fromDate: '2026-11-10', toDate: '2026-11-14' }] },        // 終わった休止
    { id: 3, status: '利用中' },                                                                                                              // 休止なし
  ];
  const paused = (p, iso) => (p.pauseHistory || []).some(h => h.fromDate <= iso && (h.toDate ? iso <= h.toDate : p.status === '休止'));
  const rec = (id, pid, iso, extra) => ({ id, patientId: pid, date: `${Number(iso.slice(5, 7))}月${Number(iso.slice(8, 10))}日`, year: Number(iso.slice(0, 4)), status: '出席', tokki: '', _savedAt: old, ...(extra || {}) });
  it('休止の期間の 出席/臨時(中身なし)だけ休止に。欠席・振替・休業・中身あり・期間外・休止のない方は触らない', () => {
    const recs = [
      rec('a', 1, '2026-11-24'),                                   // 対象
      rec('b', 1, '2026-12-01', { status: '臨時' }),               // 対象(先の日も)
      rec('c', 1, '2026-11-25', { temp_AM: '36.5' }),              // 中身あり → 触らない
      rec('d', 1, '2026-11-26', { status: '欠席' }),               // 欠席 → 触らない
      rec('e', 1, '2026-11-27', { status: '振替' }),               // 振替 → 触らない
      rec('f', 1, '2026-11-19'),                                   // 休止の前の日 → 触らない
      rec('g', 2, '2026-11-12'),                                   // 終わった休止の期間内 → 対象
      rec('h', 2, '2026-11-17'),                                   // 期間外 → 触らない
      rec('i', 3, '2026-11-24'),                                   // 休止のない方 → 触らない
      rec('j', 2, '2026-10-30'),                                   // (期間外かつ下限より前)
      rec('k', 1, '2026-11-21', { status: '休業' }),               // 休業 → 触らない
      rec('l', 1, '2026-11-28', { status: '' }),                   // 状態なし → 対象
    ];
    const r = healPausedAttendRecords(recs, pats, paused, { now });
    expect(r.fixed.map(f => f.id).sort()).toEqual(['a', 'b', 'g', 'l']);
    expect(r.records.filter(x => ['a', 'b', 'g', 'l'].includes(x.id)).every(x => x.status === '休止')).toBe(true);
    ['c', 'd', 'e', 'f', 'h', 'i', 'j', 'k'].forEach(id => expect(r.records.find(x => x.id === id)).toBe(recs.find(x => x.id === id)));
    expect(r.records.find(x => x.id === 'a').tokki).toBe('');
    expect(healPausedAttendRecords(r.records, pats, paused, { now }).fixed).toEqual([]);
  });
  it('付けたばかりの出席は見送る(pending)。ただし休止の変更より前に書かれた記録は待たない', () => {
    const recs = [
      rec('a', 1, '2026-11-24', { _savedAt: fresh }),                                   // 休止の変更(30分前)より後・1分前 → 見送る
      rec('b', 1, '2026-11-25', { _savedAt: old, _fieldTs: { status: fresh } }),        // 項目の時刻を優先 → 見送る
      rec('c', 2, '2026-11-12', { _savedAt: fresh }),                                   // 休止の変更(1時間前)より後・1分前 → 見送る
    ];
    const r = healPausedAttendRecords(recs, pats, paused, { now });
    expect(r.fixed).toEqual([]); expect(r.pending).toBe(3); expect(r.records).toBe(recs);
    // 休止をいま付けた(statusUpdatedAt が記録より後) → 1分前の記録でも待たずにそろえる
    const pats2 = [{ ...pats[0], statusUpdatedAt: now - 10 * 1000 }, pats[1], pats[2]];
    const r2 = healPausedAttendRecords(recs, pats2, paused, { now });
    expect(r2.fixed.map(f => f.id)).toEqual(['a', 'b']); expect(r2.pending).toBe(1);
    // 15分たてば見送らない
    expect(healPausedAttendRecords(recs, pats, paused, { now: now + 16 * 60 * 1000 }).fixed.map(f => f.id)).toEqual(['a', 'b', 'c']);
  });
  it('下限(2026-11-01)より前・id なし・引数がおかしいときは何もしない', () => {
    const pOld = [{ id: 9, status: '利用中', pauseHistory: [{ reason: 'x', fromDate: '2026-10-01', toDate: '2026-10-31' }] }];
    const recs = [rec('a', 9, '2026-10-20'), { ...rec(null, 9, '2026-10-21') }];
    expect(healPausedAttendRecords(recs, pOld, paused, { now }).records).toBe(recs);
    expect(healPausedAttendRecords(null, pats, paused).records).toBe(null);
    expect(healPausedAttendRecords(recs, pats, null).fixed).toEqual([]);
  });
});
it('healStalePauseRecords は見送った数(pending)も返す(1127d)', () => {
  const now = Date.parse('2026-11-27T10:00:00+09:00');
  const pats = [{ id: 1, status: '利用中', pauseHistory: [{ reason: '入院', fromDate: '2026-11-10', toDate: '2026-11-20' }] }];
  const recs = [{ id: 'a', patientId: 1, date: '11月25日', year: 2026, status: '休止', tokki: '', _savedAt: now - 60 * 1000 }];
  const r = healStalePauseRecords(recs, pats, '2026-11-27', () => false, () => true, { now });
  expect(r.fixed).toEqual([]); expect(r.pending).toBe(1);
});

import { backfillFaceSheetLevels } from './logic';
describe('計画書の自立度をフェイスシートへ反映する(backfillFaceSheetLevels・2026-11-01・新しい方が勝つ)', () => {
  const pats = [
    { id: 1, name: 'A', personalFile: { faceSheet: { kiou: '高血圧' } } },
    { id: 2, name: 'B', personalFile: { faceSheet: { adlLevel: 'B1', dementiaLevel: 'Ⅱa' } } },
    { id: 3, name: 'C' },
  ];
  it('空のフェイスシートに入る・ほかの方と既存の項目は変わらない', () => {
    const out = backfillFaceSheetLevels(pats, 1, { adlLevel: 'A2', dementiaLevel: 'Ⅲa' });
    expect(out).not.toBeNull();
    expect(out[0].personalFile.faceSheet).toEqual({ kiou: '高血圧', adlLevel: 'A2', dementiaLevel: 'Ⅲa' });
    expect(out[1]).toBe(pats[1]); expect(out[2]).toBe(pats[2]);
  });
  it('フェイスシートに値があっても計画書の値で更新する(違うときだけ)・同じなら null', () => {
    const out = backfillFaceSheetLevels(pats, 2, { adlLevel: 'A1', dementiaLevel: 'Ⅱa' });
    expect(out[1].personalFile.faceSheet).toEqual({ adlLevel: 'A1', dementiaLevel: 'Ⅱa' });
    expect(backfillFaceSheetLevels(pats, 2, { adlLevel: 'B1', dementiaLevel: 'Ⅱa' })).toBeNull();
  });
  it('計画書側が空の項目は触らない・personalFile が無い方にも作れる・値が無ければ null', () => {
    const out = backfillFaceSheetLevels([{ id: 2, personalFile: { faceSheet: { adlLevel: 'B1', dementiaLevel: 'Ⅱa' } } }], 2, { adlLevel: '', dementiaLevel: 'Ⅰ' });
    expect(out[0].personalFile.faceSheet).toEqual({ adlLevel: 'B1', dementiaLevel: 'Ⅰ' });
    expect(backfillFaceSheetLevels(pats, 3, { adlLevel: 'J1' })[2].personalFile.faceSheet).toEqual({ adlLevel: 'J1' });
    expect(backfillFaceSheetLevels(pats, 3, { adlLevel: '', dementiaLevel: '' })).toBeNull();
    expect(backfillFaceSheetLevels(pats, 99, { adlLevel: 'J1' })).toBeNull();
  });
});

import { pushEmptyGuard, pushShrinkGuard, tsuMonScrub } from './logic';
describe('クラウドへ書く直前の関所(pushEmptyGuard・2026-11-02 水元店の事故)', () => {
  const cloud = { patients: Array.from({ length: 75 }, (_, i) => ({ id: i + 1 })) };
  it('起動直後の空の状態(利用者0・_sbStoreId なし)は書かない', () => {
    expect(pushEmptyGuard('store_a', { _sbStoreId: null, patients: [] }, cloud).reason).toBe('not-loaded'); // ★ 1109d: 読み込み前の判定を先に(どちらでも書かない)
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_a', patients: [] }, cloud)).toEqual({ reason: 'local-empty', lp: 0, cp: 75 });
    expect(pushEmptyGuard('store_a', { patients: [{ id: 1 }, { id: 2 }, { id: 3 }] }, cloud).reason).toBe('not-loaded');
  });
  it('読み込み済みで利用者がいれば通す・半分未満への急減は止める・別店舗は止める', () => {
    const ok = { _sbStoreId: 'store_a', patients: cloud.patients.slice(0, 70) };
    expect(pushEmptyGuard('store_a', ok, cloud)).toBeNull();
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_a', patients: cloud.patients.slice(0, 30) }, cloud).reason).toBe('mass-drop');
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_b', patients: cloud.patients }, cloud).reason).toBe('store-mismatch');
  });
  it('クラウドに利用者がいない(新規・空の店舗)ときと allowEmpty(意図した減少)は従来どおり通す', () => {
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_a', patients: [] }, { patients: [] })).toBeNull();
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_a', patients: [] }, null)).toBeNull();
    // ★ 2026-11-09 1109d: 読み込み前(_sbStoreId なし)・別の店舗の状態は、クラウドが空に見えても書かない(権限で行が見えないだけかもしれない)
    expect(pushEmptyGuard('store_a', { patients: [] }, null).reason).toBe('not-loaded');
    expect(pushEmptyGuard('store_a', { patients: [{ id: 1 }] }, { patients: [] }).reason).toBe('not-loaded');
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_b', patients: [{ id: 1 }] }, null).reason).toBe('store-mismatch');
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_a', patients: [] }, cloud, { allowEmpty: true })).toBeNull();
    expect(pushEmptyGuard('store_a', { _sbStoreId: 'store_a', patients: cloud.patients.slice(0, 5) }, { patients: cloud.patients.slice(0, 9) })).toBeNull(); // 10名未満は急減の判定をしない
  });
});

import { tsuNameSpace, tsuSplitName, healNameSpaces, healCareManagerNames } from './logic.js';
describe('名前の空白を半角1つにそろえる(2026-11-09 trial532)', () => {
  it('全角・連続・前後の空白を半角1つに。空白のない名前はそのまま', () => {
    expect(tsuNameSpace('見本　太郎')).toBe('見本 太郎');
    expect(tsuNameSpace('  見本 　 太郎 ')).toBe('見本 太郎');
    expect(tsuNameSpace('見本太郎')).toBe('見本太郎');
    expect(tsuNameSpace(null)).toBe('');
  });
  it('姓と名に分ける(全角でも半角でも)', () => {
    expect(tsuSplitName('見本　太郎')).toEqual({ last: '見本', first: '太郎' });
    expect(tsuSplitName('見本 太郎')).toEqual({ last: '見本', first: '太郎' });
    expect(tsuSplitName('見本太郎')).toEqual({ last: '見本太郎', first: '' });
  });
  it('利用者の名前の項目と緊急連絡先の名前を直す。直す所がなければ同じ参照・fixed に名前は入れない', () => {
    const pats = [{ id: 1, name: '見本　太郎', kana: 'みほん たろう', familyName: '見本　花子', cmName: '鈴木　一郎', emergencyContacts: [{ name: '見本　次郎', phone: '0' }] }, { id: 2, name: '例示 一郎', emergencyContacts: [] }];
    const r = healNameSpaces(pats);
    expect(r.patients[0].name).toBe('見本 太郎'); expect(r.patients[0].kana).toBe('みほん たろう'); expect(r.patients[0].familyName).toBe('見本 花子'); expect(r.patients[0].cmName).toBe('鈴木 一郎');
    expect(r.patients[0].emergencyContacts[0].name).toBe('見本 次郎'); expect(r.patients[0].emergencyContacts[0].phone).toBe('0');
    expect(r.patients[1]).toBe(pats[1]); expect(r.fixed.length).toBe(4); expect(JSON.stringify(r.fixed)).not.toMatch(/見本|鈴木/);
    expect(healNameSpaces([{ id: 3, name: '例示 二郎' }]).fixed.length).toBe(0);
  });
  it('ケアマネ担当者マスタの名前も直し、前の鍵を返す', () => {
    const r = healCareManagerNames([{ office: 'A', name: '鈴木　一郎' }, { office: 'B', name: '佐藤 花子' }]);
    expect(r.managers[0].name).toBe('鈴木 一郎'); expect(r.fixed).toEqual([{ office: 'A', oldKey: 'cm|A|鈴木　一郎' }]);
  });
});

// ★ trial545: 保存の合成でクラウドより減るとき(墓石なし)は止める
describe('pushShrinkGuard', () => {
  const C = { patients: [{ id: 1 }, { id: 2 }, { id: 81 }], dailyLogs: [{ id: 'a' }, { id: 'b' }] };
  it('減っていなければ null', () => {
    expect(pushShrinkGuard({ patients: [{ id: 1 }, { id: 2 }, { id: 81 }], dailyLogs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, C, {}, ['patients', 'dailyLogs'])).toBeNull();
  });
  it('クラウドの利用者が合成後に無い → shrink(どの id か)', () => {
    const g = pushShrinkGuard({ patients: [{ id: 1 }, { id: 2 }], dailyLogs: C.dailyLogs }, C, {}, ['patients', 'dailyLogs']);
    expect(g && g.reason).toBe('shrink'); expect(g.key).toBe('patients'); expect(g.ids).toEqual([81]);
  });
  it('墓石にある id は減ってよい(削除)', () => {
    expect(pushShrinkGuard({ patients: [{ id: 1 }, { id: 2 }], dailyLogs: C.dailyLogs }, C, { patients: { '81': 1 } }, ['patients', 'dailyLogs'])).toBeNull();
  });
  it('記録系も同じ・id の無い行は数えない', () => {
    const g = pushShrinkGuard({ patients: C.patients, dailyLogs: [{ id: 'a' }, { x: 1 }] }, C, {}, ['patients', 'dailyLogs']);
    expect(g && g.key).toBe('dailyLogs'); expect(g.ids).toEqual(['b']);
  });
  it('クラウドが空の配列なら見ない', () => {
    expect(pushShrinkGuard({ patients: [] }, { patients: [] }, {}, ['patients'])).toBeNull();
  });
});

describe('tsuMonScrub(モニタリングの文から、無いものに触れた文を落とす・trial570)', () => {
  it('計画書が無い: 計画に触れた文だけ落ち、ほかは残る', () => {
    const r = tsuMonScrub('今回は計画通りに沿えなかった。運動プログラムには意欲的に取り組まれた。計画書が確認できないため目標の評価は難しい。', { hasPlan: false, hasFitness: true });
    expect(r).toBe('運動プログラムには意欲的に取り組まれた。');
  });
  it('計画書がある: 計画の文は残す', () => {
    const r = tsuMonScrub('通所介護計画に基づきサービスを提供した。概ね計画どおり実施できた。', { hasPlan: true, hasFitness: true });
    expect(r).toBe('通所介護計画に基づきサービスを提供した。概ね計画どおり実施できた。');
  });
  it('体力測定が無い: 「行っていませんが」の文も、測定に触れた文も落ちる', () => {
    const r = tsuMonScrub('体力測定は行っていませんが、歩行の様子は安定している。血圧は平均130mmHgで落ち着いていた。体力測定の数値は確認できなかった。', { hasPlan: true, hasFitness: false });
    expect(r).toBe('血圧は平均130mmHgで落ち着いていた。');
  });
  it('体力測定がある: 残す', () => {
    expect(tsuMonScrub('体力測定では握力が前回より伸びた。', { hasPlan: true, hasFitness: true })).toBe('体力測定では握力が前回より伸びた。');
  });
  it('目標が未設定という断り書きは、計画書の有無にかかわらず落ちる', () => {
    expect(tsuMonScrub('目標が設定されていないため評価は困難。下肢筋力は維持されている。', { hasPlan: true, hasFitness: true })).toBe('下肢筋力は維持されている。');
  });
  it('全部落ちたら空・空は空', () => {
    expect(tsuMonScrub('計画書が未作成。', { hasPlan: false })).toBe(''); expect(tsuMonScrub('', {})).toBe(''); expect(tsuMonScrub(null, {})).toBe('');
  });
  it('改行で区切った文も同じに扱う', () => {
    expect(tsuMonScrub('体力測定は未実施\n運動は継続中', { hasFitness: false, hasPlan: true })).toBe('運動は継続中');
  });
});

describe('売上(salesRecords)の同期(mergeSalesRecords・2026-11-19)', () => {
  it('古い中身の端末が送っても、クラウドにある新しい売上を消さない(月ごとに新しい方)', () => {
    const cloud = [{ month: '2026-10', sales: 2000000, _savedAt: 200 }, { month: '2026-11', sales: 1500000, _savedAt: 300 }];
    const local = [{ month: '2026-10', sales: 1800000, _savedAt: 100 }];
    const r = mergeSalesRecords(local, cloud);
    expect(r).toEqual([{ month: '2026-10', sales: 2000000, _savedAt: 200 }, { month: '2026-11', sales: 1500000, _savedAt: 300 }]);
  });
  it('手元で後から入れた月は手元を採り、クラウドにしか無い月も残す', () => {
    const r = mergeSalesRecords([{ month: '2026-11', sales: 1600000, _savedAt: 400 }], [{ month: '2026-09', sales: 1000000 }, { month: '2026-11', sales: 1500000, _savedAt: 300 }]);
    expect(r.map(x => `${x.month}:${x.sales}`)).toEqual(['2026-09:1000000', '2026-11:1600000']);
  });
  it('時刻が無い(前の版)同士は手元。片方が無ければ空配列扱い', () => {
    expect(mergeSalesRecords([{ month: '2026-01', sales: 5 }], [{ month: '2026-01', sales: 7 }])[0].sales).toBe(5);
    expect(mergeSalesRecords(undefined, [{ month: '2026-01', sales: 7 }])).toEqual([{ month: '2026-01', sales: 7 }]);
    expect(mergeSalesRecords([{ month: '2026-01', sales: 7 }], null)).toEqual([{ month: '2026-01', sales: 7 }]);
  });
});

describe('職員名簿・特記の家族表示・お知らせ既読の同期(2026-11-19)', () => {
  it('職員名簿: 他端末で足した人を残し、同じ人は _savedAt の新しい方、墓石の人は消す', () => {
    const r = mergeStoreMembers([{ id: 'a', name: 'A', _savedAt: 1 }, { id: 'c', name: 'C' }], [{ id: 'a', name: 'A2', _savedAt: 5 }, { id: 'b', name: 'B' }], { c: 123 });
    expect(r.map(m => `${m.id}:${m.name}`)).toEqual(['a:A2', 'b:B']);
  });
  it('特記の家族表示: 利用者×日付ごとに at の新しい方、片方にしか無い印は残す', () => {
    const r = mergeFamilyTokkiOverrides({ p1: { '11月1日': { visible: false, at: 10 } } }, { p1: { '11月1日': { visible: true, at: 20 }, '11月2日': { visible: false, at: 5 } }, p2: { x: { visible: false } } });
    expect(r.p1['11月1日'].visible).toBe(true); expect(r.p1['11月2日'].visible).toBe(false); expect(r.p2.x.visible).toBe(false);
  });
  it('お知らせの既読: 職員ごとに和集合', () => {
    expect(mergeNoticeReads({ s1: ['1', '2'] }, { s1: ['2', '3'], s2: ['9'] })).toEqual({ s1: ['2', '3', '1'], s2: ['9'] });
  });
});

describe('起動直後の控えを見せてよいか bootCacheKeepable(2026-11-22 trial610)', () => {
  const ok = { _sbStoreId: 'store_a', patients: [{ id: 1 }] };
  it('同じ店舗の印があり利用者がいれば見せる', () => { expect(bootCacheKeepable(ok, 'store_a', false)).toBe(true); });
  it('店舗が変わったときは見せない(空にする)', () => { expect(bootCacheKeepable(ok, 'store_a', true)).toBe(false); });
  it('控えの店舗の印が無い・違うときは見せない', () => {
    expect(bootCacheKeepable({ patients: [{ id: 1 }] }, 'store_a', false)).toBe(false);
    expect(bootCacheKeepable({ _sbStoreId: 'store_b', patients: [{ id: 1 }] }, 'store_a', false)).toBe(false);
    expect(bootCacheKeepable({ _sbStoreId: null, patients: [{ id: 1 }] }, 'store_a', false)).toBe(false);
  });
  it('利用者 0・控えなし・店舗なしは見せない', () => {
    expect(bootCacheKeepable({ _sbStoreId: 'store_a', patients: [] }, 'store_a', false)).toBe(false);
    expect(bootCacheKeepable(null, 'store_a', false)).toBe(false);
    expect(bootCacheKeepable(ok, '', false)).toBe(false);
  });
  it('見せるときも関所は止まる(_sbStoreId null → not-loaded)', () => {
    expect(pushEmptyGuard('store_a', { ...ok, _sbStoreId: null, _bootCache: true }, { patients: [{ id: 1 }, { id: 2 }] })).toEqual({ reason: 'not-loaded', lp: 1, cp: 2 });
  });
});

import { mergeObjKeys, pickObjNewer } from './logic.js';
describe('1125d 運動の○×の合成(mergeObjKeys / pickObjNewer)', () => {
  it('別端末が後に保存した記録の空欄(キーあり・空)で、こちらの○が消えない(項目の時刻はこちらが新しい)', () => {
    // A(こちら): ○を付けて exercises の時刻 T4 / B(別端末): 体温だけ保存(記録全体は新しいが exercises の時刻は古い T1)
    const a = { k1: '○', k2: '○' }, b = { k1: '○', k2: '' };
    const pk = pickObjNewer(false /* 記録全体では B が新しい */, true, 4000, 1000);
    expect(pk).toEqual({ aNewer: true, strict: true });
    expect(mergeObjKeys(pk.aNewer ? b : a, pk.aNewer ? a : b, pk.strict)).toEqual({ k1: '○', k2: '○' });
  });
  it('こちらで○を消した(厳密に新しい空)は相手に反映される', () => {
    const a = { k1: '' }, b = { k1: '○' };
    const pk = pickObjNewer(true, true, 5000, 1000);
    expect(mergeObjKeys(pk.aNewer ? b : a, pk.aNewer ? a : b, pk.strict)).toEqual({ k1: '' });
  });
  it('項目の時刻がどちらにも無いときは従来どおり記録全体の時刻で決める', () => {
    expect(pickObjNewer(true, false, 0, 0)).toEqual({ aNewer: true, strict: false });
    const a = { k1: '○' }, b = { k1: '', k2: '×' };
    const pk = pickObjNewer(true, false, 0, 0);
    expect(mergeObjKeys(pk.aNewer ? b : a, pk.aNewer ? a : b, pk.strict)).toEqual({ k1: '○', k2: '×' }); // 同点の空は消さない
  });
  it('触っていない項目はキーが無いので相手の値が残る', () => {
    expect(mergeObjKeys({ k1: '○', k2: '×' }, { k3: '○' }, true)).toEqual({ k1: '○', k2: '×', k3: '○' });
  });
});

import { applyDueInsurance } from './logic.js';
describe('applyDueInsurance(開始日が来た予定を利用者マスタへ移す・1128a)', () => {
  const T = '2026-11-27';
  it('値が変わる予定は、開始日が来たら移す。まだ先の予定は移さない', () => {
    const p1 = { id: 1, careLevel: '要介護1', careLevelFrom: '2025-11-01', careLevelTo: '2026-10-31', careLevelHistory: [{ value: '要介護1', from: '2025-11-01', to: '2026-11-01' }, { value: '要介護2', from: '2026-11-01', to: '2027-10-31' }] };
    const p2 = { id: 2, careLevel: '要介護1', careLevelFrom: '2025-12-01', careLevelTo: '2026-11-30', careLevelHistory: [{ value: '要介護3', from: '2026-12-01', to: '2027-11-30' }] };
    const r = applyDueInsurance([p1, p2], T);
    expect(r.changed).toBe(true); expect(r.n).toBe(1);
    expect(r.patients[0]).toMatchObject({ careLevel: '要介護2', careLevelFrom: '2026-11-01', careLevelTo: '2027-10-31' });
    expect(r.patients[1]).toBe(p2); // 変わらない人は同じ参照
    expect(applyDueInsurance(r.patients, T).changed).toBe(false); // 2 回目は何もしない
  });
  it('値が同じ認定更新: 利用者マスタの期間が終わっていて、開始日が 90 日以内なら移す(前の期間に戻っていた方)', () => {
    const p = { id: 1, careLevel: '要介護1', careLevelFrom: '2025-10-22', careLevelTo: '2026-10-31', careLevelHistory: [{ value: '要介護1', from: '2025-10-22', to: '2026-11-01' }, { value: '要介護1', from: '2026-11-01', to: '2027-10-31', note: '認定更新' }] };
    const r = applyDueInsurance([p], T);
    expect(r.patients[0]).toMatchObject({ careLevel: '要介護1', careLevelFrom: '2026-11-01', careLevelTo: '2027-10-31' });
  });
  it('値が同じ認定更新: 利用者マスタの期間がまだ続いている(後から期間を直した)方には触らない', () => {
    const p = { id: 1, careLevel: '要介護1', careLevelFrom: '2026-10-01', careLevelTo: '2027-09-30', careLevelHistory: [{ value: '要介護1', from: '2026-11-01', to: '2027-10-31', note: '認定更新' }, { value: '要介護1', from: '2026-10-01', to: '2027-09-30', note: '認定更新' }] };
    expect(applyDueInsurance([p], T).changed).toBe(false);
  });
  it('値が同じ認定更新: 開始日が 90 日より前の古い履歴・終了日が空・日付の形が崩れている方には触らない', () => {
    const old = { id: 1, careLevel: '要介護1', careLevelFrom: '2025-04-01', careLevelTo: '2026-03-31', careLevelHistory: [{ value: '要介護1', from: '2026-04-01', to: '2027-03-31' }] };
    const noTo = { id: 2, careLevel: '要介護1', careLevelFrom: '2025-10-22', careLevelTo: '', careLevelHistory: [{ value: '要介護1', from: '2026-11-01', to: '2027-10-31' }] };
    const bad = { id: 3, careLevel: '要介護1', careLevelFrom: 'R7.10.22', careLevelTo: '2026-10-31', careLevelHistory: [{ value: '要介護2', from: '2026-11-01', to: '2027-10-31' }] };
    const badH = { id: 4, careLevel: '要介護1', careLevelFrom: '2025-10-22', careLevelTo: '2026-10-31', careLevelHistory: [{ value: '要介護2', from: '令和8年11月1日' }, null, { value: '', from: '2026-11-01' }] };
    expect(applyDueInsurance([old, noTo, bad, badH], T).changed).toBe(false);
  });
  it('負担割合も同じ決まり。前の期間の終了日は、新しい開始日より前なら残さない(1129a)', () => {
    const p = { id: 1, costBurden: '90%', costBurdenFrom: '2025-08-01', costBurdenTo: '2026-07-31', costBurdenHistory: [{ value: '80%', from: '2026-11-01', to: null }] };
    const r = applyDueInsurance([p], T);
    expect(r.patients[0]).toMatchObject({ costBurden: '80%', costBurdenFrom: '2026-11-01', costBurdenTo: '' });
    const q = { id: 2, costBurden: '90%', costBurdenFrom: '2025-08-01', costBurdenTo: '2027-07-31', costBurdenHistory: [{ value: '80%', from: '2026-11-01', to: null }] };
    expect(applyDueInsurance([q], T).patients[0]).toMatchObject({ costBurden: '80%', costBurdenFrom: '2026-11-01', costBurdenTo: '2027-07-31' });
  });
});

import { cmContactPatch } from './logic.js';
describe('applyDueInsurance: 担当ケアマネの変更予定(1129a)', () => {
  const T = '2026-12-01';
  const ctx = { cmOffices: [{ name: 'A事業所', fax: '03-0000-0001' }, { name: 'B事業所', fax: '03-0000-0002' }, { name: 'C事業所' }], careManagers: [{ office: 'B事業所', name: '担当B', phone: '03-0000-1002' }, { office: 'A事業所', name: '担当A', phone: '03-0000-1001' }] };
  const base = { id: 1, cmOffice: 'A事業所', cmName: '担当A', cmFax: '03-0000-0001', cmPhone: '03-0000-1001', cmOfficePhone: '03-0000-9001' };
  it('画面の「担当を変更」で前もって入れた行(終了日なし)は、開始日が来たら移す。FAX・電話は新しい事業所のもの・前の行は前日で閉じる', () => {
    const p = { ...base, cmHistory: [{ office: 'A事業所', name: '担当A', from: '2025-04-01', to: null, note: '' }, { office: 'B事業所', name: '担当B', from: '2026-12-01', to: null, note: '担当変更' }] };
    expect(applyDueInsurance([p], '2026-11-30', 90, ctx).changed).toBe(false); // 前の日はまだ
    const r = applyDueInsurance([p], T, 90, ctx);
    expect(r.changed).toBe(true);
    expect(r.patients[0]).toMatchObject({ cmOffice: 'B事業所', cmName: '担当B', cmFax: '03-0000-0002', cmPhone: '03-0000-1002', cmOfficePhone: '' });
    expect(r.patients[0].cmHistory).toEqual([{ office: 'A事業所', name: '担当A', from: '2025-04-01', to: '2026-11-30', note: '' }, { office: 'B事業所', name: '担当B', from: '2026-12-01', to: null, note: '担当変更' }]);
    expect(applyDueInsurance(r.patients, T, 90, ctx).changed).toBe(false); // 2 回目は何もしない
  });
  it('空白だけの違い(姓と名の間が全角・空白なし)は同じ担当として何もしない', () => {
    const p = { ...base, cmName: '担当 A', cmHistory: [{ office: 'A事業所', name: '担当\u3000A', from: '2026-11-20', to: null, note: '' }] };
    expect(applyDueInsurance([p], T, 90, ctx).changed).toBe(false);
    const q = { ...base, cmName: '担当 A', cmHistory: [{ office: 'A事業所', name: '担当A', from: '2026-11-20', to: null, note: '' }] };
    expect(applyDueInsurance([q], T, 90, ctx).changed).toBe(false);
  });
  it('担当者の電話は、名簿に直通があれば直通', () => {
    const c2 = { ...ctx, careManagers: [{ office: 'B事業所', name: '担当B', phone: '03-0000-1002', phoneDirect: '03-0000-1999' }] };
    const p = { ...base, cmHistory: [{ office: 'A事業所', name: '担当A', from: '2025-04-01', to: null }, { office: 'B事業所', name: '担当B', from: '2026-12-01', to: null }] };
    expect(applyDueInsurance([p], T, 90, c2).patients[0].cmPhone).toBe('03-0000-1999');
  });
  it('履歴が予定の 1 行だけ(前の担当の行が無い)でも移す。名簿に無い事業所は FAX・電話の控えを空にする(前の事業所の番号を残さない)', () => {
    const p = { ...base, cmHistory: [{ office: 'C事業所', name: '担当C', from: '2026-11-15', to: null }] };
    const r = applyDueInsurance([p], T, 90, ctx);
    expect(r.patients[0]).toMatchObject({ cmOffice: 'C事業所', cmName: '担当C', cmFax: '', cmPhone: '' });
    const noCtx = applyDueInsurance([p], T);
    expect(noCtx.patients[0]).toMatchObject({ cmOffice: 'C事業所', cmName: '担当C', cmFax: '', cmPhone: '' });
  });
  it('同じ事業所で担当者だけ変わるときは FAX の控えを残す', () => {
    const p = { ...base, cmHistory: [{ office: 'A事業所', name: '担当Z', from: '2026-12-01', to: null }] };
    const r = applyDueInsurance([p], T, 90, ctx);
    expect(r.patients[0]).toMatchObject({ cmOffice: 'A事業所', cmName: '担当Z', cmFax: '03-0000-0001', cmPhone: '', cmOfficePhone: '03-0000-9001' });
  });
  it('移さない: まだ先・90 日より前の行・終わった担当・担当を開始日の当日以降に直している・いまと同じ', () => {
    const future = { ...base, cmHistory: [{ office: 'B事業所', name: '担当B', from: '2026-12-02', to: null }] };
    const old = { ...base, cmHistory: [{ office: 'B事業所', name: '担当B', from: '2026-08-01', to: null }] };
    const ended = { ...base, cmHistory: [{ office: 'B事業所', name: '担当B', from: '2026-11-01', to: '2026-11-20' }] };
    const badTo = { ...base, cmHistory: [{ office: 'B事業所', name: '担当B', from: '2026-11-01', to: '11/20' }] };
    const after = { ...base, _fieldTs: { cmOffice: Date.UTC(2026, 10, 30, 15, 30) }, cmHistory: [{ office: 'B事業所', name: '担当B', from: '2026-12-01', to: null }] }; // 日本時間 12/1 0:30 に担当を直した
    const same = { ...base, cmHistory: [{ office: 'A事業所', name: '担当A', from: '2026-11-10', to: null }] };
    const noOffice = { ...base, cmHistory: [{ office: '', name: '担当B', from: '2026-11-10', to: null }, null, { office: 'B事業所', name: '担当B', from: '令和8年11月1日' }] };
    expect(applyDueInsurance([future, old, ended, badTo, after, same, noOffice], T, 90, ctx).changed).toBe(false);
  });
  it('担当を直したのが開始日より前なら移す(予定を入れたあとに名簿の名前を直した など)', () => {
    const p = { ...base, _fieldTs: { cmOffice: Date.UTC(2026, 10, 30, 14, 59), cmName: Date.UTC(2026, 10, 1) }, cmHistory: [{ office: 'B事業所', name: '担当B', from: '2026-12-01', to: null }] }; // 日本時間 11/30 23:59
    expect(applyDueInsurance([p], T, 90, ctx).patients[0]).toMatchObject({ cmOffice: 'B事業所', cmName: '担当B' });
  });
  it('開始日が来ている行が 2 つあれば新しい方。その先の予定の行は触らない', () => {
    const p = { ...base, cmHistory: [{ office: 'B事業所', name: '担当B', from: '2026-11-01', to: null }, { office: 'C事業所', name: '担当C', from: '2026-11-20', to: null }, { office: 'A事業所', name: '担当A', from: '2027-01-01', to: null }] };
    const r = applyDueInsurance([p], T, 90, ctx);
    expect(r.patients[0]).toMatchObject({ cmOffice: 'C事業所', cmName: '担当C' });
    expect(r.patients[0].cmHistory.map(h => h.to)).toEqual(['2026-11-19', null, null]);
  });
  it('cmContactPatch: 変わらないときは何も返さない', () => {
    expect(cmContactPatch(base, 'A事業所', '担当A', ctx)).toEqual({});
    expect(cmContactPatch(base, 'B事業所', '担当B', ctx)).toEqual({ cmFax: '03-0000-0002', cmOfficePhone: '', cmPhone: '03-0000-1002' });
  });
  it('一覧でない・今日の形が違うときは何もしない', () => {
    expect(applyDueInsurance(null, T)).toEqual({ patients: [], changed: false, n: 0 });
    const ps = [{ id: 1 }]; expect(applyDueInsurance(ps, '2026/11/27').patients).toBe(ps);
  });
});

// ★ 2026-11-30 trial666: 名刺の写真は「写真置き場にある方」を採る
import { cmCardsPreferStored, cmCardsInline } from './logic.js';
describe('cmCardsPreferStored(名刺の置き場所)', () => {
  const B64 = 'data:image/jpeg;base64,AAAA';
  const inl = (id) => ({ id, data: B64, name: 'a.jpg', type: 'image/jpeg', uploadedAt: '2026年11月1日' });
  const sto = (id, path) => ({ id, storagePath: path, name: 'a.jpg', type: 'image/jpeg', uploadedAt: '2026年11月1日' });
  it('同じ名刺が片方は写真置き場にあるとき、写真そのものを捨てて置き場所を採る', () => {
    const mine = [{ office: 'A事業所', name: '担当A', phone: '03-0000-0000', businessCard: [inl(1.5), inl(2.25)] }];
    const other = [{ office: 'A事業所', name: '担当A', businessCard: [sto(1.5, 'misc/cm/aa.jpg')] }];
    const r = cmCardsPreferStored(mine, other);
    expect(r).not.toBe(mine);
    expect(r[0].businessCard[0]).toEqual(sto(1.5, 'misc/cm/aa.jpg'));
    expect(r[0].businessCard[0].data).toBeUndefined();
    expect(r[0].businessCard[1]).toBe(mine[0].businessCard[1]); // まだ移っていない名刺はそのまま
    expect(r[0].phone).toBe('03-0000-0000');
  });
  it('担当者の名前が変わっていても、名刺の番号で見分ける', () => {
    const mine = [{ office: 'A事業所', name: '担当A 改', businessCard: [inl(7)] }];
    const other = [{ office: 'A事業所', name: '担当A', businessCard: [sto(7, 'misc/cm/bb.jpg')] }];
    expect(cmCardsPreferStored(mine, other)[0].businessCard[0].storagePath).toBe('misc/cm/bb.jpg');
  });
  it('こちらで消した名刺は戻さない・こちらで足した名刺は残す', () => {
    const mine = [{ office: 'A事業所', name: '担当A', businessCard: [inl(3)] }];
    const other = [{ office: 'A事業所', name: '担当A', businessCard: [sto(1, 'misc/cm/aa.jpg'), sto(2, 'misc/cm/bb.jpg')] }];
    const r = cmCardsPreferStored(mine, other);
    expect(r).toBe(mine); expect(r[0].businessCard.length).toBe(1);
  });
  it('こちらがすでに写真置き場のときは変えない(相手が別の置き場所でも)', () => {
    const mine = [{ office: 'A事業所', name: '担当A', businessCard: [sto(1, 'misc/cm/mine.jpg')] }];
    const other = [{ office: 'A事業所', name: '担当A', businessCard: [sto(1, 'misc/cm/other.jpg')] }];
    expect(cmCardsPreferStored(mine, other)).toBe(mine);
    const other2 = [{ office: 'A事業所', name: '担当A', businessCard: [inl(1)] }];
    expect(cmCardsPreferStored(mine, other2)).toBe(mine);
  });
  it('変えるものが無い・一覧でないときはそのまま返す', () => {
    const mine = [{ office: 'A事業所', name: '担当A', businessCard: [inl(1)] }, { office: 'A事業所', name: '担当B' }, null];
    expect(cmCardsPreferStored(mine, [])).toBe(mine);
    expect(cmCardsPreferStored(mine, undefined)).toBe(mine);
    expect(cmCardsPreferStored(undefined, mine)).toBeUndefined();
    expect(cmCardsPreferStored(mine, [{ office: 'A事業所', name: '担当B', businessCard: [sto(9, 'misc/cm/zz.jpg')] }, null])).toBe(mine);
  });
  it('cmCardsInline は写真そのものが入っている名刺だけを並べる', () => {
    const list = [{ name: '担当A', businessCard: [inl(1), sto(2, 'misc/cm/aa.jpg'), { id: 3, data: '' }, { data: B64 }] }, { name: '担当B' }, null, { name: '担当C', businessCard: [inl(4)] }];
    expect(cmCardsInline(list).map(b => b.id)).toEqual([1, 4]);
    expect(cmCardsInline(null)).toEqual([]);
  });
});


describe('trial801 最終更新に 職員の名前(_lastSyncBy)', () => {
  it('職員の名前だけが違うときは 書かなくてよい(空回りしない)', () => {
    const cloud = { patients: [{ id: 1 }], _lastSync: { device: 'iPad（Safari）', at: 10 }, _lastSyncBy: { staff: '職員A', at: 10 } };
    const next = { patients: [{ id: 1 }], _lastSync: { device: 'Windows（Edge）', at: 20 }, _lastSyncBy: { staff: '職員B', at: 20 } };
    expect(sameStateIgnoringMeta(next, cloud)).toBe(true);
    expect(sameStateIgnoringMeta({ patients: [{ id: 1 }], _lastSync: { device: 'x', at: 30 } }, cloud)).toBe(true);
  });
  it('時刻が合うときだけ 名前を足す', () => {
    expect(tsuLastSyncOf({ _lastSync: { device: 'iPad（Safari）', at: 10 }, _lastSyncBy: { staff: '職員A', at: 10 } })).toEqual({ device: 'iPad（Safari）', at: 10, staff: '職員A' });
    expect(tsuLastSyncOf({ _lastSync: { device: '受付の PC', at: 20 }, _lastSyncBy: { staff: '職員A', at: 10 } })).toEqual({ device: '受付の PC', at: 20 });
    expect(tsuLastSyncOf({ _lastSync: { device: '受付の PC', at: 20 } })).toEqual({ device: '受付の PC', at: 20 });
    expect(tsuLastSyncOf({})).toBe(null);
    expect(tsuLastSyncOf(null)).toBe(null);
  });
  it('_lastSync の中に名前が入っていても 出さない(置き場所は _lastSyncBy だけ)', () => {
    expect(tsuLastSyncOf({ _lastSync: { device: 'd', at: 5, staff: '職員C' } })).toEqual({ device: 'd', at: 5 });
  });
});

describe('trial802 計画書の 経緯・意向を フェイスシートの空いている欄へ', () => {
  const P = (fs) => [{ id: 1, name: '見本 一', personalFile: { faceSheet: fs || {} } }, { id: 2, name: '見本 二' }];
  it('空いている欄にだけ入れる', () => {
    const out = backfillFaceSheetText(P({}), 1, { keii: '退院後、体力が落ちたため', honninKibou: '歩いて買い物に行きたい', kazokuKibou: '転ばないでほしい' });
    expect(out[0].personalFile.faceSheet.lifeHistory).toBe('退院後、体力が落ちたため');
    expect(out[0].personalFile.faceSheet.needs).toBe('本人：歩いて買い物に行きたい\n家族：転ばないでほしい');
    expect(out[1]).toEqual({ id: 2, name: '見本 二' });
  });
  it('本人の希望だけなら 見出しを付けない・家族だけなら「家族：」', () => {
    expect(backfillFaceSheetText(P({}), 1, { honninKibou: '歩きたい' })[0].personalFile.faceSheet.needs).toBe('歩きたい');
    expect(backfillFaceSheetText(P({}), 1, { kazokuKibou: '元気でいてほしい' })[0].personalFile.faceSheet.needs).toBe('家族：元気でいてほしい');
  });
  it('入っている欄は 変えない(何も変わらなければ null)', () => {
    expect(backfillFaceSheetText(P({ lifeHistory: '前からの文', needs: '前からの意向' }), 1, { keii: '新しい文', honninKibou: '新しい' })).toBe(null);
    const out = backfillFaceSheetText(P({ currentSituation: '週 2 回 通っている' }), 1, { keii: '経緯の文', honninKibou: '歩きたい' });
    expect(out[0].personalFile.faceSheet.lifeHistory).toBeUndefined(); expect(out[0].personalFile.faceSheet.needs).toBe('歩きたい');
    expect(backfillFaceSheetText(P({}), 1, {})).toBe(null); expect(backfillFaceSheetText(P({}), 9, { keii: 'x' })).toBe(null);
  });
  it('400 字まで', () => { expect(backfillFaceSheetText(P({}), 1, { keii: 'あ'.repeat(500) })[0].personalFile.faceSheet.lifeHistory.length).toBe(400); });
});
