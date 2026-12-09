"""The old Level 2 test, redone so anyone can run it.
A first-order Markov chain is trained on each usul's taught pattern (played over and over),
generates 50 cycles' worth of strokes 200 times, and every generated cycle is compared with the pattern.
  exact: the cycle is stroke-for-stroke the pattern
  close: at most 20% of its strokes differ (normalized edit distance <= 0.2)
"""
import numpy as np
from collections import defaultdict, Counter
PATTERNS = {1: 'kBkkSBkSkSBkkSB', 2: 'Bkk' * 4, 3: 'kkSBkkSkkSBkkSB', 4: 'BkkBk', 5: 'BkkkBkk', 6: 'kSkSkSk'}

def edit(a, b):
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] != b[j - 1]))
    return d[-1]

rng = np.random.default_rng(0)
print('usul  strokes  exact   close')
for u, p in PATTERNS.items():
    seq = p * 40
    T = defaultdict(Counter)
    for a, b in zip(seq, seq[1:]): T[a][b] += 1
    ex, cl, n = 0, 0, 0
    for _ in range(200):
        s = [p[0]]
        while len(s) < len(p) * 50:
            c = T[s[-1]]; ks = list(c); w = np.array([c[k] for k in ks], float)
            s.append(ks[rng.choice(len(ks), p=w / w.sum())])
        g = ''.join(s)
        for i in range(0, len(g) - len(p) + 1, len(p)):
            c = g[i:i + len(p)]; n += 1
            ex += c == p; cl += edit(c, p) / len(p) <= 0.2
    print(f'U{u}   {len(p):5d}   {100*ex/n:5.1f}%  {100*cl/n:5.1f}%')
