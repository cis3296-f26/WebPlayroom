import { BALL_RADIUS } from "../constants";
import { Vector } from "./Vector"
import { IDENTITY, randomSpin } from "./rotation"

export default class Ball {
    // number: 0 = cue ball, 1-7 solids, 8 = eight ball, 9-15 stripes
    // type:   'cue', 'solid', 'eight' or 'stripe'
    constructor(x, y, color, number = 0, type = 'solid') {
        this.pos = new Vector(x, y);   // center of the ball
        this.vel = new Vector(0, 0);   // px per physics step
        this.color = color;
        this.number = number;
        this.type = type;
        this.radius = BALL_RADIUS
        this.pocketed = false; // true once the ball drops into a pocket (out of play)
        // Which way the ball is turned, for drawing it rolling (see rotation.js). Object
        // balls start with their numbers facing up, each turned a different way.
        this.orientation = type === 'cue' ? IDENTITY : randomSpin();
    }
}
