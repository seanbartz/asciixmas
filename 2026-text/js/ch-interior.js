// Chapter: the living room. Santa comes down the chimney, eats the cookies,
// drinks the egg nog, fills the stockings, wishes us all a good night and
// rises back up the chimney. Everything is a pure function of local time t.
import { era } from './era.js';
import { camera, toText, rgb, MAT } from './grid.js';
import { drawSanta } from './santa.js';

const E = era(2026);
const DUR = 45.5;

// ---------- small math ----------
const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const fract = v => v - Math.floor(v);
const h1 = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const h2 = (a, b) => {
  let n = Math.imul(a | 0, 374761393) ^ Math.imul((b | 0) + 0x5bd1e995, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)));
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const mulc = (c, l) => [c[0] * l[0], c[1] * l[1], c[2] * l[2]];
const pk = (c, k = 1) => rgb(Math.min(255, c[0] * 255 * k), Math.min(255, c[1] * 255 * k), Math.min(255, c[2] * 255 * k));

// ellipse with a tight bounding box (Raster.ellipse scans a square of the larger radius)
function ell(R, cx, cy, rx, ry, col, a = 1, rot = 0) {
  if (rot) return R.ellipse(cx, cy, rx, ry, col, a, rot);
  const k = Math.min(rx, ry), irx = 1 / rx, iry = 1 / ry;
  R.shape(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => (Math.hypot((x - cx) * irx, (y - cy) * iry) - 1) * k, col, a);
}

// ---------- the room (world units; floor/wall line at y = 0, y grows down) ----------
const CEIL = -62;
const FP = { ox: 8, top: -12.5, side: -11, sx: 13, shelfTop: -16.7, shelfBot: -15.3, mx: 15.5 };
const openTop = x => FP.side + (FP.top - FP.side) * Math.sqrt(Math.max(0, 1 - (x / FP.ox) ** 2));
const inOpening = (x, y) => Math.abs(x) < FP.ox && y > openTop(x) && y < 0;
const STOCK = [-10.5, -3.5, 3.5, 10.5];
const HOOK_Y = FP.shelfBot;
const TABLE = { x: -25.5, top: -8.2, rx: 4.6 };
const PLATE = { x: -25.3, y: -8.45, rx: 2.95 };
const GLASS = { x: -21.65, y: -8.35 };
const CANDLE = { x: -28.9, y: -8.7 };   // a candle at the back of the table, so you can see what's on it
const WIN = { x0: -35.5, x1: -21.5, y0: -31, y1: -12.5 };
const TREE = { x: 29, base: -0.4, h: 28.5 };
const RUG = { x: 0, y: 6.8, rx: 23, ry: 4.6 };
const S0 = 0.85;

// ---------- timeline ----------
const T = {
  soot: 2.0, slide: 3.2, land: 4.5, out0: 5.3, out1: 6.6, brush1: 8.2, table: 10.0, cookie: 1.8,
  nog: 17.2, mmm: 20.5, turn: 22.1, stock: 22.5, stockDur: 2.0, center: 30.5, speech: 31.9,
  ho: 37.3, nose: 39.9, back: 41.5, rise: 42.5, gone: 43.6,
};
const SANTA_TABLE_X = -16.7;
const NOG_K = 1.375;   // the egg nog beat is written for 2.4 s; it plays this much slower
const standX = k => STOCK[k] - 6.2;
const HO_T = [37.45, 38.1, 38.75];
const WORDS = [[32.15, 32.45, 32.9, 33.2], [34.1, 34.4, 34.65, 34.85, 35.15, 35.55]];
const fillTime = k => T.stock + k * T.stockDur + 1.12;

// ---------- lighting ----------
const AMB = [0.19, 0.155, 0.165];
let LS = [];
function flick(t) {
  return 0.86 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.1 + 1.3) + 0.04 * Math.sin(t * 23.7 + 0.4) + 0.04 * (vnoise(t * 6, 3.3) - 0.5);
}
function fireBoost(t) { return 1 + 0.9 * bump(t, T.rise + 0.1, T.gone + 1.3) - 0.25 * bump(t, T.land - 0.1, T.out0 + 0.4); }
function setupLights(t) {
  const f = flick(t) * fireBoost(t);
  const tw = 0.9 + 0.1 * Math.sin(t * 2.1);
  LS = [
    { x: 0, y: -2.5, ir2: 1 / 170, c: [1.3 * f, 0.62 * f, 0.24 * f] },
    { x: TREE.x, y: -12, ir2: 1 / 110, c: [0.55 * tw, 0.43 * tw, 0.3 * tw] },
    { x: (WIN.x0 + WIN.x1) / 2, y: -22, ir2: 1 / 70, c: [0.1, 0.15, 0.3] },
    { x: -12.5, y: -20.5, ir2: 1 / 20, c: [0.35, 0.22, 0.1] },
    { x: 12.5, y: -20.5, ir2: 1 / 20, c: [0.35, 0.22, 0.1] },
    { x: CANDLE.x, y: CANDLE.y - 4, ir2: 1 / 16, c: [0.55 * tw, 0.36 * tw, 0.15 * tw] },
  ];
}
// light buffer: one sample per character cell (2x4 raster px); the cell is the
// unit of color anyway, so per-pixel lighting would be wasted work
let LR = new Float32Array(0), LG = LR, LB = LR, LGW = 0;
function buildLight(R) {
  const { w, h, x0, y0, ux, uy } = R;
  const gw = (w + 1) >> 1, gh = (h + 3) >> 2, n = gw * gh;
  if (LR.length !== n) { LR = new Float32Array(n); LG = new Float32Array(n); LB = new Float32Array(n); }
  LGW = gw;
  const nL = LS.length;
  for (let j = 0; j < gh; j++) {
    const wy = y0 + (j * 4 + 2) * uy;
    for (let i = 0; i < gw; i++) {
      const wx = x0 + (i * 2 + 1) * ux;
      let r = AMB[0], g = AMB[1], b = AMB[2];
      for (let k = 0; k < nL; k++) {
        const L = LS[k], dx = wx - L.x, dy = wy - L.y, f = 1 / (1 + (dx * dx + dy * dy) * L.ir2);
        r += L.c[0] * f; g += L.c[1] * f; b += L.c[2] * f;
      }
      const q = j * gw + i;
      LR[q] = r; LG[q] = g; LB[q] = b;
    }
  }
}
let UNLIT = false;            // true while painting the static layer (albedo only)
const ONE = [1, 1, 1];
function lightAt(x, y) {
  if (UNLIT) return ONE;
  let r = AMB[0], g = AMB[1], b = AMB[2];
  for (const L of LS) {
    const dx = x - L.x, dy = y - L.y, f = 1 / (1 + (dx * dx + dy * dy) * L.ir2);
    r += L.c[0] * f; g += L.c[1] * f; b += L.c[2] * f;
  }
  return [r, g, b];
}

// ---------- pixel loop helper (world rect, ignores the transform) ----------
function span(R, x0, y0, x1, y1) {
  return [Math.max(0, Math.floor((x0 - R.x0) / R.ux)), Math.min(R.w - 1, Math.ceil((x1 - R.x0) / R.ux)),
    Math.max(0, Math.floor((y0 - R.y0) / R.uy)), Math.min(R.h - 1, Math.ceil((y1 - R.y0) / R.uy))];
}

// ---------- the static layer ----------
// Everything that never moves (walls, floor, rug, window, bricks, mantel, wreath, tree, presents,
// table) is painted once per camera position as UNLIT colors into ST, then re-lit every frame
// with the flickering per-cell light. ST.m marks window glass (2: emissive, not room-lit).
const ST = { key: '', r: null, g: null, b: null, m: null, mat: null };   // mat: what each pixel is made of (MAT)
function buildStatic(R) {
  const n = R.w * R.h;
  if (!ST.r || ST.r.length !== n) { ST.r = new Float32Array(n); ST.g = new Float32Array(n); ST.b = new Float32Array(n); ST.m = new Uint8Array(n); ST.mat = new Uint8Array(n); }
  ST.m.fill(0); ST.mat.fill(0);
  const sr = R.r, sg = R.g, sb = R.b, smat = R.m;
  R.r = ST.r; R.g = ST.g; R.b = ST.b; R.m = ST.mat; R.mat = 0;
  UNLIT = true;
  try {
    albedo(R, ST.r, ST.g, ST.b);
    windowSky(R);
    windowFrame(R);
    surround(R);
    wreath(R);
    mantelStatic(R);
    garlandStatic(R);
    treeStatic(R);
    presents(R);
    tableStatic(R);
  } finally {
    UNLIT = false;
    R.r = sr; R.g = sg; R.b = sb; R.m = smat; R.mat = 0;
  }
}
function composite(R, x0 = 0, x1 = R.w - 1, y0 = 0, y1 = R.h - 1, skipOpening = false) {
  const { w } = R, rr = R.r, gg = R.g, bb = R.b, ar = ST.r, ag = ST.g, ab = ST.b, m = ST.m, mt = R.m, smt = ST.mat;
  for (let py = y0; py <= y1; py++) {
    let o = py * w + x0;
    const lrow = (py >> 2) * LGW;
    const wy = R.y0 + (py + 0.5) * R.uy;
    for (let px = x0; px <= x1; px++, o++) {
      if (skipOpening && inOpening(R.x0 + (px + 0.5) * R.ux, wy)) continue;
      mt[o] = smt[o];
      if (m[o] === 2) { rr[o] = ar[o]; gg[o] = ag[o]; bb[o] = ab[o]; continue; }
      const q = lrow + (px >> 1);
      rr[o] = ar[o] * LR[q]; gg[o] = ag[o] * LG[q]; bb[o] = ab[o] * LB[q];
    }
  }
}
// unlit colors of the ceiling, walls, floor and rug (cached while the camera holds still)
function albedo(R, rr, gg, bb) {
  const { w, h, x0, y0, ux, uy } = R, ma = R.m;
  rr.fill(0); gg.fill(0); bb.fill(0);
  const pxOf = wx => Math.round((wx - x0) / ux - 0.5);
  for (let py = 0; py < h; py++) {
    const wy = y0 + (py + 0.5) * uy;
    // spans covered later by opaque things: the chimney breast/surround and the window panes
    let s0 = -1, s1 = -1, s2 = -1, s3 = -1;
    if (wy > CEIL && wy < 0) { s0 = pxOf(-(wy < FP.shelfTop ? FP.sx - 1.2 : FP.sx)) + 2; s1 = pxOf(wy < FP.shelfTop ? FP.sx - 1.2 : FP.sx) - 2; }
    if (wy > WIN.y0 + 0.1 && wy < WIN.y1 - 0.1) { s2 = pxOf(WIN.x0) + 2; s3 = pxOf(WIN.x1) - 2; }
    let o = py * w;
    for (let px = 0; px < w; px++, o++) {
      if (px === s0 && s1 > s0) { o += s1 - px; px = s1; continue; }
      if (px === s2 && s3 > s2) { o += s3 - px; px = s3; continue; }
      const wx = x0 + (px + 0.5) * ux;
      let cr, cg, cb, mm = MAT.WOOD;
      if (wy < CEIL) {
        mm = 0;
        const k = 0.75 + 0.25 * cl((wy - CEIL + 14) / 14);
        cr = 0.2 * k; cg = 0.15 * k; cb = 0.12 * k;
      } else if (wy < CEIL + 2.2) {
        const v = (wy - CEIL) / 2.2;
        const band = v < 0.25 ? 0.75 : v < 0.45 ? 0.55 : v < 0.8 ? 0.85 : 0.6;
        cr = 0.62 * band; cg = 0.52 * band; cb = 0.38 * band;
      } else if (wy < -8) {
        // wallpaper: deep green, gold pinstripes, small damask diamonds
        mm = MAT.WALL;
        const u = wx / 4.5, fu = u - Math.floor(u);
        cr = 0.085; cg = 0.2; cb = 0.13;
        if (fu < 0.05 || (fu > 0.11 && fu < 0.13)) { cr = 0.36; cg = 0.3; cb = 0.13; }
        else {
          const lx = (fu - 0.57) * 4.5, v = wy / 5.2 + 0.5 * Math.floor(u), fv = v - Math.floor(v), ly = (fv - 0.5) * 5.2;
          const d = Math.abs(lx) / 1.15 + Math.abs(ly) / 1.9;
          if (d < 1 && d > 0.62) { cr = 0.14; cg = 0.3; cb = 0.18; }
          else if (d < 0.3) { cr = 0.3; cg = 0.27; cb = 0.13; }
        }
      } else if (wy < -7.2) {
        const v = (wy + 8) / 0.8;
        const k = v < 0.3 ? 1.25 : v < 0.7 ? 1 : 0.7;
        cr = 0.48 * k; cg = 0.3 * k; cb = 0.16 * k;
      } else if (wy < -0.9) {
        const u = (wx + 100) / 9, fu = u - Math.floor(u);
        const ex = fu * 9;
        cr = 0.3; cg = 0.165; cb = 0.085;
        if (ex > 0.9 && ex < 8.1 && wy > -6.4 && wy < -1.8) {
          if (ex < 1.15 || wy < -6.15) { cr *= 0.6; cg *= 0.6; cb *= 0.6; }
          else if (ex > 7.85 || wy > -2.05) { cr *= 1.35; cg *= 1.35; cb *= 1.35; }
          else { cr = 0.26; cg = 0.14; cb = 0.072; }
        }
      } else if (wy < 0) {
        const k = wy < -0.75 ? 1.3 : 1;
        cr = 0.3 * k; cg = 0.17 * k; cb = 0.09 * k;
      } else {
        const ex = (wx - RUG.x) / RUG.rx, ey = (wy - RUG.y) / RUG.ry, q2 = ex * ex + ey * ey;
        if (Math.abs(wx) < FP.mx && wy < 1.9) {
          // hearth slab
          mm = 0;
          const j = fract((wx + 100) / 5.2);
          cr = 0.36; cg = 0.3; cb = 0.28;
          if (wy < 0.35) { cr = 0.48; cg = 0.42; cb = 0.38; }
          else if (wy > 1.55) { cr = 0.2; cg = 0.17; cb = 0.16; }
          else if (j < 0.025) { cr = 0.18; cg = 0.15; cb = 0.14; }
          const n = h2(Math.floor(wx * 3), Math.floor(wy * 4)) * 0.05; cr += n; cg += n; cb += n;
        } else if (q2 < 1) {
          mm = MAT.CLOTH;
          const q = Math.sqrt(q2);
          if (q > 0.95) { const f = 0.75 + 0.25 * Math.sin(Math.atan2(ey, ex) * 90); cr = 0.72 * f; cg = 0.62 * f; cb = 0.42 * f; }
          else if (q > 0.81) {
            cr = 0.06; cg = 0.08; cb = 0.2;
            const a = Math.atan2(ey, ex) * 14, fa = Math.abs(fract(a) - 0.5) * 2, fq = Math.abs((q - 0.88) / 0.07);
            if (fa + fq < 0.6) { cr = 0.7; cg = 0.52; cb = 0.18; }
          } else if (q > 0.77) { cr = 0.72; cg = 0.55; cb = 0.2; }
          else if (q < 0.3) {
            const a = Math.atan2(ey, ex) * 4, s = Math.abs(Math.sin(a)) * 0.3;
            if (q < 0.09) { cr = 0.75; cg = 0.58; cb = 0.2; }
            else if (q < 0.15 + s * 0.4) { cr = 0.08; cg = 0.25; cb = 0.14; }
            else if (q < 0.24 + s * 0.2) { cr = 0.7; cg = 0.52; cb = 0.18; }
            else { cr = 0.4; cg = 0.05; cb = 0.06; }
          } else {
            cr = 0.42; cg = 0.05; cb = 0.06;
            const d = Math.abs(fract(ex * 5) - 0.5) + Math.abs(fract(ey * 2.2 + 0.5 * Math.floor(ex * 5)) - 0.5);
            if (d < 0.16) { cr = 0.62; cg = 0.42; cb = 0.15; }
            else if (d < 0.26) { cr = 0.3; cg = 0.03; cb = 0.05; }
          }
          const n = (h2(Math.floor(wx * 6), Math.floor(wy * 7)) - 0.5) * 0.05; cr += n; cg += n; cb += n;
        } else {
          // wood floor in perspective, vanishing point at (0, -25)
          const d = wy + 25;
          const u = wx * 25 / (d * 2.4), bi = Math.floor(u), fu = u - bi;
          const v = 520 / d + h2(bi, 77) * 9, seg = Math.floor(v / 9), fv = v / 9 - seg;
          const k = 0.72 + 0.4 * h2(bi, seg);
          const gp = v * 0.37 + bi * 0.8 + fu * fu * 0.6, gr = 0.12 * Math.abs(gp - Math.floor(gp) - 0.5) - 0.03;
          cr = 0.4 * k + gr; cg = 0.22 * k + gr * 0.6; cb = 0.11 * k + gr * 0.3;
          if (fu < 0.045 || fv < 0.012) { cr *= 0.4; cg *= 0.4; cb *= 0.4; }
        }
      }
      rr[o] = cr; gg[o] = cg; bb[o] = cb; ma[o] = mm;
    }
  }
}

