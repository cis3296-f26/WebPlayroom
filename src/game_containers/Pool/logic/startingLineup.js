import Ball from './Ball'
import { BALL_RADIUS, RACK_APEX_X, CUE_START_X, TABLE_CENTER_Y } from '../constants';

// Index = ball number - 1. Exported so the scoreboard can draw matching ball icons.
export const BALL_COLORS = [
    '#f4c20d', '#1f4fbf', '#d3271b', '#5a2d91', '#f26f16', '#16804a', '#8a1c22', // solids
    '#151515',                                                                   // 8 ball
    '#f4c20d', '#1f4fbf', '#d3271b', '#5a2d91', '#f26f16', '#16804a', '#8a1c22'  // stripes
]

const RACK = [
    [1],
    [9,2],
    [10,8,3],
    [4,11,5,12],
    [6,13,14,7,15],
]

function getType(number) {
    if(number === 8) return 'eight';
    return number < 8 ? 'solid' : 'stripe'
}

export function createStartingLineup () {
    const spacing = BALL_RADIUS * 2 + 0.5;
    const rowGap = spacing * Math.sqrt(3) / 2;

    const balls = [new Ball(CUE_START_X, TABLE_CENTER_Y, 'white', 0, 'cue')]

    RACK.forEach((row, rowIndex) => {
            row.forEach((number, i) => {
            const x = RACK_APEX_X + rowIndex * rowGap;
            const y = TABLE_CENTER_Y + (i - rowIndex / 2) * spacing
            balls.push(new Ball(x, y, BALL_COLORS[number - 1], number, getType(number)))
        });
    })
    
    return balls
}

// Puts the same Ball objects back in the starting rack (used for a re-rack).
// Reusing the objects matters: other code, like the cue controls, holds on to the cue ball.
export function resetToStartingLineup (balls) {
    const fresh = createStartingLineup();
    balls.forEach((ball, i) => {
        ball.pos = fresh[i].pos;
        ball.vel = fresh[i].vel;
        ball.orientation = fresh[i].orientation;
        ball.pocketed = false;
    });
}
