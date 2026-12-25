// App packages: install, update and remove sandboxed apps.
//
// An installed app is a folder ~/Apps/<id>.app/ holding a manifest.json and the
// app's files. Text files are stored as text; images and other binary files are
// stored as data: URLs, because the virtual file system only holds strings.
// Older single-file apps (~/Apps/<name>.app.html) still work.

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { unzipSync, strFromU8 } from 'fflate'
import { HOME, basename, join, useFs, type DirNode } from '../fs/vfs'
import { notify } from './notify'
import { useOs } from './os'

export const APPS_DIR = `${HOME}/Apps`
export const STORE_URL = '/store/index.json'

export type Permission = 'fs:read' | 'fs:write' | 'notify' | 'launch'

export const PERMISSIONS: Record<Permission, string> = {
  'fs:read': 'Read files in your home folder',
  'fs:write': 'Create, change and delete files in your home folder',
  notify: 'Show notifications',
  launch: 'Open other apps',
}
const KNOWN = Object.keys(PERMISSIONS) as Permission[]

export type AppManifest = {
  id: string
  name: string
  version: string
  description: string
  author: string
  icon: string
  entry: string
  permissions: Permission[]
}

export type CatalogEntry = AppManifest & { category: string; files: string[]; size: number }
export type InstalledApp = { id: string; path: string; kind: 'package' | 'file'; manifest: AppManifest }
export type Source = 'system' | 'store' | 'url' | 'zip' | 'folder' | 'file' | 'manual'
// A grant is tied to the app's path too, so a copy elsewhere cannot borrow it.
export type Grant = { permissions: Permission[]; version: string; source: Source; installedAt: number; path: string }

export class PkgError extends Error {}

export const MAX_FILES = 100
export const MAX_SIZE = 4 * 1024 * 1024