// ---------- window: night, snow, distant pines, frame, curtains ----------
const PINES = [[-33.2, -14.6, 6, 2.0], [-30.8, -15.2, 4.2, 1.4], [-24.2, -14.6, 5.2, 1.8]];
function windowSky(R) {
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b, m = ST.m, ma = R.m;
  const wcx = (WIN.x0 + WIN.x1) / 2, wcy = (WIN.y0 + WIN.y1) / 2;
  const [ax, bx, ay, by] = span(R, WIN.x0, WIN.y0, WIN.x1, WIN.y1);
  const mx = WIN.x1 - 3.6, my = WIN.y0 + 4.2;
  const GY = [];
  for (let px = ax; px <= bx; px++) { const wx = x0 + (px + 0.5) * ux; GY.push(-15.2 + 0.7 * Math.sin(wx * 0.35 + 1) + 0.3 * Math.sin(wx * 1.1)); }
  for (let py = ay; py <= by; py++) {
    const wy = y0 + (py + 0.5) * uy;
    if (wy < WIN.y0 || wy > WIN.y1) continue;
    const sky = (wy - WIN.y0) / (WIN.y1 - WIN.y0);
    for (let px = ax; px <= bx; px++) {
      const wx = x0 + (px + 0.5) * ux;
      if (wx < WIN.x0 || wx > WIN.x1) continue;
      const o = py * w + px;
      let cr = 0.02 + 0.05 * sky, cg = 0.04 + 0.08 * sky, cb = 0.12 + 0.16 * sky, mm = MAT.SKY;
      const md = Math.hypot(wx - mx, wy - my);
      if (md < 1.5) { cr = 0.95; cg = 0.93; cb = 0.8; mm = MAT.MOON; }
      else { const g = 0.25 / (1 + (md - 1.5) * (md - 1.5) * 0.5); cr += g * 0.8; cg += g * 0.85; cb += g; }
      // pines
      if (wy > -21) for (const [px0, pb, ph, pw] of PINES) {
        const f = (wy - (pb - ph)) / ph;
        if (f > 0 && f < 1 && Math.abs(wx - px0) < pw * f * (0.75 + 0.25 * Math.abs(Math.sin(f * 14)))) {
          const snow = Math.sin(f * 14) > 0.6;
          cr = snow ? 0.6 : 0.03; cg = snow ? 0.66 : 0.08; cb = snow ? 0.8 : 0.08; mm = snow ? MAT.SNOW : MAT.PINE;
        }
      }
      // snowy ground with a lit neighbour's window
      const gy = GY[px - ax];
      if (wy > gy) { const k = 0.85 - 0.15 * (wy - gy); cr = 0.55 * k; cg = 0.62 * k; cb = 0.8 * k; mm = MAT.SNOW; }
      // frost in the corners
      const fx = Math.min(wx - WIN.x0, WIN.x1 - wx), fy = Math.min(wy - WIN.y0, WIN.y1 - wy);
      const fr = cl(1.6 - Math.min(fx, fy) * 0.9) * 0.35 + cl(2.6 - Math.hypot(fx, fy)) * 0.2;
      cr += fr * 0.7; cg += fr * 0.75; cb += fr * 0.85;
      rr[o] = cr; gg[o] = cg; bb[o] = cb; ma[o] = mm;
      if (Math.abs(wx - wcx) > 0.36 && Math.abs(wy - wcy) > 0.36) m[o] = 2;
    }
  }
}
// falling snow, only on the window glass
function snow(R, t) {
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b, m = ST.m;
  const W = WIN.x1 - WIN.x0, H = WIN.y1 - WIN.y0;
  for (let i = 0; i < 46; i++) {
    const sp = 0.06 + 0.05 * h1(i + 0.7);
    const fy = WIN.y0 + fract(h1(i + 0.5) + t * sp) * H;
    const fx = WIN.x0 + fract(h1(i) + Math.sin(t * 0.7 + i) * 0.03 + t * 0.012) * W;
    const r = 0.14 + 0.16 * h1(i + 0.3);
    const [ax, bx, ay, by] = span(R, fx - r, fy - r, fx + r, fy + r);
    for (let py = ay; py <= by; py++) {
      const dy = y0 + (py + 0.5) * uy - fy;
      for (let px = ax; px <= bx; px++) {
        const o = py * w + px;
        if (m[o] !== 2) continue;
        const dx = x0 + (px + 0.5) * ux - fx;
        const a = cl(0.5 - (Math.sqrt(dx * dx + dy * dy) - r) / ux) * 0.9;
        if (a <= 0) continue;
        rr[o] += (0.85 - rr[o]) * a; gg[o] += (0.9 - gg[o]) * a; bb[o] += (1.0 - bb[o]) * a;
      }
    }
  }
}
function windowFrame(R) {
  const W = WIN.x1 - WIN.x0, H = WIN.y1 - WIN.y0;
  // frame and muntins
  const L = lightAt(-28.5, -20);
  const fc = mulc([0.85, 0.8, 0.72], L), fcd = mulc([0.55, 0.5, 0.45], L);
  const cx = (WIN.x0 + WIN.x1) / 2, cy = (WIN.y0 + WIN.y1) / 2;
  R.rect(WIN.x0 - 0.9, WIN.y0 - 0.9, W + 1.8, 0.9, fc);
  R.rect(WIN.x0 - 0.9, WIN.y0, 0.9, H, fc);
  R.rect(WIN.x1, WIN.y0, 0.9, H, fcd);
  R.rect(cx - 0.3, WIN.y0, 0.6, H, fc);
  R.rect(WIN.x0, cy - 0.3, W, 0.6, fc);
  R.rect(WIN.x0 - 1.6, WIN.y1, W + 3.2, 1.0, fc, 1, 0.2);
  R.rect(WIN.x0 - 1.2, WIN.y1 + 1.0, W + 2.4, 0.5, fcd);
  curtains(R);
}
function curtains(R) {
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b, m = ST.m, ma = R.m;
  const top = WIN.y0 - 3.2, bot = -9.5, tie = -19.5;
  const L = lightAt(-28.5, -20);
  for (const side of [-1, 1]) {
    const edge = side < 0 ? WIN.x0 - 2.3 : WIN.x1 + 2.3; // outer edge
    const [ax, bx, ay, by] = span(R, edge - 7, top, edge + 7, bot);
    for (let py = ay; py <= by; py++) {
      const wy = y0 + (py + 0.5) * uy;
      if (wy < top || wy > bot) continue;
      // width of the drape (from the outer edge inward)
      const v = wy < tie ? (wy - top) / (tie - top) : 1 + (wy - tie) / (bot - tie);
      const wd = v < 1 ? lerp(5.6, 2.0, v * v) : lerp(2.0, 4.2, Math.sqrt(v - 1));
      for (let px = ax; px <= bx; px++) {
        const wx = x0 + (px + 0.5) * ux;
        const d = (wx - edge) * -side; // distance inward
        if (d < -0.6 || d > wd) continue;
        const o = py * w + px;
        const fold = 0.65 + 0.35 * Math.cos((d / wd) * 9 + (v > 1 ? 0 : 0.5));
        let cr = 0.5 * fold, cg = 0.05 * fold, cb = 0.08 * fold;
        if (Math.abs(wy - tie) < 0.45 && d < wd) { cr = 0.95; cg = 0.72; cb = 0.25; }
        rr[o] = cr * L[0]; gg[o] = cg * L[1]; bb[o] = cb * L[2];
        m[o] = 0; ma[o] = MAT.CLOTH;
      }
    }
  }
  // rod & valance
  R.capsule(WIN.x0 - 4.5, top - 0.3, WIN.x1 + 4.5, top - 0.3, 0.55, mulc([1, 0.8, 0.35], L));
  R.circle(WIN.x0 - 4.7, top - 0.3, 0.55, mulc([1, 0.8, 0.35], L));
  R.circle(WIN.x1 + 4.7, top - 0.3, 0.55, mulc([1, 0.8, 0.35], L));
  for (let i = 0; i < 5; i++) {
    const cx = WIN.x0 - 1.5 + i * (WIN.x1 - WIN.x0 + 3) / 4;
    ell(R, cx, top + 0.4, 2.3, 1.3, mulc([0.5, 0.05, 0.08], L));
  }
  R.rect(WIN.x0 - 3.5, top - 0.2, WIN.x1 - WIN.x0 + 7, 0.9, mulc([0.52, 0.06, 0.09], L));
  R.capsule(WIN.x0 - 3.5, top + 0.7, WIN.x1 + 3.5, top + 0.7, 0.3, mulc([0.9, 0.7, 0.25], L));
}

// ---------- fireplace ----------
function brick(wx, wy, rowH, bw, out) {
  const row = Math.floor(wy / rowH), off = (row & 1) * bw * 0.5;
  const u = (wx + off + 200) / bw, col = Math.floor(u);
  const fu = (u - col) * bw, fv = (wy / rowH - row) * rowH;
  const n = h2(row, col);
  if (fu < 0.16 || fv < 0.16) { out[0] = 0.42; out[1] = 0.38; out[2] = 0.34; return 0; }
  const k = 0.72 + 0.5 * n;
  out[0] = 0.5 * k; out[1] = 0.17 * k + 0.03 * n; out[2] = 0.1 * k;
  if (fv < 0.32) { out[0] *= 1.2; out[1] *= 1.2; out[2] *= 1.2; }
  return 1;
}
const BRK = [0, 0, 0];
function firebox(R, t) {
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b, ma = R.m;
  const [ax, bx, ay, by] = span(R, -FP.ox, FP.top, FP.ox, 0);
  const f = flick(t) * fireBoost(t);
  for (let py = ay; py <= by; py++) {
    const wy = y0 + (py + 0.5) * uy;
    for (let px = ax; px <= bx; px++) {
      const wx = x0 + (px + 0.5) * ux;
      if (!inOpening(wx, wy)) continue;
      const o = py * w + px;
      const ax_ = Math.abs(wx);
      const backW = 5.6, floorY = -2.0;
      // side walls slant from the opening edge (8) to the back wall (5.6)
      const sideEdge = lerp(FP.ox, backW, cl((wy - FP.top) / 14 + 0.5));
      let cr, cg, cb;
      if (wy > floorY + (ax_ > backW ? (ax_ - backW) * 0.8 : 0)) { cr = 0.1; cg = 0.08; cb = 0.07; }
      else if (ax_ < backW) { brick(wx, wy, 0.9, 2.4, BRK); cr = BRK[0] * 0.45; cg = BRK[1] * 0.4; cb = BRK[2] * 0.4; }
      else { brick(wy * 1.3, wx * 0.8, 0.9, 2.0, BRK); const k = 0.28; cr = BRK[0] * k; cg = BRK[1] * k; cb = BRK[2] * k; }
      void sideEdge;
      // soot toward the flue
      const sootK = cl((wy + 4) / 7 + 1);
      const up = cl((-wy - 6) / 6.5);
      cr *= sootK * (1 - up * 0.85); cg *= sootK * (1 - up * 0.85); cb *= sootK * (1 - up * 0.85);
      const dx = wx, dy = wy + 1.2;
      const lf = 2.6 * f / (1 + (dx * dx * 0.08 + dy * dy * 0.16));
      rr[o] = cr * (0.25 + lf * 1.1); gg[o] = cg * (0.25 + lf * 0.55); bb[o] = cb * (0.25 + lf * 0.25);
      ma[o] = wy > floorY ? 0 : MAT.BRICK;
    }
  }
  fire(R, t);
}
function fire(R, t) {
  const f = flick(t), boost = fireBoost(t);
  const iron = [0.06, 0.05, 0.05];
  // grate
  R.capsule(-5.2, -0.5, 5.2, -0.5, 0.4, iron);
  for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) R.capsule(x, -0.4, x - 0.2, -2.0, 0.35, iron);
  // logs
  R.capsule(-4.6, -1.5, 3.6, -1.9, 1.7, [0.16, 0.08, 0.04]);
  R.capsule(-2.8, -2.6, 4.6, -1.4, 1.5, [0.2, 0.1, 0.05]);
  R.circle(3.6, -1.9, 0.85, [0.45, 0.25, 0.12]);
  R.circle(-2.8, -2.6, 0.75, [0.45, 0.25, 0.12]);
  // embers and low flames (additive, per pixel)
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b, ma = R.m;
  const [ax, bx, ay, by] = span(R, -5.6, -2.2 - 4.6 * boost, 5.6, -0.8);
  const tongues = [[-3.0, 2.4, 1.1], [-0.6, 3.4, 1.3], [1.8, 2.8, 1.1], [3.9, 1.9, 0.9]];
  for (let py = ay; py <= by; py++) {
    const wy = y0 + (py + 0.5) * uy;
    for (let px = ax; px <= bx; px++) {
      const wx = x0 + (px + 0.5) * ux;
      const o = py * w + px;
      let I = 0;
      // glowing coal bed / cracks in the logs
      if (wy > -3.3 && wy < -0.9) {
        const n = vnoise(wx * 1.7, wy * 3.2 + t * 0.35), n2 = vnoise(wx * 3.1 + 7, wy * 5 - t * 0.6);
        const bed = cl(1 - Math.abs(wy + 1.6) / 1.4) * cl(1 - Math.abs(wx) / 5.4);
        I += bed * Math.pow(n * 0.6 + n2 * 0.5, 3) * 1.6 * f;
      }
      // flames
      const yy = -2.2 - wy;
      if (yy > -0.4) {
        const dist = (vnoise(wx * 0.9, wy * 0.8 + t * 3.1) - 0.5) * 1.3;
        for (const [tx, th, tw] of tongues) {
          const hh = th * (0.75 + 0.35 * Math.sin(t * 5 + tx * 3) + 0.25 * vnoise(tx, t * 2)) * boost;
          if (yy > hh) continue;
          const k = 1 - yy / hh;
          const wd = tw * Math.pow(k, 0.7);
          const d = Math.abs(wx - tx - dist * (1 - k)) / (wd + 1e-3);
          if (d < 1) I += (1 - d) * k * 1.4;
        }
      }
      if (I <= 0.01) continue;
      rr[o] += Math.min(I, 2) * 1.5; gg[o] += I * I * 0.55; bb[o] += I * I * I * 0.12;
      if (I > 0.3) ma[o] = MAT.FIRE;
    }
  }
  // sparks drifting up
  for (let i = 0; i < 14; i++) {
    const per = 1.8 + h1(i) * 1.6, age = fract(t / per + h1(i + 0.4)) * per;
    const x = (h1(i + 0.9) - 0.5) * 7 + Math.sin(age * 3 + i) * 0.6, y = -2.2 - age * (3 + 2 * h1(i + 2));
    if (y < FP.top + 0.5) continue;
    const a = cl(1 - age / per) * (0.6 + 0.4 * Math.sin(t * 20 + i));
    R.circle(x, y, 0.13, [1.5, 0.7, 0.2], a);
  }
  R.glow(0, -1.8, 2.6, [1.0, 0.45, 0.12], 0.5 * f * boost);
}
function surround(R) {
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b, ma = R.m;
  const [ax, bx, ay, by] = span(R, -FP.sx, CEIL, FP.sx, 0);
  for (let py = ay; py <= by; py++) {
    const wy = y0 + (py + 0.5) * uy;
    if (wy < CEIL || wy > 0) continue;
    const breast = wy < FP.shelfTop;
    const half = breast ? FP.sx - 1.2 : FP.sx;
    for (let px = ax; px <= bx; px++) {
      const wx = x0 + (px + 0.5) * ux;
      if (Math.abs(wx) > half) continue;
      if (inOpening(wx, wy)) continue;
      const o = py * w + px;
      // arch of soldier bricks around the opening
      const ex = wx / (FP.ox + 1.3), ey = (wy + 0) / (-FP.top - 0 + 1.3);
      const inArch = !breast && Math.abs(wx) < FP.ox + 1.3 && wy > openTop(wx * FP.ox / (FP.ox + 1.3)) - 1.3 && wy < 0;
      if (inArch && wy < FP.side + 0.5) {
        const a = Math.atan2(-wy + 0.0001, wx) * 9;
        const fa = fract(a);
        if (fa < 0.1) { BRK[0] = 0.4; BRK[1] = 0.36; BRK[2] = 0.32; }
        else { const k = 0.65 + 0.4 * h1(Math.floor(a)); BRK[0] = 0.42 * k; BRK[1] = 0.13 * k; BRK[2] = 0.08 * k; }
      } else if (inArch && Math.abs(wx) > FP.ox) {
        brick(wy, wx, 1.0, 2.2, BRK); BRK[0] *= 0.85; BRK[1] *= 0.85; BRK[2] *= 0.85;
      } else brick(wx, wy, 1.1, 2.7, BRK);
      void ex; void ey;
      const lr = 1, lg = 1, lb = 1;
      // edge shading of the chimney breast
      const edge = cl((half - Math.abs(wx)) / 1.2);
      const k = 0.6 + 0.4 * edge;
      rr[o] = BRK[0] * lr * k; gg[o] = BRK[1] * lg * k; bb[o] = BRK[2] * lb * k; ma[o] = MAT.BRICK;
    }
  }
}
function mantelStatic(R) {
  const L = lightAt(0, -16);
  const wood = mulc([0.34, 0.17, 0.08], L), woodL = mulc([0.6, 0.34, 0.16], L), woodD = mulc([0.2, 0.1, 0.05], L);
  R.mat = MAT.WOOD;
  R.rect(-FP.mx, FP.shelfTop, FP.mx * 2, FP.shelfBot - FP.shelfTop, wood, 1, 0.2);
  R.rect(-FP.mx, FP.shelfTop, FP.mx * 2, 0.35, woodL);
  R.rect(-FP.mx + 1.2, FP.shelfBot, FP.mx * 2 - 2.4, 0.7, woodD);
  for (const s of [-1, 1]) {
    R.rect(s * 13.5 - 0.8, FP.shelfBot, 1.6, 2.2, wood, 1, 0.3);
    R.rect(s * 13.5 - 0.8, FP.shelfBot + 0.6, 1.6, 0.3, woodD);
  }
  R.mat = 0;
  // candles
  for (const s of [-1, 1]) {
    const cx = s * 12.6, base = FP.shelfTop;
    R.rect(cx - 1.2, base - 0.5, 2.4, 0.5, mulc([0.9, 0.7, 0.3], L), 1, 0.2);
    R.rect(cx - 0.5, base - 3.8, 1.0, 3.4, mulc([0.95, 0.92, 0.82], L), 1, 0.15);
  }
}
function candleFlames(R, t) {
  for (const s of [-1, 1]) {
    const cx = s * 12.6, base = FP.shelfTop;
    const fl = 0.85 + 0.15 * Math.sin(t * 11 + s * 2) + 0.08 * Math.sin(t * 23 + s);
    const sway = Math.sin(t * 3.3 + s) * 0.08;
    ell(R, cx + sway, base - 4.45, 0.32, 0.65 * fl, [1.6, 1.1, 0.5]);
    ell(R, cx + sway, base - 4.3, 0.16, 0.3, [2, 1.8, 1.4]);
    R.glow(cx, base - 4.4, 1.3, [1.0, 0.6, 0.25], 0.55 * fl);
  }
}
// swag points between the stocking hooks
const GPTS = (() => {
  const pts = [], xs = [-FP.mx - 0.3, ...STOCK, FP.mx + 0.3];
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j < 12; j++) { const u = j / 12; pts.push([lerp(xs[i], xs[i + 1], u), FP.shelfTop + 0.3 + Math.sin(Math.PI * u) * 1.7]); }
  pts.push([xs[xs.length - 1], FP.shelfTop + 0.3]);
  return pts;
})();
function garlandStatic(R) {
  const L = lightAt(0, -16);
  const g1 = mulc([0.08, 0.3, 0.12], L), g2 = mulc([0.05, 0.2, 0.08], L), g3 = mulc([0.15, 0.42, 0.18], L);
  const pts = GPTS;
  R.mat = MAT.PINE;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    R.circle(x, y, 0.85, i % 2 ? g1 : g2);
  }
  for (let i = 0; i < pts.length; i += 2) {
    const [x, y] = pts[i];
    R.circle(x + 0.3, y - 0.35, 0.4, g3);
  }
  R.mat = 0;
  for (const x of STOCK) R.rect(x - 0.25, HOOK_Y - 0.2, 0.5, 0.9, mulc([1, 0.8, 0.35], L), 1, 0.15);
}
function garlandLights(R, t) {
  const pts = GPTS;
  const cols = [[1.2, 0.25, 0.2], [1.2, 0.9, 0.3], [0.4, 0.7, 1.3], [1.1, 0.4, 0.9], [0.4, 1.2, 0.5]];
  for (let i = 1; i < pts.length; i += 3) {
    const [x, y] = pts[i];
    const c = cols[i % 5], tw = 0.45 + 0.55 * Math.max(0, Math.sin(t * (1.3 + h1(i) * 1.7) + i * 2.1));
    R.circle(x, y + 0.35, 0.28, [c[0] * (0.5 + tw), c[1] * (0.5 + tw), c[2] * (0.5 + tw)]);
    R.glow(x, y + 0.35, 0.7, c, 0.25 * tw);
  }
}
function wreath(R) {
  const cx = 0, cy = -29.5, rad = 4.3;
  const L = lightAt(cx, cy);
  R.mat = MAT.PINE;
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2, rr = rad + (h1(i) - 0.5) * 0.6;
    R.circle(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.25, mulc(i % 2 ? [0.07, 0.28, 0.11] : [0.05, 0.2, 0.08], L));
  }
  for (let i = 0; i < 34; i += 2) {
    const a = (i + 0.5) / 34 * Math.PI * 2;
    R.circle(cx + Math.cos(a) * (rad + 0.6), cy + Math.sin(a) * (rad - 0.2), 0.5, mulc([0.16, 0.45, 0.2], L));
  }
  R.mat = 0;
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + 0.3;
    R.circle(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 0.42, mulc([1.0, 0.1, 0.12], L));
    R.circle(cx + Math.cos(a) * rad - 0.12, cy + Math.sin(a) * rad - 0.12, 0.13, mulc([1, 0.8, 0.8], L));
  }
  // bow
  const red = mulc([0.85, 0.06, 0.08], L);
  ell(R, cx - 1.4, cy + rad - 0.3, 1.5, 0.9, red, 1, 0.3);
  ell(R, cx + 1.4, cy + rad - 0.3, 1.5, 0.9, red, 1, -0.3);
  R.capsule(cx - 0.4, cy + rad, cx - 1.4, cy + rad + 2.6, 0.7, red);
  R.capsule(cx + 0.4, cy + rad, cx + 1.4, cy + rad + 2.6, 0.7, red);
  R.circle(cx, cy + rad - 0.3, 0.6, mulc([1, 0.2, 0.2], L));
}

