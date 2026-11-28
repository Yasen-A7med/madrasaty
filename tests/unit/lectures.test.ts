import { describe, expect, it } from "vitest";
import {
  formatLectureDurationAr,
  LECTURE_VISIBILITY_META,
  resolveExternalVideoEmbed,
} from "@/lib/lecture-media";

describe("lecture media Link-Only resolver & metadata", () => {
  it("parses privacy-enhanced YouTube URLs cleanly across formats", () => {
    expect(resolveExternalVideoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({
      kind: "iframe",
      src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
      provider: "youtube",
      providerLabelAr: "يوتيوب (YouTube)",
    });

    expect(resolveExternalVideoEmbed("https://youtu.be/dQw4w9WgXcQ?si=abc")).toEqual({
      kind: "iframe",
      src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
      provider: "youtube",
      providerLabelAr: "يوتيوب (YouTube)",
    });

    expect(resolveExternalVideoEmbed("https://youtube.com/shorts/abc123_XYZ")).toEqual({
      kind: "iframe",
      src: "https://www.youtube-nocookie.com/embed/abc123_XYZ?rel=0",
      provider: "youtube",
      providerLabelAr: "يوتيوب (YouTube)",
    });
  });

  it("parses Vimeo, Google Drive, Dailymotion, Loom, Bunny & direct HTTPS streams", () => {
    expect(resolveExternalVideoEmbed("https://vimeo.com/76979871")).toEqual({
      kind: "iframe",
      src: "https://player.vimeo.com/video/76979871",
      provider: "vimeo",
      providerLabelAr: "فيميو (Vimeo)",
    });

    expect(
      resolveExternalVideoEmbed(
        "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing"
      )
    ).toEqual({
      kind: "iframe",
      src: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/preview",
      provider: "google_drive",
      providerLabelAr: "جوجل درايف (Google Drive)",
    });

    expect(resolveExternalVideoEmbed("https://dai.ly/x8abcd1")).toEqual({
      kind: "iframe",
      src: "https://www.dailymotion.com/embed/video/x8abcd1",
      provider: "dailymotion",
      providerLabelAr: "ديلي موشن (Dailymotion)",
    });

    expect(
      resolveExternalVideoEmbed("https://www.loom.com/share/1234567890abcdef1234567890abcdef")
    ).toEqual({
      kind: "iframe",
      src: "https://www.loom.com/embed/1234567890abcdef1234567890abcdef",
      provider: "loom",
      providerLabelAr: "لوم (Loom)",
    });

    expect(resolveExternalVideoEmbed("https://cdn.example.com/lesson.mp4")).toEqual({
      kind: "video",
      src: "https://cdn.example.com/lesson.mp4",
      provider: "direct",
      providerLabelAr: "رابط فيديو مباشر",
    });
  });

  it("rejects insecure HTTP, javascript:, or untrusted non-video URLs", () => {
    expect(resolveExternalVideoEmbed("http://youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(resolveExternalVideoEmbed("javascript:alert(1)")).toBeNull();
    expect(resolveExternalVideoEmbed("https://evil.example.com/phish")).toBeNull();
    expect(resolveExternalVideoEmbed("")).toBeNull();
  });

  it("formats lecture duration and provides 3-tier visibility labels", () => {
    expect(formatLectureDurationAr(45)).toBe("45 دقيقة");
    expect(formatLectureDurationAr(null)).toBe("غير محددة");
    expect(LECTURE_VISIBILITY_META.public.shortLabelAr).toBe("عامة");
    expect(LECTURE_VISIBILITY_META.attendees_only.shortLabelAr).toBe("للحاضرين");
    expect(LECTURE_VISIBILITY_META.secret.shortLabelAr).toBe("سرية");
  });
});
