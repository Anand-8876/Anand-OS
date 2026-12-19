import { useEffect, useState } from 'react'
import { readScores, submitScore } from '../kernel/scores'
import { Icon } from '../wm/Icon'

type Cell = { mine: boolean; open: boolean; flag: boolean; n: number }
type Level = { id: string; label: string; w: number; h: number; mines: number }
type Status = 'ready' | 'playing' | 'won' | 'lost'

const LEVELS: Level[] = [
  { id: 'easy', label: 'Easy', w: 9, h: 9, mines: 10 },
  { id: 'medium', label: 'Medium', w: 12, h: 12, mines: 24 },
  { id: 'hard', label: 'Hard', w: 16, h: 16, mines: 40 },
]

const blank = (l: Level): Cell[] => Array.from({ length: l.w * l.h }, () => ({ mine: false, open: false, flag: false, n: 0 }))

function neighbours(i: number, l: Level): number[] {
  const x = i % l.w
  const y = Math.floor(i / l.w)
  const out: number[] = []
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      const nx = x + dx
      const ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < l.w && ny < l.h) out.push(ny * l.w + nx)
    }
  return out
}

function plant(l: Level, safe: number): Cell[] {
  const cells = blank(l)
  const banned = new Set([safe, ...neighbours(safe, l)])
  const pool = cells.map((_, i) => i).filter((i) => !banned.has(i))
  for (let k = 0; k < l.mines; k++) {
    const pick = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
    cells[pick].mine = true
  }
  cells.forEach((c, i) => (c.n = neighbours(i, l).filter((j) => cells[j].mine).length))
  return cells
}

function flood(cells: Cell[], start: number, l: Level) {
  const stack = [start]
  while (stack.length) {
    const i = stack.pop()!
    const c = cells[i]
    if (c.open || c.flag) continue
    c.open = true
    if (c.n === 0 && !c.mine) stack.push(...neighbours(i, l))
  }
}

const NUM_COLORS = ['', '#ff8fa3', '#e0315f', '#ffb020', '#ff6487', '#ff4444', '#ffe8ec', '#c28b96', '#ffffff']

export function Mines() {
  const [level, setLevel] = useState(LEVELS[0])
  const [cells, setCells] = useState(() => blank(LEVELS[0]))
  const [status, setStatus] = useState<Status>('ready')
  const [startedAt, setStartedAt] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [flagMode, setFlagMode] = useState(false)
  const [best, setBest] = useState(() => readScores())

  useEffect(() => {
    if (status !== 'playing') return
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 250)
    return () => clearInterval(id)
  }, [status, startedAt])

  const restart = (l = level) => {
    setLevel(l)
    setCells(blank(l))
    setStatus('ready')
    setElapsed(0)
  }

  const finish = (next: Cell[], won: boolean) => {
    if (won) {
      next.forEach((c) => c.mine && (c.flag = true))
      const secs = Math.max(1, Math.floor((Date.now() - startedAt) / 1000))
      setElapsed(secs)
      if (submitScore(`mines-${level.id}`, secs, 'low', `Mines (${level.label})`)) setBest(readScores())
    } else next.forEach((c) => c.mine && (c.open = true))
    setStatus(won ? 'won' : 'lost')
  }

  const reveal = (i: number) => {
    if (status === 'won' || status === 'lost') return
    let next = cells.map((c) => ({ ...c }))
    if (status === 'ready') {
      next = plant(level, i)
      setStatus('playing')
      setStartedAt(Date.now())
    }
    const c = next[i]
    if (c.flag) return
    if (c.open && c.n > 0) {
      const around = neighbours(i, level)
      if (around.filter((j) => next[j].flag).length === c.n) around.forEach((j) => !next[j].flag && flood(next, j, level))
    } else flood(next, i, level)
    if (next.some((x) => x.open && x.mine)) {
      setCells(next)
      return finish(next, false)
    }
    setCells(next)
    if (next.every((x) => x.mine || x.open)) finish(next, true)
  }

  const flag = (i: number) => {
    if (status !== 'playing' || cells[i].open) return
    setCells(cells.map((c, j) => (j === i ? { ...c, flag: !c.flag } : c)))
  }

  const flags = cells.filter((c) => c.flag).length
  const bestTime = best[`mines-${level.id}`]

  return (
    <div className="game mines">
      <div className="game-hud">
        <span>MINES <b>{level.mines - flags}</b></span>
        <span>TIME <b>{elapsed}s</b></span>
        <span>BEST <b>{bestTime ? `${bestTime}s` : '—'}</b></span>
        <span className="spacer" />
        {LEVELS.map((l) => (
          <button key={l.id} className={`small ${l.id === level.id ? 'primary' : ''}`} onClick={() => restart(l)}>
            {l.label}
          </button>
        ))}
        <button className={`small ${flagMode ? 'primary' : ''}`} aria-pressed={flagMode} onClick={() => setFlagMode((f) => !f)} title="Flag mode for touch screens">
          <Icon name="flag" size={13} />
        </button>
      </div>
      <div className="game-stage">
        <div className="mine-grid" style={{ gridTemplateColumns: `repeat(${level.w}, var(--cell))`, ['--cell' as string]: level.w > 12 ? '24px' : '30px' }} onContextMenu={(e) => e.preventDefault()}>
          {cells.map((c, i) => (
            <button
              key={i}
              className={`mine-cell ${c.open ? 'open' : ''} ${c.open && c.mine ? 'boom' : ''}`}
              aria-label={c.open ? (c.mine ? 'mine' : `${c.n} adjacent mines`) : c.flag ? 'flagged' : 'hidden'}
              onClick={() => (flagMode ? flag(i) : reveal(i))}
              onContextMenu={(e) => {
                e.preventDefault()
                flag(i)
              }}
            >
              {c.open ? (c.mine ? <Icon name="mine" size={14} /> : c.n ? <span style={{ color: NUM_COLORS[c.n] }}>{c.n}</span> : null) : c.flag ? <Icon name="flag" size={13} /> : null}
            </button>
          ))}
        </div>
        {(status === 'won' || status === 'lost') && (
          <div className="game-overlay">
            {status === 'won' ? `Cleared in ${elapsed}s` : 'Boom.'}
            <button className="primary small" onClick={() => restart()}>Play again</button>
          </div>
        )}
      </div>
      <div className="statusbar">
        <span>Click reveal · right-click flag · click a number to chord</span>
        <span>first click is always safe</span>
      </div>
    </div>
  )
}
