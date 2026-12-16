// Hand-made character art shared by the chapters.
//
// A sprite is { lines: string[], colors: string[] }: `colors` is a parallel
// array of strings of ANSI_KEYS letters (space = default light gray, 'n' =
// the nose: red for Rudolph, brown for everyone else). Spaces in `lines` are
// transparent.

export const ANSI_KEYS = { k: 0, r: 1, g: 2, y: 3, b: 4, m: 5, c: 6, w: 7, d: 8, R: 9, G: 10, Y: 11, B: 12, M: 13, C: 14, W: 15 };

const S = (lines, colors) => ({ lines, colors });

// Build a w x h sprite by placing strings at (row, col), like the original's
// mvwaddstr() calls. Each item: [row, col, text, colorKeys?] (one key repeated
// if colorKeys is a single letter).
function build(w, h, items) {
  const L = Array.from({ length: h }, () => Array(w).fill(' '));
  const C = Array.from({ length: h }, () => Array(w).fill(' '));
  for (const [r, c, s, k = ' '] of items) {
    [...s].forEach((ch, i) => {
      if (c + i >= w) return;
      L[r][c + i] = ch;
      C[r][c + i] = k.length === 1 ? k : (k[i] || ' ');
    });
  }
  return S(L.map(a => a.join('')), C.map(a => a.join('')));
}

// ---------------------------------------------------------------------------
// Middle-size reindeer, facing RIGHT: the original's middeer1..3 mirrored.
// Frame 0 is standing (middeer2), 1 = legs together (middeer1), 2 = legs
// spread (middeer3). Gallop like the original with [2, 0, 1, 0, 2].
const midtop = [[0, 3, 'yy', 'yy'], [1, 0, '~(=)0', 'Wyyyn']];
export const MIDR = [
  build(7, 3, [...midtop, [2, 1, '| |', 'y y']]),
  build(7, 3, [...midtop, [2, 2, '\\/', 'yy']]),
  build(7, 3, [...midtop, [2, 0, '/   \\', 'y   y']]),
];

// ---------------------------------------------------------------------------
// The original big reindeer, bigdeer1..4 (23 x 10, already facing right).
const bigKey = ch => (ch === '^' ? 'W' : ch === '0' ? 'n' : (ch === '>' || ch === 'v') ? 'd' : 'y');
const bigtop = [
  [0, 17, '\\/'], [0, 20, '\\/'], [1, 18, '\\'], [1, 20, '/'],
  [2, 19, '|_'], [3, 18, '/^0\\'], [4, 17, '//\\'], [4, 22, '\\'],
  [5, 7, '^~~~~~~~//  ~~U'],
];
const big = legs => build(23, 10, [...bigtop, ...legs].map(([r, c, s]) => [r, c, s, [...s].map(bigKey).join('')]));
export const BIGR = [
  big([[6, 7, '( \\_____( /'], [7, 8, '( )    /'], [8, 9, '\\\\   /'], [9, 11, '\\>/>']]),
  big([[6, 7, '(( )____( /'], [7, 7, '( /      |'], [8, 8, '\\/      |'], [9, 9, '|>     |>']]),
  big([[6, 6, '( ()_____( /'], [7, 6, '/ /       /'], [8, 5, '|/          \\'], [9, 5, '/>           \\>']]),
  big([[6, 6, '( )______( /'], [7, 5, '(/          \\'], [8, 0, 'v___=             ----^']]),
];

// ---------------------------------------------------------------------------
// Santa on foot, facing the viewer: 6 x 5, feet on the last row.
export const SANTA_STAND = [
  S(['  /\\o ',
     ' (oo) ',
     '/{~~}\\',
     ' [##] ',
     ' d  b '],
    ['  rrW ',
     ' WwwW ',
     'rWWWWr',
     ' rddr ',
     ' d  d ']),
  S(['  /\\o ',
     ' (oo) ',
     '|{~~}|',
     ' [##] ',
     '  db  '],
    ['  rrW ',
     ' WwwW ',
     'rWWWWr',
     ' rddr ',
     '  dd  ']),
];

// ---------------------------------------------------------------------------
// The sleigh in profile, facing right: high back and gift sack on the left,
// curled runner tip on the right. 19 x 6, runners on the last row.
export const SLEIGH = {
  empty: S(
    ['   .-.             ',
     '  (   )            ',
     '|\\_(_)__________   ',
     '| \\_____________\\  ',
     ' \\_______________) ',
     "  `==============='"],
    ['   yyy             ',
     '  y   y            ',
     'rrryyyrrrrrrrrrrr  ',
     'r rrrrrrrrrrrrrrrr ',
     ' rrrrrrrrrrrrrrrrr ',
     '  YYYYYYYYYYYYYYYYY']),
  santa: S(
    ['   .-.    /\\o      ',
     '  (   )  (oo)      ',
     '|\\_(_)__/{~~}\\__   ',
     '| \\_____[##]~~~~\\  ',
     ' \\_______________) ',
     "  `==============='"],
    ['   yyy    rrW      ',
     '  y   y  WwwW      ',
     'rrryyyrrrWWWWrrr   ',
     'r rrrrrrrddrwwwwr  ',
     ' rrrrrrrrrrrrrrrrr ',
     '  YYYYYYYYYYYYYYYYY']),
};

