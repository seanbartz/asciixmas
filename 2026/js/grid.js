// Character grid, glyph encoding, palettes, and a small software rasterizer
// whose pixels are turned back into characters (half blocks, quadrants,
// sextants, octants) the way modern terminal image viewers do it.

export const K = { SPACE: 0, ATLAS: 1, MASK: 2, SEXT: 3, BRAILLE: 4, SHADE: 5, EIGHTH: 6, BOX: 7, DIAG: 8 };
export const code = (kind, p) => ((kind << 21) | p) >>> 0;

// ---------- colors: packed little-endian RGBA (0xAABBGGRR) ----------
export const rgb = (r, g, b) => ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
export const hex = h => rgb((h >> 16) & 255, (h >> 8) & 255, h & 255);
export const R_ = c => c & 255, G_ = c => (c >>> 8) & 255, B_ = c => (c >>> 16) & 255;
export const BLACK = rgb(0, 0, 0), WHITE = rgb(255, 255, 255);
export function mixc(a, b, t) {
  return rgb(R_(a) + (R_(b) - R_(a)) * t, G_(a) + (G_(b) - G_(a)) * t, B_(a) + (B_(b) - B_(a)) * t);
}
export const scalec = (c, k) => rgb(Math.min(255, R_(c) * k), Math.min(255, G_(c) * k), Math.min(255, B_(c) * k));

// ---------- glyph codes ----------
const BRAILLE_ORDER = [0, 2, 4, 1, 3, 5, 6, 7]; // braille bit -> row*2+col
const BOX = {
  '─': [0, 1, 0, 1], '│': [1, 0, 1, 0], '┌': [0, 1, 1, 0], '┐': [0, 0, 1, 1], '└': [1, 1, 0, 0], '┘': [1, 0, 0, 1],
  '├': [1, 1, 1, 0], '┤': [1, 0, 1, 1], '┬': [0, 1, 1, 1], '┴': [1, 1, 0, 1], '┼': [1, 1, 1, 1],
  '━': [0, 2, 0, 2], '┃': [2, 0, 2, 0], '┏': [0, 2, 2, 0], '┓': [0, 0, 2, 2], '┗': [2, 2, 0, 0], '┛': [2, 0, 0, 2],
  '═': [0, 3, 0, 3], '║': [3, 0, 3, 0], '╔': [0, 3, 3, 0], '╗': [0, 0, 3, 3], '╚': [3, 3, 0, 0], '╝': [3, 0, 0, 3],
  '╠': [3, 3, 3, 0], '╣': [3, 0, 3, 3], '╦': [0, 3, 3, 3], '╩': [3, 3, 0, 3], '╬': [3, 3, 3, 3],
  '╴': [0, 0, 0, 1], '╵': [1, 0, 0, 0], '╶': [0, 1, 0, 0], '╷': [0, 0, 1, 0],
  '╤': [0, 3, 1, 3], '╧': [1, 3, 0, 3], '╥': [0, 1, 3, 1], '╨': [3, 1, 0, 1], '╓': [0, 1, 3, 0], '╖': [0, 0, 3, 1],
};
const ROUND = { '╭': [0, 1, 1, 0], '╮': [0, 0, 1, 1], '╯': [1, 0, 0, 1], '╰': [1, 1, 0, 0] };
const QUAD = { 0x2596: 4, 0x2597: 8, 0x2598: 1, 0x2599: 13, 0x259A: 9, 0x259B: 7, 0x259C: 11, 0x259D: 2, 0x259E: 6, 0x259F: 14 };
export function quadToMask(q) { // q bits: 1 UL, 2 UR, 4 LL, 8 LR
  let m = 0;
  if (q & 1) m |= 0b00000101;
  if (q & 2) m |= 0b00001010;
  if (q & 4) m |= 0b01010000;
  if (q & 8) m |= 0b10100000;
  return m;
}

