import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppProps } from '../kernel/registry'
import { useFs } from '../fs/vfs'
import { openPath } from '../kernel/launch'
import { notify } from '../kernel/notify'
import {
  compareVersions,
  fetchCatalog,
  installFromHtml,
  installFromStore,
  installFromUrl,
  installFromZip,
  installedApps,
  uninstall,
  useGrants,
  type CatalogEntry,
  type InstalledApp,
} from '../kernel/packages'
import { Icon } from '../wm/Icon'

type Tab = 'discover' | 'installed' | 'updates'

const kb = (n: number) => (n < 1024 ? `${n} B` : `${Math.max(1, Math.round(n / 1024))} KB`)

export function Store({ args }: AppProps) {
  const [tab, setTab] = useState<Tab>((args.tab as Tab) ?? 'discover')
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [url, setUrl] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const root = useFs((s) => s.root)
  const grants = useGrants((s) => s.grants)

  const installed = useMemo(() => installedApps(root), [root])
  const byId = useMemo(() => new Map(installed.map((a) => [a.id, a])), [installed])

  const load = (force = false) => {
    setError('')
    fetchCatalog(force)
      .then(setCatalog)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }
  useEffect(() => load(), [])

  const run = async (key: string, fn: () => Promise<unknown> | unknown) => {
    setBusy(key)
    setError('')
    try {
      await fn()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg)
      notify('Install failed', msg, 'error', 'packages')
    } finally {
      setBusy(null)
    }
  }

  const updates = useMemo(
    () =>
      (catalog ?? []).flatMap((c) => {
        const app = byId.get(c.id)
        return app && grants[c.id]?.source === 'store' && compareVersions(c.version, app.manifest.version) > 0 ? [{ app, latest: c }] : []
      }),
    [catalog, byId, grants],
  )

  const q = query.trim().toLowerCase()
  const match = (t: { name: string; description: string; id: string }) =>
    !q || t.name.toLowerCase().includes(q) || t.id.includes(q) || t.description.toLowerCase().includes(q)

  const onFile = (file: File) =>
    run('file', async () => {
      if (/\.zip$/i.test(file.name)) await installFromZip(new Uint8Array(await file.arrayBuffer()), file.name)
      else if (/\.html?$/i.test(file.name)) await installFromHtml(await file.text(), file.name)
      else throw new Error('choose a .zip package or a single-file .html app')
    })

  const appCard = (m: { id: string; name: string; version: string; description: string; author: string; icon: string; permissions: string[] }, extra: { app?: InstalledApp; entry?: CatalogEntry; latest?: CatalogEntry }) => {
    const { app, entry, latest } = extra
    const canUpdate = !!(app && latest)
    return (
      <div key={m.id} className="store-card">
        <div className="store-card-head">
          <span className="store-icon"><Icon name={m.icon} size={24} /></span>
          <div className="store-title">
            <b>{m.name}</b>
            <span className="muted small">
              v{app?.manifest.version ?? m.version}
              {canUpdate ? ` → ${latest!.version}` : ''}
              {m.author ? ` · ${m.author}` : ''}
              {entry ? ` · ${kb(entry.size)}` : ''}
            </span>
          </div>
          {entry?.category && <span className="chip">{entry.category}</span>}
        </div>
        <p className="store-desc">{m.description || 'No description.'}</p>
        <div className="store-perms">
          {m.permissions.length ? m.permissions.map((p) => <code key={p}>{p}</code>) : <span className="muted small">no permissions</span>}
        </div>
        <div className="store-actions">
          {app ? (
            <>
              <button className="primary small" onClick={() => openPath(app.path)}>Open</button>
              {canUpdate && (
                <button className="small" disabled={!!busy} onClick={() => run(m.id, () => installFromStore(m.id))}>
                  {busy === m.id ? 'Updating…' : 'Update'}
                </button>
              )}
              <button
                className="danger small"
                disabled={!!busy}
                onClick={() => window.confirm(`Remove ${m.name}? Its files in ~/Apps are deleted.`) && run(`rm:${m.id}`, () => uninstall(m.id))}
              >
                Remove
              </button>
            </>
          ) : (
            <button className="primary small" disabled={!!busy} onClick={() => run(m.id, () => installFromStore(m.id))}>
              {busy === m.id ? 'Installing…' : 'Install'}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="store">
      <div className="store-bar">
        <div className="store-tabs" role="tablist">
          {(['discover', 'installed', 'updates'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={`ghost small ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
              {t === 'discover' ? 'Discover' : t === 'installed' ? `Installed (${installed.length})` : `Updates${updates.length ? ` (${updates.length})` : ''}`}
            </button>
          ))}
        </div>
        <input className="field store-search" placeholder="Search apps…" aria-label="Search apps" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {error && <p className="store-error">{error}</p>}

      <div className="store-body">
        {tab === 'discover' && (
          <>
            {!catalog && !error && <p className="muted pad">Loading the catalogue…</p>}
            <div className="store-grid">
              {(catalog ?? []).filter(match).map((c) => appCard(c, { entry: c, app: byId.get(c.id), latest: updates.find((u) => u.latest.id === c.id)?.latest }))}
            </div>
            <div className="store-sideload">
              <p className="label">INSTALL YOUR OWN APP</p>
              <p className="muted small">
                A .zip with a manifest.json, a single .html file, or a link to a manifest.json. Built one in the OS? Run{' '}
                <code>pkg install ~/Projects/&lt;name&gt;</code> in the Terminal.
              </p>
              <div className="store-sideload-row">
                <button disabled={!!busy} onClick={() => fileInput.current?.click()}>
                  {busy === 'file' ? 'Installing…' : 'Choose file…'}
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".zip,.html,.htm"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) void onFile(f)
                  }}
                />
                <input className="field" placeholder="https://…/manifest.json or .zip" aria-label="Install from URL" value={url} onChange={(e) => setUrl(e.target.value)} />
                <button disabled={!!busy || !url.trim()} onClick={() => run('url', () => installFromUrl(url.trim()))}>
                  {busy === 'url' ? 'Installing…' : 'Install from URL'}
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'installed' && (
          <div className="store-grid">
            {installed.filter((a) => match(a.manifest)).map((a) => appCard(a.manifest, { app: a, latest: updates.find((u) => u.app.id === a.id)?.latest }))}
            {!installed.length && <p className="muted pad">No apps installed yet.</p>}
          </div>
        )}

        {tab === 'updates' && (
          <>
            <div className="store-updates-bar">
              <span className="muted small">{updates.length ? `${updates.length} update${updates.length > 1 ? 's' : ''} available` : 'Everything is up to date.'}</span>
              <button className="ghost small" onClick={() => load(true)}>Check again</button>
              {updates.length > 1 && (
                <button className="small" disabled={!!busy} onClick={() => run('all', async () => { for (const u of updates) await installFromStore(u.app.id) })}>
                  Update all
                </button>
              )}
            </div>
            <div className="store-grid">{updates.map((u) => appCard(u.latest, { app: u.app, entry: u.latest, latest: u.latest }))}</div>
          </>
        )}
      </div>
    </div>
  )
}
