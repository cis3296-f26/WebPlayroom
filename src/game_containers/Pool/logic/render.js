import {
    TABLE_HEIGHT,
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    RAIL_WIDTH,
    CUE_LENGTH,
    CUE_GAP,
    MAX_PULL_DISTANCE,
    DEBUG_VECTORS,
    AIM_PREVIEW_LENGTH,
    HEAD_STRING_X
} from "../constants";
import { drawTable } from "./drawTable";
import { drawBall } from "./drawBall";
import { predictShot } from "./aim";

function drawVector(pos, vec, color, ctx, scale = 1) {
    const end = pos.add(vec.multiply(scale))

    ctx.beginPath();
    ctx.moveTo(pos.x , pos.y)
    ctx.lineTo(end.x, end.y)
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
}

const PREVIEW_COLOR = 'rgba(255, 255, 255, 0.85)';
const FOUL_COLOR = '#ff5252';

// Shot preview lines (see aim.js), drawn under the balls:
//   - the cue ball's path, from its edge to where it hits something (bouncing once at most)
//   - from the ball it hits: a solid line where that ball will go
//   - from the contact point: a dashed line where the cue ball goes after the hit
// Each line's length shows how much of the cue ball's speed that ball gets.
function drawShotLines (ctx, cueBall, prediction) {
    const { path, hit } = prediction;
    const first = path[1].subtract(path[0]).normalize();
    const start = path[0].add(first.multiply(cueBall.radius));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PREVIEW_COLOR;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (const point of path.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.stroke();

    if (hit) {
        const ballLine = hit.ballVelocity.multiply(AIM_PREVIEW_LENGTH);
        if (ballLine.magnitude() > 3) {
            const from = hit.ball.pos.add(ballLine.normalize().multiply(hit.ball.radius));
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(from.x + ballLine.x, from.y + ballLine.y);
            ctx.stroke();
        }

        const cueLine = hit.cueVelocity.multiply(AIM_PREVIEW_LENGTH);
        if (cueLine.magnitude() > 3) {
            ctx.setLineDash([5, 5]);
            ctx.lineWidth = 1.5;
            ctx.globalAlpha = 0.75;
            ctx.beginPath();
            ctx.moveTo(hit.ghost.x, hit.ghost.y);
            ctx.lineTo(hit.ghost.x + cueLine.x, hit.ghost.y + cueLine.y);
            ctx.stroke();
        }
    }
    ctx.restore();
}

// An outline of the cue ball where the shot ends: touching the ball it will hit, or at
// the edge of a pocket it will drop into. Red means a foul: hitting a ball you aren't
// allowed to hit first, or scratching.
function drawGhostBall (ctx, cueBall, prediction, isLegalTarget) {
    const { path, hit, intoPocket } = prediction;
    let pos, foul;
    if (hit) {
        pos = hit.ghost;
        foul = !isLegalTarget(hit.ball.number);
    } else if (intoPocket) {
        pos = path[path.length - 1];
        foul = true;
    } else {
        return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, cueBall.radius, 0, 2 * Math.PI);
    ctx.fillStyle = foul ? 'rgba(255, 82, 82, 0.2)' : 'rgba(255, 255, 255, 0.18)';
    ctx.fill();
    ctx.strokeStyle = foul ? FOUL_COLOR : PREVIEW_COLOR;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (foul) { // a small X in the middle
        const s = cueBall.radius * 0.4;
        ctx.beginPath();
        ctx.moveTo(pos.x - s, pos.y - s);
        ctx.lineTo(pos.x + s, pos.y + s);
        ctx.moveTo(pos.x + s, pos.y - s);
        ctx.lineTo(pos.x - s, pos.y + s);
        ctx.stroke();
    }
    ctx.restore();
}

// The stick sits behind the cue ball, pointing along the aim, and slides back as you pull
function drawCueStick (ctx, cueBall, cue) {
    const back = cue.direction.multiply(-1);
    const tip = cueBall.pos.add(back.multiply(cueBall.radius + CUE_GAP + cue.pull));
    const tipEnd = tip.add(back.multiply(8));
    const butt = tip.add(back.multiply(CUE_LENGTH));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;

    ctx.beginPath(); // wooden shaft
    ctx.moveTo(tipEnd.x, tipEnd.y);
    ctx.lineTo(butt.x, butt.y);
    ctx.strokeStyle = '#c8a165';
    ctx.stroke();

    ctx.beginPath(); // chalked tip
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tipEnd.x, tipEnd.y);
    ctx.strokeStyle = '#4f86c6';
    ctx.stroke();
    ctx.restore();
}

