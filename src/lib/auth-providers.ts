import { getPublicEnv } from "@/lib/env";

const DEFAULT_MODARRAG_GOOGLE_CLIENT_ID =
  "689065381474-qj0gf6arua6s2vlm9pkp3bt4nkq793sl.apps.googleusercontent.com";

export interface GoogleAuthConfigStatus {
  readonly enabled: boolean;
  readonly clientId: string;
  readonly directRedirectReady: boolean;
}

/**
 * Resolves Google OAuth readiness across custom Next.js direct OAuth,
 * Google Identity Services popup signInWithIdToken, and Supabase provider status.
 */
export async function getGoogleAuthStatus(): Promise<GoogleAuthConfigStatus> {
  const clientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
    DEFAULT_MODARRAG_GOOGLE_CLIENT_ID;
  const directRedirectReady = Boolean(
    clientId && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );

  if (directRedirectReady || clientId) {
    return {
      enabled: true,
      clientId,
      directRedirectReady,
    };
  }

  try {
    const env = getPublicEnv();
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
      cache: "no-store",
    });
    if (!res.ok) {
      return { enabled: false, clientId: "", directRedirectReady: false };
    }
    const data = (await res.json()) as { external?: { google?: boolean } };
    return {
      enabled: Boolean(data.external?.google),
      clientId: "",
      directRedirectReady: false,
    };
  } catch {
    return { enabled: false, clientId: "", directRedirectReady: false };
  }
}

export async function isGoogleOAuthEnabled(): Promise<boolean> {
  const status = await getGoogleAuthStatus();
  return status.enabled;
}
