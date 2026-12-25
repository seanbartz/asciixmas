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

[`versions/`](versions/) is an index page that links to every version.

## Options

| URL parameter | Effect |
|---|---|
| `?baud=2400` | line speed in bits per second (`0` = unlimited) |
| `?screen=amber` | `color`, `green` or `amber` |
| `?from=Your%20Name` | the FROMWHO line reads "From Your Name" ("Feel free to modify the defined string FROMWHO to reflect you, your organization, your site, whatever.") |

Press **R** or click **Replay** to run it again. After the reindeer land, buttons offer the
original Unix source ([`asciixmas.c`](asciixmas.c)) just the song lyrics from its comments, and a share dialog (with an optional FROMWHO) are offered, and the tree keeps
twinkling.

## The 1989 original

[`1989/`](1989/) runs the program exactly as Larry posted it to the Usenet newsgroup
comp.sources.misc on December 17, 1989
([Volume 9, Issue 67](https://www.tuhs.org/Usenet/comp.sources.misc/1989-December/001188.html)).
The source, as posted, is [`1989/asciixmas.c`](1989/asciixmas.c). The main version above follows the
later PDCurses port; the original differs in these ways:

- **No timed pauses in the animation.** Apart from a few `sleep()`s between scenes, the reindeer and the
  twinkling lights run as fast as the line can carry them, so the line speed is the animation speed.
- **Monochrome.** Green, amber or white phosphor; the star is in reverse video.
- **It loops forever** (100 twinkles a pass) until you press **DEL** ("DEL to quit" in the corner);
  `?noloop` is the original's `-DNOLOOP`, "for the Scrooges out there among you."
- **The cursor** is parked after "DEL to quit" after every update, as the program does; untick
  **Cursor** (or `?cursor=off`) to hide it.
- **FROMWHO** is the family line Larry left commented out in the source:
  `from  L A R R Y,  C O L L E E N,  S E A N,  &  H A L E Y` (the posted default was
  `I N F O R M A T I O N  S Y S T E M S  D I V I S I O N`).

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
