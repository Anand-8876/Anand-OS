import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { useOs, TASKBAR_HEIGHT, TOPBAR_HEIGHT, type Win } from '../kernel/os'
import { Icon } from './Icon'
import { getApp } from '../kernel/registry'

type Zone = 'left' | 'right' | 'max' | null
type Edge = 'r' | 'b' | 'rb' | 'l' | 'lb'

const MIN_W = 320
const MIN_H = 200

function track(onMove: (e: PointerEvent) => void, onUp?: (e: PointerEvent) => void) {
  document.body.classList.add('dragging')
  const up = (e: PointerEvent) => {
    document.body.classList.remove('dragging')
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', up)
    onUp?.(e)
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', up)
}

export function Window({ win }: { win: Win }) {
  const app = getApp(win.appId)
  const focused = useOs((s) => s.focused === win.pid)
  const { focus, close, minimize, toggleMax, update } = useOs.getState()
  const [zone, setZone] = useState<Zone>(null)

  if (!app) return null
  const App = app.component

  const startDrag = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    focus(win.pid)
    const sx = e.clientX
    const sy = e.clientY
    let ox = win.x
    let oy = win.y
    let detached = !(win.maximized || win.snapped)
    let current: Zone = null

    track(
      (ev) => {
        if (!detached) {
          if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return
          ox = ev.clientX - win.w / 2
          oy = Math.max(0, ev.clientY - TOPBAR_HEIGHT - 18)
          detached = true
          update(win.pid, { maximized: false, snapped: null, x: ox, y: oy })
          return
        }
        const vw = window.innerWidth
        const x = Math.min(vw - 80, Math.max(80 - win.w, ox + ev.clientX - sx))
        const y = Math.min(window.innerHeight - TASKBAR_HEIGHT - TOPBAR_HEIGHT - 40, Math.max(0, oy + ev.clientY - sy))
        update(win.pid, { x, y })
        current = ev.clientX <= 3 ? 'left' : ev.clientX >= vw - 4 ? 'right' : ev.clientY <= TOPBAR_HEIGHT + 3 ? 'max' : null
        setZone(current)
      },
      () => {
        if (current === 'max') update(win.pid, { maximized: true, snapped: null })
        else if (current) update(win.pid, { snapped: current, maximized: false })
        setZone(null)
      },
    )
  }

  const startResize = (edge: Edge) => (e: ReactPointerEvent) => {
    e.stopPropagation()
    focus(win.pid)
    const sx = e.clientX
    const sy = e.clientY
    const { x, w, h } = win
    track((ev) => {
      const dx = ev.clientX - sx
      const dy = ev.clientY - sy
      const patch: Partial<Win> = {}
      if (edge.includes('r')) patch.w = Math.max(MIN_W, w + dx)
      if (edge.includes('l')) {
        const nw = Math.max(MIN_W, w - dx)
        patch.w = nw
        patch.x = x + (w - nw)
      }
      if (edge.includes('b')) patch.h = Math.max(MIN_H, h + dy)
      update(win.pid, patch)
    })
  }

  const docked = win.maximized || win.snapped
  const style: CSSProperties = docked
    ? { zIndex: win.z }
    : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }
  const classes = [
    'window',
    focused && 'active',
    win.minimized && 'minimized',
    win.maximized && 'maximized',
    win.snapped && `snapped-${win.snapped}`,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <>
      <div className={classes} style={style} onPointerDownCapture={() => focus(win.pid)}>
        <div className="titlebar" onPointerDown={startDrag} onDoubleClick={() => toggleMax(win.pid)}>
          <Icon name={app.icon} size={15} className="titlebar-icon" />
          <span className="titlebar-title">{win.title}</span>
          <span className="titlebar-pid">[PID {win.pid}]</span>
          <div className="window-controls">
            <button aria-label="Minimize" onClick={() => minimize(win.pid)}>
              <svg viewBox="0 0 10 10"><path d="M1 5h8" /></svg>
            </button>
            <button aria-label="Maximize" onClick={() => toggleMax(win.pid)}>
              <svg viewBox="0 0 10 10">
                {docked ? <path d="M2.5 1.5h6v6M1.5 3h5.5v5.5H1.5z" /> : <rect x="1.5" y="1.5" width="7" height="7" />}
              </svg>
            </button>
            <button aria-label="Close" className="close" onClick={() => close(win.pid)}>
              <svg viewBox="0 0 10 10"><path d="M2 2l6 6M8 2l-6 6" /></svg>
            </button>
          </div>
        </div>
        <div className="window-body">
          <App pid={win.pid} args={win.args} />
        </div>
        {!docked && (
          <>
            <div className="resize r" onPointerDown={startResize('r')} />
            <div className="resize l" onPointerDown={startResize('l')} />
            <div className="resize b" onPointerDown={startResize('b')} />
            <div className="resize rb" onPointerDown={startResize('rb')} />
            <div className="resize lb" onPointerDown={startResize('lb')} />
          </>
        )}
      </div>
      {zone && <div className={`snap-preview ${zone}`} />}
    </>
  )
}
