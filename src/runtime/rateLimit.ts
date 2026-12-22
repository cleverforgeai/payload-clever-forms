import type { PayloadRequest } from 'payload'

import type { CleverFormsRateLimitOptions } from '../types.js'

const readHeader = (req: PayloadRequest, name: string): string | undefined => {
  const headers = req.headers as unknown
  if (!headers) return undefined
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(name) ?? undefined
  }
  const value = (headers as Record<string, unknown>)[name]
  return typeof value === 'string' ? value : undefined
}

/**
 * Best-effort client key: honour the first hop of `x-forwarded-for`, then
 * `x-real-ip`, then an authenticated user id, then a shared fallback.
 * Reverse proxies must sanitise these headers.
 */
const defaultKeyGenerator = (req: PayloadRequest): string => {
  const forwarded = readHeader(req, 'x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]!.trim()

  const realIP = readHeader(req, 'x-real-ip')
  if (realIP) return realIP

  const user = (req as { user?: { id?: string | number } | null }).user
  if (user?.id) return `user:${user.id}`

  return 'unknown'
}

/**
 * A sliding-window rate limiter. In-memory by default (single process/instance);
 * pass `store` for horizontal scale (e.g. a Redis-backed counter shared by all
 * instances).
 */
export const createRateLimiter = (config: CleverFormsRateLimitOptions = {}) => {
  const windowMs = config.windowMs ?? 60_000
  const max = config.max ?? 10
  const keyGenerator = config.keyGenerator ?? defaultKeyGenerator
  const store = config.store
  const hits = new Map<string, number[]>()

  const isAllowed = async (req: PayloadRequest): Promise<boolean> => {
    const key = keyGenerator(req)

    if (store) {
      const count = await store.increment(key, windowMs)
      return count <= max
    }

    const now = Date.now()
    const window = (hits.get(key) ?? []).filter((timestamp) => now - timestamp < windowMs)
    if (window.length >= max) {
      hits.set(key, window)
      return false
    }
    window.push(now)
    hits.set(key, window)
    return true
  }

  return { isAllowed }
}
