import {
    TABLE_WIDTH,
    TABLE_HEIGHT,
    TABLE_CENTER_Y,
    RAIL_WIDTH,
    CUSHION_WIDTH,
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    POCKETS,
    POCKET_RADIUS,
    RACK_APEX_X,
    HEAD_STRING_X
} from '../constants';

// The table never changes, so it's drawn once onto a hidden canvas (the "table layer")
// and copied onto the real canvas every frame. That's much cheaper than redrawing all
// the gradients and wood grain 60 times a second.

const RAIL_CORNER_RADIUS = 18;
const WOOD_WIDTH = RAIL_WIDTH - CUSHION_WIDTH; // the wooden part of the rail, outside the cushion
const DIAMOND_INSET = CUSHION_WIDTH + WOOD_WIDTH / 2; // felt edge to the middle of the wood

let tableLayer = null;

// Copies the finished table (rails, cushions, felt, pockets) onto the canvas
export function drawTable (ctx) {
    if (!tableLayer) tableLayer = renderTableLayer();
    ctx.drawImage(tableLayer, 0, 0);
}

function renderTableLayer () {
    const layer = document.createElement('canvas');
    layer.width = CANVAS_WIDTH;
    layer.height = CANVAS_HEIGHT;
    const ctx = layer.getContext('2d');

    drawRails(ctx);

    ctx.translate(RAIL_WIDTH, RAIL_WIDTH); // from here on, (0, 0) is the felt's top-left corner
    drawFelt(ctx);
    drawCushions(ctx);
    drawDiamonds(ctx);
    drawSpots(ctx);
    drawPockets(ctx);

    return layer;
}

// Same numbers every time, so the wood grain looks the same on every page load
function seededRandom (seed) {
    let state = seed;
    return () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };
}

// ---------- Rails ----------

function drawRails (ctx) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, RAIL_CORNER_RADIUS);
    const wood = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    wood.addColorStop(0, '#83532d');
    wood.addColorStop(0.5, '#64391b');
    wood.addColorStop(1, '#4b2a13');
    ctx.fillStyle = wood;
    ctx.fill();
    ctx.clip(); // keep the grain inside the rounded corners

    // Grain runs along each rail: sideways on the long rails, up and down on the short ones
    const rand = seededRandom(7);
    drawGrainBand(ctx, 0, 0, CANVAS_WIDTH, WOOD_WIDTH, true, rand);                                // top
    drawGrainBand(ctx, 0, CANVAS_HEIGHT - WOOD_WIDTH, CANVAS_WIDTH, WOOD_WIDTH, true, rand);       // bottom
    drawGrainBand(ctx, 0, WOOD_WIDTH, WOOD_WIDTH, CANVAS_HEIGHT - WOOD_WIDTH * 2, false, rand);    // left
    drawGrainBand(ctx, CANVAS_WIDTH - WOOD_WIDTH, WOOD_WIDTH, WOOD_WIDTH, CANVAS_HEIGHT - WOOD_WIDTH * 2, false, rand); // right
    ctx.restore();

    // Bevel: a light line around the outside edge...
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(1.5, 1.5, CANVAS_WIDTH - 3, CANVAS_HEIGHT - 3, RAIL_CORNER_RADIUS - 1.5);
    ctx.strokeStyle = 'rgba(255, 228, 190, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // ...and a dark line where the wood meets the cushion
    ctx.beginPath();
    ctx.rect(WOOD_WIDTH - 1, WOOD_WIDTH - 1, CANVAS_WIDTH - WOOD_WIDTH * 2 + 2, CANVAS_HEIGHT - WOOD_WIDTH * 2 + 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
}

