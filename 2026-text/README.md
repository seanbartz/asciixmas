# asciixmas 1989–2026 · text edition

A sequel to Larry Bartz's 1989 curses Christmas card (`../index.html`). This edition draws
every scene from 1991 on with ordinary text characters, like classic ASCII art; the block-
character edition is in `../2026/`.

1. **1989** — the original program, unchanged, on a green-phosphor terminal at 9600 bps.
2. **The prelude** — Rudolph trots off the card, finds Santa's sleigh and team in the snow,
   and is hitched up at the front. Still 80×24, 7-bit ASCII, monochrome.
3. **The flight** — they take off and fly over snowy towns while the years tick from 1989
   to 2026, and the display technology changes with them:

   | years | characters | color | frame rate | display |
   |---|---|---|---|---|
   | 1989 | 7-bit ASCII | 1-bit green | 8 fps | CRT |
   | 1990 | 7-bit ASCII | 2-bit CGA | 10 fps | CRT |
   | 1991–95 | ASCII brightness ramp ` .:-=+*#%@` | 3- then 4-bit ANSI, foreground on black | 12–15 fps | CRT |
   | 1996–2003 | printable ASCII, chosen by shape (`/ \ \| _ - ( ) ' ,` on edges) | 8-, 15-, then 16-bit, foreground on black | 18–30 fps | CRT |
   | 2004–15 | + Latin-1 and symbols (`· ° ¬ × ÷ ± « »`) | 24-bit foreground + background | 30–60 fps | LCD, bloom |
   | 2016–19 | + Greek, math, punctuation (`‾ ∩ ∪ ≈ ≡ Λ Δ Ω`), denser grid | 24-bit foreground + background | 60 fps | bloom |
   | 2020–26 | + finer steps (`˙ ∘ ∗ ∧`), shading within each material (moon craters, snow in shadow), soft `˙ · ∙` snow | 24-bit, shaded top-to-bottom within each cell | 60 fps | bloom |

   They land on a house seen from the corner, in perspective: its ridge runs away from us,
   so the whole team stands along it, each one a little further off and smaller, and Santa
   goes down the chimney.
4. **Inside** — frosted Christmas cookies (an iced round, a gingerbread man, a tree and a star), egg nog, four stockings, a sleepy dog, and a line from Clement Clarke Moore (1823).
5. **The finale** — up the chimney, down the ridge and away past the moon.

Every frame is a grid of character cells. From 1991 to 1995 the scene is drawn straight into
80 columns, one character per cell, the way ANSI artists of the time drew with a brightness
ramp: only ` .:-=+*#%@` in the 8 (then 16) ANSI colors on black. With so few characters and
colors it's kept to flat shapes, one texture each: a black sky with a few stars, `%` for fur
and snow-covered roofs, `=` for siding, `+` for pine trees, `@` for lit windows, the moon and
Rudolph's nose. The team is shown as four reindeer and Rudolph, without the back row.
From 1996 on, scenes are drawn into a small pixel buffer and turned into ordinary text characters the way ASCII-art converters do it: each
cell's 2×4 patch of pixels gets a character from a density ramp where it is smooth, and
where it holds an edge it is matched against the measured shapes of that era's characters,
so outlines come out as `/ \ | _ - ' ,` and so on. From 1996 the shading also depends on
what a thing is made of, as an ASCII artist would draw it: snow in `* ' .`, bricks as `[__]`,
wood as `=`/`-`, pine needles with `^`, fur with `; %`, Santa's beard with `~ c &`. Eyes and
Rudolph's nose are placed as characters (`o`/`•`, `@`/`●`) once they're big enough, and a cell
keeps last frame's character unless a new one fits clearly better, so edges don't shimmer.
In the living room, the big surfaces behind the action (bricks, wallpaper, floorboards, the
rug) are drawn in dimmer characters, and Santa and the dog get a one-character dark outline,
so they stand out from the room the way a figure in hand-made ASCII art is set apart by space.
Words (the speech bubble, the end card)
stay real characters, printed double size or larger like a VT100's double-height lines.
A WebGL shader draws the cells, plus CRT and bloom effects.

## Files
- `js/gl.js` — WebGL cell renderer and post effects
- `js/grid.js` — cell grid, glyph encoding, palettes, software rasterizer, pixels → text characters (`toText`)
- `js/era.js` — what each year looks like
- `js/original.js`, `js/ch-original.js` — the 1989 program on a simulated curses + serial line
- `js/sprites.js`, `js/ch-prelude.js` — hand-drawn ASCII/ANSI art and the 1989 prelude
- `js/world.js`, `js/draw.js`, `js/ch-flight.js` — the flight, its timeline, scenery and characters
- `js/santa.js`, `js/ch-interior.js` — Santa and the living room
- `js/ch-finale.js` — the ending

Keyboard: space pauses, → skips to the next part. Dev options: `?ch=flight&t=60` jumps to a
moment, `&freeze` holds it, `&speed=4` fast-forwards.
