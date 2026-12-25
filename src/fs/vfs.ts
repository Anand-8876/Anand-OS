import { create } from 'zustand'
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval'
import { APP_SOURCES } from './seedApps'

export type FileNode = { type: 'file'; content: string; modified: number }
export type DirNode = { type: 'dir'; children: Record<string, FsNode>; modified: number }
export type FsNode = FileNode | DirNode
export type Entry = { name: string; path: string; node: FsNode }

export const HOME = '/home/anand'
const STORAGE_KEY = 'anandos-fs-v1'

export class FsError extends Error {}

const file = (content: string): FileNode => ({ type: 'file', content, modified: Date.now() })
const dir = (children: Record<string, FsNode> = {}): DirNode => ({ type: 'dir', children, modified: Date.now() })

// Built-in apps you uninstalled, so boot does not put them back.
const removedApps = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem('anandos-removed-apps') ?? '[]')
  } catch {
    return []
  }
}

const seedAppsDir = () =>
  dir(Object.fromEntries(Object.entries(APP_SOURCES).map(([name, src]) => [name, file(src)])))

function ensureDefaults(root: DirNode): DirNode {
  const home = lookup(root, HOME)
  if (home?.type === 'dir') {
    const apps = home.children.Apps
    if (!apps) home.children.Apps = seedAppsDir()
    else if (apps.type === 'dir')
      for (const [name, src] of Object.entries(APP_SOURCES)) {
        const existing = apps.children[name]
        if (!existing) {
          if (!removedApps().includes(name)) apps.children[name] = file(src)
        }
        else if (existing.type === 'file')
          existing.content = existing.content.replace('content="🗒️"', 'content="notes"').replace('content="🧪"', 'content="flask"')
      }
  }
  return root
}

export function seedTree(): DirNode {
  return dir({
    home: dir({
      anand: dir({
        Desktop: dir({
          'welcome.txt': file(
            'Welcome to AnandOS\n\nThings to try:\n  - Open Terminal and type `help`\n  - Try a pipe: cat ~/Documents/notes.md | grep OS\n  - Browse your files in Files\n  - Open About Me to see my projects\n  - Right-click the desktop\n  - Drag a window to the screen edge to snap it\n',
          ),
        }),
        Documents: dir({
          'notes.md': file(
            '# Notes\n\nEverything in this OS is stored in your browser (IndexedDB).\nReload the page and your files and windows come back.\n',
          ),
        }),
        Apps: seedAppsDir(),
        Projects: dir({
          'codearena.url': file('https://coding-round.vercel.app/\n'),
          'steel-breaker.url': file('https://steel-breaker.vercel.app/\n'),
          'resume-builder.url': file('https://resume-builder-six-liart.vercel.app/login\n'),
        }),
      }),
    }),
    etc: dir({ 'os-release': file('NAME=AnandOS\nVERSION=0.1.0\nKERNEL=react-18\n') }),
    tmp: dir(),
  })
}

const segments = (path: string) => path.split('/').filter(Boolean)

