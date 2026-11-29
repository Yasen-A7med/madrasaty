import { expect, test, type Page } from "@playwright/test";

const SCHOOL_SLUG = "ali-bin-abi-talib";
const PARTNER_SCHOOL_SLUG = "cairo-bacc";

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

    // Ensure tutorial fluff is completely gone
    await expect(page.getByText("خطوة 1")).toHaveCount(0);
    await expect(page.getByText("دخول تجريبي")).toHaveCount(0);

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

    // Mobile Landing
    await page.setViewportSize({ width: 390, height: 844 });
    await assertCleanLayout(page, "Landing Mobile 390");

    // School portal router requires login for unauthenticated users (no role-picker page)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/s/${SCHOOL_SLUG}`);
    await page.waitForURL(/\/login\?next=/);
    await assertCleanLayout(page, "School Gateway Redirects To Login");

    await page.goto(`/s/${PARTNER_SCHOOL_SLUG}`);
    await page.waitForURL(/\/login\?next=/);

    // Unified cross-school lectures page (/lectures)
    await page.goto("/lectures");
    await expect(page.getByRole("heading", { name: "مكتبة المحاضرات المسجلة" })).toBeVisible();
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

    // Register: strictly 2nd Secondary Baccalaureate w/ Track
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "حساب طالب جديد" })).toBeVisible();
    await expect(
      page.getByText(/اختر مسارك في الصف الثاني الثانوي \(البكالوريا\)/)
    ).toBeVisible();
    await expect(page.getByText("الأول الثانوي")).toHaveCount(0);
    await expect(page.getByText("الثالث الثانوي")).toHaveCount(0);
    await assertCleanLayout(page, "Register Clean");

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

    // Health endpoint check
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = (await healthRes.json()) as { status?: string };
    expect(healthJson.status).toBe("ok");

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
});
