import { FsError, HOME, basename, join, normalize, prettyPath, useFs, type DirNode, type FsNode } from '../fs/vfs'
import { allApps, getApp } from '../kernel/registry'
import { useOs } from '../kernel/os'
import { openPath } from '../kernel/launch'
import { notify } from '../kernel/notify'
import { ACCENTS, WALLPAPERS } from '../kernel/theme'
import { installedApps } from '../kernel/sandbox'

export type ShellEnv = { cwd: string; history: string[]; clear: boolean; pid?: number }
export type ShellResult = { out: string; err: string }

type Op = { op: '|' | '>' | '>>' }
type Token = string | Op
type Command = { desc: string; usage?: string; run: (args: string[], stdin: string, env: ShellEnv) => string }

export class ShellError extends Error {}

export const SWATCH = '@@swatch@@'

const bootTime = Date.now()
const fs = () => useFs.getState()
const isOp = (t: Token): t is Op => typeof t !== 'string'

export function tokenize(line: string): Token[] {
  const tokens: Token[] = []
  let cur = ''
  let has = false
  let quote: string | null = null
  const push = () => {
    if (has) tokens.push(cur)
    cur = ''
    has = false
  }
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote) {
      if (c === quote) quote = null
      else cur += c
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      has = true
    } else if (c === ' ' || c === '\t') push()
    else if (c === '|') {
      push()
      tokens.push({ op: '|' })
    } else if (c === '>') {
      push()
      if (line[i + 1] === '>') {
        tokens.push({ op: '>>' })
        i++
      } else tokens.push({ op: '>' })
    } else {
      cur += c
      has = true
    }
  }
  if (quote) throw new ShellError('syntax error: unterminated quote')
  push()
  return tokens
}

const flags = (args: string[]) => ({
  set: new Set(args.filter((a) => a.startsWith('-') && a.length > 1).flatMap((a) => a.slice(1).split(''))),
  rest: args.filter((a) => !(a.startsWith('-') && a.length > 1)),
})

const resolve = (env: ShellEnv, p: string) => normalize(env.cwd, p)

function readInputs(args: string[], stdin: string, env: ShellEnv) {
  return args.length ? args.map((a) => fs().read(resolve(env, a))).join('') : stdin
}

function treeLines(node: DirNode, prefix = ''): string[] {
  const entries = Object.entries(node.children).sort(([a], [b]) => a.localeCompare(b))
  return entries.flatMap(([name, child], i) => {
    const last = i === entries.length - 1
    const line = `${prefix}${last ? '└── ' : '├── '}${name}${child.type === 'dir' ? '/' : ''}`
    return child.type === 'dir' ? [line, ...treeLines(child, prefix + (last ? '    ' : '│   '))] : [line]
  })
}

