# A generator with memory (December 2026)

This folder replaces the first-order Markov generator. The Markov chain chose each stroke only from
the stroke before it, so it had no memory of the phrase or the cycle. The models here read the whole
recent history before choosing the next stroke, and they are tested on playing they never saw.

Everything below can be re-run with the scripts in this folder (see "Run it").

## Method

### 1. Data

The six free-playing takes (about two minutes each: Usuls 1–5 played the way I play them at weddings,
with my own variations, and rez for Usul 6): 3,461 strokes in total.
Each stroke has a time, a type from the retrained classifier (B = bum, k = main-hand bak,
S = secondary-hand bak) and a loudness.

Each take is split **in time**: the first 70% is for training, the next 10% for choosing when to stop
training (validation), and the last 20% is never seen by any model (test).
The taught takes are not used for training here, because the generator should learn free playing.

### 2. Putting the strokes on a beat grid (`events.py`)

- The beats are found with librosa's beat tracker.
- A **cycle** is the number of beats after which the playing repeats its structure. It was found from
  the takes themselves: 8 beats for Usuls 1, 3 and 4, 6 for Usul 5, and 4 for to'y and rez.
  The cycle starts on the beat where the loud bums fall.
- Every stroke gets the beat of the cycle it falls in (0 = the first beat of the cycle) and its place
  inside the beat in 24 steps, about 18 ms at my tempo. This keeps the small timing differences that
  Level 3 of the paper is about.
- Loudness is put into 3 levels compared with the take's median: soft, normal, loud.

### 3. Turning the playing into tokens (`tokens.py`)

The playing becomes a sequence of words ("tokens"), the way a language model sees text:

```
USUL_2  BEAT_0  SUB_0 STR_B VEL_2  SUB_8 STR_k VEL_1  SUB_16 STR_k VEL_1  BEAT_1  SUB_0 STR_B VEL_1 ...
```

- `USUL_u` says which usul is played, so one model learns all six.
- `BEAT_j` starts beat j of the cycle. Empty beats are kept, so pauses are part of the language.
- `SUB_s`, `STR_x` and `VEL_v` give each stroke's place in the beat, its type and its loudness.

Because every stroke carries its place in the cycle, the models always know where they are in the
usul. This follows REMI (Huang & Yang, 2020) and S. Dubnov's advice (personal communication, 2026).
There are 45 different tokens, and 11,976 tokens in total.

### 4. Models (`models.py`)

All models do the same job: given the tokens so far, give a probability for every possible next token.

| Model | What it remembers | Size |
| --- | --- | --- |
| Markov chain (2-gram) | only the last token (the old baseline) | counts |
| n-gram, n = 3, 4, 6, 8 | the last n − 1 tokens, falling back to shorter contexts | counts |
| LSTM | the whole history, kept as a running memory | 506k parameters |
| Transformer (GPT-style) | looks back directly at any of the last 192 tokens (about 6 cycles) | 434k parameters |

The neural models are trained on random 192-token windows from the training part, each starting on a
beat with the usul token in front. Training stops when the loss on the validation part stops
improving (early stopping), because with this little data they start memorizing quickly.

### 5. Making new playing (`generate.py`)

Generation starts from `USUL_u BEAT_0`. The model then picks the next token again and again,
by sampling from its probabilities (temperature 0.9, nucleus sampling with p = 0.95; Holtzman et al., 2020).
Only tokens that keep the sequence well-formed are allowed. A stroke always gets a place, a type and a
loudness, the beats count 0, 1, 2 … up to the end of the cycle, and strokes inside a beat move forward in time.
Everything else is the model's choice: which strokes, where, how loud, and when to rest.

The tokens are turned back into times with my median beat length, and rendered with real strokes cut
from my taught recordings. Each stroke is stopped when the next one starts, as a hand would.

### 6. How the models are judged

