// =========================================================
// つむぎ ポータル(ご家族・ケアマネ)の計算部品 【純粋関数・ブラウザとサーバー(/api/portal)で共通】 (2026-10-18 データ保護 段階3.5)
//
// ここにあるのは「クラウドの店舗データ(cloud) → 次の店舗データ」の計算だけ。通信・React・import.meta は使わない(Node でも動く)。
//   供給元: src/lib/supabase.js にあった CAS(supabaseCasUpdate)の mutate 本体をそのまま移した(処理は変えていない)。
//   返り値 null = 書き込まない(対象なし・変更なし・既反映)。
// =========================================================

// ★ 2026-10-29(ユーザー「電話・住所・メール・既往歴などは、消しても後で戻ることがある→直して」): 利用者の基本情報の文字の項目も、
//   項目ごとに「新しく直した方」を残す(空にしたときも)。supabase.js の PATIENT_FIELDLEVEL(送るときのまとめ)と App.jsx の _PT_FL(直した項目に時刻を刻む)で共通に使う。
//   ここ(ご家族・ケアマネの保存)でも、直した項目に時刻を刻む(刻まないと事業所の端末の古い時刻に負けて、ご家族の直しが戻る)
export const PATIENT_TEXT_FL = ['phone','phoneMobile','email','zipCode','address','prefecture','city','addressLine','building','kiou','ryui','doctor','medicalInstitution','medicalContact','hihokenNum','kana','kanaLast','kanaFirst','gender','birthDate'];

// ★ 2026-11-28 1128a/trial659: 利用者の「項目ごとに新しい方を残す」項目の一覧(supabase.js の保存のときの付き合わせ PATIENT_FIELDLEVEL と、下の patientTakeNewerCloud で共通)
export const FAMILY_CONTACT_FL = ['familyName','familyLastName','familyFirstName','familyKana','familyKanaLast','familyKanaFirst','familyRelation','familyPhone','familyPhoneMobile','familyEmail'];
// ★ 2026-12-02 1202b: 送迎の項目(待ち合わせ場所・乗車時間・送りの所要時間・お迎えの連絡先・曜日ごとの送りの時間)も項目別に。
//   これまでは「空ならクラウドの値で埋める」扱いで、徒歩のチェックを外す・待ち合わせ場所を消すなどして空にしても、古い値が戻っていた
// ご家族・ケアマネの画面から空にしてよい項目(名前・生年月日・介護度などは空にしない)
export const PORTAL_CLEARABLE = new Set(['phone','phoneMobile','email','doctor','medicalInstitution','medicalContact','address','kiou','ryui','hihokenNum','familyKana','familyKanaLast','familyKanaFirst','familyRelation','familyPhone','familyPhoneMobile','familyEmail','cmPhone','cmFax']);
export const PORTAL_CLEARABLE_FS = new Set(['chronicDiseases','medicalInstitution','medicalContact']);
export const PATIENT_PICKUP_FL = ['pickupPlace','pickupMinutes','dropMinutes','pickupCallTo','pickupCallName','pickupCallPhone','dropTimes'];
export const PATIENT_FIELDLEVEL_KEYS = ['individualExerciseSlotDefaults','individualExercises','individualExercisesHistory','scheduleAmPm','pickupType','pickupTimes','massageNeed','onyokuDenryo','plannedExercises','careLevel','careLevelFrom','careLevelTo','costBurden','costBurdenFrom','costBurdenTo','insuranceNo','startDate','endDate','serviceCode','serviceCodes','contactBookRenraku','cmOffice','cmName','cmPhone','cmFax','cmHistory','relatedParties','addressBuilding','addressRoom', ...FAMILY_CONTACT_FL, ...PATIENT_TEXT_FL, ...PATIENT_PICKUP_FL];
// ★ 2026-11-29 trial663: 基本利用日(scheduleAmPm)と その変更履歴(scheduleChangeHistory)は 2 つで 1 組。
//   先の日付の変更を入れると scheduleAmPm は「最後に決まっている曜日」になり、今日の曜日は履歴から読み戻す(getScheduleOnDate)。
//   片方だけ別の端末の内容になると(曜日は新しいのに履歴が無い など)、変更の日が来る前から新しい曜日で動いてしまう。
//   → 組の時刻(2 つの項目時刻の大きい方)が新しい側から 2 つとも採る。supabase.js(保存のときの付き合わせ)と下の patientTakeNewerCloud で共通
export const schedHistTs = (fts) => Math.max(Number(fts && fts.scheduleChangeHistory) || 0, Number(fts && fts.scheduleAmPm) || 0);
// next と base で値が違う項目だけを取り出す(ポータルから送る内容を「自分が変えた項目だけ」にする。変えていない項目を古い手元の値で送り返さない)
export const pickChangedKeys = (next, base, keys) => { const o = {}; (keys || []).forEach(k => { const a = (next || {})[k], b = (base || {})[k]; if (String(a ?? '') !== String(b ?? '')) o[k] = a; }); return o; };
// ★ 2026-11-28 1128a/trial659(テスト店舗の 2 台の確認で見つけた): 取り込みは「手元の利用者の方が新しく保存されている(_savedAt)」と、その方を手元のまま丸ごと残す。
//   でも保存のときの付き合わせは項目ごと(_fieldTs)なので、ほかの端末が直した認定有効期間などは、クラウドには正しく残るのに、この端末の画面だけ前の内容のままになっていた
//   (保存のあとは取り直さない決まり trial624 なので、ほかの端末が次に何か保存するまで直らない)。
//   → 手元を残すときも、項目の時刻がクラウドの方が新しい項目だけはクラウドの値にする(保存のときと同じ結果)。変更履歴(介護度・負担割合)も同じ決まり。
//   緊急連絡先は別の決まり(mergeEmergencyContacts)なのでここでは触らない。変えるものが無ければ lp をそのまま返す
export function patientTakeNewerCloud(lp, cp) {
  if (!lp || !cp || typeof lp !== 'object' || typeof cp !== 'object') return lp;
  const lf = (lp._fieldTs && typeof lp._fieldTs === 'object') ? lp._fieldTs : {};
  const cf = (cp._fieldTs && typeof cp._fieldTs === 'object') ? cp._fieldTs : {};
  let out = null, ft = null;
  const _mk = () => { if (!out) { out = { ...lp }; ft = { ...lf }; } };
  const take = (k, v) => { _mk(); if (v === undefined) delete out[k]; else out[k] = v; ft[k] = Number(cf[k]); };
  PATIENT_FIELDLEVEL_KEYS.forEach(k => { if (k === 'emergencyContacts' || k === 'scheduleAmPm') return; if ((Number(cf[k]) || 0) > (Number(lf[k]) || 0)) take(k, cp[k]); });
  ['careLevelHistory', 'costBurdenHistory'].forEach(k => { if ((Number(cf[k]) || 0) > (Number(lf[k]) || 0)) take(k, histDedup(Array.isArray(cp[k]) ? cp[k] : [])); });
  // ★ 2026-11-29 trial663: 基本利用日と変更履歴は組で(schedHistTs)。クラウドの組が新しければ 2 つともクラウドの値
  if (schedHistTs(cf) > schedHistTs(lf)) {
    _mk();
    ['scheduleAmPm', 'scheduleChangeHistory'].forEach(k => { if (cp[k] === undefined) delete out[k]; else out[k] = cp[k]; const t = Math.max(Number(cf[k]) || 0, Number(lf[k]) || 0); if (t) ft[k] = t; });
  }
  // ★ 2026-11-29 trial663: 個人ファイルの中の項目(pf:フェイスシート・担当者会議 など)も、クラウドの方が新しいものはクラウドの値に(保存のときの付き合わせと同じ結果)。
  //   これまでは、ケアマネがポータルで直したフェイスシートが、利用者を直したばかりの端末の画面には出なかった。アセスメント(assessment)は別の決まりなので触らない
  { const cpf = (cp.personalFile && typeof cp.personalFile === 'object') ? cp.personalFile : {};
    Object.keys(cf).forEach(fk => { if (fk.indexOf('pf:') !== 0 || fk === 'pf:assessment') return; if (!((Number(cf[fk]) || 0) > (Number(lf[fk]) || 0))) return;
      _mk(); const sub = fk.slice(3); const npf = { ...((out.personalFile && typeof out.personalFile === 'object') ? out.personalFile : {}) };
      if (cpf[sub] === undefined) delete npf[sub]; else npf[sub] = cpf[sub]; out.personalFile = npf; ft[fk] = Number(cf[fk]); }); }
  // ★ 2026-11-29 trial663: 利用状態(利用中・休止・終了)と休止の履歴も、決めた時刻(statusUpdatedAt)がクラウドの方が新しければクラウドの値に
  if ((Number(cp.statusUpdatedAt) || 0) > (Number(lp.statusUpdatedAt) || 0)) {
    _mk(); ['status', 'pauseHistory', 'statusUpdatedAt'].forEach(k => { if (cp[k] === undefined) delete out[k]; else out[k] = cp[k]; });
  }
  if (!out) return lp;
  out._fieldTs = ft;
  return out;
}

