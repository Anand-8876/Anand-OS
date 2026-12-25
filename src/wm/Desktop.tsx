import { useEffect, useMemo, useState } from 'react'
import { useOs } from '../kernel/os'
import { allApps } from '../kernel/registry'
import { openPath } from '../kernel/launch'
import { installedApps } from '../kernel/packages'
import { ConsentDialog } from './ConsentDialog'
import { HOME, join, uniqueName, useFs } from '../fs/vfs'
import { getWallpaper } from '../kernel/theme'
import { Window } from './Window'
import { Taskbar } from './Taskbar'
import { Launcher } from './Launcher'
import { CommandPalette } from './CommandPalette'
import { NotificationCenter, Toasts } from './Notifications'
import { Switcher } from './Switcher'
import { MatrixRain } from './MatrixRain'
import { Icon } from './Icon'
import { dropInto, onDragOverTarget, startDrag } from '../kernel/dnd'
import { GAMES, PROJECTS, openShortcut } from '../kernel/shortcuts'

const DESKTOP_DIR = `${HOME}/Desktop`

type Menu = { x: number; y: number } | null
type Overlay = 'launcher' | 'palette' | 'notifications' | null

export const fileIcon = (name: string, isDir: boolean) =>
  isDir ? (name.endsWith('.app') ? 'package' : 'folder') : name.endsWith('.zip') ? 'package' : name.endsWith('.url') ? 'link' : name.endsWith('.app.html') ? 'package' : 'file'

function safeList() {
  try {
    return useFs.getState().list(DESKTOP_DIR)
  } catch {
    return []
  }
}

function WallpaperLayers({ id, accent }: { id: string; accent: string }) {
  if (id === 'grid')
    return (
      <>
        <div className="wall-grid" />
        <div className="wall-horizon" />
      </>
    )
  if (id === 'matrix') return <MatrixRain color={accent} />
  if (id === 'neon') return <div className="wall-moon" />
  if (id === 'circuit') return <div className="wall-circuit" />
  return null
}

function TopBar() {
  const procs = useOs((s) => s.windows.length)
  return (
    <header className="topbar">
      <span>
        <span className="live-dot">●</span> SYSTEM ONLINE <span className="sep">/</span>
        <span className="hide-sm">PERSONAL WORKSPACE</span>
        <span className="sep hide-sm">/</span>
        <span className="hide-sm">{procs} {procs === 1 ? 'PROCESS' : 'PROCESSES'}</span>
      </span>
      <span className="topbar-brand">
        ANANDOS <span className="rose">v0.5.0</span>
      </span>
    </header>
  )
}