// ---------- stockings ----------
const STOCKING_STYLE = [
  { base: [0.8, 0.06, 0.08], alt: [0.95, 0.92, 0.88], pat: 'stripes' },
  { base: [0.08, 0.42, 0.18], alt: [0.85, 0.12, 0.12], pat: 'argyle' },
  { base: [0.92, 0.88, 0.8], alt: [0.75, 0.08, 0.1], pat: 'fairisle' },
  { base: [0.08, 0.14, 0.42], alt: [1.0, 0.8, 0.3], pat: 'stars' },
];
function stockingFill(k, t) { return ss(fillTime(k) - 0.08, fillTime(k) + 0.18, t); }
function stockings(R, t) {
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b;
  for (let k = 0; k < 4; k++) {
    const sx = STOCK[k], sy = HOOK_Y + 0.3;
    const full = stockingFill(k, t), dt = t - fillTime(k);
    const dr = t - T.rise - 0.15 - k * 0.04;
    const ang = (dt > 0 ? 0.14 * Math.exp(-2.5 * dt) * Math.sin(dt * 9) : 0) + (dr > 0 ? 0.2 * Math.exp(-1.8 * dr) * Math.sin(dr * 8 + k) : 0);
    const L = lightAt(sx, sy + 4);
    const st = STOCKING_STYLE[k];
    const hw = 1.55 + 0.35 * full;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    // gift peeking out (drawn first, behind the cuff)
    if (full > 0.01) {
      R.push(); R.translate(sx, sy); R.rotate(ang);
      R.translate(0, (1 - full) * 2.5);
      peekGift(R, k, L, t);
      R.pop();
    }
    const [ax, bx, ay, by] = span(R, sx - 3.1, sy + 1.2, sx + 5.0, sy + 9.4);
    for (let py = ay; py <= by; py++) {
      const wy = y0 + (py + 0.5) * uy;
      for (let px = ax; px <= bx; px++) {
        const wx = x0 + (px + 0.5) * ux;
        // to stocking-local coords (rotate about the hook)
        const dx = wx - sx, dy = wy - sy;
        const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
        if (ly < 1.6 || ly > 8.8) continue;
        const bulge = hw + full * 0.25 * Math.sin(ly * 1.3 + k);
        let d = Math.max(Math.abs(lx) - bulge, 1.6 - ly);
        if (ly > 5.4) {
          // the foot: capsule from (0, 6.4) to (2.1, 6.9)
          const ax2 = lx, ay2 = ly - 6.4, ex = 2.1, ey = 0.5, l2 = ex * ex + ey * ey;
          let u = (ax2 * ex + ay2 * ey) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
          const df = Math.hypot(ax2 - ex * u, ay2 - ey * u) - (bulge - 0.05);
          d = ly < 6.4 ? Math.min(d, df) : df;
        }
        const cov = cl(0.5 - d / ux);
        if (cov <= 0) continue;
        let c = st.base;
        if (st.pat === 'stripes') { if (fract(ly / 1.3) < 0.45) c = st.alt; }
        else if (st.pat === 'argyle') {
          const q = Math.abs(fract(lx / 2.6 + 0.5) - 0.5) * 2 + Math.abs(fract(ly / 2.2) - 0.5) * 2;
          if (q < 0.55) c = st.alt;
          else if (Math.abs(q - 1.0) < 0.08) c = [0.95, 0.9, 0.7];
        } else if (st.pat === 'fairisle') {
          if (ly > 3.2 && ly < 4.6) { const q = Math.abs(fract(lx / 1.1) - 0.5) + Math.abs(ly - 3.9) * 0.55; if (q < 0.33) c = st.alt; else c = [0.1, 0.35, 0.16]; }
          else if (Math.abs(ly - 2.9) < 0.15 || Math.abs(ly - 4.9) < 0.15) c = st.alt;
          else if (ly > 6.3 && lx > 1.6) c = st.alt;
          else if (ly > 5.6) { if (h2(Math.floor(lx * 2.2), Math.floor(ly * 2.2)) > 0.8) c = st.alt; }
        } else if (st.pat === 'stars') {
          const gx = lx / 1.5, gy = ly / 1.5 + 0.5 * Math.floor(gx);
          const q = Math.hypot(fract(gx) - 0.5, fract(gy) - 0.5);
          if (q < 0.17) c = st.alt;
          if (ly > 6.6 && lx > 1.4) c = [0.85, 0.1, 0.12];
        }
        // knit texture + roundness
        const shade = 0.85 + 0.12 * Math.sin(lx * 9) * Math.sin(ly * 6) - 0.25 * (Math.abs(lx) / (bulge + 2)) ** 2 + (lx < -0.4 ? 0.1 : 0);
        const o = py * w + px;
        const a = cov;
        rr[o] += (c[0] * shade * L[0] - rr[o]) * a; gg[o] += (c[1] * shade * L[1] - gg[o]) * a; bb[o] += (c[2] * shade * L[2] - bb[o]) * a;
      }
    }
    // fur cuff
    R.push(); R.translate(sx, sy); R.rotate(ang);
    const fur = mulc([0.97, 0.95, 0.92], L), furD = mulc([0.75, 0.73, 0.75], L);
    R.rect(-hw - 0.35, -0.2, hw * 2 + 0.7, 2.1, fur, 1, 0.55);
    for (let i = 0; i < 5; i++) R.circle(-hw + 0.2 + i * (hw * 2 - 0.4) / 4, 1.85, 0.35, fur);
    R.capsule(-hw, 1.5, hw, 1.5, 0.3, furD, 0.4);
    R.pop();
  }
}
function peekGift(R, k, L, t) {
  // drawn in stocking-local coords: top of the stocking at y = 0
  const m = c => mulc(c, L);
  if (k === 0) { // candy cane
    const pts = [[0.6, 3], [0.6, -1.6], [0.2, -2.6], [-0.6, -2.9], [-1.4, -2.5], [-1.6, -1.8]];
    for (let i = 0; i + 1 < pts.length; i++) {
      R.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0.75, m(i % 2 ? [1, 1, 1] : [0.9, 0.08, 0.1]));
    }
    for (let y = 2.5; y > -1.5; y -= 0.9) R.capsule(0.6, y, 0.6, y - 0.4, 0.75, m([0.9, 0.08, 0.1]));
  } else if (k === 1) { // teddy bear
    const br = m([0.6, 0.38, 0.2]), brL = m([0.85, 0.65, 0.45]);
    R.circle(-1.15, -2.7, 0.62, br); R.circle(1.15, -2.7, 0.62, br);
    R.circle(-1.15, -2.7, 0.3, brL); R.circle(1.15, -2.7, 0.3, brL);
    R.circle(0, -1.6, 1.55, br);
    ell(R, 0, -1.05, 0.75, 0.55, brL);
    R.circle(0, -1.3, 0.22, m([0.1, 0.06, 0.05]));
    R.circle(-0.55, -2.0, 0.17, m([0.1, 0.06, 0.05])); R.circle(0.55, -2.0, 0.17, m([0.1, 0.06, 0.05]));
    R.capsule(-0.9, 0.2, 0.9, 0.2, 0.55, m([0.85, 0.1, 0.12]));
  } else if (k === 2) { // toy drum with sticks
    R.capsule(-1.3, -0.5, -2.2, -3.6, 0.3, m([0.95, 0.85, 0.6]));
    R.circle(-2.25, -3.75, 0.32, m([0.95, 0.4, 0.4]));
    R.rect(-1.5, -1.9, 3.0, 2.2, m([0.12, 0.25, 0.75]), 1, 0.2);
    for (let i = 0; i < 4; i++) R.capsule(-1.4 + i * 0.95, -1.7, -0.95 + i * 0.95, 0.1, 0.22, m([1, 0.85, 0.35]));
    ell(R, 0, -1.9, 1.5, 0.4, m([0.95, 0.92, 0.85]));
    R.capsule(1.2, -1.0, 2.3, -3.3, 0.3, m([0.95, 0.85, 0.6]));
    R.circle(2.35, -3.45, 0.32, m([0.95, 0.4, 0.4]));
  } else { // wrapped gift with a big bow
    R.rect(-1.5, -2.2, 3.0, 2.5, m([0.85, 0.08, 0.12]), 1, 0.15);
    R.rect(-0.25, -2.2, 0.5, 2.5, m([1, 0.82, 0.3]));
    ell(R, -0.7, -2.55, 0.75, 0.45, m([1, 0.82, 0.3]), 1, 0.4);
    ell(R, 0.7, -2.55, 0.75, 0.45, m([1, 0.82, 0.3]), 1, -0.4);
    R.circle(0, -2.45, 0.3, m([1, 0.9, 0.5]));
  }
}
const GIFT_HOLD = [
  (R, hx, hy) => { for (let i = 0; i < 5; i++) R.capsule(hx + 0.3, hy + 0.6 - i * 0.8, hx + 0.3, hy - 0.2 - i * 0.8, 0.6, i % 2 ? [1, 1, 1] : [0.9, 0.08, 0.1]); R.polyline([[hx + 0.3, hy - 3.4], [hx + 0.9, hy - 4.0], [hx + 1.5, hy - 3.6]], 0.6, [0.9, 0.08, 0.1]); },
  (R, hx, hy) => { R.circle(hx + 0.2, hy - 1.6, 1.4, [0.6, 0.38, 0.2]); R.circle(hx - 0.8, hy - 2.8, 0.55, [0.6, 0.38, 0.2]); R.circle(hx + 1.2, hy - 2.8, 0.55, [0.6, 0.38, 0.2]); ell(R, hx + 0.2, hy - 1.1, 0.65, 0.5, [0.85, 0.65, 0.45]); R.circle(hx + 0.2, hy - 1.3, 0.2, [0.1, 0.06, 0.05]); },
  (R, hx, hy) => { R.rect(hx - 1.3, hy - 2.2, 2.6, 2.0, [0.12, 0.25, 0.75], 1, 0.2); ell(R, hx, hy - 2.2, 1.3, 0.35, [0.95, 0.92, 0.85]); for (let i = 0; i < 3; i++) R.capsule(hx - 1.1 + i * 0.95, hy - 2.0, hx - 0.65 + i * 0.95, hy - 0.4, 0.2, [1, 0.85, 0.35]); },
  (R, hx, hy) => { R.rect(hx - 1.3, hy - 2.4, 2.6, 2.3, [0.85, 0.08, 0.12], 1, 0.15); R.rect(hx - 0.22, hy - 2.4, 0.44, 2.3, [1, 0.82, 0.3]); ell(R, hx - 0.6, hy - 2.7, 0.65, 0.4, [1, 0.82, 0.3], 1, 0.4); ell(R, hx + 0.6, hy - 2.7, 0.65, 0.4, [1, 0.82, 0.3], 1, -0.4); },
];