// ★ 2026-11-27 1128a/trial657(ユーザー「保険証の認定有効期間を保存したら、同じものが 2 個 変更履歴に入った」): 介護度・負担割合の変更履歴の部品
//   【App.jsx(事業所の保存)・ここ(ケアマネの保存)・supabase.js(端末どうしの付き合わせ)で共通】
//   履歴 1 件の見分けは「値 + 開始日」。同じ値・同じ開始日の行は 1 件にまとめる(終了日・メモは入っている方、記入者は先の方)。
//   これまでは ① 足すときに「いちばん後ろの 1 件」としか比べない ② 付き合わせが「1 文字でも違えば別の行」で、同じ行が 2 つ残っていた
export const histKeyOf = (h) => { const v = String((h && h.value) || ''), f = String((h && h.from) || ''); return f ? `${v}|${f}` : `${v}||${String((h && h.to) || '')}`; };
export function histDedup(list) {
  if (!Array.isArray(list)) return list;
  const pos = new Map(); const out = []; let changed = false;
  for (const h of list) {
    if (!h || typeof h !== 'object') { changed = true; continue; } // 形の崩れた行は捨てる
    const k = histKeyOf(h);
    if (!pos.has(k)) { pos.set(k, out.length); out.push(h); continue; }
    changed = true;
    const i = pos.get(k), a = out[i];
    const m = { ...a, to: h.to || a.to || null, note: h.note || a.note || '' };
    if (a.by || h.by) m.by = a.by || h.by;
    out[i] = m;
  }
  return changed ? out : list; // 変わらなければ同じ一覧を返す(「変わった」と数えさせない)
}
// 履歴へ足す。oldValue/prevFrom=いまの値と開始日、newValue/from/to=新しい値と期間。opt = { today:'YYYY-MM-DD'(開始日が空のとき), by:記入者 }
//   ・同じ「値 + 開始日」がすでに履歴のどこかにあれば足さない(終了日だけ合わせる)
//   ・prevFrom を渡すと、値が同じでも開始日が変わったら「認定更新」として 1 件残す
export function appendValueHist(existingHist, oldValue, newValue, from, to, prevFrom, opt) {
  const o = opt || {};
  const hist = [...(histDedup(Array.isArray(existingHist) ? existingHist : []))];
  const nv = newValue == null ? '' : String(newValue);
  if (!nv) return hist; // 空は履歴を作らない
  const f = from || o.today || null;
  const valChanged = String(oldValue || '') !== nv;
  const periodChanged = prevFrom !== undefined && String(prevFrom || '') !== String(from || '');
  const at = hist.findIndex(h => String(h.value || '') === nv && String(h.from || '') === String(f || ''));
  if (at >= 0) {
    if (to && String(hist[at].to || '') !== String(to)) hist[at] = { ...hist[at], to };
    return hist;
  }
  if (!valChanged && !periodChanged) return hist; // 変更なし
  const last = hist.length ? hist[hist.length - 1] : null;
  if (oldValue) {
    if (last && !last.to) hist[hist.length - 1] = { ...last, to: f };
    else if (!hist.length) hist.push({ value: oldValue, from: prevFrom || null, to: f, note: '' });
  }
  const e = { value: nv, from: f, to: to || null, note: valChanged ? '' : '認定更新' };
  if (o.by) e.by = o.by;
  hist.push(e);
  return hist;
}

