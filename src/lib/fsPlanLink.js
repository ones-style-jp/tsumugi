// ★ 2026-12-23 trial803(本部「フェイスシートで変えたら 計画書にも。前回を写して作るとき、フェイスシートで変わっているところだけ
//   『フェイスシートから更新されています』と出して、押せば そこが変わる」「計画書から変えた場合は フェイスシートに自動で入る。
//   いつ更新されたかが 分かるように」):
//   通所介護計画書 ⇄ フェイスシート の行き来。画面を持たない(単体テストできる)決まりだけを ここに置く。
//
//   計画書 → フェイスシート(planToFaceSheet):
//     ・書くのは「この計画書を作るなかで 職員が その欄を直した」とき(touched)だけ。前回から写しただけの古い文で、あとから直したフェイスシートを 上書きしない
//     ・フェイスシートの欄が空なら、直していなくても入れる(trial802 と同じ)
//     ・計画書の欄が空なら フェイスシートは消さない / 計画書の文が フェイスシートの頭の一部(枠に入らず切れた形)なら 書かない
//     ・書いたら planSync に 日付・計画書・前の内容 を残す(フェイスシートで「〇月〇日 計画書から更新」と出す)
//   フェイスシート → 計画書(fsPlanNews):
//     ・前回を写して作るとき、フェイスシート(と利用者マスタ)から作る文が「前回の計画書を作ったときから 変わっている」欄だけを返す。自動では書きかえない(職員が押す)
const t = (v) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim();
export const FS_PLAN_KEYS = ['keii', 'honninKibou', 'kazokuKibou', 'shakaiSanka', 'kyotakuKankyo', 'kenkoJotai', 'iryoRisk'];
export const FS_PLAN_LABEL = { lifeHistory: '通所の経緯', needs: '本人・家族の主訴・意向' };

// フェイスシートの「主訴・意向」(1 つの欄)を 本人 / 家族 に分ける。「本人：」「家族：」の見出しが無ければ 全部 本人
export function fsNeedsSplit(needs) {
  const s = t(needs); if (!s) return { honnin: '', kazoku: '' };
  if (!/^(ご?本人|ご?家族)[：:]/m.test(s)) return { honnin: s, kazoku: '' };
  const o = { honnin: [], kazoku: [] }; let cur = 'honnin';
  for (const ln of s.split('\n')) { const m = ln.match(/^(ご?本人|ご?家族)[：:]\s*(.*)$/); if (m) { cur = /家族/.test(m[1]) ? 'kazoku' : 'honnin'; if (m[2]) o[cur].push(m[2]); } else o[cur].push(ln); }
  return { honnin: o.honnin.join('\n').trim(), kazoku: o.kazoku.join('\n').trim() };
}
export function fsNeedsJoin(honnin, kazoku) { const h = t(honnin), k = t(kazoku); return [h && (k ? `本人：${h}` : h), k && `家族：${k}`].filter(Boolean).join('\n'); }

// 書いた文の目印(フェイスシートの側で あとから直されたら「計画書から更新」の印を出さないため)。中身は残さない
export function fsTextMark(s) { const x = t(s); let h = 5381; for (let i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) >>> 0; return x.length + ':' + h.toString(36); }

