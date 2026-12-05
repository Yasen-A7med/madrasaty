const DEFAULT_MADRASATY_GOOGLE_CLIENT_ID =
  "689065381474-qj0gf6arua6s2vlm9pkp3bt4nkq793sl.apps.googleusercontent.com";

export interface GoogleAuthConfigStatus {
  readonly enabled: boolean;
  readonly clientId: string;
  readonly directRedirectReady: boolean;
}

/**
 * Resolves Google OAuth readiness across custom Next.js direct OAuth
 * and Google Identity Services popup signInWithIdToken.
 */
export async function getGoogleAuthStatus(): Promise<GoogleAuthConfigStatus> {
  const clientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
    DEFAULT_MADRASATY_GOOGLE_CLIENT_ID;
  const directRedirectReady = Boolean(
    clientId && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );

  return {
    enabled: Boolean(clientId),
    clientId,
    directRedirectReady,
  };
}
