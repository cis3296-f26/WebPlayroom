import Ball from './Ball'
import { Vector } from './Vector'
import { stepPhysics, shoot, allBallsStopped, isValidCueSpot } from './physics'
import { createShotEvents, evaluateShot, isLegalFirstHit } from './rules'
import { isOnFelt } from './tableGeometry'
import {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  TABLE_CENTER_Y,
  CUE_START_X,
  HEAD_STRING_X,
  POCKETS,
  FRICTION,
  ROLLING_FRICTION,
  MIN_SPEED,
  RESTITUTION,
  MAX_SHOT_SPEED
} from '../constants'

// The computer opponent. Like rules.js, nothing here touches the canvas: it looks at the
// balls and the game state and returns the shot it wants to play.
//
// How it picks a shot:
//   1. Find every "pot": a ball it may legally hit first, a pocket, and a clear path for
//      both balls. The cue ball must hit the target at the "ghost ball" spot, two radii
//      behind the target on the line from the pocket. Easier pots (thin cut, short
//      distances) are ranked first.
//   2. Try the best few pots at a few strengths by running the real physics on a copy of
//      the table, then let rules.js judge each result. Potting a ball and keeping the turn
//      scores well, more so if the cue ball ends up with another easy pot. Fouls and
//      losing on the 8 score badly.
//      Each shot is tried five times: dead on, aimed off to each side, and hit a little too
//      soft and too hard, by a bit more than the bot's typical error. Its score is a
//      weighted average, so the bot prefers shots that still work when it doesn't hit them
//      perfectly, instead of ones that only work with exact aim and strength.
//   3. If no pot works, try gentle safety shots at each legal ball, then shots off the
//      cushions in every direction, and keep whichever leaves the opponent the least.
//   4. Add some random error to the aim and strength depending on the difficulty.
// With ball in hand, it first picks a spot for the cue ball that sets up an easy pot.

export const BOT_DIFFICULTIES = {
  easy:   { aimError: 0.8, powerError: 0.09, potsToTry: 4 },  // aimError in degrees (typical miss), powerError as a fraction
  medium: { aimError: 0.35, powerError: 0.05, potsToTry: 6 },
  hard:   { aimError: 0.06, powerError: 0.015, potsToTry: 8 }
}

const MAX_SIM_STEPS = 1500     // stop a simulated shot after this many steps (25 seconds of game time)
const POCKET_AIM_DEPTH = 4     // aim this far past the felt's edge, into the pocket's opening
const MIN_CUT_COS = 0.2        // skip cuts thinner than about 78°
const MIN_APPROACH = { corner: 0.45, side: 0.65 } // how straight a ball must head into a pocket's opening
const SAFETY_POWERS = [0.25, 0.45]
const KICK_DIRECTIONS = 16
const POT_POWER_STEPS = [1, 1.3, 1.7] // strengths to try, as multiples of just enough to reach the pocket
const GOOD_ENOUGH_AFTER = 3            // stop trying more pots once one this far down the list keeps the turn every time

// Outcome scores
const WIN = 100000
const LOSE = -100000
const KEEP_TURN = 1000
const FOUL = -500
// Position bonuses are kept small next to KEEP_TURN, so a shot that sometimes misses never
// beats one that always pots just because it leaves the cue ball better
const PER_EXTRA_BALL = 100     // each extra ball of its own group potted on the same shot
const PER_NEXT_POT = 25        // each easy pot left for the bot itself (up to 4)
const PER_OPPONENT_POT = -40   // each easy pot left for the opponent after a miss (up to 4)

// ---------- Pockets ----------

// For each pocket: the point to send a ball at, and which way the opening faces
const POCKET_TARGETS = POCKETS.map((pocket) => {
  const edge = new Vector( // the nearest point on the felt's edge
    Math.min(Math.max(pocket.x, 0), TABLE_WIDTH),
    Math.min(Math.max(pocket.y, 0), TABLE_HEIGHT)
  )
  const opening = new Vector(pocket.x, pocket.y).subtract(edge).normalize()
  const isCorner = edge.x === 0 || edge.x === TABLE_WIDTH
  return {
    aim: edge.add(opening.multiply(POCKET_AIM_DEPTH)),
    opening,
    minApproach: isCorner ? MIN_APPROACH.corner : MIN_APPROACH.side
  }
})

// ---------- Choosing a shot ----------

