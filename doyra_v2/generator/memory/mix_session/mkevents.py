"""Step 3: each usul stretch -> strokes on a beat grid (as events.py), with the beat set at the same level as
in the November free take of that usul (same beat length per stroke gap). Writes mix_events.json."""
import sys, json, numpy as np, soundfile as sf, librosa
from pathlib import Path
V2 = Path(__file__).resolve().parents[3]          # the doyra_v2 folder
MEM = V2 / 'generator' / 'memory'
# events.py runs its pipeline on import; pull out only the functions we need
src = open(MEM / 'events.py').read().split("out = []")[0]
ns = {}; exec(src, ns)
take_events, PER, SR = ns['take_events'], ns['PER'], ns['SR']
def beats_fixed(wav, bpm):
    yy, _ = librosa.load(wav, sr=SR)
    env = librosa.onset.onset_strength(y=yy, sr=SR, hop_length=512)
    _, bt = librosa.beat.beat_track(onset_envelope=env, sr=SR, hop_length=512, units='time', tightness=400, bpm=bpm)
    return np.asarray(bt)
ns['beats'] = beats_fixed
old = [e for e in json.load(open(MEM / 'events.json')) if not e['name'].startswith('mix')]
free = [e for e in old if e['kind'] == 'free']
spb = {e['usul']: len(e['t']) / ((e['t'][-1] - e['t'][0]) / e['beat_period']) for e in free}
ratio = {e['usul']: e['beat_period'] / float(np.median(np.diff(e['t']))) for e in free}
d = np.load('mix_strokes.npz'); t, amp, sym = d['t'], d['amp'], d['sym']
y, _ = librosa.load('mix.wav', sr=SR)
segs = [(4,0,240),(2,222,468),(4,450,750),(1,732,1350),(4,1332,1770),(5,1752,1944),(1,1926,2520),(6,2502,2844),(3,2826,2957)]
# make them non-overlapping: split each overlap in the middle
cuts = [0] + [ (segs[i][2] + segs[i+1][1]) // 2 for i in range(len(segs)-1)] + [len(t)]
new = []
for k, (u, _, _) in enumerate(segs):
    a, b = cuts[k], cuts[k+1]
    tt = t[a:b]; t0 = max(0, tt[0] - 0.5); t1 = min(len(y)/SR, tt[-1] + 0.5)
    wav = f'seg{k}_U{u}.wav'; sf.write(wav, y[int(t0*SR):int(t1*SR)], SR)
    g = float(np.median(np.diff(tt)))
    e = take_events(f'mix{k}_U{u}', wav, tt - t0, sym[a:b], amp[a:b], u, 'free', start_bpm=60.0 / (ratio[u] * g))
    e['source'] = 'mix (Dec 2026)'; e['t0'] = float(t0)
    bb = np.array(e['beat']); per_beat = len(bb) / (bb.max() - bb.min() + 1)
    print(f"{e['name']:10s} strokes {len(tt):4d} beat {e['beat_period']*1000:4.0f} ms (old free {np.median([f['beat_period'] for f in free if f['usul']==u])*1000:4.0f})  beat/gap {e['beat_period']/g:4.2f} (old {ratio[u]:.2f})")
    new.append(e)
json.dump(new, open('mix_events.json', 'w'))
