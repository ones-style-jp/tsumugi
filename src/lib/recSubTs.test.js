import { describe, it, expect, vi } from 'vitest';

// syncOps.js は通信の部品(supabase.js)を読み込むので、にせものに差し替える(送る行を作る計算 diffRecordRows だけ使う)
vi.mock('./supabase.js', () => ({
  supabase: null, isSupabaseEnabled: false, oplogState: {}, markOplogWritable: () => {}, syncLog: () => {},
  syncHealth: {}, syncNow: () => Date.now(), hasPortalToken: () => false, portalApi: async () => null,
}));

import {
  mergeRecTs, receiveRow, noteSeen, stampSubKeys, subStampsFor, pendFromRow, createSubPend, maxSubTs, subTsKey,
  SUBPEND_LS, SUBPEND_IDB, SUBPEND_GRACE_MS, SUBPEND_MAX_AGE_MS, SUBPEND_MAX_BUMPS,
} from './recSubTs.js';
import { mergePendingRow } from './pendRowMerge.js';
import { diffRecordRows } from './syncOps.js';

// ---------- 前の版(2026-12-04 まで)の合わせ方。鍵ごとの時刻が無い記録は、これと同じ結果でなければならない ----------
const oldMerge = (base, incoming) => {
  const b = base || {}, inc = incoming || {};
  const bF = (b._fieldTs && typeof b._fieldTs === 'object') ? b._fieldTs : {};
  const iF = (inc._fieldTs && typeof inc._fieldTs === 'object') ? inc._fieldTs : {};
  const out = { ...b };
  Object.keys(inc).forEach(k => {
    if (k === 'id' || k === '_savedAt' || k === '_fieldTs') return;
    const iv = inc[k], bv = b[k];
    const ift = Number(iF[k]) || 0, bft = Number(bF[k]) || 0;
    const iObj = iv && typeof iv === 'object' && !Array.isArray(iv);
    const bObj = bv && typeof bv === 'object' && !Array.isArray(bv);
    if (iObj || bObj) {
      const bo = bObj ? bv : {}, io = iObj ? iv : {};
      if (ift > bft) { const m = { ...bo }; Object.keys(io).forEach(kk => { m[kk] = io[kk]; }); out[k] = m; return; }
      if (bft > ift) return;
      const m = { ...bo };
      Object.keys(io).forEach(kk => { const v2 = io[kk]; if (v2 !== undefined && v2 !== '') m[kk] = v2; else if (!(kk in m)) m[kk] = v2; });
      out[k] = m; return;
    }
    if (ift > bft) { out[k] = iv; return; }
    if (bft > ift) return;
    if (iv !== undefined && iv !== '') out[k] = iv;
  });
  const mf = { ...bF };
  Object.keys(iF).forEach(k => { const t = Number(iF[k]) || 0; if (t > (Number(mf[k]) || 0)) mf[k] = t; });
  if (Object.keys(mf).length) out._fieldTs = mf;
  return out;
};

// ---------- サーバーの upsert_ticket_records を写したもの(docs/sql/data_protection_3_functions_guarded.sql) ----------
const _jt = (v) => v === null || v === undefined ? 'null' : Array.isArray(v) ? 'array' : typeof v;
const _sEmpty = (v) => v === undefined || v === null || (typeof v === 'string' && v === '') || (typeof v === 'boolean' && !v) || (_jt(v) === 'object' && Object.keys(v).length === 0);
const _big = (v) => (v === undefined || v === null || v === '') ? null : Number(v);
function mkServer() {
  const rows = new Map(); let seq = 0;
  const j = (x) => JSON.parse(JSON.stringify(x));
  const hist = [];   // これまでの行の状態(古い状態の行が後から届く形を試す)
  return {
    rows, hist,
    seq: () => seq,
    upsert(list) {
      list.forEach(r0 => {
        const r = j(r0); const id = String(r.id); const vNew = r.data || {};
        const cur = rows.get(id);
        if (!cur) { rows.set(id, { id, patient_id: r.patientId ?? null, data: vNew, seq: ++seq }); hist.push({ ...j(vNew), id, _savedAt: seq }); return; }
        const vOld = cur.data || {}; const oldFt = vOld._fieldTs || {}; const newFt = vNew._fieldTs || {};
        let out = { ...vOld };
        Object.keys(vNew).forEach(k => {
          if (k === '_fieldTs') return;
          const vInc = vNew[k], vCur = vOld[k];
          const tInc = _big(newFt[k]), tOld = _big(oldFt[k]);
          const incEmpty = _sEmpty(vInc), curEmpty = _sEmpty(vCur);
          const put = () => { out[k] = (_jt(vInc) === 'object' && _jt(vCur) === 'object') ? { ...vCur, ...vInc } : vInc; };
          if (tOld === null) { if (!incEmpty || tInc !== null) put(); }
          else if (tInc !== null && tInc > tOld) put();
          else if (tInc !== null && tInc === tOld) { if (!incEmpty) put(); }
          else if (tInc === null) { if (!incEmpty && curEmpty) out[k] = vInc; }
        });
        const ft = { ...oldFt };
        Object.keys(newFt).forEach(k => { if ((_big(newFt[k]) || 0) > (_big(oldFt[k]) || 0)) ft[k] = newFt[k]; });
        if (Object.keys(ft).length) out._fieldTs = ft;
        rows.set(id, { ...cur, data: out, seq: ++seq });
        hist.push({ ...j(out), id, _savedAt: seq });
      });
    },
    since(cursor) { return [...rows.values()].filter(r => r.seq > cursor).sort((a, b) => a.seq - b.seq).map(r => ({ rec: { ...j(r.data), id: r.id, _savedAt: r.seq }, seq: r.seq })); },
    rec(id) { const r = rows.get(String(id)); return r ? { ...j(r.data), id: r.id } : null; },
  };
}

const R = (o, fts) => ({ id: 'tr_1', patientId: 1, date: '12月7日', year: 2026, ...o, ...(fts ? { _fieldTs: fts } : {}) });

