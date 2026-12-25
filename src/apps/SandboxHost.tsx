import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppProps } from '../kernel/registry'
import { useOs } from '../kernel/os'
import { notify } from '../kernel/notify'
import { basename, prettyPath, useFs } from '../fs/vfs'
import { buildSrcdoc, bundle, describeArgs, syscall, type AppContext, type SyscallLog } from '../kernel/sandbox'
import {
  APPS_DIR,
  appAtPath,
  askConsent,
  effectivePermissions,
  manifestFromHtml,
  useGrants,
  type InstalledApp,
  type Permission,
} from '../kernel/packages'

let logSeq = 0

/** The app at `src`: an installed one, or a loose .app.html file somewhere else. */
function resolveApp(src: string): InstalledApp | null {
  const installed = appAtPath(src)
  if (installed) return installed
  const node = useFs.getState().stat(src)
  if (node?.type !== 'file') return null
  const manifest = manifestFromHtml(node.content, basename(src))
  return { id: manifest.id, path: src, kind: 'file', manifest }
}

export function SandboxHost({ pid, args }: AppProps) {
  const src = args.src ?? ''
  const frame = useRef<HTMLIFrameElement>(null)
  const accent = useOs((s) => s.accent)
  const grants = useGrants((s) => s.grants)
  const [log, setLog] = useState<SyscallLog[]>([])
  const [showLog, setShowLog] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  // Files outside ~/Apps never get a lasting grant: what you allow lasts until the window closes.
  const [sessionGrant, setSessionGrant] = useState<Permission[] | null>(null)
  const [declined, setDeclined] = useState(false)

  // Read the package once per (re)load, so editing its files does not restart a running app.
  const app = useMemo(() => resolveApp(src), [src, reloadKey])
  const html = useMemo(() => (app ? bundle(app) : null), [app])

  const inAppsDir = src.startsWith(APPS_DIR + '/')
  const permissions: Permission[] = useMemo(() => {
    if (!app) return []
    if (inAppsDir) return effectivePermissions(app)
    return app.manifest.permissions.filter((p) => sessionGrant?.includes(p))
  }, [app, grants, sessionGrant, inAppsDir])
  const missing = app ? app.manifest.permissions.filter((p) => !permissions.includes(p)) : []
  const ready = !!app && html !== null && missing.length === 0

  useEffect(() => {
    if (app) useOs.getState().update(pid, { title: app.manifest.name })
  }, [app?.manifest.name])

  // Ask before the app starts if it wants anything you have not allowed.
  useEffect(() => {
    if (!app || html === null || declined || !missing.length) return
    let live = true
    void askConsent({ kind: 'launch', manifest: app.manifest, added: missing, from: prettyPath(src) }).then((ok) => {
      if (!live) return
      if (!ok) return setDeclined(true)
      if (inAppsDir)
        useGrants.getState().setGrant(app.id, {
          permissions: app.manifest.permissions,
          version: app.manifest.version,
          source: 'manual',
          installedAt: Date.now(),
          path: app.path,
        })
      else setSessionGrant(app.manifest.permissions)
    })
    return () => {
      live = false
    }
  }, [app, html, declined, missing.join(',')])

  const srcdoc = useMemo(() => (ready && html !== null ? buildSrcdoc(html, accent) : ''), [ready, html, accent])

  useEffect(() => {
    if (!app || !ready) return
    const ctx: AppContext = { pid, app, permissions }
    const onMessage = (e: MessageEvent) => {
      const target = frame.current?.contentWindow
      if (!target || e.source !== target) return
      const msg = e.data as { type?: string; id?: number; name?: string; args?: unknown[] }
      if (msg?.type !== 'syscall' || typeof msg.id !== 'number' || typeof msg.name !== 'string') return
      const callArgs = Array.isArray(msg.args) ? msg.args : []
      let reply: { type: string; id: number; ok: boolean; value?: unknown; error?: string }
      try {
        reply = { type: 'syscall:result', id: msg.id, ok: true, value: syscall(ctx, msg.name, callArgs) }
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err)
        reply = { type: 'syscall:result', id: msg.id, ok: false, error }
        if (error.startsWith('EPERM') || error.startsWith('EACCES')) notify(`${app.manifest.name}: blocked`, error, 'error', 'sandbox')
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
  }, [pid, app, ready, permissions.join(',')])

  if (!app || html === null)
    return (
      <div className="pad muted">
        Cannot open {prettyPath(src) || 'app'}: {app ? `its entry file ${app.manifest.entry} is missing` : 'file not found'}.
      </div>
    )

  if (!ready)
    return (
      <div className="pad sandbox-gate">
        <p className="label">PERMISSION NEEDED</p>
        <p>
          <b>{app.manifest.name}</b> asks for: {missing.join(', ')}.
        </p>
        {declined ? (
          <>
            <p className="muted">You said no, so the app was not started.</p>
            <button className="primary" onClick={() => setDeclined(false)}>Ask again</button>
          </>
        ) : (
          <p className="muted">Waiting for your answer…</p>
        )}
      </div>
    )

  const denied = log.filter((l) => !l.allowed).length

  return (
    <div className="sandbox">
      <div className="perm-strip">
        <span className="perm-lock">🔒 SANDBOXED</span>
        <span className="muted small">v{app.manifest.version}</span>
        {permissions.length ? permissions.map((p) => <span key={p} className="chip">{p}</span>) : <span className="muted">no permissions</span>}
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
          title={app.manifest.name}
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
