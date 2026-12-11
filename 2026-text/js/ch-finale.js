// Chapter 5: back on the roof. Santa pops out of the chimney, hops into the
// sleigh, and they fly off past the moon. Then the end card.
import { era } from './era.js';
import { camera, toText, rgb } from './grid.js';
import { GROUND_Y } from './layout.js';
import { X_STOP, FORM_PIX, SCENE, LAND, hash, clamp, smooth, lerp } from './world.js';
import { sky, stars, moon, aurora, hills, ground, house, drawChimney, tree, lamp, deer, deerPoint, sleigh, dot } from './draw.js';

let SANTA = null;
import('./santa.js').then(m => { SANTA = m; }).catch(() => {});

const E = era(2026);
const DUR = 22;
const T = { out: 0.4, perch: 1.6, hop: 2.6, seated: 3.6, go: 4.2, gone: 11.5, card: 11.0 };

function santa(R, x, y, s, pose) {
  if (SANTA?.drawSanta) { SANTA.drawSanta(R, x, y, s, pose); return; }
  R.push(); R.translate(x, y); R.scale(s, s);
  R.rect(-3, -6, 6, 6, [0.8, 0.08, 0.1]); R.circle(0, -8, 2.5, [1, 0.8, 0.7]); R.ellipse(0, -6.5, 2.6, 1.8, [0.95, 0.95, 0.95]);
  R.poly([[-2.6, -9.5], [2.6, -9.5], [2.0, -14]], [0.8, 0.08, 0.1]); R.circle(2.0, -14, 0.9, [1, 1, 1]);
  R.pop();
}

// Camera center for the finale: k = 0 framing the roof, 1 turned to follow the team.
const PAN = [46, -5];
function camAt(L, zl, k) {
  const H0 = L.viewH / zl;
  return [X_STOP - 30 + k * PAN[0], Math.min(LAND.ridgeY - 0.06 * H0, GROUND_Y + 4 - H0 / 2) + k * PAN[1]];
}
// The moon hangs in the sky at a fixed place in the frame (it's far away): center and radius
// for a camera centered at c, with the window size of cam. Upper right; on tall (portrait)
// screens no higher above the roof than on a wide one, so the flight away keeps its shape.
function moonAt(c, cam, L, zl) {
  const { W, H } = cam, c0 = camAt(L, zl, 0);
  const dy = Math.max(-H * 0.24, LAND.ridgeY - 0.25 * W - c0[1]);
  return [c[0] - W / 2 + W * 0.74, c[1] + dy, Math.min(H * 0.2, W * 0.11)];
}
const TAKEOFF = [14, -4];   // how far the formation rises and moves during lift-off

// The flight path for the lead's hooves after lift-off, as a cubic curve in the world:
// gently climbing to the right, across the lower half of the moon (where it hangs once the
// camera has turned), and up into the sky beyond it. at(a) gives the point a world units
// along the path (before the start: the formation's line), its direction, and the
// perspective scale there (1 near, 0.1 at the far end).
function flightPath(P0, moon, mr) {
  const [mx, my] = moon;
  const P = [P0, [P0[0] + 16, P0[1] - 2.5], [mx - mr * 1.15, my + mr * 0.7], [mx + mr * 1.55, my - mr * 0.9]];
  const N = 120, X = new Float64Array(N + 1), Y = new Float64Array(N + 1), A = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const u = i / N, v = 1 - u;
    X[i] = v * v * v * P[0][0] + 3 * v * v * u * P[1][0] + 3 * v * u * u * P[2][0] + u * u * u * P[3][0];
    Y[i] = v * v * v * P[0][1] + 3 * v * v * u * P[1][1] + 3 * v * u * u * P[2][1] + u * u * u * P[3][1];
    if (i) A[i] = A[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
  }
  const len = A[N];
  const scale = u => 1 / (1 + 9 * Math.pow(u, 2.6));
  const at = a => {
    if (a <= 0) return { x: P0[0] + a, y: P0[1], tx: 1, ty: 0, s: 1, a };
    if (a >= len) a = len;
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] < a) lo = m; else hi = m; }
    const f = (a - A[lo]) / Math.max(1e-9, A[hi] - A[lo]);
    const tx = X[hi] - X[lo], ty = Y[hi] - Y[lo];
    return { x: X[lo] + tx * f, y: Y[lo] + ty * f, tx, ty, s: scale((lo + f) / N), a };
  };
  return { at, len, end: P[3] };
}