// Thin wavy lines, some darker and some lighter than the wood, clipped to one rail
function drawGrainBand (ctx, x, y, width, height, horizontal, rand) {
    const length = horizontal ? width : height;
    const across = horizontal ? height : width;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();

    for (let i = 0; i < across * 0.6; i++) {
        const offset = rand() * across;
        const wave = 0.5 + rand() * 1.5;
        const stretch = 0.005 + rand() * 0.02;
        const phase = rand() * Math.PI * 2;

        ctx.beginPath();
        for (let t = 0; t <= length; t += 8) {
            const d = offset + Math.sin(t * stretch + phase) * wave;
            const px = horizontal ? x + t : x + d;
            const py = horizontal ? y + d : y + t;
            if (t === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = rand() < 0.6 ? 'rgba(30, 12, 0, 0.18)' : 'rgba(255, 215, 170, 0.08)';
        ctx.lineWidth = 0.5 + rand();
        ctx.stroke();
    }
    ctx.restore();
}

// ---------- Felt and cushions (felt coordinates from here down) ----------

function drawFelt (ctx) {
    ctx.save();

    // Brighter in the middle, like a lamp hanging over the table
    const light = ctx.createRadialGradient(
        TABLE_WIDTH / 2, TABLE_HEIGHT / 2, 0,
        TABLE_WIDTH / 2, TABLE_HEIGHT / 2, TABLE_WIDTH * 0.6
    );
    light.addColorStop(0, '#22924a');
    light.addColorStop(1, '#0f6328');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

    // The cushions cast a soft shadow onto the felt along every edge
    const SHADOW = 14;
    const edges = [
        [0, 0, TABLE_WIDTH, SHADOW, 0, 0, 0, SHADOW],                                            // top
        [0, TABLE_HEIGHT - SHADOW, TABLE_WIDTH, SHADOW, 0, TABLE_HEIGHT, 0, TABLE_HEIGHT - SHADOW], // bottom
        [0, 0, SHADOW, TABLE_HEIGHT, 0, 0, SHADOW, 0],                                           // left
        [TABLE_WIDTH - SHADOW, 0, SHADOW, TABLE_HEIGHT, TABLE_WIDTH, 0, TABLE_WIDTH - SHADOW, 0]    // right
    ];
    for (const [x, y, w, h, x0, y0, x1, y1] of edges) {
        const shade = ctx.createLinearGradient(x0, y0, x1, y1);
        shade.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
        shade.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
}

// Each cushion is a strip with angled ends, darker at the wood and lighter at the
// "nose" (the edge the balls hit)
function drawCushions (ctx) {
    const C = CUSHION_WIDTH, W = TABLE_WIDTH, H = TABLE_HEIGHT;
    const cushions = [
        { points: [[-C, -C], [W + C, -C], [W, 0], [0, 0]], from: [0, -C], to: [0, 0] },     // top
        { points: [[0, H], [W, H], [W + C, H + C], [-C, H + C]], from: [0, H + C], to: [0, H] }, // bottom
        { points: [[-C, -C], [0, 0], [0, H], [-C, H + C]], from: [-C, 0], to: [0, 0] },     // left
        { points: [[W, 0], [W + C, -C], [W + C, H + C], [W, H]], from: [W + C, 0], to: [W, 0] } // right
    ];

    ctx.save();
    for (const { points, from, to } of cushions) {
        const shade = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
        shade.addColorStop(0, '#08441a');
        shade.addColorStop(1, '#16803a');
        ctx.beginPath();
        points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = shade;
        ctx.fill();
    }

    // Thin highlight along the nose of every cushion
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-0.5, -0.5, W + 1, H + 1);
    ctx.restore();
}

// ---------- Markings ----------

// Diamond sights inlaid in the wood: 3 between pockets on each long rail, 3 on each short rail
function drawDiamonds (ctx) {
    ctx.save();
    ctx.fillStyle = '#f1e6c8';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 0.75;

    for (let i = 1; i < 8; i++) {
        if (i === 4) continue; // that's where the side pocket is
        const x = (TABLE_WIDTH * i) / 8;
        drawDiamond(ctx, x, -DIAMOND_INSET, false);
        drawDiamond(ctx, x, TABLE_HEIGHT + DIAMOND_INSET, false);
    }
    for (let i = 1; i < 4; i++) {
        const y = (TABLE_HEIGHT * i) / 4;
        drawDiamond(ctx, -DIAMOND_INSET, y, true);
        drawDiamond(ctx, TABLE_WIDTH + DIAMOND_INSET, y, true);
    }
    ctx.restore();
}

// A small rhombus, long side across the rail
function drawDiamond (ctx, x, y, sideRail) {
    const along = 3.5, across = 6;
    const dx = sideRail ? across : along;
    const dy = sideRail ? along : across;
    ctx.beginPath();
    ctx.moveTo(x, y - dy);
    ctx.lineTo(x + dx, y);
    ctx.lineTo(x, y + dy);
    ctx.lineTo(x - dx, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

// Small dots on the head spot and the foot spot (where the rack's front ball goes)
function drawSpots (ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (const x of [HEAD_STRING_X, RACK_APEX_X]) {
        ctx.beginPath();
        ctx.arc(x, TABLE_CENTER_Y, 2.5, 0, 2 * Math.PI);
        ctx.fill();
    }
    ctx.restore();
}

// ---------- Pockets ----------

// Each pocket is a dark hole with a leather liner around it, cut through the cushion
// and into the wood
function drawPockets (ctx) {
    ctx.save();
    for (const { x, y } of POCKETS) {
        // Leather liner
        const liner = ctx.createRadialGradient(x, y, POCKET_RADIUS, x, y, POCKET_RADIUS + 7);
        liner.addColorStop(0, '#3b2a20');
        liner.addColorStop(1, '#1c130e');
        ctx.beginPath();
        ctx.arc(x, y, POCKET_RADIUS + 7, 0, 2 * Math.PI);
        ctx.fillStyle = liner;
        ctx.fill();

        // The hole: lighter at the rim, black in the middle
        const hole = ctx.createRadialGradient(x, y, 0, x, y, POCKET_RADIUS);
        hole.addColorStop(0, '#000');
        hole.addColorStop(0.7, '#050505');
        hole.addColorStop(1, '#1d1d1d');
        ctx.beginPath();
        ctx.arc(x, y, POCKET_RADIUS, 0, 2 * Math.PI);
        ctx.fillStyle = hole;
        ctx.fill();

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }
    ctx.restore();
}
