import { useEffect, useState } from 'react'
import { useOs } from '../kernel/os'
import { getWallpaper } from '../kernel/theme'
import { MatrixRain } from './MatrixRain'

export function LockScreen() {
  const accent = useOs((s) => s.accent)
  const wallpaper = useOs((s) => s.wallpaper)
  const unlock = useOs((s) => s.unlock)
  const [now, setNow] = useState(() => new Date())
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const enter = () => {
    if (leaving) return
    setLeaving(true)
    setTimeout(unlock, 260)
  }

  return (
    <div
      className={`lock ${leaving ? 'leaving' : ''}`}
      style={{ background: getWallpaper(wallpaper).css }}
      onKeyDown={(e) => e.key === 'Enter' && enter()}
    >
      <MatrixRain color={accent} opacity={0.1} />
      <div className="lock-veil" />
      <div className="lock-clock">
        <p className="lock-time">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</p>
        <p className="lock-date">{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      </div>
      <div className="lock-card">
        <div className="lock-avatar">A</div>
        <h1 className="lock-user">anand</h1>
        <p className="lock-sub">YOUR PERSONAL OPERATING SPACE</p>
        <input autoFocus className="field lock-input" aria-label="Guest password (optional)" type="password" placeholder="▋" />
        <button className="primary lock-btn" onClick={enter}>ENTER ▸</button>
        <p className="lock-hint">guest access · press Enter</p>
      </div>
      <span className="lock-footer">ANANDOS / BROWSER EDITION</span>
    </div>
  )
}
