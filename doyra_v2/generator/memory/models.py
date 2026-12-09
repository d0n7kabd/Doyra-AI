"""Step 3: the models. All of them read the same tokens and predict the next one.

- NGram(n)      counts which token follows the last n-1 tokens (n=2 is the first-order Markov chain,
                the old baseline). Memory: n-1 tokens.
- LSTMModel     a recurrent network: it reads the whole history one token at a time and keeps a
                running memory of it (Hochreiter & Schmidhuber, 1997; used for music in
                Performance RNN, Oore et al., 2018).
- GPT           a small Transformer decoder: at every step it can look back at any of the last
                `ctx` tokens directly (Vaswani et al., 2017; Music Transformer, Huang et al., 2018).
"""
import math, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from collections import defaultdict
from tokens import VOCAB, ID, KIND, SUB

V = len(VOCAB)


# ------------------------------------------------------------------ n-gram (with back-off)
class NGram:
    """Interpolated n-gram model (Jelinek-Mercer style): mixes the estimates for all
    context lengths 0..n-1, longer contexts weighted more when they were seen often."""
    def __init__(self, n):
        self.n = n
        self.c = [defaultdict(lambda: np.zeros(V)) for _ in range(n)]

    def fit(self, seqs):
        for s in seqs:
            for i in range(1, len(s)):
                for k in range(self.n):
                    if i - k < 0: break
                    self.c[k][tuple(s[i - k:i])][s[i]] += 1
        return self

    def probs(self, hist):
        p = np.ones(V) / V
        for k in range(self.n):
            if k > len(hist): break
            ctx = tuple(hist[len(hist) - k:]) if k else ()
            cnt = self.c[k].get(ctx)
            if cnt is None: break
            tot = cnt.sum()
            lam = tot / (tot + 2.0)             # trust a context more the more often it was seen
            p = lam * cnt / tot + (1 - lam) * p
        return p


# ------------------------------------------------------------------ neural models
class LSTMModel(nn.Module):
    def __init__(self, d=64, h=192, layers=2, drop=0.3):
        super().__init__()
        self.emb = nn.Embedding(V, d)
        self.rnn = nn.LSTM(d, h, layers, batch_first=True, dropout=drop)
        self.drop = nn.Dropout(drop)
        self.out = nn.Linear(h, V)

    def forward(self, x):
        y, _ = self.rnn(self.drop(self.emb(x)))
        return self.out(self.drop(y))


class Block(nn.Module):
    def __init__(self, d, heads, drop):
        super().__init__()
        self.ln1, self.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        self.att = nn.MultiheadAttention(d, heads, dropout=drop, batch_first=True)
        self.ff = nn.Sequential(nn.Linear(d, 2 * d), nn.GELU(), nn.Linear(2 * d, d), nn.Dropout(drop))

    def forward(self, x, mask):
        h = self.ln1(x)
        x = x + self.att(h, h, h, attn_mask=mask, need_weights=False)[0]
        return x + self.ff(self.ln2(x))


class GPT(nn.Module):
    def __init__(self, d=128, layers=3, heads=4, ctx=192, drop=0.3):
        super().__init__()
        self.ctx = ctx
        self.emb = nn.Embedding(V, d)
        self.pos = nn.Embedding(ctx, d)
        self.drop = nn.Dropout(drop)
        self.blocks = nn.ModuleList([Block(d, heads, drop) for _ in range(layers)])
        self.ln = nn.LayerNorm(d)
        self.out = nn.Linear(d, V)

    def forward(self, x):
        T = x.shape[1]
        mask = torch.triu(torch.full((T, T), float('-inf')), 1)
        h = self.drop(self.emb(x) + self.pos(torch.arange(T)))
        for b in self.blocks:
            h = b(h, mask)
        return self.out(self.ln(h))


def n_params(m):
    return sum(p.numel() for p in m.parameters())