**A. Predicting real playing they never saw (`train_all.py`).** For every token in the test part, each
model gives the probability of what I actually played next. The test reports:
- **perplexity**: on average, how many equally likely choices the model is still unsure between.
  Lower is better.
- **next-stroke accuracy**: how often it guesses the right stroke (B, k or S). Chance is 33%.
- **timing accuracy**: how often it guesses the place in the beat within one step (about 18 ms).

**B. Comparing generated cycles with real ones (`eval_gen.py`).** For each usul, every model generates
30 cycles. They are compared with my real playing using a distance between two cycles. The distance
counts how many strokes must be added, removed or changed (edit distance) to turn one cycle into the
other, divided by the cycle's length. Two strokes count as the same when the type and the beat match
and the place differs by less than a quarter beat.
- **realistic**: the share of generated cycles whose nearest real (training) cycle is no further away
  than my own new cycles usually are from my old ones (the 90th percentile of my held-out cycles).
  This is "close", not "exact", because I don't play the same cycle twice either.
- **copied**: the share that are identical to a training cycle. **copied runs**: the share of 8-stroke
  runs that appear somewhere in the training playing. These check that the model is not just replaying me.
- **JS**: Jensen–Shannon distance (0 = identical, 1 = nothing in common) between the generated and my
  held-out playing. It is measured for where strokes fall in the cycle, how many strokes a cycle has,
  and which three-stroke sequences occur (Yang & Lerch, 2020, compare generated and real music the same way).
- The reference row is **my own held-out playing** measured the same way against my training playing.
  It shows what a perfect copy of my style would score.

**C. Listening.** A blind test with my teacher: real held-out playing vs. Transformer playing, both
rebuilt with the same strokes so that only the playing differs (`render_test.py`).

## Results

### A. Predicting held-out playing (2,273 test tokens)

| Model | Perplexity ↓ | Next-stroke accuracy | Timing within ±18 ms |
| --- | --- | --- | --- |
| Markov chain (old baseline) | 6.25 | 43% | 48% |
| n-gram, n = 4 | 7.15 | 46% | 50% |
| n-gram, n = 8 | 10.14 | 46% | 48% |
| LSTM | 3.98 | 53% | 53% |
| **Transformer** | **3.83** | **55%** | **55%** |

Longer n-grams get worse: with this little data most long contexts were never seen, so the counts
are no help. The two models with real memory roughly halve the uncertainty of the Markov chain.
Free playing is hard to predict, even for the player. 55% next-stroke accuracy means the model often
picks a different variation than the one I actually played.

Trained three times with different random seeds, the results hardly move:
LSTM perplexity 4.02 ± 0.04 and next-stroke accuracy 54.1%; Transformer 3.81 ± 0.03 and 55.6%
(timing 53.9% and 55.4%). The table shows the first run, which is the one used below.
All runs are in `heldout_results.json` and `heldout_seeds.json`.

### B. Generated cycles compared with real playing (30 cycles per usul, average over the six usuls)

| | Realistic ↑ | Copied | Copied 8-stroke runs | Distance to nearest real cycle | JS position | JS strokes per cycle | JS 3-stroke sequences |
| --- | --- | --- | --- | --- | --- | --- | --- |
| My held-out playing (reference) | 90% | 1.9% | 4.3% | 0.51 | 0.03 | 0.24 | 0.09 |
| Markov chain | 67% | 0% | 0% | 0.62 | 0.04 | 0.48 | 0.15 |
| n-gram, n = 4 | 72% | 0% | 0% | 0.61 | 0.04 | 0.55 | 0.15 |
| LSTM | 92% | 0% | 0.6% | 0.52 | 0.05 | 0.34 | 0.13 |
| **Transformer** | **92%** | **0%** | **0.6%** | **0.49** | 0.05 | 0.37 | 0.15 |

- With memory, nine generated cycles out of ten are as close to my real playing as my own new cycles
  are. Without memory, only two out of three are.