describe('鍵ごとの時刻の道具', () => {
  it('stampSubKeys: 変わった鍵だけ刻み、刻んだ数を返す(空と未入力は同じ)', () => {
    const f = {};
    expect(stampSubKeys(f, 'exercises', { a: '○', b: '' }, { a: '○', b: '○', c: '' }, 50)).toBe(1);
    expect(f).toEqual({ 'exercises#b': 50 });
    expect(stampSubKeys(f, 'exercises', { a: '○' }, { a: '○', z: '' }, 60)).toBe(0);
    expect(stampSubKeys(f, 'exercises', { a: '○' }, {}, 70)).toBe(1);       // 鍵が消えた = 消した
    expect(f['exercises#a']).toBe(70);
    expect(stampSubKeys(f, 'tokki', 'x', 'y', 80)).toBe(0);                  // 入れ物でなければ何もしない
    expect(stampSubKeys({}, 'exercises', undefined, { a: '○', b: '' }, 90)).toBe(1);
  });
  it('subStampsFor / maxSubTs / pendFromRow', () => {
    const f = { exercises: 9, 'exercises#a': 5, 'exercises#b': 7, 'tokki': 3 };
    expect(subStampsFor(f, 'exercises', { a: '○', c: '○' })).toEqual({ 'exercises#a': 5 });
    expect(subStampsFor(f, 'tokki', 'x')).toEqual({});
    expect(maxSubTs(f, 'exercises')).toBe(7);
    expect(maxSubTs(f, 'tokki')).toBe(0);
    const ent = {};
    const row = { id: 'tr_1', data: { exercises: { a: '○', b: '' }, tokki: 'x', _fieldTs: { exercises: 7, 'exercises#a': 5, 'exercises#b': 7, tokki: 7 } } };
    expect(pendFromRow(ent, row, 7, 1234)).toBe(1);                          // この保存(7)で刻んだ鍵だけ
    expect(ent).toEqual({ 'exercises#b': { t: 7, v: '', at: 1234 } });
    expect(pendFromRow({}, row, 0, 1)).toBe(0);
  });
});

describe('mergeRecTs: 鍵ごとの時刻が無い記録は、前の版と同じ結果', () => {
  // 乱数(種つき)で記録を作って比べる
  const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  it('2,000 組で一致する', () => {
    const r = rnd(20261205);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const val = () => pick(['', '○', '△', undefined, null, '10分']);
    const obj = () => { const o = {}; ['u1', 'u2', 'u3', 'u4'].forEach(k => { if (r() < 0.7) o[k] = val(); }); return o; };
    const rec = () => {
      const o = { id: 'x', _savedAt: 1 }; const f = {};
      if (r() < 0.9) { o.exercises = r() < 0.1 ? '' : obj(); if (r() < 0.7) f.exercises = Math.floor(r() * 5); }
      if (r() < 0.6) { o.individualExercises = obj(); if (r() < 0.5) f.individualExercises = Math.floor(r() * 5); }
      if (r() < 0.8) { o.tokki = pick(['', 'a', 'b']); if (r() < 0.7) f.tokki = Math.floor(r() * 5); }
      if (r() < 0.5) { o.bpRe = pick([[], [1], [1, 2]]); if (r() < 0.7) f.bpRe = Math.floor(r() * 5); }
      if (r() < 0.8) o._fieldTs = f;
      return o;
    };
    for (let i = 0; i < 2000; i++) {
      const a = rec(), b = rec();
      expect(mergeRecTs(a, b)).toEqual(oldMerge(a, b));
      expect(mergeRecTs(a, b, { subTie: 'incoming' })).toEqual(oldMerge(a, b));
      expect(mergeRecTs(a, b, { subTie: 'base' })).toEqual(oldMerge(a, b));
    }
  });
});

describe('mergeRecTs: 入れ物の項目は鍵ごと', () => {
  it('届いた行の方が新しくても、手元で後から付けた別の鍵は消えない', () => {
    const local = R({ exercises: { u1: '○', u2: '', u3: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '', u2: '○', u3: '○' } }, { exercises: 200, 'exercises#u2': 200 });
    const m = mergeRecTs(local, server, { subTie: 'incoming' });
    expect(m.exercises).toEqual({ u1: '○', u2: '○', u3: '○' });
    expect(m._fieldTs).toMatchObject({ exercises: 200, 'exercises#u1': 100, 'exercises#u2': 200 });
  });
  it('同じ鍵は鍵の時刻が新しい方(消した印も)', () => {
    const local = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '' } }, { exercises: 200, 'exercises#u1': 200 });
    expect(mergeRecTs(local, server, { subTie: 'incoming' }).exercises).toEqual({ u1: '' });
    expect(mergeRecTs(server, local, { subTie: 'base' }).exercises).toEqual({ u1: '' });
  });
  it('鍵の時刻が同じで値が違えば、クラウドの行の側', () => {
    const local = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '' } }, { exercises: 100, 'exercises#u1': 100 });
    expect(mergeRecTs(local, server, { subTie: 'incoming' }).exercises.u1).toBe('');
    expect(mergeRecTs(server, local, { subTie: 'base' }).exercises.u1).toBe('');
  });
  it('古い版の端末が後から丸ごと書いた(項目の時刻だけ新しい)ときは、その項目の時刻で比べる', () => {
    const local = R({ exercises: { u1: '○', u2: '○' } }, { exercises: 100, 'exercises#u1': 100, 'exercises#u2': 90 });
    const server = R({ exercises: { u1: '', u2: '○' } }, { exercises: 300, 'exercises#u1': 100 }); // 古い版が 300 で u1 を消した
    const m = mergeRecTs(local, server, { subTie: 'incoming' });
    expect(m.exercises).toEqual({ u1: '', u2: '○' });
    // 逆に、手元の鍵の時刻の方が新しければ手元
    const local2 = R({ exercises: { u1: '○' } }, { exercises: 400, 'exercises#u1': 400 });
    expect(mergeRecTs(local2, server, { subTie: 'incoming' }).exercises.u1).toBe('○');
  });
  it('1 つの値の項目はこれまでどおり(新しい方・同じなら空でない方)', () => {
    const a = R({ tokki: 'a', temp: '' }, { tokki: 5 });
    const b = R({ tokki: '', temp: '36.5' }, { tokki: 9 });
    const m = mergeRecTs(a, b, { subTie: 'incoming' });
    expect(m.tokki).toBe(''); expect(m.temp).toBe('36.5');
  });
});

