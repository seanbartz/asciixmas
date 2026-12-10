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

export const finaleChapter = {
  name: 'finale',
  era: () => E,
  draw(ctx, grid, t, L, e) {
    const R = ctx.raster;
    const zl = Math.min(1, L.viewW / 92);
    const k0 = smooth(T.go, T.go + 5, t);
    const H0 = L.viewH / zl;
    const cx = X_STOP - 30 + k0 * 8, cy = Math.min(LAND.ridgeY - 0.06 * H0, GROUND_Y + 4 - H0 / 2) - k0 * 4;
    const cam = camera(R, L, e.mode, cx, cy, zl);
    const vs = cam.W / 80;
    sky(R, cam, e, t);
    aurora(R, cam, e, t, 1);
    stars(R, cam, e, t, 180);
    const mx = cam.x0 + cam.W * 0.74, my = cam.y0 + cam.H * 0.26, mr = Math.min(cam.H * 0.2, cam.W * 0.11);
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
    const chX = chim.x + chim.w / 2, chTop = chim.top - 1.2;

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
    } else drawChimney(R, chim, ridge, 1, e.detail);

    // ---- the team: on the roof, then away toward the moon, shrinking ----
    const go = clamp((t - T.go) / (T.gone - T.go), 0, 1);
    const ease = go * go * (3 - 2 * go);
    const s = lerp(1, 0.12, Math.pow(ease, 0.7));
    const lx = lerp(X_STOP, mx - cam.W * 0.05, ease) + Math.sin(ease * Math.PI) * 18;
    const ly = lerp(ridge, my + mr * 0.3, ease) - Math.sin(ease * Math.PI) * 10;
    const fly = smooth(T.go, T.go + 0.8, t);
    const lift = (x0) => (go > 0 ? -Math.max(0, (x0 / -66)) * 0 : 0);
    if (go < 0.999) {
      const els = FORM_PIX.map(el => {
        const sx = lx + el.x * s;
        const tilt = -0.25 * Math.sin(ease * Math.PI) * fly;
        const fy = ly - (el.back ? 1.8 * s : 0) + el.x * s * Math.sin(tilt) * 0.6 + lift(el.x);
        const inMoon = fly > 0.5 && Math.hypot(sx + el.w * s / 2 - mx, fy - 5 * s - my) < mr * 0.98 ? 0.85 : 0;
        return { el, x: sx, fy, tilt, sil: inMoon };
      });
      const gallop = t * Math.PI * 2 * 2.2;
      const drawEl = o => {
        if (o.el.kind === 'sleigh') { sleigh(R, o.x, o.fy, s, t, { tilt: o.tilt, D: 1, sil: o.sil, santa: seated, wave: seated && t < T.go + 2.5 }); return; }
        const ph = gallop * fly + (o.el.pair || 0) * 0.9 + (o.el.back ? 0.5 : 0);
        deer(R, o.x, o.fy, s, ph, { fly: Math.max(0.05, fly), tilt: o.tilt, D: 1, rudolph: o.el.rudolph, dim: o.el.back ? 0.68 : 1, sil: o.sil });
      };
      els.filter(o => o.el.back).forEach(drawEl);
      drawEl(els[0]);
      const pts = [deerPoint(els[0].x, els[0].fy, s, els[0].tilt, 18.6, -5.4)];
      for (const o of els) if (o.el.kind === 'deer' && !o.el.back) pts.push(deerPoint(o.x, o.fy, s, o.tilt, 5.6, -4.4));
      R.polyline(pts, 0.3 * s, [0.35, 0.2, 0.1]);
      els.filter(o => o.el.kind === 'deer' && !o.el.back).forEach(drawEl);
      const rud = els[els.length - 1];
      const nose = deerPoint(rud.x, rud.fy, s, rud.tilt, 8.9, -6.4);
      const fl = 0.85 + 0.15 * Math.sin(t * 13);
      R.glow(nose[0], nose[1], Math.max(0.5, 1.15 * s) * fl, [1, 0.1, 0.05], 0.9);
      // sparkle trail
      for (let i = 0; i < 90; i++) {
        const age = (i / 90) * 1.5, ts = t - age;
        if (ts < T.go + 0.3) continue;
        const g2 = clamp((ts - T.go) / (T.gone - T.go), 0, 1), e2 = g2 * g2 * (3 - 2 * g2);
        const s2 = lerp(1, 0.12, Math.pow(e2, 0.7));
        const x2 = lerp(X_STOP, mx - cam.W * 0.05, e2) + Math.sin(e2 * Math.PI) * 18 - 66 * s2;
        const y2 = lerp(ridge, my + mr * 0.3, e2) - Math.sin(e2 * Math.PI) * 10;
        dot(R, x2 + (hash(i) - 0.5) * 2 * s2, y2 + age * age * 3 + hash(i + 9) * s2 * 2, [1, 0.85, 0.5], (1 - age / 1.5) * 1.2);
      }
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