function uptime() {
  const s = Math.floor((Date.now() - bootTime) / 1000)
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`
}

export const commands: Record<string, Command> = {
  help: {
    desc: 'list available commands',
    run: () =>
      Object.entries(commands)
        .map(([name, c]) => `  ${(c.usage ?? name).padEnd(24)} ${c.desc}`)
        .join('\n') + '\n\nPipes (|) and redirects (>, >>) work, e.g.  ls ~ | grep D > out.txt',
  },
  ls: {
    desc: 'list directory contents',
    usage: 'ls [path...]',
    run: (args, _stdin, env) => {
      const targets = args.length ? args : ['.']
      return targets
        .map((t) => {
          const path = resolve(env, t)
          const node = fs().stat(path)
          if (!node) throw new FsError(`${t}: no such file or directory`)
          if (node.type === 'file') return basename(path)
          const body = fs()
            .list(path)
            .map((e) => (e.node.type === 'dir' ? e.name + '/' : e.name))
            .join('\n')
          return targets.length > 1 ? `${t}:\n${body}` : body
        })
        .join('\n\n')
    },
  },
  cd: {
    desc: 'change directory',
    usage: 'cd [path]',
    run: (args, _stdin, env) => {
      const path = resolve(env, args[0] ?? HOME)
      const node = fs().stat(path)
      if (!node) throw new FsError(`${args[0]}: no such file or directory`)
      if (node.type !== 'dir') throw new FsError(`${args[0]}: not a directory`)
      env.cwd = path
      return ''
    },
  },
  pwd: { desc: 'print working directory', run: (_a, _s, env) => env.cwd },
  cat: { desc: 'print files (or stdin)', usage: 'cat [file...]', run: readInputs },
  echo: { desc: 'print text', usage: 'echo [text...]', run: (args) => args.join(' ') },
  mkdir: {
    desc: 'create directories (parents included)',
    usage: 'mkdir <dir...>',
    run: (args, _s, env) => {
      if (!args.length) throw new ShellError('missing operand')
      args.forEach((a) => fs().mkdir(resolve(env, a)))
      return ''
    },
  },
  touch: {
    desc: 'create empty files',
    usage: 'touch <file...>',
    run: (args, _s, env) => {
      if (!args.length) throw new ShellError('missing operand')
      args.forEach((a) => fs().write(resolve(env, a), '', true))
      return ''
    },
  },
  rm: {
    desc: 'remove files or directories',
    usage: 'rm [-r] <path...>',
    run: (args, _s, env) => {
      const { set, rest } = flags(args)
      if (!rest.length) throw new ShellError('missing operand')
      rest.forEach((a) => fs().remove(resolve(env, a), set.has('r') || set.has('f')))
      return ''
    },
  },
  mv: {
    desc: 'move or rename',
    usage: 'mv <from> <to>',
    run: (args, _s, env) => {
      if (args.length !== 2) throw new ShellError('usage: mv <from> <to>')
      fs().move(resolve(env, args[0]), resolve(env, args[1]))
      return ''
    },
  },
  tree: {
    desc: 'show a directory tree',
    usage: 'tree [path]',
    run: (args, _s, env) => {
      const path = resolve(env, args[0] ?? '.')
      const node = fs().stat(path)
      if (!node || node.type !== 'dir') throw new FsError(`${args[0] ?? '.'}: not a directory`)
      return [prettyPath(path), ...treeLines(node)].join('\n')
    },
  },
  grep: {
    desc: 'filter lines matching a pattern',
    usage: 'grep [-i] [-v] <pattern> [file...]',
    run: (args, stdin, env) => {
      const { set, rest } = flags(args)
      const [pattern, ...files] = rest
      if (pattern === undefined) throw new ShellError('usage: grep [-i] [-v] <pattern> [file...]')
      const needle = set.has('i') ? pattern.toLowerCase() : pattern
      return readInputs(files, stdin, env)
        .split('\n')
        .filter((line) => (set.has('i') ? line.toLowerCase() : line).includes(needle) !== set.has('v'))
        .filter((line) => line !== '')
        .join('\n')
    },
  },
  wc: {
    desc: 'count lines, words and characters',
    usage: 'wc [-l] [file...]',
    run: (args, stdin, env) => {
      const { set, rest } = flags(args)
      const text = readInputs(rest, stdin, env)
      const lines = text ? text.replace(/\n$/, '').split('\n').length : 0
      if (set.has('l')) return String(lines)
      return `${lines} ${text.split(/\s+/).filter(Boolean).length} ${text.length}`
    },
  },
  head: {
    desc: 'first lines of input',
    usage: 'head [-n N] [file...]',
    run: (args, stdin, env) => {
      let n = 10
      const rest = [...args]
      const i = rest.indexOf('-n')
      if (i >= 0) {
        n = Number(rest[i + 1])
        if (!Number.isFinite(n)) throw new ShellError('-n needs a number')
        rest.splice(i, 2)
      }
      return readInputs(rest, stdin, env).split('\n').slice(0, n).join('\n')
    },
  },
  open: {
    desc: 'open an app or a path',
    usage: 'open <app|path>',
    run: (args, _s, env) => {
      const target = args[0]
      if (!target) throw new ShellError('usage: open <app|path>')
      if (getApp(target)) {
        useOs.getState().launch(target)
        return ''
      }
      if (/^https?:\/\//.test(target)) {
        useOs.getState().launch('browser', { url: target })
        return ''
      }
      if (!openPath(resolve(env, target))) throw new FsError(`${target}: no such app or path`)
      return ''
    },
  },
  apps: {
    desc: 'list installed apps',
    run: () => allApps().map((a) => `${a.id.padEnd(10)} ${a.title}`).join('\n'),
  },
  ps: {
    desc: 'list running processes',
    run: () =>
      ['PID   APP        STATE      TITLE']
        .concat(
          useOs
            .getState()
            .windows.map(
              (w) =>
                `${String(w.pid).padEnd(6)}${w.appId.padEnd(11)}${(w.minimized ? 'sleeping' : 'running').padEnd(11)}${w.title}`,
            ),
        )
        .join('\n'),
  },
  kill: {
    desc: 'terminate a process',
    usage: 'kill <pid>',
    run: (args) => {
      const pid = Number(args[0])
      const os = useOs.getState()
      if (!os.windows.some((w) => w.pid === pid)) throw new ShellError(`(${args[0] ?? ''}) - no such process`)
      os.close(pid)
      return ''
    },
  },
  history: {
    desc: 'show command history',
    run: (_a, _s, env) => env.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'),
  },
  whoami: { desc: 'print current user', run: () => 'anand' },
  date: { desc: 'print date and time', run: () => new Date().toString() },
  uname: {
    desc: 'system information',
    usage: 'uname [-a]',
    run: (args) => (args.includes('-a') ? 'AnandOS 0.5.0 web-x86_64 React/18 Vite' : 'AnandOS'),
  },
  neofetch: {
    desc: 'show system summary',
    run: () => {
      const { windows, wallpaper } = useOs.getState()
      const bytes = JSON.stringify(useFs.getState().root).length
      const art = ['   .-""""-.   ', '  /  .--.  \\  ', ' |  ( () )  | ', '  \\  `--`  /  ', "   `-....-'   ", '              ']
      const info = [
        'anand@anandos',
        '-------------',
        'OS: AnandOS 0.5.0',
        `Kernel: React 18`,
        `Uptime: ${uptime()}`,
        `Processes: ${windows.length}`,
        `Resolution: ${window.innerWidth}x${window.innerHeight}`,
        `Wallpaper: ${wallpaper}`,
        `Disk: ${(bytes / 1024).toFixed(1)} KiB (IndexedDB)`,
      ]
      return info.map((line, i) => (art[i] ?? ' '.repeat(14)) + '  ' + line).join('\n') + '\n' + ' '.repeat(16) + SWATCH
    },
  },
  cp: {
    desc: 'copy files or directories',
    usage: 'cp [-r] <from> <to>',
    run: (args, _s, env) => {
      const { set, rest } = flags(args)
      if (rest.length !== 2) throw new ShellError('usage: cp [-r] <from> <to>')
      const from = resolve(env, rest[0])
      if (fs().stat(from)?.type === 'dir' && !set.has('r')) throw new ShellError(`${rest[0]}: is a directory (use -r)`)
      fs().copy(from, resolve(env, rest[1]))
      return ''
    },
  },
  find: {
    desc: 'search for files by name',
    usage: 'find [path] [-name pattern]',
    run: (args, _s, env) => {
      const i = args.indexOf('-name')
      const pattern = i >= 0 ? args[i + 1] : undefined
      const start = resolve(env, (i === 0 ? undefined : args[0]) ?? '.')
      const re = pattern ? new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i') : null
      const node = fs().stat(start)
      if (!node) throw new FsError(`${args[0]}: no such file or directory`)
      const out: string[] = []
      const walk = (path: string, n: FsNode) => {
        if (!re || re.test(basename(path))) out.push(prettyPath(path))
        if (n.type === 'dir') for (const [name, child] of Object.entries(n.children)) walk(join(path, name), child)
      }
      walk(start, node)
      return out.join('\n')
    },
  },
  sort: {
    desc: 'sort lines',
    usage: 'sort [-r] [file...]',
    run: (args, stdin, env) => {
      const { set, rest } = flags(args)
      const lines = readInputs(rest, stdin, env).split('\n').filter(Boolean).sort((a, b) => a.localeCompare(b))
      return (set.has('r') ? lines.reverse() : lines).join('\n')
    },
  },
  uniq: {
    desc: 'drop repeated adjacent lines',
    usage: 'uniq [-c] [file...]',
    run: (args, stdin, env) => {
      const { set, rest } = flags(args)
      const groups: [string, number][] = []
      for (const line of readInputs(rest, stdin, env).split('\n').filter(Boolean)) {
        const last = groups[groups.length - 1]
        if (last && last[0] === line) last[1]++
        else groups.push([line, 1])
      }
      return groups.map(([l, c]) => (set.has('c') ? `${String(c).padStart(4)} ${l}` : l)).join('\n')
    },
  },
  run: {
    desc: 'run a sandboxed app',
    usage: 'run <file.app.html>',
    run: (args, _s, env) => {
      if (!args[0]) {
        const apps = installedApps(fs().root)
        return 'Installed apps (~/Apps):\n' + apps.map((a) => `  ${a.manifest.name.padEnd(18)} ${basename(a.path).padEnd(26)} [${a.manifest.permissions.join(', ') || 'none'}]`).join('\n')
      }
      const named = installedApps(fs().root).find((a) => a.id === args[0])
      const path = named ? named.path : resolve(env, args[0].includes('/') || args[0].endsWith('.app.html') ? args[0] : `~/Apps/${args[0]}.app.html`)
      if (!named && !path.endsWith('.app.html') && !path.endsWith('.app')) throw new ShellError('only installed apps, *.app folders and *.app.html files can be run')
      if (!openPath(path)) throw new FsError(`${args[0]}: no such app`)
      return ''
    },
  },
  notify: {
    desc: 'send a desktop notification',
    usage: 'notify <text...>',
    run: (args, stdin) => {
      const text = args.join(' ') || stdin.trim()
      if (!text) throw new ShellError('usage: notify <text...>')
      notify('Terminal', text, 'info', 'shell')
      return ''
    },
  },
  theme: {
    desc: 'change wallpaper or accent',
    usage: 'theme [wallpaper <id> | accent <hex>]',
    run: (args) => {
      const os = useOs.getState()
      if (args[0] === 'wallpaper' && args[1]) {
        if (!WALLPAPERS.some((w) => w.id === args[1])) throw new ShellError(`unknown wallpaper ${args[1]}`)
        os.setWallpaper(args[1])
        return ''
      }
      if (args[0] === 'accent' && args[1]) {
        if (!/^#[0-9a-f]{6}$/i.test(args[1])) throw new ShellError('accent must be a hex colour like #e0315f')
        os.setAccent(args[1])
        return ''
      }
      return [
        `wallpaper: ${os.wallpaper}   (${WALLPAPERS.map((w) => w.id).join(', ')})`,
        `accent:    ${os.accent}   (${ACCENTS.join(', ')})`,
      ].join('\n')
    },
  },
  matrix: {
    desc: 'wake up, neo',
    run: () => {
      useOs.getState().setWallpaper('matrix')
      return 'Follow the white rabbit.'
    },
  },
  lock: {
    desc: 'lock the screen',
    run: () => {
      useOs.getState().lock()
      return ''
    },
  },
  sudo: {
    desc: 'run as root',
    run: () => {
      throw new ShellError('anand is not in the sudoers file. This incident will be reported.')
    },
  },
  exit: {
    desc: 'close this terminal',
    run: (_a, _s, env) => {
      if (env.pid !== undefined) useOs.getState().close(env.pid)
      return ''
    },
  },
  clear: {
    desc: 'clear the screen',
    run: (_a, _s, env) => {
      env.clear = true
      return ''
    },
  },
}

