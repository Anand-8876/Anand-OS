import { useEffect, useState } from 'react'
import { useFs } from './fs/vfs'
import { useOs } from './kernel/os'
import { allApps } from './kernel/registry'
import { Desktop } from './wm/Desktop'
import { LockScreen } from './wm/LockScreen'

const bootLines = () => [
  'Mounting virtual file system (IndexedDB)',
  'Starting process table',
  `Registering ${allApps().length} system services`,
  'Loading sandbox runtime + syscall table',
  'Applying security policy (CSP, iframe sandbox)',
  'Starting window manager',
  'Welcome to AnandOS',
]

const SESSION_KEY = 'anandos-booted'

export function App() {
  const [BOOT_LINES] = useState(bootLines)
  const alreadyBooted = sessionStorage.getItem(SESSION_KEY) === '1'
  const [booted, setBooted] = useState(false)
  const [shown, setShown] = useState(alreadyBooted ? BOOT_LINES.length : 0)
  const accent = useOs((s) => s.accent)
  const locked = useOs((s) => s.locked)

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent)
  }, [accent])

  useEffect(() => {
    if (alreadyBooted) {
      useOs.getState().unlock()
      useFs.getState().load().then(() => setBooted(true))
      return
    }
    const timers = BOOT_LINES.map((_, i) => setTimeout(() => setShown(i + 1), 160 * (i + 1)))
    const minDelay = new Promise((r) => setTimeout(r, 160 * BOOT_LINES.length + 350))
    Promise.all([useFs.getState().load(), minDelay]).then(() => {
      sessionStorage.setItem(SESSION_KEY, '1')
      setBooted(true)
    })
    return () => timers.forEach(clearTimeout)
  }, [])

  if (!booted)
    return (
      <div className="boot">
        <pre className="boot-logo">A // OS</pre>
        <div className="boot-log">
          {BOOT_LINES.slice(0, shown).map((l) => (
            <p key={l}>
              <span className="ok">[ OK ]</span> {l}
            </p>
          ))}
          {shown < BOOT_LINES.length && <span className="cursor" />}
          <div className="boot-bar">
            <div style={{ width: `${(shown / BOOT_LINES.length) * 100}%` }} />
          </div>
        </div>
      </div>
    )

  return (
    <>
      <Desktop />
      {locked && <LockScreen />}
    </>
  )
}
