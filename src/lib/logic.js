// ★ つむぎ 純粋ロジック (副作用なし)。 ここに集約して自動テスト(logic.test.js)で守る。
//   App.jsx から import して使う(同じ実装を使うことで「テストが通る=本番も正しい」を担保)。

// 招待トークン: 任意オブジェクト ⇄ URLセーフ base64 (UTF-8対応)
export const encodeInviteToken = (obj) => {
  try {
    const json = JSON.stringify(obj);
    const utf8 = unescape(encodeURIComponent(json));
    return btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch { return ''; }
};
export const decodeInviteToken = (token) => {
  try {
    if (!token) return null;
    let b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const utf8 = atob(b64);
    return JSON.parse(decodeURIComponent(escape(utf8)));
  } catch { return null; }
};

// 入力コード正規化: 半角化・大文字化・ハイフン自動補完 (FAM-XXXX-XXXX)
export const normalizeInviteCode = (raw) => {
  const s = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // ★ 2026-09-27: 数字8桁コード(1234-5678)。数字だけの入力は 4-4 区切りに整形(9桁以上は末尾を切る)
  if (/^[0-9]+$/.test(s)) { const d = s.slice(0, 8); return d.length <= 4 ? d : `${d.slice(0, 4)}-${d.slice(4)}`; }
  if (s.length <= 3) return s;
  if (s.length <= 7) return `${s.slice(0, 3)}-${s.slice(3)}`;
  return `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7, 11)}`;
};

// 個別運動スロット {itemId,value} の表示用解決。
//   - object 以外(通常運動): そのまま返す(呼び出し側で別処理)
//   - value が '○'/'◯' : 基準値(individualExercises[].defaultValue)に変換。 基準値が無ければ null
//   - value が ×・✕・x・ー・- ・空 : null (実施なし)
//   - それ以外(数値等): その値
//   mode='circle' のときは「実施なら'○'」を返す(連絡帳用)。
export const IND_NONE = '__none__'; // ★ 2026-10-13: 提供記録で「—(なし)」を明示した印(App.jsx の IND_NONE と同じ値)
export const resolveIndividualExerciseValue = (slotVal0, individualExercises, mode) => {
  if (!slotVal0 || typeof slotVal0 !== 'object') return undefined; // 個別運動でない
  const slotVal = slotVal0.itemId === IND_NONE ? { ...slotVal0, itemId: '' } : slotVal0; // 「—」は割当なし扱い
  const val = String(slotVal.value == null ? '' : slotVal.value).trim();
  const NONE = ['', '×', '✕', 'x', 'ー', '-'];
  if (mode === 'circle') {
    // ★ 明示的な「×(実施しなかった)」は割当(itemId)の有無に関わらず非表示(2026-09-02 CI単体テストが検出した実バグ修正)。
    //   従来は割当があると×でも○を返し、連絡帳に「実施した」と誤表示されていた。
    if (['×', '✕', 'x'].includes(val)) return null;
    if (NONE.includes(val) && !slotVal.itemId) return null;
    if (NONE.includes(val)) return slotVal.itemId ? '○' : null; // 空/ー は割当あり=規定値で実施の扱い
    return '○'; // 実施 → ○
  }
  if (val === '○' || val === '◯') {
    const ind = (individualExercises || []).find(x => x.itemId === slotVal.itemId);
    const dv = String((ind && ind.defaultValue) || '').trim();
    return dv || null;
  }
  if (NONE.includes(val)) return null;
  return val;
};

// 出席率(0-100)から①サービスの実施状況プルダウンの既定選択を返す。
export const monitoringStatusFromRate = (attended, rate) => {
  if (!attended) return '実施できなかった';
  if (rate != null && rate >= 100) return '実施できた';
  if (rate != null && rate >= 50) return '概ね実施できた';
  return '一部実施できなかった';
};

// 運動の「主数値」を取り出す ("10/20"→10, "15分"→15, "3往復"→3, "○"/"ー"/空→null)
export const exercisePrimaryNumber = (v) => {
  if (v == null) return null;
  const s = String(v).trim();
  if (s === '' || s === '○' || s === '◯' || s === 'ー' || s === '-' || s === '×') return null;
  const m = s.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
};

// =========================================================
// ★ 2026-10-02(扇橋 上野様「Surfaceで欠席にしたのにiPadで出席に戻る」調査で判明した同期の穴の対策)
// =========================================================

// 同じ値か(オブジェクトのキーの順番は問わない・値が undefined のキーは「無い」と同じ)。最初の違いで打ち切る。
export const deepSame = (a, b) => {
  if (a === b) return true;
  if (a === undefined || b === undefined) return a === b;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    if (typeof a === 'number' && typeof b === 'number') return a === b || (Number.isNaN(a) && Number.isNaN(b));
    return false;
  }
  const aa = Array.isArray(a), ba = Array.isArray(b);
  if (aa !== ba) return false;
  if (aa) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) { const x = a[i] === undefined ? null : a[i], y = b[i] === undefined ? null : b[i]; if (!deepSame(x, y)) return false; }
    return true;
  }
  const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) { if (!Object.prototype.hasOwnProperty.call(b, k) || !deepSame(a[k], b[k])) return false; }
  return true;
};

// ① 店舗データ(app_state)の書き込み前の判定: 時刻の印(__clock)と「最後に保存した端末」(_lastSync)以外が同じなら書かなくてよい。
//   これを書くと版(version)だけが進み、他の端末が受信→保存し直す、を繰り返す空回り(扇橋で毎秒1回以上)の原因になっていた。
const STATE_META_KEYS = new Set(['__clock', '_lastSync', '_lastSyncBy']); // ★ trial801: 最後に保存した職員の名前(_lastSyncBy)も 中身の比べから外す
// ★ trial801: 「最終更新」に出す形。職員の名前は _lastSync とは別の鍵(_lastSyncBy)に置く(ご家族・ケアマネの画面へ渡す分に 名前を入れないため)。
//   時刻が _lastSync と同じときだけ 名前を足す(前の版の端末が あとから保存したときは 時刻が合わない → 前の方の名前を出さない)
export const tsuLastSyncOf = (data) => {
  const ls = data && data._lastSync; if (!ls || typeof ls !== 'object') return ls || null;
  const by = data._lastSyncBy; const { staff: _drop, ...rest } = ls;
  return (by && typeof by === 'object' && by.staff && by.at === ls.at) ? { ...rest, staff: String(by.staff) } : rest;
};
export const sameStateIgnoringMeta = (a, b) => {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a).filter(k => !STATE_META_KEYS.has(k) && a[k] !== undefined);
  const kb = Object.keys(b).filter(k => !STATE_META_KEYS.has(k) && b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) { if (!deepSame(a[k], b[k])) return false; }
  return true;
};

