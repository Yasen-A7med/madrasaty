import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "منصة مدرستي — Madrasaty",
    short_name: "مدرستي",
    description:
      "منصة مدرستي (تعلم .. تطور .. تحقق مستقبلك) — حجز الحصص المدرسية والمحاضرات المسجلة لجميع صفوف التعليم العام العربي في مصر ٢٠٢٦/٢٠٢٧.",
    start_url: "/",
    scope: "/",
    dir: "rtl",
    lang: "ar",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#011738",
    background_color: "#011738",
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
