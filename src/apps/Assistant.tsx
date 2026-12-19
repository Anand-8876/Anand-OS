import { useEffect, useRef, useState } from 'react'
import { HOME } from '../fs/vfs'
import type { ShellEnv } from '../shell/shell'
import { approvalNeeded, describeTool, executeTool, type ToolUse } from '../kernel/assistantTools'
import { offlineReply } from '../kernel/offlineAssistant'
import { Icon } from '../wm/Icon'

type ApiBlock = { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown>; [k: string]: unknown }
type ApiMessage = { role: 'user' | 'assistant'; content: ApiBlock[] }
type Item =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; label: string; status: 'running' | 'ok' | 'error' | 'declined'; detail?: string }
  | { kind: 'notice'; text: string }
type Mode = 'checking' | 'online' | 'offline'
type Pending = { tool: ToolUse; reason: string; resolve: (ok: boolean) => void }

const MAX_STEPS = 8
const SUGGESTIONS = ['What has Anand built?', 'Open my projects folder', 'Create a note called ideas: build a music player', 'Play snake', 'Find every markdown file']

const ERRORS: Record<string, string> = {
  rate_limited: "You're sending messages quickly — give it a minute and try again.",
  daily_limit: "The assistant hit today's usage cap. Offline mode still works.",
  upstream_busy: 'The model is busy right now. Try again in a moment.',
  too_large: 'This conversation got long. Start a new chat to keep going.',
  bad_messages: 'This conversation got long. Start a new chat to keep going.',
}

