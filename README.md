# = Virtual Terminal — 800 x 800

A virtual terminal screen. The = language controls the pixels, one
after another. Number first, math runs forward, the number changes
the pixel, the pixel makes the image.

## Screen

- Size: 1000 wide x 800 high = 640,000 pixels.
- Look: 2016-phone style. Full 24-bit color, clean flat shading.
  No glow, no HDR finishes, no modern high-end effects.
- The page draws the buffer in slices so it stays usable, and has a
  zoomed viewport (a 100 x 80 area shown at 4x).

## The numbers

Per-pixel combinations, reused from the existing BinaryX code
(`binaryx-2000/pixel_sweep.py` and `detail_table.py`): the same
450-entry detail table, color fastest, then three detail entries.

- Colors: 16,777,216 (full 24-bit)
- Detail entries: 450, mixed three at a time
- C = 16,777,216 x 450 x 450 x 450 = **1,528,823,808,000,000**
  combinations for one pixel.
- The rendered pixel color is the equal average of the decoded
  24-bit color and the three detail-entry colors.

Skip math (the Phase B start, as in `phase_b.py`): the counter
starts after the whole single-pixel sweep, skipping every pixel
working by itself.

- Skip number = 640,000 x C = **978,447,237,120,000,000,000**
  (1223059046400000000000).
- From there up, M = N - skip is read in base C with 640,000
  digits. Digit q is pixel q's combination index.
- C raised to 640,000 has **9,717,989 digits**. Counting through
  every full-screen combination cannot finish. The counter keeps
  rising, and any named number can be drawn on demand. Nobody
  should claim it will finish.

### Numbers that were superseded (kept plain, so the change shows)

- An earlier draft used 1000 x 900 = 900,000 pixels. Its skip
  number would have been 900,000 x C = 1,375,941,427,200,000,000,000,
  and C^900,000 has 13,665,922 digits. Christopher corrected the
  size to 800 x 800; the numbers above are the ones in use.
- A still earlier note asked for a 2009-phone palette (65,536
  colors, a few flat textures). That was superseded by the
  2016-phone correction: full 24-bit color and the 450-entry
  detail set. The 2009 palette was never shipped in this folder.
  With 65,536 colors x 8 textures, C would have been 524,288 and
  the 900,000-pixel skip would have been 471,859,200,000.

## = controls

- `=01`, `=0101`, `=010101` ... : repetitions of `01`. Repetition
  1 sets the cursor pixel to combination 0, repetition 2 to
  combination 1, and so on, one after another.
- `=run 10`: sets 10 pixels one after another from the cursor.
- `=pixel 500`: move the cursor. Clicking the screen does the same.
- `=color 255`: set the color part of the cursor pixel (0-16777215).
- `=texture 5`: set the first detail part (0-449).
- `=set 500 255 5`: set pixel, color, texture in one line.
- `=clear`: every pixel back to combination 0.
- Tone buttons A-K, plus Z: tones are frequency levels (A=1 ...
  Z=26). Code between two tones is jumped over and never runs;
  it is held. Z destroys the held code. A tone shifts the color
  part of the next = code by (level - 1) x 1024, wrapped inside
  the 24-bit color space.
- `=call`: one real browser POST carrying the = packet as data
  to the IP typed in the box. The page shows the real HTTP
  result or the real failure.

## The ¥01 tick, honestly

`¥01 = 01 x N`. The page shows N rising by a browser display
tick of 1,000,000 per second from the last shared sync in
`state.json`. That is a display tick, not a measured machine
speed. The shared count itself moves only when the workflow (or
the local loop) runs `advance_state.py`: +300,000,000 per run
(1,000,000/sec x 300 sec), the same step as Alien Data Centers.

## What this page cannot do

- No gigahertz radio transmission. A web page cannot transmit radio.
- No UDP from a web page. `=call` is one HTTP POST, and the page
  says so when it fails.
- No phone calls or texts without a carrier or host phone app.
- No finishing the full-screen count. See the digit count above.

## Files

- `index.html` — the terminal page.
- `terminal.js` — the pixel math, = parsing, tone reader, =call.
- `style.css` — flat 2016-phone styling.
- `state.json` — the shared count, advanced by the workflow.
- `advance_state.py` — adds exactly 300,000,000, atomically.
- `advance_loop.sh` — local loop: run advance every 300 seconds,
  restart if it stops. A plain loop on purpose; no systemd unit
  (units in this VM get wiped on restart).
- `.github/workflows/equals-terminal-advance.yml` — runs
  `advance_state.py` every 5 minutes and commits `state.json`.

## Steps left for the parent (GitHub Pages)

This folder was built locally only. Nothing was pushed, no sign-in
was used. The parent creates the GitHub repo in the browser and
publishes this folder to GitHub Pages, so `index.html` opens at
the Pages address and `state.json` sits beside it for the page
to fetch. The workflow file only starts advancing the shared
count once it is in the repo with Actions on.

Local run check (done before delivery): `python3 advance_state.py`
moved the count by exactly 300,000,000 once, from the skip number
to 1223059046400300000000, run_count 1. `state.json` in this
folder holds that verified value.

- Superseded: 1000 x 800 was toned down to 800 x 800 at Christopher's order 2026-12-09; the numbers above are the ones in use.
