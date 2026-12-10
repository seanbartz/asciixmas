// asciixmas — December 1989 — Larry Bartz — Indianapolis, IN
// The original program on a tiny curses and a simulated 9600 bps serial line,
// identical in behavior to ../index.html, packaged so it can be run twice:
// once in real time for the show, once instantly to capture the final card.

const COLS = 80, LINES = 24;
export const RED = 1, GREEN = 2, YELLOW = 3, BLUE = 4, MAGENTA = 5, CYAN = 6, WHITE = 7, DEFAULT = 8;
export const A_BOLD = 16, A_STANDOUT = 32, A_NORMAL = DEFAULT;

export function createOriginal({ baud = 9600, instant = false, blinks = 8 } = {}) {
  const byteMs = instant ? 0 : 10000 / baud;
  const chr = (c, flags = 0, color = null) => ({ c, flags, color });

  function newwin(nlines, ncols, begy, begx) {
    const n = nlines * ncols;
    return { h: nlines, w: ncols, y: begy, x: begx, ch: new Array(n).fill(' '), at: new Uint8Array(n).fill(A_NORMAL), dirty: new Uint8Array(n), cy: 0, cx: 0, attr: A_NORMAL };
  }
  function waddch(win, ch) {
    let c, a;
    if (typeof ch === 'string') { c = ch; a = win.attr; }
    else { c = ch.c; a = (ch.color ?? (win.attr & 15)) | (win.attr & 48) | ch.flags; }
    if (win.cy >= 0 && win.cy < win.h && win.cx >= 0 && win.cx < win.w) {
      const i = win.cy * win.w + win.cx;
      win.ch[i] = c; win.at[i] = a; win.dirty[i] = 1;
    }
    if (++win.cx >= win.w) { win.cx = 0; if (win.cy < win.h - 1) win.cy++; }
  }
  const waddstr = (win, s) => { for (const c of s) waddch(win, c); };
  const mvwaddch = (win, y, x, ch) => { win.cy = y; win.cx = x; waddch(win, ch); };
  const mvwaddstr = (win, y, x, s) => { win.cy = y; win.cx = x; waddstr(win, s); };
  const mvaddch = (y, x, ch) => mvwaddch(stdscr, y, x, ch);
  const mvaddstr = (y, x, s) => mvwaddstr(stdscr, y, x, s);
  const wattrset = (win, a) => { win.attr = a; };
  const touchwin = win => win.dirty.fill(1);
  const mvwin = (win, y, x) => { win.y = y; win.x = x; touchwin(win); };
  const werase = win => { win.ch.fill(' '); win.at.fill(A_NORMAL); win.dirty.fill(1); win.cy = win.cx = 0; };
  const clear = () => werase(stdscr);
  const refresh = () => wrefresh(stdscr);
  function copywin(src, dst, transparent) {
    for (let i = 0; i < src.h; i++) for (let j = 0; j < src.w; j++) {
      const di = src.y + i - dst.y, dj = src.x + j - dst.x;
      if (di < 0 || dj < 0 || di >= dst.h || dj >= dst.w) continue;
      const s = i * src.w + j;
      if (transparent && src.ch[s] === ' ') continue;
      const d = di * dst.w + dj;
      dst.ch[d] = src.ch[s]; dst.at[d] = src.at[s]; dst.dirty[d] = 1;
    }
  }
  const overlay = (s, d) => copywin(s, d, true);
  const overwrite = (s, d) => copywin(s, d, false);

  // ---- the terminal on the other end of the line ----
  const term = { cur: new Array(COLS * LINES).fill(' '), at: new Uint8Array(COLS * LINES).fill(A_NORMAL), r: -1, c: -1, attr: A_NORMAL, T: 0 };
  const shown = { ch: new Array(COLS * LINES).fill(' '), at: new Uint8Array(COLS * LINES).fill(A_NORMAL) };
  let queue = [], qhead = 0;
  const norm = a => (a & A_STANDOUT) ? a : -1;
  function emit(r, c, ch, a) {
    let bytes = 1;
    if (r !== term.r || c !== term.c) {
      const gap = c - term.c;
      bytes += (r === term.r && gap > 0 && gap <= 4) ? gap : `\x1b[${r + 1};${c + 1}H`.length;
    }
    if (a !== term.attr) { bytes += 4 + (a & A_BOLD ? 2 : 0) + (a & A_STANDOUT ? 2 : 0) + ((a & 15) !== DEFAULT ? 3 : 0); term.attr = a; }
    term.T += bytes * byteMs;
    const idx = r * COLS + c;
    term.cur[idx] = ch; term.at[idx] = a;
    if (instant) { shown.ch[idx] = ch; shown.at[idx] = a; }
    else queue.push({ t: term.T, idx, ch, a });
    term.r = r; term.c = c + 1;
  }
  function wrefresh(win) {
    for (let i = 0; i < win.h; i++) {
      const r = win.y + i;
      for (let j = 0; j < win.w; j++) {
        const k = i * win.w + j;
        if (!win.dirty[k]) continue;
        win.dirty[k] = 0;
        const c = win.x + j;
        if (r < 0 || r >= LINES || c < 0 || c >= COLS) continue;
        const idx = r * COLS + c, ch = win.ch[k], a = win.at[k];
        if (term.cur[idx] === ch && (ch === ' ' ? norm(term.at[idx]) === norm(a) : term.at[idx] === a)) continue;
        emit(r, c, ch, a);
      }
    }
  }
  const LEAD = 250;
  let play = 0, waiters = [];
  function napms(ms) {
    if (instant) return Promise.resolve();
    term.T += ms;
    const t = term.T - LEAD;
    if (play >= t) return Promise.resolve();
    return new Promise(res => waiters.push({ t, res }));
  }
  function advance(ms) {
    play += ms;
    while (qhead < queue.length && queue[qhead].t <= play) {
      const e = queue[qhead++];
      shown.ch[e.idx] = e.ch; shown.at[e.idx] = e.a;
    }
    if (qhead > 4096) { queue = queue.slice(qhead); qhead = 0; }
    if (waiters.length) {
      const ready = waiters.filter(w => w.t <= play);
      if (ready.length) { waiters = waiters.filter(w => w.t > play); ready.forEach(w => w.res()); }
    }
  }

  // ---- the program ----
  let stdscr, treescrn, treescrn2, treescrn3, treescrn4, treescrn5, treescrn6, treescrn7, treescrn8;
  let w_holiday, w_del_msg;
  let dotdeer0, stardeer0, lildeer0, lildeer1, lildeer2, lildeer3, middeer0, middeer1, middeer2, middeer3;
  let bigdeer0, bigdeer1, bigdeer2, bigdeer3, bigdeer4, lookdeer0, lookdeer1, lookdeer2, lookdeer3, lookdeer4;
  let x_pos, y_pos, cycle;

  function lil(win) { mvwaddch(win, 0, 0, 'V'); mvwaddch(win, 1, 0, '@'); mvwaddch(win, 1, 3, '~'); }
  function midtop(win) { mvwaddstr(win, 0, 2, 'yy'); mvwaddstr(win, 1, 2, '0(=)~'); }
  function bigtop(win) {
    mvwaddstr(win, 0, 17, '\\/'); mvwaddstr(win, 0, 20, '\\/');
    mvwaddch(win, 1, 18, '\\'); mvwaddch(win, 1, 20, '/');
    mvwaddstr(win, 2, 19, '|_'); mvwaddstr(win, 3, 18, '/^0\\');
    mvwaddstr(win, 4, 17, '//\\'); mvwaddch(win, 4, 22, '\\');
    mvwaddstr(win, 5, 7, '^~~~~~~~~//  ~~U');
  }
  function bigface(win) {
    mvwaddstr(win, 0, 16, '\\/     \\/'); mvwaddstr(win, 1, 17, '\\Y/ \\Y/');
    mvwaddstr(win, 2, 19, '\\=/'); mvwaddstr(win, 3, 17, '^\\o o/^');
    mvwaddstr(win, 4, 17, '//( )'); mvwaddstr(win, 5, 7, '^~~~~~~~~// \\');
    waddch(win, chr('O', 0, RED)); waddstr(win, '/');
  }
  function legs1(win) { mvwaddstr(win, 6, 7, '( \\_____( /'); mvwaddstr(win, 7, 8, '( )    /'); mvwaddstr(win, 8, 9, '\\\\   /'); mvwaddstr(win, 9, 11, '\\>/>'); }
  function legs2(win) { mvwaddstr(win, 6, 7, '(( )____( /'); mvwaddstr(win, 7, 7, '( /      |'); mvwaddstr(win, 8, 8, '\\/      |'); mvwaddstr(win, 9, 9, '|>     |>'); }
  function legs3(win) { mvwaddstr(win, 6, 6, '( ()_____( /'); mvwaddstr(win, 7, 6, '/ /       /'); mvwaddstr(win, 8, 5, '|/          \\'); mvwaddstr(win, 9, 5, '/>           \\>'); }
  function legs4(win) { mvwaddstr(win, 6, 6, '( )______( /'); mvwaddstr(win, 7, 5, '(/          \\'); mvwaddstr(win, 8, 0, 'v___=             ----^'); }

  function initdeer() {
    dotdeer0 = newwin(3, 71, 0, 8); stardeer0 = newwin(4, 56, 0, 8); lildeer0 = newwin(7, 54, 0, 8);
    middeer0 = newwin(15, 42, 0, 8); bigdeer0 = newwin(10, 23, 0, 0); lookdeer0 = newwin(10, 25, 0, 0);
    lildeer1 = newwin(2, 4, 0, 0); lil(lildeer1); mvwaddstr(lildeer1, 1, 1, '<>');
    lildeer2 = newwin(2, 4, 0, 0); lil(lildeer2); mvwaddstr(lildeer2, 1, 1, '||');
    lildeer3 = newwin(2, 4, 0, 0); lil(lildeer3); mvwaddstr(lildeer3, 1, 1, '><');
    middeer1 = newwin(3, 7, 0, 0); midtop(middeer1); mvwaddstr(middeer1, 2, 3, '\\/');
    middeer2 = newwin(3, 7, 0, 0); midtop(middeer2); mvwaddch(middeer2, 2, 3, '|'); mvwaddch(middeer2, 2, 5, '|');
    middeer3 = newwin(3, 7, 0, 0); midtop(middeer3); mvwaddch(middeer3, 2, 2, '/'); mvwaddch(middeer3, 2, 6, '\\');
    bigdeer1 = newwin(10, 23, 0, 0); bigtop(bigdeer1); legs1(bigdeer1);
    bigdeer2 = newwin(10, 23, 0, 0); bigtop(bigdeer2); legs2(bigdeer2);
    bigdeer3 = newwin(10, 23, 0, 0); bigtop(bigdeer3); legs3(bigdeer3);
    bigdeer4 = newwin(10, 23, 0, 0); bigtop(bigdeer4); legs4(bigdeer4);
    lookdeer1 = newwin(10, 25, 0, 0); bigface(lookdeer1); legs1(lookdeer1);
    lookdeer2 = newwin(10, 25, 0, 0); bigface(lookdeer2); legs2(lookdeer2);
    lookdeer3 = newwin(10, 25, 0, 0); bigface(lookdeer3); legs3(lookdeer3);
    lookdeer4 = newwin(10, 25, 0, 0); bigface(lookdeer4); legs4(lookdeer4);
  }
  function boxit() {
    for (let x = 0; x < 20; x++) mvaddch(x, 7, '|');
    for (let x = 0; x < 80; x++) { if (x > 7) mvaddch(19, x, '_'); mvaddch(22, x, '_'); }
  }
  function seas() { [[4, 'S'], [6, 'E'], [8, 'A'], [10, 'S'], [12, 'O'], [14, 'N'], [16, '`'], [18, 'S']].forEach(([y, c]) => mvaddch(y, 1, c)); }
  function greet() { [[3, 'G'], [5, 'R'], [7, 'E'], [9, 'E'], [11, 'T'], [13, 'I'], [15, 'N'], [17, 'G'], [19, 'S']].forEach(([y, c]) => mvaddch(y, 5, c)); }
  function fromwho() { mvaddstr(21, 13, 'From Larry Bartz and Sean Bartz'); }
  const del_msg = () => refresh();

  function tree() {
    wattrset(treescrn, GREEN);
    [[1, 11], [2, 11], [3, 10], [4, 9], [5, 9], [6, 8], [7, 7], [8, 6], [9, 6], [10, 5], [11, 3], [12, 2]].forEach(([y, x]) => mvwaddch(treescrn, y, x, '/'));
    [[1, 13], [2, 13], [3, 14], [4, 15], [5, 15], [6, 16], [7, 17], [8, 18], [9, 18], [10, 19], [11, 21], [12, 22]].forEach(([y, x]) => mvwaddch(treescrn, y, x, '\\'));
    mvwaddch(treescrn, 4, 10, '_'); mvwaddch(treescrn, 4, 14, '_'); mvwaddch(treescrn, 8, 7, '_'); mvwaddch(treescrn, 8, 17, '_');
    mvwaddstr(treescrn, 13, 0, '//////////// \\\\\\\\\\\\\\\\\\\\\\\\');
    wattrset(treescrn, YELLOW);
    mvwaddstr(treescrn, 14, 11, '| |'); mvwaddstr(treescrn, 15, 11, '|_|');
    wrefresh(treescrn); wrefresh(w_del_msg);
  }
  function balls() {
    overlay(treescrn, treescrn2);
    const b = [BLUE, RED, MAGENTA, CYAN, YELLOW, WHITE].map(c => chr('@', 0, c));
    mvwaddch(treescrn2, 3, 9, b[0]); mvwaddch(treescrn2, 3, 15, b[1]); mvwaddch(treescrn2, 4, 8, b[2]);
    mvwaddch(treescrn2, 4, 16, b[3]); mvwaddch(treescrn2, 5, 7, b[4]); mvwaddch(treescrn2, 5, 17, b[5]);
    mvwaddch(treescrn2, 7, 6, chr('@', A_BOLD, BLUE)); mvwaddch(treescrn2, 7, 18, chr('@', A_BOLD, RED));
    mvwaddch(treescrn2, 8, 5, chr('@', A_BOLD, MAGENTA)); mvwaddch(treescrn2, 8, 19, chr('@', A_BOLD, CYAN));
    mvwaddch(treescrn2, 10, 4, chr('@', A_BOLD, YELLOW)); mvwaddch(treescrn2, 10, 20, chr('@', A_BOLD, WHITE));
    mvwaddch(treescrn2, 11, 2, b[0]); mvwaddch(treescrn2, 11, 22, b[1]); mvwaddch(treescrn2, 12, 1, b[2]); mvwaddch(treescrn2, 12, 23, b[3]);
    wrefresh(treescrn2); wrefresh(w_del_msg);
  }
  function star() { mvwaddch(treescrn2, 0, 12, chr('*', A_STANDOUT)); wrefresh(treescrn2); wrefresh(w_del_msg); }
  function strng(attr, items) {
    wattrset(treescrn2, attr | A_BOLD);
    items.forEach(([y, x, s]) => mvwaddstr(treescrn2, y, x, s));
    wrefresh(treescrn2); wrefresh(w_del_msg);
  }
  async function blinkit() {
    if (cycle > 4) cycle = 0;
    touchwin(treescrn8);
    overwrite([treescrn3, treescrn4, treescrn5, treescrn6, treescrn7][cycle], treescrn8);
    wrefresh(treescrn8); wrefresh(w_del_msg);
    await napms(50);
    touchwin(treescrn8);
    overlay(treescrn, treescrn8);
    wrefresh(treescrn8); wrefresh(w_del_msg);
    cycle++;
  }
  async function TSHOW(win, pause) { touchwin(win); wrefresh(win); wrefresh(w_del_msg); await napms(pause); }
  async function SHOW(win, pause) { mvwin(win, y_pos, x_pos); wrefresh(win); wrefresh(w_del_msg); await napms(pause); }

  async function reindeer() {
    y_pos = 0;
    for (x_pos = 70; x_pos > 62; x_pos--) for (let l = 0; l < 4; l++) {
      mvwaddch(dotdeer0, y_pos, x_pos, '.'); wrefresh(dotdeer0); wrefresh(w_del_msg);
      werase(dotdeer0); wrefresh(dotdeer0); wrefresh(w_del_msg);
    }
    y_pos = 2;
    for (; x_pos > 50; x_pos--) for (let l = 0; l < 4; l++) {
      if (x_pos < 56) {
        y_pos = 3;
        mvwaddch(stardeer0, y_pos, x_pos, '*'); wrefresh(stardeer0); wrefresh(w_del_msg);
        werase(stardeer0); wrefresh(stardeer0);
      } else {
        mvwaddch(dotdeer0, y_pos, x_pos, '*'); wrefresh(dotdeer0); wrefresh(w_del_msg);
        werase(dotdeer0); wrefresh(dotdeer0);
      }
      wrefresh(w_del_msg);
    }
    x_pos = 58;
    for (y_pos = 2; y_pos < 5; y_pos++) {
      await TSHOW(lildeer0, 50);
      for (let l = 0; l < 4; l++) {
        for (const w of [lildeer3, lildeer2, lildeer1, lildeer2, lildeer3]) await SHOW(w, 50);
        await TSHOW(lildeer0, 50);
        x_pos -= 2;
      }
    }
    x_pos = 35;
    for (y_pos = 5; y_pos < 10; y_pos++) {
      touchwin(middeer0); wrefresh(middeer0); wrefresh(w_del_msg);
      for (let l = 0; l < 2; l++) {
        for (const w of [middeer3, middeer2, middeer1, middeer2, middeer3]) await SHOW(w, 50);
        await TSHOW(middeer0, 50);
        x_pos -= 3;
      }
    }
    await napms(2000);
    y_pos = 1;
    for (x_pos = 8; x_pos < 18; x_pos++)
      for (const w of [bigdeer4, bigdeer3, bigdeer2, bigdeer1, bigdeer2, bigdeer3, bigdeer4, bigdeer0]) await SHOW(w, 30);
    x_pos--;
    for (let l = 0; l < 6; l++)
      for (const w of [lookdeer4, lookdeer3, lookdeer2, lookdeer1, lookdeer2, lookdeer3, lookdeer4]) await SHOW(w, 40);
    await SHOW(lookdeer0, 40);
    for (; y_pos < 10; y_pos++) {
      for (let l = 0; l < 2; l++)
        for (const w of [bigdeer4, bigdeer3, bigdeer2, bigdeer1, bigdeer2, bigdeer3, bigdeer4]) await SHOW(w, 30);
      await SHOW(bigdeer0, 30);
    }
    y_pos--;
    mvwin(lookdeer3, y_pos, x_pos); wrefresh(lookdeer3); wrefresh(w_del_msg);
  }

  const off = (win, cells) => cells.forEach(([y, x]) => mvwaddch(win, y, x, ' '));

  async function main() {
    stdscr = newwin(LINES, COLS, 0, 0);
    [treescrn, treescrn2, treescrn3, treescrn4, treescrn5, treescrn6, treescrn7, treescrn8] = Array.from({ length: 8 }, () => newwin(16, 27, 3, 53));
    w_holiday = newwin(1, 26, 3, 27); w_del_msg = newwin(1, 12, 23, 60);
    mvwaddstr(w_holiday, 0, 0, 'H A P P Y  H O L I D A Y S');
    initdeer();
    clear(); werase(treescrn); touchwin(treescrn); werase(treescrn2); touchwin(treescrn2); werase(treescrn8); touchwin(treescrn8);
    refresh();
    await napms(1000);
    boxit(); del_msg(); await napms(1000);
    seas(); del_msg(); await napms(1000);
    greet(); del_msg(); await napms(1000);
    fromwho(); del_msg(); await napms(1000);
    tree(); await napms(1000);
    balls(); await napms(1000);
    star(); await napms(1000);
    strng(YELLOW, [[3, 11, ".;:'"]]);
    strng(RED, [[5, 11, ",.:'"], [6, 9, ":'"]]);
    strng(GREEN, [[7, 13, ",.:'"], [8, 9, ",.:'"]]);
    strng(WHITE, [[9, 14, ",.:'"], [10, 10, ",.:'"], [11, 6, ",.:'"], [12, 5, "'"]]);
    wattrset(treescrn2, CYAN | A_BOLD);
    mvwaddstr(treescrn2, 11, 16, ",.:'"); mvwaddstr(treescrn2, 12, 12, ",.:'");
    overlay(treescrn2, treescrn);
    wrefresh(treescrn2); wrefresh(w_del_msg);
    await napms(1000);

    overlay(treescrn, treescrn3);
    off(treescrn3, [[4, 18], [7, 6], [8, 19], [11, 22]]); mvwaddch(treescrn3, 0, 12, '*');
    off(treescrn3, [[3, 11], [5, 13], [6, 10], [7, 16], [7, 14], [10, 13], [10, 10], [11, 8], [11, 18], [12, 13]]);
    overlay(treescrn, treescrn4);
    off(treescrn4, [[3, 9], [4, 16], [7, 6], [8, 19], [11, 2], [12, 23]]); mvwaddch(treescrn4, 0, 12, chr('*', A_STANDOUT));
    off(treescrn4, [[3, 13], [7, 15], [8, 11], [9, 16], [10, 12], [11, 8], [11, 18], [12, 14]]);
    overlay(treescrn, treescrn5);
    off(treescrn5, [[3, 15], [10, 20], [12, 1]]); mvwaddch(treescrn5, 0, 12, '*');
    off(treescrn5, [[3, 11], [5, 12], [7, 14], [8, 10], [9, 15], [10, 11], [11, 7], [11, 17], [12, 13]]);
    overlay(treescrn, treescrn6);
    off(treescrn6, [[6, 7], [7, 18], [10, 4], [11, 23]]); mvwaddch(treescrn6, 0, 12, chr('*', A_STANDOUT));
    off(treescrn6, [[5, 11], [7, 13], [8, 9], [9, 14], [10, 10], [11, 6], [11, 16], [12, 12]]);
    overlay(treescrn, treescrn7);
    off(treescrn7, [[3, 15], [6, 7], [7, 18], [10, 4], [11, 22]]); mvwaddch(treescrn7, 0, 12, '*');
    off(treescrn7, [[3, 12], [5, 13], [6, 9], [7, 15], [8, 11], [9, 16], [10, 12], [11, 8], [11, 18], [12, 14]]);
    await napms(1000);

    await reindeer();
    touchwin(w_holiday); wrefresh(w_holiday); wrefresh(w_del_msg);
    await napms(1000);
    cycle = 0;
    for (let i = 0; i < blinks; i++) await blinkit();
    await napms(400);
  }

  // final tree frames for whoever continues the story
  function treeFrames() {
    const grab = w => ({ ch: w.ch.slice(), at: w.at.slice(), w: w.w, h: w.h, x: w.x, y: w.y });
    return { lit: grab(treescrn), off: [treescrn3, treescrn4, treescrn5, treescrn6, treescrn7].map(grab) };
  }

  return { main, advance, shown, term, treeFrames, COLS, LINES };
}

// Run the whole program instantly and return the final card.
export async function captureCard() {
  const o = createOriginal({ instant: true, blinks: 0 });
  await o.main();
  return { ch: o.shown.ch.slice(), at: o.shown.at.slice(), trees: o.treeFrames() };
}
