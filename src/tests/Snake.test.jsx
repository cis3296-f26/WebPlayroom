
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Snake from '../game_containers/Snake.jsx'

const { applications } = vi.hoisted(() => ({
  applications: [],
}))

vi.mock('pixi.js', () => {
  class Graphics {
    roundRect() { return this }
    circle() { return this }
    ellipse() { return this }
    rect() { return this }
    fill() { return this }
  }

  class Sprite {
    constructor(texture) {
      this.texture = texture
      this.anchor = { set: vi.fn() }
      this.x = 0
      this.y = 0
      this.width = 0
      this.height = 0
      this.rotation = 0
    }
  }

  class Application {
    constructor() {
      this.canvas = document.createElement('canvas')
      this.stage = { addChild: vi.fn() }
      this.renderer = {
        generateTexture: vi.fn(() => ({})),
      }
      this.ticker = {
        add: (callback) => {
          this.gameLoop = callback
        },
      }
      this.destroy = vi.fn()
      applications.push(this)
    }

    async init() {}
  }

  return { Application, Graphics, Sprite }
})

beforeEach(() => {
  applications.length = 0
})

afterEach(() => vi.restoreAllMocks())

async function getGame() {
  await waitFor(() => {
    expect(applications.length).toBeGreaterThan(0)
    expect(applications[applications.length - 1].gameLoop).toBeDefined()
  })

  return applications[applications.length - 1]
}

function pressSpace() {
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      code: 'Space',
      key: ' ',
      bubbles: true,
      cancelable: true,
    }),
  )
}

describe('Snake game settings', () => {
  it('starts with the default settings', () => {
    render(<Snake />)

    expect(screen.getByRole('heading', { name: 'Snake' })).toBeInTheDocument()
    expect(screen.getByText('Press Space to Start')).toBeInTheDocument()

    expect(screen.getByRole('button', { name: 'Classic' })).toHaveClass('selected')
    expect(screen.getByRole('button', { name: 'Medium' })).toHaveClass('selected')
    expect(screen.getByRole('button', { name: 'Normal' })).toHaveClass('selected')
    expect(screen.getByRole('button', { name: 'Off' })).toHaveClass('selected')
  })

  it('allows the player to select Classic or Timed mode', async () => {
    const user = userEvent.setup()
    render(<Snake />)

    await user.click(screen.getByRole('button', { name: 'Timed' }))

    expect(screen.getByRole('button', { name: 'Timed' })).toHaveClass('selected')
    expect(screen.getByText(/^Time:/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Classic' }))

    expect(screen.getByRole('button', { name: 'Classic' })).toHaveClass('selected')
  })

  it.each(['Small', 'Medium', 'Large'])(
    'allows the player to select the %s board size',
    async (size) => {
      const user = userEvent.setup()
      render(<Snake />)

      await user.click(screen.getByRole('button', { name: size }))

      expect(screen.getByRole('button', { name: size })).toHaveClass('selected')
    },
  )

  it.each(['Slow', 'Normal', 'Fast'])(
    'allows the player to select %s speed',
    async (speed) => {
      const user = userEvent.setup()
      render(<Snake />)

      await user.click(screen.getByRole('button', { name: speed }))

      expect(screen.getByRole('button', { name: speed })).toHaveClass('selected')
    },
  )

  it('allows the player to enable and disable obstacles', async () => {
    const user = userEvent.setup()
    render(<Snake />)

    await user.click(screen.getByRole('button', { name: 'On' }))

    expect(screen.getByRole('button', { name: 'On' })).toHaveClass('selected')

    await user.click(screen.getByRole('button', { name: 'Off' }))

    expect(screen.getByRole('button', { name: 'Off' })).toHaveClass('selected')
  })
})

describe('Snake gameplay', () => {
    it('starts the game when Space is pressed', async () => {
        render(<Snake />)
        await getGame()

        act(() => {
        pressSpace()
        })

        expect(screen.queryByText('Press Space to Start')).not.toBeInTheDocument()
        expect(screen.getByText('Score: 0')).toBeInTheDocument()
    })

    it('displays the timer when Timed mode is selected', async () => {
        const user = userEvent.setup()
        render(<Snake />)

        await user.click(screen.getByRole('button', { name: 'Timed' }))

        expect(screen.getByText((content, element) => {
        return element.classList.contains('snake-timer') &&
            element.textContent.replace(/\s/g, '') === 'Time:60s'
        })).toBeInTheDocument()
    })

    it('decreases the timer during Time Attack', async () => {
        const user = userEvent.setup()
        render(<Snake />)

        await user.click(screen.getByRole('button', { name: 'Timed' }))

        const game = await getGame()

        act(() => {
        pressSpace()
        game.gameLoop({ deltaMS: 1000 })
        })

        expect(screen.getByText((content, element) => {
            return element.classList.contains('snake-timer') &&
                element.textContent.replace(/\s/g, '') === 'Time:59s'
        })).toBeInTheDocument()
    })

    it('displays the wall collision game over message', async () => {
        const user = userEvent.setup()
        render(<Snake />)

        await user.click(screen.getByRole('button', { name: 'Small' }))

        const game = await getGame()

        act(() => {
        pressSpace()

        for (let i = 0; i < 5; i++) {
            game.gameLoop({ deltaMS: 150 })
        }
        })

        expect(screen.getByText('Game Over!')).toBeInTheDocument()
        expect(screen.getByText('You hit a wall')).toBeInTheDocument()
    })

    it('restarts the game and resets the score', async () => {
        const user = userEvent.setup()
        render(<Snake />)

        await user.click(screen.getByRole('button', { name: 'Small' }))

        const game = await getGame()

        act(() => {
            pressSpace()

            for (let i = 0; i < 5; i++) {
            game.gameLoop({ deltaMS: 150 })
            }
        })

        expect(screen.getByText('You hit a wall')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Play again' }))

        expect(screen.queryByText('Game Over!')).not.toBeInTheDocument()
        expect(screen.getByText('Score: 0')).toBeInTheDocument()
        expect(screen.getByText('Press Space to Start')).toBeInTheDocument()
    }) 
})

describe('Snake food and movement', () => {
  it('ignores turning around into the body and grows when it eats an apple', async () => {
    // Normal board starts at (7, 7), so put a regular apple one cell to the right.
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(8.5 / 14)
      .mockReturnValueOnce(7.5 / 14)
      .mockReturnValueOnce(0.8)
      .mockReturnValue(0.1)
    render(<Snake />)
    const game = await getGame()

    act(() => {
      pressSpace()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
      game.gameLoop({ deltaMS: 150 })
    })

    expect(screen.getByText('Score: 1')).toBeVisible()
    const segmentsAndFood = game.stage.addChild.mock.calls.map(([sprite]) => sprite)
    expect(segmentsAndFood).toHaveLength(5)
    expect(segmentsAndFood[0].x).toBe(8 * 24 + 12)
  })

  it('moves up on an arrow press and ends a timed game when the clock runs out', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1)
    const user = userEvent.setup()
    render(<Snake />)
    await user.click(screen.getByRole('button', { name: 'Timed' }))
    const game = await getGame()
    const head = game.stage.addChild.mock.calls[0][0]
    const y = head.y

    act(() => {
      pressSpace()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
      game.gameLoop({ deltaMS: 150 })
      expect(head.y).toBe(y - 24)
      game.gameLoop({ deltaMS: 60000 })
    })
    expect(screen.getByText('Time is up!')).toBeVisible()
  })
})
