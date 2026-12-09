"""Step 4: making new playing, and judging it.

Generation: start from USUL_u BEAT_0 and repeatedly sample the next token from the model.
Only tokens that keep the "grammar" valid are allowed (after SUB comes a stroke, after a stroke its
loudness, beats count up 0,1,2..P-1,0, strokes inside a beat move forward in time). The model
decides everything else: which strokes, where, how loud, and when to rest.
"""
import numpy as np, torch
from tokens import VOCAB, ID, KIND, SUB, decode
from models import NGram, neural_probs_for_take

V = len(VOCAB)
SUB_IDS = np.array([ID[f'SUB_{s}'] for s in range(SUB)])
STR_IDS = np.array([ID[f'STR_{x}'] for x in 'BkS'])
VEL_IDS = np.array([ID[f'VEL_{v}'] for v in range(3)])


def allowed(prev_kind, beat_idx, last_sub, P):
    """Which tokens may come next (the grammar)."""
    m = np.zeros(V, bool)
    if prev_kind in ('USUL',):
        m[ID['BEAT_0']] = True
    elif prev_kind == 'SUB':
        m[STR_IDS] = True
    elif prev_kind == 'STR':
        m[VEL_IDS] = True
    else:                                   # after BEAT or VEL: another stroke later in this beat, or the next beat
        m[ID[f'BEAT_{(beat_idx + 1) % P}']] = True
        start = 0 if prev_kind == 'BEAT' else last_sub + 2   # strokes at least ~36 ms apart
        m[SUB_IDS[start:]] = True
    return m


@torch.no_grad()
def generate(model, usul, P, n_beats, temp=0.9, top_p=0.95, seed=0, ctx=192):
    rng = np.random.default_rng(seed)
    toks = [ID[f'USUL_{usul}']]
    beat_idx, last_sub, beats = -1, -1, 0
    is_ngram = isinstance(model, NGram)
    if not is_ngram:
        model.eval()
    while True:
        prev = KIND[toks[-1]]
        if is_ngram:
            p = model.probs(toks[max(0, len(toks) - model.n + 1):])
        else:
            seq = toks if len(toks) < ctx else [toks[0]] + toks[-(ctx - 1):]
            logits = model(torch.tensor(seq)[None])[0, -1].numpy() / temp
            p = np.exp(logits - logits.max())
        p = p * allowed(prev, beat_idx, last_sub, P)
        if p.sum() == 0:
            break
        p = p / p.sum()
        # nucleus sampling: keep the most likely tokens that make up top_p of the probability
        order = np.argsort(-p); cum = np.cumsum(p[order])
        keep = order[:np.searchsorted(cum, top_p) + 1]
        q = np.zeros(V); q[keep] = p[keep]; q /= q.sum()
        t = int(rng.choice(V, p=q))
        kind = KIND[t]
        if kind == 'BEAT':
            if beats >= n_beats:
                break
            beat_idx = int(VOCAB[t][5:]); last_sub = -1; beats += 1
        elif kind == 'SUB':
            last_sub = int(VOCAB[t][4:])
        toks.append(t)
    return np.array(toks)


# ------------------------------------------------------------------ cycles and comparisons
def cycles_of(toks, P, q=6):
    """Split a token sequence into cycles. Each cycle = tuple of (beat, position, stroke),
    with the position inside the beat rounded to 1/4 beat (q=6 of 24 steps), so small
    timing jitter and beat-tracking noise do not count as a different cycle."""
    cyc, cur, b, sub, started = [], [], -1, 0, False
    for t in toks:
        name = VOCAB[t]
        if name.startswith('BEAT'):
            j = int(name[5:])
            if j == 0:
                if started and cur is not None: cyc.append(tuple(cur))
                cur, started = [], True
            b = j
        elif name.startswith('SUB'):
            sub = int(name[4:])
        elif name.startswith('STR') and started:
            cur.append((b, int(round(sub / q)), name[4]))
    return cyc


def edit(a, b):
    """Levenshtein distance between two cycles (a stroke must match in beat, position and type)."""
    n, m = len(a), len(b)
    d = np.arange(m + 1)
    for i in range(1, n + 1):
        prev, d[0] = d[0], i
        for j in range(1, m + 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] != b[j - 1]))
            prev, d[j] = d[j], cur
    return d[m]


def ndist(a, b):
    return edit(a, b) / max(len(a), len(b), 1)


def nearest(c, pool):
    return min(ndist(c, r) for r in pool) if pool else 1.0


def js(p, q):
    p = np.asarray(p, float) + 1e-9; q = np.asarray(q, float) + 1e-9
    p /= p.sum(); q /= q.sum(); m = (p + q) / 2
    return float(0.5 * (p * np.log2(p / m)).sum() + 0.5 * (q * np.log2(q / m)).sum())


def features(cycles):
    """Distributions used to compare generated and real playing."""
    pos = np.zeros(8 * 4); n_per = []; tri = {}
    for c in cycles:
        n_per.append(len(c))
        for (b, s, x) in c:
            pos[min(b * 4 + min(s, 3), 31)] += 1
        seq = ''.join(x for _, _, x in c)
        for i in range(len(seq) - 2):
            tri[seq[i:i + 3]] = tri.get(seq[i:i + 3], 0) + 1
    return pos, np.bincount(np.clip(n_per, 0, 40), minlength=41), tri


def runs(cycles, k=8):
    """All runs of k strokes in a row (stroke type + place), across cycle borders."""
    flat = [x for c in cycles for x in c]
    return [tuple(flat[i:i + k]) for i in range(len(flat) - k + 1)]


def compare(cands, train_cycles, heldout_cycles, thr):
    """How a set of cycles (generated, or his own held-out ones as the reference) relates to
    his training playing.
    realistic:  the nearest training cycle is no further than his own new cycles usually are (thr)
    copied:     identical to a training cycle
    copied_runs: share of 8-stroke runs that appear somewhere in the training playing
    js_*:       difference from his held-out playing (0 = same distribution), Jensen-Shannon"""
    d = np.array([nearest(c, train_cycles) for c in cands])
    train_runs = set(runs(train_cycles))
    rr = runs(cands)
    pg, ng, tg = features(cands); pt, nt, tt = features(heldout_cycles)
    keys = sorted(set(tg) | set(tt))
    return dict(realistic=float(np.mean(d <= thr)), copied=float(np.mean(d == 0)),
                copied_runs=float(np.mean([r in train_runs for r in rr])) if rr else 0.0,
                dist=float(d.mean()), js_position=js(pg, pt), js_count=js(ng, nt),
                js_trigram=js([tg.get(k, 0) for k in keys], [tt.get(k, 0) for k in keys]))
