import { describe, it, expect } from 'vitest'
import { Vector } from '../game_containers/Pool/logic/Vector.js'
import { createStartingLineup, resetToStartingLineup } from '../game_containers/Pool/logic/startingLineup.js'
import { groupOf } from '../game_containers/Pool/logic/rules.js'
import { CUE_START_X, TABLE_CENTER_Y, RACK_APEX_X, TABLE_WIDTH, TABLE_HEIGHT } from '../game_containers/Pool/constants.js'

describe('Pool starting lineup', () => {
  it('has the cue ball first, on its spot, plus balls 1 to 15 once each', () => {
    const balls = createStartingLineup()
    expect(balls).toHaveLength(16)
    expect(balls[0].type).toBe('cue')
    expect(balls[0].pos).toEqual(new Vector(CUE_START_X, TABLE_CENTER_Y))
    expect(balls.slice(1).map(b => b.number).sort((a, b) => a - b)).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
    )
  })

  it('gives every ball the right type for its number', () => {
    for (const b of createStartingLineup().slice(1)) expect(b.type).toBe(groupOf(b.number))
  })

  it('racks legally: 1 at the front, 8 in the middle, one solid and one stripe in the back corners', () => {
    const rack = createStartingLineup().slice(1)
    const byX = [...rack].sort((a, b) => a.pos.x - b.pos.x)
    const front = byX[0]
    expect(front.number).toBe(1)
    expect(front.pos).toEqual(new Vector(RACK_APEX_X, TABLE_CENTER_Y))

    const eight = rack.find(b => b.number === 8)
    expect(eight.pos.y).toBeCloseTo(TABLE_CENTER_Y) // centered in its row

    const backX = byX[byX.length - 1].pos.x
    const backRow = rack.filter(b => Math.abs(b.pos.x - backX) < 1).sort((a, b) => a.pos.y - b.pos.y)
    expect(backRow).toHaveLength(5)
    const cornerGroups = [groupOf(backRow[0].number), groupOf(backRow[4].number)].sort()
    expect(cornerGroups).toEqual(['solid', 'stripe'])
  })

  it('packs the rack tightly without any balls overlapping, all on the table', () => {
    const balls = createStartingLineup()
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i]
      expect(b.pos.x - b.radius).toBeGreaterThanOrEqual(0)
      expect(b.pos.x + b.radius).toBeLessThanOrEqual(TABLE_WIDTH)
      expect(b.pos.y - b.radius).toBeGreaterThanOrEqual(0)
      expect(b.pos.y + b.radius).toBeLessThanOrEqual(TABLE_HEIGHT)
      for (let j = i + 1; j < balls.length; j++) {
        const gap = balls[j].pos.subtract(b.pos).magnitude() - (b.radius + balls[j].radius)
        expect(gap).toBeGreaterThan(0)    // not touching, so nothing moves before the break
      }
    }
    // the 1 ball sits right against the two balls behind it (a tight rack)
    const one = balls.find(b => b.number === 1)
    const touching = balls.filter(b => b !== one && b.pos.subtract(one.pos).magnitude() < 21)
    expect(touching).toHaveLength(2)
  })

  it('builds brand-new balls each time, so games never share balls', () => {
    const first = createStartingLineup()
    const second = createStartingLineup()
    first[1].pos = new Vector(0, 0)
    expect(second[1].pos).not.toEqual(new Vector(0, 0))
  })

  it('re-racking puts the same ball objects back in their starting spots', () => {
    const balls = createStartingLineup()
    const original = balls.map(b => b.pos)
    const sameObjects = [...balls]

    for (const b of balls) { b.pos = new Vector(500, 100); b.vel = new Vector(3, 3); b.pocketed = true }
    resetToStartingLineup(balls)

    balls.forEach((b, i) => {
      expect(b).toBe(sameObjects[i])
      expect(b.pos).toEqual(original[i])
      expect(b.vel).toEqual(new Vector(0, 0))
      expect(b.pocketed).toBe(false)
    })
  })
})
