import fs from 'fs';
import path from 'path';
import Redis from 'ioredis';
import { Redis as UpstashRedis } from '@upstash/redis';

export interface ChatMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  provider?: string;
  isOutOfScope?: boolean;
}

export interface RedisChatStatus {
  mode: 'upstash-redis' | 'ioredis' | 'local-fallback';
  connected: boolean;
  detail: string;
  ttlSeconds: number;
  maxMessages: number;
}

const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const DEFAULT_MAX_MESSAGES = 50;
const FALLBACK_DIR = path.resolve(process.cwd(), 'server', 'data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'finsight_chat_db.json');

const getTtlSeconds = (): number => {
  const parsed = Number(process.env.REDIS_CHAT_TTL_SECONDS);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_TTL_SECONDS;
};

const getMaxMessages = (): number => {
  const parsed = Number(process.env.REDIS_CHAT_MAX_MESSAGES);
  return Number.isFinite(parsed) && parsed >= 5 ? Math.floor(parsed) : DEFAULT_MAX_MESSAGES;
};

const chatKey = (email: string): string =>
  `finsight:chat:history:${email.trim().toLowerCase()}`;

let upstashClient: UpstashRedis | null = null;
let ioRedisClient: Redis | null = null;
let activeMode: RedisChatStatus['mode'] = 'local-fallback';
let isConnected = false;
let statusDetail = 'Using local fallback chat store (server/data/finsight_chat_db.json)';

// In-memory cache mirrored to server/data/finsight_chat_db.json when Redis is unavailable
let fallbackLoaded = false;
let fallbackStore: Record<string, ChatMessageRecord[]> = {};

function ensureFallbackLoaded(): void {
  if (fallbackLoaded) return;
  fallbackLoaded = true;
  try {
    if (fs.existsSync(FALLBACK_FILE)) {
      const raw = fs.readFileSync(FALLBACK_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        fallbackStore = parsed as Record<string, ChatMessageRecord[]>;
      }
    }
  } catch {
    fallbackStore = {};
  }
}

function persistFallbackStore(): void {
  try {
    if (!fs.existsSync(FALLBACK_DIR)) {
      fs.mkdirSync(FALLBACK_DIR, { recursive: true });
    }
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(fallbackStore, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Redis Chat Fallback] Could not write fallback chat store:', err);
  }
}

function parseEntry(entry: unknown): ChatMessageRecord | null {
  try {
    const obj = typeof entry === 'string' ? JSON.parse(entry) : entry;
    if (
      obj &&
      typeof obj === 'object' &&
      'role' in obj &&
      'text' in obj &&
      (obj.role === 'user' || obj.role === 'assistant')
    ) {
      return obj as ChatMessageRecord;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Initializes Upstash REST Redis or standard IORedis from environment variables,
 * falling back cleanly to disk-backed JSON if neither is reachable.
 */
export async function initRedisChatStore(): Promise<void> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const redisUrl = process.env.REDIS_URL?.trim();

  if (upstashUrl && upstashToken) {
    try {
      const client = new UpstashRedis({ url: upstashUrl, token: upstashToken });
      await client.ping();
      upstashClient = client;
      activeMode = 'upstash-redis';
      isConnected = true;
      statusDetail = 'Connected to Upstash Redis REST API';
      console.log('✅ [Redis Chat DB] Connected via Upstash Redis REST API.');
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`⚠️ [Redis Chat DB] Upstash connection failed (${msg}). Falling back cleanly.`);
      upstashClient = null;
    }
  }

  if (redisUrl) {
    try {
      const isTls = redisUrl.startsWith('rediss://');
      const client = new Redis(redisUrl, {
        lazyConnect: true,
        connectTimeout: 2500,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy: (times) => (times <= 2 ? 500 : null),
        ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
      });

      client.on('error', () => {
        if (isConnected) {
          isConnected = false;
          activeMode = 'local-fallback';
          statusDetail = 'Redis connection lost; fallback store active';
        }
      });

      client.on('ready', () => {
        isConnected = true;
        activeMode = 'ioredis';
        statusDetail = 'Connected to Redis server';
      });

      await client.connect();
      await client.ping();

      ioRedisClient = client;
      activeMode = 'ioredis';
      isConnected = true;
      statusDetail = `Connected via IORedis (${redisUrl.replace(/\/\/([^:@]+):([^@]+)@/, '//***:***@')})`;
      console.log(`✅ [Redis Chat DB] ${statusDetail}`);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`⚠️ [Redis Chat DB] Redis unavailable at configured REDIS_URL (${msg}).`);
      console.log('💾 [Redis Chat DB] Fallback active: server/data/finsight_chat_db.json');
      if (ioRedisClient) {
        ioRedisClient.disconnect();
        ioRedisClient = null;
      }
    }
  } else {
    console.log('📌 [Redis Chat DB] No REDIS_URL or UPSTASH_REDIS_REST_URL configured in .env');
    console.log('💾 [Redis Chat DB] Using local chat fallback at server/data/finsight_chat_db.json');
  }

  activeMode = 'local-fallback';
  isConnected = false;
  statusDetail = 'Using local persistent chat store (server/data/finsight_chat_db.json)';
  ensureFallbackLoaded();
}

export function getRedisChatStatus(): RedisChatStatus {
  return {
    mode: activeMode,
    connected: isConnected,
    detail: statusDetail,
    ttlSeconds: getTtlSeconds(),
    maxMessages: getMaxMessages(),
  };
}

export async function getChatHistory(email: string, limit?: number): Promise<ChatMessageRecord[]> {
  if (!email) return [];
  const key = chatKey(email);
  const maxFetch = limit && limit > 0 ? limit : getMaxMessages();

  if (upstashClient && activeMode === 'upstash-redis') {
    try {
      const rawList = await upstashClient.lrange(key, -maxFetch, -1);
      return rawList.map(parseEntry).filter((m): m is ChatMessageRecord => m !== null);
    } catch (err) {
      console.warn('[Redis Chat DB] Upstash read failed, using fallback:', err);
    }
  }

  if (ioRedisClient && isConnected) {
    try {
      const rawList = await ioRedisClient.lrange(key, -maxFetch, -1);
      return rawList.map(parseEntry).filter((m): m is ChatMessageRecord => m !== null);
    } catch (err) {
      console.warn('[Redis Chat DB] IORedis read failed, using fallback:', err);
    }
  }

  ensureFallbackLoaded();
  const list = fallbackStore[key] || [];
  return list.slice(-maxFetch);
}

export async function appendChatMessages(
  email: string,
  messages: ChatMessageRecord[]
): Promise<void> {
  if (!email || messages.length === 0) return;
  const key = chatKey(email);
  const maxMessages = getMaxMessages();
  const ttlSeconds = getTtlSeconds();
  const serialized = messages.map(m => JSON.stringify(m));

  if (upstashClient && activeMode === 'upstash-redis') {
    try {
      await upstashClient.rpush(key, ...serialized);
      await upstashClient.ltrim(key, -maxMessages, -1);
      await upstashClient.expire(key, ttlSeconds);
      return;
    } catch (err) {
      console.warn('[Redis Chat DB] Upstash write failed, writing fallback:', err);
    }
  }

  if (ioRedisClient && isConnected) {
    try {
      const pipeline = ioRedisClient.pipeline();
      pipeline.rpush(key, ...serialized);
      pipeline.ltrim(key, -maxMessages, -1);
      pipeline.expire(key, ttlSeconds);
      await pipeline.exec();
      return;
    } catch (err) {
      console.warn('[Redis Chat DB] IORedis write failed, writing fallback:', err);
    }
  }

  ensureFallbackLoaded();
  const existing = fallbackStore[key] || [];
  fallbackStore[key] = [...existing, ...messages].slice(-maxMessages);
  persistFallbackStore();
}

export async function clearChatHistory(email: string): Promise<void> {
  if (!email) return;
  const key = chatKey(email);

  if (upstashClient && activeMode === 'upstash-redis') {
    try {
      await upstashClient.del(key);
    } catch (err) {
      console.warn('[Redis Chat DB] Upstash delete failed:', err);
    }
  }

  if (ioRedisClient && isConnected) {
    try {
      await ioRedisClient.del(key);
    } catch (err) {
      console.warn('[Redis Chat DB] IORedis delete failed:', err);
    }
  }

  ensureFallbackLoaded();
  if (key in fallbackStore) {
    delete fallbackStore[key];
    persistFallbackStore();
  }
}