// ★ 2026-11-16 1116d: 緊急連絡先(emergencyContacts)の端末間の付き合わせ【store の push(supabase.js)・pull(App.jsx)で共通】
//   ご家族の登録で増えた連絡先が、まだ取り込んでいない店舗の端末の保存(=手元の一覧が丸ごと勝つ)で消えていた(ある店舗の利用者の長女の件)。
//   ① 項目時刻 _fieldTs.emergencyContacts の新しい方の一覧を土台にする(どちらにも無ければ aIsBase の側)
//   ② 負けた側にだけある「ご家族の登録で入った連絡先(_famAt)」は、墓石(_deletedEC=消した控え)に無く・名前+続柄が同じ方が居なければ足す(ケアマネ由来は足さない)
//   ③ 墓石は両方の和集合。 返り値: { emergencyContacts(両方に無ければ undefined), _deletedEC }
export const EC_TOMB_KEY = c => `${(c && c.name || '').trim()}|${(c && c.relation || '').trim()}|${(c && c.phone || '').trim()}|${(c && c.phoneMobile || '').trim()}`;
export const isCmContactLike = c => !!(c && (c.cmOffice || c.officePhone || c.officeFax || /ケアマネ|介護支援|居宅/.test(String(c.relation || ''))));
export function mergeEmergencyContacts(a, b, aIsBase) {
  const aL = Array.isArray(a && a.emergencyContacts) ? a.emergencyContacts : null;
  const bL = Array.isArray(b && b.emergencyContacts) ? b.emergencyContacts : null;
  const tomb = [...new Set([...(Array.isArray(a && a._deletedEC) ? a._deletedEC : []), ...(Array.isArray(b && b._deletedEC) ? b._deletedEC : [])].map(String))];
  if (!aL && !bL) return { emergencyContacts: undefined, _deletedEC: tomb };
  const tset = new Set(tomb);
  const at = Number(a && a._fieldTs && a._fieldTs.emergencyContacts) || 0, bt = Number(b && b._fieldTs && b._fieldTs.emergencyContacts) || 0;
  const aWins = (at || bt) ? (at >= bt) : !!aIsBase;
  const win = (aWins ? aL : bL) || [], lose = (aWins ? bL : aL) || [];
  const nr = c => `${String(c && c.name || '').normalize('NFKC').replace(/[\s　]/g, '')}|${String(c && c.relation || '').trim()}`;
  const res = win.filter(c => !isCmContactLike(c)); // ケアマネ由来は緊急連絡先に残さない(従来の方針)
  lose.forEach(c => {
    if (!c || !c._famAt || isCmContactLike(c)) return;
    if (!String(c.name || '').trim()) return;
    if (tset.has(EC_TOMB_KEY(c))) return;
    const k = nr(c); if (res.some(x => nr(x) === k)) return;
    res.push(c);
  });
  return { emergencyContacts: res, _deletedEC: tomb };
}

