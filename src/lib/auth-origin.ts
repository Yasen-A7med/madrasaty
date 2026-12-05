const DEFAULT_APP_URL = "https://madrasaty-eg.vercel.app";
const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i;
const VERCEL_PROJECT_HOST_PATTERN = /^madrasaty(?:-[a-z0-9]+)*\.vercel\.app$/i;

function getConfiguredAppOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // Fallback to canonical production origin
    }
  }
  return DEFAULT_APP_URL;
}

function isAllowedHost(host: string): boolean {
  const cleanHost = host.trim().toLowerCase();
  if (!cleanHost || /[\s\\/@]/.test(cleanHost)) {
    return false;
  }

  try {
    const configuredHost = new URL(getConfiguredAppOrigin()).host.toLowerCase();
    if (cleanHost === configuredHost) {
      return true;
    }
  } catch {
    // Ignore invalid fallback URL
  }

  if (VERCEL_PROJECT_HOST_PATTERN.test(cleanHost)) {
    return true;
  }

  if (!process.env.VERCEL && LOCAL_HOST_PATTERN.test(cleanHost)) {
    return true;
  }

  return false;
}

/**
 * Resolves the canonical public origin for browser OAuth redirects.
 */
export function resolveBrowserAuthOrigin(): string {
  const configured = getConfiguredAppOrigin();

  if (typeof window !== "undefined") {
    const currentOrigin = window.location.origin;
    const currentHost = window.location.host;
    if (isAllowedHost(currentHost)) {
      return currentOrigin;
    }
  }

  return configured;
}

/**
 * Resolves the canonical origin inside Next.js Route Handlers (e.g. /auth/callback).
 * Enforces strict host allowlisting to neutralize X-Forwarded-Host / Host header poisoning.
 */
export function resolveServerRequestOrigin(request: Request): string {
  const configured = getConfiguredAppOrigin();
  const reqUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "http" &&
    !process.env.VERCEL
      ? "http"
      : "https";

  if (forwardedHost && isAllowedHost(forwardedHost)) {
    return `${forwardedProto}://${forwardedHost}`;
  }

  if (isAllowedHost(reqUrl.host)) {
    return reqUrl.origin;
  }

  return configured;
}

/**
 * Verifies that a state-mutating request originates from the expected same-origin host
 * via its `Origin` or `Referer` header (CSRF guard for JSON/POST route handlers).
 */
export function isSameOriginRequest(request: Request, expectedOrigin: string): boolean {
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  try {
    const expectedHost = new URL(expectedOrigin).host.toLowerCase();
    if (originHeader) {
      return new URL(originHeader).host.toLowerCase() === expectedHost;
    }
    if (refererHeader) {
      return new URL(refererHeader).host.toLowerCase() === expectedHost;
    }
  } catch {
    return false;
  }
  return false;
}