// ② 保存の土台(base)より後に別経路(提供記録テーブルの受信など)で手元(cur)へ届いた記録の変更を、
//   保存する内容(next)に取り込む。next が base から変えていない項目に限り cur の値を採用する(保存で変えた項目は next のまま)。
//   これが無いと、受信の直後に古い画面から保存したとき、届いたばかりの他端末の変更(欠席など)が端末内から消えていた。
//   戻り値: { recs, n } (n = 取り込んだ記録数。0 なら next をそのまま使ってよい)
export const reconcileRemoteRecords = (curRecs, baseRecs, nextRecs) => {
  const cur = Array.isArray(curRecs) ? curRecs : [], base = Array.isArray(baseRecs) ? baseRecs : [], next = Array.isArray(nextRecs) ? nextRecs : [];
  if (cur === base) return { recs: next, n: 0 };
  const bMap = new Map(base.filter(r => r && r.id != null).map(r => [String(r.id), r]));
  const cMap = new Map(cur.filter(r => r && r.id != null).map(r => [String(r.id), r]));
  let n = 0;
  const out = next.map(nr => {
    if (!nr || nr.id == null) return nr;
    const id = String(nr.id); const b = bMap.get(id), c = cMap.get(id);
    if (!c || !b || c === b) return nr;
    let o = null;
    new Set([...Object.keys(c), ...Object.keys(b)]).forEach(k => {
      if (k === 'id' || k === '_savedAt' || k === '_fieldTs') return;
      if (deepSame(c[k], b[k])) return;          // 届いた変更なし
      if (!deepSame(nr[k], b[k])) return;        // この保存で変えた項目 → 保存の値を優先
      if (!o) o = { ...nr };
      if (c[k] === undefined) delete o[k]; else o[k] = c[k];
    });
    if (!o) return nr;
    const f = { ...(nr._fieldTs || {}) }; const cf = c._fieldTs || {};
    Object.keys(cf).forEach(k => { if ((Number(cf[k]) || 0) > (Number(f[k]) || 0)) f[k] = cf[k]; });
    if (Object.keys(f).length) o._fieldTs = f;
    o._savedAt = Math.max(Number(nr._savedAt) || 0, Number(c._savedAt) || 0);
    n++; return o;
  });
  // 土台に無く手元にだけ届いた記録(他端末の新規)は、保存の内容に無ければ足す(この保存で消したものではない)
  const nIds = new Set(next.filter(r => r && r.id != null).map(r => String(r.id)));
  cur.forEach(c => { if (!c || c.id == null) return; const id = String(c.id); if (!nIds.has(id) && !bMap.has(id)) { out.push(c); n++; } });
  return { recs: out, n };
};

// ③ 提供記録入力の画面(下書き)を、編集中でも最新の内容で作り直す。
//   fresh=最新の内容で作った行 / draft=いまの画面の行 / base=前回作り直した時点の行(同じ利用者id)。
//   この端末で変えた項目(draft が base と違う項目)だけ下書きの値を残し、それ以外は最新(fresh)にする。
//   これが無いと、編集中は他端末の変更(欠席など)が画面に出ず、その古い画面の自動保存が端末内の記録を古い値に戻していた。
//   戻り値: { rows, base, kept } (base = 次回の比較用。残した項目は前回の base の値のまま持ち越す)
export const mergeDraftRows = (freshRows, draftRows, baseRows) => {
  const fresh = Array.isArray(freshRows) ? freshRows : [], draft = Array.isArray(draftRows) ? draftRows : [], base = Array.isArray(baseRows) ? baseRows : [];
  const dMap = new Map(draft.filter(r => r && r.id != null).map(r => [String(r.id), r]));
  const bMap = new Map(base.filter(r => r && r.id != null).map(r => [String(r.id), r]));
  const rows = [], nextBase = []; let kept = 0; const seen = new Set();
  fresh.forEach(f => {
    if (!f || f.id == null) { rows.push(f); nextBase.push(f); return; }
    const id = String(f.id); seen.add(id);
    const d = dMap.get(id), b = bMap.get(id);
    if (!d && b) { nextBase.push(b); kept++; return; }        // この端末で画面から外した行(振替の取り消し待ち等) → 外したまま
    if (d && !b) { rows.push(d); kept++; return; }            // 前回の後にこの端末で足した行 → 下書きのまま
    if (!d || deepSame(d, b)) { rows.push(f); nextBase.push(f); return; }
    const r = { ...f }, nb = { ...f };
    new Set([...Object.keys(d), ...Object.keys(b)]).forEach(k => {
      if (deepSame(d[k], b[k])) return;     // 触っていない項目 → 最新
      if (d[k] === undefined) delete r[k]; else r[k] = d[k];
      if (b[k] === undefined) delete nb[k]; else nb[k] = b[k];
      kept++;
    });
    rows.push(r); nextBase.push(nb);
  });
  // 最新に無いが下書きで触っていた行(この端末で追加した等)は残す
  draft.forEach(d => { if (!d || d.id == null) return; const id = String(d.id); if (seen.has(id)) return; const b = bMap.get(id); if (b && deepSame(d, b)) return; rows.push(d); if (b) nextBase.push(b); kept++; });
  return { rows, base: nextBase, kept };
};

