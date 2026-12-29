#!/usr/bin/env python3
"""Black-and-white receipt logo from the color wordmark: white letters, sun drawn with dots.
Made at its exact print size (1 pixel = 1 printer dot), so never scale it on the ticket.
Usage: python3 tools/make_receipt_logo.py   (needs pillow, numpy, scipy)"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd
W = 460
im = Image.open('img/wordmark.png').convert('RGBA'); im = im.crop((0, 0, im.width, 180))
H = round(W * im.height / im.width); K = 4
a = np.asarray(im.resize((W * K, H * K), Image.LANCZOS)).astype(int)
r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
solid = al > 128
black = solid & (np.maximum(r, g) < 110)
lab, n = nd.label(solid & ~black)
idx = np.arange(1, n + 1)
blue = nd.maximum(b, lab, idx)                       # every letter has blue in it, the sun has none
size = nd.sum(solid, lab, idx)
sun = np.isin(lab, idx[(blue < 120) & (size > 60)])
def small(m): return m.reshape(H, K, W, K).mean((1, 3)) > .5
S, B, A = small(sun), small(black), small(solid)
A = np.pad(A, 4); edge = (A & ~nd.binary_erosion(A, iterations=3))[4:-4, 4:-4] & S   # sun outline
yy, xx = np.mgrid[:H, :W]; P = 6                      # dots on a slanted grid, bigger toward the bottom
u, v = (xx + yy) / P * np.pi, (xx - yy) / P * np.pi
tone = .10 + .26 * yy / (H * .75)
dots = (np.cos(u) * np.cos(v) + 1) / 2
rank = np.sort(dots.ravel()); cut = rank[((1 - np.clip(tone, 0, .45)) * (rank.size - 1)).astype(int)]
near = nd.binary_dilation(B, iterations=2)            # keep a clean white rim around letters and palms
ink = B | edge | (S & ~near & (dots > cut))
Image.fromarray(np.where(ink, 0, 255).astype('uint8')).convert('1', dither=0).save('img/receipt-logo.png', optimize=True)
print(W, H, n)
