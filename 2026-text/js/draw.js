// Procedural drawing for the raster eras (1991+): sky, moon, hills, houses,
// trees, reindeer, sleigh. Everything is drawn in world units into a Raster
// and only becomes characters at the end. `D` (detail) runs 0..1 over 1996–2026.
import { GROUND_Y } from './layout.js';
import { h2, hash, noise1, clamp, smooth, lerp, LIGHTS, LAND, proj, onRidge } from './world.js';
import { MAT } from './grid.js';

const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export { mul, mixc };

// one-pixel dot (additive or replace) at a world position
export function dot(R, wx, wy, col, a = 1, add = true) {
  const px = Math.floor((wx - R.x0) / R.ux), py = Math.floor((wy - R.y0) / R.uy);
  if (px < 0 || py < 0 || px >= R.w || py >= R.h) return;
  const o = py * R.w + px;
  if (add) { R.r[o] += col[0] * a; R.g[o] += col[1] * a; R.b[o] += col[2] * a; }
  else { R.r[o] += (col[0] - R.r[o]) * a; R.g[o] += (col[1] - R.g[o]) * a; R.b[o] += (col[2] - R.b[o]) * a; }
}

// ---------- sky ----------
export function sky(R, cam, e, t) {
  const g = GROUND_Y;
  R.mat = MAT.SKY;
  R.vgrad([[cam.y0, [0.004, 0.008, 0.045]], [g - 28, [0.02, 0.035, 0.13]], [g - 6, [0.07, 0.08, 0.24]], [g, [0.13, 0.12, 0.3]]]);
  R.mat = 0;
}

export function stars(R, cam, e, t, n = 140) {
  const span = cam.W * 1.25, top = cam.y0, bot = GROUND_Y - 8;
  for (let i = 0; i < n; i++) {
    const u = ((hash(i * 3 + 1) * span - cam.x0 * 0.05) % span + span) % span;
    const x = cam.x0 + u - cam.W * 0.12;
    const y = top + Math.pow(hash(i * 3 + 2), 1.4) * (bot - top);
    let b = 0.35 + 0.65 * hash(i * 3 + 3);
    if (e.f.twinkle) b *= 0.55 + 0.45 * Math.sin(t * (1.5 + hash(i) * 3) + i);
    const c = hash(i * 7) < 0.2 ? [0.8, 0.85, 1] : hash(i * 7) > 0.9 ? [1, 0.9, 0.7] : [1, 1, 1];
    dot(R, x, y, c, b, false);
  }
}

export function moon(R, x, y, r, e, t, k = 1) {
  if (e.f.moonGlow) R.glow(x, y, r * 2.2, [0.22, 0.24, 0.32], 0.55 * k, 2);
  R.mat = MAT.MOON;
  R.circle(x, y, r, [0.97 * k, 0.95 * k, 0.84 * k]);
  if (e.detail > 0.25) {
    const cr = [[-0.3, -0.25, 0.22], [0.35, 0.1, 0.18], [-0.05, 0.4, 0.14], [0.25, -0.45, 0.1], [-0.45, 0.2, 0.09]];
    for (const [a, b, s] of cr) R.circle(x + a * r, y + b * r, s * r, [0.84 * k, 0.82 * k, 0.74 * k], 0.85);
    R.ellipse(x + 0.12 * r, y + 0.1 * r, r * 0.95, r * 0.95, [0.6, 0.6, 0.62], 0.12);
  }
  R.mat = 0;
}

export function aurora(R, cam, e, t, k = 1) {
  const n = 26, vs = cam.W / 80;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const x = cam.x0 + u * cam.W * 1.1 - cam.W * 0.05;
    const wob = (Math.sin(u * 7 + t * 0.4) * 3 + Math.sin(u * 17 - t * 0.7) * 1.2) * vs;
    const y = cam.y0 + cam.H * 0.16 + wob;
    const a = (0.5 + 0.5 * Math.sin(u * 11 + t * 0.9)) * 0.12 * k;
    R.glow(x, y, 6 * vs, [0.1, 0.9, 0.5], a * 1.3, 4);
    R.glow(x, y - 6 * vs, 5 * vs, [0.45, 0.2, 0.9], a * 0.8, 4);
  }
}

