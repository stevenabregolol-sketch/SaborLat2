import sys
s = open(sys.argv[1]).read()
# Stamp menu.js / es.js with a fingerprint of their contents, so browsers never keep an old menu after a change
import hashlib, os, re
root = os.path.dirname(os.path.abspath(sys.argv[1]))
for f in ('menu.js', 'es.js', 'square-config.js'):   # square-config.js holds the open/closed switch, so it must never be stale
    h = hashlib.sha1(open(os.path.join(root, f), 'rb').read()).hexdigest()[:8]
    s, n = re.subn(r'src="' + re.escape(f) + r'\?v=\w+"', f'src="{f}?v={h}"', s)
    assert n == 1, f
# the register compares this to the live page and reloads itself when it is out of date
blank, n = re.subn(r"const VER = '\w+'", "const VER = '0'", s); assert n == 1
s = blank.replace("const VER = '0'", "const VER = '" + hashlib.sha1(blank.encode()).hexdigest()[:8] + "'")
open(sys.argv[1], 'w').write(s)
# sales.html: the same file with only the Sales screen, laid out for a phone (still behind the staff sign-in)
def sales(x):
    def r(a, b):
        nonlocal x
        assert x.count(a) == 1, (x.count(a), a[:80]); x = x.replace(a, b)
    r('const SALES_APP = false;', 'const SALES_APP = true;')
    r('<meta charset="utf-8">\n', '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="theme-color" content="#14181d">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="Sabor Sales">\n<meta name="apple-mobile-web-app-status-bar-style" content="black">\n')
    r('<title>Sabor Latino POS</title>', '<title>Sabor Latino Sales</title>')
    r('href="pos.webmanifest"', 'href="sales.webmanifest"')
    r('href="img/apple-touch-icon.png"', 'href="img/sales-icon-180.png"')
    r('href="img/favicon.png"', 'href="img/sales-icon-192.png"')
    x = re.sub(r'<meta name="claude:search"[^>]*>\n', '', x, count=1)
    r('<a class="brand" href="#register">', '<a class="brand" href="#sales">')
    r('<span data-p="Point of sale">Point of sale</span>', '<span data-p="Sales">Sales</span>')
    # no menu tabs, no full screen button, and no Print (it would print a ticket in the restaurant)
    r('</style>\n\n<header', """body{background:#14181d}#nav,#fsBtn,#rcPrint,#v-sales [data-act=sprint]{display:none!important}
.top{flex-wrap:nowrap}#v-sales{padding-bottom:calc(28px + env(safe-area-inset-bottom,0px))}
</style>\n\n<header""")
    # installing: Samsung Internet needs a service worker; the bar shows only when the phone says it can install
    r('<section id="v-sales"', """<div id="inst" hidden><button id="instGo">Install app / Instalar app</button><button id="instX" aria-label="Close / Cerrar">×</button></div>
<script>
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sales-sw.js', {scope: './sales.html'}).catch(() => {});
(() => {
  let ask = null; const bar = document.getElementById('inst');
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; bar.hidden = false; });
  addEventListener('appinstalled', () => { bar.hidden = true; });
  document.getElementById('instGo').onclick = async () => { if (!ask) return; ask.prompt(); await ask.userChoice; ask = null; bar.hidden = true; };
  document.getElementById('instX').onclick = () => { bar.hidden = true; };
})();
</script>
<section id="v-sales\"""")
    r('</style>\n\n<header', """#inst{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:60;display:flex;gap:8px;max-width:460px;margin:auto}
#instGo{flex:1;min-height:54px;border-radius:12px;background:#fec00f;color:#14181d;font-weight:900;font-size:18px;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.5)}
#instX{width:54px;border-radius:12px;background:#2c353f;color:#fff;font-size:26px;text-align:center}
</style>\n\n<header""")
    return x
open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[2])), 'sales.html'), 'w').write(sales(s))
def R(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:80]); s = s.replace(a, b)
R("  const prev = S.view, next = SALES_APP ? 'sales' : VIEWS.includes(h) ? h : 'register';", "  const prev = S.view, next = 'order'; // public store page: only the store")
R('    <a href="#register">Staff</a>\n', '')
# on its own web address the store is just "/", so it cannot tell by the file name: it is never a staff screen
R("const staffView = () => !/order(\\.html)?$/.test(location.pathname) && (location.hash.slice(1) || 'register') !== 'order';", "const staffView = () => false;")
# phones need this or they shrink the store down to desktop width
R('<meta charset="utf-8">\n', '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n')
R('<meta name="claude:viewport-fit-sides"', '''<meta name="description" content="Order handmade pupusas, all-day breakfast, burgers and plates for pickup from Sabor Latino Café & Pupusería in Cedar City, Utah.">
<meta property="og:type" content="website">
<meta property="og:title" content="Sabor Latino Café & Pupusería | Order online">
<meta property="og:description" content="Handmade pupusas, breakfast all day, burgers and plates. Order ahead for pickup in Cedar City.">
<meta property="og:image" content="https://stevenabregolol-sketch.github.io/SaborLat2/img/share.jpg">
<meta name="theme-color" content="#1450c4">
<meta name="claude:viewport-fit-sides"''')
import re
s = re.sub(r'<meta name="claude:search"[^>]*>\n', '', s, count=1)
# Google: the store is the public page (the POS keeps "noindex"); one official address plus the restaurant's details
R('<link rel="manifest" href="pos.webmanifest">\n', '')   # the install-as-app file is for the staff POS only
R('<meta name="robots" content="noindex, nofollow">\n', '<link rel="canonical" href="https://saborlatinocafe.com/">\n<meta property="og:url" content="https://saborlatinocafe.com/">\n')
s = s.replace('content="https://stevenabregolol-sketch.github.io/SaborLat2/img/share.jpg"', 'content="https://saborlatinocafe.com/img/share.jpg"')
import json
ld = {"@context": "https://schema.org", "@type": "Restaurant", "name": "Sabor Latino Café & Pupusería", "url": "https://saborlatinocafe.com/",
      "image": "https://saborlatinocafe.com/img/share.jpg", "telephone": "+1-435-708-0215", "servesCuisine": ["Salvadoran", "Latin American", "Breakfast", "Burgers"],
      "priceRange": "$", "menu": "https://saborlatinocafe.com/", "acceptsReservations": False,
      "address": {"@type": "PostalAddress", "streetAddress": "1075 W 200 N", "addressLocality": "Cedar City", "addressRegion": "UT", "postalCode": "84720", "addressCountry": "US"},
      "openingHoursSpecification": [{"@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], "opens": "08:00", "closes": "20:00"},
                                    {"@type": "OpeningHoursSpecification", "dayOfWeek": "Sunday", "opens": "08:00", "closes": "17:00"}],
      "potentialAction": {"@type": "OrderAction", "target": "https://saborlatinocafe.com/", "deliveryMethod": "http://purl.org/goodrelations/v1#DeliveryModePickUp"}}
R('<meta name="theme-color"', '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n<meta name="theme-color"')
s = re.sub(r'<title>[^<]*</title>', '<title>Sabor Latino Café & Pupusería | Order online</title>', s, count=1)
open(sys.argv[2], 'w').write(s); print('store ok')
