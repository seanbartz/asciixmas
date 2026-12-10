// What a year looks like: grid density, characters, colors, frame rate, display.

import { glyphCount } from './grid.js';

const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

export function era(year) {
  const y = Math.max(1989, Math.min(2026, Math.floor(year)));
  const e = { year: y, kind: 'raster', mode: 'half', quant: 'true', dens: 1, fps: 60, aa: true };
  let fx;
  if (y === 1989) {
    Object.assign(e, { kind: 'ascii', quant: 'mono', fps: 8 });
    fx = { curv: 0.06, scan: 0.55, mask: 0, bloom: 0.9, decay: 0.8, vig: 0.7 };
    e.hud = ['1-bit monochrome', '7-bit ASCII', '8 fps'];
  } else if (y === 1990) {
    Object.assign(e, { kind: 'ascii', quant: 'cga', fps: 10 });
    fx = { curv: 0.06, scan: 0.5, mask: 0.3, bloom: 0.7, decay: 0.55, vig: 0.7 };
    e.hud = ['2-bit CGA, 4 colors', '7-bit ASCII', '10 fps'];
  } else if (y <= 1995) {
    // ANSI text art: brightness picks a character from a 10-step ramp, foreground color on black
    const q = y <= 1992 ? 'ansi8' : 'ansi16';
    Object.assign(e, { kind: 'ansi', mode: 'half', quant: q, glyphs: 'ramp', gam: 0.6, fps: y <= 1992 ? 12 : 15, aa: false });
    fx = { curv: 0.05, scan: 0.45, mask: 0.3, bloom: 0.55, decay: 0.35, vig: 0.65 };
    e.hud = [y <= 1992 ? '3-bit ANSI, 8 colors' : '4-bit ANSI, 16 colors', 'ASCII ramp .:-=+*#%@', `${e.fps} fps`];
  } else if (y <= 2003) {
    // all 95 printable ASCII characters, chosen by shape; still foreground-only, still a CRT
    const q = y <= 1999 ? 'vga256' : y <= 2001 ? 'hi15' : 'hi16';
    const u = (y - 1996) / 7;
    Object.assign(e, { mode: 'oct', quant: q, glyphs: 'ascii', gam: 0.5, dens: lerp(0.1, 0.35, u), fps: [18, 20, 20, 24, 24, 25, 30, 30][y - 1996], aa: y >= 1998 });
    const crt = y <= 2001 ? 1 : 0.5;
    fx = { curv: lerp(0.045, 0.03, u) * crt, scan: lerp(0.4, 0.25, u) * crt, mask: 0.25 * crt, bloom: 0.45, decay: 0.2 * crt, vig: 0.55 };
    e.hud = [{ vga256: '8-bit, 256 colors', hi15: '15-bit, 32,768 colors', hi16: '16-bit, 65,536 colors' }[q],
      `ASCII, ${glyphCount('ascii')} glyphs`, `${e.fps} fps`];
  } else if (y <= 2015) {
    // + Latin-1 and symbols, 24-bit foreground and background color, LCD
    const u = (y - 2004) / 11;
    Object.assign(e, { mode: 'oct', quant: 'true', glyphs: 'latin', bgk: lerp(0.16, 0.26, u), dens: lerp(0.42, 0.72, u), fps: Math.round(lerp(30, 60, (y - 2004) / 8)), aa: true });
    fx = { curv: 0, scan: 0, mask: 0, bloom: lerp(0.35, 0.6, u), decay: 0, vig: lerp(0.45, 0.32, u) };
    e.hud = ['24-bit color, fg + bg', `Latin-1, ${glyphCount('latin')} glyphs`, `${e.fps} fps`];
  } else {
    // Unicode text: Greek, math, punctuation; dense grid, truecolor cells, bloom.
    // From 2020 each cell's colors also shade from top to bottom, with finer steps.
    const u = (y - 2016) / 10, rich = y >= 2020;
    Object.assign(e, { mode: 'oct', quant: 'true', glyphs: rich ? 'uni2' : 'uni', grad: rich, bgk: lerp(0.28, 0.36, u), dens: lerp(0.78, 1, u), fps: 60 });
    fx = { curv: 0, scan: 0, mask: 0, bloom: lerp(0.65, 0.85, u), decay: 0, vig: 0.3 };
    e.hud = [rich ? '24-bit color, shaded cells' : '24-bit color, fg + bg', `Unicode, ${glyphCount(e.glyphs)} glyphs`, '60 fps'];
  }
  e.fx = fx;
  // feature switches, by year
  e.f = {
    stars: true,
    twinkle: y >= 1990,
    moonGlow: y >= 2006,
    hills: y >= 1993 ? (y >= 2010 ? 3 : y >= 2000 ? 2 : 1) : 0,
    farHouses: y >= 1994,
    snow: y >= 1993,
    smoke: y >= 2000,
    lights: y >= 1990,
    wreath: y >= 1997,
    icicles: y >= 2005,
    lawn: y >= 2002,
    lamps: y >= 2006,
    noseGlow: y >= 2004,
    trail: y >= 2008,
    braille: y >= 2010,
    flakes: y >= 2014,
    aurora: y >= 2016,
    camera: y >= 2014,
    bank: y >= 1998,
    interiors: y >= 2018,
    garland: y >= 2020,
  };
  e.detail = (y - 1996) / 30;
  return e;
}

// grid size for an era given the viewport (CSS pixels)
export function gridFor(e, vw, vh) {
  const portrait = vh > vw * 1.05;
  const baseW = portrait ? 64 : 80;
  // As many columns as the era can afford (e.dens 0..1), but the characters
  // must stay big enough to read as text on this screen.
  const minCss = vw < 700 ? 4.5 : 6;
  const cap = Math.max(baseW, Math.min(240, Math.floor(vw / minCss)));
  let cols = Math.round(baseW + (cap - baseW) * e.dens);
  if (e.kind !== 'raster') cols = e.kind === 'ansi' ? 80 : baseW;
  const cellW = vw / cols;
  let rows = Math.floor(vh / (cellW * 2));
  rows = Math.max(rows, Math.ceil(cols * 0.22));
  const vW = e.kind === 'ansi' ? 80 : baseW;
  const cpu = cols / vW;
  return { cols, rows, cpu, viewW: vW, viewH: rows * 2 / cpu, portrait };
}