// ---------- terrain ----------
export function hills(R, cam, e, t, layer, n) {
  const p = [0.12, 0.25, 0.4][layer];
  const base = GROUND_Y - 3 - layer * 0.6;
  const amp = [11, 8, 5][layer];
  const col = mixc([0.18, 0.22, 0.42], [0.42, 0.47, 0.68], layer / 2);
  const off = cam.x0 * (1 - p);
  R.mat = MAT.SNOW;
  R.fillBelow(x => { const lx = x - off; return base - (noise1(lx / 24, layer + 7) * 0.65 + noise1(lx / 9, layer + 17) * 0.35) * amp; }, col);
  R.mat = 0;
  // village lights on the far hills
  if (e.year >= 2005 && layer === 0) {
    for (let i = 0; i < 40; i++) {
      const lx = hash(i * 5 + 11) * 400;
      const x = ((lx - cam.x0 * p) % 400 + 400) % 400 + cam.x0 - 40;
      const hh = noise1((x - cam.x0 * (1 - p)) / 24, 7) * 0.65 + noise1((x - cam.x0 * (1 - p)) / 9, 17) * 0.35;
      const y = base - hh * amp + 1 + hash(i) * 2;
      dot(R, x, y, [1, 0.8, 0.4], 0.8, false);
    }
  }
}

export function ground(R, cam, e, t) {
  const y0 = GROUND_Y;
  R.mat = MAT.SNOW;
  R.rect(cam.x0 - 2, y0 - 0.4, cam.W + 4, cam.y0 + cam.H - y0 + 3, [0.72, 0.77, 0.92]);
  if (e.detail > 0.1) {
    R.rect(cam.x0 - 2, y0 + 3, cam.W + 4, cam.y0 + cam.H - y0, [0.6, 0.65, 0.84], 0.6);
    R.mat = 0;
    // sparkles in the snow
    if (e.year >= 2008) for (let i = 0; i < 50; i++) {
      const span = cam.W + 10;
      const x = cam.x0 + (((hash(i * 9 + 1) * 1000 - cam.x0) % span) + span) % span - 5;
      const y = y0 + 1 + hash(i * 9 + 2) * (cam.y0 + cam.H - y0);
      const b = Math.max(0, Math.sin(t * 3 + i * 1.7)) ** 8;
      if (b > 0.05) dot(R, x, y, [1, 1, 1], b, false);
    }
  }
  R.mat = 0;
}

