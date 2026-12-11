// Director: runs the chapters in order, paces content updates to each era's
// frame rate, and drives the renderer every display frame.
import { Renderer } from './gl.js';
import { Grid, Raster, warmGlyphs } from './grid.js';
import { era, gridFor } from './era.js';
import { captureCard } from './original.js';
import { originalChapter } from './ch-original.js';
import { preludeChapter } from './ch-prelude.js';
import { flightChapter } from './ch-flight.js';
import { interiorChapter } from './ch-interior.js';
import { finaleChapter } from './ch-finale.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const hud = document.getElementById('hud');
const hudYear = hud.querySelector('.year'), hudSpec = hud.querySelector('.spec');

let R;
try { R = new Renderer(canvas); }
catch (e) {
  const m = document.getElementById('msg');
  m.style.display = 'flex';
  m.textContent = 'Sorry — this needs a browser with WebGL 2. (' + e.message + ')';
  document.getElementById('start').remove();
  throw e;
}

const grid = new Grid();
const raster = new Raster();
const ctx = { grid, raster, card: null, params };

const chapters = [originalChapter, preludeChapter, flightChapter, interiorChapter, finaleChapter];
const perf = { n: 0, sum: 0, max: 0 };
let ci = 0, chT = 0, paused = false, lastFrameKey = '', started = false;
let speed = Number(params.get('speed')) || 1;
const nextFrame = params.has('timer') ? f => setTimeout(() => f(performance.now()), 16) : f => requestAnimationFrame(f);

function viewport() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth, vh = window.innerHeight;
  R.resize(Math.round(vw * dpr), Math.round(vh * dpr));
  return { vw, vh };
}

async function enter(i, t0 = 0) {
  ci = i; chT = t0; lastFrameKey = '';
  const ch = chapters[ci];
  if (ch.init) await ch.init(ctx, t0);
}

function next() {
  if (ci + 1 < chapters.length) enter(ci + 1);
  else { ci = chapters.length; showUI(true); }
}

function setHud(info) {
  if (!info) { hud.style.opacity = 0; return; }
  hud.style.opacity = info.opacity ?? 1;
  hud.style.color = info.color || '#9f9';
  const y = String(info.year);
  if (hudYear.textContent !== y) hudYear.textContent = y;
  const s = info.spec || '';
  if (hudSpec.textContent !== s) hudSpec.textContent = s;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(now - last, 100) / 1000;
  last = now;
  const { vw, vh } = viewport();
  const ch = chapters[ci];
  if (ch && started) {
    if (!paused) chT += dt * speed;
    const e = ch.era(chT);
    const fixed = typeof ch.fixed === 'function' ? ch.fixed(chT) : ch.fixed;
    const L = fixed ? { cols: 80, rows: 24, cpu: 1, viewW: 80, viewH: 48, portrait: vh > vw } : gridFor(e, vw, vh);
    // quantize time to the era's frame rate
    const fps = e.fps || 60;
    const tq = Math.floor(chT * fps) / fps;
    const key = ci + ':' + tq + ':' + L.cols + 'x' + L.rows;
    if (ch.tick) ch.tick(dt * (paused ? 0 : speed), chT);
    if (key !== lastFrameKey || ch.live) {
      lastFrameKey = key;
      grid.resize(L.cols, L.rows);
      const t0 = performance.now();
      ch.draw(ctx, grid, ch.live ? chT : tq, L, e);
      R.upload(grid);
      if (params.has('perf')) {
        const d = performance.now() - t0;
        perf.n++; perf.sum += d; perf.max = Math.max(perf.max, d);
        if (perf.n >= 5) { const m = document.getElementById('msg'); m.style.display = 'block'; m.style.color = '#ff0'; m.textContent = (`perf ${ch.name} y${e.year} ${L.cols}x${L.rows}: avg ${(perf.sum / perf.n).toFixed(1)}ms max ${perf.max.toFixed(1)}ms`); perf.n = 0; perf.sum = 0; perf.max = 0; }
      }
    }
    setHud(ch.hud ? ch.hud(chT, e) : null);
    R.render(Object.assign({}, e.fx, ch.fx ? ch.fx(chT, e) : null), now / 1000);
    if (ch.done(chT)) next();
  } else if (R.dims[0]) {
    R.render({ fade: 1 }, now / 1000);
  }
  nextFrame(frame);
}

// ---- controls ----
let uiTimer;
function showUI(stay) {
  document.body.classList.add('show-ui');
  clearTimeout(uiTimer);
  if (!stay) uiTimer = setTimeout(() => document.body.classList.remove('show-ui'), 2500);
}
['mousemove', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, () => started && showUI(), { passive: true }));
const bPause = document.getElementById('bPause');
function togglePause() { paused = !paused; bPause.textContent = paused ? '▶' : '⏸'; }
bPause.onclick = togglePause;
document.getElementById('bSkip').onclick = () => { if (ci < chapters.length) next(); };
document.getElementById('bRestart').onclick = () => { if (paused) togglePause(); enter(0); };
const bFull = document.getElementById('bFull');
if (!document.fullscreenEnabled) bFull.style.display = 'none';
bFull.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
addEventListener('keydown', e => {
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
  else if (e.key === 'ArrowRight') { if (ci < chapters.length) next(); }
});

// ---- boot ----
async function boot() {
  ctx.card = await captureCard();
  warmGlyphs('ramp', 'ascii', 'latin', 'uni', 'uni2');   // measure the character shapes once, up front
  if (params.has('bench')) {
    const ch = chapters.find(c => c.name === params.get('ch')) || chapters[2];
    if (ch.init) await ch.init(ctx, 0);
    const t = Number(params.get('t')) || 0, out = [];
    for (const [vw, vh] of [[1920, 1080], [1440, 900], [390, 844]]) {
      const e = ch.era(t), L = gridFor(e, vw, vh);
      grid.resize(L.cols, L.rows);
      for (let i = 0; i < 3; i++) ch.draw(ctx, grid, t + i / 60, L, e);
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) ch.draw(ctx, grid, t + i / 60, L, e);
      out.push(`${vw}x${vh} ${L.cols}x${L.rows}: ${((performance.now() - t0) / 20).toFixed(1)}ms`);
      if (globalThis.PROF) { out.push(Object.entries(globalThis.PROF).map(([k, v]) => k + '=' + (v / 23).toFixed(1)).join(' ')); for (const k in globalThis.PROF) globalThis.PROF[k] = 0; }
    }
    const m = document.getElementById('msg'); m.style.display = 'block'; m.style.color = '#ff0'; m.style.background = '#000';
    m.textContent = out.join(' | ');
    document.getElementById('start').remove();
    return;
  }
  const start = document.getElementById('start');
  const go = async () => {
    start.remove();
    started = true;
    const name = params.get('ch');
    const idx = Math.max(0, chapters.findIndex(c => c.name === name));
    await enter(idx, Number(params.get('t')) || 0);
    if (params.has('freeze')) paused = true;
    last = performance.now();
  };
  if (params.has('ch') || params.has('autostart')) go();
  else start.addEventListener('click', go, { once: true });
  nextFrame(frame);
}
boot();
