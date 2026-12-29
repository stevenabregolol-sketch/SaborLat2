/* Sabor Latino: the customer store on its own web address.
   A second small Cloudflare Worker (name it "sabor-store"). It shows order.html from GitHub Pages at the
   new address and nothing else. The POS keeps its GitHub address, so the iPad, staff sign-in and the
   Square app link do not change. No secrets in here.
   The new address must also be in ALLOW_ORIGINS on the sabor-pay worker, or card payments are refused. */
const SRC = 'https://stevenabregolol-sketch.github.io/SaborLat2';
const FILES = /^\/(?:(?:img|fonts)\/[\w./-]+|(?:menu|es|firebase-config|square-config)\.js|favicon\.ico)$/;

export default {
  async fetch(req, env = {}) {
    const url = new URL(req.url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not allowed', {status: 405});
    // one address only: https, without www
    const local = /^(127\.0\.0\.1|localhost)$/.test(url.hostname);
    if (!local && (url.protocol === 'http:' || url.hostname.startsWith('www.'))) {
      url.protocol = 'https:'; url.hostname = url.hostname.replace(/^www\./, '');
      return Response.redirect(url.href, 301);
    }
    // for Google: everything here may be indexed, and this is the one page
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\nSitemap: ' + url.origin + '/sitemap.xml\n', {headers: {'content-type': 'text/plain; charset=utf-8'}});
    if (url.pathname === '/sitemap.xml') return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + url.origin + '/</loc><changefreq>weekly</changefreq></url></urlset>\n', {headers: {'content-type': 'application/xml; charset=utf-8'}});
    const home = url.pathname === '/';
    if (!home && !FILES.test(url.pathname)) return Response.redirect(url.origin + '/' + url.search, 302);   // old links like /order.html land on the store
    const r = await fetch((env.SRC || SRC) + (home ? '/order.html' : url.pathname) + url.search, {method: req.method});
    if (home && !r.ok) return new Response('We will be right back. Call us to order: (435) 708-0215', {status: 503, headers: {'content-type': 'text/plain; charset=utf-8', 'retry-after': '60'}});
    const h = new Headers();
    for (const k of ['content-type', 'cache-control', 'etag', 'last-modified']) if (r.headers.get(k)) h.set(k, r.headers.get(k));
    if (home) h.set('cache-control', 'no-cache');   // a new menu or price shows right away
    h.set('x-content-type-options', 'nosniff');
    return new Response(r.body, {status: r.status, headers: h});
  }
};
