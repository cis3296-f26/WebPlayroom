import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Text } from 'pixi.js'
import Buckshot from '../game_containers/Buckshot/BuckshotContainer.jsx'
import { BuckshotGame } from '../GameLogic/BRLP_Logic/buckshotLogic.js'
import { Beer, Cigarettes, Duplicator, MagnifyingGlass } from '../GameLogic/BRLP_Logic/Items/Items.js'
import { Stage } from '../game_containers/Buckshot/pixi/Stage.js'
import { TEXTURES } from '../game_containers/Buckshot/pixi/config.js'

const { apps } = vi.hoisted(() => ({ apps: [] }))

// Keep Pixi's display tree and pointer events. Only replace the pieces
// that need a GPU or real font measurements in the browser.
vi.mock('pixi.js', async importOriginal => {
  const pixi = await importOriginal()
  return {
    ...pixi,
    Text: class extends pixi.Sprite {
      constructor({ text, style }) {
        super(pixi.Texture.EMPTY)
        this.text = text
        this.style = style
      }

      get width() { return this.text.length * this.style.fontSize / 2 }
      get height() { return this.style.fontSize }
    },
    Application: class {
      stage = new pixi.Container()
      canvas = document.createElement('canvas')
      callbacks = new Map()
      ticker = {
        FPS: 60,
        add: (fn, context) => this.callbacks.set(fn, context),
        remove: fn => this.callbacks.delete(fn),
      }
      renderer = {
        resolution: 1,
        resize: vi.fn(),
        generateTexture: vi.fn(() => new pixi.Texture({ source: new pixi.TextureSource({ width: 50, height: 50 }) })),
      }
      async init(options) {
        this.renderer.resolution = options.resolution
        apps.push(this)
      }

      destroy() {
        this.canvas.remove()
        this.stage.destroy({ children: true })
      }

      tick() {
        for (const [fn, context] of this.callbacks) fn.call(context, { deltaMS: 1000 })
      }
    },
  }
})

function stubImages() {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    headers: { get: () => 'image/png' },
    blob: async () => new Blob(),
  })))
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 100, height: 80, close() {} })))
}

function nodes(root) {
  return [root, ...(root.children ?? []).flatMap(nodes)]
}

function findText(root, value) {
  return nodes(root).find(node => node instanceof Text && node.text === value)
}

function tap(app, label) {
  const text = findText(app.stage, label)
  expect(text, label).toBeDefined()
  text.parent.emit('pointertap')
}

async function tick(app, count) {
  await act(async () => {
    for (let i = 0; i < count; i++) {
      app.tick()
      await Promise.resolve()
    }
  })
}

async function advance(app, ready) {
  await act(async () => {
    for (let i = 0; i < 380 && !ready(); i++) {
      app.tick()
      await Promise.resolve()
    }
  })
  expect(Boolean(ready()), 'the game reached the expected screen').toBe(true)
}

async function openGame() {
  stubImages()
  const started = vi.spyOn(BuckshotGame.prototype, 'start')
  const gunAccess = vi.spyOn(Stage.prototype, 'setShotgunEnabled')
  const view = render(<Buckshot />)
  await act(async () => {})
  const app = apps.at(-1)
  await advance(app, () => findText(app.stage, 'START'))
  tap(app, 'START')
  const stage = gunAccess.mock.instances[0]
  await advance(app, () => stage.shotgunEnabled && stage.turnText.text === 'YOUR TURN')
  return { ...view, app, stage, started, game: started.mock.instances[0] }
}

