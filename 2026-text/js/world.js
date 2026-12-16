// The flight: timeline of years, speed, the path the team flies, and the
// scenery below it. Everything is deterministic and a function of time.
import { PRE, GROUND_Y } from './layout.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
export const h2 = (a, b) => hash(Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663));
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(h2(i, seed), h2(i + 1, seed), u);
}

// ---------- years ----------
export const YS = {};
{
  let t = 0;
  YS[1989] = 0; t = 9;
  for (let y = 1990; y <= 2026; y++) { YS[y] = t; t += y < 2020 ? 2.6 : 3.2; }
}
export const T_LAND = YS[2026] + 6;      // begin the descent to the roof
export const T_STOP = T_LAND + 6.5;      // team stands on the roof
export const T_END = T_STOP + 11;        // Santa is down the chimney
export function yearAt(t) {
  let y = 1989;
  while (y < 2026 && t >= YS[y + 1]) y++;
  return y;
}
export function yearFloat(t) {
  const y = yearAt(t);
  if (y >= 2026) return 2026;
  return y + (t - YS[y]) / (YS[y + 1] - YS[y]);
}

// ---------- speed & lead position (lead = Rudolph's left edge) ----------
const DT = 1 / 120;
const N = Math.ceil((T_END + 2) / DT);
const XT = new Float64Array(N + 1);
function speed(t) {
  let v = 13 + 0.55 * (yearFloat(t) - 1989);
  v *= smooth(0, 2.8, t);
  if (t > T_LAND) v *= 1 - smooth(T_LAND, T_STOP, t);
  return v;
}
{
  XT[0] = PRE.rudolphX;
  for (let i = 1; i <= N; i++) XT[i] = XT[i - 1] + speed((i - 0.5) * DT) * DT;
}
export function leadX(t) {
  const f = clamp(t, 0, N * DT) / DT, i = Math.min(N - 1, Math.floor(f));
  return lerp(XT[i], XT[i + 1], f - i);
}
export function tOfX(x) {
  if (x <= XT[0]) return 0;
  let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (XT[m] < x) lo = m; else hi = m; }
  return (lo + (x - XT[lo]) / Math.max(1e-9, XT[hi] - XT[lo])) * DT;
}
export const speedAt = speed;
export const X_STOP = leadX(T_STOP);

// ---------- formation ----------
// element: {x: offset of left edge from lead, w, kind, back}
export const FORM_TEXT = [
  { x: -54, w: 17, kind: 'sleigh' },
  ...[-34, -26, -18, -10].flatMap((x, i) => [{ x: x + 2, w: 7, kind: 'deer', back: true, pair: i }, { x, w: 7, kind: 'deer', pair: i }]),
  { x: 0, w: 7, kind: 'deer', rudolph: true },
];
export const FORM_PIX = [
  { x: -66, w: 20, kind: 'sleigh' },
  ...[-44, -33, -22, -11].flatMap((x, i) => [{ x: x + 2.5, w: 9, kind: 'deer', back: true, pair: i }, { x, w: 9, kind: 'deer', pair: i }]),
  { x: 0, w: 9, kind: 'deer', rudolph: true },
];
export const formCenter = text => (text ? -23.5 : -28.5);

// ---------- altitude path ----------
// the team's feet are at world y = PRE.feetY - alt(x)
const X_TO = PRE.rudolphX + 26;          // leaves the ground here
export const LAND = { ridgeY: 8 };      // landing roof ridge (world y)
export const ALT_LAND = PRE.feetY - LAND.ridgeY;

// ---------- the landing house, in perspective ----------
// A gable-front house like its neighbours, seen from the corner: its ridge runs
// away from us toward a vanishing point off to the right, so the whole team
// stands along it in a line, each a little further off and smaller, partly
// hidden by the one in front.
// A point on the house's front (x, y) at depth scale s (1 at the front, smaller
// further back) is drawn at V + (P - V) * s.
{
  const L = LAND;
  L.w = 32; L.roofH = 12;                          // the front gable
  L.ax = X_STOP - 74; L.ay = L.ridgeY;             // its apex
  L.vx = L.ax + 80; L.vy = GROUND_Y - 9;           // the vanishing point, at the eye's height
  L.R = Math.hypot(L.vx - L.ax, L.vy - L.ay);      // apex to vanishing point
  L.ux = (L.vx - L.ax) / L.R; L.uy = (L.vy - L.ay) / L.R;
  L.x0 = -66; L.d0 = 18;                           // the sleigh's back end stands this far along the ridge
  L.chimD = 3.5;                                   // the chimney, between the front gable and the sleigh
  L.k = 0.85;
  L.slope = L.uy / L.ux;                           // the ridge's slope on screen                                      // standing, they close up: each partly hides the next
}
// a front-plane point (x, y) seen at depth scale s
export const proj = (x, y, s) => [LAND.vx + (x - LAND.vx) * s, LAND.vy + (y - LAND.vy) * s];
// the point d world units back along the ridge from the front apex, and its scale
export const onRidge = d => ({ x: LAND.ax + d * LAND.ux, y: LAND.ay + d * LAND.uy, s: 1 - d / LAND.R });
// how far back along the ridge a formation offset x (FORM_PIX) stands: each step
// back is a share (LAND.k) of the formation spacing at that spot's own scale
export const ridgeD = x => LAND.R - (LAND.R - LAND.d0) * Math.exp(-LAND.k * (x - LAND.x0) / LAND.R);
// the ridge's height at screen x
export const ridgeYAt = x => LAND.ay + (x - LAND.ax) * LAND.uy / LAND.ux;
// where a member of the team stands on the ridge: left edge x, feet y, scale s
export function ridgeSpot(el) {
  const p = onRidge(ridgeD(el.x));
  let fy = ridgeYAt(p.x + el.w * p.s / 2);
  if (el.back) fy -= 1.8 * p.s;
  return { x: p.x, fy, s: p.s };
}
// the house reaches back a little past Rudolph
LAND.backS = onRidge(ridgeD(0) + 7).s;
function amp(y) {
  if (y <= 1990) return 1.2;
  if (y <= 1995) return 2.5;
  if (y <= 2004) return lerp(3, 5, (y - 1996) / 8);
  if (y <= 2019) return lerp(5, 7.5, (y - 2005) / 14);
  return 8.5;
}
export function alt(x) {
  const t = tOfX(x), y = yearFloat(t);
  const a = amp(y);
  const wave = Math.sin(x / 31) * 0.65 + Math.sin(x / 13.7 + 1.3) * 0.35;
  let h = lerp(16, 22, smooth(YS[1990] + 1, YS[1992], t)) + a * wave;
  if (y >= 2016) h += Math.sin(x / 70 + 2) * 3 * smooth(2016, 2019, y);
  const up = smooth(X_TO, X_TO + 95, x);
  h = lerp(0, h, up);
  // landing on the long roof
  const xl0 = X_STOP - 74, desc = 150;
  const k = smooth(xl0 - desc, xl0, x);
  h = lerp(h, ALT_LAND, k);
  return h;
}
export const feetY = x => PRE.feetY - alt(x);

