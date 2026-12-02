// ============================================================================
//  config.js  -  EVERYTHING you will want to tweak lives in this file.
//
//  SCREEN (1920x1080)
//     x 0..640     TOP-DOWN PANEL : top-down table, clickable items, shotgun, aim buttons, notes
//     x 640..1920  SCENE          : the dealer, the table in front of him, hands, shotgun, animations
//     top / bottom strips         : dealer HP bar / your HP bar
//
//  * TEXTURES -> which PNG each sprite uses (public/buckshot/images/). A missing file becomes a labelled placeholder.
//  * LAYOUT   -> where everything sits
//  * TIMING   -> how long animations take
//  * FONT / FONT_MONO -> the two fonts used by every piece of text
// ============================================================================

export const W = 1920;
export const H = 1080;
export const RESOLUTION = 1;                 // 1 = fastest. 2 = sharper on HiDPI screens but ~4x the pixels.
export const ASSET_ROOT = '/buckshot';       // served from  public/buckshot/

// ---------------------------------------------------------------- fonts
export const FONT = 'Impact, "Arial Black", sans-serif';       // headings, buttons
export const FONT_MONO = '"Courier New", monospace';           // notes, toasts, stats, tooltips

// ---------------------------------------------------------------- run / money
export const PRIZE_BASE = 70000;                              // payout for winning stage 1; doubles every stage after
export const prizeFor = (stage) => PRIZE_BASE * 2 ** (stage - 1);
export const roundForStage = (stage) => Math.min(stage, 3);   // feeds Shotgun.initializeBullets(): bigger shell counts at higher stages
export const formatMoney = (n) => '$' + n.toLocaleString('en-US');

// ---------------------------------------------------------------- textures
// size = placeholder size (used only if the PNG is missing). Real PNGs can be any size and are used as-is,
// except items which are scaled to fit ITEM_BOX.
const item = (id, color) => [`item_${id}`, { src: `images/items/${id}.png`, size: [256, 256], color, label: id.replace('_', '\n') }];

export const TEXTURES = {
    bg_scene:       { src: 'images/bg_scene.png',       size: [1280, 1080], color: 0x1c2420, label: 'bg_scene (1280x1080)' },
    bg_topdown:     { src: 'images/bg_topdown.png',     size: [640, 1080],  color: 0x1a3a2c, label: 'bg_topdown (640x1080)' },
    bg_title:       { src: 'images/bg_title.png',       size: [1920, 1080], color: 0x0b0b10, label: 'bg_title' },
    dealer:         { src: 'images/dealer.png',         size: [500, 580],   color: 0x4a4a5a, label: 'dealer' },
    dealer_helmet:  { src: 'images/dealer_helmet.png',  size: [330, 210],   color: 0x6a8a6a, label: 'helmet' },
    shotgun:        { src: 'images/shotgun.png',        size: [560, 130],   color: 0x6b4a2b, label: 'shotgun (barrel points RIGHT)' },
    shotgun_sawed:  { src: 'images/shotgun_sawed.png',  size: [430, 130],   color: 0x8b5a2b, label: 'shotgun_sawed' },
    hand_open:        { src: 'images/hand_open.png',        size: [240, 460], color: 0xd9b38c, label: 'hand_open\n(fingers point UP)' },
    hand_grab:        { src: 'images/hand_grab.png',        size: [240, 460], color: 0xc99a70, label: 'hand_grab' },
    dealer_hand_open: { src: 'images/dealer_hand_open.png', size: [240, 460], color: 0x9aa0b4, label: 'dealer_hand_open\n(fingers point DOWN)' },
    dealer_hand_grab: { src: 'images/dealer_hand_grab.png', size: [240, 460], color: 0x8a90a4, label: 'dealer_hand_grab' },
    shell_live:     { src: 'images/shell_live.png',     size: [60, 170],   color: 0xc0392b, label: 'LIVE' },
    shell_blank:    { src: 'images/shell_blank.png',    size: [60, 170],   color: 0x2e6fb0, label: 'BLANK' },
    table_hole:     { src: 'images/table_hole.png',     size: [340, 120],  color: 0x050505, label: 'hole' },
    icon_helmet:    { src: 'images/icon_helmet.png',    size: [96, 96],    color: 0x6a8a6a, label: 'helm' },
    icon_handcuffs: { src: 'images/icon_handcuffs.png', size: [96, 96],    color: 0xb0b0b0, label: 'cuff' },
    briefcase_closed: { src: 'images/briefcase_closed.png', size: [560, 380], color: 0x3b2a20, label: 'briefcase_closed' },
    briefcase_open:   { src: 'images/briefcase_open.png',   size: [640, 470], color: 0x2a4a30, label: 'briefcase_open' },
    shackle_closed: { src: 'images/shackle_closed.png', size: [160, 160],  color: 0x777777, label: 'shackle\nclosed' },
    shackle_open:   { src: 'images/shackle_open.png',   size: [160, 160],  color: 0x44aa66, label: 'shackle\nopen' },
    ...Object.fromEntries([
        item('magnifying_glass', 0x4aa3a3), item('polarizer', 0xa34aa3), item('helmet', 0x6a8a6a), item('saw', 0xa3a34a),
        item('beer', 0xc9a227), item('adrenaline', 0xd35470), item('duplicator', 0x5470d3), item('burner_phone', 0x555566),
        item('cigarettes', 0xcfcfcf), item('handcuffs', 0x999999),
    ]),
};
export const ITEM_BOX = 120;   // item textures are scaled to fit inside this square (before the per-slot scale below)

