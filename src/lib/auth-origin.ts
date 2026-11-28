import { getPublicEnv } from "@/lib/env";

const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i;

/**
 * Resolves the canonical public origin for browser OAuth redirects.
 * Prevents falling back to localhost when deployed on a public domain.
 */
export function resolveBrowserAuthOrigin(): string {
  const configured = getPublicEnv().NEXT_PUBLIC_APP_URL;

  if (typeof window !== "undefined") {
    const currentOrigin = window.location.origin;
    const currentHost = window.location.host;
    if (!LOCAL_HOST_PATTERN.test(currentHost)) {
      return currentOrigin;
    }
    // Keep genuine local development working locally
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
      return currentOrigin;
    }
  }

  return configured;
}

/**
 * Resolves the canonical origin inside Next.js Route Handlers (e.g. /auth/callback).
 * Prefers forwarded HTTPS headers in production and never bounces a deployed session to localhost.
 */
export function resolveServerRequestOrigin(request: Request): string {
  const configured = getPublicEnv().NEXT_PUBLIC_APP_URL;
  const reqUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";

  if (forwardedHost && !LOCAL_HOST_PATTERN.test(forwardedHost)) {
    return `${forwardedProto}://${forwardedHost}`;
  }

  if (!LOCAL_HOST_PATTERN.test(reqUrl.host)) {
    return reqUrl.origin;
  }

  // If running on Vercel production/preview and Host header reported localhost internally, enforce NEXT_PUBLIC_APP_URL
  if (process.env.VERCEL && configured) {
    return configured;
  }

  return reqUrl.origin;
}
