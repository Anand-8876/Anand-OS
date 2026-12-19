import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { dropInto, onDragOverTarget, startDrag } from '../kernel/dnd'
import type { AppProps } from '../kernel/registry'
import { useOs } from '../kernel/os'
import { openPath } from '../kernel/launch'
import { FsError, HOME, basename, dirname, join, normalize, prettyPath, uniqueName, useFs, type Entry } from '../fs/vfs'
import { Icon } from '../wm/Icon'
import { fileIcon } from '../wm/Desktop'

const PLACES = [
  { label: 'anand', icon: 'home', path: HOME },
  { label: 'Desktop', icon: 'monitor', path: `${HOME}/Desktop` },
  { label: 'Documents', icon: 'file', path: `${HOME}/Documents` },
  { label: 'Projects', icon: 'rocket', path: `${HOME}/Projects` },
  { label: 'Apps', icon: 'package', path: `${HOME}/Apps` },
  { label: 'Root', icon: 'disk', path: '/' },
]

const iconFor = (e: Entry) => fileIcon(e.name, e.node.type === 'dir')

const formatSize = (e: Entry) =>
  e.node.type === 'dir' ? `${Object.keys(e.node.children).length} items` : `${new Blob([e.node.content]).size} B`

export function Files({ pid, args }: AppProps) {
  const [path, setPath] = useState(args.path ?? HOME)
  const [address, setAddress] = useState(prettyPath(path))
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState('')
  const root = useFs((s) => s.root)

  useEffect(() => {
    setAddress(prettyPath(path))
    setSelected(null)
    useOs.getState().update(pid, { title: path === '/' ? 'Files' : basename(path), args: { ...args, path } })
  }, [path])

  const entries = useMemo(() => {
    try {
      return useFs.getState().list(path)
    } catch {
      return null
    }
  }, [root, path])

  const act = (fn: () => void) => {
    try {
      setError('')
      fn()
    } catch (e) {
      setError(e instanceof FsError ? e.message : String(e))
    }
  }

  const go = (target: string) => {
    const resolved = normalize(path, target)
    const node = useFs.getState().stat(resolved)
    if (node?.type === 'dir') {
      setError('')
      setPath(resolved)
    } else setError(`${target}: not a directory`)
  }

  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const dropProps = (key: string, dir: string) => ({
    onDragOver: (ev: DragEvent) => {
      if (onDragOverTarget(ev) && dropTarget !== key) setDropTarget(key)
    },
    onDragLeave: (ev: DragEvent) => {
      if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setDropTarget((t) => (t === key ? null : t))
    },
    onDrop: (ev: DragEvent) => {
      setDropTarget(null)
      void dropInto(ev, dir)
    },
  })

  const open = (e: Entry) => (e.node.type === 'dir' ? setPath(e.path) : openPath(e.path))

  const rename = () => {
    if (!selected) return
    const name = window.prompt('Rename to', basename(selected))?.trim()
    if (name && name !== basename(selected)) act(() => useFs.getState().move(selected, join(dirname(selected), name)))
  }

  return (
    <div className="files">
      <div className="toolbar">
        <button className="icon-btn" title="Up" aria-label="Up one folder" disabled={path === '/'} onClick={() => setPath(dirname(path))}>
          <Icon name="up" size={15} />
        </button>
        <input
          className="address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go(address)}
        />
        <button onClick={() => act(() => useFs.getState().mkdir(join(path, uniqueName(path, 'New Folder'))))}>+ Folder</button>
        <button onClick={() => act(() => useFs.getState().write(join(path, uniqueName(path, 'untitled', '.txt')), ''))}>+ File</button>
        <button disabled={!selected} onClick={rename}>Rename</button>
        <button
          disabled={!selected}
          className="danger"
          onClick={() => selected && window.confirm(`Delete ${basename(selected)}?`) && act(() => useFs.getState().remove(selected, true))}
        >
          Delete
        </button>
        <button className="icon-btn" title="Open terminal here" aria-label="Open terminal here" onClick={() => useOs.getState().launch('terminal', { path })}>
          <Icon name="terminal" size={15} />
        </button>
      </div>
      <div className="files-main">
        <nav className="sidebar" aria-label="Places">
          <p className="label sidebar-label">PLACES</p>
          {PLACES.map((p) => (
            <button
              key={p.path}
              className={`${path === p.path ? 'active' : ''} ${dropTarget === `place:${p.path}` ? 'drop-target' : ''}`}
              onClick={() => setPath(p.path)}
              {...dropProps(`place:${p.path}`, p.path)}
            >
              <Icon name={p.icon} size={15} /> {p.label}
            </button>
          ))}
        </nav>
        <div
          className={`file-list ${dropTarget === 'here' ? 'drop-target' : ''}`}
          onPointerDown={() => setSelected(null)}
          {...dropProps('here', path)}
        >
          {entries === null && <p className="muted pad">This folder no longer exists.</p>}
          {entries?.length === 0 && <p className="muted pad">This folder is empty. Drop files here.</p>}
          {entries?.map((e) => (
            <div
              key={e.path}
              className={`file-row ${selected === e.path ? 'selected' : ''} ${dropTarget === e.path ? 'drop-target' : ''}`}
              draggable
              onDragStart={(ev) => {
                setSelected(e.path)
                startDrag(ev, e.path)
              }}
              {...(e.node.type === 'dir' ? dropProps(e.path, e.path) : {})}
              onPointerDown={(ev) => {
                ev.stopPropagation()
                setSelected(e.path)
              }}
              onDoubleClick={() => open(e)}
            >
              <Icon name={iconFor(e)} size={16} className="file-icon" />
              <span className="file-name">{e.name}</span>
              <span className="file-meta">{formatSize(e)}</span>
              <span className="file-meta">{new Date(e.node.modified).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="statusbar">
        {error ? (
          <span className="error-text">{error}</span>
        ) : (
          <>
            <span>{entries?.length ?? 0} items{selected ? ' · 1 selected' : ''}</span>
            <span>{prettyPath(path)}</span>
          </>
        )}
      </div>
    </div>
  )
}
