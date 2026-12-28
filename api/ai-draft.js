// Vercel Serverless Function: AI呼び出しの本部一括プロキシ(2026-09-08 / 2026-09-17 改修)
// 各事業所がAPIキーを個別設定しなくても、本部が1つ設定すれば全店でAIが使える。
//
// ★ キーの置き場所(優先順)
//   1) Vercel環境変数 ANTHROPIC_API_KEY (Sensitive)
//   2) Supabase の app_secrets テーブル(管理局の画面から登録・service_roleでのみ読める)
//   どちらもサーバー側だけが読む。ブラウザへは絶対に返さない(configured の真偽だけ返す)。
//   ※ app_state には保存しないこと。app_state は公開キーで誰でも読めるため、キーが実質公開される。
//
// 環境変数:
//   ANTHROPIC_API_KEY        - 本部のClaude APIキー(任意。あれば最優先)
//   VITE_SUPABASE_URL        - Supabase URL(app_secrets を使う場合)
//   SUPABASE_SERVICE_ROLE_KEY- service_role キー(同上)
//
// GET  /api/ai-draft → { configured: true/false, source: 'env'|'db'|null }
// POST /api/ai-draft → Anthropic Messages APIへ転送し、応答をそのまま返す
//   body: { model, max_tokens, messages, system?, storeId? }
//   storeId は将来の「料金プランごとのAI利用可否・上限」判定用(現状は全店許可)。
//
// ★ 2026-12-11 試験版: ケアプラン(居宅サービス計画書)の読み取り body.kind === 'careplan'
//   PDF・写真を渡すので 1 回が大きい → 職員の証(x-tsu-token)が要る・使える店舗をサーバーでも絞る(CAREPLAN_STORES)。
//   モデルはサーバーで決める(claude-sonnet-5-5・12/15 まで claude-opus-5-5)。返事は決まった形(output_config.format)。出力の上限は 16000。
//   ケアプランには病名などが載る。12/14 から扇橋店は実際のケアプランで使う(本部の指示)。ほかの店舗はまだ。
import crypto from 'crypto';

const SB_URL = process.env.VITE_SUPABASE_URL;
const SB_SRV = process.env.SUPABASE_SERVICE_ROLE_KEY;

// サーバーレスの実行環境が使い回される間だけ保持する短期キャッシュ(60秒)。
// 管理局でキーを差し替えたとき、最大1分で全店に反映される。
let _cache = { key: null, source: null, at: 0 };