// balls      - every ball (from createStartingLineup), not changed by this function
// game       - the rules state; the bot plays as game.currentPlayer
// difficulty - 'easy', 'medium' or 'hard'
// random     - source of randomness, () => number in [0, 1)
// Returns { cuePosition, direction, power }. cuePosition is where to place the cue ball
// first (only with ball in hand, otherwise null). direction is a unit Vector, power 0 to 1.
export function chooseShot (balls, game, difficulty = 'medium', random = Math.random) {
  const settings = BOT_DIFFICULTIES[difficulty] ?? BOT_DIFFICULTIES.medium
  const cueBall = balls.find(b => b.type === 'cue')

  let plan
  if (game.isBreak) {
    plan = planBreak(balls, cueBall, game, random)
  } else if (game.ballInHand !== null) {
    plan = planBallInHand(balls, cueBall, game, settings)
  } else {
    plan = planShot(balls, game, cueBall.pos, settings)
  }

  // Nobody's perfect: miss the plan by a little
  const aimError = gaussian(random) * settings.aimError * Math.PI / 180
  const power = plan.power * (1 + gaussian(random) * settings.powerError)
  return {
    cuePosition: plan.cuePosition ?? null,
    direction: rotate(plan.direction, aimError),
    power: Math.min(Math.max(power, 0.05), 1),
    expected: plan.score ?? null // how good the bot thinks the shot is (see scoreOutcome)
  }
}

// The break: cue ball a little off center behind the head string, full power at the
// front ball of the rack
function planBreak (balls, cueBall, game, random) {
  let cuePosition = new Vector(CUE_START_X - 20, TABLE_CENTER_Y + (random() - 0.5) * 120)
  if (!isValidCueSpot(cuePosition, cueBall, balls, 'kitchen')) cuePosition = cueBall.pos

  const front = balls
    .filter(b => b !== cueBall && !b.pocketed)
    .reduce((best, b) => (b.pos.x < best.pos.x ? b : best))
  return { cuePosition, direction: front.pos.subtract(cuePosition).normalize(), power: 1 }
}

// Ball in hand: try spots that line up straight-in pots, plus a spread of other spots,
// keep the two with the easiest pot, and plan a full shot from each (stopping after the
// first if it already has a reliable pot)
function planBallInHand (balls, cueBall, game, settings) {
  const area = game.ballInHand
  const spots = []

  for (const target of legalTargets(balls, game)) {
    for (const pocket of POCKET_TARGETS) {
      const toPocket = pocket.aim.subtract(target.pos).normalize()
      const ghost = target.pos.subtract(toPocket.multiply(target.radius * 2))
      for (const back of [60, 120, 200]) spots.push(ghost.subtract(toPocket.multiply(back)))
    }
  }
  const maxX = area === 'kitchen' ? HEAD_STRING_X : TABLE_WIDTH
  for (let x = 40; x <= maxX - 20; x += 80) {
    for (let y = 40; y <= TABLE_HEIGHT - 40; y += 70) spots.push(new Vector(x, y))
  }

  const ranked = spots
    .filter(spot => isValidCueSpot(spot, cueBall, balls, area))
    .map(spot => ({ spot, pots: findPots(balls, game, spot) }))
    .filter(({ pots }) => pots.length > 0)
    .sort((a, b) => b.pots[0].ease - a.pots[0].ease)
    .slice(0, 2)

  if (ranked.length === 0) {
    const spot = isValidCueSpot(cueBall.pos, cueBall, balls, area)
      ? cueBall.pos
      : new Vector(CUE_START_X, TABLE_CENTER_Y)
    return { ...planShot(balls, game, spot, settings), cuePosition: spot }
  }

  let best = null
  for (const { spot } of ranked) {
    const plan = planShot(balls, game, spot, settings)
    if (best === null || plan.score > best.score) best = { ...plan, cuePosition: spot }
    if (best.score >= KEEP_TURN) break // a reliable pot from this spot: no need to try another
  }
  return best
}

