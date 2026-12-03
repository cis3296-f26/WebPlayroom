// ============================================================================
//  config.js  -  EVERYTHING you will want to tweak lives in this file.
//
//  SCREEN (1920x1080)
//     x 0..640     TOP-DOWN PANEL : top-down table, clickable items, shotgun, aim buttons, notes
//     x 640..1920  SCENE          : the dealer, the table in front of him, shotgun, animations
//     top / bottom of the left panel : dealer HP bar / your HP bar
//
//  * TEXTURES -> which image file each sprite uses (src/game_containers/Buckshot/images/). A missing file becomes a labelled placeholder.
//  * LAYOUT   -> where everything sits
//  * TIMING   -> how long animations take
//  * FONT / FONT_MONO -> the two fonts used by every piece of text
// ============================================================================

export const W = 1920;
export const H = 1080;
// The game is laid out on a fixed 1920x1080 grid, but the canvas is rendered at the resolution it is actually DISPLAYED at
// (re-measured on every resize / zoom change), clamped to this range. That keeps text and sprites sharp on 1440p / 4K screens.
export const MIN_RESOLUTION = 1;
export const MAX_RESOLUTION = 2;             // lower this (e.g. 1.5) if the game ever runs slowly on a big monitor

// ---------------------------------------------------------------- fonts
export const FONT = 'Impact, "Arial Black", sans-serif';       // headings, buttons
export const FONT_MONO = '"Courier New", monospace';           // notes, toasts, stats, tooltips

// ---------------------------------------------------------------- run / money
export const PRIZE_BASE = 70000;                              // payout for winning stage 1; doubles every stage after
export const prizeFor = (stage) => PRIZE_BASE * 2 ** (stage - 1);
export const roundForStage = (stage) => Math.min(stage, 3);   // feeds Shotgun.initializeBullets(): bigger shell counts at higher stages
export const formatMoney = (n) => '$' + n.toLocaleString('en-US');

// ---------------------------------------------------------------- textures
// Each entry:  src   = file name inside  src/game_containers/Buckshot/images/  (the extension can be .png .webp .jpg .jpeg)
//              size  = size of the labelled placeholder used when the file is missing
//              fit   = [w, h] box the image is scaled to FIT INSIDE (aspect ratio kept). This is what makes replacing art easy:
//                      drop in a picture of ANY size with the same file name and it is scaled to the same footprint.
//                      (omit `fit` and the image is shown at its own pixel size)
const item = (id, color) => [`item_${id}`, { src: `images/items/${id}.png`, size: [256, 256], color, label: id.replace('_', '\n') }];

export const TEXTURES = {
    bg_scene:       { src: 'images/bg_scene.png',       size: [1280, 1080], color: 0x1c2420, label: 'bg_scene (1280x1080)' },
    bg_topdown:     { src: 'images/bg_topdown.png',     size: [640, 1080],  color: 0x1a3a2c, label: 'bg_topdown (640x1080)' },
    bg_title:       { src: 'images/bg_title.png',       size: [1920, 1080], color: 0x0b0b10, label: 'bg_title' },
    dealer:         { src: 'images/dealer.png',         size: [400, 400],   color: 0x000000, label: 'dealer',         fit: [380, 380] },
    dealer_helmet:  { src: 'images/dealer_helmet.png',  size: [330, 210],   color: 0x6a8a6a, label: 'helmet',         fit: [270, 172] },
    shotgun:        { src: 'images/shotgun.png',        size: [560, 130],   color: 0x6b4a2b, label: 'shotgun\n(barrel points RIGHT)', fit: [560, 130] },
    shotgun_sawed:  { src: 'images/shotgun_sawed.png',  size: [400, 130],   color: 0x8b5a2b, label: 'shotgun_sawed\n(stock kept, barrel cut)',  fit: [400, 130] },
    shell_live:     { src: 'images/shell_live.png',     size: [60, 170],   color: 0xc0392b, label: 'LIVE' },
    shell_blank:    { src: 'images/shell_blank.png',    size: [60, 170],   color: 0x2e6fb0, label: 'BLANK' },
    table_hole:     { src: 'images/table_hole.png',     size: [340, 120],  color: 0x050505, label: 'hole',          fit: [340, 120] },
    icon_helmet:    { src: 'images/icon_helmet.png',    size: [96, 96],    color: 0x6a8a6a, label: 'helm' },
    icon_handcuffs: { src: 'images/icon_handcuffs.png', size: [96, 96],    color: 0xb0b0b0, label: 'cuff' },
    briefcase_closed: { src: 'images/briefcase_closed.png', size: [560, 380], color: 0x3b2a20, label: 'briefcase_closed', fit: [560, 380] },
    briefcase_open:   { src: 'images/briefcase_open.png',   size: [640, 470], color: 0x2a4a30, label: 'briefcase_open',   fit: [640, 470] },
    ...Object.fromEntries([
        item('magnifying_glass', 0x4aa3a3), item('polarizer', 0xa34aa3), item('helmet', 0x6a8a6a), item('saw', 0xa3a34a),
        item('beer', 0xc9a227), item('adrenaline', 0xd35470), item('duplicator', 0x5470d3), item('burner_phone', 0x555566),
        item('cigarettes', 0xcfcfcf), item('handcuffs', 0x999999),
    ]),
};
export const ITEM_BOX = 120;   // item images are scaled to fit inside this square (before the per-slot perspective scale below)

