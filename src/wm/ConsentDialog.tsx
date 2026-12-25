import { useEffect } from 'react'
import { PERMISSIONS, useConsent } from '../kernel/packages'
import { Icon } from './Icon'

const kb = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`)

/** The OS-level "Allow this app to…?" prompt for installs, updates and first launches. */
export function ConsentDialog() {
  const request = useConsent((s) => s.request)

  useEffect(() => {
    if (!request) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') request.resolve(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [request])

  if (!request) return null
  const { kind, manifest: m, added, from, fromVersion, size } = request
  const verb = kind === 'install' ? 'Install' : kind === 'update' ? 'Update' : 'Allow and open'
  const heading =
    kind === 'install' ? `Install ${m.name}?` : kind === 'update' ? `Update ${m.name}?` : `${m.name} wants permission`

  return (
    <div className="consent-backdrop" role="presentation">
      <div className="consent" role="dialog" aria-modal="true" aria-labelledby="consent-title">
        <div className="consent-head">
          <span className="consent-icon">
            <Icon name={m.icon} size={28} />
          </span>
          <div>
            <h2 id="consent-title">{heading}</h2>
            <p className="muted small">
              {kind === 'update' && fromVersion ? `${fromVersion} → ${m.version}` : `version ${m.version}`}
              {m.author ? ` · by ${m.author}` : ''} · from {from}
              {size !== undefined ? ` · ${kb(size)}` : ''}
            </p>
          </div>
        </div>
        {m.description && <p className="consent-desc">{m.description}</p>}

        <p className="label">{m.permissions.length ? 'THIS APP WILL BE ABLE TO' : 'PERMISSIONS'}</p>
        {m.permissions.length ? (
          <ul className="consent-perms">
            {m.permissions.map((p) => (
              <li key={p} className={added.includes(p) && kind !== 'install' ? 'new' : ''}>
                <Icon name={p.startsWith('fs') ? 'folder' : p === 'notify' ? 'bell' : 'rocket'} size={14} />
                <span>{PERMISSIONS[p]}</span>
                <code>{p}</code>
                {added.includes(p) && kind !== 'install' && <span className="chip">NEW</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">None. It can only draw inside its own window.</p>
        )}
        <p className="muted small consent-note">
          Like every app here it runs sandboxed: it cannot reach the internet, this page, or files outside your home
          folder, and it can never change other apps.
        </p>
        <div className="consent-actions">
          <button onClick={() => request.resolve(false)}>Cancel</button>
          <button className="primary" autoFocus onClick={() => request.resolve(true)}>
            {verb}
          </button>
        </div>
      </div>
    </div>
  )
}