// ---------- houses ----------
export function house(R, h, X, gy, e, t, opts = {}) {
  const far = !!opts.noLawn;
  const D = far ? Math.min(e.detail, 0.3) : e.detail, f = far ? Object.assign({}, e.f, { icicles: false, garland: false, interiors: false, smoke: e.f.smoke && D > 0.5 }) : e.f;
  const dim = opts.dim || 1;
  const wallTop = gy - h.wallH, ridgeY = wallTop - h.roofH;
  const wall = mul(h.wall, 0.55 * dim), roof = mul(h.roof, dim), snow = mul([0.86, 0.9, 1], dim);
  const ov = 1.2; // eave overhang
  const roofPts = [[X - ov, wallTop + 0.4], [X + h.w + ov, wallTop + 0.4], [X + h.w / 2, ridgeY]];
  // chimney (behind the roof)
  let chim = null;
  if (h.landing) { const p = onRidge(LAND.chimD); chim = { x: p.x - 2.4 * p.s, w: 4.8 * p.s, top: p.y - 6.5 * p.s, base: p.y + 1.5 * p.s, s: p.s }; }
  else if (h.chimney >= 0) {
    const cx = X + h.w * h.chimney;
    const slopeY = ridgeY + Math.abs(cx - (X + h.w / 2)) / (h.w / 2) * h.roofH;
    chim = { x: cx - 1, w: 2.2, top: Math.min(slopeY, ridgeY + h.roofH * 0.6) - 2.6 };
  }
  if (chim && !opts.chimneyFront && !opts.skipChimney) drawChimney(R, chim, ridgeY, dim, D);
  // the landing house reaches back in perspective: its side wall and roof first
  if (h.landing) houseDepth(R, h, X, gy, wallTop, ridgeY, wall, roof, snow, D, f, e, t);
  // walls
  R.mat = MAT.WOOD;
  R.rect(X, wallTop, h.w, h.wallH, wall);
  if (D > 0.3) {
    for (let y = wallTop + 1.2; y < gy; y += 1.2) R.rect(X, y, h.w, 0.12, mul(wall, 0.8), 0.7);
    R.rect(X, wallTop, h.w * 0.18, h.wallH, [0, 0, 0], 0.18);
  }
  // roof + snow
  R.mat = 0;
  R.poly(roofPts, roof);
  R.mat = MAT.SNOW;
  {
    const sx = h.w / 2 + ov, k = 0.55;
    R.poly([[X + h.w / 2, ridgeY - 0.4], [X + h.w / 2 + sx * k, ridgeY + h.roofH * k], [X + h.w / 2 - sx * k, ridgeY + h.roofH * k]], snow);
    if (D > 0.2) for (let i = -3; i <= 3; i++) {
      const x = X + h.w / 2 + i * sx * k / 3.5;
      R.circle(x, ridgeY + h.roofH * k - 0.1 + (i & 1) * 0.3, 0.55, snow);
    }
  }
  // snow along the eave
  R.rect(X - ov, wallTop + 0.1, h.w + ov * 2, 0.6, snow, 0.9);
  R.mat = 0;
  // windows
  const winC = mul([1, 0.78, 0.38], dim);
  const ws = h.landing ? 1.4 : 1;   // the big landing house has bigger windows and door
  const nW = Math.max(1, Math.floor((h.w - 4) / (5 * ws)));
  const dw = 2.4 * ws, doorX = X + h.w * h.door + 1.2 - dw / 2;
  // a tall house has two floors of windows; the door only cuts into the ground floor
  const floors = h.wallH > 14 ? [0.13, 0.52] : [0.28];
  for (let j = 0; j < nW * floors.length; j++) {
    const i = j % nW, fl = (j / nW) | 0, top = fl < floors.length - 1;
    const ww = 2.6 * ws, wh = Math.min(3 * ws, h.wallH * 0.34);
    const wx = X + 1.8 + (i + 0.5) * (h.w - 3.6) / nW - ww / 2;
    if (!top && Math.abs(wx + ww / 2 - doorX - dw / 2) < 3 * ws) continue;
    const wy = wallTop + h.wallH * floors[fl];
    const lit = h2(h.seed, j) < 0.8;
    if (lit && f.noseGlow && !far) R.glow(wx + ww / 2, wy + wh / 2, 2.2, [0.5, 0.33, 0.1], 0.45 * dim, 2);
    R.mat = lit ? MAT.GLASS : 0;
    R.rect(wx, wy, ww, wh, lit ? winC : mul([0.1, 0.12, 0.2], dim));
    R.mat = 0;
    if (lit && f.interiors && h2(h.seed, i + 9) < 0.5) {
      R.poly([[wx + 0.8, wy + wh], [wx + 1.9, wy + wh], [wx + 1.35, wy + 0.5]], [0.08, 0.32, 0.12]);
      dot(R, wx + 1.2, wy + wh * 0.6, [1, 0.2, 0.2], 1, false); dot(R, wx + 1.5, wy + wh * 0.8, [0.3, 0.6, 1], 1, false);
    }
    if (D > 0.15) {
      R.rect(wx + ww / 2 - 0.1, wy, 0.2, wh, mul(wall, 0.6));
      R.rect(wx, wy + wh / 2 - 0.1, ww, 0.2, mul(wall, 0.6));
      R.rect(wx - 0.3, wy + wh, ww + 0.6, 0.35, snow, 0.9);
    }
    if (f.garland && D > 0.8 && lit) R.capsule(wx - 0.3, wy - 0.2, wx + ww + 0.3, wy - 0.2, 0.35, [0.1, 0.4, 0.15]);
  }
  // door
  const dh = Math.min(4.6 * ws, h.wallH * 0.55);
  if (h.landing) R.rect(doorX - 0.5, gy - dh - 0.5, dw + 1, dh + 0.5, mul([0.85, 0.82, 0.74], dim));   // a painted frame
  R.rect(doorX, gy - dh, dw, dh, mul(h.landing ? [0.16, 0.3, 0.16] : [0.32, 0.12, 0.08], dim));
  if (h.landing) { R.mat = MAT.GLASS; R.rect(doorX + dw * 0.25, gy - dh + 0.6, dw * 0.5, 1.2, mul([1, 0.78, 0.38], dim)); R.mat = 0; }
  if (D > 0.2) dot(R, doorX + dw - 0.5, gy - dh / 2, [1, 0.85, 0.3], 1, false);
  if (f.wreath && h.wreath) {
    const cx = doorX + dw / 2, cy = gy - dh + 1.2 * ws;
    R.circle(cx, cy, 0.85, mul([0.1, 0.45, 0.15], dim));
    R.circle(cx, cy, 0.42, mul([0.32, 0.12, 0.08], dim));
    if (D > 0.3) R.circle(cx, cy + 0.75, 0.28, [0.9, 0.1, 0.1]);
  }
  // icicles
  if (f.icicles) {
    for (let x = X - 0.6; x < X + h.w + 0.6; x += 0.9) {
      const L = 0.5 + h2(h.seed + 3, Math.round(x * 3)) * 1.2;
      R.poly([[x - 0.18, wallTop + 0.6], [x + 0.18, wallTop + 0.6], [x, wallTop + 0.6 + L]], [0.8, 0.9, 1], 0.85);
    }
  }
  // lights along the eave (and the roof line)
  if (f.lights && h.lights) {
    const n = Math.floor((h.w + ov * 2) / 1.25);
    for (let i = 0; i <= n; i++) {
      const x = X - ov + i * (h.w + ov * 2) / n, y = wallTop + 0.75;
      const col = LIGHTS[(i + h.lightSet) % (D > 0.4 ? 6 : 4)];
      const on = D > 0.5 ? 0.55 + 0.45 * Math.sin(t * 3 + i * 1.3 + h.seed) : (h2(i, Math.floor(t * 2) + h.seed) < 0.75 ? 1 : 0.15);
      if (D > 0.35) R.circle(x, y + 0.25, 0.32, mul(col, on));
      else dot(R, x, y + 0.3, col, on, false);
      if (f.noseGlow && on > 0.5 && e.fx.bloom < 0.5) R.glow(x, y + 0.25, 0.9, col, 0.25 * on);
    }
  }
  // the chimney goes in front if asked (Santa climbing in)
  if (chim && opts.chimneyFront && !opts.skipChimney) drawChimney(R, chim, ridgeY, dim, D);
  // smoke
  if (f.smoke && chim && !h.landing) {
    for (let i = 0; i < 6; i++) {
      const age = ((t * 0.5 + i / 6 + hash(h.seed + i) * 0.1) % 1);
      const sx = chim.x + chim.w / 2 - age * 5 + Math.sin(age * 6 + i) * 0.6, sy = chim.top - age * 9;
      R.circle(sx, sy, 0.5 + age * 1.5, [0.5, 0.52, 0.6], 0.35 * (1 - age));
    }
  }
  // lawn decorations
  if (f.lawn && !opts.noLawn) {
    if (h.snowman) snowman(R, X + h.w + 2.5, gy + 0.4, D, t);
    if (h.decoDeer && e.year >= 2012) lightDeer(R, X - 3, gy + 0.3, t);
    if (h.inflatable && e.year >= 2015) {
      R.ellipse(X + h.w * 0.8, gy - 2, 1.6, 2.2, [0.85, 0.1, 0.1]);
      R.circle(X + h.w * 0.8, gy - 4.6, 1.0, [1, 0.85, 0.75]);
      R.poly([[X + h.w * 0.8 - 1, gy - 5.2], [X + h.w * 0.8 + 1, gy - 5.2], [X + h.w * 0.8 + 0.3, gy - 7]], [0.85, 0.1, 0.1]);
    }
  }
  return { wallTop, ridgeY, chim };
}

