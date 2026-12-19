import { useEffect, useState } from 'react'
import { useOs } from '../kernel/os'
import { getApp } from '../kernel/registry'
import { useNotify } from '../kernel/notify'
import { Icon } from './Icon'

type Panel = 'launcher' | 'palette' | 'notifications'

function Clock() {
  const [now, setNow] = useState(() => new Date())
  const lock = useOs((s) => s.lock)
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000)
    return () => clearInterval(id)
  }, [])
  return (
    <button className="clock" onClick={lock} aria-label="Lock screen" title="Lock screen">
      <span>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
      <span className="clock-date">{now.toLocaleDateString([], { day: '2-digit', month: 'short' }).toUpperCase()}</span>
    </button>
  )
}

function Sparkline() {
  const procs = useOs((s) => s.windows.length)
  const launch = useOs((s) => s.launch)
  const [points, setPoints] = useState<number[]>(() => Array.from({ length: 20 }, () => 20 + Math.random() * 20))
  useEffect(() => {
    const id = setInterval(() => {
      setPoints((p) => [...p.slice(1), Math.min(95, 12 + procs * 9 + Math.random() * 22)])
    }, 1200)
    return () => clearInterval(id)
  }, [procs])
  const d = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${i * 3},${24 - (v / 100) * 22}`).join(' ')
  const current = Math.round(points[points.length - 1])
  return (
    <button className="spark" onClick={() => launch('taskmgr')} aria-label={`Simulated CPU ${current} percent, open Task Manager`} title="Simulated load · open Task Manager">
      <svg viewBox="0 0 57 24" width="57" height="24" aria-hidden="true">
        <path d={d} />
      </svg>
      <span className="spark-value">{current}%</span>
    </button>
  )
}

export function Taskbar({ overlay, onToggle }: { overlay: Panel | null; onToggle: (p: Panel) => void }) {
  const windows = useOs((s) => s.windows)
  const focused = useOs((s) => s.focused)
  const unread = useNotify((s) => s.unread)
  const markRead = useNotify((s) => s.markRead)
  const { focus, minimize } = useOs.getState()

  const toggle = (pid: number, minimized: boolean) => {
    if (minimized || focused !== pid) focus(pid)
    else minimize(pid)
  }

  return (
    <footer className="taskbar">
      <button
        className={`start ${overlay === 'launcher' ? 'open' : ''}`}
        onClick={() => onToggle('launcher')}
        aria-label="Open application launcher"
        aria-pressed={overlay === 'launcher'}
      >
        A<span className="logo-slash">//</span>
        <span className="hide-sm">OS</span>
      </button>
      <span className="taskbar-divider" />
      <button className={`search-btn ${overlay === 'palette' ? 'open' : ''}`} onClick={() => onToggle('palette')} aria-label="Open command palette">
        <Icon name="search" size={17} />
        <span className="hide-md">Search anything</span>
        <kbd className="hide-md">⌃ K</kbd>
      </button>
      <div className="task-list">
        {[...windows]
          .sort((a, b) => a.pid - b.pid)
          .map((w) => (
            <button
              key={w.pid}
              className={`task ${focused === w.pid && !w.minimized ? 'focused' : ''} ${w.minimized ? 'minimized' : ''}`}
              onClick={() => toggle(w.pid, w.minimized)}
              title={`${w.title} · PID ${w.pid}`}
            >
              <Icon name={getApp(w.appId)?.icon ?? 'grid'} size={16} />
              <span className="task-title">{w.title}</span>
            </button>
          ))}
      </div>
      <div className="tray">
        <button
          className={`bell ${overlay === 'notifications' ? 'open' : ''}`}
          aria-label={`Notifications, ${unread} unread`}
          aria-pressed={overlay === 'notifications'}
          onClick={() => {
            markRead()
            onToggle('notifications')
          }}
        >
          <Icon name="bell" size={19} />
          {unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
        </button>
        <Sparkline />
        <Clock />
      </div>
    </footer>
  )
}
