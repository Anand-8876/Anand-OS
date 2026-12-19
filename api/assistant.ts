import Anthropic from '@anthropic-ai/sdk'
import { clientKey, json, rateLimit, sameOrigin } from './_lib.js'
import { SYSTEM_PROMPT, TOOLS } from './_assistant.js'

const client = new Anthropic()
const MODEL = process.env.ASSISTANT_MODEL || 'claude-opus-5-5'
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-2', 'claude-fable-5-1', 'claude-sonnet-5-5'])
const DAILY_LIMIT = Number(process.env.ASSISTANT_DAILY_LIMIT ?? 2000)
const PER_VISITOR_LIMIT = Number(process.env.ASSISTANT_VISITOR_LIMIT ?? 40)
const MAX_BODY = 160_000
const MAX_MESSAGES = 80

const USER_BLOCKS = new Set(['text', 'tool_result'])
const ASSISTANT_BLOCKS = new Set(['text', 'tool_use', 'thinking', 'redacted_thinking', 'fallback'])

type Block = { type?: unknown; text?: unknown; content?: unknown }

function validMessages(value: unknown): value is Anthropic.Beta.BetaMessageParam[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MESSAGES) return false
  if ((value[0] as { role?: unknown })?.role !== 'user') return false
  return value.every((m: { role?: unknown; content?: unknown }) => {
    if (m.role !== 'user' && m.role !== 'assistant') return false
    if (typeof m.content === 'string') return m.role === 'user' && m.content.length <= 4000
    if (!Array.isArray(m.content) || m.content.length === 0) return false
    const allowed = m.role === 'user' ? USER_BLOCKS : ASSISTANT_BLOCKS
    return m.content.every((b: Block) => {
      if (typeof b !== 'object' || b === null || !allowed.has(b.type as string)) return false
      if (b.type === 'text' && m.role === 'user') return typeof b.text === 'string' && b.text.length <= 4000
      if (b.type === 'tool_result') return typeof b.content === 'string' && b.content.length <= 8000
      return true
    })
  })
}

export function GET(): Response {
  return json({ configured: Boolean(process.env.ANTHROPIC_API_KEY) })
}

export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 503)
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403)

  const raw = await request.text()
  if (raw.length > MAX_BODY) return json({ error: 'too_large' }, 413)

  const visitor = clientKey(request)
  if (!(await rateLimit('assistant', visitor, PER_VISITOR_LIMIT, 3600))) return json({ error: 'rate_limited' }, 429)
  if (!(await rateLimit('assistant-day', 'all', DAILY_LIMIT, 86400))) return json({ error: 'daily_limit' }, 429)

  let messages: unknown
  try {
    messages = (JSON.parse(raw) as { messages?: unknown }).messages
  } catch {
    return json({ error: 'bad_json' }, 400)
  }
  if (!validMessages(messages)) return json({ error: 'bad_messages' }, 400)

  try {
    const useFallbacks = FALLBACK_MODELS.has(MODEL)
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      ...(useFallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      cache_control: { type: 'ephemeral' },
      system: SYSTEM_PROMPT,
      tools: TOOLS,
      output_config: { effort: 'low' },
      messages,
    })
    return json({ content: response.content, stop_reason: response.stop_reason, model: response.model })
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: 'upstream_busy' }, 429)
    if (error instanceof Anthropic.BadRequestError) {
      console.error('assistant bad request', error.message)
      return json({ error: 'bad_request' }, 400)
    }
    if (error instanceof Anthropic.AuthenticationError) {
      console.error('assistant auth error')
      return json({ error: 'not_configured' }, 503)
    }
    if (error instanceof Anthropic.APIError) {
      console.error('assistant api error', error.status, error.message)
      return json({ error: 'upstream_error' }, 502)
    }
    console.error('assistant failure', error)
    return json({ error: 'upstream_error' }, 502)
  }
}
