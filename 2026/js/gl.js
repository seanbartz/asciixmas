// WebGL2 character-cell renderer.
//
// The CPU hands over a grid of cells (glyph code + foreground + background).
// A fragment shader draws every cell. Block elements, quadrants, sextants,
// octants, braille, shades and box drawing are drawn procedurally so they
// look identical on every device; everything else comes from a glyph atlas
// rendered with the system's monospace font, and can also be printed double
// size (or larger), like a VT100's double-width/double-height lines. A post
// pass adds CRT curvature, scanlines, phosphor persistence, bloom and glitches.

export const FONT = `"DejaVu Sans Mono", Menlo, Consolas, "Liberation Mono", "Courier New", monospace`;

const VS = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }`;

const GRID_FS = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D;
uniform usampler2D uCode;
uniform sampler2D uFg, uBg, uFg2, uBg2, uAtlas;
uniform vec2 uCanvas, uOrigin, uCell, uSlot, uAtlasSize;
uniform ivec2 uGrid;
uniform int uAtlasCols;
uniform vec3 uBorder;
in vec2 vUv;
out vec4 o;

float bitf(uint m, int i){ return float((m >> uint(i)) & 1u); }

float seg(vec2 d, vec2 dir, float ext, float t, float off){
  float along = dot(d, dir);
  float perp = dot(d, vec2(-dir.y, dir.x)) - off;
  return (along >= -t*.5 && along <= ext && abs(perp) <= t*.5) ? 1. : 0.;
}

float arm(vec2 d, vec2 dir, float ext, uint w, float lw){
  if (w == 0u) return 0.;
  if (w == 1u) return seg(d, dir, ext, lw, 0.);
  if (w == 2u) return seg(d, dir, ext, lw*2.2, 0.);
  float g = lw*1.25;
  return max(seg(d, dir, ext, lw, g), seg(d, dir, ext, lw, -g));
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) - uOrigin;
  vec2 cf = p / uCell;
  if (cf.x < 0. || cf.y < 0. || cf.x >= float(uGrid.x) || cf.y >= float(uGrid.y)) { o = vec4(uBorder,1.); return; }
  ivec2 c = ivec2(cf);
  vec2 l = cf - vec2(c);
  uint cd = texelFetch(uCode, c, 0).r;
  vec3 fg = texelFetch(uFg, c, 0).rgb;
  vec3 bg = texelFetch(uBg, c, 0).rgb;
  // optional second colors at the bottom of the cell: shade smoothly from top to bottom
  vec4 fg2 = texelFetch(uFg2, c, 0), bg2 = texelFetch(uBg2, c, 0);
  float gy = clamp((l.y - 0.2) / 0.6, 0., 1.);
  if (fg2.a > 0.5) fg = mix(fg, fg2.rgb, gy);
  if (bg2.a > 0.5) bg = mix(bg, bg2.rgb, gy);
  uint kind = cd >> 21u;
  uint pr = cd & 0x1FFFFFu;
  vec2 px = l * uCell;
  float a = 0.;
  if (kind == 1u) {
    int s = int(pr);
    vec2 slot = vec2(float(s % uAtlasCols), float(s / uAtlasCols));
    vec2 uv = (slot * uSlot + vec2(1.) + l * (uSlot - 2.)) / uAtlasSize;
    a = texture(uAtlas, uv).a;
  } else if (kind == 2u) {            // 2x4 solid mask: half blocks, quadrants, octants
    int i = int(min(l.y*4., 3.))*2 + int(min(l.x*2., 1.));
    a = bitf(pr, i);
  } else if (kind == 3u) {            // 2x3 sextants
    int i = int(min(l.y*3., 2.))*2 + int(min(l.x*2., 1.));
    a = bitf(pr, i);
  } else if (kind == 4u) {            // braille dots
    int cx = int(min(l.x*2., 1.)), cy = int(min(l.y*4., 3.));
    if (bitf(pr, cy*2+cx) > 0.) {
      vec2 ctr = (vec2(float(cx), float(cy)) + .5) * uCell / vec2(2., 4.);
      float r = max(min(uCell.x*.5, uCell.y*.25)*0.6, 0.7);
      a = clamp(r - length(px-ctr) + .5, 0., 1.);
    }
  } else if (kind == 5u) {            // shades
    ivec2 s = ivec2(floor(l*vec2(4., 8.)));
    int lv = int(pr);
    bool on;
    if (lv == 2) on = ((s.x + s.y) & 1) == 0;
    else {
      bool q = ((s.y & 1) == 0) ? ((s.x & 3) == 0) : ((s.x & 3) == 2);
      on = (lv == 1) ? q : !q;
    }
    a = on ? 1. : 0.;
  } else if (kind == 6u) {            // eighth blocks
    int dir = int(pr >> 4u); float f = float(pr & 15u)/8.;
    if (dir == 0) a = l.y >= 1.-f ? 1. : 0.;
    else if (dir == 1) a = l.x < f ? 1. : 0.;
    else if (dir == 2) a = l.y < f ? 1. : 0.;
    else a = l.x >= 1.-f ? 1. : 0.;
  } else if (kind == 7u) {            // box drawing
    float lw = max(1., floor(uCell.x*0.13 + .5));
    vec2 ctr = floor(uCell*.5) + .5;
    vec2 d = px - ctr;
    uint up = pr & 3u, rt = (pr >> 2u) & 3u, dn = (pr >> 4u) & 3u, lf = (pr >> 6u) & 3u;
    bool rnd = ((pr >> 8u) & 1u) == 1u;
    if (rnd) {
      float sx = rt > 0u ? 1. : -1.;
      float sy = dn > 0u ? 1. : -1.;
      float r = min(ctr.x, ctr.y) - lw*.5;
      vec2 cc = vec2(sx, sy) * r;
      vec2 q = d - cc;
      if (q.x*sx <= 0. && q.y*sy <= 0.) a = abs(length(q) - r) <= lw*.5 ? 1. : 0.;
      a = max(a, seg(d - vec2(0., sy*r), vec2(0., sy), uCell.y, lw, 0.));
      a = max(a, seg(d - vec2(sx*r, 0.), vec2(sx, 0.), uCell.x, lw, 0.));
    } else {
      a = max(a, arm(d, vec2(0.,-1.), uCell.y, up, lw));
      a = max(a, arm(d, vec2(1., 0.), uCell.x, rt, lw));
      a = max(a, arm(d, vec2(0., 1.), uCell.y, dn, lw));
      a = max(a, arm(d, vec2(-1.,0.), uCell.x, lf, lw));
    }
  } else if (kind == 8u) {            // diagonals
    float lw = max(1., uCell.x*0.13);
    float len = length(uCell);
    if ((pr & 1u) == 1u) a = max(a, clamp(lw*.5 - abs(px.x*uCell.y + px.y*uCell.x - uCell.x*uCell.y)/len + .5, 0., 1.));
    if ((pr & 2u) == 2u) a = max(a, clamp(lw*.5 - abs(px.x*uCell.y - px.y*uCell.x)/len + .5, 0., 1.));
  } else if (kind == 9u) {            // part of a double-size (or larger) character, as on a VT100
    int s = int(pr & 0xFFFu);
    float sc = float((pr >> 16u) & 3u) + 1.;
    vec2 part = vec2(float((pr >> 12u) & 3u), float((pr >> 14u) & 3u));
    vec2 slot = vec2(float(s % uAtlasCols), float(s / uAtlasCols));
    vec2 uv = (slot * uSlot + vec2(1.) + (part + l) / sc * (uSlot - 2.)) / uAtlasSize;
    a = smoothstep(0.2, 0.7, texture(uAtlas, uv).a);
  }
  o = vec4(mix(bg, fg, a), 1.);
}`;

