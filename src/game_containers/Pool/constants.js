/* 8-Ball Pool constants. All distances are in canvas pixels. */

// Table
export const TABLE_WIDTH = 1000;
export const TABLE_HEIGHT = 500;
export const TABLE_CENTER_Y = TABLE_HEIGHT / 2;    // 250
export const HEAD_STRING_X = TABLE_WIDTH * 0.25;  // on the break, the cue ball must be placed at or behind (left of) this line
export const CUE_START_X = HEAD_STRING_X;         // the cue ball starts on the head string
export const RACK_APEX_X = TABLE_WIDTH * 0.75;    // the "foot spot," where the 1 ball goes

// Balls
export const BALL_RADIUS = 10;

// Pockets: four corners plus the middle of each long side
export const POCKET_RADIUS = 20; // a ball whose center gets this close to a pocket's center drops in
export const POCKETS = [
  { x: 0, y: 0 },                          // top left
  { x: TABLE_WIDTH / 2, y: 0 },            // top middle
  { x: TABLE_WIDTH, y: 0 },                // top right
  { x: 0, y: TABLE_HEIGHT },               // bottom left
  { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT }, // bottom middle
  { x: TABLE_WIDTH, y: TABLE_HEIGHT },     // bottom right
];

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

// Debug
export const DEBUG_VECTORS = false;   // true draws each ball's velocity as a yellow line
