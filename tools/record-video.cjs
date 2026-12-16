#!/usr/bin/env node
// Record asciixmas as an MP4, for posting as a native video on Bluesky (or anywhere else).
//
// The page runs in headless Chromium under Playwright's fake clock, so time only moves
// when we say so: each video frame is exactly 1/fps seconds of card time, however long
// the screenshot takes. The 9600 bps line timing comes out exactly as in a browser.
//
//   node tools/record-video.cjs [options]
//
//   --baud 9600        line speed, as ?baud= (0 = unlimited)
//   --screen color     color, green or amber, as ?screen=
//   --from "Name"      the FROMWHO line, as ?from=
//   --fps 30           frames per second
//   --tail 6           seconds of twinkling to keep after the show ends
//   --size 1280x720    page size in CSS pixels
//   --scale 1.5        device pixel ratio (the screen fills most of the page; the video is
//                      its size times this, so about 1800x1080 by default)
//   --out asciixmas.mp4
//
// Needs Playwright with Chromium, and ffmpeg on the PATH.

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const { pathToFileURL } = require('url');

const opts = { baud: '9600', screen: 'color', from: '', fps: 30, tail: 6, size: '1280x720', scale: 1.5, out: 'asciixmas.mp4' };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const k = argv[i].replace(/^--/, '');
  if (!(k in opts)) { console.error(`unknown option --${k}`); process.exit(2); }
  opts[k] = argv[++i];
}
const fps = Number(opts.fps), tail = Number(opts.tail), scale = Number(opts.scale);
const [width, height] = opts.size.split('x').map(Number);
const LIMIT_S = 600;   // give up if the show hasn't ended by then

const page_url = pathToFileURL(path.join(__dirname, '..', 'index.html'));
page_url.searchParams.set('baud', opts.baud);
page_url.searchParams.set('screen', opts.screen);
if (opts.from) page_url.searchParams.set('from', opts.from);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  // Freeze time: without pauseAt the fake clock still runs in real time, and slow
  // screenshots would make the card play fast.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  // Video only: record just the screen inside the monitor frame. Drop the bezel (border,
  // rounded corners, drop shadow) so the screen is a clean rectangle, and hide everything else.
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = '#bar, #endbar, #credit { display: none !important; }' +
        '#crt { border: 0 !important; border-radius: 0 !important; box-shadow: inset 0 0 3em rgba(0,0,0,.9) !important; }' +
        '#crt::after { border-radius: 0 !important; }';
      document.head.append(s);
    });
  });
  await page.goto(page_url.href);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => typeof fit === 'function' && fit());
  const box = await page.evaluate(() => {
    const r = document.getElementById('crt').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2:0:0', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-tune', 'animation',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', opts.out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const ffDone = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg exited ' + c))));

  let frame = 0, clockMs = 0, endFrame = Infinity;
  const write = buf => new Promise(res => ff.stdin.write(buf) ? res() : ff.stdin.once('drain', res));
  while (frame < endFrame) {
    await write(await page.screenshot({ type: 'png', clip: box }));
    frame++;
    const target = Math.round(frame * 1000 / fps);
    await page.clock.runFor(target - clockMs);
    clockMs = target;
    if (endFrame === Infinity && await page.evaluate(() => document.getElementById('endbar').classList.contains('show'))) {
      endFrame = frame + Math.round(tail * fps);
      process.stderr.write(`\nshow ended at ${(clockMs / 1000).toFixed(1)} s\n`);
    }
    if (clockMs > LIMIT_S * 1000) throw new Error(`show did not end within ${LIMIT_S} s`);
    if (frame % fps === 0) process.stderr.write(`\r${frame / fps} s recorded`);
  }
  ff.stdin.end();
  await ffDone;
  await browser.close();
  process.stderr.write(`\nwrote ${opts.out}: ${(frame / fps).toFixed(1)} s, ${Math.round(box.width * scale)}x${Math.round(box.height * scale)}, ${fps} fps\n`);
})().catch(e => { console.error(e); process.exit(1); });