export function normalize(cwd: string, path: string): string {
  const raw = path.startsWith('/') ? path : path === '~' || path.startsWith('~/') ? HOME + path.slice(1) : `${cwd}/${path}`
  const out: string[] = []
  for (const part of raw.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return '/' + out.join('/')
}

export const basename = (path: string) => segments(path).pop() ?? '/'
export const dirname = (path: string) => '/' + segments(path).slice(0, -1).join('/')
export const join = (a: string, b: string) => (a === '/' ? `/${b}` : `${a}/${b}`)
export const prettyPath = (path: string) => (path === HOME || path.startsWith(HOME + '/') ? '~' + path.slice(HOME.length) : path)

function lookup(root: DirNode, path: string): FsNode | null {
  let node: FsNode = root
  for (const seg of segments(path)) {
    if (node.type !== 'dir') return null
    const next: FsNode | undefined = node.children[seg]
    if (!next) return null
    node = next
  }
  return node
}

function parentDir(root: DirNode, path: string): DirNode {
  const parent = lookup(root, dirname(path))
  if (!parent || parent.type !== 'dir') throw new FsError(`${dirname(path)}: no such directory`)
  return parent
}

export function uniqueName(dirPath: string, base: string, ext = ''): string {
  const parent = useFs.getState().stat(dirPath)
  if (!parent || parent.type !== 'dir') return base + ext
  let name = base + ext
  let i = 2
  while (parent.children[name]) name = `${base} ${i++}${ext}`
  return name
}

type FsState = {
  root: DirNode
  ready: boolean
  load: () => Promise<void>
  stat: (path: string) => FsNode | null
  list: (path: string) => Entry[]
  read: (path: string) => string
  write: (path: string, content: string, append?: boolean) => void
  mkdir: (path: string) => void
  remove: (path: string, recursive?: boolean) => void
  move: (from: string, to: string) => void
  copy: (from: string, to: string) => void
  /** Replace the folder at `path` with these files (relative paths) in one step. */
  putTree: (path: string, files: Record<string, string>) => void
  reset: () => Promise<void>
}

function mutate(fn: (root: DirNode) => void) {
  const root = structuredClone(useFs.getState().root)
  fn(root)
  useFs.setState({ root })
  void idbSet(STORAGE_KEY, root)
}

export const useFs = create<FsState>((set, get) => ({
  root: seedTree(),
  ready: false,

  load: async () => {
    const saved = (await idbGet(STORAGE_KEY)) as DirNode | undefined
    if (saved) {
      const root = ensureDefaults(saved)
      set({ root, ready: true })
      await idbSet(STORAGE_KEY, root)
    } else {
      set({ ready: true })
      await idbSet(STORAGE_KEY, get().root)
    }
  },

  stat: (path) => lookup(get().root, path),

  list: (path) => {
    const node = lookup(get().root, path)
    if (!node) throw new FsError(`${path}: no such file or directory`)
    if (node.type !== 'dir') throw new FsError(`${path}: not a directory`)
    return Object.entries(node.children)
      .map(([name, child]) => ({ name, path: join(path, name), node: child }))
      .sort((a, b) => (a.node.type === b.node.type ? a.name.localeCompare(b.name) : a.node.type === 'dir' ? -1 : 1))
  },

  read: (path) => {
    const node = lookup(get().root, path)
    if (!node) throw new FsError(`${path}: no such file or directory`)
    if (node.type === 'dir') throw new FsError(`${path}: is a directory`)
    return node.content
  },

  write: (path, content, append = false) => {
    if (path === '/') throw new FsError('/: is a directory')
    mutate((root) => {
      const parent = parentDir(root, path)
      const name = basename(path)
      const existing = parent.children[name]
      if (existing?.type === 'dir') throw new FsError(`${path}: is a directory`)
      parent.children[name] = file(append && existing ? existing.content + content : content)
      parent.modified = Date.now()
    })
  },

  mkdir: (path) => {
    mutate((root) => {
      let node: DirNode = root
      for (const seg of segments(path)) {
        const next: FsNode | undefined = node.children[seg]
        if (!next) {
          const created = dir()
          node.children[seg] = created
          node.modified = Date.now()
          node = created
        } else if (next.type === 'dir') node = next
        else throw new FsError(`${path}: a file is in the way`)
      }
    })
  },

  remove: (path, recursive = false) => {
    if (path === '/' || path === HOME) throw new FsError(`${path}: refusing to remove a protected directory`)
    mutate((root) => {
      const parent = parentDir(root, path)
      const name = basename(path)
      const target = parent.children[name]
      if (!target) throw new FsError(`${path}: no such file or directory`)
      if (target.type === 'dir' && Object.keys(target.children).length > 0 && !recursive)
        throw new FsError(`${path}: directory not empty (use -r)`)
      delete parent.children[name]
      parent.modified = Date.now()
    })
  },

  move: (from, to) => {
    if (from === '/' || from === HOME) throw new FsError(`${from}: refusing to move a protected directory`)
    mutate((root) => {
      const src = lookup(root, from)
      if (!src) throw new FsError(`${from}: no such file or directory`)
      const destNode = lookup(root, to)
      const dest = destNode?.type === 'dir' ? join(to, basename(from)) : to
      if (dest === from) return
      if (dest.startsWith(from + '/')) throw new FsError(`cannot move ${from} into itself`)
      const destParent = parentDir(root, dest)
      if (destParent.children[basename(dest)]?.type === 'dir') throw new FsError(`${dest}: already exists`)
      const srcParent = parentDir(root, from)
      delete srcParent.children[basename(from)]
      destParent.children[basename(dest)] = src
      srcParent.modified = destParent.modified = Date.now()
    })
  },

  copy: (from, to) => {
    mutate((root) => {
      const src = lookup(root, from)
      if (!src) throw new FsError(`${from}: no such file or directory`)
      const destNode = lookup(root, to)
      const dest = destNode?.type === 'dir' ? join(to, basename(from)) : to
      if (dest === from || dest.startsWith(from + '/')) throw new FsError(`cannot copy ${from} into itself`)
      const destParent = parentDir(root, dest)
      if (destParent.children[basename(dest)]?.type === 'dir') throw new FsError(`${dest}: already exists`)
      destParent.children[basename(dest)] = { ...structuredClone(src), modified: Date.now() }
      destParent.modified = Date.now()
    })
  },

  putTree: (path, files) => {
    if (path === '/' || path === HOME) throw new FsError(`${path}: refusing to replace a protected directory`)
    mutate((root) => {
      const parent = parentDir(root, path)
      const folder = dir()
      for (const [rel, content] of Object.entries(files)) {
        const parts = segments(rel)
        let node = folder
        for (const seg of parts.slice(0, -1)) {
          const next: FsNode = node.children[seg] ?? dir()
          if (next.type !== 'dir') throw new FsError(`${rel}: a file is in the way`)
          node.children[seg] = next
          node = next
        }
        node.children[parts[parts.length - 1]] = file(content)
      }
      parent.children[basename(path)] = folder
      parent.modified = Date.now()
    })
  },

  reset: async () => {
    await idbDel(STORAGE_KEY)
    const root = seedTree()
    set({ root })
    await idbSet(STORAGE_KEY, root)
  },
}))
