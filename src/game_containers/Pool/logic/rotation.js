// 3D rotation of the balls, used only to draw them rolling.
//
// Directions: x points right, y points down the screen (like the canvas), and z points up
// out of the table toward the viewer. So the top of a ball, the part you see, is +z.
//
// A ball's orientation is a 3x3 rotation matrix, stored as a flat array of 9 numbers,
// row by row. Its columns are where the ball's own x, y and z axes point right now.
// The ball's markings are placed on its own axes (render.js): the number circles are
// on its z axis, and a stripe runs around its middle with its y axis as the center line.

export const IDENTITY = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

// Matrix that rotates by `angle` radians around the unit vector `axis` ([x, y, z]),
// counterclockwise when looking down the axis toward the origin (Rodrigues' formula)
export function rotationAroundAxis ([x, y, z], angle) {
    const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
    return [
        t * x * x + c,     t * x * y - s * z, t * x * z + s * y,
        t * x * y + s * z, t * y * y + c,     t * y * z - s * x,
        t * x * z - s * y, t * y * z + s * x, t * z * z + c
    ];
}

// a times b: the rotation b followed by the rotation a
export function multiply (a, b) {
    const out = new Array(9);
    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
            out[row * 3 + col] =
                a[row * 3] * b[col] +
                a[row * 3 + 1] * b[3 + col] +
                a[row * 3 + 2] * b[6 + col];
        }
    }
    return out;
}

// Rounding errors build up after thousands of small rotations and would slowly stretch
// the ball. This straightens the columns back to unit length and right angles.
function orthonormalize (m) {
    let [ax, ay, az] = [m[0], m[3], m[6]]; // first column
    let [bx, by, bz] = [m[1], m[4], m[7]]; // second column

    const aLength = Math.hypot(ax, ay, az);
    ax /= aLength; ay /= aLength; az /= aLength;

    const along = ax * bx + ay * by + az * bz; // remove the part of b that leans toward a
    bx -= along * ax; by -= along * ay; bz -= along * az;
    const bLength = Math.hypot(bx, by, bz);
    bx /= bLength; by /= bLength; bz /= bLength;

    // The third column is at right angles to both (cross product)
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;

    return [ax, bx, cx, ay, by, cy, az, bz, cz];
}

// A random turn around the z axis, so the racked balls' numbers face up at different angles
export function randomSpin () {
    return rotationAroundAxis([0, 0, 1], Math.random() * 2 * Math.PI);
}

// Turns a ball as if it rolled along the felt (without slipping) by `displacement`, a
// Vector in px. It turns around the horizontal axis at a right angle to its path, by the
// distance divided by its radius (in radians), so the top of the ball moves forward.
export function rollBall (ball, displacement) {
    const distance = displacement.magnitude();
    if (distance === 0) return;

    const axis = [-displacement.y / distance, displacement.x / distance, 0];
    const turn = rotationAroundAxis(axis, distance / ball.radius);
    // A new array each time, so render.js can tell the ball has turned
    ball.orientation = orthonormalize(multiply(turn, ball.orientation));
}
