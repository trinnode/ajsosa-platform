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
    });
  }
  return redis;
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
  const count = await client.incr(input.key);
  if (count === 1) await client.expire(input.key, input.windowSeconds);
  return count <= input.limit;
}
