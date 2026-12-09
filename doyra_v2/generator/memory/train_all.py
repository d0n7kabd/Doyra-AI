import json, time, torch, numpy as np, pickle
from tokens import load
from models import NGram, LSTMModel, GPT, train, nll_split, n_params
torch.set_num_threads(2)
takes = load()
seqs_train = [t['toks'][t['split'] == 0] for t in takes]
res = {}
for n in [2, 3, 4, 6, 8]:
    m = NGram(n).fit(seqs_train)
    r = nll_split(m, takes, 2); res[f'ngram{n}'] = r; print(f'ngram{n}', {k: round(v, 3) for k, v in r.items()})

log = lambda s: print(s, flush=True)
for name, mk in [('lstm', lambda: LSTMModel()), ('gpt', lambda: GPT())]:
    t0 = time.time(); torch.manual_seed(0)
    m = mk(); print(name, n_params(m), 'params', flush=True)
    m, best = train(m, takes, steps=3000, log=log)
    r = nll_split(m, takes, 2); r['minutes'] = (time.time() - t0) / 60; res[name] = r
    print(name, {k: round(v, 3) for k, v in r.items()}, flush=True)
    torch.save(m.state_dict(), f'{name}.pt')
json.dump(res, open('heldout_results.json', 'w'), indent=1)
