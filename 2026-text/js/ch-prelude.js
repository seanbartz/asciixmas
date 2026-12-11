// Chapter 2: still 1989, still 80x24 green phosphor. Right after the card is
// finished, Rudolph turns, trots off to the right, and finds Santa's sleigh
// and team waiting in the snow. Santa asks him to lead; he is hitched up,
// and Santa calls the team by name. Ends exactly in layout.js PRE.
//
// draw() is a pure function of local time t: every moment can be rendered
// directly (the 10 fps quantization happens in main.js).
import { A_STANDOUT } from './original.js';
import { G } from './grid.js';
import { era } from './era.js';
import { PH, phosphor } from './ch-original.js';
import { MIDR, BIGR, SANTA_STAND, SLEIGH, ASCII_TREES } from './sprites.js';
import { PRE, GROUND_ROW } from './layout.js';

const E = Object.assign(era(1989), { fps: 10 });
E.hud = ['1-bit monochrome', '7-bit ASCII', '10 fps'];

const FPS = 10;
const DUR = 32.6;

// --- where the card's big reindeer stands (lookdeer3, a 10 x 25 window) ---
const LD = { x: 17, y: 9, w: 25, h: 10 };

// Rudolph bowing his head (a nod), same footprint as MIDR.
const NOD = { lines: ['       ', '~(=)yy ', ' | |0  '], colors: null };

// --- the timeline (seconds) ---
const T = {
  turn: 2.2, trot: 3.0, jump: 6.0, gallop: 6.2, stop: 8.5, leap: 9.3, land: 12.7,
  out: 13.2, walk: 13.6, there: 17.6, ask: 17.8, nod: 20.8, hitch: 22.0, back: 22.4, home: 26.0,
  seated: 26.4, call1: 26.7, call2: 28.9, hush: 31.7,
};
const MID_X0 = 66, STOP_X = 100;
const SANTA_OUT = 131, SANTA_AT = 181;   // Santa's left column, on foot (feet on row 18)
const CAM_LEAD = 39;                     // camera keeps Rudolph's head this far from the left edge

const ASK = 'Rudolph! Will you lead the team tonight?';
// "A Visit from St. Nicholas" (Clement C. Moore, 1823)
const CALL = ['Now, Dasher! now, Dancer! now, Prancer and Vixen!',
              'On, Comet! on, Cupid! on, Donder and Blitzen!'];
// deer called by each name: [pair index, 0 = front / 1 = back], and where the name ends in its line
const NAMES = [
  [0, 'Dasher', 3, 0], [0, 'Dancer', 3, 1], [0, 'Prancer', 2, 0], [0, 'Vixen', 2, 1],
  [1, 'Comet', 1, 0], [1, 'Cupid', 1, 1], [1, 'Donder', 0, 0], [1, 'Blitzen', 0, 1],
].map(([line, name, pair, back]) => ({ line, pair, back, end: CALL[line].indexOf(name) + name.length }));
const CPS = 25; // typing speed of the speech bubbles