export const finaleChapter = {
  name: 'finale',
  era: () => E,
  draw(ctx, grid, t, L, e) {
    const R = ctx.raster;
    const zl = Math.min(1, L.viewW / 92);
    // the camera turns to follow the team as it leaves the roof, so the moon is ahead of them
    const [cx, cy] = camAt(L, zl, smooth(T.go + 0.2, T.go + 3.0, t));
    const cam = camera(R, L, e.mode, cx, cy, zl);
    const vs = cam.W / 80;
    sky(R, cam, e, t);
    aurora(R, cam, e, t, 1);
    stars(R, cam, e, t, 180);
    const [mx, my, mr] = moonAt([cx, cy], cam, L, zl);
    moon(R, mx, my, mr, e, t);
    for (let l = 0; l < 3; l++) hills(R, cam, e, t, l);
    ground(R, cam, e, t);
    let chim = null;
    for (const it of SCENE.near) {
      if (it.x > cam.x0 + cam.W + 6 || it.x + (it.w || 2) < cam.x0 - 8) continue;
      if (it.type === 'house') { const info = house(R, it, it.x, GROUND_Y, e, t, { skipChimney: it.landing }); if (it.landing) chim = info.chim; }
      else if (it.type === 'tree') tree(R, it, it.x, GROUND_Y, e, t);
      else lamp(R, it.x, GROUND_Y, e, t);
    }
    const ridge = LAND.ridgeY;
    const chX = chim ? chim.x + chim.w / 2 : 0, chTop = chim ? chim.top - 1.2 : 0;

    // ---- Santa: up the chimney, onto the roof, into the sleigh ----
    const seatX = X_STOP - 66 + 12.2;
    let seated = t >= T.seated;
    if (!seated && t >= T.out) {
      let x = chX, y, pose = { face: 'front', sack: false, tint: [0.72, 0.72, 0.88] };
      let hidden = true;
      if (t < T.perch) { const u = smooth(T.out, T.perch, t); y = chTop + (1 - u) * 10; pose.fingerNose = 1; }
      else if (t < T.hop) { y = chTop; pose.fingerNose = 1 - smooth(T.perch + 0.6, T.hop, t); pose.mouth = 0.3; hidden = false; }
      else { const u = smooth(T.hop, T.seated, t); x = lerp(chX, seatX, u); y = lerp(chTop, ridge - 5, u) - Math.sin(u * Math.PI) * 6; pose.face = 'right'; hidden = false; }
      santa(R, x, y, 0.4, pose);
      drawChimney(R, chim, ridge, 1, e.detail);
      if (hidden) {
        for (let i = 0; i < 10; i++) {
          const u = clamp((t - T.out) / 1.4, 0, 1), a = hash(i) * Math.PI - Math.PI, r = u * (2 + hash(i + 5) * 4);
          R.circle(chX + Math.cos(a) * r, chim.top - 1.5 + Math.sin(a) * r * 0.7 - u * 3, 0.6 + u * 1.2, [0.35, 0.33, 0.36], 0.5 * (1 - u));
        }
      }
    } else if (chim) drawChimney(R, chim, ridge, 1, e.detail);

    // ---- the team: lift off together, then fly away across the moon into the sky ----
    // 1. lift-off: the formation leaves the roof as one, rising and gathering speed to the right
    // 2. away: every reindeer and the sleigh follow one flight path (the camera has turned to
    //    follow them, so the moon is ahead), spaced by their place in the formation and
    //    shrinking with distance, across the moon and up into the sky, where they twinkle out.
    const fly = smooth(T.go, T.go + 0.8, t);
    const TK = 1.6;                                             // lift-off duration
    const qk = clamp((t - T.go) / TK, 0, 1), up = qk * qk;
    const P0 = [X_STOP + TAKEOFF[0], ridge + TAKEOFF[1]];       // where the lead joins the path
    const path = flightPath(P0, moonAt(camAt(L, zl, 1), cam, L, zl), mr);
    const p2 = clamp((t - T.go - TK) / (T.gone - T.go - TK), 0, 1);
    if (p2 < 1) {
      const aL = path.len * (1 - Math.pow(1 - p2, 1.45));      // distance flown along the path
      const els = FORM_PIX.map(el => {
        const back = -el.x;                                     // formation distance behind Rudolph
        let x, fy, s1 = 1, tilt = 0;
        if (t < T.go + TK) {                                    // lifting off, in formation
          x = X_STOP + el.x + TAKEOFF[0] * up; fy = ridge + TAKEOFF[1] * up;
        } else {
          let sc = path.at(aL).s, q = null;
          for (let it = 0; it < 3; it++) { q = path.at(aL - back * sc); sc = (path.at(aL).s + q.s) / 2; }
          x = q.x; fy = q.y; s1 = q.s;
          tilt = clamp(Math.atan2(q.ty, q.tx), -0.6, 0.25) * clamp(q.a / 8, 0, 1);
        }
        if (el.back) fy -= 1.8 * s1 * fly;
        const inMoon = Math.hypot(x + el.w * s1 / 2 - mx, fy - 4 * s1 - my) < mr * 0.98 ? 0.85 : 0;
        return { el, x, fy, s: s1, tilt, sil: inMoon };
      });
      const gallop = t * Math.PI * 2 * 2.2;
      const drawEl = o => {
        if (o.el.kind === 'sleigh') { sleigh(R, o.x, o.fy, o.s, t, { tilt: o.tilt, D: 1, sil: o.sil, santa: seated, wave: seated && t < T.go + 2.5 }); return; }
        const ph = gallop * fly + (o.el.pair || 0) * 0.9 + (o.el.back ? 0.5 : 0);
        deer(R, o.x, o.fy, o.s, ph, { fly: Math.max(0.05, fly), tilt: o.tilt, D: 1, rudolph: o.el.rudolph, dim: o.el.back ? 0.68 : 1, sil: o.sil });
      };
      els.filter(o => o.el.back).forEach(drawEl);
      drawEl(els[0]);
      const sl = els[0];
      const pts = [deerPoint(sl.x, sl.fy, sl.s, sl.tilt, 18.6, -5.4)];
      for (const o of els) if (o.el.kind === 'deer' && !o.el.back) pts.push(deerPoint(o.x, o.fy, o.s, o.tilt, 5.6, -4.4));
      R.polyline(pts, 0.3 * sl.s, [0.35, 0.2, 0.1]);
      els.filter(o => o.el.kind === 'deer' && !o.el.back).forEach(drawEl);
      const rud = els[els.length - 1];
      const nose = deerPoint(rud.x, rud.fy, rud.s, rud.tilt, 8.9, -6.4);
      const fl = 0.85 + 0.15 * Math.sin(t * 13);
      R.glow(nose[0], nose[1], Math.max(0.5, 1.15 * rud.s) * fl, [1, 0.1, 0.05], 0.9);
      // sparkle trail behind the sleigh, drifting down as it fades
      if (t > T.go + 0.3) for (let i = 0; i < 70; i++) {
        const k = i / 70, d = k * 30 * sl.s;
        const tx = Math.cos(sl.tilt), ty = Math.sin(sl.tilt);
        const x2 = sl.x + 1 - d * tx, y2 = sl.fy - 3 * sl.s - d * ty;
        dot(R, x2 + (hash(i) - 0.5) * 2 * sl.s, y2 + k * k * 4 * sl.s + hash(i + 9) * 2 * sl.s, [1, 0.85, 0.5], (1 - k) * 1.2 * fly);
      }
    }
    // the twinkle where they vanish
    const tw = Math.sin(clamp((t - (T.gone - 0.5)) / 1.4, 0, 1) * Math.PI);
    if (tw > 0.01) {
      R.glow(path.end[0], path.end[1], 1.2, [1, 0.9, 0.6], 0.9 * tw);
      R.mark(path.end[0], path.end[1], tw > 0.5 ? '✦' : '+', [1, 0.95, 0.75]);
    }
    // falling snow
    for (let i = 0; i < 200; i++) {
      const depth = hash(i * 13 + 5), span = cam.W + 8, hh = cam.H + 4;
      const x = cam.x0 - 4 + ((((hash(i * 13 + 1) * 5000 - t * (1 + depth * 2)) % span) + span) % span) + Math.sin(t * 1.3 + i) * 0.8;
      const y = cam.y0 - 2 + (((hash(i * 13 + 2) * 900 + t * (3 + depth * 5)) % hh) + hh) % hh;
      if (depth > 0.8) R.circle(x, y, (0.18 + depth * 0.2) * vs, [1, 1, 1], 0.85);
      else dot(R, x, y, [1, 1, 1], 0.5 + depth * 0.5, false);
    }

    // ---- end card ----
    const c = smooth(T.card, T.card + 2, t);
    if (c > 0) {
      for (let i = 0; i < R.r.length; i++) { const k = 1 - c * 0.72; R.r[i] *= k; R.g[i] *= k; R.b[i] *= k; }
      const big = Math.min(cam.W * 0.13, cam.H * 0.2);
      const ccx = cam.x0 + cam.W / 2, ccy = cam.y0 + cam.H * 0.4;
      const a1 = smooth(T.card + 0.5, T.card + 2.5, t), a2 = smooth(T.card + 2, T.card + 4, t), a3 = smooth(T.card + 3.5, T.card + 5.5, t);
      R.text('asciixmas', ccx, ccy, big, [0.35, 1, 0.5], { align: 'center', font: 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace', alpha: a1, maxW: cam.W * 0.9 });
      // the small lines stay words: printed as real characters, double size where they fit
      R.label('1989 – 2026', ccx, ccy + big * 0.85, big * 0.32, [0.95, 0.85, 0.55], { align: 'center', alpha: a2, maxW: cam.W * 0.9 });
      R.label('From Larry Bartz and Sean Bartz', ccx, ccy + big * 1.35, big * 0.27, [0.92, 0.92, 0.96], { align: 'center', alpha: a3, maxW: cam.W * 0.9 });
    }
    toText(R, grid, e);
    // a few glyph stars
    for (let i = 0; i < 14; i++) {
      const b = Math.sin(t * (0.8 + hash(i) * 1.5) + i * 2);
      if (b < 0.55) continue;
      const x = cam.x0 + hash(i * 3 + 101) * cam.W, y = cam.y0 + Math.pow(hash(i * 3 + 102), 1.6) * cam.H * 0.45;
      const [gx, gy] = cam.cell(x, y);
      grid.over(gx, gy, b > 0.9 ? '✦' : '⋆', rgb(255, 255, 230 * b));
    }
  },
  hud: () => null,
  fx: (t) => ({ fade: Math.min(1, t / 0.6) }),
  done: t => t >= DUR,
};