// ---------- scenery ----------
// near layer moves with the camera; far layers are in their own coordinates (parallax)
export const WALL = [[0.55, 0.16, 0.12], [0.75, 0.7, 0.58], [0.32, 0.45, 0.62], [0.36, 0.5, 0.34], [0.85, 0.84, 0.8], [0.62, 0.42, 0.25], [0.5, 0.3, 0.45]];
const ROOF = [[0.18, 0.16, 0.17], [0.3, 0.18, 0.14], [0.2, 0.24, 0.3], [0.26, 0.26, 0.24]];
export const LIGHTS = [[1, 0.2, 0.15], [0.2, 1, 0.3], [0.25, 0.45, 1], [1, 0.85, 0.2], [1, 0.4, 0.9], [1, 1, 1]];

function makeHouse(r, x, scale = 1, far = false) {
  const w = Math.round((12 + r() * 7) * scale), wallH = (7 + r() * 3) * scale, roofH = (4.5 + r() * 3) * scale;
  return {
    type: 'house', x, w, wallH, roofH, far,
    wall: WALL[(r() * WALL.length) | 0], roof: ROOF[(r() * ROOF.length) | 0],
    chimney: r() < 0.75 ? 0.2 + r() * 0.55 : -1,
    door: r() < 0.5 ? 0.25 : 0.62,
    lights: r() < 0.85, lightSet: (r() * 4) | 0, wreath: r() < 0.7,
    snowman: r() < 0.3, decoDeer: r() < 0.25, inflatable: r() < 0.15,
    seed: (r() * 1e9) | 0,
  };
}
function makeTree(r, x, scale = 1, far = false) {
  return { type: 'tree', x, w: (5 + r() * 4) * scale, h: (8 + r() * 7) * scale, lit: r() < 0.35, far, seed: (r() * 1e9) | 0 };
}

export const SCENE = (() => {
  const r = rng(1989);
  const near = [], far = [];
  let x = 236;
  const end = X_STOP + 260;
  const nearEnd = X_STOP - 120;
  while (x < end) {
    if (x > nearEnd && x < X_STOP + 40) { x = X_STOP + 40; continue; }
    const k = r();
    if (k < 0.55) { const h = makeHouse(r, x); near.push(h); x += h.w + 4 + r() * 10; }
    else if (k < 0.85) { const n = 1 + ((r() * 3) | 0); for (let i = 0; i < n; i++) { const t = makeTree(r, x); near.push(t); x += t.w * 0.8 + r() * 3; } x += 4 + r() * 6; }
    else { near.push({ type: 'lamp', x, seed: (r() * 1e9) | 0 }); x += 6 + r() * 8; }
  }
  // far layer coordinates: farX = worldX - camX*(1-p) ... we store in layer space directly
  let fx = 60;
  while (fx < end * 0.6 + 200) {
    const k = r();
    if (k < 0.5) { const h = makeHouse(r, fx, 0.65, true); far.push(h); fx += h.w + 2 + r() * 8; }
    else { const t = makeTree(r, fx, 0.7, true); far.push(t); fx += t.w + r() * 4; }
  }
  // the landing house: a gable-front house like the rest, seen in perspective (see LAND)
  // keep the street clear just past the landing house, so no neighbour's roof shows
  // behind its ridge (dropped after the fact, so the random scenery elsewhere stays as it was)
  for (let i = near.length - 1; i >= 0; i--) if (near[i].x >= X_STOP + 40 && near[i].x < X_STOP + 58) near.splice(i, 1);
  const landing = {
    type: 'house', landing: true, x: LAND.ax - LAND.w / 2, w: LAND.w, wallH: GROUND_Y - LAND.ridgeY - LAND.roofH, roofH: LAND.roofH,
    wall: [0.55, 0.17, 0.13], roof: [0.2, 0.17, 0.18], chimney: -1,
    door: 0.5, lights: true, lightSet: 0, wreath: true, snowman: true, decoDeer: true, inflatable: false, seed: 2026,
  };
  near.push(landing);
  near.sort((a, b) => a.x - b.x);
  return { near, far, landing };
})();
