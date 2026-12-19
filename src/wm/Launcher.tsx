import { useMemo, useState } from 'react'
import { allApps } from '../kernel/registry'
import { useOs } from '../kernel/os'
import { openPath } from '../kernel/launch'
import { installedApps } from '../kernel/sandbox'
import { useFs } from '../fs/vfs'
import { Icon } from './Icon'
import { GAMES, PROJECTS, openShortcut } from '../kernel/shortcuts'

type Entry = { key: string; icon: string; title: string; sandboxed: boolean; open: () => void }

export function Launcher({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const root = useFs((s) => s.root)
  const lock = useOs((s) => s.lock)

  const { system, installed } = useMemo(() => {
    const q = query.trim().toLowerCase()
    const match = (t: string) => !q || t.toLowerCase().includes(q)
    const system: Entry[] = allApps()
      .filter((a) => !a.hidden && match(a.title))
      .map((a) => ({ key: a.id, icon: a.icon, title: a.title, sandboxed: false, open: () => useOs.getState().launch(a.id) }))
    const installed: Entry[] = installedApps(root)
      .filter((a) => match(a.manifest.title))
      .map((a) => ({ key: a.path, icon: a.manifest.icon, title: a.manifest.title, sandboxed: true, open: () => openPath(a.path) }))
    return { system, installed }
  }, [query, root])

  const open = (e: Entry) => {
    e.open()
    onClose()
  }

  return (
    <div className="panel-backdrop" onPointerDown={onClose}>
      <div className="launcher" role="dialog" aria-label="Application launcher" onPointerDown={(e) => e.stopPropagation()}>
        <p className="launcher-head">
          A<span className="logo-slash">//</span>OS <span className="launcher-sub">YOUR SPACE. OPEN SOURCE.</span>
        </p>
        <input
          autoFocus
          className="field"
          aria-label="Search applications"
          placeholder="Find an app..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            const first = system[0] ?? installed[0]
            if (e.key === 'Enter' && first) open(first)
          }}
        />
        {system.length > 0 && (
          <div className="launcher-grid">
            {system.map((a) => (
              <button key={a.key} className="launcher-app" onClick={() => open(a)}>
                <Icon name={a.icon} size={26} />
                <span className="launcher-name">{a.title}</span>
              </button>
            ))}
          </div>
        )}
        {[
          { label: 'GAMES', items: GAMES },
          { label: 'PROJECTS', items: PROJECTS },
        ].map(({ label, items }) => {
          const list = items.filter((s) => !query.trim() || s.title.toLowerCase().includes(query.trim().toLowerCase()))
          if (!list.length) return null
          return (
            <div key={label}>
              <div className="label section-rule">{label}</div>
              <div className="launcher-grid">
                {list.map((s) => (
                  <button
                    key={s.id}
                    className="launcher-app"
                    onClick={() => {
                      openShortcut(s)
                      onClose()
                    }}
                  >
                    <Icon name={s.icon} size={26} />
                    <span className="launcher-name">{s.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
        {installed.length > 0 && (
          <>
            <div className="label section-rule">INSTALLED · SANDBOXED</div>
            <div className="launcher-list">
              {installed.map((a) => (
                <button key={a.key} className="launcher-row" onClick={() => open(a)}>
                  <Icon name="lock" size={16} />
                  <Icon name={a.icon} size={16} />
                  {a.title}
                  <span className="muted small">APP</span>
                </button>
              ))}
            </div>
          </>
        )}
        {!system.length && !installed.length && <p className="muted">No apps match “{query}”.</p>}
        <footer className="launcher-footer">
          <span><span className="live-dot">●</span> anand / guest</span>
          <button
            className="ghost small"
            onClick={() => {
              lock()
              onClose()
            }}
          >
            Lock ↗
          </button>
        </footer>
      </div>
    </div>
  )
}