afterEach(() => {
  cleanup()
  apps.length = 0
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Buckshot visual game', () => {
  it('loads the title, starts the round, saves notes and cleans up on exit', async () => {
    const { app, container, unmount } = await openGame()
    expect(container).toContainElement(app.canvas)
    const notes = screen.getByRole('textbox')
    fireEvent.change(notes, { target: { value: 'Remember the blank shell' } })
    expect(localStorage.getItem('buckshot.notes')).toBe('Remember the blank shell')

    fireEvent.click(screen.getByRole('button', { name: 'Clear notes' }))
    expect(notes).toHaveValue('')
    fireEvent.keyDown(window, { code: 'KeyD' })
    await advance(app, () => nodes(app.stage).some(node => node.text?.startsWith('FPS')))
    unmount()
    expect(app.canvas.isConnected).toBe(false)
    expect(app.callbacks.size).toBe(0)
  })

  it.each(['KEEP $70,000', 'DOUBLE OR NOTHING'])('shows the prize after both latches and handles %s', async choice => {
    const { app, game, stage, started } = await openGame()
    game.dealer.health = 1
    game.shotgun.chamber = ['live', 'blank']

    stage.gun.emit('pointertap')
    await advance(app, () => findText(app.stage, 'SHOOT DEALER').parent.parent.visible)
    tap(app, 'SHOOT DEALER')
    await advance(app, () => findText(app.stage, 'CLICK BOTH LATCHES'))
    expect(game.winner).toBe('player')
    expect(game.dealer.health).toBe(0)

    const prompt = findText(app.stage, 'CLICK BOTH LATCHES')
    const latches = prompt.parent.children.filter(node => node.eventMode === 'static')
    expect(latches).toHaveLength(2)
    latches[0].emit('pointertap')
    latches[0].emit('pointertap')
    await tick(app, 30)
    expect(findText(app.stage, 'CLICK BOTH LATCHES')).toBe(prompt)
    expect(findText(app.stage, 'CONGRATULATIONS')).toBeUndefined()
    latches[1].emit('pointertap')
    await advance(app, () => findText(app.stage, 'KEEP $70,000'))
    expect(findText(app.stage, 'CONGRATULATIONS')).toBeDefined()
    expect(findText(app.stage, '1  (1 live, 0 blank)')).toBeDefined()
    tap(app, choice)
    await advance(app, () => started.mock.instances.length === 2 && stage.shotgunEnabled)
    const nextRound = started.mock.instances[1]
    expect(nextRound).not.toBe(game)
    expect(nextRound.player.health).toBe(nextRound.player.maxHealth)

    if (choice === 'DOUBLE OR NOTHING') {
      expect(nextRound.round).toBe(2)
      nextRound.dealer.health = 1
      nextRound.shotgun.chamber = ['live', 'blank']
      stage.gun.emit('pointertap')
      await advance(app, () => stage.aim.visible)
      tap(app, 'SHOOT DEALER')
      await advance(app, () => findText(app.stage, 'YOU COULD WIN $140,000'))
      expect(findText(app.stage, 'Double or nothing for $280,000?')).toBeDefined()
    } else {
      expect(nextRound.round).toBe(1)
    }
  })

  it('shows the loss screen and starts over when the player tries again', async () => {
    const { app, game, stage } = await openGame()
    game.player.health = 1
    game.shotgun.chamber = ['live', 'blank']
    stage.gun.emit('pointertap')
    await advance(app, () => findText(app.stage, 'SHOOT SELF').parent.parent.visible)
    tap(app, 'SHOOT SELF')
    await advance(app, () => findText(app.stage, 'TRY AGAIN'))
    expect(game.winner).toBe('dealer')
    expect(findText(app.stage, 'GAME OVER')).toBeDefined()
    expect(findText(app.stage, 'SHELLS LEFT IN THE CHAMBER (next shell first)')).toBeDefined()
    tap(app, 'TRY AGAIN')
    await advance(app, () => findText(app.stage, 'YOUR TURN') && !findText(app.stage, 'GAME OVER'))
  })

  it('shows item help, stages a copy, and keeps the player in control after putting the gun down', async () => {
    const duplicate = new Duplicator()
    const beer = new Beer()
    vi.spyOn(BuckshotGame.prototype, 'dealItems').mockImplementation(function () {
      this.player.addItem(duplicate)
      this.player.addItem(beer)
      this.log.emit('ITEMS_DEALT', { target: 'player', items: this.player.inventory.map(item => item.describe()) })
    })
    const { app, game, stage } = await openGame()
    const duplicatorButton = stage.items.get(duplicate.uid).top
    duplicatorButton.emit('pointerover')
    expect(stage.tooltip.container.visible).toBe(true)
    expect(stage.tooltip.title.text).toBe('Duplicator')
    duplicatorButton.emit('pointerout')
    await advance(app, () => !stage.tooltip.container.visible)

    duplicatorButton.emit('pointertap')
    expect(stage.pickPrompt.visible).toBe(true)
    tap(app, 'CANCEL')
    expect(stage.pickPrompt.visible).toBe(false)
    duplicatorButton.emit('pointertap')
    stage.items.get(beer.uid).top.emit('pointertap')
    await advance(app, () => stage.shotgunEnabled)
    expect(game.player.inventory.map(item => item.id)).toEqual(['beer', 'beer'])
    expect(stage.items.size).toBe(2)
    expect(stage.getItemOwner(duplicate.uid)).toBeNull()

    game.shotgun.chamber = ['live', 'blank']
    stage.items.get(beer.uid).top.emit('pointertap')
    await advance(app, () => stage.shotgunEnabled)
    expect(game.shotgun.chamber).toEqual(['blank'])
    expect(stage.logText.text).toContain('Ejected a LIVE shell')

    stage.gun.emit('pointertap')
    await advance(app, () => stage.aim.visible)
    tap(app, 'PUT DOWN')
    await advance(app, () => stage.shotgunEnabled)
    expect(game.shotgun.chamber).toEqual(['blank'])
    expect(stage.aim.visible).toBe(false)
  })

  it('shows why an item is rejected and shows the result of a legal chamber peek', async () => {
    const cigarette = new Cigarettes()
    const glass = new MagnifyingGlass()
    vi.spyOn(BuckshotGame.prototype, 'dealItems').mockImplementation(function () {
      this.player.addItem(cigarette)
      this.player.addItem(glass)
      this.log.emit('ITEMS_DEALT', { target: 'player', items: this.player.inventory.map(item => item.describe()) })
    })
    const { app, game, stage } = await openGame()
    stage.items.get(cigarette.uid).top.emit('pointertap')
    await advance(app, () => stage.toastBox.text.text === 'You are already at full health')
    await advance(app, () => stage.shotgunEnabled)
    expect(stage.getItemOwner(cigarette.uid)).toBe('player')

    game.shotgun.chamber = ['blank', 'live']
    stage.items.get(glass.uid).top.emit('pointertap')
    await advance(app, () => findText(app.stage, 'SHELL 1: BLANK'))
    await advance(app, () => stage.shotgunEnabled)
    expect(stage.getItemOwner(glass.uid)).toBeNull()
    expect(game.shotgun.chamber).toEqual(['blank', 'live'])
  })

  it('uses placeholder textures when the server returns HTML instead of an image', async () => {
    stubImages()
    fetch.mockResolvedValue({ ok: true, headers: { get: () => 'text/html' } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<Buckshot />)
    await act(async () => {})
    const app = apps.at(-1)
    await advance(app, () => findText(app.stage, 'START'))
    expect(app.renderer.generateTexture).toHaveBeenCalledTimes(Object.keys(TEXTURES).length)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('shown as placeholders'))
  })
})
