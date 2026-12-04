// What a year looks like: grid density, characters, colors, frame rate, display.

const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

export function era(year) {
  const y = Math.max(1989, Math.min(2026, Math.floor(year)));
  const e = { year: y, kind: 'raster', mode: 'half', quant: 'true', dither: false, cpu: 1, fps: 60, aa: true };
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
    const q = y <= 1992 ? 'ansi8' : 'ansi16';
    Object.assign(e, { kind: 'ansi', mode: 'half', quant: q, dither: false, fps: y <= 1992 ? 12 : 15, aa: false });
    fx = { curv: 0.05, scan: 0.45, mask: 0.3, bloom: 0.55, decay: 0.35, vig: 0.65 };
    e.hud = [y <= 1992 ? '3-bit ANSI, 8 colors' : '4-bit ANSI, 16 colors', 'code page 437 ▀▄░▒▓', `${e.fps} fps`];
  } else if (y <= 2001) {
    const q = y <= 1999 ? 'vga256' : 'hi15';
    Object.assign(e, { mode: 'half', quant: q, dither: true, cpu: lerp(1.3, 1.75, (y - 1996) / 5), fps: [18, 20, 20, 24, 24, 25][y - 1996], aa: y >= 1998 });
    fx = { curv: lerp(0.045, 0.03, (y - 1996) / 5), scan: lerp(0.4, 0.25, (y - 1996) / 5), mask: 0.25, bloom: 0.45, decay: 0.2, vig: 0.55 };
    e.hud = [y <= 1999 ? '8-bit, 256 colors' : '15-bit, 32,768 colors', 'Unicode ▀▄ half blocks', `${e.fps} fps`];
  } else if (y <= 2019) {
    const q = y <= 2003 ? 'hi16' : 'true';
    Object.assign(e, { mode: 'quad', quant: q, dither: y <= 2003, cpu: lerp(1.75, 2.8, (y - 2002) / 17), fps: Math.round(lerp(25, 60, (y - 2002) / 14)), aa: true });
    const crt = y <= 2003;
    fx = { curv: crt ? 0.02 : 0, scan: crt ? 0.15 : 0, mask: crt ? 0.12 : 0, bloom: lerp(0.3, 0.65, (y - 2002) / 17), decay: crt ? 0.1 : 0, vig: lerp(0.45, 0.3, (y - 2002) / 17) };
    e.hud = [y <= 2003 ? '16-bit, 65,536 colors' : '24-bit, 16.7 million colors', 'Unicode ▖▗▘▝ quadrants', `${e.fps} fps`];
  } else if (y <= 2023) {
    Object.assign(e, { mode: 'sext', cpu: lerp(2.8, 3.0, (y - 2020) / 3), fps: 60 });
    fx = { curv: 0, scan: 0, mask: 0, bloom: 0.75, decay: 0, vig: 0.3 };
    e.hud = ['24-bit color', 'Unicode 13 sextants', '60 fps'];
  } else {
    Object.assign(e, { mode: 'oct', cpu: lerp(3.0, 3.2, (y - 2024) / 2), fps: 60 });
    fx = { curv: 0, scan: 0, mask: 0, bloom: 0.85, decay: 0, vig: 0.3 };
    e.hud = ['24-bit color', 'Unicode 16 octants', '60 fps'];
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
  const minCss = 3;
  let cols = Math.round(baseW * e.cpu);
  cols = Math.min(cols, Math.floor(vw / minCss), 240);
  if (e.kind !== 'raster') cols = e.kind === 'ansi' ? 80 : baseW;
  const cellW = vw / cols;
  let rows = Math.floor(vh / (cellW * 2));
  rows = Math.max(rows, Math.ceil(cols * 0.22));
  const vW = e.kind === 'ansi' ? 80 : baseW;
  const cpu = cols / vW;
  return { cols, rows, cpu, viewW: vW, viewH: rows * 2 / cpu, portrait };
}
