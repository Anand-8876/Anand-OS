import { createHash } from 'node:crypto'

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN

export const hasRedis = () => Boolean(REDIS_URL && REDIS_TOKEN)

export async function redis(commands: (string | number)[][]): Promise<unknown[]> {
  if (!REDIS_URL || !REDIS_TOKEN) throw new Error('redis not configured')
  const res = await fetch(`${REDIS_URL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  })
  if (!res.ok) throw new Error(`redis ${res.status}`)
  const out = (await res.json()) as { result?: unknown; error?: string }[]
  return out.map((r) => {
    if (r.error) throw new Error(r.error)
    return r.result
  })
}

export function clientKey(request: Request): string {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  return createHash('sha256').update(`${process.env.RATE_LIMIT_SALT ?? 'anandos'}:${ip}`).digest('hex').slice(0, 32)
}

const memoryBuckets = new Map<string, { count: number; resetAt: number }>()

export async function rateLimit(bucket: string, key: string, limit: number, windowSec: number): Promise<boolean> {
  const id = `rl:${bucket}:${key}`
  if (hasRedis()) {
    const [count] = await redis([
      ['INCR', id],
      ['EXPIRE', id, windowSec, 'NX'],
    ])
    return Number(count) <= limit
  }
  const now = Date.now()
  const entry = memoryBuckets.get(id)
  if (!entry || entry.resetAt < now) {
    memoryBuckets.set(id, { count: 1, resetAt: now + windowSec * 1000 })
    return true
  }
  entry.count++
  return entry.count <= limit
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).host === new URL(request.url).host
  } catch {
    return false
  }
}
