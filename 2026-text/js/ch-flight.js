// Chapter 3: takeoff, 37 years of flight, landing on the roof, Santa to the chimney.
import { era } from './era.js';
import { G, rgb, hex, ANSI, camera, toText, BLACK } from './grid.js';
import { PRE, GROUND_Y, GROUND_ROW } from './layout.js';
import { PH } from './ch-original.js';
import {
  YS, T_LAND, T_STOP, T_END, yearAt, yearFloat, leadX, speedAt, X_STOP, FORM_TEXT, FORM_PIX, formCenter,
  feetY, alt, SCENE, LAND, hash, h2, clamp, smooth, lerp, LIGHTS, WALL, ridgeSpot, onRidge, ridgeD,
} from './world.js';
import { sky, stars, moon, aurora, hills, ground, house, drawChimney, aboveLine, tree, lamp, deer, deerPoint, sleighPoint, sleigh, dot, mul, mixc } from './draw.js';

let S = null;       // sprites (loaded lazily so a missing file can't break the page)
let SANTA = null;   // procedural Santa
import('./sprites.js').then(m => { S = m; }).catch(() => {});
import('./santa.js').then(m => { SANTA = m; }).catch(() => {});

const ERAS = {};
for (let y = 1989; y <= 2026; y++) ERAS[y] = era(y);

// ---------- colors for the text eras ----------
const CGA = [0x000000, 0x55FFFF, 0xFF55FF, 0xFFFFFF].map(hex);
function ansiColor(e, idx) {
  if (e.quant === 'mono') return idx === 0 ? PH.bg : idx === 8 ? PH.dim : idx >= 9 ? PH.bright : PH.norm;
  if (e.quant === 'cga') {
    if (idx === 0) return CGA[0];
    if ([1, 3, 5, 9, 11, 13].includes(idx)) return CGA[2];
    if ([7, 15].includes(idx)) return CGA[3];
    return CGA[1];
  }
  if (e.quant === 'ansi8') return hex(ANSI[idx & 7]);
  return hex(ANSI[idx]);
}
const KEYS = { k: 0, r: 1, g: 2, y: 3, b: 4, m: 5, c: 6, w: 7, d: 8, R: 9, G: 10, Y: 11, B: 12, M: 13, C: 14, W: 15 };
function drawTextSprite(grid, x, y, sp, colorOf) {
  if (!sp) return;
  const lines = sp.lines || sp, colors = sp.colors || [];
  for (let r = 0; r < lines.length; r++) {
    const row = [...lines[r]], cr = colors[r] ? [...colors[r]] : [];
    for (let c = 0; c < row.length; c++) {
      if (row[c] === ' ') continue;
      grid.put(x + c, y + r, row[c], colorOf(cr[c] || ' '));
    }
  }
}

// ---------- fallback art if sprites.js isn't there ----------
const FB_MIDR = [['   yy  ', '~(=)0  ', '  \\/   '], ['   yy  ', '~(=)0  ', ' | |   '], ['   yy  ', '~(=)0  ', '/   \\  ']];
const FB_SLEIGH = ['        _*  ', '  .-.  {"}  ', ' (%%%) /#\\- ', '|\\__________/|', ' `=========\' '];

// ---------- camera ----------
function formTop(lead, form) {
  let top = 1e9;
  for (const el of form) top = Math.min(top, feetY(lead + el.x + el.w / 2) - (el.kind === 'sleigh' ? 14 : 10.5));
  return top;
}