const POST_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene, uPrev;
uniform vec2 uRes;
uniform float uCurv, uScan, uScanN, uMask, uBloom, uDecay, uVig, uGlitch, uTime, uFade, uWarm;
in vec2 vUv;
out vec4 o;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){
  vec2 uv = vUv;
  vec2 cc = uv*2.-1.;
  if (uCurv > 0.) {
    cc *= 1. + uCurv*vec2(cc.y*cc.y, cc.x*cc.x);
    uv = cc*.5+.5;
  }
  float edge = 1.;
  if (uCurv > 0.) {
    vec2 e = smoothstep(vec2(0.), vec2(0.004), uv) * smoothstep(vec2(0.), vec2(0.004), 1.-uv);
    edge = e.x*e.y;
  }
  vec3 c;
  if (uGlitch > 0.) {
    float row = floor(uv.y*48.);
    float j = (h(row + floor(uTime*24.)*7.) - .5) * uGlitch * 0.12 * step(0.55, h(row*3.1 + floor(uTime*24.)));
    vec2 g = vec2(uv.x + j, uv.y);
    float ca = uGlitch*0.006;
    c = vec3(texture(uScene, g + vec2(ca,0.)).r, texture(uScene, g).g, texture(uScene, g - vec2(ca,0.)).b);
  } else {
    c = texture(uScene, uv).rgb;
  }
  if (uBloom > 0.) {
    vec3 b = textureLod(uScene, uv, 2.).rgb*.35 + textureLod(uScene, uv, 4.).rgb*.4 + textureLod(uScene, uv, 6.).rgb*.25;
    c += max(b - 0.06, 0.) * uBloom;
  }
  if (uScan > 0.) {
    float s = 0.5 + 0.5*cos(uv.y * uScanN * 6.2831853);
    c *= mix(1., 0.62 + 0.5*s, uScan);
  }
  if (uMask > 0.) {
    float m = mod(gl_FragCoord.x, 3.);
    vec3 mk = m < 1. ? vec3(1.,.82,.82) : (m < 2. ? vec3(.82,1.,.82) : vec3(.82,.82,1.));
    c *= mix(vec3(1.), mk*1.12, uMask);
  }
  if (uVig > 0.) c *= mix(1., smoothstep(1.55, 0.35, length(cc*vec2(0.9,1.))), uVig);
  c *= edge;
  c *= uFade;
  vec3 prev = texture(uPrev, vUv).rgb;
  c = max(c, prev * uDecay);
  o = vec4(c, 1.);
}`;

const BLIT_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec2 vUv; out vec4 o;
void main(){ o = vec4(texture(uTex, vUv).rgb, 1.); }`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.pGrid = this.program(GRID_FS);
    this.pPost = this.program(POST_FS);
    this.pBlit = this.program(BLIT_FS);

    this.tCode = this.dataTex();
    this.tFg = this.dataTex();
    this.tBg = this.dataTex();
    this.tFg2 = this.dataTex();
    this.tBg2 = this.dataTex();
    this.dims = [0, 0];

    // glyph atlas
    this.ATL = 2048;
    this.tAtlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tAtlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.ATL, this.ATL, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.glyphCanvas = document.createElement('canvas');
    this.gctx = this.glyphCanvas.getContext('2d', { willReadFrequently: false });
    this.slots = new Map();
    this.slotKey = '';

    this.fbScene = null;
    this.persist = [null, null];
    this.cur = 0;
    this.size = [0, 0];
    this.upCode = new Uint32Array(0);
  }

  program(fs) {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const cache = {};
    p.u = name => (name in cache ? cache[name] : (cache[name] = gl.getUniformLocation(p, name)));
    return p;
  }

  dataTex() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  makeFbo(w, h, mip) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f };
  }

  resize(w, h) {
    if (w === this.size[0] && h === this.size[1]) return;
    const gl = this.gl;
    this.size = [w, h];
    this.canvas.width = w;
    this.canvas.height = h;
    for (const fb of [this.fbScene, ...this.persist]) if (fb) { gl.deleteTexture(fb.t); gl.deleteFramebuffer(fb.f); }
    this.fbScene = this.makeFbo(w, h, true);
    this.persist = [this.makeFbo(w, h, false), this.makeFbo(w, h, false)];
  }

  // cell geometry for a grid of cols x rows (cells are 1:2)
  layout(cols, rows) {
    const [w, h] = this.size;
    const cw = Math.min(w / cols, h / (rows * 2));
    const ch = cw * 2;
    return { cw, ch, ox: (w - cols * cw) / 2, oy: (h - rows * ch) / 2 };
  }

  resetAtlas(cw, ch) {
    const sw = Math.ceil(cw) + 2, sh = Math.ceil(ch) + 2;
    const key = sw + 'x' + sh;
    if (key === this.slotKey) return;
    this.slotKey = key;
    this.slotW = sw; this.slotH = sh;
    this.atlasCols = Math.floor(this.ATL / sw);
    this.atlasMax = this.atlasCols * Math.floor(this.ATL / sh);
    this.slots.clear();
    this.cellPx = [cw, ch];
    this.glyphCanvas.width = sw;
    this.glyphCanvas.height = sh;
  }

  slot(cp) {
    let s = this.slots.get(cp);
    if (s !== undefined) return s;
    if (this.slots.size >= this.atlasMax) { const k = this.slotKey; this.slotKey = ''; this.resetAtlas(...this.cellPx); }
    s = this.slots.size;
    this.slots.set(cp, s);
    const ctx = this.gctx, sw = this.slotW, sh = this.slotH;
    const [cw, ch] = this.cellPx;
    ctx.clearRect(0, 0, sw, sh);
    const fs = Math.max(4, Math.min(ch * 0.8, cw / 0.6));
    ctx.font = `${cw < 7 ? 'bold ' : ''}${fs}px ${FONT}`;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chs = String.fromCodePoint(cp);
    const m = ctx.measureText(chs);
    const sc = Math.min(1, (cw * 1.02) / Math.max(1, m.width));
    ctx.save();
    ctx.translate(sw / 2, sh / 2 + ch * 0.03);
    ctx.scale(sc, sc < 0.75 ? sc : 1);
    ctx.fillText(chs, 0, 0);
    ctx.restore();
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tAtlas);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (s % this.atlasCols) * sw, Math.floor(s / this.atlasCols) * sh,
      gl.RGBA, gl.UNSIGNED_BYTE, this.glyphCanvas);
    return s;
  }

  upload(grid) {
    const gl = this.gl, { cols, rows } = grid, n = cols * rows;
    const L = this.layout(cols, rows);
    this.resetAtlas(L.cw, L.ch);
    if (this.upCode.length !== n) this.upCode = new Uint32Array(n);
    const src = grid.code, dst = this.upCode;
    let lastCp = -1, lastSlot = 0;
    for (let i = 0; i < n; i++) {
      const c = src[i];
      const kind = c >>> 21;
      if (kind === 1) {
        const cp = c & 0x1FFFFF;
        if (cp !== lastCp) { lastCp = cp; lastSlot = this.slot(cp); }
        dst[i] = (1 << 21) | lastSlot;
      } else if (kind === 9) {
        const s = this.slot(c & 0xFFF);
        dst[i] = s < 4096 ? ((c & ~0xFFF) | s) >>> 0 : 0;
      } else dst[i] = c;
    }
    const fresh = this.dims[0] !== cols || this.dims[1] !== rows;
    this.dims = [cols, rows];
    const put = (tex, ifmt, fmt, type, data) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (fresh) gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, cols, rows, 0, fmt, type, data);
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, fmt, type, data);
    };
    put(this.tCode, gl.R32UI, gl.RED_INTEGER, gl.UNSIGNED_INT, dst);
    put(this.tFg, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(grid.fg.buffer));
    put(this.tBg, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(grid.bg.buffer));
    put(this.tFg2, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(grid.fg2.buffer));
    put(this.tBg2, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(grid.bg2.buffer));
  }

  render(fx, time) {
    const gl = this.gl, [w, h] = this.size;
    const [cols, rows] = this.dims;
    if (!cols) return;
    const L = this.layout(cols, rows);
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, w, h);

    // 1. cells -> scene
    let p = this.pGrid;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbScene.f);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tCode); gl.uniform1i(p.u('uCode'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tFg); gl.uniform1i(p.u('uFg'), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tBg); gl.uniform1i(p.u('uBg'), 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.tAtlas); gl.uniform1i(p.u('uAtlas'), 3);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tFg2); gl.uniform1i(p.u('uFg2'), 4);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.tBg2); gl.uniform1i(p.u('uBg2'), 5);
    gl.uniform2f(p.u('uCanvas'), w, h);
    gl.uniform2f(p.u('uOrigin'), L.ox, L.oy);
    gl.uniform2f(p.u('uCell'), L.cw, L.ch);
    gl.uniform2f(p.u('uSlot'), this.slotW, this.slotH);
    gl.uniform2f(p.u('uAtlasSize'), this.ATL, this.ATL);
    gl.uniform2i(p.u('uGrid'), cols, rows);
    gl.uniform1i(p.u('uAtlasCols'), this.atlasCols);
    const b = fx.border || [0, 0, 0];
    gl.uniform3f(p.u('uBorder'), b[0], b[1], b[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, this.fbScene.t);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbScene.t);
    gl.generateMipmap(gl.TEXTURE_2D);

    // 2. post -> persistence buffer
    const dst = this.persist[this.cur], prev = this.persist[1 - this.cur];
    p = this.pPost;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbScene.t); gl.uniform1i(p.u('uScene'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, prev.t); gl.uniform1i(p.u('uPrev'), 1);
    gl.uniform2f(p.u('uRes'), w, h);
    gl.uniform1f(p.u('uCurv'), fx.curv || 0);
    gl.uniform1f(p.u('uScan'), fx.scan || 0);
    gl.uniform1f(p.u('uScanN'), Math.min(rows * 8, h / 3));
    gl.uniform1f(p.u('uMask'), fx.mask || 0);
    // small characters (phones) blur together under heavy bloom: soften it there
    const cssCell = L.cw * (this.canvas.clientWidth ? this.canvas.clientWidth / w : 1);
    gl.uniform1f(p.u('uBloom'), (fx.bloom || 0) * Math.min(1, Math.max(0.45, (cssCell - 3.5) / 4)));
    gl.uniform1f(p.u('uDecay'), fx.decay || 0);
    gl.uniform1f(p.u('uVig'), fx.vig || 0);
    gl.uniform1f(p.u('uGlitch'), fx.glitch || 0);
    gl.uniform1f(p.u('uFade'), fx.fade === undefined ? 1 : fx.fade);
    gl.uniform1f(p.u('uTime'), time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 3. to screen
    p = this.pBlit;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dst.t); gl.uniform1i(p.u('uTex'), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.cur = 1 - this.cur;
  }
}