// ---------- the tree ----------
const TREE_TIERS = [0, 1, 2, 3].map(k => {
  const yb = TREE.base - 1.4 - k * 6.6, yt = yb - 10.5;
  return { yb, yt, wb: 10.2 - k * 2.25 };
});
const TREE_TOP = TREE_TIERS[3].yt;
function treeHalfWidth(wy) {
  // returns [half width, tier-local fraction] for the topmost tier containing wy
  for (let k = 3; k >= 0; k--) {
    const T_ = TREE_TIERS[k];
    if (wy >= T_.yt && wy <= T_.yb + 1.0) return [T_, (wy - T_.yt) / (T_.yb - T_.yt)];
  }
  return null;
}
function treeStatic(R) {
  const { w, x0, y0, ux, uy } = R, rr = R.r, gg = R.g, bb = R.b, ma = R.m;
  const cx = TREE.x;
  // trunk & stand
  const Lb = lightAt(cx, -1);
  R.rect(cx - 0.9, TREE.base - 2.5, 1.8, 2.6, mulc([0.3, 0.17, 0.08], Lb));
  R.rect(cx - 2.6, TREE.base - 0.2, 5.2, 1.3, mulc([0.7, 0.08, 0.1], Lb), 1, 0.3);
  ell(R, cx, TREE.base + 1.4, 8.5, 1.2, mulc([0.9, 0.88, 0.85], Lb));
  ell(R, cx, TREE.base + 1.4, 6.5, 0.8, mulc([0.75, 0.08, 0.1], Lb));
  const [ax, bx, ay, by] = span(R, cx - 11, TREE_TOP - 0.5, cx + 11, TREE.base + 0.5);
  for (let py = ay; py <= by; py++) {
    const wy = y0 + (py + 0.5) * uy;
    const tiers = [];
    for (let k = 3; k >= 0; k--) { const T_ = TREE_TIERS[k]; if (wy >= T_.yt && wy <= T_.yb + 1.0) tiers.push(T_); }
    if (!tiers.length) continue;
    const L = lightAt(cx, wy);
    for (let px = ax; px <= bx; px++) {
      const wx = x0 + (px + 0.5) * ux, dx = wx - cx;
      let hit = null, f = 0;
      for (const T_ of tiers) {
        const v = (wy - T_.yt) / (T_.yb - T_.yt);
        const hw = 0.5 + (T_.wb - 0.5) * Math.min(v, 1);
        const yb = T_.yb + 0.9 * Math.abs(Math.sin(dx * 1.05)) - 0.3;
        if (Math.abs(dx) < hw && wy < yb) { hit = T_; f = v; break; }
      }
      if (!hit) continue;
      const o = py * w + px;
      const n = h2(Math.floor(wx * 2.6), Math.floor(wy * 1.6 + dx * 0.4));
      const side = dx / (hit.wb + 0.01);
      let k = 0.55 + 0.45 * f - 0.3 * side + (n - 0.5) * 0.35;
      if (f < 0.12) k *= 0.7;
      rr[o] = 0.05 * k * L[0] * 1.2; gg[o] = 0.3 * k * L[1]; bb[o] = 0.13 * k * L[2]; ma[o] = MAT.PINE;
    }
  }
  // tinsel swags
  const gold = mulc([1.0, 0.82, 0.35], lightAt(cx, -14));
  for (let k = 0; k < 4; k++) {
    const T_ = TREE_TIERS[k], y = lerp(T_.yt, T_.yb, 0.62), hw = (0.5 + (T_.wb - 0.5) * 0.62) * 0.92;
    const pts = [];
    for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push([cx - hw + 2 * hw * u, y + Math.sin(Math.PI * u) * 1.2 - u * 1.3 + 0.6]); }
    R.polyline(pts, 0.28, gold, 0.85);
  }
  // ornaments
  const OC = [[0.85, 0.08, 0.1], [1.0, 0.78, 0.25], [0.75, 0.8, 0.9], [0.15, 0.3, 0.9], [0.7, 0.1, 0.6]];
  for (let i = 0; i < 16; i++) {
    const v = 0.08 + 0.85 * h1(i * 3.1 + 0.2);
    const y = TREE.base - 1.5 - v * (TREE.base - 1.5 - TREE_TOP - 1);
    const hwv = treeHalfWidth(y);
    if (!hwv) continue;
    const [T_, f] = hwv, hw = 0.5 + (T_.wb - 0.5) * Math.min(f, 1);
    const x = cx + (h1(i + 5.5) * 2 - 1) * hw * 0.78;
    const L = lightAt(x, y);
    const c = mulc(OC[i % 5], L);
    R.capsule(x, y - 0.75, x, y - 1.15, 0.2, gold);
    R.circle(x, y, 0.72, c);
    R.circle(x - 0.24, y - 0.24, 0.22, mulc([1, 1, 1], L), 0.8);
  }
}
function treeLights(R, t) {
  const cx = TREE.x;
  const LC = [[1.6, 0.35, 0.3], [1.6, 1.2, 0.45], [0.5, 0.8, 1.7], [0.5, 1.5, 0.6], [1.5, 0.5, 1.3], [1.6, 1.5, 1.2]];
  for (let i = 0; i < 44; i++) {
    const v = 0.04 + 0.92 * fract(i * 0.6180339 + 0.13);
    const y = TREE.base - 1.0 - v * (TREE.base - 1.0 - TREE_TOP - 1.5);
    const hwv = treeHalfWidth(y);
    if (!hwv) continue;
    const [T_, f] = hwv, hw = 0.5 + (T_.wb - 0.5) * Math.min(f, 1);
    const x = cx + (h1(i * 1.7 + 0.3) * 2 - 1) * hw * 0.88;
    const c = LC[i % 6];
    const tw = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * (1.1 + h1(i) * 2.2) + i * 1.9)), 2);
    R.circle(x, y, 0.36, [c[0] * (0.45 + tw), c[1] * (0.45 + tw), c[2] * (0.45 + tw)]);
    if (tw > 0.6) R.glow(x, y, 0.6, c, 0.3 * tw);
  }
  // star
  const sy = TREE_TOP - 0.8, pulse = 0.85 + 0.15 * Math.sin(t * 2.4);
  const star = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.95 : 2.3;
    star.push([cx + Math.cos(a) * r, sy + Math.sin(a) * r]);
  }
  R.poly(star, [1.5 * pulse, 1.2 * pulse, 0.45 * pulse]);
  R.glow(cx, sy, 2.2, [1.0, 0.75, 0.3], 0.55 * pulse);
}
function presents(R) {
  const P = [
    [20.6, 2.6, 5.2, 4.2, [0.8, 0.07, 0.1], [1, 0.82, 0.3]],
    [25.6, 2.9, 3.8, 3.1, [0.15, 0.35, 0.85], [0.92, 0.92, 0.95]],
    [31.2, 2.7, 5.4, 4.9, [0.1, 0.45, 0.2], [0.9, 0.1, 0.12]],
    [35.9, 3.0, 3.6, 2.9, [0.95, 0.75, 0.25], [0.8, 0.07, 0.1]],
    [28.6, 3.3, 3.0, 2.2, [0.55, 0.15, 0.6], [1, 0.85, 0.4]],
  ];
  for (const [x, yb, w, h, c, rc] of P) {
    const L = lightAt(x + w / 2, yb - h / 2);
    const cc = mulc(c, L), rcc = mulc(rc, L);
    R.rect(x, yb - h, w, h, cc, 1, 0.2);
    R.rect(x + w - w * 0.22, yb - h, w * 0.22, h, mulc(c, mulc([0.7, 0.7, 0.7], L)));
    R.rect(x - 0.15, yb - h - 0.15, w + 0.3, 0.7, mulc(c, mulc([1.15, 1.15, 1.15], L)), 1, 0.2);
    R.rect(x + w / 2 - 0.3, yb - h, 0.6, h, rcc);
    R.rect(x, yb - h * 0.55, w, 0.5, rcc);
    ell(R, x + w / 2 - 0.75, yb - h - 0.4, 0.8, 0.5, rcc, 1, 0.4);
    ell(R, x + w / 2 + 0.75, yb - h - 0.4, 0.8, 0.5, rcc, 1, -0.4);
  }
}

// ---------- table, frosted cookies, egg nog ----------
// Four iced Christmas cookies: an iced round with sprinkles, a gingerbread man, a tree and a
// star. Shapes are signed distances in unit-radius coordinates (y down).
const sdCircle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
function sdCap(x, y, ax, ay, bx, by, r) {
  const px = x - ax, py = y - ay, ex = bx - ax, ey = by - ay;
  const h = cl((px * ex + py * ey) / (ex * ex + ey * ey));
  return Math.hypot(px - ex * h, py - ey * h) - r;
}
function sdStar5(x, y, r, rf) {   // point up
  const k1x = 0.809016994375, k1y = -0.587785252292, k2x = -k1x, k2y = k1y;
  let px = Math.abs(x), py = -y;
  let d = Math.max(k1x * px + k1y * py, 0); px -= 2 * d * k1x; py -= 2 * d * k1y;
  d = Math.max(k2x * px + k2y * py, 0); px -= 2 * d * k2x; py -= 2 * d * k2y;
  px = Math.abs(px); py -= r;
  const bax = rf * -k1y, bay = rf * k1x - 1;
  const h = Math.max(0, Math.min(r, (px * bax + py * bay) / (bax * bax + bay * bay)));
  return Math.hypot(px - bax * h, py - bay * h) * Math.sign(py * bax - px * bay);
}
function sdTri(x, y, qx, qy) {     // apex at the origin, base at y = qy (below)
  const px = Math.abs(x), py = y;
  const t = cl((px * qx + py * qy) / (qx * qx + qy * qy));
  const ax = px - qx * t, ay = py - qy * t;
  const bx = px - qx * cl(px / qx), by = py - qy;
  const da = ax * ax + ay * ay, db = bx * bx + by * by;
  const sa = -(px * qy - py * qx), sb = -(py - qy);
  const dd = Math.min(da, db), sg = Math.min(sa, sb);
  return -Math.sqrt(dd) * Math.sign(sg);
}
const COOKIES = [
  { // iced round, red and green sprinkles
    dough: [0.93, 0.72, 0.42], icing: [0.98, 0.97, 0.95], inset: 0.2,
    sd: (x, y) => Math.hypot(x, y) - (0.94 + 0.05 * Math.cos(Math.atan2(y, x) * 9)),
    dots: [[-0.35, -0.3, 0], [0.3, -0.42, 1], [0.05, 0.05, 0], [-0.42, 0.25, 1], [0.42, 0.2, 0], [0.1, 0.5, 1], [-0.05, -0.62, 0]],
    dc: [[0.95, 0.1, 0.14], [0.1, 0.65, 0.25]], dr: 0.09,
  },
  { // gingerbread man, white piping, red buttons
    dough: [0.78, 0.45, 0.2], icing: null, pipe: [1, 0.98, 0.95],
    sd: (x, y) => Math.min(sdCircle(x, y, 0, -0.6, 0.36), sdCap(x, y, 0, -0.2, 0, 0.22, 0.4),
      sdCap(x, y, -0.78, -0.18, 0.78, -0.18, 0.2), sdCap(x, y, -0.06, 0.25, -0.5, 0.9, 0.22), sdCap(x, y, 0.06, 0.25, 0.5, 0.9, 0.22)),
    dots: [[-0.13, -0.66, 2], [0.13, -0.66, 2], [0, -0.18, 1], [0, 0.12, 1]],
    dc: [[0.95, 0.12, 0.15], [0.95, 0.12, 0.15], [1, 1, 1]], dr: 0.08,
  },
  { // tree, green icing, red and gold ornaments
    dough: [0.93, 0.72, 0.42], icing: [0.2, 0.68, 0.28], inset: 0.14,
    sd: (x, y) => Math.min(sdTri(x, y + 1.0, 0.88, 1.65) - 0.06, Math.max(Math.abs(x) - 0.22, Math.abs(y - 0.8) - 0.2)),
    dots: [[0, -0.55, 1], [-0.28, -0.05, 0], [0.22, -0.2, 2], [0.4, 0.35, 0], [-0.45, 0.42, 1], [0.02, 0.28, 2]],
    dc: [[0.95, 0.12, 0.15], [1.0, 0.85, 0.3], [0.97, 0.97, 1]], dr: 0.1,
  },
  { // star, yellow icing, silver dragées
    dough: [0.93, 0.72, 0.42], icing: [1.0, 0.85, 0.28], inset: 0.13,
    sd: (x, y) => sdStar5(x, y + 0.06, 0.98, 0.52) - 0.05,
    dots: [[0, -0.5, 0], [-0.35, -0.08, 0], [0.35, -0.08, 0], [0, 0.18, 0]],
    dc: [[0.97, 0.97, 1]], dr: 0.08,
  },
];
// where the bites go, around the edge (angles, unit circle), in the order they're taken
const BITES = [Math.PI * 0.95, Math.PI * 0.7, Math.PI * 1.2];
function biteSd(x, y, n, r) {
  let d = 1e9;
  for (let i = 0; i < n; i++) {
    const a = BITES[i], bx = Math.cos(a) * 1.02, by = Math.sin(a) * 1.02;
    // a mouthful: one big round bite with two smaller tooth scallops
    const tx = -Math.sin(a) * 0.36, ty = Math.cos(a) * 0.36;
    d = Math.min(d, sdCircle(x, y, bx, by, 0.5 * r), sdCircle(x, y, bx * 0.85 + tx, by * 0.85 + ty, 0.26 * r), sdCircle(x, y, bx * 0.85 - tx, by * 0.85 - ty, 0.26 * r));
  }
  return d;
}
// a frosted cookie of unit shape at (x, y), radius r, squashed to `flat` (1 = face on);
// bites: 0..3 taken out of it; rot: radians
function cookieDraw(R, x, y, r, L, flat = 0.5, kind = 0, bites = 0, rot = 0, rim = 0) {
  const C = COOKIES[kind];
  R.push(); R.translate(x, y); if (rot) R.rotate(rot); R.scale(r, r * flat);
  const cut = bites ? (d, lx, ly) => Math.max(d, -biteSd(lx, ly, bites, 1)) : d => d;
  const sd = (lx, ly) => cut(C.sd(lx, ly), lx, ly);
  const dough = mulc(C.dough, L);
  // a dark rim keeps the shape apart from whatever is behind it (his beard, the plate)
  if (rim) R.shape(-1.1 - rim, -1.1 - rim, 1.1 + rim, 1.1 + rim, (lx, ly) => sd(lx, ly) - rim, [0.12, 0.05, 0.03]);
  if (flat < 0.9) {   // seen from above: the cookie's thickness shows below its face
    R.push(); R.translate(0, 0.22 / flat);
    R.shape(-1.1, -1.1, 1.1, 1.1, sd, mulc(C.dough, mulc([0.62, 0.55, 0.5], L)));
    R.pop();
  }
  R.shape(-1.1, -1.1, 1.1, 1.1, sd, dough);
  if (C.icing) R.shape(-1.1, -1.1, 1.1, 1.1, (lx, ly) => sd(lx, ly) + C.inset, mulc(C.icing, L));
  if (C.pipe) R.shape(-1.1, -1.1, 1.1, 1.1, (lx, ly) => { const d = sd(lx, ly); return Math.max(Math.abs(d + 0.14) - 0.07, d + 0.05); }, mulc(C.pipe, L));
  for (const [dx, dy, ci] of C.dots) {
    if (sd(dx, dy) > -C.dr * 1.2) continue;   // bitten off
    R.circle(dx, dy, C.dr, mulc(C.dc[ci % C.dc.length], L));
  }
  R.pop();
}
// on the plate, left to right (Santa stands to the right and eats from his side)
const PLATE_COOKIES = [[-1.75, -0.95, 3], [-0.6, -1.05, 2], [0.58, -0.92, 1], [1.72, -1.02, 0]];   // propped up, fanned out
const cookieSpot = i => [PLATE.x + PLATE_COOKIES[i][0], PLATE.y + PLATE_COOKIES[i][1]];
function glassDraw(R, x, yb, level, L, ang = 0) {
  R.push(); R.translate(x, yb); R.rotate(ang);
  R.rect(-0.95, -3.1, 1.9, 3.2, mulc([0.3, 0.36, 0.45], L), 0.75, 0.3);
  R.rect(-0.8, -3.0, 1.6, 3.0, mulc([0.7, 0.8, 0.9], L), 0.35, 0.25);
  if (level > 0.02) {
    const top = -2.75 * level - 0.15;
    R.rect(-0.66, top, 1.32, -top - 0.15, mulc([1.0, 0.86, 0.55], L), 1, 0.18);
    ell(R, 0, top, 0.66, 0.16, mulc([1.0, 0.95, 0.8], L));
    R.circle(-0.2, top, 0.08, mulc([0.5, 0.3, 0.1], L)); R.circle(0.25, top + 0.02, 0.07, mulc([0.5, 0.3, 0.1], L));
  } else R.rect(-0.62, -1.6, 1.24, 1.4, mulc([1, 0.92, 0.75], L), 0.3, 0.2);
  R.capsule(-0.8, -3.0, 0.8, -3.0, 0.22, mulc([1, 1, 1], L), 0.6);
  R.capsule(-0.5, -2.6, -0.5, -0.6, 0.18, mulc([1, 1, 1], L), 0.35);
  R.pop();
}
function tableStatic(R) {
  const L = lightAt(TABLE.x, -6);
  const wood = mulc([0.36, 0.18, 0.08], L), woodD = mulc([0.2, 0.1, 0.05], L), woodL = mulc([0.55, 0.3, 0.14], L);
  ell(R, TABLE.x, 0.5, 4.2, 0.7, [0, 0, 0], 0.35);
  // (left unmarked, so it isn't dimmed with the floorboards: it should stand out)
  R.capsule(TABLE.x - 3.2, 0.3, TABLE.x + 3.2, 0.3, 0.7, woodD);
  R.rect(TABLE.x - 0.55, TABLE.top + 0.5, 1.1, -TABLE.top, wood);
  ell(R, TABLE.x, -3.5, 0.9, 1.1, wood);
  R.rect(TABLE.x - TABLE.rx + 0.2, TABLE.top + 0.2, TABLE.rx * 2 - 0.4, 0.9, woodD, 1, 0.3);
  ell(R, TABLE.x, TABLE.top, TABLE.rx, 0.85, wood);
  ell(R, TABLE.x - 0.6, TABLE.top - 0.15, TABLE.rx * 0.7, 0.45, woodL, 0.35);
  R.mat = 0;
  // lace doily
  ell(R, TABLE.x, TABLE.top - 0.05, 3.3, 0.6, mulc([0.95, 0.93, 0.88], L), 0.7);
  // candlestick (behind the plate)
  R.rect(CANDLE.x - 0.75, CANDLE.y - 0.35, 1.5, 0.4, mulc([0.9, 0.7, 0.3], L), 1, 0.15);
  R.rect(CANDLE.x - 0.25, CANDLE.y - 1.0, 0.5, 0.7, mulc([0.9, 0.7, 0.3], L));
  R.rect(CANDLE.x - 0.42, CANDLE.y - 3.6, 0.84, 2.7, mulc([0.85, 0.12, 0.14], L), 1, 0.12);
  // plate with a red rim
  ell(R, PLATE.x, PLATE.y + 0.15, PLATE.rx, 0.6, mulc([0.7, 0.72, 0.8], L));
  ell(R, PLATE.x, PLATE.y + 0.05, PLATE.rx - 0.05, 0.55, mulc([0.8, 0.1, 0.12], L));
  ell(R, PLATE.x, PLATE.y + 0.05, PLATE.rx - 0.35, 0.42, mulc([0.97, 0.97, 1], L));
}
function tableCandle(R, t) {
  const fl = 0.85 + 0.15 * Math.sin(t * 12.3) + 0.08 * Math.sin(t * 25.1);
  const sway = Math.sin(t * 2.9) * 0.06;
  ell(R, CANDLE.x + sway, CANDLE.y - 4.15, 0.26, 0.55 * fl, [1.6, 1.1, 0.5]);
  ell(R, CANDLE.x + sway, CANDLE.y - 4.0, 0.13, 0.25, [2, 1.8, 1.4]);
  R.glow(CANDLE.x, CANDLE.y - 4.1, 1.1, [1.0, 0.6, 0.25], 0.5 * fl);
}
function tableDynamic(R, st) {
  const L = lightAt(TABLE.x, -6);
  // crumbs and stray sprinkles left on the plate
  if (st.cookies < 4) for (let i = 0; i < 4 + (4 - st.cookies) * 3; i++) {
    const c = i % 4 === 1 ? [0.95, 0.15, 0.18] : i % 4 === 3 ? [0.15, 0.7, 0.3] : [0.85, 0.6, 0.3];
    R.circle(PLATE.x + (h1(i + 40) - 0.5) * 3.4, PLATE.y + (h1(i + 50) - 0.5) * 0.55, 0.1, mulc(c, L));
  }
  for (let i = 0; i < st.cookies; i++) { const [x, y] = cookieSpot(i); cookieDraw(R, x, y, 0.92, L, 0.85, PLATE_COOKIES[i][2], 0, (i - 1.5) * 0.12, 0.1); }
  if (st.glassOnTable) glassDraw(R, GLASS.x, GLASS.y + 0.3, st.glassLevel, L);
}