// ======================================================================
// ASCII eras (1989–1990): 80 columns of 7-bit text
// ======================================================================
const phash = (x, y) => {   // same field hash as the prelude, so the hand-off is seamless
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function drawAscii(grid, t, L, e) {
  const lead = leadX(t);
  const cols = L.cols, rows = L.rows;
  const camX = Math.floor(lead + formCenter(true) - L.viewW / 2);
  let camRow = GROUND_ROW - (rows - 5);
  const topRow = Math.floor(formTop(lead, FORM_TEXT) / 2);
  if (topRow - camRow < 1) camRow = topRow - 1;
  const mono = e.quant === 'mono';
  const col = idx => ansiColor(e, idx);
  const N = mono ? PH.norm : col(7), Dm = mono ? PH.dim : col(8 + 0) , B = mono ? PH.bright : col(15);
  grid.clear(mono ? PH.bg : BLACK);
  const put = (wx, wr, ch, c) => { const x = wx - camX, r = wr - camRow; if (x >= 0 && x < cols && r >= 0 && r < rows && ch !== ' ') grid.set(x, r, G(ch), c); };
  // the field: stars, ground line, snow (world-anchored, exactly as in the prelude)
  for (let x = 0; x < cols; x++) {
    const wx = x + camX;
    for (let r = 0; r < rows; r++) {
      const wr = r + camRow;
      if (wr < 10) {
        const h = phash(wx, wr);
        if (h < 0.022) {
          const tw = phash(wx, wr + 99) < 0.3 && (Math.floor(t * 2 + h * 1000) % 5 === 0);
          put(wx, wr, tw ? '+' : (h < 0.004 ? '*' : '.'), h < 0.008 ? N : (mono ? Dm : col(e.quant === 'cga' ? 7 : 8)));
        }
      } else if (wr === GROUND_ROW) put(wx, wr, '_', N);
      else if (wr > GROUND_ROW) {
        const h = phash(wx, wr + 50);
        if (h < 0.06) put(wx, wr, h < 0.02 ? ',' : h < 0.04 ? '.' : '`', mono ? Dm : col(7));
      }
    }
  }
  // a moon, from 1990
  if (!mono && S?.ASCII_MOON) drawTextSprite(grid, cols - 14, Math.max(1, 1 - camRow), S.ASCII_MOON, k => col(KEYS[k] ?? 15));
  // scenery
  const gRow = GROUND_ROW - camRow;
  const colorOf = k => (mono ? N : col(KEYS[k] ?? 7));
  for (const it of SCENE.near) {
    const sx = Math.round(it.x - camX);
    if (sx > cols + 2 || sx < -24) continue;
    if (it.type === 'house') {
      if (it.landing) continue;
      const sp = S?.ASCII_HOUSES?.[it.seed % (S.ASCII_HOUSES.length)];
      if (!sp) continue;
      const h = sp.lines.length;
      drawTextSprite(grid, sx, gRow - h, sp, colorOf);
      if (e.f.lights && sp.lights) sp.lights.forEach(([r, c], i) => {
        if (h2(i + it.seed, Math.floor(t * 2.5)) < 0.7) grid.put(sx + c, gRow - h + r, 'o', col([9, 10, 11, 12, 13, 14][(i + it.lightSet) % 6]));
      });
    } else if (it.type === 'tree') {
      const sp = S?.ASCII_TREES?.[it.seed % (S.ASCII_TREES.length)];
      if (sp) drawTextSprite(grid, sx, gRow - sp.lines.length, sp, k => (mono ? N : col(KEYS[k] ?? 2)));
    }
  }
  // the team (same draw order as the prelude: sleigh, back deer, front deer opaque, harness, Rudolph)
  const frames = S?.MIDR || FB_MIDR;
  const v = speedAt(t);
  const order = frames.length >= 3 ? [2, 0, 1, 0] : [0, 1];
  const legF = i => (v < 0.5 ? 0 : order[(Math.floor(t * 10) + i) % order.length]);
  const pos = el => {
    const xc = lead + el.x + el.w / 2;
    return { sx: Math.round(lead + el.x - camX), feetRow: Math.floor(feetY(xc) / 2) - 1 - camRow };
  };
  const spr = (x, y, sp, c, nose, opaque) => {
    const lines = sp.lines || sp, colors = sp.colors || [];
    for (let j = 0; j < lines.length; j++) for (let i = 0; i < lines[j].length; i++) {
      const ch = lines[j][i];
      if (ch === ' ') { if (opaque) grid.set(x + i, y + j, 0); continue; }
      const k = colors[j] ? colors[j][i] : ' ';
      grid.put(x + i, y + j, ch, k === 'n' && nose ? nose : (mono ? c : col(KEYS[k] ?? 3)));
    }
  };
  const sl = pos(FORM_TEXT[0]);
  const ssp = S?.SLEIGH?.santa || FB_SLEIGH;
  const sLines = ssp.lines || ssp;
  spr(sl.sx, sl.feetRow - sLines.length + 1, ssp, N);
  const deers = FORM_TEXT.filter(el => el.kind === 'deer');
  for (const el of deers) if (el.back) { const p = pos(el); spr(p.sx, p.feetRow - 3, frames[legF(el.pair + 1)], N, mono ? N : col(3)); }
  const fronts = deers.filter(el => !el.back && !el.rudolph).map(el => ({ el, ...pos(el) }));
  for (const o of fronts) spr(o.sx, o.feetRow - 2, frames[legF(o.el.pair)], N, mono ? N : col(3), true);
  const rud = { el: FORM_TEXT[FORM_TEXT.length - 1], ...pos(FORM_TEXT[FORM_TEXT.length - 1]) };
  // harness on each element's body row
  const hrow = o => o.feetRow - 1;
  const sRow = sl.feetRow - 1;
  const sEnd = (sLines[sLines.length - 2] || '').trimEnd().length;
  const chain = [{ sx: sl.sx, end: sl.sx + sEnd, row: sRow }, ...fronts.map(o => ({ sx: o.sx, end: o.sx + 5, row: hrow(o) })), { sx: rud.sx, end: 0, row: hrow(rud) }];
  for (let i = 0; i + 1 < chain.length; i++) {
    const a = chain[i], b = chain[i + 1];
    for (let x = a.end; x < b.sx; x++) grid.put(x, Math.round(lerp(a.row, b.row, (x - a.end) / Math.max(1, b.sx - a.end))), '-', N);
  }
  spr(rud.sx, rud.feetRow - 2, frames[legF(0)], N, mono ? B : col(9));
  return { camX, camRow };
}

// ======================================================================
// Raster eras (1991–2026)
// ======================================================================

function moonState(t, cam) {
  const vs = cam.W / 80;
  let mx = cam.x0 + cam.W * 0.8, my = cam.y0 + cam.H * 0.17, mr = 4.2 * vs;
  const y = yearAt(t);
  if (y === 2025) {
    const u = (t - YS[2025]) / (YS[2026] - YS[2025]);
    const b = smooth(0, 0.3, u) * (1 - smooth(0.75, 1, u));
    mr = lerp(4.2 * vs, Math.min(cam.H * 0.42, cam.W * 0.3), b);
    mx = cam.x0 + cam.W * lerp(0.8, lerp(0.75, 0.3, u), b);
    my = cam.y0 + cam.H * lerp(0.17, 0.42, b);
  }
  return { mx, my, mr };
}

function cameraFor(t, L, e, lead) {
  let z = Math.min(1, L.viewW / 86);
  if (e.kind === 'ansi') z = 1;
  let cx = lead + formCenter(false);
  let H = L.viewH / z;
  const band = e.kind === 'ansi' ? 6 : 10;
  let cy = GROUND_Y + band - H / 2;
  const top = formTop(lead, FORM_PIX);
  if (top - 3 < cy - H / 2) cy = top - 3 + H / 2;
  if (e.f.camera && t < T_LAND) {
    const k = smooth(YS[2014], YS[2016], t);
    cx += Math.sin(t * 0.35) * 5 * k;
    const zz = 1 + (0.06 + 0.06 * Math.sin(t * 0.21)) * k;
    z *= zz;
    H = L.viewH / z;
    const fy = feetY(lead - 28) - 6;
    cy = lerp(cy, Math.min(GROUND_Y + 10 - H / 2, fy + H * 0.05), 0.5 * k);
  }
  // landing: frame the house and the team along its ridge, then close in on the chimney
  if (t > T_LAND) {
    const k = smooth(T_LAND + 1.5, T_STOP + 1.5, t);
    const zl = (L.portrait ? 0.85 : 0.88) * Math.min(1, L.viewW / 80);
    const k2 = smooth(T_STOP + 1.5, T_STOP + 6, t);
    const tx = lerp(LAND.ax + 22, LAND.ax + 12, k2), ty = LAND.ridgeY + lerp(12, 5, k2);
    cx = lerp(cx, tx, k); cy = lerp(cy, ty, k); z = lerp(z, zl * lerp(1, 1.2, k2), k);
  }
  return { cx, cy, z };
}

// ======================================================================
// ANSI eras (1991–1995): the scene drawn straight into 80 columns, one
// character per cell, with only the brightness ramp " .:-=+*#%@" and the
// 8 (then 16) ANSI colors on black. Flat shapes, one texture each, a black
// sky: little enough that it still reads with so few characters and colors.
// ======================================================================
const WALL_ANSI = [1, 7, 4, 2, 7, 3, 5];        // ANSI color per WALL entry in world.js
function drawAnsi(ctx, grid, t, L, e) {
  const lead = leadX(t);
  const { cx, cy } = cameraFor(t, L, e, lead);
  const cols = grid.cols, rows = grid.rows;
  const W = L.viewW, H = L.viewH;
  const x0 = Math.round(cx - W / 2), y0 = cy - H / 2;
  const cw = W / cols, chh = H / rows;
  const col = idx => (e.quant === 'ansi8' && idx === 8 ? ansiColor(e, 7) : ansiColor(e, idx));
  const cX = wx => Math.floor((wx - x0) / cw), cY = wy => Math.floor((wy - y0) / chh);
  const blank = (x, y) => { if (x >= 0 && y >= 0 && x < cols && y < rows) return grid.code[y * cols + x] === 0; return false; };
  const put = (x, y, ch, k) => grid.put(x, y, ch, col(k));
  const sprite = (x, y, sp, keyCol, chOf) => {
    for (let r = 0; r < sp.lines.length; r++) {
      const line = sp.lines[r], cl = sp.colors[r];
      for (let c = 0; c < line.length; c++) {
        if (line[c] === ' ') continue;
        const k = cl[c];
        put(x + c, y + r, chOf ? chOf(line[c], k) : line[c], keyCol(k));
      }
    }
  };
  grid.clear(BLACK);
  const gRow = cY(GROUND_Y);

  // stars: a few points of light that twinkle through . + *
  for (let i = 0; i < 26; i++) {
    const span = W * 1.3;
    const x = cX(x0 + ((((hash(i * 3 + 1) * span - x0 * 0.05) % span) + span) % span) - W * 0.15);
    const y = cY(y0 + Math.pow(hash(i * 3 + 2), 1.3) * (GROUND_Y - 12 - y0));
    if (y >= gRow - 6) continue;
    const tw = h2(i, Math.floor(t * 1.5));
    put(x, y, tw < 0.08 ? '*' : tw < 0.2 ? '+' : '.', hash(i * 5) < 0.35 ? 15 : 7);
  }

  // the moon: a disc whose edge cells use lighter characters
  const M = moonState(t, { x0, y0, W, H });
  for (let r = cY(M.my - M.mr) - 1; r <= cY(M.my + M.mr) + 1; r++) {
    for (let c = cX(M.mx - M.mr) - 1; c <= cX(M.mx + M.mr) + 1; c++) {
      let n = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) {
        const wx = x0 + (c + (i + 0.5) / 2) * cw, wy = y0 + (r + (j + 0.5) / 4) * chh;
        if ((wx - M.mx) ** 2 + (wy - M.my) ** 2 < M.mr * M.mr) n++;
      }
      if (n >= 3) put(c, r, n >= 6 ? '@' : '%', 15);
      else grid.set(c, r, 0);
    }
  }

  // snow on the ground: a bright edge, then quiet dots
  for (let r = gRow; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (r === gRow) put(c, r, '-', 15);
    else if (h2(c + x0, r * 7 + 3) < 0.28) put(c, r, '.', 7);
  }

  // houses, trees and lamps along the street (the near layer only)
  for (const it of SCENE.near) {
    if (it.landing || it.x > x0 + W + 6 || it.x + (it.w || 2) < x0 - 8) continue;
    if (it.type === 'house') {
      const wallTop = GROUND_Y - it.wallH, ridgeY = wallTop - it.roofH;
      const a = cX(it.x), b = cX(it.x + it.w) - 1, wr = cY(wallTop), rr = cY(ridgeY);
      const wc = WALL_ANSI[WALL.indexOf(it.wall)] ?? 7;
      // chimney
      if (it.chimney >= 0) {
        const ccx = cX(it.x + it.w * it.chimney);
        for (let r = rr; r < wr; r++) for (let c = ccx; c <= ccx + 1; c++) put(c, r, '#', 1);
        put(ccx, rr - 1, '=', 15); put(ccx + 1, rr - 1, '=', 15);
      }
      // walls
      for (let r = wr; r < gRow; r++) for (let c = a; c <= b; c++) put(c, r, '=', wc);
      // roof: snow-covered, stepping in toward the ridge
      const mid = (a + b) / 2, half = (b - a) / 2 + 1;
      for (let r = rr; r < wr; r++) {
        const hw = half * (r - rr + 1) / (wr - rr);
        for (let c = Math.ceil(mid - hw); c <= Math.floor(mid + hw); c++) put(c, r, r === rr || Math.abs(c - mid) > hw - 1 ? '@' : '%', r === rr ? 15 : 7);
      }
      // lights under the eave, every third cell
      if (e.f.lights && it.lights) for (let c = a; c <= b; c += 3) {
        if (h2(c - a + it.seed, Math.floor(t * 2.5)) < 0.75) put(c, wr, '*', [9, 10, 11, 12, 13, 14][((c - a) / 3 + it.lightSet) % 6]);
      }
      // a door (an opening) and lit windows
      const dc = Math.round(a + (b - a) * it.door);
      for (let r = Math.max(wr + 1, gRow - 2); r < gRow; r++) { grid.set(dc, r, 0); grid.set(dc + 1, r, 0); }
      const wy = Math.min(gRow - 2, wr + 2);
      for (const u of [0.18, 0.82]) {
        const wx = Math.round(a + (b - a) * u - 0.5);
        if (Math.abs(wx - dc) < 3) continue;
        put(wx, wy, '@', 11); put(wx + 1, wy, '@', 11);
      }
    } else if (it.type === 'tree') {
      const xc = cX(it.x + it.w / 2), top = cY(GROUND_Y - it.h), base = gRow - 1;
      const n = base - top;
      for (let r = top; r < base; r++) {
        const hw = Math.round((r - top + 1) / n * it.w / 2);
        for (let c = xc - hw; c <= xc + hw; c++) put(c, r, '+', 2);
      }
      put(xc, base, '#', 3);
      if (it.lit) put(xc, top - 1, '*', 11);
    } else {
      const xc = cX(it.x);
      put(xc, gRow - 3, '@', 11); put(xc, gRow - 2, ':', 7); put(xc, gRow - 1, ':', 7);
    }
  }

  // the team: the sleigh, the harness, the four front deer and Rudolph (the
  // back row of the pairs is left out; at this size it only muddles the shapes)
  const D = S?.ANSI_DEER, SL = S?.ANSI_SLEIGH;
  if (D && SL) {
    const v = speedAt(t);
    const order = [0, 1, 2, 1];
    const legF = i => (v < 0.5 ? 1 : order[(Math.floor(t * 10) + i) % order.length]);
    const pos = el => {
      const x = lead + el.x, fy = feetY(x + el.w / 2);
      return { c: cX(x), r: cY(fy - 0.01) };
    };
    const deerCol = rud => k => (k === 'n' ? (rud ? 9 : 3) : KEYS[k]);
    const deerCh = rud => (ch, k) => (k === 'n' ? (rud ? '@' : '%') : ch);
    const sl = pos(FORM_PIX[0]);
    const slTop = sl.r - SL.lines.length + 1;
    sprite(sl.c, slTop, SL, k => KEYS[k]);
    const fronts = FORM_PIX.filter(el => el.kind === 'deer' && !el.back).map(el => ({ el, ...pos(el) }));
    // harness: from the sleigh's front to each deer's chest, on the body row
    const chain = [{ end: sl.c + 19, row: slTop + 4 }, ...fronts.map(o => ({ start: o.c + 1, end: o.c + 9, row: o.r - 2 }))];
    for (let i = 0; i + 1 < chain.length; i++) {
      const A = chain[i], B = chain[i + 1];
      for (let x = A.end; x < B.start; x++) put(x, Math.round(lerp(A.row, B.row, (x - A.end) / Math.max(1, B.start - A.end))), '-', 3);
    }
    for (const o of fronts) {
      const sp = D[legF(o.el.pair || 0)];
      sprite(o.c, o.r - sp.lines.length + 1, sp, deerCol(o.el.rudolph), deerCh(o.el.rudolph));
    }
  }

  // falling snow, from 1993: only in empty sky
  if (e.f.snow) for (let i = 0; i < 30; i++) {
    const span = W + 4, hh = H;
    const x = cX(x0 + ((((hash(i * 7 + 1) * 3000 - t * 4) % span) + span) % span));
    const y = cY(y0 + ((((hash(i * 7 + 2) * 700 + t * 6) % hh) + hh) % hh));
    if (blank(x, y)) put(x, y, hash(i) < 0.25 ? '*' : '.', 15);
  }
}

