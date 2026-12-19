import { HOME, basename, normalize, prettyPath, useFs, type DirNode } from '../fs/vfs'
import { notify } from './notify'
import { useOs } from './os'
import { getApp } from './registry'

export const APPS_DIR = `${HOME}/Apps`

export type Permission = 'fs:read' | 'fs:write' | 'notify' | 'launch'
export type Manifest = { title: string; icon: string; permissions: Permission[] }
export type SyscallLog = { id: number; name: string; detail: string; allowed: boolean; time: number }

const KNOWN: Permission[] = ['fs:read', 'fs:write', 'notify', 'launch']

const REQUIRED: Record<string, Permission | null> = {
  'fs.list': 'fs:read',
  'fs.read': 'fs:read',
  'fs.write': 'fs:write',
  'fs.mkdir': 'fs:write',
  'fs.remove': 'fs:write',
  notify: 'notify',
  launch: 'launch',
  info: null,
  'window.setTitle': null,
}

export class SyscallError extends Error {}

export function parseManifest(html: string, fallbackTitle: string): Manifest {
  const meta = (name: string) =>
    html.match(new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']*)["']`, 'i'))?.[1]
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() || fallbackTitle
  const permissions = (meta('os-permissions') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p): p is Permission => (KNOWN as string[]).includes(p))
  return { title, icon: meta('os-icon') || 'package', permissions }
}

export function installedApps(root: DirNode): { path: string; manifest: Manifest }[] {
  const apps = root.children.home?.type === 'dir' ? root.children.home.children.anand : undefined
  const dir = apps?.type === 'dir' ? apps.children.Apps : undefined
  if (!dir || dir.type !== 'dir') return []
  return Object.entries(dir.children)
    .filter(([name, node]) => node.type === 'file' && name.endsWith('.app.html'))
    .map(([name, node]) => ({
      path: `${APPS_DIR}/${name}`,
      manifest: parseManifest(node.type === 'file' ? node.content : '', name.replace('.app.html', '')),
    }))
}

function confine(raw: unknown, forWrite: boolean): string {
  if (typeof raw !== 'string') throw new SyscallError('EINVAL: path must be a string')
  const path = normalize(HOME, raw)
  if (path !== HOME && !path.startsWith(HOME + '/')) throw new SyscallError(`EACCES: ${path} is outside the home directory`)
  if (forWrite && (path === APPS_DIR || path.startsWith(APPS_DIR + '/')))
    throw new SyscallError('EACCES: ~/Apps is read-only for sandboxed apps')
  return path
}

export function syscall(pid: number, manifest: Manifest, name: string, args: unknown[]): unknown {
  if (!(name in REQUIRED)) throw new SyscallError(`ENOSYS: unknown syscall ${name}`)
  const needed = REQUIRED[name]
  if (needed && !manifest.permissions.includes(needed))
    throw new SyscallError(`EPERM: ${name} needs the "${needed}" permission`)

  const fs = useFs.getState()
  switch (name) {
    case 'fs.list':
      return fs.list(confine(args[0], false)).map((e) => ({ name: e.name, type: e.node.type, path: prettyPath(e.path) }))
    case 'fs.read':
      return fs.read(confine(args[0], false))
    case 'fs.write':
      if (typeof args[1] !== 'string') throw new SyscallError('EINVAL: content must be a string')
      if (args[1].length > 512_000) throw new SyscallError('EFBIG: file larger than 500 KB')
      fs.write(confine(args[0], true), args[1])
      return true
    case 'fs.mkdir':
      fs.mkdir(confine(args[0], true))
      return true
    case 'fs.remove':
      fs.remove(confine(args[0], true), true)
      return true
    case 'notify':
      notify(String(args[0] ?? '').slice(0, 80), args[1] ? String(args[1]).slice(0, 200) : undefined, 'info', manifest.title)
      return true
    case 'launch': {
      const appId = String(args[0])
      if (!getApp(appId) || appId === 'sandbox') throw new SyscallError(`ENOENT: no app ${appId}`)
      return useOs.getState().launch(appId, (args[1] as Record<string, string>) ?? {})
    }
    case 'info':
      return { os: 'AnandOS', version: '0.3.0', pid, user: 'anand', permissions: manifest.permissions }
    case 'window.setTitle':
      useOs.getState().update(pid, { title: String(args[0] ?? manifest.title).slice(0, 60) })
      return true
  }
  return undefined
}

export const describeArgs = (args: unknown[]) =>
  args
    .map((a) => (typeof a === 'string' ? (a.length > 40 ? JSON.stringify(a.slice(0, 40) + '…') : JSON.stringify(a)) : JSON.stringify(a)))
    .join(', ')

const SDK = `(() => {
  let seq = 0
  const pending = new Map()
  window.addEventListener('message', (e) => {
    const m = e.data
    if (!m || m.type !== 'syscall:result' || e.source !== parent) return
    const p = pending.get(m.id)
    if (!p) return
    pending.delete(m.id)
    m.ok ? p.resolve(m.value) : p.reject(new Error(m.error))
  })
  const call = (name, ...args) => new Promise((resolve, reject) => {
    const id = ++seq
    pending.set(id, { resolve, reject })
    parent.postMessage({ type: 'syscall', id, name, args }, '*')
  })
  window.os = Object.freeze({
    fs: Object.freeze({
      list: (p) => call('fs.list', p),
      read: (p) => call('fs.read', p),
      write: (p, c) => call('fs.write', p, c),
      mkdir: (p) => call('fs.mkdir', p),
      remove: (p) => call('fs.remove', p),
    }),
    notify: (title, body) => call('notify', title, body),
    launch: (app, args) => call('launch', app, args),
    info: () => call('info'),
    setTitle: (t) => call('window.setTitle', t),
  })
})()`

const baseCss = (accent: string) => `
:root { --accent: ${accent}; --bg: #000; --surface: #0d0507; --raised: #1a080d; --input: #080304; --border: #2e1016;
  --text: #ffe8ec; --muted: #9a5a66; --alert: #ffb020; --link: #ff8fa3; --maroon: #800020;
  --mono: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace; color-scheme: dark; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: var(--surface); color: var(--text); font: 13px var(--mono); }
button { font: 12px var(--mono); color: var(--accent); background: transparent; border: 1px solid #451722; padding: 6px 12px; cursor: pointer;
  clip-path: polygon(0 0, calc(100% - 7px) 0, 100% 7px, 100% 100%, 7px 100%, 0 calc(100% - 7px)); }
button:hover { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
button.primary { background: var(--maroon); color: #fff; font-weight: 700; border-color: var(--accent); }
button.danger { color: var(--alert); border-color: color-mix(in srgb, var(--alert) 40%, transparent); }
code { color: var(--link); }
::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-thumb { background: #4a1622; }
`

export function buildSrcdoc(html: string, accent: string): string {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:">`
  const inject = `${csp}<style>${baseCss(accent)}</style><script>${SDK}</script>`
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + inject) : inject + html
}

export const appTitleFromPath = (path: string) => basename(path).replace('.app.html', '')