// The landing house's right side wall and roof slope, going back toward the
// vanishing point (see LAND in world.js). Drawn before its front.
function houseDepth(R, h, X, gy, wallTop, ridgeY, wall, roof, snow, D, f, e, t) {
  const sb = LAND.backS, Xr = X + h.w, ov = 1.2;
  const P = (x, y, s) => proj(x, y, s);
  // the yard beside it, going back
  R.mat = MAT.SNOW;
  const [bx, by] = P(Xr, gy, sb);
  R.poly([[Xr, gy + 0.3], [bx, by], [bx + 60, by], [Xr + 60, gy + 0.3]], [0.66, 0.71, 0.87]);
  // side wall, in shadow, with a row of windows that shrink into the distance
  R.mat = MAT.WOOD;
  R.poly([[Xr, gy], [Xr, wallTop], P(Xr, wallTop, sb), P(Xr, gy, sb)], mul(wall, 0.7));
  R.mat = 0;
  // Windows are spaced and sized evenly in real depth z (s = 1 / (1 + z)), so the
  // ones further back come out narrower as well as shorter.
  const floors = h.wallH > 14 ? [0.13, 0.52] : [0.28], wh = Math.min(4.2, h.wallH * 0.34);
  const zb = 1 / sb - 1, wz = 0.09, S = z => 1 / (1 + z);
  for (let j = 0; j < 3 * floors.length; j++) {
    const i = j % 3, y0 = wallTop + h.wallH * floors[(j / 3) | 0], y1 = y0 + wh, ym = (y0 + y1) / 2;
    const zc = zb * (i + 0.5) / 3.2, s0 = S(zc - wz / 2), s1 = S(zc + wz / 2), sm = S(zc);
    const lit = h2(h.seed + 5, j) < 0.75;
    R.mat = lit ? MAT.GLASS : 0;
    R.poly([P(Xr, y0, s0), P(Xr, y0, s1), P(Xr, y1, s1), P(Xr, y1, s0)], lit ? [1, 0.78, 0.38] : [0.1, 0.12, 0.2]);
    R.mat = 0;
    if (D > 0.15) {
      // the cross bars and a snowy sill, as on the front
      R.polyline([P(Xr, y0, sm), P(Xr, y1, sm)], 0.12 * sm, mul(wall, 0.6));
      R.polyline([P(Xr, ym, s0), P(Xr, ym, s1)], 0.12 * sm, mul(wall, 0.6));
      R.poly([P(Xr, y1, s0 + 0.004), P(Xr, y1, s1 - 0.004), P(Xr, y1 + 0.35, s1 - 0.004), P(Xr, y1 + 0.35, s0 + 0.004)], snow, 0.9);
    }
  }
  // the roof's right slope, under snow, and its eave
  const e0 = [Xr + ov, wallTop + 0.4], ap = [X + h.w / 2, ridgeY];
  R.mat = MAT.SNOW;
  R.poly([e0, ap, P(ap[0], ap[1], sb), P(e0[0], e0[1], sb)], mul(snow, 0.9));
  R.mat = 0;
  R.poly([[e0[0], e0[1] - 0.3], [e0[0], e0[1] + 0.5], P(e0[0], e0[1] + 0.5, sb), P(e0[0], e0[1] - 0.3, sb)], roof);
  // lights along the side eave
  if (f.lights && h.lights) {
    const n = 26;
    for (let i = 1; i <= n; i++) {
      const s = lerp(1, sb, i / n), [x, y] = P(Xr + ov * 0.5, wallTop + 0.9, s);
      const col = LIGHTS[(i + h.lightSet) % (D > 0.4 ? 6 : 4)];
      const on = D > 0.5 ? 0.55 + 0.45 * Math.sin(t * 3 + i * 1.3 + h.seed) : (h2(i + 40, Math.floor(t * 2) + h.seed) < 0.75 ? 1 : 0.15);
      if (D > 0.35) R.circle(x, y, 0.32 * s, mul(col, on));
      else dot(R, x, y, col, on, false);
    }
  }
}

