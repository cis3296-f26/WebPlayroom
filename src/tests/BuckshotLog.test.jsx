import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import BuckshotLog from '../game_containers/Buckshot/BuckshotLogContainer.jsx'
import { BuckshotGame } from '../GameLogic/BRLP_Logic/buckshotLogic.js'
import { Adrenaline, Cigarettes, MagnifyingGlass } from '../GameLogic/BRLP_Logic/Items/Items.js'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function waitForLog(name = 'Shoot dealer') {
  const button = () => screen.queryByRole('button', { name })
  for (let i = 0; i < 35 && (!button() || button().disabled); i++) {
    await act(async () => vi.advanceTimersByTimeAsync(500))
  }
  expect(button()).toBeEnabled()
}

function openLog() {
  const started = vi.spyOn(BuckshotGame.prototype, 'start')
  render(<BuckshotLog />)
  return started.mock.instances[0]
}

describe('Buckshot text log', () => {
  it('blocks play while messages are printing and restarts after a win', async () => {
    const game = openLog()
    game.shotgun.chamber = ['live', 'blank']
    game.dealer.health = 1
    expect(screen.getByRole('button', { name: 'Shoot dealer' })).toBeDisabled()
    await waitForLog()

    fireEvent.click(screen.getByRole('button', { name: 'Shoot dealer' }))
    expect(screen.getByRole('button', { name: 'Shoot yourself' })).toBeDisabled()
    await waitForLog('New game')

    const log = screen.getAllByRole('listitem').map(row => row.textContent)
    expect(log.slice(-3)).toEqual([
      'You shot Dealer: LIVE', 'Dealer took 1 damage (0 HP left)', 'You win!',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'New game' }))
    expect(screen.queryByText('You win!')).not.toBeInTheDocument()
    await waitForLog()
    expect(screen.getByText('Game started')).toBeVisible()
  })

  it('lets the player cancel a target pick and steal an item when a target is selected', async () => {
    const game = openLog()
    game.player.health = 3
    game.player.inventory = [new Adrenaline()]
    game.dealer.inventory = [new Cigarettes()]
    await waitForLog()

    fireEvent.click(screen.getByRole('button', { name: 'Adrenaline', exact: true }))
    expect(screen.getByRole('button', { name: 'Cigarettes', exact: true })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Cigarettes', exact: true })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Adrenaline', exact: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Cigarettes', exact: true }))
    await waitForLog()
    expect(screen.getByText('You stole Cigarettes from the dealer')).toBeVisible()
    expect(screen.getByText('You healed 1 HP (4 HP now)')).toBeVisible()
    expect(screen.getByText('Your items: none')).toBeVisible()
  })

  it('allows the dealer to act after the log catches up and keeps its peek secret', async () => {
    const game = openLog()
    game.shotgun.chamber = ['blank', 'live', 'blank']
    game.dealer.inventory = [new MagnifyingGlass()]
    await waitForLog()
    fireEvent.click(screen.getByRole('button', { name: 'Shoot dealer' }))
    expect(game.player.health).toBe(game.player.maxHealth)

    await waitForLog()
    expect(screen.getByText('Dealer peeked at shell #1')).toBeVisible()
    expect(screen.queryByText('Shell #1 is LIVE')).not.toBeInTheDocument()
    expect(screen.getByText('Dealer shot You: LIVE')).toBeVisible()
    expect(game.player.health).toBe(game.player.maxHealth - 1)
  })
})
