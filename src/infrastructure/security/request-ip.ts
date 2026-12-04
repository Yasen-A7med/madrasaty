import { headers } from "next/headers";

function normalizeIp(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  return /^[0-9a-fA-F:.]+$/.test(trimmed) ? trimmed : null;
}

/**
 * Extracts a proxy-verified client IP for rate limiting, prioritizing trusted platform
 * edge headers over arbitrary client-supplied left-most X-Forwarded-For values.
 */
export async function getClientIpHint(): Promise<string> {
  try {
    const hdrs = await headers();

    const vercelIp = normalizeIp(hdrs.get("x-vercel-forwarded-for")?.split(",")[0]);
    if (vercelIp) return vercelIp;

    const cfIp = normalizeIp(hdrs.get("cf-connecting-ip") ?? undefined);
    if (cfIp) return cfIp;

    const realIp = normalizeIp(hdrs.get("x-real-ip") ?? undefined);
    if (realIp) return realIp;

    const xff = hdrs.get("x-forwarded-for");
    if (xff) {
      // Take the rightmost proxy-appended hop rather than the spoofable leftmost client value.
      const parts = xff.split(",");
      const last = normalizeIp(parts[parts.length - 1]);
      if (last) return last;
    }
  } catch {
    // Non-request context fallback
  }
  return "unknown";
}