// Draw fn() but keep everything it paints at or below world height wy off the picture (Santa
// climbing in or out of a chimney: nothing of him may show below its rim, beside or under it).
export function aboveLine(R, wy, fn) {
  const row = Math.max(0, Math.ceil((wy - R.y0) / R.uy)), o = row * R.w;
  if (o >= R.w * R.h) { fn(); return; }
  const keep = [R.r.slice(o), R.g.slice(o), R.b.slice(o), R.m ? R.m.slice(o) : null];
  fn();
  R.r.set(keep[0], o); R.g.set(keep[1], o); R.b.set(keep[2], o);
  if (keep[3]) R.m.set(keep[3], o);
}

export function drawChimney(R, c, ridgeY, dim, D) {
  if (c.base !== undefined) ridgeY = c.base - 3;
  const brick = mul([0.5, 0.18, 0.12], dim);
  R.mat = MAT.BRICK;
  R.rect(c.x, c.top, c.w, ridgeY - c.top + 3, brick);
  if (D > 0.3) for (let y = c.top + 0.9; y < ridgeY + 1; y += 0.9) R.rect(c.x, y, c.w, 0.12, mul(brick, 0.6));
  R.mat = 0;
  R.rect(c.x - 0.35, c.top - 0.6, c.w + 0.7, 0.9, mul([0.42, 0.15, 0.1], dim));
  R.mat = MAT.SNOW;
  R.rect(c.x - 0.4, c.top - 1.2, c.w + 0.8, 0.7, mul([0.88, 0.92, 1], dim));
  R.mat = 0;
}

function snowman(R, x, gy, D, t) {
  const w = [0.92, 0.95, 1];
  R.mat = MAT.SNOW;
  R.circle(x, gy - 1.3, 1.4, w);
  R.circle(x, gy - 3.4, 1.0, w);
  R.circle(x, gy - 4.9, 0.7, w);
  R.mat = 0;
  if (D > 0.3) {
    dot(R, x - 0.25, gy - 5.05, [0, 0, 0], 1, false); dot(R, x + 0.25, gy - 5.05, [0, 0, 0], 1, false);
    R.poly([[x, gy - 4.85], [x + 0.9, gy - 4.7], [x, gy - 4.6]], [1, 0.5, 0.1]);
    R.rect(x - 0.7, gy - 5.9, 1.4, 0.35, [0.05, 0.05, 0.05]);
    R.rect(x - 0.45, gy - 6.9, 0.9, 1.0, [0.05, 0.05, 0.05]);
    R.capsule(x - 0.9, gy - 4.2, x + 0.9, gy - 4.1, 0.35, [0.85, 0.1, 0.1]);
  }
}

function lightDeer(R, x, gy, t) {
  const c = [1, 0.95, 0.75], a = 0.65 + 0.35 * Math.sin(t * 2);
  R.push(); R.translate(x, gy);
  R.polyline([[-1.5, 0], [-1.3, -1.8], [1.3, -1.8], [1.5, 0]], 0.16, c, a);
  R.polyline([[-1.6, -1.8], [-1.6, -2.4], [1.4, -2.4], [1.6, -1.8]], 0.16, c, a);
  R.polyline([[1.4, -2.4], [2.0, -3.6], [2.6, -3.5]], 0.16, c, a);
  R.polyline([[2.0, -3.6], [1.6, -4.6]], 0.16, c, a);
  R.pop();
}