export function portalMergePatientFromFamily(cloud, patientId, patientPatch, extra) {
    const currentData = cloud;
    if (!currentData) return null; // 店舗行が無い → 何もしない
    const patients = (currentData.patients || []).map(p => {
      if (String(p.id) !== String(patientId)) return p;
      // emergencyContacts は配列マージ (重複防止)。 ★ 墓石(_deletedEC: 事業所側で削除した連絡先)は復活させない
      const _ecKey = c => `${(c.name||'').trim()}|${(c.relation||'').trim()}|${(c.phone||'').trim()}|${(c.phoneMobile||'').trim()}`;
      // ★ ケアマネ由来の連絡先は緊急連絡先(家族)には一切残さない(事業所名/事業所電話/FAXを持つ or 続柄がケアマネ系)。
      //   これで「ケアマネが緊急連絡先に混入 → 削除しても復活」を根絶する。
      const _isCmC = c => !!(c && (c.cmOffice || c.officePhone || c.officeFax || /ケアマネ|介護支援|居宅/.test(String(c.relation||''))));
      const _ecTomb = new Set(p._deletedEC || []);
      let mergedContacts = (p.emergencyContacts || []).filter(c => !_ecTomb.has(_ecKey(c)) && !_isCmC(c));
      if (patientPatch.emergencyContacts) {
        const incoming = patientPatch.emergencyContacts || [];
        incoming.forEach(c => {
          if (_ecTomb.has(_ecKey(c))) return; // 削除済み(墓石)は追加しない
          if (_isCmC(c)) return;              // ケアマネは緊急連絡先に追加しない
          const dup = mergedContacts.some(ex =>
            (ex.name||'').trim() === (c.name||'').trim() &&
            (ex.relation||'').trim() === (c.relation||'').trim()
          );
          if (!dup) mergedContacts = [...mergedContacts, { ...c, _famAt: Date.now() }]; // ★ 2026-11-16 1116d: ご家族の登録で入った印(_famAt)。端末間の付き合わせで消えないように(mergeEmergencyContacts)
        });
      }
      // relatedParties (その他関係者) も配列マージ (同名+同事業所は重複防止)
      let mergedRelated = p.relatedParties || []; let _rpAdded = false;
      if (patientPatch.relatedParties) {
        (patientPatch.relatedParties || []).forEach(c => {
          const dup = mergedRelated.some(ex =>
            (ex.name||'').trim() === (c.name||'').trim() &&
            (ex.office||'').trim() === (c.office||'').trim()
          );
          if (!dup) { mergedRelated = [...mergedRelated, c]; _rpAdded = true; }
        });
      }
      // ★ 代表家族(familyName 等)の扱い:
      //   - クラウドに代表が居らず or 「同一人物(familyName 一致)の更新」 → そのまま反映 (代表が自分の情報を編集できる)
      //   - クラウドに代表が居て「別人」が代表を上書きしようとした場合のみ → 上書きせず emergencyContacts へ追加
      //   (2人目の家族登録で代表が最新の人に化ける不具合の対策。 かつ代表本人の編集はブロックしない)
      const FAMILY_PRIMARY = ['familyName','familyLastName','familyFirstName','familyKana','familyKanaLast','familyKanaFirst','familyRelation','familyPhone','familyPhoneMobile','familyEmail'];
      const cloudName = String(p.familyName||'').trim();
      const cloudHasPrimary = !!cloudName;
      const incName = String(patientPatch.familyName||'').trim();
      // 代表フィールドを含むパッチか
      const patchHasPrimary = FAMILY_PRIMARY.some(k => patientPatch[k] !== undefined && patientPatch[k] !== null && patientPatch[k] !== '');
      // 別人による代表の上書きか (代表が居て、 名前が入っていて、 既存代表と違う)
      const isDifferentPerson = cloudHasPrimary && patchHasPrimary && incName && incName !== cloudName;
      let mergedContacts2 = mergedContacts;
      if (isDifferentPerson) {
        const incRel = String(patientPatch.familyRelation||'').trim();
        const dup2 = mergedContacts2.some(c => (c.name||'').trim() === incName && (c.relation||'').trim() === incRel);
        if (incName && !dup2) {
          mergedContacts2 = [...mergedContacts2, { name: incName, relation: incRel, phone: patientPatch.familyPhone||'', phoneMobile: patientPatch.familyPhoneMobile||'', email: patientPatch.familyEmail||'', _famAt: Date.now() }];
        }
      }
      // ★ docUpdates(更新通知ログ)は id で和集合マージ → 家族/CMの操作を事業所へ確実に届ける(上書きで消さない)
      let mergedDocUpdates = Array.isArray(p.docUpdates) ? p.docUpdates : [];
      if (Array.isArray(patientPatch.docUpdates)) {
        const _seenDu = new Set(mergedDocUpdates.map(u => u && u.id));
        patientPatch.docUpdates.forEach(u => { if (u && u.id && !_seenDu.has(u.id)) { mergedDocUpdates = [...mergedDocUpdates, u]; _seenDu.add(u.id); } });
        mergedDocUpdates = mergedDocUpdates.slice(-50);
      }
      // ★ フェイスシートの部分更新(2026-08-11): personalFile を丸ごと送ると事業所側の書類・会議記録等を
      //   家族端末の古いコピーで巻き戻すため、専用キー faceSheetPatch で指定サブ項目だけを重ねる。
      //   pf:faceSheet の _fieldTs を刻印し、端末間マージで巻き戻らないようにする。
      let mergedPersonalFile = p.personalFile;
      let _pfTs = null;
      if (patientPatch.faceSheetPatch && typeof patientPatch.faceSheetPatch === 'object') {
        const fsp = {};
        const _fsClr = new Set(Array.isArray(patientPatch.faceSheetPatch._clearKeys) ? patientPatch.faceSheetPatch._clearKeys : []); // ★ 1202b: 画面で消した項目
        Object.keys(patientPatch.faceSheetPatch).forEach(k => { if (k === '_clearKeys') return; const v = patientPatch.faceSheetPatch[k]; if (v !== undefined && v !== null && v !== '') fsp[k] = v; else if (v === '' && _fsClr.has(k) && PORTAL_CLEARABLE_FS.has(k)) fsp[k] = ''; });
        if (Object.keys(fsp).length) {
          mergedPersonalFile = { ...(p.personalFile || {}), faceSheet: { ...((p.personalFile || {}).faceSheet || {}), ...fsp } };
          _pfTs = { ...(p._fieldTs || {}), 'pf:faceSheet': Date.now() };
        }
      }
      const filteredPatch = {};
      // ★ 2026-12-02 1202b(本部「消しても戻るところを全部確認して」): 空の値は今まで受け付けていなかった(古い画面の空で事業所の値を消さないため)。
      //   そのため、ご家族が電話・メール・既往歴などを消して保存しても、事業所の画面には前の値が残っていた。
      //   → 画面で実際に消した項目(_clearKeys・元の値があって空にしたもの)だけ空で書く。_clearKeys を送らない古い画面は今までどおり
      const _clr = new Set(Array.isArray(patientPatch._clearKeys) ? patientPatch._clearKeys.filter(k => PORTAL_CLEARABLE.has(k)) : []);
      Object.keys(patientPatch).forEach(k => {
        if (k === 'emergencyContacts' || k === 'relatedParties' || k === 'docUpdates' || k === 'faceSheetPatch' || k === '_clearKeys') return;
        const v = patientPatch[k];
        if (v === '' && _clr.has(k) && String(p[k] ?? '') !== '' && !(FAMILY_PRIMARY.includes(k) && isDifferentPerson)) { filteredPatch[k] = ''; return; }
        if (v === undefined || v === null || v === '') return;
        // 別人が代表フィールドを上書きしようとした場合のみスキップ (本人/初回はそのまま反映)
        if (FAMILY_PRIMARY.includes(k) && isDifferentPerson) return;
        filteredPatch[k] = v;
      });
      // ★ 担当ケアマネ系(cm*)の更新は項目時刻を刻む(2026-09-03): 刻印なしだと項目別マージ側で
      //   スタッフ端末の古い刻印に負け、ケアマネ本人の更新が巻き戻るため。
      let _cmTs = _pfTs;
      // ★ 2026-11-29 trial663: 値が変わった項目だけ刻む。変わっていないのに刻むと、ご家族の登録のたびに担当ケアマネの時刻が新しくなり、
      //   前もって入れた「担当ケアマネの変更」がその日に切り替わらなくなる(切り替えは「そのあと手で直していないこと」を時刻で見ている)
      { const _cmKeys = ['cmName','cmOffice','cmPhone','cmFax'].filter(k => filteredPatch[k] !== undefined && String(filteredPatch[k]) !== String(p[k] ?? ''));
        if (_cmKeys.length) { _cmTs = { ...(p._fieldTs || {}), ...(_cmTs || {}) }; const _tnow = Date.now(); _cmKeys.forEach(k => { _cmTs[k] = _tnow; }); } }
      // ★ 2026-10-29: 基本情報(電話・住所・既往歴など)と介護度も、値が変わった項目だけ時刻を刻む(変わっていない項目は刻まない=事業所で直したばかりの値に勝たない)
      { const _txKeys = [...PATIENT_TEXT_FL, 'careLevel'].filter(k => filteredPatch[k] !== undefined && JSON.stringify(filteredPatch[k]) !== JSON.stringify(p[k]));
        if (_txKeys.length) { _cmTs = { ...(p._fieldTs || {}), ...(_cmTs || {}) }; const _tnow = Date.now(); _txKeys.forEach(k => { _cmTs[k] = _tnow; }); } }
      // ★ 2026-11-16 1116d(ある店舗の利用者の長女: 「新規アカウント登録」のお知らせは来たのに緊急連絡先に居ない):
      //   ここは時刻を刻まずに書いていたので、まだ取り込んでいない店舗の端末が何か保存すると、端末側の代表家族(空)や緊急連絡先(登録前の一覧)が勝って消えていた
      //   (お知らせ docUpdates は和集合なので残る)。代表家族の項目(値が変わったものだけ)と、増えた緊急連絡先に項目時刻を刻む
      { let _ecCh; try { _ecCh = JSON.stringify(mergedContacts2) !== JSON.stringify(p.emergencyContacts || []); } catch { _ecCh = true; }
        const _famKeys = FAMILY_PRIMARY.filter(k => filteredPatch[k] !== undefined && String(filteredPatch[k]) !== String(p[k] ?? ''));
        if (_ecCh || _famKeys.length) { _cmTs = { ...(p._fieldTs || {}), ...(_cmTs || {}) }; const _tnow = Date.now(); if (_ecCh) _cmTs.emergencyContacts = _tnow; _famKeys.forEach(k => { _cmTs[k] = _tnow; }); } }
      // ★ 2026-11-29 trial663: 関係者(その他の関係者)が増えたときも項目時刻を刻む(刻まないと、まだ取り込んでいない店舗の端末の保存で消える)
      if (_rpAdded) { _cmTs = { ...(p._fieldTs || {}), ...(_cmTs || {}) }; _cmTs.relatedParties = Date.now(); }
      return { ...p, ...filteredPatch, emergencyContacts: mergedContacts2, relatedParties: mergedRelated, docUpdates: mergedDocUpdates, personalFile: mergedPersonalFile, ...(_cmTs ? { _fieldTs: _cmTs } : {}) };
    });
    // ★ ケアマネ事業所/担当者マスタ (systemSettings) も、家族(関係者)登録で増えた分を統合 (重複は追加しない)
    let nextSettings = currentData.systemSettings || {};
    if (extra && (extra.cmOffices || extra.careManagers)) {
      nextSettings = { ...nextSettings };
      if (Array.isArray(extra.cmOffices)) {
        const exist = nextSettings.cmOffices || [];
        const names = new Set(exist.map(o => (o.name||'').trim()));
        const add = extra.cmOffices.filter(o => o && o.name && !names.has((o.name||'').trim()));
        if (add.length) nextSettings.cmOffices = [...exist, ...add];
      }
      if (Array.isArray(extra.careManagers)) {
        const exist = nextSettings.careManagers || [];
        // ★ 2026-09-30(試験版): 空白の違い(全角/半角)は同じ担当者とみなす。既存の担当者でメールが空なら、登録で入ったメールを補う(時刻付き)。
        const _n = s => String(s || '').normalize('NFKC').replace(/[\s　]/g, '');
        const key = c => `${_n(c.office)}|${_n(c.name)}`;
        const keys = new Set(exist.map(key));
        const add = extra.careManagers.filter(c => c && c.name && !keys.has(key(c)));
        const fill = new Map(extra.careManagers.filter(c => c && c.name && String(c.email || '').trim()).map(c => [key(c), c]));
        let filled = false;
        const merged = exist.map(c => { const f = fill.get(key(c)); if (f && !String(c.email || '').trim()) { filled = true; return { ...c, email: String(f.email).trim(), _emailTs: Number(f._emailTs) || Date.now() }; } return c; });
        if (add.length || filled) nextSettings.careManagers = [...merged, ...add];
      }
    }
    const updatedData = { ...currentData, patients, systemSettings: nextSettings };
    return updatedData;
}

