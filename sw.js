// うたきり Service Worker：画面とリストはオフラインでも開ける。再生（YouTube）はネット接続が必要。
const V = 'utakiri-v2-3';
const SHELL = ['./', './index.html', './pip.html', './app.css', './app.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'utakiri-rt').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    // 自分のファイル：まずネット（更新をすぐ反映）、だめならキャッシュ
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
    return;
  }
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|i\.ytimg\.com)$/.test(u.hostname)) {
    // フォントとサムネ：キャッシュを先に出しつつ裏で更新
    e.respondWith(caches.open('utakiri-rt').then(async c => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
