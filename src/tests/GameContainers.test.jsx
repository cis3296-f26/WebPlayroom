import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Snake from '../game_containers/Snake.jsx'
import Pool from '../game_containers/Pool/Pool.jsx'
import Connect4 from '../game_containers/Connect4.jsx'
import BuckshotRouletteLitePlus from '../game_containers/Buckshot/BuckshotLogContainer.jsx'

//Mock the game containers to avoid rendering during tests
vi.mock('pixi.js', () => ({
  Application: class {
    canvas = document.createElement('canvas')
    stage = { addChild: vi.fn() }
    renderer = { generateTexture: vi.fn(() => ({})) }
    ticker = { add: vi.fn(), remove: vi.fn() }
    destroy = vi.fn()
    async init() {}
  },
  Graphics: class {
    roundRect() { return this }
    circle() { return this }
    ellipse() { return this }
    rect() { return this }
    fill() { return this }
    stroke() { return this }
  },
  Sprite: class {
    anchor = { set: vi.fn() }
    on() {}
  },
}))

const CONTAINERS = [
  { Component: Snake, title: 'Snake', className: 'snake-game-container' },
  { Component: Pool, title: '8-Ball Pool', className: 'pool-game-container' },
  { Component: Connect4, title: 'Connect 4', className: 'connect4-game-container' },
  { Component: BuckshotRouletteLitePlus, title: 'Buckshot Roulette Lite Plus', className: 'buckshot-roulette-game-container' },
]

describe('Game containers', () => {
  it.each(CONTAINERS)('$title renders its title inside its own container', ({ Component, title, className }) => {
    const { container } = render(<Component />)
    const heading = screen.getByRole('heading', { level: 3, name: title })
    expect(heading).toBeInTheDocument()
    expect(container.firstChild).toHaveClass(className)
    expect(container.firstChild).toContainElement(heading)
  })
})