function compute(ch) {
  const cp = ch.codePointAt(0);
  if (cp === 32 || cp === 0xA0) return 0;
  if (BOX[ch]) { const a = BOX[ch]; return code(K.BOX, a[0] | (a[1] << 2) | (a[2] << 4) | (a[3] << 6)); }
  if (ROUND[ch]) { const a = ROUND[ch]; return code(K.BOX, a[0] | (a[1] << 2) | (a[2] << 4) | (a[3] << 6) | 256); }
  if (ch === '╱') return code(K.DIAG, 1);
  if (ch === '╲') return code(K.DIAG, 2);
  if (ch === '╳') return code(K.DIAG, 3);
  if (cp === 0x2588) return code(K.MASK, 0xFF);
  if (cp === 0x2580) return code(K.MASK, 0x0F);
  if (cp === 0x2584) return code(K.MASK, 0xF0);
  if (cp === 0x258C) return code(K.MASK, 0x55);
  if (cp === 0x2590) return code(K.MASK, 0xAA);
  if (QUAD[cp]) return code(K.MASK, quadToMask(QUAD[cp]));
  if (cp >= 0x2591 && cp <= 0x2593) return code(K.SHADE, cp - 0x2590);
  if (cp >= 0x2581 && cp <= 0x2587) return code(K.EIGHTH, (0 << 4) | (cp - 0x2580));
  if (cp >= 0x2589 && cp <= 0x258F) return code(K.EIGHTH, (1 << 4) | (0x2590 - cp));
  if (cp === 0x2594) return code(K.EIGHTH, (2 << 4) | 1);
  if (cp === 0x2595) return code(K.EIGHTH, (3 << 4) | 1);
  if (cp >= 0x2800 && cp <= 0x28FF) {
    const b = cp - 0x2800;
    let m = 0;
    for (let i = 0; i < 8; i++) if (b & (1 << i)) m |= 1 << BRAILLE_ORDER[i];
    return code(K.BRAILLE, m);
  }
  if (cp >= 0x1FB00 && cp <= 0x1FB3B) {
    let m = cp - 0x1FB00 + 1;
    if (m >= 21) m++;
    if (m >= 42) m++;
    return code(K.SEXT, m);
  }
  return code(K.ATLAS, cp);
}
const cache = new Map();
export function G(ch) {
  let c = cache.get(ch);
  if (c === undefined) { c = compute(ch); cache.set(ch, c); }
  return c;
}
export const braille = m => code(K.BRAILLE, m); // m in row*2+col bit order

// ---------- the grid ----------
export class Grid {
  constructor() { this.cols = 0; this.rows = 0; }
  resize(cols, rows) {
    if (cols === this.cols && rows === this.rows) return;
    this.cols = cols; this.rows = rows;
    const n = cols * rows;
    this.code = new Uint32Array(n);
    this.fg = new Uint32Array(n);
    this.bg = new Uint32Array(n);
    this.avg = new Uint32Array(n);
  }
  clear(bg = BLACK) {
    this.code.fill(0); this.fg.fill(WHITE); this.bg.fill(bg); this.avg.fill(bg);
  }
  set(x, y, c, fg, bg) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    this.code[i] = c;
    if (fg !== undefined) this.fg[i] = fg;
    if (bg !== undefined && bg !== null) { this.bg[i] = bg; this.avg[i] = bg; }
  }
  put(x, y, ch, fg, bg) { this.set(x, y, G(ch), fg, bg); }
  // put a glyph over whatever is there, using the cell's average color as background
  over(x, y, ch, fg) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    this.code[i] = G(ch); this.fg[i] = fg; this.bg[i] = this.avg[i];
  }
  text(x, y, s, fg, bg, opaque = false) {
    let i = 0;
    for (const ch of s) { if (ch !== ' ' || opaque) this.put(x + i, y, ch, fg, bg); i++; }
  }
  // lines: array of strings; colors: parallel strings of color keys, or a single color
  sprite(x, y, lines, colorOf, colors, opts = {}) {
    x = Math.round(x); y = Math.round(y);
    for (let r = 0; r < lines.length; r++) {
      const row = [...lines[r]];
      const cr = colors && colors[r] ? [...colors[r]] : null;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ' && !opts.opaque) continue;
        if (opts.skip && opts.skip.includes(ch)) continue;
        const k = cr ? (cr[c] || ' ') : ' ';
        this.put(x + c, y + r, ch === '`' && opts.tick ? "'" : ch, colorOf(k, ch), opts.bg);
      }
    }
  }
}

// ---------- palettes / quantizers (operate on 0..1 floats, return packed) ----------
export const ANSI = [0x000000, 0xAA0000, 0x00AA00, 0xAA5500, 0x0000AA, 0xAA00AA, 0x00AAAA, 0xAAAAAA,
  0x555555, 0xFF5555, 0x55FF55, 0xFFFF55, 0x5555FF, 0xFF55FF, 0x55FFFF, 0xFFFFFF];
