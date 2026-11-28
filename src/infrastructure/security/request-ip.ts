import { headers } from "next/headers";

/**
 * Extracts a normalized client IP hint from proxy headers for per-caller rate limiting.
 */
export async function getClientIpHint(): Promise<string> {
  try {
    const hdrs = await headers();
    const xff = hdrs.get("x-forwarded-for");
    if (xff) {
      const first = xff.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const realIp = hdrs.get("x-real-ip")?.trim();
    if (realIp) return realIp.slice(0, 64);
  } catch {
    // Non-request context fallback
  }
  return "unknown";
}