- No generated cycle is a copy of a training cycle, and fewer of their 8-stroke runs come from my
  playing than my own held-out playing repeats. So the models make new combinations; they don't replay me.
- The weakest point is how many strokes a cycle has (JS 0.34–0.37 against 0.24 for my real playing).
  The Transformer plays more sparsely than I do, about 1.8 strokes per beat against my 2.2.
  It often ends a beat after two strokes where I would play a third. Changing the sampling
  temperature or adding a bias against ending the beat did not fix it, so it stays as a known weakness.

### The old Level 2 test, redone (`redo_old_test.py`)

The paper's "at most 28% of generated cycles intact" came from a first-order Markov chain trained on the
taught pattern only. Re-running it from scratch with a fixed seed gives:

| Usul | Strokes | Exact copy of the pattern | Close (≤ 20% of strokes differ) |
| --- | --- | --- | --- |
| 1 | 15 | 0% | 4% |
| 2 (to'y) | 12 | 0.2% | 20% |
| 3 | 15 | 0% | 9% |
| 4 | 5 | 9% | 15% |
| 5 | 7 | 3% | 13% |
| 6 | 7 | 25% | 31% |

The highest exact value is 25%, not 28%. This test also only asks whether a model can repeat one
pattern, so it is replaced by the tests above.

## Limitations

- About twelve minutes of free playing from one player. The neural models start to memorize after a
  few hundred training steps, so more recordings are the most important next step
  (see `RECORDING_GUIDE.md`).
- Stroke types come from the classifier, which is right 86% of the time inside phrases, and the beat
  grid comes from automatic beat tracking. Both add noise to the data.
- Only three stroke types and three loudness levels. Full and small strokes are told apart only by loudness.
- Tempo is fixed while generating: the timing inside the beat is learned, but tempo changes are not.
- The blind listening test of this version has not been done yet.

## Run it

```
pip install torch librosa numpy soundfile
python events.py <folder with free/ and takes.pkl>    # -> events.json (already included)
python tokens.py                                      # token counts and splits
python train_all.py                                   # n-grams, LSTM, Transformer + held-out scores
python eval_gen.py 30                                 # generated vs real cycles
python redo_old_test.py                               # the old Level 2 test, exact and close
python render_test.py <bank2.pkl> <output folder>     # blind-test clips
```

Training takes about 3 minutes (LSTM) and 8 minutes (Transformer) on a laptop CPU.

## Related work

- Hochreiter, S., & Schmidhuber, J. (1997). Long short-term memory. *Neural Computation*, 9(8).
- Vaswani, A., et al. (2017). Attention is all you need. *NeurIPS*.
- Huang, C.-Z. A., et al. (2019). Music Transformer. *ICLR*.
- Huang, Y.-S., & Yang, Y.-H. (2020). Pop Music Transformer. *ACM Multimedia*. (REMI tokens)
- Oore, S., et al. (2018). This time with feeling: Learning expressive musical performance. *Neural Computing and Applications*. (Performance RNN)
- Gillick, J., Roberts, A., Engel, J., Eck, D., & Bamman, D. (2019). Learning to groove with inverse sequence transformations. *ICML*. (GrooVAE and the Groove MIDI Dataset: drum timing and loudness)
- Roberts, A., et al. (2018). A hierarchical latent vector model for learning long-term structure in music. *ICML*. (MusicVAE)
- Wang, C.-I., Hsu, J., & Dubnov, S. (2016). Machine improvisation with Variable Markov Oracle. *Computers in Entertainment*.
- Kippen, J., & Bel, B. (1992). Modelling music with grammars: Formal language representation in the Bol Processor.
- Holtzman, A., et al. (2020). The curious case of neural text degeneration. *ICLR*. (nucleus sampling)
- Yang, L.-C., & Lerch, A. (2020). On the evaluation of generative models in music. *Neural Computing and Applications*.