// ---------- Santa's script ----------
function walkPhase(dist) { return dist * 0.8; }
function santaState(t) {
  const S = { vis: false, x: 0, fy: 0, inFire: false, pose: { sack: true, soot: 0 }, cookies: 4, glassOnTable: true, glassLevel: 1, bubble: null };
  const p = S.pose;
  // props state
  if (t >= T.table) {
    const k = Math.floor((t - T.table) / T.cookie), u = (t - T.table) - k * T.cookie;
    S.cookies = t >= T.nog ? 0 : Math.max(0, 4 - k - (u > CK.grab ? 1 : 0));
  }
  if (t >= T.nog) {
    const u = (t - T.nog) / NOG_K;
    S.glassOnTable = u < 0.4 || u > 2.15;
    S.glassLevel = u < 0.9 ? 1 : u < 1.8 ? 1 - ss(0.9, 1.75, u) * 0.95 : 0.05;
  }
  if (t < T.slide || t > T.gone) return S;
  S.vis = true;
  const sootLevel = t < T.land ? ss(T.slide, T.land, t) : t < T.out1 ? 1 : t < T.brush1 ? 1 - ss(T.out1, T.brush1, t) * 0.88 : t < T.rise ? 0.12 : 0.12 + ss(T.rise, T.gone, t) * 0.6;
  p.soot = sootLevel;
  const rest = (x, fy, s, dir) => [x + dir * 2.2 * s, fy - 6.4 * s];

  if (t < T.land) { // sliding down
    // boots first: down to where his boots dangle, stuck for a moment, kicking — then the drop
    const t1 = T.slide + 0.35, t2 = T.land - 0.22;
    S.x = 0; S.inFire = true;
    let kick = 0;
    if (t < t1) S.fy = lerp(-26, -3.8, Math.pow((t - T.slide) / (t1 - T.slide), 1.4));
    else if (t < t2) { const v = t - t1; S.fy = -3.8 + 0.35 * Math.sin(v * 9) * Math.exp(-v * 0.5) - 0.25 * bump(t, t2 - 0.25, t2); kick = 1; }
    else S.fy = lerp(-3.8, 0, Math.pow((t - t2) / (T.land - t2), 2));
    Object.assign(p, { face: 'front', crouch: 0.1, armL: 2.75, armR: 2.75, bendL: -0.2, bendR: -0.2, mouth: 0.5, brow: 1, walk: kick ? t * 16 : null });
  } else if (t < T.out0) { // landed, crouched in the hearth
    const u = t - T.land;
    S.x = 0; S.fy = 0; S.inFire = true;
    const sq = Math.exp(-u * 7) * Math.cos(u * 18);
    Object.assign(p, { face: 'front', crouch: cl(0.82 + 0.18 * sq + 0.2 * (u < 0.15 ? 1 : 0)), armL: 0.9 - 0.4 * ss(0, 0.6, u), armR: 0.9 - 0.4 * ss(0, 0.6, u), look: Math.sin(u * 5) * ss(0.3, 0.6, u), mouth: u < 0.4 ? 0.4 : 0 });
  } else if (t < T.out1) { // steps out of the fireplace
    const u = (t - T.out0) / (T.out1 - T.out0);
    S.x = 0; S.fy = 4.6 * ss(0, 1, u);
    S.inFire = S.fy < 1.4;
    Object.assign(p, { face: 'front', crouch: 1 - ss(0.4, 0.85, u), walk: S.fy * 1.6, stride: bump(u, 0.05, 1.05), armL: 0.5, armR: 0.5 });
  } else if (t < T.brush1) { // brushes himself off
    const u = t - T.out1;
    S.x = 0; S.fy = 4.6;
    const s = S0 * (1 + 0.012 * S.fy);
    // brisk alternating strokes down the front of the coat; he twists a little into each one
    const ph = u * 2.6 * Math.PI * 2;
    const strokeL = 0.5 - 0.5 * Math.cos(ph), strokeR = 0.5 - 0.5 * Math.cos(ph + Math.PI);
    const tgt = (side, st) => [S.x + side * (3.4 + st * 1.4) * s, S.fy - (13.2 - st * 5.8) * s];
    p.reachL = tgt(-1, strokeL); p.reachR = tgt(1, strokeR);
    Object.assign(p, { face: 'front', look: Math.sin(u * 3) * 0.6, smile: 0.3, tilt: 0.05 * Math.sin(ph), belly: 0.25 * Math.sin(ph * 2) });
    if (u > 1.25) { p.reachL = null; p.reachR = null; p.armL = 0.3; p.armR = 0.3; p.twinkle = bump(u, 1.25, 1.6); p.smile = 1; p.tilt = 0; p.belly = 0; }
  } else if (t < T.table) { // walk to the table
    const u = ss(T.brush1, T.table, t);
    S.x = lerp(0, SANTA_TABLE_X, u); S.fy = lerp(4.6, 2.6, u);
    Object.assign(p, { face: 'left', walk: walkPhase(-S.x), stride: ss(0, 0.12, u) * (1 - ss(0.88, 1, u)) });
  } else if (t < T.nog) { // cookies: pick one up, look at it, three bites, chew
    const k = Math.min(3, Math.floor((t - T.table) / T.cookie)), u = (t - T.table) - k * T.cookie;
    S.x = SANTA_TABLE_X; S.fy = 2.6;
    const s = S0 * (1 + 0.012 * S.fy);
    const spot = cookieSpot(3 - k), kind = PLATE_COOKIES[3 - k][2];
    // hand positions (world): over the cookie, at the cookie, and holding it up in front of his mouth
    const toW = (lx, ly) => [S.x - lx * s, S.fy + ly * s];
    const grab = [spot[0] + 0.25, spot[1] + 0.35];
    const admire = toW(4.4, -14.0), atMouth = toW(2.9, -14.6), out = toW(3.6, -14.4);
    const r0 = rest(S.x, S.fy, s, -1);
    const b = bitesAt(u);
    let hand, held = false;
    if (u < CK.grab - 0.06) hand = arc(r0, [grab[0], grab[1] - 0.6], ss(0, CK.grab - 0.06, u), 1.2);
    else if (u < CK.grab + 0.06) hand = mix2([grab[0], grab[1] - 0.6], grab, bump(u, CK.grab - 0.06, CK.grab + 0.14) * 1.4);
    else if (u < CK.lift) { hand = arc(grab, admire, ss(CK.grab + 0.06, CK.lift, u), 1.5); held = true; }
    else if (u < CK.bite[0] - 0.1) { hand = mix2(admire, out, ss(CK.lift + 0.05, CK.bite[0] - 0.1, u)); held = true; }
    else if (u < CK.done) {
      // in to bite, out to chew
      let inn = 0;
      for (const bt of CK.bite) inn = Math.max(inn, bump(u, bt - 0.1, bt + 0.07));
      hand = mix2(out, atMouth, inn); held = true;
    } else hand = arc(out, r0, ss(CK.done, T.cookie - 0.05, u), 0.6);
    p.reachR = hand;
    if (held && b < 3) {
      const wob = Math.sin(u * 9) * 0.06;
      p.holdR = (R, hx, hy) => cookieDraw(R, hx + 0.6, hy - 1.1, 1.45, HELD_L, 0.97, kind, b, wob, 0.12);
    }
    // leans in to reach the plate, and toward each bite
    let lean = 0.34 * bump(u, 0, CK.grab + 0.25);
    for (const bt of CK.bite) lean += 0.08 * bump(u, bt - 0.12, bt + 0.08);
    p.lean = lean;
    p.mouth = chewMouth(u);
    p.nod = 0.25 * chewMouth(u, true);
    p.look = 0;
    p.face = 'left';
    p.smile = 0.8;
    p.twinkle = u > CK.lift - 0.1 && u < CK.bite[0] - 0.1 ? bump(u, CK.lift - 0.1, CK.bite[0] - 0.1) : k === 3 ? bump(u, CK.done, T.cookie) : 0;
    p.belly = k === 3 ? 0.6 * Math.exp(-6 * Math.max(0, u - CK.done)) * Math.sin(Math.max(0, u - CK.done) * 24) : 0;
  } else if (t < T.mmm) { // egg nog (a slow, satisfying drink)
    const u = (t - T.nog) / NOG_K;
    S.x = SANTA_TABLE_X; S.fy = 2.6;
    const s = S0 * (1 + 0.012 * S.fy);
    const r0 = rest(S.x, S.fy, s, -1);
    const gHand = [GLASS.x + 0.1, GLASS.y - 0.3];
    const mouthHand = [S.x - 4.7 * s, S.fy - 13.9 * s];
    let hand, held = false, ang = 0;
    if (u < 0.4) hand = mix2(r0, gHand, ss(0, 0.38, u));
    else if (u < 0.85) { hand = mix2(gHand, mouthHand, ss(0.4, 0.85, u)); held = true; ang = -0.45 * ss(0.6, 0.85, u); }
    else if (u < 1.8) { hand = mouthHand; held = true; ang = -0.45 - 0.5 * ss(0.85, 1.6, u); }
    else if (u < 2.15) { hand = mix2(mouthHand, gHand, ss(1.8, 2.15, u)); held = true; ang = -0.95 * (1 - ss(1.8, 2.05, u)); }
    else hand = mix2(gHand, r0, ss(2.15, 2.4, u));
    p.reachR = hand;
    if (held) {
      const lv = S.glassLevel;
      p.holdR = (R, hx, hy) => glassDraw(R, hx, hy + 0.6, lv, LCUR, ang);
    }
    p.lean = u < 0.5 ? 0.2 * bump(u, -0.05, 0.55) : u > 1.8 && u < 2.3 ? 0.2 * bump(u, 1.8, 2.3) : 0;
    p.tilt = u > 0.85 && u < 1.8 ? -0.12 : 0;
    p.face = 'left';
    p.mouth = 0;
  } else if (t < T.turn) { // "Mmm!"
    const u = t - T.mmm;
    S.x = SANTA_TABLE_X; S.fy = 2.6;
    const s = S0 * (1 + 0.012 * S.fy);
    const pat = Math.sin(u * 14);
    p.reachR = [S.x + 4.2 * s, S.fy - (10.5 + pat * 0.6) * s];
    p.reachL = [S.x - 4.4 * s, S.fy - (9.5 - pat * 0.6) * s];
    Object.assign(p, { face: 'front', belly: Math.sin(u * 18) * 0.7 * ss(0, 0.2, u), smile: 1, twinkle: bump(u, 0.3, 1.1), wink: u > 0.9 && u < 1.25 ? 1 : 0 });
    S.bubble = { text: 'Mmm!', a: ss(0.05, 0.25, u) * (1 - ss(1.35, 1.55, u)) };
  } else if (t < T.stock) { // turn toward the mantel
    const u = ss(T.turn, T.stock, t);
    S.x = SANTA_TABLE_X; S.fy = lerp(2.6, 1.0, u);
    Object.assign(p, { face: 'right', walk: (S.fy - 2.6) * 2, stride: bump(u, -0.1, 1.1) });
  } else if (t < T.center) { // fill the stockings
    const k = Math.min(3, Math.floor((t - T.stock) / T.stockDur)), u = (t - T.stock) - k * T.stockDur;
    S.fy = 1.0;
    const s = S0 * (1 + 0.012 * S.fy);
    const x0 = standX(k), x1 = k < 3 ? standX(k + 1) : x0;
    const mv = ss(1.45, 1.98, u);
    S.x = lerp(x0, x1, mv);
    p.face = 'right';
    if (k < 3) { p.walk = walkPhase(S.x - x0); p.stride = ss(0, 0.2, mv) * (1 - ss(0.8, 1, mv)); }
    const r0 = rest(S.x, S.fy, s, 1);
    const sackT = [S.x - 2.8 * s, S.fy - 18.8 * s];
    const above = [STOCK[k] - 0.2, HOOK_Y - 2.2];
    const into = [STOCK[k] - 0.2, HOOK_Y + 0.4];
    let hand, held = false;
    if (u < 0.45) hand = mix2(r0, sackT, ss(0, 0.4, u));
    else if (u < 0.9) { hand = mix2(sackT, above, ss(0.45, 0.88, u)); held = true; }
    else if (u < 1.12) { hand = mix2(above, into, ss(0.9, 1.1, u)); held = true; }
    else hand = mix2(into, r0, ss(1.15, 1.45, u));
    p.reachR = hand;
    if (held) p.holdR = GIFT_HOLD[k];
    p.lean = -0.06 * bump(u, 0.4, 1.2);
    p.twinkle = bump(u, 1.1, 1.5);
    p.smile = 0.9;
  } else if (t < T.speech) { // turn and step forward
    const u = ss(T.center, T.speech - 0.2, t);
    S.x = lerp(standX(3), 0, u); S.fy = lerp(1.0, 5.0, u);
    p.face = 'front';
    p.walk = (S.fy - 1) * 1.7; p.stride = ss(0, 0.12, u) * (1 - ss(0.85, 1, u));
  } else if (t < T.ho) { // "Happy Christmas to all..."
    const u = t - T.speech;
    S.x = 0; S.fy = 5.0;
    let talk = 0;
    for (const line of WORDS) for (const w0 of line) talk = Math.max(talk, bump(t, w0 - 0.02, w0 + 0.28));
    const open = ss(T.speech + 0.8, T.speech + 1.6, t) * (1 - ss(T.ho - 1.4, T.ho - 0.6, t));
    Object.assign(p, {
      face: 'front', mouth: talk * 0.75, smile: 1,
      armL: 0.35 + 1.0 * open, armR: 0.35 + 1.0 * open, bendL: -0.35 * open, bendR: -0.35 * open,
      twinkle: bump(t, 35.6, 36.4), tilt: 0.05 * Math.sin(u * 2.2),
    });
    S.speech = true;
  } else if (t < T.nose) { // HO HO HO
    S.x = 0; S.fy = 5.0;
    const s = S0 * (1 + 0.012 * S.fy);
    let jig = 0, mo = 0, back = 0;
    for (const h0 of HO_T) {
      const d = t - h0;
      if (d > 0) jig += Math.exp(-d * 4.5) * Math.sin(d * 26);
      mo = Math.max(mo, bump(t, h0 - 0.05, h0 + 0.55));
      back = Math.max(back, bump(t, h0 - 0.1, h0 + 0.6));
    }
    p.reachL = [S.x - 5.0 * s, S.fy - (10.3 + jig * 0.4) * s];
    p.reachR = [S.x + 5.0 * s, S.fy - (10.3 - jig * 0.4) * s];
    Object.assign(p, { face: 'front', belly: jig * 1.2, mouth: 0.35 + 0.65 * mo, tilt: -0.06 * back * Math.sin(t * 9), nod: -0.4 * back, brow: back, twinkle: 0.5 * back });
    S.ho = true;
  } else if (t < T.back) { // finger aside of his nose, a wink and a nod
    const u = t - T.nose;
    S.x = 0; S.fy = 5.0;
    Object.assign(p, {
      face: 'front', fingerNose: ss(0.05, 0.5, u), wink: u > 0.65 && u < 1.0 ? 1 : 0,
      nod: bump(u, 1.05, 1.5) * 1.0, twinkle: bump(u, 0.5, 1.2), smile: 1, armL: 0.25,
    });
  } else if (t < T.rise) { // back into the hearth
    const u = ss(T.back, T.rise, t);
    S.x = 0; S.fy = lerp(5.0, 0, u);
    S.inFire = S.fy < 1.4;
    Object.assign(p, { face: 'front', fingerNose: 1, crouch: ss(T.back + 0.15, T.back + 0.75, t), walk: -S.fy * 1.4, stride: 1 - ss(0.7, 1, u), armL: 0.25, smile: 1 });
  } else { // up the chimney
    const u = (t - T.rise) / (T.gone - T.rise);
    S.x = 0; S.fy = -34 * u * u; S.inFire = true;
    Object.assign(p, { face: 'front', fingerNose: 1 - ss(0.3, 0.7, u), crouch: 1 - ss(0, 0.35, u) * 0.85, armL: 0.25 + 2.4 * ss(0.2, 0.6, u), smile: 1 });
  }
  return S;
}
const mix2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

