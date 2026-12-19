import { randomUUID } from 'node:crypto'
import { clientKey, hasRedis, json, rateLimit, redis, sameOrigin } from './_lib.js'

const KEY = 'guestbook:entries'
const KEEP = 200

type Entry = { id: string; name: string; message: string; at: number }

const clean = (value: unknown, max: number) =>
  typeof value === 'string'
    ? value
        .replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮]/g, '')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, max)
    : ''

const parse = (raw: unknown): Entry | null => {
  try {
    return JSON.parse(String(raw)) as Entry
  } catch {
    return null
  }
}

export async function GET(): Promise<Response> {
  if (!hasRedis()) return json({ error: 'not_configured' }, 503)
  const [list] = await redis([['LRANGE', KEY, 0, 49]])
  const entries = (list as unknown[]).map(parse).filter((e): e is Entry => e !== null)
  return json({ entries })
}

export async function POST(request: Request): Promise<Response> {
  if (!hasRedis()) return json({ error: 'not_configured' }, 503)
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403)
  const raw = await request.text()
  if (raw.length > 4000) return json({ error: 'too_large' }, 413)

  let body: { name?: unknown; message?: unknown; website?: unknown }
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ error: 'bad_json' }, 400)
  }
  const name = clean(body.name, 32)
  const message = clean(body.message, 280)
  if (!name || !message) return json({ error: 'name_and_message_required' }, 400)

  const entry: Entry = { id: randomUUID(), name, message, at: Date.now() }
  if (typeof body.website === 'string' && body.website.length > 0) return json({ entry }, 201)

  if (!(await rateLimit('guestbook', clientKey(request), 3, 600))) return json({ error: 'rate_limited' }, 429)

  await redis([
    ['LPUSH', KEY, JSON.stringify(entry)],
    ['LTRIM', KEY, 0, KEEP - 1],
  ])
  return json({ entry }, 201)
}

export async function DELETE(request: Request): Promise<Response> {
  const token = process.env.GUESTBOOK_ADMIN_TOKEN
  if (!hasRedis() || !token || token.length < 16) return json({ error: 'not_configured' }, 503)
  if (request.headers.get('x-admin-token') !== token) return json({ error: 'forbidden' }, 403)
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return json({ error: 'id_required' }, 400)
  const [list] = await redis([['LRANGE', KEY, 0, -1]])
  const raw = (list as string[]).find((item) => parse(item)?.id === id)
  if (!raw) return json({ error: 'not_found' }, 404)
  await redis([['LREM', KEY, 1, raw]])
  return json({ deleted: id })
}
