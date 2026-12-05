# Madrasaty (`منصة مدرستي`) — Performance Guardrails & Engineering Rules

To ensure Madrasaty stays fast on mid-range Android devices and Egyptian 4G networks as features grow, all new PRs and features must obey these non-negotiable rules:

## 1. Bundle & JavaScript Budgets
- **Initial JS Budget:** Keep route compressed JS transfer `<= 200 KB` (target `<= 150 KB`) and zero long tasks blocking interaction (`INP <= 200ms`).
- **Zero Heavy Animation Runtimes on Global Chrome:** Use pure CSS compositor transforms/opacity (`.css-reveal`, `.hover-lift-card`, Tailwind transitions) wrapped in `@media (prefers-reduced-motion)` rather than adding JS animation runtimes to `layout.tsx`, `TopNavbar`, or public routes.
- **Lazy-Load Non-Critical UI & Third Parties:** Heavy dialogs, charts, or third-party scripts (`gtag/js`) must load deferred (`requestIdleCallback` / post-`load` / dynamic import) and never block FCP or LCP.

## 2. Images, Fonts & Media
- **Modern Formats & Sizing:** Every raster image uses `next/image` with explicit `width`, `height`, and tight `sizes` (`AVIF` / `WebP` enabled in `next.config.ts`). Never ship a large avatar/logo (`>= 256px`) into a `<= 64px` slot with raw `<img>`.
- **LCP Prioritization:** Set `priority` + `fetchPriority="high"` strictly on the single above-the-fold Hero LCP image. Set `loading="lazy"` on below-the-fold cards/tracks.
- **Arabic Fonts & Zero Shift (`CLS <= 0.1`):** Keep `display: "swap"`, `dir="rtl"`, and explicit aspect ratios / skeleton dimensions on every async container.

## 3. Caching, Database & API Latency (`TTFB <= 600ms uncached / <= 200ms CDN`)
- **Cookie-Gated Auth Checks:** Never invoke `supabase.auth.getUser()` on SSR or API routes when no `sb-*` auth cookie exists (`getAuthenticatedUser()` enforces this automatically).
- **CDN/ISR First on Public Informational Pages:** Static/editorial SEO & GEO routes (`/curriculum`, `/baccalaureate`, `/faq`, `/about`) must export `revalidate` rather than `force-dynamic` and sync signed-in nav state client-side only when a session cookie exists.
- **Reuse Cached Catalogs (`unstable_cache`):** Always read schools, grades, tracks, and subject catalogs via `@/infrastructure/supabase/catalog` or tagged `unstable_cache` snapshots with `revalidateTag(..., "max")` inside mutations — never run redundant raw catalog queries inside user portals (`getStudentPortalData`, `/lectures`) and never store private/user-specific rows in shared caches.
- **Bounded Queries Only:** Every list query (`lectures`, `sessions`, `bookings`, `notifications`, `audit_logs`) must have explicit `.limit(...)` / pagination and indexed `WHERE`/`ORDER BY` columns.
