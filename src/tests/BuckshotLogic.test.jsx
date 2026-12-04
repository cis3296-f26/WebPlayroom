import { describe, it, expect } from 'vitest'
import { BuckshotGame } from '../GameLogic/BRLP_Logic/buckshotLogic.js'
import { GameLog } from '../GameLogic/BRLP_Logic/GameLog.js'
import {
  Saw,
  Helmet,
  Cigarettes,
  Polarizer,
  MagnifyingGlass,
} from '../GameLogic/BRLP_Logic/Items/Items.js'

function createGame(shells = ['live', 'blank']) {
  const game = new BuckshotGame()

  game.shotgun.chamber = [...shells]
  game.turn = 'player'

  return game
}

describe('Buckshot game setup', () => {
  it('creates a player and dealer with 5 health each', () => {
    const game = createGame()

    expect(game.player.health).toBe(5)
    expect(game.dealer.health).toBe(5)
    expect(game.turn).toBe('player')
    expect(game.winner).toBe(null)
  })

  it('returns the current game state', () => {
    const game = createGame(['live', 'blank'])

    const state = game.getState()

    expect(state.player.health).toBe(5)
    expect(state.dealer.health).toBe(5)
    expect(state.shells).toEqual({ live: 1, blank: 1 })
    expect(state.turn).toBe('player')
  })

  it('starts a game and logs the game start event', () => {
    const game = createGame()

    game.start()

    const events = game.log.getEvents()

    expect(events[0].type).toBe('GAME_START')
    expect(events.some((event) => event.type === 'RELOAD')).toBe(true)
    expect(events.some((event) => event.type === 'TURN_START')).toBe(true)
  })
})

describe('Buckshot shooting', () => {
  it('damages the dealer when the player fires a live shell', () => {
    const game = createGame(['live', 'blank'])

    const result = game.determineAction('player', {
      type: 'SHOOT',
      target: 'dealer',
    })

    expect(result.ok).toBe(true)
    expect(game.dealer.health).toBe(4)
    expect(game.turn).toBe('dealer')
  })

  it('does not cause damage when a blank shell is fired', () => {
    const game = createGame(['blank', 'live'])

    game.determineAction('player', {
      type: 'SHOOT',
      target: 'dealer',
    })

    expect(game.dealer.health).toBe(5)
    expect(game.turn).toBe('dealer')
  })

  it('keeps the player turn when shooting themselves with a blank', () => {
    const game = createGame(['blank', 'live'])

    game.determineAction('player', {
      type: 'SHOOT',
      target: 'player',
    })

    expect(game.player.health).toBe(5)
    expect(game.turn).toBe('player')
  })

  it('damages the player when shooting themselves with a live shell', () => {
    const game = createGame(['live', 'blank'])

    game.determineAction('player', {
      type: 'SHOOT',
      target: 'player',
    })

    expect(game.player.health).toBe(4)
    expect(game.turn).toBe('dealer')
  })

  it('rejects shooting when it is not the player turn', () => {
    const game = createGame()
    game.turn = 'dealer'

    const result = game.determineAction('player', {
      type: 'SHOOT',
      target: 'dealer',
    })

    expect(result.valid).toBe(false)
    expect(result.reason).toBe('It is not your turn')
    expect(game.dealer.health).toBe(5)
  })

  it('rejects shooting at an unknown target', () => {
    const game = createGame()

    const result = game.determineAction('player', {
      type: 'SHOOT',
      target: 'unknown',
    })

    expect(result.valid).toBe(false)
    expect(result.reason).toBe('Unknown target: unknown')
    expect(game.shotgun.getBulletCount()).toBe(2)
  })

  it('declares the player the winner when the dealer dies', () => {
    const game = createGame(['live'])
    game.dealer.health = 1

    game.determineAction('player', {
      type: 'SHOOT',
      target: 'dealer',
    })

    expect(game.dealer.health).toBe(0)
    expect(game.winner).toBe('player')
  })

  it('does not allow actions after the game is over', () => {
    const game = createGame()
    game.winner = 'player'

    const result = game.determineAction('player', {
      type: 'SHOOT',
      target: 'dealer',
    })

    expect(result.valid).toBe(false)
    expect(result.reason).toBe('The game is over')
  })
})

