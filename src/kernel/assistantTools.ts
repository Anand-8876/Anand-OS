import { FsError, HOME, basename, dirname, normalize, prettyPath, useFs } from '../fs/vfs'
import { runLine, type ShellEnv } from '../shell/shell'
import { getApp } from './registry'
import { useOs } from './os'

export type ToolUse = { id: string; name: string; input: Record<string, unknown> }
export type ToolOutcome = { text: string; error?: boolean; summary: string }

const MAX_OUT = 4000
const clip = (s: string) => (s.length > MAX_OUT ? s.slice(0, MAX_OUT) + `\n… (${s.length - MAX_OUT} more chars)` : s)
const str = (v: unknown) => (typeof v === 'string' ? v : '')

const DESTRUCTIVE = /(^|[|;&]\s*)(rm|mv|cp|kill)\b|>/

export function describeTool(t: ToolUse): string {
  const i = t.input
  switch (t.name) {
    case 'run_command':
      return `$ ${str(i.command)}`
    case 'open_app':
      return `open ${str(i.app)}${i.path ? ` ${str(i.path)}` : ''}`
    case 'open_url':
      return `open ${str(i.url)}`
    case 'list_dir':
      return `ls ${str(i.path)}`
    case 'read_file':
      return `cat ${str(i.path)}`
    case 'write_file':
      return `write ${str(i.path)}`
    default:
      return t.name
  }
}

export function approvalNeeded(t: ToolUse): string | null {
  if (t.name === 'run_command' && DESTRUCTIVE.test(str(t.input.command))) return `Run \`${str(t.input.command)}\``
  if (t.name === 'write_file') {
    const path = normalize(HOME, str(t.input.path))
    if (useFs.getState().stat(path)?.type === 'file') return `Overwrite \`${prettyPath(path)}\``
  }
  return null
}

export function executeTool(t: ToolUse, env: ShellEnv): ToolOutcome {
  const fs = useFs.getState()
  const os = useOs.getState()
  const i = t.input
  try {
    switch (t.name) {
      case 'run_command': {
        const { out, err } = runLine(str(i.command), env)
        if (err) return { text: clip(err), error: true, summary: err }
        return { text: clip(out || '(no output)'), summary: out ? `${out.split('\n').length} lines` : 'done' }
      }
      case 'open_app': {
        const app = str(i.app)
        if (!getApp(app) || app === 'sandbox') return { text: `Unknown app ${app}`, error: true, summary: 'unknown app' }
        const args: Record<string, string> = {}
        if (typeof i.path === 'string' && i.path) {
          const path = normalize(HOME, i.path)
          args.path = path
          args.title = basename(path)
        }
        os.launch(app, args)
        return { text: `Opened ${app}.`, summary: 'opened' }
      }
      case 'open_url': {
        const url = str(i.url)
        if (!/^https?:\/\//i.test(url)) return { text: 'Only http(s) URLs can be opened.', error: true, summary: 'blocked' }
        os.launch('browser', { url })
        return { text: `Opened ${url} in the browser.`, summary: 'opened' }
      }
      case 'list_dir': {
        const path = normalize(HOME, str(i.path) || '~')
        const entries = fs.list(path).map((e) => (e.node.type === 'dir' ? e.name + '/' : e.name))
        return { text: entries.length ? entries.join('\n') : '(empty)', summary: `${entries.length} items` }
      }
      case 'read_file': {
        const path = normalize(HOME, str(i.path))
        return { text: clip(fs.read(path)), summary: 'read' }
      }
      case 'write_file': {
        const path = normalize(HOME, str(i.path))
        const content = str(i.content)
        if (content.length > 200_000) return { text: 'File too large (max 200 KB).', error: true, summary: 'too large' }
        fs.mkdir(dirname(path))
        fs.write(path, content)
        if (i.open_after === true) os.launch('editor', { path, title: basename(path) })
        return { text: `Wrote ${content.length} chars to ${prettyPath(path)}.`, summary: 'saved' }
      }
      default:
        return { text: `Unknown tool ${t.name}`, error: true, summary: 'unknown tool' }
    }
  } catch (e) {
    const msg = e instanceof FsError || e instanceof Error ? e.message : String(e)
    return { text: msg, error: true, summary: msg }
  }
}