// Shows shot strength while the player is dragging back
function drawPowerBar (ctx, cue) {
    if (!cue.dragging) return;

    const power = cue.pull / MAX_PULL_DISTANCE; // 0 to 1
    const x = 20, y = TABLE_HEIGHT - 32, width = 150, height = 12;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = power < 0.5 ? '#4caf50' : power < 0.8 ? '#ffc107' : '#f44336';
    ctx.fillRect(x, y, width * power, height);
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width, height);
    ctx.restore();
}

// Soft shadow under a ball, a little down and to the right (light comes from above)
function drawBallShadow (ctx, ball) {
    ctx.beginPath();
    ctx.ellipse(ball.pos.x + 2.5, ball.pos.y + 3.5, ball.radius * 1.05, ball.radius * 0.95, 0, 0, 2 * Math.PI);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fill();
}

// Faint dashed line marking the head string: on the break, the cue ball goes behind it
function drawHeadString (ctx) {
    ctx.save();
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(HEAD_STRING_X, 0);
    ctx.lineTo(HEAD_STRING_X, TABLE_HEIGHT);
    ctx.stroke();
    ctx.restore();
}

// Glowing ring around the cue ball during ball in hand
function drawBallInHandRing (ctx, pos, radius, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius + 5, 0, 2 * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color; // the shadow makes the ring glow
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();
}

// See-through cue ball with a red ring, shown where the player is trying to place the
// cue ball when that spot isn't allowed
function drawGhostCueBall (ctx, pos, radius) {
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.restore();
    drawBallInHandRing(ctx, pos, radius, '#ff5252');
}

// showCue is true only when every ball has stopped, so the cue hides during a shot.
// ballInHand is where the cue ball may be placed ('kitchen', 'table' or null).
// isLegalTarget(number) says whether the current player may hit that ball first; the
// shot preview marks the shot as a foul when it's false.
export function drawFrame(ctx, balls, cueBall, cue, showCue, ballInHand = null, isLegalTarget = () => true) {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
    drawTable(ctx); // rails, cushions, felt and pockets

    // Ball positions are measured from the felt's corner, so shift everything else by the rail
    ctx.save();
    ctx.translate(RAIL_WIDTH, RAIL_WIDTH);

    if (showCue && ballInHand === 'kitchen') drawHeadString(ctx);

    // While the cue ball is being moved, hide the shot preview and stick so they don't get in the way
    const aiming = showCue && !cue.placing;
    const prediction = aiming ? predictShot(cueBall, cue.direction, balls) : null;
    if (prediction) drawShotLines(ctx, cueBall, prediction);

    const onTable = balls.filter(ball => !ball.pocketed); // pocketed balls are out of play, so don't draw them

    // All shadows first, so no shadow is drawn on top of a neighboring ball
    for (const ball of onTable) drawBallShadow(ctx, ball);

    for (const ball of onTable) {
        drawBall(ctx, ball);
        if (DEBUG_VECTORS) drawVector(ball.pos, ball.vel, 'yellow', ctx, 10)
    }

    if (showCue && ballInHand !== null) {
        drawBallInHandRing(ctx, cueBall.pos, cueBall.radius, 'rgba(255, 255, 255, 0.9)');
        if (cue.ghost) drawGhostCueBall(ctx, cue.ghost, cueBall.radius);
    }

    if (prediction) drawGhostBall(ctx, cueBall, prediction, isLegalTarget);

    if (aiming) {
        drawCueStick(ctx, cueBall, cue);
        drawPowerBar(ctx, cue);
    }

    ctx.restore();
}
