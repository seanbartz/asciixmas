# asciixmas

*December 1989 · Larry Bartz · Indianapolis, IN*

> I'm dreaming of an ascii character-based monochrome Christmas,
> Just like the one's I used to know!
> Via a full duplex communications channel,
> At 9600 bits per second,
> Even though it's kinda slow.

An animated Christmas card for the terminal, originally written in C with "only the very
simplest curses functions." Sites ran it for their users right after login. It was later
carried into PDCurses and ncurses by Mark Hessling and William McBrine.

This version runs in a web browser. `index.html` is a single file with no dependencies. It contains:

- **A tiny curses**: windows, `mvwaddch`, `overlay`, `touchwin`, `mvwin`, `wrefresh` and so on,
  so the program logic is a line-for-line translation of the original.
- **A simulated serial terminal**: `wrefresh` sends only the cells that changed, and each byte
  (cursor addressing, attribute changes, characters) takes as long as it would on an 8-N-1 line.
  At the default 9600 bps you see the screen drawn the way it was in 1989, and the dot that
  becomes the reindeer flickers across the sky. You can change the line speed from 1200 bps to
  unlimited.
- **Screens**: color (as in the PDCurses version), green phosphor, or amber phosphor
  ("for reduced eyestrain and improved visibility").

## Options

| URL parameter | Effect |
|---|---|
| `?baud=2400` | line speed in bits per second (`0` = unlimited) |
| `?screen=amber` | `color`, `green` or `amber` |
| `?from=Your%20Name` | the FROMWHO line reads "From Your Name" ("Feel free to modify the defined string FROMWHO to reflect you, your organization, your site, whatever.") |

Press **R** or click **Replay** to run it again. After the reindeer land, buttons offer the
original Unix source ([`asciixmas.c`](asciixmas.c)) just the song lyrics from its comments, and a share dialog (with an optional FROMWHO) are offered, and the tree keeps
twinkling.

## Recording a video (for Bluesky)

Bluesky posts can't run the page, but they play native video inline. `tools/record-video.cjs`
renders the card to an MP4 of just the screen inside the monitor frame, with the real line
timing (about 55 seconds at 9600 bps, then a few seconds of twinkling). It drives headless
Chromium with Playwright's fake clock, so every frame is exactly 1/30 s of card time.
Needs Node, Playwright with Chromium, and ffmpeg.

```sh
node tools/record-video.cjs --out asciixmas.mp4
node tools/record-video.cjs --screen amber --from "Your Name" --out amber.mp4
node tools/record-video.cjs --page 2026-text --out sequel-text.mp4
```

Options: `--page` (`classic`, `2026-text` or `2026`), `--baud`, `--screen`, `--from` (same as
the URL parameters, classic card only), `--fps`, `--tail` (seconds after the show ends),
`--size`, `--scale`, `--out`. The sequels record the whole 1920×1080 page and run about five
minutes; they draw with WebGL, which headless Chromium renders in software, so recording one
takes about an hour.

Rendered videos aren't kept in git (`*.mp4` is in `.gitignore`); share them as files or attach
them to a GitHub release.

## 1989–2026

Two sequels continue the card: Rudolph joins Santa's team and they fly through 37 years of
character-cell graphics.

- [`2026/`](2026/) — the scenes evolve into Unicode block graphics (half blocks, quadrants,
  sextants, octants).
- [`2026-text/`](2026-text/) — the text edition: every scene from 1991 on is drawn with
  ordinary text characters, like classic ASCII art.

## Publishing on GitHub Pages

1. Create a GitHub repository (e.g. `asciixmas`) and push this folder to it.
2. In the repository, go to **Settings → Pages**. Under **Build and deployment**, choose
   **Deploy from a branch**, then select `main` and `/ (root)`, and click Save.
3. After a minute it's live at `https://<your-username>.github.io/asciixmas/`.

With the GitHub CLI, from this folder:

```sh
git init && git add . && git commit -m "asciixmas for the browser"
gh repo create asciixmas --public --source . --push
gh api -X POST repos/{owner}/asciixmas/pages -f "source[branch]=main" -f "source[path]=/"
```