const ID = /^[a-z0-9][a-z0-9-]{1,39}$/
const VERSION = /^\d+\.\d+\.\d+$/
const SAFE_PATH = /^[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)*$/
export const TEXT_FILE = /\.(html?|css|m?js|json|txt|md|svg|xml|csv|map)$/i

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon',
  svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', wasm: 'application/wasm',
}
export const mimeOf = (path: string) => MIME[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'

/* ------------------------------------------------------------------ grants */

// The two apps that ship with the OS are trusted with what they ask for.
const SYSTEM_GRANTS: Record<string, Grant> = {
  notes: { permissions: ['fs:read', 'fs:write', 'notify'], version: '1.0.0', source: 'system', installedAt: 0, path: `${APPS_DIR}/notes.app.html` },
  'syscall-lab': { permissions: ['fs:read', 'notify'], version: '1.0.0', source: 'system', installedAt: 0, path: `${APPS_DIR}/syscall-lab.app.html` },
}

type GrantState = {
  grants: Record<string, Grant>
  setGrant: (id: string, g: Grant) => void
  revoke: (id: string) => void
}

export const useGrants = create<GrantState>()(
  persist(
    (set, get) => ({
      grants: SYSTEM_GRANTS,
      setGrant: (id, g) => set({ grants: { ...get().grants, [id]: g } }),
      revoke: (id) => {
        const grants = { ...get().grants }
        delete grants[id]
        set({ grants })
      },
    }),
    { name: 'anandos-grants', partialize: (s) => ({ grants: s.grants }) },
  ),
)

/** Permissions an app may actually use: what it asks for AND what you allowed. */
const grantFor = (app: Pick<InstalledApp, 'id' | 'path'>) => {
  const g = useGrants.getState().grants[app.id]
  return g && g.path === app.path ? g : undefined
}

export const effectivePermissions = (app: Pick<InstalledApp, 'id' | 'path' | 'manifest'>): Permission[] => {
  const granted = grantFor(app)?.permissions ?? []
  return app.manifest.permissions.filter((p) => granted.includes(p))
}

/** Permissions the app asks for that you have not allowed yet (empty when none). */
export const missingPermissions = (app: Pick<InstalledApp, 'id' | 'path' | 'manifest'>): Permission[] => {
  const granted = grantFor(app)?.permissions ?? []
  return app.manifest.permissions.filter((p) => !granted.includes(p))
}

/* ----------------------------------------------------------------- consent */

export type ConsentRequest = {
  kind: 'install' | 'update' | 'launch'
  manifest: AppManifest
  added: Permission[]
  from: string
  fromVersion?: string
  size?: number
  resolve: (ok: boolean) => void
}

export const useConsent = create<{ request: ConsentRequest | null }>(() => ({ request: null }))

export function askConsent(r: Omit<ConsentRequest, 'resolve'>): Promise<boolean> {
  return new Promise((done) => {
    useConsent.getState().request?.resolve(false)
    useConsent.setState({
      request: {
        ...r,
        resolve: (ok) => {
          useConsent.setState({ request: null })
          done(ok)
        },
      },
    })
  })
}

/* --------------------------------------------------------------- manifests */

const str = (v: unknown, field: string, max: number, fallback?: string): string => {
  // Optional fields may be left out or empty.
  if (fallback !== undefined && (v === undefined || v === null || v === '')) return fallback
  if (typeof v !== 'string' || !v.trim()) throw new PkgError(`manifest: "${field}" must be a non-empty string`)
  if (v.length > max) throw new PkgError(`manifest: "${field}" is longer than ${max} characters`)
  return v.trim()
}

export function validateManifest(raw: unknown): AppManifest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new PkgError('manifest.json must be a JSON object')
  const m = raw as Record<string, unknown>
  const id = str(m.id, 'id', 40)
  if (!ID.test(id)) throw new PkgError('manifest: "id" must be 2–40 lowercase letters, digits or dashes, e.g. "my-app"')
  const version = str(m.version, 'version', 20)
  if (!VERSION.test(version)) throw new PkgError('manifest: "version" must look like 1.0.0')
  const entry = str(m.entry, 'entry', 120, 'index.html')
  if (!SAFE_PATH.test(entry) || !/\.html?$/i.test(entry)) throw new PkgError('manifest: "entry" must be an .html file in the package')
  const perms = m.permissions ?? []
  if (!Array.isArray(perms)) throw new PkgError('manifest: "permissions" must be a list')
  for (const p of perms)
    if (!KNOWN.includes(p as Permission))
      throw new PkgError(`manifest: unknown permission "${String(p)}" (known: ${KNOWN.join(', ')})`)
  return {
    id,
    name: str(m.name, 'name', 40),
    version,
    description: str(m.description, 'description', 300, ''),
    author: str(m.author, 'author', 60, ''),
    icon: str(m.icon, 'icon', 40, 'package'),
    entry,
    permissions: [...new Set(perms as Permission[])],
  }
}

