// Draws a ball as a shaded 3D sphere, turned the way rotation.js says it has rolled.
//
// The ball's colors (stripe, number circles, the cue ball's dots) are worked out one pixel
// at a time: for each pixel, find the point on the sphere under it, turn that point back
// into the ball's own directions, and see which marking it lands in. The number itself is
// text, drawn on top and tilted to lie flat on the ball.
//
// Each ball is drawn into its own small hidden canvas (a "sprite") at SCALE times the size,
// then shrunk onto the table, which smooths its edges. A ball that hasn't turned since the
// last frame reuses its sprite.

const SCALE = 3;

// The markings, in the ball's own directions (see rotation.js)
const NUMBER_CIRCLE = 0.86; // a point is in a number circle if its z is past this (about 31° from the center)
const STRIPE_HALF_WIDTH = 0.5; // a point is on the stripe if its y is within this of the middle (±30°)
const CUE_DOT = 0.985;      // size of the small red dots on the cue ball, so you can see it roll

const CUE_COLOR = [246, 242, 230]; // ivory
const WHITE = [250, 248, 240];
const CUE_DOT_COLOR = [200, 40, 40];

// Light from the upper left, a little toward the viewer
const LIGHT = normalize([-0.45, -0.55, 0.7]);
const HALFWAY = normalize([LIGHT[0], LIGHT[1], LIGHT[2] + 1]); // between the light and the viewer, for the shine
const AMBIENT = 0.38;   // how bright the side facing away from the light still is
const SHINE = 0.55;     // how strong the white highlight is
const SHININESS = 60;   // higher = smaller, sharper highlight

const sprites = new WeakMap(); // ball -> { canvas, orientation it was drawn with }

function normalize ([x, y, z]) {
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
}

// '#f4c20d' -> [244, 194, 13]
function hexToRgb (hex) {
    const value = parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

// Draws `ball` with its center at its position. The context should already be in table
// coordinates (render.js shifts it past the rails).
export function drawBall (ctx, ball) {
    const sprite = getSprite(ball);
    const r = ball.radius;
    ctx.drawImage(sprite, ball.pos.x - r, ball.pos.y - r, r * 2, r * 2);
    if (ball.type !== 'cue') drawNumbers(ctx, ball);
}

function getSprite (ball) {
    let entry = sprites.get(ball);
    if (!entry) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = ball.radius * 2 * SCALE;
        entry = { canvas, orientation: null };
        sprites.set(ball, entry);
    }
    if (entry.orientation !== ball.orientation) { // the ball has turned (or is new)
        paintSphere(entry.canvas, ball);
        entry.orientation = ball.orientation;
    }
    return entry.canvas;
}

function paintSphere (canvas, ball) {
    const size = canvas.width;
    const half = size / 2;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    const pixels = image.data;
    const m = ball.orientation;
    const color = ball.type === 'cue' ? CUE_COLOR : hexToRgb(ball.color);

    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            // This pixel's position on the ball's outline circle, from -1 to 1
            const sx = (px + 0.5 - half) / half;
            const sy = (py + 0.5 - half) / half;
            const fromCenter = Math.sqrt(sx * sx + sy * sy);

            // Edge pixels are partly see-through, for a smooth outline
            const coverage = Math.min(Math.max((1 - fromCenter) * half + 0.5, 0), 1);
            if (coverage === 0) continue;

            // The point on the sphere under this pixel (also the direction the surface faces there)
            const nx = sx, ny = sy;
            const nz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));

            // The same point in the ball's own directions: multiply by the turned-back
            // rotation (the transpose of the orientation matrix). The markings only depend
            // on the ball's y and z, so x isn't needed.
            const by = m[1] * nx + m[4] * ny + m[7] * nz;
            const bz = m[2] * nx + m[5] * ny + m[8] * nz;

            let base = color;
            if (ball.type === 'cue') {
                if (Math.abs(bz) > CUE_DOT) base = CUE_DOT_COLOR;
            } else if (Math.abs(bz) > NUMBER_CIRCLE) {
                base = WHITE;
            } else if (ball.type === 'stripe' && Math.abs(by) > STRIPE_HALF_WIDTH) {
                base = WHITE; // the white caps above and below the stripe
            }

            // Lighting: dimmer where the surface turns away from the light, plus a shine
            const facing = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
            const brightness = AMBIENT + (1 - AMBIENT) * facing;
            const halfway = Math.max(0, nx * HALFWAY[0] + ny * HALFWAY[1] + nz * HALFWAY[2]);
            const shine = SHINE * Math.pow(halfway, SHININESS) * 255;

            const i = (py * size + px) * 4;
            pixels[i] = Math.min(255, base[0] * brightness + shine);
            pixels[i + 1] = Math.min(255, base[1] * brightness + shine);
            pixels[i + 2] = Math.min(255, base[2] * brightness + shine);
            pixels[i + 3] = 255 * coverage;
        }
    }
    ctx.putImageData(image, 0, 0);
}

// Each object ball has its number on both sides, in the middle of each number circle.
// The text is drawn flat on the ball: squashed and turned the same way the circle is.
function drawNumbers (ctx, ball) {
    const m = ball.orientation;
    const r = ball.radius;
    const { x, y } = ball.pos;

    for (const side of [1, -1]) {
        // Where this circle's center points, as seen from above (+z is toward the viewer)
        const facing = side * m[8];
        if (facing < 0.2) continue; // on the far side of the ball, or nearly edge-on

        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.clip(); // keep the text on the ball

        // Fade the number out as it turns toward the edge
        ctx.globalAlpha = Math.min(1, (facing - 0.2) / 0.3);

        // Move to the circle's center, then line the text up with the ball's own x and y
        // axes as they look from above. On the far side x is reversed, so the number isn't
        // shown mirrored.
        ctx.translate(x + r * side * m[2], y + r * side * m[5]);
        ctx.transform(side * m[0], side * m[3], m[1], m[4], 0, 0);

        ctx.fillStyle = '#111';
        ctx.font = `bold ${ball.number >= 10 ? 7 : 8}px sans-serif`; // two digits need a smaller font
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(ball.number), 0, 0.5);
        ctx.restore();
    }
}
