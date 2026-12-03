import { describe, it, expect } from 'vitest'
import Ball from '../game_containers/Pool/logic/Ball.js'
import { Vector } from '../game_containers/Pool/logic/Vector.js'
import {
  stepPhysics, shoot, allBallsStopped, areColliding, handleCollisions, respotCueBall
} from '../game_containers/Pool/logic/physics.js'
import { CUSHION_SEGMENTS, isOnFelt } from '../game_containers/Pool/logic/tableGeometry.js'
import {
  TABLE_WIDTH, MAX_SHOT_SPEED, WALL_RESTITUTION, CUE_START_X, TABLE_CENTER_Y, POCKETS
} from '../game_containers/Pool/constants.js'

const ball = (x, y, number = 3) => new Ball(x, y, 'red', number, number === 0 ? 'cue' : 'solid')

// Runs physics until every ball stops (or a safety limit), returning how many steps it took
function runUntilStopped (balls, limit = 3000) {
  let steps = 0
  do { stepPhysics(balls); steps++ } while (!allBallsStopped(balls) && steps < limit)
  return steps
}

const momentum = (balls) => balls.reduce((sum, b) => sum.add(b.vel), new Vector(0, 0))
const energy = (balls) => balls.reduce((sum, b) => sum + b.vel.magnitude() ** 2, 0)

// Shortest distance from a point to a cushion edge
function distanceToSegment (p, { a, b }) {
  const edge = b.subtract(a)
  const t = Math.min(Math.max(Vector.dot(p.subtract(a), edge) / Vector.dot(edge, edge), 0), 1)
  return p.subtract(a.add(edge.multiply(t))).magnitude()
}

// On the table = center on the felt, and not sunk into any cushion or jaw
const onTable = (b) =>
  isOnFelt(b.pos) && CUSHION_SEGMENTS.every(s => distanceToSegment(b.pos, s) >= b.radius - 1e-6)

// Runs physics until the ball drops or starts moving back down the table (vel.y > 0)
function runUntilBouncedDown (b, limit = 200) {
  for (let i = 0; i < limit && !b.pocketed && b.vel.y <= 0; i++) stepPhysics([b])
}

describe('Pool physics: shooting and stopping', () => {
  it('shoot sets the cue ball moving in the aimed direction, scaled by power', () => {
    const cue = ball(300, 250, 0)
    shoot(cue, new Vector(0, -3), 0.5) // direction doesn't need to be length 1
    expect(cue.vel.x).toBeCloseTo(0)
    expect(cue.vel.y).toBeCloseTo(-MAX_SHOT_SPEED / 2)
  })

  it('friction slows a ball every step until it comes to a full stop', () => {
    const b = ball(500, 250)
    shoot(b, new Vector(0, 1), 0.2)
    let lastSpeed = b.vel.magnitude()
    for (let i = 0; i < 20; i++) {
      stepPhysics([b])
      expect(b.vel.magnitude()).toBeLessThan(lastSpeed)
      lastSpeed = b.vel.magnitude()
    }
    runUntilStopped([b])
    expect(allBallsStopped([b])).toBe(true)
  })

  it('allBallsStopped is false while anything is still rolling', () => {
    const still = ball(100, 100)
    const moving = ball(500, 250)
    moving.vel = new Vector(1, 0)
    expect(allBallsStopped([still, moving])).toBe(false)
    expect(allBallsStopped([still])).toBe(true)
  })
})

describe('Pool physics: ball-to-ball collisions', () => {
  it('detects touching and overlapping balls, but not separate ones', () => {
    expect(areColliding(ball(100, 100), ball(120, 100))).toBe(true)  // exactly touching
    expect(areColliding(ball(100, 100), ball(110, 100))).toBe(true)  // overlapping
    expect(areColliding(ball(100, 100), ball(121, 100))).toBe(false)
  })

  it('a head-on hit stops the cue ball and sends the other ball on', () => {
    const cue = ball(100, 250, 0)
    const target = ball(200, 250)
    shoot(cue, new Vector(1, 0), 0.3)
    for (let i = 0; i < 40; i++) stepPhysics([cue, target])

    expect(target.vel.x).toBeGreaterThan(0)
    expect(target.vel.magnitude()).toBeGreaterThan(cue.vel.magnitude() * 10)
  })

  it('a glancing hit sends the balls off at roughly a right angle', () => {
    const cue = ball(100, 250, 0)
    const target = ball(200, 262) // hit off-center
    shoot(cue, new Vector(1, 0), 0.3)
    for (let i = 0; i < 40; i++) stepPhysics([cue, target])

    const angleCos = Vector.dot(cue.vel.normalize(), target.vel.normalize())
    expect(Math.abs(angleCos)).toBeLessThan(0.15) // cos(90°) = 0
    expect(cue.vel.y).toBeLessThan(0)             // cue ball goes one way...
    expect(target.vel.y).toBeGreaterThan(0)       // ...the target the other
  })

  it('a collision keeps total momentum and never creates energy', () => {
    const a = ball(100, 250)
    const b = ball(119, 252) // slightly overlapping
    a.vel = new Vector(6, 1)
    b.vel = new Vector(-1, 0)
    const momentumBefore = momentum([a, b])
    const energyBefore = energy([a, b])

    handleCollisions([a, b])

    expect(momentum([a, b]).x).toBeCloseTo(momentumBefore.x)
    expect(momentum([a, b]).y).toBeCloseTo(momentumBefore.y)
    expect(energy([a, b])).toBeLessThanOrEqual(energyBefore)
  })

  it('pushes overlapping balls apart until they just touch', () => {
    const a = ball(100, 250)
    const b = ball(110, 250)
    handleCollisions([a, b])
    expect(b.pos.subtract(a.pos).magnitude()).toBeCloseTo(a.radius + b.radius)
  })

  it('does not bounce balls that are already moving apart', () => {
    const a = ball(100, 250)
    const b = ball(119, 250)
    a.vel = new Vector(-2, 0)
    b.vel = new Vector(2, 0)
    handleCollisions([a, b])
    expect(a.vel).toEqual(new Vector(-2, 0))
    expect(b.vel).toEqual(new Vector(2, 0))
  })

  it('fast shots do not pass through other balls (substeps)', () => {
    for (const offset of [-15, -8, 0, 8, 15]) {
      const cue = ball(100, 250, 0)
      const target = ball(400, 250 + offset)
      shoot(cue, new Vector(1, 0), 1) // full power
      for (let i = 0; i < 30; i++) stepPhysics([cue, target])
      expect(target.vel.magnitude() > 0 || target.pos.x !== 400).toBe(true)
    }
  })
})

