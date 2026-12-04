import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/application/auth/actions";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ip = await getClientIpHint();
  const rl = await checkRateLimit(`auth:nav:${ip}`, {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { user: null, links: null },
      { status: 429, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const { searchParams } = new URL(request.url);
  const activeHref = searchParams.get("path") || "/";

  const userCtx = await getCurrentUserContext().catch(() => null);
  if (!userCtx) {
    return NextResponse.json(
      { user: null, links: null },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  return NextResponse.json(
    {
      user: {
        role: userCtx.role,
        roleLabelAr: getUserRoleLabel(userCtx.role, "ar"),
        codeLabel: userCtx.fullName,
      },
      links: buildTopNavbarLinks(
        {
          role: userCtx.role,
          isSuperAdmin: userCtx.isSuperAdmin,
          schoolSlug: userCtx.schoolSlug,
        },
        activeHref
      ),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
