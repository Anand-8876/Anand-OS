import { useOs } from '../kernel/os'
import { ACCENTS, WALLPAPERS } from '../kernel/theme'
import { useFs } from '../fs/vfs'

const GLYPHS: Record<string, string> = { grid: '▱', matrix: '⋮', neon: '◉', circuit: '⌘', void: '·' }

export function Settings() {
  const wallpaper = useOs((s) => s.wallpaper)
  const accent = useOs((s) => s.accent)
  const { setWallpaper, setAccent, closeAll, lock, launch } = useOs.getState()

  const restart = () => {
    sessionStorage.removeItem('anandos-booted')
    window.location.reload()
  }

  return (
    <div className="settings">
      <h1 className="settings-title">Make yourself at home.</h1>

      <section>
        <h2>PERSONALIZATION / WALLPAPER</h2>
        <div className="wallpapers">
          {WALLPAPERS.map((w) => (
            <button
              key={w.id}
              aria-pressed={wallpaper === w.id}
              className={`wallpaper-card ${wallpaper === w.id ? 'active' : ''}`}
              onClick={() => setWallpaper(w.id)}
            >
              <span className="wallpaper-preview" style={{ background: w.css }}>
                <span className="wallpaper-glyph">{GLYPHS[w.id]}</span>
              </span>
              <span>{w.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>ACCENT</h2>
        <div className="accents">
          {ACCENTS.map((c) => (
            <button
              key={c}
              aria-label={`Accent ${c}`}
              aria-pressed={accent === c}
              className={`accent-dot ${accent === c ? 'active' : ''}`}
              style={{ background: c, color: c }}
              onClick={() => setAccent(c)}
            />
          ))}
        </div>
      </section>

      <section>
        <h2>SYSTEM</h2>
        <div className="row">
          <button onClick={lock}>Lock session</button>
          <button onClick={restart}>Restart system</button>
          <button onClick={closeAll}>Close all windows</button>
          <button onClick={() => launch('design')}>Design reference ↗</button>
          <button
            className="danger"
            onClick={() => window.confirm('Reset the file system to its defaults? Your files will be deleted.') && void useFs.getState().reset()}
          >
            Reset file system
          </button>
        </div>
        <p className="muted small settings-foot">
          AnandOS 0.3.0 · Browser edition
          <br />
          Files live in IndexedDB; windows and settings in localStorage. No tracking.
        </p>
      </section>
    </div>
  )
}
