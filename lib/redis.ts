import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';

const DEFAULT_CHAT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const DEFAULT_CHAT_MAX_MESSAGES = 50;

// Ephemeral cache instantiated outside handlers per upstash-ratelimit-js guidance
const ephemeralChatRateCache = new Map<string, number>();
const ephemeralAuthRateCache = new Map<string, number>();

let _redis: Redis | null = null;
let _chatRateLimiter: Ratelimit | null = null;
let _authRateLimiter: Ratelimit | null = null;

/**
 * Checks whether Upstash REST credentials (or Vercel KV fallback env vars) are present.
 */
export function hasUpstashCredentials(): boolean {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  return Boolean(url && token && url.startsWith('https://'));
}

/**
 * Returns a lazy singleton Upstash Redis client initialized via `Redis.fromEnv()`,
 * or `null` when REST credentials have not yet been configured in `.env`.
 */
export function getRedis(): Redis | null {
  if (!hasUpstashCredentials()) {
    return null;
  }
  if (!_redis) {
    _redis = Redis.fromEnv({
      enableAutoPipelining: true,
      retry: { retries: 3 },
    });
  }
  return _redis;
}

/**
 * Pre-initialized Upstash Redis client when credentials exist in the environment.
 */
export const redis: Redis | null = getRedis();

/**
 * Sliding-window AI chat rate limiter (20 messages/minute per user) with fail-open timeout
 * and ephemeral block caching outside handlers.
 */
export function getChatRateLimiter(): Ratelimit | null {
  const client = getRedis();
  if (!client) return null;
  if (!_chatRateLimiter) {
    _chatRateLimiter = new Ratelimit({
      redis: client,
      limiter: Ratelimit.slidingWindow(20, '1 m'),
      prefix: 'finsight:ratelimit:chat',
      ephemeralCache: ephemeralChatRateCache,
      analytics: true,
      timeout: 1500,
    });
  }
  return _chatRateLimiter;
}

/**
 * Sliding-window auth route rate limiter (10 attempts/minute per IP/identifier).
 */
export function getAuthRateLimiter(): Ratelimit | null {
  const client = getRedis();
  if (!client) return null;
  if (!_authRateLimiter) {
    _authRateLimiter = new Ratelimit({
      redis: client,
      limiter: Ratelimit.slidingWindow(10, '1 m'),
      prefix: 'finsight:ratelimit:auth',
      ephemeralCache: ephemeralAuthRateCache,
      analytics: true,
      timeout: 1500,
    });
  }
  return _authRateLimiter;
}

export const chatKey = (email: string): string =>
  `finsight:chat:history:${email.trim().toLowerCase()}`;

export function getChatRetentionConfig(): { ttlSeconds: number; maxMessages: number } {
  const rawTtl = Number(process.env.REDIS_CHAT_TTL_SECONDS);
  const rawMax = Number(process.env.REDIS_CHAT_MAX_MESSAGES);
  return {
    ttlSeconds: Number.isFinite(rawTtl) && rawTtl > 0 ? Math.floor(rawTtl) : DEFAULT_CHAT_TTL_SECONDS,
    maxMessages: Number.isFinite(rawMax) && rawMax >= 5 ? Math.floor(rawMax) : DEFAULT_CHAT_MAX_MESSAGES,
  };
}