// ★ 2026-10-07: 送迎表のコマ(transportPlans["日付_AM|PM"])の同期は _savedAt が新しい方を丸ごと採用するが、
//   要連絡の「連絡済」(_telDone: { pid: { ck, on, t } })だけは方ごとに t が新しい方を残す
//   (2台がほぼ同時に同じコマを保存しても、もう一方で付けた/外した連絡済が消えない)。
//   win=採用する側, lose=もう一方。変える必要が無ければ win をそのまま返す(同じ参照)
// ★ 2026-10-28(ユーザー「事業所情報の施設休業日の設定が消えている」): 施設休業日(holidays=[{date,name,ampm}]・id なし)は
//   同期で丸ごと置き換えていたため、古い中身の端末が別の画面で保存すると、他の端末で登録した休業日を消していた。
//   保存の入口で中身が変わったときだけ時刻(_holTs)を刻み、送るとき(push)と受け取るとき(pull)は時刻の新しい方を採る。
//   どちらにも時刻が無い(この版より前のデータ)ときは手元を採るが、手元が空でクラウドにあればクラウドを残す(空で消さない)。
//   戻り値 { from: 'local'|'cloud', holidays, ts }
export const pickHolidays = (local, cloud) => {
  const lh = Array.isArray(local && local.holidays) ? local.holidays : [];
  const ch = Array.isArray(cloud && cloud.holidays) ? cloud.holidays : [];
  const lT = Number(local && local._holTs) || 0, cT = Number(cloud && cloud._holTs) || 0;
  if (lT || cT) return (cT > lT) ? { from: 'cloud', holidays: ch, ts: cT } : { from: 'local', holidays: lh, ts: lT };
  if (!lh.length && ch.length) return { from: 'cloud', holidays: ch, ts: 0 };
  return { from: 'local', holidays: lh, ts: 0 };
};
// ★ 2026-10-28 半日休業(ユーザー「全日と、雪などで午前だけ・午後だけも選べるように」): 施設休業日の時間帯を1か所で決める。
//   holidays=[{date,name,ampm?}] ampm: 'AM'|'PM'=半日・無し/'1日'=全日。 文字列だけの古い形('2026-12-29')は全日。
//   holidayAmpmOn → その日の休業の時間帯 ('1日'|'AM'|'PM'|null)。 fullHolidaySet → 全日休業の日付だけ(日付送り・営業日数の判定用)。
//   holidayClosesSlots → その方がその日に来る時間帯が休業で全部ふさがるか(1日利用の方は、半日休業なら残りの半日で来る)。
export const holidayOn = (holidays, iso) => (Array.isArray(holidays) ? holidays : []).find(h => h && String(h.date || h) === String(iso)) || null;
export const holidayAmpmOn = (holidays, iso) => { const h = holidayOn(holidays, iso); if (!h) return null; const a = h.ampm; return (a === 'AM' || a === 'PM') ? a : '1日'; };
export const fullHolidaySet = (holidays) => new Set((Array.isArray(holidays) ? holidays : []).filter(h => h && !(h.ampm === 'AM' || h.ampm === 'PM')).map(h => String(h.date || h)));
export const holidayClosesSlots = (ap, comingAM, comingPM) => {
  if (!ap) return false; if (ap === '1日') return true;
  if (!comingAM && !comingPM) return false;
  return (!comingAM || ap === 'AM') && (!comingPM || ap === 'PM');
};
export const holidayAmpmLabel = (ap) => ap === 'AM' ? '午前のみ' : ap === 'PM' ? '午後のみ' : '';
// ★ 2026-11-19 1119d/trial595(ユーザー「分析(稼働)の売上を入力して保存しても毎回消える」): 売上(salesRecords=[{month:'2026-04', sales, prevSales, _savedAt}])は
//   同期の合成の対象外(丸ごと手元優先)だったため、古い中身の端末(店舗の iPad 等)が別の画面で保存すると、本部が入れた売上がその端末の古い売上で上書きされていた。
//   → 月ごとに合成する。同じ月は保存時刻(_savedAt)の新しい方。時刻が無い(前の版)同士は手元。どちらかにしか無い月は残す(消さない)。
export const mergeSalesRecords = (localArr, cloudArr) => {
  const l = Array.isArray(localArr) ? localArr : [], c = Array.isArray(cloudArr) ? cloudArr : [];
  const map = new Map();
  c.forEach(r => { if (r && r.month) map.set(String(r.month), r); });
  l.forEach(r => { if (!r || !r.month) return; const k = String(r.month); const ex = map.get(k);
    if (!ex) { map.set(k, r); return; }
    const lt = Number(r._savedAt) || 0, ct = Number(ex._savedAt) || 0;
    if (lt > ct) map.set(k, r); else if (ct > lt) { /* クラウドが新しい */ } else map.set(k, r); // 同点・両方なし=手元
  });
  return [...map.values()].sort((a, b) => String(a.month).localeCompare(String(b.month)));
};
// ★ 2026-11-19 1119e/trial596(ユーザー「売上のように同期で消えるものが他に無いか調べて直して」): 棚卸しで見つかった「丸ごと手元優先」の3つ。
//   storeMembers(職員名簿)= id で合成(_savedAt の新しい方・無ければ手元)。削除は墓石(deletedIds.storeMembers)で消す(他端末の追加を潰さない)
//   familyTokkiOverrides(特記の家族 表示/非表示)= 利用者×日付(または記録ID)ごとに at の新しい方。片方にしか無い印は残す
//   noticeReads(お知らせの既読)= 職員キーごとに和集合(最大1000)
export const mergeStoreMembers = (localArr, cloudArr, tomb) => {
  const l = Array.isArray(localArr) ? localArr : [], c = Array.isArray(cloudArr) ? cloudArr : []; const t = tomb || {};
  const map = new Map(); const order = [];
  c.forEach(m => { if (m && m.id != null) { const k = String(m.id); if (!map.has(k)) order.push(k); map.set(k, m); } });
  l.forEach(m => { if (!m || m.id == null) return; const k = String(m.id); const ex = map.get(k); if (!ex) { order.push(k); map.set(k, m); return; }
    const lt = Number(m._savedAt) || 0, ct = Number(ex._savedAt) || 0; if (lt >= ct) map.set(k, m); });
  return order.filter(k => !t[k]).map(k => map.get(k));
};
export const mergeFamilyTokkiOverrides = (local, cloud) => {
  const lo = (local && typeof local === 'object') ? local : {}, co = (cloud && typeof cloud === 'object') ? cloud : {};
  const out = {};
  new Set([...Object.keys(co), ...Object.keys(lo)]).forEach(pid => {
    const a = (lo[pid] && typeof lo[pid] === 'object') ? lo[pid] : {}, b = (co[pid] && typeof co[pid] === 'object') ? co[pid] : {};
    const m = {};
    new Set([...Object.keys(b), ...Object.keys(a)]).forEach(k => { const av = a[k], bv = b[k]; if (av == null) { m[k] = bv; return; } if (bv == null) { m[k] = av; return; }
      const at = Number(av && av.at) || 0, bt = Number(bv && bv.at) || 0; m[k] = (bt > at) ? bv : av; });
    if (Object.keys(m).length) out[pid] = m;
  });
  return out;
};
export const mergeNoticeReads = (local, cloud) => {
  const lo = (local && typeof local === 'object') ? local : {}, co = (cloud && typeof cloud === 'object') ? cloud : {};
  const out = {};
  new Set([...Object.keys(co), ...Object.keys(lo)]).forEach(k => { const u = [...new Set([...(Array.isArray(co[k]) ? co[k] : []), ...(Array.isArray(lo[k]) ? lo[k] : [])].map(String))]; out[k] = u.slice(-1000); });
  return out;
};
// ★ 2026-10-30: カレンダーのタスクの済み(done[日付] = {by, at} / 戻したら {off:true, by, at})を、日付ごとに新しい方(at)でまとめる。
//   win(全体で新しい方)を基に、lose にしかない日付・lose の方が新しい日付を足す。変わらなければ win をそのまま返す
export const mergeTaskDone = (win, lose) => {
  const b = lose && lose.done;
  if (!win || !b || typeof b !== 'object') return win;
  const out = { ...((win.done && typeof win.done === 'object') ? win.done : {}) };
  let changed = false;
  Object.keys(b).forEach(k => {
    const y = b[k], x = out[k];
    const ty = (y && typeof y === 'object' && Number(y.at)) || 0, tx = (x && typeof x === 'object' && Number(x.at)) || 0;
    if (y && typeof y === 'object' && (!x || ty > tx)) { out[k] = y; changed = true; }
  });
  return changed ? { ...win, done: out } : win;
};
// ★ 2026-12-05 trial695: 連絡帳で入れた次回の時間(_cbT: { pid: 時間 }・_cbTAt: { pid: 入れた時刻 })も方ごとに新しい方を残す。
//   採用した側のコマが、その時間を入れた時刻より前に保存されたものなら、乗っている方の時間(m.t)にも入れる
//   (採用した側のコマの方が後に保存されていれば、並びを直した人の時間を残し、_cbT だけ控える = 送迎表に「連絡帳と違う」と出る)。
//   変化が無ければ同じ参照を返す(取り込みの側が「変わったか」を参照で見ている)
const _tpCbApply = (pl, pid, t) => {
  const hit = (m) => m && String(m.pid) === String(pid);
  const fix = (arr) => (Array.isArray(arr) && arr.some(m => hit(m) && m.t !== t)) ? arr.map(m => (hit(m) && m.t !== t) ? { ...m, t } : m) : arr;
  let out = pl;
  if (pl.cars && typeof pl.cars === 'object') {
    let cars = pl.cars;
    Object.keys(pl.cars).forEach(c => { const n = fix(pl.cars[c]); if (n !== pl.cars[c]) { if (cars === pl.cars) cars = { ...pl.cars }; cars[c] = n; } });
    if (cars !== pl.cars) out = { ...out, cars };
  }
  const w = fix(pl.walkers); if (w !== pl.walkers) out = { ...out, walkers: w };
  return out;
};
export const mergeTpTelDone = (win, lose) => {
  if (!win || typeof win !== 'object' || !lose || typeof lose !== 'object') return win;
  let res = win;
  const b = lose._telDone;
  if (b && typeof b === 'object') {
    const out = { ...((win._telDone && typeof win._telDone === 'object') ? win._telDone : {}) };
    let changed = false;
    Object.keys(b).forEach(pid => {
      const y = b[pid], x = out[pid];
      const ty = (y && typeof y === 'object' && Number(y.t)) || 0, tx = (x && typeof x === 'object' && Number(x.t)) || 0;
      if (y && typeof y === 'object' && (!x || ty > tx)) { out[pid] = y; changed = true; }
    });
    if (changed) res = { ...res, _telDone: out };
  }
  const ca = lose._cbTAt;
  if (ca && typeof ca === 'object' && lose._cbT && typeof lose._cbT === 'object') {
    const wAt = (win._cbTAt && typeof win._cbTAt === 'object') ? win._cbTAt : {};
    const sv = Number(win._savedAt) || 0;
    let cbT = null, cbTAt = null, body = res;
    Object.keys(ca).forEach(pid => {
      const ty = Number(ca[pid]) || 0, tx = Number(wAt[pid]) || 0; const t = lose._cbT[pid];
      if (!ty || ty <= tx || t == null || t === '') return;
      cbT = cbT || { ...((win._cbT && typeof win._cbT === 'object') ? win._cbT : {}) }; cbTAt = cbTAt || { ...wAt };
      cbT[pid] = t; cbTAt[pid] = ty;
      if (ty > sv) body = _tpCbApply(body, pid, t);
    });
    if (cbT) res = { ...body, _cbT: cbT, _cbTAt: cbTAt };
  }
  return res;
};