describe('receiveRow: この端末が送った鍵は、届いたと確かめるまで残す', () => {
  const pe = (sk, t, v, at = 1000) => ({ [sk]: { t, v, at } });
  it('送る前に、ほかの端末の行が届いた(○ はまだ送っていない)→ 手元の ○ は残り、送り直しはしない(これから送る行に入っている)', () => {
    const local = R({ exercises: { u1: '○', u2: '' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '', u2: '○' } }, { exercises: 200, 'exercises#u2': 200 });
    const queued = { id: 'tr_1', data: { exercises: { u1: '○' }, _fieldTs: { exercises: 100, 'exercises#u1': 100 } } };
    const r = receiveRow(local, server, pe('exercises#u1', 100, '○'), { queued, now: 999999 });
    expect(r.merged.exercises).toEqual({ u1: '○', u2: '○' });
    expect(r.reassert).toBe(null);
    expect(r.pend).toEqual(pe('exercises#u1', 100, '○'));
    expect(r.pendChanged).toBe(false);
  });
  it('サーバーが古い行として受け取らなかった(鍵の時刻だけ記録)→ 鍵の時刻を 1 つ進めて、その鍵だけ送り直す', () => {
    const local = R({ exercises: { u1: '○', u2: '○' } }, { exercises: 200, 'exercises#u1': 100, 'exercises#u2': 200 });
    const server = R({ exercises: { u1: '', u2: '○' } }, { exercises: 200, 'exercises#u2': 200, 'exercises#u1': 100 });
    const r = receiveRow(local, server, pe('exercises#u1', 100, '○'), { now: 1001 });
    expect(r.merged.exercises).toEqual({ u1: '○', u2: '○' });
    expect(r.reassert).toEqual({ id: 'tr_1', patientId: 1, recDate: null, data: { exercises: { u1: '○' }, _fieldTs: { 'exercises#u1': 101, exercises: 200 } } });
    expect(r.pend['exercises#u1'].t).toBe(101);
    expect(r.pendChanged).toBe(true);
    // 送り直しが入ったあとの行 → 届いたので控えを外す
    const server2 = R({ exercises: { u1: '○', u2: '○' } }, { exercises: 200, 'exercises#u2': 200, 'exercises#u1': 101 });
    const r2 = receiveRow(r.merged, server2, r.pend, { now: 1002 });
    expect(r2.pend).toBe(null); expect(r2.reassert).toBe(null); expect(r2.pendChanged).toBe(true);
    expect(r2.merged.exercises).toEqual({ u1: '○', u2: '○' });
  });
  it('消した印(空)も同じように送り直す', () => {
    const local = R({ exercises: { u3: '', u2: '○' } }, { exercises: 200, 'exercises#u3': 100, 'exercises#u2': 200 });
    const server = R({ exercises: { u3: '○', u2: '○' } }, { exercises: 200, 'exercises#u2': 200, 'exercises#u3': 100 });
    const r = receiveRow(local, server, pe('exercises#u3', 100, ''), { now: 1001 });
    expect(r.merged.exercises.u3).toBe('');
    expect(r.reassert.data).toEqual({ exercises: { u3: '' }, _fieldTs: { 'exercises#u3': 101, exercises: 200 } });
  });
  it('届いた(鍵の時刻も値も同じ)→ 控えを外す', () => {
    const local = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const r = receiveRow(local, server, pe('exercises#u1', 100, '○'), { now: 1 });
    expect(r.pend).toBe(null); expect(r.reassert).toBe(null); expect(r.pendChanged).toBe(true);
  });
  it('ほかの端末が後から同じ鍵を書いた → 控えを外してクラウドに従う', () => {
    const local = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '△' } }, { exercises: 150, 'exercises#u1': 150 });
    const r = receiveRow(local, server, pe('exercises#u1', 100, '○'), { now: 1 });
    expect(r.pend).toBe(null); expect(r.reassert).toBe(null);
    expect(r.merged.exercises.u1).toBe('△');
  });
  it('古い版の端末が後から項目を丸ごと書いた → 控えを外してクラウドに従う', () => {
    const local = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '', u2: '○' } }, { exercises: 300, 'exercises#u1': 100 });
    const r = receiveRow(local, server, pe('exercises#u1', 100, '○'), { now: 1 });
    expect(r.pend).toBe(null); expect(r.reassert).toBe(null);
    expect(r.merged.exercises).toEqual({ u1: '', u2: '○' });
  });
  it('鍵の時刻がまだ記録されていない: すぐには送り直さず、20 秒たっても同じなら送り直す', () => {
    const local = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u2: '○' } }, { exercises: 200, 'exercises#u2': 200 });
    const p = pe('exercises#u1', 100, '○', 5000);
    const r1 = receiveRow(local, server, p, { now: 5000 + SUBPEND_GRACE_MS });
    expect(r1.reassert).toBe(null); expect(r1.pend).toEqual(p); expect(r1.merged.exercises).toEqual({ u1: '○', u2: '○' });
    const r2 = receiveRow(local, server, p, { now: 5001 + SUBPEND_GRACE_MS });
    expect(r2.reassert.data).toEqual({ exercises: { u1: '○' }, _fieldTs: { 'exercises#u1': 100, exercises: 200 } });
    expect(r2.pendChanged).toBe(false);
  });
  it('値が同じなら(時刻が記録されていなくても)送り直さない', () => {
    const local = R({ exercises: { u1: '○' } }, { exercises: 100, 'exercises#u1': 100 });
    const server = R({ exercises: { u1: '○' } }, { exercises: 90 });
    const r = receiveRow(local, server, pe('exercises#u1', 100, '○', 1), { now: 99999999 });
    expect(r.reassert).toBe(null); expect(r.pend).not.toBe(null);
  });
  it('手元に記録が無い(控えだけ残っている)ときも、控えの値を入れる', () => {
    const server = R({ exercises: { u2: '○' } }, { exercises: 200, 'exercises#u2': 200, 'exercises#u1': 100 });
    const r = receiveRow(null, server, pe('exercises#u1', 100, '○'), { now: 1 });
    expect(r.merged.exercises).toEqual({ u1: '○', u2: '○' });
    expect(r.reassert.data._fieldTs).toEqual({ 'exercises#u1': 101, exercises: 200 });
  });
  it('起動時の読み込み(クラウドの行が土台)でも同じ', () => {
    const local = R({ exercises: { u1: '○', u2: '' }, tokki: 'x' }, { exercises: 100, 'exercises#u1': 100, tokki: 5 });
    const server = R({ exercises: { u1: '', u2: '○' }, tokki: '' }, { exercises: 200, 'exercises#u2': 200, 'exercises#u1': 100, tokki: 5 });
    const r = receiveRow(local, server, pe('exercises#u1', 100, '○'), { serverBase: true, now: 1 });
    expect(r.merged.exercises).toEqual({ u1: '○', u2: '○' });
    expect(r.merged.tokki).toBe('x');                                        // 1 つの値は、時刻が同じなら手元の空でない方(これまでどおり)
    expect(r.reassert.data.exercises).toEqual({ u1: '○' });
    // 控えが無い端末は、鍵の時刻が同じならクラウドの行
    const r0 = receiveRow(local, server, null, { serverBase: true, now: 1 });
    expect(r0.merged.exercises).toEqual({ u1: '', u2: '○' });
  });
  it('控えが無ければ mergeRecTs と同じ・何も送らない', () => {
    const local = R({ exercises: { u1: '○' }, tokki: 'a' }, { exercises: 100, tokki: 3 });
    const server = R({ exercises: { u1: '', u2: '○' }, tokki: 'b' }, { exercises: 200, tokki: 2 });
    const r = receiveRow(local, server, null, { now: 1 });
    expect(r.merged).toEqual(mergeRecTs(local, server, { subTie: 'incoming' }));
    expect(r.reassert).toBe(null); expect(r.pend).toBe(null); expect(r.pendChanged).toBe(false);
  });
  it('壊れた控えは捨てる', () => {
    const r = receiveRow(R({ exercises: {} }), R({ exercises: {} }), { bad: { t: 5, v: 'x' }, 'exercises#u1': null, 'exercises#u2': { t: 0, v: 'x' } }, { now: 1 });
    expect(r.pend).toBe(null); expect(r.pendChanged).toBe(true);
  });
});

