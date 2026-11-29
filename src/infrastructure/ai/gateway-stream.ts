import { streamText } from "ai";

export const AI_GATEWAY_MODEL = "openai/gpt-6-astra" as const;

export interface StreamModarragTextInput {
  readonly prompt: string;
  readonly instructions?: string;
  readonly onError?: (event: { readonly error: unknown }) => void;
}

/**
 * Ensures either AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN is present before
 * dispatching a request through Vercel AI Gateway.
 */
export function hasAiGatewayAuth(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    env.AI_GATEWAY_API_KEY?.trim() || env.VERCEL_OIDC_TOKEN?.trim()
  );
}

/**
 * Streams generated text from openai/gpt-6-astra through Vercel AI Gateway
 * via the AI SDK global provider string convention.
 */
export function streamModarragText({
  prompt,
  instructions,
  onError,
}: StreamModarragTextInput) {
  if (!hasAiGatewayAuth()) {
    throw new Error(
      "AI Gateway credentials missing: set AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN."
    );
  }

  return streamText({
    model: AI_GATEWAY_MODEL,
    prompt,
    ...(instructions ? { instructions } : {}),
    onError: ({ error }) => {
      if (onError) {
        onError({ error });
      } else {
        console.error("[modarrag:ai-gateway] stream error:", error);
      }
    },
  });
}