// ---------------------------------------------------------------- layout
// A slot exists in BOTH views: `scene` (right, big) and `top` (left, top-down). Item i of a side always uses slot i of that side.
const grid = ({ x0, y0, dx, dy, cols, rows, scale }) => {
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: x0 + c * dx, y: y0 + r * dy, scale });
    return out;
};
const slots = (scene, top) => {
    const a = grid(scene), b = grid(top);
    return a.map((s, i) => ({ scene: s, top: b[i] }));
};

export const LAYOUT = {
    scene: {
        x: 640, w: 1280,                       // the scene region
        dealer:       { x: 1280, y: 290 },
        dealerHelmet: { x: 1280, y: 98 },     // helmet sprite position (absolute)
        hole:         { x: 1280, y: 690 },     // new items rise out of here
        shells:       { x: 1280, y: 660, spacing: 96 },
        reveal:       { x: 1280, y: 400 },     // magnifying glass / burner phone result
        dealerHit:    { x: 1030, y: 60, w: 500, h: 540 },   // click here to shoot the dealer while aiming
    },

    slots: {
        player: slots({ x0: 965,  y0: 868, dx: 210, dy: 98, cols: 4, rows: 2, scale: 0.95 },
                      { x0: 110,  y0: 655, dx: 140, dy: 120, cols: 4, rows: 2, scale: 0.9 }),
        dealer: slots({ x0: 1025, y0: 615, dx: 170, dy: 56,  cols: 4, rows: 2, scale: 0.8 },
                      { x0: 110,  y0: 185, dx: 140, dy: 120, cols: 4, rows: 2, scale: 0.9 }),
    },

    // Hands slide in from off-screen. `grip` = the point (relative to the hand image centre, at scale 1) that holds the item.
    handScale: 0.8,
    hands: {
        player: { rest: { x: 1500, y: 1330 }, grip: { x: 0, y: -65 }, carryTo: { x: 1280, y: 1450, scale: 1.7 } },    // carried "towards you"
        dealer: { rest: { x: 1280, y: -380 }, grip: { x: 0, y: 65 },  carryTo: { x: 1280, y: -420, scale: 0.55 } },   // carried away up
    },

    // The shotgun. `table` = resting pose. A pose is { x, y, rot (radians, 0 = barrel pointing right), scale }.
    // `at: 'other'` = pointing at the other person, `'self'` = pointing at the holder. handOffset = where the hand sits relative to the gun.
    gun: {
        table: { x: 1280, y: 768, rot: 0, scale: 1 },
        player: { other: { x: 1280, y: 850, rot: -Math.PI / 2, scale: 1.0 }, self: { x: 1280, y: 790, rot: Math.PI / 2, scale: 1.45 }, handOffset: { x: 0, y: 150 } },
        dealer: { other: { x: 1280, y: 560, rot: Math.PI / 2, scale: 1.3 },  self: { x: 1280, y: 470, rot: -Math.PI / 2, scale: 0.9 }, handOffset: { x: 0, y: -150 } },
    },

    top: {
        x: 0, w: 640,
        gun:     { x: 320, y: 450, scale: 0.62 },       // top-down shotgun (click to pick up)
        header:  { x: 320, y: 100 },                    // "YOUR TURN" / prompts
        aim:     { y: 522, xs: [110, 320, 530], w: 196 },   // SHOOT DEALER / SHOOT SELF / PUT DOWN
        notes:   { x: 20, y: 852, w: 600, h: 148, lines: 5, size: 20 },
    },

    hud: {                                              // HP bars
        cx: 960, width: 1100, height: 32, gap: 8,
        dealerY: 38, playerY: 1042,
        dealerColor: 0xd9433a, playerColor: 0x3ddc84, emptyColor: 0x24282a,
    },

    briefcase: { x: 1280, y: 700, raisedY: -460 },
    shackles:  [{ x: 1030, y: 975 }, { x: 1530, y: 975 }],   // click both to unlock the case
};

// ---------------------------------------------------------------- timing (ms)
export const TIMING = {
    dealerThink: 800,        // pause before each dealer action
    handReach: 420,
    handGrab: 140,
    handCarry: 520,
    dealStagger: 140,
    dealMove: 460,
    revealHold: 1700,
    toast: 1700,
    hpShake: 450,
    beat: 280,
    gunRaise: 520,
    gunAim: 260,
    gunReturn: 450,
    shellsHold: 1500,
    briefcaseLower: 900,
    briefcaseRaise: 800,
};
