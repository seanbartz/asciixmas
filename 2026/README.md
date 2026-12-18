# asciixmas 1989–2026

A sequel to Larry Bartz's 1989 curses Christmas card (`../index.html`).

1. **1989** — the original program, unchanged, on a green-phosphor terminal at 9600 bps.
2. **The prelude** — Rudolph trots off the card, finds Santa's sleigh and team in the snow,
   and is hitched up at the front. Still 80×24, 7-bit ASCII, monochrome.
3. **The flight** — they take off and fly over snowy towns while the years tick from 1989
   to 2026, and the display technology changes with them:

   | years | characters | color | frame rate | display |
   |---|---|---|---|---|
   | 1989 | 7-bit ASCII | 1-bit green | 8 fps | CRT |
   | 1990 | 7-bit ASCII | 2-bit CGA | 10 fps | CRT |
   | 1991–95 | code page 437 `▀▄░▒▓` ANSI art | 3- then 4-bit | 12–15 fps | CRT |
   | 1996–2001 | `▀▄` half blocks | 8-bit, then 15-bit (dithered) | 18–25 fps | CRT |
   | 2002–19 | `▖▗▘▝` quadrants, braille snow, `❄✦` glyphs | 16-, then 24-bit | 25–60 fps | LCD, bloom |
   | 2020–23 | Unicode 13 sextants | 24-bit | 60 fps | bloom |
   | 2024–26 | Unicode 16 octants | 24-bit | 60 fps | bloom |

   They land on a house seen from the corner, in perspective: its ridge runs away from us,
   so the whole team stands along it, each one a little further off and smaller, and Santa
   goes down the chimney.
4. **Inside** — frosted Christmas cookies (an iced round, a gingerbread man, a tree and a star), egg nog, four stockings, a sleepy dog, and a line from Clement Clarke Moore (1823).
5. **The finale** — up the chimney, down the ridge and away past the moon.

Every frame is a grid of character cells. Scenes are drawn into a small pixel buffer and
converted to block characters (two colors per cell, like modern terminal image viewers);
a WebGL shader then draws the cells, rendering block/braille/box characters procedurally so
they look the same on every device, plus CRT and bloom effects.

## Files
- `js/gl.js` — WebGL cell renderer and post effects
- `js/grid.js` — cell grid, glyph encoding, palettes, software rasterizer, pixels → characters
- `js/era.js` — what each year looks like
- `js/original.js`, `js/ch-original.js` — the 1989 program on a simulated curses + serial line
- `js/sprites.js`, `js/ch-prelude.js` — hand-drawn ASCII/ANSI art and the 1989 prelude
- `js/world.js`, `js/draw.js`, `js/ch-flight.js` — the flight, its timeline, scenery and characters
- `js/santa.js`, `js/ch-interior.js` — Santa and the living room
- `js/ch-finale.js` — the ending

Keyboard: space pauses, → skips to the next part. Dev options: `?ch=flight&t=60` jumps to a
moment, `&freeze` holds it, `&speed=4` fast-forwards.
