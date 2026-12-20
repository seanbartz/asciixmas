// A procedural Santa drawn with Raster primitives (see grid.js).
//
//   drawSanta(R, x, y, s, pose) -> anchors
//
// (x, y)  world point on the floor between his boots.
// s       scale: s = 1 makes him about 22 world units tall (boots to hat tip).
// pose    all fields optional:
//   face      'front' | 'left' | 'right'                     (default 'front')
//   walk      phase in radians, or null when standing; drives leg swing, body bob
//             and (if no arm angles are given) arm swing. Advance ~PI per stride.
//   stride    0..1 (default 1) scales the walk: legs, bob and arm swing ease in and out with it
//   armL, armR  arm angle in radians: 0 = hanging down, PI/2 = straight out, PI = straight up.
//             Front view: each arm swings outward to its own side (armL = screen-left arm).
//             Side views: both swing forward (toward where he faces); armR is the NEAR arm
//             (drawn in front of his body), armL the far arm (drawn behind, darker).
//   bendL, bendR  extra elbow bend in radians (default 0.25)
//   reachL, reachR  [wx, wy] WORLD point for the hand; overrides the angle (2-bone IK,
//             the hand stops short if it is out of reach)
//   holdL, holdR  'cookie' | 'glass' | 'gift' | 'cane' | null, or a function
//             (R, hx, hy) => {...} drawn in Santa-local units (1 unit = 1/22 of his height,
//             origin between the boots, y up is negative; mirrored when he faces left)
//   holdLevel  0..1, liquid level of a held 'glass'        holdColor  [r,g,b] for 'gift'
//   mouth     0..1 open amount (talking, ho-ho)
//   smile     0..1 (default 0.6) curve of the closed mouth
//   wink      0..1 closes his near/right eye
//   twinkle   0..1 star glint in the eyes
//   look      -1..1 pupils left/right (front view)
//   sack      true: sack of toys slung over his back
//   crouch    0..1 knees bent, body lowered (~6 units at s = 1)
//   lean      radians, upper body tilts forward (side views) — for reaching
//   fingerNose 0..1 near hand moves to lay a finger aside of his nose
//   nod       0..1 head dips
//   tilt      radians, head roll (positive = clockwise on screen)
//   belly     signed jiggle amount (~ -1..1): pass e.g. sin(t*30)*decay
//   soot      0..1 smudges and greyed fur (after the chimney)
//   tint      [r,g,b] multiplies every color (scene lighting), default [1,1,1]
//   alpha     0..1 overall opacity
//
// Returns world-space anchors: { head, mouth, nose, eye, handL, handR, top, belly, sack }.

import { MAT } from './grid.js';

const C = {
  red: [0.84, 0.07, 0.09], redD: [0.52, 0.03, 0.06], redL: [1.0, 0.32, 0.27],
  pants: [0.7, 0.05, 0.07],
  fur: [0.9, 0.88, 0.86], furD: [0.66, 0.66, 0.72],
  skin: [1.0, 0.8, 0.67], skinD: [0.9, 0.6, 0.5], cheek: [1.0, 0.38, 0.42], nose: [1.0, 0.55, 0.52],
  boot: [0.08, 0.06, 0.06], bootL: [0.34, 0.31, 0.33],
  belt: [0.08, 0.06, 0.06], gold: [1.0, 0.78, 0.2], goldL: [1.0, 0.96, 0.62],
  mitt: [0.12, 0.09, 0.08], mittL: [0.4, 0.34, 0.3],
  eye: [0.12, 0.06, 0.05], white: [1, 1, 1], mouth: [0.36, 0.04, 0.06], tongue: [0.9, 0.35, 0.38],
  sack: [0.6, 0.42, 0.22], sackD: [0.4, 0.26, 0.12], sackL: [0.78, 0.6, 0.36], rope: [0.92, 0.76, 0.42],
  soot: [0.1, 0.09, 0.09],
};
const UPPER = 3.9, FORE = 3.7; // arm segment lengths
const SOOT_SPOTS = [[-2.2, -11.5, 1.3, 0.8], [2.6, -8.8, 1.0, 0.7], [-3.6, -7.2, 0.9, 0.6], [1.2, -13.0, 0.8, 0.5],
  [3.4, -12.2, 0.7, 0.6], [-0.8, -6.6, 1.1, 0.5], [0.9, -18.9, 0.7, 0.4], [-1.4, -17.4, 0.5, 0.35]];

