import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import Pool from '../game_containers/Pool/Pool.jsx'
import {
  CUE_START_X, TABLE_CENTER_Y, TABLE_WIDTH, RAIL_WIDTH, MAX_PULL_DISTANCE, STEP_MS
} from '../game_containers/Pool/constants.js'

let frames
let time
let pageContext

// jsdom has no canvas renderer. Keep the game loop and drawing code running
// so we can check what gets drawn and how the game responds to input.
function canvasContext() {
  const ctx = {}
  for (const method of [
    'arc', 'beginPath', 'clearRect', 'clip', 'closePath', 'drawImage', 'ellipse',
    'fill', 'fillRect', 'fillText', 'lineTo', 'moveTo', 'putImageData', 'rect',
    'restore', 'roundRect', 'save', 'setLineDash', 'stroke', 'strokeRect',
    'transform', 'translate'
  ]) ctx[method] = vi.fn()
  ctx.createLinearGradient = ctx.createRadialGradient = () => ({ addColorStop() {} })
  ctx.createImageData = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
  return ctx
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  frames = new Map()
  time = 0
  let nextId = 0
  pageContext = canvasContext()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    return this.id === 'canvas' ? pageContext : canvasContext()
  })
  vi.stubGlobal('requestAnimationFrame', callback => {
    frames.set(++nextId, callback)
    return nextId
  })
  vi.stubGlobal('cancelAnimationFrame', id => frames.delete(id))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function step(count = 1) {
  act(() => {
    for (let i = 0; i < count; i++) {
      time += STEP_MS + 0.01
      const callbacks = [...frames.values()]
      frames.clear()
      for (const callback of callbacks) callback(time)
    }
  })
}

function openPool() {
  const page = render(<Pool />)
  const canvas = page.container.querySelector('canvas')
  Object.defineProperties(canvas, {
    clientWidth: { value: canvas.width },
    clientHeight: { value: canvas.height },
  })
  canvas.setPointerCapture = vi.fn()
  canvas.hasPointerCapture = () => true
  canvas.releasePointerCapture = vi.fn()
  step()
  return { ...page, canvas }
}

function pointer(canvas, event, x, y) {
  fireEvent(canvas, new MouseEvent(event, {
    bubbles: true, clientX: x + RAIL_WIDTH, clientY: y + RAIL_WIDTH,
  }))
}

describe('Pool on the table', () => {
  it('draws the table and every ball, then stops scheduling frames on unmount', () => {
    const { unmount } = openPool()
    const firstFrame = pageContext.drawImage.mock.calls
    expect(firstFrame).toHaveLength(17) // table, cue ball and 15 object balls
    const table = firstFrame[0][0]
    pageContext.drawImage.mockClear()
    step()
    expect(pageContext.drawImage).toHaveBeenCalledWith(table, 0, 0)
    unmount()
    expect(frames.size).toBe(0)
  })

  it('drags the cue ball to a legal spot and keeps it there after an illegal drop', () => {
    const { canvas } = openPool()
    const y = TABLE_CENTER_Y
    pointer(canvas, 'pointermove', CUE_START_X, y)
    expect(canvas.style.cursor).toBe('grab')
    pointer(canvas, 'pointerdown', CUE_START_X, y)
    pointer(canvas, 'pointermove', CUE_START_X - 45, y)
    pointer(canvas, 'pointermove', TABLE_WIDTH - 100, y)
    step()
    expect(canvas.style.cursor).toBe('grabbing')
    pointer(canvas, 'pointerup', TABLE_WIDTH - 100, y)
    pointer(canvas, 'pointermove', CUE_START_X - 45, y)
    expect(canvas.style.cursor).toBe('grab')
    expect(canvas.releasePointerCapture).toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Player 1 to break')
  })

  it('cancels a tiny or interrupted pull and resolves a real break after the balls stop', () => {
    const { canvas } = openPool()
    const x = CUE_START_X + 160
    const y = TABLE_CENTER_Y
    pointer(canvas, 'pointerdown', x, y)
    pointer(canvas, 'pointerup', x - 1, y)
    step(3)
    expect(screen.getByRole('status')).toHaveTextContent('Player 1 to break')

    pointer(canvas, 'pointerdown', x, y)
    pointer(canvas, 'pointermove', x - MAX_PULL_DISTANCE, y)
    step()
    pointer(canvas, 'pointercancel', x - MAX_PULL_DISTANCE, y)
    pointer(canvas, 'pointerup', x - MAX_PULL_DISTANCE, y)
    step(3)
    expect(screen.getByRole('status')).toHaveTextContent('Player 1 to break')

    pointer(canvas, 'pointerdown', x, y)
    pointer(canvas, 'pointermove', x - MAX_PULL_DISTANCE, y)
    pointer(canvas, 'pointerup', x - MAX_PULL_DISTANCE, y)
    step(420)
    expect(screen.getByRole('status')).not.toHaveTextContent('Player 1 to break')
    expect(canvas.releasePointerCapture).toHaveBeenCalledTimes(2)
  })

  it('resets the game when changing opponent or difficulty', () => {
    openPool()
    fireEvent.change(screen.getByLabelText('Opponent'), { target: { value: 'computer' } })
    expect(within(screen.getByRole('region', { name: 'Computer' })).getByText('Table open')).toBeVisible()
    expect(screen.getByLabelText('Difficulty')).toHaveValue('medium')
    fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: 'hard' } })
    expect(screen.getByLabelText('Difficulty')).toHaveValue('hard')
    expect(screen.getByRole('status')).toHaveTextContent(/to break/i)
    expect(frames.size).toBe(1)
  })
})