export function portalAppendDocUpdate(cloud, patientId, e) {
      const currentData = cloud;
      if (!currentData) return null;
      let matched = false, already = false;
      const patients = (currentData.patients || []).map(p => {
        if (String(p.id) !== String(patientId)) return p;
        matched = true;
        const log = Array.isArray(p.docUpdates) ? p.docUpdates : [];
        if (log.some(u => u && u.id === e.id)) { already = true; return p; } // 同id既存=冪等スキップ
        return { ...p, docUpdates: [...log, e].slice(-50) };
      });
      if (!matched || already) return null; // 対象なし or 既反映 → 書き込まない(noop)
      return { ...currentData, patients };
}

export function portalMergeFaceSheetFromCM(cloud, patientId, faceSheet, meta, _now, _duId) {
  meta = meta || {};
      const currentData = cloud;
      if (!currentData) return null;
      let matched = false, already = false;
      const patients = (currentData.patients || []).map(p => {
        if (String(p.id) !== String(patientId)) return p;
        matched = true;
        const log = Array.isArray(p.docUpdates) ? p.docUpdates : [];
        if (log.some(u => u && u.id === _duId)) { already = true; return p; } // 同id既存=冪等スキップ
        const pf = p.personalFile || {};
        const newFs = { ...(pf.faceSheet || {}), ...(faceSheet || {}), updatedAt: _now, updatedBy: meta.updatedBy || 'ケアマネ' };
        const prevHist = Array.isArray(pf.faceSheetHistory) ? pf.faceSheetHistory : [];
        const version = ((prevHist[prevHist.length - 1] || {}).version || 0) + 1;
        const { genogramFiles, floorPlanFiles, pickupRouteFiles, ...textOnly } = newFs;
        const snapshot = { ...textOnly, _attachCounts: { genogram: (genogramFiles || []).length, floorPlan: (floorPlanFiles || []).length, pickupRoute: (pickupRouteFiles || []).length } };
        const hist = [...prevHist, { version, updatedAt: _now, updatedBy: newFs.updatedBy, source: meta.source || 'caremanager', snapshot }].slice(-20);
        // ★ 2026-10-04: 画面側で作った「どこをどう変えたか」(meta.items / meta.changes)を事業所へ届く docUpdates に載せる。by は family/caremanager
        const _ch = Array.isArray(meta.changes) ? meta.changes.filter(c => c && c.label).map(c => ({ label: String(c.label), before: String(c.before ?? '').slice(0, 200), after: String(c.after ?? '').slice(0, 200) })).slice(0, 40) : [];
        const docUpdates = [...log, { id: _duId, at: _now, by: (meta.source === 'family' ? 'family' : 'caremanager'), byName: newFs.updatedBy, items: (Array.isArray(meta.items) && meta.items.length ? meta.items : ['フェイスシート']), ...(_ch.length ? { changes: _ch } : {}), readOffice: false, readCm: true }].slice(-200);
        // ★ F1: フェイスシートの既往歴(kiou)を患者トップにもミラー(計画書/CSV/帳票が参照する source of truth)
        // ★ 2026-10-29: 既往歴が変わったときは項目時刻も刻む(事業所の端末の古い既往歴で戻らないように・PATIENT_TEXT_FL)
        // ★ 2026-11-29 trial663: フェイスシートと その履歴にも項目時刻を刻む(pf:faceSheet / pf:faceSheetHistory)。
        //   刻んでいなかったので、ケアマネが直す前から開いていた店舗の端末が何か保存すると、端末側の前のフェイスシートに戻ることがあった
        const _kiou = (newFs.kiou ?? p.kiou ?? ''); const _tsNow = Date.now();
        const _fsTs = { ...(p._fieldTs || {}), 'pf:faceSheet': _tsNow, 'pf:faceSheetHistory': _tsNow, ...((String(_kiou) !== String(p.kiou ?? '')) ? { kiou: _tsNow } : {}) };
        return { ...p, kiou: _kiou, _fieldTs: _fsTs, docUpdates, personalFile: { ...pf, faceSheet: newFs, faceSheetHistory: hist } };
      });
      if (!matched || already) return null;
      return { ...currentData, patients };
}

