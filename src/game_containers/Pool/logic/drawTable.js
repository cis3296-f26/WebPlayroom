import {
    TABLE_WIDTH,
    TABLE_HEIGHT,
    TABLE_CENTER_Y,
    RAIL_WIDTH,
    CUSHION_WIDTH,
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    POCKETS,
    RACK_APEX_X,
    HEAD_STRING_X
} from '../constants';
import { CUSHIONS } from './tableGeometry';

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
    drawPocketOpenings(ctx);
    drawFelt(ctx);
    drawPocketSlopes(ctx);
    drawPockets(ctx);
    drawCushions(ctx); // on top of the holes, so the jaws frame each pocket
    drawDiamonds(ctx);
    drawSpots(ctx);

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

    // The edges are shaded, by the cushions' shadow and, at the pocket mouths, by the felt
    // starting to slope down into the hole
    const SHADOW = 14;
    const edges = [
        [0, 0, TABLE_WIDTH, SHADOW, 0, 0, 0, SHADOW],                                              // top
        [0, TABLE_HEIGHT - SHADOW, TABLE_WIDTH, SHADOW, 0, TABLE_HEIGHT, 0, TABLE_HEIGHT - SHADOW], // bottom
        [0, 0, SHADOW, TABLE_HEIGHT, 0, 0, SHADOW, 0],                                             // left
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

// Unit vector pointing from a cushion's nose toward the middle of the table. The cushion
// points go clockwise, so a quarter turn of the nose's direction points inward.
function inwardNormal (start, end) {
    const dx = end[0] - start[0], dy = end[1] - start[1];
    const length = Math.hypot(dx, dy);
    return [-dy / length, dx / length];
}

// The cushions stop short of every pocket. The gap between their jaws is the bed of the
// table carrying on up to the hole, so the whole cushion strip is first filled with the
// color of the felt at its shaded edge (the cushions are drawn over it afterwards).
function drawPocketOpenings (ctx) {
    const C = CUSHION_WIDTH;
    ctx.save();
    ctx.fillStyle = '#0b461d';
    ctx.fillRect(-C, -C, TABLE_WIDTH + C * 2, TABLE_HEIGHT + C * 2);
    ctx.restore();
}

// Close to each hole the felt darkens, as it slopes down over the edge. This also shades
// the felt's corner, which reaches a little way over the big corner holes.
function drawPocketSlopes (ctx) {
    ctx.save();
    for (const { x, y, radius } of POCKETS) {
        // Darkest just inside the hole's edge (where the felt's corner can be), fading out
        // 12px from the rim
        const slope = ctx.createRadialGradient(x, y, radius - 10, x, y, radius + 12);
        slope.addColorStop(0, 'rgba(0, 0, 0, 0.75)');
        slope.addColorStop(10 / 22, 'rgba(0, 0, 0, 0.55)'); // at the rim
        slope.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.beginPath();
        ctx.arc(x, y, radius + 12, 0, 2 * Math.PI);
        ctx.fillStyle = slope;
        ctx.fill();
    }
    ctx.restore();
}

// Each cushion (see tableGeometry.js) is darker at the wood and lighter at the "nose"
// (the edge the balls hit), with angled jaws at both ends
function drawCushions (ctx) {
    ctx.save();
    for (const points of CUSHIONS) {
        const [, noseStart, noseEnd] = points;
        const inward = inwardNormal(noseStart, noseEnd);

        const shade = ctx.createLinearGradient(
            noseStart[0] - inward[0] * CUSHION_WIDTH, noseStart[1] - inward[1] * CUSHION_WIDTH,
            noseStart[0], noseStart[1]
        );
        shade.addColorStop(0, '#08441a');
        shade.addColorStop(1, '#16803a');

        ctx.beginPath();
        points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = shade;
        ctx.fill();

        // Thin highlight along the nose and down the jaws
        ctx.beginPath();
        points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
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

// Each pocket is a dark hole cut into the rail, with a leather liner around it on the
// wood. Neither is allowed onto the felt or the cushions' strip (the cushions are drawn on
// top afterwards), so the jaws frame the hole and the playing surface stays clean.
function drawPockets (ctx) {
    const C = CUSHION_WIDTH;

    // Liner: only on the wood, outside the cushion strip
    ctx.save();
    ctx.beginPath();
    ctx.rect(-RAIL_WIDTH, -RAIL_WIDTH, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.rect(-C, -C, TABLE_WIDTH + C * 2, TABLE_HEIGHT + C * 2);
    ctx.clip('evenodd');
    for (const { x, y, radius } of POCKETS) {
        const liner = ctx.createRadialGradient(x, y, radius, x, y, radius + 6);
        liner.addColorStop(0, '#3b2a20');
        liner.addColorStop(1, '#1c130e');
        ctx.beginPath();
        ctx.arc(x, y, radius + 6, 0, 2 * Math.PI);
        ctx.fillStyle = liner;
        ctx.fill();
    }
    ctx.restore();

    // Hole: lighter at the rim, black in the middle. Kept off the felt.
    ctx.save();
    ctx.beginPath();
    ctx.rect(-RAIL_WIDTH, -RAIL_WIDTH, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.rect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
    ctx.clip('evenodd');
    for (const { x, y, radius } of POCKETS) {
        const hole = ctx.createRadialGradient(x, y, 0, x, y, radius);
        hole.addColorStop(0, '#000');
        hole.addColorStop(0.75, '#060606');
        hole.addColorStop(1, '#202020');
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = hole;
        ctx.fill();

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }
    ctx.restore();
}