// ---------- pose blending ----------
// santaState is written beat by beat; where one beat hands over to the next, his hands and
// body would snap to the new pose. For a moment after each hand-over, ease from where the
// last beat left him: [time, blend seconds].
const BLENDS = [[T.land, 0.2], [T.out0, 0.25], [T.out1, 0.3], [T.out1 + 1.25, 0.35], [T.brush1, 0.35], [T.table, 0.3],
  [T.nog, 0.25], [T.mmm, 0.3], [T.turn, 0.35], [T.stock, 0.3], [T.center, 0.4], [T.speech, 0.35], [T.ho, 0.2],
  [T.nose, 0.35], [T.back, 0.3], [T.rise, 0.25]];
const POSE_DEF = { crouch: 0, lean: 0, tilt: 0, nod: 0, belly: 0, mouth: 0, look: 0, brow: 0, twinkle: 0, smile: 0.6 };
// a pose drawn into nothing, just for where its hands end up
const NOWHERE = new Proxy({ M: [1, 0, 0, 1, 0, 0], stack: [] }, {
  get(o, k) {
    if (k in o) return o[k];
    if (k === 'push') return () => o.stack.push(o.M.slice());
    if (k === 'pop') return () => { o.M = o.stack.pop(); };
    return () => {};
  },
});
// each hand relative to its shoulder (so a hand stays put while he turns from front to side)
function shoulderOf(S, isR) {
  const p = S.pose, s = santaScale(S.fy), side = p.face === 'left' || p.face === 'right', flip = p.face === 'left' ? -1 : 1;
  const oy = (p.crouch || 0) * 6;
  const [lx, ly] = side ? (isR ? [0.9, -13.7] : [-0.1, -13.9]) : (isR ? [4.1, -13.5] : [-4.1, -13.5]);
  return [S.x + lx * s * (side ? flip : 1), S.fy + (ly + oy) * s];
}
function handsOf(S) {
  const a = drawSanta(NOWHERE, S.x, S.fy, santaScale(S.fy), Object.assign({}, S.pose, { fingerNose: 0, holdL: null, holdR: null }));
  const sL = shoulderOf(S, false), sR = shoulderOf(S, true);
  return [[a.handL[0] - sL[0], a.handL[1] - sL[1]], [a.handR[0] - sR[0], a.handR[1] - sR[1]]];
}
function santaPose(t) {
  const S = santaState(t);
  if (!S.vis) return S;
  for (const [tb, d] of BLENDS) {
    if (t <= tb || t >= tb + d) continue;
    const P = santaState(tb - 1e-3);
    if (!P.vis) break;
    const w = ss(tb, tb + d, t), p = S.pose;
    const a = handsOf(P), b = handsOf(S);
    for (const k in POSE_DEF) p[k] = lerp(P.pose[k] ?? POSE_DEF[k], p[k] ?? POSE_DEF[k], w);
    const sL = shoulderOf(S, false), sR = shoulderOf(S, true);
    p.reachL = [sL[0] + lerp(a[0][0], b[0][0], w), sL[1] + lerp(a[0][1], b[0][1], w)];
    p.reachR = [sR[0] + lerp(a[1][0], b[1][0], w), sR[1] + lerp(a[1][1], b[1][1], w)];
    break;
  }
  return S;
}
// from a to b along an arc that rises by `h` in the middle (hands move in arcs, not straight lines)
const arc = (a, b, u, h = 1) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - h * Math.sin(Math.PI * u)];
// one cookie's timing (seconds into its T.cookie slot)
const CK = { grab: 0.42, lift: 0.72, bite: [0.94, 1.18, 1.42], done: 1.48 };
const bitesAt = u => CK.bite.reduce((n, bt) => n + (u >= bt ? 1 : 0), 0);
// mouth: opens wide just before each bite, chomps shut on it, then chews
function chewMouth(u, nodOnly = false) {
  let m = 0, nod = 0;
  for (const bt of CK.bite) {
    m = Math.max(m, 0.75 * bump(u, bt - 0.12, bt));
    const d = u - bt;
    if (d > 0 && d < 0.5) { const c = Math.max(0, Math.sin(d * 34)) * (1 - d / 0.5); m = Math.max(m, 0.3 * c); nod = Math.max(nod, c); }
  }
  return nodOnly ? nod : m;
}
let LCUR = [1, 1, 1];
const HELD_L = [1.0, 0.94, 0.84];   // the cookie in his hand catches the candlelight

function santaScale(fy) { return S0 * (1 + 0.012 * Math.max(0, fy)); }
function santaTint(S) {
  const s = santaScale(S.fy);
  const L = S.inFire ? lightAt(S.x, S.fy - 4 * s) : lightAt(S.x, S.fy - 10 * s);
  // keep him readable: floor the light, warm rim from the fire
  return [0.3 + 0.62 * L[0], 0.27 + 0.62 * L[1], 0.28 + 0.62 * L[2]];
}
function drawSantaNow(R, S) {
  const s = santaScale(S.fy);
  const tint = santaTint(S);
  LCUR = tint;
  if (!S.inFire) ell(R, S.x, S.fy + 0.1, 5.5 * s, 0.9 * s, [0, 0, 0], 0.35);
  return outlined(R, S.x - 11 * s, S.fy - 26 * s, S.x + 11 * s, S.fy + 1.5 * s,
    () => drawSanta(R, S.x, S.fy, s, Object.assign({ tint }, S.pose)));
}

// ---------- outlines ----------
// Text art reads best when a figure is set apart from its background: draw fn, then darken a
// ring about one character wide around whatever it drew, so the busy bricks and floorboards
// behind it turn into blank space and its silhouette comes out drawn with edge characters.
const OL = { n: 0, r: null, g: null, b: null, mk: null, tmp: null };
function outlined(R, x0, y0, x1, y1, fn, k = 0.18) {
  const [ax, bx, ay, by] = span(R, x0, y0, x1, y1);
  if (ax > bx || ay > by) return fn();
  const w = bx - ax + 1, h = by - ay + 1, n = w * h;
  if (OL.n < n) { OL.n = n; OL.r = new Float32Array(n); OL.g = new Float32Array(n); OL.b = new Float32Array(n); OL.mk = new Uint8Array(n); OL.tmp = new Uint8Array(n); }
  const W = R.w, rr = R.r, gg = R.g, bb = R.b, ma = R.m, { r: sr, g: sg, b: sb, mk, tmp } = OL;
  for (let y = 0; y < h; y++) { const o = (ay + y) * W + ax, q = y * w; for (let x = 0; x < w; x++) { sr[q + x] = rr[o + x]; sg[q + x] = gg[o + x]; sb[q + x] = bb[o + x]; } }
  const res = fn();
  for (let y = 0; y < h; y++) {
    const o = (ay + y) * W + ax, q = y * w;
    for (let x = 0; x < w; x++) mk[q + x] = Math.abs(rr[o + x] - sr[q + x]) + Math.abs(gg[o + x] - sg[q + x]) + Math.abs(bb[o + x] - sb[q + x]) > 0.02 ? 1 : 0;
  }
  // grow the mask by ~1 cell (2 px across, 3 of the cell's 4 px down), then darken the ring
  const RX = 2, RY = 3;
  for (let y = 0; y < h; y++) {
    const q = y * w;
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let d = Math.max(0, x - RX); d <= Math.min(w - 1, x + RX) && !v; d++) v = mk[q + d];
      tmp[q + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    const o = (ay + y) * W + ax, q = y * w;
    for (let x = 0; x < w; x++) {
      if (mk[q + x]) continue;
      let v = 0;
      for (let d = Math.max(0, y - RY); d <= Math.min(h - 1, y + RY) && !v; d++) v = tmp[d * w + x];
      if (!v) continue;
      rr[o + x] *= k; gg[o + x] *= k; bb[o + x] *= k; ma[o + x] = 0;
    }
  }
  return res;
}

// ---------- particles ----------
function sootFall(R, t) {
  for (let i = 0; i < 70; i++) {
    const ts = T.soot + h1(i) * (T.land - T.soot + 0.3), age = t - ts;
    if (age < 0 || age > 1.8) continue;
    const x = (h1(i + 0.3) - 0.5) * 13, y = FP.top - 1 + age * 3 + age * age * 6;
    const sx = x + Math.sin(age * 4 + i) * 0.3;
    if (y > -0.3 || !inOpening(sx, y)) continue;
    R.circle(sx, y, 0.12 + 0.2 * h1(i + 0.6), [0.12, 0.1, 0.1], 0.85);
  }
  // after he rises, soot and ash trickle down
  for (let i = 0; i < 40; i++) {
    const ts = T.rise + 0.4 + h1(i + 9) * 2.2, age = t - ts;
    if (age < 0 || age > 1.8) continue;
    const x = (h1(i + 3.3) - 0.5) * 12, y = FP.top - 1 + age * 2 + age * age * 4;
    if (y > -0.3 || !inOpening(x, y)) continue;
    R.circle(x, y, 0.12 + 0.18 * h1(i + 1.6), [0.14, 0.12, 0.12], 0.8);
  }
}
function puff(R, t, t0, x, y, n, spread, seed, col, amax = 0.55) {
  const L = lightAt(x, y);
  for (let i = 0; i < n; i++) {
    const age = t - t0 - h1(i + seed) * 0.2;
    if (age < 0 || age > 2.4) continue;
    const ang = Math.PI * (0.03 + 0.94 * h1(i + seed + 0.1));
    const sp = (3 + 9 * h1(i + seed + 0.2)) * spread;
    const k = (1 - Math.exp(-2.6 * age)) / 2.6;
    const px = x + Math.cos(ang) * sp * k * 1.3, py = y - Math.abs(Math.sin(ang)) * sp * k * 0.45 - age * 0.9;
    const r = (0.4 + age * 1.3) * (0.5 + h1(i + seed + 0.3));
    const a = amax * Math.pow(1 - age / 2.4, 1.6);
    R.mat = MAT.SMOKE;
    R.circle(px, py, r, mulc(col, L), a);
    R.mat = 0;
  }
}
function brushDust(R, t, S) {
  if (t < T.out1 || t > T.brush1 + 1) return;
  const s = santaScale(S.fy);
  for (let i = 0; i < 36; i++) {
    const ts = T.out1 + h1(i + 70) * 1.3, age = t - ts;
    if (age < 0 || age > 1.3) continue;
    const side = h1(i + 71) < 0.5 ? -1 : 1;
    const x = S.x + side * (4 + age * (2 + 3 * h1(i + 72))) * s, y = S.fy - (8 + 6 * h1(i + 73)) * s + age * age * 4;
    R.circle(x, y, (0.25 + age * 0.6) * (0.6 + h1(i + 74)), [0.3, 0.27, 0.26], 0.5 * (1 - age / 1.3));
  }
}
function crumbs(R, t) {
  if (t < T.table) return;
  const s = santaScale(2.6);
  // where the cookie meets his mouth
  const mx = SANTA_TABLE_X - 3.4 * s, my = 2.6 - 15.4 * s;
  const L = lightAt(mx, -4);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) {
    const C = COOKIES[PLATE_COOKIES[3 - k][2]];
    const ts = T.table + k * T.cookie + CK.bite[i % 3] + h1(k * 9 + i) * 0.06;
    const age = t - ts;
    if (age < 0) continue;
    const vx = -0.5 - 2.5 * h1(k * 9 + i + 0.5), vy = -1.5 - 2 * h1(k * 9 + i + 0.7);
    const g = 40;
    const floorY = 2.2 + 1.6 * h1(k * 9 + i + 0.9);
    // time to land
    const tl = (-vy + Math.sqrt(vy * vy + 2 * g * (floorY - my))) / g;
    const a = Math.min(age, tl);
    const x = mx + vx * a, y = my + vy * a + 0.5 * g * a * a;
    const col = i % 3 === 1 && C.icing ? C.icing : i % 3 === 2 ? C.dc[i % C.dc.length] : C.dough;
    R.rect(x - 0.12, y - 0.1, 0.24 + 0.12 * h1(i), 0.2, mulc(col, L));
  }
}

