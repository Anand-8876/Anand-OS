import { useEffect, useMemo, useRef, useState } from 'react'
import { allApps } from '../kernel/registry'
import { useOs } from '../kernel/os'
import { openPath } from '../kernel/launch'
import { notify } from '../kernel/notify'
import { installedApps } from '../kernel/sandbox'
import { WALLPAPERS } from '../kernel/theme'
import { HOME, join, prettyPath, useFs, type FsNode } from '../fs/vfs'
import { runLine } from '../shell/shell'
import { Icon } from './Icon'
import { GAMES, PROJECTS, openShortcut } from '../kernel/shortcuts'

type Item = { key: string; group: string; icon: string; label: string; hint?: string; run: () => void }

function score(text: string, query: string): number {
  const t = text.toLowerCase()
  const q = query.toLowerCase()
  if (!q) return 1
  const idx = t.indexOf(q)
  if (idx >= 0) return 100 - idx
  let i = 0
  for (const c of t) if (c === q[i]) i++
  return i === q.length ? 10 : 0
}

function walkFiles(path: string, node: FsNode, out: { path: string; node: FsNode }[]) {
  if (out.length > 400) return
  if (path !== HOME) out.push({ path, node })
  if (node.type === 'dir') for (const [name, child] of Object.entries(node.children)) walkFiles(join(path, name), child, out)
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const root = useFs((s) => s.root)

  const items = useMemo<Item[]>(() => {
    const os = useOs.getState()
    const q = query.trim()

    if (q.startsWith('>')) {
      const cmd = q.slice(1).trim()
      return [
        {
          key: 'shell',
          group: 'Shell',
          icon: 'terminal',
          label: cmd ? `Run: ${cmd}` : 'Type a shell command…',
          hint: 'output arrives as a notification',
          run: () => {
            if (!cmd) return
            const res = runLine(cmd, { cwd: HOME, history: [], clear: false })
            notify(`$ ${cmd}`, (res.err || res.out || 'done').slice(0, 300), res.err ? 'error' : 'success', 'shell')
          },
        },
      ]
    }

    const apps: Item[] = allApps()
      .filter((a) => !a.hidden)
      .map((a) => ({ key: `app:${a.id}`, group: 'Apps', icon: a.icon, label: a.title, run: () => os.launch(a.id) }))
    const sandboxed: Item[] = installedApps(root).map((a) => ({
      key: `sbx:${a.path}`,
      group: 'Apps',
      icon: a.manifest.icon,
      label: a.manifest.title,
      hint: 'sandboxed',
      run: () => openPath(a.path),
    }))
    const shortcuts: Item[] = [...GAMES, ...PROJECTS].map((s) => ({
      key: `sc:${s.id}`,
      group: s.kind === 'game' ? 'Games' : 'Projects',
      icon: s.icon,
      label: s.title,
      hint: s.hint,
      run: () => openShortcut(s),
    }))
    const actions: Item[] = [
      { key: 'act:lock', group: 'Actions', icon: 'lock', label: 'Lock screen', run: () => os.lock() },
      {
        key: 'act:wall',
        group: 'Actions',
        icon: 'settings',
        label: 'Next wallpaper',
        run: () => {
          const i = WALLPAPERS.findIndex((w) => w.id === os.wallpaper)
          os.setWallpaper(WALLPAPERS[(i + 1) % WALLPAPERS.length].id)
        },
      },
      { key: 'act:close', group: 'Actions', icon: 'close', label: 'Close all windows', run: () => os.closeAll() },
      { key: 'act:term', group: 'Actions', icon: 'terminal', label: 'New terminal', run: () => os.launch('terminal') },
    ]
    const homeNode = useFs.getState().stat(HOME)
    const fileList: { path: string; node: FsNode }[] = []
    if (homeNode) walkFiles(HOME, homeNode, fileList)
    const files: Item[] = q
      ? fileList.map((f) => ({
          key: `file:${f.path}`,
          group: 'Files',
          icon: f.node.type === 'dir' ? 'folder' : 'file',
          label: prettyPath(f.path),
          run: () => openPath(f.path),
        }))
      : []

    return [...apps, ...sandboxed, ...shortcuts, ...actions, ...files]
      .map((item) => ({ item, s: score(item.label, q) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => (q ? b.s - a.s : 0))
      .slice(0, 40)
      .map((x) => x.item)
  }, [query, root])

  useEffect(() => setIndex(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('.palette-item.active')?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const choose = (item?: Item) => {
    if (!item) return
    item.run()
    onClose()
  }

  let lastGroup = ''

  return (
    <div className="palette-backdrop" onPointerDown={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onPointerDown={(e) => e.stopPropagation()}>
        <div className="palette-input-row">
          <Icon name="search" size={19} className="accent-text" />
          <input
            autoFocus
            className="palette-input"
            aria-label="Search apps, files and actions"
            placeholder="Where do you want to go?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(items.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') choose(items[index])
            }}
          />
        </div>
        <div className="palette-list" ref={listRef}>
          {items.length === 0 && <p className="muted pad">No results.</p>}
          {items.map((item, i) => {
            const header = item.group !== lastGroup ? item.group : null
            lastGroup = item.group
            return (
              <div key={item.key}>
                {header && <div className="palette-group">{header.toUpperCase()}</div>}
                <button
                  className={`palette-item ${i === index ? 'active' : ''}`}
                  onPointerEnter={() => setIndex(i)}
                  onClick={() => choose(item)}
                >
                  <Icon name={item.icon} size={17} className="palette-icon" />
                  <span className="palette-label">{item.label}</span>
                  {item.hint && <span className="palette-hint">{item.hint}</span>}
                </button>
              </div>
            )
          })}
        </div>
        <div className="palette-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
          <span className="palette-footer-right">Type <kbd>&gt;</kbd> for shell</span>
        </div>
      </div>
    </div>
  )
}