# ------------------------------------------------------------------ training
def windows(takes, split, L, rng, n):
    """n random training windows of length L, each starting on a BEAT token,
    with the usul token put in front so the model always knows the usul."""
    out = []
    pool = []
    for t in takes:
        idx = np.where((t['split'] == split) & (KIND[t['toks']] == 'BEAT'))[0]
        last = np.where(t['split'] == split)[0].max()
        pool += [(t, i, last) for i in idx if i + 16 < last]
    for _ in range(n):
        t, i, last = pool[rng.integers(len(pool))]
        seg = t['toks'][i:min(i + L - 1, last + 1)]
        seq = np.concatenate([[t['toks'][0]], seg])
        out.append(np.pad(seq, (0, L - len(seq))))
    return torch.tensor(np.array(out))


def train(model, takes, steps=2500, L=192, bs=32, lr=2e-3, seed=0, log=None):
    torch.manual_seed(seed); rng = np.random.default_rng(seed)
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.05)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=lr, total_steps=steps, pct_start=0.1)
    best, best_state, bad = 1e9, None, 0
    for step in range(1, steps + 1):
        model.train()
        x = windows(takes, 0, L, rng, bs)
        logits = model(x[:, :-1])
        loss = F.cross_entropy(logits.reshape(-1, V), x[:, 1:].reshape(-1), ignore_index=0)
        opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); sched.step()
        if step % 100 == 0:
            v = nll_split(model, takes, 1, ctx=L)['nll']
            if log: log(f'  step {step:5d}  train {loss.item():.3f}  valid {v:.3f}')
            if v < best - 1e-3: best, best_state, bad = v, {k: x.clone() for k, x in model.state_dict().items()}, 0
            else:
                bad += 1
                if bad >= 6: break                  # early stopping on the validation part
    model.load_state_dict(best_state)
    return model, best


# ------------------------------------------------------------------ scoring held-out data
@torch.no_grad()
def neural_probs_for_take(model, toks, ctx):
    """P(next token) at every position, each from at most ctx-1 tokens of history
    (with the usul token always in front)."""
    model.eval()
    out = np.zeros((len(toks), V))
    usul = toks[0]
    step = ctx // 2
    for start in range(1, len(toks), step):
        lo = max(1, start + step - (ctx - 1))
        seq = np.concatenate([[usul], toks[lo:start + step]])
        logits = model(torch.tensor(seq)[None])[0]
        p = torch.softmax(logits, -1).numpy()
        for j in range(start, min(start + step, len(toks))):
            out[j] = p[j - lo]                     # position j-lo+1 in seq predicts toks[j]
    return out


def ngram_probs_for_take(m, toks):
    out = np.zeros((len(toks), V))
    for j in range(1, len(toks)):
        out[j] = m.probs(list(toks[max(0, j - m.n + 1):j]))
    return out


def nll_split(model, takes, split, ctx=192):
    tot, n = 0.0, 0
    stats = dict(str_hit=0, str_n=0, sub_hit=0, sub_n=0, str_nll=0.0)
    for t in takes:
        toks = t['toks']
        P = ngram_probs_for_take(model, toks) if isinstance(model, NGram) else neural_probs_for_take(model, toks, ctx)
        for j in np.where(t['split'] == split)[0]:
            if j == 0: continue
            p = P[j][toks[j]]
            tot += -math.log(max(p, 1e-12)); n += 1
            kind = KIND[toks[j]]
            if kind == 'STR':
                stats['str_n'] += 1; stats['str_nll'] += -math.log(max(p, 1e-12))
                # best guess among the three strokes only
                cand = [ID[f'STR_{x}'] for x in 'BkS']
                stats['str_hit'] += int(cand[int(np.argmax(P[j][cand]))] == toks[j])
            if kind == 'SUB':
                cand = [ID[f'SUB_{s}'] for s in range(SUB)]
                guess = int(np.argmax(P[j][cand])); true = int(VOCAB[toks[j]][4:])
                stats['sub_n'] += 1; stats['sub_hit'] += int(abs(guess - true) <= 1)
    return dict(nll=tot / n, ppl=math.exp(tot / n), str_acc=stats['str_hit'] / stats['str_n'],
                str_nll=stats['str_nll'] / stats['str_n'], sub_acc=stats['sub_hit'] / stats['sub_n'], n=n)
