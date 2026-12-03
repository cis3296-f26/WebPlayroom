/* 8-Ball Pool constants. All distances are in canvas pixels. */

// Table
export const TABLE_WIDTH = 1000;
export const TABLE_HEIGHT = 500;
export const TABLE_CENTER_Y = TABLE_HEIGHT / 2;    // 250
export const HEAD_STRING_X = TABLE_WIDTH * 0.25;  // on the break, the cue ball must be placed at or behind (left of) this line
export const CUE_START_X = HEAD_STRING_X;         // the cue ball starts on the head string
export const RACK_APEX_X = TABLE_WIDTH * 0.75;    // the "foot spot," where the 1 ball goes

// Rails: the frame drawn around the felt. Ball positions are measured from the felt's
// top-left corner, so the canvas is bigger than the table by a rail on every side and
// the renderer and mouse input shift by RAIL_WIDTH.
export const RAIL_WIDTH = 44;    // felt edge to canvas edge, cushion included
export const CUSHION_WIDTH = 12; // the green rubber strip between the felt and the wood
export const CANVAS_WIDTH = TABLE_WIDTH + RAIL_WIDTH * 2;   // 1088
export const CANVAS_HEIGHT = TABLE_HEIGHT + RAIL_WIDTH * 2; // 588

// Balls
export const BALL_RADIUS = 10;

// Pockets: four corners plus the middle of each long side. Each hole is cut into the rail
// and is never drawn on the felt (drawTable.js darkens the felt around it instead). The
// cushions stop short of each pocket, leaving an opening (the "mouth"), and their ends
// angle back (the "jaws") to meet the hole's edge. A ball drops once its center gets past
// the cushion line through a mouth. See tableGeometry.js for the cushion shapes.
// The corner holes are big and close to the felt so their jaws end far apart, which
// makes the corners forgiving: about two ball widths of aim straight on.
const CORNER_POCKET_RADIUS = 27;
const CORNER_POCKET_OFFSET = 13; // corner holes sit this far out from the felt's corner, both ways
const SIDE_POCKET_RADIUS = 19;
const SIDE_POCKET_OFFSET = 20;   // side holes sit this far out from the long rail

export const POCKETS = [
  { x: -CORNER_POCKET_OFFSET, y: -CORNER_POCKET_OFFSET, radius: CORNER_POCKET_RADIUS },                            // top left
  { x: TABLE_WIDTH / 2, y: -SIDE_POCKET_OFFSET, radius: SIDE_POCKET_RADIUS },                                      // top middle
  { x: TABLE_WIDTH + CORNER_POCKET_OFFSET, y: -CORNER_POCKET_OFFSET, radius: CORNER_POCKET_RADIUS },               // top right
  { x: -CORNER_POCKET_OFFSET, y: TABLE_HEIGHT + CORNER_POCKET_OFFSET, radius: CORNER_POCKET_RADIUS },              // bottom left
  { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT + SIDE_POCKET_OFFSET, radius: SIDE_POCKET_RADIUS },                        // bottom middle
  { x: TABLE_WIDTH + CORNER_POCKET_OFFSET, y: TABLE_HEIGHT + CORNER_POCKET_OFFSET, radius: CORNER_POCKET_RADIUS }, // bottom right
];

// Where the cushion noses stop, measured along the felt's edge
export const CORNER_MOUTH = 38; // from the felt's corner, on each rail
export const SIDE_MOUTH = 22;   // from the middle of the long rail, on each side

// Where each jaw meets the hole at the back of the cushion (the wood's edge). Worked out
// from the hole's size and position so the jaws end exactly on the hole's rim.
//   corner: how far along the rail from the felt's corner
//   side:   how far from the middle of the long rail
const rimAtCushionBack = (radius, offset) => Math.sqrt(radius ** 2 - (offset - CUSHION_WIDTH) ** 2);
export const CORNER_JAW_BACK = rimAtCushionBack(CORNER_POCKET_RADIUS, CORNER_POCKET_OFFSET) - CORNER_POCKET_OFFSET; // about 14
export const SIDE_JAW_BACK = rimAtCushionBack(SIDE_POCKET_RADIUS, SIDE_POCKET_OFFSET);                             // about 17.2

// Timing
export const STEP_MS = 1000 / 60; // one physics step = 1/60 of a second, on every screen
export const MAX_FRAME_MS = 250;  // max real time simulated per frame, so returning to the tab doesn't freeze the page

// Physics (all values are per physics step, not per screen frame)
export const FRICTION = 0.995;         // fraction of speed kept each step (drag)
export const ROLLING_FRICTION = 0.03;  // speed lost each step no matter how fast (rolling resistance), so balls stop firmly
export const MIN_SPEED = 0.01;         // below this speed a ball counts as stopped
export const RESTITUTION = 0.95;       // bounciness of ball hits: 1 = perfect bounce, 0 = no bounce
export const WALL_RESTITUTION = 0.8;   // bounciness of the walls; lower than ball hits because cushions absorb more
export const COLLISION_ITERATIONS = 4; // max collision passes per substep; extra passes settle the packed rack
export const SUBSTEPS = 4;             // movement is split into this many pieces per step, so fast balls can't skip past each other

// Cue
export const MAX_SHOT_SPEED = 40;     // cue ball speed at full power (px per step). SUBSTEPS keeps fast balls from passing through each other up to about 80
export const MAX_PULL_DISTANCE = 150; // how far (px) you drag back for a full-power shot
export const MIN_PULL_DISTANCE = 5;   // drags shorter than this cancel the shot
export const CUE_LENGTH = 300;
export const CUE_GAP = 4;             // space between the cue tip and the ball before pulling back
export const AIM_PREVIEW_LENGTH = 130; // shot preview: length of a ball's path line when it gets all of the cue ball's speed

// Debug
export const DEBUG_VECTORS = false;   // true draws each ball's velocity as a yellow line
