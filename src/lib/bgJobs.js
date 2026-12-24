// ★ 2026-12-24 trial816(本部「AI は時間がかかるので、ほかの画面へ行っても続けてほしい。終わったら知らせてほしい」):
//   AI の下書き・読み取りを「画面(React)の外」に置く。画面を離れても 作業は続き、どの画面にいても 進み具合と「終わりました」が出る。
//   ・ここは 置き場と知らせだけ(どの画面にも依らない)。作業の中身は 始めた側が持つ。
//   ・終わった作業は 閉じるまで残る(result = 画面に戻ったときに受け取る中身。メモリの上だけ・再読み込みで消える)。
//   ・同じ key の作業が動いているあいだは 二重に始めない(bgJobRunning で確かめる)。
let _seq = 0;
const _jobs = new Map();
const _subs = new Set();
let _snap = [];
const _emit = () => { _snap = [..._jobs.values()]; _subs.forEach(f => { try { f(); } catch { /* 表示側の失敗で 作業を止めない */ } }); };
const _put = (id, patch) => { const j = _jobs.get(id); if (!j) return null; const n = { ...j, ...patch }; _jobs.set(id, n); _emit(); return n; };

export const bgJobList = () => _snap;
export const bgJobGet = (id) => _jobs.get(id) || null;
export const bgJobSubscribe = (f) => { _subs.add(f); return () => { _subs.delete(f); }; };
export const bgJobRunning = (key) => _snap.find(j => j.key === key && j.status === 'run') || null;
// 終わっていて まだ受け取っていない中身(画面に戻ったときに使う)。いちばん新しいもの
export const bgJobResultOf = (key) => [..._snap].reverse().find(j => j.key === key && j.status === 'done' && j.result != null) || null;

// kind: 種類('mon' など) / key: 同じ作業を見分ける鍵 / label: 知らせに出す名前 / total: 件数(1 件なら 0 でよい)
// view・pid・ss: 「開く」で移る画面(ss = 移る前に sessionStorage に置く [鍵, 値])/ storeKey: 始めたときの店舗(変わっていたら保存しない)
export function bgJobStart(o) {
  const id = `bg${Date.now().toString(36)}_${++_seq}`;
  _jobs.set(id, { id, kind: String(o.kind || ''), key: String(o.key || id), label: String(o.label || ''), unit: String(o.unit || '件'), total: Math.max(0, Number(o.total) || 0), done: 0,
    status: 'run', cancel: false, startedAt: Date.now(), finishedAt: 0, view: o.view || '', pid: o.pid ?? null, ss: o.ss || null, focus: o.focus || null, storeKey: o.storeKey ?? null,
    msg: '', errs: [], result: null, seen: false, hint: String(o.hint || '') });
  _emit(); return id;
}
export const bgJobProgress = (id, done) => { const j = _jobs.get(id); if (!j || j.status !== 'run') return; _put(id, { done: Math.max(0, Math.min(j.total || done, done)) }); };
export const bgJobCancel = (id) => { const j = _jobs.get(id); if (j && j.status === 'run') _put(id, { cancel: true }); };
export const bgJobCanceled = (id) => { const j = _jobs.get(id); return !j || !!j.cancel; };
// status: 'done'(できた)/ 'error'(できなかった)/ 'stop'(中止した)。errs = できなかった分の文(名前: 理由)
export function bgJobFinish(id, o) {
  const j = _jobs.get(id); if (!j || j.status !== 'run') return null;
  const p = o || {};
  return _put(id, { status: p.status || 'done', msg: String(p.msg || ''), errs: Array.isArray(p.errs) ? p.errs.map(String) : [], result: p.result ?? null, finishedAt: Date.now(), seen: !!p.seen, done: p.status === 'done' && j.total ? j.total : j.done });
}
export const bgJobSeen = (id) => { const j = _jobs.get(id); if (j && !j.seen) _put(id, { seen: true }); };
// 受け取った(画面に入れた)→ 中身を空にして 知らせも消す
export const bgJobTake = (id) => { const j = _jobs.get(id); if (!j) return null; _jobs.delete(id); _emit(); return j.result; };
export const bgJobDismiss = (id) => { if (_jobs.delete(id)) _emit(); };
export const bgJobAnyRunning = () => _snap.some(j => j.status === 'run');
// 知らせの文(名前を入れない・端末の通知にも使う)
export function bgJobLine(j) {
  if (!j) return '';
  if (j.status === 'run') return j.cancel ? `${j.label}を止めています…` : (j.total > 1 ? `${j.label} ${j.done} / ${j.total} ${j.unit}` : `${j.label}（作業中）`);
  if (j.status === 'stop') return `${j.label}を中止しました`;
  if (j.status === 'error') return `${j.label}ができませんでした`;
  return `${j.label}が終わりました`;
}
export const _bgJobResetForTest = () => { _jobs.clear(); _subs.clear(); _snap = []; _seq = 0; };