const PROF = (globalThis.PROF = {});
let _pt = 0;
const mark = k => { const n = performance.now(); PROF[k] = (PROF[k] || 0) + n - _pt; _pt = n; };
function drawRaster(ctx, grid, t, L, e) {
  _pt = performance.now();
  const R = ctx.raster, D = e.detail, f = e.f;
  const lead = leadX(t);
  const { cx, cy, z } = cameraFor(t, L, e, lead);
  const cam = camera(R, L, e.mode, cx, cy, z);
  R.aa = e.aa;

  sky(R, cam, e, t);
  if (f.aurora) aurora(R, cam, e, t, smooth(YS[2016], YS[2018], t));
  stars(R, cam, e, t, 160);
  const M = moonState(t, cam);
  moon(R, M.mx, M.my, M.mr, e, t);
  mark('sky');
  for (let l = 0; l < f.hills; l++) hills(R, cam, e, t, l);
  mark('hills');
  // far layer
  if (f.farHouses) {
    const p = 0.55, off = cam.x0 * (1 - p);
    R.rect(cam.x0 - 2, GROUND_Y - 3.2, cam.W + 4, 4, [0.5, 0.55, 0.75]);
    for (const it of SCENE.far) {
      const X = it.x + off;
      if (X > cam.x0 + cam.W + 2 || X + it.w < cam.x0 - 2) continue;
      if (it.type === 'house') house(R, it, X, GROUND_Y - 2.6, e, t, { dim: 0.62, noLawn: true });
      else tree(R, it, X, GROUND_Y - 2.6, e, t, 0.6);
    }
  }
  mark('far');
  ground(R, cam, e, t);
  mark('ground');
  // near scenery
  let landingInfo = null;
  for (const it of SCENE.near) {
    if (it.x > cam.x0 + cam.W + 6 || it.x + (it.w || 2) < cam.x0 - 8) continue;
    if (it.type === 'house') {
      const info = house(R, it, it.x, GROUND_Y, e, t, { skipChimney: it.landing });
      if (it.landing) landingInfo = info;
    } else if (it.type === 'tree') tree(R, it, it.x, GROUND_Y, e, t);
    else lamp(R, it.x, GROUND_Y, e, t);
  }
  mark('near');
  // Santa's walk to the chimney (after the landing)
  const ts = t - T_STOP;
  const santaOut = ts > 1.2;
  const chim = landingInfo?.chim;
  let santaLate = null;
  if (chim && ts > 0) {
    santaLate = santaOnRoof(R, ts, chim, e, t);
  }
  if (chim && !(santaLate && santaLate.inFront)) drawChimney(R, chim, 0, 1, D);

  // ---- the team ----
  const fly = t < T_LAND ? smooth(0, 6, alt(lead)) : 1 - smooth(T_STOP - 1.2, T_STOP - 0.1, t);
  const gallop = t * Math.PI * 2 * (fly > 0.5 ? 2.0 : 2.6);
  const idle = 1 - fly;
  const els = FORM_PIX.map(el => {
    const x = lead + el.x, xc = x + el.w / 2;
    let fy = feetY(xc);
    const tilt = f.bank && fly > 0.3 ? Math.atan2(feetY(xc + 2) - feetY(xc - 2), 4) * 0.8 : 0;
    if (el.back) fy -= 1.8;
    const inMoon = yearAt(t) === 2025 && Math.hypot(xc - M.mx, fy - 5 - M.my) < M.mr * 0.95 ? 0.88 : 0;
    if (t > T_LAND) {
      // settling onto the ridge, which runs away from us: each one glides to its
      // spot and shrinks with the distance, Rudolph first and the sleigh last
      const r = ridgeSpot(el), t0 = T_STOP - 4.6 + (-el.x / 66) * 1.6;
      const k = smooth(t0, t0 + 3.2, t);
      return { el, x: lerp(x, r.x, k), fy: lerp(fy, r.fy, k), s: lerp(1, r.s, k), tilt: tilt * (1 - k), shear: LAND.slope * k, sil: inMoon };
    }
    return { el, x, fy, s: 1, tilt, shear: 0, sil: inMoon };
  });
  const drawEl = o => {
    const { el } = o;
    if (el.kind === 'sleigh') {
      sleigh(R, o.x, o.fy, o.s, t, { tilt: o.tilt, shear: o.shear, D, sil: o.sil, santa: !santaOut });
      return;
    }
    const ph = (ts > 0 ? 0 : gallop) + (el.pair || 0) * 0.9 + (el.back ? 0.5 : 0) + (el.rudolph ? 0.3 : 0);
    const breathe = idle * Math.sin(t * 2 + (el.pair || 0)) * 0.05;
    deer(R, o.x, o.fy, o.s, ph, { fly: Math.max(fly, ts > 0 ? 0 : 0.15), tilt: o.tilt + breathe, D, rudolph: el.rudolph, dim: el.back ? 0.68 : 1, sil: o.sil });
  };
  // traces: sleigh front -> each front deer's chest -> Rudolph
  const sl = els[0];
  const reins = () => {
    const pts = [sleighPoint(sl.x, sl.fy, sl.s, sl.tilt, sl.shear, 18.6, -5.4)];
    for (const o of els) if (o.el.kind === 'deer' && !o.el.back) pts.push(deerPoint(o.x, o.fy, o.s, o.tilt, 5.6, -4.4));
    R.polyline(pts, 0.3 * sl.s, mixc([0.35, 0.2, 0.1], [0.02, 0.02, 0.05], sl.sil));
    if (!santaOut) {
      const hand = sleighPoint(sl.x, sl.fy, sl.s, sl.tilt, sl.shear, 15.4, -7.2);
      const p1 = pts[1];
      R.polyline([hand, [(hand[0] + p1[0]) / 2, (hand[1] + p1[1]) / 2 + 1.2 * sl.s], [p1[0] + 0.8 * sl.s, p1[1] - 1.2 * sl.s]], 0.16 * sl.s, [0.85, 0.7, 0.3]);
    }
  };
  if (t > T_STOP - 2.6) {
    // on the ridge they stand one behind another: draw from the farthest to the nearest
    reins();
    els.filter(o => o.el.kind === 'deer').sort((a, b) => b.el.x - a.el.x).forEach(drawEl);
    drawEl(sl);
  } else {
    els.filter(o => o.el.back).forEach(drawEl);
    drawEl(sl);
    reins();
    els.filter(o => o.el.kind === 'deer' && !o.el.back).forEach(drawEl);
  }
  // Rudolph's nose
  const rud = els[els.length - 1];
  const nose = deerPoint(rud.x, rud.fy, rud.s, rud.tilt, 8.9, -6.4);
  if (f.noseGlow) {
    const fl = 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3);
    R.glow(nose[0], nose[1], lerp(0.6, 1.15, D) * fl * rud.s, [1, 0.1, 0.05], lerp(0.5, 0.8, D));
    if (D > 0.55) R.glow(nose[0] + 2, nose[1] + 1, 4.5, [0.22, 0.02, 0.01], 0.22 * fl);
  }
  mark('team');
  // sparkle trail behind the sleigh
  const trail = [];
  if (f.trail && t < T_STOP - 1) {
    const rate = 40, life = lerp(0.8, 1.6, D);
    for (let i = Math.floor((t - life) * rate); i <= Math.floor(t * rate); i++) {
      const ts0 = i / rate, age = t - ts0;
      if (age < 0 || age > life || ts0 < 3) continue;
      const lx = leadX(ts0) - 66 + 1 + hash(i) * 3;
      const ly = feetY(lx) - 0.5 + hash(i + 7) * 2;
      const x = lx - age * 2 + (hash(i + 3) - 0.5) * age * 4, y = ly + age * age * 3;
      const k = (1 - age / life);
      const c = hash(i + 11) < 0.5 ? [1, 0.85, 0.4] : [0.8, 0.9, 1];
      dot(R, x, y, c, k * 1.2);
      if (D > 0.6 && hash(i + 13) < 0.15) trail.push([x, y, k]);
    }
  }
  if (santaLate && santaLate.after) santaLate.after();
  // falling snow
  const flakes = [];
  if (f.snow) {
    const n = Math.round(lerp(40, 260, D));
    for (let i = 0; i < n; i++) {
      const depth = hash(i * 13 + 5);
      const span = cam.W + 8, hh = cam.H + 4;
      const x = cam.x0 - 4 + ((((hash(i * 13 + 1) * 5000 - t * (2 + depth * 4) - cam.x0 * depth * 0.6) % span) + span) % span);
      const y = cam.y0 - 2 + (((hash(i * 13 + 2) * 900 + t * (3 + depth * 5)) % hh) + hh) % hh;
      const xx = x + Math.sin(t * 1.3 + i) * 0.8;
      if (f.flakes && depth > 0.93) { flakes.push([xx, y, depth]); continue; }
      if (f.braille && depth < 0.55) { flakes.push([xx, y, -depth]); continue; }
      if (D > 0.5 && depth > 0.75) { flakes.push([xx, y, 2]); continue; }   // near flakes: a '*' glyph
      else dot(R, xx, y, [1, 1, 1], 0.55 + depth * 0.45, false);
    }
  }

  mark('particles');
  toText(R, grid, e);
  mark('toText');

  // ---- glyph overlays ----
  const W = c => rgb(c[0] * 255, c[1] * 255, c[2] * 255);
  for (const [x, y, d] of flakes) {
    const [gx, gy] = cam.cell(x, y);
    if (gx < 0 || gy < 0 || gx >= grid.cols || gy >= grid.rows) continue;
    if (d === 2) grid.over(gx, gy, hash(Math.round(x * 5)) < 0.7 ? '*' : '+', W([0.92, 0.95, 1]));
    else if (d > 0) grid.over(gx, gy, ['❄', '❅', '❆', '✻'][Math.floor(hash(Math.round(x * 3)) * 4)], W([0.95, 0.97, 1]));
    else if (e.grad) {
      // 2020s: soft snow, dot characters that fade with distance and sit where the flake is
      const ci = gy * grid.cols + gx;
      if (!LIGHT.has(grid.code[ci])) continue;
      const sy = clamp(Math.floor(((y - cam.y0) / cam.H * grid.rows - gy) * 3), 0, 2);
      const dd = -d;   // 0 (far) .. 0.55
      grid.over(gx, gy, sy === 0 ? '˙' : sy === 2 ? '.' : dd > 0.35 ? '∙' : '·', W(mixc([0.35, 0.4, 0.55], [0.95, 0.97, 1], 0.35 + dd * 1.2)));
    } else {
      const ci = gy * grid.cols + gx;
      if (grid.code[ci] !== 0) continue;
      // a small flake, as a punctuation mark sitting where the flake is in the cell
      const sy = clamp(Math.floor(((y - cam.y0) / cam.H * grid.rows - gy) * 3), 0, 2);
      grid.code[ci] = G(sy === 0 ? (hash(i_(x)) < 0.5 ? "'" : '`') : sy === 1 ? (hash(i_(x)) < 0.6 ? '·' : '-') : (hash(i_(x)) < 0.6 ? '.' : ','));
      grid.fg[ci] = W([0.9, 0.93, 1]);
    }
  }
  for (const [x, y, k] of trail) {
    const [gx, gy] = cam.cell(x, y);
    grid.over(gx, gy, k > 0.6 ? '✦' : k > 0.3 ? '✧' : '·', W([1, 0.9 * k + 0.1, 0.5 * k]));
  }
  if (e.year >= 2014) {
    for (let i = 0; i < 10; i++) {
      const b = Math.sin(t * (0.8 + hash(i) * 1.5) + i * 2);
      if (b < 0.6) continue;
      const span = cam.W * 1.25;
      const x = cam.x0 + ((((hash(i * 3 + 101) * span - cam.x0 * 0.05) % span) + span) % span) - cam.W * 0.12;
      const y = cam.y0 + Math.pow(hash(i * 3 + 102), 1.6) * (GROUND_Y - 16 - cam.y0);
      const [gx, gy] = cam.cell(x, y);
      grid.over(gx, gy, b > 0.9 ? '✦' : '⋆', W([1, 1, 0.9 * b]));
    }
  }
  mark('overlay');
  return cam;
}

