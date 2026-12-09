"""December 2026 session: 11 minutes of mixed free playing (Mix_play.m4a -> mix.wav, 44.1 kHz mono).
Step 1: detect every stroke and classify it (B / k / S) with the v2 classifier. Run: python rec_mix.py"""
import sys, numpy as np, joblib, json
from pathlib import Path
V2 = Path(__file__).resolve().parents[3]          # the doyra_v2 folder
sys.path.insert(0, str(V2))
import recognize as R
SR = R.SR
y = R.load('mix.wav')
st = R.detect(y); t = st / SR
clf = joblib.load(V2 / 'stroke_classifier_v2.joblib')
X = np.array([R.featvec(y, s) for s in st])
pp = clf.predict_proba(X); cls = list(clf.classes_)
p3 = pp[:, [cls.index(R.MAP[c]) for c in R.CL]] + 1e-3; p3 /= p3.sum(1, keepdims=True)
a = np.abs(y); w = int(0.04 * SR); amp = np.array([a[s:s + w].max() for s in st])
sym = np.array(R.CL)[p3.argmax(1)]
np.savez('mix_strokes.npz', t=t, p3=p3, amp=amp, sym=sym)
print(len(t), 'strokes', dict(zip(*np.unique(sym, return_counts=True))), 'conf mean', p3.max(1).mean().round(3))
