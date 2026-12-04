import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import GameHub from '../GameHub.jsx'
import { renderWithRouter } from './renderWithRouter.jsx'

const GAMES = [
  { name: 'Snake', path: '/snake' },
  { name: '8-Ball Pool', path: '/pool' },
  { name: 'Connect 4', path: '/connect4' },
  { name: 'Buckshot Roulette Lite Plus', path: '/buckshotRouletteLitePlus' },
  { name: 'Country Quest', path: '/countryQuest' },
]

describe('GameHub (homepage)', () => {
  it('shows a game menu with only the game names as labels', () => {
    renderWithRouter(<GameHub />)
    expect(screen.getByRole('navigation', { name: 'Games' })).toBeInTheDocument()
    expect(screen.queryByText(/drag around/i)).not.toBeInTheDocument()
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual([
      'Snake', 'Connect 4', 'Country Quest', '8-Ball Pool', 'Buckshot Roulette Lite Plus',
    ])
  })

  it('shows exactly one link for each of the five games', () => {
    renderWithRouter(<GameHub />)
    expect(screen.getAllByRole('link')).toHaveLength(GAMES.length)
  })

  it.each(GAMES)('links "$name" to $path', ({ name, path }) => {
    renderWithRouter(<GameHub />)
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', path)
  })
})