const i_ = x => Math.round(x * 7);
// light characters a snowflake may replace (sky, not things)
const LIGHT = new Set([' ', '·', '˙', '.', '`', "'", '-', '~', '≈', ',', ':'].map(c => G(c)));

// ---------- Santa leaves the sleigh and goes down the chimney ----------
function santaOnRoof(R, ts, chim, e, t) {
  // positions along the ridge (d back from the front gable); he grows as he walks toward us
  const sl = ridgeSpot(FORM_PIX[0]);
  const seatX = sl.x + 12.2 * sl.s, seatY = sl.fy + (LAND.slope * 2.2 - 6) * sl.s;
  const dOut = ridgeD(FORM_PIX[0].x) - 2.5;                 // just behind the sleigh
  const dCh = LAND.chimD + 2.4 * chim.s + 1.6;                // beside the chimney
  const at = d => onRidge(d);
  const chX = chim.x + chim.w / 2, chTop = chim.top - 1.2;
  let x, y, sc = 0.4, pose = { face: 'left', sack: true, tint: [0.72, 0.72, 0.88] }, inFront = false, puff = 0;
  if (ts < 1.2) return null;                          // still seated
  if (ts < 2.2) {                                     // hop out of the sleigh onto the ridge
    const u = (ts - 1.2) / 1.0, p = at(dOut);
    x = lerp(seatX, p.x, u); y = lerp(seatY, p.y, u) - Math.sin(u * Math.PI) * 3; sc *= lerp(sl.s, p.s, u);
    pose.walk = null;
  } else if (ts < 5.2) {                              // walk along the ridge to the chimney
    const u = (ts - 2.2) / 3.0, p = at(lerp(dOut, dCh, u));
    x = p.x; y = p.y; sc *= p.s;
    pose.walk = ts * 9;
  } else if (ts < 6.4) {                              // climb up onto the chimney
    const u = smooth(0, 1, (ts - 5.2) / 1.2), p = at(dCh);
    x = lerp(p.x, chX, u); y = lerp(p.y, chTop, u) - Math.sin(u * Math.PI) * 2.5; sc *= lerp(p.s, chim.s, u);
  } else if (ts < 7.6) {                              // a wave to us
    x = chX; y = chTop; sc *= chim.s; pose.face = 'front'; pose.armR = -2.4 + Math.sin(ts * 12) * 0.4; pose.mouth = 0.4;
  } else {                                            // and down he goes
    const u = clamp((ts - 7.6) / 0.7, 0, 1);
    x = chX; y = chTop + u * u * 11; sc *= chim.s; pose.face = 'front'; pose.armL = -2.8; pose.armR = -2.8;
    inFront = true; puff = clamp((ts - 8.1) / 1.2, 0, 1);
  }
  const s = sc;
  const draw = () => {
    if (SANTA?.drawSanta) SANTA.drawSanta(R, x, y, s, pose);
    else {
      R.push(); R.translate(x, y); R.scale(s, s);
      R.rect(-3, -6, 6, 6, [0.8, 0.08, 0.1]); R.circle(0, -8, 2.5, [1, 0.8, 0.7]); R.ellipse(0, -6.5, 2.6, 1.8, [0.95, 0.95, 0.95]);
      R.poly([[-2.6, -9.5], [2.6, -9.5], [2.0, -14]], [0.8, 0.08, 0.1]); R.circle(2.0, -14, 0.9, [1, 1, 1]);
      if (pose.sack) R.ellipse(3.5, -6, 2.6, 3, [0.45, 0.2, 0.12]);
      R.pop();
    }
  };
  if (inFront) {
    // he's dropping into the chimney: draw only what's above its rim, then the chimney over him
    aboveLine(R, chim.top - 0.6, draw);
    return {
      inFront: true,
      after: () => {
        drawChimney(R, chim, 0, 1, e.detail);
        if (puff > 0 && puff < 1) for (let i = 0; i < 14; i++) {
          const a = hash(i) * Math.PI - Math.PI, r = puff * (2 + hash(i + 5) * 4);
          R.circle(chX + Math.cos(a) * r, chim.top - 1.5 + Math.sin(a) * r * 0.7 - puff * 2, 0.7 + puff * 1.2, [0.35, 0.33, 0.36], 0.55 * (1 - puff));
        }
      },
    };
  }
  return { inFront: false, after: draw };
}

