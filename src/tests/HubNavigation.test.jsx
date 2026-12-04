import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import App from '../App.jsx'

// These tests check the menu and routing, without starting the games.
vi.mock('../game_containers/Snake.jsx', () => ({ default: () => <h3>Snake</h3> }))
vi.mock('../game_containers/Connect4.jsx', () => ({ default: () => <h3>Connect 4</h3> }))
vi.mock('../game_containers/CountryQuest.jsx', () => ({ default: () => <h3>Country Quest</h3> }))
vi.mock('../game_containers/Pool/Pool.jsx', () => ({ default: () => <h3>8-Ball Pool</h3> }))
vi.mock('../game_containers/Buckshot/BuckshotContainer.jsx', () => ({ default: () => <h3>Buckshot Roulette Lite Plus</h3> }))

const games = [
  ['Snake', 'snake-theme'],
  ['Connect 4', 'connect4-theme'],
  ['Country Quest', 'country-theme'],
  ['8-Ball Pool', 'pool-theme'],
  ['Buckshot Roulette Lite Plus', 'buckshot-theme'],
]

function BackButton() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>Browser back</button>
}

beforeEach(() => {
  const context = {
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(),
    clip: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    roundRect: vi.fn(), stroke: vi.fn(), createRadialGradient: () => ({ addColorStop: vi.fn() }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,theme')
})

afterEach(() => vi.restoreAllMocks())

describe('Homepage themes after returning from a game', () => {
  it.each(games)('keeps all five links after %s with browser back', async (name, theme) => {
    const user = userEvent.setup()
    render(<MemoryRouter><BackButton /><App /></MemoryRouter>)
    expect(document.querySelector('.game-container').className).toBe('game-container')
    await user.click(screen.getByRole('link', { name, exact: true }))
    expect(screen.getByRole('heading', { name, level: 3 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Browser back' }))
    expect(document.querySelector('.game-container')).toHaveClass(theme)
    expect(screen.getByRole('navigation', { name: 'Games' }).querySelectorAll('a')).toHaveLength(5)
  })

  it.each(games)('keeps all five links after %s with the home link', async (name, theme) => {
    const user = userEvent.setup()
    render(<MemoryRouter><App /></MemoryRouter>)
    await user.click(screen.getByRole('link', { name, exact: true }))
    await user.click(screen.getByRole('link', { name: 'WebPlayroom', exact: true }))
    expect(document.querySelector('.game-container')).toHaveClass(theme)
    expect(screen.getByRole('navigation', { name: 'Games' }).querySelectorAll('a')).toHaveLength(5)
  })
})