const ANSI_RGB = ANSI.map(h => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]);
function nearest(list, r, g, b) {
  let best = 0, bd = 1e9;
  for (let i = 0; i < list.length; i++) {
    const p = list[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b;
    const d = dr * dr * 0.35 + dg * dg * 0.5 + db * db * 0.25;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
const C8 = ANSI_RGB.slice(0, 8);
const XT = [0, 95, 135, 175, 215, 255];
const xt = v => { v *= 255; let bi = 0; for (let i = 1; i < 6; i++) if (Math.abs(XT[i] - v) < Math.abs(XT[bi] - v)) bi = i; return XT[bi]; };
const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const QUANT = {
  ansi8: (r, g, b) => hex(ANSI[nearest(C8, r, g, b)]),
  ansi16: (r, g, b) => hex(ANSI[nearest(ANSI_RGB, r, g, b)]),
  vga256: (r, g, b) => rgb(xt(cl(r)), xt(cl(g)), xt(cl(b))),
  hi15: (r, g, b) => rgb(Math.round(cl(r) * 31) * 255 / 31, Math.round(cl(g) * 31) * 255 / 31, Math.round(cl(b) * 31) * 255 / 31),
  hi16: (r, g, b) => rgb(Math.round(cl(r) * 31) * 255 / 31, Math.round(cl(g) * 63) * 255 / 63, Math.round(cl(b) * 31) * 255 / 31),
  true: (r, g, b) => rgb(cl(r) * 255 + 0.5, cl(g) * 255 + 0.5, cl(b) * 255 + 0.5),
};
// step size used for ordered dithering
export const DSTEP = { ansi8: 0.5, ansi16: 0.33, vga256: 0.09, hi15: 1 / 31, hi16: 1 / 40, true: 0 };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);

// ---------- software rasterizer ----------
export class Raster {
  constructor() { this.w = 0; this.h = 0; }
  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.r = new Float32Array(w * h); this.g = new Float32Array(w * h); this.b = new Float32Array(w * h);
  }
  // world rectangle covered: x0,y0 top-left; ux,uy world units per pixel
  view(x0, y0, ux, uy) { this.x0 = x0; this.y0 = y0; this.ux = ux; this.uy = uy; this.M = [1, 0, 0, 1, 0, 0]; this.stack = []; this.aa = true; }
  push() { this.stack.push(this.M.slice()); }
  pop() { this.M = this.stack.pop(); }
  translate(x, y) { const m = this.M; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; }
  rotate(t) {
    const m = this.M, c = Math.cos(t), s = Math.sin(t);
    const a = m[0] * c + m[2] * s, b = m[1] * c + m[3] * s, cc = -m[0] * s + m[2] * c, d = -m[1] * s + m[3] * c;
    m[0] = a; m[1] = b; m[2] = cc; m[3] = d;
  }
  scale(sx, sy = sx) { const m = this.M; m[0] *= sx; m[1] *= sx; m[2] *= sy; m[3] *= sy; }
  // local y' = y + k x: keeps verticals vertical while horizontals slope (one-point perspective)
  shearY(k) { const m = this.M; m[0] += m[2] * k; m[1] += m[3] * k; }

  fill(r, g, b) { this.r.fill(r); this.g.fill(g); this.b.fill(b); }
  // vertical gradient by world y: stops [[y, [r,g,b]], ...]
  vgrad(stops) {
    for (let py = 0; py < this.h; py++) {
      const wy = this.y0 + (py + 0.5) * this.uy;
      let c = stops[stops.length - 1][1];
      if (wy <= stops[0][0]) c = stops[0][1];
      else for (let i = 1; i < stops.length; i++) {
        if (wy <= stops[i][0]) {
          const t = (wy - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
          const a = stops[i - 1][1], b = stops[i][1];
          c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          break;
        }
      }
      const o = py * this.w;
      this.r.fill(c[0], o, o + this.w); this.g.fill(c[1], o, o + this.w); this.b.fill(c[2], o, o + this.w);
    }
  }

  // generic shape: local bbox + signed distance fn (local units) -> blended fill
  shape(x0, y0, x1, y1, sdf, col, alpha = 1, add = false) {
    const m = this.M;
    const xs = [x0, x1, x0, x1], ys = [y0, y0, y1, y1];
    let pminx = 1e9, pminy = 1e9, pmaxx = -1e9, pmaxy = -1e9;
    for (let i = 0; i < 4; i++) {
      const wx = m[0] * xs[i] + m[2] * ys[i] + m[4], wy = m[1] * xs[i] + m[3] * ys[i] + m[5];
      const px = (wx - this.x0) / this.ux, py = (wy - this.y0) / this.uy;
      if (px < pminx) pminx = px; if (px > pmaxx) pmaxx = px;
      if (py < pminy) pminy = py; if (py > pmaxy) pmaxy = py;
    }
    const ax = Math.max(0, Math.floor(pminx - 1)), bx = Math.min(this.w - 1, Math.ceil(pmaxx + 1));
    const ay = Math.max(0, Math.floor(pminy - 1)), by = Math.min(this.h - 1, Math.ceil(pmaxy + 1));
    if (ax > bx || ay > by) return;
    const det = m[0] * m[3] - m[1] * m[2];
    if (Math.abs(det) < 1e-9) return;
    const i0 = m[3] / det, i1 = -m[1] / det, i2 = -m[2] / det, i3 = m[0] / det;
    const ex = m[4], ey = m[5];
    const pxl = Math.sqrt(this.ux * this.uy / Math.abs(det)); // pixel size in local units
    const aa = this.aa;
    const cr = col[0], cg = col[1], cb = col[2];
    for (let py = ay; py <= by; py++) {
      const wy = this.y0 + (py + 0.5) * this.uy - ey;
      let o = py * this.w + ax;
      for (let px = ax; px <= bx; px++, o++) {
        const wx = this.x0 + (px + 0.5) * this.ux - ex;
        const lx = i0 * wx + i2 * wy, ly = i1 * wx + i3 * wy;
        const d = sdf(lx, ly);
        let cov;
        if (aa) { cov = 0.5 - d / pxl; if (cov <= 0) continue; if (cov > 1) cov = 1; }
        else { if (d > 0) continue; cov = 1; }
        const a = cov * alpha;
        if (add) { this.r[o] += cr * a; this.g[o] += cg * a; this.b[o] += cb * a; }
        else { this.r[o] += (cr - this.r[o]) * a; this.g[o] += (cg - this.g[o]) * a; this.b[o] += (cb - this.b[o]) * a; }
      }
    }
  }
  circle(cx, cy, r, col, alpha = 1) {
    const m = this.M;
    if (m[1] !== 0 || m[2] !== 0 || m[0] !== m[3] || m[0] <= 0) {
      this.shape(cx - r, cy - r, cx + r, cy + r, (x, y) => Math.hypot(x - cx, y - cy) - r, col, alpha);
      return;
    }
    const wcx = m[0] * cx + m[4], wcy = m[3] * cy + m[5], wr = r * m[0];
    const pcx = (wcx - this.x0) / this.ux;
    const ay = Math.max(0, Math.floor((wcy - wr - this.y0) / this.uy)), by = Math.min(this.h - 1, Math.ceil((wcy + wr - this.y0) / this.uy));
    const aa = this.aa, cr = col[0], cg = col[1], cb = col[2], R = this.r, Gc = this.g, B = this.b, W = this.w;
    for (let py = ay; py <= by; py++) {
      const dy = this.y0 + (py + 0.5) * this.uy - wcy;
      let hw2 = wr * wr - dy * dy;
      let va = 1;
      if (hw2 <= 0) {
        if (!aa) continue;
        // thin sliver near the top/bottom: fade in
        const d = Math.abs(dy) - wr; if (d > this.uy * 0.5) continue;
        va = 0.5 - d / this.uy; hw2 = wr * this.uy * 0.5;
      } else if (aa) { const d = Math.abs(dy) - wr; va = Math.min(1, 0.5 - d / this.uy); }
      const hw = Math.sqrt(hw2) / this.ux;
      const X0 = pcx - hw, X1 = pcx + hw;
      const ax = Math.max(0, Math.floor(X0)), bx = Math.min(W - 1, Math.ceil(X1) - 1);
      let o = py * W + ax;
      for (let px = ax; px <= bx; px++, o++) {
        let c = aa ? Math.min(px + 1, X1) - Math.max(px, X0) : ((px + 0.5 >= X0 && px + 0.5 < X1) ? 1 : 0);
        if (c <= 0) continue;
        const a = c * va * alpha;
        R[o] += (cr - R[o]) * a; Gc[o] += (cg - Gc[o]) * a; B[o] += (cb - B[o]) * a;
      }
    }
  }
  ellipse(cx, cy, rx, ry, col, alpha = 1, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), m = Math.max(rx, ry), k = Math.min(rx, ry);
    this.shape(cx - m, cy - m, cx + m, cy + m, (x, y) => {
      const dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = -dx * s + dy * c;
      return (Math.hypot(u / rx, v / ry) - 1) * k;
    }, col, alpha);
  }
  capsule(x0, y0, x1, y1, w, col, alpha = 1) {
    const r = w / 2, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
    this.shape(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, (x, y) => {
      let t = ((x - x0) * dx + (y - y0) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) - r;
    }, col, alpha);
  }
  polyline(pts, w, col, alpha = 1) { for (let i = 0; i + 1 < pts.length; i++) this.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, col, alpha); }
  rect(x, y, w, h, col, alpha = 1, rad = 0) {
    const m = this.M;
    if (rad === 0 && m[1] === 0 && m[2] === 0 && m[0] > 0 && m[3] > 0) {
      // axis-aligned: exact box-filtered coverage, no per-pixel sdf
      const X0 = (m[0] * x + m[4] - this.x0) / this.ux, X1 = (m[0] * (x + w) + m[4] - this.x0) / this.ux;
      const Y0 = (m[3] * y + m[5] - this.y0) / this.uy, Y1 = (m[3] * (y + h) + m[5] - this.y0) / this.uy;
      const ax = Math.max(0, Math.floor(X0)), bx = Math.min(this.w - 1, Math.ceil(X1) - 1);
      const ay = Math.max(0, Math.floor(Y0)), by = Math.min(this.h - 1, Math.ceil(Y1) - 1);
      if (ax > bx || ay > by) return;
      const aa = this.aa, cr = col[0], cg = col[1], cb = col[2];
      const R = this.r, Gc = this.g, B = this.b, W = this.w;
      for (let py = ay; py <= by; py++) {
        let cy = Math.min(py + 1, Y1) - Math.max(py, Y0);
        if (!aa) cy = (py + 0.5 >= Y0 && py + 0.5 < Y1) ? 1 : 0;
        if (cy <= 0) continue;
        let o = py * W + ax;
        for (let px = ax; px <= bx; px++, o++) {
          let cx = Math.min(px + 1, X1) - Math.max(px, X0);
          if (!aa) cx = (px + 0.5 >= X0 && px + 0.5 < X1) ? 1 : 0;
          if (cx <= 0) continue;
          const a = cx * cy * alpha;
          R[o] += (cr - R[o]) * a; Gc[o] += (cg - Gc[o]) * a; B[o] += (cb - B[o]) * a;
        }
      }
      return;
    }
    const cx = x + w / 2, cy = y + h / 2, hx = w / 2 - rad, hy = h / 2 - rad;
    this.shape(x, y, x + w, y + h, (px, py) => {
      const qx = Math.abs(px - cx) - hx, qy = Math.abs(py - cy) - hy;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
    }, col, alpha);
  }
  // scanline polygon fill (even-odd), 4 vertical sub-samples, exact horizontal coverage
  poly(pts, col, alpha = 1) {
    const m = this.M, n = pts.length;
    const P = POLY_P.length >= n * 2 ? POLY_P : (POLY_P = new Float64Array(n * 4));
    let ymin = 1e9, ymax = -1e9;
    for (let i = 0; i < n; i++) {
      const x = pts[i][0], y = pts[i][1];
      const px = (m[0] * x + m[2] * y + m[4] - this.x0) / this.ux, py = (m[1] * x + m[3] * y + m[5] - this.y0) / this.uy;
      P[i * 2] = px; P[i * 2 + 1] = py;
      if (py < ymin) ymin = py; if (py > ymax) ymax = py;
    }
    const ay = Math.max(0, Math.floor(ymin)), by = Math.min(this.h - 1, Math.ceil(ymax) - 1);
    if (ay > by) return;
    const W = this.w;
    if (ROW.length < W + 2) ROW = new Float32Array(W + 2);
    const aa = this.aa, subs = aa ? 4 : 1, ws = 1 / subs;
    const cr = col[0], cg = col[1], cb = col[2], R = this.r, Gc = this.g, B = this.b;
    const xs = [];
    for (let py = ay; py <= by; py++) {
      let lo = W, hi = -1;
      for (let s = 0; s < subs; s++) {
        const sy = py + (s + 0.5) * ws;
        xs.length = 0;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const yi = P[i * 2 + 1], yj = P[j * 2 + 1];
          if ((yi > sy) !== (yj > sy)) xs.push(P[i * 2] + (P[j * 2] - P[i * 2]) * (sy - yi) / (yj - yi));
        }
        if (xs.length < 2) continue;
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          let x0 = xs[k], x1 = xs[k + 1];
          if (!aa) { x0 = Math.round(x0); x1 = Math.round(x1); }
          if (x1 <= 0 || x0 >= W) continue;
          x0 = Math.max(0, x0); x1 = Math.min(W, x1);
          const i0 = Math.floor(x0), i1 = Math.floor(x1);
          if (i0 < lo) lo = i0; if (Math.min(W - 1, i1) > hi) hi = Math.min(W - 1, i1);
          if (i0 === i1) { ROW[i0] += (x1 - x0) * ws; continue; }
          ROW[i0] += (i0 + 1 - x0) * ws;
          for (let x = i0 + 1; x < i1; x++) ROW[x] += ws;
          if (i1 < W) ROW[i1] += (x1 - i1) * ws;
        }
      }
      if (hi < lo) continue;
      let o = py * W + lo;
      for (let x = lo; x <= hi; x++, o++) {
        let c = ROW[x]; ROW[x] = 0;
        if (c <= 0) continue;
        if (c > 1) c = 1;
        const a = c * alpha;
        R[o] += (cr - R[o]) * a; Gc[o] += (cg - Gc[o]) * a; B[o] += (cb - B[o]) * a;
      }
    }
  }
  // additive soft light (evaluated on a coarser lattice when large)
  glow(cx, cy, r, col, k = 1, stMin = 1) {
    const m = this.M;
    const wx = m[0] * cx + m[2] * cy + m[4], wy = m[1] * cx + m[3] * cy + m[5];
    const sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    const wr = r * sc, WR = wr * 2.6;
    const ax = Math.max(0, Math.floor((wx - WR - this.x0) / this.ux)), bx = Math.min(this.w - 1, Math.ceil((wx + WR - this.x0) / this.ux));
    const ay = Math.max(0, Math.floor((wy - WR - this.y0) / this.uy)), by = Math.min(this.h - 1, Math.ceil((wy + WR - this.y0) / this.uy));
    if (ax > bx || ay > by) return;
    const rpx = wr / Math.max(this.ux, this.uy);
    const st = Math.max(stMin, rpx > 40 ? 4 : rpx > 14 ? 2 : 1);
    const ir2 = 1 / (wr * wr), cr = col[0] * k, cg = col[1] * k, cb = col[2] * k;
    const R = this.r, Gc = this.g, B = this.b, W = this.w;
    for (let py = ay; py <= by; py += st) {
      const dy = this.y0 + (py + st * 0.5) * this.uy - wy;
      const py1 = Math.min(by, py + st - 1);
      for (let px = ax; px <= bx; px += st) {
        const dx = this.x0 + (px + st * 0.5) * this.ux - wx;
        const d2 = (dx * dx + dy * dy) * ir2;
        if (d2 > 6.76) continue;
        const f = Math.exp(-d2);
        const px1 = Math.min(bx, px + st - 1);
        for (let yy = py; yy <= py1; yy++) {
          let o = yy * W + px;
          for (let xx = px; xx <= px1; xx++, o++) { R[o] += cr * f; Gc[o] += cg * f; B[o] += cb * f; }
        }
      }
    }
  }
  // fill below a height profile: top(wx) -> world y; anti-aliased top edge
  fillBelow(top, col, alpha = 1) {
    const R = this.r, Gc = this.g, B = this.b, W = this.w;
    for (let px = 0; px < W; px++) {
      const wx = this.x0 + (px + 0.5) * this.ux;
      const ty = (top(wx) - this.y0) / this.uy;
      const p0 = Math.max(0, Math.floor(ty));
      for (let py = p0; py < this.h; py++) {
        let a = py + 1 - ty; a = a > 1 ? alpha : a * alpha;
        if (a <= 0) continue;
        const o = py * W + px;
        R[o] += (col[0] - R[o]) * a; Gc[o] += (col[1] - Gc[o]) * a; B[o] += (col[2] - B[o]) * a;
      }
    }
  }
  // pixel-art sprite: 1 sprite pixel = pw x ph world units
  pixels(x, y, lines, pal, pw = 1, ph = 1, flip = false) {
    for (let j = 0; j < lines.length; j++) {
      const row = lines[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[flip ? row.length - 1 - i : i];
        const c = pal[ch];
        if (!c) continue;
        const px0 = Math.round((x + i * pw - this.x0) / this.ux), py0 = Math.round((y + j * ph - this.y0) / this.uy);
        const px1 = Math.round((x + (i + 1) * pw - this.x0) / this.ux), py1 = Math.round((y + (j + 1) * ph - this.y0) / this.uy);
        for (let py = Math.max(0, py0); py < Math.min(this.h, py1); py++)
          for (let px = Math.max(0, px0); px < Math.min(this.w, px1); px++) {
            const o = py * this.w + px; this.r[o] = c[0]; this.g[o] = c[1]; this.b[o] = c[2];
          }
      }
    }
  }
  // rasterized text (uses a 2D canvas for the glyph shapes)
  text(str, x, y, size, col, opts = {}) {
    const hpx = size / this.uy;
    if (hpx < 2) return;
    const key = str + '|' + Math.round(hpx * 4) + '|' + (opts.font || '') + '|' + (opts.weight || '') + '|' + (this.ux / this.uy).toFixed(3);
    let m = TEXTCACHE.get(key);
    if (!m) {
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      const font = `${opts.weight || 'bold'} ${Math.round(hpx * 4) / 4}px ${opts.font || 'Georgia, "Times New Roman", serif'}`;
      cx.font = font;
      const tw = cx.measureText(str).width;
      const sx = this.uy / this.ux; // non-square pixels: stretch horizontally
      cv.width = Math.ceil(tw * sx) + 4; cv.height = Math.ceil(hpx * 1.35) + 4;
      cx.font = font; cx.fillStyle = '#fff'; cx.textBaseline = 'middle';
      cx.setTransform(sx, 0, 0, 1, 2, 0);
      cx.fillText(str, 0, cv.height / 2);
      const d = cx.getImageData(0, 0, cv.width, cv.height).data;
      const a = new Float32Array(cv.width * cv.height);
      for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
      m = { w: cv.width, h: cv.height, a };
      if (TEXTCACHE.size > 300) TEXTCACHE.clear();
      TEXTCACHE.set(key, m);
    }
    if (opts.maxW && (m.w - 4) * this.ux > opts.maxW) {
      return this.text(str, x, y, size * opts.maxW / ((m.w - 4) * this.ux), col, Object.assign({}, opts, { maxW: 0 }));
    }
    let px0 = Math.round((x - this.x0) / this.ux), py0 = Math.round((y - this.y0) / this.uy - m.h / 2);
    if (opts.align === 'center') px0 -= Math.round(m.w / 2);
    else if (opts.align === 'right') px0 -= m.w;
    const al = opts.alpha === undefined ? 1 : opts.alpha;
    for (let j = 0; j < m.h; j++) {
      const py = py0 + j; if (py < 0 || py >= this.h) continue;
      for (let i = 0; i < m.w; i++) {
        const px = px0 + i; if (px < 0 || px >= this.w) continue;
        const a = m.a[j * m.w + i] * al; if (a <= 0) continue;
        const o = py * this.w + px;
        this.r[o] += (col[0] - this.r[o]) * a; this.g[o] += (col[1] - this.g[o]) * a; this.b[o] += (col[2] - this.b[o]) * a;
      }
    }
    return m.w * this.ux;
  }
  textWidth(str, size, opts = {}) {
    const cv = TW.cv || (TW.cv = document.createElement('canvas').getContext('2d'));
    cv.font = `${opts.weight || 'bold'} 100px ${opts.font || 'Georgia, "Times New Roman", serif'}`;
    return cv.measureText(str).width / 100 * size * (this.uy / this.ux) * this.ux / this.uy;
  }
}
const TEXTCACHE = new Map();
let ROW = new Float32Array(0), POLY_P = new Float64Array(64);
const TW = {};

