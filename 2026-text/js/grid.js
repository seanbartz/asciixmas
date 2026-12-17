// Character grid, glyph encoding, palettes, and a small software rasterizer
// whose pixels are turned back into ordinary text characters, the way ASCII
// art converters do it: each cell's little patch of pixels is matched against
// the shapes of real glyphs (/ \ | _ - ( ) o O # @ ...) and colored.
import { FONT } from './gl.js';

export const K = { SPACE: 0, ATLAS: 1, MASK: 2, SEXT: 3, BRAILLE: 4, SHADE: 5, EIGHTH: 6, BOX: 7, DIAG: 8, BIG: 9 };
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
    // optional colors at the bottom of the cell (2020s: colors shade from top to bottom
    // within a cell); 0 = none, the cell is flat
    this.fg2 = new Uint32Array(n);
    this.bg2 = new Uint32Array(n);
  }
  clear(bg = BLACK) {
    this.code.fill(0); this.fg.fill(WHITE); this.bg.fill(bg); this.avg.fill(bg); this.fg2.fill(0); this.bg2.fill(0);
  }
  set(x, y, c, fg, bg) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    this.code[i] = c;
    if (fg !== undefined) { this.fg[i] = fg; this.fg2[i] = 0; }
    if (bg !== undefined && bg !== null) { this.bg[i] = bg; this.avg[i] = bg; this.bg2[i] = 0; }
  }
  put(x, y, ch, fg, bg) { this.set(x, y, G(ch), fg, bg); }
  // put a glyph over whatever is there, using the cell's average color as background
  over(x, y, ch, fg) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    this.code[i] = G(ch); this.fg[i] = fg; this.fg2[i] = 0; this.bg[i] = this.avg[i];
  }
  // print a string with characters `scale` cells wide and tall (VT100 double size, and up)
  big(x, y, s, scale, fg) {
    x = Math.round(x); y = Math.round(y);
    const sc = Math.max(1, Math.min(4, scale | 0));
    let i = 0;
    for (const ch of s) {
      const cp = ch.codePointAt(0);
      if (ch !== ' ') for (let py = 0; py < sc; py++) for (let px = 0; px < sc; px++) {
        if (sc === 1 || cp > 0xFFF) { if (px === 0 && py === 0) this.over(x + i * sc, y, ch, fg); continue; }
        const X = x + i * sc + px, Y = y + py;
        if (X < 0 || Y < 0 || X >= this.cols || Y >= this.rows) continue;
        const o = Y * this.cols + X;
        this.code[o] = code(K.BIG, cp | (px << 12) | (py << 14) | ((sc - 1) << 16)); this.fg[o] = fg; this.fg2[o] = 0;
      }
      i++;
    }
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

// ---------- software rasterizer ----------
export class Raster {
  constructor() { this.w = 0; this.h = 0; }
  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.r = new Float32Array(w * h); this.g = new Float32Array(w * h); this.b = new Float32Array(w * h);
    this.m = new Uint8Array(w * h);   // what each pixel is made of (MAT), for choosing characters
  }
  // world rectangle covered: x0,y0 top-left; ux,uy world units per pixel
  view(x0, y0, ux, uy) {
    this.x0 = x0; this.y0 = y0; this.ux = ux; this.uy = uy; this.M = [1, 0, 0, 1, 0, 0]; this.stack = []; this.aa = true;
    this.labels = []; this.marks = []; this.mat = 0; this.m.fill(0);
  }
  // A character placed on a feature (an eye, Rudolph's nose) after conversion, at local
  // (lx, ly) under the current transform; only if the feature (size, local units) spans
  // at least opts.min cells. opts.uni: the character to use in the Unicode eras;
  // opts.bg: also color the cell's background; opts.expect: the color drawn there (the mark
  // is dropped if something else ended up covering it); opts.need: materials (MAT ids) that
  // must still show around it, e.g. the face's skin, or the mark is dropped as hidden.
  mark(lx, ly, ch, col, opts = {}) {
    const m = this.M;
    const sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    if (opts.size && opts.size * sc < (opts.min || 1) * (this.cellW || 1)) return;
    this.marks.push({ x: m[0] * lx + m[2] * ly + m[4], y: m[1] * lx + m[3] * ly + m[5], ch, uni: opts.uni, col, bg: opts.bg, expect: opts.expect, need: opts.need });
  }
  // Words that should stay words: printed as real characters (scaled up like a
  // VT100's double-size lines) after the picture has been turned into text.
  // size is the letter height in world units, as for text(); returns the scale.
  labelScale(size, n = 1, maxW = 0) {
    let sc = Math.max(1, Math.min(4, Math.round(size / (this.cellH || 2) / 0.85)));
    if (maxW) while (sc > 1 && n * sc * (this.cellW || 1) > maxW) sc--;
    return sc;
  }
  label(str, x, y, size, col, opts = {}) {
    str = str.replace(/[–—]/g, '-');
    const sc = opts.scale || this.labelScale(size, [...str].length, opts.maxW);
    this.labels.push({ str, x, y, sc, col, align: opts.align || 'left', alpha: opts.alpha === undefined ? 1 : opts.alpha });
    return [...str].length * sc * (this.cellW || 1);
  }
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

  fill(r, g, b) { this.r.fill(r); this.g.fill(g); this.b.fill(b); this.m.fill(this.mat); }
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
      this.r.fill(c[0], o, o + this.w); this.g.fill(c[1], o, o + this.w); this.b.fill(c[2], o, o + this.w); this.m.fill(this.mat, o, o + this.w);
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
    const cr = col[0], cg = col[1], cb = col[2], mat = this.mat;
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
        else { this.r[o] += (cr - this.r[o]) * a; this.g[o] += (cg - this.g[o]) * a; this.b[o] += (cb - this.b[o]) * a; if (a >= 0.5) this.m[o] = mat; }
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
    const aa = this.aa, cr = col[0], cg = col[1], cb = col[2], R = this.r, Gc = this.g, B = this.b, W = this.w, Mt = this.m, mat = this.mat;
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
        R[o] += (cr - R[o]) * a; Gc[o] += (cg - Gc[o]) * a; B[o] += (cb - B[o]) * a; if (a >= 0.5) Mt[o] = mat;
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
      const R = this.r, Gc = this.g, B = this.b, W = this.w, Mt = this.m, mat = this.mat;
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
          R[o] += (cr - R[o]) * a; Gc[o] += (cg - Gc[o]) * a; B[o] += (cb - B[o]) * a; if (a >= 0.5) Mt[o] = mat;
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
    const cr = col[0], cg = col[1], cb = col[2], R = this.r, Gc = this.g, B = this.b, Mt = this.m, mat = this.mat;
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
        R[o] += (cr - R[o]) * a; Gc[o] += (cg - Gc[o]) * a; B[o] += (cb - B[o]) * a; if (a >= 0.5) Mt[o] = mat;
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
    const R = this.r, Gc = this.g, B = this.b, W = this.w, Mt = this.m, mat = this.mat;
    for (let px = 0; px < W; px++) {
      const wx = this.x0 + (px + 0.5) * this.ux;
      const ty = (top(wx) - this.y0) / this.uy;
      const p0 = Math.max(0, Math.floor(ty));
      for (let py = p0; py < this.h; py++) {
        let a = py + 1 - ty; a = a > 1 ? alpha : a * alpha;
        if (a <= 0) continue;
        const o = py * W + px;
        R[o] += (col[0] - R[o]) * a; Gc[o] += (col[1] - Gc[o]) * a; B[o] += (col[2] - B[o]) * a; if (a >= 0.5) Mt[o] = mat;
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
            const o = py * this.w + px; this.r[o] = c[0]; this.g[o] = c[1]; this.b[o] = c[2]; this.m[o] = this.mat;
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

// ---------- raster -> grid ----------
// pixels sampled per character cell: 'half' (1x2) and 'oct' (2x4) are used
export const MODES = { half: [1, 2], quad: [2, 2], sext: [2, 3], oct: [2, 4] };

// ---------- camera ----------
// Point the raster at a world-space window centered on (cx, cy) with zoom z,
// sized for grid layout L ({cols, rows, viewW, viewH}) and character mode.
export function camera(R, L, mode, cx, cy, z = 1) {
  const [sx, sy] = MODES[mode];
  R.resize(L.cols * sx, L.rows * sy);
  const W = L.viewW / z, H = L.viewH / z;
  const x0 = cx - W / 2, y0 = cy - H / 2;
  R.view(x0, y0, W / R.w, H / R.h);
  R.cellW = W / L.cols; R.cellH = H / L.rows;
  return { x0, y0, W, H, cols: L.cols, rows: L.rows,
    cell: (wx, wy) => [Math.floor((wx - x0) / W * L.cols), Math.floor((wy - y0) / H * L.rows)] };
}

// ======================================================================
// raster -> text characters
// ======================================================================
// Each cell is sampled as a 2x4 patch of pixels.
// Smooth patches get a character from a density ramp (" .:-=+*#%@"), so areas
// read as shading. Patches that contain a clear edge are matched against the
// measured shapes of the era's outline characters (/ \ | _ - ' , ( ) < > ...),
// so silhouettes come out drawn with lines, as an ASCII artist would.
const MAT_RICH_SET = [];   // filled in below with the 2020s material characters (for the glyph count)
export const GLYPHSETS = {
  // 1991-95: brightness only
  ramp: { ramp: ' .:-=+*#%@', edge: '' },
  // 1996-2003: printable ASCII
  ascii: { ramp: ` .'\`,:;-~=+*x#%@`, edge: ` .,'\`"^~-_=|/\\()[]<>{}!:;+*ivVLJTYoO0#%@` },
  // 2004-15: + Latin-1 and common symbols
  latin: { ramp: ' ·.\'`,:;-~=+±×*x#%&@', edge: ` .,'\`"^~-_=|/\\()[]<>{}!:;+*ivVLJTYoO0#%@·°¬¯´¸«»¦¨×÷±` },
  // 2016-26: + general punctuation, math, Greek
  uni: { ramp: ' ·.∙\'`,:∶;-~≈=≡+±×*※#%&@', edge: ` .,'\`"^~-_=|/\\()[]<>{}!:;+*ivVLJTYoO0#%@·°¬¯´¸«»¦¨×÷±‾∙∶⁄∧∨∩∪⊂⊃⊥⌐ΛΔΓΠΩ○◦∞≈≡` },
  // 2020-26: + more in-between steps (˙ ∘ ∗), colors shade within each cell
  uni2: { ramp: ' ·˙.∙\'`,:∶;∘-~≈=≡+±×∗*※#%&@', edge: ` .,'\`"^~-_=|/\\()[]<>{}!:;+*ivVLJTYoO0#%@·°¬¯´¸«»¦¨×÷±‾∙∶⁄∧∨∩∪⊂⊃⊥⌐ΛΔΓΠΩ○◦∞≈≡`, get extra() { return MAT_RICH_SET.join(''); } },
};
const charsOf = name => [...new Set([...GLYPHSETS[name].ramp, ...GLYPHSETS[name].edge])];
const countOf = name => new Set([...charsOf(name), ...(GLYPHSETS[name].extra || '')]).size;
export const glyphCount = name => countOf(name) - 1;   // not counting the space

const GW = 12, GH = 24;      // glyph measuring size (px)
const NS = 8;                // samples per cell (2 columns x 4 rows)
const LAMBDA = 0.8;          // weight of overall density vs. shape
const LETTER_PEN = 0.04;     // letters only where they fit clearly better
function measure(chars) {
  const cv = document.createElement('canvas');
  cv.width = GW; cv.height = GH;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const fs = Math.min(GH * 0.8, GW / 0.6);
  const out = [];
  for (const ch of chars) {
    cx.clearRect(0, 0, GW, GH);
    cx.font = `${fs}px ${FONT}`;
    cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    // same placement as the renderer's glyph atlas (gl.js)
    const sc = Math.min(1, (GW * 1.02) / Math.max(1, cx.measureText(ch).width));
    cx.save(); cx.translate(GW / 2, GH / 2 + GH * 0.03); cx.scale(sc, sc < 0.75 ? sc : 1); cx.fillText(ch, 0, 0); cx.restore();
    const d = cx.getImageData(0, 0, GW, GH).data;
    const v = new Float32Array(NS);
    const sw = GW / 2, sh = GH / 4;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) v[Math.floor(y / sh) * 2 + Math.floor(x / sw)] += d[(y * GW + x) * 4 + 3] / 255;
    for (let i = 0; i < NS; i++) v[i] /= sw * sh;
    out.push({ ch, v, mean: v.reduce((a, b) => a + b, 0) / NS });
  }
  return out;
}

const SETS = {};
function glyphSet(name) {
  let S = SETS[name];
  if (S) return S;
  const def = GLYPHSETS[name];
  const all = measure(charsOf(name));
  const by = new Map(all.map(g => [g.ch, g]));
  // density ramp for smooth areas, mapped to 64 levels; level 1 = densest ramp glyph
  const rm = [...new Set(def.ramp)].map(c => by.get(c)).sort((a, b) => a.mean - b.mean);
  const norm = rm[rm.length - 1].mean || 1;
  const ramp = new Uint32Array(64);
  for (let l = 0; l < 64; l++) {
    let best = rm[0], bd = 9;
    for (const g of rm) { const d = Math.abs(g.mean / norm - l / 63); if (d < bd) { bd = d; best = g; } }
    ramp[l] = G(best.ch);
  }
  S = { ramp };
  if (def.edge) {
    // outline candidates: the edge characters plus the ramp (for dense patches)
    const gs = charsOf(name).map(c => by.get(c)).filter(g => g.ch === ' ' || g.mean > 0.004);
    const n = gs.length, D = new Float32Array(n * NS), SUM = new Float32Array(n);
    gs.forEach((g, k) => { for (let i = 0; i < NS; i++) { const v = Math.min(1, g.v[i] / norm); D[k * NS + i] = v; SUM[k] += v; } });
    S.n = n; S.D = D; S.SUM = SUM; S.codes = Uint32Array.from(gs.map(g => G(g.ch)));
    S.pen = Float32Array.from(gs.map(g => (/[\p{L}\p{N}]/u.test(g.ch) ? LETTER_PEN : 0)));
    S.lut = new Int16Array(65536).fill(-1);  // pattern (8 samples x 2 bits) -> glyph index
    S.err = new Float32Array(65536);
    S.idx = new Map(gs.map((g, k) => [G(g.ch), k]));
  }
  SETS[name] = S;
  return S;
}
// best glyph for a quantized 8-sample pattern (memoized)
const SOLVE_P = new Float32Array(NS);
function solve(S, key) {
  const p = SOLVE_P;
  let sp = 0;
  for (let i = 0; i < NS; i++) { p[i] = ((key >>> (i * 2)) & 3) / 3; sp += p[i]; }
  const { D, SUM, n, pen } = S;
  let best = 0, be = 1e9;
  for (let k = 0; k < n; k++) {
    let e = pen[k];
    const o = k * NS;
    for (let i = 0; i < NS; i++) { const d = p[i] - D[o + i]; e += d * d; }
    const dm = sp - SUM[k];
    e += LAMBDA * dm * dm / NS;
    if (e < be) { be = e; best = k; }
  }
  S.lut[key] = best; S.err[key] = be;
  return best;
}
// build the glyph tables ahead of time (they need a canvas and the font)
export function warmGlyphs(...names) { for (const n of names) glyphSet(n); }

// foreground-only palettes: nearest color that isn't black, after a saturation boost
const nearestNB = (list, r, g, b) => {
  let best = 1, bd = 1e9;
  for (let i = 1; i < list.length; i++) { const p = list[i], d = (p[0] - r) ** 2 * 0.35 + (p[1] - g) ** 2 * 0.5 + (p[2] - b) ** 2 * 0.25; if (d < bd) { bd = d; best = i; } }
  return best;
};
const sat = (r, g, b, k, f) => { const m = (r + g + b) / 3; return f(m + (r - m) * k, m + (g - m) * k, m + (b - m) * k); };
const FGQ = {
  ansi8: (r, g, b) => sat(r, g, b, 1.8, (r, g, b) => hex(ANSI[nearestNB(C8, r, g, b)])),
  ansi16: (r, g, b) => sat(r, g, b, 1.6, (r, g, b) => hex(ANSI[nearestNB(ANSI_RGB, r, g, b)])),
};

// ---------- materials ----------
// What a pixel is made of picks the characters used to shade it, the way an ASCII
// artist draws snow with * and ', bricks with [__], pine needles with ^.
export const MAT = { NONE: 0, SKY: 1, SNOW: 2, MOON: 3, BRICK: 4, WOOD: 5, PINE: 6, FUR: 7, BEARD: 8, FIRE: 9, SMOKE: 10, GLASS: 11, WALL: 12, SKIN: 13, CLOTH: 14 };
// ramp: light -> dense, per era tier [ascii, latin, uni, uni2]; gain scales brightness; jit mixes neighbors;
// lo (2020s only): the material's own brightness range starts here, so subtle shading
// (moon craters, snow in shadow) shows as different characters
const MATS = [];
MATS[MAT.SKY] = { ramp: [" .`'-~", " ·.`'-~", " ·.`'-~≈", " ·˙.`'-~≈"], gain: 1, jit: 0.4 };
MATS[MAT.SNOW] = { ramp: [" .,':*", " ·.,':*", " ·.,':*", " ·˙.,'∙:∗*"], gain: 1, jit: 1.1, lo: 0.7 };
MATS[MAT.MOON] = { ramp: [' .:coO@', ' .:coO@', ' ·:coO@', ' ·:∘coO0@'], gain: 1, jit: 0.5, lo: 0.8 };
MATS[MAT.PINE] = { ramp: [' .,;^*A', ' .,;^*A', ' .,;^*A', ' ·.,;^∧*A'], gain: 1.5, jit: 0.9 };
MATS[MAT.FUR] = { ramp: [' .,:;%&', ' .,:;%&', ' .,:;%&', ' ·.,:;≈%&'], gain: 1.15, jit: 0.7 };
MATS[MAT.BEARD] = { ramp: [' .~c&@', ' .~c&@', ' .~c&@', ' ·.~≈c&@'], gain: 1, jit: 0.8, lo: 0.6 };
MATS[MAT.FIRE] = { ramp: [" .'^*%&", " .'^*%&", " .'^*%&", " ·.'^∧*%&"], gain: 1, jit: 0.6 };
MATS[MAT.SMOKE] = { ramp: [' .:~', ' .:~', ' ·:~', ' ·∙:~≈'], gain: 1.3, jit: 0.5 };
MATS[MAT.GLASS] = { ramp: [' .:+#', ' .:+#', ' .:+#', ' ·.:+≠#'], gain: 1, jit: 0.2 };
MATS[MAT.WALL] = { ramp: [' .:;+', ' .:;+', ' .:;+', ' ·.:;∶+'], gain: 1, jit: 0.3 };
MATS[MAT.SKIN] = { ramp: [' .:-=+', ' .:-=+', ' ·:-=+', ' ·:-=≈+±'], gain: 1, jit: 0.3, lo: 0.55 };
MATS[MAT.CLOTH] = { ramp: [' .:-=', ' .:-=', ' ·.:-=', ' ·.:-=≈'], gain: 1, jit: 0.3 };   // rugs, curtains
// patterned materials (anchored to the world, so they move with it)
MATS[MAT.BRICK] = { pat: (x, y, l) => (l < 0.12 ? ' ' : '[__]'[(x + ((y & 1) << 1)) & 3]) };
MATS[MAT.WOOD] = { pat: (x, y, l) => (l < 0.1 ? ' ' : l < 0.22 ? '.' : (y & 1) ? '-' : '=') };
const MAT_CODES = {};   // tier -> mat -> Uint32Array of glyph codes
MAT_RICH_SET.push(...MATS.filter(Boolean).map(m => (m.ramp ? m.ramp[3] : '')).join(''));
function matCodes(tier, m) {
  const t = MAT_CODES[tier] || (MAT_CODES[tier] = []);
  if (!t[m]) t[m] = Uint32Array.from([...MATS[m].ramp[tier]].map(c => G(c)));
  return t[m];
}
const TIER = { ascii: 0, latin: 1, uni: 2, uni2: 3 };

// ---------- frame-to-frame steadiness ----------
// A cell keeps last frame's character unless the new one is clearly better, so
// edges don't flicker between near-identical choices as things move.
const HY = { n: 0, set: '', code: new Uint32Array(0), lvl: new Int16Array(0) };
const HYS_E = 0.05;     // edge glyphs: allowed extra error
const HYS_L = 2.2;      // ramp: allowed drift in levels (of 64)

const sr = new Float32Array(NS), sg = new Float32Array(NS), sb = new Float32Array(NS), sv = new Float32Array(NS), sm = new Uint8Array(NS);
// brightness for choosing glyph density: between max channel and luminance
const BRT = (r, g, b) => 0.5 * (r > g ? (r > b ? r : b) : (g > b ? g : b)) + 0.15 * r + 0.29 * g + 0.06 * b;
// error of glyph k for a quantized pattern (same measure as solve)
function glyphErr(S, k, key) {
  let e = S.pen[k], sp = 0, sg_ = S.SUM[k];
  const o = k * NS;
  for (let i = 0; i < NS; i++) { const p = ((key >>> (i * 2)) & 3) / 3, d = p - S.D[o + i]; e += d * d; sp += p; }
  return e + LAMBDA * (sp - sg_) * (sp - sg_) / NS;
}
// e: an era ({ mode, quant, glyphs, bgk, gam })
// opts.dim: per material (MAT id), a factor for its characters' color, so a busy backdrop
// (bricks, wallpaper, floorboards) recedes and whatever is in front of it reads clearly
export function toText(R, grid, e, opts) {
  const dim = opts && opts.dim;
  const [sx, sy] = MODES[e.mode];
  const n = sx * sy, W = R.w, Rr = R.r, Rg = R.g, Rb = R.b, Rm = R.m;
  const S = glyphSet(e.glyphs);
  const q = FGQ[e.quant] || QUANT[e.quant];
  const qb = QUANT[e.quant];
  const bgk = e.bgk || 0, edgeT = e.edgeT || 0.2, GAM = e.gam || 0.62;
  const ramp = S.ramp, lut = S.lut, codes = S.codes;
  const shapes = !!lut && n === NS;
  const tier = TIER[e.glyphs], mats = tier !== undefined;
  const cols = grid.cols, rows = grid.rows, N = cols * rows;
  const gc = grid.code, gf = grid.fg, gb = grid.bg, ga = grid.avg, gf2 = grid.fg2, gb2 = grid.bg2;
  const grad = !!e.grad && n === NS;   // 2020s: colors shade from the top to the bottom of each cell
  gf2.fill(0); gb2.fill(0);
  if (HY.n !== N || HY.set !== e.glyphs) {
    HY.n = N; HY.set = e.glyphs; HY.code = new Uint32Array(N); HY.lvl = new Int16Array(N).fill(-1);
  }
  const hc = HY.code, hl = HY.lvl;
  // world-anchored cell coordinates, for patterns and mixing
  const ox = Math.round(R.x0 / (R.cellW || 1)), oy = Math.round(R.y0 / (R.cellH || 2));
  // brighten a color so a thin glyph still reads (glyphs cover only part of the cell)
  let fk = 1;   // this cell's dimming (opts.dim)
  const lift = (r, g, b) => {
    const m = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const k = Math.min(2.4, Math.pow(1 / Math.max(m, 0.03), 0.65), 1 / Math.max(m, 1e-3)) * fk;
    return q(r * k, g * k, b * k);
  };
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let k = 0, mr = 0, mg = 0, mb = 0, vmin = 9, vmax = -1, imin = 0, imax = 0;
      for (let j = 0; j < sy; j++) {
        let o = (cy * sy + j) * W + cx * sx;
        for (let i = 0; i < sx; i++, k++, o++) {
          const r = Rr[o], g = Rg[o], b = Rb[o];
          sr[k] = r; sg[k] = g; sb[k] = b; sm[k] = Rm[o];
          const v = 0.5 * (r > g ? (r > b ? r : b) : (g > b ? g : b)) + 0.15 * r + 0.29 * g + 0.06 * b;
          sv[k] = v;
          if (v < vmin) { vmin = v; imin = k; }
          if (v > vmax) { vmax = v; imax = k; }
          mr += r; mg += g; mb += b;
        }
      }
      mr /= n; mg /= n; mb /= n;
      const ci = cy * cols + cx;
      if (dim) {
        // what most of the cell is made of
        let cm = 0, best = 0;
        for (let a = 0; a < n; a++) {
          const m = sm[a]; if (m === cm && best) continue;
          let c = 0; for (let b = 0; b < n; b++) if (sm[b] === m) c++;
          if (c > best) { best = c; cm = m; }
        }
        fk = dim[cm] ?? 1;
      }
      if (shapes && vmax - vmin > edgeT) {
        // split the patch into a light and a dark color (2-means)
        let ar = sr[imax], ag = sg[imax], ab = sb[imax], br = sr[imin], bgg = sg[imin], bb = sb[imin];
        for (let it = 0; it < 2; it++) {
          let sar = 0, sag = 0, sab = 0, na = 0, sbr = 0, sbg = 0, sbb = 0, nb = 0;
          for (let a = 0; a < NS; a++) {
            const da = (sr[a] - ar) ** 2 + (sg[a] - ag) ** 2 + (sb[a] - ab) ** 2;
            const db = (sr[a] - br) ** 2 + (sg[a] - bgg) ** 2 + (sb[a] - bb) ** 2;
            if (da < db) { sar += sr[a]; sag += sg[a]; sab += sb[a]; na++; } else { sbr += sr[a]; sbg += sg[a]; sbb += sb[a]; nb++; }
          }
          if (na) { ar = sar / na; ag = sag / na; ab = sab / na; }
          if (nb) { br = sbr / nb; bgg = sbg / nb; bb = sbb / nb; }
        }
        const va = BRT(ar, ag, ab), vb = BRT(br, bgg, bb);
        if (va - vb > edgeT * 0.8) {
          // where each sample sits between the two colors, scaled to the light color's density
          const dr = ar - br, dg = ag - bgg, db = ab - bb, dd = dr * dr + dg * dg + db * db;
          const la = Math.pow(va, GAM);
          let key = 0;
          for (let a = 0; a < NS; a++) {
            let t = ((sr[a] - br) * dr + (sg[a] - bgg) * dg + (sb[a] - bb) * db) / dd;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const p = la * t;
            key |= (p >= 1 ? 3 : (p * 3 + 0.35) | 0) << (a * 2);
          }
          let gi = lut[key]; if (gi < 0) gi = solve(S, key);
          let c = codes[gi];
          if (hl[ci] === -2 && hc[ci] !== c) {
            const pk = S.idx.get(hc[ci]);
            if (pk !== undefined && glyphErr(S, pk, key) <= S.err[key] + HYS_E) c = hc[ci];
          }
          gc[ci] = c; hc[ci] = c; hl[ci] = -2;
          gf[ci] = lift(ar, ag, ab);
          const bgc = bgk ? qb(br * bgk, bgg * bgk, bb * bgk) : BLACK;
          gb[ci] = bgc; ga[ci] = bgc;
          continue;
        }
      }
      // smooth: shade with the material's characters (or the era's density ramp)
      const lv = Math.pow(BRT(mr, mg, mb), GAM);
      let mat = 0;
      if (mats) {
        // the material most of the cell is made of
        let best = 0;
        for (let a = 0; a < n; a++) {
          const m = sm[a]; if (!m || m === mat) continue;
          let c = 0; for (let b = 0; b < n; b++) if (sm[b] === m) c++;
          if (c > best) { best = c; mat = m; }
        }
        if (best * 2 < n || !MATS[mat]) mat = 0;
      }
      if (mat) {
        const M = MATS[mat], wx = cx + ox, wy = cy + oy;
        if (M.pat) {
          gc[ci] = G(M.pat(wx, wy, lv)); hl[ci] = -1;
        } else {
          const rc = matCodes(tier, mat), last = rc.length - 1;
          let h = Math.imul(wx, 73856093) ^ Math.imul(wy, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177);
          let lm = Math.min(1, lv * M.gain);
          if (tier === 3 && M.lo) lm = Math.max((lm - M.lo) / (1 - M.lo), lm * 0.4);
          let pos = lm * last + (((h >>> 8) & 1023) / 1023 - 0.5) * M.jit;
          let idx = Math.round(pos);
          const prev = hl[ci] - 1000 - mat * 64;     // previous index if same material
          if (prev >= 0 && prev < 64 && Math.abs(pos - prev) < 0.8) idx = prev;
          idx = idx < 0 ? 0 : idx > last ? last : idx;
          gc[ci] = rc[idx]; hl[ci] = 1000 + mat * 64 + idx;
        }
      } else {
        const pos = lv * 63;
        let li = lv >= 1 ? 63 : (pos + 0.5) | 0;
        if (hl[ci] >= 0 && hl[ci] < 64 && Math.abs(pos - hl[ci]) < HYS_L) li = hl[ci];
        gc[ci] = ramp[li]; hl[ci] = li;
      }
      if (grad) {
        // the top and bottom halves of the patch, so the cell shades between them
        let tr = 0, tg = 0, tb = 0;
        for (let a = 0; a < 4; a++) { tr += sr[a]; tg += sg[a]; tb += sb[a]; }
        tr *= 0.25; tg *= 0.25; tb *= 0.25;
        const ur = 2 * mr - tr, ug = 2 * mg - tg, ub = 2 * mb - tb;   // bottom half
        gf[ci] = lift(tr, tg, tb); gf2[ci] = lift(ur, ug, ub);
        const bgc = qb(tr * bgk, tg * bgk, tb * bgk);
        gb[ci] = bgc; ga[ci] = bgc; gb2[ci] = qb(ur * bgk, ug * bgk, ub * bgk);
        continue;
      }
      gf[ci] = lift(mr, mg, mb);
      const bgc = bgk ? qb(mr * bgk, mg * bgk, mb * bgk) : BLACK;
      gb[ci] = bgc; ga[ci] = bgc;
    }
  }
  // features
  for (const F of R.marks || []) {
    const fx = Math.floor((F.x - R.x0) / (R.cellW || 1)), fy = Math.floor((F.y - R.y0) / (R.cellH || 2));
    if (fx < 0 || fy < 0 || fx >= cols || fy >= rows) continue;
    if (F.expect) {
      // still visible? some pixel near the feature must still have its color
      const px = Math.floor((F.x - R.x0) / R.ux), py = Math.floor((F.y - R.y0) / R.uy), X = F.expect;
      let ok = false;
      for (let yy = py - 2; yy <= py + 2 && !ok; yy++) for (let xx = px - 2; xx <= px + 2; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= R.h) continue;
        const o = yy * W + xx;
        if ((Rr[o] - X[0]) ** 2 + (Rg[o] - X[1]) ** 2 + (Rb[o] - X[2]) ** 2 < 0.1) { ok = true; break; }
      }
      if (!ok) continue;
    }
    if (F.need) {
      // the face (or body) itself must still be visible around the feature, not covered
      const px = Math.floor((F.x - R.x0) / R.ux), py = Math.floor((F.y - R.y0) / R.uy);
      let c = 0;
      for (let yy = py - 2; yy <= py + 2; yy++) for (let xx = px - 2; xx <= px + 2; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= R.h) continue;
        if (F.need.includes(Rm[yy * W + xx])) c++;
      }
      if (c < 4) continue;
    }
    const i = fy * cols + fx;
    gc[i] = G(tier >= 2 && F.uni ? F.uni : F.ch);
    gf[i] = qb(F.col[0], F.col[1], F.col[2]); gf2[i] = 0;
    // a dimmed patch of the surrounding color, so the dark feature reads as a feature
    if (F.bg) { const k = Math.max(bgk, 0.3) * 1.6, b = qb(F.bg[0] * k, F.bg[1] * k, F.bg[2] * k); gb[i] = b; ga[i] = b; gb2[i] = 0; }
    hl[i] = -1;
  }
  // words
  for (const L of R.labels || []) {
    if (L.alpha < 0.05) continue;
    const n = [...L.str].length, w = n * L.sc;
    let c0 = (L.x - R.x0) / (R.cellW || 1);
    if (L.align === 'center') c0 -= w / 2; else if (L.align === 'right') c0 -= w;
    const r0 = (L.y - R.y0) / (R.cellH || 2) - L.sc / 2;
    const a = Math.min(1, L.alpha);
    grid.big(Math.round(c0), Math.round(r0), L.str, L.sc, q(L.col[0] * a, L.col[1] * a, L.col[2] * a));
  }
}
