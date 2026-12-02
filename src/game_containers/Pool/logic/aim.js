import { Vector } from './Vector'
import { CUSHION_SEGMENTS } from './tableGeometry'
import { TABLE_WIDTH, TABLE_HEIGHT, RESTITUTION, WALL_RESTITUTION } from '../constants'

// Shot preview: works out where the cue ball will go if it's shot along `direction`, and
// what happens at the first ball it hits. render.js draws the result.
//
// The cue ball is followed in straight lines ("legs"). If a leg ends at a cushion, it
// bounces and a second leg starts; the preview stops after that, like most pool games.
// The math matches physics.js (same bounce and collision formulas), but it ignores
// friction, so it shows directions and how the speed is shared, not how far balls roll.
//
// Returns {
//   path:       points the cue ball's center travels through, starting at its position
//   hit:        null, or what happens at the first ball hit:
//                 { ball, ghost (cue ball's center at contact),
//                   ballVelocity, cueVelocity (as fractions of the cue ball's speed) }
//   intoPocket: true if the cue ball heads straight into a pocket (a scratch)
// }
const MAX_LEGS = 2
const EPSILON = 1e-6

export function predictShot (cueBall, direction, balls) {
  const r = cueBall.radius
  const others = balls.filter(b => b !== cueBall && !b.pocketed)

  let start = cueBall.pos
  let dir = direction.normalize()
  const path = [start]

  for (let leg = 0; leg < MAX_LEGS; leg++) {
    const ballHit = firstBallHit(start, dir, r, others)
    const cushionHit = firstCushionHit(start, dir, r)
    const leavesFelt = distanceToFeltEdge(start, dir)

    const t = Math.min(ballHit ? ballHit.t : Infinity, cushionHit ? cushionHit.t : Infinity, leavesFelt)
    const end = start.add(dir.multiply(t))
    path.push(end)

    if (ballHit && ballHit.t === t) {
      return { path, hit: collisionOutcome(end, dir, ballHit.ball), intoPocket: false }
    }
    // The cushions block every edge except the pocket mouths, so reaching the felt's
    // edge before any cushion means the cue ball goes through a mouth
    if (!cushionHit || cushionHit.t !== t) {
      return { path, hit: null, intoPocket: true }
    }

    // Bounce off the cushion, the same way physics.js does
    const n = cushionHit.normal
    dir = dir.subtract(n.multiply(Vector.dot(dir, n) * (1 + WALL_RESTITUTION))).normalize()
    start = end
  }

  return { path, hit: null, intoPocket: false }
}

// How far along `dir` a circle starting at `start` travels before its center is exactly
// `distance` from `center`. null if it never gets that close (or only behind the start).
function travelUntilDistance (start, dir, center, distance) {
  const offset = start.subtract(center)
  const along = Vector.dot(offset, dir)
  const gap = Vector.dot(offset, offset) - distance * distance
  const discriminant = along * along - gap
  if (discriminant < 0) return null
  const t = -along - Math.sqrt(discriminant)
  return t > EPSILON ? t : null
}

// The first ball the cue ball would touch: their centers are two radii apart at contact
function firstBallHit (start, dir, r, balls) {
  let best = null
  for (const ball of balls) {
    const t = travelUntilDistance(start, dir, ball.pos, r + ball.radius)
    if (t !== null && (best === null || t < best.t)) best = { t, ball }
  }
  return best
}

// The first cushion edge (or jaw tip) the cue ball would touch, and which way that
// surface pushes it back (the normal at the contact point)
function firstCushionHit (start, dir, r) {
  let best = null
  const consider = (t, normal) => {
    if (t !== null && t > EPSILON && (best === null || t < best.t)) best = { t, normal }
  }

  for (const { a, b, normal } of CUSHION_SEGMENTS) {
    // The flat face: only if the ball is moving toward it
    const approach = Vector.dot(dir, normal)
    if (approach < 0) {
      const t = (r - Vector.dot(start.subtract(a), normal)) / approach
      const contact = start.add(dir.multiply(t))
      const edge = b.subtract(a)
      const along = Vector.dot(contact.subtract(a), edge) / Vector.dot(edge, edge)
      if (along > 0 && along < 1) consider(t, normal)
    }

    // The two rounded ends
    for (const end of [a, b]) {
      const t = travelUntilDistance(start, dir, end, r)
      if (t !== null) consider(t, start.add(dir.multiply(t)).subtract(end).normalize())
    }
  }
  return best
}

// How far the center travels before it leaves the felt's rectangle
function distanceToFeltEdge (start, dir) {
  const tx = dir.x > 0 ? (TABLE_WIDTH - start.x) / dir.x : dir.x < 0 ? -start.x / dir.x : Infinity
  const ty = dir.y > 0 ? (TABLE_HEIGHT - start.y) / dir.y : dir.y < 0 ? -start.y / dir.y : Infinity
  return Math.min(tx, ty)
}

// Equal-mass collision, same formula as bounceBalls in physics.js: the object ball takes
// the part of the cue ball's motion along the line between their centers, and the cue
// ball keeps the rest (mostly the sideways part, so the two leave at about a right angle).
function collisionOutcome (ghost, dir, ball) {
  const normal = ball.pos.subtract(ghost).normalize()
  const transferred = Vector.dot(dir, normal) * (1 + RESTITUTION) / 2
  const ballVelocity = normal.multiply(transferred)
  const cueVelocity = dir.subtract(ballVelocity)
  return { ball, ghost, ballVelocity, cueVelocity }
}