// best ░▒▓ / solid approximation of a flat color with an 8/16-color palette
const SHADE_MEMO = new Map();
function shadeFor(r, g, b, n16) {
  const key = (n16 ? 1 : 0) | (Math.round(cl(r) * 63) << 1) | (Math.round(cl(g) * 63) << 7) | (Math.round(cl(b) * 63) << 13);
  let m = SHADE_MEMO.get(key);
  if (m) return m;
  const P = n16 ? ANSI_RGB : C8;
  let best = 1e9;
  const d = (x, y, z) => (x - r) ** 2 * 0.35 + (y - g) ** 2 * 0.5 + (z - b) ** 2 * 0.25;
  for (let i = 0; i < P.length; i++) {
    const a = P[i];
    const e0 = d(a[0], a[1], a[2]);
    if (e0 < best) { best = e0; m = { c: 0, fg: 0, bg: i }; }
    for (let j = 0; j < P.length; j++) {
      if (j === i) continue;
      const f = P[j];
      for (let lv = 1; lv <= 3; lv++) {
        const k = lv / 4;
        const e = d(a[0] + (f[0] - a[0]) * k, a[1] + (f[1] - a[1]) * k, a[2] + (f[2] - a[2]) * k) + 0.006;
        if (e < best) { best = e; m = { c: code(K.SHADE, lv), fg: j, bg: i }; }
      }
    }
  }
  m = { c: m.c, fg: hex(ANSI[m.fg]), bg: hex(ANSI[m.bg]) };
  SHADE_MEMO.set(key, m);
  return m;
}

