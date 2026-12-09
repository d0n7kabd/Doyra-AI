# What to record next (20–30 minutes of free playing)

The generator has learned from only ~12 minutes of free playing, and it starts memorizing after a few
hundred training steps. More playing is the single biggest improvement. Same setup as before.

## Setup
- Same phone and clip-on mic, same room if you can. Quiet: no fan, no talking.
- One file per usul per session, named like `U3_free_2.m4a` (usul, "free", session number).
- Start each file with 4 cycles of the usul as taught. This helps the beat tracker lock on.
  Then play freely.

## What to play (about 5 minutes per usul)
| Usul | Minutes | Notes |
| --- | --- | --- |
| To'y (Usul 2) | 5 | the way you play it at weddings, with your variations |
| Usul 1 | 4–5 | |
| Usul 3 | 4–5 | |
| Usul 4 | 4–5 | |
| Usul 5 | 4–5 | |
| Usul 6 / rez | 4–5 | |

- Play **long phrases** with your normal **transitions between variations**. That is exactly what your
  teacher said the old generator got wrong, so the model needs many examples of it.
- Keep one steady tempo inside a file. If you want another tempo, make a second file.
- Pauses and fills are welcome; play like at a real event.
- Don't stop to fix mistakes. If something goes badly wrong, stop and start a new file.

## After recording
Put the files in `data/free_takes/` (they stay on your laptop, like the other audio) and tell me.
I run `events.py`, then `train_all.py` and `eval_gen.py`, and we compare the numbers with the
current ones in `README.md`.
