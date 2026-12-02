import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "مُدَرَّج — Modarrag",
    short_name: "مُدَرَّج",
    description:
      "منصة مدرسية لحجز حصص المراجعة والمحاضرات المسجلة للصف الثاني الثانوي — نظام البكالوريا المصرية.",
    start_url: "/",
    scope: "/",
    dir: "rtl",
    lang: "ar",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#0A1F44",
    background_color: "#F8FAFC",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
