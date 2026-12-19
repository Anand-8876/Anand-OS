import { useOs } from '../kernel/os'
import { getApp } from '../kernel/registry'
import { useFs } from '../fs/vfs'
import { Icon } from '../wm/Icon'

function Stat({ label, value, total, unit = '' }: { label: string; value: number; total: number; unit?: string }) {
  return (
    <div className="stat">
      <p className="stat-value">
        {value}
        {unit}
        <span className="stat-total"> / {total}{unit}</span>
      </p>
      <p className="label">{label}</p>
      <div className="meter">
        <div style={{ width: `${Math.min(100, (value / total) * 100)}%` }} />
      </div>
    </div>
  )
}

export function TaskManager() {
  const windows = useOs((s) => s.windows)
  const focused = useOs((s) => s.focused)
  const root = useFs((s) => s.root)
  const { close, focus } = useOs.getState()
  const diskKb = Math.round(JSON.stringify(root).length / 1024)

  return (
    <div className="taskmgr">
      <div className="stats">
        <Stat label="PROCESSES" value={windows.length} total={16} />
        <Stat label="VISIBLE" value={windows.filter((w) => !w.minimized).length} total={Math.max(1, windows.length)} />
        <Stat label="DISK / KB" value={diskKb} total={5120} />
      </div>
      <table>
        <thead>
          <tr><th>PID</th><th>APP</th><th>TITLE</th><th>STATE</th><th /></tr>
        </thead>
        <tbody>
          {[...windows].sort((a, b) => a.pid - b.pid).map((w) => (
            <tr key={w.pid} className={focused === w.pid ? 'active' : ''} onDoubleClick={() => focus(w.pid)}>
              <td className="muted">{w.pid}</td>
              <td><span className="cell-app"><Icon name={getApp(w.appId)?.icon ?? 'grid'} size={14} /> {w.appId}</span></td>
              <td className="ellipsis">{w.title}</td>
              <td className="state">{w.minimized ? 'SLEEPING' : focused === w.pid ? 'FOCUSED' : 'RUNNING'}</td>
              <td><button className="danger small" onClick={() => close(w.pid)}>End task</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {windows.length === 0 && <p className="muted pad">No processes running.</p>}
    </div>
  )
}