// 2026-12-14 本部の指示で扇橋店も(実際のケアプラン)。画面側 TSU_CPAI_STORES(src/App.jsx)と同じ一覧にする
const CAREPLAN_STORES = ['store_test', 'store_ogibashi', 'store_minamimizumoto']; // 2026-12-16 本部の指示で南水元店も
const CAREPLAN_MODEL = 'claude-sonnet-5-5'; // ★ trial758(12/15 本部): Opus → Sonnet
const CAREPLAN_MAX_TOKENS = 16000;
const unb64u = (x) => Buffer.from(String(x).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
const sigStaff = (payload) => crypto.createHmac('sha256', 'tsumugi-staff-token|' + SB_SRV).update(payload).digest('hex'); // staff-auth.js と同じ
function readStaff(token) {
  try {
    if (!SB_SRV) return null;
    const [payload, sig] = String(token || '').split('.'); if (!payload || !sig) return null;
    const expect = sigStaff(payload);
    if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
    const t = JSON.parse(unb64u(payload)); if (!t || !t.exp || Date.now() > Number(t.exp) || !t.sid) return null;
    return t;
  } catch { return null; }
}

async function loadKey() {
  const envKey = String(process.env.ANTHROPIC_API_KEY || '').trim();
  if (envKey) return { key: envKey, source: 'env' };
  if (Date.now() - _cache.at < 60000) return { key: _cache.key, source: _cache.source };
  if (!SB_URL || !SB_SRV) { _cache = { key: null, source: null, at: Date.now() }; return { key: null, source: null }; }
  try {
    const r = await fetch(`${SB_URL}/rest/v1/app_secrets?key=eq.anthropic_api_key&select=value`, {
      headers: { apikey: SB_SRV, Authorization: 'Bearer ' + SB_SRV },
    });
    if (!r.ok) { _cache = { key: null, source: null, at: Date.now() }; return { key: null, source: null }; }
    const j = await r.json().catch(() => []);
    const v = Array.isArray(j) && j[0] ? String(j[0].value || '').trim() : '';
    _cache = { key: v || null, source: v ? 'db' : null, at: Date.now() };
    return { key: _cache.key, source: _cache.source };
  } catch {
    _cache = { key: null, source: null, at: Date.now() };
    return { key: null, source: null };
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-tsu-token');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { key, source } = await loadKey();
  if (req.method === 'GET') return res.status(200).json({ configured: !!key, source: key ? source : null });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!key) return res.status(200).json({ notConfigured: true });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};
  const { max_tokens, messages, system } = body;
  let { model } = body;
  if (!model || !Array.isArray(messages) || !messages.length) {
    return res.status(400).json({ error: 'model と messages は必須です' });
  }
  // ★ 2026-12-11: ケアプランの読み取りは、職員の証と店舗を確かめてから(大きい・病名を含む資料を扱うため)
  const _careplan = body.kind === 'careplan';
  let _cpStore = '';
  if (_careplan) {
    const st = readStaff(req.headers['x-tsu-token']);
    if (!st) return res.status(401).json({ error: '職員の確認ができませんでした。ログインし直してからお試しください。' });
    _cpStore = String(st.store_id || '');
    if (st.role !== 'super_admin' && !CAREPLAN_STORES.includes(_cpStore)) return res.status(403).json({ error: 'この店舗では、ケアプランの読み取りはまだ使えません。' });
    model = CAREPLAN_MODEL;
  }
  // ★ trial759(12/15 本部): Sonnet / Haiku は同じ系統のいちばん新しいものに自動で替える(api/_aiModel.js)。新しい方で断られたら(400/404)元のものでやり直す
  const _pinned = model; let _info = null;
  try { const { aiModelList, aiPickLatest } = await import('./_aiModel.js'); const pk = aiPickLatest(await aiModelList(key), model); model = pk.id; _info = pk.info; } catch { /* 一覧が取れなければ今のまま */ }
  const { aiThinks, aiEffortLow } = await import('./_aiModel.js');
  // 安全上限: 1回のリクエストの出力トークンを制限(コスト暴走防止)。考える段のあるモデルは、考える分を足す(短い文の依頼で返事が空にならないように)
  const _maxTok0 = _careplan ? Math.min(Number(max_tokens) || CAREPLAN_MAX_TOKENS, CAREPLAN_MAX_TOKENS) : Math.min(Number(max_tokens) || 1000, 4000);
  // ★ 2026-12-24(本部「AIの出力を解釈できませんでした / 空の応答 stop_reason: max_tokens」): モニタリングの指示が長くなり(本部の 18 項目・要確認)、考える分 + 本文 が 4,500 を超えて途中で切れていた(実測 通所 1 回の方で 2,644)→ 考える分を +6000 まで
  // ★ 2026-12-28 trial848(本部「出力トークンが上がりすぎ。抑えて」→ 測ると 出力の 8 割あまりが『考える分』): 画面が noThink:true を付けてきたときだけ、考える段を止めて呼ぶ。
  //   いまは 実験台(mon_lab.mjs --nothink)だけが付ける = 文の質を比べてから決める。止めた呼び方を断られたら(400)、今までどおりの呼び方で やり直す
  const _noThink = !_careplan && body.noThink === true && aiThinks(_info);
  const _maxTok = (!_careplan && aiThinks(_info) && !_noThink) ? Math.min(_maxTok0 + 6000, 10000) : _maxTok0;
  const _maxTokThink = (!_careplan && aiThinks(_info)) ? Math.min(_maxTok0 + 6000, 10000) : _maxTok0;
  const _oc = _careplan ? (body.output_config && typeof body.output_config === 'object' ? { output_config: body.output_config } : {}) : (aiEffortLow(_info) ? { output_config: { effort: 'low' } } : {});
  const _call = (m, oc, mt) => fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', ...(_careplan ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}) },
      body: JSON.stringify({ model: m, max_tokens: mt, messages, ...(system ? { system } : {}), ...(_careplan ? { fallbacks: 'default' } : {}), ...oc }),
    });
  try {
    let resp = await _call(model, _noThink ? { ..._oc, thinking: { type: 'disabled' } } : _oc, _maxTok);
    if (resp.status === 400 && _noThink) resp = await _call(model, _oc, _maxTokThink); // 考える段を止められないモデルなら 今までどおり
    if ((resp.status === 400 || resp.status === 404) && model !== _pinned) { model = _pinned; resp = await _call(model, _careplan ? _oc : {}, _maxTok0); }
    const data = await resp.json().catch(() => ({}));
    // ★ 2026-11-24 trial622(ユーザー「AI の件数と文字数を記録して」): 使った量を AWS S3 に 1 回 1 件で残す(usage/anthropic/<年月>/…)。鍵の名前に数字を入れ、一覧だけで集計できるようにする。
    //   AWS が未設定なら何もしない。失敗しても AI の返事は返す(記録は目安)
    try {
      const u = data && data.usage; if (u && (u.input_tokens != null || u.output_tokens != null)) {
        const { awsConfig, s3FromSecrets } = await import('./_s3.js'); const cfg = await awsConfig();
        if (cfg.configured) {
          const s3 = await s3FromSecrets(); const now = new Date(); const jst = new Date(now.getTime() + 9 * 3600e3); const ym = jst.toISOString().slice(0, 7);
          const fam = /haiku/i.test(String(model)) ? 'haiku' : /sonnet/i.test(String(model)) ? 'sonnet' : /opus/i.test(String(model)) ? 'opus' : 'other';
          const sid = String(_cpStore || body.storeId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'unknown';
          // ★ 2026-12-23(本部「モニタリングでいくら・計画書でいくら。計画書は ケアプランからの下書きと 前の計画書の読み込みを分けて」): 使いみちを 鍵の名前の最後に足す
          //   画面が送る use(monitoring / careplan / planimport)。送ってこない前の版の画面は、ケアプランの通り道なら careplan・そのほかは monitoring(AI を使うのは この 2 つだけ)
          const { aiUsageKey, aiUseClean, aiVerOf } = await import('./_usage_ai.js');
          const use = aiUseClean(body.use) || (_careplan ? 'careplan' : 'monitoring');
          const key = aiUsageKey({ ym, stamp: jst.toISOString().replace(/[-:]/g, '').slice(0, 15), rand: Math.random().toString(36).slice(2, 6), fam, input: u.input_tokens, output: u.output_tokens, sid, use, ver: aiVerOf(model) });
          await s3.putJson(key, { at: now.toISOString(), model: String(model), storeId: sid, input: Number(u.input_tokens) || 0, output: Number(u.output_tokens) || 0, use });
        }
      }
    } catch { /* 記録は目安 */ }
    return res.status(resp.status).json(data);
  } catch (e) {
    return res.status(502).json({ error: 'AI呼び出しに失敗しました: ' + String((e && e.message) || e) });
  }
}
