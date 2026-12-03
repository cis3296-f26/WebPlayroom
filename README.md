# WebPlayroom

## Project Description

WebPlayroom is a browser-based mini-game hub built with React. The home page links to Snake, 8-Ball Pool, Connect 4, Buckshot Roulette Lite Plus, and Country Quest. Country Quest currently has a difficulty selector; gameplay for the five games is still in development.

## Installation

Install Node.js 24.15 or later on the 24.x line and npm, then clone the repository and install its dependencies:

```sh
git clone https://github.com/cis3296-f26/WebPlayroom.git
cd WebPlayroom
npm ci --include=optional
```

## Build

Create the production build:

```sh
npm run build
```

The built site is placed in `dist/`.

## Run

To start the development server:

```sh
npm run dev
```

To run the production build locally after building it:

```sh
npm run preview
```

Open the URL printed in the terminal. Select a game on the home page to open its page, and select the WebPlayroom title to return home.

## Test

Run every test once:

```sh
npm test
```

Other options: `npm run test:watch` re-runs tests as you save, and `npm run coverage` adds a coverage report (an HTML version is written to `coverage/`).

## 8-Ball Pool

A game of 8-ball for two people taking turns on one computer, or against the computer. The physics, rules, and drawing are written from scratch on an HTML canvas, with no game engine.

### How to play

- **Opponent:** above the scoreboard, choose **Another player** or **Computer**, and the computer's **Difficulty** (Easy, Medium, or Hard). Changing either starts a new game. Against the computer you are Player 1 and break first. On its turn the computer places the cue ball if it has ball in hand, turns the cue to its aim, pulls back, and shoots; the mouse does nothing until it's your turn again.
- **Aim:** move the mouse. The shot preview shows the cue ball's path (bouncing off one cushion at most) and an outline of the cue ball where it will hit the first ball. From there, a solid line shows where that ball will go and a dashed line shows where the cue ball goes; longer lines mean more speed. The outline turns red with an X if the shot is a foul: hitting a ball you aren't allowed to hit first, or sending the cue ball into a pocket.
- **Shoot:** click, then drag the mouse back (away from where you are aiming) to set the power, shown in the power bar. Release to shoot. A very short drag cancels the shot.
- **Ball in hand:** when the cue ball has a glowing ring, drag it to move it before you shoot. Before the break it can go anywhere behind the dashed line on the left (the head string). After a foul it can go anywhere open on the table. A red ring means the spot is not allowed.
- **New game** starts over at any time. When someone wins, **Play again** starts the next game.

The scoreboard above the table shows whose turn it is, each player's group (solids 1–7 or stripes 9–15), and which of their balls they have sunk. The line under it says what happened on the last shot.

### Rules

Standard bar rules, slightly simplified:

| Situation | Result |
|---|---|
| The break | Player 1 breaks. If a ball goes in, they keep shooting, and the table stays open (no groups yet). |
| The 8 goes in on the break | The table is re-racked and the same player breaks again. |
| First ball sunk legally after the break | That player gets its group: solids or stripes. |
| You legally sink one of your own balls | You shoot again. |
| You sink nothing, or only your opponent's balls | Your turn ends. |
| **Foul:** scratching (the cue ball goes in), hitting no ball, hitting your opponent's ball first, or hitting the 8 first before you are on it | Your turn ends and your opponent gets ball in hand anywhere on the table. |
| You sink the 8 after clearing your group, without a foul | **You win.** |
| You sink the 8 early, on the same shot as your last ball, or while scratching | **You lose.** |

Calling your pocket and the "a ball must hit a rail after contact" rule are not used.

### How the code is organized

All of the game lives in `src/game_containers/Pool/`:

```
Pool/
├── Pool.jsx              React page: sets up the canvas, runs the game loop, shows the scoreboard
├── Pool.css
├── constants.js          Table size, pockets, physics and cue settings (one place to tune the game)
├── components/
│   ├── Scoreboard.jsx    Each player's group and balls, whose turn it is
│   └── WinOverlay.jsx    Winner screen with Play again
└── logic/
    ├── Vector.js         2D vector math (add, subtract, multiply, magnitude, normalize, dot)
    ├── Ball.js           A ball's position, velocity, number, type, and which way it is turned
    ├── rotation.js       3D rotation math that turns each ball as it rolls
    ├── startingLineup.js Builds the rack and resets it for a re-rack
    ├── tableGeometry.js  The shape of the six cushions and the pocket openings between them
    ├── physics.js        Movement, friction, ball and cushion collisions, pockets, ball-in-hand spots
    ├── rules.js          8-ball rules: judges each shot and returns the next game state
    ├── aim.js            Shot preview: predicts the cue ball's path and the first collision
    ├── bot.js            Computer opponent: finds pots, tests them on a copy of the table, picks the best
    ├── computerTurn.js   Animates the computer's turn: places the cue ball, aims, pulls back, shoots
    ├── input.js          Mouse controls: aiming, power, and dragging the cue ball
    ├── drawTable.js      Draws the rails, cushions, felt, and pockets once, for render.js to reuse
    ├── drawBall.js       Draws each ball as a shaded 3D sphere, with its stripe and numbers turned as it rolls
    └── render.js         Draws each frame: the table, balls, cue stick, aim line, and power bar
```

How a turn flows through the code:

1. `input.js` turns the player's drag into a direction and power, and `physics.shoot` sets the cue ball moving.
2. The game loop in `Pool.jsx` calls `physics.stepPhysics` 60 times per second, whatever the screen's refresh rate (a fixed timestep), so the game plays at the same speed on every computer. Each step is split into 4 smaller substeps so fast balls cannot pass through each other.
3. While the balls move, physics records what happened: the first ball the cue ball hit and every ball that went in.
4. When every ball has stopped, `rules.evaluateShot` uses that record to decide fouls, turns, groups, and winners. It never touches the canvas, so it is easy to test.
5. The new game state is copied into React state, which updates the scoreboard. The canvas itself is redrawn every frame by `render.js`.

Most of the game's feel can be changed in `constants.js`: for example `MAX_SHOT_SPEED` (break strength), `FRICTION` and `ROLLING_FRICTION` (how far balls roll), `RESTITUTION` and `WALL_RESTITUTION` (bounciness), and `CORNER_MOUTH` and `SIDE_MOUTH` (how wide the pocket openings are). Setting `DEBUG_VECTORS` to `true` draws each ball's velocity as a line.

### Pool tests

Run only the Pool tests:

```sh
npx vitest run Pool
```

| Test file | What it covers |
|---|---|
| `PoolRules.test.js` | Every rule above: the break, groups, turns, each foul, winning and losing |
| `PoolShotTracking.test.js` | Physics recording the first ball hit and the balls that went in |
| `PoolPhysics.test.js` | Shooting, friction, collisions (momentum and energy), substeps, cushions, pockets and their jaws, scratches |
| `PoolBallInHand.test.js` | Where the cue ball may be placed |
| `PoolStartingLineup.test.js` | A legal, tight rack and re-racking |
| `PoolVector.test.js` | The vector math |
| `PoolInterface.test.jsx` | The scoreboard, the win screen, and the Pool page |

The game's logic files (`rules.js`, `physics.js`, `Vector.js`, `Ball.js`, `startingLineup.js`) and the two components are fully or almost fully covered. The canvas drawing, mouse input, and game loop need a real browser, so they are checked by playing the game.
