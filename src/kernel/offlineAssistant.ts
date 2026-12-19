import { allApps } from './registry'
import { GAMES, PROJECTS } from './shortcuts'
import { executeTool, type ToolUse } from './assistantTools'
import type { ShellEnv } from '../shell/shell'

export type OfflineStep = { tool: ToolUse; text: string; output: string; error?: boolean }
export type OfflineReply = { text: string; steps: OfflineStep[] }

const HELP =
  "I'm running in offline mode, so I only understand a few phrases: “open <app or project>”, “play snake”, “list files”, “read <path>”, “create a note called <name>: <text>”, or a shell command starting with $. Deploy with an API key to unlock the full assistant."

let seq = 0
const call = (name: string, input: Record<string, unknown>, env: ShellEnv): OfflineStep => {
  const tool: ToolUse = { id: `offline_${++seq}`, name, input }
  const out = executeTool(tool, env)
  return { tool, text: out.summary, output: out.text, error: out.error }
}

export function offlineReply(message: string, env: ShellEnv): OfflineReply {
  const text = message.trim()
  const lower = text.toLowerCase()

  if (text.startsWith('$')) {
    const step = call('run_command', { command: text.slice(1).trim() }, env)
    return { text: step.error ? `That failed: ${step.output}` : step.output, steps: [step] }
  }

  const open = lower.match(/^(?:please\s+)?(?:open|launch|start|play|show)\s+(?:me\s+)?(?:the\s+|my\s+)?(.+?)\s*(?:app|game)?[.!?]*$/)
  if (open) {
    const target = open[1].trim()
    const shortcut = [...GAMES, ...PROJECTS].find((s) => s.title.toLowerCase().includes(target) || target.includes(s.title.toLowerCase()))
    if (shortcut) {
      const step = shortcut.appId ? call('open_app', { app: shortcut.appId, path: null }, env) : call('open_url', { url: shortcut.url }, env)
      return { text: `Opening ${shortcut.title}.`, steps: [step] }
    }
    if (/projects?( folder)?/.test(target)) return { text: 'Here are the projects.', steps: [call('open_app', { app: 'files', path: '~/Projects' }, env)] }
    const app = allApps().find((a) => !a.hidden && (a.title.toLowerCase().includes(target) || a.id === target || target.includes(a.title.toLowerCase())))
    if (app) return { text: `Opening ${app.title}.`, steps: [call('open_app', { app: app.id, path: null }, env)] }
    return { text: `I couldn't find “${target}”. ${HELP}`, steps: [] }
  }

  if (/^(list|show|what('s| is) in)\b.*\b(files|folder|home|desktop|documents)/.test(lower)) {
    const where = /desktop/.test(lower) ? '~/Desktop' : /documents/.test(lower) ? '~/Documents' : '~'
    const step = call('list_dir', { path: where }, env)
    return { text: step.error ? step.output : `${where}:\n${step.output}`, steps: [step] }
  }

  const read = text.match(/^(?:read|cat|show)\s+(~?\/?[\w./ -]+\.\w+)$/i)
  if (read) {
    const step = call('read_file', { path: read[1] }, env)
    return { text: step.output, steps: [step] }
  }

  const note = text.match(/(?:create|make|write|new)\s+(?:a\s+)?(?:note|file)\s+(?:called|named)\s+["“]?([\w -]+?)["”]?\s*(?::|saying|with)\s*([\s\S]*)$/i)
  if (note) {
    const name = note[1].trim().replace(/\s+/g, '-').toLowerCase()
    const step = call('write_file', { path: `~/Documents/${name}.md`, content: `# ${note[1].trim()}\n\n${note[2].trim()}\n`, open_after: true }, env)
    return { text: step.error ? step.text : `Created ~/Documents/${name}.md and opened it.`, steps: [step] }
  }

  if (/\b(who|about)\b.*\banand\b|\banand\b.*\b(built|projects|skills)\b/.test(lower))
    return {
      text: 'Anand is a software engineer focused on full-stack, cloud and application security. His projects include CodeArena, Steel Breaker, Resume Builder and this OS. Opening About Me.',
      steps: [call('open_app', { app: 'about', path: null }, env)],
    }

  return { text: HELP, steps: [] }
}
