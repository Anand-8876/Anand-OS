import { useNotify, type Note } from '../kernel/notify'
import { Icon } from './Icon'

const timeOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

function NoteCard({ note, onClose }: { note: Note; onClose?: () => void }) {
  return (
    <div className={`note ${note.kind}`}>
      <div className="note-meta">
        <Icon name="bell" size={13} />
        <span>{(note.app ?? 'system').toUpperCase()}</span>
        <span className="note-time">{timeOf(note.time)}</span>
        {onClose && (
          <button className="note-x" aria-label="Dismiss notification" onClick={onClose}>
            <Icon name="close" size={13} />
          </button>
        )}
      </div>
      <p className="note-title">{note.title}</p>
      {note.body && <p className="note-body">{note.body}</p>}
    </div>
  )
}

export function Toasts() {
  const toasts = useNotify((s) => s.toasts)
  const dismiss = useNotify((s) => s.dismiss)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <NoteCard key={t.id} note={t} onClose={() => dismiss(t.id)} />
      ))}
    </div>
  )
}

export function NotificationCenter({ onClose }: { onClose: () => void }) {
  const history = useNotify((s) => s.history)
  const clear = useNotify((s) => s.clear)
  return (
    <div className="panel-backdrop" onPointerDown={onClose}>
      <aside className="notif-center" aria-label="Notification center" onPointerDown={(e) => e.stopPropagation()}>
        <div className="notif-head">
          <h2>NOTIFICATIONS</h2>
          <button className="ghost small" onClick={clear} disabled={!history.length}>Clear all</button>
        </div>
        <div className="notif-list">
          {history.length === 0 && <p className="muted pad">All caught up. A quiet system.</p>}
          {history.map((n) => (
            <NoteCard key={n.id} note={n} />
          ))}
        </div>
      </aside>
    </div>
  )
}