export function runLine(line: string, env: ShellEnv): ShellResult {
  let name = ''
  try {
    const tokens = tokenize(line)
    if (!tokens.length) return { out: '', err: '' }

    let redirect: { path: string; append: boolean } | null = null
    const redirIndex = tokens.findIndex((t) => isOp(t) && t.op !== '|')
    if (redirIndex >= 0) {
      const op = tokens[redirIndex] as Op
      const target = tokens[redirIndex + 1]
      if (typeof target !== 'string' || tokens.length > redirIndex + 2)
        throw new ShellError('syntax error near redirect')
      redirect = { path: resolve(env, target), append: op.op === '>>' }
      tokens.splice(redirIndex)
    }

    const stages: string[][] = [[]]
    for (const t of tokens) {
      if (isOp(t)) stages.push([])
      else stages[stages.length - 1].push(t)
    }
    if (stages.some((s) => !s.length)) throw new ShellError('syntax error near |')

    let data = ''
    for (const [cmd, ...args] of stages) {
      name = cmd
      const command = commands[cmd]
      if (!command) throw new ShellError(`${cmd}: command not found`)
      data = command.run(args, data, env)
    }

    if (redirect) {
      useFs.getState().write(redirect.path, data && !data.endsWith('\n') ? data + '\n' : data, redirect.append)
      data = ''
    }
    return { out: data, err: '' }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    const prefixed = e instanceof FsError && name ? `${name}: ${msg}` : e instanceof ShellError && name && !msg.includes('command not found') ? `${name}: ${msg}` : msg
    return { out: '', err: prefixed }
  }
}