describe('Buckshot items', () => {
  it('uses the saw to double damage on the next live shot', () => {
    const game = createGame(['live', 'blank'])
    game.player.addItem(new Saw())

    game.determineAction('player', {
      type: 'USE_ITEM',
      index: 0,
    })

    expect(game.shotgun.isDoubleDamage()).toBe(true)

    game.determineAction('player', {
      type: 'SHOOT',
      target: 'dealer',
    })

    expect(game.dealer.health).toBe(3)
    expect(game.shotgun.isDoubleDamage()).toBe(false)
  })

  it('uses the helmet to redirect a live self-shot to the dealer', () => {
    const game = createGame(['live', 'blank'])
    game.player.addItem(new Helmet())

    game.determineAction('player', {
      type: 'USE_ITEM',
      index: 0,
    })

    expect(game.player.helmet).toBe(true)

    game.determineAction('player', {
      type: 'SHOOT',
      target: 'player',
    })

    expect(game.player.health).toBe(5)
    expect(game.dealer.health).toBe(4)
    expect(game.player.helmet).toBe(false)
  })

  it('uses cigarettes to restore one health point', () => {
    const game = createGame()
    game.player.health = 3
    game.player.addItem(new Cigarettes())

    game.determineAction('player', {
      type: 'USE_ITEM',
      index: 0,
    })

    expect(game.player.health).toBe(4)
    expect(game.player.inventory).toHaveLength(0)
  })

  it('does not allow cigarettes when the player has full health', () => {
    const game = createGame()
    game.player.addItem(new Cigarettes())

    const result = game.determineAction('player', {
      type: 'USE_ITEM',
      index: 0,
    })

    expect(result.valid).toBe(false)
    expect(result.reason).toBe('You are already at full health')
    expect(game.player.health).toBe(5)
  })

  it('uses the polarizer to reverse the next shell', () => {
    const game = createGame(['live', 'blank'])
    game.player.addItem(new Polarizer())

    game.determineAction('player', {
      type: 'USE_ITEM',
      index: 0,
    })

    expect(game.shotgun.revealBullet()).toBe('blank')
  })

  it('uses the magnifying glass to reveal the next shell', () => {
    const game = createGame(['live', 'blank'])
    game.player.addItem(new MagnifyingGlass())

    game.determineAction('player', {
      type: 'USE_ITEM',
      index: 0,
    })

    const events = game.log.getEvents()
    const revealed = events.find((event) => event.type === 'SHELL_REVEALED')

    expect(revealed.shell).toBe('live')
    expect(revealed.position).toBe(1)
  })

  it('rejects using an item that is not in the inventory', () => {
    const game = createGame()

    const result = game.determineAction('player', {
      type: 'USE_ITEM',
      index: 0,
    })

    expect(result.ok).toBe(false)
    expect(result.reason).toBe('No item in that slot')
  })
})

describe('Buckshot game log', () => {
  it('records events when they are emitted', () => {
    const log = new GameLog()

    log.emit('GAME_START')
    log.emit('SHOT_FIRED', { shell: 'live' })

    const events = log.getEvents()

    expect(events).toHaveLength(2)
    expect(events[0].type).toBe('GAME_START')
    expect(events[1].type).toBe('SHOT_FIRED')
    expect(events[1].shell).toBe('live')
  })

  it('notifies subscribers when a new event is emitted', () => {
    const log = new GameLog()
    let notifications = 0

    const unsubscribe = log.subscribe(() => {
      notifications++
    })

    log.emit('GAME_START')
    log.emit('RELOAD')

    expect(notifications).toBe(2)

    unsubscribe()
    log.emit('TURN_START')

    expect(notifications).toBe(2)
  })
})
