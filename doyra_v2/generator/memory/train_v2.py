"""Version 2: the six free takes (Nov 2026) + 11 minutes of mixed free playing (Dec 2026).
Scores every model on three test sets: all held-out playing, the old test set only (to compare with
version 1), and the held-out part of the new recording. The version-1 models are scored too."""
import json, time, torch, numpy as np
from tokens import load
from models import NGram, LSTMModel, GPT, train, nll_split, n_params
torch.set_num_threads(2)
takes = load()
old = [t for t in takes if not t['name'].startswith('mix')]; new = [t for t in takes if t['name'].startswith('mix')]
sets = {'all': takes, 'old_test': old, 'new_test': new}
print('tokens', sum(len(t['toks']) for t in takes), 'old', sum(len(t['toks']) for t in old), 'new', sum(len(t['toks']) for t in new), flush=True)
score = lambda m: {k: nll_split(m, v, 2) for k, v in sets.items()}
res = {}
for name, cls in [('lstm', LSTMModel), ('gpt', GPT)]:
    m = cls(); m.load_state_dict(torch.load(f'v1/{name}.pt')); res[f'{name}_v1'] = score(m)
    print(f'{name}_v1', {k: round(v['ppl'], 2) for k, v in res[f'{name}_v1'].items()}, flush=True)
seqs_train = [t['toks'][t['split'] == 0] for t in takes]
for n in [2, 3, 4, 6, 8]:
    m = NGram(n).fit(seqs_train); res[f'ngram{n}'] = score(m)
    print(f'ngram{n}', {k: round(v['ppl'], 2) for k, v in res[f'ngram{n}'].items()}, flush=True)
log = lambda s: print(s, flush=True)
for name, mk in [('lstm', LSTMModel), ('gpt', GPT)]:
    t0 = time.time(); torch.manual_seed(0); m = mk()
    m, best = train(m, takes, steps=3000, log=log)
    r = score(m); r['minutes'] = (time.time() - t0) / 60; res[name] = r
    print(name, {k: (round(v['ppl'], 2), round(v['str_acc'], 3)) for k, v in r.items() if k != 'minutes'}, flush=True)
    torch.save(m.state_dict(), f'{name}.pt')
    json.dump(res, open('heldout_results.json', 'w'), indent=1)
json.dump(res, open('heldout_results.json', 'w'), indent=1)
print('DONE', flush=True)
