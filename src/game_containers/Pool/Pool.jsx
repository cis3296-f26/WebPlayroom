import { useRef, useEffect, useState } from 'react'
import './Pool.css'
import { drawFrame } from './logic/render'
import { stepPhysics, shoot, allBallsStopped, respotCueBall, isValidCueSpot } from './logic/physics'
import { setupCueControls } from './logic/input'
import { createStartingLineup, resetToStartingLineup } from './logic/startingLineup'
import { createGame, createShotEvents, evaluateShot, isLegalFirstHit } from './logic/rules'
import { startComputerTurn, updateComputerTurn } from './logic/computerTurn'
import Scoreboard from './components/Scoreboard'
import WinOverlay from './components/WinOverlay'
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  STEP_MS,
  MAX_FRAME_MS
} from './constants'

// In a game against the computer, you are player 1 (you break) and it is player 2
const COMPUTER_PLAYER = 2
const computerFor = (mode) => (mode === 'computer' ? COMPUTER_PLAYER : null)

const Pool = () => {
  const canvasRef = useRef(null) 
  const [mode, setMode] = useState('two')             // 'two' (2 players) or 'computer' (vs the computer)
  const [difficulty, setDifficulty] = useState('medium') // the computer's level: 'easy', 'medium' or 'hard'
  const [pocketed, setPocketed] = useState([]) // numbers of the object balls that have gone in, for the scoreboard
  const [game, setGame] = useState(() => createGame()) // copy of the rules state for the page to display
  const [gameId, setGameId] = useState(0)      // bumping this restarts the game (see the effect below)

  // New game / Play again, or a new opponent or difficulty: reset the page's copies of the
  // state and bump gameId. Because gameId, mode and difficulty are in the effect's
  // dependency list, React cleans up the old game loop and runs the effect again, which
  // builds fresh balls and a fresh game.
  const startGame = (newMode = mode, newDifficulty = difficulty) => {
    setMode(newMode)
    setDifficulty(newDifficulty)
    setGame(createGame(1, computerFor(newMode)))
    setPocketed([])
    setGameId(id => id + 1)
  }
  const restart = () => startGame()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvasRef.current.getContext('2d')
    if (!ctx) return // no canvas support (e.g. the jsdom test environment), so skip the game loop

    const balls = createStartingLineup();
    const cueBall = balls[0];

    const computer = computerFor(mode)
    let gameState = createGame(1, computer) // rules state: whose turn, groups, winner (see rules.js)
    let shot = null                         // what happened during the current shot; null between shots
    let computerTurn = null                 // the computer's turn in progress (see computerTurn.js)

    // True when the balls have stopped and someone may shoot
    const canShoot = () =>
      allBallsStopped(balls) && !cueBall.pocketed && shot === null && gameState.winner === null
    const isComputersTurn = () => computer !== null && gameState.currentPlayer === computer

    const takeShot = (direction, power) => {
      shot = createShotEvents() // start recording this shot
      gameState = { ...gameState, ballInHand: null } // ball in hand ends once you shoot
      shoot(cueBall, direction, power)
    }

    // The mouse only works on a person's turn
    const { cue, cleanup } = setupCueControls(canvas, cueBall, {
      canShoot: () => canShoot() && !isComputersTurn(),
      onShoot: takeShot,
      ballInHand: () => gameState.ballInHand,
      isValidSpot: (pos) => isValidCueSpot(pos, cueBall, balls, gameState.ballInHand)
    })

    let frameId
    let lastTime = null // timestamp of the previous frame
    let accumulator = 0 // real time (ms) that hasn't been simulated yet

    // requestAnimationFrame passes the current time in ms as `now`
    const loop = (now) => {
      if (lastTime === null) lastTime = now
      const frameTime = Math.min(now - lastTime, MAX_FRAME_MS)
      lastTime = now

      // Run as many fixed-size physics steps as the elapsed time covers.
      // 60Hz screen: 1 per frame. 120Hz: 0 or 1. Slow 30fps computer: 2.
      accumulator += frameTime
      while (accumulator >= STEP_MS) {
        const pocketedNow = stepPhysics(balls, shot)
        accumulator -= STEP_MS

        // Only update React state when something actually went in (not every step)
        const objectBalls = pocketedNow.filter(b => b !== cueBall)
        if (objectBalls.length > 0) {
          setPocketed(prev => [...prev, ...objectBalls.map(b => b.number)])
        }
      }

      // Once every ball has stopped, let the rules judge the shot
      if (shot !== null && allBallsStopped(balls)) {
        const onTable = balls.filter(b => !b.pocketed).map(b => b.number)
        gameState = evaluateShot(gameState, shot, onTable)
        shot = null

        if (gameState.rerack) { // the 8 went in on the break
          resetToStartingLineup(balls)
          setPocketed([])
        }
        setGame(gameState) // only now, after a shot, does React re-render
      }

      // Scratch: once everything stops, the cue ball comes back to its starting spot.
      // The rules have already given the next player ball in hand, so they can move it from there.
      if (cueBall.pocketed && allBallsStopped(balls)) respotCueBall(cueBall, balls)

      // The computer's turn: it aims and shoots over a couple of seconds, moving the cue
      // the same way the mouse would
      if (isComputersTurn() && canShoot()) {
        if (computerTurn === null) computerTurn = startComputerTurn(now)
        const planned = updateComputerTurn(computerTurn, { balls, cueBall, cue, game: gameState, difficulty }, now)
        if (planned) {
          computerTurn = null
          takeShot(planned.direction, planned.power)
        }
      }

      // For the shot preview: may the current player hit this ball first?
      const isLegalTarget = (number) =>
        isLegalFirstHit(gameState, number, balls.filter(b => !b.pocketed).map(b => b.number))

      drawFrame(ctx, balls, cueBall, cue, canShoot(), gameState.ballInHand, isLegalTarget)
      frameId = requestAnimationFrame(loop)
    }
    frameId = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frameId)
      cleanup()
    }
  }, [gameId, mode, difficulty])

  return (
    <div className='pool-game-container'>
      <h3 className='game-title'>8-Ball Pool</h3>

      {/* Changing either choice starts a new game */}
      <div className='pool-setup'>
        <label>
          Opponent
          <select value={mode} onChange={e => startGame(e.target.value, difficulty)}>
            <option value='two'>Another player</option>
            <option value='computer'>Computer</option>
          </select>
        </label>
        {mode === 'computer' && (
          <label>
            Difficulty
            <select value={difficulty} onChange={e => startGame(mode, e.target.value)}>
              <option value='easy'>Easy</option>
              <option value='medium'>Medium</option>
              <option value='hard'>Hard</option>
            </select>
          </label>
        )}
      </div>

      <Scoreboard game={game} pocketed={pocketed} />
      <p className='pool-status' role='status'>{game.message}</p>

      {/* The wrapper lets the win screen sit on top of the canvas */}
      <div className='pool-table'>
        <canvas ref={canvasRef} id='canvas' width={CANVAS_WIDTH} height={CANVAS_HEIGHT}></canvas>
        {game.winner !== null && (
          <WinOverlay winner={game.winner} name={game.names[game.winner]} message={game.message} onPlayAgain={restart} />
        )}
      </div>

      <div className='pool-controls'>
        <p className='pool-instructions'>
          Aim with the mouse, then click and drag back to set power. Release to shoot.
          When the cue ball glows, you can drag it to move it.
        </p>
        <button className='game-button' onClick={restart}>New game</button>
      </div>
    </div>
  )
}

export default Pool
