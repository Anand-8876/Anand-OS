import { useEffect, useRef, useState } from 'react'
import type { AppProps } from '../kernel/registry'
import { useOs } from '../kernel/os'
import { notify } from '../kernel/notify'
import { FsError, HOME, basename, normalize, prettyPath, useFs } from '../fs/vfs'

const readOrEmpty = (path?: string) => {
  if (!path) return ''
  const node = useFs.getState().stat(path)
  return node?.type === 'file' ? node.content : ''
}

export function Editor({ pid, args }: AppProps) {
  const [path, setPath] = useState(args.path)
  const [text, setText] = useState(() => readOrEmpty(args.path))
  const [saved, setSaved] = useState(text)
  const [status, setStatus] = useState('')
  const dirty = text !== saved
  const gutter = useRef<HTMLPreElement>(null)

  useEffect(() => {
    const name = path ? basename(path) : 'Untitled'
    useOs.getState().update(pid, { title: `${dirty ? '● ' : ''}${name}`, args: path ? { ...args, path } : args })
  }, [path, dirty])

  const save = () => {
    let target = path
    if (!target) {
      const answer = window.prompt('Save as', '~/Documents/untitled.txt')
      if (!answer) return
      target = normalize(HOME, answer)
    }
    try {
      useFs.getState().write(target, text)
      setPath(target)
      setSaved(text)
      setStatus(`Saved to ${prettyPath(target)}`)
      notify('Saved', prettyPath(target), 'success', 'editor')
    } catch (e) {
      setStatus(e instanceof FsError ? e.message : String(e))
    }
  }

  const lines = text.split('\n').length

  return (
    <div className="editor">
      <div className="toolbar">
        <span className="rose editor-path">{path ? prettyPath(path) : 'untitled'}{dirty ? ' ●' : ''}</span>
        <span className="spacer" />
        <button onClick={save} className="primary">Save</button>
      </div>
      <div className="editor-wrap">
      <pre className="gutter" ref={gutter} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => i + 1).join('\n')}
      </pre>
      <textarea
        className="editor-area"
        aria-label="Editor"
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
        }}
        spellCheck={false}
        value={text}
        autoFocus
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault()
            save()
          }
          if (e.key === 'Tab') {
            e.preventDefault()
            const el = e.currentTarget
            const { selectionStart: s, selectionEnd: end } = el
            setText(text.slice(0, s) + '  ' + text.slice(end))
            requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2))
          }
        }}
      />
      </div>
      <div className="statusbar">
        <span>{status || (dirty ? 'Unsaved changes · Ctrl+S to save' : 'All changes saved')}</span>
        <span>{lines} lines · {text.length} chars</span>
      </div>
    </div>
  )
}
