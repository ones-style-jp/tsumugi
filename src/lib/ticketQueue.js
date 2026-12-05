// ★ 2026-12-05 提供記録の表(ticket_records)へ送る「行」と「削除」の、未送信の控えと送り直し。
//   画面や Supabase には直接さわらない(通信・保存場所は env で受け取る。syncOps.js がつなぐ)。
//   本部「電波が無いときに入れた分が、全項目でちゃんと届くのか、丁寧に調べて直してほしい」(12/4)で見つけた 4 つの穴をふさぐ:
//   ① 送っている途中の行は控えに無かった(返事が来る前に画面を閉じる・返事が来ないまま固まると、その分が消える)
//      → 送る前に控えへ書き、返事が来るまで控えに残す。返事が来ない要求は打ち切る(env.rpc 側)
//   ② 削除(振替の取り消し・記録の片付け)は、通信が無いと送られず控えも無かった(読み込み直すと取り消した記録が戻る)
//      → 削除も控えて、つながったら送り直す
//   ③ 行と削除、行と行の順番が入れ替わることがあった(同時に 2 本送っていた) → 1 本ずつ順番に送る
//   ④ 送れなかった行を控えへ戻すとき、あとから入れた分より古い分を優先していた(時刻の分からない項目) → 古い方を下に重ねる
//   決まり:
//   ・1 回の送信は「削除 → 行」の順。削除を控えに入れるとき、その記録の未送信の行は捨てる(消す記録の中身は要らない)。
//     だから、削除と同じ番号の行が控えにあれば、それは削除より後に入れた行(作り直し)。削除を先に送れば、つながっているときと同じ順番になる。
//   ・送っている途中の行と同じ番号の削除が後から入ったら、その行は(失敗しても)控えへ戻さない。
//   ・あとから送る削除(入れてから 15 秒より後)は、先にサーバーの行を見る。削除を入れた時刻より後にほかの端末が書いていたら消さない
//     (つながっていたら「削除 → ほかの端末の入力」の順で、記録は残っていたはず)。
//   ・通信の失敗(届かない・打ち切り・サーバーが落ちている)なら、そこで止めて 7 秒後にやり直す。
import { mergePendingRow } from './pendRowMerge.js';

export const TQ_ROWS_LS = 'tsumugiPendingTicketRows_v1';
export const TQ_DELS_LS = 'tsumugiPendingTicketDels_v1';
export const TQ_DEL_MAX_AGE_MS = 8 * 24 * 60 * 60 * 1000; // 8 日たっても送れない削除はあきらめる(記録が残る側 = 安全な側)
export const TQ_DEL_LATE_MS = 15000;                      // これより後に送る削除は、先にサーバーの行を見る
export const TQ_DEL_NEWER_MARGIN_MS = 60000;              // 削除を入れた時刻 + これより後の書き込みがあれば消さない
export const TQ_KEEP_MAX = 500;

/**
 * env:
 *   rpc(name, args) → Promise<{ data, error }>   error = { message, net: 通信の失敗なら true } / 例外は投げない約束(投げても受ける)
 *   rowState(storeId, id) → Promise<{ found, deleted, updatedAt } | null>   null = 読めなかった(通信)
 *   ls: { get(key), set(key, str) → 書けたら true, remove(key) }
 *   idbWrite(key, valueOrNull) / idbRead(key) → Promise<value | null>
 *   log(tag, obj) / now() / onOk() / setTimer(fn, ms) / retryMs
 */
