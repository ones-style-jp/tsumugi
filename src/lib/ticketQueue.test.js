import { describe, it, expect } from 'vitest';
import { createTicketQueue, TQ_ROWS_LS, TQ_DELS_LS, TQ_DEL_MAX_AGE_MS } from './ticketQueue.js';

// にせの通信・保存場所。 net.mode: 'ok' | 'offline' | 'hang'(返事を自分で返す) | 'reject'(サーバーが断る)
function mk(opts = {}) {
  const calls = [];
  const net = { mode: 'ok', delMode: null, hold: [] };
  const lsMap = new Map(); const idb = new Map(); const logs = []; const timers = [];
  let t = opts.t0 || 1000000;
  const clock = { now: () => t, add: (ms) => { t += ms; } };
  const rows = new Map(); // サーバーの行: id -> { updatedAt, deleted }
  const env = {
    rpc: (name, args) => {
      calls.push({ name, id: name === 'delete_ticket_record' ? args.p_id : null, rows: name === 'upsert_ticket_records' ? JSON.parse(JSON.stringify(args.p_rows)) : null });
      const mode = (name === 'delete_ticket_record' && net.delMode) || net.mode;
      const apply = () => {
        if (name === 'delete_ticket_record') { const r = rows.get(args.p_id); if (r) { r.deleted = true; r.updatedAt = t; } }
        else args.p_rows.forEach(r => rows.set(String(r.id), { updatedAt: t, deleted: false }));
        return { data: name === 'upsert_ticket_records' ? args.p_rows.length : null, error: null };
      };
      if (mode === 'offline') return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', net: true } });
      if (mode === 'reject') return Promise.resolve({ data: null, error: { message: 'denied', net: false } });
      if (mode === 'hang') return new Promise((res) => { net.hold.push({ ok: () => res(apply()), fail: () => res({ data: null, error: { message: 'timeout', net: true } }) }); });
      return Promise.resolve(apply());
    },
    rowState: async (sid, id) => { if (net.mode === 'offline') return null; const r = rows.get(String(id)); return r ? { found: true, deleted: r.deleted, updatedAt: r.updatedAt } : { found: false, deleted: false, updatedAt: 0 }; },
    ls: { get: (k) => (lsMap.has(k) ? lsMap.get(k) : null), set: (k, v) => { if (opts.lsFull) return false; lsMap.set(k, v); return true; }, remove: (k) => { lsMap.delete(k); } },
    idbWrite: (k, v) => { if (v == null) idb.delete(k); else idb.set(k, JSON.parse(JSON.stringify(v))); },
    idbRead: async (k) => (idb.has(k) ? idb.get(k) : null),
    log: (tag, o) => logs.push([tag, o]),
    now: clock.now,
    setTimer: (fn, ms) => { timers.push(fn); return timers.length; },
  };
  const q = createTicketQueue(env);
  const runTimers = async () => { const fs = timers.splice(0); for (const f of fs) f(); await q.flush('s1'); };
  return { q, env, calls, net, lsMap, idb, logs, timers, clock, rows, runTimers };
}
const row = (id, data) => ({ id, patientId: 1, recDate: '2026-12-05', data });
const tick = () => new Promise(r => setTimeout(r, 0));
const lsRows = (h) => JSON.parse(h.lsMap.get(TQ_ROWS_LS) || '[]');
const lsDels = (h) => JSON.parse(h.lsMap.get(TQ_DELS_LS) || '[]');

