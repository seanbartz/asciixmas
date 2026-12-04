// Chapter 1: the original program, exactly as it ran in 1989, on green phosphor.
import { createOriginal, A_BOLD, A_STANDOUT } from './original.js';
import { G, rgb, BLACK } from './grid.js';
import { era } from './era.js';

export const PH = { dim: rgb(20, 105, 45), norm: rgb(48, 230, 100), bright: rgb(150, 255, 170), bg: rgb(0, 10, 3) };
export function phosphor(at) {
  return (at & A_BOLD) ? PH.bright : PH.norm;
}
const E = era(1989);

export const originalChapter = {
  name: 'original', fixed: true, live: true,
  init() {
    this.o = createOriginal({ blinks: 10 });
    this.finished = false;
    this.o.main().then(() => { this.finished = true; });
  },
  era: () => E,
  tick(dt) { this.o.advance(dt * 1000); },
  draw(ctx, grid) {
    grid.clear(PH.bg);
    const { ch, at } = this.o.shown;
    for (let i = 0; i < 80 * 24; i++) {
      const c = ch[i], a = at[i];
      if (a & A_STANDOUT) grid.set(i % 80, (i / 80) | 0, G(c), PH.bg, phosphor(a));
      else if (c !== ' ') grid.set(i % 80, (i / 80) | 0, G(c), phosphor(a));
    }
  },
  hud: () => ({ year: 1989, spec: '80×24 terminal · 9600 bps · 1-bit', color: '#5f8', opacity: 0.85 }),
  done() { return this.finished; },
};