// ======================================================================
let lastL = null;
export const flightChapter = {
  name: 'flight',
  fixed: t => yearAt(t) === 1989,
  era(t) { return ERAS[yearAt(t)]; },
  draw(ctx, grid, t, L, e) {
    lastL = L;
    grid.resize(L.cols, L.rows);
    if (e.kind === 'ascii') drawAscii(grid, t, L, e);
    else if (e.kind === 'ansi') drawAnsi(ctx, grid, t, L, e);
    else drawRaster(ctx, grid, t, L, e);
  },
  hud(t, e) {
    const y = yearAt(t);
    let year = String(y);
    if (y === 2000 && t - YS[2000] < 0.8) year = '19100';
    if (t > T_STOP + 2) return { year, spec: '', opacity: 0 };
    const dims = lastL ? `${lastL.cols}×${lastL.rows}` : '';
    const color = e.quant === 'mono' ? '#5f8' : e.quant === 'cga' ? '#5ff' : y < 1996 ? '#ff5' : y < 2004 ? '#fd8' : '#fff';
    return { year, spec: [dims, ...e.hud].join(' · '), color, opacity: 0.9 };
  },
  fx(t, e) {
    const y = yearAt(t);
    if (y === 1989) return null;
    const since = t - YS[y];
    const prev = ERAS[y - 1];
    const big = prev && (prev.kind !== e.kind || prev.mode !== e.mode || (prev.fx.curv > 0) !== (e.fx.curv > 0));
    const g = Math.max(0, 1 - since / (big ? 0.45 : 0.2)) * (big ? 1 : 0.35);
    const out = g > 0 ? { glitch: g } : {};
    if (t > T_END - 1) out.fade = clamp((T_END - t) / 1, 0, 1);
    return out;
  },
  done: t => t >= T_END,
};
