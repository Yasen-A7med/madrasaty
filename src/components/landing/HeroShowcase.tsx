"use client";

import Image from "next/image";
import { motion } from "framer-motion";

/**
 * Clean, unobstructed 3D educational auditorium showcase with transparent RGBA blending
 * across both Light Canvas (#F8FAFC) and Midnight Sapphire Dark Mode (#0D1322).
 */
export function HeroShowcase() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] select-none">
      <div
        className="pointer-events-none absolute -inset-4 rounded-[2.5rem] bg-gradient-to-br from-[#2563EB]/16 via-[#22D3EE]/16 to-transparent blur-2xl dark:from-blue-500/24 dark:via-cyan-400/18"
        aria-hidden="true"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/88 p-2 backdrop-blur-xl shadow-[0_24px_56px_-20px_rgba(10,31,68,0.18)] dark:shadow-[0_24px_64px_-20px_rgba(0,0,0,0.65)]"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[1.5rem] bg-[radial-gradient(circle_at_50%_45%,rgba(37,99,235,0.12),rgba(241,245,249,0.92)_75%)] dark:bg-[radial-gradient(circle_at_50%_45%,rgba(34,211,238,0.16),rgba(13,19,34,0.98)_75%)]">
          <Image
            src="/images/hero-modarrag-3d.webp"
            alt="منصة مُدَرَّج لتنظيم الحصص المدرسية والأونلاين"
            fill
            priority
            sizes="(max-width: 768px) 94vw, 520px"
            className="object-contain p-3 sm:p-5 drop-shadow-[0_18px_28px_rgba(10,31,68,0.22)] dark:drop-shadow-[0_20px_34px_rgba(34,211,238,0.16)]"
          />
        </div>
      </motion.div>
    </div>
  );
}
