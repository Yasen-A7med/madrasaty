import { NextRequest, NextResponse } from "next/server";
import { createTextStreamResponse, toTextStream } from "ai";
import { z } from "zod";
import {
  hasAiGatewayAuth,
  streamModarragText,
} from "@/infrastructure/ai/gateway-stream";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { createSupabaseServerClient } from "@/infrastructure/supabase/server";

const streamRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(2000),
  instructions: z.string().trim().min(1).max(1000).optional(),
});

/**
 * Authenticated, rate-limited streaming text endpoint powered by Vercel AI Gateway.
 */
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const rl = await checkRateLimit(`ai:stream:${user.id}`, {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = streamRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (!hasAiGatewayAuth()) {
    return NextResponse.json(
      { error: "AI_GATEWAY_UNCONFIGURED" },
      { status: 503 }
    );
  }

  const result = streamModarragText({
    prompt: parsed.data.prompt,
    instructions: parsed.data.instructions,
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
}
