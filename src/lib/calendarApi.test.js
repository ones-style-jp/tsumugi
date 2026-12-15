// ★ 2026-12-12 trial735: カレンダーを外に出すサーバー(api/calendar.js)。にせのデータベースで、鍵・権限・伏せる決まりを確かめる。名前はすべて見本
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import crypto from 'crypto';

const KEY = 'unit-test-service-key';
let handler; const realFetch = globalThis.fetch;
const db = { secrets: {}, state: {} };
const b64u = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const token = (o) => { const p = b64u(JSON.stringify({ sid: 'staff1', exp: Date.now() + 3600000, ...o })); return p + '.' + crypto.createHmac('sha256', 'tsumugi-staff-token|' + KEY).update(p).digest('hex'); };
const iso = (ms) => { const t = new Date(ms + 9 * 3600000); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`; };
const fakeFetch = async (url, init) => {
  const u = new URL(String(url)); const m = (init && init.method) || 'GET'; const tbl = u.pathname.split('/').pop(); const keyEq = (u.searchParams.get('key') || '').replace(/^eq\./, '');
  const out = (v, st) => ({ ok: (st || 200) < 300, status: st || 200, text: async () => (v == null ? '' : JSON.stringify(v)) });
  if (tbl === 'app_secrets') {
    if (m === 'GET') return out(db.secrets[keyEq] != null ? [{ value: db.secrets[keyEq] }] : []);
    if (m === 'PATCH') { if (db.secrets[keyEq] == null) return out([]); db.secrets[keyEq] = JSON.parse(init.body).value; return out([{ key: keyEq }]); }
    if (m === 'POST') { const b = JSON.parse(init.body); db.secrets[b.key] = b.value; return out(null, 201); }
    if (m === 'DELETE') { delete db.secrets[keyEq]; return out(null, 204); }
  }
  if (tbl === 'app_state') {
    const r = db.state[keyEq]; if (!r) return out([]); const d = r.data; const sel = u.searchParams.get('select') || '';
    if (sel.includes('sm:')) return out([{ sm: d.storeMembers, st: (d.diarySettings || {}).staff, ad: (d.systemSettings || {}).adminDelegate }]);
    return out([{ updated_at: r.updated_at, ev: d.scheduleEvents, cl: null, cd: [0], hol: [], nm: 'けんさ店', pt: d.patients }]);
  }
  return out({ message: 'unexpected' }, 500);
};
const call = async (req) => { const res = { code: 0, body: null, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; }, send(t) { this.body = t; return this; } }; await handler({ headers: { host: 'tsumugi-git-trial-x.vercel.app' }, query: {}, ...req }, res); return res; };
const post = (body) => call({ method: 'POST', body });
const qOf = (url) => { const m = String(url).match(/\/cal\/([^/]+)\/([^/]+)$/); return { s: m[1], k: m[2] }; };

beforeAll(async () => { process.env.SUPABASE_URL = 'http://db.invalid'; process.env.SUPABASE_SERVICE_ROLE_KEY = KEY; globalThis.fetch = fakeFetch; handler = (await import('../../api/calendar.js')).default; });
afterAll(() => { globalThis.fetch = realFetch; });
beforeEach(() => {
  db.secrets = {}; const today = iso(Date.now());
  db.state = { store_a: { updated_at: new Date().toISOString(), data: { scheduleEvents: [{ id: 'e1', date: today, start: '14:00', title: 'ご自宅で', color: '#3b82f6', patientId: 7 }, { id: 'adm', date: today, title: '面談', adminOnly: true }], patients: [{ id: 7, name: '見本 花子' }], storeMembers: [{ id: 'm_adm', name: '見本 管理者', isAdmin: true }, { id: 'm_st', name: '見本 職員', roleLabel: '介護職員' }], diarySettings: { staff: [] }, systemSettings: {} } },
    store_b: { updated_at: new Date().toISOString(), data: { scheduleEvents: [{ id: 'b1', date: today, title: 'べつの店の予定' }], patients: [], storeMembers: [], diarySettings: { staff: [] }, systemSettings: {} } } };
});

describe('カレンダーを外に出すサーバー', () => {
  it('ログインしていない・職員の証が違うと 401', async () => {
    expect((await post({ action: 'status', token: '' })).code).toBe(401);
    expect((await post({ action: 'status', token: token({ store_id: 'store_a' }).replace(/.$/, 'x') })).code).toBe(401);
  });
  it('管理者でない方は 出しはじめられない・管理者は出せる・職員は URL を見られる', async () => {
    const t = token({ store_id: 'store_a' });
    expect((await post({ action: 'issue', token: t, member_id: 'm_st' })).code).toBe(403);
    expect((await post({ action: 'issue', token: t })).code).toBe(403);
    const r = await post({ action: 'issue', token: t, member_id: 'm_adm' });
    expect(r.code).toBe(200); expect(r.body.on).toBe(true); expect(r.body.url).toMatch(/^https:\/\/tsumugi-git-trial-x\.vercel\.app\/cal\/store_a\/[A-Za-z0-9_-]{43}\.ics$/);
    const s = await post({ action: 'status', token: t, member_id: 'm_st' });
    expect(s.body.on).toBe(true); expect(s.body.url).toBe(r.body.url); expect(s.body.admin).toBe(false);
    expect((await post({ action: 'issue', token: t, member_id: 'm_adm' })).body.url).toBe(r.body.url); // もう 1 度押しても同じ URL
    expect(db.secrets.cal_feed_store_a).not.toContain(qOf(r.body.url).k.replace(/\.ics$/, '')); // 表に URL の鍵そのものは置かない
  });
  it('URL で予定が読める(題名と名前)・「管理者だけ」は出ない・鍵が違えば 404・ほかの店舗の鍵では読めない', async () => {
    const t = token({ store_id: 'store_a' }); const r = await post({ action: 'issue', token: t, member_id: 'm_adm' }); const q = qOf(r.body.url);
    const g = await call({ method: 'GET', query: q });
    expect(g.code).toBe(200); expect(g.headers['content-type']).toContain('text/calendar');
    const txt = g.body.replace(/\r\n /g, ''); expect(txt).toContain('SUMMARY:担当者会議：ご自宅で（見本 花子様）'); expect(txt).not.toContain('面談'); expect(txt).toContain('X-WR-CALNAME:つむぎ（けんさ店）');
    expect((await call({ method: 'GET', query: { s: q.s, k: q.k.replace(/^./, c => (c === 'A' ? 'B' : 'A')) } })).code).toBe(404);
    expect((await call({ method: 'GET', query: { s: 'store_b', k: q.k } })).code).toBe(404);
    expect((await call({ method: 'GET', query: { s: 'store_zz', k: q.k } })).code).toBe(404);
    expect((await call({ method: 'GET', query: {} })).code).toBe(404);
    expect((await call({ method: 'GET', query: { s: q.s, k: q.k.replace(/\.ics$/, '') } })).code).toBe(200); // .ics なしでも
  });
  it('作り直すと前の URL は止まる・やめると読めない', async () => {
    const t = token({ store_id: 'store_a' }); const r1 = await post({ action: 'issue', token: t, member_id: 'm_adm' });
    expect((await post({ action: 'renew', token: t, member_id: 'm_st' })).code).toBe(403);
    const r2 = await post({ action: 'renew', token: t, member_id: 'm_adm' }); expect(r2.body.url).not.toBe(r1.body.url);
    expect((await call({ method: 'GET', query: qOf(r1.body.url) })).code).toBe(404);
    expect((await call({ method: 'GET', query: qOf(r2.body.url) })).code).toBe(200);
    expect((await post({ action: 'stop', token: t, member_id: 'm_st' })).code).toBe(403);
    expect((await post({ action: 'stop', token: t, member_id: 'm_adm' })).body.on).toBe(false);
    expect((await call({ method: 'GET', query: qOf(r2.body.url) })).code).toBe(404);
    expect((await post({ action: 'status', token: t })).body.on).toBe(false);
  });
  it('店舗の保存が 14 日より前なら 題名と名前を伏せる', async () => {
    const t = token({ store_id: 'store_a' }); const r = await post({ action: 'issue', token: t, member_id: 'm_adm' });
    db.state.store_a.updated_at = new Date(Date.now() - 15 * 86400000).toISOString();
    const txt = (await call({ method: 'GET', query: qOf(r.body.url) })).body.replace(/\r\n /g, '');
    expect(txt).toMatch(/SUMMARY:担当者会議\r\n/); expect(txt).not.toContain('見本 花子'); expect(txt).not.toContain('ご自宅で');
    db.state.store_a.updated_at = new Date(Date.now() - 13 * 86400000).toISOString();
    expect((await call({ method: 'GET', query: qOf(r.body.url) })).body).toContain('見本 花子');
  });
  it('管理者用の URL: 管理者にだけ返す・「管理者だけ」も読める・全員用の鍵では作れない・管理者でなくなると全員用と同じ中身', async () => {
    const t = token({ store_id: 'store_a' }); const r = await post({ action: 'issue', token: t, member_id: 'm_adm' });
    expect(r.body.adminUrl).toMatch(/\/cal\/store_a\/[A-Za-z0-9_-]{43}\/a[A-Za-z0-9_-]+\.ics$/);
    expect((await post({ action: 'status', token: t, member_id: 'm_st' })).body.adminUrl).toBeUndefined();
    expect((await post({ action: 'status', token: t })).body.adminUrl).toBeUndefined();
    const m = r.body.adminUrl.match(/\/cal\/([^/]+)\/([^/]+)\/([^/]+)$/); const qa = { s: m[1], k: m[2], o: m[3] };
    const g = await call({ method: 'GET', query: qa }); expect(g.code).toBe(200);
    const txt = g.body.replace(/\r\n /g, ''); expect(txt).toContain('面談'); expect(txt).toContain('X-WR-CALNAME:つむぎ 管理者（けんさ店）');
    const qs = qOf(r.body.url);
    expect((await call({ method: 'GET', query: { s: qs.s, k: qs.k.replace(/\.ics$/, ''), o: qa.o } })).code).toBe(404); // 全員用の鍵 + 管理者の指定
    expect((await call({ method: 'GET', query: { s: qa.s, k: qa.k } })).code).toBe(404); // 管理者用の鍵だけ(指定なし)
    const other = 'a' + Buffer.from('m_st', 'utf8').toString('base64').replace(/=+$/, '');
    expect((await call({ method: 'GET', query: { s: qa.s, k: qa.k, o: other + '.ics' } })).code).toBe(404); // ほかの方の番号に差し替え
    db.state.store_a.data.storeMembers[0].isAdmin = false; // 管理者でなくなった
    const g2 = await call({ method: 'GET', query: qa }); expect(g2.code).toBe(200); expect(g2.body).not.toContain('面談'); expect(g2.body.replace(/\r\n /g, '')).toContain('ご自宅で');
  });
  it('色分け用: 指定したラベルだけ・タスクだけ・読めない指定は 404・管理者用と組み合わせられる', async () => {
    const t = token({ store_id: 'store_a' }); const r = await post({ action: 'issue', token: t, member_id: 'm_adm' }); const qs = qOf(r.body.url); const k = qs.k.replace(/\.ics$/, '');
    const n = async (o, q0) => { const g = await call({ method: 'GET', query: { ...(q0 || { s: qs.s, k }), o } }); return g.code === 200 ? (g.body.match(/BEGIN:VEVENT/g) || []).length : -g.code; };
    expect(await n('c3b82f6.ics')).toBe(1); expect(await n('cef4444.ics')).toBe(0); expect(await n('task.ics')).toBe(0); expect(await n('rest.ics')).toBe(0);
    expect(await n('zzz.ics')).toBe(-404); expect(await n('c3b82f6.task.ics')).toBe(-404); expect(await n('c12345.ics')).toBe(-404);
    const m = r.body.adminUrl.match(/\/cal\/([^/]+)\/([^/]+)\/([^/]+)$/);
    expect(await n(m[3].replace(/\.ics$/, '.rest.ics'), { s: m[1], k: m[2] })).toBe(1); // 管理者用 + ラベルに無い色(面談)
    expect(await n(m[3].replace(/\.ics$/, '.c3b82f6.ics'), { s: m[1], k: m[2] })).toBe(1);
  });
  it('構成プロファイル(trial755): 色分けの照会カレンダーをまとめて・中の URL はそのまま読める・予定の中身は入れない・鍵が違えば 404', async () => {
    const t = token({ store_id: 'store_a' }); const r = await post({ action: 'issue', token: t, member_id: 'm_adm' }); const qs = qOf(r.body.url); const k = qs.k.replace(/\.ics$/, '');
    const g = await call({ method: 'GET', query: { s: qs.s, k: k + '.mobileconfig' } });
    expect(g.code).toBe(200); expect(g.headers['content-type']).toBe('application/x-apple-aspen-config');
    const hosts = [...g.body.matchAll(/<key>SubCalAccountHostName<\/key><string>([^<]+)<\/string>/g)].map(m => m[1].replace(/&amp;/g, '&'));
    expect(hosts.length).toBe(7); // 既定のラベル 6 + タスク(ラベルに無い色の予定は「管理者だけ」しか無いので 全員用には無い)
    expect((g.body.match(/com\.apple\.subscribedcalendar\.account/g) || []).length).toBe(7);
    expect(g.body).not.toContain('ご自宅で'); expect(g.body).not.toContain('面談'); expect(g.body).toContain('（けんさ店）');
    expect(hosts[0]).toBe(r.body.url.replace(/\.ics$/, '/c3b82f6.ics'));
    const h0 = hosts[0].match(/\/cal\/([^/]+)\/([^/]+)\/([^/]+)$/); const g0 = await call({ method: 'GET', query: { s: h0[1], k: h0[2], o: h0[3] } });
    expect(g0.code).toBe(200); expect((g0.body.match(/BEGIN:VEVENT/g) || []).length).toBe(1);
    const again = await call({ method: 'GET', query: { s: qs.s, k: k + '.mobileconfig' } }); expect(again.body).toBe(g.body); // 入れ直しても同じ識別子・UUID
    // 管理者用: ラベルに無い色の予定(面談)があるので「ほかの予定」も入る
    const m = r.body.adminUrl.match(/\/cal\/([^/]+)\/([^/]+)\/([^/]+)$/);
    const ga = await call({ method: 'GET', query: { s: m[1], k: m[2], o: m[3].replace(/\.ics$/, '.mobileconfig') } });
    expect(ga.code).toBe(200); const ha = [...ga.body.matchAll(/<key>SubCalAccountHostName<\/key><string>([^<]+)<\/string>/g)].map(x => x[1]);
    expect(ha.length).toBe(8); expect(ha.at(-1)).toBe(r.body.adminUrl.replace(/\.ics$/, '.rest.ics')); expect(ga.body).toContain('（管理者用）');
    expect(ga.body).toMatch(/<key>PayloadIdentifier<\/key><string>jp\.co\.ones-style\.tsumugi\.cal\.store_a\.adm<\/string>/);
    // 鍵が違う・色の指定と組み合わせる・ほかの店舗 は 404
    expect((await call({ method: 'GET', query: { s: qs.s, k: 'x'.repeat(43) + '.mobileconfig' } })).code).toBe(404);
    expect((await call({ method: 'GET', query: { s: qs.s, k, o: 'c3b82f6.mobileconfig' } })).code).toBe(404);
    expect((await call({ method: 'GET', query: { s: 'store_b', k: k + '.mobileconfig' } })).code).toBe(404);
  });
  it('本部は店舗を指定して出せる・店舗の職員はほかの店舗を指定しても自分の店舗になる', async () => {
    const hq = token({ role: 'super_admin' }); const r = await post({ action: 'issue', token: hq, store_id: 'store_b' });
    expect(r.code).toBe(200); expect(r.body.url).toContain('/cal/store_b/');
    const t = token({ store_id: 'store_a' }); const s = await post({ action: 'status', token: t, store_id: 'store_b' });
    expect(s.body.on).toBe(false); // store_a はまだ出していない(store_b の URL は見えない)
  });
});