describe('createSubPend: 控えの保存', () => {
  const mkEnv = (o = {}) => {
    const lsMap = new Map(); const idb = new Map(); let t = 1000;
    return {
      lsMap, idb, add: (ms) => { t += ms; },
      env: {
        ls: { get: (k) => (lsMap.has(k) ? lsMap.get(k) : null), set: (k, v) => { if (o.lsFull) return false; lsMap.set(k, v); return true; }, remove: (k) => { lsMap.delete(k); } },
        idbWrite: (k, v) => { if (v == null) idb.delete(k); else idb.set(k, JSON.parse(JSON.stringify(v))); },
        idbRead: async (k) => (idb.has(k) ? idb.get(k) : null),
        now: () => t,
      },
    };
  };
  const row = (id, ex, ft) => ({ id, patientId: 1, recDate: null, data: { exercises: ex, _fieldTs: ft } });
  it('送る行から、その保存で刻んだ鍵だけ控える・読み直しても残る', () => {
    const e = mkEnv(); const sp = createSubPend(e.env);
    expect(sp.noteRows('s1', [row('a', { u1: '○', u2: '○' }, { exercises: 100, 'exercises#u1': 100, 'exercises#u2': 50 })], 100)).toBe(1);
    expect(sp.get('s1', 'a')).toEqual({ 'exercises#u1': { t: 100, v: '○', at: 1000 } });
    expect(sp.get('s2', 'a')).toBe(null);
    expect(sp.ids('s1')).toEqual(['a']); expect(sp.size()).toBe(1);
    const sp2 = createSubPend(e.env); expect(sp2.restoreLs()).toBe(1);
    expect(sp2.get('s1', 'a')).toEqual({ 'exercises#u1': { t: 100, v: '○', at: 1000 } });
  });
  it('同じ鍵は後の保存で置き換わる・別の鍵は足される', () => {
    const e = mkEnv(); const sp = createSubPend(e.env);
    sp.noteRows('s1', [row('a', { u1: '○' }, { exercises: 100, 'exercises#u1': 100 })], 100);
    sp.noteRows('s1', [row('a', { u1: '', u2: '○' }, { exercises: 200, 'exercises#u1': 200, 'exercises#u2': 200 })], 200);
    expect(sp.get('s1', 'a')).toEqual({ 'exercises#u1': { t: 200, v: '', at: 1000 }, 'exercises#u2': { t: 200, v: '○', at: 1000 } });
  });
  it('localStorage に書けない端末は IndexedDB から戻る', async () => {
    const e = mkEnv({ lsFull: true }); const sp = createSubPend(e.env);
    sp.noteRows('s1', [row('a', { u1: '○' }, { exercises: 100, 'exercises#u1': 100 })], 100);
    expect(e.lsMap.has(SUBPEND_LS)).toBe(false); expect(e.idb.has(SUBPEND_IDB)).toBe(true);
    const sp2 = createSubPend(e.env); expect(sp2.restoreLs()).toBe(0);
    expect(await sp2.restoreIdb()).toBe(1);
    expect(sp2.get('s1', 'a')['exercises#u1'].v).toBe('○');
  });
  it('put は save でまとめて保存・空にすると消える・drop', () => {
    const e = mkEnv(); const sp = createSubPend(e.env);
    sp.noteRows('s1', [row('a', { u1: '○' }, { exercises: 100, 'exercises#u1': 100 }), row('b', { u1: '○' }, { exercises: 100, 'exercises#u1': 100 })], 100);
    sp.put('s1', 'a', null);
    expect(JSON.parse(e.lsMap.get(SUBPEND_LS)).length).toBe(2);              // まだ保存していない
    sp.save();
    expect(JSON.parse(e.lsMap.get(SUBPEND_LS)).length).toBe(1);
    expect(sp.drop('s1', ['b', 'zz'])).toBe(1);
    expect(e.lsMap.has(SUBPEND_LS)).toBe(false); expect(e.idb.has(SUBPEND_IDB)).toBe(false);
  });
  it('8 日たっても確かめられない控えは、保存のときに外す', () => {
    const e = mkEnv(); const sp = createSubPend(e.env);
    sp.noteRows('s1', [row('a', { u1: '○' }, { exercises: 100, 'exercises#u1': 100 })], 100);
    e.add(SUBPEND_MAX_AGE_MS + 1);
    sp.noteRows('s1', [row('b', { u1: '○' }, { exercises: 200, 'exercises#u1': 200 })], 200);
    expect(sp.get('s1', 'a')).toBe(null); expect(sp.ids('s1')).toEqual(['b']);
  });
  it('壊れた保存内容でも落ちない', async () => {
    const e = mkEnv(); e.lsMap.set(SUBPEND_LS, '{oops'); e.idb.set(SUBPEND_IDB, [['k', null], 'x', [null, {}]]);
    const sp = createSubPend(e.env); expect(sp.restoreLs()).toBe(0); expect(await sp.restoreIdb()).toBe(0); expect(sp.size()).toBe(0);
  });
});

describe('diffRecordRows: 入れ物の項目', () => {
  it('変わった鍵だけ・鍵の時刻つきで送る', () => {
    const prev = [R({ exercises: { u1: '○', u2: '' } }, { exercises: 50 })];
    const next = [R({ exercises: { u1: '○', u2: '○', u3: '' } }, { exercises: 100, 'exercises#u2': 100 })];
    expect(diffRecordRows(prev, next)[0].data).toEqual({ exercises: { u2: '○' }, _fieldTs: { exercises: 100, 'exercises#u2': 100 } });
  });
  it('新しい記録・初めて入る項目でも、中身のある鍵だけ送る(空の鍵は送らない)', () => {
    const next = [R({ exercises: { u1: '○', u2: '', u3: null }, tokki: '' }, { exercises: 100, 'exercises#u1': 100 })];
    const rows = diffRecordRows([], next);
    expect(rows[0].data.exercises).toEqual({ u1: '○' });
    const prev = [R({ tokki: 'x' })];
    const rows2 = diffRecordRows(prev, [R({ tokki: 'x', exercises: { u1: '', u2: '△' } }, { exercises: 100, 'exercises#u2': 100 })]);
    expect(rows2[0].data).toEqual({ exercises: { u2: '△' }, _fieldTs: { exercises: 100, 'exercises#u2': 100 } });
    // 空の鍵しか無ければ、その項目は送らない
    expect(diffRecordRows(prev, [R({ tokki: 'x', exercises: { u1: '' } })])).toEqual([]);
  });
  it('手元に前の版が無い行だけ fresh の印が付き、未送信の行にまとめても残る(2026-12-05)', () => {
    const r1 = diffRecordRows([], [R({ tokki: 'a' })])[0];
    expect(r1.fresh).toBe(true);
    const r2 = diffRecordRows([R({ tokki: 'a' })], [R({ tokki: 'b' })])[0];
    expect('fresh' in r2).toBe(false);
    expect(mergePendingRow(r1, r2).fresh).toBe(true); expect(mergePendingRow(r1, r2).data.tokki).toBe('b');
    expect('fresh' in mergePendingRow(r2, r2)).toBe(false);
  });
});