async function callModel(messages: ApiMessage[]): Promise<{ ok: true; content: ApiBlock[]; stop: string } | { ok: false; code: string; offline: boolean }> {
  let res: Response
  try {
    res = await fetch('/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }) })
  } catch {
    return { ok: false, code: 'network', offline: true }
  }
  if (!(res.headers.get('content-type') ?? '').includes('application/json')) return { ok: false, code: 'no_api', offline: true }
  const data = (await res.json()) as { content?: ApiBlock[]; stop_reason?: string; error?: string }
  if (!res.ok || !data.content) return { ok: false, code: data.error ?? `http_${res.status}`, offline: data.error === 'not_configured' }
  return { ok: true, content: data.content, stop: data.stop_reason ?? 'end_turn' }
}

export function Assistant() {
  const [items, setItems] = useState<Item[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<Mode>('checking')
  const [pending, setPending] = useState<Pending | null>(null)
  const history = useRef<ApiMessage[]>([])
  const env = useRef<ShellEnv>({ cwd: HOME, history: [], clear: false })
  const scroll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: 'smooth' })
  }, [items, pending])

  useEffect(() => {
    fetch('/api/assistant')
      .then(async (r) => {
        if (!(r.headers.get('content-type') ?? '').includes('application/json')) return setMode('offline')
        const data = (await r.json()) as { configured?: boolean }
        setMode(data.configured ? 'online' : 'offline')
      })
      .catch(() => setMode('offline'))
  }, [])

  const push = (item: Item) => setItems((list) => [...list, item])
  const updateLastTool = (patch: Partial<Extract<Item, { kind: 'tool' }>>) =>
    setItems((list) => {
      const idx = list.map((x) => x.kind).lastIndexOf('tool')
      if (idx < 0) return list
      const copy = [...list]
      copy[idx] = { ...(copy[idx] as Extract<Item, { kind: 'tool' }>), ...patch }
      return copy
    })

  const ask = (tool: ToolUse, reason: string) => new Promise<boolean>((resolve) => setPending({ tool, reason, resolve }))

  const runOffline = (text: string) => {
    const reply = offlineReply(text, env.current)
    reply.steps.forEach((s) => push({ kind: 'tool', label: describeTool(s.tool), status: s.error ? 'error' : 'ok', detail: s.text }))
    push({ kind: 'assistant', text: reply.text })
  }

  const send = async (raw: string) => {
    const text = raw.trim()
    if (!text || busy) return
    setInput('')
    push({ kind: 'user', text })
    setBusy(true)
    try {
      if (mode === 'offline') return runOffline(text)

      const before = history.current.length
      history.current.push({ role: 'user', content: [{ type: 'text', text }] })

      for (let step = 0; step < MAX_STEPS; step++) {
        const res = await callModel(history.current)
        if (!res.ok) {
          if (res.offline) {
            history.current.length = before
            setMode('offline')
            push({ kind: 'notice', text: 'No AI backend is configured here, so I switched to offline mode.' })
            return runOffline(text)
          }
          if (step === 0) history.current.length = before
          push({ kind: 'notice', text: ERRORS[res.code] ?? 'Something went wrong talking to the model. Try again.' })
          return
        }

        history.current.push({ role: 'assistant', content: res.content })
        const said = res.content.filter((b) => b.type === 'text' && b.text?.trim()).map((b) => b.text!.trim()).join('\n\n')
        if (said) push({ kind: 'assistant', text: said })

        if (res.stop === 'refusal') {
          push({ kind: 'notice', text: "I can't help with that one." })
          return
        }
        if (res.stop === 'max_tokens') {
          push({ kind: 'notice', text: 'That answer ran long and got cut off. Ask me to continue.' })
          return
        }

        const uses = res.content.filter((b) => b.type === 'tool_use') as Required<Pick<ApiBlock, 'id' | 'name' | 'input'>>[]
        if (!uses.length) return

        const results: ApiBlock[] = []
        for (const u of uses) {
          const tool: ToolUse = { id: u.id, name: u.name, input: u.input ?? {} }
          push({ kind: 'tool', label: describeTool(tool), status: 'running' })
          const reason = approvalNeeded(tool)
          if (reason && !(await ask(tool, reason))) {
            setPending(null)
            updateLastTool({ status: 'declined', detail: 'declined by you' })
            results.push({ type: 'tool_result', tool_use_id: tool.id, content: 'The user declined this action.', is_error: true })
            continue
          }
          setPending(null)
          const out = executeTool(tool, env.current)
          updateLastTool({ status: out.error ? 'error' : 'ok', detail: out.summary })
          results.push({ type: 'tool_result', tool_use_id: tool.id, content: out.text, ...(out.error ? { is_error: true } : {}) })
        }
        history.current.push({ role: 'user', content: results })
      }
      push({ kind: 'notice', text: 'I stopped after several steps to be safe. Tell me to keep going if you want more.' })
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    history.current = []
    env.current = { cwd: HOME, history: [], clear: false }
    setItems([])
    setPending(null)
  }

  return (
    <div className="assistant">
      <div className="assistant-head">
        <span className="assistant-orb" />
        <div>
          <p className="assistant-name">NOVA</p>
          <p className="muted small">AnandOS assistant · can open apps, run commands and edit files</p>
        </div>
        <span className="spacer" />
        <span className={`mode-pill ${mode}`}>{mode === 'online' ? '● ONLINE' : mode === 'offline' ? '○ OFFLINE MODE' : '… CHECKING'}</span>
        <button className="ghost small" onClick={reset} disabled={busy}>New chat</button>
      </div>

      <div className="assistant-log" ref={scroll}>
        {items.length === 0 && (
          <div className="assistant-empty">
            <p className="kicker">ASK ME ANYTHING ABOUT THIS OS — OR ITS OWNER</p>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="small" onClick={() => send(s)} disabled={busy}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {items.map((item, i) => {
          if (item.kind === 'tool')
            return (
              <div key={i} className={`tool-chip ${item.status}`}>
                <Icon name={item.status === 'error' || item.status === 'declined' ? 'close' : 'terminal'} size={13} />
                <code>{item.label}</code>
                <span className="tool-status">{item.status === 'running' ? 'running…' : item.detail}</span>
              </div>
            )
          if (item.kind === 'notice') return <p key={i} className="assistant-notice">{item.text}</p>
          return (
            <div key={i} className={`bubble ${item.kind}`}>
              {item.text}
            </div>
          )
        })}
        {pending && (
          <div className="approval">
            <p className="label">APPROVAL NEEDED</p>
            <p>Nova wants to {pending.reason.charAt(0).toLowerCase() + pending.reason.slice(1)}.</p>
            <div className="row">
              <button className="primary small" onClick={() => pending.resolve(true)}>Allow</button>
              <button className="danger small" onClick={() => pending.resolve(false)}>Deny</button>
            </div>
          </div>
        )}
        {busy && !pending && <p className="assistant-typing"><span className="cursor" /> thinking</p>}
      </div>

      <form
        className="assistant-input"
        onSubmit={(e) => {
          e.preventDefault()
          void send(input)
        }}
      >
        <textarea
          className="field"
          aria-label="Message Nova"
          placeholder={mode === 'offline' ? 'Try “open snake” or “$ ls ~”' : 'Ask Nova to do something…'}
          value={input}
          rows={1}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send(input)
            }
          }}
        />
        <button className="primary" type="submit" disabled={busy || !input.trim()} aria-label="Send">
          <Icon name="arrow" size={16} />
        </button>
      </form>
    </div>
  )
}
