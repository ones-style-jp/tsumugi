// つむぎ: 通知と「電波が無いときに画面を開く控え」を扱う Service Worker。
//   2026-10-27: 通知(iOS は通知を受けて表示しないことが続くと登録を消すので、受けたら必ず表示する)。
//   2026-12-07 trial698(本部「担当者会議を電波が無い所でも使いたい」): 画面のファイル(/・/assets/・/fonts/ など)を控えておき、
//     **電波が無くて取りに行けなかったときだけ**控えを返す。電波があるときは必ずサーバーから取る(新しい版がすぐ効く・前の「古い版が残る」事故を繰り返さない)。
//     控えるのは 200 で、中身の種類が合うものだけ(404 や、/assets/ なのに画面の HTML が返ったものは控えない)。
//     /api/・version.json・update-notes.json・/index.html?_v=(更新の確かめ)には触れない。「今すぐ更新」は控えごと消す(作り直しは次に開いたとき)。
const TSU_SHELL = 'tsu-shell-v1';
const _isAsset = (u) => u.pathname.startsWith('/assets/') || u.pathname.startsWith('/fonts/') || u.pathname.startsWith('/preview/') || u.pathname === '/manifest.json' || u.pathname === '/tsumugi-mark.svg';
const _isAppNav = (u) => !u.pathname.startsWith('/api/') && !/\.(html?|json|pdf|txt|xml)$/i.test(u.pathname.replace(/^\/index\.html$/, '/'));
const _typeOk = (u, res) => { const ct = String(res.headers.get('content-type') || ''); if (u.pathname.startsWith('/assets/') && /\.(js|css)$/.test(u.pathname)) return !/text\/html/i.test(ct); return true; };
// 画面(index.html)が使う /assets/ の名前。新しい版の画面を控えたら、使わなくなった古い /assets/ は消す(控えが増え続けない)
const _assetRefs = (html) => { const out = new Set(); const re = /["'](\/assets\/[^"'?#]+)/g; let m; while ((m = re.exec(html))) out.add(m[1]); return out; };
async function _keepShell(res) {
  try {
    const html = await res.clone().text(); const refs = _assetRefs(html); if (!refs.size) return; // 画面らしくない中身は控えない
    const c = await caches.open(TSU_SHELL); await c.put('/', res.clone());
    for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname.startsWith('/assets/') && !refs.has(u.pathname)) await c.delete(k); }
    // まだ控えていない /assets/ を先に取っておく(初めて開いたときは、画面のファイルがこの Service Worker を通らないため)
    for (const a of refs) { if (await c.match(a)) continue; try { const r = await fetch(a, { cache: 'no-cache' }); if (r && r.ok && _typeOk(new URL(a, self.location.origin), r)) await c.put(a, r); } catch {} }
  } catch {}
}
async function _warm() { try { const res = await fetch('/', { cache: 'no-cache' }); if (res && res.ok) await _keepShell(res); } catch {} }
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { await self.clients.claim(); try { for (const k of await caches.keys()) if (k.startsWith('tsu-shell-') && k !== TSU_SHELL) await caches.delete(k); } catch {} await _warm(); })()); });
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'tsu-shell-warm') e.waitUntil(_warm()); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  let u; try { u = new URL(req.url); } catch { return; }
  if (u.origin !== self.location.origin) return;
  const nav = req.mode === 'navigate';
  if (nav ? !_isAppNav(u) : !_isAsset(u)) return; // 画面のファイル以外(更新の確かめ・API など)はそのまま
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') {
        if (nav) e.waitUntil(_keepShell(res.clone()));
        else if (_typeOk(u, res)) { const cp = res.clone(); e.waitUntil(caches.open(TSU_SHELL).then(c => c.put(u.pathname, cp)).catch(() => {})); }
      }
      return res;
    } catch (err) {
      try { const c = await caches.open(TSU_SHELL); const hit = await c.match(nav ? '/' : u.pathname); if (hit) return hit; } catch {}
      throw err;
    }
  })());
});
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'つむぎ', body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'つむぎ';
  e.waitUntil((async () => {
    let shown = true, err = '';
    // ★ 2026-12-07: 開始の時刻の通知が届いたら、同じ予定の「◯分前」の通知は片付ける(遅れて 2 つ並ばないように)
    try { const m = /^tsumugi-s-(.+)$/.exec(String(d.tag || '')); if (m) { const olds = await self.registration.getNotifications({ tag: `tsumugi-b-${m[1]}` }); olds.forEach(n => { try { n.close(); } catch {} }); } } catch {}
    try {
      await self.registration.showNotification(title, {
        body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag,
        icon: '/preview/tsumugi-favicon-chip-512.png', badge: '/preview/tsumugi-favicon-chip-512.png',
        data: { url: d.url || '/' },
      });
    } catch (x) { shown = false; err = String((x && x.message) || x).slice(0, 120); }
    // 2026-10-27: 開いている画面へ「この端末に届いた」と知らせる(テスト通知で、届いたのに表示されない=端末の通知の設定、と見分けるため)
    try { const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of list) c.postMessage({ type: 'tsu-push', tag: d.tag || '', shown, err }); } catch {}
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      try { if (new URL(c.url).origin === new URL(url, self.location.origin).origin) { await c.focus(); if ('navigate' in c) await c.navigate(url); return; } } catch {}
    }
    await self.clients.openWindow(url);
  })());
});