// 計画書(rec)の 経緯 / 希望 を フェイスシート(fs)へ。戻り値 { patch, sync, keys } か null(変えるものが無い)
//   touched = { keii, honninKibou, kazokuKibou }(この計画書を作るなかで 職員が直した欄)。meta = { at(ISO), planId, planDate }
export function planToFaceSheetPatch(fs, rec, touched, meta) {
  const f = (fs && typeof fs === 'object') ? fs : {}; const r = rec || {}; const tc = touched || {}; const m = meta || {};
  const patch = {}; const sync = {}; const keys = [];
  const stamp = (prev, extra) => ({ at: m.at || new Date().toISOString(), planId: m.planId || '', planDate: m.planDate || '', prev: String(prev || '').slice(0, 800), ...(extra || {}) });
  // 通所の経緯: 計画書の経緯は フェイスシートの「通所の経緯」+「現在の状況」をつないだ文
  const keii = t(r.keii), lh = t(f.lifeHistory), cs = t(f.currentSituation), cur = [lh, cs].filter(Boolean).join('\n');
  if (keii && keii !== cur && !(cur && cur.startsWith(keii))) {
    if (!cur || tc.keii) {
      let nl = keii, ncs = cs;
      if (cs && keii === cs) nl = '';
      else if (cs && keii.endsWith('\n' + cs)) nl = keii.slice(0, keii.length - cs.length - 1).trim();
      else ncs = ''; // 両方をつないだ文を 書き直した → 1 つの欄にまとめる(同じ文が 2 回出ないように)
      nl = nl.slice(0, 400);
      if (nl !== lh || ncs !== cs) {
        patch.lifeHistory = nl; if (ncs !== cs) patch.currentSituation = ncs;
        sync.lifeHistory = stamp(lh, { mark: fsTextMark(nl), ...(ncs !== cs ? { prevCs: cs.slice(0, 800) } : {}) }); keys.push('lifeHistory');
      }
    }
  }
  // 主訴・意向: 計画書は 本人 / 家族 の 2 欄。計画書で空の欄は フェイスシートの分を残す
  const hon = t(r.honninKibou), kaz = t(r.kazokuKibou), nd = t(f.needs), cn = fsNeedsSplit(nd);
  if (hon || kaz) {
    const nh = hon || cn.honnin, nk = kaz || cn.kazoku;
    const cut = (a, b) => !!(a && b && b !== a && b.startsWith(a)); // 計画書の文が フェイスシートの頭の一部
    const same = nh === cn.honnin && nk === cn.kazoku;
    if (!same && !(cut(hon, cn.honnin) && (!kaz || kaz === cn.kazoku)) && (!nd || tc.honninKibou || tc.kazokuKibou)) {
      const nn = fsNeedsJoin(nh, nk).slice(0, 400);
      if (nn && nn !== nd) { patch.needs = nn; sync.needs = stamp(nd, { mark: fsTextMark(nn) }); keys.push('needs'); }
    }
  }
  return keys.length ? { patch, sync, keys } : null;
}

// 利用者の並びに当てはめる(変わらなければ null)
export function planToFaceSheet(patients, patientId, rec, touched, meta) {
  if (!Array.isArray(patients) || patientId == null) return null;
  let hit = null;
  const out = patients.map(p => {
    if (!p || String(p.id) !== String(patientId)) return p;
    const pf = (p.personalFile && typeof p.personalFile === 'object') ? p.personalFile : {};
    const fs = (pf.faceSheet && typeof pf.faceSheet === 'object') ? pf.faceSheet : {};
    const r = planToFaceSheetPatch(fs, rec, touched, meta); if (!r) return p;
    hit = r;
    return { ...p, personalFile: { ...pf, faceSheet: { ...fs, ...r.patch, planSync: { ...((fs.planSync && typeof fs.planSync === 'object') ? fs.planSync : {}), ...r.sync }, updatedAt: (meta && meta.at) || new Date().toISOString() } } };
  });
  return hit ? { patients: out, keys: hit.keys } : null;
}

// フェイスシートに出す印: その欄が「計画書から更新」されたままなら { at, planDate, prev } / あとから直されていたら null
export function fsPlanSyncOf(fs, key) {
  const e = fs && fs.planSync && fs.planSync[key]; if (!e || !e.at) return null;
  if (e.mark && e.mark !== fsTextMark(fs[key])) return null;
  return e;
}

// フェイスシート → 計画書: 前回を写した下書き(rec)で、フェイスシートから作る文(auto)が 前回のとき(snap)から変わっている欄
//   auto / snap = { keii, honninKibou, … }(FS_PLAN_KEYS)。snap が無い(前の版で作った計画書)ときは fsNewer(フェイスシートの方が あとから直されている)で見る。
//   keep = 一時保存に残っていた知らせ(欄の名前の並び)。戻り値 { 欄: フェイスシートの今の文 }
export function fsPlanNews(auto, rec, snap, opts) {
  const a = auto || {}, r = rec || {}, o = opts || {}; const out = {};
  for (const k of FS_PLAN_KEYS) {
    const nv = t(a[k]), cv = t(r[k]); if (!nv || nv === cv) continue;
    if (cv && nv.startsWith(cv)) continue; // 計画書の文は 枠に入る分だけ(切れた形)= 同じとみる
    const kept = Array.isArray(o.keep) && o.keep.includes(k);
    const changed = snap ? nv !== t(snap[k]) : !!o.fsNewer;
    if (kept || changed) out[k] = nv;
  }
  return out;
}
// 計画書に残す控え(次に写すときに「変わったか」を見るため)
export function fsPlanSnap(auto) { const a = auto || {}; const o = {}; for (const k of FS_PLAN_KEYS) o[k] = t(a[k]); return o; }