// ellipse with a tight bounding box (Raster.ellipse scans a square of the larger radius)
function ell(R, cx, cy, rx, ry, col, a = 1, rot = 0) {
  if (rot) return R.ellipse(cx, cy, rx, ry, col, a, rot);
  const k = Math.min(rx, ry), irx = 1 / rx, iry = 1 / ry;
  R.shape(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => (Math.hypot((x - cx) * irx, (y - cy) * iry) - 1) * k, col, a);
}

const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);

export function drawSanta(R, x, y, s = 1, pose = {}) {
  const face = pose.face || 'front';
  const side = face !== 'front';
  const flip = face === 'left' ? -1 : 1;
  const tint = pose.tint || [1, 1, 1];
  const soot = cl(pose.soot || 0);
  const A = pose.alpha === undefined ? 1 : pose.alpha;
  const P = {};
  for (const k in C) P[k] = [C[k][0] * tint[0], C[k][1] * tint[1], C[k][2] * tint[2]];
  if (soot) {
    const g = [0.42 * tint[0], 0.4 * tint[1], 0.4 * tint[2]];
    P.fur = mix(P.fur, g, soot * 0.45); P.furD = mix(P.furD, g, soot * 0.4);
    P.skin = mix(P.skin, g, soot * 0.2);
  }
  const far = c => mul(c, 0.68);

  const crouch = cl(pose.crouch || 0);
  const walk = pose.walk === null || pose.walk === undefined ? null : pose.walk;
  const stride = walk === null ? 0 : cl(pose.stride ?? 1);
  const bob = walk === null ? 0 : -0.35 * Math.cos(2 * walk) * stride;
  const drop = crouch * 6;
  const oy = drop + bob;              // vertical offset of everything above the hips
  const hipY = -7.2 + oy;
  const jig = pose.belly || 0;
  const mouthOpen = cl(pose.mouth || 0);

  // world <-> local
  const W = (lx, ly) => [x + lx * s * (side ? flip : 1), y + ly * s];
  const toLocal = (wx, wy) => [(wx - x) / (s * (side ? flip : 1)), (wy - y) / s];

  R.push();
  R.translate(x, y);
  R.scale(side ? s * flip : s, s);

  const anchors = {};
  const WL = (lx, ly) => W(...leanPt(lx, ly));
  const lean = side ? (pose.lean || 0) : 0;
  // apply the upper-body lean to a local point (rotation about the hip)
  // lean is a shear about the hips: horizontals stay level, the torso slants forward
  const leanPt = (px, py) => (lean ? [px - lean * (py - hipY), py] : [px, py]);

  // ---------- arms ----------
  function armGeom(which) {
    const isR = which === 'R';
    let S, sgn;
    if (side) { S = isR ? [0.9, -13.7 + oy] : [-0.1, -13.9 + oy]; sgn = 1; }
    else { S = isR ? [4.1, -13.5 + oy] : [-4.1, -13.5 + oy]; sgn = isR ? 1 : -1; }
    S = leanPt(S[0], S[1]);
    let reach = isR ? pose.reachR : pose.reachL;
    let target = reach ? toLocal(reach[0], reach[1]) : null;
    let a = isR ? pose.armR : pose.armL;
    if (a === undefined || a === null) {
      const a0 = side ? 0.12 : 0.28;
      if (walk !== null) a = a0 + stride * ((side ? 0.45 * Math.sin(walk) * (isR ? -1 : 1) : 0.12 * Math.sin(walk) * (isR ? 1 : -1)) + (side ? 0 : -0.03));
      else a = a0;
    }
    const bend = (isR ? pose.bendR : pose.bendL) ?? 0.25;
    let E, H;
    if (!target) {
      const u = [Math.sin(a) * sgn, Math.cos(a)];
      E = [S[0] + u[0] * UPPER, S[1] + u[1] * UPPER];
      const b = a + bend;
      const f = [Math.sin(b) * sgn, Math.cos(b)];
      H = [E[0] + f[0] * FORE, E[1] + f[1] * FORE];
    } else H = null;
    // finger aside of nose: blend toward the nose (near arm only)
    const fn = isR ? cl(pose.fingerNose || 0) : 0;
    if (fn > 0) {
      const noseT = side ? [3.4, -16.0 + oy + (pose.nod || 0) * 0.7] : [3.0, -16.6 + oy + (pose.nod || 0) * 0.7];
      const base = target || H;
      target = [base[0] + (noseT[0] - base[0]) * fn, base[1] + (noseT[1] - base[1]) * fn];
    }
    if (target) {
      // 2-bone IK
      let dx = target[0] - S[0], dy = target[1] - S[1];
      let d = Math.hypot(dx, dy) || 1e-6;
      const maxd = UPPER + FORE - 0.05;
      if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
      const minD = Math.abs(UPPER - FORE) + 0.6;
      if (d < minD) { dx *= minD / d; dy *= minD / d; d = minD; }
      const base = Math.atan2(dy, dx);
      const th = Math.acos(cl((UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d)));
      const e1 = [S[0] + Math.cos(base + th) * UPPER, S[1] + Math.sin(base + th) * UPPER];
      const e2 = [S[0] + Math.cos(base - th) * UPPER, S[1] + Math.sin(base - th) * UPPER];
      // elbow goes down, and outward/backward
      const out = side ? -1 : sgn;
      const sc1 = e1[1] + e1[0] * out * 0.4, sc2 = e2[1] + e2[0] * out * 0.4;
      E = sc1 > sc2 ? e1 : e2;
      H = [S[0] + dx, S[1] + dy];
    }
    return { S, E, H, fn, isR };
  }

  // part: 'all', 'sleeve' (shoulder to wrist) or 'hand' (cuff, mitten and what it holds)
  function drawArm(g, dim, hold, part = 'all') {
    const k = dim ? far : (c => c);
    const { S, E, H } = g;
    const fx = H[0] - E[0], fy = H[1] - E[1], fl = Math.hypot(fx, fy) || 1;
    const ux = fx / fl, uy = fy / fl;
    if (part !== 'hand') {
      R.capsule(S[0], S[1], E[0], E[1], 2.5, k(P.red), A);
      R.capsule(E[0], E[1], H[0] - ux * 0.7, H[1] - uy * 0.7, 2.25, k(P.red), A);
      // sleeve highlight
      if (!dim) R.capsule(S[0] - 0.3, S[1] - 0.2, E[0] - 0.3, E[1] - 0.3, 0.7, P.redL, 0.35 * A);
    }
    if (part === 'sleeve') return;
    // fur cuff
    R.capsule(H[0] - ux * 1.5, H[1] - uy * 1.5, H[0] - ux * 0.75, H[1] - uy * 0.75, 2.55, k(P.fur), A);
    // mitten, then whatever it holds, then the thumb wrapped around it
    R.circle(H[0], H[1], 1.05, k(P.mitt), A);
    if (!dim) R.circle(H[0] - 0.35, H[1] - 0.4, 0.35, P.mittL, 0.6 * A);
    if (hold) drawHold(hold, H, dim);
    const px = -uy, py = ux; // perpendicular
    const ts = (side ? 1 : (g.isR ? 1 : -1));
    R.circle(H[0] + px * 0.75 * ts - ux * 0.2, H[1] + py * 0.75 * ts - uy * 0.2, 0.5, k(P.mitt), A);
    if (g.fn > 0.6) {
      // the finger
      const nx = side ? 3.3 : 0.6, ny = -17.3 + oy + (pose.nod || 0) * 0.7;
      const dx = nx - H[0], dy = ny - H[1], dl = Math.hypot(dx, dy) || 1;
      const L = Math.min(2.2, dl);
      R.capsule(H[0], H[1], H[0] + dx / dl * L, H[1] + dy / dl * L, 0.55, k(P.mitt), A * cl((g.fn - 0.6) / 0.3));
    }
  }

  function drawHold(h, H, dim) {
    const hx = H[0], hy = H[1];
    if (typeof h === 'function') { h(R, hx, hy); return; }
    if (h === 'cookie') {
      // a frosted sugar cookie: white icing, red and green sprinkles
      R.circle(hx + 0.4, hy - 0.7, 1.0, [0.9 * tint[0], 0.66 * tint[1], 0.36 * tint[2]], A);
      R.circle(hx + 0.4, hy - 0.7, 0.8, [0.98 * tint[0], 0.97 * tint[1], 0.95 * tint[2]], A);
      for (const [cx, cy, c] of [[0.1, -1.0, 0], [0.8, -0.4, 1], [0.6, -1.2, 0], [0.2, -0.4, 1]])
        R.circle(hx + cx, hy + cy, 0.14, c ? [0.1 * tint[0], 0.6 * tint[1], 0.25 * tint[2]] : [0.95 * tint[0], 0.1 * tint[1], 0.14 * tint[2]], A);
    } else if (h === 'glass') {
      const lv = pose.holdLevel === undefined ? 1 : cl(pose.holdLevel);
      R.rect(hx - 0.8, hy - 2.9, 1.6, 3.2, [0.75 * tint[0], 0.85 * tint[1], 0.95 * tint[2]], 0.3 * A, 0.25);
      if (lv > 0.02) R.rect(hx - 0.68, hy + 0.2 - 2.9 * lv, 1.36, 2.9 * lv - 0.05, [1.0 * tint[0], 0.92 * tint[1], 0.7 * tint[2]], A, 0.2);
      R.capsule(hx - 0.8, hy - 2.9, hx + 0.8, hy - 2.9, 0.25, [tint[0], tint[1], tint[2]], 0.5 * A);
    } else if (h === 'gift') {
      const c = pose.holdColor || [0.2, 0.5, 0.95];
      const gc = [c[0] * tint[0], c[1] * tint[1], c[2] * tint[2]];
      R.rect(hx - 1.3, hy - 2.6, 2.6, 2.4, gc, A, 0.15);
      R.rect(hx - 0.25, hy - 2.6, 0.5, 2.4, P.gold, A);
      R.rect(hx - 1.3, hy - 1.6, 2.6, 0.45, P.gold, A);
      R.circle(hx - 0.45, hy - 2.85, 0.42, P.gold, A); R.circle(hx + 0.45, hy - 2.85, 0.42, P.gold, A);
    } else if (h === 'cane') {
      const pts = [[0, 0.6], [0, -2.4], [0.2, -3.0], [0.7, -3.3], [1.2, -3.0], [1.35, -2.5]];
      for (let i = 0; i + 1 < pts.length; i++)
        R.capsule(hx + pts[i][0], hy + pts[i][1], hx + pts[i + 1][0], hy + pts[i + 1][1], 0.55, i % 2 ? [tint[0], tint[1], tint[2]] : P.red, A);
    }
  }

  const gR = armGeom('R'), gL = armGeom('L');

  // ---------- sack (behind everything) ----------
  if (pose.sack) {
    const sy = oy;
    if (side) {
      const [bx, by] = leanPt(-4.0, -13.0 + sy);
      ell(R, bx, by, 3.9, 4.9, P.sack, A, 0.25);
      ell(R, bx - 1.0, by + 1.4, 2.0, 2.6, P.sackD, 0.45 * A, 0.3);
      ell(R, bx + 0.8, by - 1.8, 1.4, 1.2, P.sackL, 0.4 * A);
      // presents peeking out of the top
      R.rect(bx - 2.2, by - 6.4, 2.2, 2.0, mul(P.red, 0.9), A, 0.2);
      R.rect(bx - 1.25, by - 6.4, 0.35, 2.0, P.gold, A);
      R.rect(bx + 0.1, by - 5.9, 1.9, 1.8, [0.2 * tint[0], 0.55 * tint[1], 0.3 * tint[2]], A, 0.2);
      R.capsule(bx - 3.0, by - 4.4, bx + 2.2, by - 4.6, 1.6, P.sack, A);
      // neck over the shoulder
      const [nx, ny] = leanPt(0.6, -15.0 + sy);
      R.capsule(bx + 1.6, by - 4.2, nx, ny, 1.2, P.sackD, A);
      R.circle(bx + 1.8, by - 4.3, 0.55, P.rope, A);
    } else {
      ell(R, -2.2, -15.0 + sy, 4.8, 3.7, P.sack, A, -0.2);
      ell(R, -4.0, -14.2 + sy, 2.2, 1.6, P.sackD, 0.4 * A);
      R.rect(-5.2, -19.8 + sy, 2.0, 1.9, mul(P.red, 0.9), A, 0.2);
      R.rect(-4.35, -19.8 + sy, 0.3, 1.9, P.gold, A);
      R.capsule(-6.2, -17.6 + sy, 1.4, -18.2 + sy, 1.5, P.sack, A);
      R.capsule(-4.4, -16.0 + sy, -3.6, -12.8 + sy, 1.1, P.sackD, A);
    }
  }

  // far arm (side views) behind the body
  if (side) drawArm(gL, true, pose.holdL);

  // ---------- legs & boots ----------
  function leg(fx, lift, hipX, kneeOut, dim, toe) {
    const k = dim ? far : (c => c);
    const fy = -lift;
    const topY = fy - 2.7;
    const kx = (hipX + fx) / 2 + kneeOut, ky = (hipY + topY) / 2 - crouch * 0.6;
    R.capsule(hipX, hipY, kx, ky, 3.0, k(P.pants), A);
    R.capsule(kx, ky, fx, topY, 2.7, k(P.pants), A);
    R.rect(fx - 1.2, fy - 3.4, 2.4, 2.9, k(P.boot), A, 0.4);
    ell(R, fx + toe, fy - 0.8, side ? 2.0 : 1.75, 0.85, k(P.boot), A);
    R.rect(fx - 1.4, fy - 3.75, 2.8, 0.95, k(P.bootL), A, 0.35);
    if (!dim) ell(R, fx + toe * 1.4, fy - 1.1, 0.6, 0.25, P.bootL, 0.55 * A);
  }
  if (side) {
    const sw = walk === null ? 0 : Math.sin(walk);
    const liftF = walk === null ? 0 : Math.max(0, -Math.cos(walk)) * 0.75 * stride;
    const liftN = walk === null ? 0 : Math.max(0, Math.cos(walk)) * 0.75 * stride;
    const ko = crouch * 2.6;
    // standing: feet 0.7 apart; walking: they swing +-2.0
    leg(-0.7 + (0.7 - sw * 2.0) * stride, liftF, -0.3, ko, true, 0.75);
    leg(0.7 + (sw * 2.0 - 0.7) * stride, liftN, 0.4, ko, false, 0.75);
  } else {
    for (const i of [-1, 1]) {
      const lift = walk === null ? 0 : Math.max(0, Math.sin(walk) * i) * 0.6 * stride;
      leg(i * (1.95 + crouch * 0.6), lift, i * 1.6, i * crouch * 1.9, false, i * 0.45);
    }
  }

  // ---------- body ----------
  const unleaned = R.M.slice();   // arm geometry already has the lean in it
  R.push();
  if (lean) { R.translate(0, hipY); const m = R.M; m[2] -= m[0] * lean; m[3] -= m[1] * lean; R.translate(0, -hipY); }
  const by = oy;
  const brx = (side ? 4.9 : 5.5) * (1 + 0.06 * jig), bry = 5.0 * (1 - 0.05 * jig);
  const bcx = side ? 1.0 : 0, bcy = -10.4 + by + jig * 0.15;
  // coat skirt
  if (side) R.poly([[-3.4, -10 + by], [4.8, -10 + by], [5.8, -5.4 + by], [-4.3, -5.4 + by]], P.red, A);
  else R.poly([[-4.9, -10 + by], [4.9, -10 + by], [6.1, -5.4 + by], [-6.1, -5.4 + by]], P.red, A);
  // torso
  if (side) ell(R, -0.9, -11.3 + by, 3.4, 4.4, P.red, A);
  ell(R, bcx, bcy, brx, bry, P.red, A);
  ell(R, side ? 0.3 : 0, -13.7 + by, side ? 3.3 : 4.6, 2.6, P.red, A);
  // shading
  if (side) {
    ell(R, -1.8, -10.2 + by, 2.6, 4.2, P.redD, 0.4 * A);
    ell(R, 2.6, -12.4 + by, 2.0, 1.7, P.redL, 0.3 * A);
  } else {
    ell(R, 1.8, -9.0 + by, brx * 0.75, bry * 0.7, P.redD, 0.35 * A);
    ell(R, -2.0, -12.4 + by, 2.0, 1.7, P.redL, 0.3 * A);
  }
  // hem fur
  if (side) R.capsule(-4.4, -5.4 + by, 5.9, -5.4 + by, 1.8, P.fur, A);
  else R.capsule(-6.2, -5.4 + by, 6.2, -5.4 + by, 1.8, P.fur, A);
  R.capsule(side ? -4.0 : -5.8, -4.95 + by, side ? 5.6 : 5.8, -4.95 + by, 0.6, P.furD, 0.5 * A);
  // front fur strip
  if (side) R.polyline([[4.0, -13.6 + by], [5.4, -10.6 + by], [5.7, -6.0 + by]], 1.5, P.fur, A);
  else R.rect(-0.8, -14.4 + by, 1.6, 9.0, P.fur, A, 0.5);
  // belt, clipped to the belly
  {
    const yc = -10.15 + by + jig * 0.15, hh = 0.75;
    const e2 = side ? [-0.9, -11.3 + by, 3.4, 4.4] : null;
    R.shape(-7, yc - hh, 7, yc + hh, (px, py) => {
      let d = (Math.hypot((px - bcx) / brx, (py - bcy) / bry) - 1) * Math.min(brx, bry);
      if (e2) d = Math.min(d, (Math.hypot((px - e2[0]) / e2[2], (py - e2[1]) / e2[3]) - 1) * 3.4);
      return Math.max(d, Math.abs(py - yc) - hh);
    }, P.belt, A);
    const bx = side ? 5.2 : 0, bw = side ? 1.2 : 2.5;
    R.rect(bx - bw / 2, yc - 1.0, bw, 2.0, P.gold, A, 0.2);
    R.rect(bx - bw / 2 + (side ? 0.3 : 0.55), yc - 0.5, bw - (side ? 0.6 : 1.1), 1.0, P.belt, A, 0.1);
    R.circle(bx - bw / 2 + 0.35, yc - 0.6, 0.22, P.goldL, 0.8 * A);
  }
  // soot smudges
  if (soot > 0.01) for (const [sx, sy2, rx, ry] of SOOT_SPOTS)
    ell(R, sx * (side ? 0.8 : 1) + (side ? 0.6 : 0), sy2 + by, rx, ry, P.soot, 0.55 * soot * A);
  anchors.belly = WL(bcx, bcy);

  if (side) { R.push(); R.M = unleaned.slice(); drawArm(gR, false, pose.holdR, 'sleeve'); R.pop(); }

  // ---------- head ----------
  const nod = pose.nod || 0;
  const hy = oy + nod * 0.7;
  R.push();
  {
    const tilt = (pose.tilt || 0) + (side ? nod * 0.18 : 0);
    if (tilt) { const nx = side ? 0.6 : 0, ny = -15.5 + hy; R.translate(nx, ny); R.rotate(tilt); R.translate(-nx, -ny); }
  }
  const sm = pose.smile === undefined ? 0.6 : pose.smile;
  const FUR = A > 0.6 ? MAT.BEARD : 0;
  // features as characters (text art), when the face is big enough and actually visible
  const feat = (lx, ly, ch, col, expect, uni, need = [MAT.SKIN]) => { if (A > 0.6) R.mark(lx, ly, ch, col, { size: 4.7, min: 7, uni, bg: P.skin, expect, need }); };
  if (!side) {
    R.mat = FUR;
    ell(R, 0, -17.7 + hy, 3.05, 2.5, P.fur, A);                     // hair
    ell(R, 0, -15.0 + hy, 3.7, 3.3, P.fur, A);                      // beard
    R.poly([[-3.1, -14.3 + hy], [3.1, -14.3 + hy], [0, -10.9 + hy]], P.fur, A);
    ell(R, 0, -13.3 + hy, 2.3, 1.5, P.furD, 0.35 * A);
    R.capsule(-1.6, -13.6 + hy, -0.8, -12.2 + hy, 0.35, P.furD, 0.5 * A);
    R.capsule(1.5, -13.7 + hy, 0.9, -12.3 + hy, 0.35, P.furD, 0.5 * A);
    R.mat = A > 0.6 ? MAT.SKIN : 0;
    ell(R, 0, -17.9 + hy, 2.35, 2.25, P.skin, A);                    // face
    ell(R, 0.9, -17.2 + hy, 1.2, 1.4, P.skinD, 0.25 * A);
    for (const i of [-1, 1]) R.circle(i * 1.45, -17.0 + hy, 0.8, P.cheek, 0.7 * A);
    R.mat = 0;
    // eyes
    const lk = (pose.look || 0) * 0.15;
    for (const i of [-1, 1]) {
      const ex = i * 0.88 + lk, ey = -18.35 + hy;
      if (i === 1 && (pose.wink || 0) > 0.5) {
        R.capsule(ex - 0.4, ey + 0.05, ex, ey - 0.2, 0.28, P.eye, A);
        R.capsule(ex, ey - 0.2, ex + 0.4, ey + 0.05, 0.28, P.eye, A);
      } else {
        ell(R, ex, ey, 0.32, 0.44, P.eye, A);
        R.circle(ex + 0.1, ey - 0.16, 0.13, P.white, A);
      }
      R.capsule(i * 0.35, -19.1 + hy - (pose.brow || 0) * 0.3, i * 1.55, -19.3 + hy - (pose.brow || 0) * 0.3, 0.6, P.fur, A);
      if (i === 1 && (pose.wink || 0) > 0.5) feat(ex, ey, '-', P.eye, P.eye);
      else feat(ex, ey, 'o', P.eye, P.eye, '•');
    }
    anchors.eye = WL(0.88, -18.35 + hy);
    // mouth (under the mustache)
    const my = -15.8 + hy;
    if (mouthOpen > 0.05) {
      ell(R, 0, my + 0.15 + mouthOpen * 0.35, 0.75 + 0.25 * mouthOpen, 0.2 + 0.7 * mouthOpen, P.mouth, A);
      if (mouthOpen > 0.3) ell(R, 0, my + 0.35 + mouthOpen * 0.6, 0.5, 0.25 * mouthOpen, P.tongue, A);
    } else {
      R.capsule(-0.6, my + 0.1, 0, my + 0.1 + sm * 0.3, 0.3, P.mouth, A);
      R.capsule(0, my + 0.1 + sm * 0.3, 0.6, my + 0.1, 0.3, P.mouth, A);
    }
    anchors.mouth = WL(0, my + 0.3);
    if (mouthOpen > 0.3) feat(0, my + 0.15 + mouthOpen * 0.35, 'O', P.mouth, P.mouth, undefined, [MAT.SKIN, MAT.BEARD]);
    // nose
    R.circle(0, -17.3 + hy, 0.66, P.nose, A);
    R.circle(-0.2, -17.52 + hy, 0.2, P.white, 0.55 * A);
    anchors.nose = WL(0, -17.3 + hy);
    // mustache
    R.mat = FUR;
    for (const i of [-1, 1]) {
      ell(R, i * 1.15, -16.45 + hy, 1.45, 0.65, P.fur, A, i * 0.22);
      R.circle(i * 2.45, -16.8 + hy, 0.38, P.fur, A);
    }
    R.mat = 0;
    // hat
    R.poly([[-2.55, -19.3 + hy], [2.55, -19.3 + hy], [2.1, -21.0 + hy], [1.0, -22.2 + hy], [-0.6, -22.6 + hy], [-2.15, -21.4 + hy]], P.red, A);
    ell(R, -1.0, -20.6 + hy, 1.0, 0.8, P.redL, 0.3 * A);
    const sway = walk === null ? 0 : Math.sin(walk) * 0.25 * stride;
    R.polyline([[-0.3, -22.3 + hy], [2.3, -22.5 + hy], [3.5 + sway, -21.1 + hy]], 1.3, P.red, A);
    R.mat = FUR;
    R.circle(3.75 + sway, -20.3 + hy, 0.9, P.fur, A);
    R.capsule(-2.8, -19.45 + hy, 2.8, -19.45 + hy, 1.55, P.fur, A);
    R.mat = 0;
    R.capsule(-2.6, -19.05 + hy, 2.6, -19.05 + hy, 0.45, P.furD, 0.4 * A);
    anchors.top = WL(0, -22.6 + hy);
    anchors.head = WL(0, -17.8 + hy);
  } else {
    R.mat = FUR;
    ell(R, -0.5, -17.4 + hy, 2.4, 2.4, P.fur, A);                    // hair
    ell(R, 1.0, -15.2 + hy, 3.0, 3.2, P.fur, A);                     // beard
    R.poly([[-1.3, -14.1 + hy], [3.6, -14.3 + hy], [1.8, -10.9 + hy]], P.fur, A);
    ell(R, 0.8, -13.4 + hy, 1.8, 1.4, P.furD, 0.35 * A);
    R.mat = A > 0.6 ? MAT.SKIN : 0;
    ell(R, 1.0, -17.9 + hy, 2.1, 2.25, P.skin, A);                    // face
    R.mat = 0;
    ell(R, -0.6, -17.6 + hy, 1.1, 1.6, P.fur, A);                     // hair over the ear
    R.circle(1.85, -17.0 + hy, 0.78, P.cheek, 0.7 * A);
    const ex = 1.95, ey = -18.35 + hy;
    if ((pose.wink || 0) > 0.5) {
      R.capsule(ex - 0.35, ey + 0.05, ex, ey - 0.2, 0.28, P.eye, A);
      R.capsule(ex, ey - 0.2, ex + 0.35, ey + 0.05, 0.28, P.eye, A);
    } else {
      ell(R, ex, ey, 0.28, 0.44, P.eye, A);
      R.circle(ex + 0.1, ey - 0.16, 0.12, P.white, A);
    }
    R.capsule(1.3, -19.15 + hy, 2.5, -19.25 + hy, 0.6, P.fur, A);
    anchors.eye = WL(ex, ey);
    if ((pose.wink || 0) > 0.5) feat(ex, ey, '-', P.eye, P.eye); else feat(ex, ey, 'o', P.eye, P.eye, '•');
    const my = -15.8 + hy;
    if (mouthOpen > 0.05) {
      ell(R, 2.35, my + 0.15 + mouthOpen * 0.35, 0.6 + 0.2 * mouthOpen, 0.2 + 0.65 * mouthOpen, P.mouth, A);
    } else {
      R.capsule(1.8, my + 0.1 + sm * 0.25, 2.6, my + 0.1, 0.3, P.mouth, A);
    }
    anchors.mouth = WL(2.4, my + 0.3);
    if (mouthOpen > 0.3) feat(2.35, my + 0.15 + mouthOpen * 0.35, 'O', P.mouth, P.mouth, undefined, [MAT.SKIN, MAT.BEARD]);
    R.circle(3.05, -17.4 + hy, 0.7, P.nose, A);
    R.circle(2.85, -17.62 + hy, 0.2, P.white, 0.55 * A);
    anchors.nose = WL(3.05, -17.4 + hy);
    R.mat = FUR;
    ell(R, 2.25, -16.45 + hy, 1.5, 0.62, P.fur, A, 0.12);
    R.circle(3.6, -16.75 + hy, 0.38, P.fur, A);
    R.mat = 0;
    // hat (tip flops backward)
    R.poly([[-1.9, -19.3 + hy], [3.0, -19.3 + hy], [2.3, -21.1 + hy], [0.7, -22.4 + hy], [-1.2, -22.2 + hy]], P.red, A);
    ell(R, 1.6, -20.6 + hy, 1.0, 0.7, P.redL, 0.3 * A);
    const sway = walk === null ? 0 : Math.cos(walk * 2) * 0.3 * stride;
    R.polyline([[0.2, -22.2 + hy], [-2.4, -22.1 + hy], [-3.6, -20.7 + sway + hy]], 1.3, P.red, A);
    R.mat = FUR;
    R.circle(-3.85, -19.9 + sway + hy, 0.9, P.fur, A);
    R.capsule(-2.1, -19.45 + hy, 3.2, -19.45 + hy, 1.55, P.fur, A);
    R.mat = 0;
    R.capsule(-1.9, -19.05 + hy, 3.0, -19.05 + hy, 0.45, P.furD, 0.4 * A);
    anchors.top = WL(0.5, -22.4 + hy);
    anchors.head = WL(1.0, -17.8 + hy);
  }
  if (soot > 0.3) {
    ell(R, side ? 0.6 : -1.2, -18.6 + hy, 0.7, 0.4, P.soot, 0.45 * soot * A);
    ell(R, side ? 1.6 : 1.5, -16.0 + hy, 0.6, 0.3, P.soot, 0.4 * soot * A);
  }
  // eye glint
  const tw = cl(pose.twinkle || 0);
  if (tw > 0.02) {
    const gx = side ? 2.05 : 0.98, gy = -18.5 + hy;
    R.capsule(gx - 0.8 * tw, gy, gx + 0.8 * tw, gy, 0.16, [1, 1, 0.9], A);
    R.capsule(gx, gy - 0.8 * tw, gx, gy + 0.8 * tw, 0.16, [1, 1, 0.9], A);
    R.glow(gx, gy, 0.5, [1, 0.95, 0.7], 0.6 * tw);
  }
  R.pop();
  R.pop(); // lean

  // arms in front; in side view the near sleeve went on before the head (the beard is in front of
  // his shoulders) and only the hand goes over it, so a cookie or a finger reaches his face
  if (!side) { drawArm(gL, false, pose.holdL); drawArm(gR, false, pose.holdR); }
  else drawArm(gR, false, pose.holdR, 'hand');

  anchors.handL = W(...gL.H);
  anchors.handR = W(...gR.H);
  anchors.sack = W(side ? -4 : -2.2, -15 + oy);
  R.pop();
  return anchors;
}
