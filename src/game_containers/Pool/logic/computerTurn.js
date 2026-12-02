import { Vector } from './Vector'
import { chooseShot } from './bot'
import { MAX_PULL_DISTANCE } from '../constants'

// Plays out the computer's turn on screen, so you can watch it like a person playing:
// a short pause, then (with ball in hand) it puts the cue ball down, turns the cue to its
// aim, pulls the stick back, and shoots. bot.js decides the shot; this only animates it.
//
// Pool.jsx calls startComputerTurn once the balls stop on the computer's turn, then
// updateComputerTurn every frame until it returns the shot to play.

const THINK_MS = 600  // pause before deciding, so the new turn shows on screen first
const PLACE_MS = 500  // pause after putting the cue ball down (ball in hand only)
const AIM_MS = 800    // time to swing the cue around to the aim
const PULL_MS = 700   // time to pull the stick back
const HOLD_MS = 150   // brief stillness before the stroke

export function startComputerTurn (now) {
  return { start: now, plan: null, planned: null, aimFrom: null }
}

// Advances the computer's turn to time `now` (ms, from requestAnimationFrame).
//   turn - from startComputerTurn
//   balls, cueBall, cue, game, difficulty - the live game: the cue's direction and pull
//                                           are moved here, so render.js draws them
// Returns { direction, power } when it's time to shoot, otherwise null.
export function updateComputerTurn (turn, { balls, cueBall, cue, game, difficulty }, now) {
  if (turn.plan === null) {
    if (now - turn.start < THINK_MS) return null
    turn.plan = chooseShot(balls, game, difficulty)
    turn.aimFrom = cue.direction
    // Deciding can take a moment, so time the animation from when it's done
    turn.planned = performance.now()
    if (turn.plan.cuePosition) cueBall.pos = turn.plan.cuePosition
    return null
  }

  const { plan } = turn
  const elapsed = now - turn.planned
  const aimStart = plan.cuePosition ? PLACE_MS : 0
  const pullStart = aimStart + AIM_MS
  const shootAt = pullStart + PULL_MS + HOLD_MS

  // Swing the cue around to the aim, the short way round
  cue.direction = turnToward(turn.aimFrom, plan.direction, ease(progress(elapsed, aimStart, AIM_MS)))

  // Pull the stick back (dragging shows the power bar)
  const pull = progress(elapsed, pullStart, PULL_MS)
  cue.dragging = pull > 0
  cue.pull = ease(pull) * plan.power * MAX_PULL_DISTANCE

  if (elapsed < shootAt) return null
  cue.dragging = false
  cue.pull = 0
  return { direction: plan.direction, power: plan.power }
}

// 0 before `start`, rising to 1 over `duration` ms
function progress (elapsed, start, duration) {
  return Math.min(Math.max((elapsed - start) / duration, 0), 1)
}

// Starts slow, speeds up, and settles gently (smoothstep)
function ease (t) {
  return t * t * (3 - 2 * t)
}

// The direction a fraction `t` of the way from `from` to `to`, turning the shorter way
function turnToward (from, to, t) {
  const start = Math.atan2(from.y, from.x)
  let change = Math.atan2(to.y, to.x) - start
  if (change > Math.PI) change -= 2 * Math.PI
  if (change < -Math.PI) change += 2 * Math.PI
  const angle = start + change * t
  return new Vector(Math.cos(angle), Math.sin(angle))
}