export function tree(R, tr, X, gy, e, t, dim = 1) {
  const D = e.detail;
  const green = mul([0.05, 0.24, 0.12], dim), snow = mul([0.85, 0.9, 1], dim);
  const cx = X + tr.w / 2, tiers = D > 0.4 ? 4 : 3;
  R.rect(cx - 0.4, gy - 1.6, 0.8, 1.8, mul([0.3, 0.18, 0.1], dim));
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers, w = tr.w * (1 - k * 0.72) / 2, y0 = gy - 1.2 - tr.h * k, y1 = y0 - tr.h * 0.45;
    R.mat = MAT.PINE;
    R.poly([[cx - w, y0], [cx + w, y0], [cx, y1]], green);
    R.mat = MAT.SNOW;
    R.poly([[cx - w * 0.6, y0 - (y0 - y1) * 0.35], [cx + w * 0.55, y0 - (y0 - y1) * 0.4], [cx, y1]], snow, 0.75);
    R.mat = 0;
  }
  if (tr.lit && e.f.lawn) {
    for (let i = 0; i < 10; i++) {
      const k = hash(tr.seed + i), yy = gy - 1.5 - k * tr.h * 0.85;
      const ww = tr.w * 0.45 * (1 - k * 0.8);
      const xx = cx + (hash(tr.seed + i * 7) * 2 - 1) * ww;
      const col = LIGHTS[i % 6], on = 0.5 + 0.5 * Math.sin(t * 2.5 + i);
      dot(R, xx, yy, mul(col, on * 1.3), 1, false);
      if (e.f.noseGlow && e.fx.bloom < 0.5) R.glow(xx, yy, 0.7, col, 0.3 * on);
    }
  }
}

export function lamp(R, X, gy, e, t) {
  if (!e.f.lamps) return;
  R.rect(X - 0.2, gy - 7, 0.4, 7, [0.1, 0.1, 0.12]);
  R.rect(X - 0.6, gy - 7.8, 1.2, 1.0, [0.15, 0.15, 0.18]);
  R.rect(X - 0.4, gy - 7.6, 0.8, 0.6, [1, 0.85, 0.5]);
  R.glow(X, gy - 7.3, 3, [0.45, 0.35, 0.15], 0.6);
  R.ellipse(X, gy + 0.3, 3.5, 0.6, [0.4, 0.3, 0.1], 0.25);
  if (e.detail > 0.5) R.capsule(X - 0.5, gy - 5.5, X + 0.5, gy - 5.5, 0.5, [0.85, 0.1, 0.1]);
}