const INS_STAMP_KEYS = ['careLevel', 'careLevelFrom', 'careLevelTo', 'costBurden', 'careLevelHistory', 'costBurdenHistory'];
export function portalMergePatientDocsFromCM(cloud, patientId, patch, byName, now, _duId) {
  patch = patch || {};
    const currentData = cloud;
    if (!currentData) return null;
    let changed = [];
    const patients = (currentData.patients || []).map(p => {
      if (String(p.id) !== String(patientId)) return p;
      const np = { ...p };
      // ★ 事業所側で削除済み(墓石)の書類は、ケアマネ端末に残っていても再追加しない
      const _tomb = (p && p._delDocs && typeof p._delDocs === 'object') ? p._delDocs : {};
      const unionDocs = (key, incoming, label) => {
        if (!Array.isArray(incoming) || !incoming.length) return;
        const ex = Array.isArray(np[key]) ? np[key] : [];
        const ids = new Set(ex.map(d => String(d && d.id)));
        const add = incoming.filter(d => d && !ids.has(String(d.id)) && !_tomb[String(d.id)]);
        if (add.length) { np[key] = [...ex, ...add]; changed.push(label); }
      };
      unionDocs('docInsurance', patch.docInsurance, '介護保険証');
      unionDocs('docBurden', patch.docBurden, '負担割合証');
      // 保険証・負担割合証の内容(介護度/認定有効期間/負担割合)を利用者マスタへ反映。 値変更は変更履歴にも記録。
      const m = patch.master || {};
      // ★ 2026-12-21: 日本の今日(前は UTC の日付 = 朝 9 時までは前の日。1/1 の朝は 前の年の 12/31 になっていた)
      const nowDay = (() => { const _t = new Date(now).getTime(); return isNaN(_t) ? String(now).split('T')[0] : new Date(_t + 9 * 3600 * 1000).toISOString().slice(0, 10); })();
      // ★ App.jsx の appendValueHistory と同じ規則: 値の変更に加え、値が同じでも認定有効期間の
      //   開始日が変わったら「認定更新」として1件残す(prevFrom を渡した時のみ判定)。
      // ★ 2026-11-27 1128a/trial657: 事業所の保存と同じ部品(appendValueHist)にした。同じ「値 + 開始日」が履歴のどこかにあれば足さない
      const appendHist = (histKey, oldVal, newVal, from, to, prevFrom) => appendValueHist(np[histKey], oldVal, newVal, from, to, prevFrom, { today: nowDay });
      // ★ 同上: ここで直した介護度・認定有効期間・負担割合・変更履歴にも項目の時刻を刻む(刻まないと、事業所の端末の前の値に負けて戻ることがある)
      const _insBefore = INS_STAMP_KEYS.map(k => JSON.stringify(p[k] ?? null));
      // 介護度: 値が変わった時、または 値は同じでも認定開始日が変わった時に履歴を残す
      const _mCl = (m.careLevel != null && m.careLevel !== '') ? String(m.careLevel) : String(np.careLevel || '');
      const _mClFrom = (m.careLevelFrom != null && m.careLevelFrom !== '') ? String(m.careLevelFrom) : (np.careLevelFrom || '');
      if (_mCl && (_mCl !== String(np.careLevel || '') || _mClFrom !== String(np.careLevelFrom || ''))) {
        np.careLevelHistory = appendHist('careLevelHistory', np.careLevel, _mCl, _mClFrom, (m.careLevelTo || np.careLevelTo), np.careLevelFrom);
        if (_mCl !== String(np.careLevel || '')) { np.careLevel = _mCl; changed.push('介護度'); }
      }
      if (m.careLevelFrom != null && m.careLevelFrom !== '' && String(m.careLevelFrom) !== String(np.careLevelFrom || '')) { np.careLevelFrom = String(m.careLevelFrom); changed.push('認定有効期間'); }
      if (m.careLevelTo != null && m.careLevelTo !== '' && String(m.careLevelTo) !== String(np.careLevelTo || '')) { np.careLevelTo = String(m.careLevelTo); changed.push('認定有効期間'); }
      if (m.costBurden != null && m.costBurden !== '' && String(m.costBurden) !== String(np.costBurden || '')) {
        np.costBurdenHistory = appendHist('costBurdenHistory', np.costBurden, m.costBurden, null, null);
        np.costBurden = String(m.costBurden); changed.push('負担割合');
      }
      { const _tnow = Date.now(); let _ts = null;
        INS_STAMP_KEYS.forEach((k, i) => { if (JSON.stringify(np[k] ?? null) !== _insBefore[i]) { _ts = _ts || { ...(p._fieldTs || {}) }; _ts[k] = _tnow; } });
        if (_ts) np._fieldTs = _ts; }
      const hasAsmtText = patch.assessmentText != null && String(patch.assessmentText) !== ((np.personalFile || {}).assessment || {}).text;
      const hasAsmtFiles = Array.isArray(patch.assessmentFiles) && patch.assessmentFiles.length;
      if (hasAsmtText || hasAsmtFiles) {
        const pf = np.personalFile || {};
        const asmt = { ...(pf.assessment || {}) };
        if (patch.assessmentText != null) asmt.text = String(patch.assessmentText);
        if (hasAsmtFiles) {
          const ex = Array.isArray(asmt.files) ? asmt.files : [];
          const ids = new Set(ex.map(d => String(d && d.id)));
          asmt.files = [...ex, ...patch.assessmentFiles.filter(d => d && !ids.has(String(d.id)))];
        }
        asmt.updatedAt = now; asmt.updatedBy = byName;
        np.personalFile = { ...pf, assessment: asmt };
        changed.push('アセスメントシート');
      }
      if (changed.length) {
        const items = [...new Set(changed)];
        const log = Array.isArray(np.docUpdates) ? np.docUpdates : [];
        // ★ 同 _duId が既存なら二重追加しない(応答ロス→再試行の冪等)
        np.docUpdates = log.some(u => u && u.id === _duId) ? log : [...log, { id: _duId, at: now, by: 'caremanager', byName, items, readOffice: false, readCm: true }].slice(-50);
      }
      return np;
    });
    if (!changed.length) return null; // 変更なし → 書き込まない(noop)
    return { ...currentData, patients };
}

