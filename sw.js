// Blocks offline cache. Bump CACHE when the app changes.
const V = '65', CACHE = 'blocks-v' + V, FONTS = 'blocks-fonts-1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './home.css?v=' + V, './health.js?v=' + V, './home.js?v=' + V, './wearables.js?v=' + V];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const after = (ms, v) => new Promise(res => setTimeout(() => res(v), ms));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // The app page: newest version if it arrives within 1.5 seconds, otherwise the saved copy. Either way the saved copy gets refreshed.
  if (req.mode === 'navigate') {
    const net = caches.open(CACHE).then(c => fetch(req, {cache: 'no-cache'}).then(async r => { if (r.ok) await c.put('./', r.clone()); return r; }));
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      const c = await caches.open(CACHE), hit = await c.match('./') || await c.match('./index.html');
      if (!hit) return net;
      return Promise.race([net.then(r => r.ok ? r : hit, () => hit), after(1500, hit)]);
    })());
    return;
  }
  // Fonts live in their own cache so an app update never has to fetch them again, and a slow font list can't hold up the page.
  if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(req.url)) {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const net = fetch(req).then(async r => { if (r.ok || r.type === 'opaque') await c.put(req, r.clone()); return r; });
      e.waitUntil(net.catch(() => {}));
      return req.url.includes('googleapis') ? Promise.race([net.catch(() => Response.error()), after(2000, new Response('', {headers: {'Content-Type': 'text/css'}}))]) : net;
    }));
    return;
  }
  // Scripts and styles carry the version in their address, so a new page never runs with old ones. Everything else: serve from cache, refresh in the background.
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, {ignoreSearch: !/[?]v=/.test(req.url)});
    const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
    return hit || net;
  }));
});
// Rest alerts and run cues sent while the phone is locked. The app encrypted each message on this phone.
// Every alert gets its own tag, because phones can stay silent when one replaces another. Older ones are cleared afterwards.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  const group = d.g || 'rest', tag = group + '-' + Date.now(), reg = self.registration;
  e.waitUntil(reg.showNotification(d.t || 'Rest over', {body: d.b == null ? 'Time for your next set.' : d.b, tag, icon: 'icon-192.png', vibrate: [200, 100, 200]})
    .then(() => reg.getNotifications()).then(ns => ns.forEach(n => { if (n.tag !== tag && String(n.tag).startsWith(group)) n.close(); })).catch(() => {}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window'}).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
