import { HOME, normalize, prettyPath, useFs } from '../fs/vfs'
import { notify } from './notify'
import { useOs } from './os'
import { getApp } from './registry'

import { APPS_DIR, mimeOf, readPackageFile, type InstalledApp, type Permission } from './packages'

export { APPS_DIR, installedApps } from './packages'
export type SyscallLog = { id: number; name: string; detail: string; allowed: boolean; time: number }

/** What a running app is: its package, and the permissions it may really use. */
export type AppContext = { pid: number; app: InstalledApp; permissions: Permission[] }

export const OS_VERSION = '0.5.0'

const REQUIRED: Record<string, Permission | null> = {
  'fs.list': 'fs:read',
  'fs.read': 'fs:read',
  'fs.write': 'fs:write',
  'fs.mkdir': 'fs:write',
  'fs.remove': 'fs:write',
  notify: 'notify',
  launch: 'launch',
  info: null,
  'app.read': null,
  'window.setTitle': null,
}

export class SyscallError extends Error {}

function confine(raw: unknown, forWrite: boolean): string {
  if (typeof raw !== 'string') throw new SyscallError('EINVAL: path must be a string')
  const path = normalize(HOME, raw)
  if (path !== HOME && !path.startsWith(HOME + '/')) throw new SyscallError(`EACCES: ${path} is outside the home directory`)
  if (forWrite && (path === APPS_DIR || path.startsWith(APPS_DIR + '/')))
    throw new SyscallError('EACCES: ~/Apps is read-only for sandboxed apps')
  return path
}

export function syscall(ctx: AppContext, name: string, args: unknown[]): unknown {
  if (!(name in REQUIRED)) throw new SyscallError(`ENOSYS: unknown syscall ${name}`)
  const needed = REQUIRED[name]
  if (needed && !ctx.permissions.includes(needed))
    throw new SyscallError(
      ctx.app.manifest.permissions.includes(needed)
        ? `EPERM: ${name} needs "${needed}", which you did not allow`
        : `EPERM: ${name} needs the "${needed}" permission`,
    )
  const { pid, app } = ctx
  const title = app.manifest.name

  const fs = useFs.getState()
  switch (name) {
    case 'fs.list':
      return fs.list(confine(args[0], false)).map((e) => ({ name: e.name, type: e.node.type, path: prettyPath(e.path) }))
    case 'fs.read':
      return fs.read(confine(args[0], false))
    case 'fs.write':
      if (typeof args[1] !== 'string') throw new SyscallError('EINVAL: content must be a string')
      if (args[1].length > 2_000_000) throw new SyscallError('EFBIG: file larger than 2 MB')
      fs.write(confine(args[0], true), args[1])
      return true
    case 'fs.mkdir':
      fs.mkdir(confine(args[0], true))
      return true
    case 'fs.remove':
      fs.remove(confine(args[0], true), true)
      return true
    case 'notify':
      notify(String(args[0] ?? '').slice(0, 80), args[1] ? String(args[1]).slice(0, 200) : undefined, 'info', title)
      return true
    case 'launch': {
      const appId = String(args[0])
      if (!getApp(appId) || appId === 'sandbox') throw new SyscallError(`ENOENT: no app ${appId}`)
      return useOs.getState().launch(appId, (args[1] as Record<string, string>) ?? {})
    }
    case 'info':
      return { os: 'AnandOS', version: OS_VERSION, pid, user: 'anand', app: app.id, appVersion: app.manifest.version, permissions: ctx.permissions }
    case 'app.read': {
      const content = typeof args[0] === 'string' ? readPackageFile(app, args[0].replace(/^\.?\//, '')) : null
      if (content === null) throw new SyscallError(`ENOENT: ${String(args[0])} is not in this app's package`)
      return content
    }
    case 'window.setTitle':
      useOs.getState().update(pid, { title: String(args[0] ?? title).slice(0, 60) })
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
    app: Object.freeze({ read: (p) => call('app.read', p) }),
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

const isLocal = (ref: string) => !!ref && !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)
const cleanRef = (ref: string) => ref.replace(/^\.\//, '').split(/[?#]/)[0]

const asDataUrl = (rel: string, content: string) =>
  content.startsWith('data:') ? content : `data:${mimeOf(rel)};charset=utf-8,${encodeURIComponent(content)}`

/**
 * Turn a package into one HTML document: the iframe has no URL to load files
 * from, so local scripts, stylesheets and media are inlined.
 */
export function bundle(app: InstalledApp, read: (rel: string) => string | null = (rel) => readPackageFile(app, rel)): string | null {
  const html = read(app.manifest.entry)
  if (html === null) return null
  const base = app.manifest.entry.includes('/') ? app.manifest.entry.slice(0, app.manifest.entry.lastIndexOf('/') + 1) : ''
  const resolveRel = (ref: string) => {
    const out: string[] = []
    for (const part of (base + cleanRef(ref)).split('/')) {
      if (part === '..') out.pop()
      else if (part && part !== '.') out.push(part)
    }
    return out.join('/')
  }
  const file = (ref: string) => (isLocal(ref) ? read(resolveRel(ref)) : null)
  const cssUrls = (css: string) =>
    css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, _q, ref: string) => {
      const c = file(ref)
      return c === null ? m : `url("${asDataUrl(resolveRel(ref), c)}")`
    })

  return html
    .replace(/<script\b([^>]*?)\ssrc=(["'])([^"']+)\2([^>]*)>\s*<\/script>/gi, (m, pre: string, _q, ref: string, post: string) => {
      const js = file(ref)
      return js === null ? m : `<script${pre}${post}>${js.replace(/<\/script/gi, '<\\/script')}</script>`
    })
    .replace(/<link\b[^>]*>/gi, (tag) => {
      const href = tag.match(/\shref=(["'])([^"']+)\1/i)?.[2]
      if (!href) return tag
      const content = file(href)
      if (content === null) return tag
      if (/\srel=(["'])stylesheet\1/i.test(tag)) return `<style>${cssUrls(content).replace(/<\/style/gi, '<\\/style')}</style>`
      return tag.replace(href, asDataUrl(resolveRel(href), content))
    })
    .replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_m, attrs: string, css: string) => `<style${attrs}>${cssUrls(css)}</style>`)
    .replace(/(<(?:img|audio|video|source|track|input)\b[^>]*?\s(?:src|poster)=)(["'])([^"']+)\2/gi, (m, pre: string, q: string, ref: string) => {
      const c = file(ref)
      return c === null ? m : `${pre}${q}${asDataUrl(resolveRel(ref), c)}${q}`
    })
}

export function buildSrcdoc(html: string, accent: string): string {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:">`
  // The policy goes first, before anything the app wrote, so no app script can run ahead of it.
  const body = html.replace(/^\uFEFF?\s*<!doctype[^>]*>/i, '')
  return `<!doctype html><html><head>${csp}<meta charset="utf-8"><style>${baseCss(accent)}</style><script>${SDK}</script>${body}`
}
