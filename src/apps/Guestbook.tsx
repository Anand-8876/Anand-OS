import { useEffect, useState } from 'react'
import { HOME, useFs } from '../fs/vfs'
import { notify } from '../kernel/notify'

type Entry = { id: string; name: string; message: string; at: number }
type Mode = 'loading' | 'shared' | 'local'

const LOCAL_PATH = `${HOME}/Documents/guestbook-local.json`
const NAME_MAX = 32
const MESSAGE_MAX = 280

function readLocal(): Entry[] {
  const node = useFs.getState().stat(LOCAL_PATH)
  if (node?.type !== 'file') return []
  try {
    return JSON.parse(node.content) as Entry[]
  } catch {
    return []
  }
}

function ago(at: number) {
  const s = Math.floor((Date.now() - at) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

const ERRORS: Record<string, string> = {
  rate_limited: 'Easy there — you can sign again in a few minutes.',
  name_and_message_required: 'Add a name and a message.',
}

export function Guestbook() {
  const [mode, setMode] = useState<Mode>('loading')
  const [entries, setEntries] = useState<Entry[]>([])
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    try {
      const res = await fetch('/api/guestbook')
      if (!(res.headers.get('content-type') ?? '').includes('application/json')) throw new Error('no api')
      const data = (await res.json()) as { entries?: Entry[] }
      if (!res.ok || !data.entries) throw new Error('not configured')
      setEntries(data.entries)
      setMode('shared')
    } catch {
      setEntries(readLocal())
      setMode('local')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const submit = async () => {
    const n = name.trim()
    const m = message.trim()
    if (!n || !m || sending) return
    setSending(true)
    setError('')
    try {
      if (mode === 'local') {
        const entry: Entry = { id: crypto.randomUUID(), name: n.slice(0, NAME_MAX), message: m.slice(0, MESSAGE_MAX), at: Date.now() }
        const next = [entry, ...readLocal()].slice(0, 200)
        const fs = useFs.getState()
        fs.mkdir(`${HOME}/Documents`)
        fs.write(LOCAL_PATH, JSON.stringify(next, null, 2) + '\n')
        setEntries(next)
      } else {
        const res = await fetch('/api/guestbook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: n, message: m, website }),
        })
        const data = (await res.json()) as { entry?: Entry; error?: string }
        if (!res.ok || !data.entry) {
          setError(ERRORS[data.error ?? ''] ?? 'Could not sign the guestbook. Try again later.')
          return
        }
        setEntries((list) => [data.entry!, ...list])
      }
      setMessage('')
      notify('Signed the guestbook', `Thanks, ${n}!`, 'success', 'guestbook')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="guestbook">
      <header className="guestbook-head">
        <div>
          <p className="kicker">LEAVE YOUR MARK</p>
          <h1>Guestbook<span className="accent-text">_</span></h1>
        </div>
        <span className={`mode-pill ${mode === 'shared' ? 'online' : 'offline'}`}>
          {mode === 'shared' ? '● SHARED WITH ALL VISITORS' : mode === 'local' ? '○ LOCAL ONLY' : '… LOADING'}
        </span>
      </header>

      <form
        className="guestbook-form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <input className="field" aria-label="Your name" placeholder="Your name" maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
        <input className="honeypot" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} />
        <textarea
          className="field"
          aria-label="Message"
          placeholder="Say hi, leave feedback, or tell me what you're building…"
          maxLength={MESSAGE_MAX}
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <div className="guestbook-actions">
          <span className="muted small">{message.length}/{MESSAGE_MAX}</span>
          {error && <span className="error-text small">{error}</span>}
          <span className="spacer" />
          <button className="primary" type="submit" disabled={sending || !name.trim() || !message.trim()}>
            {sending ? 'Signing…' : 'Sign guestbook ▸'}
          </button>
        </div>
        {mode === 'local' && <p className="muted small">Entries are saved in this browser only until the shared guestbook is deployed.</p>}
      </form>

      <div className="section-head">
        <h2>SIGNATURES</h2>
        <span className="muted small">{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span>
      </div>
      <div className="guestbook-list">
        {mode !== 'loading' && entries.length === 0 && <p className="muted">No signatures yet. Be the first.</p>}
        {entries.map((e) => (
          <article key={e.id} className="guest-entry">
            <div className="guest-meta">
              <span className="guest-name">{e.name}</span>
              <span className="muted small">{ago(e.at)}</span>
            </div>
            <p className="guest-message">{e.message}</p>
          </article>
        ))}
      </div>
    </div>
  )
}
