"""Step 2: which usul is played where. Every 24-stroke window is matched to the six usul patterns
(recognize.py), and a Viterbi pass over the windows finds long stretches of one usul; switching costs 30.
Run: python seg.py 30"""
import sys, numpy as np
from pathlib import Path
V2 = Path(__file__).resolve().parents[3]          # the doyra_v2 folder
sys.path.insert(0, str(V2))
import recognize as R
d = np.load('mix_strokes.npz'); t, p3 = d['t'], d['p3']; lp = np.log(p3)
W, STEP = 24, 6
cent, S = [], []
for a in range(0, len(t) - W + 1, STEP):
    sc = np.array([R.usul_score(lp[a:a+W], R.PAT[u], t[a:a+W]) for u in range(1, 7)])
    S.append(sc - sc.max()); cent.append(a + W // 2)
S = np.array(S); cent = np.array(cent)
# Viterbi over windows: switching usul costs 8
N, U = S.shape; SW = float(sys.argv[1]) if len(sys.argv)>1 else 8.0
D = S[0].copy(); bp = np.zeros((N, U), int)
for n in range(1, N):
    stay = D; sw = D.max() - SW
    bp[n] = np.where(stay >= sw, np.arange(U), D.argmax())
    D = np.maximum(stay, sw) + S[n]
path = np.zeros(N, int); path[-1] = D.argmax()
for n in range(N - 1, 0, -1): path[n - 1] = bp[n, path[n]]
# segments
segs = []; s0 = 0
for n in range(1, N + 1):
    if n == N or path[n] != path[s0]:
        a = cent[s0] - W // 2 if s0 else 0; b = cent[n - 1] + W // 2 if n < N else len(t)
        margin = np.mean(np.sort(S[s0:n], 1)[:, -1] - np.sort(S[s0:n], 1)[:, -2])
        segs.append((path[s0] + 1, a, b, t[a], t[min(b, len(t)) - 1], margin)); s0 = n
for u, a, b, ta, tb, m in segs: print(f'U{u}  strokes {a:4d}-{b:4d} ({b-a:4d})  {ta:6.1f}-{tb:6.1f}s  margin {m:5.1f}')
np.save('segs.npy', np.array([(u, a, b) for u, a, b, *_ in segs]))
