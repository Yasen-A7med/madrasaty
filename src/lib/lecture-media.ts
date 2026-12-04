/**
 * Supported external lecture video providers and privacy-enhanced embed resolvers.
 * Strict HTTPS-only allowlist — link-only mode with zero video file uploads.
 */

export type VideoProviderKey =
  | "youtube"
  | "google_drive"
  | "vimeo"
  | "dailymotion"
  | "loom"
  | "bunny"
  | "direct";

export type VideoEmbedResolution =
  | {
      readonly kind: "iframe";
      readonly src: string;
      readonly provider: VideoProviderKey;
      readonly providerLabelAr: string;
    }
  | {
      readonly kind: "video";
      readonly src: string;
      readonly provider: VideoProviderKey;
      readonly providerLabelAr: string;
    };

function isUnsafeNetworkHost(parsed: URL): boolean {
  if (parsed.username || parsed.password) {
    return true;
  }
  const rawHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !rawHost ||
    rawHost === "localhost" ||
    rawHost.endsWith(".localhost") ||
    rawHost.endsWith(".local") ||
    rawHost.endsWith(".internal")
  ) {
    return true;
  }
  // Block IPv4 loopback, private RFC1918, unspecified, link-local / cloud metadata ranges
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(rawHost)) {
    return true;
  }
  // Block IPv6 loopback / unspecified / IPv4-mapped / link-local / unique-local (strictly IPv6 with ':')
  if (rawHost.includes(":") && /^(::1?$|::ffff:|fe[89ab][0-9a-f]:|f[cd][0-9a-f]{0,2}:)/i.test(rawHost)) {
    return true;
  }
  return false;
}

/**
 * Parses a pasted HTTPS video URL and returns a safe, privacy-enhanced iframe embed
 * or direct video source across common educational platforms.
 */
export function resolveExternalVideoEmbed(rawUrl: string): VideoEmbedResolution | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" || isUnsafeNetworkHost(parsed)) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  // 1. YouTube (watch, youtu.be, shorts, live, embed)
  if (
    host === "www.youtube.com" ||
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "www.youtube-nocookie.com" ||
    host === "youtu.be"
  ) {
    let videoId: string | null = null;
    if (host === "youtu.be") {
      videoId = parsed.pathname.split("/").filter(Boolean)[0] ?? null;
    } else if (parsed.pathname.startsWith("/watch")) {
      videoId = parsed.searchParams.get("v");
    } else if (
      parsed.pathname.startsWith("/embed/") ||
      parsed.pathname.startsWith("/shorts/") ||
      parsed.pathname.startsWith("/live/")
    ) {
      videoId = parsed.pathname.split("/").filter(Boolean)[1] ?? null;
    }

    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        kind: "iframe",
        src: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
        provider: "youtube",
        providerLabelAr: "يوتيوب (YouTube)",
      };
    }
    return null;
  }

  // 2. Vimeo
  if (host === "vimeo.com" || host === "www.vimeo.com" || host === "player.vimeo.com") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    const candidate = parts.find((part) => /^\d{5,15}$/.test(part));
    if (candidate) {
      return {
        kind: "iframe",
        src: `https://player.vimeo.com/video/${candidate}`,
        provider: "vimeo",
        providerLabelAr: "فيميو (Vimeo)",
      };
    }
    return null;
  }

  // 3. Google Drive (file share / preview / open?id=)
  if (host === "drive.google.com") {
    const fileMatch = /\/file\/d\/([a-zA-Z0-9_-]{10,80})/.exec(parsed.pathname);
    const idParam = parsed.searchParams.get("id");
    const fileId =
      fileMatch?.[1] ??
      (idParam && /^[a-zA-Z0-9_-]{10,80}$/.test(idParam) ? idParam : null);
    if (fileId) {
      return {
        kind: "iframe",
        src: `https://drive.google.com/file/d/${fileId}/preview`,
        provider: "google_drive",
        providerLabelAr: "جوجل درايف (Google Drive)",
      };
    }
    return null;
  }

  // 4. Dailymotion (dailymotion.com/video/id or dai.ly/id)
  if (host === "www.dailymotion.com" || host === "dailymotion.com" || host === "dai.ly") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    const vid =
      host === "dai.ly"
        ? parts[0]
        : parts[0] === "video" || parts[0] === "embed"
          ? parts[parts.length - 1]
          : null;
    if (vid && /^[a-zA-Z0-9]{5,20}$/.test(vid)) {
      return {
        kind: "iframe",
        src: `https://www.dailymotion.com/embed/video/${vid}`,
        provider: "dailymotion",
        providerLabelAr: "ديلي موشن (Dailymotion)",
      };
    }
    return null;
  }

  // 5. Loom (loom.com/share/id or loom.com/embed/id)
  if (host === "www.loom.com" || host === "loom.com") {
    const match = /^\/(?:share|embed)\/([a-f0-9]{16,40})/i.exec(parsed.pathname);
    if (match?.[1]) {
      return {
        kind: "iframe",
        src: `https://www.loom.com/embed/${match[1]}`,
        provider: "loom",
        providerLabelAr: "لوم (Loom)",
      };
    }
    return null;
  }

  // 6. Bunny Stream / Cloudflare Stream dedicated embeds
  if (host === "iframe.mediadelivery.net") {
    return {
      kind: "iframe",
      src: parsed.toString(),
      provider: "bunny",
      providerLabelAr: "بث فيديو مضمّن",
    };
  }

  // 7. Direct HTTPS video files (.mp4, .webm, .mov, .m4v, .m3u8)
  if (/\.(mp4|webm|mov|m4v|m3u8)$/i.test(parsed.pathname)) {
    return {
      kind: "video",
      src: parsed.toString(),
      provider: "direct",
      providerLabelAr: "رابط فيديو مباشر",
    };
  }

  return null;
}

import type { LectureVisibility } from "@/infrastructure/supabase/database.types";

/**
 * Display metadata for 3-tier lecture access control across teacher & library views.
 */
export const LECTURE_VISIBILITY_META: Record<
  LectureVisibility,
  {
    readonly shortLabelAr: string;
    readonly labelAr: string;
    readonly badgeClass: string;
  }
> = {
  public: {
    shortLabelAr: "عامة",
    labelAr: "عامة لطلاب المدرسة",
    badgeClass:
      "border-emerald-400/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200",
  },
  attendees_only: {
    shortLabelAr: "للحاضرين",
    labelAr: "متاحة لحاضري الحصة فقط",
    badgeClass:
      "border-cyan-400/40 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200",
  },
  secret: {
    shortLabelAr: "سرية",
    labelAr: "محمية بكلمة مرور",
    badgeClass:
      "border-amber-400/40 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
};

/**
 * Formats an optional duration value in Arabic cleanly.
 */
export function formatLectureDurationAr(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) {
    return "غير محددة";
  }
  return `${minutes} دقيقة`;
}
