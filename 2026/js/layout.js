// Shared world layout. Units: 1 unit = one cell width at 80 columns; a cell
// is 1 unit wide and 2 units tall, so text row r of the 1989 card spans
// world y = 2r .. 2r+2. World x grows to the right, y grows downward.

// The original card occupies world columns 0..79, rows 0..23 (camera at 0,0).
// Ground line (the card's bottom box line) is text row 19.
export const GROUND_ROW = 19;
export const GROUND_Y = GROUND_ROW * 2;     // 38

// End of the 1989 prelude / start of the flight (all in text columns/rows,
// camera is an 80x24 window whose left column is PRE.camX):
export const PRE = {
  camX: 108,
  sleighX: 118,              // left column of SLEIGH sprite; its bottom row sits on row 17
  pairX: [138, 146, 154, 162], // left column of each FRONT deer (MIDR sprite, rows 15..17)
  backDx: 2, backDy: -1,     // the BACK deer of each pair is drawn first at (x+2, row 14)
  rudolphX: 172,             // Rudolph (MIDR, red nose) at rows 15..17, in front of the team
  deerRow: 15,
  harnessRow: 16,            // '-' fills the gaps between sleigh and deer, and deer and deer, on this row
  feetY: 36,                 // world y of the team's feet (bottom of row 17)
};
