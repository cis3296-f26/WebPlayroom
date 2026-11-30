import { describe, it, expect } from 'vitest'
import Ball from '../game_containers/Pool/logic/Ball.js'
import { Vector } from '../game_containers/Pool/logic/Vector.js'
import {
  stepPhysics, shoot, allBallsStopped, areColliding, handleCollisions, respotCueBall
} from '../game_containers/Pool/logic/physics.js'
import {
  TABLE_WIDTH, TABLE_HEIGHT, MAX_SHOT_SPEED, WALL_RESTITUTION, CUE_START_X, TABLE_CENTER_Y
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
const onTable = (b) =>
  b.pos.x >= b.radius - 1e-9 && b.pos.x <= TABLE_WIDTH - b.radius + 1e-9 &&
  b.pos.y >= b.radius - 1e-9 && b.pos.y <= TABLE_HEIGHT - b.radius + 1e-9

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

describe('Pool physics: walls', () => {
  it('bounces off each wall, losing some speed', () => {
    const b = ball(TABLE_WIDTH - 15, 250)
    b.vel = new Vector(10, 0)
    stepPhysics([b])
    expect(b.vel.x).toBeLessThan(0)
    expect(Math.abs(b.vel.x)).toBeLessThan(10 * WALL_RESTITUTION + 1e-9)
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

  it('a ball rolling along the rail drops into the side pocket', () => {
    const b = ball(200, 10)
    shoot(b, new Vector(1, 0), 0.3)
    runUntilStopped([b])
    expect(b.pocketed).toBe(true)
    expect(b.pos).toEqual(new Vector(TABLE_WIDTH / 2, 0))
  })

  it('a pocketed ball is ignored by everything afterwards', () => {
    const sunk = ball(TABLE_WIDTH, 0)
    sunk.pocketed = true
    const other = ball(TABLE_WIDTH - 40, 40)
    shoot(other, new Vector(1, -1), 0.3)
    runUntilStopped([sunk, other])
    expect(sunk.pos).toEqual(new Vector(TABLE_WIDTH, 0))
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
