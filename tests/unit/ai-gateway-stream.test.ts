import { afterEach, describe, expect, it, vi } from "vitest";

const streamTextMock = vi.fn();

vi.mock("ai", () => ({
  streamText: streamTextMock,
}));

describe("AI Gateway streaming text helper", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    streamTextMock.mockReset();
  });

  it("throws when neither AI_GATEWAY_API_KEY nor VERCEL_OIDC_TOKEN is present", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    const { hasAiGatewayAuth, streamMadrasatyText } = await import(
      "@/infrastructure/ai/gateway-stream"
    );

    expect(hasAiGatewayAuth()).toBe(false);
    expect(() => streamMadrasatyText({ prompt: "Hello" })).toThrow(
      /AI Gateway credentials missing/
    );
  });

  it("streams text through openai/gpt-6-astra via AI Gateway", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "test-gateway-key");
    const mockStream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue("مرحباً ");
        controller.enqueue("بكم");
        controller.close();
      },
    });
    streamTextMock.mockReturnValue({
      textStream: mockStream,
    });

    const { AI_GATEWAY_MODEL, streamMadrasatyText } = await import(
      "@/infrastructure/ai/gateway-stream"
    );

    expect(AI_GATEWAY_MODEL).toBe("openai/gpt-6-astra");

    const result = streamMadrasatyText({
      prompt: "اكتب جملة ترحيبية قصيرة",
      instructions: "كن موجزاً",
    });

    expect(streamTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "openai/gpt-6-astra",
        prompt: "اكتب جملة ترحيبية قصيرة",
        instructions: "كن موجزاً",
      })
    );

    let combined = "";
    for await (const chunk of result.textStream) {
      combined += chunk;
    }
    expect(combined).toBe("مرحباً بكم");
  });
});