// ---------- reindeer ----------
// local frame: x 0 (tail) .. 9 (nose), y = 0 at the hooves, body around y -4
const DEER = { body: [0.45, 0.27, 0.14], dark: [0.27, 0.15, 0.08], belly: [0.76, 0.6, 0.42], antler: [0.82, 0.72, 0.52], hoof: [0.1, 0.07, 0.05] };
export function deer(R, x, y, s, phase, opts = {}) {
  const fly = opts.fly ?? 1, D = opts.D ?? 1, k = opts.dim ?? 1, sil = opts.sil ?? 0;
  const C = c => mixc(mul(c, k), [0.02, 0.02, 0.05], sil);
  const body = C(DEER.body), dark = C(DEER.dark), belly = C(DEER.belly), antler = C(DEER.antler), hoof = C(DEER.hoof);
  R.push();
  R.translate(x, y);
  if (opts.tilt) R.rotate(opts.tilt);
  R.scale(s, s);
  const bob = Math.sin(phase * 2) * 0.25 * fly;
  R.translate(0, bob);
  const leg = (hx, hy, a1, a2, col, w) => {
    const L1 = 1.7, L2 = 1.8;
    const kx = hx + Math.sin(a1) * L1, ky = hy + Math.cos(a1) * L1;
    const fx = kx + Math.sin(a2) * L2, fy = ky + Math.cos(a2) * L2;
    R.capsule(hx, hy, kx, ky, w * 1.3, col);
    R.capsule(kx, ky, fx, fy, w, col);
    R.circle(fx, fy, w * 0.65, hoof);
  };
  // gallop (radians from straight down, + = forward). One stride swings between
  // two poses: stretched out (forelegs reaching forward, hind legs pushed back)
  // and gathered (forelegs swept back and hind legs brought forward, so the
  // hooves come together under the belly). A foreleg folds at the knee as it
  // swings forward; a hind leg bends at the hock as it comes forward.
  const g = phase;
  // a parked deer (fly 0) just stands; a running or flying one takes full strides
  const amp = fly < 0.15 ? lerp(0.08, 0.6, fly / 0.15) : lerp(0.6, 0.85, fly);
  const fore = ph => {
    const a1 = lerp(0.05, 0.3, fly) + amp * Math.sin(ph);
    const fold = (amp / 0.85) * (0.15 + 1.25 * Math.max(0, Math.cos(ph)));
    return [a1, a1 - fold];
  };
  const hind = ph => {
    const h = ph - 0.45; // the hind legs lag the forelegs a little
    const a1 = -lerp(0.0, 0.3, fly) - amp * Math.sin(h);
    const bend = (amp / 0.85) * (0.2 + 0.9 * Math.max(0, -Math.cos(h)));
    return [a1, a1 - bend];
  };
  const [fA, fA2] = fore(g), [fB, fB2] = fore(g + 0.5);
  const [bA, bA2] = hind(g), [bB, bB2] = hind(g + 0.5);
  // far-side legs
  leg(6.0, -3.6, fB, fB2, dark, 0.42);
  leg(2.1, -3.8, bB, bB2, dark, 0.48);
  // tail, body, belly
  R.ellipse(0.9, -4.9, 0.55, 0.35, C([0.92, 0.9, 0.86]), 1, -0.5);
  R.mat = sil > 0.5 ? 0 : MAT.FUR;
  R.ellipse(4.0, -4.3, 3.0, 1.45, body, 1, -0.06);
  if (D > 0.2) R.ellipse(4.2, -3.5, 2.2, 0.55, belly, 0.9, -0.04);
  if (D > 0.5) R.ellipse(3.6, -5.2, 2.2, 0.35, mul(body, 1.25), 0.5, -0.05);
  // neck & head
  R.capsule(5.8, -4.9, 7.0, -6.5, 1.35, body);
  if (D > 0.3) R.capsule(6.3, -4.4, 7.2, -5.8, 0.6, belly, 0.8);
  R.ellipse(7.45, -6.75, 0.95, 0.62, body, 1, -0.25);
  R.ellipse(8.35, -6.45, 0.62, 0.4, mul(body, 1.08), 1, 0.1);
  R.mat = 0;
  // antlers
  const aw = 0.28;
  R.polyline([[7.15, -7.25], [6.8, -8.4], [6.25, -9.25], [5.45, -9.7]], aw, antler);
  R.polyline([[6.8, -8.4], [7.45, -9.25]], aw * 0.85, antler);
  R.polyline([[6.35, -9.1], [6.65, -9.95]], aw * 0.8, antler);
  if (D > 0.35) {
    R.polyline([[7.55, -7.3], [7.45, -8.3], [7.05, -9.1], [6.5, -9.55]], aw * 0.9, mul(antler, 0.8));
    R.polyline([[7.45, -8.3], [8.0, -8.95]], aw * 0.75, mul(antler, 0.8));
  }
  // ear, eye
  R.ellipse(6.85, -7.15, 0.45, 0.17, dark, 1, -0.6);
  R.circle(7.6, -6.95, D > 0.4 ? 0.15 : 0.12, C([0.02, 0.02, 0.02]));
  if (D > 0.6) dot(R, 7.6 * s + x - 0.03, -6.98 * s + y, [1, 1, 1], 0.7);
  // harness collar + bells
  if (opts.harness !== false) {
    R.capsule(6.0, -5.9, 6.6, -4.2, 0.45, C([0.72, 0.06, 0.08]));
    if (D > 0.25) { R.circle(6.45, -4.15, 0.26, C([1, 0.82, 0.25])); if (D > 0.5) R.circle(6.15, -4.9, 0.22, C([1, 0.82, 0.25])); }
  }
  // near-side legs
  leg(6.1, -3.5, fA, fA2, body, 0.45);
  leg(2.0, -3.6, bA, bA2, body, 0.5);
  // nose
  if (opts.rudolph) R.circle(8.9, -6.4, 0.36, mixc([1, 0.08, 0.06], [0.5, 0, 0], sil * 0.5));
  else R.circle(8.88, -6.4, 0.22, C([0.12, 0.06, 0.05]));
  // in text art, features are characters: an eye, and Rudolph's nose
  if (sil < 0.5) {
    R.mark(7.6, -6.95, 'o', [0.05, 0.03, 0.02], { size: 1.9, min: 3.5, uni: '•', bg: body, expect: C([0.02, 0.02, 0.02]), need: [MAT.FUR] });
    if (opts.rudolph) R.mark(8.95, -6.4, '@', [1, 0.15, 0.1], { size: 1.9, min: 2.2, uni: '●' });
  }
  R.pop();
}
// world position of a deer's nose / collar (for glow and reins)
export function deerPoint(x, y, s, tilt, lx, ly) {
  const c = Math.cos(tilt || 0), sn = Math.sin(tilt || 0);
  return [x + (lx * c - ly * sn) * s, y + (lx * sn + ly * c) * s];
}

// a point of the sleigh in its local frame, in the world (as deerPoint, plus the sleigh's shear)
export const sleighPoint = (x, y, s, tilt, shear, lx, ly) => deerPoint(x, y, s, tilt, lx, ly + (shear || 0) * (lx - 10));