// ★ 2026-10-30(扇橋店: 利用者マスタの CSV 取込のあと、提供記録入力に一人しか出ない・年齢が出ない):
//   取り込んだ日付の文字が YYYY-MM-DD でない(和暦・区切りなし・Excel の通し番号・月/日/年 など)と、利用開始日より前と判定されて
//   提供記録に出ず、年齢も計算できなかった。日付はどの書き方でも読み、読めない文字は「日付なし」と同じに扱う。
//   返り値は 'YYYY-MM-DD'。読めなければ ''
const _ERA_BASE = { '明治': 1867, 'M': 1867, '大正': 1911, 'T': 1911, '昭和': 1925, 'S': 1925, '平成': 1988, 'H': 1988, '令和': 2018, 'R': 2018 };
export const dateIsoAny = (v) => {
  if (v == null) return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  let s = String(v).trim(); if (!s) return '';
  s = s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[／]/g, '/').replace(/[－‐–—]/g, '-').replace(/[．]/g, '.').replace(/[\s　]+/g, ' ').trim();
  const mk = (y, m, d) => { y = +y; m = +m; d = +d; if (!(y >= 1850 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ''; const dt = new Date(y, m - 1, d); if (dt.getMonth() !== m - 1 || dt.getDate() !== d) return ''; return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
  let m;
  if ((m = s.match(/^(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/))) return mk(m[1], m[2], m[3]); // 2024/6/1・2024-06-01・2024年6月1日・2024.6.1(後ろに時刻や「日」があっても)
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return mk(m[1], m[2], m[3]); // 20240601
  if ((m = s.match(/^(明治|大正|昭和|平成|令和|[MTSHR])\s*\.?\s*(元|\d{1,2})\s*[.\-\/年]\s*(\d{1,2})\s*[.\-\/月]\s*(\d{1,2})/i))) { // 昭和15年5月15日・S15.5.15・R6/6/1・H.30-4-1
    const k = m[1].length === 1 ? m[1].toUpperCase() : m[1]; const yy = m[2] === '元' ? 1 : +m[2]; return mk(_ERA_BASE[k] + yy, m[3], m[4]); }
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/))) return mk(m[3], m[1], m[2]) || mk(m[3], m[2], m[1]); // 6/1/2024(月/日/年)・読めなければ 日/月/年
  if (/^\d{5}$/.test(s)) { const n = +s; if (n >= 10000 && n <= 80000) { const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000); return mk(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()); } } // Excel の通し番号(1900年起点)
  return '';
};
// 利用者の日付の項目を YYYY-MM-DD にそろえる(読める書き方だけ直す・読めない文字と空はそのまま)。直した分を fixed に返す
export const PATIENT_DATE_FIELDS = ['birthDate', 'startDate', 'endDate', 'careLevelFrom', 'careLevelTo', 'costBurdenFrom', 'costBurdenTo'];
export const healPatientDates = (patients) => {
  const fixed = []; if (!Array.isArray(patients)) return { patients, fixed };
  const out = patients.map(p => {
    if (!p || typeof p !== 'object') return p; let np = null;
    PATIENT_DATE_FIELDS.forEach(k => { const v = p[k]; if (v == null || v === '' || typeof v !== 'string' && typeof v !== 'number') return; const sv = String(v); if (/^\d{4}-\d{2}-\d{2}$/.test(sv)) return; const iso = dateIsoAny(sv); if (!iso) return; if (!np) np = { ...p }; np[k] = iso; fixed.push({ id: p.id, field: k, from: sv, to: iso }); });
    return np || p; });
  return { patients: fixed.length ? out : patients, fixed };
};
// ★ 2026-10-30(ユーザー報告「休止の終了日(10/26)を過ぎたのに、利用者の状態が休止中のまま」): 状態(status)は終了日を過ぎても自動で「利用中」に書き換わらず、
//   一覧(getPatientDisplayStatus)だけが利用中と見せていた。最新の休止(開始日がいちばん新しいもの)に終了日があり、それが今日より前なら status を「利用中」にする。
//   先の日からの休止予定(開始日が今日より後)・終了日なしの休止は触らない。直した方だけ新しい参照(同期の時刻は App 側で刻む)
export const healPausedStatus = (patients, todayIso) => {
  const fixed = []; if (!Array.isArray(patients) || !/^\d{4}-\d{2}-\d{2}$/.test(String(todayIso || ''))) return { patients, fixed };
  const iso = (v) => { const s = String(v || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; };
  const out = patients.map(p => {
    if (!p || p.status !== '休止' || !Array.isArray(p.pauseHistory) || !p.pauseHistory.length) return p;
    const hist = p.pauseHistory.filter(h => h && iso(h.fromDate)); if (!hist.length) return p;
    const latest = hist.slice().sort((a, b) => iso(b.fromDate).localeCompare(iso(a.fromDate)))[0];
    const to = iso(latest.toDate); if (!to || to >= todayIso) return p;
    fixed.push({ id: p.id, toDate: to });
    return { ...p, status: '利用中', statusUpdatedAt: Date.now() };
  });
  return { patients: fixed.length ? out : patients, fixed };
};
// ★ 2026-10-30(ユーザー指示「全店舗の被保険者番号を10桁に。桁が少ない分は前に0」): 被保険者番号は10桁(LIFE の提出でも10桁)。
//   数字だけで9桁以下なら前に0を足す。英字1つ＋数字(H900000001 の形)は英字のあとを9桁に。全角は半角に・空白とハイフンは外す。それ以外(10桁以上・記号入り・空)は触らない
export const normalizeInsuranceNo = (v) => {
  const s = String(v ?? '').normalize('NFKC').replace(/[\s\-ー－‐]/g, '').trim(); if (!s) return '';
  if (/^\d{1,9}$/.test(s)) return s.padStart(10, '0');
  if (/^[A-Za-z]\d{1,9}$/.test(s)) return s[0].toUpperCase() + s.slice(1).padStart(9, "0");
  return s;
};
export const healInsuranceNo = (patients) => {
  const fixed = []; if (!Array.isArray(patients)) return { patients, fixed };
  const out = patients.map(p => { if (!p || typeof p !== 'object') return p; const v = p.insuranceNo; if (v == null || v === '') return p; const n = normalizeInsuranceNo(v); if (!n || n === String(v)) return p; fixed.push({ id: p.id, from: String(v), to: n }); return { ...p, insuranceNo: n }; });
  return { patients: fixed.length ? out : patients, fixed };
};
// ★ 2026-11-01(10/30 柴又店の件の続き・ユーザー了承): 「休止中に保存された記録」の残骸。休止の期間が終わっても、休止中に自動保存された先の日の記録が
//   状態=休止のまま残り、日誌・分析・月間などがそれをそのまま読んで休み扱いにしていた。開いたときに、
//   ・状態が休止 ・日付が今日以降(先の日だけ。過去の記録は履歴なので触らない・上限は今日から maxDays)
//   ・その日に休止していない(isPausedOn) ・その日が基本利用日/月間の予定日(isScheduledOn)
//   ・記録の状態を書いてから graceMs 以上たっている(付けたばかりの休止は、他の端末の休止設定がまだ届いていないだけかもしれないので触らない)
//   の記録を 出席 に戻す(特記が休止の書き込みなら消す)。戻すのは呼び出し側で obsMarkRecEditRec + _savedAt を付けて保存する
// ★ 2026-11-22 1122b(ユーザー「休止の終了日が16日なら17日は休止にならないように・他店舗でも遠隔で直るように」):
//   過ぎた日も PAUSE_HEAL_FROM(2026-11-01) 以降なら対象にする(休止の期間外に残った「休止」は、終了日を入れた瞬間と、どの端末が開いたときにも出席に戻る)。
//   ただしバイタル等の数値が入っている記録(hasData)は触らない(来ているのに休止になっている=人が見て直す)。
export const PAUSE_HEAL_FROM = '2026-11-01';
const _recHasData = (r) => !!r && (['temp', 'bpUpSt', 'bpDnSt', 'plSt', 'bpUpEn', 'bpDnEn', 'plEn'].some(k => r[k] || r[`${k}_AM`] || r[`${k}_PM`]) || !!r.massage
  || (r.exercises && typeof r.exercises === 'object' && Object.values(r.exercises).some(v => v && (typeof v === 'object' ? (v.value || v.done) : v))));
export const healStalePauseRecords = (records, patients, todayIso, isPausedOn, isScheduledOn, opts) => {
  const o = { graceMs: 15 * 60 * 1000, maxDays: 62, now: Date.now(), minIso: PAUSE_HEAL_FROM, hasData: _recHasData, ...(opts || {}) };
  const fixed = []; let pending = 0; if (!Array.isArray(records) || !Array.isArray(patients) || !/^\d{4}-\d{2}-\d{2}$/.test(String(todayIso || ''))) return { records, fixed, pending };
  const byId = new Map(patients.filter(p => p && p.id != null).map(p => [String(p.id), p]));
  const recIso = (r) => { const m = String(r && r.date || '').match(/(\d+)月(\d+)日/); if (!m || !r.year) return ''; return `${r.year}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`; };
  const lim = (() => { const d = new Date(`${todayIso}T00:00:00`); d.setDate(d.getDate() + o.maxDays); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const out = records.map(r => {
    if (!r || r.status !== '休止' || r.id == null) return r;
    const iso = recIso(r); if (!iso || iso < (o.minIso || todayIso) || iso > lim) return r;
    const p = byId.get(String(r.patientId)); if (!p) return r;
    if (o.hasData && o.hasData(r)) return r;
    if (isPausedOn(p, iso)) return r;
    if (isScheduledOn && !isScheduledOn(p, iso)) return r;
    const ts = Number((r._fieldTs && r._fieldTs.status) || r._savedAt || 0); if (ts && o.now - ts < o.graceMs) { pending++; return r; } // 1127d: 見送った数(あとで見直す)
    const tk = String(r.tokki || ''); const dropTk = !tk || /休止/.test(tk) || /（\d{4}\/\d{1,2}\/\d{1,2}〜）\s*$/.test(tk);
    fixed.push({ id: r.id, patientId: r.patientId, iso, tokkiCleared: dropTk && !!tk });
    return { ...r, status: '出席', ...(dropTk ? { tokki: '' } : {}) };
  });
  return { records: fixed.length ? out : records, fixed, pending };
};
// ★ 2026-11-27 1127d(ユーザー報告「月間スケジュールで休止にした人が提供記録入力で出席になっている」): 上の逆向き。
//   休止の期間に入っている日(isPausedOn)の記録が 出席/臨時(または状態なし)で、バイタル・運動などの中身が無ければ 休止 にそろえる。
//   ・欠席/振替/休業 と中身の入った記録は触らない(はっきり決めた状態・来ている=人が見て直す)
//   ・日付は minIso(PAUSE_HEAL_FROM)以降(上限なし=先の日の記録も)
//   ・記録の状態を書いてから graceMs 以内は見送る(休止の終了がまだこの端末に届いていないだけかもしれない)。
//     ただし記録のほうが休止の変更(statusUpdatedAt)より前に書かれていれば待たない(休止を付けた直後にそろう)
//   特記は触らない(休止の理由は画面が休止の履歴から出す)。保存は呼び出し側で obsMarkRecEditRec + _savedAt を付けて行う。pending = 見送った数
export const healPausedAttendRecords = (records, patients, isPausedOn, opts) => {
  const o = { graceMs: 15 * 60 * 1000, now: Date.now(), minIso: PAUSE_HEAL_FROM, hasData: _recHasData, ...(opts || {}) };
  const fixed = []; let pending = 0; if (!Array.isArray(records) || !Array.isArray(patients) || typeof isPausedOn !== 'function') return { records, fixed, pending };
  const byId = new Map(patients.filter(p => p && p.id != null && (p.status === '休止' || (Array.isArray(p.pauseHistory) && p.pauseHistory.length))).map(p => [String(p.id), p]));
  if (!byId.size) return { records, fixed, pending };
  const recIso = (r) => { const m = String(r && r.date || '').match(/(\d+)月(\d+)日/); if (!m || !r.year) return ''; return `${r.year}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`; };
  const out = records.map(r => {
    if (!r || r.id == null) return r;
    const st = r.status || ''; if (st && st !== '出席' && st !== '臨時') return r;
    const p = byId.get(String(r.patientId)); if (!p) return r;
    const iso = recIso(r); if (!iso || iso < o.minIso) return r;
    if (o.hasData && o.hasData(r)) return r;
    if (!isPausedOn(p, iso)) return r;
    const ts = Number((r._fieldTs && r._fieldTs.status) || r._savedAt || 0); const pTs = Number(p.statusUpdatedAt || 0);
    if (ts && !(pTs && ts < pTs) && o.now - ts < o.graceMs) { pending++; return r; }
    fixed.push({ id: r.id, patientId: r.patientId, iso });
    return { ...r, status: '休止' };
  });
  return { records: fixed.length ? out : records, fixed, pending };
};

// ★ 2026-11-01(ユーザー指摘「フェイスシートに自立度の欄がない」→「計画書からでも入力できてお互い更新される方が楽」):
//   日常生活自立度の保存先は personalFile.faceSheet(LIFE・計画書の新規作成/複製が読む)。10/3 にフェイスシートの画面から欄を外したあと、
//   Excel/CSV の取込以外に入れる手段がなくなっていた。計画書(3-3/3-4)を完成で保存したとき、その自立度をフェイスシートへ反映する
//   (値があって違うときだけ=新しい方が勝つ。計画書側が空の項目は触らない)。変わらなければ null を返す(呼び出し側は患者の配列を差し替えない)。
// ★ 2026-12-22 trial802: 計画書に入っている 通所の経緯 / 本人・家族の希望 を、フェイスシートの「空いている欄」へ写す(入っている欄は 変えない)。
//   通所の経緯(lifeHistory)は 現在の状況(currentSituation)も空のときだけ(計画書の経緯は この 2 つをつないで作るため・二重にしない)。400 字まで(フェイスシートの欄の上限)
export const backfillFaceSheetText = (patients, patientId, src) => {
  if (!Array.isArray(patients) || patientId == null) return null;
  const t = (v) => String(v == null ? '' : v).trim();
  const keii = t(src && src.keii), hon = t(src && src.honninKibou), kaz = t(src && src.kazokuKibou);
  if (!keii && !hon && !kaz) return null;
  let changed = false;
  const out = patients.map(p => {
    if (!p || String(p.id) !== String(patientId)) return p;
    const pf = (p.personalFile && typeof p.personalFile === 'object') ? p.personalFile : {};
    const fs = (pf.faceSheet && typeof pf.faceSheet === 'object') ? pf.faceSheet : {};
    const patch = {};
    if (keii && !t(fs.lifeHistory) && !t(fs.currentSituation)) patch.lifeHistory = keii.slice(0, 400);
    if ((hon || kaz) && !t(fs.needs)) patch.needs = [hon && (kaz ? `本人：${hon}` : hon), kaz && `家族：${kaz}`].filter(Boolean).join('\n').slice(0, 400);
    if (!Object.keys(patch).length) return p;
    changed = true;
    return { ...p, personalFile: { ...pf, faceSheet: { ...fs, ...patch, updatedAt: new Date().toISOString() } } };
  });
  return changed ? out : null;
};
export const backfillFaceSheetLevels = (patients, patientId, levels) => {
  if (!Array.isArray(patients) || patientId == null) return null;
  const adl = String((levels && levels.adlLevel) || '').trim(), dem = String((levels && levels.dementiaLevel) || '').trim();
  if (!adl && !dem) return null;
  let changed = false;
  const out = patients.map(p => {
    if (!p || String(p.id) !== String(patientId)) return p;
    const pf = (p.personalFile && typeof p.personalFile === 'object') ? p.personalFile : {};
    const fs = (pf.faceSheet && typeof pf.faceSheet === 'object') ? pf.faceSheet : {};
    const patch = {};
    if (adl && String(fs.adlLevel || '').trim() !== adl) patch.adlLevel = adl;
    if (dem && String(fs.dementiaLevel || '').trim() !== dem) patch.dementiaLevel = dem;
    if (!Object.keys(patch).length) return p;
    changed = true;
    return { ...p, personalFile: { ...pf, faceSheet: { ...fs, ...patch } } };
  });
  return changed ? out : null;
};

// ★ 2026-11-02 水元店の事故(08:20〜09:00 に「起動直後の空の状態」がクラウドへ書かれ、利用者75名・日誌・送迎表・設定が消えた。
//   経路は「更新のお知らせ」から更新する直前の保存で、読み込み前の端末の状態がそのまま送られた):
//   クラウドへ書く直前の関所。クラウドに利用者がいるのに、端末側が
//     ①利用者 0 件(local-empty)  ②まだクラウドを読み込んでいない(_sbStoreId なし = not-loaded)  ③利用者が半分未満に急減(mass-drop・クラウド10名以上のとき)
//   なら書かない(理由を返す)。allowEmpty(一括削除・重複統合など意図した減少)のときは通す。クラウドに利用者がいない(新規店舗・空の店舗)ときは従来どおり。
export function pushEmptyGuard(storeId, local, cloud, opts = {}) {
  if (opts && opts.allowEmpty) return null;
  const cp = cloud && Array.isArray(cloud.patients) ? cloud.patients.length : 0;
  const lp = local && Array.isArray(local.patients) ? local.patients.length : 0;
  // ★ 2026-11-09 1109d(テスト店舗が空になった): 「読み込み前」「別の店舗」の状態は、クラウドが空に見えても書かない。
  //   権限(RLS)や証の期限切れでクラウドの行が読めないと「行が無い=新規店舗」に見え、その端末の状態で上書きしていた
  if (!local || !local._sbStoreId) return { reason: 'not-loaded', lp, cp };
  if (String(local._sbStoreId) !== String(storeId)) return { reason: 'store-mismatch', lp, cp };
  if (cp === 0) return null;
  if (lp === 0) return { reason: 'local-empty', lp, cp };
  if (cp >= 10 && lp < cp * 0.5) return { reason: 'mass-drop', lp, cp };
  return null;
}

// ★ 2026-11-10 trial545(ユーザー承認「『消える』変化は自動では書かない」): 保存の合成結果がクラウドより「減る」とき(クラウドにある id が合成後に無く、
//   墓石にも無い)は書かない=最後の網。合成は和集合なので本来は起きない。起きたら作りの不具合なので止めて知らせる。
//   keys は見る配列の名前('patients' と記録系)。戻り値 null=問題なし / {reason:'shrink', key, n, ids}
export function pushShrinkGuard(merged, cloud, tomb, keys) {
  if (!merged || !cloud) return null;
  for (const k of (keys || [])) {
    const cv = Array.isArray(cloud[k]) ? cloud[k] : []; if (!cv.length) continue;
    const mv = Array.isArray(merged[k]) ? merged[k] : [];
    const have = new Set(mv.map(x => (x && x.id != null) ? String(x.id) : null).filter(Boolean));
    const tk = (tomb && tomb[k]) || {};
    const lost = cv.filter(x => x && x.id != null && !have.has(String(x.id)) && !tk[String(x.id)]).map(x => x.id);
    if (lost.length) return { reason: 'shrink', key: k, n: lost.length, ids: lost.slice(0, 20), cp: cv.length, mp: mv.length };
  }
  return null;
}

// ★ 2026-11-09 trial532(ユーザー要望「利用者名・緊急連絡先・ケアマネの姓と名の間が半角か全角かでバラバラ。全部半角で統一」):
//   名前の中の空白(全角・半角・連続)を半角1つにそろえる。前後の空白は外す。空白のない名前はそのまま(分けられない)
export const tsuNameSpace = (s) => String(s ?? '').replace(/[\s　]+/g, ' ').trim();
// 姓と名に分ける(全角・半角どちらの空白でも)。名が2語以上なら半角1つでつなぐ
export const tsuSplitName = (full) => { const a = tsuNameSpace(full).split(' ').filter(Boolean); return { last: a[0] || '', first: a.slice(1).join(' ') }; };
// 利用者の名前の項目(本人・フリガナ・代表家族・担当ケアマネ・送迎の連絡先)と緊急連絡先の名前を半角1つにそろえる。直した方だけ新しい参照。fixed には値を入れない(個人情報を記録に残さない)
export const PATIENT_NAME_FIELDS = ['name', 'kana', 'familyName', 'cmName', 'pickupCallName'];
export const healNameSpaces = (patients) => {
  const fixed = []; if (!Array.isArray(patients)) return { patients, fixed };
  const out = patients.map(p => {
    if (!p || typeof p !== 'object') return p; let np = null;
    PATIENT_NAME_FIELDS.forEach(k => { const v = p[k]; if (typeof v !== 'string' || !v) return; const n = tsuNameSpace(v); if (n === v) return; np = np || { ...p }; np[k] = n; fixed.push({ id: p.id, field: k }); });
    if (Array.isArray(p.emergencyContacts)) {
      let ch = false;
      const ec = p.emergencyContacts.map(c => { if (!c || typeof c.name !== 'string' || !c.name) return c; const n = tsuNameSpace(c.name); if (n === c.name) return c; ch = true; fixed.push({ id: p.id, field: 'emergencyContacts.name' }); return { ...c, name: n }; });
      if (ch) { np = np || { ...p }; np.emergencyContacts = ec; }
    }
    return np || p;
  });
  return { patients: fixed.length ? out : patients, fixed };
};
// ケアマネ担当者マスタ(systemSettings.careManagers)の名前も同じく。名前が変わった人の「前の鍵(cm|事業所|前の名前)」を返す(呼び出し側で墓石にする=和集合マージで前の名前が戻らないように)
export const healCareManagerNames = (managers) => {
  const fixed = []; if (!Array.isArray(managers)) return { managers, fixed };
  const out = managers.map(c => { if (!c || typeof c.name !== 'string' || !c.name) return c; const n = tsuNameSpace(c.name); if (n === c.name) return c; fixed.push({ office: String(c.office || '').trim(), oldKey: `cm|${String(c.office || '').trim()}|${String(c.name || '').trim()}` }); return { ...c, name: n }; });
  return { managers: fixed.length ? out : managers, fixed };
};

// ★ 2026-11-12 trial570(ユーザー: 計画書を作っていない利用者のモニタリングに「計画通りに沿えなかった」と出てケアマネから
//   「ケアプランができていなかった？」と焦った連絡が来た。体力測定をしていない店舗で「体力測定は行っていませんが」も同様):
//   モニタリングの文は「本当にあるデータだけ」で。無いもの(計画書・体力測定)には触れない。AI や定型文の出力から、
//   無いものに触れた文(。区切り)を落とす。全部落ちたら空文字。
const _MON_PLAN_RE = /計画書|ケアプラン|計画(通り|どおり|に沿|に添|に基づ|の目標|の内容|が(未|無|な)|は(未|無|な)|を(確認|立て|作成))|目標(が|は)(未|無|な|設定され)/;
const _MON_FIT_RE = /体力測定|体力テスト/;
const _MON_MISSING_RE = /(未作成|未設定|未実施|未記入|記録(が|は)(な|無)|データ(が|は)(な|無)|確認でき(ません|ない|なかった)|行(っ|われ)てい(ません|ない)|(実施|設定|作成|策定)(し|され)てい(ません|ない|なかった))/;
export function tsuMonScrub(text, opt) {
  const o = opt || {}; const hasPlan = !!o.hasPlan, hasFitness = !!o.hasFitness;
  const src = String(text == null ? '' : text); if (!src.trim()) return '';
  const parts = src.split(/(?<=[。．\n])/);
  const kept = parts.filter(x => {
    const t = x.trim(); if (!t) return false;
    if (!hasPlan && _MON_PLAN_RE.test(t)) return false;
    if (!hasFitness && _MON_FIT_RE.test(t)) return false;
    if (_MON_MISSING_RE.test(t) && (/計画|目標|体力|測定|評価表|アセスメント/.test(t))) return false;
    return true;
  });
  return kept.join('').replace(/\n{3,}/g, '\n\n').trim();
}

// ★ 2026-11-22 trial610(ユーザー「ログインしてから数秒待つ・送迎の車の中ですぐ見たい」): 起動直後に、端末の控え(前回の状態)を
//   クラウドの取り込みが終わるまで「読み込み前のまま」見せてよいか。店舗が変わった・控えに店舗の印が無い/違う・利用者 0 のときは見せない(空にする)。
//   見せるときも _sbStoreId は null にするので、保存の関所(pushEmptyGuard の not-loaded)は今までどおり止まる。
export function bootCacheKeepable(prev, storeId, isStoreChanged) {
  if (isStoreChanged || !prev || !storeId) return false;
  if (String(prev._sbStoreId || '') !== String(storeId)) return false;
  return Array.isArray(prev.patients) && prev.patients.length > 0;
}

// ★ 2026-11-25 1125d(ユーザー「提供記録で○×を付けると一瞬ついて消えることがたまにある」):
//   運動の○×(exercises)などオブジェクトの項目を、キー単位で合成する決まり。
//   older/newer = 古い側・新しい側の中身。newerStrict = 新しい側が「厳密に新しい」か。
//   ・新しい側に値がある → 採用  ・新しい側が厳密に新しく「キーはあるが空」→ はっきり消したとみて空を反映  ・それ以外 → 古い側の値を残す
//   「どちらが新しいか」は supabase.js 側が決める(項目ごとの時刻 _fieldTs[項目] があればそれ、無ければ記録全体の _savedAt)。
//   従来は記録全体の _savedAt だけで決めていたため、別端末が同じ方の記録(体温など)を少し後に保存すると、その端末の画面の
//   空欄が「新しい空=消した」と扱われ、こちらで付けたばかりの○が消えていた。
export const mergeObjKeys = (older, newer, newerStrict) => {
  const o = (older && typeof older === 'object' && !Array.isArray(older)) ? older : {};
  const n = (newer && typeof newer === 'object' && !Array.isArray(newer)) ? newer : {};
  const empty = (v) => v == null || v === '';
  const out = { ...o };
  Object.keys(n).forEach(kk => {
    if (!empty(n[kk])) out[kk] = n[kk];
    else if (newerStrict) out[kk] = n[kk];
    else if (!(kk in out)) out[kk] = n[kk];
  });
  return out;
};
// どちらを新しい側にするか: 項目ごとの時刻(aft/bft)がどちらかにあればそれで、無ければ記録全体(aNewer/newerStrict)で決める。
//   戻り値 { aNewer, strict }
export const pickObjNewer = (aNewer, newerStrict, aft, bft) => {
  const a = Number(aft) || 0, b = Number(bft) || 0;
  if (!a && !b) return { aNewer: !!aNewer, strict: !!newerStrict };
  const an = a >= b; return { aNewer: an, strict: an ? a > b : b > a };
};

// ★ 2026-11-27 1128a/trial657(ユーザー「令和8年11月1日からの認定を前もって入れていたのに、その日になっても切り替わっていなかった」):
//   変更履歴にある「開始日が来た分」を、利用者マスタのいまの値(介護度・認定有効期間／負担割合・適用期間／担当ケアマネ)へ移す。
//   今日(today)は端末の日付 'YYYY-MM-DD'。変わった人だけ新しいオブジェクトにする(変わらない人は同じ参照=保存の時刻を刻ませない)。
//   ・値が変わる分(要介護1→2 など): これまでどおり、開始日が来たら移す
//   ・値が同じ「認定更新」: これまでは移さなかった(入力したときに利用者マスタへ入れていたが、別の画面の保存で前の期間に戻ると、戻ったままだった)。
//     次の 3 つがそろうときだけ移す = ① 開始日がこの 90 日以内(入れた時点より前の古い履歴を、配信のときにまとめて書き換えない)
//     ② 利用者マスタの終了日が入っていて、その開始日より前(=いまの期間は終わっている。後から期間を直しただけの方には触らない) ③ 日付の形が正しい
export const DUE_RENEWAL_DAYS = 90;
const _dueIso = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const _dueFloor = (today, days) => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); };
const _dueOne = (p, valKey, fromKey, toKey, histKey, today, floor) => {
  const hist = Array.isArray(p[histKey]) ? p[histKey] : [];
  if (!hist.length) return null;
  const curFrom = String(p[fromKey] || '');
  if (curFrom && !_dueIso(curFrom)) return null; // 開始日の形が崩れている方は触らない
  let latest = null;
  hist.forEach(h => { if (h && _dueIso(h.from) && h.from <= today && h.from > curFrom && String(h.value == null ? '' : h.value).trim() && (!latest || h.from > latest.from)) latest = h; });
  if (!latest) return null;
  if (String(latest.value) !== String(p[valKey] == null ? '' : p[valKey])) {
    // 値が変わる分。終了日は履歴に無ければ、すでに入っている終了日を空でつぶさない(これまでと同じ)。
    // ★ 2026-11-29 1129a: ただし、すでに入っている終了日が新しい開始日より前(=前の期間の終了日)なら空にする(「11/1〜7/31」のような逆さまの期間を作らない)
    const keepTo = (_dueIso(String(p[toKey] || '')) && p[toKey] >= latest.from) ? p[toKey] : '';
    return { [valKey]: latest.value, [fromKey]: latest.from, [toKey]: (_dueIso(latest.to) && latest.to >= latest.from) ? latest.to : keepTo };
  }
  const curTo = String(p[toKey] || '');
  if (latest.from < floor) return null;
  if (!_dueIso(curTo) || curTo >= latest.from) return null;
  return { [fromKey]: latest.from, [toKey]: (_dueIso(latest.to) && latest.to >= latest.from) ? latest.to : '' };
};
// ★ 2026-11-29 1129a/trial660(ユーザー「前もって入れた分がその日に切り替わらないのは、ケアマネ情報などほかでも同じことが言える。確認を」):
//   担当ケアマネの変更予定(cmHistory の、開始日が先の行)は、開始日が来ても 1 度も切り替わっていなかった。
//   これまでの決まりは「終了日の無い行のうち、いちばん新しい開始日より後の行」を探していたが、予定の行そのものが終了日の無い行なので、
//   自分より後の行を探すことになり、いつも見つからなかった。
//   新しい決まり: 開始日が来ている行のうち、いちばん新しい開始日の行(=いまの担当のはずの行)が、利用者マスタの担当と違うときに移す。
//   配信のときに昔の履歴でいまの担当を書き換えないよう、次のときは移さない:
//     ① その行の開始日が 90 日より前  ② その行に終了日が入っていて、もう過ぎている(終わった担当)
//     ③ 利用者マスタの担当を、その開始日の当日以降に誰かが直している(項目の時刻 _fieldTs.cmOffice / cmName。開始日より後に決めた内容を優先)
//   移すときは、FAX・電話の控えも新しい事業所・担当者のものにする(名簿に無ければ空=書類は名簿から引く。前の事業所の FAX 番号を残さない)。
//   終了日の無い前の担当の行は、開始日の前日で閉じる(画面の「担当を変更」で当日に変えたときと同じ)。
const _dueJstDay = (ms) => { try { return new Date(Number(ms) + 9 * 3600000).toISOString().slice(0, 10); } catch { return ''; } };
const _dueDayBefore = (iso) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const _dueStr = (v) => String(v == null ? '' : v);
// 担当が変わったときの FAX・電話の控え(「担当を変更」の画面と自動の切り替えで同じ決まり)。ctx = { careManagers, cmOffices }(各種設定の名簿)
export const cmContactPatch = (p, office, name, ctx) => {
  const offs = (ctx && Array.isArray(ctx.cmOffices)) ? ctx.cmOffices : [], cms = (ctx && Array.isArray(ctx.careManagers)) ? ctx.careManagers : [];
  const out = {};
  const offChanged = _dueStr(p && p.cmOffice).trim() !== _dueStr(office).trim();
  const whoChanged = offChanged || _dueStr(p && p.cmName).trim() !== _dueStr(name).trim();
  if (offChanged) {
    const o = offs.find(x => x && _dueStr(x.name).trim() === _dueStr(office).trim());
    out.cmFax = _dueStr(o && o.fax);
    if (p && p.cmOfficePhone) out.cmOfficePhone = '';
  }
  if (whoChanged) {
    const c = cms.find(x => x && _dueStr(x.office).trim() === _dueStr(office).trim() && _dueStr(x.name).trim() === _dueStr(name).trim());
    out.cmPhone = _dueStr(c && (c.phoneDirect || c.phone)); // 直通があれば直通(ケアマネのアカウント登録と同じ決まり)
  }
  return out;
};
const _dueCm = (p, today, floor, ctx) => {
  const hist = Array.isArray(p.cmHistory) ? p.cmHistory : [];
  if (!hist.length) return null;
  let latest = null;
  hist.forEach(h => { if (h && _dueIso(h.from) && h.from <= today && _dueStr(h.office).trim() && (!latest || h.from >= latest.from)) latest = h; });
  if (!latest) return null;
  if (latest.to && (!_dueIso(latest.to) || latest.to < today)) return null; // ② 終わった担当(終了日の形が崩れている行も触らない)
  const office = _dueStr(latest.office), name = _dueStr(latest.name);
  const _nsp = (v) => _dueStr(v).replace(/[\s\u3000]+/g, '');
  if (_nsp(office) === _nsp(p.cmOffice) && _nsp(name) === _nsp(p.cmName)) return null; // 空白(姓と名の間・全角/半角)だけの違いは同じ担当として何もしない
  if (latest.from < floor) return null; // ①
  const ft = (p._fieldTs && typeof p._fieldTs === 'object') ? p._fieldTs : {};
  const ts = Math.max(Number(ft.cmOffice) || 0, Number(ft.cmName) || 0);
  if (ts && _dueJstDay(ts) >= latest.from) return null; // ③
  const prevDay = _dueDayBefore(latest.from);
  const nextHist = hist.map(h => (h && h !== latest && !h.to && (!h.from || (_dueIso(h.from) && h.from < latest.from))) ? { ...h, to: (_dueIso(h.from) && h.from > prevDay) ? h.from : prevDay } : h);
  return { cmOffice: office, cmName: name, ...cmContactPatch(p, office, name, ctx), cmHistory: nextHist };
};
export function applyDueInsurance(patients, today, days, ctx) {
  const list = Array.isArray(patients) ? patients : [];
  if (!_dueIso(today)) return { patients: list, changed: false, n: 0 };
  const floor = _dueFloor(today, Number.isFinite(days) ? days : DUE_RENEWAL_DAYS);
  let n = 0;
  const out = list.map(p => {
    if (!p || typeof p !== 'object') return p;
    let patch = null;
    const a = _dueOne(p, 'careLevel', 'careLevelFrom', 'careLevelTo', 'careLevelHistory', today, floor); if (a) patch = { ...(patch || {}), ...a };
    const b = _dueOne(p, 'costBurden', 'costBurdenFrom', 'costBurdenTo', 'costBurdenHistory', today, floor); if (b) patch = { ...(patch || {}), ...b };
    const c = _dueCm(p, today, floor, ctx); if (c) patch = { ...(patch || {}), ...c };
    if (!patch) return p;
    n++; return { ...p, ...patch };
  });
  return n ? { patients: out, changed: true, n } : { patients: list, changed: false, n: 0 };
}

// ★ 2026-11-30 trial668(店舗データを軽くする 段 1): ケアマネ担当者の名刺の写真を、店舗データの中(data = 写真そのもの)から写真置き場(storagePath)へ移す。
//   担当者の名簿は同期で「同じ担当者は端末側が勝つ」ので、移す前の内容を持ったままの端末が保存すると、写真そのものが店舗データへ戻ってしまう。
//   → 同じ名刺(id)が、片方は写真置き場・片方は店舗データの中 のときは、写真置き場の方を採る。
//   mine = 採ろうとしている名簿 / other = もう片方の名簿。変えるものが無ければ mine をそのまま返す(参照も同じ)。
//   名刺を消した・足した・担当者を消した、には触れない(mine にある名刺の「置き場所」だけを直す)。
export function cmCardsPreferStored(mine, other) {
  if (!Array.isArray(mine) || !Array.isArray(other)) return mine;
  const st = new Map();
  other.forEach(c => { const cards = c && c.businessCard; if (!Array.isArray(cards)) return; cards.forEach(b => { if (b && b.id != null && b.storagePath) st.set(String(b.id), b); }); });
  if (!st.size) return mine;
  let changed = false;
  const out = mine.map(c => {
    const cards = c && c.businessCard; if (!Array.isArray(cards) || !cards.length) return c;
    let ch = false;
    const nc = cards.map(b => {
      if (!b || b.id == null || b.storagePath) return b;
      const s = st.get(String(b.id)); if (!s) return b;
      ch = true; const { data: _d, url: _u, ...rest } = b; // 写真そのものは持たない
      return { ...rest, storagePath: s.storagePath, ...(s.type ? { type: s.type } : {}) };
    });
    if (!ch) return c;
    changed = true; return { ...c, businessCard: nc };
  });
  return changed ? out : mine;
}
// まだ店舗データの中に写真そのものが入っている名刺(移す対象)を並べる
export function cmCardsInline(list) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(c => { const cards = c && c.businessCard; if (!Array.isArray(cards)) return; cards.forEach(b => { if (b && b.id != null && !b.storagePath && typeof b.data === 'string' && b.data.startsWith('data:')) out.push(b); }); });
  return out;
}