export function createTicketQueue(env) {
  const log = env.log || (() => {});
  const now = env.now || (() => Date.now());
  const onOk = env.onOk || (() => {});
  const setTimer = env.setTimer || ((fn, ms) => setTimeout(fn, ms));
  const retryMs = env.retryMs == null ? 7000 : env.retryMs;
  const ls = env.ls || { get: () => null, set: () => false, remove: () => {} };
  const idbWrite = env.idbWrite || (() => {});
  const idbRead = env.idbRead || (async () => null);

  const pending = new Map();   // `${storeId}|${id}` -> row(まだ送っていない分)
  const inflight = new Map();  // いま送っている分(返事が来るまで控えに残す)
  const dels = new Map();      // `${storeId}|${id}` -> { id, at }
  let since = 0;               // 送れなかった・起動時に戻した時刻(0 = 送れていない分は無い)
  let chain = Promise.resolve();
  let retryTimer = null;
  let persistFailLogged = false;

  const keyOf = (storeId, id) => storeId + '|' + String(id);
  // 控えに書く中身: 送っている途中の分(削除が後から入ったものは除く)に、まだ送っていない分を重ねる
  const snapshot = () => {
    const m = new Map();
    inflight.forEach((v, k) => { if (!dels.has(k)) m.set(k, v); });
    pending.forEach((v, k) => { const ex = m.get(k); m.set(k, ex ? mergePendingRow(ex, v) : v); });
    return m;
  };
  const persist = () => {
    const rows = [...snapshot().entries()].slice(-TQ_KEEP_MAX);
    const dl = [...dels.entries()].slice(-TQ_KEEP_MAX);
    try { idbWrite('rows', rows.length ? rows : null); } catch {}
    try { idbWrite('dels', dl.length ? dl : null); } catch {}
    const put = (key, arr) => {
      try {
        if (!arr.length) { ls.remove(key); return; }
        const raw = JSON.stringify(arr);
        if (ls.set(key, raw)) return;
        // 書けなかった: 前の(古い)控えを残すと、起動時に古い方が混ざる。消しておく(IndexedDB の方が正)
        ls.remove(key);
        if (!persistFailLogged) { persistFailLogged = true; log('pend-persist-fail', { n: arr.length, key: key.slice(-12) }); }
      } catch {}
    };
    put(TQ_ROWS_LS, rows); put(TQ_DELS_LS, dl);
  };
  const work = () => snapshot().size + dels.size;
  const settle = () => { if (work() === 0) since = 0; };
  const markUnsent = () => { if (!since) since = Date.now(); };
  const scheduleRetry = (storeId) => { if (!retryTimer) retryTimer = setTimer(() => { retryTimer = null; flush(storeId); }, retryMs); };
  const call = async (name, args) => {
    try { const r = await env.rpc(name, args); return r || { data: null, error: { message: 'no response', net: true } }; }
    catch (e) { return { data: null, error: { message: String((e && e.message) || e), net: true } }; }
  };

  const takeEntries = (entries, kind) => {
    let n = 0;
    (Array.isArray(entries) ? entries : []).forEach((ent) => {
      if (!Array.isArray(ent)) return;
      const [k, v] = ent;
      if (!k || !v || v.id == null) return;
      if (kind === 'dels') { if (!dels.has(k)) { dels.set(k, { id: String(v.id), at: Number(v.at) || 0 }); n++; } return; }
      // 控えの行は、この起動のあとに入れた行より古い → 下に重ねる(同じ中身なら変わらない)
      const cur = pending.get(k);
      if (!cur) { pending.set(k, v); n++; return; }
      pending.set(k, mergePendingRow(v, cur));
    });
    if (n) markUnsent();
    return n;
  };
  const restoreLs = () => {
    let n = 0;
    try { const raw = ls.get(TQ_DELS_LS); if (raw) n += takeEntries(JSON.parse(raw), 'dels'); } catch {}
    try { const raw = ls.get(TQ_ROWS_LS); if (raw) n += takeEntries(JSON.parse(raw), 'rows'); } catch {}
    return n;
  };
  const restoreIdb = async () => {
    let n = 0;
    try { n += takeEntries(await idbRead('dels'), 'dels'); } catch {}
    try { n += takeEntries(await idbRead('rows'), 'rows'); } catch {}
    return n;
  };

  async function doFlush(storeId) {
    const pre = storeId + '|';
    let delLeft = 0, touched = false;
    // ① 削除を先に
    for (const [k, d] of [...dels.entries()]) {
      if (k.indexOf(pre) !== 0) continue;
      const age = now() - (Number(d.at) || 0);
      const done = () => { const cur = dels.get(k); if (cur && cur.at === d.at) { dels.delete(k); touched = true; } };
      if (age > TQ_DEL_MAX_AGE_MS) { log('rows-delete-drop', { id: String(d.id).slice(0, 24) }); done(); continue; }
      if (age > TQ_DEL_LATE_MS && env.rowState) {
        let st = null;
        try { st = await env.rowState(storeId, String(d.id)); } catch { st = null; }
        if (!st) { delLeft++; log('rows-delete-fail', { id: String(d.id).slice(0, 24), err: 'state' }); markUnsent(); persist(); scheduleRetry(storeId); return { ok: false, n: 0 }; }
        if (!st.found || st.deleted) { done(); continue; }
        if ((Number(st.updatedAt) || 0) > (Number(d.at) || 0) + TQ_DEL_NEWER_MARGIN_MS) { log('rows-delete-skip-newer', { id: String(d.id).slice(0, 24) }); done(); continue; }
      }
      const { error } = await call('delete_ticket_record', { p_store_id: storeId, p_id: String(d.id) });
      if (!error) { done(); log('rows-delete-ok', { id: String(d.id).slice(0, 24), late: age > TQ_DEL_LATE_MS ? 1 : 0 }); continue; }
      delLeft++;
      log('rows-delete-fail', { id: String(d.id).slice(0, 24), err: String(error.message || '').slice(0, 60), net: error.net ? 1 : 0 });
      if (error.net) { markUnsent(); persist(); scheduleRetry(storeId); return { ok: false, n: 0 }; }
      // サーバーが断った削除は残して先へ(同じ番号の行は送らずに待つ)
    }
    // ② 行
    const send = [];
    pending.forEach((v, k) => { if (k.indexOf(pre) === 0 && !dels.has(k)) send.push([k, v]); });
    if (!send.length) {
      if (delLeft) { markUnsent(); scheduleRetry(storeId); }
      settle(); if (touched) persist();
      return { ok: delLeft === 0, n: 0 };
    }
    send.forEach(([k, v]) => { inflight.set(k, v); pending.delete(k); });
    const { data, error } = await call('upsert_ticket_records', { p_store_id: storeId, p_rows: send.map(x => x[1]) });
    if (!error) {
      send.forEach(([k]) => inflight.delete(k));
      try { onOk(); } catch {}
      try { const r0 = send[0][1]; log('rows-upsert', { n: send.length, id: String(r0.id).slice(0, 24), k: Object.keys(r0.data || {}).filter(x => x !== '_fieldTs').slice(0, 6).join(',') }); }
      catch { log('rows-upsert', { n: send.length }); }
      if (delLeft) { markUnsent(); scheduleRetry(storeId); }
      settle(); persist();
      return { ok: delLeft === 0, n: Number(data) || send.length };
    }
    // 送れなかった: 控えへ戻す(送っているあいだに入った新しい行があれば、古い方 = 送った行を下に重ねる)
    send.forEach(([k, v]) => {
      inflight.delete(k);
      if (dels.has(k)) return; // 送っているあいだに削除が入った記録は戻さない
      const ex = pending.get(k);
      pending.set(k, ex ? mergePendingRow(v, ex) : v);
    });
    markUnsent(); persist();
    log('rows-upsert-fail', { err: String((error && error.message) || error).slice(0, 80), pend: pending.size, net: error.net ? 1 : 0 });
    scheduleRetry(storeId);
    return { ok: false, n: 0 };
  }
  function flush(storeId) {
    const run = chain.then(() => doFlush(storeId)).catch((e) => { try { log('rows-flush-error', { err: String((e && e.message) || e).slice(0, 80) }); } catch {} return { ok: false, n: 0 }; });
    chain = run;
    return run;
  }

  return {
    enqueueRows(storeId, rows) {
      let n = 0;
      (rows || []).forEach(r => {
        if (!r || r.id == null) return;
        const k = keyOf(storeId, r.id);
        const ex = pending.get(k);
        pending.set(k, ex ? mergePendingRow(ex, r) : r);
        n++;
      });
      if (n) persist(); // 送る前に控える(返事が来る前に画面を閉じても残る)
      return flush(storeId);
    },
    enqueueDels(storeId, ids) {
      let n = 0;
      (ids || []).forEach(id => {
        if (id == null || id === '') return;
        const k = keyOf(storeId, id);
        pending.delete(k); // 消す記録の未送信の中身は要らない(送ると削除のあとに記録が戻る)
        dels.set(k, { id: String(id), at: now() });
        n++;
      });
      if (n) persist();
      return flush(storeId);
    },
    flush,
    restoreLs, restoreIdb,
    // 画面の「未送信 N件」: 送れなかった(か、起動時に控えから戻した)ときだけ数える。ふつうの保存の最中は 0
    count: () => (since ? work() : 0),
    since: () => (since && work() ? since : 0),
    work,                       // 返事待ちも含めた、まだ届いたと分かっていない件数
    // まだ届いていない削除(記録の番号 → 消した時刻)。読み込みの側が「この端末で消した記録」として扱う(読み込み直しても戻さない)
    delAts: (storeId) => { const o = {}; dels.forEach((d, k) => { if (k.indexOf(storeId + '|') === 0) o[String(d.id)] = Number(d.at) || 0; }); return o; },
    // その記録の、まだ送っていない(返事待ちの)行。無ければ null(送り直しが要るかの判断に使う)
    rowOf: (storeId, id) => { const k = keyOf(storeId, id); const a = dels.has(k) ? null : inflight.get(k), b = pending.get(k); return a && b ? mergePendingRow(a, b) : (b || a || null); },
    _peek: () => ({ pending: new Map(pending), inflight: new Map(inflight), dels: new Map(dels), since }),
  };
}
