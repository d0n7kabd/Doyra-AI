"""Train the LSTM and the Transformer again with other random seeds, to see how much the
held-out numbers move from run to run."""
import json, sys, time, torch
from tokens import load
from models import LSTMModel, GPT, train, nll_split
torch.set_num_threads(2)
takes = load(); res = {}
for seed in [1, 2]:
    for name, mk in [('lstm', LSTMModel), ('gpt', GPT)]:
        torch.manual_seed(seed); m = mk()
        m, _ = train(m, takes, steps=3000, seed=seed)
        r = nll_split(m, takes, 2); res[f'{name}_seed{seed}'] = r
        print(name, seed, {k: round(v, 3) for k, v in r.items()}, flush=True)
json.dump(res, open('heldout_seeds.json', 'w'), indent=1)
