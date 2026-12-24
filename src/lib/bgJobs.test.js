import { describe, it, expect, beforeEach } from 'vitest';
import { bgJobStart, bgJobList, bgJobGet, bgJobSubscribe, bgJobRunning, bgJobResultOf, bgJobProgress, bgJobCancel, bgJobCanceled, bgJobFinish, bgJobSeen, bgJobTake, bgJobDismiss, bgJobAnyRunning, bgJobLine, _bgJobResetForTest } from './bgJobs.js';

describe('bgJobs(画面の外で続ける作業の置き場)', () => {
  beforeEach(() => _bgJobResetForTest());
  it('始める → 進む → 終わる。変わるたびに知らせが届き、一覧は 新しい並びになる', () => {
    let n = 0; const off = bgJobSubscribe(() => { n++; });
    const id = bgJobStart({ kind: 'mon', key: 'mon:2026-12', label: 'モニタリングの AI 下書き', unit: '名', total: 3, view: 'monitoring' });
    const a = bgJobList(); expect(a).toHaveLength(1); expect(a[0].status).toBe('run'); expect(bgJobAnyRunning()).toBe(true);
    bgJobProgress(id, 2); expect(bgJobGet(id).done).toBe(2); expect(bgJobList()).not.toBe(a);
    expect(bgJobLine(bgJobGet(id))).toBe('モニタリングの AI 下書き 2 / 3 名');
    bgJobFinish(id, { status: 'done', msg: '3 名' }); expect(bgJobGet(id).status).toBe('done'); expect(bgJobGet(id).done).toBe(3); expect(bgJobAnyRunning()).toBe(false);
    expect(bgJobLine(bgJobGet(id))).toBe('モニタリングの AI 下書きが終わりました'); expect(n).toBe(3);
    off(); bgJobDismiss(id); expect(n).toBe(3); expect(bgJobList()).toHaveLength(0);
  });
  it('同じ鍵の作業が動いているあいだは 見つかる(二重に始めないため)。終わると見つからない', () => {
    const id = bgJobStart({ kind: 'mon', key: 'k1', label: 'x', total: 1 }); expect(bgJobRunning('k1').id).toBe(id); expect(bgJobRunning('k2')).toBe(null);
    bgJobFinish(id, { status: 'error', errs: ['a: 失敗'] }); expect(bgJobRunning('k1')).toBe(null); expect(bgJobGet(id).errs).toEqual(['a: 失敗']); expect(bgJobLine(bgJobGet(id))).toBe('xができませんでした');
  });
  it('中止: 印が立つだけ(作業の側が見て止まる)。終わったあとの進み・終わりは 受け付けない', () => {
    const id = bgJobStart({ kind: 'mon', key: 'k', label: 'x', total: 5 }); expect(bgJobCanceled(id)).toBe(false);
    bgJobCancel(id); expect(bgJobCanceled(id)).toBe(true); expect(bgJobLine(bgJobGet(id))).toBe('xを止めています…');
    bgJobFinish(id, { status: 'stop' }); bgJobProgress(id, 4); expect(bgJobGet(id).done).toBe(0); expect(bgJobFinish(id, { status: 'done' })).toBe(null); expect(bgJobGet(id).status).toBe('stop');
    expect(bgJobCanceled('nai')).toBe(true);
  });
  it('終わった中身は 受け取るまで残る(いちばん新しいもの)。受け取ると 知らせごと消える', () => {
    const a = bgJobStart({ kind: 'cp', key: 'cp:1', label: 'ケアプランの読み取り' }); bgJobFinish(a, { result: { v: 1 } });
    const b = bgJobStart({ kind: 'cp', key: 'cp:1', label: 'ケアプランの読み取り' }); bgJobFinish(b, { result: { v: 2 } });
    expect(bgJobResultOf('cp:1').id).toBe(b); expect(bgJobTake(b)).toEqual({ v: 2 }); expect(bgJobResultOf('cp:1').id).toBe(a); expect(bgJobTake(a)).toEqual({ v: 1 }); expect(bgJobResultOf('cp:1')).toBe(null);
    expect(bgJobLine({ status: 'run', label: 'ケアプランの読み取り', total: 0, done: 0 })).toBe('ケアプランの読み取り（作業中）');
  });
  it('見た印', () => { const id = bgJobStart({ kind: 'x', label: 'x' }); bgJobFinish(id, {}); expect(bgJobGet(id).seen).toBe(false); bgJobSeen(id); expect(bgJobGet(id).seen).toBe(true); });
});
