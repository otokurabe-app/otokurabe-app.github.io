/* おトクらべ：電波がなくても開けるように、ページと画像を端末に保存する */
const CACHE = 'otoku-v4';
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './assets/icon.png', './assets/logo.webp', './assets/mascot.webp', './assets/mascot-happy.webp', './assets/mascot-think.webp',
  './assets/dog/icon.png', './assets/dog/logo.webp', './assets/dog/mascot.webp', './assets/dog/mascot-happy.webp', './assets/dog/mascot-think.webp',
  './assets/icon-192.png', './assets/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!same && !font) return; // 楽天・OFUSEなどはそのまま通す

  // ページ本体：まずネットから最新を取る。電波が弱くて3秒かかるときや失敗したときは保存した分を出す
  // （/about/ などアプリ以外のページは、それぞれのURLで保存する。アプリ本体の保存分を上書きしないように）
  if (req.mode === 'navigate') {
    const scope = new URL(self.registration.scope).pathname;
    const isApp = same && (url.pathname === scope || url.pathname === scope + 'index.html');
    const key = isApp ? './index.html' : url.origin + url.pathname;
    const net = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
      return res;
    });
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const fallback = () => caches.match(key).then((hit) => {
        if (hit && !done) { done = true; resolve(hit); }
        return hit;
      });
      const timer = setTimeout(fallback, 3000);
      net.then((res) => { clearTimeout(timer); if (!done) { done = true; resolve(res); } })
        .catch(() => { clearTimeout(timer); fallback().then((hit) => { if (!done) { done = true; resolve(hit || Response.error()); } }); });
    }));
    return;
  }

  // 画像・フォント：保存した分をすぐ出し、裏で新しくする
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
