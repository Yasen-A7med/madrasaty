import { handleGoogleOAuthStart } from "@/application/auth/google-oauth-start";

/**
 * Initiates direct Google OAuth 2.0 sign-up (e.g. /api/auth/google-signup?role=teacher)
 * using canonical origin + signed expiring state cookie carrying roleIntent.
 */
export async function GET(request: Request) {
  return handleGoogleOAuthStart(request, { mode: "signup" });
}
