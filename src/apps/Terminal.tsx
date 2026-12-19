import { useEffect, useRef, useState } from 'react'
import type { AppProps } from '../kernel/registry'
import { HOME, normalize, prettyPath, useFs } from '../fs/vfs'
import { SWATCH, complete, runLine, type ShellEnv } from '../shell/shell'

const SWATCH_COLORS = ['#3d0a14', '#800020', '#ac1840', '#e0315f', '#ff6487', '#ff8fa3', '#ffe8ec']

function renderText(text: string) {
  if (!text.includes(SWATCH)) return text
  return text.split('\n').map((line, i, all) =>
    line.includes(SWATCH) ? (
      <span key={i} className="swatch-row">
        {line.replace(SWATCH, '')}
        {SWATCH_COLORS.map((c) => (
          <span key={c} className="swatch" style={{ background: c }} />
        ))}
      </span>
    ) : (
      line + (i < all.length - 1 ? '\n' : '')
    ),
  )
}

type Line = { kind: 'in' | 'out' | 'err'; text: string; cwd?: string }

const BANNER: Line = { kind: 'out', text: 'AnandOS shell 0.3.0 — type `help` for commands, `run` for sandboxed apps.' }

export function Terminal({ pid, args }: AppProps) {
  const [lines, setLines] = useState<Line[]>([BANNER])
  const [input, setInput] = useState('')
  const startDir = args.path && useFs.getState().stat(normalize(HOME, args.path))?.type === 'dir' ? normalize(HOME, args.path) : HOME
  const env = useRef<ShellEnv>({ cwd: startDir, history: [], clear: false, pid })
  const [cwd, setCwd] = useState(env.current.cwd)
  const histIdx = useRef(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [lines])

  const submit = () => {
    const line = input
    const echo: Line = { kind: 'in', text: line, cwd }
    setInput('')
    histIdx.current = -1
    if (!line.trim()) {
      setLines((l) => [...l, echo])
      return
    }
    env.current.history.push(line)
    const { out, err } = runLine(line, env.current)
    if (env.current.clear) {
      env.current.clear = false
      setLines([])
    } else {
      const next: Line[] = [echo]
      if (out) next.push({ kind: 'out', text: out })
      if (err) next.push({ kind: 'err', text: err })
      setLines((l) => [...l, ...next])
    }
    setCwd(env.current.cwd)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hist = env.current.history
    if (e.key === 'Enter') submit()
    else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!hist.length) return
      histIdx.current = histIdx.current < 0 ? hist.length - 1 : Math.max(0, histIdx.current - 1)
      setInput(hist[histIdx.current])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (histIdx.current < 0) return
      histIdx.current += 1
      if (histIdx.current >= hist.length) {
        histIdx.current = -1
        setInput('')
      } else setInput(hist[histIdx.current])
    } else if (e.key === 'Tab') {
      e.preventDefault()
      const { value, options } = complete(input, env.current.cwd)
      setInput(value)
      if (options.length) setLines((l) => [...l, { kind: 'in', text: input, cwd }, { kind: 'out', text: options.join('   ') }])
    } else if (e.key.toLowerCase() === 'l' && e.ctrlKey) {
      e.preventDefault()
      setLines([])
    } else if (e.key.toLowerCase() === 'c' && e.ctrlKey && !window.getSelection()?.toString()) {
      setLines((l) => [...l, { kind: 'in', text: input + '^C', cwd }])
      setInput('')
    }
  }

  const prompt = (dir: string) => (
    <span className="prompt">
      <span className="prompt-user">anand@anandos</span>:<span className="prompt-path">{prettyPath(dir)}</span>$
    </span>
  )

  return (
    <div className="term-wrap">
    <div className="terminal" ref={scrollRef} onMouseUp={() => !window.getSelection()?.toString() && inputRef.current?.focus()}>
      {lines.map((l, i) => (
        <div key={i} className={`term-line ${l.kind}`}>
          {l.kind === 'in' && <>{prompt(l.cwd ?? HOME)} </>}
          {renderText(l.text)}
        </div>
      ))}
      <div className="term-line in">
        {prompt(cwd)}{' '}
        <input
          ref={inputRef}
          autoFocus
          spellCheck={false}
          autoComplete="off"
          className="term-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Terminal command"
        />
      </div>
    </div>
    <div className="term-status">
      <span><span className="live-dot">●</span> anand-sh</span>
      <span>UTF-8 <span className="sep">/</span> {prettyPath(cwd)}</span>
    </div>
    </div>
  )
}
