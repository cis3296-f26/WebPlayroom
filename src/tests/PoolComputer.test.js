import { afterEach, describe, it, expect, vi } from 'vitest'
import Ball from '../game_containers/Pool/logic/Ball.js'
import { Vector } from '../game_containers/Pool/logic/Vector.js'
import { chooseShot } from '../game_containers/Pool/logic/bot.js'
import { predictShot } from '../game_containers/Pool/logic/aim.js'
import { startComputerTurn, updateComputerTurn } from '../game_containers/Pool/logic/computerTurn.js'
import { createStartingLineup } from '../game_containers/Pool/logic/startingLineup.js'
import { isValidCueSpot, shoot, stepPhysics, allBallsStopped } from '../game_containers/Pool/logic/physics.js'
import { createGame } from '../game_containers/Pool/logic/rules.js'
import { TABLE_CENTER_Y, TABLE_WIDTH } from '../game_containers/Pool/constants.js'

afterEach(() => vi.restoreAllMocks())

describe('Pool shot preview', () => {
  it('picks the nearest ball in the aim line and ignores pocketed balls', () => {
    const [cue] = createStartingLineup()
    const near = new Ball(cue.pos.x + 100, cue.pos.y, '#f4c20d', 1, 'solid')
    const far = new Ball(cue.pos.x + 200, cue.pos.y, '#1f4fbf', 2, 'solid')
    const direction = new Vector(1, 0)
    const preview = predictShot(cue, direction, [cue, far, near])
    expect(preview.hit.ball).toBe(near)
    expect(preview.hit.ghost.x).toBeCloseTo(near.pos.x - near.radius - cue.radius)
    expect(preview.hit.ballVelocity.x).toBeGreaterThan(preview.hit.cueVelocity.x)
    near.pocketed = true
    expect(predictShot(cue, direction, [cue, far, near]).hit.ball).toBe(far)
  })

  it('distinguishes a shot into a pocket from a cushion rebound', () => {
    const [cue] = createStartingLineup()
    cue.pos = new Vector(TABLE_WIDTH / 2, TABLE_CENTER_Y)
    const scratch = predictShot(cue, new Vector(0, -1), [cue])
    expect(scratch).toMatchObject({ intoPocket: true, hit: null })
    expect(scratch.path.at(-1).y).toBeCloseTo(0)

    const bounce = predictShot(cue, new Vector(1, 0), [cue])
    expect(bounce).toMatchObject({ intoPocket: false, hit: null })
    expect(bounce.path).toHaveLength(3)
    expect(bounce.path[2].x).toBeLessThan(bounce.path[1].x)
  })
})

describe('Pool computer player', () => {
  it('lines up a break inside the kitchen and aims at the rack', () => {
    const balls = createStartingLineup()
    const [cue, front] = balls
    const plan = chooseShot(balls, createGame(2, 2), 'hard', () => 0.25)
    expect(isValidCueSpot(plan.cuePosition, cue, balls, 'kitchen')).toBe(true)
    expect(plan.power).toBeCloseTo(1)
    expect(Vector.dot(plan.direction, front.pos.subtract(plan.cuePosition).normalize())).toBeGreaterThan(0.99)
  })

  it.each([null, 'table'])('finds a makeable pot with ball-in-hand set to %s', ballInHand => {
    const x = TABLE_WIDTH / 2
    const cue = new Ball(x, 180, 'white', 0, 'cue')
    const one = new Ball(x, 90, '#f4c20d', 1, 'solid')
    const balls = [cue, one]
    const game = { ...createGame(2, 2), isBreak: false, ballInHand }
    const shot = chooseShot(balls, game, 'hard', () => 0.25)

    expect(cue.pos).toEqual(new Vector(x, 180))
    expect(one.pocketed).toBe(false)
    if (ballInHand) {
      expect(isValidCueSpot(shot.cuePosition, cue, balls, 'table')).toBe(true)
      cue.pos = shot.cuePosition
    } else {
      expect(shot.cuePosition).toBeNull()
    }
    expect(shot.direction.magnitude()).toBeCloseTo(1)
    shoot(cue, shot.direction, shot.power)
    for (let i = 0; i < 1000 && !allBallsStopped(balls); i++) stepPhysics(balls)
    expect(one.pocketed).toBe(true)
    expect(cue.pocketed).toBe(false)
  })

  it('pauses, places the cue ball, pulls the stick back and then returns a shot', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.25)
    vi.spyOn(performance, 'now').mockReturnValue(600)
    const balls = createStartingLineup()
    const cue = { direction: new Vector(0, 1), pull: 0, dragging: false }
    const state = { balls, cueBall: balls[0], cue, game: createGame(2, 2), difficulty: 'hard' }
    const turn = startComputerTurn(0)
    expect(updateComputerTurn(turn, state, 400)).toBeNull()
    expect(updateComputerTurn(turn, state, 600)).toBeNull()
    expect(isValidCueSpot(balls[0].pos, balls[0], balls, 'kitchen')).toBe(true)
    expect(updateComputerTurn(turn, state, 2250)).toBeNull()
    expect(cue.dragging).toBe(true)
    expect(cue.pull).toBeGreaterThan(0)
    const shot = updateComputerTurn(turn, state, 3000)
    expect(shot.direction.x).toBeGreaterThan(0.99)
    expect(shot.power).toBeCloseTo(1)
    expect(cue.dragging).toBe(false)
    expect(cue.pull).toBe(0)
  })
})
