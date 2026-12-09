"""Generate cycles with every model and compare them with his real playing."""
import json, sys, numpy as np, torch
from tokens import load
from models import NGram, LSTMModel, GPT
from generate import generate, cycles_of, compare, nearest
torch.set_num_threads(2)
takes = load()
N_CYC = int(sys.argv[1]) if len(sys.argv) > 1 else 30
models = {'markov1 (old baseline)': NGram(2).fit([t['toks'][t['split'] == 0] for t in takes]),
          'ngram4': NGram(4).fit([t['toks'][t['split'] == 0] for t in takes])}
for name, cls in [('lstm', LSTMModel), ('gpt', GPT)]:
    m = cls(); m.load_state_dict(torch.load(f'{name}.pt')); models[name] = m
rows = {}
for u in sorted({t['usul'] for t in takes}):
    tu = [t for t in takes if t['usul'] == u]; P = tu[0]['P']      # version 2: several takes per usul
    train_c = [c for t in tu for c in cycles_of(t['toks'][t['split'] == 0], P)]
    held_c = [c for t in tu for c in cycles_of(t['toks'][t['split'] >= 1], P)]
    own = np.array([nearest(c, train_c) for c in held_c])
    thr = float(np.percentile(own, 90))              # how far his own new cycles are from his old ones
    ref = compare(held_c, train_c, train_c, thr)    # reference: his real held-out playing
    ref['spb'] = float(np.mean([len(c) for c in held_c]) / P)   # strokes per beat
    rows.setdefault('real playing (held-out)', {})[u] = ref
    print(f'U{u} thr={thr:.2f} {"real":24s}', {k: round(v, 2) for k, v in ref.items()}, flush=True)
    for name, m in models.items():
        gen = []
        for seed in range(3):
            toks = generate(m, u, P, n_beats=P * (N_CYC // 3 + 1), seed=seed)
            gen += cycles_of(toks, P)[:N_CYC // 3]
        r = compare(gen, train_c, held_c, thr)
        r['spb'] = float(np.mean([len(c) for c in gen]) / P)
        rows.setdefault(name, {})[u] = r
        print(f'U{u} thr={thr:.2f} {name:24s}', {k: round(v, 2) for k, v in r.items()}, flush=True)
json.dump(rows, open('generation_results.json', 'w'), indent=1)
print()
keys = ['realistic', 'copied', 'copied_runs', 'dist', 'js_position', 'js_count', 'js_trigram', 'spb']
print(f"{'model':26s}" + ''.join(f'{k:>13s}' for k in keys))
for name, per in rows.items():
    print(f'{name:26s}' + ''.join(f"{np.mean([per[u][k] for u in per]):13.3f}" for k in keys))