// ---------- camera ----------
// [t, cx, cy, zoom]
const CAM_L = [[0, 0, -12.8, 1.0], [2.2, 0, -12.8, 1.0], [3.3, 0, -12.5, 1.22], [7.4, 0, -12.5, 1.22], [9.4, -15, -10.6, 1.4],
  [10.2, -21, -11.6, 2.0], [17.2, -21, -11.6, 2.0], [20.3, -15, -10.8, 1.4], [21.9, -13, -10.8, 1.3], [23.1, -3, -11, 1.26], [29.8, -3, -11, 1.26], [31.5, 0, -13, 1.04], [39.9, 0, -13, 1.04],
  [40.55, 0, -11.5, 1.5], [41.4, 0, -11.5, 1.5], [42.4, 0, -14.5, 1.12], [45.5, 0, -15, 1.08]];
const CAM_P = [[0, 3, -16, 1.45], [2.2, 1, -16, 1.5], [3.3, 0, -16, 1.72], [7.4, 0, -16, 1.72], [9.6, -18, -14, 1.85],
  [10.2, -20.5, -12.5, 2.4], [17.2, -20.5, -12.5, 2.4], [19.9, -18, -14, 1.85], [21.9, -18, -14, 1.85], [22.8, -13.6, -15.5, 1.72], [23.95, -13.6, -15.5, 1.72], [24.5, -6.6, -15.5, 1.72],
  [25.95, -6.6, -15.5, 1.72], [26.5, 0.4, -15.5, 1.72], [27.95, 0.4, -15.5, 1.72], [28.5, 7.4, -15.5, 1.72], [29.9, 7.4, -15.5, 1.72], [31.5, 0, -16, 1.6], [39.9, 0, -16, 1.6],
  [40.55, 0, -12.5, 1.95], [41.4, 0, -12.5, 1.95], [42.4, 0, -15, 1.65], [45.5, 0, -16, 1.55]];
function camAt(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const a = keys[i - 1], b = keys[i], u = ss(a[0], b[0], t);
      return [lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)];
    }
  }
  return keys[keys.length - 1].slice(1);
}

// ---------- speech ----------
function bubbleBox(R, x, y, w, h, tailX, tailY, a, scale = 1) {
  const cream = [0.07, 0.05, 0.06], ink = [1.0, 0.93, 0.8];   // dark paper, light rim (bright letters read best as text)
  R.push(); R.translate(x, y + h / 2); R.scale(scale); R.translate(-x, -(y + h / 2));
  const bx = x - w / 2;
  const tx0 = Math.max(bx + 2, Math.min(bx + w - 4, tailX - 1.5));
  R.poly([[tx0, y + h - 0.6], [tx0 + 3.2, y + h - 0.6], [tailX, tailY]], ink, a);
  R.rect(bx - 0.35, y - 0.35, w + 0.7, h + 0.7, ink, a, 2.2);
  R.poly([[tx0 + 0.45, y + h - 1], [tx0 + 2.8, y + h - 1], [tailX + (tailX > tx0 ? -0.3 : 0.3), tailY - 0.7]], cream, a);
  R.rect(bx, y, w, h, cream, a, 1.9);
  R.pop();
}
function speech(R, t, cam, S, anchors, portrait) {
  // The words are printed as real characters, double size or larger (see Raster.label)
  const W = cam.W, cw = R.cellW, chh = R.cellH;
  if (S.bubble && S.bubble.a > 0.01 && anchors) {
    const [hx, hy] = anchors.top;
    const sc = R.labelScale(portrait ? 3.4 : 3.0);
    const bw = (4 + 2) * sc * cw, bh = (sc + 1.4) * chh;
    const bx = Math.min(cam.x0 + W - bw / 2 - 1, hx + 4 + bw / 2), by = hy - bh - 1.5;
    bubbleBox(R, bx, by, bw, bh, hx + 1.5, hy + 1.2, S.bubble.a, 0.6 + 0.4 * S.bubble.a);
    if (S.bubble.a > 0.6) R.label('Mmm!', bx, by + bh / 2, 0, [1.0, 0.85, 0.5], { align: 'center', scale: sc, alpha: (S.bubble.a - 0.6) / 0.4 });
  }
  if (S.speech && anchors) {
    const a = ss(T.speech, T.speech + 0.25, t) * (1 - ss(T.ho - 0.25, T.ho, t));
    if (a < 0.01) return;
    const lines = portrait ? [['Happy', 'Christmas'], ['to', 'all,'], ['and', 'to', 'all'], ['a', 'good', 'night!']]
      : [['Happy', 'Christmas', 'to', 'all,'], ['and', 'to', 'all', 'a', 'good', 'night!']];
    const times = portrait ? [WORDS[0].slice(0, 2), WORDS[0].slice(2), WORDS[1].slice(0, 3), WORDS[1].slice(3)] : WORDS;
    const [hx, hy] = anchors.top;
    const top = cam.y0 + (portrait ? 0.1 : 0.04) * cam.H, bottom = hy - (portrait ? 6 : 3.5);
    const availH = bottom - top - 1, availW = W * 0.94;
    const strs = lines.map(l => l.join(' '));
    const maxN = Math.max(...strs.map(s => s.length));
    let sc = 3;
    while (sc > 1 && ((maxN + 2) * sc * cw > availW || (lines.length * sc * 1.25 + 1.5) * chh > availH)) sc--;
    const lh = sc * 1.25 * chh;
    const bh = lh * lines.length + 1.5 * chh, bw = (maxN + 2) * sc * cw;
    const cx = Math.max(cam.x0 + bw / 2 + 1, Math.min(cam.x0 + W - bw / 2 - 1, hx));
    const by = bottom - bh;
    bubbleBox(R, cx, by, bw, bh, hx + 1, hy - 0.5, a, 0.7 + 0.3 * ss(T.speech, T.speech + 0.25, t));
    if (a < 0.9) return;
    for (let i = 0; i < lines.length; i++) {
      let n = 0;
      for (let j = 0; j < lines[i].length; j++) if (t >= times[i][j]) n = j + 1;
      if (!n) continue;
      const str = lines[i].slice(0, n).join(' ');
      const ly = by + 0.75 * chh + lh * (i + 0.5);
      R.label(str, cx - strs[i].length * sc * cw / 2, ly, 0, [1.0, 0.88, 0.6], { scale: sc });
    }
  }
}
function hoText(R, t, cam, portrait, anchors) {
  if (t < HO_T[0] - 0.05 || t > T.nose - 0.05) return;
  const fade = 1 - ss(T.nose - 0.5, T.nose - 0.05, t);
  const W = cam.W, H = cam.H;
  const font = { font: 'Georgia, "Times New Roman", serif', weight: 'bold' };
  const headY = anchors ? anchors.top[1] : -15;
  const zoneTop = cam.y0 + 0.06 * H, zoneBot = headY - 3;
  const pos = portrait
    ? [[-0.24, 0.22], [0.24, 0.5], [-0.12, 0.8]]
    : [[-0.3, 0.45], [0, 0.25], [0.3, 0.5]];
  const base = portrait ? Math.min(W * 0.26, 11) : Math.min(W * 0.13, (zoneBot - zoneTop) * 0.55);
  for (let i = 0; i < 3; i++) {
    const d = t - HO_T[i];
    if (d < 0) continue;
    const pop = d < 0.35 ? 1 + 0.35 * Math.sin(d / 0.35 * Math.PI) * (1 - d / 0.35) : 1;
    const sc = ss(0, 0.12, d) * pop;
    const size = base * (0.55 + 0.45 * sc);
    const x = cam.x0 + W * (0.5 + pos[i][0]), y = lerp(zoneTop, zoneBot, pos[i][1]);
    const str = i === 2 ? 'HO!' : 'HO';
    const wob = Math.sin(d * 7 + i) * 0.25;
    R.glow(x, y + wob, size * 0.55, [1.0, 0.55, 0.15], 0.35 * fade * sc);
    for (const [ox, oy] of [[-0.8, -0.8], [0.8, 0.8], [0.8, -0.8], [-0.8, 0.8]])
      R.text(str, x + ox * size * 0.06, y + wob + oy * size * 0.06, size, [0.45, 0.02, 0.04], Object.assign({ align: 'center', alpha: fade }, font));
    R.text(str, x, y + wob, size, [1.25, 0.95, 0.45], Object.assign({ align: 'center', alpha: fade }, font));
  }
}

// ---------- the dog (asleep on the rug; wakes when Santa lands) ----------
// A golden-brown dog lying down, facing the fireplace, in a red Christmas collar. Asleep, his
// chin rests on his front paws and his side rises and falls; awake, his head comes up to watch
// Santa, his tail thumps the rug and he pants. The HO HO HOs make his ears jump.
const DOG = { x: 13.8, y: 3.9, k: 1.15 };   // on the rug, right of the hearth, where you can see him
function dogAwake(t) {
  return ss(T.land + 0.05, T.land + 0.4, t) * (1 - ss(35.8, 36.6, t)) + 0.5 * bump(t, HO_T[0], HO_T[0] + 0.7);
}
function dog(R, t, S) {
  const { x, y } = DOG, aw = dogAwake(t);
  const L0 = lightAt(x, y - 2), L = [0.25 + 0.75 * L0[0], 0.22 + 0.75 * L0[1], 0.2 + 0.75 * L0[2]];   // keep him visible
  // a light golden coat with a dark ear, so as text he stands out from the red rug and dark floor
  const fur = mulc([0.95, 0.66, 0.32], L), furD = mulc([0.6, 0.36, 0.15], L), furL = mulc([1.0, 0.9, 0.68], L);
  const earC = mulc([0.32, 0.15, 0.05], L), dark = mulc([0.06, 0.04, 0.03], L);
  // features placed as characters once the head is big enough
  const feat = (lx, ly, ch, col, uni, bg) => R.mark(lx, ly, ch, col, { size: 2.4, min: 5, uni, bg, expect: col });
  const br = 1 + 0.06 * Math.sin(t * 2.2) * (1 - aw);           // breathing while asleep
  R.push(); R.translate(x, y); R.scale(DOG.k); R.translate(-x, -y);
  const hop = 0.25 * bump(t, HO_T[0], HO_T[0] + 0.3) + 0.25 * bump(t, HO_T[1], HO_T[1] + 0.3) + 0.25 * bump(t, HO_T[2], HO_T[2] + 0.3);
  ell(R, x + 0.5, y + 0.1, 4.6, 0.6, [0, 0, 0], 0.35);
  // tail: lies still while he sleeps, wags (and thumps) when he's awake
  const wag = aw * Math.sin(t * (13 + 5 * hop)) * (0.6 + 0.4 * aw);
  const tb = [x + 3.6, y - 1.0], ta = -0.25 + wag * 0.9;
  const tm = [tb[0] + Math.cos(ta) * 1.4, tb[1] - 0.2 - Math.sin(ta) * 1.4 * 0.5 - aw * 0.5];
  const tt = [tm[0] + Math.cos(ta * 1.4) * 1.3, tm[1] - Math.sin(ta * 1.4) * 0.9 - aw * 0.6];
  R.polyline([tb, tm, tt], 0.42, fur);
  R.circle(tt[0], tt[1], 0.36, furL);
  // body, haunch, front legs reaching toward the fire
  ell(R, x + 0.9, y - 1.15 * br, 3.1, 1.3 * br, fur);
  ell(R, x + 0.6, y - 0.55, 2.4, 0.5, furL, 0.7);               // lighter belly
  ell(R, x + 2.7, y - 1.0, 1.35, 1.05, furD, 0.8);              // haunch
  ell(R, x + 3.2, y - 0.25, 1.0, 0.32, furD);                   // hind paw
  for (const [dy, c] of [[-0.55, furD], [-0.25, fur]]) {
    R.capsule(x - 0.6, y + dy - 0.1, x - 3.3, y + dy + 0.05, 0.4, c);
    ell(R, x - 3.45, y + dy + 0.08, 0.55, 0.38, furL);
  }
  // head: chin on the paws asleep; up and watching when awake
  const look = S && S.vis ? Math.max(-1, Math.min(1, (S.x - x) / 10)) : -0.3;
  const hx = x - 2.3 + aw * (0.4 + 0.2 * look), hy = y - 1.35 - aw * 1.55 - hop * 0.3;
  const tilt = aw * 0.12 * Math.sin(t * 0.9) - (1 - aw) * 0.1;
  R.push(); R.translate(hx, hy); R.rotate(tilt);
  R.capsule(0.6, 0.5, 1.5, 1.4, 0.95 * (0.6 + 0.4 * aw), fur);   // neck
  ell(R, 0, 0, 1.2, 1.0, fur);                                  // skull
  ell(R, -1.15, 0.32, 0.95, 0.58, furL);                        // muzzle
  ell(R, 0.15, -0.45, 0.7, 0.35, furL, 0.35);
  R.circle(-1.98, 0.12, 0.3, dark);                              // nose
  R.circle(-2.05, 0.02, 0.09, mulc([0.8, 0.8, 0.8], L), 0.8);
  R.capsule(-1.7, 0.66, -0.75, 0.72, 0.09, furD);                // mouth line
  // panting tongue when awake
  if (aw > 0.4) {
    const pant = 0.5 + 0.5 * Math.sin(t * 9);
    ell(R, -1.15, 0.95 + 0.15 * pant, 0.28, 0.32 + 0.18 * pant, mulc([0.95, 0.4, 0.45], L), cl((aw - 0.4) / 0.3));
  }
  // floppy ear (it flips up on each HO)
  const ear = 0.6 * hop;
  R.ellipse(0.55 - ear * 0.2, 0.35 - ear * 0.6, 0.5, 1.05, earC, 1, 0.25 - ear * 1.6);
  feat(-1.98, 0.12, 'o', dark, '•', furL);
  // eye: shut asleep, open (with a glint) awake, blinking now and then
  const blink = aw > 0.5 && fract(t / 3.4) < 0.05;
  if (aw > 0.5 && !blink) {
    R.circle(-0.35 + look * 0.04, -0.22, 0.22, dark);
    R.circle(-0.42, -0.3, 0.07, mulc([1, 1, 1], L));
    feat(-0.35, -0.22, 'o', dark, '•', fur);
  } else { R.capsule(-0.6, -0.18, -0.15, -0.14, 0.08, dark); feat(-0.38, -0.16, '-', dark, undefined, fur); }
  R.pop();
  // red Christmas collar with a gold tag
  R.capsule(hx + 0.55, hy + 0.85, hx + 1.25, hy + 1.65, 0.24, mulc([0.85, 0.08, 0.1], L));
  R.circle(hx + 0.75, hy + 1.45, 0.2, mulc([1.0, 0.82, 0.3], L));
  R.pop();
}

