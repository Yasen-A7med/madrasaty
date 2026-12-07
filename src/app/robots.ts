import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/teachers",
          "/booklets",
          "/quizzes",
          "/guide",
          "/curriculum",
          "/lectures",
          "/baccalaureate",
          "/faq",
          "/about",
          "/privacy",
          "/.well-known/security.txt",
          "/llms.txt",
          "/llms-full.txt",
        ],
        disallow: [
          "/api/",
          "/auth/",
          "/super-admin",
          "/settings",
          "/teacher/",
          "/s/",
          "/offline",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