// ---------- 何台かの端末とサーバーを、にせもので動かす ----------
// 端末の動きは App.jsx と同じ順: 保存(刻む → 変わった分の行を作る → 控える → 送る列へ)/ 受け取り(receiveRow → 控えを書き戻す → 送り直し)
function mkWorld(seed, opt = {}) {
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const server = mkServer();
  let T = 1000000;                         // 時計(ミリ秒)。操作のたびに進む
  const tick = (ms) => { T += ms || (10 + Math.floor(rnd() * 20)); return T; };
  const j = (x) => JSON.parse(JSON.stringify(x));
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const mkDev = (name, old) => {
    const lsMap = new Map(); const idb = new Map();
    const env = {
      ls: { get: (k) => (lsMap.has(k) ? lsMap.get(k) : null), set: (k, v) => { lsMap.set(k, v); return true; }, remove: (k) => { lsMap.delete(k); } },
      idbWrite: (k, v) => { if (v == null) idb.delete(k); else idb.set(k, j(v)); }, idbRead: async (k) => (idb.has(k) ? idb.get(k) : null), now: () => T,
    };
    const d = { name, old: !!old, env, recs: new Map(), queue: new Map(), pend: createSubPend(env), online: true, cursor: 0, skew: Math.floor(rnd() * 4), raSeen: new Map(), seen: new Map(), sends: 0, reasserts: 0 };
    return d;
  };
  const enqueue = (d, rows) => rows.forEach(r => { const id = String(r.id); const ex = d.queue.get(id); d.queue.set(id, ex ? mergePendingRow(ex, r) : j(r)); });
  // 保存: 1 つの鍵(入れ物の項目)か、1 つの値の項目を変える
  const edit = (d, id, k, kk, v) => {
    const now = tick() + d.skew;
    const prev = d.recs.get(id);
    const base = prev ? j(prev) : { id, patientId: 1, date: '12月7日', year: 2026 };
    const r = { ...base };
    if (kk) r[k] = { ...(isObj(base[k]) ? base[k] : {}), [kk]: v }; else r[k] = v;
    // 刻む(App.jsx の handleSaveToCloud と同じ決まり)
    const fts = { ...(r._fieldTs || {}) };
    new Set([...Object.keys(r), ...(prev ? Object.keys(prev) : [])]).forEach(f => {
      if (f === '_savedAt' || f === '_fieldTs' || f === 'id') return;
      const nv = r[f], ov = prev ? prev[f] : undefined;
      if (nv === undefined) return;
      const eN = nv == null || nv === '', eO = ov == null || ov === '';
      if (eN && eO) return;
      if (JSON.stringify(nv) === JSON.stringify(ov)) return;
      if (isObj(nv) && !d.old) { if (stampSubKeys(fts, f, ov, nv, now)) fts[f] = now; }
      else fts[f] = now;
    });
    const next = { ...r, _savedAt: now, _fieldTs: fts };
    d.recs.set(id, next);
    let rows = diffRecordRows(prev ? [prev] : [], [next]);
    if (d.old) rows = rows.map(row => { const ft = { ...(row.data._fieldTs || {}) }; Object.keys(ft).forEach(x => { if (x.indexOf('#') > 0) delete ft[x]; }); return { ...row, data: { ...row.data, _fieldTs: ft } }; });
    if (!rows.length) return now;
    if (!d.old) d.pend.noteRows('s', rows, now);
    enqueue(d, rows);
    return now;
  };
  const flush = (d) => { if (!d.online || !d.queue.size) return 0; const rows = [...d.queue.values()]; d.queue.clear(); server.upsert(rows); d.sends += rows.length; return rows.length; };
  const recv = (d, rec, serverBase) => {
    const id = String(rec.id); const ex = d.recs.get(id) || null;
    if (d.old) { const m = ex ? (serverBase ? oldMerge(rec, ex) : oldMerge(ex, rec)) : rec; d.recs.set(id, m); return; }
    const pe = d.pend.get('s', id);
    let sn = d.seen.get(id); if (!sn) { sn = {}; d.seen.set(id, sn); }
    const r = receiveRow(ex, rec, pe, { serverBase: !!serverBase, queued: pe ? (d.queue.get(id) || null) : null, now: T, seen: opt.noSeen ? null : sn });
    if (r.pendChanged) d.pend.put('s', id, r.pend);
    d.recs.set(id, (!ex && !pe) ? rec : r.merged);
    if (r.reassert) {
      const sig = JSON.stringify(r.reassert.data); const p0 = d.raSeen.get(id);
      if (p0 && p0.sig === sig && T - p0.at < 30000) return;
      d.raSeen.set(id, { sig, at: T }); d.reasserts++;
      enqueue(d, [r.reassert]);
    }
  };
  const poll = (d) => { if (!d.online) return 0; const items = server.since(d.cursor); items.forEach(it => { recv(d, it.rec, false); d.cursor = Math.max(d.cursor, it.seq); }); if (!d.old) d.pend.save(); return items.length; };
  // 古い状態の行が後から届く(リアルタイムの知らせと定期の読み込みが前後したとき)
  const stale = (d) => { if (!d.online || !server.hist.length) return; const h = server.hist[Math.floor(rnd() * server.hist.length)]; recv(d, j(h), false); if (!d.old) d.pend.save(); };
  // 閉じて開き直す: 控えは保存場所から読み直し、通信があればクラウドの行を土台に合わせる
  const reload = (d) => {
    if (!d.old) { d.pend = createSubPend(d.env); d.pend.restoreLs(); }
    d.raSeen = new Map(); d.seen = new Map();
    if (!d.online) return;
    const items = server.since(0);
    items.forEach(it => { recv(d, it.rec, true); d.cursor = Math.max(d.cursor, it.seq); });
    if (!d.old) d.pend.save();
  };
  // 全部の端末をつないで、落ち着くまで回す。回した数を返す(落ち着かなければ -1)
  const settle = (devs) => {
    devs.forEach(d => { d.online = true; });
    for (let round = 1; round <= 40; round++) {
      let act = 0;
      devs.forEach(d => { act += flush(d); act += poll(d); });
      tick(31000);                          // 待ち時間(20 秒)と、同じ送り直しを控える時間(30 秒)を過ぎさせる
      if (!act && devs.every(d => !d.queue.size)) return round;
    }
    return -1;
  };
  // 落ち着いたあと、全部の行をもう 1 回読ませても何も変わらない・何も送らない(変わった端末の名前を返す)
  const reread = (devs) => devs.filter(d => { const before = JSON.stringify([...d.recs.entries()].map(([id, r]) => [id, norm(r)])); d.cursor = 0; poll(d); return d.queue.size > 0 || (!d.old && JSON.stringify([...d.recs.entries()].map(([id, r]) => [id, norm(r)])) !== before); }).map(d => d.name);
  return { server, rnd, pick, mkDev, edit, flush, poll, reload, stale, settle, reread, tick, opt };
}
function norm(rec) {
  const o = {};
  Object.keys(rec || {}).forEach(k => {
    if (k === '_fieldTs' || k === '_savedAt') return;
    const v = rec[k];
    if (v != null && typeof v === 'object' && !Array.isArray(v)) { const m = {}; Object.keys(v).sort().forEach(kk => { if (v[kk] != null && v[kk] !== '') m[kk] = v[kk]; }); if (Object.keys(m).length) o[k] = m; }
    else if (v != null && v !== '') o[k] = v;
  });
  return o;
}