export function Desktop() {
  const windows = useOs((s) => s.windows)
  const wallpaperId = useOs((s) => s.wallpaper)
  const accent = useOs((s) => s.accent)
  const focused = useOs((s) => s.focused)
  const root = useFs((s) => s.root)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [menu, setMenu] = useState<Menu>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const wallpaper = getWallpaper(wallpaperId)
  const focusedApp = windows.find((w) => w.pid === focused)?.appId

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (e.ctrlKey && e.altKey && k === 't') {
        e.preventDefault()
        useOs.getState().launch('terminal')
      } else if (e.ctrlKey && e.altKey && k === 'l') {
        e.preventDefault()
        useOs.getState().lock()
      } else if ((e.ctrlKey || e.metaKey) && k === 'k') {
        e.preventDefault()
        setOverlay((o) => (o === 'palette' ? null : 'palette'))
      } else if (e.key === 'Escape') {
        setMenu(null)
        setOverlay(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const files = useMemo(() => safeList(), [root])
  const sandboxed = useMemo(() => installedApps(root), [root])

  const icons = [
    ...allApps()
      .filter((a) => a.onDesktop)
      .map((a) => ({ key: `app:${a.id}`, appId: a.id, icon: a.icon, label: a.title, badge: '', path: null as string | null, isDir: false, open: () => useOs.getState().launch(a.id) })),
    ...sandboxed.map((a) => ({ key: a.path, appId: '', icon: a.manifest.icon, label: a.manifest.name, badge: 'lock', path: null, isDir: false, open: () => openPath(a.path) })),
    ...[...PROJECTS, ...GAMES].map((s) => ({
      key: `sc:${s.id}`,
      appId: s.appId ?? '',
      icon: s.icon,
      label: s.title,
      badge: s.url ? 'external' : '',
      path: null,
      isDir: false,
      open: () => openShortcut(s),
    })),
    ...files.map((f) => ({
      key: f.path,
      appId: '',
      icon: fileIcon(f.name, f.node.type === 'dir'),
      label: f.name,
      badge: '',
      path: f.path,
      isDir: f.node.type === 'dir',
      open: () => openPath(f.path),
    })),
  ]

  const newItem = (kind: 'folder' | 'file') => {
    const fs = useFs.getState()
    if (kind === 'folder') fs.mkdir(join(DESKTOP_DIR, uniqueName(DESKTOP_DIR, 'New Folder')))
    else fs.write(join(DESKTOP_DIR, uniqueName(DESKTOP_DIR, 'untitled', '.txt')), '')
  }

  const menuItems: { label: string; icon: string; hint?: string; action: () => void }[] = [
    { label: 'Open Terminal', icon: 'terminal', hint: 'Ctrl+Alt+T', action: () => useOs.getState().launch('terminal') },
    { label: 'Command Palette', icon: 'search', hint: 'Ctrl+K', action: () => setOverlay('palette') },
    { label: 'New Folder', icon: 'folder', action: () => newItem('folder') },
    { label: 'New Text File', icon: 'file', action: () => newItem('file') },
    { label: 'Change Wallpaper', icon: 'settings', action: () => useOs.getState().launch('settings') },
    { label: 'Task Manager', icon: 'activity', action: () => useOs.getState().launch('taskmgr') },
    { label: 'Lock', icon: 'lock', hint: 'Ctrl+Alt+L', action: () => useOs.getState().lock() },
  ]

  return (
    <div className="desktop" style={{ background: wallpaper.css }}>
      <div className="wall-layers" aria-hidden="true">
        <WallpaperLayers id={wallpaper.id} accent={accent} />
      </div>
      <div className="watermark" aria-hidden="true">
        <p className="watermark-logo">A<span>//</span>OS</p>
        <p className="watermark-tag">A SPACE TO BUILD. A SYSTEM TO EXPLORE.</p>
      </div>
      <div className="scanlines" />
      <TopBar />
      <div
        className={`workspace ${dropTarget === 'desktop' ? 'drop-desktop' : ''}`}
        onPointerDown={() => {
          setMenu(null)
          setSelected(null)
        }}
        onDragOver={(e) => {
          if ((e.target as HTMLElement).closest('.window')) return
          if (onDragOverTarget(e) && dropTarget !== 'desktop') setDropTarget('desktop')
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null)
        }}
        onDrop={(e) => {
          setDropTarget(null)
          if ((e.target as HTMLElement).closest('.window')) return
          void dropInto(e, DESKTOP_DIR)
        }}
        onContextMenu={(e) => {
          if ((e.target as HTMLElement).closest('.window')) return
          e.preventDefault()
          setMenu({ x: Math.min(e.clientX, window.innerWidth - 240), y: Math.min(e.clientY - 36, window.innerHeight - 360) })
        }}
      >
        <nav className="desktop-icons" aria-label="Desktop">
          {icons.map((i) => (
            <button
              key={i.key}
              className={`desktop-icon ${selected === i.key ? 'selected' : ''} ${i.appId && i.appId === focusedApp ? 'running' : ''} ${dropTarget === i.key ? 'drop-target' : ''}`}
              draggable={Boolean(i.path)}
              onDragStart={(e) => {
                if (!i.path) return e.preventDefault()
                setSelected(i.key)
                startDrag(e, i.path)
              }}
              {...(i.isDir && i.path
                ? {
                    onDragOver: (e: React.DragEvent) => {
                      if (onDragOverTarget(e) && dropTarget !== i.key) setDropTarget(i.key)
                    },
                    onDrop: (e: React.DragEvent) => {
                      setDropTarget(null)
                      void dropInto(e, i.path!)
                    },
                  }
                : {})}
              onPointerDown={(e) => {
                e.stopPropagation()
                setSelected(i.key)
              }}
              onDoubleClick={i.open}
              onKeyDown={(e) => e.key === 'Enter' && i.open()}
              title={`${i.label} — double-click to open`}
            >
              <span className="desktop-icon-glyph">
                <Icon name={i.icon} size={30} />
                {i.badge && <Icon name={i.badge} size={12} className="lock-badge" />}
              </span>
              <span className="desktop-icon-label">{i.label}</span>
            </button>
          ))}
        </nav>

        {windows.map((w) => (
          <Window key={w.pid} win={w} />
        ))}

        {menu && (
          <div className="context-menu" role="menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
            {menuItems.map((m) => (
              <button
                key={m.label}
                role="menuitem"
                onClick={() => {
                  m.action()
                  setMenu(null)
                }}
              >
                <Icon name={m.icon} size={15} />
                <span className="menu-label">{m.label}</span>
                {m.hint && <kbd>{m.hint}</kbd>}
              </button>
            ))}
          </div>
        )}
      </div>

      <Toasts />
      <Switcher />
      {overlay === 'launcher' && <Launcher onClose={() => setOverlay(null)} />}
      {overlay === 'palette' && <CommandPalette onClose={() => setOverlay(null)} />}
      {overlay === 'notifications' && <NotificationCenter onClose={() => setOverlay(null)} />}
      <Taskbar overlay={overlay} onToggle={(o) => setOverlay((cur) => (cur === o ? null : o))} />
      <ConsentDialog />
    </div>
  )
}
