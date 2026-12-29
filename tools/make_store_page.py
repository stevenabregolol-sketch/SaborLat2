import sys
s = open(sys.argv[1]).read()
def R(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:80]); s = s.replace(a, b)
R("  const prev = S.view, next = VIEWS.includes(h) ? h : 'register';", "  const prev = S.view, next = 'order'; // public store page: only the store")
R('    <a href="#register">Staff</a>\n', '')
import re
s = re.sub(r'<title>[^<]*</title>', '<title>Sabor Latino Café & Pupusería | Order online</title>', s, count=1)
open(sys.argv[2], 'w').write(s); print('store ok')
