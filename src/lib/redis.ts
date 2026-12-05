import { Redis } from "@upstash/redis";
import { getServerEnv } from "@/lib/env";

let cachedRedisClient: Redis | null = null;

/**
 * Returns the shared Upstash Redis REST client (`madrasaty-ratelimit`) when
 * `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured,
 * or `null` when running in unconfigured local/test environments.
 */
export function getRedisClient(): Redis | null {
  const env = getServerEnv();
  if (!env.isUpstashConfigured || !env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }

  if (!cachedRedisClient) {
    cachedRedisClient = new Redis({
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    });
  }

  return cachedRedisClient;
}
