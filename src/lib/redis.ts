import Redis from "ioredis";

let redis: Redis | null = null;

function getRedis() {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!redis) {
    redis = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      connectTimeout: 5_000,
      commandTimeout: 3_000,
      retryStrategy: (attempt) => (attempt <= 3 ? Math.min(attempt * 250, 1_000) : null),
    });
  }
  return redis;
}

export async function checkRedisConnection(): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;
  try {
    if (client.status === "wait") await client.connect();
    return (await client.ping()) === "PONG";
  } catch {
    return false;
  }
}

export async function enforceRateLimit(input: {
  key: string;
  limit: number;
  windowSeconds: number;
}): Promise<boolean> {
  const client = getRedis();
  if (!client) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("REDIS_URL is required for production rate limiting");
    }
    return true;
  }

  if (client.status === "wait") await client.connect();
  const count = Number(await client.eval(
    "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return count;",
    1,
    input.key,
    input.windowSeconds,
  ));
  return count <= input.limit;
}