describe('2 台の端末(試験店舗で再現した形)', () => {
  it('通信が切れていた端末が付けた ○ が、もう 1 台の別の運動の ○ と両方残る(受け取りが先)', () => {
    const w = mkWorld(1); const A = w.mkDev('A'), B = w.mkDev('B');
    // 前からある記録(鍵の時刻なし・空の鍵あり)
    w.server.upsert([{ id: 'tr_1', patientId: 1, data: { patientId: 1, date: '12月7日', year: 2026, exercises: { u1: '', u2: '', u3: '○' }, _fieldTs: { exercises: 500 } } }]);
    w.poll(A); w.poll(B);
    A.online = false;
    w.edit(A, 'tr_1', 'exercises', 'u1', '○');
    w.edit(B, 'tr_1', 'exercises', 'u2', '○'); w.flush(B);
    A.online = true;
    w.poll(A);                                               // 先に B の行が届く
    expect(norm(A.recs.get('tr_1')).exercises).toEqual({ u1: '○', u2: '○', u3: '○' });
    expect(w.settle([A, B])).toBeGreaterThan(0);
    const fin = { u1: '○', u2: '○', u3: '○' };
    expect(norm(w.server.rec('tr_1')).exercises).toEqual(fin);
    expect(norm(A.recs.get('tr_1')).exercises).toEqual(fin);
    expect(norm(B.recs.get('tr_1')).exercises).toEqual(fin);
    expect(A.reasserts).toBe(1);                              // サーバーが受け取らなかった分を 1 回だけ送り直した
    expect(A.pend.size()).toBe(0); expect(B.pend.size()).toBe(0);
  });
  it('送るのが先でも同じ', () => {
    const w = mkWorld(2); const A = w.mkDev('A'), B = w.mkDev('B');
    w.server.upsert([{ id: 'tr_1', patientId: 1, data: { patientId: 1, date: '12月7日', year: 2026, exercises: { u1: '', u2: '', u3: '○' }, _fieldTs: { exercises: 500 } } }]);
    w.poll(A); w.poll(B);
    A.online = false;
    w.edit(A, 'tr_1', 'exercises', 'u1', '○');
    w.edit(B, 'tr_1', 'exercises', 'u2', '○'); w.flush(B);
    A.online = true;
    w.flush(A);                                               // 先に A の行が出る(サーバーは古い行として中身を捨てる)
    expect(norm(w.server.rec('tr_1')).exercises).toEqual({ u2: '○', u3: '○' });
    expect(w.settle([A, B])).toBeGreaterThan(0);
    const fin = { u1: '○', u2: '○', u3: '○' };
    expect(norm(w.server.rec('tr_1')).exercises).toEqual(fin);
    expect(norm(A.recs.get('tr_1')).exercises).toEqual(fin);
    expect(norm(B.recs.get('tr_1')).exercises).toEqual(fin);
  });
  it('通信が切れていた端末が ○ を消した分も、もう 1 台の ○ と両方反映される', () => {
    const w = mkWorld(3); const A = w.mkDev('A'), B = w.mkDev('B');
    w.server.upsert([{ id: 'tr_1', patientId: 1, data: { patientId: 1, date: '12月7日', year: 2026, exercises: { u1: '', u2: '', u3: '○' }, _fieldTs: { exercises: 500 } } }]);
    w.poll(A); w.poll(B);
    A.online = false;
    w.edit(A, 'tr_1', 'exercises', 'u3', '');
    w.edit(B, 'tr_1', 'exercises', 'u2', '○'); w.flush(B);
    w.settle([A, B]);
    [w.server.rec('tr_1'), A.recs.get('tr_1'), B.recs.get('tr_1')].forEach(x => expect(norm(x).exercises).toEqual({ u2: '○' }));
  });
  it('通信が切れているあいだに閉じて開き直しても、○ は届く', () => {
    const w = mkWorld(4); const A = w.mkDev('A'), B = w.mkDev('B');
    w.server.upsert([{ id: 'tr_1', patientId: 1, data: { patientId: 1, date: '12月7日', year: 2026, exercises: { u3: '○' }, _fieldTs: { exercises: 500 } } }]);
    w.poll(A); w.poll(B);
    A.online = false;
    w.edit(A, 'tr_1', 'exercises', 'u1', '○');
    w.edit(B, 'tr_1', 'exercises', 'u2', '○'); w.flush(B);
    w.reload(A);                                             // 通信なしで開き直す
    A.online = true; w.flush(A); w.reload(A);                // 送ったあと、もう一度開き直す(起動時の読み込みで合わせる)
    w.settle([A, B]);
    [w.server.rec('tr_1'), A.recs.get('tr_1'), B.recs.get('tr_1')].forEach(x => expect(norm(x).exercises).toEqual({ u1: '○', u2: '○', u3: '○' }));
  });
  it('2 台とも通信が切れていて、同じ日の記録をそれぞれ新しく作っても、両方の ○ が残る', () => {
    const w = mkWorld(5); const A = w.mkDev('A'), B = w.mkDev('B');
    A.online = false; B.online = false;
    w.edit(A, 'tr_1', 'exercises', 'u1', '○'); w.edit(A, 'tr_1', 'tokki', null, 'A の特記');
    w.edit(B, 'tr_1', 'exercises', 'u2', '○'); w.edit(B, 'tr_1', 'temp_AM', null, '36.5');
    w.settle([B, A]);
    [w.server.rec('tr_1'), A.recs.get('tr_1'), B.recs.get('tr_1')].forEach(x => { const n = norm(x); expect(n.exercises).toEqual({ u1: '○', u2: '○' }); expect(n.tokki).toBe('A の特記'); expect(n.temp_AM).toBe('36.5'); });
  });
});

