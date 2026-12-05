import crypto from "node:crypto";
import { resolveSigningSecret } from "@/lib/env";

export const GOOGLE_OAUTH_STATE_COOKIE = "madrasaty_google_oauth_state";

/**
 * Signs a base64url-encoded Google OAuth state payload with HMAC-SHA256
 * using the fail-closed server signing secret.
 */
export function signGoogleOAuthStatePayload(payloadB64: string): string {
  const secret = resolveSigningSecret("oauth");
  return crypto
    .createHmac("sha256", secret)
    .update(`madrasaty-google-oauth:${payloadB64}`)
    .digest("base64url");
}