// ---------- the dog as hand-drawn text (text edition) ----------
// Rasterized, a lying dog is only a few rows tall and reads as a lump, so where the room is shown
// big enough he is drawn as ASCII art instead: a golden coat (cell backgrounds) with dark line
// characters on it. Map keys: e edge (gold on dark), b coat, l light coat (muzzle, paws), d darker
// coat (haunch), k ear, n nose, y eye, p tongue, r collar, g its tag, t tail; a space in the map leaves the scene showing.
const DOG_ASLEEP = [
  ['      _.--._', '      eeeeee'],
  ['    .\'      `.___________', '    eebbbbbbeeeeeeeeeeeee'],
  ['   / -  .-.  \\           `-.', '   ebybbkkkbbbbbbbbbbbbbbeee'],
  [' o\'    (   )  )     .--.     \\', ' nllllbkkkkkbrbbbbbbdddddbbbbe'],
  ['  `-.__ \\ / o/\'    (    )   )~', '  eeelllkkkbgbbbbbbddddddbbbet'],
  ['    (___)(___)___\\___(__)___/', '    llllllllllbbbbbbbllllbbbe'],
];
const DOG_AWAKE = [
  ['      _.--._', '      eeeeee'],
  ['    .\'      `.', '    eebbbbbbee'],
  ['   / o  .-.  \\___________', '   ebybbkkkbbbeeeeeeeeeee'],
  [' o\'    (   )  )         `-.', ' nllllbkkkkkbrbbbbbbbbbbbee'],
  ['  `-v._ \\ / o/\'    .--.     \\', '  eepellkkkbgbbbbbbddddbbbbbe'],
  ['        |  |      (    )    )', '        ebbbbbbbbbddddddbbbbe'],
  ['        (__)____\\___(__)___/', '        llllbbbbbbbbllllbbbe'],
];
// the wagging tail, drawn at the rump when he's awake: [row, col, text]
const DOG_TAIL = [[[4, 29, '/'], [3, 30, '/']], [[4, 29, '_'], [4, 30, '_']], [[5, 29, '\\'], [6, 30, '\\']]];
const DOG_W = 31;
// cells the dog's sprite starts at, or null when the room is too small on screen for it
function dogCells(cam) {
  const [a] = cam.cell(DOG.x - 6.5, DOG.y), [b, by] = cam.cell(DOG.x + 7.5, DOG.y + 0.4);
  if (b - a < 26 || b - a > 40) return null;   // too small for the sprite, or close enough that the drawn dog reads
  return [Math.round((a + b) / 2 - DOG_W / 2 + 1), by];
}
function dogSprite(grid, cam, t, S) {
  const at = dogCells(cam);
  if (!at) return;
  const aw = dogAwake(t), awake = aw > 0.5;
  const L0 = lightAt(DOG.x, DOG.y - 2), L = [0.3 + 0.7 * L0[0], 0.27 + 0.7 * L0[1], 0.25 + 0.7 * L0[2]];
  const br = awake ? 1 : 1 + 0.07 * Math.sin(t * 2.2);            // asleep, his coat swells with each breath
  const C = (c, k = 1) => pk(mulc(c, L), k);
  const fur = C([0.72, 0.5, 0.26], br), furL = C([0.95, 0.8, 0.56], br), line = C([0.18, 0.08, 0.02]);
  const gold = C([1.0, 0.85, 0.5]), dark = pk([0.04, 0.03, 0.025]);
  const K = {
    e: [gold, dark], t: [gold, dark], b: [line, fur], l: [line, furL], k: [C([1.0, 0.8, 0.5]), C([0.36, 0.17, 0.06])],
    n: [pk([0.02, 0.02, 0.02]), furL], y: [pk([0.02, 0.02, 0.02]), fur], p: [C([1.0, 0.45, 0.55]), dark],
    r: [C([1.0, 0.85, 0.3]), C([0.8, 0.07, 0.08])], g: [C([1.0, 0.88, 0.35]), C([0.8, 0.07, 0.08])],
    d: [line, C([0.56, 0.37, 0.17], br)],
  };
  const hop = [0, 1, 2].some(i => t > HO_T[i] && t < HO_T[i] + 0.25) ? 1 : 0;
  const rows = awake ? DOG_AWAKE : DOG_ASLEEP;
  const x0 = at[0], y0 = at[1] - rows.length + 1 - hop;
  const blink = fract(t / 3.4) < 0.05;
  rows.forEach(([txt, map], r) => {
    const cs = [...txt];
    for (let c = 0; c < cs.length; c++) {
      const k = map[c];
      if (!k || k === ' ') continue;
      let ch = cs[c];
      if (k === 'y' && awake && blink) ch = '-';
      if (k === 'p') ch = Math.sin(t * 9) > 0 ? 'v' : 'V';
      grid.put(x0 + c, y0 + r, ch, K[k][0], K[k][1]);
    }
  });
  if (awake) {
    const f = DOG_TAIL[[0, 1, 2, 1][Math.floor(t * (6 + 4 * hop)) % 4]];
    for (const [r, c, ch] of f) grid.put(x0 + c, y0 + r, ch, gold, dark);
  } else {
    // Zzz drifting up from his head
    for (let i = 0; i < 3; i++) {
      const ph = fract(t * 0.35 + i / 3);
      grid.over(x0 + 10 + Math.round(ph * 4 + Math.sin(ph * 6 + i) * 0.6), y0 - 1 - Math.round(ph * 4), ph < 0.5 ? 'z' : 'Z', pk([0.85, 0.85, 1.0], 0.9 * Math.sin(ph * Math.PI)));
    }
  }
}

// ---------- raster sparkles ----------
function sparkle(R, x, y, size, col, a) {
  if (a <= 0.02) return;
  R.capsule(x - size, y, x + size, y, size * 0.16, col, a);
  R.capsule(x, y - size * 1.3, x, y + size * 1.3, size * 0.16, col, a);
  R.glow(x, y, size * 0.45, col, 0.5 * a);
}
function sparkles(R, t) {
  for (let k = 0; k < 4; k++) {
    const d = t - fillTime(k);
    if (d < 0 || d > 1.2) continue;
    for (let i = 0; i < 7; i++) {
      const a = h1(k * 20 + i + 0.25) * Math.PI * 2, r = 1.2 + d * (2.5 + 3 * h1(k * 20 + i + 0.75));
      const x = STOCK[k] + Math.cos(a) * r, y = HOOK_Y - 0.5 + Math.sin(a) * r * 0.8 - d * 1.2;
      const tw = 0.5 + 0.5 * Math.sin(d * 18 + i * 2);
      sparkle(R, x, y, 0.55 + 0.35 * tw, [1.4, 1.2, 0.7], (1 - d / 1.2) * (0.6 + 0.4 * tw));
    }
  }
  if (t > T.rise - 0.1 && t < T.gone + 2) {
    for (let i = 0; i < 30; i++) {
      const ts = T.rise + i * 0.035, d = t - ts;
      if (d < 0 || d > 1.7) continue;
      const u = Math.min(1, (ts - T.rise) / (T.gone - T.rise));
      const y0 = -34 * u * u - 5;
      const a = i * 1.3 + d * 7, r = 1.5 + d * 3.2;
      const x = Math.cos(a) * r * 1.5, y = y0 + 1 + d * 2.2 + Math.sin(a) * 0.6;
      if (y > -0.8 || y < FP.top - 0.5) continue;
      const c = i % 3 ? [1.5, 1.15, 0.5] : [1.4, 1.4, 1.4];
      sparkle(R, x, y, 0.5 + 0.3 * h1(i), c, 1 - d / 1.7);
    }
  }
}

// ---------- glyph overlays (sparkles) ----------
const SPK = ['✦', '✧', '⋆', '·', '✶'];
function overlays(grid, cam, t, S, anchors) {
  const put = (wx, wy, ch, c, k = 1) => { const [cx, cy] = cam.cell(wx, wy); grid.over(cx, cy, ch, pk(c, k)); };
  // stocking sparkles
  for (let k = 0; k < 4; k++) {
    const d = t - fillTime(k);
    if (d < 0 || d > 1.1) continue;
    for (let i = 0; i < 9; i++) {
      const a = h1(k * 20 + i) * Math.PI * 2, r = 1.5 + d * (3 + 3 * h1(k * 20 + i + 0.5));
      const x = STOCK[k] + Math.cos(a) * r, y = HOOK_Y - 1 + Math.sin(a) * r * 0.8 - d * 1.5;
      if (fract(d * 6 + h1(i)) < 0.25 && d > 0.6) continue;
      put(x, y, SPK[i % 4], [1, 0.9, 0.5], 1 - d / 1.1 * 0.5);
    }
  }
  // the dog's Zzz
  if (dogAwake(t) < 0.1 && !dogCells(cam)) for (let i = 0; i < 3; i++) {
    const ph = fract(t * 0.35 + i / 3);
    put(DOG.x - 3.0 + ph * 2.2 + Math.sin(ph * 6 + i) * 0.4, DOG.y - 3.2 - ph * 5, ph < 0.5 ? 'z' : 'Z', [0.85, 0.85, 1.0], 0.9 * Math.sin(ph * Math.PI));
  }
  // star on the tree
  if (Math.sin(t * 2.4) > 0.6) put(TREE.x, TREE_TOP - 0.8, '✦', [1, 1, 0.85]);
  // eye twinkle
  if (anchors && S.pose.twinkle > 0.5) put(anchors.eye[0] + 0.6, anchors.eye[1] - 0.6, '✧', [1, 1, 0.9]);
  // the rise: a spiral of sparkles following him up the flue
  if (t > T.rise - 0.1 && t < T.gone + 1.8) {
    for (let i = 0; i < 26; i++) {
      const ts = T.rise + i * 0.04, d = t - ts;
      if (d < 0 || d > 1.6) continue;
      const u = Math.min(1, (ts - T.rise) / (T.gone - T.rise));
      const y0 = -34 * u * u - 6;
      const a = i * 1.3 + d * 7, r = 2 + d * 3;
      const x = Math.cos(a) * r * 1.4, y = y0 + 1.5 + d * 2.5 + Math.sin(a) * 0.6;
      if (y > -0.5) continue;
      put(x, y, SPK[i % 5], i % 3 ? [1, 0.85, 0.45] : [1, 1, 1], 1 - d / 1.6 * 0.6);
    }
  }
  // HO HO HO sparks
  if (S.ho) for (let i = 0; i < 3; i++) {
    const d = t - HO_T[i];
    if (d < 0 || d > 0.8) continue;
    for (let j = 0; j < 4; j++) {
      const a = (j / 4 + i * 0.1) * Math.PI * 2;
      const x = cam.x0 + cam.W * 0.5 + Math.cos(a) * (cam.W * 0.3) * (0.5 + d), y = cam.y0 + cam.H * 0.2 + Math.sin(a) * 4 * (0.5 + d);
      put(x, y, '✦', [1, 0.85, 0.4], 1 - d);
    }
  }
}

// ---------- debug: a lineup of poses (?santatest) ----------
function santaTest(ctx, grid, t, L, e) {
  const R = ctx.raster;
  const z = Number(ctx.params.get('z')) || 1;
  const cam = camera(R, L, e.mode, 0, -12, z);
  R.vgrad([[-40, [0.15, 0.2, 0.3]], [10, [0.3, 0.25, 0.2]]]);
  const poses = [
    { face: 'front' }, { face: 'front', walk: 1.2, mouth: 0.8, belly: 0.8 }, { face: 'right', walk: 0.8, sack: true },
    { face: 'left', reachR: [-2, -16], holdR: 'cookie', lean: 0.3 }, { face: 'front', crouch: 1, sack: true, armL: 2.7, armR: 2.7 },
    { face: 'front', fingerNose: 1, wink: 1, twinkle: 1 }, { face: 'right', reachR: [0, -20], holdR: 'gift', sack: true },
  ];
  const xs = [-33, -22, -11, 0, 11, 22, 33];
  poses.forEach((p, i) => drawSanta(R, xs[i], 0, 0.75, Object.assign({ soot: i === 4 ? 1 : 0 }, p)));
  const sm = [{ face: 'right', walk: t * 6, sack: true }, { face: 'left', walk: t * 6 + 1, sack: true }, { face: 'front', sack: true, crouch: 0.5 }];
  sm.forEach((p, i) => drawSanta(R, -30 + i * 6, 9, 0.3, p));
  sm.forEach((p, i) => drawSanta(R, 0 + i * 8, 9, 0.45, p));
  // the four cookies, face on and on the plate, whole and bitten
  for (let k = 0; k < 4; k++) {
    cookieDraw(R, -13.5 + k * 9, -31, 2.2, [1, 1, 1], 0.97, k, 0);
    cookieDraw(R, -13.5 + k * 9, -25, 2.2, [1, 1, 1], 0.97, k, 2);
    cookieDraw(R, -13.5 + k * 9, -20.5, 1.5, [1, 1, 1], 0.55, k, 0);
  }
  toText(R, grid, e);
}

// ---------- the chapter ----------
// the room's big surfaces are drawn in dimmer characters, so Santa and what he's doing stand out
const DIM = [];
DIM[MAT.BRICK] = 0.5; DIM[MAT.WALL] = 0.55; DIM[MAT.WOOD] = 0.55; DIM[MAT.CLOTH] = 0.6;

export const interiorChapter = {
  name: 'interior',
  era: () => E,
  draw(ctx, grid, t, L, e) {
    const R = ctx.raster;
    const portrait = L.portrait;
    if (ctx.params && ctx.params.has('santatest')) return santaTest(ctx, grid, t, L, e);
    const [cx, cy, z] = camAt(portrait ? CAM_P : CAM_L, t);
    const cam = camera(R, L, e.mode, cx, cy, z);
    setupLights(t);
    const S = santaPose(t);
    const st = { cookies: S.cookies, glassOnTable: S.glassOnTable, glassLevel: S.glassLevel };

    buildLight(R);
    const key = [R.x0, R.y0, R.ux, R.uy, R.w, R.h].join(',');
    if (key !== ST.key) { buildStatic(R); ST.key = key; }
    composite(R);
    snow(R, t);
    firebox(R, t);
    sootFall(R, t);
    let anchors = null;
    if (S.vis && S.inFire) {
      anchors = drawSantaNow(R, S);
      // he is inside the chimney: put the bricks and mantel back over everything outside the opening
      const s = santaScale(S.fy);
      const [ax, bx, ay, by] = span(R, S.x - 13.5 * s, S.fy - 26 * s, S.x + 13.5 * s, S.fy + 1);   // wide enough for a raised arm
      if (ax <= bx && ay <= by) composite(R, ax, bx, ay, by, true);
    }
    candleFlames(R, t);
    garlandLights(R, t);
    stockings(R, t);
    treeLights(R, t);
    tableCandle(R, t);
    tableDynamic(R, st);
    crumbs(R, t);
    const dogText = !!dogCells(cam);
    if (!dogText) outlined(R, DOG.x - 6.5, DOG.y - 7.5, DOG.x + 8, DOG.y + 1.2, () => dog(R, t, S));
    if (S.vis && !S.inFire) anchors = drawSantaNow(R, S);
    // soot clouds
    puff(R, t, T.land, 0, -1.2, 34, 1, 10, [0.32, 0.29, 0.28]);
    puff(R, t, T.rise + 0.15, 0, -3, 22, 0.7, 30, [0.3, 0.27, 0.26], 0.45);
    brushDust(R, t, S);
    // warm glow over the hearth and room light
    const f = flick(t) * fireBoost(t);
    R.glow(0, -2.5, 6.5, [0.45, 0.17, 0.04], 0.45 * f);
    if (t > T.rise && t < T.gone + 1.5) R.glow(0, Math.max(-10.5, -3 - (t - T.rise) * 8), 3.2, [1, 0.75, 0.35], 0.6 * bump(t, T.rise, T.gone + 1.5));
    sparkles(R, t);
    speech(R, t, cam, S, anchors, portrait);
    hoText(R, t, cam, portrait, anchors);

    toText(R, grid, e, { dim: DIM });
    if (dogText) dogSprite(grid, cam, t, S);
    overlays(grid, cam, t, S, anchors);
  },
  hud: (t, e) => ({ year: 2026, spec: e.hud.join(' · '), color: '#ffd9a0', opacity: 0.75 * (1 - ss(2.5, 4.5, t)) }),
  fx: t => ({ bloom: 0.8, vig: 0.42, fade: ss(0, 0.8, t) * (1 - ss(DUR - 0.9, DUR, t)) }),
  done: t => t >= DUR,
};