// ---------------------------------------------------------------- layout
// Every item slot exists in BOTH views: `scene` (right, perspective) and `top` (left, top-down).
// Item i of a side always uses slot i of that side (row by row).
const grid = ({ x0, y0, dx, dy, cols, rows, scale }) => {
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: x0 + c * dx, y: y0 + r * dy, scale });
    return out;
};
// Rows that get closer to the camera spread wider and grow: [{ y, scale, dx }, ...] centred on cx.
const perspective = ({ cx, cols, rows }) => rows.flatMap((r) =>
    Array.from({ length: cols }, (_, c) => ({ x: cx + (c - (cols - 1) / 2) * r.dx, y: r.y, scale: r.scale })));
const slots = (scene, top) => {
    const a = perspective(scene), b = grid(top);
    return a.map((s, i) => ({ scene: s, top: b[i] }));
};

export const LAYOUT = {
    scene: {
        x: 640, w: 1280,                       // the scene region (right 2/3 of the screen)
        dealer:       { x: 1280, y: 300 },     // the dealer icon is centred here
        dealerHelmet: { x: 1280, y: 128 },     // helmet image centre (absolute)
        tableEdgeY:   528,                     // the dealer is cut off here so he appears to sit BEHIND the table
        hole:         { x: 1280, y: 700 },     // new items rise out of here
        shells:       { x: 1280, y: 690, spacing: 96 },
        reveal:       { x: 1280, y: 400 },     // magnifying glass / burner phone result
        dealerHit:    { x: 1090, y: 110, w: 380, h: 380 },   // click here to shoot the dealer while aiming
        log:          { x: 668, y: 34, lines: 5, size: 28 }, // the "what just happened" feed (top-left of the scene)
    },

    // Far (dealer) rows are small and close together, near (your) rows are big and spread wide, like a table seen from your seat.
    slots: {
        player: slots({ cx: 1280, cols: 4, rows: [{ y: 850, scale: 0.95, dx: 240 }, { y: 975, scale: 1.15, dx: 285 }] },
                      { x0: 110, y0: 655, dx: 140, dy: 120, cols: 4, rows: 2, scale: 0.9 }),
        dealer: slots({ cx: 1280, cols: 4, rows: [{ y: 580, scale: 0.55, dx: 120 }, { y: 634, scale: 0.66, dx: 150 }] },
                      { x0: 110, y0: 185, dx: 140, dy: 120, cols: 4, rows: 2, scale: 0.9 }),
    },

    // The shotgun. `table` = resting pose. A pose is { x, y, rot (radians, 0 = barrel pointing right), scale }.
    // `self` = pointing at the holder, `other` = pointing at the other person.
    gun: {
        table: { x: 1280, y: 752, rot: 0, scale: 1 },
        player: { other: { x: 1280, y: 800, rot: -Math.PI / 2, scale: 1.0 }, self: { x: 1280, y: 790, rot: Math.PI / 2, scale: 1.45 } },
        dealer: { other: { x: 1280, y: 560, rot: Math.PI / 2, scale: 1.3 },  self: { x: 1280, y: 470, rot: -Math.PI / 2, scale: 0.9 } },
    },

    top: {
        x: 0, w: 640,
        gun:     { x: 320, y: 450, scale: 0.62 },       // top-down shotgun (click to pick up)
        header:  { x: 320, y: 112 },                    // "YOUR TURN" / prompts
        aim:     { y: 522, xs: [110, 320, 530], w: 196 },   // SHOOT DEALER / SHOOT SELF / PUT DOWN
        notes:   { x: 20, y: 852, w: 600, h: 148, size: 20 },   // the player's own notes box (a real <textarea>, see BuckshotContainer.jsx)
    },

    // HP bars live in the top and bottom strips of the LEFT panel only.
    hud: {
        cx: 320, width: 540, height: 30, gap: 6,
        dealerY: 58, playerY: 1022,
        dealerColor: 0xd9433a, playerColor: 0x3ddc84, emptyColor: 0x24282a,
    },

    // The winning briefcase slides up onto the table. `latches` = the two clickable latches, as offsets from the case centre
    // (matching the latches painted on briefcase_closed.png; change these if you swap in your own case art).
    briefcase: {
        x: 1280, y: 700, offscreenY: 1380,
        latches: [{ x: -145, y: 33 }, { x: 145, y: 33 }],
        prompt: { x: 0, y: 270 },              // "UNLOCK THE LATCHES" text, relative to the case
        prize:  { x: 0, y: -300 },             // the winnings text that counts up, relative to the case
    },
};

// ---------------------------------------------------------------- timing (ms)
export const TIMING = {
    dealerThink: 650,        // pause before each dealer action
    itemLift: 170,           // an item lifts off the table when used...
    itemCarry: 430,          // ...then flies away (towards you / towards the dealer)
    dealStagger: 110,        // gap between items rising out of the hole
    dealMove: 380,
    revealHold: 1350,        // how long a magnifying-glass / burner-phone result stays on screen
    toast: 1300,
    hpShake: 380,
    beat: 180,               // short pause after small events (helmet on, handcuffed)
    gunRaise: 420,           // picking the shotgun up
    gunAim: 200,             // swinging it between "at them" and "at myself"
    gunReturn: 380,          // putting it back on the table
    shellsHold: 1250,        // how long the freshly loaded shells stay on screen
    caseEnter: 800,          // briefcase slides onto the table
    caseExit: 700,
};