/** Manifest for an old single-file app, read from its <title> and <meta> tags. */
export function manifestFromHtml(html: string, fileName: string): AppManifest {
  const meta = (name: string) =>
    html.match(new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']*)["']`, 'i'))?.[1]
  const stem = fileName.replace(/\.app\.html?$|\.html?$/i, '')
  const id = stem.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'app'
  return {
    id: id.length < 2 ? `${id}-app` : id,
    name: (html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() || stem).slice(0, 40),
    version: VERSION.test(meta('os-version') ?? '') ? meta('os-version')! : '1.0.0',
    description: meta('description')?.slice(0, 300) ?? '',
    author: meta('author')?.slice(0, 60) ?? '',
    icon: meta('os-icon') || 'package',
    entry: 'index.html',
    permissions: (meta('os-permissions') ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter((p): p is Permission => (KNOWN as string[]).includes(p)),
  }
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  return 0
}

/* --------------------------------------------------------------- installed */

export function installedApps(root: DirNode = useFs.getState().root): InstalledApp[] {
  const home = root.children.home?.type === 'dir' ? root.children.home.children.anand : undefined
  const dir = home?.type === 'dir' ? home.children.Apps : undefined
  if (!dir || dir.type !== 'dir') return []
  const out: InstalledApp[] = []
  for (const [name, node] of Object.entries(dir.children)) {
    const path = `${APPS_DIR}/${name}`
    if (node.type === 'file' && name.endsWith('.app.html')) {
      out.push({ id: manifestFromHtml(node.content, name).id, path, kind: 'file', manifest: manifestFromHtml(node.content, name) })
    } else if (node.type === 'dir' && name.endsWith('.app')) {
      const mf = node.children['manifest.json']
      if (mf?.type !== 'file') continue
      try {
        const manifest = validateManifest(JSON.parse(mf.content))
        out.push({ id: manifest.id, path, kind: 'package', manifest })
      } catch {
        // A broken manifest: leave it alone, `pkg doctor` style tools can report it later.
      }
    }
  }
  return out.sort((a, b) => a.manifest.name.localeCompare(b.manifest.name))
}

export const findApp = (id: string) => installedApps().find((a) => a.id === id)
export const appAtPath = (path: string) => installedApps().find((a) => a.path === path)

/** Read a file from inside an installed package (null if missing). */
export function readPackageFile(app: InstalledApp, rel: string): string | null {
  if (!SAFE_PATH.test(rel)) return null
  if (app.kind === 'file' && rel !== app.manifest.entry) return null
  const node = useFs.getState().stat(app.kind === 'file' ? app.path : join(app.path, rel))
  return node?.type === 'file' ? node.content : null
}

/* ----------------------------------------------------------------- install */

type Files = Record<string, string>

function checkFiles(manifest: AppManifest, files: Files): number {
  const names = Object.keys(files).filter((n) => n !== 'manifest.json')
  if (names.length > MAX_FILES) throw new PkgError(`too many files (${names.length}, the limit is ${MAX_FILES})`)
  let size = 0
  for (const n of names) {
    if (!SAFE_PATH.test(n)) throw new PkgError(`unsafe file name in package: ${n}`)
    size += files[n].length
  }
  if (size > MAX_SIZE) throw new PkgError(`package is ${(size / 1048576).toFixed(1)} MB, the limit is ${MAX_SIZE / 1048576} MB`)
  if (!(manifest.entry in files)) throw new PkgError(`entry file "${manifest.entry}" is not in the package`)
  return size
}

/**
 * Ask for consent, then write the package to ~/Apps/<id>.app and record the grant.
 * Resolves false if you cancel.
 */
export async function installPackage(manifest: AppManifest, files: Files, source: Source, from: string): Promise<boolean> {
  const size = checkFiles(manifest, files)
  const existing = findApp(manifest.id)
  const dest = join(APPS_DIR, `${manifest.id}.app`)
  const grant = existing ? grantFor(existing) : undefined
  const added = manifest.permissions.filter((p) => !grant?.permissions.includes(p))
  const ok = await askConsent({
    kind: existing ? 'update' : 'install',
    manifest,
    added,
    from,
    fromVersion: existing?.manifest.version,
    size,
  })
  if (!ok) return false

  const fs = useFs.getState()
  if (existing?.kind === 'file') fs.remove(existing.path)
  const tree: Files = { 'manifest.json': JSON.stringify(manifest, null, 2) + '\n' }
  for (const [n, c] of Object.entries(files)) if (n !== 'manifest.json') tree[n] = c
  fs.putTree(dest, tree)
  useGrants.getState().setGrant(manifest.id, { permissions: manifest.permissions, version: manifest.version, source, installedAt: Date.now(), path: dest })
  forgetRemoved(manifest.id)
  notify(existing ? 'App updated' : 'App installed', `${manifest.name} ${manifest.version}`, 'success', 'packages')
  return true
}

const readJson = (text: string, what: string) => {
  try {
    return JSON.parse(text)
  } catch {
    throw new PkgError(`${what} is not valid JSON`)
  }
}

const bytesToDataUrl = (bytes: Uint8Array, mime: string) => {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${mime};base64,${btoa(bin)}`
}

async function fetchChecked(url: string): Promise<Response> {
  let res: Response
  try {
    res = await fetch(url, { cache: 'no-cache' })
  } catch {
    throw new PkgError(`could not reach ${url} (offline, or the server does not allow cross-site requests)`)
  }
  if (!res.ok) throw new PkgError(`${url}: HTTP ${res.status}`)
  return res
}

