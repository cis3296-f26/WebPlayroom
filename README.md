# WebPlayroom

https://cis3296-f26.github.io/WebPlayroom/

## Project Description

WebPlayroom is a browser-based mini-game hub built with React and Vite, with PixiJS used for Snake and Buckshot Roulette Lite Plus. It has five games:

| Game | Players | Summary |
|---|---|---|
| [Snake](#snake) | 1 | Classic and timed modes, with board size, speed, and obstacle settings |
| [8-Ball Pool](#8-ball-pool) | 1–2 | Play another person or the computer |
| [Connect 4](#connect-4) | 2 | Take turns on one computer |
| [Buckshot Roulette Lite Plus](#buckshot-roulette-lite-plus) | 1 | Play against the dealer, with items and double or nothing |
| [Country Quest](#country-quest) | 1 | Geography quiz with three difficulties |

The home page takes on a theme from the last game you visited.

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

## Deploy

To build the site and publish `dist/` to the `gh-pages` branch (requires push access):

```sh
npm run deploy
```

## Test

Run every test once:

```sh
npm test
```

## Project Structure

```
src/
├── main.jsx            Entry point (uses HashRouter)
├── App.jsx             Navigation bar and routes
├── GameHub.jsx         Home page and its themes
├── game_containers/    Each game's page and visuals
├── GameLogic/          Connect 4 and Buckshot rules
├── assets/             Home page images
├── style/              Shared styles
└── tests/              Vitest and React Testing Library tests
```

## Snake

Choose a **Game Mode**, **Board Size**, **Speed**, and whether **Obstacles** are on, then press **Space** to start. Steer with the arrow keys.

- Red apples are worth 1 point. Golden apples are worth 2.
- **Classic** has no time limit. **Timed** starts with 60 seconds, and each golden apple adds 3 more.
- Boards are 10×10, 14×14, or 20×20, with 3, 6, or 9 obstacles when they are on.
- The game ends if you hit a wall, an obstacle, or yourself, if time runs out, or when you fill the board.
- Press **Space** or **Play again** to restart.

## Connect 4

Player 1 (Red) and Player 2 (Yellow) take turns clicking a column to drop a piece. The first to line up four horizontally, vertically, or diagonally wins. **New Game** clears the board.

## Buckshot Roulette Lite Plus

You and the dealer each start with 5 health and take turns with a shotgun loaded with a random mix of live and blank shells. Reduce the dealer's health to zero to win.

- Click the shotgun, then choose **Shoot Dealer**, **Shoot Self**, or **Put Down**.
- Shooting yourself with a blank keeps your turn. Other shots pass it, unless the opponent is handcuffed.
- Each reload deals both sides up to 2 random items (8 held at most). Click an item to use it before shooting.
- Winning the first stage pays $70,000. You can keep it or go **double or nothing**; the prize doubles each stage, and a loss forfeits it. Later stages can load more shells.

| Item | Effect |
|---|---|
| Magnifying glass | Reveals the current shell |
| Polarizer | Flips the current shell between live and blank |
| Helmet | Bounces a live shot at yourself onto your opponent |
| Saw | The next shot does double damage if live |
| Beer | Ejects the current shell |
| Adrenaline | Steals an opponent's item and uses it immediately (not Adrenaline or Duplicator) |
| Duplicator | Copies another of your items |
| Burner phone | Reveals a random shell after the current one |
| Cigarettes | Restores 1 health |
| Handcuffs | The opponent skips their next turn |

The page also has **Fullscreen**, a notes box (saved in your browser) with **Clear notes**, and a text-only **Log view**. Press **D** in the visual game for the debug overlay.

## Country Quest

Pick a difficulty and answer 5 multiple-choice questions, drawn at random from 30 for that level.

| Difficulty | Time per question | Hints |
|---|---|---|
| Easy | No limit | Yes |
| Medium | 40 seconds | No |
| Hard | 20 seconds | No |

A correct answer is worth up to 15 points; on timed levels, faster answers score more. Consecutive correct answers add a streak bonus (10% per step, up to 40%), and a perfect round adds 10, for a maximum of 100.

## 8-Ball Pool

Play another person on the same computer, or the computer on Easy, Medium, or Hard. Changing the opponent or difficulty starts a new game.

- Move the mouse to aim, then click, drag back to set the power, and release to shoot. A very short drag cancels.
- The shot preview shows where the balls will go, and turns red if the shot would be a foul.
- When the cue ball has a glowing ring, you can drag it into place. Before the break it must stay behind the dashed line.
- Sink your group (solids or stripes), then the 8, to win. Sinking the 8 early, with your last group ball, or while scratching loses. An 8 sunk on the break is re-racked.
- Scratching, hitting nothing, or hitting the wrong ball first is a foul and gives your opponent ball in hand.
- Calling pockets and the rail-after-contact rule are not used.

The code is in `src/game_containers/Pool/`: game logic is in `logic/`, and table, physics, and cue settings are in `constants.js`. To run only the Pool tests:

```sh
npx vitest run Pool
```
