import { useEffect, useState } from 'react'
import { useOs } from '../kernel/os'
import { getApp } from '../kernel/registry'
import { Icon } from './Icon'

export function Switcher() {
  const [state, setState] = useState<{ order: number[]; index: number } | null>(null)
  const windows = useOs((s) => s.windows)

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.code !== 'Backquote') return
      e.preventDefault()
      setState((cur) => {
        if (cur) return { ...cur, index: (cur.index + (e.shiftKey ? cur.order.length - 1 : 1)) % cur.order.length }
        const order = [...useOs.getState().windows].sort((a, b) => b.z - a.z).map((w) => w.pid)
        return order.length ? { order, index: order.length > 1 ? 1 : 0 } : null
      })
    }
    const onUp = (e: KeyboardEvent) => {
      if (e.key !== 'Alt') return
      setState((cur) => {
        if (cur) useOs.getState().focus(cur.order[cur.index])
        return null
      })
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
    }
  }, [])

  if (!state) return null

  return (
    <div className="switcher-backdrop">
      <div className="switcher" role="dialog" aria-label="Window switcher">
        {state.order.map((pid, i) => {
          const w = windows.find((x) => x.pid === pid)
          if (!w) return null
          return (
            <div key={pid} className={`switcher-card ${i === state.index ? 'active' : ''}`}>
              <Icon name={getApp(w.appId)?.icon ?? 'grid'} size={30} className="switcher-icon" />
              <span className="switcher-title">{w.title}</span>
              <span className="switcher-pid">PID {pid}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