describe('Pool physics: cushions', () => {
  it('bounces off a cushion, losing some speed', () => {
    const b = ball(TABLE_WIDTH - 15, 250)
    b.vel = new Vector(10, 0)
    stepPhysics([b])
    expect(b.vel.x).toBeLessThan(0)
    expect(Math.abs(b.vel.x)).toBeLessThan(10 * WALL_RESTITUTION + 1e-9)
  })

  it('keeps the speed along the cushion when a ball comes in at an angle', () => {
    const b = ball(300, 15)
    b.vel = new Vector(6, -8)
    stepPhysics([b])
    expect(b.vel.y).toBeGreaterThan(0)              // now heading away from the top cushion
    expect(b.vel.x).toBeGreaterThan(5.5)            // still moving right, about as fast
  })

  it('a full-power shot straight at a cushion bounces back instead of going through', () => {
    const b = ball(250, 250)
    shoot(b, new Vector(0, -1), 1)
    runUntilBouncedDown(b)
    expect(b.pocketed).toBe(false)
    expect(b.vel.y).toBeGreaterThan(0)
    expect(onTable(b)).toBe(true)
  })

  it('keeps every ball on the table, even after a full-power shot', () => {
    for (const dir of [new Vector(1, 0.3), new Vector(-1, 0.2), new Vector(0.3, 1), new Vector(-0.2, -1)]) {
      const b = ball(500, 250)
      shoot(b, dir, 1)
      for (let i = 0; i < 400 && !b.pocketed; i++) {
        stepPhysics([b])
        if (!b.pocketed) expect(onTable(b)).toBe(true)
      }
    }
  })
})

describe('Pool physics: pockets', () => {
  it('a ball rolled into a corner pocket drops and leaves play', () => {
    const b = ball(500, 250)
    shoot(b, new Vector(-500, -250), 0.5)
    const dropped = []
    for (let i = 0; i < 300; i++) dropped.push(...stepPhysics([b]))

    expect(b.pocketed).toBe(true)
    expect(b.vel).toEqual(new Vector(0, 0))
    expect(dropped).toEqual([b]) // reported exactly once
  })

  it('a ball rolled straight at a side pocket drops into it', () => {
    const b = ball(TABLE_WIDTH / 2, 250)
    shoot(b, new Vector(0, 1), 0.4)
    runUntilStopped([b])
    expect(b.pocketed).toBe(true)
    expect(b.pos).toEqual(new Vector(POCKETS[4].x, POCKETS[4].y)) // bottom middle
  })

  it('a ball rolling along the rail rolls past the side pocket and drops in the corner', () => {
    const b = ball(200, 10)
    shoot(b, new Vector(1, 0), 0.3)
    runUntilStopped([b])
    expect(b.pocketed).toBe(true)
    expect(b.pos).toEqual(new Vector(POCKETS[2].x, POCKETS[2].y)) // top right
  })

  it('a ball that clips the tip of a pocket’s jaw bounces out instead of dropping', () => {
    // Aimed just past the right-hand jaw of the top side pocket
    const b = ball(440, 30)
    shoot(b, new Vector(90, -30), 0.2)
    runUntilBouncedDown(b)
    expect(b.pocketed).toBe(false)
    expect(b.vel.y).toBeGreaterThan(0)
  })

  it('the same ball aimed through the middle of the mouth drops', () => {
    const b = ball(440, 30)
    shoot(b, new Vector(60, -30), 0.2)
    runUntilBouncedDown(b)
    expect(b.pocketed).toBe(true)
    expect(b.pos).toEqual(new Vector(POCKETS[1].x, POCKETS[1].y)) // top middle
  })

  it('a pocketed ball is ignored by everything afterwards', () => {
    const sunk = ball(POCKETS[2].x, POCKETS[2].y)
    sunk.pocketed = true
    const other = ball(TABLE_WIDTH - 40, 40)
    shoot(other, new Vector(1, -1), 0.3)
    runUntilStopped([sunk, other])
    expect(sunk.pos).toEqual(new Vector(POCKETS[2].x, POCKETS[2].y))
    expect(sunk.vel).toEqual(new Vector(0, 0))
  })

  it('after a scratch, the cue ball returns to its spot, or beside it if that spot is taken', () => {
    const cue = ball(0, 0, 0)
    cue.pocketed = true
    respotCueBall(cue, [cue])
    expect(cue.pocketed).toBe(false)
    expect(cue.pos).toEqual(new Vector(CUE_START_X, TABLE_CENTER_Y))

    const blocker = ball(CUE_START_X, TABLE_CENTER_Y)
    cue.pocketed = true
    respotCueBall(cue, [cue, blocker])
    expect(cue.pos.subtract(blocker.pos).magnitude()).toBeGreaterThanOrEqual(cue.radius + blocker.radius)
  })
})
