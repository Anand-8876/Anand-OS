import { openUrl } from '../kernel/launch'
import { Icon } from '../wm/Icon'

const PROJECTS = [
  {
    name: 'CodeArena',
    tag: 'FULL-STACK',
    stack: 'Node.js · Express · SQLite · Python',
    url: 'https://coding-round.vercel.app/',
    blurb: '100 DSA problems, a Monaco editor and a sandboxed Python/JS judge with time, output and memory limits.',
  },
  {
    name: 'Interactive 3D Web Experience',
    tag: 'THREE.JS',
    stack: 'JavaScript · Three.js · Web Audio',
    url: 'https://steel-breaker.vercel.app/',
    blurb: 'Framework-free real-time 3D in the browser, with particle effects and procedural audio.',
  },
  {
    name: 'Resume Builder',
    tag: 'WEB APP',
    stack: 'Next.js · TypeScript',
    url: 'https://resume-builder-six-liart.vercel.app/login',
    blurb: 'Build and export resumes from structured sections.',
  },
]

const SKILLS = ['TypeScript', 'React', 'Node.js', 'MongoDB', 'Redis', 'AWS', 'Docker', 'Nginx', 'GitLab CI/CD', 'Three.js', 'Claude API', 'Security']

const LINKS = [
  { label: 'GitHub', url: 'https://github.com/Anand-8876' },
  { label: 'LinkedIn', url: 'https://linkedin.com/in/anand-29b9b3257' },
]

export function About() {
  return (
    <div className="about">
      <header className="about-hero">
        <div className="about-avatar">A<span>.</span></div>
        <div>
          <span className="kicker">THE HUMAN BEHIND THE TERMINAL</span>
          <h1>Hey, I'm Anand<span className="accent-text">.</span></h1>
        </div>
      </header>

      <p className="about-role">
        Software Development Engineer
        <br />
        <span className="muted">Full-stack · Cloud &amp; Application Security</span>
      </p>
      <p className="about-bio">
        I build production software for a surgical-robotics company, owning features end to end: MongoDB schemas, REST APIs,
        React dashboards, CI/CD and AWS. I led the security hardening of a multi-tenant healthcare platform. This OS is my
        playground — built with React, TypeScript, Zustand and IndexedDB. Take a look around.
      </p>
      <div className="row about-links">
        {LINKS.map((l) => (
          <a key={l.label} className="button" href={l.url} target="_blank" rel="noreferrer">
            {l.label} <Icon name="external" size={13} />
          </a>
        ))}
      </div>

      <div className="section-head">
        <h2>SELECTED PROJECTS</h2>
        <span className="muted small">{String(PROJECTS.length).padStart(2, '0')} / featured</span>
      </div>
      <div className="project-list">
        {PROJECTS.map((p) => (
          <article key={p.name} className="project-card">
            <div className="project-head">
              <h3>{p.name}</h3>
              <span className="tag-outline">{p.tag}</span>
            </div>
            <p className="project-blurb">{p.blurb}</p>
            <p className="muted small">{p.stack}</p>
            <div className="row">
              <button className="primary" onClick={() => openUrl(p.url)}>Open here →</button>
              <a className="button" href={p.url} target="_blank" rel="noreferrer">New tab ↗</a>
            </div>
          </article>
        ))}
      </div>

      <h2 className="section-title">TOOLS OF THE TRADE</h2>
      <div className="chips">
        {SKILLS.map((s) => (
          <span key={s} className="skill">{s}</span>
        ))}
      </div>
    </div>
  )
}
