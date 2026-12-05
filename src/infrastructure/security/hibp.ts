import crypto from "node:crypto";

export interface HibpCheckResult {
  readonly compromised: boolean;
  readonly breachCount: number;
}

/**
 * Zero-cost HaveIBeenPwned (HIBP) k-Anonymity leaked password check.
 * Sends strictly the first 5 hex characters of the SHA-1 hash over HTTPS with Add-Padding.
 * Fails open gracefully on transient network timeouts so genuine signups never stall.
 */
export async function checkLeakedPassword(
  password: string
): Promise<HibpCheckResult> {
  try {
    const sha1Hex = crypto
      .createHash("sha1")
      .update(password, "utf8")
      .digest("hex")
      .toUpperCase();

    const prefix = sha1Hex.slice(0, 5);
    const suffix = sha1Hex.slice(5);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);

    try {
      const response = await fetch(
        `https://api.pwnedpasswords.com/range/${prefix}`,
        {
          headers: {
            "Add-Padding": "true",
            "User-Agent": "Madrasaty-Platform-Auth/1.0",
          },
          cache: "no-store",
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        return { compromised: false, breachCount: 0 };
      }

      const body = await response.text();
      for (const line of body.split(/\r?\n/)) {
        const [candidateSuffix, countStr] = line.split(":");
        if (candidateSuffix?.trim().toUpperCase() === suffix) {
          const count = Number.parseInt(countStr?.trim() ?? "0", 10);
          return {
            compromised: Number.isFinite(count) && count > 0,
            breachCount: Number.isFinite(count) ? count : 1,
          };
        }
      }

      return { compromised: false, breachCount: 0 };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { compromised: false, breachCount: 0 };
  }
}
