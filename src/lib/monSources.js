// ★ 2026-12-28 trial837(本部「モニタリングの AI が参考にするもの(計画書・特記・支援経過表 など)を チェックで選べるように。店舗ごとに。
//   計画書のアドオンが無い店舗は、自動で対象外に」):
//   AI の下書きに渡す材料を 店舗ごとに選ぶ。保存先は systemSettings.monAiSources(外したものだけ false で残す・何も無ければ 全部使う)。
//   通所の回数・お休みの理由・利用状況(休止 / 利用終了)は いつも渡す(これが無いと ① が書けない)。
export const MON_SOURCES = [
  { key: 'plan', label: '計画書の目標', note: '通所介護計画書・個別機能訓練計画書の目標。② を 目標に照らして書きます' },
  { key: 'tokki', label: '特記', note: '提供記録入力の特記（その月の分）' },
  { key: 'sp', label: '支援経過表', note: 'その月に書いた経過の記録' },
  { key: 'face', label: 'フェイスシートの既往歴', note: '既往歴・現病歴と、その月に足された病名' }, // ★ trial842
  { key: 'kibun', label: '体調と その理由', note: '通所時・帰宅時の体調と、選んだ理由' },
  { key: 'vital', label: '血圧・脈拍・体温', note: '月の平均と、日ごとの数値' },
  { key: 'exercise', label: '運動', note: '取り組んだ運動と、前の月からの変化' },
  { key: 'fitness', label: '体力測定', note: 'その月に測った結果' },
];

// お店の設定から、選べない材料と その理由(計画書のアドオンなし・体力測定を実施しない)
export function monSourceLocks(ss) {
  const s = ss || {}; const a = (s.addons && typeof s.addons === 'object') ? s.addons : {}; const locks = {};
  if (!(a.tsusho_keikaku || a.kinou_keikaku || a.kasan_kinou2 || a.kasan_kagaku || a.kasan_adl)) locks.plan = '計画書の機能を使っていない店舗のため、対象外です';
  if (s.fitnessCycle && s.fitnessCycle.disabled) locks.fitness = '体力測定を「実施しない」にしているため、対象外です';
  return locks;
}

// いま使う材料 { plan: true/false, … }。選べない材料は いつも false
export function monSourcesOf(ss) {
  const s = ss || {}; const saved = (s.monAiSources && typeof s.monAiSources === 'object') ? s.monAiSources : {}; const locks = monSourceLocks(s);
  const out = {}; MON_SOURCES.forEach(d => { out[d.key] = !locks[d.key] && saved[d.key] !== false; });
  return out;
}

// チェックを変えたあとの 保存する形(外したものだけ false。全部使うなら 空)
export function monSourcesSet(ss, key, on) {
  const s = ss || {}; const saved = (s.monAiSources && typeof s.monAiSources === 'object') ? s.monAiSources : {};
  const next = {}; MON_SOURCES.forEach(d => { if (saved[d.key] === false) next[d.key] = false; });
  if (!MON_SOURCES.some(d => d.key === key)) return next;
  if (on) delete next[key]; else next[key] = false;
  return next;
}

// 画面に出す「使う / 使わない」の名前
export function monSourcesText(ss) {
  const on = monSourcesOf(ss);
  return { use: MON_SOURCES.filter(d => on[d.key]).map(d => d.label), skip: MON_SOURCES.filter(d => !on[d.key]).map(d => d.label) };
}