// Picks the best shot with the cue ball at cuePos. Returns { direction, power, score }.
function planShot (balls, game, cuePos, settings) {
  // Each shot is tried dead on, then off by √3 times the bot's typical error: aimed to
  // each side, and too soft and too hard. √3 and these weights come from the standard
  // 3-point estimate of an average over a bell curve (dead on 2/3, each side 1/6), done
  // for aim and strength separately and added together.
  const aimMiss = Math.sqrt(3) * settings.aimError * Math.PI / 180
  const powerMiss = Math.sqrt(3) * settings.powerError
  const samples = [ // [aim offset in radians, strength multiplier, weight]
    [0, 1, 1 / 3],
    [aimMiss, 1, 1 / 6], [-aimMiss, 1, 1 / 6],
    [0, 1 - powerMiss, 1 / 6], [0, 1 + powerMiss, 1 / 6]
  ]

  let best = null
  const consider = (direction, power) => {
    let score = 0
    for (const [offset, strength, weight] of samples) {
      const outcome = simulate(balls, game, cuePos, rotate(direction, offset), Math.min(power * strength, 1))
      score += weight * scoreOutcome(game, outcome)
    }
    if (best === null || score > best.score) best = { direction, power, score }
  }

  // 1. Pots, easiest first
  const pots = findPots(balls, game, cuePos).slice(0, settings.potsToTry)
  for (let i = 0; i < pots.length; i++) {
    for (const step of POT_POWER_STEPS) consider(pots[i].direction, Math.min(pots[i].power * step, 1))
    if (i + 1 >= GOOD_ENOUGH_AFTER && best.score >= KEEP_TURN) break // already have a reliable one
  }
  // Keeping the turn more often than not beats any safety
  if (best !== null && best.score >= KEEP_TURN / 2) return best

  // 2. Safeties: a gentle, full hit on each legal ball the cue ball can see
  const others = balls.filter(b => b.type !== 'cue' && !b.pocketed)
  for (const target of legalTargets(balls, game)) {
    if (!pathIsClear(cuePos, target.pos, others, [target])) continue
    const direction = target.pos.subtract(cuePos).normalize()
    for (const power of SAFETY_POWERS) consider(direction, power)
  }
  if (best !== null && best.score > FOUL) return best

  // 3. Nothing in sight: bank the cue ball off the cushions in every direction
  for (let i = 0; i < KICK_DIRECTIONS; i++) {
    const angle = (i / KICK_DIRECTIONS) * 2 * Math.PI
    consider(new Vector(Math.cos(angle), Math.sin(angle)), 0.5)
  }
  return best
}

// ---------- Finding pots ----------

function legalTargets (balls, game) {
  const onTable = balls.filter(b => !b.pocketed).map(b => b.number)
  return balls.filter(b =>
    b.type !== 'cue' && !b.pocketed && isLegalFirstHit(game, b.number, onTable)
  )
}

// Every pot the cue ball at cuePos could play, easiest first:
//   { target, direction (for the cue ball), power, ease (higher is easier) }
function findPots (balls, game, cuePos) {
  const others = balls.filter(b => b.type !== 'cue' && !b.pocketed)
  const pots = []

  for (const target of legalTargets(balls, game)) {
    const r = target.radius
    for (const pocket of POCKET_TARGETS) {
      const toPocket = pocket.aim.subtract(target.pos)
      const pocketDistance = toPocket.magnitude()
      const ballDirection = toPocket.multiply(1 / pocketDistance)
      if (Vector.dot(ballDirection, pocket.opening) < pocket.minApproach) continue // would hit a jaw

      const ghost = target.pos.subtract(ballDirection.multiply(r * 2))
      if (!ghostFits(ghost, r)) continue // the cue ball can't get there (against a cushion)

      const toGhost = ghost.subtract(cuePos)
      const cueDistance = toGhost.magnitude()
      if (cueDistance < 1) continue
      const direction = toGhost.multiply(1 / cueDistance)

      const cutCos = Vector.dot(direction, ballDirection) // 1 = straight in
      if (cutCos < MIN_CUT_COS) continue

      if (!pathIsClear(cuePos, ghost, others, [target])) continue
      if (!pathIsClear(target.pos, pocket.aim, others, [target])) continue

      // Thin cuts and long distances are harder to make
      const ease = cutCos * cutCos / (1 + (cueDistance + pocketDistance * 1.5) / 700)
      pots.push({ target, direction, power: potPower(cueDistance, pocketDistance, cutCos), ease })
    }
  }
  return pots.sort((a, b) => b.ease - a.ease)
}