export function portalMarkDocUpdatesRead(cloud, patientId, flag) {
      const currentData = cloud;
      if (!currentData) return null;
      let touched = false;
      const patients = (currentData.patients || []).map(p => {
        if (String(p.id) !== String(patientId)) return p;
        const log = Array.isArray(p.docUpdates) ? p.docUpdates : [];
        if (!log.some(u => !u[flag])) return p;
        touched = true;
        return { ...p, docUpdates: log.map(u => u[flag] ? u : { ...u, [flag]: true }) };
      });
      if (!touched) return null; // 既に全既読 → 書き込まない
      return { ...currentData, patients };
}

// ★ ポータルに渡す「その利用者の分だけ」の店舗データ。ご家族の端末に店舗全員のデータを届けない(データ保護 段階3.5)。
//   pids: 見てよい利用者ID(文字列)の一覧。systemSettings は画面に必要な項目だけ(管理者パスワード等は渡さない)。
// ★ 2026-12-08(本部「同意をどの端末・どのブラウザでも 1 回に」): 同意の控え(family_accounts.consents)に入れる形。版(文字)と同意した時刻だけ。ほかのものは落とす
export function portalCleanConsents(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const s = (v) => String(v == null ? '' : v).trim().slice(0, 40);
  const v = s(c.version || c.termsVersion); if (!v) return null;
  const at = s(c.acceptedAt);
  // src: 'device' = 前にその端末で同意していた控えを、あとからサーバーへ送ったもの(acceptedAt は送った時刻)
  return { version: v, termsVersion: s(c.termsVersion) || v, privacyVersion: s(c.privacyVersion) || v, acceptedAt: /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(at) ? at : new Date().toISOString(), ...(c.src === 'device' ? { src: 'device' } : {}) };
}
export const PORTAL_SETTINGS_KEYS = ['facilityInfo', 'cmOffices', 'careManagers', 'policies']; // ポータル画面が参照する項目(2026-10-18 調査: facilityInfo/cmOffices/careManagers/policies)
// ★ 2026-12-21 段 ②: ケアマネの画面の「計画書」に出す署名の一覧。
//   出すのは 画面で署名をもらい、署名のときの紙を控えてある(snap)もの。計画書ごとに いちばん新しい署名 1 つ(いちばん新しい署名の紙がまだ控えられていなければ その計画書は出さない)。
//   消した計画書の分は出さない(計画書の並びを持っていないデータ = ポータルが受け取った後の形 では この確かめを飛ばす)。署名の線(path)は渡さない(紙の控えに入っている)
export function portalPlanSigns(cloud, pids) {
  if (!cloud || typeof cloud !== 'object') return [];
  const allow = new Set((pids || []).map(String));
  const keys = ['tsushoKeikakuRecords', 'kinouKeikakuRecords', 'undoukiRecords'];
  const hasPlans = keys.some(k => Array.isArray(cloud[k]));
  const planIds = new Set(); keys.forEach(k => (Array.isArray(cloud[k]) ? cloud[k] : []).forEach(r => { if (r && r.id != null) planIds.add(String(r.id)); }));
  const best = new Map();
  (Array.isArray(cloud.planSigns) ? cloud.planSigns : []).forEach(s => {
    if (!s || s.planId == null || !allow.has(String(s.patientId))) return;
    if (hasPlans && !planIds.has(String(s.planId))) return;
    const b = best.get(String(s.planId)); if (!b || (Number(s.at) || 0) > (Number(b.at) || 0)) best.set(String(s.planId), s);
  });
  return [...best.values()].filter(s => !!s.snap)
    .map(s => ({ id: s.id, planId: s.planId, kind: s.kind, patientId: s.patientId, date: s.date || '', at: s.at || 0, signer: s.signer || 'self', signerName: s.signerName || '', relation: s.relation || '', staffName: s.staffName || '', title: s.title || '', planDate: s.planDate || '', snap: s.snap }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.at - a.at));
}
export function portalSliceState(cloud, pids, opt) {
  if (!cloud || typeof cloud !== 'object') return null;
  const allow = new Set((pids || []).map(String));
  const pick = (arr) => (Array.isArray(arr) ? arr : []).filter(x => x && allow.has(String(x.patientId != null ? x.patientId : x.pid)));
  const ss = cloud.systemSettings || {};
  const settings = {};
  PORTAL_SETTINGS_KEYS.forEach(k => { if (ss[k] !== undefined) settings[k] = ss[k]; });
  // ★ 2026-11-30 1130b/trial665: 担当者の名簿は「事業所と担当者を選ぶ」ためだけに使う。名刺の写真(businessCard・店舗データの中に写真そのものが入っている)と
  //   メールは画面で使っていないのに、店舗の担当者 全員ぶんをご家族・ケアマネの端末へ毎回送っていた(扇橋店で約 600 KB)。渡さない。
  if (Array.isArray(settings.careManagers)) settings.careManagers = settings.careManagers.map(c => { const { _emailTs, email, businessCard, ...r } = c || {}; return r; });
  return {
    patients: (cloud.patients || []).filter(p => p && allow.has(String(p.id))),
    systemSettings: settings,
    familyAnnouncements: Array.isArray(cloud.familyAnnouncements) ? cloud.familyAnnouncements : [],
    familyPersonalAnnouncements: pick(cloud.familyPersonalAnnouncements),
    familyPhotos: pick(cloud.familyPhotos),
    // ★ 2026-12-21: 10/18 にサーバー経由へ変えたとき、分析(個人)が使う 体力測定 と モニタリング を渡し忘れていた(本物のケアマネ・ご家族の画面では 空のまま。職員の画面のプレビューは 店舗データを全部見るので気づけなかった)。
    //   体力測定 = その利用者の分。モニタリング = ケアマネだけ・確定した分だけ(下書きは渡さない。ご家族の画面には この欄が無い)
    fitnessRecords: pick(cloud.fitnessRecords),
    monitoringRecords: (opt && opt.cm) ? pick(cloud.monitoringRecords).filter(r => r.confirmed) : [],
    planSigns: (opt && opt.cm) ? portalPlanSigns(cloud, pids) : [], // ★ 2026-12-21 段 ②: 署名済みの計画書(ケアマネだけ・紙は plan_paper で 1 件ずつ)
    _lastSync: cloud._lastSync ? { device: cloud._lastSync.device, at: cloud._lastSync.at } : null, // ★ 2026-12-22: 端末と時刻だけ(最終更新に入る 職員の名前は ご家族・ケアマネの画面へ渡さない)
    __clock: cloud.__clock || 0,
  };
}
