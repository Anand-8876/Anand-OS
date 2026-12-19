import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppProps } from '../kernel/registry'
import { useOs } from '../kernel/os'
import { notify } from '../kernel/notify'
import { prettyPath, useFs } from '../fs/vfs'
import { appTitleFromPath, buildSrcdoc, describeArgs, parseManifest, syscall, type SyscallLog } from '../kernel/sandbox'

let logSeq = 0

export function SandboxHost({ pid, args }: AppProps) {
  const src = args.src ?? ''
  const frame = useRef<HTMLIFrameElement>(null)
  const accent = useOs((s) => s.accent)
  const [log, setLog] = useState<SyscallLog[]>([])
  const [showLog, setShowLog] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const html = useMemo(() => {
    const node = useFs.getState().stat(src)
    return node?.type === 'file' ? node.content : null
  }, [src, reloadKey])

  const manifest = useMemo(() => parseManifest(html ?? '', appTitleFromPath(src)), [html, src])
  const srcdoc = useMemo(() => (html === null ? '' : buildSrcdoc(html, accent)), [html, accent])

  useEffect(() => {
    useOs.getState().update(pid, { title: manifest.title })
  }, [manifest.title])

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const target = frame.current?.contentWindow
      if (!target || e.source !== target) return
      const msg = e.data as { type?: string; id?: number; name?: string; args?: unknown[] }
      if (msg?.type !== 'syscall' || typeof msg.id !== 'number' || typeof msg.name !== 'string') return
      const callArgs = Array.isArray(msg.args) ? msg.args : []
      let reply: { type: string; id: number; ok: boolean; value?: unknown; error?: string }
      try {
        reply = { type: 'syscall:result', id: msg.id, ok: true, value: syscall(pid, manifest, msg.name, callArgs) }
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err)
        reply = { type: 'syscall:result', id: msg.id, ok: false, error }
        if (error.startsWith('EPERM') || error.startsWith('EACCES')) notify(`${manifest.title}: blocked`, error, 'error', 'sandbox')
      }
      const entry: SyscallLog = {
        id: ++logSeq,
        name: msg.name,
        detail: describeArgs(callArgs) + (reply.ok ? '' : ` → ${reply.error}`),
        allowed: reply.ok,
        time: Date.now(),
      }
      setLog((l) => [entry, ...l].slice(0, 60))
      target.postMessage(reply, '*')
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [pid, manifest])

  if (html === null)
    return <div className="pad muted">Cannot open {prettyPath(src) || 'app'}: file not found.</div>

  const denied = log.filter((l) => !l.allowed).length

  return (
    <div className="sandbox">
      <div className="perm-strip">
        <span className="perm-lock">🔒 SANDBOXED</span>
        {manifest.permissions.length ? (
          manifest.permissions.map((p) => <span key={p} className="chip">{p}</span>)
        ) : (
          <span className="muted">no permissions</span>
        )}
        <span className="spacer" />
        <button className="ghost small" onClick={() => setReloadKey((k) => k + 1)} title="Reload app">⟳</button>
        <button className={`ghost small ${showLog ? 'on' : ''}`} onClick={() => setShowLog((v) => !v)}>
          syscalls ({log.length}){denied ? <span className="denied-count"> · {denied} denied</span> : null}
        </button>
      </div>
      <div className="sandbox-main">
        <iframe
          key={reloadKey}
          ref={frame}
          className="sandbox-frame"
          title={manifest.title}
          sandbox="allow-scripts allow-modals"
          srcDoc={srcdoc}
        />
        {showLog && (
          <div className="syscall-log">
            {log.length === 0 && <p className="muted pad">No syscalls yet.</p>}
            {log.map((l) => (
              <div key={l.id} className="syscall-row">
                <span className={`tag ${l.allowed ? 'ok' : 'bad'}`}>{l.allowed ? 'ALLOWED' : 'DENIED'}</span>
                <span className="mono">{l.name}</span>
                <span className="muted ellipsis" title={l.detail}>{l.detail}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
