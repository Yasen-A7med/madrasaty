import { expect, test, type Page } from "@playwright/test";

const SCHOOL_SLUG = "ali-bin-abi-talib";

async function assertCleanLayout(page: Page, label: string) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) => {
        img.scrollIntoView({ behavior: "instant", block: "center" });
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          setTimeout(done, 2500);
        });
      })
    );
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  });
  await page.waitForTimeout(150);

  const layout = await page.evaluate(() => {
    const html = document.documentElement;
    const body = document.body;
    const brokenImages = Array.from(document.querySelectorAll("img"))
      .filter((img) => {
        const style = window.getComputedStyle(img);
        return style.display !== "none" && (!img.complete || img.naturalWidth === 0);
      })
      .map((img) => img.getAttribute("src") || "unknown");

    return {
      dir: html.getAttribute("dir"),
      lang: html.getAttribute("lang"),
      overflowPx: Math.max(0, html.scrollWidth - html.clientWidth),
      scrollWidth: html.scrollWidth,
      clientWidth: html.clientWidth,
      bodyTextLen: body.innerText.trim().length,
      brokenImages,
    };
  });

  expect(layout.dir, `${label}: dir=rtl`).toBe("rtl");
  expect(layout.lang, `${label}: lang=ar`).toBe("ar");
  expect(layout.bodyTextLen, `${label}: rendered text`).toBeGreaterThan(20);
  expect(
    layout.overflowPx,
    `${label}: zero horizontal overflow (${layout.scrollWidth} <= ${layout.clientWidth})`
  ).toBeLessThanOrEqual(4);
  expect(layout.brokenImages, `${label}: zero broken images`).toEqual([]);
}

function attachConsoleErrorTrap(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!text.includes("hydration") && !text.includes("Failed to load resource")) {
        errors.push(`console.error: ${text}`);
      }
    }
  });
  return errors;
}