describe('何台かの端末を乱数で動かす', () => {
  const KEYS = ['u1', 'u2', 'u3', 'u4', 'u5'];
  const run = (seed, nDev, nOld) => {
    const w = mkWorld(seed);
    const devs = []; for (let i = 0; i < nDev; i++) devs.push(w.mkDev('D' + i, i < nOld));
    // 前からある記録(半分は鍵の時刻なしの古い記録)
    if (w.rnd() < 0.7) w.server.upsert([{ id: 'tr_1', patientId: 1, data: { patientId: 1, date: '12月7日', year: 2026, exercises: { u1: '', u2: '○', u5: '' }, tokki: '前の特記', _fieldTs: { exercises: 500, tokki: 500 } } }]);
    devs.forEach(d => w.poll(d));
    const hist = {};   // '項目|鍵' -> { 端末名: 最後に入れた値 }, all: 入れた値の集まり
    const note = (d, k, kk, v) => { const key = k + '|' + (kk || ''); const h = hist[key] = hist[key] || { by: {}, all: new Set() }; h.by[d.name] = v; h.all.add(v); };
    const steps = 30 + Math.floor(w.rnd() * 50);
    for (let i = 0; i < steps; i++) {
      const d = w.pick(devs); const x = w.rnd();
      if (x < 0.34) { const kk = w.pick(KEYS), v = w.pick(['○', '△', '', '○']); const id = w.rnd() < 0.85 ? 'tr_1' : 'tr_2'; if (!(v === '' && !d.recs.get(id))) { w.edit(d, id, 'exercises', kk, v); if (id === 'tr_1') note(d, 'exercises', kk, v); } }
      else if (x < 0.42) { const f = w.pick(['tokki', 'temp_AM']), v = w.pick(['a', 'b', '', '36.5']); if (!(v === '' && !d.recs.get('tr_1'))) { w.edit(d, 'tr_1', f, null, v); note(d, f, null, v); } }
      else if (x < 0.56) d.online = !d.online;
      else if (x < 0.74) w.flush(d);
      else if (x < 0.88) w.poll(d);
      else if (x < 0.93) w.stale(d);
      else if (x < 0.97) w.reload(d);
      else w.tick(25000);
    }
    const rounds = w.settle(devs);
    return { w, devs, hist, rounds };
  };
  it('新しい版だけ: 必ず落ち着き、どの端末もクラウドと同じになり、1 台しかさわっていない鍵は必ずその値', () => {
    for (let seed = 1; seed <= (Number(process.env.SIM_N1) || 1500); seed++) {
      const { w, devs, hist, rounds } = run(seed, 2 + (seed % 3), 0);
      const ctx = 'seed ' + seed;
      expect(rounds, ctx + ' 落ち着かない').toBeGreaterThan(0);
      const sv = w.server.rec('tr_1');
      devs.forEach(d => { ['tr_1', 'tr_2'].forEach(id => { const s2 = w.server.rec(id); if (s2 || d.recs.get(id)) expect(norm(d.recs.get(id)), ctx + ' ' + d.name + ' ' + id).toEqual(norm(s2)); }); expect(d.pend.size(), ctx + ' 控えが残った ' + d.name).toBe(0); });
      const n = norm(sv);
      Object.keys(hist).forEach(key => {
        const [k, kk] = key.split('|'); const h = hist[key];
        const got = kk ? ((n[k] || {})[kk] ?? '') : (n[k] ?? '');
        const names = Object.keys(h.by);
        if (names.length === 1) expect(got, ctx + ' ' + key + ' 1 台だけがさわった鍵').toBe(h.by[names[0]]);
        else expect([...h.all, ...(key === 'tokki|' ? ['前の特記'] : []), ...(key === 'exercises|u2' ? ['○'] : [])], ctx + ' ' + key).toContain(got);
      });
      // サーバーの時刻は整数のまま(サーバーは bigint に直すので、小数や文字が入ると保存が失敗する)
      Object.values((sv && sv._fieldTs) || {}).forEach(t => expect(Number.isInteger(t), ctx).toBe(true));
      expect(w.reread(devs), ctx + ' 読み直したら変わった').toEqual([]);
    }
  });
  it('古い版の端末が混ざっていても、必ず落ち着き、新しい版の端末はクラウドと同じになる', () => {
    for (let seed = 1; seed <= (Number(process.env.SIM_N2) || 800); seed++) {
      const { w, devs, rounds } = run(seed + 5000, 3, 1 + (seed % 2));
      const ctx = 'seed ' + (seed + 5000);
      expect(rounds, ctx + ' 落ち着かない').toBeGreaterThan(0);
      devs.filter(d => !d.old).forEach(d => { const s2 = w.server.rec('tr_1'); if (s2 || d.recs.get('tr_1')) expect(norm(d.recs.get('tr_1')), ctx + ' ' + d.name).toEqual(norm(s2)); });
      expect(w.reread(devs), ctx + ' 読み直したら変わった').toEqual([]);
    }
  });
  it('古い版の端末が丸ごと書いたあとに、ほかの端末の行で戻った ○ は、どの端末にも出る(手元の「丸ごと書いた時刻」で止めない)', () => {
    // 乱数の回(seed 5080)で見つかった形: A の △ は古い版の後の保存に負けて空になる → B の行(項目の時刻が新しい)に入っていた ○ がサーバーに入る → A にも ○
    const w = mkWorld(5); const A = w.mkDev('A'), B = w.mkDev('B'), O = w.mkDev('O', true);
    A.online = false; B.online = false; O.online = false;
    w.edit(B, 'tr_1', 'exercises', 'u3', '○');
    w.edit(A, 'tr_1', 'exercises', 'u3', '△');
    w.edit(O, 'tr_1', 'exercises', 'u1', '○');
    w.edit(B, 'tr_1', 'exercises', 'u2', '△');
    [O, A].forEach(d => { d.online = true; w.flush(d); });
    w.poll(A);
    expect(norm(A.recs.get('tr_1')).exercises).toEqual({ u1: '○' });   // 古い版の後の保存に負ける(全端末を新しい版にそろえるまでの限り)
    B.online = true; w.flush(B);
    expect(norm(w.server.rec('tr_1')).exercises).toEqual({ u1: '○', u2: '△', u3: '○' });
    w.poll(A);
    expect(norm(A.recs.get('tr_1')).exercises).toEqual({ u1: '○', u2: '△', u3: '○' });
    expect(w.settle([A, B, O])).toBeGreaterThan(0);
    [A, B].forEach(d => expect(norm(d.recs.get('tr_1'))).toEqual(norm(w.server.rec('tr_1'))));
  });
  it('前に読んだ行より古い状態の行が後から届いても、手元を巻き戻さない', () => {
    // 同じ鍵の時刻のまま値だけ違う行が 2 つできる形: B が通信なしで u1 を △ → C が後から u1 を空に → B が u2 も入れて、まとめて届く
    //   (サーバーは B の行を項目の時刻で受け取るので u1 は △ になる。鍵の時刻は C の時刻のまま)
    const w = mkWorld(9); const A = w.mkDev('A'), B = w.mkDev('B'), C = w.mkDev('C');
    w.edit(A, 'tr_1', 'exercises', 'u1', '○'); w.flush(A);
    w.poll(B); w.poll(C); B.online = false;
    w.edit(B, 'tr_1', 'exercises', 'u1', '△');
    w.edit(C, 'tr_1', 'exercises', 'u1', ''); w.flush(C);
    const old = JSON.parse(JSON.stringify({ ...w.server.rec('tr_1'), id: 'tr_1' }));   // C が空にした状態
    w.edit(B, 'tr_1', 'exercises', 'u2', '○'); B.online = true; w.flush(B);
    const now = JSON.parse(JSON.stringify({ ...w.server.rec('tr_1'), id: 'tr_1' }));
    expect(norm(now).exercises).toEqual({ u1: '△', u2: '○' });
    expect(now._fieldTs['exercises#u1']).toBe(old._fieldTs['exercises#u1']);
    w.poll(A);
    const fresh = norm(A.recs.get('tr_1'));
    expect(fresh.exercises).toEqual({ u1: '△', u2: '○' });
    // 古い状態(C が空にした行)が、後から届く
    const r = receiveRow(A.recs.get('tr_1'), old, null, { now: 1, seen: A.seen.get('tr_1') });
    expect(norm(r.merged)).toEqual(fresh);
    expect(r.reassert).toBeNull();
    // 前に読んだ行を覚えていなければ巻き戻る(この見分けが要る理由)
    expect(norm(receiveRow(A.recs.get('tr_1'), old, null, { now: 1 }).merged).exercises).toEqual({ u2: '○' });
    // いまの行をもう 1 回読んでも同じ。開き直したとき(クラウドの行が土台)も同じ
    expect(norm(receiveRow(r.merged, now, null, { now: 1, seen: A.seen.get('tr_1') }).merged)).toEqual(fresh);
    expect(norm(receiveRow(r.merged, now, null, { now: 1, serverBase: true, seen: {} }).merged)).toEqual(fresh);
    expect(w.settle([A, B, C])).toBeGreaterThan(0);
    [A, B, C].forEach(d => expect(norm(d.recs.get('tr_1'))).toEqual(norm(w.server.rec('tr_1'))));
  });
  it('noteSeen は鍵の時刻がある項目だけ覚え、小さい時刻では戻さない', () => {
    const seen = {};
    noteSeen(seen, { id: 'x', exercises: { u1: '○' }, tokki: 'a', _fieldTs: { exercises: 30, 'exercises#u1': 20, tokki: 50 } });
    expect(seen).toEqual({ exercises: 30 });
    noteSeen(seen, { id: 'x', _fieldTs: { exercises: 10, 'exercises#u1': 5 } });
    expect(seen).toEqual({ exercises: 30 });
    noteSeen(seen, null);
    expect(seen).toEqual({ exercises: 30 });
  });
  it('古い版の端末が後から書いたら、その値になる(新しい版の控えが勝ち続けない)', () => {
    const w = mkWorld(77); const A = w.mkDev('A'), O = w.mkDev('O', true);
    w.server.upsert([{ id: 'tr_1', patientId: 1, data: { patientId: 1, date: '12月7日', year: 2026, exercises: { u1: '' }, _fieldTs: { exercises: 500 } } }]);
    w.poll(A); w.poll(O);
    w.edit(A, 'tr_1', 'exercises', 'u1', '○'); w.flush(A); w.poll(O); w.poll(A);
    w.edit(O, 'tr_1', 'exercises', 'u1', ''); w.flush(O);
    w.settle([A, O]);
    [w.server.rec('tr_1'), A.recs.get('tr_1'), O.recs.get('tr_1')].forEach(x => expect(norm(x).exercises).toBeUndefined());
  });
});

