import { describe, expect, it } from 'vitest'
import { BuckshotGame } from '../GameLogic/BRLP_Logic/buckshotLogic.js'
import {
  Adrenaline, Beer, BurnerPhone, Cigarettes, Duplicator, Handcuffs,
  Helmet, MagnifyingGlass, Polarizer, Saw,
} from '../GameLogic/BRLP_Logic/Items/Items.js'

function gameWith(shells, turn = 'dealer') {
  const game = new BuckshotGame()
  game.shotgun.chamber = [...shells]
  game.turn = turn
  return game
}

describe('Buckshot dealer decisions', () => {
  it.each([
    [['live', 'live'], 'player'],
    [['blank', 'blank'], 'dealer'],
    [['blank', 'blank', 'live'], 'dealer'],
    [['live', 'blank'], 'player'],
  ])('uses the remaining odds when the chamber is %j', (shells, target) => {
    const game = gameWith(shells)
    expect(game.dealer.chooseAction(game)).toEqual({ type: 'SHOOT', target })
  })

  it('remembers what the glass revealed, flips that knowledge and clears it after a shot', () => {
    const game = gameWith(['blank', 'live', 'live'])
    game.dealer.inventory = [new MagnifyingGlass(), new Polarizer()]
    game.player.health = 2
    expect(game.dealerAct()).toBe(true)
    expect(game.dealer.knownCurrent).toBe('blank')

    expect(game.dealerAct()).toBe(true)
    expect(game.dealer.knownCurrent).toBe('live')
    expect(game.shotgun.revealBullet()).toBe('live')

    expect(game.dealerAct()).toBe(true)
    expect(game.player.health).toBe(1)
    expect(game.dealer.knownCurrent).toBeNull()
    expect(game.turn).toBe('player')
  })

  it.each([
    ['heals before using other items', Cigarettes, game => { game.dealer.health = 3 }, 'HEALED'],
    ['puts on a helmet', Helmet, () => {}, 'HELMET_EQUIPPED'],
    ['skips the next player turn with handcuffs', Handcuffs, () => {}, 'HANDCUFFED'],
    ['prepares double damage', Saw, () => {}, 'BARREL_SAWED'],
    ['ejects the current shell when the odds are even', Beer, () => {}, 'SHELL_EJECTED'],
    ['reveals another shell with the phone', BurnerPhone, () => {}, 'SHELL_REVEALED'],
  ])('%s', (_label, Item, setup, event) => {
    const game = gameWith(['live', 'blank'])
    game.dealer.addItem(new Item())
    setup(game)
    expect(game.dealerAct()).toBe(true)
    expect(game.turn).toBe('dealer')
    expect(game.dealer.inventory).toHaveLength(0)
    expect(game.log.getEvents()).toContainEqual(expect.objectContaining({ type: event }))
  })

  it('uses Adrenaline to steal and immediately use a useful item', () => {
    const game = gameWith(['live', 'blank'])
    game.dealer.health = 3
    game.player.inventory = [new Saw(), new Cigarettes()]
    game.dealer.addItem(new Adrenaline())
    expect(game.dealerAct()).toBe(true)
    expect(game.dealer.health).toBe(4)
    expect(game.player.inventory.map(item => item.id)).toEqual(['saw'])
    expect(game.dealer.inventory).toHaveLength(0)
  })
})

describe('Buckshot item choices', () => {
  it('cannot copy the duplicator itself but makes a distinct copy of another item', () => {
    const game = gameWith(['blank'], 'player')
    const beer = new Beer()
    game.player.inventory = [new Duplicator(), beer]
    const duplicate = targetIndex => game.determineAction('player', { type: 'USE_ITEM', index: 0, targetIndex })

    expect(duplicate().ok).toBe(false)
    expect(duplicate(0).ok).toBe(false)
    expect(game.player.inventory).toHaveLength(2)
    expect(duplicate(1).ok).toBe(true)
    expect(game.player.inventory.map(item => item.id)).toEqual(['beer', 'beer'])
    expect(game.player.inventory[1].uid).not.toBe(beer.uid)
  })

  it('keeps Adrenaline when the requested item is missing or needs its own target', () => {
    const game = gameWith(['live'], 'player')
    const adrenaline = new Adrenaline()
    game.player.addItem(adrenaline)
    game.dealer.addItem(new Duplicator())
    const steal = targetIndex => game.determineAction('player', { type: 'USE_ITEM', index: 0, targetIndex })

    expect(steal(4).ok).toBe(false)
    expect(steal(0).ok).toBe(false)
    expect(game.player.inventory).toEqual([adrenaline])
    expect(game.dealer.inventory).toHaveLength(1)
  })

  it('rejects the phone with only one shell and skips a handcuffed opponent once', () => {
    const game = gameWith(['live'], 'player')
    game.player.inventory = [new BurnerPhone(), new Handcuffs()]

    expect(game.determineAction('player', { type: 'USE_ITEM', index: 0 }).ok).toBe(false)
    expect(game.determineAction('player', { type: 'USE_ITEM', index: 1 }).ok).toBe(true)
    expect(game.determineAction('player', { type: 'USE_ITEM', index: 1 }).ok).toBe(false)
    expect(game.determineAction('player', { type: 'SHOOT', target: 'dealer' }).ok).toBe(true)
    expect(game.turn).toBe('player')
    expect(game.dealer.handcuffed).toBe(false)
    expect(game.log.getEvents()).toContainEqual(expect.objectContaining({ type: 'TURN_SKIPPED', target: 'dealer' }))
  })
})