test.describe("Modarrag Production Launch Readiness Audit", () => {
  test("1. Minimalist Landing (/), Theme Toggle, Mobile 390px & School Portals", async ({
    page,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    await expect(page.getByRole("heading", { name: /احجز حصتك المدرسية/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "المدارس" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "مسارات البكالوريا" })).toBeVisible();

    // Ensure tutorial fluff & outdated curriculum myths are completely gone
    await expect(page.getByText("خطوة 1")).toHaveCount(0);
    await expect(page.getByText("دخول تجريبي")).toHaveCount(0);
    await expect(page.getByText("التربية الدينية")).toHaveCount(0);
    await expect(page.getByText("+ لغة ثانية")).toHaveCount(0);
    await expect(page.getByText(/المجموع ٤٠٠ درجة/)).toBeVisible();
    await expect(page.getByText("البرمجة والذكاء الاصطناعي")).toBeVisible();
    await expect(page.getByText("أو").first()).toBeVisible();

    const searchInput = page.getByPlaceholder("ابحث باسم المدرسة أو المحافظة...");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("علي بن أبي طالب");
    await expect(page.getByText("مدرسة علي بن أبي طالب الثانوية بنين")).toBeVisible();
    await searchInput.fill("");

    await assertCleanLayout(page, "Landing Desktop 1440 Light");

    // Dark theme toggle check
    const themeToggle = page.getByRole("button", { name: /التبديل للوضع الداكن/ });
    if ((await themeToggle.count()) > 0) {
      await themeToggle.first().click();
      await page.waitForTimeout(200);
      await page.getByRole("button", { name: /التبديل للوضع الفاتح/ }).first().click();
    }

    // Mobile 360px & 390px Landing QA
    await page.setViewportSize({ width: 360, height: 800 });
    await assertCleanLayout(page, "Landing Mobile 360");
    await page.setViewportSize({ width: 390, height: 844 });
    await assertCleanLayout(page, "Landing Mobile 390");

    // School portal router requires login for unauthenticated users (no role-picker page)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/s/${SCHOOL_SLUG}`);
    await expect(page).toHaveURL(/\/login\?next=/);
    await assertCleanLayout(page, "School Gateway Redirects To Login");

    // Unified cross-school lectures page (/lectures)
    await page.goto("/lectures");
    await expect(page.getByRole("heading", { name: "مكتبة المحاضرات المسجلة" })).toBeVisible();
    await expect(page.getByText("التصفية حسب المادة")).toHaveCount(0);
    await assertCleanLayout(page, "Unified Global Lectures Library");

    expect(errors, "Zero uncaught errors on public pages").toEqual([]);
  });

  test("2. Auth Pages Strictly Zero Demo Accounts + Baccalaureate Register", async ({
    page,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Login: strictly zero demo accounts or try buttons
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
    await expect(page.getByText(/تجريب|تجربة|دخول سريع|طالب الهندسة/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "حساب طالب" })).toBeVisible();
    await assertCleanLayout(page, "Login Clean");

    // Register: strictly 2nd Secondary Baccalaureate w/ Track + 1 Specialized Subject
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "حساب طالب جديد" })).toBeVisible();
    await expect(
      page.getByText(/اختر مسارك في الصف الثاني الثانوي \(البكالوريا\)/)
    ).toBeVisible();
    await expect(page.getByText("المادة التخصصية للمسار")).toBeVisible();
    await expect(page.getByText("اختر مادة واحدة فقط")).toBeVisible();
    await expect(page.getByText("الأول الثانوي")).toHaveCount(0);
    await expect(page.getByText("الثالث الثانوي")).toHaveCount(0);
    await expect(page.getByText("التربية الدينية")).toHaveCount(0);

    // Arts track conditional 2nd language selector
    await page.getByRole("button", { name: /مسار الآداب والفنون/ }).click();
    await expect(page.getByRole("button", { name: "علم النفس" })).toBeVisible();
    await expect(page.getByRole("button", { name: "اللغة الأجنبية الثانية" })).toBeVisible();
    await expect(page.getByLabel("تحديد اللغة الأجنبية الثانية")).toHaveCount(0);
    await page.getByRole("button", { name: "اللغة الأجنبية الثانية" }).click();
    await expect(page.getByLabel("تحديد اللغة الأجنبية الثانية")).toBeVisible();

    await page.setViewportSize({ width: 360, height: 800 });
    await assertCleanLayout(page, "Register Clean 360 Mobile");
    await page.setViewportSize({ width: 1440, height: 900 });

    // Teacher Login & Register: strictly zero demo T-101 shortcut
    await page.goto("/teacher/login");
    await expect(page.getByRole("heading", { name: "تسجيل دخول المعلم" })).toBeVisible();
    await expect(page.getByText(/تجربة حساب معلم|T-101/)).toHaveCount(0);
    await assertCleanLayout(page, "Teacher Login Clean");

    await page.goto("/teacher/register");
    await expect(page.getByRole("heading", { name: "إنشاء حساب معلم" })).toBeVisible();
    await assertCleanLayout(page, "Teacher Register Clean");

    expect(errors, "Zero uncaught errors on auth routes").toEqual([]);
  });

  test("3. Security Audit: Removed Routes, Non-Public Files 404, & Protected RBAC Gates", async ({
    page,
    request,
  }) => {
    const errors = attachConsoleErrorTrap(page);

    // Removed & private moved files must all return 404 publicly
    const blockedRoutes = [
      "/onboarding",
      `/s/${SCHOOL_SLUG}/admin/presentation`,
      `/s/${SCHOOL_SLUG}/admin/academic`,
      `/s/${SCHOOL_SLUG}/teacher/printing`,
      "/Chat",
      "/Examples",
      "/images/Logo.jpeg",
    ];

    for (const route of blockedRoutes) {
      const res = await request.get(route);
      expect(res.status(), `Route ${route} must not be exposed`).toBe(404);
    }

    // Export CSV endpoint must reject unauthenticated callers with 401
    const exportRes = await request.get(`/api/reports/export?schoolSlug=${SCHOOL_SLUG}`);
    expect(exportRes.status(), "CSV export enforces 401 unauthorized").toBe(401);

    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = (await healthRes.json()) as { status?: string; capabilities?: unknown };
    expect(healthJson.status).toBe("ok");
    expect(healthJson.capabilities).toBeUndefined();

    // CISO checks: CSP without unsafe-eval, COOP/XCTO, privacy & security.txt, CSRF & Host header poison defense
    const homeHeaders = (await request.get("/")).headers();
    expect(homeHeaders["x-frame-options"]).toBe("DENY");
    expect(homeHeaders["x-content-type-options"]).toBe("nosniff");
    expect(homeHeaders["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
    if (process.env.NODE_ENV === "production") {
      expect(homeHeaders["content-security-policy"] || "").not.toContain("'unsafe-eval'");
    }

    const privacyRes = await request.get("/privacy");
    expect(privacyRes.status()).toBe(200);
    const secTxtRes = await request.get("/.well-known/security.txt");
    expect(secTxtRes.status()).toBe(200);
    expect(await secTxtRes.text()).toContain("mailto:ya3777250@gmail.com");

    const badGooglePost = await request.post("/api/auth/google-callback", {
      headers: { origin: "https://evil.attacker.com" },
      data: { idToken: "fake-token" },
    });
    expect(badGooglePost.status()).toBe(403);

    const invalidUuidExport = await request.get(
      `/api/reports/export?schoolSlug=${SCHOOL_SLUG}&sessionId=not-a-uuid`
    );
    expect([400, 401]).toContain(invalidUuidExport.status());

    const spoofedOAuth = await request.get("/api/auth/google-login", {
      headers: { "x-forwarded-host": "evil.attacker.com" },
      maxRedirects: 0,
    });
    expect([302, 307]).toContain(spoofedOAuth.status());
    expect(spoofedOAuth.headers()["location"] || "").not.toContain("evil.attacker.com");

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = (await manifestRes.json()) as {
      short_name?: string;
      dir?: string;
      display?: string;
    };
    expect(manifestJson.short_name).toBe("مُدَرَّج");
    expect(manifestJson.dir).toBe("rtl");
    expect(manifestJson.display).toBe("standalone");

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);

    await page.goto("/offline");
    await expect(page.getByRole("heading", { name: "لا يوجد اتصال بالإنترنت" })).toBeVisible();
    await assertCleanLayout(page, "Offline PWA Screen");

    // Unauthenticated access to protected portals (including Super Admin) must gate cleanly
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const protectedPath of [
      "/super-admin",
      "/super-admin/schools",
      "/super-admin/users",
      "/super-admin/security-logs",
      `/s/${SCHOOL_SLUG}/student`,
      `/s/${SCHOOL_SLUG}/teacher`,
      `/s/${SCHOOL_SLUG}/admin`,
      `/s/${SCHOOL_SLUG}/admin/teachers`,
      `/s/${SCHOOL_SLUG}/admin/halls`,
    ]) {
      await page.goto(protectedPath);
      await assertCleanLayout(page, `Protected Gate (${protectedPath})`);
      await expect(
        page.locator("main").getByText(/تسجيل الدخول|دخول|مطلوب|صلاحيات|صلاحية/).first(),
      ).toBeVisible();
    }

    expect(errors, "Zero uncaught errors during security checks").toEqual([]);
  });

  test("5. Technical SEO, GEO (llms.txt), JSON-LD Schema & Marketing Pillar Pages", async ({
    page,
    request,
  }) => {
    const errors = attachConsoleErrorTrap(page);

    // Crawler endpoints (robots, sitemap, GEO llms files)
    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain("Sitemap: https://modarrag.vercel.app/sitemap.xml");
    expect(robotsText).toContain("/baccalaureate");

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain("https://modarrag.vercel.app/baccalaureate");
    expect(sitemapText).toContain("https://modarrag.vercel.app/lectures");
    expect(sitemapText).toContain("https://modarrag.vercel.app/faq");
    expect(sitemapText).toContain("https://modarrag.vercel.app/about");

    const llmsRes = await request.get("/llms.txt");
    expect(llmsRes.status()).toBe(200);
    const llmsText = await llmsRes.text();
    expect(llmsText).toContain("400 marks");
    expect(llmsText).toContain("https://modarrag.vercel.app/baccalaureate");

    const llmsFullRes = await request.get("/llms-full.txt");
    expect(llmsFullRes.status()).toBe(200);
    const llmsFullText = await llmsFullRes.text();
    expect(llmsFullText).toContain("Ministerial Decrees 213/2025");
    expect(llmsFullText).toContain("الثقافة المالية");

    // Verify canonical, OpenGraph & global JSON-LD on /
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const canonicalHref = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonicalHref).toContain("https://modarrag.vercel.app");
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
    expect(ogTitle).toContain("مُدَرَّج");
    const homeSchemas = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(homeSchemas.join(" ")).toContain("EducationalOrganization");
    expect(homeSchemas.join(" ")).toContain("WebSite");

    // Verify pillar guide /baccalaureate on Desktop + 360px Mobile
    await page.goto("/baccalaureate");
    await expect(
      page.getByRole("heading", { name: /الدليل الشامل لنظام البكالوريا المصرية/ })
    ).toBeVisible();
    await expect(page.getByText("٤٠٠ / ٦٠٠")).toBeVisible();
    await expect(page.getByText("البرمجة والذكاء الاصطناعي").first()).toBeVisible();
    const baccSchemas = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(baccSchemas.join(" ")).toContain('"Course"');
    expect(baccSchemas.join(" ")).toContain('"Article"');
    await assertCleanLayout(page, "Baccalaureate Pillar Desktop 1440");

    await page.setViewportSize({ width: 360, height: 800 });
    await assertCleanLayout(page, "Baccalaureate Pillar Mobile 360");

    // Verify /faq and /about on 360px Mobile
    await page.goto("/faq");
    await expect(
      page.getByRole("heading", { name: /الأسئلة الشائعة عن البكالوريا المصرية/ })
    ).toBeVisible();
    const faqSchemas = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(faqSchemas.join(" ")).toContain('"FAQPage"');
    await assertCleanLayout(page, "FAQ Mobile 360");

    await page.goto("/about");
    await expect(
      page.getByRole("heading", { name: /عن منصة مُدَرَّج/ })
    ).toBeVisible();
    await expect(page.getByText("ya3777250@gmail.com").first()).toBeVisible();
    await assertCleanLayout(page, "About Mobile 360");

    expect(errors, "Zero uncaught errors on marketing/SEO routes").toEqual([]);
  });

  test("6. Performance Budget Guardrails: Zero CLS, Compact First-Party JS & Lazy Below-Fold Images", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(() => {
      (window as unknown as { __clsTotal: number }).__clsTotal = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const ls = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
          if (!ls.hadRecentInput && typeof ls.value === "number") {
            (window as unknown as { __clsTotal: number }).__clsTotal += ls.value;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    await page.goto("/", { waitUntil: "load" });

    const initialJsCheck = await page.evaluate(() => {
      const ssrScriptUrls = new Set(
        Array.from(document.querySelectorAll('script[src*="/_next/static/"]')).map(
          (s) => (s as HTMLScriptElement).src
        )
      );
      const firstPartyScripts = (
        performance
          .getEntriesByType("resource")
          .filter((e) => {
            const rt = e as PerformanceResourceTiming;
            return rt.initiatorType === "script" && ssrScriptUrls.has(rt.name);
          }) as PerformanceResourceTiming[]
      );
      const encBytes = firstPartyScripts.reduce((s, e) => s + (e.encodedBodySize || 0), 0);
      const decBytes = firstPartyScripts.reduce((s, e) => s + (e.decodedBodySize || 0), 0);
      return {
        encKB: Number((encBytes / 1024).toFixed(1)),
        decKB: Number((decBytes / 1024).toFixed(1)),
      };
    });

    await page.waitForTimeout(300);

    const perfCheck = await page.evaluate(() => {
      const cls = (window as unknown as { __clsTotal: number }).__clsTotal ?? 0;
      const heroImg = document.querySelector('img[alt*="مجسم ثلاثي الأبعاد لمدرج مدرسي"]');
      const trackImgs = Array.from(
        document.querySelectorAll('img[alt*="لمسار "]')
      ).map((img) => img.getAttribute("loading"));

      return {
        cls,
        heroFetchPriority: heroImg?.getAttribute("fetchpriority"),
        trackImgsLoading: trackImgs,
      };
    });

    expect(perfCheck.cls, "CLS must stay <= 0.1").toBeLessThanOrEqual(0.1);
    expect(perfCheck.heroFetchPriority).toBe("high");
    expect(perfCheck.trackImgsLoading.every((v) => v === "lazy")).toBe(true);
    const maxCompressedKb = process.env.PLAYWRIGHT_BASE_URL ? 200 : 280;
    expect(
      initialJsCheck.encKB,
      `Initial Home JS budget <= ${maxCompressedKb}KB (${initialJsCheck.decKB}KB raw)`
    ).toBeLessThanOrEqual(maxCompressedKb);
  });
});
