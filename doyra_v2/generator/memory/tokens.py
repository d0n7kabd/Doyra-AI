"""Step 2: strokes -> tokens (a small "language" of doira playing).

One take becomes:
    USUL_u  BEAT_0  SUB_0 STR_B VEL_2  SUB_8 STR_k VEL_1 ...  BEAT_1  SUB_0 ...  BEAT_2 ...
- USUL_u   which usul is played (the model is told this, so one model plays all six)
- BEAT_j   a new beat starts; j = which beat of the cycle it is (0 = the cycle start).
           Empty beats are kept, so pauses are part of the language.
- SUB_s    where the stroke falls inside the beat, in 24 steps (about 18 ms at his tempo),
           so the small timing differences of the player are kept.
- STR_x    the stroke: B = bum, k = main-hand bak, S = secondary-hand bak
- VEL_v    loudness: 0 soft, 1 normal, 2 loud
The idea follows REMI (Huang & Yang, 2020), where every note carries its bar position,
and Dubnov's advice to put the place in the cycle into each symbol.
"""
import json, numpy as np

SUB = 24
STROKES = ['B', 'k', 'S']
VOCAB = (['PAD'] + [f'USUL_{u}' for u in range(1, 7)] + [f'BEAT_{j}' for j in range(8)]
         + [f'SUB_{s}' for s in range(SUB)] + [f'STR_{x}' for x in STROKES] + [f'VEL_{v}' for v in range(3)])
ID = {t: i for i, t in enumerate(VOCAB)}
KIND = np.array([t.split('_')[0] for t in VOCAB])


def take_tokens(e, max_rest_beats=4):
    """Tokens for one take, plus for every token the time (in beats) it belongs to."""
    beat = np.array(e['beat']); sub = np.array(e['sub']); P = e['P']
    toks, tbeat = [ID[f"USUL_{e['usul']}"]], [beat.min()]
    order = np.lexsort((sub, beat))
    by_beat = {}
    for k in order:
        by_beat.setdefault(int(beat[k]), []).append(k)
    b, last_hit = int(beat.min()), int(beat.min())
    while b <= beat.max():
        if b not in by_beat and b - last_hit > max_rest_beats:
            b += 1; continue                       # long silence (between phrases): don't spell it out
        toks.append(ID[f'BEAT_{b % P}']); tbeat.append(b)
        for k in by_beat.get(b, []):
            toks += [ID[f'SUB_{sub[k]}'], ID[f"STR_{e['sym'][k]}"], ID[f"VEL_{e['vel'][k]}"]]
            tbeat += [b, b, b]
            last_hit = b
        b += 1
    return np.array(toks), np.array(tbeat)


def load(path='events.json', kinds=('free',)):
    ev = [e for e in json.load(open(path)) if e['kind'] in kinds]
    takes = []
    for e in ev:
        toks, tb = take_tokens(e)
        b0, b1 = tb.min(), tb.max()
        # split in time: first 70% train, next 10% validation, last 20% test
        cut1, cut2 = b0 + 0.7 * (b1 - b0), b0 + 0.8 * (b1 - b0)
        split = np.where(tb < cut1, 0, np.where(tb < cut2, 1, 2))
        # a split boundary always falls on a BEAT token
        takes.append(dict(name=e['name'], usul=e['usul'], P=e['P'], beat_period=e['beat_period'],
                          toks=toks, split=split, event=e))
    return takes


def decode(toks, P, beat_period):
    """Tokens -> list of (time in seconds, stroke, loudness)."""
    out, b = [], -1
    sub = None
    for t in toks:
        name = VOCAB[t]
        if name.startswith('BEAT'):
            b += 1
        elif name.startswith('SUB'):
            sub = int(name[4:])
        elif name.startswith('STR') and sub is not None and b >= 0:
            out.append([(b + sub / SUB) * beat_period, name[4:], 1])
        elif name.startswith('VEL') and out:
            out[-1][2] = int(name[4:])
    return out


if __name__ == '__main__':
    takes = load()
    for t in takes:
        n = np.bincount(t['split'], minlength=3)
        print(t['name'], len(t['toks']), 'tokens  train/valid/test', n.tolist())
    print('vocab', len(VOCAB), ' total tokens', sum(len(t['toks']) for t in takes))
