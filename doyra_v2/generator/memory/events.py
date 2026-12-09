"""Step 1: every recording -> a list of strokes on a beat grid.
For each take: beats from librosa's beat tracker, the cycle start (the beat position where the loudest
bums fall), and for every stroke: which beat of the cycle it is in, where inside that beat (24 steps),
its type (B = bum, k = main-hand bak, S = secondary-hand bak) and its loudness (soft/mid/loud)."""
import pickle, numpy as np, librosa, json, sys
V2 = (sys.argv[1].rstrip('/') + '/') if len(sys.argv) > 1 else './'   # folder with free/ (free.pkl + wavs), wav/ and takes.pkl
SR = 44100; SUB = 24
# beats per cycle, as found in the free takes (autocorrelation of beat contents, see beats2.py)
PER = {1: 8, 2: 4, 3: 8, 4: 8, 5: 6, 6: 4}

def beats(wav, start_bpm=120.0):
    y, _ = librosa.load(wav, sr=SR)
    env = librosa.onset.onset_strength(y=y, sr=SR, hop_length=512)
    _, bt = librosa.beat.beat_track(onset_envelope=env, sr=SR, hop_length=512, units='time', tightness=200, start_bpm=start_bpm)
    return np.asarray(bt)

def take_events(name, wav, t, sym, amp, usul, kind, start_bpm=120.0):
    bt = beats(wav, start_bpm); P = PER[usul]
    bp = float(np.median(np.diff(bt)))
    # extend the grid one beat on each side so every stroke has a beat
    bt = np.concatenate([[bt[0] - bp], bt, [bt[-1] + bp]])
    i = np.clip(np.searchsorted(bt, t, side='right') - 1, 0, len(bt) - 2)
    frac = (t - bt[i]) / (bt[i + 1] - bt[i])
    sub = np.rint(frac * SUB).astype(int)
    i = i + (sub >= SUB); sub = sub % SUB
    rel = amp / np.median(amp)
    vel = np.where(rel > 1.3, 2, np.where(rel < 0.75, 0, 1))
    # cycle start: the beat position (mod P) where loud bums gather
    # only count strokes right on the beat
    score = np.zeros(P)
    for bi, sb, s, a in zip(i, sub, sym, rel):
        if sb <= 2 or sb >= SUB - 2: score[bi % P] += a * (2.0 if s == 'B' else 1.0)
    ph = int(np.argmax(score))
    return dict(name=name, kind=kind, usul=usul, P=P, beat_period=bp, phase=ph,
                beat=(i - ph).tolist(), sub=sub.tolist(), sym=[str(x) for x in sym], vel=vel.tolist(),
                t=[float(x) for x in t])

out = []
F = pickle.load(open(V2 + 'free/free.pkl', 'rb'))
for u in range(1, 7):
    n = f'U{u}_free'; d = F[n]
    out.append(take_events(n, V2 + f'free/{n}.wav', d['t'], d['ac'], d['amp'], u, 'free'))
# taught takes: the beat is set at the same level as in his free playing of that usul
# (same number of strokes per beat), so all takes share one grid
spb = {e['usul']: len(e['t']) / ((e['t'][-1] - e['t'][0]) / e['beat_period']) for e in out}
T = pickle.load(open(V2 + 'takes.pkl', 'rb'))
for n, d in T.items():
    g = float(np.median(np.diff(d['t'])))
    out.append(take_events(n, V2 + f'wav/{n}.wav', d['t'], np.array(d['lab0']), d['amp'], d['usul'], 'taught',
                           start_bpm=60.0 / (spb[d['usul']] * g)))
json.dump(out, open('events.json', 'w'))
for e in out:
    b = np.array(e['beat']); per_beat = len(b) / (b.max() - b.min() + 1)
    print(f"{e['name']:10s} usul {e['usul']} strokes {len(b):4d} beat {e['beat_period']*1000:4.0f} ms  strokes/beat {per_beat:4.2f}  phase {e['phase']}")