// ---------- sleigh with Santa ----------
// local frame: x 0..20, runners at y = 0
export function sleigh(R, x, y, s, t, opts = {}) {
  const D = opts.D ?? 1, sil = opts.sil ?? 0;
  const C = c => mixc(c, [0.02, 0.02, 0.05], sil);
  const red = C([0.72, 0.05, 0.07]), dred = C([0.42, 0.02, 0.04]), gold = C([1, 0.78, 0.25]);
  R.push(); R.translate(x, y); if (opts.tilt) R.rotate(opts.tilt); R.scale(s, s);
  // on a roof seen in perspective the runners follow the ridge (sheared about the middle)
  if (opts.shear) { R.translate(10, 0); R.shearY(opts.shear); R.translate(-10, 0); }
  // sack + gifts in the back
  if (opts.sack !== false) {
    R.ellipse(4.5, -8.6, 3.0, 2.6, C([0.45, 0.2, 0.12]));
    if (D > 0.3) R.ellipse(3.8, -9.3, 1.6, 1.2, C([0.55, 0.27, 0.16]), 0.7);
    R.rect(5.6, -12.2, 2.0, 1.9, C([0.15, 0.45, 0.85]));
    R.rect(2.4, -11.6, 2.2, 1.6, C([0.2, 0.7, 0.3]));
    if (D > 0.3) { R.rect(6.4, -12.2, 0.4, 1.9, gold); R.rect(3.3, -11.6, 0.4, 1.6, C([0.95, 0.2, 0.25])); }
  }
  // Santa (seated)
  if (opts.santa !== false) {
    const sx = 12.2, wave = opts.wave ? Math.sin(t * 8) * 0.5 : 0;
    R.ellipse(sx, -7.4, 2.2, 2.4, red);
    if (D > 0.3) R.rect(sx - 2.1, -8.0, 4.2, 0.55, C([0.08, 0.06, 0.05]));
    if (D > 0.45) R.rect(sx - 0.35, -8.05, 0.7, 0.65, gold);
    const hx = opts.wave ? sx + 1.2 : 15.4, hy = opts.wave ? -12.3 + wave : -7.2;
    R.capsule(sx + 0.8, -8.6, hx, hy, 0.95, red);
    R.circle(hx, hy, 0.5, C([0.08, 0.06, 0.05]));
    R.circle(sx + 0.3, -10.6, 1.05, C([1, 0.78, 0.64]));
    R.mat = sil > 0.5 ? 0 : MAT.BEARD;
    R.ellipse(sx + 0.55, -9.7, 1.25, 1.15, C([0.95, 0.95, 0.95]));
    R.mat = 0;
    if (D > 0.4) { R.circle(sx + 1.2, -10.4, 0.25, C([0.95, 0.4, 0.4])); R.circle(sx + 0.75, -10.85, 0.13, C([0.05, 0.05, 0.1])); }
    R.poly([[sx - 1.0, -11.2], [sx + 1.6, -11.2], [sx - 0.4, -13.6], [sx - 1.8, -13.0]], red);
    R.rect(sx - 1.2, -11.6, 2.9, 0.7, C([0.95, 0.95, 0.95]), 1, 0.3);
    R.circle(sx - 1.9, -12.9, 0.5, C([0.98, 0.98, 0.98]));
    if (sil < 0.5) R.mark(sx + 0.75, -10.85, 'o', [0.08, 0.05, 0.05], { size: 2.1, min: 3.5, uni: '•', bg: C([1, 0.78, 0.64]), expect: C([0.05, 0.05, 0.1]) });
  }
  // body
  const body = [[0.6, -9.2], [-0.3, -6.5], [1.6, -2.3], [15.6, -2.3], [18.3, -3.8], [18.9, -6.6], [17.6, -7.0], [16.0, -5.4], [6.4, -5.6], [3.4, -9.5]];
  R.poly(body, red);
  if (D > 0.2) {
    R.poly([[1.8, -3.2], [15.2, -3.2], [17.4, -4.3], [15.5, -5.2], [6.8, -5.2], [2.2, -7.6], [0.9, -6.2]], dred, 0.6);
    R.polyline([[0.6, -9.2], [3.4, -9.5], [6.4, -5.6], [16.0, -5.4], [17.6, -7.0], [18.9, -6.6]], 0.35, gold);
  }
  if (D > 0.5) {
    R.polyline([[5, -4.3], [7, -3.6], [9, -4.3], [11, -3.6], [13, -4.3]], 0.22, gold, 0.9);
    R.circle(18.4, -6.0, 0.4, gold);
  }
  // runners
  const run = [[0.5, -0.3], [17.0, -0.3], [18.7, -0.9], [19.6, -2.3], [19.3, -3.5], [18.4, -3.6], [18.3, -2.8]];
  R.polyline(run, 0.45, gold);
  for (const sxx of [3.5, 9.5, 15]) R.capsule(sxx, -0.4, sxx + 0.4, -2.3, 0.35, gold);
  R.pop();
}