const fk = (t, a) => Math.floor((t - a) * FPS + 1e-6);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Rudolph: { kind: 'look'|'big'|'mid'|'none', frame, x, y, head }
function rudolph(t) {
  if (t < T.turn) return { kind: 'look', frame: -1, x: LD.x, y: LD.y, head: LD.x + 22 };
  if (t < T.trot) {
    const k = fk(t, T.turn);
    if (k >= 7) return { kind: 'none', head: LD.x + 22 };          // like SHOW(bigdeer0): a blank beat
    return { kind: 'look', frame: [3, 2, 1, 0, 1, 2, 3][k], x: LD.x, y: LD.y, head: LD.x + 22 };
  }
  if (t < T.jump) {
    const k = fk(t, T.trot);
    const x = LD.x + k;
    return { kind: 'big', frame: [3, 2, 1, 0, 1, 2][k % 6], x, y: LD.y, head: x + 22 };
  }
  if (t < T.gallop) return { kind: 'none', head: LD.x + 29 + 22 };
  if (t < T.stop) {
    const k = fk(t, T.gallop);
    const x = Math.min(STOP_X, MID_X0 + Math.round(k * 1.5));
    return { kind: 'mid', frame: x >= STOP_X ? 0 : [2, 0, 1, 0][k % 4], x, y: PRE.deerRow, head: x + 4 };
  }
  if (t < T.leap) return { kind: 'mid', frame: 0, x: STOP_X, y: PRE.deerRow, head: STOP_X + 4, wonder: true };
  if (t < T.land) {
    const k = fk(t, T.leap), n = Math.round((T.land - T.leap) * FPS);
    const u = k / n;
    const x = STOP_X + Math.round((PRE.rudolphX - STOP_X) * u);
    const lift = Math.round(10 * Math.sqrt(Math.max(0, 4 * u * (1 - u))));
    return { kind: 'mid', frame: k < 2 ? 1 : (k % 6 < 4 ? 2 : 1), x, y: PRE.deerRow - lift, head: x + 4 };
  }
  let frame = 0, nod = false;
  if (t >= T.nod && t < T.nod + 1.2) nod = Math.floor((t - T.nod) / 0.3) % 2 === 0;
  return { kind: 'mid', frame, nod, x: PRE.rudolphX, y: PRE.deerRow, head: PRE.rudolphX + 4 };
}

// Santa: { seated } or { x, y (top row), frame }
function santa(t) {
  if (t < T.out || t >= T.seated) return { seated: true };
  const hop = (a, b, u) => {   // a -> b in a little arc, u in 0..1
    const k = clamp(u, 0, 1);
    return { x: Math.round(a[0] + (b[0] - a[0]) * k), y: Math.round(a[1] + (b[1] - a[1]) * k - 3 * Math.sin(Math.PI * k)), frame: 1 };
  };
  const seat = [127, 12], ground = [SANTA_OUT, 14];
  if (t < T.walk) return hop(seat, ground, fk(t, T.out) / ((T.walk - T.out) * FPS - 1));
  const step = Math.floor(t * 5) % 2;
  if (t < T.there) {
    const u = fk(t, T.walk) / ((T.there - T.walk) * FPS - 1);
    return { x: Math.round(SANTA_OUT + (SANTA_AT - SANTA_OUT) * clamp(u, 0, 1)), y: 14, frame: step };
  }
  if (t < T.back) return { x: SANTA_AT, y: 14, frame: 0 };
  if (t < T.home) {
    const u = fk(t, T.back) / ((T.home - T.back) * FPS - 1);
    return { x: Math.round(SANTA_AT + (SANTA_OUT - SANTA_AT) * clamp(u, 0, 1)), y: 14, frame: step };
  }
  return hop(ground, seat, fk(t, T.home) / ((T.seated - T.home) * FPS - 1));
}

// the camera's left column
function camera(t, rd) {
  if (t >= T.land) return PRE.camX;
  return clamp(rd.head - CAM_LEAD, 0, PRE.camX);
}

// frame of each team deer: [pair][front=0/back=1]
function teamFrames(t) {
  const f = PRE.pairX.map(() => [0, 0]);
  if (t >= T.hush) return f;
  for (let p = 0; p < 4; p++) for (let b = 0; b < 2; b++) {
    // now and then a deer shifts its feet
    const k = Math.floor(t * FPS) + p * 11 + b * 23;
    if (k % 43 === 0 || k % 43 === 1) f[p][b] = 1;
  }
  // prance when called by name
  for (const nm of NAMES) {
    const t0 = (nm.line ? T.call2 : T.call1) + nm.end / CPS;
    if (t >= t0 && t < t0 + 0.8) f[nm.pair][nm.back] = [2, 0, 1, 0, 2, 0, 1, 0][fk(t, t0)];
  }
  return f;
}