// Is the path from `from` to `to` wide enough for a ball, missing every ball in `balls`
// except those in `ignore`?
function pathIsClear (from, to, balls, ignore) {
  const path = to.subtract(from)
  const length = path.magnitude()
  if (length === 0) return true
  const dir = path.multiply(1 / length)

  return balls.every(b => {
    if (ignore.includes(b)) return true
    const offset = b.pos.subtract(from)
    const along = Math.min(Math.max(Vector.dot(offset, dir), 0), length)
    const closest = from.add(dir.multiply(along))
    return b.pos.subtract(closest).magnitude() >= b.radius * 2 - 0.5
  })
}

// The cue ball's center can't be closer than a radius to the edge of the felt
function ghostFits (pos, r) {
  return isOnFelt(pos) && pos.x >= r && pos.x <= TABLE_WIDTH - r && pos.y >= r && pos.y <= TABLE_HEIGHT - r
}

// ---------- Strength ----------

// One step of friction, the same as physics.js
function slowDown (speed) {
  const next = speed * FRICTION - ROLLING_FRICTION
  return next < MIN_SPEED ? 0 : next
}

// How fast a ball rolling at `speed` is still going after `distance` px (0 if it stops first)
function speedAfter (speed, distance) {
  let travelled = 0
  while (speed > 0 && travelled < distance) {
    speed = slowDown(speed)
    travelled += speed
  }
  return speed
}

// The slowest starting speed that still rolls `distance` px, with a little to spare
function speedToRoll (distance) {
  let low = 0, high = MAX_SHOT_SPEED * 2
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2
    if (speedAfter(mid, distance) > 0.3) high = mid
    else low = mid
  }
  return high
}

// Power (0 to 1) for the cue ball to send the target the whole way into the pocket
function potPower (cueDistance, pocketDistance, cutCos) {
  const ballSpeed = speedToRoll(pocketDistance + 30)
  const cueSpeedAtHit = ballSpeed / (cutCos * (1 + RESTITUTION) / 2)

  // Work back to how fast the cue ball must start to still be going that fast at the hit
  let low = 0, high = MAX_SHOT_SPEED
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2
    if (speedAfter(mid, cueDistance) >= cueSpeedAtHit) high = mid
    else low = mid
  }
  return Math.min(Math.max(high / MAX_SHOT_SPEED, 0.12), 1)
}

// ---------- Trying shots on a copy of the table ----------

function copyBalls (balls) {
  return balls.map(b => {
    const copy = new Ball(b.pos.x, b.pos.y, b.color, b.number, b.type)
    copy.pocketed = b.pocketed
    return copy
  })
}

// Plays the shot on a copy of the table until everything stops, and asks the rules
// what happened. Returns { after (the new game state), balls (the copy, after the shot) }.
function simulate (balls, game, cuePos, direction, power) {
  const copy = copyBalls(balls)
  const cue = copy.find(b => b.type === 'cue')
  cue.pos = cuePos

  const shot = createShotEvents()
  shoot(cue, direction, power)
  for (let steps = 0; steps < MAX_SIM_STEPS && !allBallsStopped(copy); steps++) {
    stepPhysics(copy, shot)
  }

  const onTable = copy.filter(b => !b.pocketed).map(b => b.number)
  return { after: evaluateShot(game, shot, onTable), balls: copy, shot }
}

function scoreOutcome (game, { after, balls, shot }) {
  const me = game.currentPlayer
  if (after.winner === me) return WIN
  if (after.winner !== null) return LOSE
  if (after.currentPlayer !== me) {
    if (after.ballInHand !== null) return FOUL
    // A miss: the fewer easy pots the opponent gets, the better
    const cue = balls.find(b => b.type === 'cue')
    return PER_OPPONENT_POT * Math.min(findPots(balls, after, cue.pos).length, 4)
  }

  // Kept the turn: bonus for extra balls and for a good position for the next shot
  const cue = balls.find(b => b.type === 'cue')
  const potted = shot.pocketed.filter(n => n !== 0).length
  return KEEP_TURN + PER_EXTRA_BALL * Math.max(potted - 1, 0) +
    PER_NEXT_POT * Math.min(findPots(balls, after, cue.pos).length, 4)
}

// ---------- Small helpers ----------

function rotate (v, angle) {
  const c = Math.cos(angle), s = Math.sin(angle)
  return new Vector(v.x * c - v.y * s, v.x * s + v.y * c)
}

// A random number from a bell curve centered on 0 (Box-Muller)
function gaussian (random) {
  const u = Math.max(random(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
}
