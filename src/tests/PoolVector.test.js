import { describe, it, expect } from 'vitest'
import { Vector } from '../game_containers/Pool/logic/Vector.js'

describe('Pool Vector', () => {
  it('adds and subtracts', () => {
    expect(new Vector(1, 2).add(new Vector(3, 4))).toEqual(new Vector(4, 6))
    expect(new Vector(5, 5).subtract(new Vector(2, 7))).toEqual(new Vector(3, -2))
  })

  it('multiplies by a number', () => {
    expect(new Vector(2, -3).multiply(2)).toEqual(new Vector(4, -6))
    expect(new Vector(2, -3).multiply(0)).toEqual(new Vector(0, -0))
  })

  it('measures its length', () => {
    expect(new Vector(3, 4).magnitude()).toBe(5)
    expect(new Vector(0, 0).magnitude()).toBe(0)
  })

  it('normalizes to length 1 in the same direction', () => {
    const unit = new Vector(3, 4).normalize()
    expect(unit.magnitude()).toBeCloseTo(1)
    expect(unit.x).toBeCloseTo(0.6)
    expect(unit.y).toBeCloseTo(0.8)
  })

  it('normalizing a zero vector gives zero instead of dividing by 0', () => {
    expect(new Vector(0, 0).normalize()).toEqual(new Vector(0, 0))
  })

  it('takes the dot product', () => {
    expect(Vector.dot(new Vector(1, 2), new Vector(3, 4))).toBe(11)
    expect(Vector.dot(new Vector(1, 0), new Vector(0, 1))).toBe(0)   // perpendicular
    expect(Vector.dot(new Vector(1, 0), new Vector(-1, 0))).toBe(-1) // opposite
  })

  it('never changes the vectors it is called on', () => {
    const a = new Vector(1, 2)
    a.add(new Vector(5, 5))
    a.subtract(new Vector(5, 5))
    a.multiply(10)
    a.normalize()
    expect(a).toEqual(new Vector(1, 2))
  })
})