// ★ 2026-12-10: 個別運動の欄は値が「組」({ itemId, value })。クラウド(jsonb)は鍵を並べかえて返す
describe('値が組のとき: 鍵の並び順が違うだけなら同じ値', () => {
  const sk = 'exercises#ind1';
  it('クラウドが { value, itemId } の順で返しても「届いた」→ 控えを外し、送り直さない(送り直しが止まらなかった)', () => {
    const local = { id: 'tr_1', patientId: 1, exercises: { ind1: { itemId: 'x', value: '○' } }, _fieldTs: { exercises: 100, [sk]: 100 } };
    const server = { id: 'tr_1', patientId: 1, exercises: { ind1: { value: '○', itemId: 'x' } }, _fieldTs: { exercises: 100, [sk]: 100 } };
    const r = receiveRow(local, server, { [sk]: { t: 100, v: { itemId: 'x', value: '○' }, at: 1000 } }, { now: 999999, seen: {} });
    expect(r.reassert).toBe(null); expect(r.pend).toBe(null); expect(r.pendChanged).toBe(true);
    expect(r.merged.exercises.ind1).toEqual({ itemId: 'x', value: '○' });
  });
  it('値が本当に違うときは、今までどおり送り直す', () => {
    const local = { id: 'tr_1', patientId: 1, exercises: { ind1: { itemId: 'x', value: '○' } }, _fieldTs: { exercises: 100, [sk]: 100 } };
    const server = { id: 'tr_1', patientId: 1, exercises: { ind1: { value: '', itemId: 'x' } }, _fieldTs: { exercises: 100, [sk]: 100 } };
    const r = receiveRow(local, server, { [sk]: { t: 100, v: { itemId: 'x', value: '○' }, at: 1000 } }, { now: 999999, seen: {} });
    expect(r.reassert.data.exercises.ind1).toEqual({ itemId: 'x', value: '○' }); expect(r.pend[sk].t).toBe(101); expect(r.pend[sk].n).toBe(1);
  });
  it('保存のとき: 並び順が違うだけの組には、鍵の時刻を刻まない', () => {
    const fts = {}; const n = stampSubKeys(fts, 'exercises', { ind1: { itemId: 'x', value: '○' } }, { ind1: { value: '○', itemId: 'x' } }, 500);
    expect(n).toBe(0); expect(fts).toEqual({});
  });
  it('何度送り直しても入らない鍵は、上限であきらめてクラウドの行に従う(止まらなくなるのを防ぐ)', () => {
    let t = 100; let local = { id: 'tr_1', patientId: 1, exercises: { u1: '○' }, _fieldTs: { exercises: t, 'exercises#u1': t } };
    let pend = { 'exercises#u1': { t, v: '○', at: 1000 } }; let sent = 0, last = null;
    for (let i = 0; i < SUBPEND_MAX_BUMPS + 5; i++) {
      const server = { id: 'tr_1', patientId: 1, exercises: { u1: '' }, _fieldTs: { exercises: t, 'exercises#u1': t } }; // 鍵の時刻だけ記録され、値は入らない、が続く
      last = receiveRow(local, server, pend, { now: 999999 + i, seen: {} });
      if (!last.reassert) break; sent++; t = last.reassert.data._fieldTs['exercises#u1']; local = last.merged; pend = last.pend;
    }
    expect(sent).toBe(SUBPEND_MAX_BUMPS); expect(last.pend).toBe(null); expect(last.merged.exercises.u1).toBe('');
  });
});
