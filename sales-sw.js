// Lets phones install sales.html as an app (Samsung Internet asks for a service worker).
// It never stores pages or numbers: everything comes from the network, and with no internet it says so.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sabor Latino Sales</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#14181d;color:#fff;font:18px/1.5 system-ui,sans-serif;text-align:center"><div style="padding:24px"><h1 style="font-size:26px">No internet<br>Sin internet</h1><p>Check your connection and try again.<br>Revisa tu conexión e intenta otra vez.</p><button onclick="location.reload()" style="min-height:52px;padding:0 24px;border:0;border-radius:10px;background:#fec00f;font:800 18px system-ui">Try again / Reintentar</button></div>', {headers: {'content-type': 'text/html; charset=utf-8'}})));
});