// ---------------------------------------------------------------------------
// Houses (bottom row stands on the ground). lights: roofline [row, col].
const house = (lines, colors, lights) => ({ lines, colors, lights });
export const ASCII_HOUSES = [
  house(
    ['     /\\  []  ',
     '    /  \\_||  ',
     '   /      \\  ',
     '  /________\\ ',
     '  | [] _ []| ',
     '  |   | |  | ',
     '  |___|_|__| '],
    ['     rr  dd  ',
     '    r  rrdd  ',
     '   r      r  ',
     '  rrrrrrrrrr ',
     '  w YY y YYw ',
     '  w   y y  w ',
     '  www y y ww '],
    [[0, 5], [0, 6], [1, 4], [1, 7], [2, 3], [2, 10], [3, 2], [3, 11]]),
  house(
    ['    ___________  ',
     '   /           \\ ',
     '  /_____________\\',
     '  | [] [] _ [] | ',
     '  |______| |___| '].map(s => s.slice(0, 16)),
    ['    ccccccccccc  ',
     '   c           c ',
     '  ccccccccccccccc',
     '  w YY YY y YY w ',
     '  wwwwwwwy ywwww '].map(s => s.slice(0, 16)),
    [[0, 4], [0, 6], [0, 8], [0, 10], [0, 12], [0, 14], [1, 3], [2, 2], [1, 15]]),
  house(
    ['   []        ',
     '  _||__/\\__  ',
     '  |  /    \\| ',
     '  | /______\\ ',
     '  | |[]  []| ',
     '  | |  _   | ',
     '  | |[]| |[]|',
     '  |_|__| |__|'],
    ['   dd        ',
     '  wddwwbbww  ',
     '  w  b    bw ',
     '  w bbbbbbbb ',
     '  w wYY  YYw ',
     '  w w  y   w ',
     '  w wYYy yYYw',
     '  wwwwwy ywww'],
    [[1, 7], [1, 8], [2, 5], [2, 10], [3, 4], [3, 11], [1, 2], [1, 11]]),
];

export const ASCII_TREES = [
  S(['    *    ',
     '   /.\\   ',
     '  /.:.\\  ',
     ' /.:.:.\\ ',
     '/__.:.__\\',
     '   |_|   '],
    ['    Y    ',
     '   gWg   ',
     '  gWgWg  ',
     ' gWgWgWg ',
     'ggggWgggg',
     '   yyy   ']),
  S(["   /\\   ",
     "  /..\\  ",
     " /.''.\\ ",
     " /'..'\\ ",
     "/.''..'\\",
     "/__..__\\",
     "   ||   "],
    ['   gg   ',
     '  gWWg  ',
     ' gWWWWg ',
     ' gWWWWg ',
     'gWWWWWWg',
     'ggggWggg',
     '   yy   ']),
];

export const ASCII_MOON = S(
  ['   _.._  ',
   ' .\' .-\' ',
   '/   (    ',
   '\\   \'-. ',
   ' \'-..-\' '],
  ['   WWWW  ',
   ' WW WWW ',
   'W   W    ',
   'W   WWW  ',
   ' WWWWWW ']);

// ---------------------------------------------------------------------------
// The ANSI years (1991-95): one character per cell, drawn only with the
// brightness ramp " .:-=+*#%@" in the 8/16 ANSI colors. Kept to a few flat
// shapes so they read at 80 columns. RIGHT-facing. Each is { lines, colors }.
// Deer: y body, Y antlers, W tail, n nose (red for Rudolph), w legs.
const DEER_TOP = ['       + +', '       %%n', '=%%%%%%%% ', ' %%%%%%   '];
const DEER_TOPC = ['       Y Y', '       yyn', 'Wyyyyyyyy ', ' yyyyyy   '];
export const ANSI_DEER = [
  S([...DEER_TOP, '=      =  '], [...DEER_TOPC, 'w      w  ']),   // legs stretched fore and aft
  S([...DEER_TOP, '  :  :    '], [...DEER_TOPC, '  w  w    ']),   // legs gathered
  S([...DEER_TOP, ' :    :   '], [...DEER_TOPC, ' w    w   ']),   // reaching
];
// Santa in the sleigh: W pompom and beard, R coat and hat, y sack, gifts, r sleigh, Y runners.
export const ANSI_SLEIGH = S(
  ['            +       ',
   '           %%%      ',
   '   *+*     @@@      ',
   '#  %%%%%  %%%%%   ##',
   '################### ',
   ' ################   ',
   '  =================='],
  ['            W       ',
   '           RRR      ',
   '   GMB     WWW      ',
   'r  yyyyy  RRRRR   rr',
   'rrrrrrrrrrrrrrrrrrr ',
   ' rrrrrrrrrrrrrrrr   ',
   '  YYYYYYYYYYYYYYYYYY']);

// ---------------------------------------------------------------------------
// drawSprite(grid, x, y, sprite, colorOf, opts)
//   Draws a character sprite with its top-left cell at column x, row y.
//   Spaces are transparent. colorOf(key, ch) -> packed color, where key is the
//   cell's color letter (' ' for default, 'n' for the nose). opts are passed
//   to Grid.sprite (e.g. { bg } or { opaque: true }).
export function drawSprite(grid, x, y, sprite, colorOf, opts) {
  grid.sprite(x, y, sprite.lines, colorOf, sprite.colors, opts);
}

// Sprite size helpers.
export const spriteW = s => Math.max(...s.lines.map(l => [...l].length));
export const spriteH = s => s.lines.length;
