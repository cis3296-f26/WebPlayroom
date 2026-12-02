import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import crossedShotguns from './assets/buckshot-crossed-shotguns.png'

function GameHub({ connect4Theme = false, poolTheme = false, buckshotTheme = false, snakeTheme = false, countryTheme = false }) {
  const board = useRef(null)
  const drag = useRef(null)

  useLayoutEffect(() => {
    const view = board.current
    view.scrollLeft = view.clientWidth
    view.scrollTop = view.clientHeight

    if (connect4Theme) {
      const colors = ['#ed3434', '#ffda35']
      const dots = []
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const color = colors[Math.floor(Math.random() * 2)]
          dots.push(`radial-gradient(circle at ${col * 40 + 20}px ${row * 40 + 20}px, ${color} 8px, transparent 9px)`)
        }
      }
      view.querySelector('.hub-links').style.backgroundImage = dots.join(',')
      view.querySelectorAll('.game-button').forEach(button => {
        button.style.backgroundColor = colors[Math.floor(Math.random() * 2)]
      })
    }

    if (poolTheme) {
      const canvas = document.createElement('canvas')
      canvas.width = 1000
      canvas.height = 800
      const ctx = canvas.getContext('2d')
      const colors = ['#f5ce25', '#2456cd', '#dc3030', '#8136a6', '#f18b22', '#198547', '#8b2538', '#111']
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 13px Arial'
      const balls = [[8, 110, 130], [10, 480, 90], [5, 860, 180], [1, 250, 420], [12, 690, 390], [9, 100, 690], [3, 490, 680], [14, 880, 650]]

      for (const [number, x, y] of balls) {
        ctx.save()
        ctx.shadowColor = '#001e16'
        ctx.shadowBlur = 14
        ctx.shadowOffsetY = 7
        ctx.beginPath()
        ctx.arc(x, y, 24, 0, Math.PI * 2)
        ctx.fillStyle = number > 8 ? 'white' : colors[(number - 1) % 8]
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.clip()
        if (number > 8) {
          ctx.fillStyle = colors[number - 9]
          ctx.fillRect(x - 24, y - 12, 48, 24)
        }
        const shine = ctx.createRadialGradient(x - 10, y - 12, 2, x, y, 25)
        shine.addColorStop(0, '#ffffff99')
        shine.addColorStop(0.45, '#ffffff00')
        shine.addColorStop(1, '#00000066')
        ctx.fillStyle = shine
        ctx.fillRect(x - 24, y - 24, 48, 48)
        ctx.beginPath()
        ctx.arc(x, y, 9, 0, Math.PI * 2)
        ctx.fillStyle = '#fffdf2'
        ctx.fill()
        ctx.fillStyle = 'black'
        ctx.fillText(number, x, y)
        ctx.restore()
      }
      view.querySelector('.hub-links').style.backgroundImage = `url(${canvas.toDataURL()}), radial-gradient(ellipse, #1b604b, #103c31)`
    }

    if (buckshotTheme) {
      const canvas = document.createElement('canvas')
      canvas.width = 900
      canvas.height = 700
      const ctx = canvas.getContext('2d')
      ctx.globalAlpha = 0.65
      for (let i = 0; i < 48; i++) {
        ctx.save()
        ctx.translate(Math.random() * 900, Math.random() * 700)
        ctx.rotate(Math.random() * Math.PI * 2)
        ctx.fillStyle = i % 2 === 0 ? '#963e30' : '#8e8b73'
        ctx.fillRect(-7, -17, 14, 29)
        ctx.fillStyle = '#171912'
        ctx.fillRect(-7, -17, 14, 3)
        ctx.fillStyle = '#aa8c50'
        ctx.fillRect(-9, 12, 18, 6)
        ctx.restore()
      }
      view.querySelector('.hub-links').style.backgroundImage = `url(${canvas.toDataURL()}), repeating-linear-gradient(0deg, #00000016 0 1px, transparent 1px 3px)`
    }

    if (snakeTheme) {
      const canvas = document.createElement('canvas')
      canvas.width = 1000
      canvas.height = 700
      const ctx = canvas.getContext('2d')
      const snakes = [[100, 100], [680, 140], [260, 510], [780, 540]]
      const body = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [3, 2]]
      snakes.forEach(([x, y], index) => {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(index * Math.PI / 2)
        for (const [col, row] of body) {
          ctx.fillStyle = '#4caf50'
          ctx.fillRect(col * 20, row * 20, 18, 18)
          ctx.fillStyle = '#98d875'
          ctx.fillRect(col * 20 + 3, row * 20 + 2, 12, 3)
        }
        ctx.fillStyle = '#efffd8'
        ctx.fillRect(72, 43, 4, 4)
        ctx.fillRect(72, 51, 4, 4)
        ctx.fillStyle = '#142819'
        ctx.fillRect(74, 44, 2, 2)
        ctx.fillRect(74, 52, 2, 2)
        ctx.restore()
      })
      for (const [x, y] of [[360, 160], [870, 300], [120, 390], [530, 450], [640, 620], [400, 660]]) {
        ctx.fillStyle = '#d95047'
        ctx.fillRect(x, y, 20, 16)
        ctx.fillRect(x + 3, y - 3, 14, 22)
        ctx.fillStyle = '#f28a72'
        ctx.fillRect(x + 4, y + 2, 4, 5)
        ctx.fillStyle = '#a2cf71'
        ctx.fillRect(x + 10, y - 10, 3, 7)
        ctx.fillRect(x + 13, y - 10, 7, 4)
      }
      view.querySelector('.hub-links').style.backgroundImage = `url(${canvas.toDataURL()}), linear-gradient(#8fb56512 1px, transparent 1px), linear-gradient(90deg, #8fb56512 1px, transparent 1px)`
    }

    if (countryTheme) {
      const canvas = document.createElement('canvas')
      canvas.width = 960
      canvas.height = 720
      const ctx = canvas.getContext('2d')
      const flags = [
        { colors: ['#0055a4', '#fff', '#ef4135'], vertical: true }, // France
        { colors: ['#009246', '#fff', '#ce2b37'], vertical: true }, // Italy
        { colors: ['#111', '#dd0000', '#ffce00'] }, // Germany
        { colors: ['#ae1c28', '#fff', '#21468b'] }, // Netherlands
        { colors: ['#111', '#fdda24', '#ef3340'], vertical: true }, // Belgium
        { colors: ['#169b62', '#fff', '#ff883e'], vertical: true }, // Ireland
        { colors: ['#0057b7', '#ffd700'] }, // Ukraine
        { colors: ['#fff'], circle: true }, // Japan
        { colors: ['#fff', '#dc143c'] }, // Poland
        { colors: ['#ed2939', '#fff', '#ed2939'] }, // Austria
        { colors: ['#fdb913', '#006a44', '#c1272d'] }, // Lithuania
        { colors: ['#4891d9', '#111', '#fff'] }, // Estonia
        { colors: ['#fff', '#00966e', '#d62612'] }, // Bulgaria
        { colors: ['#008751', '#fff', '#008751'], vertical: true }, // Nigeria
        { colors: ['#002b7f', '#fcd116', '#ce1126'], vertical: true }, // Romania
      ]
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 6; col++) {
          const flag = flags[(row * 6 + col) % flags.length]
          const x = col * 160 + 48 + (row % 2) * 32
          const y = row * 120 + 48
          const count = flag.colors.length
          ctx.save()
          ctx.beginPath()
          ctx.roundRect(x, y, 30, 20, 3)
          ctx.clip()
          flag.colors.forEach((color, i) => {
            ctx.fillStyle = color
            if (flag.vertical) ctx.fillRect(x + i * 30 / count, y, 30 / count, 20)
            else ctx.fillRect(x, y + i * 20 / count, 30, 20 / count)
          })
          if (flag.circle) {
            ctx.fillStyle = '#bc002d'
            ctx.beginPath()
            ctx.arc(x + 15, y + 10, 5, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.restore()
          ctx.strokeStyle = '#00000018'
          ctx.beginPath()
          ctx.roundRect(x, y, 30, 20, 3)
          ctx.stroke()
        }
      }
      view.querySelector('.hub-links').style.backgroundImage = `url(${canvas.toDataURL()})`
    }
  }, [connect4Theme, poolTheme, buckshotTheme, snakeTheme, countryTheme])

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return

    const view = event.currentTarget
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: view.scrollLeft,
      scrollTop: view.scrollTop,
      moved: false,
    }
    event.target.setPointerCapture?.(event.pointerId)
  }

  function moveDrag(event) {
    const start = drag.current
    if (!start || start.pointerId !== event.pointerId) return

    const moveX = event.clientX - start.startX
    const moveY = event.clientY - start.startY
    if (!start.moved && Math.hypot(moveX, moveY) < 5) return

    const view = event.currentTarget
    start.moved = true
    view.scrollLeft = start.scrollLeft - moveX
    view.scrollTop = start.scrollTop - moveY
  }

  return (
    <div
      className={'game-container' + (connect4Theme ? ' connect4-theme' : '') + (poolTheme ? ' pool-theme' : '') + (buckshotTheme ? ' buckshot-theme' : '') + (snakeTheme ? ' snake-theme' : '') + (countryTheme ? ' country-theme' : '')}
      ref={board}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onLostPointerCapture={event => {
        const start = drag.current
        if (start && start.pointerId === event.pointerId) {
          start.pointerId = null
        }
      }}
      onDragStart={event => event.preventDefault()}
      onClickCapture={event => {
        if (event.detail && drag.current && drag.current.moved) {
          event.preventDefault()
        }
      }}
    >
      <div className="hub-links">
        <div style={{ gridArea: '2 / 2' }}>
          <h2>WebPlayroom</h2>
          {buckshotTheme && <img className="crossed-shotguns" src={crossedShotguns} alt="" draggable="false" />}
          <p>Drag around and choose a game to play.</p>
        </div>
        <Link to="/snake" className="game-button" style={{ gridArea: '1 / 1' }}>Snake</Link>
        <Link to="/pool" className="game-button" style={{ gridArea: '1 / 3' }}>8-Ball Pool</Link>
        <Link to="/connect4" className="game-button" style={{ gridArea: '2 / 1' }}>Connect 4</Link>
        <Link to="/buckshotRouletteLitePlus" className="game-button" style={{ gridArea: '2 / 3' }}>Buckshot Roulette Lite Plus</Link>
        <Link to="/countryQuest" className="game-button" style={{ gridArea: '1 / 2' }}>Country Quest</Link>
      </div>
    </div>
  )
}

export default GameHub
