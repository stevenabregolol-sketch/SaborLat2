import sys
s = open(sys.argv[1]).read()
# Stamp menu.js / es.js with a fingerprint of their contents, so browsers never keep an old menu after a change
import hashlib, os, re
root = os.path.dirname(os.path.abspath(sys.argv[1]))
for f in ('menu.js', 'es.js'):
    h = hashlib.sha1(open(os.path.join(root, f), 'rb').read()).hexdigest()[:8]
    s, n = re.subn(r'src="' + re.escape(f) + r'\?v=\w+"', f'src="{f}?v={h}"', s)
    assert n == 1, f
open(sys.argv[1], 'w').write(s)
def R(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:80]); s = s.replace(a, b)
R("  const prev = S.view, next = VIEWS.includes(h) ? h : 'register';", "  const prev = S.view, next = 'order'; // public store page: only the store")
R('    <a href="#register">Staff</a>\n', '')
# phones need this or they shrink the store down to desktop width
R('<meta charset="utf-8">\n', '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n')
R('<meta name="claude:viewport-fit-sides"', '''<meta name="description" content="Order handmade pupusas, all-day breakfast, burgers and plates for pickup from Sabor Latino Café & Pupusería in Cedar City, Utah.">
<meta property="og:type" content="website">
<meta property="og:title" content="Sabor Latino Café & Pupusería | Order online">
<meta property="og:description" content="Handmade pupusas, breakfast all day, burgers and plates. Order ahead for pickup in Cedar City.">
<meta property="og:image" content="https://stevenabregolol-sketch.github.io/SaborLat2/img/share.jpg">
<meta name="theme-color" content="#1450c4">
<link rel="icon" type="image/png" href="img/sl-badge.png">
<link rel="apple-touch-icon" href="img/sl-badge.png">
<meta name="claude:viewport-fit-sides"''')
import re
s = re.sub(r'<meta name="claude:search"[^>]*>\n', '', s, count=1)
s = re.sub(r'<title>[^<]*</title>', '<title>Sabor Latino Café & Pupusería | Order online</title>', s, count=1)
open(sys.argv[2], 'w').write(s); print('store ok')
