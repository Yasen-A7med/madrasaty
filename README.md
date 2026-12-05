# Madrasaty (`منصة مدرستي`)

Multi-tenant Egyptian K-12 Public Arabic Education (`PRIM_1`–`PRIM_6`, `PREP_1`–`PREP_3`, General Secondary `SEC_1_GEN`–`SEC_3_GEN`, and Egyptian Baccalaureate `SEC_1_BACC`–`SEC_3_BACC`) scheduling, amphitheater & online seat reservation, attendance tracking, and recorded lectures platform.

**Tagline:** `تعلم .. تطور .. تحقق مستقبلك`  
**Production:** `https://madrasaty-eg.vercel.app`

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript strict, Tailwind CSS v4)
- **Database & Auth:** Supabase Postgres + Row Level Security (RLS) + GiST exclusion constraints + Supabase Auth + Google OAuth / GIS
- **Edge Security & Abuse Defense:** Upstash Redis sliding-window rate limiting (`@upstash/redis`, `@upstash/ratelimit`), Cloudflare Turnstile bot verification, HIBP k-anonymity password screening, Gmail SMTP 6-digit OTP (`nodemailer`)
- **Testing:** Vitest (unit & business-logic regressions) + Playwright (E2E, security headers, RTL/mobile QA)

---

## Folder Structure

```text
src/
├── app/                     # Next.js App Router pages, layouts, and API route handlers
│   ├── (auth)/              # Student & Teacher login / registration flows
│   ├── api/                 # Health, Google OAuth, navbar session, CSV export, AI stream
│   ├── s/[schoolSlug]/      # Multi-tenant school portals (student, teacher, admin, lectures)
│   └── super-admin/         # Exclusive platform administration console
├── application/             # Server Actions grouped by domain (auth, bookings, halls, lectures, schools, sessions, attendance, account, teacher-portal)
├── components/              # Feature UI modules & reusable design primitives (`ui/`, `layout/`, `motion/`, etc.)
├── domain/                  # Pure business rules, schemas, eligibility, hall invariants, lecture filters, Cairo DST time slots
├── infrastructure/          # External adapters (Supabase clients/catalog, Upstash rate limiter, Turnstile, HIBP, OTP, OAuth state, Gmail SMTP, AI gateway)
└── lib/                     # Shared utilities (env validation, Redis client, Arabic search normalizer, CSV builder, formatters, media embed resolver, SEO)
supabase/
└── migrations/              # Ordered SQL schema, RLS policies, GiST constraints, and SECURITY DEFINER RPCs
tests/
├── unit/                    # Vitest business-logic, security, and regression suites
└── e2e/                     # Playwright cross-viewport, RTL, security, SEO, and performance suites
```

---

## Quick Start

```bash
npm install
cp .env.example .env.local   # Fill in Supabase, signing secrets, SMTP, Google OAuth, Upstash & Turnstile keys
npm run dev                  # http://localhost:3000
```

## Verification & Quality Commands

```bash
npm run typecheck            # Strict TypeScript check (`tsc --noEmit`)
npm run lint                 # ESLint with zero-warning policy (`eslint .`)
npm test                     # Vitest unit & business-logic regression suite
npm run build                # Production Turbopack build
npm run test:e2e             # Playwright E2E suite (set PLAYWRIGHT_BASE_URL for live smoke runs)
```

---

## Engineering & Hygiene Guardrails

- **No debug noise:** `console.log` / `console.debug` are blocked by ESLint (`no-console`, allowing only `warn` and `error`).
- **No commented-out code or dead dependencies:** Git history is the archive; remove unused files, exports, assets, and packages rather than leaving them behind.
- **Single source of truth:** Place pure rules in `src/domain/`, shared external adapters in `src/infrastructure/`, and reusable helpers in `src/lib/`.
- **Modular decomposition:** Keep components and action modules focused (`<= 350–400` LOC target); split oversized files into domain sub-modules automatically when modifying them.
- **Security & performance references:** See [SECURITY_INCIDENT_PLAYBOOK.md](./SECURITY_INCIDENT_PLAYBOOK.md) and [PERFORMANCE_RULES.md](./PERFORMANCE_RULES.md).