// ---------- raster -> grid ----------
// mode: 'half' (1x2), 'quad' (2x2), 'sext' (2x3), 'oct' (2x4)
export const MODES = { half: [1, 2], quad: [2, 2], sext: [2, 3], oct: [2, 4] };
const pr = new Float32Array(8), pg = new Float32Array(8), pb = new Float32Array(8);
export function toGrid(R, grid, mode, quant, dither) {
  const [sx, sy] = MODES[mode];
  const q = QUANT[quant], step = dither ? DSTEP[quant] : 0;
  const n = sx * sy, W = R.w;
  const shade = quant === 'ansi8' || quant === 'ansi16';
  for (let cy = 0; cy < grid.rows; cy++) {
    for (let cx = 0; cx < grid.cols; cx++) {
      // gather
      let k = 0;
      for (let j = 0; j < sy; j++) {
        const py = cy * sy + j;
        for (let i = 0; i < sx; i++, k++) {
          const px = cx * sx + i, o = py * W + px;
          let r = R.r[o], g = R.g[o], b = R.b[o];
          if (step) {
            const d = BAYER[(py & 3) * 4 + (px & 3)] * step;
            const c = q(r + d, g + d, b + d);
            r = R_(c) / 255; g = G_(c) / 255; b = B_(c) / 255;
          }
          pr[k] = r; pg[k] = g; pb[k] = b;
        }
      }
      const ci = cy * grid.cols + cx;
      let rmn = pr[0], rmx = pr[0], gmn = pg[0], gmx = pg[0], bmn = pb[0], bmx = pb[0];
      for (let a = 1; a < n; a++) {
        const r = pr[a], g = pg[a], b = pb[a];
        if (r < rmn) rmn = r; else if (r > rmx) rmx = r;
        if (g < gmn) gmn = g; else if (g > gmx) gmx = g;
        if (b < bmn) bmn = b; else if (b > bmx) bmx = b;
      }
      if ((rmx - rmn) ** 2 + (gmx - gmn) ** 2 + (bmx - bmn) ** 2 < 0.0016) {
        let mr = 0, mg = 0, mb = 0;
        for (let a = 0; a < n; a++) { mr += pr[a]; mg += pg[a]; mb += pb[a]; }
        mr /= n; mg /= n; mb /= n;
        const avg = q(mr, mg, mb);
        grid.avg[ci] = avg;
        if (shade) { const m = shadeFor(mr, mg, mb, quant === 'ansi16'); grid.code[ci] = m.c; grid.fg[ci] = m.fg; grid.bg[ci] = m.bg; }
        else { grid.code[ci] = 0; grid.bg[ci] = avg; }
        continue;
      }
      // farthest pair
      let ia = 0, ib = 0, best = -1;
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const dr = pr[a] - pr[b], dg = pg[a] - pg[b], db = pb[a] - pb[b];
        const d = dr * dr + dg * dg + db * db;
        if (d > best) { best = d; ia = a; ib = b; }
      }
      let mr = 0, mg = 0, mb = 0;
      for (let a = 0; a < n; a++) { mr += pr[a]; mg += pg[a]; mb += pb[a]; }
      mr /= n; mg /= n; mb /= n;
      const avg = q(mr, mg, mb);
      grid.avg[ci] = avg;
      if (best < 0.0016) {
        if (shade) { const m = shadeFor(mr, mg, mb, quant === 'ansi16'); grid.code[ci] = m.c; grid.fg[ci] = m.fg; grid.bg[ci] = m.bg; }
        else { grid.code[ci] = 0; grid.bg[ci] = avg; }
        continue;
      }
      // 2-means, one refinement
      let ar = pr[ia], ag = pg[ia], ab = pb[ia], br = pr[ib], bg = pg[ib], bb = pb[ib];
      let mask = 0;
      for (let it = 0; it < 2; it++) {
        mask = 0;
        let sar = 0, sag = 0, sab = 0, na = 0, sbr = 0, sbg = 0, sbb = 0, nb = 0;
        for (let a = 0; a < n; a++) {
          const da = (pr[a] - ar) ** 2 + (pg[a] - ag) ** 2 + (pb[a] - ab) ** 2;
          const db = (pr[a] - br) ** 2 + (pg[a] - bg) ** 2 + (pb[a] - bb) ** 2;
          if (da < db) { mask |= 1 << a; sar += pr[a]; sag += pg[a]; sab += pb[a]; na++; }
          else { sbr += pr[a]; sbg += pg[a]; sbb += pb[a]; nb++; }
        }
        if (na) { ar = sar / na; ag = sag / na; ab = sab / na; }
        if (nb) { br = sbr / nb; bg = sbg / nb; bb = sbb / nb; }
      }
      const full = (1 << n) - 1;
      if (mask === 0 || mask === full) { grid.code[ci] = 0; grid.bg[ci] = avg; continue; }
      // make the foreground the brighter cluster (looks better under bloom)
      let fgc = q(ar, ag, ab), bgc = q(br, bg, bb);
      if (fgc === bgc) { grid.code[ci] = 0; grid.bg[ci] = avg; continue; }
      let c;
      if (mode === 'half') c = code(K.MASK, mask === 1 ? 0x0F : 0xF0);
      else if (mode === 'quad') c = code(K.MASK, quadToMask(mask));
      else if (mode === 'sext') c = code(K.SEXT, mask);
      else c = code(K.MASK, mask);
      grid.code[ci] = c; grid.fg[ci] = fgc; grid.bg[ci] = bgc;
    }
  }
}

// ---------- camera ----------
// Point the raster at a world-space window centered on (cx, cy) with zoom z,
// sized for grid layout L ({cols, rows, viewW, viewH}) and character mode.
export function camera(R, L, mode, cx, cy, z = 1) {
  const [sx, sy] = MODES[mode];
  R.resize(L.cols * sx, L.rows * sy);
  const W = L.viewW / z, H = L.viewH / z;
  const x0 = cx - W / 2, y0 = cy - H / 2;
  R.view(x0, y0, W / R.w, H / R.h);
  return { x0, y0, W, H, cols: L.cols, rows: L.rows,
    cell: (wx, wy) => [Math.floor((wx - x0) / W * L.cols), Math.floor((wy - y0) / H * L.rows)] };
}