const commonPrefix = (items: string[]) =>
  items.reduce((acc, s) => {
    let i = 0
    while (i < acc.length && acc[i] === s[i]) i++
    return acc.slice(0, i)
  })

export function complete(input: string, cwd: string): { value: string; options: string[] } {
  const parts = input.split(' ')
  const partial = parts[parts.length - 1]
  const before = parts.slice(0, -1).join(' ')
  const glue = before ? before + ' ' : ''

  if (parts.length === 1) {
    const matches = Object.keys(commands).filter((c) => c.startsWith(partial))
    if (matches.length === 1) return { value: matches[0] + ' ', options: [] }
    return { value: matches.length ? commonPrefix(matches) : input, options: matches.length > 1 ? matches : [] }
  }

  const slash = partial.lastIndexOf('/')
  const dirPart = slash >= 0 ? partial.slice(0, slash + 1) : ''
  const prefix = slash >= 0 ? partial.slice(slash + 1) : partial
  const dirNode = useFs.getState().stat(normalize(cwd, dirPart || '.'))
  if (!dirNode || dirNode.type !== 'dir') return { value: input, options: [] }

  const matches = Object.entries(dirNode.children)
    .filter(([n]) => n.startsWith(prefix))
    .map(([n, node]) => n + (node.type === 'dir' ? '/' : ''))
  if (matches.length === 1) {
    const m = matches[0]
    const needsQuote = m.includes(' ')
    const finished = dirPart + m
    return { value: glue + (needsQuote ? `"${finished}"` : finished) + (m.endsWith('/') ? '' : ' '), options: [] }
  }
  if (!matches.length) return { value: input, options: [] }
  return { value: glue + dirPart + commonPrefix(matches), options: matches }
}