export const preludeChapter = {
  name: 'prelude', fixed: true,
  init(ctx) {
    const card = ctx.card;
    this.card = card;
    // the card without the reindeer, and the reindeer by itself
    this.bg = { ch: card.ch.slice(), at: card.at.slice() };
    const look = { lines: [], at: [] };
    for (let r = 0; r < LD.h; r++) {
      let s = '';
      const a = [];
      for (let c = 0; c < LD.w; c++) {
        const i = (LD.y + r) * 80 + LD.x + c;
        s += card.ch[i]; a.push(card.at[i]);
        this.bg.ch[i] = ' '; this.bg.at[i] = 0;
      }
      look.lines.push(s); look.at.push(a);
    }
    this.look = look;
  },
  era: () => E,

  draw(ctx, grid, t) {
    if (!this.card) this.init(ctx);
    grid.clear(PH.bg);
    const N = PH.norm, D = PH.dim, B = PH.bright;
    const rd = rudolph(t);
    const cam = camera(t, rd);
    const put = (wx, r, ch, col) => { const x = wx - cam; if (x >= 0 && x < 80 && ch !== ' ') grid.set(x, r, G(ch), col); };
    const spr = (wx, r, s, col, nose, opaque) => {
      for (let j = 0; j < s.lines.length; j++) {
        const L = s.lines[j];
        for (let i = 0; i < L.length; i++) {
          const ch = L[i];
          if (ch === ' ') { if (opaque) { const x = wx + i - cam; if (x >= 0 && x < 80) grid.set(x, r + j, 0); } continue; }
          const isNose = nose && s.colors && s.colors[j][i] === 'n';
          put(wx + i, r + j, ch, isNose ? nose : col);
        }
      }
    };

    // ---- the field beyond the card: stars, snow, the ground line ----
    for (let x = 0; x < 80; x++) {
      const wx = x + cam;
      if (wx < 80) continue;
      for (let r = 0; r < 10; r++) {
        const h = hash(wx, r);
        if (h < 0.022) {
          const tw = hash(wx, r + 99) < 0.3 && (Math.floor(t * 2 + h * 1000) % 5 === 0);
          put(wx, r, tw ? '+' : (h < 0.004 ? '*' : '.'), h < 0.008 ? N : D);
        }
      }
      put(wx, GROUND_ROW, '_', N);
      for (let r = GROUND_ROW + 1; r < 24; r++) {
        const h = hash(wx, r + 50);
        if (h < 0.06) put(wx, r, h < 0.02 ? ',' : h < 0.04 ? '.' : '`', D);
      }
    }
    // ---- the card ----
    if (cam < 80) {
      const { ch, at } = this.bg;
      const tr = this.card.trees;
      // keep the tree blinking like blinkit(): an "off" frame now and then
      const k = Math.floor(t * FPS + 1e-6);
      const off = (k % 3 === 2) ? tr.off[Math.floor(k / 3) % 5] : null;
      for (let i = 0; i < 80 * 24; i++) {
        const wx = i % 80, r = (i / 80) | 0;
        const x = wx - cam;
        if (x < 0) continue;
        let c = ch[i], a = at[i];
        if (off && r >= off.y && r < off.y + off.h && wx >= off.x && wx < off.x + off.w) {
          const j = (r - off.y) * off.w + (wx - off.x);
          c = off.ch[j]; a = off.at[j];
        }
        if (a & A_STANDOUT) grid.set(x, r, G(c), PH.bg, phosphor(a));
        else if (c !== ' ') grid.set(x, r, G(c), phosphor(a));
      }
    }

    // ---- the sleigh and the team ----
    const seated = santa(t);
    spr(PRE.sleighX, 17 - 5, seated.seated ? SLEIGH.santa : SLEIGH.empty, N);
    const tf = teamFrames(t);
    PRE.pairX.forEach((px, p) => spr(px + PRE.backDx, PRE.deerRow + PRE.backDy - (tf[p][1] === 2 ? 1 : 0), MIDR[tf[p][1]], N));
    PRE.pairX.forEach((px, p) => spr(px, PRE.deerRow, MIDR[tf[p][0]], N, null, true)); // front deer opaque over its 7x3 box
    // harness
    const hr = PRE.harnessRow;
    const sl = SLEIGH.santa.lines[hr - 12];
    for (let x = PRE.sleighX + sl.trimEnd().length; x < PRE.pairX[0]; x++) put(x, hr, '-', N);
    const hitched = t < T.hitch ? -1 : Math.min(PRE.rudolphX - (PRE.pairX[3] + 5), fk(t, T.hitch) + 1);
    PRE.pairX.forEach((px, p) => {
      const end = p < 3 ? PRE.pairX[p + 1] : px + 5 + hitched;
      for (let x = px + 5; x < end; x++) put(x, hr, '-', N);
    });

    // ---- Rudolph ----
    if (rd.kind === 'look') {
      const lk = this.look;
      for (let r = 0; r < LD.h; r++) {
        const legs = rd.frame >= 0 && r >= 6;
        const line = legs ? BIGR[rd.frame].lines[r].padEnd(LD.w) : lk.lines[r];
        for (let c = 0; c < LD.w; c++) put(rd.x + c, rd.y + r, line[c], legs ? N : phosphor(lk.at[r][c]));
      }
    } else if (rd.kind === 'big') {
      spr(rd.x, rd.y, BIGR[rd.frame], N);
    } else if (rd.kind === 'mid') {
      spr(rd.x, rd.y, rd.nod ? NOD : MIDR[rd.frame], N, B, t < T.stop); // opaque while crossing the card
      if (rd.nod) put(rd.x + 4, rd.y + 2, '0', B);
      if (rd.wonder) put(rd.x + 4, rd.y - 2, '!', B);
    }

    // ---- a snowy pine on the way, in front of Rudolph's path (gone from view by the end) ----
    {
      const s = ASCII_TREES[0], top = GROUND_ROW - s.lines.length;
      s.lines.forEach((L, j) => {
        const a = L.search(/\S/), b = L.trimEnd().length;
        for (let i = a; i < b; i++) { const x = 86 + i - cam; if (x >= 0 && x < 80) grid.set(x, top + j, 0); }
      });
      spr(86, top, s, N);
    }

    // ---- Santa on foot ----
    if (!seated.seated) {
      const sp = SANTA_STAND[seated.frame];
      sp.lines.forEach((L, j) => {   // he hides whatever is behind him
        const a = L.search(/\S/), b = L.trimEnd().length;
        for (let i = a; i < b; i++) { const x = seated.x + i - cam; if (x >= 0 && x < 80) grid.set(x, seated.y + j, 0); }
      });
      spr(seated.x, seated.y, sp, N);
    }

    // ---- speech bubbles ----
    const bubble = (lines, shown, left, top, tailX, tailDir) => {
      const w = Math.max(...lines.map(s => s.length)) + 2;
      put(left + 1, top, '.', N); for (let i = 0; i < w; i++) put(left + 2 + i, top, '-', N); put(left + w + 2, top, '.', N);
      lines.forEach((s, j) => {
        const r = top + 1 + j;
        for (let i = 0; i < w + 4; i++) { const x = left + i - cam; if (x >= 0 && x < 80) grid.set(x, r, 0); }
        put(left, r, '(', N); put(left + w + 3, r, ')', N);
        const n = clamp(shown - lines.slice(0, j).reduce((a, l) => a + l.length, 0), 0, s.length);
        for (let i = 0; i < n; i++) put(left + 2 + i, r, s[i], B);
      });
      const bot = top + lines.length + 1;
      put(left + 1, bot, '`', N); for (let i = 0; i < w; i++) put(left + 2 + i, bot, '-', N); put(left + w + 2, bot, "'", N);
      put(tailX, bot, '.', N);
      put(tailX + tailDir, bot + 1, tailDir > 0 ? '\\' : '/', N);
      put(tailX + 2 * tailDir, bot + 2, tailDir > 0 ? '\\' : '/', N);
    };
    if (t >= T.ask && t < T.nod) {
      bubble([ASK], Math.floor((t - T.ask) * CPS), SANTA_AT - 42, 9, SANTA_AT, 1);
    }
    if (t >= T.call1 - 0.2 && t < T.hush) {
      const shown = t < T.call1 ? 0 : t < T.call2 ? Math.min(CALL[0].length, Math.floor((t - T.call1) * CPS))
        : CALL[0].length + Math.floor((t - T.call2) * CPS);
      bubble(CALL, shown, 124, 5, 128, 1);
    }
  },

  hud: () => ({ year: 1989, spec: '80×24 terminal · 9600 bps · 1-bit', color: '#5f8', opacity: 0.85 }),
  done: t => t >= DUR,
};
