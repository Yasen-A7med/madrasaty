import { handleGoogleOAuthStart } from "@/application/auth/google-oauth-start";

/**
 * Initiates direct Google OAuth 2.0 sign-in using canonical origin + signed expiring state cookie.
 */
export async function GET(request: Request) {
  return handleGoogleOAuthStart(request, { mode: "login" });
}