describe('ticketQueue(提供記録の未送信の控えと送り直し)', () => {
  it('つながっていれば送れて、控えは空・未送信 0', async () => {
    const h = mk();
    const r = await h.q.enqueueRows('s1', [row('a', { temp_AM: '36.5', _fieldTs: { temp_AM: 1 } })]);
    expect(r.ok).toBe(true); expect(h.calls.length).toBe(1);
    expect(h.lsMap.has(TQ_ROWS_LS)).toBe(false); expect(h.idb.has('rows')).toBe(false);
    expect(h.q.count()).toBe(0); expect(h.q.work()).toBe(0);
  });

  it('送っている途中も控えに残る(返事の前に閉じても、次の起動で送り直せる)', async () => {
    const h = mk(); h.net.mode = 'hang';
    const p = h.q.enqueueRows('s1', [row('a', { kibun_AM: '良', _fieldTs: { kibun_AM: 5 } })]);
    await tick();
    expect(lsRows(h).length).toBe(1); expect(h.idb.get('rows').length).toBe(1);
    expect(h.q.count()).toBe(0); // ふつうの保存の最中は「未送信」に数えない
    expect(h.q.work()).toBe(1);
    // ここで画面を閉じた → 次の起動(別の入れ物)が控えから戻して送る
    const h2 = mk(); h2.lsMap.set(TQ_ROWS_LS, h.lsMap.get(TQ_ROWS_LS));
    expect(h2.q.restoreLs()).toBe(1); expect(h2.q.count()).toBe(1);
    const r2 = await h2.q.flush('s1');
    expect(r2.ok).toBe(true); expect(h2.calls[0].rows[0].data.kibun_AM).toBe('良'); expect(h2.q.count()).toBe(0);
    h.net.hold[0].ok(); await p;
  });

  it('通信が無いあいだに何回入れても、つながったら全部 1 回で届く(運動の○は鍵ごとに合わさる)', async () => {
    const h = mk(); h.net.mode = 'offline';
    expect((await h.q.enqueueRows('s1', [row('a', { exercises: { x: '○' }, _fieldTs: { exercises: 1 } })])).ok).toBe(false);
    await h.q.enqueueRows('s1', [row('a', { exercises: { y: '○' }, _fieldTs: { exercises: 2 } })]);
    await h.q.enqueueRows('s1', [row('b', { tokki: 'メモ', _fieldTs: { tokki: 3 } })]);
    expect(h.q.count()).toBe(2); expect(h.q.since()).toBeGreaterThan(0);
    h.net.mode = 'ok'; h.calls.length = 0;
    await h.runTimers();
    const sent = h.calls.filter(c => c.rows).flatMap(c => c.rows);
    expect(sent.find(r => r.id === 'a').data.exercises).toEqual({ x: '○', y: '○' });
    expect(sent.find(r => r.id === 'b').data.tokki).toBe('メモ');
    expect(h.q.count()).toBe(0); expect(h.q.since()).toBe(0); expect(h.lsMap.has(TQ_ROWS_LS)).toBe(false);
  });

  it('送っているあいだに入れた行は、前の送信が終わってから順番に送る(同時に 2 本送らない)', async () => {
    const h = mk(); h.net.mode = 'hang';
    const p1 = h.q.enqueueRows('s1', [row('a', { bpUpSt_AM: '120', _fieldTs: { bpUpSt_AM: 1 } })]);
    await tick();
    const p2 = h.q.enqueueRows('s1', [row('a', { bpUpSt_AM: '130', _fieldTs: { bpUpSt_AM: 2 } })]);
    await tick();
    expect(h.calls.length).toBe(1);
    h.net.mode = 'ok'; h.net.hold[0].ok();
    expect((await p1).ok).toBe(true); expect((await p2).ok).toBe(true);
    expect(h.calls.length).toBe(2); expect(h.calls[1].rows[0].data.bpUpSt_AM).toBe('130');
  });

  it('送れなかった行を戻すとき、あとから入れた値(時刻なし)が勝つ', async () => {
    const h = mk(); h.net.mode = 'hang';
    const p1 = h.q.enqueueRows('s1', [row('a', { status: '出席', memo: '古い' })]);
    await tick();
    const p2 = h.q.enqueueRows('s1', [row('a', { memo: '新しい' })]);
    h.net.mode = 'offline'; h.net.hold[0].fail();
    await p1; await p2;
    const st = h.q._peek().pending.get('s1|a');
    expect(st.data.memo).toBe('新しい'); expect(st.data.status).toBe('出席');
    expect(lsRows(h)[0][1].data.memo).toBe('新しい');
  });

  it('削除: 通信が無いと控えに残り、つながったら送る(未送信にも数える)', async () => {
    const h = mk(); h.rows.set('x', { updatedAt: 1, deleted: false }); h.net.mode = 'offline';
    const r = await h.q.enqueueDels('s1', ['x']);
    expect(r.ok).toBe(false); expect(h.q.count()).toBe(1);
    expect(lsDels(h).length).toBe(1); expect(h.idb.get('dels').length).toBe(1);
    h.net.mode = 'ok'; await h.runTimers();
    expect(h.rows.get('x').deleted).toBe(true); expect(h.q.count()).toBe(0);
    expect(h.lsMap.has(TQ_DELS_LS)).toBe(false); expect(h.idb.has('dels')).toBe(false);
  });

  it('削除: 起動し直しても控えから戻して送る', async () => {
    const h = mk(); h.net.mode = 'offline'; await h.q.enqueueDels('s1', ['x']);
    const h2 = mk(); h2.rows.set('x', { updatedAt: 1, deleted: false });
    h2.idb.set('dels', h.idb.get('dels'));
    expect(await h2.q.restoreIdb()).toBe(1);
    await h2.q.flush('s1');
    expect(h2.rows.get('x').deleted).toBe(true);
  });

  it('未送信の行がある記録を消したら、その行は送らない(送ると消した記録が戻る)', async () => {
    const h = mk(); h.net.mode = 'offline';
    await h.q.enqueueRows('s1', [row('x', { status: '振替' }), row('y', { tokki: '残す' })]);
    await h.q.enqueueDels('s1', ['x']);
    h.net.mode = 'ok'; h.calls.length = 0; await h.runTimers();
    const names = h.calls.map(c => c.name);
    expect(names[0]).toBe('delete_ticket_record');
    const sent = h.calls.filter(c => c.rows).flatMap(c => c.rows);
    expect(sent.map(r => r.id)).toEqual(['y']);
    expect(h.q.count()).toBe(0);
  });

  it('消したあとに同じ番号で作り直したら、削除 → 行 の順で送る(つながっているときと同じ)', async () => {
    const h = mk(); h.rows.set('x', { updatedAt: 1, deleted: false }); h.net.mode = 'offline';
    await h.q.enqueueDels('s1', ['x']);
    await h.q.enqueueRows('s1', [row('x', { status: '振替', _fieldTs: { status: 9 } })]);
    h.net.mode = 'ok'; h.calls.length = 0; await h.runTimers();
    expect(h.calls.map(c => c.name)).toEqual(['delete_ticket_record', 'upsert_ticket_records']);
    expect(h.rows.get('x').deleted).toBe(false);
  });

  it('送っている途中の記録を消したら、送信が失敗してもその行は戻さない', async () => {
    const h = mk(); h.net.mode = 'hang';
    const p1 = h.q.enqueueRows('s1', [row('x', { status: '振替' }), row('y', { tokki: 'a' })]);
    await tick();
    const p2 = h.q.enqueueDels('s1', ['x']);
    await tick();
    expect(lsRows(h).map(e => e[1].id)).toEqual(['y']); // 控えにも x の行は残さない
    h.net.mode = 'offline'; h.net.hold[0].fail(); await p1; await p2;
    const st = h.q._peek();
    expect([...st.pending.keys()]).toEqual(['s1|y']); expect(st.dels.has('s1|x')).toBe(true);
  });

  it('あとから送る削除: そのあいだにほかの端末が書いた記録は消さない', async () => {
    const h = mk(); h.rows.set('x', { updatedAt: 1, deleted: false }); h.net.mode = 'offline';
    await h.q.enqueueDels('s1', ['x']);
    h.clock.add(30 * 60 * 1000); h.rows.set('x', { updatedAt: h.clock.now(), deleted: false }); // 30 分後にほかの端末が入力
    h.clock.add(30 * 60 * 1000);
    h.net.mode = 'ok'; h.calls.length = 0; await h.runTimers();
    expect(h.calls.length).toBe(0); expect(h.rows.get('x').deleted).toBe(false);
    expect(h.logs.some(l => l[0] === 'rows-delete-skip-newer')).toBe(true);
    expect(h.q.count()).toBe(0);
  });

  it('あとから送る削除: ほかの端末が書いていなければ消す・もう無い記録は何も送らない', async () => {
    const h = mk(); h.rows.set('x', { updatedAt: 1, deleted: false }); h.net.mode = 'offline';
    await h.q.enqueueDels('s1', ['x', 'none']);
    h.clock.add(60 * 60 * 1000);
    h.net.mode = 'ok'; h.calls.length = 0; await h.runTimers();
    expect(h.calls.map(c => c.id)).toEqual(['x']); expect(h.rows.get('x').deleted).toBe(true); expect(h.q.count()).toBe(0);
  });

  it('8 日たっても送れない削除はあきらめる(記録は残る)', async () => {
    const h = mk(); h.net.mode = 'offline'; await h.q.enqueueDels('s1', ['x']);
    h.clock.add(TQ_DEL_MAX_AGE_MS + 1000); h.net.mode = 'ok'; h.calls.length = 0; await h.runTimers();
    expect(h.calls.length).toBe(0); expect(h.q.count()).toBe(0);
  });

  it('サーバーが断った削除は残し、ほかの行は送る(同じ番号の行だけ待つ)', async () => {
    const h = mk(); h.net.delMode = 'reject';
    await h.q.enqueueDels('s1', ['x']);
    const r = await h.q.enqueueRows('s1', [row('x', { status: '出席' }), row('y', { tokki: 'a' })]);
    expect(r.ok).toBe(false);
    const sent = h.calls.filter(c => c.rows).flatMap(c => c.rows);
    expect(sent.map(x => x.id)).toEqual(['y']);
    expect(h.q.count()).toBe(2); // 削除 1 + 待っている行 1
  });

  it('ほかの店舗の控えは送らない', async () => {
    const h = mk(); h.net.mode = 'offline';
    await h.q.enqueueRows('s2', [row('a', { tokki: 'x' })]);
    h.net.mode = 'ok'; h.calls.length = 0;
    await h.q.flush('s1');
    expect(h.calls.length).toBe(0); expect(h.q.work()).toBe(1);
  });

  it('端末の保存場所が満杯でも IndexedDB に残り、古い localStorage の控えは残さない', async () => {
    const h = mk({ lsFull: true }); h.lsMap.set(TQ_ROWS_LS, JSON.stringify([['s1|a', row('a', { tokki: '古い' })]])); h.net.mode = 'offline';
    await h.q.enqueueRows('s1', [row('a', { tokki: '新しい' })]);
    expect(h.lsMap.has(TQ_ROWS_LS)).toBe(false);
    expect(h.idb.get('rows')[0][1].data.tokki).toBe('新しい');
    expect(h.logs.some(l => l[0] === 'pend-persist-fail')).toBe(true);
  });

  it('控えから戻した行は、起動後に入れた行の下に重ねる', async () => {
    const h = mk(); h.net.mode = 'offline';
    await h.q.enqueueRows('s1', [row('a', { memo: '新', _fieldTs: { memo: 20 } })]);
    h.idb.set('rows', [['s1|a', row('a', { memo: '旧', tokki: '残る', _fieldTs: { memo: 10, tokki: 10 } })]]);
    await h.q.restoreIdb();
    const st = h.q._peek().pending.get('s1|a');
    expect(st.data.memo).toBe('新'); expect(st.data.tokki).toBe('残る');
  });

  it('rowOf: これから送る行(送っている途中の行に、あとから入れた行を重ねたもの)を返す。届いたら null・ほかの店舗は見ない', async () => {
    const h = mk(); h.net.mode = 'hang';
    expect(h.q.rowOf('s1', 'a')).toBeNull();
    const p = h.q.enqueueRows('s1', [row('a', { exercises: { u1: '○' }, _fieldTs: { exercises: 10, 'exercises#u1': 10 } })]);
    await tick();
    expect(h.q.rowOf('s1', 'a').data.exercises).toEqual({ u1: '○' });   // 送っている途中
    const p2 = h.q.enqueueRows('s1', [row('a', { exercises: { u2: '△' }, _fieldTs: { exercises: 20, 'exercises#u2': 20 } })]);
    await tick();
    const r = h.q.rowOf('s1', 'a');
    expect(r.data.exercises).toEqual({ u1: '○', u2: '△' });
    expect(r.data._fieldTs).toEqual({ exercises: 20, 'exercises#u1': 10, 'exercises#u2': 20 });
    expect(h.q.rowOf('s2', 'a')).toBeNull(); expect(h.q.rowOf('s1', 'b')).toBeNull();
    h.net.mode = 'ok'; h.net.hold[0].ok(); await p; await p2; await h.q.flush('s1');
    expect(h.q.rowOf('s1', 'a')).toBeNull();
  });
  it('rowOf: 消すことにした記録の、送っている途中の行は返さない', async () => {
    const h = mk(); h.net.mode = 'hang';
    const p = h.q.enqueueRows('s1', [row('a', { tokki: 'あ', _fieldTs: { tokki: 1 } })]);
    await tick();
    h.q.enqueueDels('s1', ['a']);
    await tick();
    expect(h.q.rowOf('s1', 'a')).toBeNull();
    h.net.mode = 'ok'; h.net.hold.forEach(x => x.ok()); await p; await h.q.flush('s1');
  });

  it('まだ届いていない削除の一覧(店舗ごと)を返し、届いたら空になる', async () => {
    const h = mk(); h.net.mode = 'offline';
    await h.q.enqueueDels('s1', ['a']); await h.q.enqueueDels('s2', ['b']);
    expect(Object.keys(h.q.delAts('s1'))).toEqual(['a']); expect(h.q.delAts('s1').a).toBeGreaterThan(0);
    h.net.mode = 'ok'; await h.q.flush('s1');
    expect(Object.keys(h.q.delAts('s1'))).toEqual([]); expect(Object.keys(h.q.delAts('s2'))).toEqual(['b']);
  });
});
