import { notify } from '../kernel/notify'

const TOKENS: [string, string][] = [
  ['Base', '#000000'],
  ['Surface', '#0D0507'],
  ['Raised', '#1A080D'],
  ['Input', '#080304'],
  ['Border', '#2E1016'],
  ['Strong', '#451722'],
  ['Text', '#FFE8EC'],
  ['Muted', '#9A5A66'],
  ['Dim', '#5A2D36'],
  ['Crimson', '#E0315F'],
  ['Maroon', '#800020'],
  ['Deep', '#3D0A14'],
  ['Amber', '#FFB020'],
  ['Rose', '#FF8FA3'],
  ['Close', '#FF4444'],
]

const SCALE = [11, 12, 13, 15, 20, 28, 40]

export function DesignSystem() {
  const ping = (variant: string) => notify(variant, 'Component interaction preview', 'info', 'design')
  return (
    <div className="design">
      <h1 className="settings-title">AnandOS / Design system</h1>
      <p className="label">MAROON NIGHT · TOKENS &amp; COMPONENTS</p>

      <section>
        <h2>COLOUR</h2>
        <div className="token-grid">
          {TOKENS.map(([label, color]) => (
            <button key={label} className="token" onClick={() => void navigator.clipboard?.writeText(color)} title="Copy hex">
              <span className="token-swatch" style={{ background: color }} />
              <span>{label}</span>
              <span className="muted small">{color}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>TYPE · JETBRAINS MONO / INTER</h2>
        {SCALE.map((s) => (
          <p key={s} className="type-row" style={{ fontSize: s }}>
            Aa / {s} / AnandOS
          </p>
        ))}
        <p className="type-sans">Inter is used only for long-form body text, like the About Me bio.</p>
      </section>

      <section>
        <h2>CONTROLS</h2>
        <div className="row">
          <button className="primary" onClick={() => ping('Primary')}>Primary</button>
          <button onClick={() => ping('Secondary')}>Secondary</button>
          <button className="ghost" onClick={() => ping('Ghost')}>Ghost</button>
          <button className="danger" onClick={() => ping('Danger')}>Danger</button>
        </div>
        <input className="field design-input" aria-label="Component input" placeholder="> Search the system" />
        <div className="chips">
          <span className="chip">fs:read</span>
          <span className="tag-outline">FULL-STACK</span>
          <span className="skill">React</span>
        </div>
      </section>

      <section>
        <h2>MOTION</h2>
        <p className="muted design-note">
          Windows enter from 97% → 100% over 160ms. The focus glow pulses once. Titles glitch with a two-frame crimson/rose split
          on hover. The terminal cursor blinks every second. Reduced-motion preferences are respected.
        </p>
      </section>
    </div>
  )
}