async function fetchFile(url: string, rel: string): Promise<string> {
  const res = await fetchChecked(url)
  if (TEXT_FILE.test(rel)) return res.text()
  return bytesToDataUrl(new Uint8Array(await res.arrayBuffer()), mimeOf(rel))
}

/** Install from a folder you built inside the OS, e.g. ~/Projects/my-app. */
export async function installFromFolder(path: string): Promise<boolean> {
  const fs = useFs.getState()
  const node = fs.stat(path)
  if (node?.type !== 'dir') throw new PkgError(`${path}: not a folder`)
  const files: Files = {}
  const walk = (n: DirNode, prefix: string) => {
    for (const [name, child] of Object.entries(n.children)) {
      const rel = prefix ? `${prefix}/${name}` : name
      if (child.type === 'dir') walk(child, rel)
      else files[rel] = child.content
    }
  }
  walk(node, '')
  if (!files['manifest.json']) throw new PkgError(`${basename(path)} has no manifest.json (run "pkg new <name>" to start from a template)`)
  const manifest = validateManifest(readJson(files['manifest.json'], 'manifest.json'))
  return installPackage(manifest, files, 'folder', path.replace(HOME, '~'))
}

/** Install from a .zip: manifest.json at the top, or inside one top-level folder. */
export async function installFromZip(bytes: Uint8Array, from: string): Promise<boolean> {
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    throw new PkgError(`${from} is not a valid .zip file`)
  }
  const names = Object.keys(entries).filter((n) => !n.endsWith('/') && !n.startsWith('__MACOSX/'))
  const mf = names.filter((n) => /(^|\/)manifest\.json$/.test(n)).sort((a, b) => a.length - b.length)[0]
  if (!mf) throw new PkgError(`${from} has no manifest.json`)
  const prefix = mf.slice(0, -'manifest.json'.length)
  const files: Files = {}
  for (const n of names) {
    if (!n.startsWith(prefix)) continue
    const rel = n.slice(prefix.length)
    files[rel] = TEXT_FILE.test(rel) ? strFromU8(entries[n]) : bytesToDataUrl(entries[n], mimeOf(rel))
  }
  const manifest = validateManifest(readJson(files['manifest.json'], 'manifest.json'))
  return installPackage(manifest, files, 'zip', from)
}

/** Install a single-file app (.html) by wrapping it in a package. */
export async function installFromHtml(html: string, fileName: string): Promise<boolean> {
  const manifest = manifestFromHtml(html, fileName)
  return installPackage(manifest, { 'index.html': html }, 'file', fileName)
}

/**
 * Install from the web: a .zip URL, or a manifest.json URL whose "files" list
 * names the files to download (relative to the manifest).
 */
export async function installFromUrl(url: string): Promise<boolean> {
  const abs = new URL(url, location.href)
  if (/\.zip$/i.test(abs.pathname)) {
    const res = await fetchChecked(abs.href)
    return installFromZip(new Uint8Array(await res.arrayBuffer()), abs.href)
  }
  const raw = readJson(await (await fetchChecked(abs.href)).text(), abs.href)
  const manifest = validateManifest(raw)
  const list: unknown = (raw as { files?: unknown }).files ?? [manifest.entry]
  if (!Array.isArray(list) || list.some((f) => typeof f !== 'string' || !SAFE_PATH.test(f)))
    throw new PkgError('manifest: "files" must be a list of relative file paths')
  if (list.length > MAX_FILES) throw new PkgError(`too many files (${list.length}, the limit is ${MAX_FILES})`)
  const files: Files = {}
  for (const rel of list as string[]) files[rel] = await fetchFile(new URL(rel, abs).href, rel)
  return installPackage(manifest, files, abs.origin === location.origin ? 'store' : 'url', abs.origin === location.origin ? 'App Store' : abs.host)
}

/* ------------------------------------------------------------------- store */

