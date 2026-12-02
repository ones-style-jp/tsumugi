// ★ 2026-12-02 1202b(本部「リセット・消すをしても戻るところが無いか、ほかも全部確認して」で見つけた):
//   月間の予定(monthlyShifts[月][利用者])の付き合わせ。利用者×月の最後の印を消すと、その利用者の行ごと無くなる
//   (送迎表の同じ日の振替の取り消し・基本利用日の変更の片付け など)。消した時刻は _msTs[月][利用者] に刻まれるのに、
//   付き合わせが「片方にしか無い行は残す」だったので、消した行がクラウドから戻っていた(取り消した振替・欠席がまた出る)。
//   → 片方にしか無い行は、無い側の時刻の方が新しければ「消した」とみなして残さない。
//      その月の表そのものが無い側(まだ読んでいない・控えに移した など)は「消した」とみなさない。時刻が同じなら従来どおり残す
export function msPickPid({ hasL, hasC, lv, cv, lt = 0, ct = 0, localNewerGlobal = true, lMonth = true, cMonth = true }) {
  if (hasL && hasC) { const useLocal = (lt || ct) ? (lt >= ct) : localNewerGlobal; return { keep: true, value: useLocal ? lv : cv }; }
  if (hasL) return (cMonth && ct > lt) ? { keep: false } : { keep: true, value: lv };
  if (hasC) return (lMonth && lt > ct) ? { keep: false } : { keep: true, value: cv };
  return { keep: false };
}
// 取り込み(pull)のあと: 手元で消した行(手元の時刻が新しい)を、取り込んだ内容から外す。外した数を返す(merged を書きかえる)
export function msDropLocalDeletions(prevMs, prevTs, merged) {
  let n = 0;
  if (!prevMs || typeof prevMs !== 'object' || !prevTs || typeof prevTs !== 'object' || !merged) return 0;
  const cTs = (merged._msTs && typeof merged._msTs === 'object') ? merged._msTs : {};
  Object.keys(prevTs).forEach(mk => {
    const lm = prevMs[mk]; const lt0 = prevTs[mk];
    if (!lm || typeof lm !== 'object' || !lt0 || typeof lt0 !== 'object') return;
    Object.keys(lt0).forEach(pid => {
      if (Object.prototype.hasOwnProperty.call(lm, pid)) return;
      const mm = merged.monthlyShifts && merged.monthlyShifts[mk];
      if (!mm || !Object.prototype.hasOwnProperty.call(mm, pid)) return;
      const lt = Number(lt0[pid]) || 0, ct = Number(cTs[mk] && cTs[mk][pid]) || 0;
      if (lt <= ct) return;
      const nm = { ...mm }; delete nm[pid];
      merged.monthlyShifts = { ...merged.monthlyShifts, [mk]: nm };
      merged._msTs = { ...(merged._msTs || {}), [mk]: { ...((merged._msTs || {})[mk] || {}), [pid]: lt } };
      n++;
    });
  });
  return n;
}
