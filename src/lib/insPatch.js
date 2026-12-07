// ★ 2026-12-07 trial702: 介護保険証・負担割合証の内容(介護度・認定有効期間・負担割合)を利用者へ入れる決まり(個人ファイルの保存と、電波が無い所で撮った写真の送りで共通)
//   ・値か開始日が変わったら履歴に 1 件(同じ「値 + 開始日」は足さない・portalLogic.appendValueHist)
//   ・開始日が先の日付なら「変更予定」: いまの値は変えず、履歴だけ(開始日に applyDueInsurance が切り替える)
import { appendValueHist } from './portalLogic.js';

const _md = (f) => `${parseInt(f.slice(5, 7), 10)}月${parseInt(f.slice(8, 10), 10)}日`;
// patient=いまの利用者 / patch={ careLevel?, careLevelFrom?, careLevelTo?, costBurden?, costBurdenFrom?, costBurdenTo? }
// 返り値: { np(利用者に重ねる項目), reservedMsg('12月1日から「要介護2」' など・予定のとき), cmItems(ケアマネへの新着の文) }
export function tsuInsurancePatch(patient, patch, { today, by } = {}) {
  const p = patient || {}; const np = { ...(patch || {}) }; const hopt = { today, by: by || undefined };
  const grp = [['careLevel', 'careLevelHistory'], ['costBurden', 'costBurdenHistory']];
  grp.forEach(([k, hk]) => {
    if (!(k in np) && !(`${k}From` in np) && !(`${k}To` in np)) return;
    const v = k in np ? np[k] : p[k]; const f = `${k}From` in np ? np[`${k}From`] : p[`${k}From`]; const t = `${k}To` in np ? np[`${k}To`] : p[`${k}To`];
    if (String(v || '').trim() && (String(v || '') !== String(p[k] || '') || String(f || '') !== String(p[`${k}From`] || ''))) np[hk] = appendValueHist(p[hk], p[k], v, f, t, p[`${k}From`], hopt);
  });
  const cmItems = [];
  { const ol = String(p.careLevel || '').trim(), nl = String(np.careLevel ?? p.careLevel ?? '').trim(); if (np.careLevelHistory) cmItems.push(`介護保険証を更新（要介護度: ${ol && ol !== nl ? `${ol} → ` : ''}${nl}）`);
    const ob = String(p.costBurden || '').trim(), nb = String(np.costBurden ?? p.costBurden ?? '').trim(); if (np.costBurdenHistory) cmItems.push(`負担割合証を更新（${ob && ob !== nb ? `${ob} → ` : ''}${nb}）`); }
  let reservedMsg = '';
  grp.forEach(([k, hk]) => {
    if (!np[hk]) return;
    const f = String((`${k}From` in (patch || {}) ? patch[`${k}From`] : p[`${k}From`]) || ''); const v = String((k in (patch || {}) ? patch[k] : p[k]) || '');
    if (today && f > today && v !== String(p[k] || '')) { delete np[k]; delete np[`${k}From`]; delete np[`${k}To`]; reservedMsg = reservedMsg || `${_md(f)}から「${v}」`; }
  });
  return { np, reservedMsg, cmItems };
}