let catalogCache: { at: number; apps: CatalogEntry[] } | null = null

export async function fetchCatalog(force = false): Promise<CatalogEntry[]> {
  if (!force && catalogCache && Date.now() - catalogCache.at < 60_000) return catalogCache.apps
  const data = readJson(await (await fetchChecked(STORE_URL)).text(), 'store index') as { apps?: CatalogEntry[] }
  const apps = (data.apps ?? []).filter((a) => {
    try {
      validateManifest(a)
      return true
    } catch {
      return false
    }
  })
  catalogCache = { at: Date.now(), apps }
  return apps
}

export const storeManifestUrl = (id: string) => `/store/apps/${id}/manifest.json`

export async function installFromStore(id: string): Promise<boolean> {
  const entry = (await fetchCatalog()).find((a) => a.id === id)
  if (!entry) throw new PkgError(`no app called "${id}" in the store (try "pkg search")`)
  return installFromUrl(storeManifestUrl(id))
}

export type Update = { app: InstalledApp; latest: CatalogEntry }

export async function availableUpdates(force = false): Promise<Update[]> {
  const catalog = await fetchCatalog(force)
  return installedApps().flatMap((app) => {
    const latest = catalog.find((c) => c.id === app.id)
    const source = grantFor(app)?.source
    return latest && source === 'store' && compareVersions(latest.version, app.manifest.version) > 0 ? [{ app, latest }] : []
  })
}

/* --------------------------------------------------------------- uninstall */

const REMOVED_KEY = 'anandos-removed-apps'
const removedList = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(REMOVED_KEY) ?? '[]')
  } catch {
    return []
  }
}
function forgetRemoved(id: string) {
  localStorage.setItem(REMOVED_KEY, JSON.stringify(removedList().filter((x) => x !== id)))
}

export function uninstall(id: string): AppManifest {
  const app = findApp(id)
  if (!app) throw new PkgError(`"${id}" is not installed`)
  const os = useOs.getState()
  for (const w of os.windows) if (w.appId === 'sandbox' && w.args.src === app.path) os.close(w.pid)
  useFs.getState().remove(app.path, true)
  useGrants.getState().revoke(id)
  // Remember it so the OS does not put a built-in app back on the next boot.
  localStorage.setItem(REMOVED_KEY, JSON.stringify([...new Set([...removedList(), basename(app.path)])]))
  notify('App removed', app.manifest.name, 'info', 'packages')
  return app.manifest
}

/* ---------------------------------------------------------------- scaffold */

export function scaffold(name: string): string {
  const id = name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  if (!ID.test(id)) throw new PkgError('name must give a 2–40 character id, e.g. "pkg new my-app"')
  const dir = `${HOME}/Projects/${id}`
  const fs = useFs.getState()
  if (fs.stat(dir)) throw new PkgError(`~/Projects/${id} already exists`)
  const title = id.replace(/(^|-)([a-z])/g, (_m, s: string, c: string) => (s ? ' ' : '') + c.toUpperCase())
  fs.putTree(dir, {
    'manifest.json':
      JSON.stringify(
        { id, name: title, version: '1.0.0', description: 'My first AnandOS app.', author: 'anand', icon: 'rocket', entry: 'index.html', permissions: ['notify'] },
        null,
        2,
      ) + '\n',
    'index.html': `<!doctype html>
<html>
<head>
  <title>${title}</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>${title}</h1>
  <p>Edit the files in ~/Projects/${id}, then run <code>pkg install ~/Projects/${id}</code> again.</p>
  <button id="hello" class="primary">Say hello</button>
  <script src="app.js"></script>
</body>
</html>
`,
    'style.css': `body { padding: 24px; display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
h1 { margin: 0; color: var(--accent); font-size: 20px; }
p { margin: 0; color: var(--muted); }
`,
    'app.js': `// window.os is the OS API. Each call needs the permission listed in manifest.json.
document.getElementById('hello').onclick = async () => {
  const info = await os.info()
  await os.notify('Hello from ${title}', 'Running on ' + info.os + ' ' + info.version)
}
`,
  })
  return dir
}
