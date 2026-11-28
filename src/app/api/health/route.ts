import { NextResponse } from "next/server";
import { getPublicEnv, getServerEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const publicEnv = getPublicEnv();
  const serverEnv = getServerEnv();

  return NextResponse.json(
    {
      status: "ok",
      service: "modarrag",
      defaultSchoolSlug: publicEnv.NEXT_PUBLIC_DEFAULT_SCHOOL_SLUG,
      capabilities: {
        upstashRateLimit: serverEnv.isUpstashConfigured,
        turnstileVerification: serverEnv.isTurnstileConfigured,
        serviceRoleConfigured: Boolean(serverEnv.SUPABASE_SERVICE_ROLE_KEY),
        gmailOtpConfigured: Boolean(
          process.env.GMAIL_SMTP_USER?.trim() &&
            process.env.GMAIL_SMTP_APP_PASSWORD?.trim()
        ),
        googleClientConfigured: Boolean(
          process.env.GOOGLE_CLIENT_ID?.trim() ||
            process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()
        ),
        googleDirectRedirectReady: Boolean(
          (process.env.GOOGLE_CLIENT_ID?.trim() ||
            process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()) &&
            process.env.GOOGLE_CLIENT_SECRET?.trim()
        ),
      },
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
