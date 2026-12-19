import { useCallback, useEffect, useRef, useState } from 'react'
import { useOs } from '../kernel/os'
import { readScores, submitScore } from '../kernel/scores'

const N = 20
const SIZE = 400
const CELL = SIZE / N

type P = { x: number; y: number }
type Status = 'ready' | 'running' | 'paused' | 'over'

const DIRS: Record<string, P> = {
  ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 },
}

const start = (): P[] => [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }]

function spawnFood(snake: P[]): P {
  const free: P[] = []
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (!snake.some((s) => s.x === x && s.y === y)) free.push({ x, y })
  return free[Math.floor(Math.random() * free.length)]
}

export function Snake() {
  const accent = useOs((s) => s.accent)
  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const snake = useRef<P[]>(start())
  const dir = useRef<P>({ x: 1, y: 0 })
  const queue = useRef<P[]>([])
  const food = useRef<P>(spawnFood(snake.current))
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(() => readScores().snake ?? 0)
  const [status, setStatus] = useState<Status>('ready')
  const speed = Math.max(60, 130 - score * 3)

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#080304'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.strokeStyle = 'rgba(224, 49, 95, 0.06)'
    for (let i = 1; i < N; i++) {
      ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, SIZE); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(SIZE, i * CELL); ctx.stroke()
    }
    const f = food.current
    ctx.shadowColor = '#ff8fa3'
    ctx.shadowBlur = 14
    ctx.fillStyle = '#ff8fa3'
    ctx.beginPath()
    ctx.arc(f.x * CELL + CELL / 2, f.y * CELL + CELL / 2, CELL / 2 - 4, 0, Math.PI * 2)
    ctx.fill()
    snake.current.forEach((p, i) => {
      ctx.shadowColor = accent
      ctx.shadowBlur = i === 0 ? 16 : 6
      ctx.globalAlpha = i === 0 ? 1 : Math.max(0.35, 0.9 - i * 0.03)
      ctx.fillStyle = accent
      ctx.fillRect(p.x * CELL + 2, p.y * CELL + 2, CELL - 4, CELL - 4)
    })
    ctx.globalAlpha = 1
    ctx.shadowBlur = 0
  }, [accent])

  const reset = () => {
    snake.current = start()
    dir.current = { x: 1, y: 0 }
    queue.current = []
    food.current = spawnFood(snake.current)
    setScore(0)
    setStatus('running')
    box.current?.focus()
  }

  useEffect(draw, [draw, status])

  useEffect(() => {
    if (status !== 'running') return
    const id = setInterval(() => {
      const next = queue.current.shift()
      if (next) dir.current = next
      const head = snake.current[0]
      const h = { x: head.x + dir.current.x, y: head.y + dir.current.y }
      const body = snake.current.slice(0, -1)
      if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || body.some((p) => p.x === h.x && p.y === h.y)) {
        setStatus('over')
        const final = snake.current.length - 3
        if (final > 0 && submitScore('snake', final, 'high', 'Snake')) setBest(final)
        return
      }
      const ate = h.x === food.current.x && h.y === food.current.y
      snake.current = [h, ...(ate ? snake.current : snake.current.slice(0, -1))]
      if (ate) {
        food.current = spawnFood(snake.current)
        setScore((s) => s + 1)
      }
      draw()
    }, speed)
    return () => clearInterval(id)
  }, [status, speed, draw])

  const onKey = (e: React.KeyboardEvent) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (key === ' ') {
      e.preventDefault()
      if (status === 'running') setStatus('paused')
      else if (status === 'paused') setStatus('running')
      else reset()
      return
    }
    if (key === 'r') return reset()
    const d = DIRS[key]
    if (!d) return
    e.preventDefault()
    if (status === 'ready' || status === 'over') reset()
    const last = queue.current[queue.current.length - 1] ?? dir.current
    if (last.x + d.x === 0 && last.y + d.y === 0) return
    if (queue.current.length < 3) queue.current.push(d)
  }

  const message =
    status === 'ready' ? 'Press an arrow key or Space to start' : status === 'paused' ? 'Paused — Space to resume' : status === 'over' ? `Game over · ${score} — Space to retry` : null

  return (
    <div className="game" ref={box} tabIndex={0} onKeyDown={onKey} autoFocus aria-label="Snake game. Arrow keys or WASD to move, Space to pause.">
      <div className="game-hud">
        <span>SCORE <b>{score}</b></span>
        <span>BEST <b>{best}</b></span>
        <span>SPEED <b>{Math.round((130 - speed) / 7) + 1}</b></span>
        <span className="spacer" />
        <button className="small" onClick={() => (status === 'running' ? setStatus('paused') : status === 'paused' ? setStatus('running') : reset())}>
          {status === 'running' ? 'Pause' : status === 'paused' ? 'Resume' : 'Start'}
        </button>
      </div>
      <div className="game-stage">
        <canvas ref={canvas} width={SIZE} height={SIZE} className="game-canvas" />
        {message && <div className="game-overlay">{message}</div>}
      </div>
      <div className="statusbar">
        <span>←↑→↓ / WASD move · Space pause · R restart</span>
        <span>scores → ~/Games/scores.json</span>
      </div>
    </div>
  )
}
