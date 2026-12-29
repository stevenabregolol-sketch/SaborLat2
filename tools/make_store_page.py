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
def R(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:80]); s = s.replace(a, b)
R("  const prev = S.view, next = VIEWS.includes(h) ? h : 'register';", "  const prev = S.view, next = 'order'; // public store page: only the store")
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
s = re.sub(r'<title>[^<]*</title>', '<title>Sabor Latino Café & Pupusería | Order online</title>', s, count=1)
open(sys.argv[2], 'w').write(s); print('store ok')
